// Copies Clara's Supabase project to a new one in another region. How and when to use it: docs/USA_MIGRATION.md.
//   node --env-file=.env.move scripts/move-region.mjs <schema|compare|data|files>
// The old project is only ever read. Nothing secret is printed.
import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import pg from 'pg';

/** Accounts and the logins that are still active, so people stay signed in. Short-lived auth rows are left behind. */
const AUTH_TABLES = ['users', 'identities', 'sessions', 'mfa_amr_claims', 'refresh_tokens'].map((name) => `auth.${name}`);
const BUCKETS = ['scan-photos', 'user-media', 'product-images'];
const BATCH = 500;
const quote = (name) => `"${name.replaceAll('"', '""')}"`;
const quoted = (table) => table.split('.').map(quote).join('.');

/** The project a connection string belongs to: postgres.<ref>@...pooler.supabase.com or db.<ref>.supabase.co. */
export function projectRef(connectionString) {
  const url = new URL(connectionString);
  const ref = decodeURIComponent(url.username).split('.')[1] ?? /^db\.([a-z0-9]{20})\.supabase\.co$/.exec(url.hostname)?.[1];
  if (!/^[a-z0-9]{20}$/.test(ref ?? '')) throw new Error('A connection string does not name a Supabase project.');
  if (url.port === '6543') throw new Error('Use the Session pooler (port 5432), not the Transaction pooler (6543).');
  return ref;
}

/** Stops the two mistakes that would lose data: copying a project onto itself, or swapping old and new. */
export function checkDirection(oldRef, newRef, liveRef) {
  if (oldRef === newRef) throw new Error('OLD_DATABASE_URL and NEW_DATABASE_URL are the same project.');
  if (newRef === liveRef) throw new Error(`NEW_DATABASE_URL is ${liveRef}, the project Clara is moving away from. Old and new are swapped.`);
}

const env = (name) => {
  if (!process.env[name]) throw new Error(`${name} is missing. See docs/USA_MIGRATION.md.`);
  return process.env[name];
};

async function connect(side, connectionString, password) {
  const url = new URL(connectionString);
  url.search = '';
  // Set here, not in the .env file's address, so a password with special characters needs no escaping.
  url.password = encodeURIComponent(password);
  const ca = process.env.DATABASE_SSL_CA;
  // The pooler now and then drops a connection while it is being opened. Nothing has run yet, so trying again is safe.
  for (let attempt = 1; ; attempt += 1) {
    const client = new pg.Client({ connectionString: url.toString(), ssl: ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false }, connectionTimeoutMillis: 15000, keepAlive: true });
    client.on('error', () => undefined);
    try {
      await client.connect();
      await client.query("set timezone = 'UTC'");
      return client;
    } catch (error) {
      await client.end().catch(() => undefined);
      if (attempt === 4 || error.code === '28P01') throw new Error(`${side} project: ${error.message}`);
      console.log(`${side} project: ${error.message}, trying again`);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}

const rows = async (db, sql, params) => (await db.query(sql, params)).rows;

const publicTables = async (db) =>
  (await rows(db, "select tablename from pg_tables where schemaname = 'public' order by 1")).map((row) => `public.${row.tablename}`);

/** Columns that can be written (a generated column fills itself in), with whether a value must be given. */
async function columns(db, table) {
  const [schema, name] = table.split('.');
  return rows(
    db,
    `select column_name as name, is_nullable = 'NO' and column_default is null as required
     from information_schema.columns where table_schema = $1 and table_name = $2 and is_generated = 'NEVER' order by ordinal_position`,
    [schema, name],
  );
}

/** Row count and a checksum of every value, the same for the same data in both projects. */
async function fingerprint(db, table, names) {
  const list = names.map(quote).join(', ');
  const [row] = await rows(
    db,
    `select count(*)::int as count, md5(coalesce(string_agg(h, '' order by h), '')) as sum
     from (select md5(to_jsonb(t)::text) as h from (select ${list} from ${quoted(table)}) t) s`,
  );
  return row;
}

const STRUCTURE = `
  select 'column ' || table_name || '.' || column_name || ' ' || udt_name || ' ' || is_nullable || ' ' || coalesce(column_default, '') as line
    from information_schema.columns where table_schema = 'public'
  union all select 'index ' || indexdef from pg_indexes where schemaname = 'public'
  union all select 'constraint ' || conrelid::regclass || ' ' || conname || ' ' || pg_get_constraintdef(oid)
    from pg_constraint where connamespace = 'public'::regnamespace
  union all select 'trigger ' || pg_get_triggerdef(oid) from pg_trigger where not tgisinternal and tgrelid::regclass::text !~ '\\.'
    and tgrelid in (select oid from pg_class where relnamespace = 'public'::regnamespace)
  union all select 'function ' || p.proname || ' ' || md5(pg_get_functiondef(p.oid)) from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  union all select 'row security ' || relname || ' ' || relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'
  union all select 'policy ' || tablename || ' ' || policyname || ' ' || coalesce(qual, '') || ' ' || coalesce(with_check, '') from pg_policies where schemaname in ('public', 'storage')
  union all select 'grant ' || grantee || ' ' || table_name || ' ' || privilege_type from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('clara_api', 'anon', 'authenticated')
  union all select 'bucket ' || id || ' public=' || public || ' ' || coalesce(file_size_limit::text, '') || ' ' || coalesce(allowed_mime_types::text, '') from storage.buckets`;

/** What the two projects' structures do not share. */
export function differences(before, after) {
  const [a, b] = [new Set(before), new Set(after)];
  return { missing: [...a].filter((line) => !b.has(line)).sort(), extra: [...b].filter((line) => !a.has(line)).sort() };
}

async function schema(target) {
  if ((await publicTables(target)).length > 0) throw new Error('The new project already has tables. Nothing was changed.');
  const folder = new URL('../supabase/migrations/', import.meta.url);
  const files = (await readdir(folder)).filter((file) => file.endsWith('.sql')).sort();
  // All or nothing: a file that fails leaves the new project empty, ready for another try.
  await target.query('begin');
  for (const file of files) {
    const sql = await readFile(new URL(file, folder), 'utf8');
    if (/^\s*(begin|commit|rollback)\s*;/im.test(sql.replace(/\$\$[\s\S]*?\$\$/g, ''))) throw new Error(`${file} has its own transaction.`);
    await target.query(sql).catch((error) => {
      throw new Error(`${file}: ${error.message}`);
    });
    console.log(`ran ${file}`);
  }
  await target.query('commit');
  console.log(`Done: ${files.length} files.`);
}

async function compare(source, target) {
  const read = async (db) => (await rows(db, STRUCTURE)).map((row) => row.line);
  const { missing, extra } = differences(await read(source), await read(target));
  missing.forEach((line) => console.log(`- only in old: ${line}`));
  extra.forEach((line) => console.log(`+ only in new: ${line}`));
  if (missing.length + extra.length > 0) throw new Error(`${missing.length + extra.length} differences.`);
  console.log('The two projects have the same structure.');
}

async function data(source, target, oldRef, newRef, replace) {
  await source.query('begin isolation level repeatable read read only');
  const tables = [...AUTH_TABLES, ...(await publicTables(source))];
  const plan = [];
  for (const table of tables) {
    const [from, to] = [await columns(source, table), await columns(target, table)];
    const known = new Set(to.map((column) => column.name));
    const lost = from.filter((column) => !known.has(column.name)).map((column) => column.name);
    const unfilled = to.filter((column) => column.required && !from.some((other) => other.name === column.name)).map((column) => column.name);
    if (lost.length + unfilled.length > 0) throw new Error(`${table} differs between the projects: ${[...lost, ...unfilled].join(', ')}`);
    plan.push({ table, names: from.map((column) => column.name) });
  }
  await target.query('begin');
  const [{ count }] = await rows(target, 'select count(*)::int as count from auth.users');
  if (count > 0 && !replace) throw new Error(`The new project already has ${count} accounts. Add --replace to delete its data and copy again.`);
  // No triggers or foreign keys while loading: rows go in exactly as they are, in any order.
  await target.query('set local session_replication_role = replica');
  for (const { table } of plan) await target.query(`delete from ${quoted(table)}`);
  for (const { table, names } of plan) {
    const list = names.map(quote).join(', ');
    for (let offset = 0; ; offset += BATCH) {
      // Kept as text all the way: numbers and times must not pass through JavaScript's own types.
      const [batch] = await rows(
        source,
        `select count(*)::int as count, json_agg(t)::text as data from (select ${list} from ${quoted(table)} order by ctid limit ${BATCH} offset ${offset}) t`,
      );
      if (batch.count > 0) {
        await target.query(`insert into ${quoted(table)} (${list}) overriding system value select ${list} from json_populate_recordset(null::${quoted(table)}, $1::json)`, [batch.data]);
      }
      if (batch.count < BATCH) break;
    }
    const [before, after] = [await fingerprint(source, table, names), await fingerprint(target, table, names)];
    if (before.count !== after.count || before.sum !== after.sum) throw new Error(`${table} did not copy exactly (${before.count} rows, ${after.count} copied). Nothing was saved.`);
    console.log(`${table}: ${after.count} rows, identical`);
  }
  for (const sequence of ['auth.refresh_tokens_id_seq', ...(await rows(source, "select sequencename from pg_sequences where schemaname = 'public'")).map((row) => `public.${row.sequencename}`)]) {
    const [{ last_value: last, is_called: called }] = await rows(source, `select last_value::text, is_called from ${quoted(sequence)}`);
    await target.query('select setval($1::regclass, $2::bigint, $3)', [quoted(sequence), last, called]);
    console.log(`${sequence}: continues from ${last}`);
  }
  const fixed = await target.query('update public.order_items set image_url = replace(image_url, $1, $2) where image_url like $3', [`${oldRef}.supabase.co`, `${newRef}.supabase.co`, `%${oldRef}.supabase.co%`]);
  console.log(`order_items: ${fixed.rowCount} picture links now point to the new project`);
  await target.query('commit');
  for (const { table } of plan) {
    const [{ count: left }] = await rows(target, `select count(*)::int as count from ${quoted(table)} t where to_jsonb(t)::text like $1`, [`%${oldRef}%`]);
    if (left > 0) console.log(`CHECK ${table}: ${left} rows still mention the old project`);
  }
  console.log('Data copied.');
}

const storageHeaders = (key) => ({ apikey: key, ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}) });

async function files(source, target, oldRef, newRef) {
  const [oldKey, newKey] = [env('OLD_SECRET_KEY'), env('NEW_SECRET_KEY')];
  const list = (db) => rows(db, "select bucket_id, name, (metadata->>'size')::int as size, metadata->>'mimetype' as type, metadata->>'cacheControl' as cache from storage.objects where bucket_id = any($1) order by 1, 2", [BUCKETS]);
  const id = (file) => `${file.bucket_id}/${file.name}`;
  const there = new Map((await list(target)).map((file) => [id(file), file.size]));
  const all = await list(source);
  const url = (ref, file) => `https://${ref}.supabase.co/storage/v1/object/${id(file).split('/').map(encodeURIComponent).join('/')}`;
  let copied = 0;
  const copy = async (file) => {
    if (there.get(id(file)) === file.size) return;
    const read = await fetch(url(oldRef, file), { headers: storageHeaders(oldKey), signal: AbortSignal.timeout(60000) });
    if (!read.ok) throw new Error(`Reading a file in ${file.bucket_id} answered ${read.status}`);
    const body = await read.arrayBuffer();
    const cache = file.cache ? { 'cache-control': file.cache } : {};
    const sent = await fetch(url(newRef, file), { method: 'POST', headers: { ...storageHeaders(newKey), 'Content-Type': file.type, 'x-upsert': 'true', ...cache }, body, signal: AbortSignal.timeout(60000) });
    if (!sent.ok) throw new Error(`Writing a file to ${file.bucket_id} answered ${sent.status}`);
    copied += 1;
  };
  const queue = [...all];
  await Promise.all(Array.from({ length: 4 }, async () => { for (let file = queue.shift(); file; file = queue.shift()) await copy(file); }));
  const after = new Map((await list(target)).map((file) => [id(file), file.size]));
  const wrong = all.filter((file) => after.get(id(file)) !== file.size);
  if (wrong.length > 0) throw new Error(`${wrong.length} of ${all.length} files are missing or have another size.`);
  console.log(`All ${all.length} files are in the new project (${copied} copied now).`);
}

async function main([step, ...flags]) {
  if (!['schema', 'compare', 'data', 'files'].includes(step)) throw new Error('Say what to do: schema, compare, data or files.');
  const [oldUrl, newUrl] = [env('OLD_DATABASE_URL'), env('NEW_DATABASE_URL')];
  const [oldRef, newRef] = [projectRef(oldUrl), projectRef(newUrl)];
  checkDirection(oldRef, newRef, 'iwfcfomrrsltczksyoaz');
  console.log(`${step}: ${oldRef} (old, read only) -> ${newRef} (new)`);
  const target = await connect('new', newUrl, env('NEW_DB_PASSWORD'));
  let source;
  try {
    if (step === 'schema') return await schema(target);
    source = await connect('old', oldUrl, env('OLD_DB_PASSWORD'));
    await source.query('set default_transaction_read_only = on');
    if (step === 'compare') await compare(source, target);
    if (step === 'data') await data(source, target, oldRef, newRef, flags.includes('--replace'));
    if (step === 'files') await files(source, target, oldRef, newRef);
  } finally {
    // Closing without a commit undoes a half-finished step.
    await Promise.allSettled([target.end(), source?.end()]);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(`Stopped: ${error.message}`);
    process.exitCode = 1;
  });
}

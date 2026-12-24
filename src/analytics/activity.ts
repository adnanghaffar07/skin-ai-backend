import { Body, Controller, Get, HttpCode, Injectable, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiForbiddenResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';
import { AdminGuard } from '../auth/admin.guard.js';
import { ErrorCode } from '../common/filters/error-codes.js';
import { ApiException } from '../common/http/api.exception.js';
import { DatabaseService } from '../database/database.service.js';
import { PLATFORMS } from './platforms.js';
import { teamAccounts } from './team-accounts.js';

/**
 * The numbers behind the team's Activity page: what people do in the app, sales, and one customer's timeline.
 * Everything comes from Clara's own database. Face photos, scan findings, questionnaire answers, diary text, addresses,
 * phone numbers and card details are never read here.
 */

const DAY_MS = 86_400_000;
const MAX_DAYS = 366;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const asBoolean = ({ obj, key }: { obj: Record<string, unknown>; key: string }) => obj[key] === true || obj[key] === 'true';

/** Who is counted. The country and platform are the ones each phone was last seen with. */
class PeopleFilterDto {
  @ApiProperty({ required: false, description: 'true = count the team and testers too.' }) @IsOptional() @Transform(asBoolean) @IsBoolean() include_team?: boolean;
  @ApiProperty({ required: false, example: 'US' }) @IsOptional() @Matches(/^[A-Z]{2}$/) country?: string;
  @ApiProperty({ required: false, enum: PLATFORMS }) @IsOptional() @IsIn(PLATFORMS) platform?: string;
}

export class ActivityQueryDto extends PeopleFilterDto {
  @ApiProperty({ example: '2026-12-01' }) @Matches(DATE) from!: string;
  @ApiProperty({ example: '2026-12-31', description: 'Inclusive.' }) @Matches(DATE) to!: string;
  @ApiProperty({ required: false, example: 'America/New_York', description: 'Where a day starts and ends. UTC when left out.' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  tz?: string;
}

export class PeopleQueryDto extends PeopleFilterDto {
  @ApiProperty({ required: false, description: 'Part of a name or email.' }) @IsOptional() @IsString() @MaxLength(100) search?: string;
  @ApiProperty({ required: false, enum: ['user', 'phone'], description: 'user = with an account, phone = guests. Both when left out.' }) @IsOptional() @IsIn(['user', 'phone']) kind?: string;
  @ApiProperty({ required: false, default: 0 }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100_000) offset?: number;
}

export class PersonParamsDto {
  @ApiProperty({ enum: ['user', 'phone'] }) @IsIn(['user', 'phone']) kind!: 'user' | 'phone';
  @ApiProperty() @IsUUID() id!: string;
}

export class TestMarkDto {
  @ApiProperty({ description: 'true = a tester, left out of the numbers.' }) @IsBoolean() is_test!: boolean;
}

export interface Period {
  from: string;
  to: string;
  days: number;
}

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Checks the dates and time zone, and works out the period of the same length just before, to compare with. */
export function periods(query: Pick<ActivityQueryDto, 'from' | 'to' | 'tz'>): { now: Period; before: Period; tz: string } {
  const bad = (message: string) => new ApiException(400, ErrorCode.VALIDATION_ERROR, message);
  const from = Date.parse(`${query.from}T00:00:00Z`);
  const to = Date.parse(`${query.to}T00:00:00Z`);
  // Date.parse turns 2026-02-31 into March; such a date is refused instead.
  if (Number.isNaN(from) || Number.isNaN(to) || isoDay(from) !== query.from || isoDay(to) !== query.to) {
    throw bad('Use real dates, such as 2026-12-31.');
  }
  const days = Math.round((to - from) / DAY_MS) + 1;
  if (days < 1 || days > MAX_DAYS) {
    throw bad('Choose a period of 1 day to 1 year, with the first day before the last.');
  }
  const tz = query.tz ?? 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
  } catch {
    throw bad('That time zone is not known.');
  }
  // Only names both Node and Postgres read the same way (not "+05:00", whose sign Postgres reads the other way round).
  if (!/^[A-Za-z][A-Za-z0-9_+\-/]*$/.test(tz)) {
    throw bad('That time zone is not known.');
  }
  return { now: { from: query.from, to: query.to, days }, before: { from: isoDay(from - days * DAY_MS), to: isoDay(from - DAY_MS), days }, tz };
}

/**
 * Shared start of every query. $1 first day, $2 last day, $3 time zone, $4 count testers too, $5 team domains,
 * $6 team emails, $7 country, $8 platform.
 *
 * A person is an account, or a phone that never signed in: someone with two phones, or who reinstalled the app and signed
 * in again, counts once. A phone any team or tester account was ever signed in on is left out whole.
 */
const BASE = `
with p as (
  select ($1::date)::timestamp at time zone $3::text as start_at, ($2::date + 1)::timestamp at time zone $3::text as end_at
),
team as (
  select u.id from public.users u
  where u.role::text = 'admin' or lower(u.email::text) = any($6::text[]) or split_part(lower(u.email::text), '@', 2) = any($5::text[])
),
testers as (select id from team union select id from public.analytics_test_marks where kind = 'user'),
phones as materialized (
  select e.anonymous_id, min(e.occurred_at) as first_at, max(e.occurred_at) as last_at,
    (array_agg(e.user_id order by e.occurred_at desc) filter (where e.user_id is not null))[1] as owner,
    (array_agg(e.country::text order by e.occurred_at desc) filter (where e.country is not null))[1] as country,
    (array_agg(e.region::text order by e.occurred_at desc) filter (where e.city is not null))[1] as region,
    (array_agg(e.city::text order by e.occurred_at desc) filter (where e.city is not null))[1] as city,
    (array_agg(e.platform::text order by e.occurred_at desc) filter (where e.platform is not null))[1] as platform,
    (array_agg(e.app_version::text order by e.occurred_at desc) filter (where e.app_version is not null))[1] as app_version,
    (array_agg(e.os_version::text order by e.occurred_at desc) filter (where e.os_version is not null))[1] as os_version,
    (array_agg(e.device::text order by e.occurred_at desc) filter (where e.device is not null))[1] as device,
    (array_agg(e.locale::text order by e.occurred_at desc) filter (where e.locale is not null))[1] as locale,
    coalesce(bool_or(e.user_id in (select id from testers)), false)
      or e.anonymous_id in (select id from public.analytics_test_marks where kind = 'phone') as is_test
  from public.analytics_events e group by e.anonymous_id
),
counted as (
  select *, coalesce(owner, anonymous_id) as person from phones
  where ($4::boolean or not is_test) and ($7::text is null or country = $7) and ($8::text is null or platform = $8)
),
accounts as (
  select u.id, u.created_at from public.users u
  where ($4::boolean or u.id not in (select id from testers))
    and (($7::text is null and $8::text is null) or u.id in (select owner from counted where owner is not null))
),
ev as (
  select e.name, e.occurred_at, e.properties, e.anonymous_id, c.person
  from public.analytics_events e join counted c on c.anonymous_id = e.anonymous_id cross join p
  where e.occurred_at >= p.start_at and e.occurred_at < p.end_at
),
sales as (
  select o.* from public.orders o, p
  where o.paid_at >= p.start_at and o.paid_at < p.end_at
    and (o.user_id in (select id from accounts) or (o.user_id is null and $7::text is null and $8::text is null))
)`;

/** A new visit starts after half an hour without anything recorded, the same rule Google Analytics uses. */
const TOTALS_SQL = `${BASE},
steps as (
  select anonymous_id, occurred_at - lag(occurred_at) over (partition by anonymous_id order by occurred_at) as gap from ev
),
visits as (select anonymous_id, count(*) filter (where gap is null or gap > interval '30 minutes') as n from steps group by 1),
used as (select anonymous_id, sum((properties->>'seconds')::int) as seconds from ev where name = 'app_left' and properties ? 'seconds' group by 1),
first_seen as (select person, min(first_at) as first_at from counted group by 1)
select
  (select count(distinct person) from ev)::int as active_people,
  (select count(*) from first_seen f, p where f.first_at >= p.start_at and f.first_at < p.end_at)::int as new_people,
  (select count(distinct ev.person) from ev join first_seen f on f.person = ev.person
    where (ev.occurred_at at time zone $3::text)::date > (f.first_at at time zone $3::text)::date)::int as came_back,
  (select coalesce(sum(n), 0) from visits)::int as visits,
  (select round(sum(used.seconds)::numeric / nullif(sum(visits.n), 0)) from used join visits using (anonymous_id))::int as seconds_per_visit,
  (select count(*) from accounts a, p where a.created_at >= p.start_at and a.created_at < p.end_at)::int as signups,
  (select count(*) from ev where name = 'scan_completed' and properties->>'result' = 'ok')::int as scans,
  (select count(*) from ev where name = 'cart_added')::int as cart_adds,
  (select count(*) from sales)::int as paid_orders,
  (select count(distinct coalesce(user_id, id)) from sales)::int as buyers,
  (select coalesce(sum(total_amount), 0) from sales)::text as sales_amount,
  (select count(*) from sales where status::text = 'refunded')::int as refunded_orders,
  (select coalesce(sum(total_amount), 0) from sales where status::text = 'refunded')::text as refunded_amount,
  (select count(*) from public.orders o, p
    where o.created_at >= p.start_at and o.created_at < p.end_at and o.paid_at is null and o.user_id in (select id from accounts))::int as unpaid_orders,
  (select count(distinct c.person) from counted c where c.last_at > now() - interval '30 minutes')::int as here_now,
  (select count(*) from phones where is_test)::int as test_phones`;

const DAILY_SQL = `${BASE}
select to_char(d.day, 'YYYY-MM-DD') as day, coalesce(a.n, 0)::int as active_people, coalesce(s.n, 0)::int as paid_orders, coalesce(s.amount, 0)::text as sales_amount
from (select generate_series($1::date::timestamp, $2::date::timestamp, interval '1 day')::date as day) d
left join (select (occurred_at at time zone $3::text)::date as day, count(distinct person) as n from ev group by 1) a on a.day = d.day
left join (select (paid_at at time zone $3::text)::date as day, count(*) as n, sum(total_amount) as amount from sales group by 1) s on s.day = d.day
order by d.day`;

const EVENTS_SQL = `${BASE}
select name, count(distinct person)::int as people, count(*)::int as times from ev group by name`;

const PRODUCTS_SQL = `${BASE},
seen as (
  select (properties->>'product_id')::uuid as product_id,
    count(*) filter (where name = 'product_viewed') as views, count(*) filter (where name = 'cart_added') as cart_adds
  from ev where name in ('product_viewed', 'cart_added') and properties ? 'product_id' group by 1
),
sold as (
  select i.product_id, sum(i.quantity) as sold, sum(i.line_amount) as amount
  from public.order_items i join sales o on o.id = i.order_id where o.status::text <> 'refunded' group by 1
),
saved as (select l.cart, l.wishlist from public.user_saved_lists l where l.user_id in (select id from accounts)),
carts as (select line->>'product_id' as product_id, count(*) as n from saved, jsonb_array_elements(cart) line group by 1),
wishes as (select id as product_id, count(*) as n from saved, jsonb_array_elements_text(wishlist) id group by 1)
select pr.id as product_id, pr.name, b.name as brand, coalesce(seen.views, 0)::int as views, coalesce(seen.cart_adds, 0)::int as cart_adds,
  coalesce(carts.n, 0)::int as in_carts_now, coalesce(wishes.n, 0)::int as in_wishlists_now, coalesce(sold.sold, 0)::int as sold, coalesce(sold.amount, 0)::text as sales_amount
from public.products pr
left join public.brands b on b.id = pr.brand_id
left join seen on seen.product_id = pr.id
left join sold on sold.product_id = pr.id
left join carts on carts.product_id = pr.id::text
left join wishes on wishes.product_id = pr.id::text
where coalesce(seen.views, 0) + coalesce(seen.cart_adds, 0) + coalesce(sold.sold, 0) + coalesce(carts.n, 0) + coalesce(wishes.n, 0) > 0
order by coalesce(sold.sold, 0) desc, coalesce(seen.cart_adds, 0) + coalesce(carts.n, 0) desc, coalesce(seen.views, 0) + coalesce(wishes.n, 0) desc, pr.name
limit 20`;

/** Each phone counts under what it last had, so nobody is in two versions or two countries at once. */
const GROUPS_SQL = `${BASE},
here as (select * from counted where anonymous_id in (select anonymous_id from ev))
select * from (
  select 'platform' as kind, platform as label, null::text as region, null::text as country, count(distinct person)::int as people, null::int as times from here group by 2
  union all
  select 'country', country, null, null, count(distinct person)::int, null from here group by 2
  union all
  select 'city', city, case when city is not null then region end, case when city is not null then country end, count(distinct person)::int, null from here group by 2, 3, 4
  union all
  select 'version', app_version, null, null, count(distinct person)::int, null from here group by 2
  union all
  select 'os', platform || ' ' || os_version, null, null, count(distinct person)::int, null from here group by 2
  union all
  select 'device', device, null, null, count(distinct person)::int, null from here group by 2
  union all
  select 'language', split_part(locale, '-', 1), null, null, count(distinct person)::int, null from here group by 2
  union all
  select 'country_choice', country, null, null, count(*)::int, null from phones where country is not null and ($4::boolean or not is_test) group by 2
  union all
  select 'screen', properties->>'screen', null, null, count(distinct person)::int, count(*)::int from ev where name = 'screen_viewed' group by 2
) x order by kind, people desc, times desc, label`;

/** $9 part of a name or email, $10 how many to skip, $11 only accounts or only guests. */
const PEOPLE_SQL = `${BASE},
listed as (
  select 'user' as kind, u.id, u.email::text as email, up.display_name::text as name, u.created_at as first_seen,
    coalesce(greatest(c.last_at, u.created_at), u.created_at) as last_seen, c.platform, c.device, c.app_version, c.city, c.region, c.country,
    coalesce(o.n, 0)::int as paid_orders, coalesce(o.amount, 0)::text as spent, coalesce(jsonb_array_length(l.cart), 0)::int as cart_items,
    case when u.id in (select id from team) then 'team' when u.id in (select id from testers) then 'marked' end as test
  from public.users u
  left join public.user_profiles up on up.user_id = u.id
  left join public.user_saved_lists l on l.user_id = u.id
  left join lateral (select * from phones where owner = u.id order by last_at desc limit 1) c on true
  left join lateral (
    select count(*) as n, sum(total_amount) as amount from public.orders where user_id = u.id and paid_at is not null and status::text <> 'refunded'
  ) o on true
  where u.deleted_at is null and u.id in (select id from accounts)
  union all
  select 'phone', anonymous_id, null, null, first_at, last_at, platform, device, app_version, city, region, country, 0, '0', 0,
    case when is_test then 'marked' end
  from counted where owner is null
)
select *, count(*) over ()::int as total from listed
where ($9::text is null or position($9 in lower(coalesce(email, ''))) > 0 or position($9 in lower(coalesce(name, ''))) > 0)
  and ($11::text is null or kind = $11)
order by last_seen desc, id
limit 50 offset $10::int`;

const ACCOUNT_SQL = `
select 'user' as kind, u.id, u.email::text as email, up.display_name as name, u.created_at as first_seen,
  case when u.role::text = 'admin' or lower(u.email::text) = any($3::text[]) or split_part(lower(u.email::text), '@', 2) = any($2::text[]) then 'team'
    when exists (select 1 from public.analytics_test_marks m where m.kind = 'user' and m.id = u.id) then 'marked' end as test,
  coalesce((select json_agg(json_build_object('product_id', pr.id, 'name', pr.name, 'quantity', (line->>'quantity')::int))
    from jsonb_array_elements(l.cart) line join public.products pr on pr.id::text = line->>'product_id'), '[]') as cart,
  coalesce((select json_agg(json_build_object('product_id', pr.id, 'name', pr.name))
    from jsonb_array_elements_text(l.wishlist) w join public.products pr on pr.id::text = w), '[]') as wishlist
from public.users u
left join public.user_profiles up on up.user_id = u.id
left join public.user_saved_lists l on l.user_id = u.id
where u.id = $1 and u.deleted_at is null`;

/** A phone someone has signed in on is that account's, and is only shown there. */
const GUEST_SQL = `
select 'phone' as kind, e.anonymous_id as id, null as email, null as name, min(e.occurred_at) as first_seen,
  case when exists (select 1 from public.analytics_test_marks m where m.kind = 'phone' and m.id = e.anonymous_id) then 'marked' end as test,
  '[]'::json as cart, '[]'::json as wishlist
from public.analytics_events e where e.anonymous_id = $1 group by e.anonymous_id having count(e.user_id) = 0`;

const phonesSql = (column: 'user_id' | 'anonymous_id') => `
select x.*, v.visits, v.seconds from (
  select distinct on (anonymous_id) anonymous_id, platform, device, os_version, app_version, locale, country::text as country, region, city, occurred_at as last_seen
  from public.analytics_events where ${column} = $1 order by anonymous_id, occurred_at desc
) x
join lateral (
  select count(*) filter (where gap is null or gap > interval '30 minutes')::int as visits, sum(seconds)::int as seconds from (
    select occurred_at - lag(occurred_at) over (order by occurred_at) as gap, case when name = 'app_left' then (properties->>'seconds')::int end as seconds
    from public.analytics_events where ${column} = $1 and anonymous_id = x.anonymous_id
  ) s
) v on true
order by x.last_seen desc limit 10`;

/** Which questions someone answered is left out: it says nothing useful here and sits too close to their skin answers. */
const timelineSql = (column: 'user_id' | 'anonymous_id') => `
select * from (
  (select e.occurred_at as at, e.name, e.properties - 'question_key' as details, pr.name as product, e.platform, e.app_version, e.city, e.country::text as country
   from public.analytics_events e
   left join public.products pr on pr.id::text = e.properties->>'product_id'
   where e.${column} = $1 and e.name <> 'question_answered' order by e.occurred_at desc limit 300)
  union all
  select o.created_at, 'order_placed', json_build_object('order_id', o.id, 'number', o.number, 'amount', o.total_amount)::jsonb, null, null, null, null, null
    from public.orders o where o.user_id = $1
  union all
  select o.paid_at, 'order_paid_confirmed', json_build_object('order_id', o.id, 'number', o.number, 'amount', o.total_amount)::jsonb, null, null, null, null, null
    from public.orders o where o.user_id = $1 and o.paid_at is not null
  union all
  select o.refunded_at, 'order_refunded', json_build_object('order_id', o.id, 'number', o.number, 'amount', o.total_amount)::jsonb, null, null, null, null, null
    from public.orders o where o.user_id = $1 and o.refunded_at is not null
) t order by at desc limit 300`;

type EventCount = { name: string; people: number; times: number };
type GroupRow = { kind: string; label: string | null; region: string | null; country: string | null; people: number; times: number | null };

/** The steps as shown on the page, first to last. */
const ONBOARDING = ['onboarding_started', 'questionnaire_completed', 'scan_completed', 'preview_viewed', 'registration_started', 'registration_completed'];
const SHOPPING = ['product_viewed', 'cart_added', 'checkout_started', 'payment_started', 'order_paid'];

/** Each step's people, as a share of the first step. Null while the first step has none, so nothing is divided by zero. */
export function funnelSteps(names: string[], counts: EventCount[]) {
  const people = (name: string) => counts.find((row) => row.name === name)?.people ?? 0;
  const first = people(names[0]!);
  return names.map((name) => ({ name, people: people(name), percent: first ? Math.round((people(name) / first) * 1000) / 10 : null }));
}

@Injectable()
export class ActivityService {
  constructor(
    private readonly database: DatabaseService,
    private readonly config: ConfigService,
  ) {}

  private team() {
    return teamAccounts(this.config.get<string>('TEAM_ACCOUNTS'));
  }

  private params(period: Period, tz: string, filter: PeopleFilterDto): unknown[] {
    const team = this.team();
    return [period.from, period.to, tz, filter.include_team ?? false, team.domains, team.emails, filter.country ?? null, filter.platform ?? null];
  }

  async overview(query: ActivityQueryDto) {
    const { now, before, tz } = periods(query);
    const params = this.params(now, tz, query);
    const [totals, previous, daily, events, products, groups, since] = await Promise.all([
      this.database.query(TOTALS_SQL, params),
      this.database.query(TOTALS_SQL, this.params(before, tz, query)),
      this.database.query(DAILY_SQL, params),
      this.database.query<EventCount>(EVENTS_SQL, params),
      this.database.query(PRODUCTS_SQL, params),
      this.database.query<GroupRow>(GROUPS_SQL, params),
      this.database.query<{ since: Date | null }>(`select min(occurred_at) as since from public.analytics_events where name = 'app_opened'`),
    ]);
    const group = (kind: string, limit: number) => groups.filter((row) => row.kind === kind).slice(0, limit).map(({ kind: _kind, ...row }) => row);
    return {
      period: now,
      previous_period: before,
      time_zone: tz,
      /** When full tracking (screens, cart, checkout, time spent) began; null until the first phone has app 1.0.6. */
      full_tracking_since: since[0]?.since?.toISOString() ?? null,
      totals: totals[0],
      previous: previous[0],
      daily,
      onboarding: funnelSteps(ONBOARDING, events),
      shopping: funnelSteps(SHOPPING, events),
      events: events.sort((a, b) => b.times - a.times),
      products,
      screens: group('screen', 15),
      platforms: group('platform', 5),
      countries: group('country', 15),
      cities: group('city', 20),
      versions: group('version', 10),
      systems: group('os', 10),
      devices: group('device', 15),
      languages: group('language', 10),
      country_choices: group('country_choice', 250).map((row) => row.label),
    };
  }

  async people(query: PeopleQueryDto) {
    // The dates are not used by this list, but the shared start of the query needs them.
    const params = this.params({ from: '2026-01-01', to: '2026-01-01', days: 1 }, 'UTC', query);
    const offset = query.offset ?? 0;
    const rows = await this.database.query<{ total: number } & Record<string, unknown>>(PEOPLE_SQL, [
      ...params,
      query.search?.trim().toLowerCase() || null,
      offset,
      query.kind ?? null,
    ]);
    const total = rows[0]?.total ?? 0;
    return {
      items: rows.map(({ total: _total, ...row }) => row),
      total,
      next_offset: offset + rows.length < total ? offset + rows.length : null,
    };
  }

  async person({ kind, id }: PersonParamsDto) {
    const team = this.team();
    const column = kind === 'user' ? 'user_id' : 'anonymous_id';
    const [found, phones, timeline] = await Promise.all([
      kind === 'user' ? this.database.query(ACCOUNT_SQL, [id, team.domains, team.emails]) : this.database.query(GUEST_SQL, [id]),
      this.database.query(phonesSql(column), [id]),
      this.database.query(timelineSql(column), [id]),
    ]);
    if (!found[0]) {
      throw new ApiException(404, ErrorCode.NOT_FOUND, 'This person was not found. The account may have been deleted, or the phone has signed in since.');
    }
    return { ...found[0], phones, timeline };
  }

  /** Leaves a tester out of the numbers, or counts them again. Nothing they did is deleted. */
  async mark({ kind, id }: PersonParamsDto, isTest: boolean): Promise<void> {
    await this.database.query(
      isTest
        ? 'insert into public.analytics_test_marks (kind, id) values ($1, $2) on conflict do nothing'
        : 'delete from public.analytics_test_marks where kind = $1 and id = $2',
      [kind, id],
    );
  }
}

@ApiTags('Admin: activity')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Only accounts with the admin role.' })
@UseGuards(AdminGuard)
@Controller('admin/activity')
export class AdminActivityController {
  constructor(private readonly activity: ActivityService) {}

  @Get()
  @ApiOperation({ summary: 'What people do in the app, and sales, for a period', description: 'Compared with the period of the same length just before. Team and testers are left out unless include_team is true.' })
  overview(@Query() query: ActivityQueryDto) {
    return this.activity.overview(query);
  }

  @Get('people')
  @ApiOperation({ summary: 'Accounts and guests, most recently active first', description: '50 per page. A guest is a phone that never signed in.' })
  people(@Query() query: PeopleQueryDto) {
    return this.activity.people(query);
  }

  @Get('people/:kind/:id')
  @ApiOperation({ summary: 'One person: phones, place, cart, wishlist and what they did, newest first', description: 'Never includes photos, scan findings, questionnaire answers, diary text or card details.' })
  person(@Param() person: PersonParamsDto) {
    return this.activity.person(person);
  }

  @Post('people/:kind/:id/test')
  @HttpCode(204)
  @ApiOperation({ summary: 'Mark someone as a tester, or count them again' })
  mark(@Param() person: PersonParamsDto, @Body() body: TestMarkDto): Promise<void> {
    return this.activity.mark(person, body.is_test);
  }
}

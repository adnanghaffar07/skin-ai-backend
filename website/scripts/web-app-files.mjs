/**
 * The files the web app's face scan needs, only when the web app is on (see web-app-switch.mjs).
 * before: puts the scan engine (WebAssembly, from its npm package) in public/.
 * after:  keeps only its compressed copies, as one uncompressed file is over Vercel's 4.5 MB reply limit; the server
 *         sends them with Content-Encoding: br. With the web app off, everything that belongs to it is removed from out/.
 */
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompress, constants } from 'node:zlib';
import { promisify } from 'node:util';
import { webAppMode } from '../web-app-switch.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const off = webAppMode() === 'off';
const step = process.argv[2];

if (step === 'before') {
  const target = join(root, 'public/litert-wasm');
  rmSync(target, { recursive: true, force: true });
  if (!off) cpSync(join(root, 'node_modules/@litertjs/core/wasm'), target, { recursive: true });
} else if (off) {
  const pictures = ['demo-scan-2.webp', 'demo-scan-3.webp', 'demo-scan-4.webp', 'demo-scan-5.webp', 'question-1-hero-crop.png'].map(name => `images/${name}`);
  for (const name of ['models', 'litert-wasm', 'badges', ...pictures]) rmSync(join(root, 'out', name), { recursive: true, force: true });
} else {
  const dir = join(root, 'out/litert-wasm');
  if (!existsSync(dir)) throw new Error('The scan engine is missing from the build.');
  await Promise.all(
    readdirSync(dir)
      .filter(name => name.endsWith('.wasm'))
      .map(async name => {
        const file = join(dir, name);
        const small = await promisify(brotliCompress)(readFileSync(file), { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } });
        if (small.length > 4_000_000) throw new Error(`${name} is ${small.length} bytes compressed: too large for the server to send.`);
        writeFileSync(`${file}.br`, small);
        rmSync(file);
      }),
  );
}

import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, relative, sep } from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { DEFAULT_SUPABASE_URL } from '../config/env.validation.js';

/**
 * Serves the website (www.claraskin.ai) built from `website/` into `public/` by `npm run build:website`.
 *
 * On Vercel the NestJS preset sends every request to this function, the CDN does not serve `public/`, so the API serves
 * the pages itself. Every API route lives under /api, so the two never meet. The folder is found from the directory
 * the server runs in (the project root, locally and on Vercel). Nothing here may stop the API from starting: when the
 * folder is missing, requests simply go on to the API.
 */
const SITE_DIR = join(process.cwd(), 'public');

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
};

/** The page's own scripts and styles only; images may come from the site itself. */
const PAGE_POLICY =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

/** The web app's pages (website/app/(app)), by the first part of their address. The build leaves them out while it is off. */
const APP_FOLDERS = new Set(['start', 'sign-in', 'sign-up', 'home', 'scan', 'shop', 'progress', 'routine', 'cart', 'orders', 'profile', 'diary', 'notifications']);

/**
 * What the web app needs on top of that: Supabase (sign-in and photo uploads), Stripe's card form, Google's sign-in
 * button, product photos from the shops' own servers, and WebAssembly for the face scan. Same addresses as Stripe's and
 * Google's own instructions.
 */
export function appPolicy(supabaseUrl: string): string {
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://js.stripe.com https://*.js.stripe.com https://accounts.google.com/gsi/client",
    "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob:",
    "font-src 'self' data:",
    `connect-src 'self' data: blob: ${new URL(supabaseUrl).origin} https://api.stripe.com https://accounts.google.com/gsi/`,
    'frame-src https://js.stripe.com https://*.js.stripe.com https://hooks.stripe.com https://accounts.google.com/gsi/',
    "worker-src 'self' blob:",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

/** The file for a URL path, or null when there is none (or the path tries to leave the site folder). */
export function siteFile(urlPath: string, root = SITE_DIR): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath.split('?')[0]);
  } catch {
    return null;
  }
  const inside = normalize(decoded).replace(/^([/\\])+/, '');
  if (inside.split(sep).includes('..')) {
    return null;
  }
  const base = join(root, inside);
  if (!base.startsWith(root)) {
    return null;
  }
  // "/" and "/privacy/" are folders with an index.html; "/privacy" without the slash finds the same page.
  const candidates = [base, join(base, 'index.html'), `${base}.html`];
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

type Page = { file: string; status: number; head: boolean; policy: string | null };

function send(response: Response, { file, status, head, policy }: Page): void {
  // The scan engine is kept only compressed (website/scripts/web-app-files.mjs): Vercel refuses replies over 4.5 MB.
  const compressed = file.endsWith('.br');
  const type = TYPES[extname(compressed ? file.slice(0, -3) : file).toLowerCase()] ?? 'application/octet-stream';
  if (compressed) {
    response.setHeader('Content-Encoding', 'br');
    response.setHeader('Vary', 'Accept-Encoding');
  }
  response.status(status);
  response.setHeader('Content-Type', type);
  // Next's hashed files never change; pages are re-checked so a deploy shows at once.
  const hashed = file.includes(`${sep}_next${sep}static${sep}`);
  // The face scan's engine and models are megabytes and change only with a new release of them.
  const scan = file.includes(`${sep}litert-wasm${sep}`) || file.includes(`${sep}models${sep}`);
  response.setHeader(
    'Cache-Control',
    hashed ? 'public, max-age=31536000, immutable' : scan ? 'public, max-age=86400' : 'public, max-age=0, s-maxage=300, must-revalidate',
  );
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (type.startsWith('text/html')) {
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Permissions-Policy', `camera=(${policy ? 'self' : ''}), microphone=(), geolocation=()`);
    response.setHeader('Content-Security-Policy', policy ?? PAGE_POLICY);
  }
  if (head) {
    response.end();
    return;
  }
  response.end(readFileSync(file));
}

/** Answers GET and HEAD for anything outside /api from the built website; everything else goes on to the API. */
export function websiteMiddleware(root = SITE_DIR, supabaseUrl = DEFAULT_SUPABASE_URL) {
  const forApp = appPolicy(supabaseUrl);
  return (request: Request, response: Response, next: NextFunction): void => {
    const path = request.path;
    if ((request.method !== 'GET' && request.method !== 'HEAD') || path === '/api' || path.startsWith('/api/')) {
      next();
      return;
    }
    if (!existsSync(root)) {
      next();
      return;
    }
    try {
      const head = request.method === 'HEAD';
      const file = siteFile(path, root) ?? (path.endsWith('.wasm') ? siteFile(`${path}.br`, root) : null);
      if (file) {
        const policy = APP_FOLDERS.has(relative(root, file).split(sep)[0]) ? forApp : null;
        send(response, { file, status: 200, head, policy });
        return;
      }
      const notFound = join(root, '404.html');
      if (existsSync(notFound)) {
        send(response, { file: notFound, status: 404, head, policy: null });
        return;
      }
    } catch {
      // A website problem never takes the API down: the request goes on as if there were no website.
      if (response.headersSent) {
        return;
      }
    }
    next();
  };
}

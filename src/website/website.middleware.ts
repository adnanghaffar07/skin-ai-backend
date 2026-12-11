import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import type { NextFunction, Request, Response } from 'express';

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
};

/** The page's own scripts and styles only; images may come from the site itself. */
const PAGE_POLICY =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

/** The file for a URL path, or null when there is none (or the path tries to leave the site folder). */
export function siteFile(urlPath: string, root = SITE_DIR): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath.split('?')[0]);
  } catch {
    return null;
  }
  const relative = normalize(decoded).replace(/^([/\\])+/, '');
  if (relative.split(sep).includes('..')) {
    return null;
  }
  const base = join(root, relative);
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

function send(response: Response, file: string, status: number, head: boolean): void {
  const type = TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
  response.status(status);
  response.setHeader('Content-Type', type);
  // Next's hashed files never change; pages are re-checked so a deploy shows at once.
  const hashed = file.includes(`${sep}_next${sep}static${sep}`);
  response.setHeader(
    'Cache-Control',
    hashed ? 'public, max-age=31536000, immutable' : 'public, max-age=0, s-maxage=300, must-revalidate',
  );
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (type.startsWith('text/html')) {
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    response.setHeader('Content-Security-Policy', PAGE_POLICY);
  }
  if (head) {
    response.end();
    return;
  }
  response.end(readFileSync(file));
}

/** Answers GET and HEAD for anything outside /api from the built website; everything else goes on to the API. */
export function websiteMiddleware(root = SITE_DIR) {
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
      const file = siteFile(path, root);
      if (file) {
        send(response, file, 200, head);
        return;
      }
      const notFound = join(root, '404.html');
      if (existsSync(notFound)) {
        send(response, notFound, 404, head);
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

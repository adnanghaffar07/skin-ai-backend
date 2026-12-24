import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { siteFile, websiteMiddleware } from './website.middleware.js';

function site(): string {
  const root = mkdtempSync(join(tmpdir(), 'site-'));
  writeFileSync(join(root, 'index.html'), '<h1>Clara</h1>');
  writeFileSync(join(root, '404.html'), 'missing');
  mkdirSync(join(root, 'privacy'));
  writeFileSync(join(root, 'privacy', 'index.html'), 'privacy');
  mkdirSync(join(root, '_next', 'static'), { recursive: true });
  writeFileSync(join(root, '_next', 'static', 'app.js'), 'x');
  mkdirSync(join(root, 'scan', 'face'), { recursive: true });
  writeFileSync(join(root, 'scan', 'face', 'index.html'), 'scan');
  mkdirSync(join(root, 'litert-wasm'));
  writeFileSync(join(root, 'litert-wasm', 'engine.wasm.br'), 'small');
  return root;
}

function run(root: string, method: string, path: string) {
  const headers: Record<string, string> = {};
  const result = { status: 0, body: '', next: false, headers };
  const response = {
    status(code: number) { result.status = code; return this; },
    setHeader(key: string, value: string) { headers[key] = value; },
    end(body?: Buffer) { result.body = body ? body.toString() : ''; },
  };
  websiteMiddleware(root)({ method, path } as never, response as never, () => { result.next = true; });
  return result;
}

describe('website', () => {
  const root = site();

  it('serves the home page and folder pages, with or without the slash', () => {
    expect(run(root, 'GET', '/').body).toBe('<h1>Clara</h1>');
    expect(run(root, 'GET', '/privacy/').body).toBe('privacy');
    expect(run(root, 'GET', '/privacy').body).toBe('privacy');
    expect(run(root, 'GET', '/').headers['Content-Type']).toContain('text/html');
  });

  it('caches hashed files for a year and pages briefly', () => {
    expect(run(root, 'GET', '/_next/static/app.js').headers['Cache-Control']).toContain('immutable');
    expect(run(root, 'GET', '/').headers['Cache-Control']).toContain('max-age=0');
  });

  it('answers unknown pages with the site 404 page', () => {
    const missing = run(root, 'GET', '/nope');
    expect(missing.status).toBe(404);
    expect(missing.body).toBe('missing');
  });

  it('leaves /api and non-GET requests to the API', () => {
    expect(run(root, 'GET', '/api/v1/health').next).toBe(true);
    expect(run(root, 'GET', '/api').next).toBe(true);
    expect(run(root, 'POST', '/').next).toBe(true);
  });

  it('opens the camera, Stripe, Google and Supabase to the web app pages only', () => {
    const app = run(root, 'GET', '/scan/face/').headers;
    expect(app['Permissions-Policy']).toContain('camera=(self)');
    for (const allowed of ["'wasm-unsafe-eval'", 'https://js.stripe.com', 'https://accounts.google.com/gsi/client', 'supabase.co', "frame-ancestors 'none'"]) {
      expect(app['Content-Security-Policy']).toContain(allowed);
    }
    for (const path of ['/', '/privacy/', '/nope']) {
      const page = run(root, 'GET', path).headers;
      expect(page['Permissions-Policy']).toContain('camera=()');
      expect(page['Content-Security-Policy']).not.toMatch(/stripe|google|supabase|wasm/);
    }
  });

  it('sends the scan engine from its compressed copy', () => {
    const engine = run(root, 'GET', '/litert-wasm/engine.wasm');
    expect(engine).toMatchObject({ status: 200, body: 'small' });
    expect(engine.headers).toMatchObject({ 'Content-Type': 'application/wasm', 'Content-Encoding': 'br' });
    expect(run(root, 'GET', '/_next/static/app.js').headers).not.toHaveProperty('Content-Encoding');
  });

  it('never reads files outside the site folder', () => {
    expect(siteFile('/../package.json', root)).toBeNull();
    expect(siteFile('/%2e%2e/package.json', root)).toBeNull();
  });
});

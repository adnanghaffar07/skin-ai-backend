import { Script } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { AdminPageController } from './admin-page.controller.js';
import { adminPage } from './admin-page.html.js';

function capture() {
  const headers: Record<string, string> = {};
  let html = '';
  const response = {
    setHeader: (name: string, value: string) => (headers[name] = value),
    status: vi.fn().mockReturnThis(),
    type: vi.fn().mockReturnThis(),
    send: (body: string) => (html = body),
  };
  return { response: response as unknown as Response, headers, html: () => html };
}

const config = { get: (key: string) => ({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' })[key] };

describe('team orders page', () => {
  it('lets only its own script run, talks only to this API and Supabase, and is never cached or framed', () => {
    const page = capture();
    new AdminPageController(config as unknown as ConfigService).page(page.response);
    const nonce = /<script nonce="([^"]+)">/.exec(page.html())![1];
    const policy = page.headers['Content-Security-Policy']!;
    expect(policy).toContain(`script-src 'nonce-${nonce}'`);
    expect(policy).toContain("connect-src 'self' https://x.supabase.co");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("img-src 'self' https:");
    expect(page.headers['Cache-Control']).toBe('no-store');
    expect(page.headers['X-Robots-Tag']).toBe('noindex, nofollow');
    expect(page.html()).toContain('"key":"sb_publishable_test"');
  });

  it('puts the settings in as data that cannot close the script tag', () => {
    const html = adminPage('n', 'https://x.supabase.co/</script><script>alert(1)</script>', 'k');
    expect(html).not.toContain('</script><script>alert(1)');
    expect(html).toContain('\\u003c/script>');
  });

  it('has a script that parses, and never writes order values as HTML', () => {
    const script = /<script nonce="n">([\s\S]*)<\/script><\/body>/.exec(adminPage('n', 'https://x.supabase.co', 'k'))![1]!;
    expect(() => new Script(script)).not.toThrow();
    expect(script).not.toContain('innerHTML');
    expect(script).not.toContain('insertAdjacentHTML');
    // Store links are only made into links when they are https.
    expect(script).toContain('/^https:\\/\\/[^\\s"\'<>]+$/.test(i.retailer_url)');
  });

  it('shows the team the out-of-stock inventory, with store links only when https', () => {
    const page = adminPage('n', 'https://x.supabase.co', 'k');
    expect(page).toContain('<h2 class="title">Out of stock</h2>');
    expect(page).toContain('id="stockRows"');
    const script = /<script nonce="n">([\s\S]*)<\/script><\/body>/.exec(page)![1]!;
    expect(script).toContain("api('/admin/inventory/out-of-stock')");
    expect(script).toContain('httpsUrl(p.retailer_url)');
    expect(script).toContain('loadStock();');
  });
});

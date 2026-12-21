import type { Request, Response } from 'express';
import { maintenance } from './maintenance.middleware.js';

function run(on: boolean, path: string) {
  const next = vi.fn();
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  maintenance(on)({ path, header: () => 'r1' } as unknown as Request, { setHeader: vi.fn(), status } as unknown as Response, next);
  return { passed: next.mock.calls.length === 1, status, json };
}

describe('maintenance', () => {
  it('lets everything through when it is off', () => {
    expect(run(false, '/api/v1/orders').passed).toBe(true);
  });

  it.each(['/api/v1/orders', '/api/v1/payments/stripe/webhook', '/api/v1/cron/daily', '/api/v1/healthy'])('answers 503 for %s when it is on', (path) => {
    const result = run(true, path);
    expect(result.passed).toBe(false);
    expect(result.status).toHaveBeenCalledWith(503);
    expect(result.json).toHaveBeenCalledWith(expect.objectContaining({ code: 'MAINTENANCE', requestId: 'r1' }));
  });

  it.each(['/api/v1/health', '/api/v1/app-config', '/api/v1/legal/terms', '/', '/api/docs'])('keeps %s open', (path) => {
    expect(run(true, path).passed).toBe(true);
  });
});

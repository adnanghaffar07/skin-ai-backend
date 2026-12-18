import { createServer, type AddressInfo, type Socket } from 'node:net';
import pg from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { isSupabaseHost, retryConnectTimeout, withoutSslParams } from './database.service.js';

describe('database connection settings', () => {
  it('drops SSL parameters from the URL so the pool options decide, and keeps the rest', () => {
    expect(
      withoutSslParams('postgresql://clara_api.ref:p4ss@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require&application_name=clara'),
    ).toBe('postgresql://clara_api.ref:p4ss@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?application_name=clara');
    expect(withoutSslParams('postgresql://u:p@localhost:5432/db')).toBe('postgresql://u:p@localhost:5432/db');
  });

  it('recognises both the direct Supabase host and the pooler', () => {
    expect(isSupabaseHost('postgresql://u:p@db.abc.supabase.co:5432/postgres')).toBe(true);
    expect(isSupabaseHost('postgresql://u:p@aws-0-ap-south-1.pooler.supabase.com:6543/postgres')).toBe(true);
    expect(isSupabaseHost('postgresql://u:p@localhost:5432/db')).toBe(false);
  });
});

describe('retryConnectTimeout', () => {
  it.each(['timeout exceeded when trying to connect', 'Connection terminated due to connection timeout', 'timeout expired'])(
    'tries once more after "%s"',
    async (message) => {
      const attempt = vi.fn().mockRejectedValueOnce(new Error(message)).mockResolvedValueOnce('ok');
      await expect(retryConnectTimeout(attempt)).resolves.toBe('ok');
      expect(attempt).toHaveBeenCalledTimes(2);
    },
  );

  it('gives up after the second timeout', async () => {
    const attempt = vi.fn().mockRejectedValue(new Error('timeout expired'));
    await expect(retryConnectTimeout(attempt)).rejects.toThrow('timeout expired');
    expect(attempt).toHaveBeenCalledTimes(2);
  });

  it('never repeats a query that may have reached the database', async () => {
    for (const message of ['Connection terminated unexpectedly', 'Query read timeout', 'duplicate key value']) {
      const attempt = vi.fn().mockRejectedValue(new Error(message));
      await expect(retryConnectTimeout(attempt)).rejects.toThrow(message);
      expect(attempt).toHaveBeenCalledTimes(1);
    }
  });

  it('recognises the real error when a server accepts the connection and never answers', async () => {
    const sockets: Socket[] = [];
    const server = createServer((socket) => {
      socket.on('error', () => undefined);
      sockets.push(socket);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    const pool = new pg.Pool({ host: '127.0.0.1', port, user: 'u', password: 'p', database: 'd', ssl: false, max: 1, connectionTimeoutMillis: 100 });
    try {
      await expect(retryConnectTimeout(() => pool.query('select 1'))).rejects.toThrow(/timeout/);
      expect(sockets).toHaveLength(2);
    } finally {
      await pool.end();
      sockets.forEach((socket) => socket.destroy());
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

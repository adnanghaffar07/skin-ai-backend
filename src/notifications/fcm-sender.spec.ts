import { generateKeyPairSync } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { decodeJwt, decodeProtectedHeader } from 'jose';
import { describe, expect, it, vi } from 'vitest';
import type { DatabaseService } from '../database/database.service.js';
import { FcmSender, isDeadToken, readServiceAccount } from './fcm-sender.js';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const account = {
  type: 'service_account',
  project_id: 'clara-test',
  private_key_id: 'kid-1',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  client_email: 'push@clara-test.iam.gserviceaccount.com',
  token_uri: 'https://oauth2.googleapis.com/token',
};
const message = { title: 'Back in stock', body: 'Hello', data: { type: 'stock', product_id: 'p1' } };

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function setup(env: string | undefined, fcm: (call: number) => Response = () => json(200, { name: 'projects/clara-test/messages/1' })) {
  const database = { query: vi.fn(async () => []) };
  const sender = new FcmSender({ get: () => env } as unknown as ConfigService, database as unknown as DatabaseService);
  let fcmCalls = 0;
  const fetch = vi.fn(async (url: string, _init?: RequestInit) =>
    url.startsWith('https://oauth2.googleapis.com') ? json(200, { access_token: 'ya29.test', expires_in: 3600 }) : fcm(fcmCalls++),
  );
  sender.fetch = fetch as unknown as typeof globalThis.fetch;
  let clock = Date.parse('2026-12-11T12:00:00Z');
  sender.now = () => clock;
  return { sender, fetch, database, advance: (ms: number) => (clock += ms) };
}

const tokenCalls = (fetch: ReturnType<typeof vi.fn>) => fetch.mock.calls.filter(([url]) => String(url).includes('oauth2')).length;

describe('FCM service account', () => {
  it('reads raw JSON or base64, and refuses anything else without throwing', () => {
    expect(readServiceAccount(JSON.stringify(account))?.project_id).toBe('clara-test');
    expect(readServiceAccount(Buffer.from(JSON.stringify(account)).toString('base64'))?.client_email).toBe(account.client_email);
    expect(readServiceAccount(JSON.stringify({ ...account, private_key: 'line1\\nline2' }))?.private_key).toBe('line1\nline2');
    expect(readServiceAccount(undefined)).toBeNull();
    expect(readServiceAccount('not json')).toBeNull();
    expect(readServiceAccount(JSON.stringify({ project_id: 'x' }))).toBeNull();
  });
});

describe('FCM sender', () => {
  it('is disabled without FIREBASE_SERVICE_ACCOUNT and sends nothing', async () => {
    const { sender, fetch } = setup(undefined);
    expect(sender.enabled).toBe(false);
    await expect(sender.send('tok', message)).resolves.toBe('failed');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('signs an RS256 service-account JWT and sends the v1 message with Android and APNs settings', async () => {
    const { sender, fetch } = setup(JSON.stringify(account));
    expect(sender.enabled).toBe(true);
    await expect(sender.send('device-token', message)).resolves.toBe('sent');

    const [tokenUrl, tokenInit] = fetch.mock.calls[0];
    expect(tokenUrl).toBe('https://oauth2.googleapis.com/token');
    const form = new URLSearchParams(tokenInit!.body as string);
    expect(form.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer');
    const assertion = form.get('assertion')!;
    expect(decodeProtectedHeader(assertion)).toMatchObject({ alg: 'RS256', kid: 'kid-1' });
    expect(decodeJwt(assertion)).toMatchObject({
      iss: account.client_email,
      aud: 'https://oauth2.googleapis.com/token',
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
    });

    const [sendUrl, sendInit] = fetch.mock.calls[1];
    expect(sendUrl).toBe('https://fcm.googleapis.com/v1/projects/clara-test/messages:send');
    expect((sendInit!.headers as Record<string, string>).Authorization).toBe('Bearer ya29.test');
    expect(JSON.parse(sendInit!.body as string)).toEqual({
      message: {
        token: 'device-token',
        notification: { title: 'Back in stock', body: 'Hello' },
        data: { type: 'stock', product_id: 'p1' },
        android: { priority: 'high', notification: { channel_id: 'shopping' } },
        apns: { payload: { aps: { sound: 'default' } } },
      },
    });
  });

  it('reuses the access token until 5 minutes before it expires', async () => {
    const { sender, fetch, advance } = setup(JSON.stringify(account));
    await sender.send('a', message);
    advance(50 * 60 * 1000);
    await sender.send('b', message);
    expect(tokenCalls(fetch)).toBe(1);
    advance(6 * 60 * 1000); // 56 minutes after: inside the last 5 minutes of the hour
    await sender.send('c', message);
    expect(tokenCalls(fetch)).toBe(2);
  });

  it('gets a fresh access token once when FCM answers 401', async () => {
    const { sender, fetch } = setup(JSON.stringify(account), call => (call === 0 ? json(401, { error: { status: 'UNAUTHENTICATED' } }) : json(200, {})));
    await expect(sender.send('a', message)).resolves.toBe('sent');
    expect(tokenCalls(fetch)).toBe(2);
  });

  it('deletes the device when FCM says the token is dead', async () => {
    const unregistered = { error: { code: 404, status: 'NOT_FOUND', message: 'Requested entity was not found.', details: [{ '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError', errorCode: 'UNREGISTERED' }] } };
    const { sender, database } = setup(JSON.stringify(account), () => json(404, unregistered));
    await expect(sender.send('dead-token', message)).resolves.toBe('invalid');
    expect(database.query).toHaveBeenCalledWith('delete from public.push_devices where token = $1', ['dead-token']);
  });

  it('keeps the device when the failure is not about the token', async () => {
    const { sender, database } = setup(JSON.stringify(account), () => json(503, { error: { status: 'UNAVAILABLE' } }));
    await expect(sender.send('tok', message)).resolves.toBe('failed');
    expect(database.query).not.toHaveBeenCalled();
  });

  it('reports a network failure without throwing', async () => {
    const { sender } = setup(JSON.stringify(account), () => {
      throw new Error('offline');
    });
    await expect(sender.send('tok', message)).resolves.toBe('failed');
  });

  it('tells dead tokens from other errors', () => {
    const fcmDetail = (errorCode: string) => [{ '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError', errorCode }];
    expect(isDeadToken({ status: 'NOT_FOUND', details: fcmDetail('UNREGISTERED') })).toBe(true);
    expect(isDeadToken({ status: 'NOT_FOUND', details: fcmDetail('NOT_FOUND') })).toBe(true);
    expect(isDeadToken({ status: 'INVALID_ARGUMENT', message: 'The registration token is not a valid FCM registration token', details: fcmDetail('INVALID_ARGUMENT') })).toBe(true);
    // A bad message, or a wrong project (no FCM detail), must not wipe devices.
    expect(isDeadToken({ status: 'INVALID_ARGUMENT', message: "Invalid value at 'message.data[0].value'", details: fcmDetail('INVALID_ARGUMENT') })).toBe(false);
    expect(isDeadToken({ status: 'NOT_FOUND', message: 'Requested entity was not found.' })).toBe(false);
    expect(isDeadToken({ status: 'PERMISSION_DENIED' })).toBe(false);
    expect(isDeadToken(undefined)).toBe(false);
  });
});

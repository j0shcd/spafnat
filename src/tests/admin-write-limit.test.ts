// @vitest-environment node
import { SignJWT } from 'jose';
import { afterEach, expect, it, vi } from 'vitest';
import { onRequest } from '../../functions/api/admin/_middleware';

afterEach(() => vi.useRealTimers());

it('allows a full photo correction cycle, then throttles writes across sessions on this isolate', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const secret = 'synthetic-test-key-for-admin-middleware';
  const sign = (id: string) => new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setJti(id)
    .setExpirationTime('1h')
    .sign(new TextEncoder().encode(secret));
  const first = await sign('first');
  const other = await sign('other');
  const env = {
    JWT_SECRET: secret,
    SPAF_KV: { get: async (key: string) => key === 'session:revoked' ? null : '1' },
  };
  const next = vi.fn(async () => new Response(null, { status: 204 }));
  const call = (token: string, method = 'POST', route = 'upload') => onRequest({
    request: new Request('https://example.test/api/admin/' + route, {
      method, headers: { Authorization: 'Bearer ' + token },
    }),
    env, next,
  } as unknown as Parameters<typeof onRequest>[0]);

  expect((await call(await sign('revoked'))).status).toBe(401);
  for (const route of ['upload', 'delete-photo', 'upload']) {
    for (let i = 0; i < 180; i++) expect((await call(first, 'POST', route)).status).toBe(204);
  }
  for (let i = 0; i < 59; i++) expect((await call(first, 'POST', 'delegations/save')).status).toBe(204);

  const race = await Promise.all([call(first), call(other, 'POST', 'delete-photo')]);
  expect(race.map(r => r.status).sort()).toEqual([204, 429]);
  expect(race.find(r => r.status === 429)?.headers.get('X-SPAF-Write')).toBe('not-started');
  expect(next).toHaveBeenCalledTimes(600);
  expect((await call(other, 'GET', 'files')).status).toBe(204);
  vi.advanceTimersByTime(999);
  expect((await call(first)).headers.get('Retry-After')).toBe('1');
  vi.advanceTimersByTime(1);
  expect((await call(other)).status).toBe(204);
  expect((await call(first)).status).toBe(429);
});

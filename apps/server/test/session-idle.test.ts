// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SHARED DEVICE FORGETS YOU. A session signed in on one lasts two minutes
 * untouched and dies with the browser, through 2FA and a password change. A
 * person working steadily is never timed out, and everybody else keeps the
 * server's own limit. On every meta engine.
 */
import { rolesRepo, sessionsRepo, usersRepo, type MetaDb, type User } from '@adminium/meta';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildServer, type AdminiumServer } from '../src/app.js';
import { SESSION_IDLE_TTL_MS, SHARED_DEVICE_IDLE_MS, rotateSession, sessionIdleMs, sessionTouchInterval } from '../src/auth/sessions.js';
import { ADMIN_PASSWORD, adminPasswordHash, enable2fa, login, sessionCookie, totpCode } from './auth-helpers.js';
import { makeEnv } from './helpers.js';
import { META_ENGINES, type MetaEngine, type MetaHandle } from './meta-dialects.js';

let handle: MetaHandle | undefined;
let app: AdminiumServer | undefined;

afterEach(async () => {
  vi.restoreAllMocks();
  await app?.close();
  await handle?.destroy();
  app = undefined;
  handle = undefined;
});

async function build(engine: MetaEngine): Promise<{ app: AdminiumServer; meta: MetaDb; user: User }> {
  handle = await engine.make();
  const { meta } = handle;
  const user = await usersRepo(meta).create({ email: 'tablet@example.test', name: 'Tablet', passwordHash: await adminPasswordHash() });
  await rolesRepo(meta).assignToUser(user.id, (await rolesRepo(meta).findBySlug('viewer'))!.id);
  app = await buildServer({ env: makeEnv(), logger: false, metaDb: meta });
  await app.ready();
  return { app, meta, user };
}

const alive = async (server: AdminiumServer, cookie: string): Promise<number> => (await server.inject({ method: 'GET', url: '/api/v1/auth/session', headers: { cookie } })).statusCode;
const at = (time: number) => vi.spyOn(Date, 'now').mockReturnValue(time);

describe('the numbers', () => {
  it('writes last-seen often enough for a short limit, and no more than usual otherwise', () => {
    expect(sessionTouchInterval({ idleMs: SHARED_DEVICE_IDLE_MS })).toBe(30_000);
    expect(sessionTouchInterval({ idleMs: null })).toBe(60_000);
    expect(sessionTouchInterval({ idleMs: 3_600_000 })).toBe(60_000);
    expect(sessionIdleMs({ idleMs: null })).toBe(SESSION_IDLE_TTL_MS);
  });
});

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a session's own idle limit (${engine.name})`, () => {
    it('a shared device: no lasting cookie, and two minutes untouched ends it', async () => {
      const h = await build(engine);
      const start = Date.now();
      at(start);
      const { res, cookie } = await login(h.app, h.user.email, ADMIN_PASSWORD, { sharedDevice: true, remember: true });
      expect(res.statusCode, res.body).toBe(200);
      expect(String(res.headers['set-cookie'])).not.toMatch(/Max-Age=/i);
      at(start + SHARED_DEVICE_IDLE_MS - 1);
      expect(await alive(h.app, cookie!)).toBe(200);
      at(start + 2 * SHARED_DEVICE_IDLE_MS);
      expect(await alive(h.app, cookie!)).toBe(401);
    });

    it('somebody working steadily is never timed out', async () => {
      const h = await build(engine);
      const start = Date.now();
      at(start);
      const { cookie } = await login(h.app, h.user.email, ADMIN_PASSWORD, { sharedDevice: true });
      for (let step = 1; step <= 8; step += 1) {
        at(start + step * 70_000);
        expect(await alive(h.app, cookie!), `step ${String(step)}`).toBe(200);
      }
    });

    it('everybody else keeps the server\'s limit', async () => {
      const h = await build(engine);
      const start = Date.now();
      at(start);
      const { cookie } = await login(h.app, h.user.email);
      at(start + 3 * SHARED_DEVICE_IDLE_MS);
      expect(await alive(h.app, cookie!)).toBe(200);
      const row = (await sessionsRepo(h.meta).listForUser(h.user.id))[0]!;
      expect(row.idleMs ?? null).toBeNull();
    });

    it('survives the 2FA step', async () => {
      const h = await build(engine);
      const first = await login(h.app, h.user.email);
      const { secret } = await enable2fa(h.app, first.cookie!);
      const challenged = await login(h.app, h.user.email, ADMIN_PASSWORD, { sharedDevice: true });
      expect(challenged.res.statusCode).toBe(202);
      const token = (challenged.res.json() as { data: { challengeToken: string } }).data.challengeToken;
      const verified = await h.app.inject({ method: 'POST', url: '/api/v1/auth/2fa/verify', payload: { challengeToken: token, code: totpCode(secret) } });
      expect(verified.statusCode, verified.body).toBe(200);
      expect(String(verified.headers['set-cookie'])).not.toMatch(/Max-Age=/i);
      const rows = await sessionsRepo(h.meta).listForUser(h.user.id);
      expect(rows.some((row) => row.idleMs !== null && Number(row.idleMs) === SHARED_DEVICE_IDLE_MS && row.revokedAt === null && row.expiresAt - row.createdAt > 300_000)).toBe(true);
    });

    it('survives a password change and a rotation', async () => {
      const h = await build(engine);
      const { cookie } = await login(h.app, h.user.email, ADMIN_PASSWORD, { sharedDevice: true });
      const changed = await h.app.inject({ method: 'POST', url: '/api/v1/auth/password/change', headers: { cookie: cookie! }, payload: { currentPassword: ADMIN_PASSWORD, newPassword: 'Correct-Horse-Battery-9!' } });
      expect(changed.statusCode, changed.body).toBe(200);
      const next = sessionCookie(changed.headers['set-cookie']);
      expect(await alive(h.app, next)).toBe(200);
      const live = (await sessionsRepo(h.meta).listForUser(h.user.id)).find((row) => row.revokedAt === null)!;
      expect(Number(live.idleMs)).toBe(SHARED_DEVICE_IDLE_MS);
      const rotated = await rotateSession(h.meta, live);
      expect(Number((await sessionsRepo(h.meta).findById(rotated.session.id))!.idleMs)).toBe(SHARED_DEVICE_IDLE_MS);
    });

    it('a device timed out is off the list of your devices', async () => {
      const h = await build(engine);
      const start = Date.now();
      at(start);
      await login(h.app, h.user.email, ADMIN_PASSWORD, { sharedDevice: true });
      at(start + 3 * SHARED_DEVICE_IDLE_MS);
      const { cookie } = await login(h.app, h.user.email);
      const res = await h.app.inject({ method: 'GET', url: '/api/v1/auth/sessions', headers: { cookie: cookie! } });
      expect((res.json() as { data: { sessions: unknown[] } }).data.sessions).toHaveLength(1);
    });
  });
}

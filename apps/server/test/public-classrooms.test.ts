// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A CLASSROOM BEHIND ONE ADDRESS (LA17), AND THE PLAYERS A CUSTOMER PAGE MAY
 * FRAME (LA3), SET BY THE OWNER — on every engine this run can reach.
 *
 * The owner names a browser key's classrooms (an address and its seats); the
 * key's list shows them, the server's counts read them at once, the audit
 * keeps the change, and a server key or a revoked one takes none. The video
 * players switched on are a closed list: a name Adminium does not know is
 * refused, never framed.
 */
import { auditRepo, publicKeysRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { installInvoicing, invoicingManifest, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

describe.each(LEGS)('classrooms and video players — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let served: Served;
  let cookie: string;
  let keyId: string;
  const call = (method: 'GET' | 'PUT' | 'DELETE', url: string, payload?: unknown) =>
    served.composed.app.inject({ method, url: `/api/v1${url}`, headers: { cookie }, ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }) });

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, {
      ...invoicingManifest([{ ref: 'trailers', columns: [id, { ref: 'title', type: 'text', maxLength: 80 }] }]),
      publicAccess: [{ table: 'trailers', methods: ['GET'], select: ['id', 'title'] }],
    });
    keyId = (h.reply['publicAccess'] as { keyId: string }).keyId;
    served = await servePublic(h, keyId);
    await usersRepo(h.meta).create({ email: 'owner@school.dev', name: 'Owner', passwordHash: await adminPasswordHash() }).then(async (owner) =>
      rolesRepo(h.meta).assignToUser(owner.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id),
    );
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'owner@school.dev', password: ADMIN_PASSWORD } });
    cookie = sessionCookie(login.headers['set-cookie']);
  }, 120_000);

  afterAll(async () => {
    if (!available) return;
    await served.close();
    await h.close();
  });

  it.skipIf(!available)('names a key’s classrooms, shows them on the key, counts them at once and keeps the change in the audit', async () => {
    expect(served.composed.app.classroomSeatsAt('203.0.113.9')).toBeNull();
    const put = await call('PUT', `/public-keys/${keyId}/classrooms`, {
      classrooms: [
        { address: '203.0.113.9', seats: 30, label: 'Room A' },
        { address: '203.0.113.9', seats: 12 },
        { address: '2001:db8:5:6::1', seats: 40 },
      ],
    });
    expect(put.statusCode, put.body).toBe(200);
    const shown = (put.json() as { key: { classrooms: { address: string; seats: number; label: string | null }[] } }).key.classrooms;
    expect(shown).toHaveLength(2);
    expect(shown[0]).toEqual({ address: '203.0.113.9', seats: 30, label: 'Room A' });
    const listed = await call('GET', '/public-keys');
    expect(((listed.json() as { keys: { id: string; classrooms: unknown[] }[] }).keys.find((k) => k.id === keyId)?.classrooms ?? []).length).toBe(2);
    // The server's counts read them now, not at the next minute's reload.
    expect(served.composed.app.classroomSeatsAt('203.0.113.9')).toBe(30);
    expect(served.composed.app.classroomSeatsAt('2001:db8:5:6::99')).toBe(40);
    expect(served.composed.app.classroomSeatsAt('203.0.113.10')).toBeNull();
    // The store keeps them as the repo reads them, on every engine.
    expect((await publicKeysRepo(h.meta).listWithClassrooms()).map((k) => k.id)).toContain(keyId);
    const audit = await auditRepo(h.meta).list({ action: 'public-key.classrooms' });
    expect(JSON.stringify(audit)).toContain('203.0.113.9');
    // Taken away: no classroom left anywhere.
    expect((await call('PUT', `/public-keys/${keyId}/classrooms`, { classrooms: [] })).statusCode).toBe(200);
    expect(served.composed.app.classroomSeatsAt('203.0.113.9')).toBeNull();
    expect((await publicKeysRepo(h.meta).listWithClassrooms()).map((k) => k.id)).not.toContain(keyId);
  });

  it.skipIf(!available)('refuses a room of one, an address that is not one, and more rooms than a key keeps', async () => {
    for (const classrooms of [[{ address: '203.0.113.9', seats: 1 }], [{ address: 'school.example.com', seats: 30 }], Array.from({ length: 21 }, (_, i) => ({ address: `203.0.113.${String(i + 1)}`, seats: 2 }))]) {
      expect((await call('PUT', `/public-keys/${keyId}/classrooms`, { classrooms })).statusCode).toBe(422);
    }
    expect((await call('PUT', '/public-keys/pk_nothing/classrooms', { classrooms: [] })).statusCode).toBe(404);
  });

  it.skipIf(!available)('switches on only players Adminium knows, and says what each adds', async () => {
    const before = await call('GET', '/settings/media');
    expect(before.statusCode, before.body).toBe(200);
    expect((before.json() as { data: { players: string[] } }).data.players).toEqual([]);
    expect((await call('PUT', '/settings/media', { players: ['evil'] })).statusCode).toBe(422);
    expect((await call('PUT', '/settings/media', { players: ['vimeo'], extra: true })).statusCode).toBe(422);
    const on = await call('PUT', '/settings/media', { players: ['vimeo', 'vimeo'] });
    expect(on.statusCode, on.body).toBe(200);
    const data = (on.json() as { data: { players: string[]; known: { key: string; origins: string[] }[] } }).data;
    expect(data.players).toEqual(['vimeo']);
    expect(data.known.find((k) => k.key === 'vimeo')?.origins).toEqual(['https://player.vimeo.com']);
    expect(JSON.stringify(await auditRepo(h.meta).list({ action: 'settings.media.update' }))).toContain('vimeo');
    // A customer page frames Vimeo's player from now on, and only it; a staff page frames none.
    const customer = await served.composed.app.inject({ method: 'GET', url: '/apps/school/customer/' });
    const policy = String(customer.headers['content-security-policy'] ?? '');
    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("frame-src 'self' https://player.vimeo.com");
    expect(policy).toContain("media-src 'self' blob:");
    expect(policy).not.toContain('youtube');
    const staff = await served.composed.app.inject({ method: 'GET', url: '/apps/school/staff/' });
    expect(String(staff.headers['content-security-policy'] ?? '')).not.toContain('player.vimeo.com');
  });

  it.skipIf(!available)('gives a revoked key no classroom, and stops counting its rooms at once', async () => {
    const created = await call('PUT', `/public-keys/${keyId}/classrooms`, { classrooms: [{ address: '198.51.100.7', seats: 5 }] });
    expect(created.statusCode).toBe(200);
    expect((await call('DELETE', `/public-keys/${keyId}`)).statusCode).toBe(200);
    expect((await call('PUT', `/public-keys/${keyId}/classrooms`, { classrooms: [] })).statusCode).toBe(409);
    // A revoked key's rooms count no more.
    expect((await publicKeysRepo(h.meta).listWithClassrooms()).map((k) => k.id)).not.toContain(keyId);
    expect(served.composed.app.classroomSeatsAt('198.51.100.7')).toBeNull();
  });
});

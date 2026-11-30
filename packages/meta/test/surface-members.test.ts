// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Customer surfaces in the meta store (0155): the members of a surface's
 * group, and the surface a public session or sign-in link is on.
 *
 * Every bounded column is written at its full width on every available
 * engine: SQLite enforces no length, so only PostgreSQL and MySQL can say a
 * column is too narrow.
 */
import { describe, expect, it } from 'vitest';

import {
  ALL_MIGRATIONS,
  applyMigrations,
  connectionsRepo,
  CUSTOMER_SURFACE_NAME_MOST,
  manifestsRepo,
  publicChallengesRepo,
  publicKeysRepo,
  publicScopesRepo,
  publicSessionsRepo,
  settingsRepo,
  surfaceMembersRepo,
  type MetaDb,
} from '../src/index.js';
import { TEST_DIALECTS, type TestDb } from './helpers/db.js';

const crypto = { encrypt: (v: string) => v, decrypt: (v: string) => v };
const LONGEST_ID = `s${'a'.repeat(31)}`;
const LONGEST_EMAIL = `${'m'.repeat(64)}@${'d'.repeat(251)}.io`;
const LONGEST_HASH = 'h'.repeat(128);

async function installOf(meta: MetaDb): Promise<{ installId: string; connectionId: string }> {
  const connectionId = (await connectionsRepo(meta, crypto).create({ name: 'shop', engine: 'postgres', introspectDsn: 'postgres://ro@db.internal:5432/shop' })).id;
  const install = await manifestsRepo(meta, crypto).install({ manifestKey: 'maker', version: '1.0.0', kind: 'app', source: 'file', document: {}, connectionId, scopeKey: connectionId });
  return { installId: install.row.id, connectionId };
}

for (const dialect of TEST_DIALECTS.filter((d) => d.available)) {
  describe(`customer surfaces in the meta store [${dialect.name}]`, () => {
    const withDb = async (run: (meta: MetaDb) => Promise<void>) => {
      let db: TestDb | null = null;
      try {
        db = await dialect.make();
        await applyMigrations(db.meta.db, { dialect: db.meta.dialect, migrations: ALL_MIGRATIONS });
        await run(db.meta);
      } finally {
        await db?.destroy();
      }
    };

    it('keeps a member at every column’s full width, once per address', async () => {
      await withDb(async (meta) => {
        const { installId } = await installOf(meta);
        const members = surfaceMembersRepo(meta);
        const first = await members.add({ installId, surface: LONGEST_ID, addressHash: LONGEST_HASH, email: LONGEST_EMAIL, invitedBy: null });
        expect(first.created).toBe(true);
        const again = await members.add({ installId, surface: LONGEST_ID, addressHash: LONGEST_HASH, email: LONGEST_EMAIL, invitedBy: null });
        expect(again).toEqual({ member: first.member, created: false });
        const [read] = await members.list(installId, LONGEST_ID);
        expect(read).toMatchObject({ surface: LONGEST_ID, addressHash: LONGEST_HASH, email: LONGEST_EMAIL });
        expect(await members.isMember(installId, LONGEST_ID, LONGEST_HASH)).toBe(true);
        expect(await members.isMember(installId, 'main', LONGEST_HASH)).toBe(false);
        expect(await members.counts(installId)).toEqual({ [LONGEST_ID]: 1 });
      });
    });

    it('takes a member off at once, and every member when the install goes', async () => {
      await withDb(async (meta) => {
        const { installId } = await installOf(meta);
        const members = surfaceMembersRepo(meta);
        const { member } = await members.add({ installId, surface: 'trade', addressHash: 'a1', email: 'a@shop.example', invitedBy: null });
        await members.add({ installId, surface: 'trade', addressHash: 'b2', email: 'b@shop.example', invitedBy: null });
        expect(await members.remove(installId, 'members', member.id)).toBeNull();
        expect((await members.remove(installId, 'trade', member.id))?.email).toBe('a@shop.example');
        expect(await members.isMember(installId, 'trade', 'a1')).toBe(false);
        expect(await members.isMember(installId, 'trade', 'b2')).toBe(true);
        await meta.db.deleteFrom('adminium_manifests').where('id', '=', installId).execute();
        expect(await members.findByAddress('b2')).toEqual([]);
      });
    });

    it('records the surface of a session and of a sign-in link, at full width', async () => {
      await withDb(async (meta) => {
        const { connectionId } = await installOf(meta);
        const scope = await publicScopesRepo(meta).create({ connectionId, side: 'customer', name: 'shop', timezone: 'UTC', document: '{}' });
        const key = await publicKeysRepo(meta).create({ name: 'shop', prefix: 'adm_pub_x', tokenHash: 'kh', tokenEncrypted: 'ke', scopeId: scope.id, side: 'customer' });
        const session = await publicSessionsRepo(meta).create({ keyId: key.id, tokenHash: 'th', grants: '{}', expiresAt: Date.now() + 60_000, kind: 'account', surface: LONGEST_ID });
        expect((await publicSessionsRepo(meta).findByTokenHash('th'))?.surface).toBe(LONGEST_ID);
        const old = await publicSessionsRepo(meta).create({ keyId: key.id, tokenHash: 'th2', grants: '{}', expiresAt: Date.now() + 60_000 });
        expect((await publicSessionsRepo(meta).findByTokenHash('th2'))?.surface ?? null).toBeNull();
        expect(session.kind).toBe('account');
        expect(old.kind).toBe('claim');
        await publicChallengesRepo(meta).create({ keyId: key.id, ref: 'customers', destinationHash: 'd', codeHash: 'c', expiresAt: Date.now() + 60_000, sessionId: null, purpose: 'link', subject: null, tokenHash: 'lt', surface: LONGEST_ID });
        expect((await publicChallengesRepo(meta).findByTokenHash('lt'))?.surface).toBe(LONGEST_ID);
      });
    });

    it('stores a surface list and a domain’s surface in the settings', async () => {
      await withDb(async (meta) => {
        const settings = settingsRepo(meta);
        await settings.set('surfaces.apps', { maker: { customerSurfaces: [{ id: 'main', name: 'Shop' }, { id: 'trade', name: 'n'.repeat(CUSTOMER_SURFACE_NAME_MOST), audience: 'group', skin: null }] } });
        expect((await settings.get('surfaces.apps')).maker?.customerSurfaces?.[1]).toEqual({ id: 'trade', name: 'n'.repeat(CUSTOMER_SURFACE_NAME_MOST), audience: 'group', skin: null });
        await settings.set('surfaces.domains', { 'trade.shop.example': { appKey: 'maker', side: 'customer', surface: 'trade', primary: true } });
        expect((await settings.get('surfaces.domains'))['trade.shop.example']).toEqual({ appKey: 'maker', side: 'customer', surface: 'trade', primary: true });
        await expect(settings.set('surfaces.apps', { maker: { customerSurfaces: [{ id: 'Trade', name: 'x' }] } })).rejects.toThrow();
        await expect(settings.set('surfaces.apps', { maker: { customerSurfaces: [{ id: 'a', name: 'x' }, { id: 'a', name: 'y' }] } })).rejects.toThrow();
      });
    });
  });
}

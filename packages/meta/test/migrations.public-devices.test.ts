// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0225 (`public_devices`, plan 92 LA13) and its repo, on every available
 * dialect: a device's token is replaced on each use; the one it replaced,
 * within the grace, is a race, and after it a copy that ends the device; a
 * device slides by its idle limit, never past its cap, which only moves in;
 * ending a person's sessions ends their devices, and removing them removes
 * them; a session remembers the device that minted it, and ends with it.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ALL_MIGRATIONS, applyMigrations, connectionsRepo, publicDevicesRepo, publicKeysRepo, publicScopesRepo, publicSessionsRepo, type DsnCrypto, type MetaDb } from '../src/index.js';
import { TEST_DIALECTS, type TestDb } from './helpers/db.js';

const crypto: DsnCrypto = {
  encrypt: (plaintext) => `enc:test:${Buffer.from(plaintext, 'utf8').toString('base64')}`,
  decrypt: (token) => Buffer.from(token.slice('enc:test:'.length), 'base64').toString('utf8'),
};

const T0 = 1_750_000_000_000;
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

async function keyOf(meta: MetaDb): Promise<string> {
  const conn = await connectionsRepo(meta, crypto).create({ name: 'src', engine: 'postgres', introspectDsn: 'postgres://ro:s@db/x', dataDsn: 'postgres://rw:s@db/x' });
  const scope = await publicScopesRepo(meta).create({ connectionId: conn.id, side: 'customer', name: 'shop', timezone: 'Europe/London', document: '{"version":1,"resources":[]}' }, T0);
  const key = await publicKeysRepo(meta).create({ name: 'web', prefix: 'adm_pub_device01', tokenHash: 'h'.repeat(64), tokenEncrypted: 'sealed', scopeId: scope.id, side: 'customer', appKey: 'shop' }, T0);
  return key.id;
}

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`0225_public_devices [${dialect.name}]`, () => {
    let t: TestDb;
    beforeEach(async () => {
      t = await dialect.make();
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: ALL_MIGRATIONS });
    });
    afterEach(async () => {
      await t.destroy();
    });

    const device = async (keyId: string, subject = 'c1:people:id:1') =>
      publicDevicesRepo(t.meta).create({ keyId, tokenHash: `a${'0'.repeat(63)}`, grants: '{"ref":"people","column":"id","value":1}', subject, label: 'Firefox on Windows', idleMs: 7 * DAY, capAt: T0 + 30 * DAY }, T0);

    it('replaces the token on each use; the old one is a race, then a copy that ends the device', async () => {
      const keyId = await keyOf(t.meta);
      const devices = publicDevicesRepo(t.meta);
      const made = await device(keyId);
      expect(made.expiresAt).toBe(T0 + 7 * DAY);
      expect((await devices.present(made.tokenHash, 20_000, T0 + MIN)).found).toBe('live');
      const next = `b${'0'.repeat(63)}`;
      const rotated = await devices.rotate(made.id, made.tokenHash, next, 7 * DAY, T0 + MIN);
      expect(rotated?.expiresAt).toBe(T0 + MIN + 7 * DAY);
      // The same old token again cannot rotate: of two at once, one wins.
      expect(await devices.rotate(made.id, made.tokenHash, `c${'0'.repeat(63)}`, 7 * DAY, T0 + MIN)).toBeNull();
      expect((await devices.present(made.tokenHash, 20_000, T0 + MIN + 5_000)).found).toBe('raced');
      expect((await devices.present(made.tokenHash, 20_000, T0 + 2 * MIN)).found).toBe('reused');
      const after = await devices.present(next, 20_000, T0 + 2 * MIN);
      expect(after.found).toBe('ended');
      expect(after.found === 'ended' && after.device.endedReason).toBe('reused');
      expect((await devices.present(`z${'0'.repeat(63)}`, 20_000, T0)).found).toBe('none');
    });

    it('slides by its idle limit, never past its cap, which only moves in', async () => {
      const keyId = await keyOf(t.meta);
      const devices = publicDevicesRepo(t.meta);
      const made = await device(keyId);
      expect(await devices.slide(made.id, 7 * DAY, T0 + 28 * DAY - 1)).toBe(false);
      expect(await devices.slide(made.id, 7 * DAY, T0 + 6 * DAY)).toBe(true);
      expect(await devices.slide(made.id, 7 * DAY, T0 + 12 * DAY)).toBe(true);
      expect(await devices.slide(made.id, 7 * DAY, T0 + 18 * DAY)).toBe(true);
      expect(await devices.slide(made.id, 7 * DAY, T0 + 24 * DAY)).toBe(true);
      expect((await devices.findById(made.id))?.expiresAt).toBe(T0 + 30 * DAY);
      await devices.lowerCap(made.id, T0 + 26 * DAY);
      await devices.lowerCap(made.id, T0 + 40 * DAY);
      const lowered = await devices.findById(made.id);
      expect([lowered?.capAt, lowered?.expiresAt]).toEqual([T0 + 26 * DAY, T0 + 26 * DAY]);
      expect(await devices.purgeExpired(T0 + 26 * DAY)).toBe(1);
    });

    it('ends with its person\'s sessions, goes with them, and ends the sessions it minted', async () => {
      const keyId = await keyOf(t.meta);
      const devices = publicDevicesRepo(t.meta);
      const sessions = publicSessionsRepo(t.meta);
      const mine = await device(keyId);
      const theirs = await devices.create({ keyId, tokenHash: `d${'0'.repeat(63)}`, grants: '{}', subject: 'c1:people:id:2', idleMs: DAY, capAt: T0 + DAY }, T0);
      const minted = await sessions.create({ keyId, tokenHash: 's'.repeat(64), grants: '{"ref":"people","column":"id","value":1}', expiresAt: T0 + 30 * MIN, level: 'verified', kind: 'link', subject: 'c1:people:id:1', deviceId: mine.id }, T0);
      expect((await sessions.findById(minted.id, T0))?.deviceId).toBe(mine.id);
      expect(await sessions.endByDevice(mine.id, 'ended', T0 + MIN)).toBe(1);
      expect((await sessions.findByTokenHash('s'.repeat(64)))?.endedReason).toBe('ended');
      await sessions.endBySubject('c1:people:id:1', 'elsewhere', T0 + MIN);
      expect((await devices.findById(mine.id))?.endedReason).toBe('elsewhere');
      expect((await devices.findById(theirs.id))?.endedAt).toBeNull();
      expect(await devices.listLive(keyId, 'c1:people:id:2', T0)).toHaveLength(1);
      await sessions.removeBySubject('c1:people:id:2');
      expect(await devices.findById(theirs.id)).toBeNull();
    });
  });
}

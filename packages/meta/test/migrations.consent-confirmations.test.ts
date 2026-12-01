// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0155: a public tick waiting for its confirmation, on every available
 * dialect. A store from before the wave upgrades with no rows; a row keeps the
 * widest keys and wording its columns allow (PostgreSQL and MySQL enforce the
 * widths, SQLite does not, so this runs on all three); a row moves waiting →
 * sent → confirmed once; a newer mail retires the older links; the erasure
 * takes a person's rows by their row and by their address; the sweep takes
 * what nobody confirmed and keeps what somebody did.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  ALL_MIGRATIONS,
  applyMigrations,
  CONSENT_CONFIRMATION_COLUMN_MAX,
  CONSENT_CONFIRMATION_KEY_MAX,
  CONSENT_CONFIRMATION_WORDING_MAX,
  consentConfirmationsRepo,
  type ConsentConfirmationInput,
} from '../src/index.js';
import { TEST_DIALECTS, type TestDb } from './helpers/db.js';

const T0 = 1_750_000_000_000;
const PRE_0155 = ALL_MIGRATIONS.filter((m) => m.name < '0155_consent_confirmations');
const CONN = 'con_01J8ME7Q2RZX4V9T6W3YB0KD5N';

const tick = (key: string, over: Partial<ConsentConfirmationInput> = {}): ConsentConfirmationInput => ({
  person: { connectionId: CONN, table: 'public.customers', key },
  address: { hash: `h-${key}`, version: 1 },
  purpose: 'newsletter',
  entry: { table: 'public.news_signups', key: `s-${key}`, column: 'news' },
  detail: 'shop:news_signups',
  wording: { text: 'Schickt mir Neuigkeiten.', version: 'v1 de-DE' },
  language: 'de-DE',
  ip: '203.0.113.7',
  userAgent: 'Mozilla/5.0 test',
  ...over,
});

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`0155_consent_confirmations [${dialect.name}]`, () => {
    let t: TestDb;

    beforeEach(async () => {
      t = await dialect.make();
    });
    afterEach(async () => {
      await t.destroy();
    });

    it('upgrades with no rows, then keeps a row at the full width of every column', async () => {
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: PRE_0155 });
      expect((await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: ALL_MIGRATIONS })).applied).toContain('0155_consent_confirmations');
      const repo = consentConfirmationsRepo(t.meta);
      const key = 'k'.repeat(CONSENT_CONFIRMATION_KEY_MAX);
      const wide = tick(key, {
        person: { connectionId: CONN, table: 't'.repeat(CONSENT_CONFIRMATION_KEY_MAX), key },
        address: { hash: 'a'.repeat(64), version: 3 },
        entry: { table: 'e'.repeat(CONSENT_CONFIRMATION_KEY_MAX), key: 'r'.repeat(CONSENT_CONFIRMATION_KEY_MAX), column: 'c'.repeat(CONSENT_CONFIRMATION_COLUMN_MAX) },
        detail: 'd'.repeat(400),
        wording: { text: 'ü'.repeat(CONSENT_CONFIRMATION_WORDING_MAX), version: 'v'.repeat(60) },
        language: 'l'.repeat(50),
        ip: '1'.repeat(80),
        userAgent: 'u'.repeat(700),
      });
      const row = await repo.create(wide, T0);
      const read = await repo.byId(row.id);
      expect(read).toEqual(row);
      expect(read).toMatchObject({ state: 'waiting', tickedAt: T0, sentAt: null, confirmedAt: null });
      expect(read!.wording.text).toHaveLength(CONSENT_CONFIRMATION_WORDING_MAX);
      expect(read!.detail).toHaveLength(255);
      expect(read!.userAgent).toHaveLength(512);
      // A key longer than its column is refused, never cut into somebody else's.
      await expect(repo.create(tick(`${key}x`), T0)).rejects.toThrow(/characters long/);
      await expect(repo.create(tick('k', { wording: { text: 'w'.repeat(CONSENT_CONFIRMATION_WORDING_MAX + 1), version: 'v1' } }), T0)).rejects.toThrow(/at most/);
    });

    it('moves once each way, and a newer mail retires the older links', async () => {
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: ALL_MIGRATIONS });
      const repo = consentConfirmationsRepo(t.meta);
      const first = await repo.create(tick('1'), T0);
      // Not pressable before its mail went.
      expect(await repo.markConfirmed(first.id, { ip: null, userAgent: null }, T0 + 1)).toBe(false);
      expect(await repo.markSent(first.id, T0 + 2)).toBe(true);
      expect(await repo.markSent(first.id, T0 + 3)).toBe(false);
      const second = await repo.create(tick('1'), T0 + 10);
      expect(await repo.markSent(second.id, T0 + 11)).toBe(true);
      expect(await repo.voidOthers((await repo.byId(second.id))!)).toBe(1);
      expect((await repo.byId(first.id))!.state).toBe('void');
      expect(await repo.markConfirmed(first.id, { ip: null, userAgent: null }, T0 + 12)).toBe(false);
      const [one, two] = await Promise.all([
        repo.markConfirmed(second.id, { ip: '198.51.100.4', userAgent: 'Clicker' }, T0 + 20),
        repo.markConfirmed(second.id, { ip: '198.51.100.4', userAgent: 'Clicker' }, T0 + 20),
      ]);
      expect([one, two].filter(Boolean)).toHaveLength(1);
      expect(await repo.byId(second.id)).toMatchObject({ state: 'confirmed', confirmedAt: T0 + 20, confirmedIp: '198.51.100.4', confirmedUserAgent: 'Clicker', ip: '203.0.113.7' });
      // A confirmed row is never voided.
      await repo.markVoid(second.id);
      expect((await repo.byId(second.id))!.state).toBe('confirmed');
    });

    it('the erasure takes a person\'s rows by row and by address; the sweep keeps what was confirmed', async () => {
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: ALL_MIGRATIONS });
      const repo = consentConfirmationsRepo(t.meta);
      const ann = await repo.create(tick('ann'), T0);
      const bob = await repo.create(tick('bob'), T0);
      const cid = await repo.create(tick('cid'), T0);
      expect(await repo.deleteForPerson({})).toBe(0);
      expect(await repo.deleteForPerson({ person: { connectionId: CONN, table: 'public.customers', key: 'ann' } })).toBe(1);
      expect(await repo.deleteForPerson({ hashes: [{ hash: 'h-bob', version: 2 }] })).toBe(0);
      expect(await repo.deleteForPerson({ hashes: [{ hash: 'h-bob', version: 1 }] })).toBe(1);
      expect(await repo.byId(ann.id)).toBeNull();
      expect(await repo.byId(bob.id)).toBeNull();

      await repo.markSent(cid.id, T0 + 1);
      await repo.markConfirmed(cid.id, { ip: null, userAgent: null }, T0 + 2);
      const late = await repo.create(tick('dan'), T0 + 5_000);
      const old = await repo.create(tick('eve'), T0 + 1_000);
      expect(await repo.sweep(T0 + 2_000)).toBe(1);
      expect(await repo.byId(old.id)).toBeNull();
      expect((await repo.byId(cid.id))!.state).toBe('confirmed');
      expect((await repo.byId(late.id))!.state).toBe('waiting');
    });
  });
}

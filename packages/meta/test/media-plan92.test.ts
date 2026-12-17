// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Plan 92's waves (0215–0217), on every available dialect: a saved list of
 * accepted file types takes a phone's recording and captions where it took
 * their kin; a public key keeps its classrooms; and a signed-in person's
 * place in a film is kept, moved on only forward in time, and goes with its
 * key.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ALL_MIGRATIONS, applyMigrations, connectionsRepo, mediaPositionsRepo, publicKeysRepo, publicScopesRepo, settingsRepo, type DsnCrypto } from '../src/index.js';
import { widenedTypes } from '../src/migrations/0215_media_file_kinds.js';
import { TEST_DIALECTS, type TestDb } from './helpers/db.js';

const crypto: DsnCrypto = { encrypt: (plain) => `enc:${plain}`, decrypt: (token) => token.slice(4) };
const DOC = JSON.stringify({ version: 1, side: 'customer', timezone: 'Europe/London', resources: [{ ref: 'lessons', table: 'public.lessons', actions: ['read'], expose: ['id'] }] });

const BEFORE = ALL_MIGRATIONS.filter((m) => m.name < '0215_media_file_kinds');

describe('the types a saved list takes', () => {
  it('adds m4a beside mp3 and vtt beside text, and nothing to a list that has neither', () => {
    expect(widenedTypes(['pdf', 'mp3', 'text'])).toEqual(['pdf', 'mp3', 'text', 'm4a', 'vtt']);
    expect(widenedTypes(['pdf', 'mp3'])).toEqual(['pdf', 'mp3', 'm4a']);
    expect(widenedTypes(['pdf', 'png'])).toBeNull();
    expect(widenedTypes(['mp3', 'm4a', 'text', 'vtt'])).toBeNull();
    expect(widenedTypes('pdf')).toBeNull();
    expect(widenedTypes([1, 2])).toBeNull();
  });
});

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`plan 92's waves [${dialect.name}]`, () => {
    let t: TestDb;
    beforeEach(async () => {
      t = await dialect.make();
    });
    afterEach(async () => {
      await t.destroy();
    });

    it('widens a list the owner saved, and leaves one that never took the kin', async () => {
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: BEFORE });
      await settingsRepo(t.meta).set('files.allowedTypes', ['pdf', 'mp3', 'text']);
      const run = await applyMigrations(t.meta.db, { dialect: t.meta.dialect });
      expect(run.applied).toContain('0215_media_file_kinds');
      expect(await settingsRepo(t.meta).get('files.allowedTypes')).toEqual(['pdf', 'mp3', 'text', 'm4a', 'vtt']);
    });

    it('leaves a list that never took the kin, and the default takes both', async () => {
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: BEFORE });
      await settingsRepo(t.meta).set('files.allowedTypes', ['pdf', 'png']);
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect });
      expect(await settingsRepo(t.meta).get('files.allowedTypes')).toEqual(['pdf', 'png']);
    });

    it('keeps a key’s classrooms, lists the live keys that have some, and keeps a person’s place until the key goes', async () => {
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect });
      const keys = publicKeysRepo(t.meta);
      const connection = await connectionsRepo(t.meta, crypto).create({ name: 'src', engine: 'postgres', introspectDsn: 'postgres://ro:s@db/school', dataDsn: 'postgres://rw:s@db/school' });
      const scope = await publicScopesRepo(t.meta).create({ connectionId: connection.id, side: 'customer', name: 'school', timezone: 'Europe/London', document: DOC });
      const key = await keys.create({ name: 'web', prefix: 'adm_pub_school01', tokenHash: 'h'.repeat(64), tokenEncrypted: 'sealed', scopeId: scope.id, side: 'customer' });
      expect((await keys.findById(key.id))!.classrooms).toBeNull();
      expect(await keys.listWithClassrooms()).toEqual([]);
      await keys.setClassrooms(key.id, [{ address: '203.0.113.9', seats: 30, label: 'Room A' }]);
      const found = await keys.listWithClassrooms();
      expect(found.map((one) => one.id)).toEqual([key.id]);
      expect(JSON.parse(found[0]!.classrooms!)).toEqual([{ address: '203.0.113.9', seats: 30, label: 'Room A' }]);
      await keys.setClassrooms(key.id, null);
      expect(await keys.listWithClassrooms()).toEqual([]);

      const places = mediaPositionsRepo(t.meta);
      const at = 1_750_000_000_000;
      await places.save(key.id, 'p1', [
        { ref: 'lessons', rowId: '1', column: 'film', seconds: 40, durationSeconds: 90, updatedAt: at },
        { ref: 'lessons', rowId: '2', column: 'film', seconds: 5, durationSeconds: null, updatedAt: at },
      ]);
      // Forward in time: kept. An older save that arrives late: not.
      await places.save(key.id, 'p1', [{ ref: 'lessons', rowId: '1', column: 'film', seconds: 70, durationSeconds: 90, updatedAt: at + 1000 }]);
      await places.save(key.id, 'p1', [{ ref: 'lessons', rowId: '1', column: 'film', seconds: 10, durationSeconds: 90, updatedAt: at + 500 }]);
      const mine = await places.list(key.id, 'p1', 'lessons', ['1', '2', '3']);
      expect(mine.find((one) => one.rowId === '1')).toEqual({ ref: 'lessons', rowId: '1', column: 'film', seconds: 70, durationSeconds: 90, updatedAt: at + 1000 });
      expect(mine.find((one) => one.rowId === '2')?.durationSeconds).toBeNull();
      expect(await places.list(key.id, 'p2', 'lessons', ['1'])).toEqual([]);
      expect(await places.list(key.id, 'p1', 'trailers', ['1'])).toEqual([]);
      expect(await places.list(key.id, 'p1', 'lessons', [])).toEqual([]);
      // A long row id and column, as wide as the wave keeps.
      await places.save(key.id, 'p1', [{ ref: 'lessons', rowId: 'r'.repeat(200), column: 'c'.repeat(128), seconds: 1, durationSeconds: null, updatedAt: at }]);
      expect(await places.list(key.id, 'p1', 'lessons', ['r'.repeat(200)])).toHaveLength(1);
      await places.removeForKey(key.id);
      expect(await places.list(key.id, 'p1', 'lessons', ['1', '2'])).toEqual([]);
    });
  });
}

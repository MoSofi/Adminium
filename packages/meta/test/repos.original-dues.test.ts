// SPDX-License-Identifier: MIT
/**
 * What an issued row is still owed, on every available dialect: written as
 * unsure, known once its save was kept, looked for when its time comes, and
 * gone with its row. And the row an original belongs to, beside its key.
 */
import { describe, expect, it } from 'vitest';

import { applyMigrations, connectionsRepo, documentsRepo, ENDED_ROW, originalDuesRepo, type CreateOriginalDue, type DsnCrypto } from '../src/index.js';
import { TEST_DIALECTS, useMetaDb } from './helpers/db.js';

const crypto: DsnCrypto = {
  encrypt: (plaintext) => `enc:test:${Buffer.from(plaintext, 'utf8').toString('base64')}`,
  decrypt: (token) => Buffer.from(token.slice('enc:test:'.length), 'base64').toString('utf8'),
};
const T0 = 1_750_000_000_000;
const TABLE = 'public.invoices';

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`what is owed of an issued row [${dialect.name}]`, () => {
    const db = useMetaDb(dialect, (meta) => applyMigrations(meta.db, { dialect: meta.dialect }));
    const owed = (id: number, more: Partial<CreateOriginalDue> = {}): CreateOriginalDue => ({
      key: `key-${String(id)}`,
      profileId: 'dpro_1',
      kind: 'invoice',
      connectionId: 'conn_a',
      entity: { connectionId: 'conn_a', table: TABLE, pk: { id }, label: String(id) },
      entityRow: '{"of":"3"}',
      number: `N-${String(id)}`,
      frozen: `{"note":"${'ü€😀'.repeat(40_000)}"}`,
      ...more,
    });

    it('is unsure until its save was kept, and is looked for when its time comes', async () => {
      const dues = originalDuesRepo(db());
      expect(await dues.any('conn_a')).toBe(false);
      const [one, two] = [await dues.write(owed(1), T0), await dues.write(owed(2), T0)];
      expect((await dues.findById(one))?.frozen).toBe(owed(1).frozen);
      await dues.kept([one], T0 + 60_000);
      expect((await dues.next(T0, 10)).map((row) => [row.id, row.state])).toEqual([[two, 'writing']]);
      expect(await dues.next(T0 + 60_000, 10)).toHaveLength(2);
      expect(await dues.tried(one, { state: 'held', attempts: 1, nextAt: T0 + 90_000, error: 'x'.repeat(5000) })).toBe(true);
      expect(await dues.findById(one)).toMatchObject({ state: 'held', attempts: 1, error: 'x'.repeat(2000) });
      // A word that comes late does not take a later one back.
      await dues.kept([one], T0);
      expect((await dues.findById(one))?.state).toBe('held');
      expect([await dues.any('conn_a'), await dues.any('conn_b')]).toEqual([true, false]);
      await dues.remove([one, two]);
      expect(await dues.tried(one, { state: 'held', attempts: 2, nextAt: T0, error: null })).toBe(false);
    });

    it('is one per key, and what the row says last', async () => {
      const dues = originalDuesRepo(db());
      const first = await dues.write(owed(1), T0);
      const second = await dues.write(owed(1, { frozen: null, error: 'not read' }), T0 + 1);
      expect(await dues.findById(first)).toBeNull();
      expect(await dues.ofRow('conn_a', { table: TABLE, pk: { id: 1 } })).toMatchObject([{ id: second, frozen: null, error: 'not read', entityRow: '{"of":"3"}' }]);
    });

    it('goes with its rows, their tables, and time', async () => {
      const dues = originalDuesRepo(db());
      for (const id of [1, 2, 3]) await dues.write(owed(id), T0 + id);
      await dues.forgetRows('conn_a', TABLE, [{ id: 1 }]);
      expect((await dues.ofTables([TABLE])).map((row) => row.entityId)).toEqual(['id=2', 'id=3']);
      expect(await dues.forgetBefore(T0 + 3)).toBe(1);
      await dues.forgetTables('conn_b', 'all');
      expect(await dues.any('conn_a')).toBe(true);
      await dues.forgetTables('conn_a', [TABLE]);
      expect(await dues.any('conn_a')).toBe(false);
    });

    it('ends an original’s row when another is made under its key, and keeps its number', async () => {
      const meta = db();
      const connectionId = (await connectionsRepo(meta, crypto).create({ name: 'a', engine: 'postgres', introspectDsn: 'postgres://ro:s@db/a' })).id;
      const register = documentsRepo(meta);
      const entity = { connectionId, table: TABLE, pk: { id: 1 }, label: '1' };
      const { id } = await register.create({ profileId: null, addOnKey: 'invoices', kind: 'invoice', connectionId, entity, subject: {}, locale: 'en-US', format: 'pdf' }, T0);
      await register.markOriginal(id, { number: 'N-1', fileId: null, htmlFileId: null, format: 'pdf', subject: {}, original: { key: 'k', format: 'pdf', profile: null, row: '{"of":"3"}' } }, T0);
      expect((await register.originalsOf(connectionId, entity))[0]?.original?.row).toBe('{"of":"3"}');
      await register.endRows(connectionId, TABLE, [{ id: 1 }, { id: 2 }]);
      expect((await register.originalsOf(connectionId, entity))[0]).toMatchObject({ number: 'N-1', original: { key: 'k', row: ENDED_ROW } });
    });
  });
}

// SPDX-License-Identifier: MIT
/**
 * The register's originals, on every available dialect: which of two draws
 * that end at once is the one, what stands in the place of what, what keeps
 * its file, and what lets go of it.
 */
import { describe, expect, it } from 'vitest';

import { applyMigrations, connectionsRepo, documentProfilesRepo, documentsRepo, entityKeyOf, filesRepo, originalKeptUntil, originalNumbersRepo, type DsnCrypto, type MetaDb, type NumberHold } from '../src/index.js';
import { TEST_DIALECTS, useMetaDb } from './helpers/db.js';

const crypto: DsnCrypto = {
  encrypt: (plaintext) => `enc:test:${Buffer.from(plaintext, 'utf8').toString('base64')}`,
  decrypt: (token) => Buffer.from(token.slice('enc:test:'.length), 'base64').toString('utf8'),
};
const T0 = 1_750_000_000_000;
const TABLE = 'public.invoices';

describe('how long an original is kept', () => {
  it('goes at the end of the eighth year after the year it was made, wherever that was', () => {
    // 11:00 UTC on 31 December is 2026 already on Kiritimati.
    expect(new Date(originalKeptUntil(Date.UTC(2025, 11, 31, 11))).toISOString()).toBe('2035-01-01T12:00:00.000Z');
    expect(new Date(originalKeptUntil(Date.UTC(2025, 5, 1))).toISOString()).toBe('2034-01-01T12:00:00.000Z');
  });
});

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`the register's originals [${dialect.name}]`, () => {
    const db = useMetaDb(dialect, (meta) => applyMigrations(meta.db, { dialect: meta.dialect }));

    async function world() {
      const meta: MetaDb = db();
      const a = (await connectionsRepo(meta, crypto).create({ name: 'a', engine: 'postgres', introspectDsn: 'postgres://ro:s@db/a' })).id;
      const profile = await documentProfilesRepo(meta).create({ addOnKey: 'invoices', kind: 'invoice', name: 'Invoice', connectionId: a, table: TABLE, mapping: {}, ownerApp: 'studio', installId: null }, T0);
      const register = documentsRepo(meta);
      const start = async (id: number, at: number) =>
        (await register.create({ profileId: profile.id, addOnKey: 'invoices', kind: 'invoice', connectionId: a, entity: { connectionId: a, table: TABLE, pk: { id }, label: String(id) }, subject: {}, locale: 'en-US', format: 'pdf' }, at)).id;
      const file = async () => (await filesRepo(meta).create({ filename: 'invoice.pdf', mime: 'application/pdf', sizeBytes: 3, sha256: 'x', kind: 'document' }, T0)).id;
      const mark = async (id: string, key: string, at: number, fileId: string | null = null) =>
        await register.markOriginal(id, { number: 'N-1', fileId, htmlFileId: null, format: 'pdf', subject: { number: 'N-1' }, original: { key, format: 'zugferd', profile: 'en16931', row: null } }, at);
      const copy = async (id: number, at: number) => {
        const row = await start(id, at);
        await register.markRendered(row, { number: 'N-1', fileId: null, htmlFileId: null, format: 'pdf' }, at);
        return row;
      };
      return { meta, a, profile, register, start, file, mark, copy };
    }

    it('lets one of many draws that end at once be the original, and no other', async () => {
      const { a, register, start, mark } = await world();
      const drawn = await Promise.all(Array.from({ length: 8 }, (_, at) => start(1, T0 + at)));
      expect(await register.anyOriginal()).toBe(false);
      const answers = await Promise.all(drawn.map((id) => mark(id, 'k1', T0 + 100)));
      const first = answers.filter((one) => one !== null);
      expect(first).toHaveLength(1);
      expect(await register.anyOriginal()).toBe(true);
      expect(first[0]!.original).toEqual({ key: 'k1', format: 'zugferd', profile: 'en16931', row: null });
      for (const id of drawn) if (id !== first[0]!.id) await register.takeBack(id);
      // The original itself cannot be taken back.
      await register.takeBack(first[0]!.id);
      expect((await register.originalsOf(a, { table: TABLE, pk: { id: 1 } })).map((one) => one.id)).toEqual([first[0]!.id]);
      for (const id of drawn) expect((await register.findById(id)) === null).toBe(id !== first[0]!.id);
      // Another key is another original.
      expect(await mark(await start(1, T0 + 200), 'k2', T0 + 200)).not.toBeNull();
    });

    it('gives the number back with the original, and holds it for one row at a time', async () => {
      const { meta, register, start } = await world();
      const numbers = originalNumbersRepo(meta);
      const one = { key: 'n1', holder: 'row 1' };
      const two = { key: 'n1', holder: 'row 2' };
      const write = async (id: string, key: string, hold: NumberHold) => await register.markOriginal(id, { number: 'N-1', fileId: null, htmlFileId: null, format: 'pdf', subject: {}, original: { key, format: 'pdf', profile: null, row: null }, hold }, T0);
      const own = (await numbers.hold(one, T0, T0 - 10))!;
      expect(await numbers.hold(two, T0, T0 - 10)).toBeNull();
      // The same row shares the hold it has.
      expect(await numbers.hold(one, T0 + 1, T0 - 9)).toEqual(own);
      const [first, late, cleared] = [await start(1, T0), await start(1, T0), await start(1, T0)];
      expect(await write(first, 'k1', own)).not.toBeNull();
      // The others drew the same row: one finds the original, one that its own beginning was cleared away with it. Neither is a number taken over.
      expect(await write(late, 'k1', own)).toBeNull();
      await register.takeBack(cleared);
      expect(await write(cleared, 'k1', own)).toBeNull();
      // Given back, it is anybody's; left behind, it is taken over, and whoever had it writes nothing.
      const theirs = (await numbers.hold(two, T0 + 2, T0 - 8))!;
      const over = (await numbers.hold(one, T0 + 20, T0 + 10))!;
      expect(new Set([own.token, theirs.token, over.token]).size).toBe(3);
      const other = await start(2, T0);
      // Neither whoever lost it, nor whoever began under a hold of the same row that was given back since.
      for (const before of [theirs, own]) await expect(write(other, 'k2', before)).rejects.toThrow('taken over');
      expect((await register.findById(other))?.original).toBeNull();
      for (const before of [theirs, own]) await numbers.release(before);
      expect(await numbers.hold(two, T0 + 21, T0)).toBeNull();
      await numbers.release(over);
      expect(await numbers.hold(two, T0 + 22, T0)).not.toBeNull();
    });

    it('stands in its row’s place, however many copies come after it', async () => {
      const { a, profile, register, start, mark, copy } = await world();
      const before = await copy(1, T0 + 1);
      const original = await start(1, T0 + 2);
      await mark(original, 'k1', T0 + 2);
      const after = await copy(1, T0 + 3);
      const listed = await register.listForRows({ connectionId: a, entityTable: TABLE, entityIds: [entityKeyOf({ id: 1 })], profileIds: [profile.id], limit: 10 });
      expect(listed.map((one) => one.id)).toEqual([original]);
      expect(await register.replacedAmong([before, original, after])).toEqual(new Set([before, after]));
    });

    it('finds the other rows that have a number: by an original, or drawn since the table was made', async () => {
      const { a, register, start, mark, copy } = await world();
      const others = async (id: number, since: number, kind = 'invoice') =>
        (await register.othersNumbered({ connectionId: a, addOnKey: 'invoices', kind, number: 'N-1', since, entity: { table: TABLE, pk: { id } } })).map((one) => [one.entity.pk['id'], one.original, one.at]);
      await mark(await start(1, T0), 'k1', T0);
      await copy(2, T0 + 10);
      await start(3, T0 + 20); // never drawn
      expect(await others(9, T0)).toEqual([[1, true, T0], [2, false, T0 + 10]]);
      expect(await others(1, T0)).toEqual([[2, false, T0 + 10]]);
      expect(await others(9, T0 + 11)).toEqual([[1, true, T0]]);
      expect(await others(9, T0, 'receipt')).toEqual([]);
      expect(await register.letGoOfRows(a, TABLE, [{ id: 2 }, { id: 3 }])).toBe(0);
      expect(await register.letGoOfRows(a, TABLE, [{ id: 1 }, { id: 3 }])).toBe(1);
      expect(await others(9, T0 + 11)).toEqual([]);
    });

    it('keeps the file for programs beside it as long as its own, and clears it with it', async () => {
      const { meta, register, start, file } = await world();
      const [paper, xml] = [await file(), await file()];
      const id = await start(1, T0);
      const made = await register.markOriginal(id, { number: 'N-1', fileId: paper, htmlFileId: null, xmlFileId: xml, format: 'pdf', subject: {}, original: { key: 'k1', format: 'xrechnung', profile: null, row: null } }, T0);
      expect(made).toMatchObject({ fileId: paper, xmlFileId: xml });
      expect(await register.keptFiles([xml], T0)).toEqual(new Set([xml]));
      expect(await filesRepo(meta).markDeleted(xml, T0)).toBe(false);
      const until = originalKeptUntil(T0);
      expect(await register.keptFiles([paper, xml], until)).toEqual(new Set());
      expect(await filesRepo(meta).markDeleted(xml, until)).toBe(true);
    });

    it('keeps its file for its years, and lets go of its key with its table', async () => {
      const { meta, a, register, start, file, mark } = await world();
      const files = filesRepo(meta);
      const kept = await file();
      const other = await file();
      const original = await start(1, T0);
      await mark(original, 'k1', T0, kept);
      expect(await register.keptFiles([kept, other], T0)).toEqual(new Set([kept]));
      expect(await files.markDeleted(kept, T0)).toBe(false);
      expect(await files.markDeleted(other, T0)).toBe(true);

      expect(await register.letGoOfOriginals(a, ['public.other'])).toBe(0);
      expect(await register.letGoOfOriginals(a, [TABLE])).toBe(1);
      expect(await register.originalsOf(a, { table: TABLE, pk: { id: 1 } })).toEqual([]);
      // Nobody's any more, and kept all the same; its key is free for the row of a table made again.
      expect(await register.keptFiles([kept], T0)).toEqual(new Set([kept]));
      expect(await mark(await start(1, T0 + 5), 'k1', T0 + 5)).not.toBeNull();

      const end = originalKeptUntil(T0);
      expect((await register.keptFiles([kept], end - 1)).size).toBe(1);
      expect((await register.keptFiles([kept], end)).size).toBe(0);
      expect(await files.markDeleted(kept, end)).toBe(true);
    });
  });
}

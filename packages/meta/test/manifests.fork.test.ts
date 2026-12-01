// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0159 — `adminium_manifests.fork`, the owner's own copy of an install.
 *
 * On all three engines: the column is `jsonb` on PostgreSQL, `json` on MySQL
 * and `text` on SQLite, and each hands a JSON value back in its own way.
 * The record must read back whole on each, a row installed before the wave
 * (or without a fork) must read as null, and a change must be made over what
 * the row holds now.
 */
import { describe, expect, it } from 'vitest';

import { dumpMetaTable, loadMetaDump, manifestsRepo, metaColumnKinds, readAppFork, type AppFork } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const crypto = { encrypt: (v: string) => v, decrypt: (v: string) => v };

const MARK = { at: 1_764_000_000_000, by: 'usr_ada', byLabel: 'ada@example.test', version: '0.2.9' };
const BUILD = { id: 'b1764000000000', integrity: `sha512-${'A'.repeat(86)}==`, bytes: 48_213, files: 12, at: 1_764_000_100_000, by: 'usr_ada', byLabel: 'ada@example.test' };

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`an install's own copy [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);
    const repo = () => manifestsRepo(meta(), crypto);
    const install = () =>
      repo().install({
        manifestKey: 'maker-shop',
        version: '0.2.9',
        kind: 'app',
        source: 'marketplace',
        document: { kind: 'app', key: 'maker-shop', name: 'Maker Shop', version: '0.2.9', publisher: { id: 'adminium', name: 'Adminium' } },
        scopeKey: 'server',
      });

    it('is null for an install that follows its publisher', async () => {
      await install();
      const [listed] = await repo().list('app');
      expect(readAppFork(listed?.row.fork)).toBeNull();
    });

    it('keeps who, when and which version, and the build, and reads them back whole', async () => {
      const installed = await install();
      await repo().changeFork(installed.row.id, () => ({ app: MARK }));
      const answered = await repo().changeFork(installed.row.id, (held) => ({ ...held, customer: { ...MARK, at: MARK.at + 1, build: BUILD } }));
      const expected: AppFork = { app: MARK, customer: { ...MARK, at: MARK.at + 1, build: BUILD } };
      expect(answered).toEqual(expected);
      const [listed] = await repo().listByKey('maker-shop');
      expect(readAppFork(listed?.row.fork)).toEqual(expected);
    });

    it('changes the record over what the row holds now, and clears it', async () => {
      const installed = await install();
      await repo().changeFork(installed.row.id, () => ({ customer: MARK }));
      // A second change sees the first: the build joins the mark rather than replacing it.
      await repo().changeFork(installed.row.id, (held) => ({ customer: { ...(held?.customer ?? MARK), build: BUILD } }));
      expect(readAppFork((await repo().listByKey('maker-shop'))[0]?.row.fork)).toEqual({ customer: { ...MARK, build: BUILD } });
      await repo().changeFork(installed.row.id, () => null);
      expect(readAppFork((await repo().listByKey('maker-shop'))[0]?.row.fork)).toBeNull();
    });

    it('stays when the row is installed over or moves to a new version', async () => {
      const installed = await install();
      await repo().changeFork(installed.row.id, () => ({ app: MARK }));
      await repo().reinstall(installed.row.id, { version: '0.2.10', source: 'file', document: { key: 'maker-shop', publisher: { id: 'local', name: 'Ada' } }, status: 'installed' });
      await repo().setVersion(installed.row.id, { version: '0.2.11', document: { key: 'maker-shop', publisher: { id: 'local', name: 'Ada' } } });
      expect(readAppFork((await repo().listByKey('maker-shop'))[0]?.row.fork)).toEqual({ app: MARK });
    });

    it('travels through a dump and a load into another store of the same engine, as an archive and its restore move it', async () => {
      const installed = await install();
      await repo().changeFork(installed.row.id, () => ({ app: MARK, customer: { ...MARK, build: BUILD } }));
      const table = 'adminium_manifests';
      const kinds = await metaColumnKinds(meta());
      const dump = await dumpMetaTable(meta(), table, kinds.get(table)!);
      // Through JSON, as the archive file carries it.
      const carried = JSON.parse(JSON.stringify(dump)) as typeof dump;
      const target = await dialect.make();
      try {
        await migrateOnly(target.meta);
        await loadMetaDump(target.meta, [carried]);
        const [restored] = await manifestsRepo(target.meta, crypto).listByKey('maker-shop');
        expect(readAppFork(restored?.row.fork)).toEqual({ app: MARK, customer: { ...MARK, build: BUILD } });
      } finally {
        await target.destroy();
      }
    });

    it('reads a value that is not a record as no fork', () => {
      expect(readAppFork(null)).toBeNull();
      expect(readAppFork('not json')).toBeNull();
      expect(readAppFork('{}')).toBeNull();
      expect(readAppFork({ app: { at: 'yesterday', version: '0.2.9' } })).toBeNull();
      // A build that cannot be read is left out; the mark stays.
      expect(readAppFork({ customer: { ...MARK, build: { id: 1 } } })).toEqual({ customer: MARK });
      expect(readAppFork(JSON.stringify({ app: { at: 5, version: '1.0.0' } }))).toEqual({ app: { at: 5, by: null, byLabel: '', version: '1.0.0' } });
    });
  });
}

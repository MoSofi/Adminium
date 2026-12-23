// SPDX-License-Identifier: MIT
/**
 * The marks of points to check (0245), on every available engine: one per
 * install, point and rev; marked again, the newer words stand; opened again,
 * only that rev's mark goes; an install takes its marks with it, a person
 * leaving does not.
 */
import { describe, expect, it } from 'vitest';

import { connectionsRepo, manifestsRepo, POINT_CHECKED_BY_WIDTH, POINT_KEY_WIDTH, pointMarksRepo, usersRepo, type MetaDb } from '../src/index.js';
import { migrateOnly, TEST_DIALECTS, useMetaDb } from './helpers/db.js';

const crypto = { encrypt: (v: string) => v, decrypt: (v: string) => v };
const T0 = 1_780_000_000_000;

async function installOf(meta: MetaDb, slug = ''): Promise<string> {
  const connectionId = (await connectionsRepo(meta, crypto).create({ name: `studio${slug}`, engine: 'postgres', introspectDsn: `postgres://ro@db.internal:5432/studio${slug}` })).id;
  return (await manifestsRepo(meta, crypto).install({ manifestKey: 'studio', version: '1.0.0', kind: 'app', source: 'file', document: {}, connectionId, scopeKey: connectionId, instanceSlug: slug })).row.id;
}

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`marks of points to check [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);

    it('keeps one mark per install, point and rev, at full width, the newest rev first', async () => {
      const a = await installOf(meta());
      const b = await installOf(meta(), 'b');
      const repo = pointMarksRepo(meta());
      const mark = { manifestId: a, point: 'p'.repeat(POINT_KEY_WIDTH), rev: 1, checkedBy: 'ü'.repeat(POINT_CHECKED_BY_WIDTH), checkedOn: '2026-12-01', note: 'n'.repeat(5000), markedAt: T0, markedBy: null };
      await repo.put(mark);
      await repo.put({ ...mark, rev: 2, note: null });
      await repo.put({ ...mark, manifestId: b, checkedBy: 'Somebody else' });
      expect(await repo.ofInstalls([a])).toEqual([{ ...mark, rev: 2, note: null }, mark]);
      expect(await repo.ofInstalls([])).toEqual([]);
      expect(await repo.ofInstalls([a, b])).toHaveLength(3);
    });

    it('takes the newer words when a point is marked again, also twice at once', async () => {
      const a = await installOf(meta());
      const repo = pointMarksRepo(meta());
      const mark = { manifestId: a, point: 'early-start', rev: 1, checkedBy: 'A. Lawyer', checkedOn: '2026-12-01', note: null, markedAt: T0, markedBy: null };
      await Promise.all([repo.put(mark), repo.put(mark)]);
      await repo.put({ ...mark, checkedBy: 'B. Lawyer', markedAt: T0 + 1 });
      expect(await repo.ofInstalls([a])).toEqual([{ ...mark, checkedBy: 'B. Lawyer', markedAt: T0 + 1 }]);
    });

    it('opens one rev again and leaves the others', async () => {
      const a = await installOf(meta());
      const repo = pointMarksRepo(meta());
      const mark = { manifestId: a, point: 'early-start', rev: 1, checkedBy: 'A. Lawyer', checkedOn: '2026-12-01', note: null, markedAt: T0, markedBy: null };
      await repo.put(mark);
      await repo.put({ ...mark, rev: 2 });
      expect(await repo.remove(a, 'early-start', 2)).toBe(true);
      expect(await repo.remove(a, 'early-start', 2)).toBe(false);
      expect(await repo.ofInstalls([a])).toEqual([mark]);
    });

    it('goes with its install, and outlives the account that wrote it', async () => {
      const a = await installOf(meta());
      const repo = pointMarksRepo(meta());
      const user = await usersRepo(meta()).create({ email: 'gone@studio.example', name: 'Gone' });
      await repo.put({ manifestId: a, point: 'early-start', rev: 1, checkedBy: 'A. Lawyer', checkedOn: '2026-12-01', note: null, markedAt: T0, markedBy: user.id });
      await meta().db.deleteFrom('adminium_users').where('id', '=', user.id).execute();
      expect((await repo.ofInstalls([a]))[0]?.markedBy).toBeNull();
      await meta().db.deleteFrom('adminium_manifests').where('id', '=', a).execute();
      expect(await repo.ofInstalls([a])).toEqual([]);
    });
  });
}

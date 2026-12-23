// SPDX-License-Identifier: MIT
/** recordsSaidRepo: the rows somebody was told of before they go for good. */
import { describe, expect, it } from 'vitest';

import { firstRun, recordsSaidRepo, SAID_AT_ONCE, saidRow } from '../src/index.js';
import { TEST_DIALECTS, useMetaDb } from './helpers/db.js';

const NOTES = 'conn_1/studio/notes';
const SALES = 'conn_1/studio/sales';

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`recordsSaidRepo [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, firstRun);
    const lines = (name: string, count: number, from = 0) => Array.from({ length: count }, (_, at) => saidRow(name, 'public.t', String(from + at)));

    it('writes a line once, with the day it was first said for, and names nobody', async () => {
      const said = recordsSaidRepo(meta());
      const [one, two] = lines(NOTES, 2) as [string, string];
      await said.add(NOTES, [one], '2030-01-08');
      await said.add(NOTES, [one, two], '2030-01-15');
      await said.add(NOTES, [], '2030-01-15');
      expect(await said.among([one, two, saidRow(SALES, 'public.t', '0')])).toEqual(new Map([[one, '2030-01-08'], [two, '2030-01-15']]));
      expect(await said.among([])).toEqual(new Map());
      // A row of a class, of a table, of a key: three different lines.
      expect(new Set([saidRow(NOTES, 'public.t', '1'), saidRow(SALES, 'public.t', '1'), saidRow(NOTES, 'public.u', '1'), saidRow(NOTES, 'public.t', '2')]).size).toBe(4);
      const rows = await meta().db.selectFrom('adminium_records_said').selectAll().execute();
      expect(JSON.stringify(rows)).not.toMatch(/studio|notes|public/);
      await expect(said.add(NOTES, lines(NOTES, SAID_AT_ONCE + 1), '2030-01-15')).rejects.toThrow('At most');
    });

    it('goes through a class page by page, by day, and drops what it is given', async () => {
      const said = recordsSaidRepo(meta());
      const early = lines(NOTES, SAID_AT_ONCE);
      const late = lines(NOTES, 30, 1_000);
      expect(await said.any(NOTES)).toBe(false);
      await said.add(NOTES, early, '2030-01-08');
      await said.add(NOTES, late, '2030-01-15');
      await said.add(SALES, lines(SALES, 3), '2030-01-08');
      expect([await said.any(NOTES), await said.any('conn_1/studio/other')]).toEqual([true, false]);
      const first = await said.page(NOTES, null);
      const rest = await said.page(NOTES, first.at(-1)!);
      expect([first.length, [...first, ...rest].sort()]).toEqual([SAID_AT_ONCE, [...early, ...late].sort()]);
      const due = await said.page(NOTES, null, '2030-01-14');
      expect(due.sort()).toEqual([...early].sort());
      expect([await said.drop(due), await said.drop([])]).toEqual([SAID_AT_ONCE, 0]);
      expect((await said.page(NOTES, null)).sort()).toEqual([...late].sort());
      // Of classes that are not there any more.
      expect(await said.ofOthers([NOTES, SALES])).toEqual([]);
      expect((await said.ofOthers([NOTES])).sort()).toEqual(lines(SALES, 3).sort());
      await said.drop(lines(SALES, 3));
      expect([await said.ofOthers([NOTES]), (await said.ofOthers([])).length]).toEqual([[], 30]);
    });
  });
}

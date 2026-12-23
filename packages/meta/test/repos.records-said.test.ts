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
    const lines = (name: string, count: number, from = 0) => Array.from({ length: count }, (_, at) => saidRow(name, 'public.t', String(from + at), '2020-01-01'));

    it('writes a line once, with the day it was first said for, and names nobody', async () => {
      const said = recordsSaidRepo(meta());
      const [one, two] = lines(NOTES, 2) as [string, string];
      await said.add(NOTES, [one], '2030-01-08');
      await said.add(NOTES, [one, two], '2030-01-15');
      await said.add(NOTES, [], '2030-01-15');
      expect(await said.among([one, two, saidRow(SALES, 'public.t', '0', '2020-01-01')])).toEqual(new Map([[one, '2030-01-08'], [two, '2030-01-15']]));
      expect(await said.among([])).toEqual(new Map());
      // Another class, another table, another key, or the same key on another day: each a line of its own.
      expect(new Set([[NOTES, 'public.t', '1', '2020-01-01'], [SALES, 'public.t', '1', '2020-01-01'], [NOTES, 'public.u', '1', '2020-01-01'], [NOTES, 'public.t', '2', '2020-01-01'], [NOTES, 'public.t', '1', '2021-01-01']].map((one) => saidRow(...(one as [string, string, string, string])))).size).toBe(5);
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

// SPDX-License-Identifier: MIT
/** refundNotesRepo: one note a record, taken once, and an earlier move never taken for a later one. */
import { describe, expect, it } from 'vitest';

import { firstRun, refundNotesRepo } from '../src/index.js';
import { TEST_DIALECTS, useMetaDb } from './helpers/db.js';

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`refundNotesRepo [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, firstRun);
    const of = (rowKey: string, connectionId = 'conn_1') => ({ connectionId, tableName: 'public.trips', rowKey });
    const move = (rowKey: string, movedAt: number, amount: string | null = null) => ({ ...of(rowKey), fromState: 'booked', toState: 'cancelled', verdict: 'refund' as const, amount, movedAt });

    it('a later move of the record takes the note over, and what was read of the earlier one takes nothing', async () => {
      const notes = refundNotesRepo(meta());
      const first = await notes.put(move('7', 100));
      expect(await notes.of(of('7'))).toEqual(first);
      const second = await notes.put({ ...move('7', 200, '40.00'), verdict: 'owed' });
      expect(await notes.of(of('7'))).toEqual({ ...first, token: second.token, movedAt: 200, amount: '40.00', verdict: 'owed' });
      expect([await notes.stands(first), await notes.take(first), await notes.stands(second)]).toEqual([false, false, true]);
      expect(await Promise.all([notes.take(second), notes.take(second)]).then((all) => all.filter(Boolean))).toHaveLength(1);
      expect([await notes.of(of('7')), await notes.of(of('7', 'conn_2'))]).toEqual([null, null]);
    });

    it('lists what was written down by a moment, the oldest first, page after page', async () => {
      const notes = refundNotesRepo(meta());
      for (const [key, at] of [['a', 30], ['b', 10], ['c', 10], ['d', 20], ['e', 99]] as const) await notes.put(move(key, at));
      const seen: string[] = [];
      let after: Awaited<ReturnType<typeof notes.upTo>>[number] | undefined;
      for (;;) {
        const page = await notes.upTo(50, 2, after);
        seen.push(...page.map((one) => one.rowKey));
        after = page.at(-1);
        if (page.length < 2) break;
      }
      expect([seen.slice(0, 2).sort(), seen.slice(2)]).toEqual([['b', 'c'], ['d', 'a']]);
    });
  });
}

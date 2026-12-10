// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A signed-in customer's activity (wave 0171, plan 89 S6) on every available dialect: looks are kept per customer
 * row, newest first, at most 500 per customer (the oldest go); a look past a column's width is dropped; a customer's
 * looks are deleted together (by install or everywhere); the sweep takes looks before its time.
 */
import { describe, expect, it } from 'vitest';

import { ACTIVITY_PER_CUSTOMER, customerActivityRepo } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const look = (n: number, more: Partial<{ installId: string; claimedRow: string; thing: string; entry: string }> = {}) => ({
  installId: 'mf_shop',
  entry: 'products',
  claimedTable: 't_customers',
  claimedRow: '7',
  thing: `p${String(n)}`,
  at: 1_000 + n,
  ...more,
});

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`a customer's activity [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);

    it('keeps a customer\'s newest 500, newest first, and drops a look too wide for its columns', async () => {
      const activity = customerActivityRepo(meta());
      expect(ACTIVITY_PER_CUSTOMER).toBe(500);
      expect(await activity.add(Array.from({ length: 498 }, (_, n) => look(n)))).toBe(498);
      expect(await activity.add([look(498), look(499), look(500), look(501), look(1, { claimedRow: '8' }), look(9, { thing: 'x'.repeat(65) })])).toBe(5);
      const mine = await activity.list({ claimedTable: 't_customers', claimedRow: '7' });
      expect(mine).toHaveLength(500);
      expect(mine[0]).toMatchObject({ thing: 'p501', at: 1_501, entry: 'products', installId: 'mf_shop' });
      expect(mine.at(-1)!.thing).toBe('p2');
      expect(await activity.list({ claimedTable: 't_customers', claimedRow: '8' })).toHaveLength(1);
      expect(await activity.list({ claimedTable: 't_customers', claimedRow: '7' }, { limit: 3 })).toHaveLength(3);
    });

    it('deletes one customer\'s looks, by install or everywhere, and sweeps by age', async () => {
      const activity = customerActivityRepo(meta());
      await activity.add([look(1), look(2, { installId: 'mf_other' }), look(3, { claimedRow: '8' }), look(4, { claimedRow: '8' })]);
      expect(await activity.deleteClaimed({ installId: 'mf_other', claimedTable: 't_customers', claimedRow: '7' })).toBe(1);
      expect(await activity.deleteClaimed({ claimedTable: 't_customers', claimedRow: '7' })).toBe(1);
      expect(await activity.purgeBefore(1_004)).toBe(1);
      expect((await activity.list({ claimedTable: 't_customers', claimedRow: '8' })).map((one) => one.thing)).toEqual(['p4']);
    });
  });
}

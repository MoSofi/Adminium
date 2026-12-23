// SPDX-License-Identifier: MIT
/**
 * Wave 0271 gives a payment's dispute a check of its own. A look a person took
 * at an open dispute was the payment's one check before it: it moves over, and
 * what the dispute hid (a refund owed) needs a look again. Any other check
 * stays where it is — on every available dialect.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ALL_MIGRATIONS, applyMigrations, paymentAttemptsRepo } from '../src/index.js';
import { TEST_DIALECTS, type TestDb } from './helpers/db.js';

const BEFORE = ALL_MIGRATIONS.filter((m) => m.name < '0271_refund_waits');

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`0271 gives a dispute its own check [${dialect.name}]`, () => {
    let t: TestDb;
    let n = 0;
    beforeEach(async () => {
      t = await dialect.make();
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: BEFORE });
    });
    afterEach(async () => t.destroy());

    async function attempt(set: Record<string, unknown>): Promise<string> {
      n += 1;
      const made = (await paymentAttemptsRepo(t.meta).create({ provider: 'demo', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: null, tableName: 'orders', rowKey: String(n) }, payableLabel: 'P', amount: '40.00', currency: 'EUR', linkId: null, nonce: `nonce-${String(n)}`, createdBy: null }, 1_000))!;
      await t.meta.db.updateTable('adminium_payment_attempts').set(set as never).where('id', '=', made.id).execute();
      return made.id;
    }
    const looked = { checkedAt: 6_000, checkedBy: 'usr_1', checkNote: 'Answered.' };
    const owed = { problemCode: 'REFUND_OWED', flaggedAt: 4_000, checkCode: 'REFUND_OWED' };

    it('moves the look at an open dispute over, and leaves every other check alone', async () => {
      const disputed = await attempt({ ...looked, disputeState: 'open', disputedAt: 5_000 });
      const hidden = await attempt({ ...looked, ...owed, disputeState: 'open', disputedAt: 5_000 });
      const before = await attempt({ ...looked, ...owed, checkedAt: 4_500, disputeState: 'open', disputedAt: 5_000 });
      const closed = await attempt({ ...looked, ...owed, disputeState: 'closed', disputedAt: 5_000 });
      const plain = await attempt({ ...looked, ...owed });
      expect((await applyMigrations(t.meta.db, { dialect: t.meta.dialect })).applied).toContain('0271_refund_waits');
      const rowOf = async (id: string) => {
        const row = await t.meta.db.selectFrom('adminium_payment_attempts').selectAll().where('id', '=', id).executeTakeFirstOrThrow();
        const num = (value: unknown) => (value === null ? null : Number(value));
        return { check: [num(row.checkedAt), row.checkedBy, row.checkNote], dispute: [num(row.disputeCheckedAt), row.disputeCheckedBy, row.disputeCheckNote] };
      };
      const look = [6_000, 'usr_1', 'Answered.'];
      const none = [null, null, null];
      expect((await rowOf(disputed)).dispute).toEqual(look);
      expect(await rowOf(hidden)).toEqual({ check: none, dispute: look });
      expect(await rowOf(before)).toEqual({ check: [4_500, 'usr_1', 'Answered.'], dispute: none });
      expect(await rowOf(closed)).toEqual({ check: look, dispute: none });
      expect(await rowOf(plain)).toEqual({ check: look, dispute: none });
      expect(await paymentAttemptsRepo(t.meta).byId(plain)).toMatchObject({ owedWaits: [], disputeTook: null, disputeCheck: null });
    });
  });
}

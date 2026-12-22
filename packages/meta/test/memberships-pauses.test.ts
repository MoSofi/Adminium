// SPDX-License-Identifier: MIT
/**
 * What the memberships repo keeps for a payer, a member's own pauses, the
 * app's rows of cancellation requests and the list of price offers, on every
 * engine: one open pause a membership, moved only from the state it stands in;
 * the newest offer of each membership, a page at a time.
 */
import { describe, expect, it } from 'vitest';

import { connectionsRepo, membershipsRepo, type DsnCrypto, type Membership, type MembershipStart } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const crypto: DsnCrypto = { encrypt: (plain) => `enc:test:${plain}`, decrypt: (token) => token.slice('enc:test:'.length) };

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`pauses, payers and offers of memberships [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);
    const repo = () => membershipsRepo(meta());
    const table = async () => ({
      connectionId: (await connectionsRepo(meta(), crypto).create({ name: 'studio', engine: 'postgres', introspectDsn: 'postgres://ro:s@db/studio' })).id,
      appKey: 'studio',
      membersTable: 'memberships',
    });
    const joined = async (name: Awaited<ReturnType<typeof table>>, over: Partial<MembershipStart>, at: number): Promise<Membership> => {
      const made = await repo().start({ ...name, customerKey: 'c1', way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active', ...over } as MembershipStart, at);
      if (!made.ok) throw new Error('refused');
      return made.membership;
    };

    it('finds what a person pays for others, and the memberships of many member rows', async () => {
      const name = await table();
      const lea = await joined(name, { customerKey: 'lea', memberKey: '1', payerKey: 'gus' }, 1_000);
      const tom = await joined(name, { customerKey: 'tom', memberKey: '2', payerKey: 'gus' }, 2_000);
      const own = await joined(name, { customerKey: 'gus', memberKey: '3' }, 3_000);
      expect((await repo().forPayer(name, 'gus')).map((one) => one.id)).toEqual([tom.id, lea.id]);
      expect(await repo().forPayer({ ...name, appKey: 'other' }, 'gus')).toEqual([]);
      const by = await repo().forMembers(name, ['1', '3', 'nobody']);
      expect([...by.keys()].sort()).toEqual(['1', '3']);
      expect(by.get('3')!.map((one) => one.id)).toEqual([own.id]);
      expect((await repo().forMembers(name, [])).size).toBe(0);
    });

    it('keeps one open pause a membership, and moves it only from where it stands', async () => {
      const name = await table();
      const one = await joined(name, {}, 1_000);
      const ask = { membershipId: one.id, connectionId: name.connectionId, periods: 1, fromAt: 10_000, untilAt: 20_000, movesTerm: true, fee: '5.00', currency: 'EUR', state: 'unpaid' as const };
      const both = await Promise.all([repo().addPause(ask, 2_000), repo().addPause(ask, 2_000)]);
      const kept = both.filter((pause) => pause !== null);
      expect(kept).toHaveLength(1);
      const id = kept[0]!.id;
      expect(kept[0]).toMatchObject({ state: 'unpaid', movesTerm: true, fee: '5.00', periods: 1, tries: 0, endedAt: null });
      expect((await repo().pausesToStep(name.connectionId)).map((pause) => pause.id)).toEqual([id]);

      expect(await repo().movePause(id, ['running'], { state: 'over' }, 3_000)).toBe(false);
      expect(await repo().movePause(id, [], { state: 'over' }, 3_000)).toBe(false);
      expect(await repo().movePause(id, ['unpaid'], { state: 'booked', pauseKey: '44' }, 3_000)).toBe(true);
      expect((await repo().pausesByKey(name.connectionId, '44')).map((pause) => pause.state)).toEqual(['booked']);
      expect(await repo().movePause(id, ['booked'], { state: 'over' }, 4_000)).toBe(true);
      expect(await repo().pause(id)).toMatchObject({ state: 'over', endedAt: 4_000 });
      expect(await repo().pausesToStep(name.connectionId)).toEqual([]);

      // Its place is free again; a declined resume is looked at though the pause is over.
      const next = await repo().addPause({ ...ask, fromAt: 30_000, untilAt: 40_000, state: 'booked' }, 5_000);
      expect(await repo().movePause(next!.id, ['booked'], { state: 'over', nextTryAt: 41_000, tries: 1 }, 6_000)).toBe(true);
      expect((await repo().pausesToStep(name.connectionId)).map((pause) => pause.nextTryAt)).toEqual([41_000]);
      expect((await repo().pausesOf(one.id)).map((pause) => pause.id)).toEqual([next!.id, id]);
      expect(await repo().pause('mps_none')).toBeNull();
    });

    it('lists the newest offer of each membership, by plan and a page at a time', async () => {
      const name = await table();
      const members = [await joined(name, { customerKey: 'a' }, 1_000), await joined(name, { customerKey: 'b' }, 1_000), await joined(name, { customerKey: 'c', planKey: '8' }, 1_000)];
      const offer = (membership: Membership, amount: string, at: number) => repo().offerPrice({ membershipId: membership.id, amount, previous: '30.00', currency: 'EUR', movesFrom: 90_000, offeredBy: null }, at);
      const first = await offer(members[0]!, '33.00', 2_000);
      expect(await repo().acceptOffer(first.id, 2_500)).toBe(true);
      const again = await offer(members[0]!, '35.00', 3_000);
      const second = await offer(members[1]!, '35.00', 4_000);
      const third = await offer(members[2]!, '45.00', 5_000);
      const all = await repo().offersOf(name, { limit: 10 });
      expect(all.map((one) => [one.offer.id, one.membership.id])).toEqual([[third.id, members[2]!.id], [second.id, members[1]!.id], [again.id, members[0]!.id]]);
      expect((await repo().offersOf(name, { planKey: '7', limit: 10 })).map((one) => one.offer.id)).toEqual([second.id, again.id]);
      const page = await repo().offersOf(name, { limit: 2 });
      const last = page[1]!.offer;
      expect((await repo().offersOf(name, { limit: 2, after: { offeredAt: last.offeredAt, id: last.id } })).map((one) => one.offer.id)).toEqual([again.id]);
      expect(await repo().closeOffers(members[1]!.id, 6_000)).toBe(1);
      expect((await repo().offersOf(name, { planKey: '7', limit: 10 })).map((one) => one.offer.id)).toEqual([again.id]);
    });
  });
}

// SPDX-License-Identifier: MIT
/**
 * CANCELLING AT A SERVICE THAT ENDS ONLY AT ONCE (a wallet, as PayPal), on
 * every meta store: a member who cancels is never charged again, and keeps
 * what they paid for, or their trial, to its end. Bound by a minimum term they
 * are charged to its end and no further, and can take the cancel back until
 * the service is told.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { cancelAtEnd, cancelTakesAt, undoCancel } from '../src/memberships/actions.js';
import { settleMembership } from '../src/memberships/settle.js';
import { DAY_MS, isCurrent } from '../src/memberships/states.js';
import { META_ENGINES } from './meta-dialects.js';
import { addInterval, makeWorld, type World } from './memberships-world.helpers.js';

const T0 = Date.UTC(2027, 0, 10, 9);
const AT_ONCE = { version: '1', acceptedAt: T0, earlyStart: true };

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`cancelling at a wallet service [${engine.name}]`, () => {
    let w: World;
    const paid = async (id: string) => (await w.repo().periodsOf(id)).filter((one) => one.state === 'paid' && one.kind === 'period').length;
    afterEach(async () => {
      await w.close();
    });

    it('ends with the period paid for, never charged again', async () => {
      w = await makeWorld(engine, { at: T0, style: 'wallet' });
      let one = await w.joined({ legal: AT_ONCE });
      const through = addInterval(T0, 'month', 1);
      expect(await cancelAtEnd(w.deps(), w.mapping, one, cancelTakesAt(one, w.plan()))).toEqual({ ok: true });
      await settleMembership(w.deps(), one.id);
      one = await w.get(one.id);
      expect(one).toMatchObject({ status: 'cancelling', paidThrough: through });
      expect(w.memberRow(one)).toMatchObject({ status: 'ending' });
      w.clock.now = through - 60_000;
      expect(isCurrent(one, w.clock.now)).toBe(true);
      w.clock.now = through + 60_000;
      await w.run();
      expect(await w.get(one.id)).toMatchObject({ status: 'ended' });
      expect(await paid(one.id)).toBe(1);
    });

    it('keeps a trial to its end, and charges nothing after it', async () => {
      w = await makeWorld(engine, { at: T0, style: 'wallet' });
      await w.set({ trialsOn: true, trialsNeedCard: true });
      let one = await w.joined({ legal: AT_ONCE, plan: w.plan({ trialDays: 14 }) });
      expect(one.status).toBe('trialing');
      expect(await cancelAtEnd(w.deps(), w.mapping, one, null)).toEqual({ ok: true });
      one = await w.get(one.id);
      expect(one.status).toBe('cancelling');
      expect(isCurrent(one, T0 + 13 * DAY_MS)).toBe(true);
      w.clock.now = T0 + 14 * DAY_MS + 60_000;
      await w.run();
      expect(await w.get(one.id)).toMatchObject({ status: 'ended' });
      expect(await paid(one.id)).toBe(0);
    });

    it('is charged to the end of a minimum term and no further, and can be taken back until then', async () => {
      w = await makeWorld(engine, { at: T0, style: 'wallet' });
      const plan = w.plan({ minimumPeriods: 3 });
      w.planRow({ minimum_periods: 3 });
      let one = await w.joined({ legal: AT_ONCE, plan });
      const end = addInterval(T0, 'month', 3);
      expect(await cancelAtEnd(w.deps(), w.mapping, one, cancelTakesAt(one, plan))).toEqual({ ok: true });
      one = await w.get(one.id);
      expect(one).toMatchObject({ status: 'active', endsOn: end });
      expect(await undoCancel(w.deps(), w.mapping, one)).toEqual({ ok: true });
      one = await w.get(one.id);
      expect(one.endsOn).toBeNull();
      await cancelAtEnd(w.deps(), w.mapping, one, cancelTakesAt(one, plan));
      for (const months of [1, 2, 3, 4]) {
        w.clock.now = addInterval(T0, 'month', months) + 60_000;
        await settleMembership(w.deps(), one.id);
        await w.run();
      }
      expect(await w.get(one.id)).toMatchObject({ status: 'ended' });
      expect(await paid(one.id)).toBe(3);
    });
  });
}

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a plan of a fixed number of periods [${engine.name}]`, () => {
    it.each(['card', 'wallet'] as const)('is charged that often and no more at a %s service', async (style) => {
      const w = await makeWorld(engine, { at: T0, style });
      w.planRow({ max_periods: 3 });
      const one = await w.joined({ legal: AT_ONCE, plan: w.plan({ maxPeriods: 3 }) });
      for (const months of [1, 2, 3, 4]) {
        w.clock.now = addInterval(T0, 'month', months) + 60_000;
        await settleMembership(w.deps(), one.id);
        await w.run();
      }
      expect((await w.repo().periodsOf(one.id)).filter((period) => period.state === 'paid')).toHaveLength(3);
      expect((await w.get(one.id)).status).toBe('ended');
      await w.close();
    });
  });
}

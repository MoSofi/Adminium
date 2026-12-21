// SPDX-License-Identifier: MIT
/**
 * A PLAN OF A FIXED NUMBER OF PAYMENTS counts its own payments only, on every
 * meta store: a member who changes to it after a year on another plan pays all
 * of its 12, at a payment service and by pay link alike. The app's period rows
 * say which plan each was for; where they do not, the audit log does, as far
 * as it is certain, and otherwise nobody is ended and a person is asked.
 */
import { auditRepo, type Membership } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import { entry } from '../../../packages/manifest/test/memberships-fixture.js';
import { changePlan, servicePriceRef } from '../src/memberships/actions.js';
import type { MembershipPlan } from '../src/memberships/plans.js';
import { servedOut } from '../src/memberships/served.js';
import { settleMembership } from '../src/memberships/settle.js';
import { deskPaid, movePrice } from '../src/memberships/staff.js';
import { startMembership } from '../src/memberships/signup.js';
import { DAY_MS } from '../src/memberships/states.js';
import { META_ENGINES } from './meta-dialects.js';
import { addInterval, makeWorld, type World } from './memberships-world.helpers.js';

const T0 = Date.UTC(2026, 0, 10, 9);
const AT_ONCE = { version: '2027-01', acceptedAt: T0, earlyStart: true };
const NAMED = { periods: { ...(entry()['periods'] as Record<string, unknown>), plan: 'plan_id' } };
const month = (count: number) => addInterval(T0, 'month', count);
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, at) => from + at);

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a plan of 12 payments [${engine.name}]`, () => {
    let w: World;
    let open: MembershipPlan;
    let twelve: MembershipPlan;
    const world = async (named = true) => {
      w = await makeWorld(engine, { at: T0, ...(named ? { over: NAMED } : {}) });
      open = w.plan();
      twelve = w.plan({ key: '8', name: 'Twelve', amount: '20.00', maxPeriods: 12 });
      const plans = w.rows.get(w.mapping.plans.table)!;
      plans.push({ ...plans[0]!, id: 8, name: 'Twelve', price: '20.00', max_periods: 12 });
    };
    afterEach(async () => {
      await w.close();
    });
    const act = (action: string, id: string | null, at: number) =>
      auditRepo(w.meta).append({ actorKind: 'system', actorId: null, actorLabel: 'x', category: action.startsWith('payments.') ? 'payments' : 'data', action, connectionId: w.connectionId, entity: null, changes: { after: id === null ? {} : { membership: id } } }, at);
    const periods = async (id: string) => (await w.repo().periodsOf(id)).filter((one) => one.kind === 'period' && one.state !== 'void');
    const paid = async (id: string) => (await periods(id)).filter((one) => one.state === 'paid').length;

    // ── At a payment service ──
    const joined = (plan: MembershipPlan) => w.joined({ legal: AT_ONCE, plan });
    const through = async (id: string, months: readonly number[]) => {
      for (const count of months) {
        w.clock.now = month(count) + 60_000;
        await settleMembership(w.deps(), id);
        await w.run();
      }
    };
    const change = async (id: string, from: MembershipPlan, to: MembershipPlan, logged = true) => {
      const one = await w.get(id);
      const answer = await changePlan(w.deps(), w.mapping, one, { plan: to, current: from, settings: w.settings(), when: 'renewal', returnUrl: '', priceRefOf: (next) => servicePriceRef(w.deps(), one, w.mapping, next) });
      expect(answer).toMatchObject({ ok: true });
      if (logged) await act('membership.change', id, w.clock.now);
    };

    it('is charged 12 more after 12 months of an open plan, then stops', async () => {
      await world();
      const one = await joined(open);
      await through(one.id, range(1, 11));
      expect(await paid(one.id)).toBe(12);
      await change(one.id, open, twelve);
      // Booked, not begun: neither this read nor the hourly run ends anything.
      await w.run();
      expect(await w.get(one.id)).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
      await through(one.id, range(12, 22));
      expect(await w.get(one.id)).toMatchObject({ status: 'active', planKey: '8', cancelAtPeriodEnd: false, needsLook: false });
      expect(await paid(one.id)).toBe(23);
      await through(one.id, [23]);
      expect(await w.get(one.id)).toMatchObject({ status: 'cancelling', paidThrough: month(24) });
      await through(one.id, [24, 25]);
      expect(await paid(one.id)).toBe(24);
      expect((await w.get(one.id)).status).toBe('ended');
    });

    it('left for an open plan stops nothing, even at its last payment', async () => {
      await world();
      const one = await joined(twelve);
      await through(one.id, range(1, 10));
      await change(one.id, twelve, open);
      await through(one.id, range(11, 14));
      expect(await w.get(one.id)).toMatchObject({ status: 'active', planKey: '7', cancelAtPeriodEnd: false });
      expect(await paid(one.id)).toBe(15);
    });

    it('still counts what was paid before staff moved its price', async () => {
      await world();
      const one = await joined(twelve);
      await through(one.id, range(1, 4));
      const dearer = { ...twelve, amount: '22.00' };
      w.rows.get(w.mapping.plans.table)![1]!['price'] = '22.00';
      expect(await movePrice({ ...w.deps() }, w.mapping, await w.get(one.id), dearer, { settings: { priceConsent: 'off' } as never })).toMatchObject({ ok: true });
      for (const count of range(5, 13)) {
        w.clock.now = month(count) - DAY_MS;
        await w.run();
        await through(one.id, [count]);
      }
      const amounts = (await periods(one.id)).map((period) => period.amount);
      expect(new Set(amounts)).toEqual(new Set(['20.00', '22.00']));
      expect(amounts).toHaveLength(12);
      expect((await w.get(one.id)).status).toBe('ended');
    });

    it('counts a payment given back: no thirteenth is charged for it', async () => {
      await world();
      const one = await joined(twelve);
      await through(one.id, range(1, 5));
      const third = (await periods(one.id)).find((period) => period.startsAt === month(2))!;
      await w.meta.db.updateTable('adminium_membership_periods').set({ state: 'refunded', attemptId: null }).where('id', '=', third.id).execute();
      await through(one.id, range(6, 13));
      expect(await periods(one.id)).toHaveLength(12);
      expect(await paid(one.id)).toBe(11);
      expect((await w.get(one.id)).status).toBe('ended');
    });

    // ── Where the app's rows name no plan ──
    it('is counted by the audit log where no row names a plan, once the change is seen in the prices', async () => {
      await world(false);
      await act('membership.start', null, T0);
      const one = await joined(open);
      await through(one.id, range(1, 11));
      await change(one.id, open, twelve);
      await through(one.id, range(12, 22));
      expect(await w.get(one.id)).toMatchObject({ status: 'active', planKey: '8', cancelAtPeriodEnd: false, needsLook: false });
      await through(one.id, [23]);
      expect(await w.get(one.id)).toMatchObject({ status: 'cancelling', paidThrough: month(24) });
    });

    it('ends nobody and asks for a look where nothing makes it certain', async () => {
      await world(false);
      await act('membership.start', null, T0);
      const same = { ...twelve, amount: '30.00' };
      w.rows.get(w.mapping.plans.table)![1]!['price'] = '30.00';
      const one = await joined(open);
      await through(one.id, range(1, 11));
      // The same price on both plans: when the change took effect cannot be seen.
      await change(one.id, open, same);
      await through(one.id, range(12, 24));
      expect(await w.get(one.id)).toMatchObject({ status: 'active', planKey: '8', cancelAtPeriodEnd: false, needsLook: true, needsLookReason: 'periodCount' });
      // Marked once: later runs do not ask its service for it again.
      expect(await w.run()).toMatchObject({ settled: 0 });
    });

    it('trusts a log with no change in it only when it reaches back to the joining', async () => {
      await world(false);
      const one = await joined(twelve);
      await through(one.id, range(1, 10));
      const now = await w.get(one.id);
      const ask = (most: number, of: Partial<Membership> = {}) => servedOut(w.deps(), w.mapping, { ...now, ...of }, most);
      expect(await ask(12)).toBe('no');
      // One store for the file: other memberships' joinings are there, so this one is made older than all of them.
      expect(await ask(11, { createdAt: 0 })).toBe('unsure');
      await act('membership.start', null, T0);
      expect(await ask(11)).toBe('yes');
      expect(await ask(11, { nextPlanKey: '7' })).toBe('no');
      await act('membership.change', one.id, month(3) + DAY_MS);
      expect(await ask(11)).toBe('unsure');
    });

    // ── By pay link ──
    const linked = async (plan: MembershipPlan): Promise<string> => {
      const started = await startMembership(w.deps(), w.request({ way: 'link', plan }));
      if (!started.ok) throw new Error(JSON.stringify(started));
      return started.membershipId;
    };
    const payDue = async (id: string): Promise<boolean> => {
      const due = (await periods(id)).find((one) => one.state === 'due');
      if (due === undefined) return false;
      expect(await deskPaid(w.deps(), w.mapping, await w.get(id), due.id)).toEqual({ ok: true });
      return true;
    };
    /** The renewal of each of these months, written ahead and paid. */
    const renewed = async (id: string, months: readonly number[]): Promise<number> => {
      let count = 0;
      for (const at of months) {
        w.clock.now = month(at) - 2 * DAY_MS;
        await w.run();
        if (await payDue(id)) count += 1;
      }
      return count;
    };

    it('by pay link: 12 more after 12 months of an open plan, then no other is written', async () => {
      await world();
      const id = await linked(open);
      await payDue(id);
      expect(await renewed(id, range(1, 11))).toBe(11);
      await change(id, open, twelve);
      expect(await renewed(id, range(12, 23))).toBe(12);
      expect(await w.get(id)).toMatchObject({ status: 'active', planKey: '8', paidThrough: month(24) });
      expect(await renewed(id, [24])).toBe(0);
      expect(await w.get(id)).toMatchObject({ status: 'cancelling', cancelAtPeriodEnd: true, paidThrough: month(24) });
    });

    it('by pay link: left for an open plan, even at its last payment, goes on', async () => {
      await world();
      const id = await linked(twelve);
      await payDue(id);
      await renewed(id, range(1, 11));
      await change(id, twelve, open);
      expect(await renewed(id, range(12, 14))).toBe(3);
      expect(await w.get(id)).toMatchObject({ status: 'active', planKey: '7' });
    });

    it('by pay link: a month given back and billed again is one of the 12, not two', async () => {
      await world();
      const id = await linked(twelve);
      await payDue(id);
      await renewed(id, range(1, 4));
      const fifth = (await periods(id)).find((one) => one.startsAt === month(4))!;
      await w.repo().movePeriod(fifth.id, ['paid'], { state: 'refunded' }, w.clock.now);
      const one = await w.get(id);
      await w.repo().move(id, one.version, { paidThrough: month(4) }, w.clock.now);
      await w.run();
      expect(await payDue(id)).toBe(true);
      expect(await renewed(id, range(5, 11))).toBe(7);
      expect(new Set((await periods(id)).map((period) => period.startsAt)).size).toBe(12);
      expect(await w.get(id)).toMatchObject({ status: 'active', paidThrough: month(12) });
      expect(await renewed(id, [12])).toBe(0);
      expect(await w.get(id)).toMatchObject({ status: 'cancelling', paidThrough: month(12) });
    });

    it('by pay link: uncertain, the next period is written and a person is asked', async () => {
      await world(false);
      const id = await linked(twelve);
      await payDue(id);
      await act('membership.start', null, T0);
      await act('membership.change', id, T0 + DAY_MS);
      expect(await renewed(id, range(1, 12))).toBe(12);
      expect(await w.get(id)).toMatchObject({ status: 'active', needsLook: true, needsLookReason: 'periodCount' });
    });
  });
}

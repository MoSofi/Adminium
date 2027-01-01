// SPDX-License-Identifier: MIT
/**
 * A MEMBERSHIP WHOSE APP CHANGED ITS CURRENCY, at a payment service and by
 * the daily run: a trial joins at the new price, a booked change is taken
 * back at the member's own, and a currency typed in the app's settings that
 * is none never leaves a member unbilled.
 */
import { describe, expect, it } from 'vitest';

import { changePlan } from '../src/memberships/actions.js';
import { runMembershipsDaily } from '../src/memberships/daily.js';
import { readPlan } from '../src/memberships/link.js';
import { settleMembership } from '../src/memberships/settle.js';
import { joinFromTrial, startMembership, type SignupDeps } from '../src/memberships/signup.js';
import { DAY_MS } from '../src/memberships/states.js';
import { makeWorld, type World } from './memberships-world.helpers.js';
import { META_ENGINES } from './meta-dialects.js';

const T0 = Date.UTC(2027, 0, 5, 9);

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a membership after the app's currency was changed [${engine.name}]`, () => {
    /** The world's own, with the app selling in another currency. */
    const selling = (w: World, currency: string): SignupDeps => {
      const deps = w.deps();
      return { ...deps, sources: { ...deps.sources, connectionCurrency: async () => currency } as never };
    };

    it('joins from a trial at the price in the new currency, and the charge is as agreed', async () => {
      const w = await makeWorld(engine, { at: T0 });
      await w.set({ trialsOn: true, trialsNeedCard: false });
      const started = await startMembership(w.deps(), w.request({ way: 'trial', plan: w.plan({ trialDays: 14 }), service: null }));
      if (!started.ok) throw new Error(JSON.stringify(started));
      const { way: _way, quantity: _quantity, legal: _legal, ...request } = w.request({ plan: w.plan({ amount: '4500', currency: 'JPY', trialDays: 14 }) });
      expect(await joinFromTrial(selling(w, 'JPY'), request, await w.get(started.membershipId))).toMatchObject({ ok: true });
      const held = await w.get(started.membershipId);
      expect(held).toMatchObject({ way: 'provider', currency: 'JPY', priceAmount: '4500' });
      await w.backend.completeSignup(held.signupRef!, 'succeeds');
      await settleMembership(selling(w, 'JPY'), held.id);
      expect(await w.get(held.id)).toMatchObject({ currency: 'JPY', priceAmount: '4500', needsLook: false });
      await w.close();
    });

    it('takes a booked change back at the price the member pays', async () => {
      const w = await makeWorld(engine, { at: T0 });
      const one = await w.joined();
      const plans = w.rows.get(w.mapping.plans.table)!;
      plans.push({ ...plans[0]!, id: 8, name: 'Plus', price: '45.00' });
      const change = { current: null, settings: { upgradesAtOnce: false }, when: 'renewal' as const, returnUrl: '', by: 'staff' as const };
      expect(await changePlan(w.deps(), w.mapping, one, { ...change, plan: (await readPlan(w.deps(), w.mapping, one, '8'))! })).toMatchObject({ ok: true });
      w.planRow({ price: '4500' });
      const yen = selling(w, 'JPY');
      const now = await w.get(one.id);
      expect(now.nextPlanKey).toBe('8');
      expect(await changePlan(yen, w.mapping, now, { ...change, plan: (await readPlan(yen, w.mapping, now, '7'))! })).toMatchObject({ ok: true });
      expect(await w.get(one.id)).toMatchObject({ planKey: '7', nextPlanKey: null, priceAmount: '30.00', currency: 'EUR' });
      await w.close();
    });

    it.each(['EU', '€'])('goes on billing a member by pay link while the settings say "%s"', async (typed) => {
      const w = await makeWorld(engine, { at: T0 });
      const one = await w.joined({ way: 'link' });
      await w.payDue(one);
      const paid = await w.get(one.id);
      w.clock.now = paid.paidThrough! - 6 * DAY_MS;
      await runMembershipsDaily(selling(w, typed), w.connectionId);
      expect((await w.repo().periodsOf(one.id)).filter((period) => period.state === 'due')).toMatchObject([{ amount: '30.00', currency: 'EUR' }]);
      expect(await w.get(one.id)).toMatchObject({ status: 'active' });
      await w.close();
    });
  });
}

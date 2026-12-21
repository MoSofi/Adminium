// SPDX-License-Identifier: MIT
/**
 * CANCELLING AT A SERVICE THAT ENDS ONLY AT ONCE (a wallet, as PayPal), on
 * every meta store: a member who cancels is never charged again, and keeps
 * what they paid for, or their trial, to its end. Bound by a minimum term they
 * are charged to its end and no further, and can take the cancel back until
 * the service is told.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { entry } from '../../../packages/manifest/test/memberships-fixture.js';
import { cancelReceivedLines, seedBuiltinEmailTemplates, translatorForLocale } from '../src/email/builtins.js';
import { configureEmailRuntime, resetEmailRuntime } from '../src/email/send.js';
import { canTakeBack, cancelAtEnd, cancelTakesAt, undoCancel } from '../src/memberships/actions.js';
import { cancelDeclared } from '../src/memberships/cancel-form.js';
import { endEveryState, runEndEvery } from '../src/memberships/end-every.js';
import { settleMembership } from '../src/memberships/settle.js';
import { DAY_MS, isCurrent } from '../src/memberships/states.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES } from './meta-dialects.js';
import { addInterval, makeWorld, type World } from './memberships-world.helpers.js';
import { mailOf, mailReady } from './person-fixture.js';

const T0 = Date.UTC(2027, 0, 10, 9);
/** An app whose period rows name their plan. */
const NAMED = { periods: { ...(entry()['periods'] as Record<string, unknown>), plan: 'plan_id' } };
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
      expect(await cancelAtEnd(w.deps(), w.mapping, one, cancelTakesAt(one, w.plan(), addInterval))).toEqual({ ok: true });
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
      expect(await cancelAtEnd(w.deps(), w.mapping, one, cancelTakesAt(one, plan, addInterval))).toEqual({ ok: true });
      one = await w.get(one.id);
      expect(one).toMatchObject({ status: 'active', endsOn: end });
      expect(await undoCancel(w.deps(), w.mapping, one)).toEqual({ ok: true });
      one = await w.get(one.id);
      expect(one.endsOn).toBeNull();
      await cancelAtEnd(w.deps(), w.mapping, one, cancelTakesAt(one, plan, addInterval));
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
    let w: World;
    afterEach(async () => {
      await w.close();
    });
    const through = async (id: string, months: readonly number[]) => {
      for (const count of months) {
        w.clock.now = addInterval(T0, 'month', count) + 60_000;
        await settleMembership(w.deps(), id);
        await w.run();
      }
    };
    const paid = async (id: string) => (await w.repo().periodsOf(id)).filter((period) => period.state === 'paid').length;

    it.each(['card', 'wallet'] as const)('is charged that often and no more at a %s service', async (style) => {
      w = await makeWorld(engine, { at: T0, style, over: NAMED });
      w.planRow({ max_periods: 3 });
      const one = await w.joined({ legal: AT_ONCE, plan: w.plan({ maxPeriods: 3 }) });
      await through(one.id, [1]);
      expect(await w.get(one.id)).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
      await through(one.id, [2, 3, 4]);
      expect(await paid(one.id)).toBe(3);
      expect((await w.get(one.id)).status).toBe('ended');
    });

    it('stops one already charged past its last period, at the end of what is paid', async () => {
      w = await makeWorld(engine, { at: T0, over: NAMED });
      // Joined with no such count, and charged on: the price's own count is what is read.
      const one = await w.joined({ legal: AT_ONCE });
      await through(one.id, [1, 2, 3]);
      await w.meta.db.updateTable('adminium_membership_prices').set({ maxCycles: 3, cyclesEnforced: (w.meta.dialect === 'postgres' ? false : 0) as never }).where('id', '=', (await w.get(one.id)).priceId!).execute();
      // Nobody writes: the hourly run finds it, before it is charged again.
      expect(await w.run()).toMatchObject({ settled: 1, failed: 0 });
      expect(await w.get(one.id)).toMatchObject({ status: 'cancelling', paidThrough: addInterval(T0, 'month', 4) });
      await through(one.id, [4]);
      expect(await paid(one.id)).toBe(4);
      expect((await w.get(one.id)).status).toBe('ended');
    });
  });
}

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`what is said of a cancel nothing takes back [${engine.name}]`, () => {
    let w: World;
    const open = async (style: 'card' | 'wallet') => {
      w = await makeWorld(engine, { at: T0, style, fresh: true });
      configureEmailRuntime({ secret: TEST_SECRET });
      await seedBuiltinEmailTemplates(w.meta);
      await mailReady(w.meta);
    };
    afterEach(async () => {
      resetEmailRuntime();
      await w.close();
    });
    const undo = (locale: string) => translatorForLocale(w.meta, locale).then(({ t }) => cancelReceivedLines(t, { endsOn: 'X', final: true }).undoLine);

    it.each([
      ['wallet', true, 'Not you? It has ended at the payment service and cannot be taken back.', 'Sign in'],
      ['card', false, 'Not you? Sign in', 'cannot be taken back'],
    ] as const)('at a %s service, on the cancel page and three days before the end', async (style, final, says, never) => {
      await open(style);
      const one = await w.joined({ legal: AT_ONCE });
      expect(await cancelDeclared(w.deps(), w.mapping, one, { plan: w.plan(), earliest: one.paidThrough, wished: null, by: 'form', receivedAt: T0 })).toEqual({ outcome: 'cancelled', endsAt: one.paidThrough, final });
      // Sent once more while it is ending: the same answer.
      expect(await cancelDeclared(w.deps(), w.mapping, await w.get(one.id), { plan: w.plan(), earliest: one.paidThrough, wished: null, by: 'form', receivedAt: T0 })).toMatchObject({ outcome: 'ending', final });
      expect(canTakeBack(await w.get(one.id))).toBe(!final);
      w.clock.now = one.paidThrough! - 2 * DAY_MS;
      expect(await w.run()).toMatchObject({ notices: 1 });
      const [mail] = (await mailOf(w.meta)).filter((sent) => sent.template === 'membership-form-ending');
      expect(mail!.text).toContain(says);
      expect(mail!.text).not.toContain(never);
    });

    it('in every language, and only then', async () => {
      await open('wallet');
      const said = new Set<string>();
      for (const locale of ['en_US', 'de_DE', 'fr_FR', 'cs_CZ', 'da_DK', 'ar_EG', 'zh_CN', 'zh_TW']) said.add(await undo(locale));
      expect(said.size).toBe(8);
      const { t } = await translatorForLocale(w.meta, 'en_US');
      expect(cancelReceivedLines(t, { endsOn: 'X' }).undoLine).toContain('Sign in before then');
      expect(cancelReceivedLines(t, { endsOn: 'X', over: true }).undoLine).toBe('');
    });

    it('when every membership is ended at once: those a wallet ended are counted as past taking back', async () => {
      await open('wallet');
      const one = await w.joined({ legal: AT_ONCE });
      expect(await runEndEvery(w.deps(), w.table(), false, null)).toEqual({ done: 1, away: 0 });
      expect(await endEveryState(w.deps(), w.table())).toMatchObject({ ended: [one.id], atOnce: [one.id] });
      await w.close();
      await open('card');
      await w.joined({ legal: AT_ONCE });
      await runEndEvery(w.deps(), w.table(), false, null);
      expect(await endEveryState(w.deps(), w.table())).toMatchObject({ atOnce: [] });
    });
  });
}

// SPDX-License-Identifier: MIT
/**
 * A MEMBERSHIP THAT STARTS AFTER THE WITHDRAWAL PERIOD, on every meta store.
 *
 * A person who does not ask to start at once is `scheduled` until the
 * fifteenth day: held, not current, nothing charged, and nowhere a trial. The
 * card is first charged on that day; a pay link has its joining fee and its
 * first period due then, each on its own. The minimum term counts from the
 * start, the withdrawal from the day it was joined. It can be cancelled,
 * withdrawn from and ended by staff before it begins. An app that names no
 * start is as it was.
 */
import { startAfterWithdrawal, minimumTermEnd, termStart, withdrawUntil } from '../src/memberships/terms.js';
import { afterEach, describe, expect, it } from 'vitest';

import { cancelAtEnd, cancelTakesAt, undoCancel, withdraw } from '../src/memberships/actions.js';
import { cancelDeclared } from '../src/memberships/cancel-form.js';
import { claimMembershipEvent } from '../src/memberships/events.js';
import { earliestFromReceipt } from '../src/memberships/requests.js';
import { settleMembership } from '../src/memberships/settle.js';
import { startMembership } from '../src/memberships/signup.js';
import { cancelNow, pauseMembership } from '../src/memberships/staff.js';
import { DAY_MS, isCurrent } from '../src/memberships/states.js';
import { stopSecondSubscription } from '../src/memberships/stray.js';
import { coolingOffPeriod, endingOf, sendTrialReminder } from '../src/memberships/uk.js';
import { contractBase } from '../src/memberships/uk-hold.js';
import { coversMoment, heldNow, scheduledFor } from '../src/memberships/who.js';
import { META_ENGINES } from './meta-dialects.js';
import { addInterval, credentials, makeWorld, type World, type WorldOptions } from './memberships-world.helpers.js';

const T0 = Date.UTC(2027, 0, 10, 9);
const STARTS = Date.UTC(2027, 0, 25, 1);
const LATER = { startsAt: 'starts_at', status: { column: 'status', values: { pending: 'pending', scheduled: 'scheduled', trialing: 'trial', active: 'active', pastDue: 'past_due', lapsed: 'lapsed', paused: 'paused', cancelling: 'ending', ended: 'ended' } } };

describe('the day a membership starts', () => {
  it('is the fifteenth day after the one it was joined on, on the business’s calendar', () => {
    expect(startAfterWithdrawal(T0, 'UTC')).toBe(STARTS);
    // Half past eleven at night in Berlin is still that day, though UTC's evening; half past midnight is the next.
    expect(new Date(startAfterWithdrawal(Date.UTC(2027, 0, 10, 22, 30), 'Europe/Berlin')).toISOString()).toBe('2027-01-25T00:00:00.000Z');
    expect(new Date(startAfterWithdrawal(Date.UTC(2027, 0, 10, 23, 30), 'Europe/Berlin')).toISOString()).toBe('2027-01-26T00:00:00.000Z');
    // Always past the whole of the fourteenth day, and more than the two days a service needs.
    for (const zone of ['UTC', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles', 'Pacific/Auckland', 'Asia/Kolkata']) {
      for (let hour = 0; hour < 24; hour += 1) expect(startAfterWithdrawal(T0 + hour * 3_600_000, zone) - (T0 + hour * 3_600_000), zone).toBeGreaterThan(14 * DAY_MS - 14 * 3_600_000);
    }
  });

  it('keeps every renewal on that day of the month, in summer and in winter, in every zone', () => {
    const dayIn = (at: number, zone: string) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at));
    for (const zone of ['UTC', 'Europe/Berlin', 'Europe/London', 'America/New_York', 'America/Los_Angeles', 'Pacific/Auckland', 'Asia/Kolkata']) {
      for (const joined of [Date.UTC(2027, 1, 14, 12), Date.UTC(2027, 5, 16, 12)]) {
        const start = startAfterWithdrawal(joined, zone);
        const day = dayIn(start, zone).slice(8);
        for (let month = 1; month <= 12; month += 1) expect(dayIn(addInterval(start, 'month', month), zone).slice(8), `${zone} ${String(month)}`).toBe(day);
      }
    }
  });

  it('counts the minimum term from the start and the withdrawal from the joining, whatever comes later', () => {
    const plan = { minimumPeriods: 3, interval: 'month' as const, intervalCount: 1 };
    const later = { createdAt: T0, startsAt: STARTS };
    expect(termStart(later)).toBe(STARTS);
    expect(termStart({ createdAt: T0, startsAt: null })).toBe(T0);
    expect(minimumTermEnd(later, plan)).toBe(addInterval(STARTS, 'month', 3));
    expect(minimumTermEnd({ createdAt: T0 }, plan)).toBe(addInterval(T0, 'month', 3));
    expect(minimumTermEnd(later, { ...plan, minimumPeriods: null })).toBeNull();
    expect(withdrawUntil({ createdAt: T0, startsAt: null })).toBe(T0 + 14 * DAY_MS);
    // As long as nothing has begun, the right stands.
    expect(withdrawUntil(later)).toBe(STARTS);
    expect(cancelTakesAt({ ...later, paidThrough: null }, plan)).toBe(addInterval(STARTS, 'month', 3));
    expect(cancelTakesAt({ ...later, paidThrough: null }, null)).toBe(STARTS);
    expect(earliestFromReceipt({ ...later, paidThrough: addInterval(STARTS, 'month', 1) }, plan, [], T0)).toBe(addInterval(STARTS, 'month', 3));
    expect(contractBase({ createdAt: T0, trialEndsAt: null, startsAt: STARTS })).toBe(STARTS);
    expect(contractBase({ createdAt: T0, trialEndsAt: T0 + 7 * DAY_MS, startsAt: null })).toBe(T0 + 7 * DAY_MS);
  });
});

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`starting later [${engine.name}]`, () => {
    let w: World;
    const open = async (over: Partial<WorldOptions> = {}) => (w = await makeWorld(engine, { at: T0, member: LATER, ...over }));
    afterEach(async () => {
      await w.close();
    });
    const at = (now: number) => void (w.clock.now = now);
    const noTrial = (row: Record<string, unknown>) => {
      expect(row['trial_ends_at'] ?? null).toBeNull();
      expect(row['status']).not.toBe('trial');
    };

    it('is scheduled at the service, not current and never a trial, then first charged on its day', async () => {
      await open();
      await w.set({ trialsOn: true, trialsNeedCard: true });
      const one = await w.joined();
      expect(one).toMatchObject({ status: 'scheduled', startsAt: STARTS, trialEndsAt: null, trialWithCard: false, paidThrough: null, renewsOn: null, earlyStart: false });
      expect(w.memberRow(one)).toMatchObject({ status: 'scheduled', starts_at: new Date(STARTS).toISOString(), renews_at: null });
      noTrial(w.memberRow(one));
      expect(await w.repo().periodsOf(one.id)).toEqual([]);
      // Gives nothing today, nor for a class on a day after it starts.
      expect(isCurrent(one, w.clock.now)).toBe(false);
      expect(coversMoment(one, w.clock.now, STARTS + 5 * DAY_MS)).toBe(false);
      expect(await heldNow(w.meta, { table: w.table(), personKey: '1', rehearsing: true, now: w.clock.now })).toEqual([]);
      expect((await scheduledFor(w.meta, { table: w.table(), personKey: '1', rehearsing: true, now: w.clock.now })).map((held) => held.startsAt)).toEqual([STARTS]);
      expect(await scheduledFor(w.meta, { table: w.table(), personKey: '1', now: w.clock.now }), 'a test one only while rehearsing').toEqual([]);
      expect(await scheduledFor(w.meta, { table: w.table(), personKey: '2', rehearsing: true, now: w.clock.now })).toEqual([]);
      // The hourly run leaves it alone until its day.
      at(STARTS - 3_600_000);
      expect(await w.run()).toMatchObject({ settled: 0, ended: 0, failed: 0 });
      expect((await w.get(one.id)).status).toBe('scheduled');
      at(STARTS + 60_000);
      expect(await w.run()).toMatchObject({ settled: 1, failed: 0 });
      const running = await w.get(one.id);
      expect(running).toMatchObject({ status: 'active', startsAt: STARTS, trialEndsAt: null, paidThrough: addInterval(STARTS, 'month', 1), needsLook: false });
      expect(isCurrent(running, w.clock.now)).toBe(true);
      noTrial(w.memberRow(running));
      expect((await w.repo().periodsOf(one.id)).map((period) => [period.kind, period.state, period.amount, period.startsAt])).toEqual([['period', 'paid', '30.00', STARTS]]);
      // A person who had no trial here can still have one: none was noted.
      expect(w.written.filter((write) => write.values['trial_ends_at'] != null)).toEqual([]);
    });

    it('starts at once for a person who asks for it, and for an app that names no start', async () => {
      await open();
      const asked = await w.joined({ legal: { version: '1', acceptedAt: T0, earlyStart: true } });
      expect(asked).toMatchObject({ status: 'active', startsAt: null, earlyStart: true });
      await w.close();
      await open({ member: {} });
      const plain = await w.joined();
      expect(plain).toMatchObject({ status: 'active', startsAt: null, earlyStart: false });
      expect('starts_at' in w.memberRow(plain)).toBe(false);
      const link = await startMembership(w.deps(), w.request({ way: 'link', customerKey: '2' }));
      expect(link).toMatchObject({ ok: true, next: 'pay' });
    });

    it('runs a free trial from now, a trial and nothing else', async () => {
      await open();
      await w.set({ trialsOn: true, trialsNeedCard: true });
      const trial = await w.joined({ plan: w.plan({ trialDays: 7 }) });
      expect(trial).toMatchObject({ status: 'trialing', startsAt: null, trialEndsAt: T0 + 7 * DAY_MS });
    });

    it('takes a joining fee with the first charge where the service can, and asks nobody to look at it', async () => {
      await open();
      const one = await w.joined({ plan: w.plan({ joiningFee: '20.00' }) });
      expect(await w.repo().periodsOf(one.id)).toEqual([]);
      at(STARTS + 60_000);
      await w.run();
      expect((await w.repo().periodsOf(one.id)).map((period) => [period.kind, period.state, period.amount])).toEqual([['period', 'paid', '50.00']]);
      expect(await w.get(one.id)).toMatchObject({ status: 'active', needsLook: false });
    });

    it('keeps a fee a wallet takes at sign-up as a fee, and is still not begun', async () => {
      await open({ style: 'wallet' });
      const one = await w.joined({ plan: w.plan({ joiningFee: '20.00' }) });
      expect(one).toMatchObject({ status: 'scheduled', paidThrough: null });
      expect((await w.repo().periodsOf(one.id)).map((period) => [period.kind, period.state, period.amount])).toEqual([['fee', 'paid', '20.00']]);
      expect(isCurrent(one, w.clock.now)).toBe(false);
      // Withdrawn: ended at the service, the whole fee given back.
      const back: string[] = [];
      expect(await withdraw({ ...w.deps(), refund: async (_id, amount) => (back.push(amount), true) }, w.mapping, one)).toMatchObject({ ok: true });
      expect(back).toEqual(['20.00']);
      expect((await w.get(one.id)).status).toBe('ended');
      at(STARTS + DAY_MS);
      expect((await w.repo().periodsOf(one.id)).filter((period) => period.kind === 'period')).toEqual([]);
    });

    it('is billed by link on its day: the fee on its own, then the period, and current once the period is paid', async () => {
      await open();
      const started = await startMembership(w.deps(), w.request({ way: 'link', plan: w.plan({ joiningFee: '20.00' }) }));
      expect(started).toMatchObject({ ok: true, next: 'scheduled', startsAt: STARTS });
      if (!started.ok) return;
      let one = await w.get(started.membershipId);
      expect(one).toMatchObject({ status: 'scheduled', joiningFee: '20.00' });
      expect(w.memberRow(one)).toMatchObject({ status: 'scheduled' });
      // Two weeks on, nothing is due and nothing ended it as a sign-up nobody paid.
      at(STARTS - 60_000);
      await w.run();
      expect(await w.repo().periodsOf(one.id)).toEqual([]);
      // The plan's prices moved meanwhile: what was agreed is what is charged.
      w.planRow({ price: '99.00', joining_fee: '77.00' });
      at(STARTS + 60_000);
      expect(await w.run()).toMatchObject({ started: 1, failed: 0 });
      await w.run();
      const due = await w.repo().periodsOf(one.id);
      expect(due.map((period) => [period.kind, period.state, period.amount, period.startsAt, period.endsAt]).sort()).toEqual([
        ['fee', 'due', '20.00', STARTS, STARTS],
        ['period', 'due', '30.00', STARTS, addInterval(STARTS, 'month', 1)],
      ]);
      one = await w.get(one.id);
      expect(one).toMatchObject({ status: 'past_due', rule: 'lock', paidThrough: null });
      expect(isCurrent(one, w.clock.now)).toBe(false);
      // The fee paid alone buys no time.
      expect(await w.payDue(one, 'fee')).toBe('moved');
      one = await w.get(one.id);
      expect(one).toMatchObject({ status: 'past_due', paidThrough: null });
      expect(await w.payDue(one, 'period')).toBe('moved');
      one = await w.get(one.id);
      expect(one).toMatchObject({ status: 'active', paidThrough: addInterval(STARTS, 'month', 1), rule: null });
      expect(isCurrent(one, w.clock.now)).toBe(true);
    });

    it('bills a start cut short by a crash once, and ends one nobody paid 30 days after its day, not after its joining', async () => {
      await open();
      const started = await startMembership(w.deps(), w.request({ way: 'link' }));
      if (!started.ok) throw new Error('no start');
      let one = await w.get(started.membershipId);
      at(STARTS + 60_000);
      // Moved, and the server stopped before it billed.
      await w.repo().move(one.id, one.version, { status: 'past_due', rule: 'lock' }, w.clock.now);
      await w.run();
      await w.run();
      expect((await w.repo().periodsOf(one.id)).map((period) => [period.kind, period.state])).toEqual([['period', 'due']]);
      at(T0 + 40 * DAY_MS);
      await w.run();
      expect((await w.get(one.id)).status).toBe('past_due');
      at(STARTS + 31 * DAY_MS);
      await w.run();
      one = await w.get(one.id);
      expect(one.status).toBe('ended');
      expect((await w.repo().periodsOf(one.id)).map((period) => period.state)).toEqual(['void']);
    });

    it('cancelled before it begins, with no minimum term, ends on its day with nothing charged, and can be taken back', async () => {
      for (const way of ['provider', 'link'] as const) {
        await open();
        let one = await w.joined({ way });
        expect(await cancelAtEnd(w.deps(), w.mapping, one, cancelTakesAt(one, w.plan()))).toEqual({ ok: true });
        one = await w.get(one.id);
        expect(one).toMatchObject({ status: 'cancelling', cancelAtPeriodEnd: true, paidThrough: null });
        expect(endingOf(one)).toBe(STARTS);
        expect(isCurrent(one, w.clock.now)).toBe(false);
        await w.run();
        expect((await w.get(one.id)).status, 'still to be taken back').toBe('cancelling');
        expect(await undoCancel(w.deps(), w.mapping, await w.get(one.id))).toEqual({ ok: true });
        one = await w.get(one.id);
        expect(one).toMatchObject({ status: 'scheduled', cancelAtPeriodEnd: false });
        expect(await cancelAtEnd(w.deps(), w.mapping, one, cancelTakesAt(one, w.plan()))).toEqual({ ok: true });
        at(STARTS + 60_000);
        await w.run();
        one = await w.get(one.id);
        expect(one.status).toBe('ended');
        expect(await w.repo().periodsOf(one.id)).toEqual([]);
        if (way === 'provider') await w.close();
      }
    });

    it('cancelled before it begins on a service that ends only at once, it ends now', async () => {
      await open({ style: 'wallet' });
      const one = await w.joined();
      expect(await cancelAtEnd(w.deps(), w.mapping, one, cancelTakesAt(one, w.plan()))).toEqual({ ok: true });
      expect(await w.get(one.id)).toMatchObject({ status: 'ended' });
      at(STARTS + DAY_MS);
      await settleMembership(w.deps(), one.id);
      expect(await w.repo().periodsOf(one.id)).toEqual([]);
    });

    it('bound by a minimum term, a cancel before it begins starts it, charges it and ends it with the term', async () => {
      await open();
      const plan = w.plan({ minimumPeriods: 3 });
      w.planRow({ minimum_periods: 3 });
      let one = await w.joined({ plan });
      const end = addInterval(STARTS, 'month', 3);
      expect(cancelTakesAt(one, plan)).toBe(end);
      expect(await cancelAtEnd(w.deps(), w.mapping, one, cancelTakesAt(one, plan))).toEqual({ ok: true });
      one = await w.get(one.id);
      expect(one).toMatchObject({ cancelAtPeriodEnd: true, endsOn: end });
      expect(endingOf(one)).toBe(end);
      expect(isCurrent(one, w.clock.now)).toBe(false);
      for (const now of [STARTS + 60_000, addInterval(STARTS, 'month', 1) + 60_000, addInterval(STARTS, 'month', 2) + 60_000]) {
        at(now);
        await settleMembership(w.deps(), one.id);
        one = await w.get(one.id);
        expect(isCurrent(one, w.clock.now)).toBe(true);
      }
      expect((await w.repo().periodsOf(one.id)).filter((period) => period.state === 'paid')).toHaveLength(3);
      at(end + 60_000);
      await settleMembership(w.deps(), one.id);
      expect((await w.get(one.id)).status).toBe('ended');
      expect(await w.repo().periodsOf(one.id)).toHaveLength(3);
    });

    it('declared on the cancel page, it says the same ends, and a later day asked for is kept', async () => {
      await open();
      const one = await w.joined();
      const earliest = cancelTakesAt(one, w.plan());
      expect(await cancelDeclared(w.deps(), w.mapping, one, { plan: w.plan(), earliest, wished: null, by: 'form', receivedAt: T0 })).toEqual({ outcome: 'cancelled', endsAt: STARTS, final: false });
      await undoCancel(w.deps(), w.mapping, await w.get(one.id));
      const asked = addInterval(STARTS, 'month', 1) - DAY_MS;
      expect(await cancelDeclared(w.deps(), w.mapping, await w.get(one.id), { plan: w.plan(), earliest, wished: asked, by: 'form', receivedAt: T0 })).toEqual({ outcome: 'cancelled', endsAt: addInterval(STARTS, 'month', 1), final: false });
      expect(await w.get(one.id)).toMatchObject({ endsOn: addInterval(STARTS, 'month', 1), cancelledBy: 'form' });
    });

    it('is withdrawn from until it begins, and not after; ended by staff; and never paused', async () => {
      await open();
      const refund = async () => true;
      let one = await w.joined();
      expect(await pauseMembership(w.deps(), w.mapping, one)).toMatchObject({ ok: false, code: 'NOT_NOW' });
      at(STARTS - 3_600_000);
      expect(await withdraw({ ...w.deps(), refund }, w.mapping, one)).toMatchObject({ ok: true });
      expect(await w.get(one.id)).toMatchObject({ status: 'ended' });
      at(T0);
      one = await w.joined();
      expect(await cancelNow({ ...w.deps(), refund }, w.mapping, one, null)).toEqual({ ok: true });
      expect(await w.get(one.id)).toMatchObject({ status: 'ended' });
      one = await w.joined();
      at(STARTS + 60_000);
      await w.run();
      expect(await withdraw({ ...w.deps(), refund }, w.mapping, await w.get(one.id))).toMatchObject({ ok: false, code: 'NOT_NOW' });
    });

    it('a changed answer to "start at once" closes the first page; one finished in another tab is kept or stopped', async () => {
      await open();
      const first = await startMembership(w.deps(), w.request());
      if (!first.ok || first.next !== 'page') throw new Error('no page');
      const old = await w.get(first.membershipId);
      expect(old.startsAt).toBe(STARTS);
      const now = { version: '1', acceptedAt: T0, earlyStart: true };
      const second = await startMembership(w.deps(), w.request({ legal: now }));
      expect(second).toMatchObject({ ok: true, next: 'page' });
      if (!second.ok) return;
      expect(second.membershipId).not.toBe(old.id);
      expect((await w.get(old.id)).status).toBe('ended');
      expect((await w.get(second.membershipId)).startsAt).toBeNull();
      // The same answer again is the same page.
      expect(await startMembership(w.deps(), w.request({ legal: now }))).toMatchObject({ ok: true, membershipId: second.membershipId });
      // Finished in the other tab first: it is theirs, and no second one is made.
      const open2 = await w.get(second.membershipId);
      await w.backend.completeSignup(open2.signupRef!, 'succeeds');
      w.away.on = true;
      expect(await startMembership(w.deps(), w.request()), 'never the old page for the new answer').toMatchObject({ ok: false, code: 'SERVICE_AWAY' });
      w.away.on = false;
      expect(await startMembership(w.deps(), w.request())).toMatchObject({ ok: false, code: 'ALREADY_A_MEMBER' });
      expect(await w.get(second.membershipId)).toMatchObject({ status: 'active', startsAt: null });
    });

    it('a wallet page closed here and approved later is stopped before it charges', async () => {
      await open({ style: 'wallet' });
      const first = await startMembership(w.deps(), w.request());
      if (!first.ok) throw new Error('no page');
      const old = await w.get(first.membershipId);
      const second = await startMembership(w.deps(), w.request({ legal: { version: '1', acceptedAt: T0, earlyStart: true } }));
      expect(second).toMatchObject({ ok: true, next: 'page' });
      expect((await w.get(old.id)).status).toBe('ended');
      const page = w.backend.signupForMembership(old.id)!;
      if (page.status === 'open') {
        await w.backend.completeSignup(old.signupRef!, 'succeeds');
        expect(await stopSecondSubscription(w.deps(), { membershipId: old.id, signupRef: old.signupRef!, subscriptionRef: null })).not.toBe('waiting');
      }
      at(STARTS + DAY_MS);
      expect(await w.repo().periodsOf(old.id)).toEqual([]);
    });

    it('takes a replayed webhook for what the service says now', async () => {
      await open();
      const one = await w.joined();
      const claim = { meta: w.meta, subscriptionFor: w.deps().subscriptionFor, enqueue: async () => undefined, now: () => w.clock.now };
      const created = w.backend.events().find((event) => event.type === 'subscription.created')!;
      const delivery = await w.backend.deliveryFor(created.id, credentials.webhookSecret);
      expect(await claimMembershipEvent(claim, { provider: 'demo', mode: 'test', delivery })).toBe('claimed');
      await settleMembership(w.deps(), one.id);
      expect(await w.get(one.id)).toMatchObject({ status: 'scheduled', startsAt: STARTS });
      at(STARTS + 60_000);
      await w.run();
      expect(await claimMembershipEvent(claim, { provider: 'demo', mode: 'test', delivery })).toBe('claimed');
      await settleMembership(w.deps(), one.id);
      expect(await w.get(one.id)).toMatchObject({ status: 'active' });
      expect(await w.repo().periodsOf(one.id)).toHaveLength(1);
    });

    it('a first charge that fails on its day locks: nothing was ever paid', async () => {
      await open();
      const one = await w.joined();
      w.backend.setCard(one.subscriptionRef!, 'fails');
      at(STARTS + 60_000);
      await w.run();
      const failed = await w.get(one.id);
      expect(failed).toMatchObject({ status: 'past_due', rule: 'lock', graceEndsAt: null });
      expect(isCurrent(failed, w.clock.now)).toBe(false);
    });

    it('a sign-up another payer has open is theirs: neither handed over nor closed, at a service that knows it by its membership too', async () => {
      w = await makeWorld(engine, { at: T0, member: { ...LATER, payer: 'payer_id' } });
      const asked: { membershipId: string; customerEmail: string }[] = [];
      // As the real services answer: a sign-up asked for again is found by its membership, whatever address asks.
      const knowing = () => {
        const deps = w.deps();
        const subscriptionFor = async (key: string, mode: 'test' | 'live') => {
          const found = await deps.subscriptionFor(key, mode);
          if (!found.ok) return found;
          const service = Object.create(found.provider) as typeof found.provider;
          service.startSignup = async (input) => {
            asked.push({ membershipId: input.membershipId, customerEmail: input.customerEmail });
            return await found.provider.startSignup({ ...input, customerEmail: 'one@service.example' });
          };
          return { ...found, provider: service };
        };
        return { ...deps, subscriptionFor };
      };
      const legal = (earlyStart: boolean) => ({ version: '1', acceptedAt: T0, earlyStart });
      const gus = { customerKey: '2', payerKey: '1', email: 'gus@example.com' };
      const eva = { customerKey: '2', payerKey: '9', email: 'eva@example.com' };
      for (const deps of [knowing, w.deps]) {
        const first = await startMembership(deps(), w.request({ ...gus, legal: legal(true) }));
        if (!first.ok || first.next !== 'page') throw new Error(JSON.stringify(first));
        const before = await w.get(first.membershipId);
        asked.length = 0;
        for (const early of [true, false]) {
          const second = await startMembership(deps(), w.request({ ...eva, legal: legal(early) }));
          expect(second, String(early)).toMatchObject({ ok: false, code: 'ALREADY_A_MEMBER' });
          expect(JSON.stringify(second)).not.toContain('gus');
        }
        // The service was asked nothing in Eva's name, and Gus's page is as open as it was.
        expect(asked).toEqual([]);
        expect(await w.get(first.membershipId)).toEqual(before);
        const again = await startMembership(deps(), w.request({ ...gus, legal: legal(true) }));
        expect(again).toEqual(first);
        // The child themself, paying for nobody else, is no more its payer.
        expect(await startMembership(deps(), w.request({ customerKey: '2', email: 'two@example.com', legal: legal(true) }))).toMatchObject({ ok: false, code: 'ALREADY_A_MEMBER' });
        await w.backend.completeSignup(before.signupRef!, 'succeeds');
        await settleMembership(deps(), before.id);
        expect(await w.get(before.id)).toMatchObject({ status: 'active', payerKey: '1' });
        expect(await startMembership(deps(), w.request({ ...eva, legal: legal(true) }))).toMatchObject({ ok: false, code: 'ALREADY_A_MEMBER' });
        await cancelNow({ ...w.deps(), refund: async () => true } as never, w.mapping, await w.get(before.id), null);
      }
    });

    it('is no renewal and no trial to the UK notices, even on a yearly plan', async () => {
      await open();
      await w.set({ ukRules: 'on' });
      w.planRow({ period: 'year' });
      const one = await w.joined({ plan: w.plan({ interval: 'year' }) });
      expect(await sendTrialReminder(w.deps() as never, w.mapping, w.settings(), one, STARTS - DAY_MS)).toBe('skip');
      at(STARTS + 60_000);
      await w.run();
      expect(await coolingOffPeriod(w.deps(), w.mapping, w.settings(), await w.get(one.id), w.clock.now)).toBeNull();
      // The first yearly renewal is one.
      at(addInterval(STARTS, 'year', 1) + 60_000);
      await settleMembership(w.deps(), one.id);
      expect(await coolingOffPeriod(w.deps(), w.mapping, w.settings(), await w.get(one.id), w.clock.now)).toMatchObject({ afterTrial: false });
      // Its bank has a dispute on it: it was paid all the same, and may be withdrawn from.
      const period = (await w.repo().periodsOf(one.id)).filter((it) => it.kind === 'period').sort((a, b) => b.startsAt - a.startsAt)[0]!;
      await w.meta.db.updateTable('adminium_membership_periods').set({ state: 'disputed' }).where('id', '=', period.id).execute();
      expect(await coolingOffPeriod(w.deps(), w.mapping, w.settings(), await w.get(one.id), w.clock.now)).toMatchObject({ period: { id: period.id } });
    });
  });
}

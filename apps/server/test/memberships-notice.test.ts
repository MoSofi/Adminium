// SPDX-License-Identifier: MIT
/**
 * LEAVING WITH A MONTH'S NOTICE ONCE THE FIRST TERM IS OVER, on every meta
 * store, at a service that ends a subscription with its period (a card) and at
 * one that ends only at once (a wallet).
 *
 * The day is a month after the cancel arrived, on the app's own calendar, or
 * the end of what is paid when that is sooner, and never inside the first
 * term. Nothing more is charged, access ends on that day by the clock, and what
 * is paid for after it goes back by itself: once, whatever stopped in between,
 * and owed where the service gives nothing back. Taken back, the day and the sum
 * are gone. A plan that names no notice ends as it always did.
 */
import { membershipsRepo, notificationsRepo, paymentAttemptsRepo, refundsRepo, rolesRepo, usersRepo, type Membership } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import { seedBuiltinEmailTemplates } from '../src/email/builtins.js';
import { configureEmailRuntime, resetEmailRuntime } from '../src/email/send.js';
import { cancelAtEnd, canTakeBack, undoCancel } from '../src/memberships/actions.js';
import { cancelDeclared } from '../src/memberships/cancel-form.js';
import { runMembershipsDaily } from '../src/memberships/daily.js';
import { noticeSum, withdrawnChargePaid } from '../src/memberships/give-back.js';
import { cancelEnds, pastNotice } from '../src/memberships/notice-end.js';
import { planOf } from '../src/memberships/plans.js';
import { settleMembership } from '../src/memberships/settle.js';
import { startMembership } from '../src/memberships/signup.js';
import { endingOf, isCurrent } from '../src/memberships/states.js';
import { coversMoment } from '../src/memberships/who.js';
import { REFUND_OWED } from '../src/payments/refund-moves.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES } from './meta-dialects.js';
import { makeWorld, mappingOf, type World } from './memberships-world.helpers.js';
import { mailOf, mailReady } from './person-fixture.js';

const ZONE = 'Europe/Berlin';
const HOUR = 3_600_000;
/** Joined on 1 March 2025, for €190 a year, and renewed on 1 March 2026. */
const JOINED = Date.UTC(2025, 2, 1, 10);
const RENEWED = Date.UTC(2026, 2, 1, 10);
const PAID = Date.UTC(2027, 2, 1, 10);
const MAY10 = Date.UTC(2026, 4, 10, 14, 30);
/** The last moment of a day in Berlin's summer. */
const endOf = (month: number, day: number) => Date.UTC(2026, month - 1, day, 22) - 1;
const YEARLY = { interval: 'year' as const, intervalCount: 1, minimumPeriods: null, noticeMonths: 1 };
const LEGAL = { version: '1', acceptedAt: JOINED, earlyStart: true };
const WORDS = { plans: { noticeMonths: 'notice_months' }, member: { endsAt: 'ends_at' } };

describe('the day a notice ends a membership', () => {
  const member = { createdAt: JOINED, paidThrough: PAID };
  const day = (receivedAt: number, over: Partial<typeof YEARLY> | { noticeMonths: number | null; minimumPeriods?: number | null } = {}, more: { wished?: number; ran?: number; zone?: string } = {}) => cancelEnds(member, { ...YEARLY, ...over }, { receivedAt, zone: ZONE, ...more });

  it('is a month after it arrived, on the app’s own calendar, the last day whole', () => {
    expect(day(MAY10)).toEqual({ paid: PAID, noticeEnd: endOf(6, 10), endsAt: endOf(6, 10) });
    // The last day of a month: the last day of the next one, however short.
    expect(day(Date.UTC(2026, 4, 31, 12)).noticeEnd).toBe(endOf(6, 30));
    expect(day(Date.UTC(2027, 0, 31, 12), {}, {}).noticeEnd).toBe(Date.UTC(2027, 1, 28, 23) - 1);
    // Half past midnight in Berlin is the day before in UTC: the member's own day counts.
    expect(day(Date.UTC(2026, 4, 31, 22, 30)).noticeEnd).toBe(endOf(7, 1));
    expect(day(MAY10, { noticeMonths: 3 }).noticeEnd).toBe(endOf(8, 10));
  });

  it('is the end of what is paid when that is sooner, and never inside the first term', () => {
    expect(day(Date.UTC(2027, 1, 10))).toEqual({ paid: PAID, noticeEnd: null, endsAt: PAID });
    const first = { createdAt: JOINED, paidThrough: RENEWED };
    expect(cancelEnds(first, YEARLY, { receivedAt: Date.UTC(2025, 4, 10), zone: ZONE })).toEqual({ paid: RENEWED, noticeEnd: null, endsAt: RENEWED });
    // Monthly, bound for a year: a cancel in the sixth month ends with the twelfth.
    const bound = { interval: 'month' as const, intervalCount: 1, minimumPeriods: 12, noticeMonths: 1 };
    expect(cancelEnds({ createdAt: JOINED, paidThrough: Date.UTC(2025, 8, 1, 10) }, bound, { receivedAt: Date.UTC(2025, 7, 10), zone: ZONE })).toEqual({ paid: RENEWED, noticeEnd: null, endsAt: RENEWED });
  });

  it('is what it always was for a plan that names none, a trial, and one that has not begun', () => {
    expect(day(MAY10, { noticeMonths: null })).toEqual({ paid: PAID, noticeEnd: null, endsAt: PAID });
    expect(cancelEnds(member, null, { receivedAt: MAY10, zone: ZONE })).toEqual({ paid: PAID, noticeEnd: null, endsAt: PAID });
    expect(cancelEnds({ createdAt: JOINED, paidThrough: null }, YEARLY, { receivedAt: MAY10, zone: ZONE })).toEqual({ paid: null, noticeEnd: null, endsAt: null });
    expect(cancelEnds({ createdAt: JOINED, startsAt: JOINED + 86_400_000 * 15, paidThrough: null }, YEARLY, { receivedAt: JOINED, zone: ZONE }).noticeEnd).toBeNull();
  });

  it('is the day asked for when that is later, before what is paid ends or after it', () => {
    expect(day(MAY10, {}, { wished: endOf(8, 31) }).noticeEnd).toBe(endOf(8, 31));
    expect(day(MAY10, {}, { wished: endOf(5, 20) }).noticeEnd, 'never less than the notice').toBe(endOf(6, 10));
    const after = Date.UTC(2027, 3, 30, 22) - 1;
    expect(day(MAY10, {}, { wished: after })).toEqual({ paid: PAID, noticeEnd: after, endsAt: after });
  });

  it('counts a letter from its arrival, though a renewal was charged since', () => {
    // Arrived on 10 February 2026, before the renewal of 1 March: what ran then was paid to that day.
    expect(day(Date.UTC(2026, 1, 10), {}, { ran: RENEWED })).toEqual({ paid: RENEWED, noticeEnd: RENEWED, endsAt: RENEWED });
  });

  it('gives back the days after it, by the calendar and rounded down, never a fee', () => {
    const year = { kind: 'period' as const, state: 'paid' as const, amount: '190.00', startsAt: RENEWED, endsAt: PAID };
    expect(pastNotice(year, endOf(6, 10), ZONE)).toBe('137.42');
    expect(pastNotice(year, RENEWED, ZONE), 'all of a period that had not begun').toBe('190.00');
    expect(pastNotice({ ...year, startsAt: JOINED, endsAt: RENEWED }, endOf(6, 10), ZONE)).toBe('0.00');
    expect(pastNotice({ ...year, kind: 'fee' }, endOf(6, 10), ZONE)).toBe('0.00');
  });

  it('reads the months of a plan row, and nothing it cannot read', () => {
    const { plans } = mappingOf(WORDS);
    const row = { name: 'Yearly', price: '190.00', period: 'year', period_count: 1, active: 1 };
    const months = (value: unknown) => planOf({ plans }, '7', { ...row, notice_months: value }, 'EUR')?.noticeMonths;
    expect([1, '3', 12, 0, 13, -1, 'soon', 1.5, null, undefined].map(months)).toEqual([1, 3, 12, null, null, null, null, null, null, null]);
    expect(planOf({ plans: mappingOf({}).plans }, '7', { ...row, notice_months: 1 }, 'EUR')?.noticeMonths, 'a plan table with no such word').toBeNull();
  });
});

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`leaving by a notice [${engine.name}]`, () => {
    let w: World;
    let asked: { id: string; amount: string; key: string }[];
    let refuse: boolean;
    let owner: string;
    const refund = async (id: string, amount: string, key: string) => {
      asked.push({ id, amount, key });
      return !refuse;
    };
    const money = () => ({ ...w.deps(), refund });
    const run = () => runMembershipsDaily({ ...w.deps(), giveBack: refund, heard: async () => 'known' }, w.connectionId);
    const plan = () => w.plan({ name: 'Yearly', amount: '190.00', interval: 'year', noticeMonths: 1 });
    afterEach(async () => {
      resetEmailRuntime();
      await w.close();
    });
    /** A member of the yearly plan, renewed on 1 March 2026. */
    const renewed = async (style: 'card' | 'wallet' = 'card', over: { months?: number | null; payerKey?: string } = {}): Promise<Membership> => {
      w = await makeWorld(engine, { at: JOINED, style, timezone: ZONE, ...WORDS, member: { ...WORDS.member, payer: 'payer_id' } });
      asked = [];
      refuse = false;
      const person = await usersRepo(w.meta).create({ email: `mara-${w.connectionId.toLowerCase()}@adminium.test`, name: 'Mara', status: 'active' });
      await rolesRepo(w.meta).assignToUser(person.id, (await rolesRepo(w.meta).findBySlug('super-admin'))!.id);
      owner = person.id;
      w.planRow({ name: 'Yearly', price: '190.00', period: 'year', notice_months: over.months === undefined ? 1 : over.months });
      const one = await w.joined({ legal: LEGAL, plan: plan(), ...(over.payerKey === undefined ? {} : { payerKey: over.payerKey }) });
      w.clock.now = RENEWED + HOUR;
      await settleMembership(w.deps(), one.id);
      const now = await w.get(one.id);
      expect(now).toMatchObject({ status: 'active', paidThrough: PAID });
      return now;
    };
    /** What the member's own button does. */
    const leave = async (one: Membership, at: number, months: number | null = 1) => {
      w.clock.now = at;
      const ends = cancelEnds(one, { ...plan(), noticeMonths: months }, { receivedAt: at, zone: ZONE });
      expect(await cancelAtEnd(w.deps(), w.mapping, one, ends.paid, ends.noticeEnd)).toEqual({ ok: true });
      return w.get(one.id);
    };
    const paid = async (id: string) => (await w.repo().periodsOf(id)).filter((one) => one.state === 'paid' && one.kind === 'period').length;
    const told = async () => (await notificationsRepo(w.meta).listForUser(owner, { limit: 20 })).filter((note) => note.kind === 'payments.needs-look');

    it.each(['card', 'wallet'] as const)('ends a month on at a %s service, charged no more, €137.42 back by itself', async (style) => {
      let one = await leave(await renewed(style), MAY10);
      const end = endOf(6, 10);
      expect(one).toMatchObject({ status: 'cancelling', paidThrough: PAID, noticeEnd: end });
      expect(endingOf(one)).toBe(end);
      expect(w.memberRow(one)).toMatchObject({ status: 'ending', paid_through: '2026-06-10', ends_at: new Date(end).toISOString() });
      // Nothing before the day.
      w.clock.now = end - HOUR;
      expect(await run()).toMatchObject({ ended: 0, failed: 0 });
      expect(asked).toEqual([]);
      expect(isCurrent(one, end - 1)).toBe(true);
      // A class booked for after it is not covered.
      expect([coversMoment(one, w.clock.now, end - 1), coversMoment(one, w.clock.now, end + HOUR)]).toEqual([true, false]);
      // The day over: nothing is given, though no run has come by.
      expect(isCurrent(one, end)).toBe(false);
      expect(await undoCancel({ ...w.deps(), now: () => end + 1 }, w.mapping, one)).toMatchObject({ ok: false, code: 'NOT_NOW' });
      w.clock.now = end + 20 * 60_000;
      expect(await run()).toMatchObject({ ended: 1, failed: 0 });
      one = await w.get(one.id);
      expect(one).toMatchObject({ status: 'ended', withdrawal: 'notice', paidThrough: end, noticeEnd: end });
      expect(w.memberRow(one)).toMatchObject({ status: 'ended', ends_at: new Date(end).toISOString(), paid_through: '2026-06-10' });
      expect(asked.map((ask) => ask.amount)).toEqual(['137.42']);
      // Later runs, and the day it would have renewed: nothing twice, nothing charged.
      await run();
      w.clock.now = PAID + HOUR;
      await settleMembership(w.deps(), one.id);
      await run();
      expect(asked).toHaveLength(1);
      expect(await paid(one.id)).toBe(2);
      // Ended by its notice, it was not withdrawn from.
      expect(w.told.filter((change) => change.what === 'ended')).toEqual([expect.objectContaining({ withdrawn: false })]);
    });

    it('ends one cancelled inside the first term with that term, as before', async () => {
      w = await makeWorld(engine, { at: JOINED, timezone: ZONE, ...WORDS });
      asked = [];
      w.planRow({ name: 'Yearly', price: '190.00', period: 'year', notice_months: 1 });
      const one = await leave(await w.joined({ legal: LEGAL, plan: plan() }), Date.UTC(2025, 4, 10));
      expect(one).toMatchObject({ status: 'cancelling', noticeEnd: null, paidThrough: RENEWED });
      w.clock.now = RENEWED + HOUR;
      await run();
      expect(await w.get(one.id)).toMatchObject({ status: 'ended', withdrawal: null });
      expect(asked).toEqual([]);
      expect(await paid(one.id)).toBe(1);
    });

    it('goes on once taken back, and a later cancel counts from its own arrival', async () => {
      let one = await leave(await renewed(), MAY10);
      w.clock.now = Date.UTC(2026, 4, 20);
      expect(canTakeBack(one)).toBe(true);
      expect(await undoCancel(w.deps(), w.mapping, one)).toEqual({ ok: true });
      one = await w.get(one.id);
      expect(one).toMatchObject({ status: 'active', noticeEnd: null, cancelAtPeriodEnd: false });
      expect(w.memberRow(one)).toMatchObject({ status: 'active', ends_at: null, paid_through: '2027-03-01' });
      w.clock.now = endOf(6, 10) + HOUR;
      await run();
      expect((await w.get(one.id)).status).toBe('active');
      one = await leave(one, Date.UTC(2026, 6, 5, 12));
      expect(one.noticeEnd).toBe(endOf(8, 5));
      expect(asked).toEqual([]);
    });

    it('is gone when the cancel is taken back at the service itself', async () => {
      const one = await leave(await renewed(), MAY10);
      const lookup = await w.deps().subscriptionFor('demo', 'test');
      if (!lookup.ok) throw new Error('no service');
      expect(await lookup.provider.undoCancel(one.subscriptionRef!)).not.toMatchObject({ ok: false });
      await settleMembership(w.deps(), one.id);
      expect(await w.get(one.id)).toMatchObject({ status: 'active', noticeEnd: null });
    });

    it('leaves no day behind when a cancel never reached the service', async () => {
      let one = await renewed();
      // A server stopped after it wrote the day down and before it told the service.
      one = (await w.repo().move(one.id, one.version, { noticeEnd: endOf(6, 10) }, MAY10))!;
      expect(isCurrent(one, endOf(6, 20)), 'the day says nothing by itself').toBe(true);
      w.clock.now = MAY10 + 2 * HOUR;
      await run();
      expect(await w.get(one.id)).toMatchObject({ status: 'active', noticeEnd: null });
      // Not reachable at all: refused, and it goes on.
      w.away.on = true;
      expect(await cancelAtEnd(w.deps(), w.mapping, await w.get(one.id), PAID, endOf(6, 10))).toMatchObject({ ok: false, code: 'SERVICE_AWAY' });
      expect(isCurrent(await w.get(one.id), endOf(6, 20))).toBe(true);
    });

    it('is tried again while the service is away, and gives nothing meanwhile', async () => {
      const one = await leave(await renewed(), MAY10);
      w.away.on = true;
      w.clock.now = endOf(6, 10) + HOUR;
      expect(await run()).toMatchObject({ away: 1, ended: 0 });
      expect(isCurrent(await w.get(one.id), w.clock.now)).toBe(false);
      expect(asked).toEqual([]);
      w.away.on = false;
      // Days late: the sum is still counted from the day of the notice.
      w.clock.now = endOf(6, 15);
      expect(await run()).toMatchObject({ ended: 1 });
      expect(asked.map((ask) => ask.amount)).toEqual(['137.42']);
    });

    it('is owed, and the payment managers told once, when the service refuses to give it back', async () => {
      const one = await leave(await renewed(), MAY10);
      refuse = true;
      const period = (await w.repo().periodsOf(one.id)).find((each) => each.startsAt === RENEWED)!;
      await w.meta.db.updateTable('adminium_payment_attempts').set({ state: 'recorded', mode: 'live' }).where('id', '=', period.attemptId!).execute();
      w.clock.now = endOf(6, 10) + HOUR;
      await run();
      await run();
      expect((await paymentAttemptsRepo(w.meta).byId(period.attemptId!))!.problem).toMatchObject({ code: REFUND_OWED, amount: '137.42', message: expect.stringContaining('ended by notice') });
      const notes = await told();
      expect(notes).toHaveLength(1);
      expect(JSON.stringify(notes[0])).toContain('ended by notice');
      expect(asked, 'the run does not ask on').toHaveLength(1);
    });

    it('is given back after a stop between the end and the money, once', async () => {
      const one = await leave(await renewed(), MAY10);
      const end = endOf(6, 10);
      w.clock.now = end + HOUR;
      // As the move leaves it, and nothing after.
      await w.repo().move(one.id, one.version, { status: 'ended', withdrawal: 'notice', paidThrough: end, cancelAtPeriodEnd: false, renewsOn: null }, w.clock.now);
      await run();
      expect(asked.map((ask) => ask.amount)).toEqual(['137.42']);
      await run();
      expect(asked).toHaveLength(1);
    });

    it('is given back for a bank debit confirmed after the end', async () => {
      const one = await leave(await renewed(), MAY10);
      w.clock.now = endOf(6, 10) + HOUR;
      await run();
      asked = [];
      const period = (await w.repo().periodsOf(one.id)).find((each) => each.startsAt === RENEWED)!;
      expect(await withdrawnChargePaid(money(), period.attemptId!)).toBe('asked');
      expect(asked).toEqual([{ id: period.attemptId, amount: '137.42', key: `mbe:${period.id}`.padEnd(20, 'x') }]);
    });

    it('two runs at once ask by one key', async () => {
      const one = await leave(await renewed(), MAY10);
      w.clock.now = endOf(6, 10) + HOUR;
      await Promise.all([run(), run()]);
      expect((await w.get(one.id)).status).toBe('ended');
      expect(asked.length).toBeGreaterThan(0);
      expect(new Set(asked.map((ask) => ask.key)).size).toBe(1);
    });

    it.each(['live', 'test'] as const)('gives an upgrade’s difference back too, and tells of what was paid by hand: a %s membership', async (mode) => {
      const held = await renewed();
      const from = Date.UTC(2026, 3, 1, 10);
      const line = (amount: string, attemptId: string | null) => w.repo().addPeriod({ membershipId: held.id, kind: 'difference', state: 'paid', amount, currency: 'EUR', startsAt: from, endsAt: PAID, attemptId, periodKey: null, providerRef: null }, from);
      await line('100.00', await w.attempt('membership_periods', '900', '100.00'));
      await line('33.40', null);
      await leave(held, MAY10);
      w.clock.now = endOf(6, 10) + HOUR;
      await w.meta.db.updateTable('adminium_memberships').set({ mode }).where('id', '=', held.id).execute();
      const service = w.deps().subscriptionFor;
      await runMembershipsDaily({ ...w.deps(), subscriptionFor: (key) => service(key, 'test'), giveBack: refund }, w.connectionId);
      expect(asked.map((ask) => ask.amount).sort()).toEqual(['137.42', '79.04']);
      const notes = await told();
      expect(notes).toHaveLength(1);
      // Nothing is owed of a test.
      expect(JSON.stringify(notes[0])).toContain(mode === 'live' ? 'paid by hand' : 'no money is owed');
      expect(JSON.stringify(notes[0])).toContain('26.40');
    });

    it('ends one with a pause booked, or paused, with what is paid: nothing is left to give back', async () => {
      const one = await renewed();
      // Paused from the end of what is paid, for good: past that day it is paused, and cancelled then.
      const paused = (await w.repo().move(one.id, one.version, { status: 'paused', pauseFrom: PAID, renewsOn: null }, RENEWED))!;
      w.clock.now = PAID + 5 * 24 * HOUR;
      const ends = cancelEnds(paused, plan(), { receivedAt: w.clock.now, zone: ZONE });
      expect(ends).toEqual({ paid: PAID, noticeEnd: null, endsAt: PAID });
      expect(await cancelAtEnd(w.deps(), w.mapping, paused, ends.paid, ends.noticeEnd)).toEqual({ ok: true });
      await run();
      expect(await w.get(one.id)).toMatchObject({ status: expect.stringMatching(/^(cancelling|ended)$/), noticeEnd: null, withdrawal: null });
      expect(asked).toEqual([]);
    });

    it('cancelled before its booked pause, ends by the notice and never pauses', async () => {
      let one = await renewed();
      one = (await w.repo().move(one.id, one.version, { pauseFrom: PAID }, RENEWED))!;
      one = await leave(one, MAY10);
      expect(one).toMatchObject({ noticeEnd: endOf(6, 10), pauseFrom: null });
      w.clock.now = endOf(6, 10) + HOUR;
      await run();
      expect(await w.get(one.id)).toMatchObject({ status: 'ended', withdrawal: 'notice' });
      expect(asked.map((ask) => ask.amount)).toEqual(['137.42']);
    });

    it('gives it back on the charge of who paid, where that is not the member', async () => {
      const one = await leave(await renewed('card', { payerKey: '9' }), MAY10);
      expect(one).toMatchObject({ customerKey: '1', payerKey: '9' });
      w.clock.now = endOf(6, 10) + HOUR;
      await run();
      const charge = (await w.repo().periodsOf(one.id)).find((each) => each.startsAt === RENEWED)!.attemptId;
      expect(asked.map((ask) => [ask.id, ask.amount])).toEqual([[charge, '137.42']]);
    });

    it('changes nothing for a plan that names no notice', async () => {
      const one = await leave(await renewed('card', { months: null }), MAY10, null);
      expect(one).toMatchObject({ status: 'cancelling', noticeEnd: null });
      expect(endingOf(one)).toBe(PAID);
      expect(w.memberRow(one)).toMatchObject({ paid_through: '2027-03-01', ends_at: new Date(PAID).toISOString() });
      w.clock.now = endOf(6, 10) + HOUR;
      await run();
      expect((await w.get(one.id)).status).toBe('cancelling');
      expect(asked).toEqual([]);
    });

    it.each(['card', 'wallet'] as const)('renews to reach a day asked for after what is paid, and ends on it, at a %s service', async (style) => {
      const one = await renewed(style);
      w.clock.now = MAY10;
      const wished = Date.UTC(2027, 3, 30, 22) - 1;
      const ends = cancelEnds(one, plan(), { receivedAt: MAY10, zone: ZONE, wished });
      const done = await cancelDeclared(w.deps(), w.mapping, one, { plan: plan(), earliest: ends.paid, wished, noticeEnd: ends.noticeEnd, by: 'form', receivedAt: MAY10 });
      expect(done).toMatchObject({ outcome: 'cancelled', endsAt: wished });
      expect(isCurrent(await w.get(one.id), PAID - HOUR)).toBe(true);
      for (const at of [PAID + HOUR, wished - HOUR]) {
        w.clock.now = at;
        await settleMembership(w.deps(), one.id);
        await run();
        expect(isCurrent(await w.get(one.id), at)).toBe(true);
      }
      w.clock.now = wished + HOUR;
      await run();
      expect(await w.get(one.id)).toMatchObject({ status: 'ended', withdrawal: 'notice' });
      expect(await paid(one.id)).toBe(3);
      // 1 March 2027 to 1 March 2028 is 366 days; 306 of them are after 30 April.
      expect(asked.map((ask) => ask.amount)).toEqual(['158.85']);
    });

    it('ends a pay-link membership the same, its renewal page closed', async () => {
      w = await makeWorld(engine, { at: JOINED, timezone: ZONE, ...WORDS });
      asked = [];
      refuse = false;
      w.planRow({ name: 'Yearly', price: '190.00', period: 'year', notice_months: 1 });
      const started = await startMembership(w.deps(), w.request({ way: 'link', legal: LEGAL, plan: plan() }));
      if (!started.ok) throw new Error('no start');
      await w.payDue(await w.get(started.membershipId));
      w.clock.now = RENEWED - 2 * 24 * HOUR;
      await run();
      await w.payDue(await w.get(started.membershipId));
      const one = await leave(await w.get(started.membershipId), MAY10);
      expect(one).toMatchObject({ status: 'cancelling', noticeEnd: endOf(6, 10) });
      w.clock.now = endOf(6, 10) + HOUR;
      expect(await run()).toMatchObject({ ended: 1 });
      expect(asked.map((ask) => ask.amount)).toEqual(['137.42']);
      expect((await membershipsRepo(w.meta).periodsOf(one.id)).filter((period) => period.state === 'due')).toEqual([]);
    });

    /** Given back for another reason, by staff. `committed`: all given back of the charge by then. */
    const byStaff = async (attemptId: string, amount: string, committed = amount) => {
      await refundsRepo(w.meta).create({ attemptId, paymentId: null, provider: 'demo', mode: 'test', paymentRef: 'pi_1', amount, currency: 'EUR', reason: 'requested_by_customer', note: null, idempotencyKey: `staff-${attemptId}-${amount}`, requestedBy: owner, source: 'staff' } as never, w.clock.now);
      await w.meta.db.updateTable('adminium_payment_attempts').set({ state: 'recorded', refundCommitted: committed, takenAmount: '190.00', takenCurrency: 'EUR' }).where('id', '=', attemptId).execute();
    };
    const charge = async (one: Membership) => (await w.repo().periodsOf(one.id)).find((each) => each.startsAt === RENEWED)!.attemptId!;
    const sumOf = async (one: Membership) => noticeSum(w.meta, await w.repo().periodsOf(one.id), endOf(6, 10), ZONE);

    // Of 190.00, 137.42 is for the days after the notice.
    it.each([['20.00', '137.42'], ['52.58', '137.42'], ['70.00', '120.00'], ['190.00', null]] as const)('tells the sum it gives, %s given back before for something else', async (before, back) => {
      const held = await renewed();
      await byStaff(await charge(held), before);
      expect(await sumOf(held), 'told before').toBe(back);
      await leave(held, MAY10);
      w.clock.now = endOf(6, 10) + HOUR;
      await run();
      expect(asked.map((ask) => ask.amount)).toEqual(back === null ? [] : [back]);
      expect((await paymentAttemptsRepo(w.meta).byId(await charge(held)))!.problem).toBeNull();
    });

    it('counts an upgrade’s difference with it, a charge in dispute not, and nothing without a notice', async () => {
      const held = await renewed();
      await w.repo().addPeriod({ membershipId: held.id, kind: 'difference', state: 'paid', amount: '100.00', currency: 'EUR', startsAt: Date.UTC(2026, 3, 1, 10), endsAt: PAID, attemptId: await w.attempt('membership_periods', '901', '100.00'), periodKey: null, providerRef: null }, RENEWED);
      const periods = await w.repo().periodsOf(held.id);
      expect(await noticeSum(w.meta, periods, endOf(6, 10), ZONE)).toBe('216.46');
      expect(await noticeSum(w.meta, periods.map((one) => ({ ...one, state: 'disputed' as const })), endOf(6, 10), ZONE), 'the bank holds it').toBeNull();
      expect(await noticeSum(w.meta, periods, null, ZONE)).toBeNull();
    });

    it('tells the member and the payment managers the new sum, once, when staff refund before the day', async () => {
      const joined = await renewed();
      await seedBuiltinEmailTemplates(w.meta);
      await mailReady(w.meta);
      configureEmailRuntime({ secret: TEST_SECRET });
      const held = await leave(joined, MAY10);
      w.clock.now = MAY10 + HOUR;
      await run();
      const mails = async () => (await mailOf(w.meta)).filter((one) => one.to === 'mia@example.com' && one.text.includes('refund we told you'));
      expect(await mails()).toEqual([]);
      w.clock.now = MAY10 + 24 * HOUR;
      await byStaff(await charge(held), '70.00');
      w.clock.now += HOUR;
      await run();
      await run();
      const first = await mails();
      expect(first).toHaveLength(1);
      expect(JSON.stringify(first[0])).toMatch(/120[.,]00/);
      const notes = await told();
      expect(notes).toHaveLength(1);
      expect(JSON.stringify(notes[0])).toMatch(/137[.,]42/);
      expect(JSON.stringify(notes[0])).toMatch(/120[.,]00/);
      // Right before the day, seen by the run that ends it: nothing is left.
      w.clock.now = endOf(6, 10) - 60_000;
      await byStaff(await charge(held), '120.00', '190.00');
      w.clock.now = endOf(6, 10) + HOUR;
      await run();
      await run();
      expect(await w.get(held.id)).toMatchObject({ status: 'ended', withdrawal: 'notice' });
      const second = await mails();
      expect(second).toHaveLength(2);
      expect(JSON.stringify(second)).toContain('nothing more is refunded');
      expect(asked).toEqual([]);
    });

    it('is not told again for a refund that changes nothing of it', async () => {
      const held = await leave(await renewed(), MAY10);
      w.clock.now = MAY10 + 24 * HOUR;
      await byStaff(await charge(held), '20.00');
      w.clock.now += HOUR;
      await run();
      expect(await told()).toEqual([]);
      w.clock.now = endOf(6, 10) + HOUR;
      await run();
      expect(asked.map((ask) => ask.amount)).toEqual(['137.42']);
    });

    it('waits while the bank holds the charge, and gives it back once the dispute is won', async () => {
      const held = await leave(await renewed(), MAY10);
      const id = await charge(held);
      const dispute = (state: 'open' | 'closed', outcome: 'won' | null) => w.meta.db.updateTable('adminium_payment_attempts').set({ state: 'recorded', disputeState: state, disputeOutcome: outcome, disputedAt: MAY10 }).where('id', '=', id).execute();
      await dispute('open', null);
      w.clock.now = endOf(6, 10) + HOUR;
      await run();
      expect(await w.get(held.id)).toMatchObject({ status: 'ended', withdrawal: 'notice' });
      expect(asked).toEqual([]);
      expect((await paymentAttemptsRepo(w.meta).byId(id))!.problem, 'it is owed, and waits').toMatchObject({ code: 'REFUND_OWED', amount: '137.42', waits: true });
      expect(await told()).toHaveLength(1);
      expect((await told())[0]!.body).toMatch(/disput/);
      await dispute('closed', 'won');
      expect(await withdrawnChargePaid(money(), id)).toBe('asked');
      expect(asked.map((ask) => ask.amount)).toEqual(['137.42']);
    });

    it('sees to every notice’s money, however many ended and however long the server was away', async () => {
      const one = await leave(await renewed(), MAY10);
      const end = endOf(6, 10);
      await w.repo().move(one.id, one.version, { status: 'ended', withdrawal: 'notice', paidThrough: end, cancelAtPeriodEnd: false, renewsOn: null }, end + HOUR);
      // Three hundred ended since, all seen to.
      const row = (await w.meta.db.selectFrom('adminium_memberships').selectAll().where('id', '=', one.id).executeTakeFirstOrThrow()) as Record<string, unknown>;
      const others = Array.from({ length: 300 }, (_, i) => ({ ...row, id: `x${String(i).padStart(4, '0')}${w.connectionId}`.slice(0, 26), subscriptionRef: null, signupRef: null, memberKey: `m${String(i)}`, endedAt: end + (i + 2) * HOUR }));
      for (let i = 0; i < others.length; i += 50) await w.meta.db.insertInto('adminium_memberships').values(others.slice(i, i + 50) as never).execute();
      for (const other of others) await w.repo().takeNotice(other.id, 'notice-refund', end, end + HOUR);
      w.clock.now = end + 100 * 24 * HOUR;
      await run();
      expect(asked.map((ask) => ask.amount)).toEqual(['137.42']);
    });
  });
}

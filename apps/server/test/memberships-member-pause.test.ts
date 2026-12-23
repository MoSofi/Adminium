// SPDX-License-Identifier: MIT
/**
 * A PAUSE THE MEMBER MAKES THEMSELF, on every meta store: what it would be is
 * told first and only that is booked; it runs from a renewal for whole
 * periods and ends by itself, charged then; a declined card makes the member
 * behind, not paused, and lapses after the last try. Its fee is paid before it
 * counts and given back when it never begins. So many in twelve months,
 * whatever the calendar says. It moves the minimum term only where the plan
 * says so and one still runs, by the days really paused. A plan that says
 * nothing, a service that cannot bring one back, a failed payment: none.
 */
import { paymentAttemptsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import { cancelAtEnd, cancelTakesAt } from '../src/memberships/actions.js';
import { givePauseFeeBack } from '../src/memberships/give-back.js';
import { askPause, endPause, mayPause, pauseFeePaid, pauseTerms, payPause } from '../src/memberships/pauses.js';
import type { MembershipPlan } from '../src/memberships/plans.js';
import { planOf } from '../src/memberships/plans.js';
import { earliestFromReceipt } from '../src/memberships/requests.js';
import { settleMembership } from '../src/memberships/settle.js';
import { pauseMembership, resumeMembership } from '../src/memberships/staff.js';
import { DAY_MS, isCurrent } from '../src/memberships/states.js';
import { minimumTermEnd, minimumTermEndsOn } from '../src/memberships/terms.js';
import { coversMoment } from '../src/memberships/who.js';
import { META_ENGINES } from './meta-dialects.js';
import { addInterval, makeWorld, mappingOf, type World, type WorldOptions } from './memberships-world.helpers.js';

const T0 = Date.UTC(2027, 0, 10, 9);
const month = (count: number) => addInterval(T0, 'month', count);
const AT_ONCE = { version: '1', acceptedAt: T0, earlyStart: true };
const PAUSED = {
  plans: { memberPause: { allowed: 'pause_on', longest: 'pause_max', shortest: 'pause_min', aYear: 'pauses_a_year', notice: 'pause_notice', fee: 'pause_fee', movesTerm: 'pause_moves' } },
  over: { pauses: { table: 'pauses', membership: 'membership_id', from: 'from_on', until: 'until_on', fee: 'fee', state: { column: 'state', unpaid: 'unpaid', booked: 'booked', running: 'running', over: 'over', dropped: 'dropped' } } },
};
const RULES = { pause_on: 1, pause_max: 3, pause_min: null, pauses_a_year: 2, pause_notice: null, pause_fee: null, pause_moves: 0 };

describe('the rules a plan gives for a pause', () => {
  const plan = (row: Record<string, unknown>) => planOf(mappingOf(PAUSED), '7', { id: 7, name: 'Monthly', price: '30.00', period: 'month', period_count: 1, active: 1, ...row }, 'EUR')!.pause ?? null;
  it('are read whole, or there are none', () => {
    expect(plan({ ...RULES, pause_fee: '5.00', pause_notice: 14, pause_moves: true })).toEqual({ shortest: 1, longest: 3, aYear: 2, noticeDays: 14, fee: '5.00', movesTerm: true });
    for (const off of [{ pause_on: 0 }, { pause_on: null }, { pause_max: null }, { pauses_a_year: null }, { pauses_a_year: 0 }, { pause_min: 4 }]) expect(plan({ ...RULES, ...off }), JSON.stringify(off)).toBeNull();
    // An app whose word has none: a plan like any before.
    expect('pause' in planOf(mappingOf({}), '7', { id: 7, name: 'Monthly', price: '30.00', period: 'month', period_count: 1, active: 1, ...RULES }, 'EUR')!).toBe(false);
  });
});

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a member's own pause [${engine.name}]`, () => {
    let w: World;
    let rules: Record<string, unknown>;
    const open = async (row: Record<string, unknown> = {}, over: Partial<WorldOptions> = {}) => {
      w = await makeWorld(engine, { at: T0, ...PAUSED, ...over });
      rules = { ...RULES, ...row };
      w.planRow(rules);
    };
    afterEach(async () => {
      await w.close();
    });
    const at = (now: number) => void (w.clock.now = now);
    const plan = (): MembershipPlan => planOf(w.mapping, '7', w.rows.get('membership_plans')![0]!, 'EUR')!;
    const joined = (way: 'provider' | 'link' = 'provider') => w.joined({ legal: AT_ONCE, plan: plan(), way });
    /** A pay-link member, their first month paid. */
    const paidLink = async () => {
      const one = await joined('link');
      await w.payDue(one);
      return w.get(one.id);
    };
    const terms = async (id: string, periods: number | null = null) => {
      const told = await pauseTerms(w.deps(), w.mapping, await w.get(id), plan(), periods);
      if (!told.ok) throw new Error(told.message);
      return told.terms;
    };
    const pause = async (id: string, periods = 1) => {
      const told = await terms(id, periods);
      return { told, answer: await askPause(w.deps(), w.mapping, await w.get(id), plan(), { periods, quote: told.quote }) };
    };
    const rows = () => w.rows.get('pauses')!.map((row) => [row['from_on'], row['until_on'], row['state']]);
    const refunds: string[] = [];
    const withRefund = () => ({ ...w.deps(), refund: async (_id: string, amount: string) => (refunds.push(amount), true) });
    const end = async (id: string) => endPause(withRefund(), w.mapping, w.settings(), await w.get(id), plan());
    const paidPeriods = async (id: string) => (await w.repo().periodsOf(id)).filter((one) => one.kind === 'period' && one.state === 'paid').map((one) => one.startsAt);

    it('says its days first, runs from the renewal, and comes back by itself, charged then', async () => {
      await open();
      const one = await joined();
      const { told, answer } = await pause(one.id, 2);
      expect(told).toMatchObject({ from: month(1), until: month(3), periods: 2, shortest: 1, longest: 3, fee: null, movesTerm: false, termEndsAt: null, termEndsAfter: null, left: 2 });
      expect(answer).toEqual({ ok: true });
      const booked = await w.get(one.id);
      expect(booked).toMatchObject({ status: 'active', pauseFrom: month(1), pauseUntil: month(3), termMovedBy: 0 });
      expect(rows()).toEqual([['2027-02-10', '2027-04-10', 'booked']]);
      expect(w.told.at(-1)).toMatchObject({ what: 'pause', from: month(1), until: month(3) });
      // Good to the day it begins, and again from the day it ends.
      expect([coversMoment(booked, T0, month(1) - DAY_MS), coversMoment(booked, T0, month(1) + DAY_MS), coversMoment(booked, T0, month(3) + DAY_MS)]).toEqual([true, false, true]);
      // A second is refused while this one is open.
      expect(await mayPause(w.deps(), w.mapping, booked, plan())).toMatchObject({ code: 'NOT_NOW' });
      at(month(1) + 60_000);
      await w.run();
      const paused = await w.get(one.id);
      expect(paused.status).toBe('paused');
      expect(isCurrent(paused, w.clock.now)).toBe(false);
      expect(rows()[0]![2]).toBe('running');
      at(month(3) - 60_000);
      await w.run();
      expect((await w.get(one.id)).status).toBe('paused');
      at(month(3) + 60_000);
      await w.run();
      const back = await w.get(one.id);
      expect(back).toMatchObject({ status: 'active', pauseFrom: null, pauseUntil: null });
      expect(isCurrent(back, w.clock.now)).toBe(true);
      expect(rows()[0]![2]).toBe('over');
      expect(await paidPeriods(one.id)).toHaveLength(2);
      await w.run();
      expect(await paidPeriods(one.id)).toHaveLength(2);
    });

    it('for a pay-link member voids the renewal written ahead, and writes the next due on the day it ends', async () => {
      await open();
      const one = await paidLink();
      at(month(1) - 3 * DAY_MS);
      await w.run();
      expect((await w.repo().periodsOf(one.id)).map((period) => period.state)).toEqual(['paid', 'due']);
      expect((await pause(one.id)).answer).toEqual({ ok: true });
      expect((await w.repo().periodsOf(one.id)).map((period) => period.state)).toEqual(['paid', 'void']);
      for (const now of [month(1) + 60_000, month(2) + 40 * 60_000]) {
        at(now);
        await w.run();
      }
      const back = await w.get(one.id);
      expect(back).toMatchObject({ status: 'past_due', pauseFrom: null, pauseUntil: null });
      const due = (await w.repo().periodsOf(one.id)).filter((period) => period.state === 'due');
      expect(due.map((period) => [period.startsAt, period.endsAt])).toEqual([[month(2), addInterval(month(2), 'month', 1)]]);
      await w.payDue(back);
      expect(await w.get(one.id)).toMatchObject({ status: 'active', paidThrough: addInterval(month(2), 'month', 1) });
      expect(rows()).toEqual([['2027-02-10', '2027-03-10', 'over']]);
    });

    it('is behind, not paused, when the card is declined on its day; tried again, then lapsed; and back once a card works', async () => {
      await open();
      const one = await joined();
      await pause(one.id);
      at(month(1) + 60_000);
      await w.run();
      w.backend.setCard(one.subscriptionRef!, 'fails');
      at(month(2) + 60_000);
      await w.run();
      const behind = await w.get(one.id);
      expect(behind).toMatchObject({ status: 'past_due', rule: 'grace', pauseFrom: null, pauseUntil: null });
      expect(w.memberRow(behind)['status']).toBe('past_due');
      expect(rows()[0]![2]).toBe('over');
      // A webhook, late or replayed, reads a paused subscription: still behind here.
      await settleMembership(w.deps(), one.id);
      expect((await w.get(one.id)).status).toBe('past_due');
      const failed = async () => (await w.repo().periodsOf(one.id)).filter((period) => period.state === 'failed').length;
      expect(await failed()).toBe(1);
      await w.run();
      expect(await failed(), 'not again before its next day').toBe(1);
      for (const day of [1, 3, 7]) {
        at(month(2) + day * DAY_MS + 60_000);
        await w.run();
        expect((await w.get(one.id)).status).toBe('past_due');
      }
      at(month(2) + 14 * DAY_MS + 60_000);
      await w.run();
      expect((await w.get(one.id)).status).toBe('lapsed');
      await settleMembership(w.deps(), one.id);
      expect((await w.get(one.id)).status).toBe('lapsed');
      expect(await failed()).toBe(5);
      w.backend.setCard(one.subscriptionRef!, 'succeeds');
      expect(await end(one.id)).toEqual({ ok: true });
      expect(await w.get(one.id)).toMatchObject({ status: 'active' });
      // Paid since: the failed tries stand in the way of nothing.
      expect(await mayPause(w.deps(), w.mapping, await w.get(one.id), plan())).toBeNull();
    });

    it('can be cancelled while behind after a pause, and is never charged again', async () => {
      await open();
      const one = await joined();
      await pause(one.id);
      at(month(1) + 60_000);
      await w.run();
      w.backend.setCard(one.subscriptionRef!, 'fails');
      at(month(2) + 60_000);
      await w.run();
      const behind = await w.get(one.id);
      expect(await cancelAtEnd(w.deps(), w.mapping, behind, cancelTakesAt(behind, plan()))).toEqual({ ok: true });
      w.backend.setCard(one.subscriptionRef!, 'succeeds');
      at(month(2) + 2 * DAY_MS);
      await w.run();
      await w.run();
      expect((await w.get(one.id)).status).toBe('ended');
      expect(await paidPeriods(one.id)).toHaveLength(1);
    });

    it('waits for its fee: booked by the payment, dropped unpaid on its day, and given back when it comes too late', async () => {
      await open({ pause_fee: '5.00' });
      refunds.length = 0;
      const one = await joined();
      const { told, answer } = await pause(one.id);
      expect(told.fee).toBe('5.00');
      const key = String(w.rows.get('pauses')![0]!['id']);
      expect(answer).toEqual({ ok: true, pay: { periodsTable: 'pauses', periodKey: key } });
      expect(w.rows.get('pauses')![0]).toMatchObject({ state: 'unpaid', fee: '5.00', membership_id: expect.anything() });
      expect(await w.get(one.id)).toMatchObject({ pauseFrom: null });
      expect(await payPause(w.deps(), w.mapping, await w.get(one.id))).toEqual(answer);
      const paid = await w.attempt('pauses', key, '5.00');
      expect(await pauseFeePaid(withRefund(), paid)).toBe('booked');
      expect(await w.get(one.id)).toMatchObject({ pauseFrom: month(1), pauseUntil: month(2) });
      // The same payment told twice books once.
      expect(await pauseFeePaid(withRefund(), paid)).toBe('booked');
      expect(refunds).toEqual([]);
      // Taken back before it begins: nothing charged, the fee given back, and it counts for nothing.
      expect(await end(one.id)).toEqual({ ok: true });
      expect(refunds).toEqual(['5.00']);
      expect(await w.get(one.id)).toMatchObject({ status: 'active', pauseFrom: null, pauseUntil: null });
      expect(rows()[0]![2]).toBe('dropped');
      expect(await paidPeriods(one.id)).toHaveLength(1);
      expect((await terms(one.id)).left).toBe(2);
      // Another, never paid: gone on the day it would begin, and the renewal is charged.
      await pause(one.id);
      const late = await w.attempt('pauses', String(w.rows.get('pauses')![1]!['id']), '5.00');
      at(month(1) + 60_000);
      await settleMembership(w.deps(), one.id);
      await w.run();
      expect(rows()[1]![2]).toBe('dropped');
      expect((await w.get(one.id)).paidThrough).toBe(month(2));
      expect(await pauseFeePaid(withRefund(), late)).toBe('given-back');
      expect(refunds).toEqual(['5.00', '5.00']);
      expect(await pauseFeePaid(withRefund(), await w.attempt('membership_periods', '1', '30.00'))).toBe('not-ours');
    });

    it('is booked by a fee staff record by hand', async () => {
      await open({ pause_fee: '5.00' });
      const one = await joined();
      await pause(one.id);
      w.rows.get('pauses')![0]!['state'] = 'booked';
      await w.run();
      expect(await w.get(one.id)).toMatchObject({ pauseFrom: month(1), pauseUntil: month(2) });
    });

    it('a fee the service does not give back, or that was taken by hand, is owed: marked, and told to who manages payments', async () => {
      await open({ pause_fee: '5.00' });
      const mara = await usersRepo(w.meta).create({ email: `mara-${w.connectionId.toLowerCase()}@adminium.test`, name: 'Mara', status: 'active' });
      await rolesRepo(w.meta).assignToUser(mara.id, (await rolesRepo(w.meta).findBySlug('super-admin'))!.id);
      const told = async () => (await w.meta.db.selectFrom('adminium_notifications').selectAll().where('userId', '=', mara.id).execute()).map((note) => `${note.title} ${note.body ?? ''}`);
      const refusing = { ...w.deps(), refund: async () => false };
      const one = await joined();
      await pause(one.id);
      const paid = await w.attempt('pauses', String(w.rows.get('pauses')![0]!['id']), '5.00');
      await w.meta.db.updateTable('adminium_payment_attempts').set({ state: 'recorded', takenAmount: '5.00', takenCurrency: 'EUR' }).where('id', '=', paid).execute();
      expect(await pauseFeePaid(refusing, paid)).toBe('booked');
      expect(await endPause(refusing, w.mapping, w.settings(), await w.get(one.id), plan())).toEqual({ ok: true });
      expect((await paymentAttemptsRepo(w.meta).byId(paid))!.problem).toMatchObject({ code: 'REFUND_OWED', amount: '5.00' });
      const [first, ...none] = await told();
      expect(none).toEqual([]);
      expect(first).toMatch(/refund is owed.*pause.*5\.00.*another way/i);
      // The same fee, told late once more: not told twice.
      expect(await pauseFeePaid(refusing, paid)).toBe('given-back');
      expect(await told()).toHaveLength(1);
      // Another, its fee taken at the desk: no payment to refund, so they are told to give it back by hand.
      await pause(one.id);
      w.rows.get('pauses')![1]!['state'] = 'booked';
      await w.run();
      expect(await end(one.id)).toEqual({ ok: true });
      expect(await told()).toHaveLength(2);
      // A try-out's fee: told as a test.
      expect((await told()).join('\n')).toMatch(/test payment.*no money is owed/i);
      expect(await givePauseFeeBack(refusing, { ...(await w.get(one.id)), mode: 'live' }, { id: 'mpa_by_hand', fee: '5.00', currency: 'EUR' }, null)).toBe('owed');
      expect((await told()).join('\n')).toMatch(/taken by hand/i);
      await w.meta.db.deleteFrom('adminium_notifications').where('body', 'like', '%taken by hand%').execute();
      // One the service gives back is told to nobody.
      refunds.length = 0;
      await w.meta.db.updateTable('adminium_membership_pauses').set({ createdAt: 0 }).where('membershipId', '=', one.id).execute();
      const two = await w.joined({ legal: AT_ONCE, plan: plan(), customerKey: '2' });
      await pause(two.id);
      const back = await w.attempt('pauses', String(w.rows.get('pauses')![2]!['id']), '5.00');
      expect(await pauseFeePaid(withRefund(), back)).toBe('booked');
      expect(await end(two.id)).toEqual({ ok: true });
      expect(refunds).toEqual(['5.00']);
      expect(await told()).toHaveLength(2);
    });

    it('counts twelve months back, not a calendar year', async () => {
      await open({ pauses_a_year: 1 });
      const one = await joined();
      at(month(10));
      await settleMembership(w.deps(), one.id);
      const from = (await w.get(one.id)).paidThrough!;
      expect(new Date(from).toISOString().slice(0, 10)).toBe('2027-12-10');
      // From December over New Year.
      expect((await pause(one.id, 2)).answer).toEqual({ ok: true });
      at(from + 60_000);
      await w.run();
      at(addInterval(from, 'month', 2) + 60_000);
      await w.run();
      expect(await w.get(one.id)).toMatchObject({ status: 'active' });
      expect(await pauseTerms(w.deps(), w.mapping, await w.get(one.id), plan(), 1), 'a new year is no new pause').toMatchObject({ ok: false, code: 'PAUSES_USED' });
      at(addInterval(from, 'month', 11) + 60_000);
      await settleMembership(w.deps(), one.id);
      expect((await terms(one.id)).left, 'twelve months after the last began').toBe(1);
    });

    it('starts at the first renewal its notice allows, and the renewal before is charged as ever', async () => {
      await open({ pause_notice: 14 });
      const one = await joined();
      at(month(1) - 5 * DAY_MS);
      const { told } = await pause(one.id);
      expect(told.from).toBe(month(2));
      expect(await w.get(one.id)).toMatchObject({ status: 'active', pauseFrom: month(2) });
      at(month(1) + 60_000);
      await settleMembership(w.deps(), one.id);
      await w.run();
      expect(await w.get(one.id)).toMatchObject({ status: 'active', paidThrough: month(2), pauseFrom: month(2), pauseUntil: addInterval(month(2), 'month', 1) });
      at(month(2) + 60_000);
      await w.run();
      await w.run();
      expect((await w.get(one.id)).status).toBe('paused');
      expect(await paidPeriods(one.id)).toHaveLength(2);
      // Taken back while still ahead, at a service never told of it.
      await w.close();
      await open({ pause_notice: 14 });
      const other = await joined();
      at(month(1) - 5 * DAY_MS);
      await pause(other.id);
      expect(await end(other.id)).toEqual({ ok: true });
      expect(await w.get(other.id)).toMatchObject({ status: 'active', pauseFrom: null, pauseUntil: null });
      expect(rows()[0]![2]).toBe('dropped');
    });

    it('is booked only as it was read, and once', async () => {
      await open();
      const one = await joined();
      const told = await terms(one.id, 1);
      expect(await askPause(w.deps(), w.mapping, await w.get(one.id), plan(), { periods: 2, quote: told.quote })).toMatchObject({ ok: false, code: 'NOT_NOW' });
      // A fee put on the plan after it was read.
      w.planRow({ pause_fee: '9.00' });
      expect(await askPause(w.deps(), w.mapping, await w.get(one.id), plan(), { periods: 1, quote: told.quote })).toMatchObject({ ok: false, code: 'NOT_NOW' });
      w.planRow({ pause_fee: null });
      // Two tabs at once.
      const held = await w.get(one.id);
      const both = await Promise.all([askPause(w.deps(), w.mapping, held, plan(), { periods: 1, quote: told.quote }), askPause(w.deps(), w.mapping, held, plan(), { periods: 1, quote: told.quote })]);
      expect(both.map((answer) => answer.ok).sort()).toEqual([false, true]);
      expect((await w.repo().pausesOf(one.id)).filter((kept) => kept.state === 'booked')).toHaveLength(1);
      for (const periods of [0, 4, 1.5]) expect(await pauseTerms(w.deps(), w.mapping, held, plan(), periods)).toMatchObject({ ok: false });
    });

    it('moves the end of the minimum term by the days paused, and only where the plan says so', async () => {
      await open({ minimum_periods: 6, pause_moves: 1 });
      const one = await joined();
      const { told } = await pause(one.id, 2);
      expect(told).toMatchObject({ movesTerm: true, termEndsAt: month(6), termEndsAfter: month(8) });
      let held = await w.get(one.id);
      expect(held.termMovedBy).toBe(month(3) - month(1));
      // Every place that works out the term reads it.
      expect(cancelTakesAt(held, plan())).toBe(month(8));
      expect(earliestFromReceipt(held, plan(), [], T0)).toBe(month(8));
      expect(minimumTermEnd(held, plan())).toBe(month(6) + (month(3) - month(1)));
      at(month(1) + 60_000);
      await w.run();
      // Cancelled while paused: it comes back, and is charged to the end of the term and no further.
      held = await w.get(one.id);
      expect(await cancelAtEnd(w.deps(), w.mapping, held, cancelTakesAt(held, plan()))).toEqual({ ok: true });
      expect(await w.get(one.id)).toMatchObject({ status: 'paused', endsOn: month(8) });
      for (let count = 3; count <= 9; count += 1) {
        at(month(count) + 2 * 3_600_000);
        await settleMembership(w.deps(), one.id);
        await w.run();
      }
      expect((await w.get(one.id)).status).toBe('ended');
      expect(await paidPeriods(one.id), 'six in all, as agreed').toHaveLength(6);
      await w.close();

      await open({ minimum_periods: 6, pause_moves: 0 });
      const other = await joined();
      const still = await pause(other.id, 2);
      expect(still.told).toMatchObject({ movesTerm: false, termEndsAt: month(6), termEndsAfter: month(6) });
      expect(cancelTakesAt(await w.get(other.id), plan())).toBe(month(6));
    });

    it('takes the days not paused off again when it ends early, and never brings back a term that was over', async () => {
      await open({ minimum_periods: 3, pause_moves: 1 });
      const one = await joined();
      await pause(one.id, 2);
      at(month(1) + 10 * DAY_MS);
      await w.run();
      await w.run();
      expect((await w.get(one.id)).status).toBe('paused');
      expect(await end(one.id)).toEqual({ ok: true });
      const back = await w.get(one.id);
      expect(back).toMatchObject({ status: 'active', termMovedBy: 10 * DAY_MS });
      // The end of the term is the end of a period it is charged for.
      expect(minimumTermEndsOn(back, plan())).toBe(addInterval(month(1) + 10 * DAY_MS, 'month', 2));
      expect(await paidPeriods(one.id)).toEqual([T0, month(1) + 10 * DAY_MS]);
      await w.close();

      await open({ minimum_periods: 2, pause_moves: 1 });
      const done = await joined();
      at(month(2) + DAY_MS);
      await settleMembership(w.deps(), done.id);
      expect((await pause(done.id, 1)).told).toMatchObject({ movesTerm: false, termEndsAt: null, termEndsAfter: null });
      const held = await w.get(done.id);
      expect(held.termMovedBy).toBe(0);
      expect(cancelTakesAt(held, plan())).toBe(held.paidThrough);
    });

    it('is not to be had where the plan, the service, a failed payment or a cancel says no; and staff’s stays theirs', async () => {
      await open({}, { provider: { resumesAtOnce: undefined } });
      const one = await joined();
      expect(await mayPause(w.deps(), w.mapping, one, plan())).toMatchObject({ code: 'NOT_SUPPORTED' });
      await w.close();
      await open({ pause_on: 0 });
      const off = await joined();
      expect(await mayPause(w.deps(), w.mapping, off, plan())).toMatchObject({ code: 'NOT_SUPPORTED' });
      w.planRow({ pause_on: 1 });
      expect(await mayPause(w.deps(), w.mapping, off, plan())).toBeNull();
      // Staff's pause has no end, no row, moves no term, and is not the member's to end.
      expect(await pauseMembership(w.deps(), w.mapping, off)).toEqual({ ok: true });
      expect(await w.get(off.id)).toMatchObject({ pauseFrom: month(1), pauseUntil: null, termMovedBy: 0 });
      expect(rows()).toEqual([]);
      expect(await end(off.id)).toMatchObject({ ok: false, code: 'NOT_NOW' });
      expect(await resumeMembership(w.deps(), w.mapping, await w.get(off.id), plan())).toEqual({ ok: true });
      // A failed renewal first.
      w.backend.setCard(off.subscriptionRef!, 'fails');
      at(month(1) + 60_000);
      await settleMembership(w.deps(), off.id);
      expect(await mayPause(w.deps(), w.mapping, await w.get(off.id), plan())).toMatchObject({ code: 'NOT_NOW' });
      // Cancelled: nothing to pause.
      const ending = await w.joined({ legal: AT_ONCE, plan: plan(), customerKey: '2', way: 'provider' });
      await cancelAtEnd(w.deps(), w.mapping, ending, ending.paidThrough);
      expect(await mayPause(w.deps(), w.mapping, await w.get(ending.id), plan())).toMatchObject({ code: 'NOT_NOW' });
    });

    it('dropped, and the server stopped before its fee was seen to: a person is told, once, and nothing is sent', async () => {
      await open({ pause_fee: '5.00' });
      const mara = await usersRepo(w.meta).create({ email: `drop-${w.connectionId.toLowerCase()}@adminium.test`, name: 'Mara', status: 'active' });
      await rolesRepo(w.meta).assignToUser(mara.id, (await rolesRepo(w.meta).findBySlug('super-admin'))!.id);
      const told = async () => (await w.meta.db.selectFrom('adminium_notifications').selectAll().where('userId', '=', mara.id).execute()).length;
      refunds.length = 0;
      const one = await joined();
      await pause(one.id);
      const paid = await w.attempt('pauses', String(w.rows.get('pauses')![0]!['id']), '5.00');
      await w.meta.db.updateTable('adminium_payment_attempts').set({ state: 'recorded', recordedAt: w.clock.now, takenAmount: '5.00', takenCurrency: 'EUR' }).where('id', '=', paid).execute();
      expect(await pauseFeePaid(withRefund(), paid)).toBe('booked');
      const [booked] = await w.repo().pausesOf(one.id);
      expect(await w.repo().movePause(booked!.id, ['booked'], { state: 'dropped' }, w.clock.now)).toBe(true);
      const { runMembershipsDaily } = await import('../src/memberships/daily.js');
      const problem = async () => (await paymentAttemptsRepo(w.meta).byId(paid))!.problem;
      // Another server may be at it right now.
      await runMembershipsDaily(withRefund(), w.connectionId);
      expect(await problem()).toBeNull();
      for (let n = 0; n < 3; n += 1) {
        w.clock.now += 2 * 3_600_000;
        await runMembershipsDaily(withRefund(), w.connectionId);
      }
      expect(await problem()).toMatchObject({ code: 'REFUND_OWED', amount: '5.00', message: expect.not.stringContaining('did not give') });
      expect([refunds, await told()]).toEqual([[], 1]);
      // Paid by hand and ticked off: nothing more is said of it.
      w.clock.now += 3_600_000;
      expect(await paymentAttemptsRepo(w.meta).check(paid, mara.id, 'paid by transfer', w.clock.now)).toBe(true);
      w.clock.now += 3_600_000;
      await runMembershipsDaily(withRefund(), w.connectionId);
      expect([refunds, await told()]).toEqual([[], 1]);
    });

    it('ended by staff, or cancelled before it begins, is closed, and its fee given back', async () => {
      await open({ pause_fee: '5.00' });
      refunds.length = 0;
      const one = await joined();
      await pause(one.id);
      expect(await pauseFeePaid(withRefund(), await w.attempt('pauses', String(w.rows.get('pauses')![0]!['id']), '5.00'))).toBe('booked');
      expect(await resumeMembership(w.deps(), w.mapping, await w.get(one.id), plan())).toEqual({ ok: true });
      expect(rows()[0]![2]).toBe('dropped');
      await pause(one.id);
      expect(await pauseFeePaid(withRefund(), await w.attempt('pauses', String(w.rows.get('pauses')![1]!['id']), '5.00'))).toBe('booked');
      const booked = await w.get(one.id);
      expect(await cancelAtEnd(w.deps(), w.mapping, booked, booked.paidThrough)).toEqual({ ok: true });
      const { runMembershipsDaily } = await import('../src/memberships/daily.js');
      await runMembershipsDaily(withRefund(), w.connectionId);
      expect(rows()[1]![2]).toBe('dropped');
      expect(refunds).toEqual(['5.00']);
    });
  });
}

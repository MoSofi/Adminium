// SPDX-License-Identifier: MIT
/**
 * WHAT AN END OWES, WHATEVER COMES BETWEEN, on every meta store and through
 * the real refund: a dispute the bank has to decide first, a server stopped
 * halfway, a member and staff who end the same membership at once, a request
 * decided after the end. The money goes back once, or somebody is told; nobody
 * is sent to pay what the bank may pay too; and what is said is what was sent.
 *
 * 30.00 was paid on the 10th, by a member who asked to start at once. Withdrawn
 * from two days later, 28.06 is owed.
 */
import { notificationsRepo, paymentAttemptsRepo, refundsRepo, rolesRepo, usersRepo, type PaymentAttempt } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import { seedBuiltinEmailTemplates } from '../src/email/builtins.js';
import { configureEmailRuntime, resetEmailRuntime } from '../src/email/send.js';
import { cancelAtEnd, withdraw } from '../src/memberships/actions.js';
import { everPaid, giveBackAtEnd, givePauseFeeBack, registerPauseFeeJob, withdrawnChargePaid } from '../src/memberships/give-back.js';
import { bankDecides, disputeMoved, serviceSaid } from '../src/payments/owed.js';
import { runMembershipsDaily } from '../src/memberships/daily.js';
import { linkPeriodPaid } from '../src/memberships/link.js';
import { periodMoneyMoved } from '../src/memberships/money.js';
import { settleMembership } from '../src/memberships/settle.js';
import { startMembership } from '../src/memberships/signup.js';
import { cancelNow, deskPaid, runningPeriod } from '../src/memberships/staff.js';
import { DAY_MS } from '../src/memberships/states.js';
import { giveAutoRefund, membershipRefund, registerAutoRefundHandler } from '../src/payments/refund-moves.js';
import { heardRefundFailed, registerWithdrawalHandlers } from '../src/payments/withdrawals.js';
import { decideRequest, recordLetter } from '../src/memberships/requests.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { attemptFlag } from '../src/routes/payments/activity.js';
import { disputeEvent, owedLeft, refundEvent, requestRefund, settleRefund, SUM_CHANGED, type StillToGive } from '../src/payments/refunds.js';
import { runPaymentWatch } from '../src/payments/watch.js';
import { META_ENGINES } from './meta-dialects.js';
import { makeWorld, type World } from './memberships-world.helpers.js';
import { TEST_SECRET } from './helpers.js';
import { mailOf, mailReady } from './person-fixture.js';

const T0 = Date.UTC(2027, 0, 10, 9);
const HOUR = 3_600_000;

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`what an end owes [${engine.name}]`, () => {
    let w: World;
    let owner: string;
    /** What the payment service was asked, and what it answers next: `false` refuses, a status, or done. */
    let sent: string[];
    let answers: (false | string)[];
    let states: Map<string, string>;
    let count = 0;
    /** Refunds made in the service's own dashboard. */
    const abroad = new Map<string, { amount: string; paymentRef: string }>();

    const service = {
      refund: async (input: { amount: string; currency: string }) => {
        sent.push(input.amount);
        const answer = answers.shift() ?? 'succeeded';
        if (answer === false) return { ok: false, code: 'REFUND_REFUSED', message: 'no', providerMessage: 'Not possible for this payment.', retryable: false };
        const ref = `re_${w.connectionId}_${String((count += 1))}`;
        states.set(ref, answer);
        return { ref, status: answer, failureMessage: null, amount: input.amount, currency: input.currency, paymentRef: 'x', createdAt: null };
      },
      refundStatus: async (ref: string) => ({ ref, status: states.get(ref), failureMessage: null, amount: abroad.get(ref)?.amount ?? '0', currency: 'EUR', paymentRef: abroad.get(ref)?.paymentRef ?? 'x', createdAt: null }),
    };
    /** What was queued as money moved. */
    let queued: { kind: string; payload: Record<string, unknown> }[];
    const refunds = () => ({ meta: w.meta, sources: w.deps().sources, now: () => w.clock.now, notices: { meta: w.meta, now: () => w.clock.now }, providerFor: async () => ({ ok: true, provider: service }), subscriptionFor: async () => ({ ok: true, provider: service }), onMoneyMoved: async (attempt: PaymentAttempt, failing?: unknown) => { if (failing !== undefined) return heardRefundFailed(attempt, failing as never); const enqueue = async (job: unknown) => void queued.push(job as never); await periodMoneyMoved({ meta: w.meta, enqueue }, attempt); await disputeMoved({ meta: w.meta, notices: { meta: w.meta, now: () => w.clock.now }, now: () => w.clock.now, enqueue }, attempt.id); } }) as never;
    const money = () => ({ ...w.deps(), refund: async (attemptId: string, amount: string, key: string, still?: StillToGive) => membershipRefund(refunds(), { attemptId, amount, key, note: 'w', requestedBy: null, byMember: true, still }) });
    const settle = (id: string) => settleMembership({ ...w.deps(), withdrawnCharge: (attemptId: string) => withdrawnChargePaid(money(), attemptId) }, id);

    const open = async (fresh = false) => {
      w = await makeWorld(engine, { at: T0, fresh });
      sent = [];
      answers = [];
      queued = [];
      states = new Map();
      const person = await usersRepo(w.meta).create({ email: `sum-${w.connectionId.toLowerCase()}@adminium.test`, name: 'Mara', status: 'active' });
      await rolesRepo(w.meta).assignToUser(person.id, (await rolesRepo(w.meta).findBySlug('super-admin'))!.id);
      owner = person.id;
    };
    afterEach(async () => {
      await w.close();
    });
    /** Joined, paid, and the charge on record. */
    const joined = async () => {
      const member = await w.joined({ legal: { version: '1', acceptedAt: T0, earlyStart: true } });
      const id = (await w.repo().periodsOf(member.id)).find((one) => one.attemptId !== null)!.attemptId!;
      await onRecord(id);
      return { member: member.id, id };
    };
    const onRecord = (id: string) => w.meta.db.updateTable('adminium_payment_attempts').set({ state: 'recorded', recordedAt: w.clock.now }).where('id', '=', id).execute();
    const charge = async (id: string) => (await paymentAttemptsRepo(w.meta).byId(id))!;
    /** The sum of the "Refund owed" mark, null for none. */
    const mark = async (id: string) => (await charge(id)).problem?.amount ?? null;
    const staff = async (attemptId: string, amount: string) => {
      const made = await requestRefund(refunds(), { attemptId, amount, reason: 'requested_by_customer', note: null, key: `staff-${attemptId}-${String((count += 1))}`.padEnd(20, 'x'), requestedBy: owner });
      if (!made.ok) throw new Error(made.refusal.code);
      return made.refund;
    };
    const leave = async (member: string) => expect(await withdraw(money(), w.mapping, await w.get(member))).toMatchObject({ ok: true });
    const fails = async (refundId: string) => {
      const row = (await refundsRepo(w.meta).byId(refundId))!;
      states.set(row.providerRefundId!, 'failed');
      await settleRefund(refunds(), refundId);
    };
    const told = async () => (await notificationsRepo(w.meta).listForUser(owner, { limit: 20 })).filter((one) => one.kind === 'payments.needs-look').map((one) => JSON.stringify(one));
    const later = (ms: number) => void (w.clock.now += ms);

    const bodies = async () => (await notificationsRepo(w.meta).listForUser(owner, { limit: 50 })).map((one) => `${one.title}: ${one.body}`);
    const real = (id: string) => w.meta.db.updateTable('adminium_payment_attempts').set({ provider: 'stripe', mode: 'live' }).where('id', '=', id).execute();
    const dispute = async (id: string, status: 'open' | 'won' | 'lost', amount = '30.00') =>
      disputeEvent(refunds(), await charge(id), { type: status === 'open' ? 'charge.dispute.created' : 'charge.dispute.closed', occurredAt: w.clock.now, dispute: { status, amount, currency: 'EUR' } });
    const crypto = dsnCryptoFromSecret(TEST_SECRET);
    /** The failure jobs queued so far, each run once, as the worker runs them. */
    const done = new Set<string>();
    const looks = async () => {
      const handlers: Record<string, (payload: unknown, ctx: unknown) => Promise<unknown>> = {};
      registerWithdrawalHandlers({ registerJobHandler: (kind: string, _schema: unknown, run: never) => void (handlers[kind] = run) } as never, { ...(refunds() as object), viewFor: async () => null, withdrawnCharge: (one: string) => withdrawnChargePaid(money(), one) } as never);
      const out: unknown[] = [];
      for (const one of await w.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', 'payments.withdraw-refund-failed').execute()) {
        if (done.has(one.id)) continue;
        done.add(one.id);
        out.push(await handlers['payments.withdraw-refund-failed']!(typeof one.payload === 'string' ? JSON.parse(one.payload) : one.payload, { attempt: 1, maxAttempts: 20 }).catch((error: unknown) => String(error)));
      }
      return out;
    };
    const hourly = (over: object = {}) => runMembershipsDaily({ ...w.deps(), ...over, refund: money().refund, giveBack: money().refund, withdrawnCharge: (attemptId: string) => withdrawnChargePaid(money(), attemptId) } as never, w.connectionId);
    /** Everything the engine does by itself, for a week. */
    const week = async (member: string, id: string) => {
      for (let n = 0; n < 7; n += 1) {
        later(DAY_MS);
        await hourly();
        await looks();
        await settle(member).catch(() => undefined);
        await withdrawnChargePaid(money(), id);
      }
    };
    const given = async (id: string) => (await refundsRepo(w.meta).forAttempt(id)).filter((one) => one.state !== 'failed' && one.state !== 'cancelled').reduce((sum, one) => sum + Number(one.amount), 0);
    /** The app's database away for the next write of the engine's. */
    const awayOnce = () => {
      const { writes } = w.deps() as unknown as { writes: { update: (input: unknown) => Promise<unknown> } };
      let left = 1;
      return { writes: { ...writes, update: async (input: unknown) => { if (left > 0) { left -= 1; throw new Error('the app database is away'); } return writes.update(input); } } };
    };

    it('staff end during a dispute: whoever is told to pay hears of the dispute', async () => {
      await open(true);
      const { member, id } = await joined();
      await real(id);
      later(DAY_MS);
      await dispute(id, 'open');
      later(HOUR);
      const answer = await cancelNow(money(), w.mapping, await w.get(member), '12.00');
      const all = await bodies();
      const owed = all.filter((one) => one.startsWith('A refund is owed'));
      later(20 * DAY_MS);
      await dispute(id, 'lost', '30.00');
      await hourly();
      expect(answer).toEqual({ ok: true, refunded: false, bank: '12.00' });
      expect(owed).toHaveLength(1);
      expect(owed[0]).toContain('do not pay it another way');
      // All of it came back from the bank: nothing is owed, asked or said any more.
      expect([sent, await mark(id), (await bodies()).filter((one) => one.startsWith('A refund is owed')).length]).toEqual([[], null, 1]);
    });

    it('staff end during a dispute lost, then won after all: the refund staff gave is owed again', async () => {
      await open(true);
      const { member, id } = await joined();
      await real(id);
      later(DAY_MS);
      await dispute(id, 'open');
      later(HOUR);
      await cancelNow(money(), w.mapping, await w.get(member), '12.00');
      expect(await mark(id)).toBe('12.00');
      later(5 * DAY_MS);
      await dispute(id, 'lost', '30.00');
      expect(await mark(id)).toBeNull();
      later(20 * DAY_MS);
      await dispute(id, 'won');
      await week(member, id);
      expect([sent, await given(id), await mark(id)]).toEqual([['12.00'], 12, null]);
    });

    it('a mark paid off by a refund at the service that fails later is told again', async () => {
      await open(true);
      const { member, id } = await joined();
      await real(id);
      const paid = (await charge(id)).paymentRef!;
      later(2 * DAY_MS);
      answers = [false];
      await leave(member);
      expect([await mark(id), (await told()).length]).toEqual(['28.06', 1]);
      later(DAY_MS);
      const ref = `re_dash_${w.connectionId}`;
      abroad.set(ref, { amount: '28.06', paymentRef: paid });
      states.set(ref, 'succeeded');
      await refundEvent(refunds(), { provider: 'stripe', mode: 'live', refundRef: ref });
      expect(await mark(id)).toBeNull();
      const before = (await bodies()).length;
      later(10 * DAY_MS);
      states.set(ref, 'failed');
      await refundEvent(refunds(), { provider: 'stripe', mode: 'live', refundRef: ref });
      await looks();
      for (let n = 0; n < 5; n += 1) {
        later(5 * 60_000);
        await runPaymentWatch({ meta: w.meta, sources: w.deps().sources, serviceKeys: async () => [], now: () => w.clock.now } as never);
      }
      await week(member, id);
      expect(await mark(id)).toBe('28.06');
      expect((await bodies()).length).toBe(before + 1);
    });

    it('a withdrawal marked, the dispute lost then won: owed again, and told', async () => {
      await open(true);
      const { member, id } = await joined();
      await real(id);
      later(2 * DAY_MS);
      answers = [false];
      await leave(member);
      later(DAY_MS);
      await dispute(id, 'open');
      later(DAY_MS);
      await dispute(id, 'lost', '30.00');
      expect(await mark(id)).toBeNull();
      const before = (await bodies()).length;
      later(20 * DAY_MS);
      await dispute(id, 'won');
      await week(member, id);
      expect(await mark(id)).toBe('28.06');
      expect((await bodies()).length).toBeGreaterThan(before);
    });

    it('"checked" on a dispute is no look at the refund owed underneath', async () => {
      await open(true);
      const { member, id } = await joined();
      await real(id);
      later(2 * DAY_MS);
      answers = [false];
      await leave(member);
      later(DAY_MS);
      await dispute(id, 'open');
      later(HOUR);
      // What Activity shows now, and what the person marks as checked.
      expect(attemptFlag(await charge(id), w.clock.now)).toMatchObject({ code: 'disputed' });
      expect(await paymentAttemptsRepo(w.meta).check(id, owner, 'answered in Stripe', w.clock.now)).toBe(true);
      later(20 * DAY_MS);
      await dispute(id, 'won');
      await week(member, id);
      const now = await charge(id);
      const look = (await paymentAttemptsRepo(w.meta).needingLook({ limit: 50 })).length;
      expect([look, await owedLeft(w.meta, now)]).toEqual([1, '28.06']);
    });

    it('a pay-link withdrawal cut short after the end is given back all the same', async () => {
      await open(true);
      w.planRow({ period: 'week' });
      const started = await startMembership(w.deps(), w.request({ way: 'link', plan: w.plan({ interval: 'week' }), legal: { version: '1', acceptedAt: T0, earlyStart: true } }));
      if (!started.ok) throw new Error('not started');
      const member = started.membershipId;
      const [due] = await w.repo().periodsOf(member);
      const id = await w.attempt('membership_periods', due!.periodKey!, '30.00');
      await w.meta.db.updateTable('adminium_payment_attempts').set({ takenAmount: '30.00', takenCurrency: 'EUR', paymentRef: `pay_link_${id}` }).where('id', '=', id).execute();
      await onRecord(id);
      expect(await linkPeriodPaid(w.deps(), id)).toBe('moved');
      later(2 * DAY_MS);
      await hourly();
      expect((await w.repo().periodsOf(member)).map((one) => one.state).sort()).toEqual(['due', 'paid']);
      later(DAY_MS);
      const first = await withdraw({ ...money(), ...awayOnce() } as never, w.mapping, await w.get(member)).catch((error: unknown) => String(error));
      const again = await withdraw(money(), w.mapping, await w.get(member));
      await week(member, 'none');
      expect(first).toContain('the app database is away');
      expect(again).toMatchObject({ ok: true, refund: '17.14', pending: false });
      expect([sent, await mark(id)]).toEqual([['17.14'], null]);
    });

    it('a granted refund survives a run cut short after the end', async () => {
      await open(true);
      const { member, id } = await joined();
      later(DAY_MS);
      const deciding = { ...money(), crypto };
      expect(await recordLetter(deciding, w.mapping, await w.get(member), { receivedAt: w.clock.now, kind: 'extraordinary', reason: 'A long illness.', endsOn: '2027-01-20', locale: 'en_US' })).toMatchObject({ ok: true, request: true });
      const [asked] = await w.repo().cancelRequestsOf(w.table(), { open: true });
      expect(await decideRequest(deciding, asked!, { accept: true, end: 'asked', refund: '12.00' }, owner)).toMatchObject({ ok: true });
      w.clock.now = Date.UTC(2027, 0, 21, 9);
      await hourly(awayOnce());
      later(HOUR);
      await hourly();
      await week(member, id);
      const [request] = await w.repo().cancelRequestsFor(member);
      expect(sent).toEqual(['12.00']);
      expect(request).toMatchObject({ state: 'accepted', refund: '12.00', doneAt: expect.any(Number) });
    });

    it('staff ending with a refund, cut short after the end: asked again, or marked', async () => {
      await open(true);
      const { member, id } = await joined();
      later(DAY_MS);
      const first = await cancelNow({ ...money(), ...awayOnce() } as never, w.mapping, await w.get(member), '12.00').catch((error: unknown) => String(error));
      const again = await cancelNow(money(), w.mapping, await w.get(member), '12.00');
      await week(member, id);
      expect(first).toContain('the app database is away');
      expect(again).toMatchObject({ ok: false, code: 'NOT_NOW' });
      expect([sent, await mark(id)]).toEqual([['12.00'], null]);
    });

    /** `meanwhile` runs while the payment service is being told of the end. */
    const during = (meanwhile: () => Promise<unknown>) => {
      let first = true;
      const { subscriptionFor } = w.deps();
      return {
        subscriptionFor: async (key: string, mode: never) => {
          const found = await subscriptionFor(key, mode);
          if (!found.ok) return found;
          return { ...found, provider: { ...found.provider, cancel: async (ref: string, how: never) => { if (first) { first = false; await meanwhile(); } return found.provider.cancel(ref, how); } } };
        },
      };
    };

    it('a member withdraws while staff end it with a refund: given back once', async () => {
      await open(true);
      const { member, id } = await joined();
      later(10 * DAY_MS);
      const seen = await w.get(member);
      const answer = await cancelNow({ ...money(), ...during(() => leave(member)) } as never, w.mapping, seen, '20.32');
      expect(answer).toEqual({ ok: true, withdrew: true, refunded: true, amount: '20.32' });
      expect([sent, await given(id), (await w.get(member)).withdrawal]).toEqual([['20.32'], 20.32, 'contract']);
    });

    it('staff end it without a refund while the member withdraws: the withdrawal still counts', async () => {
      await open(true);
      const { member, id } = await joined();
      later(2 * DAY_MS);
      const seen = await w.get(member);
      const answer = await withdraw({ ...money(), ...during(async () => cancelNow(money(), w.mapping, seen, null)) } as never, w.mapping, seen);
      await week(member, id);
      expect(answer).toMatchObject({ ok: true });
      expect(sent).toEqual(['28.06']);
    });

    it('a withdrawal waiting for a dispute is known to somebody before its 14 days are over', async () => {
      await open(true);
      configureEmailRuntime({ secret: TEST_SECRET });
      await seedBuiltinEmailTemplates(w.meta);
      await mailReady(w.meta);
      await w.set({ ukRules: 'on' });
      const { member, id } = await joined();
      await real(id);
      later(DAY_MS);
      await dispute(id, 'open');
      const before = await bodies();
      later(DAY_MS);
      await leave(member);
      for (let day = 0; day < 15; day += 1) {
        later(DAY_MS);
        await hourly();
        await runPaymentWatch({ meta: w.meta, sources: w.deps().sources, serviceKeys: async () => [], now: () => w.clock.now } as never);
      }
      const news = (await bodies()).filter((one) => !before.includes(one));
      const mails = (await mailOf(w.meta)).map((one) => `${one.template}: ${one.text}`);
      resetEmailRuntime();
      // 28.06 is due by law, and neither staff nor the member read a word of it.
      expect([...news, ...mails].filter((one) => /28\.06|withdr|refund/i.test(one))).not.toEqual([]);
    });

    it('a disputed payment that was recorded is never told as "not recorded"', async () => {
      await open(true);
      const { id } = await joined();
      await real(id);
      later(DAY_MS);
      await dispute(id, 'open');
      later(5 * 60_000);
      await runPaymentWatch({ meta: w.meta, sources: w.deps().sources, serviceKeys: async () => [], now: () => w.clock.now } as never);
      expect((await charge(id)).state).toBe('recorded');
      expect((await bodies()).filter((one) => one.includes('not recorded'))).toEqual([]);
    });

    /** Accepts a serious reason with 12.00, after `before`; the decision mail and what was sent. */
    const decidedAfter = async (before: (member: string, id: string) => Promise<unknown>) => {
      await open(true);
      configureEmailRuntime({ secret: TEST_SECRET });
      await seedBuiltinEmailTemplates(w.meta);
      await mailReady(w.meta);
      const { member, id } = await joined();
      later(DAY_MS);
      const deciding = { ...money(), crypto };
      await recordLetter(deciding, w.mapping, await w.get(member), { receivedAt: w.clock.now, kind: 'extraordinary', reason: 'A long illness.', endsOn: null, locale: 'en_US' });
      const [asked] = await w.repo().cancelRequestsOf(w.table(), { open: true });
      await before(member, id);
      sent = [];
      // What the list offers the owner to give back (`requestViewOf`): the running period, whatever became of the membership.
      const offered = await runningPeriod({ meta: w.meta }, await w.get(member), w.clock.now);
      const answer = await decideRequest(deciding, asked!, { accept: true, end: 'now', refund: '12.00' }, owner);
      await week(member, id);
      const text = (await mailOf(w.meta)).find((one) => one.template === 'membership-cancel-decision')!.text;
      resetEmailRuntime();
      const out = { offered: offered !== null, refunded: answer.ok ? answer.refunded : answer, sent, mark: await mark(id), text };
      return out;
    };

    it('a serious reason accepted after the membership ended: the refund the owner gave is made, or the member is not told so', async () => {
      const out = await decidedAfter(async (member) => cancelNow(money(), w.mapping, await w.get(member), null));
      expect(out.offered).toBe(true);
      expect(out.text.includes('We refund €12.00')).toBe(out.sent.includes('12.00'));
    });

    it('the decision mail names the sum that goes back, not the one asked for', async () => {
      const out = await decidedAfter(async (_member, id) => staff(id, '25.00'));
      expect(out.sent).toEqual(['5.00']);
      expect(out.text).toContain('We refund €5.00');
    });

    it('a cancelled order or a purchase withdrawn from, during a dispute: nobody is sent to pay it as well', async () => {
      const wrong: string[] = [];
      for (const kind of ['cancelled', 'withdrawn', 'pause fee'] as const) {
        await open(true);
        const { id } = await joined();
        await real(id);
        later(DAY_MS);
        await dispute(id, 'open');
        later(HOUR);
        if (kind === 'cancelled') await giveAutoRefund(refunds(), id);
        else if (kind === 'pause fee') await givePauseFeeBack({ ...money(), notices: undefined } as never, { connectionId: w.connectionId, appKey: 'studio', mode: 'live' }, { id: 'pause-1', fee: '5.00', currency: 'EUR' }, id);
        else {
          const handlers: Record<string, (payload: unknown, ctx: unknown) => Promise<unknown>> = {};
          registerWithdrawalHandlers({ registerJobHandler: (name: string, _schema: unknown, run: never) => void (handlers[name] = run) } as never, { ...(refunds() as object) } as never);
          await handlers['payments.withdraw-refund']!({ attemptId: id, amount: '30.00', key: `withdraw:${id}` }, { attempt: 1, maxAttempts: 20 });
        }
        const owed = (await bodies()).filter((one) => one.startsWith('A refund is owed'));
        later(10 * DAY_MS);
        await dispute(id, 'lost', '30.00');
        expect(await mark(id)).toBeNull();
        if (owed.some((one) => !/disput/i.test(one))) wrong.push(kind);
        if (kind !== 'pause fee') await w.close();
      }
      expect(wrong).toEqual([]);
    });

    it('a mark raised while nobody could be told is told later, with its new sum', async () => {
      await open(true);
      const { member, id } = await joined();
      await real(id);
      later(DAY_MS);
      answers = ['pending', false];
      const goodwill = await staff(id, '10.00');
      later(DAY_MS);
      await leave(member);
      expect([await mark(id), (await told()).length]).toEqual(['20.00', 1]);
      later(DAY_MS);
      const is = (status: 'active' | 'suspended') => w.meta.db.updateTable('adminium_users').set({ status }).where('id', '=', owner).execute();
      // As a server that stops between the mark and the telling.
      await is('suspended');
      await fails(goodwill.id);
      await looks();
      await settle(member);
      expect(await mark(id)).toBe('28.06');
      await is('active');
      for (let n = 0; n < 5; n += 1) {
        later(5 * 60_000);
        await runPaymentWatch({ meta: w.meta, sources: w.deps().sources, serviceKeys: async () => [], now: () => w.clock.now } as never);
      }
      await week(member, id);
      expect((await bodies()).some((one) => one.includes('28.06'))).toBe(true);
    });

    const watch = () => runPaymentWatch({ meta: w.meta, sources: w.deps().sources, serviceKeys: async () => [], now: () => w.clock.now, enqueue: async (job: never) => void queued.push(job) } as never);
    /** Each job that waited for a dispute, run once as the worker runs it. */
    const waited = async () => {
      const handlers: Record<string, (payload: unknown, ctx: unknown) => Promise<unknown>> = {};
      const registry = { registerJobHandler: (kind: string, _schema: unknown, run: never) => void (handlers[kind] = run) } as never;
      registerWithdrawalHandlers(registry, refunds());
      registerAutoRefundHandler(registry, refunds());
      registerPauseFeeJob(registry, money());
      const out: unknown[] = [];
      for (const one of queued.splice(0).filter((job) => job.kind in handlers)) out.push(await handlers[one.kind]!(one.payload, { attempt: 1, maxAttempts: 20 }));
      return out;
    };
    const owedNotes = async () => (await bodies()).filter((one) => one.startsWith('A refund is owed'));

    it.each(['cancelled', 'withdrawn', 'pause fee'] as const)('%s during a dispute: sent by itself once it is won, also when nobody heard of that', async (kind) => {
      for (const heard of [true, false]) {
        await open(true);
        const { id } = await joined();
        await real(id);
        later(DAY_MS);
        await dispute(id, 'open');
        later(HOUR);
        const sum = kind === 'pause fee' ? '5.00' : '30.00';
        const twice = async () => {
          if (kind === 'cancelled') return giveAutoRefund(refunds(), id);
          if (kind === 'pause fee') return givePauseFeeBack(money(), { connectionId: w.connectionId, appKey: 'studio', mode: 'live' }, { id: 'pause-1', fee: '5.00', currency: 'EUR' }, id);
          queued = [{ kind: 'payments.withdraw-refund', payload: { attemptId: id, amount: '30.00', key: `withdraw:${id}` } }];
          return waited();
        };
        await twice();
        await twice();
        await watch();
        expect((await charge(id)).problem).toMatchObject({ code: 'REFUND_OWED', amount: sum, waits: true });
        expect([sent, (await charge(id)).owedWaits.length, (await owedNotes()).length]).toEqual([[], 1, 1]);
        later(20 * DAY_MS);
        await dispute(id, 'won');
        if (!heard) {
          queued = [];
          await watch();
        }
        await waited();
        expect([sent, await mark(id), (await charge(id)).owedWaits, (await owedNotes()).length]).toEqual([[sum], null, [], 1]);
        // Never a second time.
        await watch();
        await waited();
        expect(sent).toEqual([sum]);
        await w.close();
      }
      await open();
    });

    it.each(['cancelled', 'withdrawn', 'pause fee'] as const)('%s during a dispute lost, then won after all: sent once it is won', async (kind) => {
      await open(true);
      const { id } = await joined();
      await real(id);
      later(DAY_MS);
      await dispute(id, 'open');
      if (kind === 'cancelled') await giveAutoRefund(refunds(), id);
      else if (kind === 'pause fee') await givePauseFeeBack(money(), { connectionId: w.connectionId, appKey: 'studio', mode: 'live' }, { id: 'pause-1', fee: '5.00', currency: 'EUR' }, id);
      else {
        queued = [{ kind: 'payments.withdraw-refund', payload: { attemptId: id, amount: '30.00', key: `withdraw:${id}` } }];
        await waited();
      }
      later(5 * DAY_MS);
      await dispute(id, 'lost', '30.00');
      await waited();
      await watch();
      expect([sent, await mark(id)]).toEqual([[], null]);
      later(20 * DAY_MS);
      await dispute(id, 'won');
      await waited();
      await watch();
      await waited();
      expect([sent, await mark(id)]).toEqual([[kind === 'pause fee' ? '5.00' : '30.00'], null]);
    });

    it('a refund the service refused, disputed afterwards: nobody pays it another way meanwhile, and they are told again once it is won', async () => {
      await open(true);
      const { member, id } = await joined();
      await real(id);
      later(2 * DAY_MS);
      answers = [false];
      await leave(member);
      later(DAY_MS);
      await dispute(id, 'open');
      for (let n = 0; n < 3; n += 1) await watch();
      const during = await owedNotes();
      expect(during).toHaveLength(2);
      expect(during.filter((one) => one.includes('Do not pay it another way while the dispute is open'))).toHaveLength(1);
      expect(attemptFlag(await charge(id), w.clock.now)).toMatchObject({ code: 'disputed', owed: '28.06' });
      later(DAY_MS);
      await dispute(id, 'won');
      for (let n = 0; n < 3; n += 1) await watch();
      expect([sent.length, await mark(id), (await owedNotes()).length]).toEqual([1, '28.06', 3]);
    });

    it('money a person marked as paid, and the bank gives as well: the managers hear that both were paid, and nothing is owed again', async () => {
      await open(true);
      const { member, id } = await joined();
      await real(id);
      later(2 * DAY_MS);
      answers = [false];
      await leave(member);
      await paymentAttemptsRepo(w.meta).check(id, owner, 'paid by transfer', w.clock.now);
      later(DAY_MS);
      await dispute(id, 'open');
      later(DAY_MS);
      await dispute(id, 'lost', '30.00');
      const twice = async () => (await bodies()).filter((one) => one.startsWith('A refund may have been paid twice'));
      expect(await twice()).toHaveLength(1);
      expect((await twice())[0]).toMatch(/€28\.06.*€30\.00/);
      later(20 * DAY_MS);
      await dispute(id, 'won');
      await week(member, id);
      await watch();
      expect([sent.length, (await twice()).length, (await owedNotes()).length]).toEqual([1, 1, 1]);
      expect((await charge(id)).check).toMatchObject({ note: 'paid by transfer' });
    });

    it('a test payment that waits for a dispute says no money is owed', async () => {
      await open(true);
      const { id } = await joined();
      await real(id);
      await w.meta.db.updateTable('adminium_payment_attempts').set({ mode: 'test' }).where('id', '=', id).execute();
      later(DAY_MS);
      await dispute(id, 'open');
      await giveAutoRefund(refunds(), id);
      expect((await bodies()).filter((one) => one.includes('waits for a dispute') && one.includes('no money is owed'))).toHaveLength(1);
      expect(await owedNotes()).toEqual([]);
    });

    it('staff’s sum is taken back when the service does not end it, and a stale one is no refund of a later end', async () => {
      await open(true);
      const { member, id } = await joined();
      later(DAY_MS);
      const kept = async () => (await w.repo().periodsOf(member)).map((one) => one.endRefund).filter((one) => one !== null);
      const { subscriptionFor } = w.deps();
      const deaf = { subscriptionFor: async (key: string, mode: never) => ({ ...(await subscriptionFor(key, mode)), provider: { cancel: async () => { expect(await kept()).toEqual(['12.00']); return { ok: false, code: 'PROVIDER_UNREACHABLE', message: 'away', retryable: true }; } } }) };
      expect(await cancelNow({ ...money(), ...deaf } as never, w.mapping, await w.get(member), '12.00')).toMatchObject({ ok: false });
      expect(await kept()).toEqual([]);
      // Written, and the server stopped before the service was told: the hourly run takes it back, and it goes on.
      const [period] = (await w.repo().periodsOf(member)).filter((one) => one.attemptId === id);
      await w.repo().setEndRefund(period!.id, '12.00', w.clock.now);
      later(30 * 60_000);
      await hourly();
      expect(await kept()).toEqual(['12.00']);
      later(2 * HOUR);
      await hourly();
      expect([await kept(), (await w.get(member)).status]).toEqual([[], 'active']);
      expect(await cancelNow(money(), w.mapping, await w.get(member), null)).toEqual({ ok: true });
      await week(member, id);
      expect(sent).toEqual([]);
    });

    it('a sum left by an end that never came is no refund of the end that did, an hour later or at once', async () => {
      await open(true);
      const { member, id } = await joined();
      later(DAY_MS);
      const [period] = (await w.repo().periodsOf(member)).filter((one) => one.attemptId === id);
      await w.repo().setEndRefund(period!.id, '12.00', w.clock.now);
      expect(await cancelNow(money(), w.mapping, await w.get(member), null)).toEqual({ ok: true });
      await week(member, id);
      expect([sent, await mark(id)]).toEqual([[], null]);
    });

    it.each(['the member withdrew', 'staff gave a sum'] as const)('%s, and the server stopped right after the end: the hourly run gives it back, once', async (who) => {
      await open(true);
      const { member, id } = await joined();
      later(2 * DAY_MS);
      const [period] = (await w.repo().periodsOf(member)).filter((one) => one.attemptId === id);
      if (who === 'staff gave a sum') await w.repo().setEndRefund(period!.id, '12.00', w.clock.now);
      const now = await w.get(member);
      await w.repo().move(member, now.version, { status: 'ended', ...(who === 'staff gave a sum' ? {} : { withdrawal: 'contract' as const }) }, w.clock.now);
      later(HOUR);
      await hourly();
      expect(sent).toEqual([who === 'staff gave a sum' ? '12.00' : '28.06']);
      await week(member, id);
      expect([sent.length, await mark(id)]).toEqual([1, null]);
    });

    it('a refund accepted for a later day is given on that day, also where staff ended the membership before it', async () => {
      await open(true);
      const { member, id } = await joined();
      later(DAY_MS);
      const deciding = { ...money(), crypto };
      await recordLetter(deciding, w.mapping, await w.get(member), { receivedAt: w.clock.now, kind: 'extraordinary', reason: 'A long illness.', endsOn: '2027-01-20', locale: 'en_US' });
      const [asked] = await w.repo().cancelRequestsOf(w.table(), { open: true });
      await decideRequest(deciding, asked!, { accept: true, end: 'asked', refund: '12.00' }, owner);
      later(DAY_MS);
      expect(await cancelNow(money(), w.mapping, await w.get(member), null)).toEqual({ ok: true });
      expect(sent).toEqual([]);
      w.clock.now = Date.UTC(2027, 0, 21, 9);
      await hourly();
      await week(member, id);
      expect([sent, await mark(id)]).toEqual([['12.00'], null]);
    });

    it('staff’s refund that comes after the member’s withdrawal is on record gives nothing', async () => {
      await open(true);
      const { member, id } = await joined();
      later(DAY_MS);
      const [period] = (await w.repo().periodsOf(member)).filter((one) => one.attemptId === id);
      await cancelNow(money(), w.mapping, await w.get(member), null);
      const seen = await w.get(member);
      await w.repo().withdrawEnded(member, 'contract', w.clock.now);
      expect(await giveBackAtEnd(money(), seen, period!, await charge(id), '12.00')).toMatchObject({ outcome: 'covered', amount: '0' });
      expect([sent, await mark(id)]).toEqual([[], null]);
      // The withdrawal's own sum is what goes back.
      later(HOUR);
      await hourly();
      expect(sent).toEqual(['29.03']);
    });

    it('money a dispute holds back is told once as it is owed, once shortly before it is due, and once when the dispute has been open for long', async () => {
      await open(true);
      const { member, id } = await joined();
      await real(id);
      later(DAY_MS);
      await dispute(id, 'open');
      await leave(member);
      const heard: [number, string][] = [];
      let before = (await bodies()).length;
      expect(before).toBeGreaterThan(0);
      for (let day = 1; day <= 125; day += 1) {
        later(DAY_MS);
        await watch();
        const now = await notificationsRepo(w.meta).listForUser(owner, { limit: 50 });
        for (const one of now.slice(0, now.length - before)) heard.push([day, String(one.title)]);
        before = now.length;
      }
      expect(heard).toEqual([[11, 'A refund is due soon'], [120, 'A dispute is still open']]);
      expect((await bodies()).filter((one) => /pay it another way/.test(one)).every((one) => one.includes('Do not pay it another way') || one.includes('do not pay it another way'))).toBe(true);
      expect(sent).toEqual([]);
    });

    it('a dispute settled by a refund and then lost holds nothing back any more', async () => {
      await open(true);
      const { id } = await joined();
      later(DAY_MS);
      await dispute(id, 'open', '15.00');
      later(HOUR);
      const ref = `re_settles_${w.connectionId}`;
      abroad.set(ref, { amount: '15.00', paymentRef: (await charge(id)).paymentRef! });
      states.set(ref, 'succeeded');
      await refundEvent(refunds(), { provider: (await charge(id)).provider, mode: 'test', refundRef: ref });
      expect(await bankDecides(w.meta, await charge(id), w.clock.now)).toBe(true);
      later(HOUR);
      await dispute(id, 'lost', '15.00');
      expect(await bankDecides(w.meta, await charge(id), w.clock.now)).toBe(false);
      expect(await given(id)).toBe(15);
    });

    it('ended at the service, and the server stopped before it was written here: the hourly run ends it and gives staff’s sum', async () => {
      await open(true);
      const { member, id } = await joined();
      later(DAY_MS);
      const [period] = (await w.repo().periodsOf(member)).filter((one) => one.attemptId === id);
      await w.repo().setEndRefund(period!.id, '12.00', w.clock.now);
      const found = await w.deps().subscriptionFor((await w.get(member)).provider!, 'test' as never);
      if (!found.ok) throw new Error('no service');
      await found.provider.cancel((await w.get(member)).subscriptionRef!, { at: 'now' });
      later(2 * HOUR);
      await hourly();
      expect((await w.get(member)).status).toBe('ended');
      expect([sent, await mark(id)]).toEqual([['12.00'], null]);
    });

    /** The member's withdrawal, some days after the end. */
    const leavesLater = async (member: string, days = 5) => {
      later(days * DAY_MS);
      return withdraw(money(), w.mapping, await w.get(member));
    };
    /** Joined by a weekly pay link, not paid yet. */
    const byLink = async (earlyStart: boolean) => {
      w.planRow({ period: 'week' });
      const started = await startMembership(w.deps(), w.request({ way: 'link', plan: w.plan({ interval: 'week' }), legal: { version: '1', acceptedAt: T0, earlyStart } }));
      if (!started.ok) throw new Error('not started');
      return { member: started.membershipId, due: (await w.repo().periodsOf(started.membershipId))[0]! };
    };
    const linkPayment = async (periodKey: string) => {
      const id = await w.attempt('membership_periods', periodKey, '30.00');
      await w.meta.db.updateTable('adminium_payment_attempts').set({ takenAmount: '30.00', takenCurrency: 'EUR', paymentRef: `pay_link_${id}` }).where('id', '=', id).execute();
      return id;
    };

    it('ended by staff with a refund, and withdrawn from days later: the rest is added, by the day it ended, until the 14 days are over', async () => {
      await open(true);
      const { member, id } = await joined();
      later(2 * DAY_MS);
      expect(await cancelNow(money(), w.mapping, await w.get(member), '12.00')).toEqual({ ok: true, refunded: true, amount: '12.00' });
      const { endedAt } = await w.get(member);
      expect(await leavesLater(member)).toEqual({ ok: true, refund: '16.06', pending: false });
      // It stays ended on its day. Pressed twice, the answer is the same and nothing more is sent.
      expect(await w.get(member)).toMatchObject({ endedAt, withdrawal: 'contract', withdrawnAt: w.clock.now });
      expect(await withdraw(money(), w.mapping, await w.get(member))).toEqual({ ok: true, refund: '16.06', pending: false });
      await week(member, id);
      expect([sent, await given(id), await mark(id)]).toEqual([['12.00', '16.06'], 28.06, null]);
    });

    it('is refused once the 14 days are over, whoever ended it', async () => {
      await open(true);
      const { member } = await joined();
      later(2 * DAY_MS);
      await cancelNow(money(), w.mapping, await w.get(member), null);
      later(12 * DAY_MS + 1);
      expect(await withdraw(money(), w.mapping, await w.get(member))).toMatchObject({ ok: false, code: 'NOT_NOW' });
      expect(sent).toEqual([]);
      // To the last moment it counts.
      w.clock.now -= 1;
      expect(await withdraw(money(), w.mapping, await w.get(member))).toMatchObject({ ok: true, refund: '28.06' });
    });

    it('a refund staff made after the end is a part of it; one from before was for something else', async () => {
      await open(true);
      const { member, id } = await joined();
      later(DAY_MS);
      await staff(id, '1.00');
      later(DAY_MS);
      await cancelNow(money(), w.mapping, await w.get(member), null);
      later(DAY_MS);
      await staff(id, '5.00');
      expect(await leavesLater(member)).toEqual({ ok: true, refund: '23.06', pending: false });
      await week(member, id);
      expect(sent).toEqual(['1.00', '5.00', '23.06']);
    });

    it('refunds staff made after the end that cover it all: nothing more comes', async () => {
      await open(true);
      const { member, id } = await joined();
      later(2 * DAY_MS);
      await cancelNow(money(), w.mapping, await w.get(member), null);
      later(DAY_MS);
      await staff(id, '29.00');
      expect(await leavesLater(member)).toEqual({ ok: true, refund: null, pending: false });
      await week(member, id);
      expect([sent, await mark(id)]).toEqual([['29.00'], null]);
    });

    it('ended with all of it given back: nothing more comes, and that is the answer', async () => {
      await open(true);
      const { member, id } = await joined();
      later(2 * DAY_MS);
      await cancelNow(money(), w.mapping, await w.get(member), '30.00');
      expect(await leavesLater(member)).toEqual({ ok: true, refund: null, pending: false });
      expect(await withdraw(money(), w.mapping, await w.get(member))).toEqual({ ok: true, refund: null, pending: false });
      await week(member, id);
      expect([sent, await mark(id)]).toEqual([['30.00'], null]);
    });

    it('a refund owed from the end is one debt with the withdrawal’s, due 14 days after that', async () => {
      await open(true);
      const { member, id } = await joined();
      await real(id);
      later(2 * DAY_MS);
      answers = [false];
      expect(await cancelNow(money(), w.mapping, await w.get(member), '12.00')).toMatchObject({ refunded: false, owed: { amount: '12.00' } });
      expect(await leavesLater(member)).toEqual({ ok: true, refund: '28.06', pending: false });
      expect((await charge(id)).problem).toMatchObject({ amount: '28.06', due: w.clock.now + 14 * DAY_MS });
      const before = (await told()).length;
      await week(member, id);
      expect([await mark(id), (await told()).length, before]).toEqual(['28.06', 2, 2]);
      expect(sent).toEqual(['12.00']);
    });

    it('what a person paid another way for the end is not owed again', async () => {
      await open(true);
      const { member, id } = await joined();
      later(2 * DAY_MS);
      answers = [false];
      await cancelNow(money(), w.mapping, await w.get(member), '12.00');
      await paymentAttemptsRepo(w.meta).check(id, owner, 'paid by transfer', w.clock.now);
      expect(await leavesLater(member)).toEqual({ ok: true, refund: '16.06', pending: false });
      expect(await charge(id)).toMatchObject({ check: null, problem: { amount: '16.06', settled: '12.00' } });
      await week(member, id);
      expect(await mark(id)).toBe('16.06');
    });

    it('all of it paid another way for the end: nothing more, and nobody is told again', async () => {
      await open(true);
      const { member, id } = await joined();
      later(2 * DAY_MS);
      answers = [false];
      await cancelNow(money(), w.mapping, await w.get(member), '30.00');
      await paymentAttemptsRepo(w.meta).check(id, owner, 'paid by transfer', w.clock.now);
      const before = (await told()).length;
      expect(await leavesLater(member)).toEqual({ ok: true, refund: null, pending: false });
      await week(member, id);
      expect([(await charge(id)).check?.note, await mark(id), (await told()).length]).toEqual(['paid by transfer', '30.00', before]);
    });

    it('never less than what staff were giving back: more than the withdrawal gives, and waiting for the bank', async () => {
      await open(true);
      const { member, id } = await joined();
      await real(id);
      later(2 * DAY_MS);
      await dispute(id, 'open');
      expect(await cancelNow(money(), w.mapping, await w.get(member), '30.00')).toMatchObject({ bank: '30.00' });
      expect(await leavesLater(member)).toEqual({ ok: true, refund: '30.00', pending: false });
      expect((await charge(id)).problem).toMatchObject({ amount: '30.00', waits: true });
      await dispute(id, 'won', '0');
      await week(member, id);
      expect([sent, await mark(id)]).toEqual([['30.00'], null]);
    });

    it('staff’s refund that fails after the withdrawal is owed again', async () => {
      await open(true);
      const { member, id } = await joined();
      later(2 * DAY_MS);
      answers = ['pending', 'pending'];
      await cancelNow(money(), w.mapping, await w.get(member), '12.00');
      expect(await leavesLater(member)).toMatchObject({ refund: '16.06' });
      const first = (await refundsRepo(w.meta).forAttempt(id)).find((one) => one.amount === '12.00')!;
      later(DAY_MS);
      await fails(first.id);
      await week(member, id);
      expect([await given(id), await mark(id)]).toEqual([16.06, '12.00']);
    });

    it('cut short right after the withdrawal, with a refund owed from the end: the hourly run puts it right', async () => {
      await open(true);
      const { member, id } = await joined();
      later(2 * DAY_MS);
      answers = [false];
      await cancelNow(money(), w.mapping, await w.get(member), '12.00');
      later(5 * DAY_MS);
      expect(await w.repo().withdrawEnded(member, 'contract', w.clock.now)).toMatchObject({ withdrawal: 'contract' });
      later(HOUR);
      await hourly();
      expect(await mark(id)).toBe('28.06');
    });

    it('a bank debit that came in after staff ended it, and one still on its way, go back with the withdrawal', async () => {
      await open(true);
      const { member, due } = await byLink(false);
      const id = await linkPayment(due.periodKey!);
      await w.meta.db.updateTable('adminium_payment_attempts').set({ state: 'processing' }).where('id', '=', id).execute();
      later(2 * DAY_MS);
      await cancelNow(money(), w.mapping, await w.get(member), null);
      expect(await everPaid(w.meta, 'membership_periods', await w.get(member))).toBe(true);
      expect(await leavesLater(member, 1)).toEqual({ ok: true, refund: null, pending: true });
      // Confirmed: asked again, or by its own record, the same one refund.
      await onRecord(id);
      expect(await linkPeriodPaid(w.deps(), id)).toBe('not-due');
      expect(await withdraw(money(), w.mapping, await w.get(member))).toEqual({ ok: true, refund: '30.00', pending: false });
      expect(await withdrawnChargePaid(money(), id)).toBe('covered');
      expect(sent).toEqual(['30.00']);
      expect((await w.repo().periodsOf(member))[0]).toMatchObject({ state: 'paid', attemptId: id });
    });

    it('paid at the desk: the managers are told to give it back by hand', async () => {
      await open(true);
      const { member, due } = await byLink(false);
      expect(await deskPaid(w.deps(), w.mapping, await w.get(member), due.id)).toEqual({ ok: true });
      later(2 * DAY_MS);
      await cancelNow(money(), w.mapping, await w.get(member), null);
      expect(await leavesLater(member)).toEqual({ ok: true, refund: '30.00', pending: false });
      expect(await withdraw(money(), w.mapping, await w.get(member))).toMatchObject({ refund: '30.00' });
      expect(await told()).toHaveLength(1);
      expect(sent).toEqual([]);
    });

    it('ended by the member’s own cancel inside the 14 days: withdrawn from all the same', async () => {
      await open(true);
      const { member, due } = await byLink(false);
      const id = await linkPayment(due.periodKey!);
      await onRecord(id);
      expect(await linkPeriodPaid(w.deps(), id)).toBe('moved');
      const one = await w.get(member);
      expect(await cancelAtEnd(w.deps(), w.mapping, one, one.paidThrough)).toEqual({ ok: true });
      later(8 * DAY_MS);
      await hourly();
      expect(await w.get(member)).toMatchObject({ status: 'ended', withdrawal: null });
      expect(await leavesLater(member, 1)).toEqual({ ok: true, refund: '30.00', pending: false });
      expect(sent).toEqual(['30.00']);
    });

    it('nobody turned away withdraws again, and nothing was bought where nothing was paid', async () => {
      await open(true);
      const { member } = await byLink(false);
      later(DAY_MS);
      await cancelNow(money(), w.mapping, await w.get(member), null);
      expect(await everPaid(w.meta, 'membership_periods', await w.get(member))).toBe(false);
      expect(await leavesLater(member, 1)).toEqual({ ok: true, refund: null, pending: false });
      const other = await joined().catch(() => null);
      const gone = other?.member ?? member;
      await w.meta.db.updateTable('adminium_memberships').set({ status: 'ended', endedAt: w.clock.now, withdrawal: 'refused' }).where('id', '=', gone).execute();
      expect(await withdraw(money(), w.mapping, await w.get(gone))).toMatchObject({ ok: false, code: 'NOT_NOW', message: 'The withdrawal period has passed.' });
    });

    it('a serious reason accepted for a later day names the refund of that day, and nothing as sent', async () => {
      await open(true);
      configureEmailRuntime({ secret: TEST_SECRET });
      await seedBuiltinEmailTemplates(w.meta);
      await mailReady(w.meta);
      const { member } = await joined();
      later(DAY_MS);
      const deciding = { ...money(), crypto };
      await recordLetter(deciding, w.mapping, await w.get(member), { receivedAt: w.clock.now, kind: 'extraordinary', reason: 'A long illness.', endsOn: '2027-01-20', locale: 'en_US' });
      const [asked] = await w.repo().cancelRequestsOf(w.table(), { open: true });
      await decideRequest(deciding, asked!, { accept: true, end: 'asked', refund: '12.00' }, owner);
      const { text } = (await mailOf(w.meta)).find((one) => one.template === 'membership-cancel-decision')!;
      resetEmailRuntime();
      expect(text).toContain('On that day we refund €12.00');
      expect(text).not.toContain('We refund €12.00');
      expect(sent).toEqual([]);
    });

    it('a serious reason accepted after the member withdrew adds nothing to what the withdrawal gave', async () => {
      const out = await decidedAfter(async (member) => leave(member));
      expect(out.sent).toEqual([]);
      expect(out.refunded).toBe(true);
      expect(out.text).toContain('€29.03');
      expect(out.text).not.toContain('€12.00');
    });

    it('never names Adminium’s own reason as the payment service’s', async () => {
      const row = { source: 'member' as const, failureMessage: 'Not possible for this payment.' };
      expect(serviceSaid(row)).toBe('Not possible for this payment.');
      expect(serviceSaid({ ...row, failureMessage: SUM_CHANGED })).toBeNull();
      expect(serviceSaid({ ...row, source: 'dispute' })).toBeNull();
    });
  });
}

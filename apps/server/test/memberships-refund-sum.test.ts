// SPDX-License-Identifier: MIT
/**
 * THE SUM A WITHDRAWAL GIVES BACK, beside every other refund of the same
 * charge, on every meta store and through the real refund: staff's earlier
 * refunds don't count against it, the charge gives no more than it holds, two
 * looks at once are one refund, and a payment marked "Refund owed" is never
 * asked for by itself: its sum is kept right, and staff decide.
 *
 * 30.00 was paid on the 10th, by a member who asked to start at once. Withdrawn
 * from a day later, 29.03 is owed; two days later 28.06.
 */
import { notificationsRepo, paymentAttemptsRepo, refundsRepo, rolesRepo, usersRepo, type PaymentAttempt } from '@adminium/meta';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { seedBuiltinEmailTemplates } from '../src/email/builtins.js';
import { configureEmailRuntime, resetEmailRuntime } from '../src/email/send.js';
import { withdraw } from '../src/memberships/actions.js';
import { givePauseFeeBack, withdrawnChargePaid } from '../src/memberships/give-back.js';
import { runMembershipsDaily } from '../src/memberships/daily.js';
import { linkPeriodPaid } from '../src/memberships/link.js';
import { periodMoneyMoved } from '../src/memberships/money.js';
import { MEMBERSHIPS_PERIOD_PAID_JOB } from '../src/memberships/settle-job.js';
import { settleMembership } from '../src/memberships/settle.js';
import { startMembership } from '../src/memberships/signup.js';
import { cancelNow } from '../src/memberships/staff.js';
import { DAY_MS } from '../src/memberships/states.js';
import { membershipRefund, REFUND_OWED } from '../src/payments/refund-moves.js';
import { gcNoticeClaims } from '../src/payments/notices.js';
import { DISPUTE_LONG_MS } from '../src/payments/owed.js';
import { disputeEvent, requestRefund, settleRefund, type StillToGive } from '../src/payments/refunds.js';
import { owedOf } from '../src/payments/still-owed.js';
import { runPaymentWatch } from '../src/payments/watch.js';
import { META_ENGINES } from './meta-dialects.js';
import { makeWorld, type World } from './memberships-world.helpers.js';
import { TEST_SECRET } from './helpers.js';
import { mailOf, mailReady } from './person-fixture.js';

const T0 = Date.UTC(2027, 0, 10, 9);
const HOUR = 3_600_000;

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the sum a withdrawal gives back [${engine.name}]`, () => {
    let w: World;
    let owner: string;
    /** What the payment service was asked, and what it answers next: `false` refuses, a status, or done. */
    let sent: string[];
    let answers: (false | string)[];
    let states: Map<string, string>;
    let count = 0;

    const service = {
      refund: async (input: { amount: string; currency: string }) => {
        sent.push(input.amount);
        const answer = answers.shift() ?? 'succeeded';
        if (answer === false) return { ok: false, code: 'REFUND_REFUSED', message: 'no', providerMessage: 'Not possible for this payment.', retryable: false };
        const ref = `re_${w.connectionId}_${String((count += 1))}`;
        states.set(ref, answer);
        return { ref, status: answer, failureMessage: null, amount: input.amount, currency: input.currency, paymentRef: 'x', createdAt: null };
      },
      refundStatus: async (ref: string) => ({ ref, status: states.get(ref), failureMessage: null, amount: '0', currency: 'EUR', paymentRef: 'x', createdAt: null }),
    };
    /** Whose money moved, as the settle job is queued with it. */
    let moved: string[];
    let queued: { kind: string; payload: Record<string, unknown> }[] = [];
    const refunds = () => ({ meta: w.meta, sources: w.deps().sources, now: () => w.clock.now, providerFor: async () => ({ ok: true, provider: service }), subscriptionFor: async () => ({ ok: true, provider: service }), onMoneyMoved: async (attempt: PaymentAttempt, failing?: unknown) => { if (failing !== undefined) return; moved.push(attempt.id); await periodMoneyMoved({ meta: w.meta, enqueue: async (job) => void queued.push(job) }, attempt); } }) as never;
    const money = () => ({ ...w.deps(), refund: async (attemptId: string, amount: string, key: string, still?: StillToGive) => membershipRefund(refunds(), { attemptId, amount, key, note: 'w', requestedBy: null, byMember: true, still }) });
    const settle = (id: string) => settleMembership({ ...w.deps(), withdrawnCharge: (attemptId: string) => withdrawnChargePaid(money(), attemptId) }, id);

    const open = async (fresh = false) => {
      w = await makeWorld(engine, { at: T0, fresh });
      sent = [];
      answers = [];
      moved = [];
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
    /** The same by pay link: no subscription, so there is no service to settle from. */
    const linked = async () => {
      const started = await startMembership(w.deps(), w.request({ way: 'link', legal: { version: '1', acceptedAt: T0, earlyStart: true } }));
      if (!started.ok) throw new Error('not started');
      const [due] = await w.repo().periodsOf(started.membershipId);
      const id = await w.attempt('membership_periods', due!.periodKey!, '30.00');
      await w.meta.db.updateTable('adminium_payment_attempts').set({ takenAmount: '30.00', takenCurrency: 'EUR', paymentRef: `pay_link_${id}` }).where('id', '=', id).execute();
      await onRecord(id);
      expect(await linkPeriodPaid(w.deps(), id)).toBe('moved');
      return { member: started.membershipId, id };
    };
    const onRecord = (id: string) => w.meta.db.updateTable('adminium_payment_attempts').set({ state: 'recorded', recordedAt: w.clock.now }).where('id', '=', id).execute();
    const offRecord = (id: string) => w.meta.db.updateTable('adminium_payment_attempts').set({ state: 'recording', recordedAt: null }).where('id', '=', id).execute();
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
    const own = async (id: string) => (await refundsRepo(w.meta).forAttempt(id)).find((one) => one.source === 'member')!;
    const told = async () => (await notificationsRepo(w.meta).listForUser(owner, { limit: 20 })).filter((one) => one.kind === 'payments.needs-look').map((one) => JSON.stringify(one));
    const later = (ms: number) => void (w.clock.now += ms);
    /** As 0.4.10 left a withdrawal the charge could not give in full: marked with the whole sum, nothing asked. */
    const markedBefore = async () => {
      const { member, id } = await joined();
      later(DAY_MS);
      await staff(id, '10.00');
      later(DAY_MS);
      await withdraw({ ...money(), refund: async () => false }, w.mapping, await w.get(member));
      await paymentAttemptsRepo(w.meta).flagRecorded(id, { code: REFUND_OWED, message: '28.06 EUR is owed', amount: '28.06' }, w.clock.now);
      sent = [];
      later(DAY_MS);
      return { member, id };
    };

    it('is told once, by whoever finds it first, and nothing more is said once it was paid', async () => {
      for (const watchFirst of [false, true]) {
        // A store of its own: only one person here is told.
        await open(true);
        const { member, id } = await joined();
        later(2 * DAY_MS);
        await w.meta.db.updateTable('adminium_payment_attempts').set({ provider: 'stripe', mode: 'live' }).where('id', '=', id).execute();
        const watched = async () => {
          later(5 * 60_000);
          await runPaymentWatch({ meta: w.meta, sources: w.deps().sources, serviceKeys: async () => [], now: () => w.clock.now } as never);
        };
        const refuses = { ...money(), refund: async () => false };
        if (watchFirst) {
          // Marked by a run that stopped before it told anybody: the watch finds it, then the next run.
          const is = (status: 'active' | 'suspended') => w.meta.db.updateTable('adminium_users').set({ status }).where('id', '=', owner).execute();
          await is('suspended');
          await withdraw(refuses, w.mapping, await w.get(member));
          await is('active');
          expect([await mark(id), (await told()).length]).toEqual(['28.06', 0]);
          await watched();
          expect(await told()).toHaveLength(1);
          expect(await withdrawnChargePaid(money(), id)).toBe('owed');
        } else await withdraw(refuses, w.mapping, await w.get(member));
        await watched();
        expect([await mark(id), (await told()).length]).toEqual(['28.06', 1]);
        await staff(id, '28.06');
        await watched();
        expect([await mark(id), (await told()).length, (await paymentAttemptsRepo(w.meta).needingLook({ limit: 50 })).length]).toEqual([null, 1, 0]);
        if (!watchFirst) await w.close();
      }
    });

    it('the fee of a pause taken back is told once too', async () => {
      await open(true);
      const { id } = await joined();
      await w.meta.db.updateTable('adminium_payment_attempts').set({ provider: 'stripe', mode: 'live' }).where('id', '=', id).execute();
      const back = () => givePauseFeeBack({ meta: w.meta, now: () => w.clock.now }, { connectionId: w.connectionId, appKey: 'studio', mode: 'live' }, { id: 'pause-1', fee: '5.00', currency: 'EUR' }, id);
      expect(await back()).toBe('owed');
      later(5 * 60_000);
      await runPaymentWatch({ meta: w.meta, sources: w.deps().sources, serviceKeys: async () => [], now: () => w.clock.now } as never);
      expect(await back()).toBe('owed');
      expect([await mark(id), (await told()).length]).toEqual(['5.00', 1]);
    });

    it('counts a refund by staff that lands between the look and the hold', async () => {
      // 28.06 is owed of 30.00, and what was given since the withdrawal is a part of it.
      for (const [hand, back] of [['10.00', '18.06'], ['30.00', null]] as const) {
        await open();
        const { member, id } = await joined();
        later(2 * DAY_MS);
        sent = [];
        let first = true;
        const between = {
          ...money(),
          refund: async (attemptId: string, amount: string, key: string, still?: StillToGive) => {
            if (first) {
              first = false;
              await staff(attemptId, hand);
              sent = [];
            }
            return money().refund(attemptId, amount, key, still);
          },
        };
        expect(await withdraw(between, w.mapping, await w.get(member))).toMatchObject({ ok: true });
        expect(sent).toEqual(back === null ? [] : [back]);
        expect(await mark(id)).toBeNull();
        await w.close();
      }
      // Out of reach at the end, so staff's own since then is this money: where it lands first, only the rest is asked.
      await open();
      const { member, id } = await joined();
      later(2 * DAY_MS);
      await offRecord(id);
      await withdraw({ ...money(), refund: async () => false }, w.mapping, await w.get(member));
      later(HOUR);
      await onRecord(id);
      sent = [];
      let first = true;
      await withdrawnChargePaid(
        {
          ...money(),
          refund: async (attemptId, amount, key, still) => {
            if (first) {
              first = false;
              await staff(attemptId, '1.00');
              sent = [];
            }
            return money().refund(attemptId, amount, key, still);
          },
        },
        id,
      );
      expect(sent).toEqual(['27.06']);
      expect(await mark(id)).toBeNull();
    });

    it('is asked beside what staff gave back before, up to what the charge still holds', async () => {
      for (const [before, back] of [['1.00', '28.06'], ['10.00', '20.00'], ['29.99', '0.01'], ['30.00', null]] as const) {
        await open();
        const { member, id } = await joined();
        later(DAY_MS);
        await staff(id, before);
        later(DAY_MS);
        sent = [];
        await leave(member);
        // Told again and again: one refund.
        await settle(member);
        await withdrawnChargePaid(money(), id);
        expect(sent).toEqual(back === null ? [] : [back]);
        expect(await mark(id)).toBeNull();
        if (back !== null) await w.close();
      }
    });

    it('is named in the ending mail as it was asked, not as it was owed', async () => {
      await open(true);
      configureEmailRuntime({ secret: TEST_SECRET });
      try {
        await seedBuiltinEmailTemplates(w.meta);
        await mailReady(w.meta);
        const held = await w.repo().settingsFor({ connectionId: w.connectionId, appKey: w.request().appKey, membersTable: w.mapping.members });
        await w.repo().changeSettings(held!.id, held!.version, { ukRules: 'on' }, null, w.clock.now);
        const { member, id } = await joined();
        later(DAY_MS);
        await staff(id, '10.00');
        later(DAY_MS);
        await leave(member);
        const [ending] = (await mailOf(w.meta)).filter((one) => one.template === 'membership-ending');
        expect(ending!.text).toContain('20.00');
        expect(ending!.text).not.toContain('28.06');
      } finally {
        resetEmailRuntime();
      }
    });

    it('never asks by itself for a payment marked before, and sets its sum right; one a person ticked off is settled', async () => {
      for (const checked of [false, true]) {
        await open();
        const { member, id } = await markedBefore();
        if (checked) await paymentAttemptsRepo(w.meta).check(id, owner, 'paid by transfer', w.clock.now);
        const before = (await told()).length;
        await settle(member);
        await settle(member);
        expect(sent).toEqual([]);
        expect(await charge(id)).toMatchObject({ problem: { code: REFUND_OWED, amount: checked ? '28.06' : '20.00', message: expect.stringContaining(`${checked ? '28.06' : '20.00'} EUR is owed`) } });
        expect((await charge(id)).check !== null).toBe(checked);
        // The mark said another sum before: the managers are told once more, and once only.
        expect(await told()).toHaveLength(before + (checked ? 0 : 1));
        if (!checked) expect((await told()).some((one) => one.includes('20.00'))).toBe(true);
        if (!checked) await w.close();
      }
    });

    it('takes the mark off once the charge holds nothing more', async () => {
      await open();
      const { id } = await markedBefore();
      await staff(id, '20.00');
      expect(await mark(id)).toBeNull();
    });

    it('keeps the mark until what was given back since covers it: an earlier refund is no part of it', async () => {
      await open();
      const { member, id } = await joined();
      later(DAY_MS);
      await staff(id, '1.00');
      later(DAY_MS);
      answers = [false];
      await leave(member);
      expect(await mark(id)).toBe('28.06');
      later(DAY_MS);
      await staff(id, '27.50');
      expect(await mark(id)).toBe('28.06');
      await settle(member);
      expect((await charge(id)).problem!.message).toContain('0.56 EUR is owed');
      // Told once: the sum it was marked with is the same.
      expect(await told()).toHaveLength(1);
      await staff(id, '0.56');
      expect(await mark(id)).toBeNull();
      expect(sent.filter((one) => one === '28.06')).toHaveLength(1);
    });

    it('is one refund, and no mark, however many look at once, in one server or two', async () => {
      await open();
      const { member, id } = await joined();
      later(DAY_MS);
      await withdraw({ ...money(), refund: async () => { throw new Error('stopped here'); } }, w.mapping, await w.get(member));
      // A second server: the same code with queues of its own.
      vi.resetModules();
      const other = { back: await import('../src/memberships/give-back.js'), moves: await import('../src/payments/refund-moves.js') };
      // The service can say that nothing went back yet: each look may ask for it.
      const heard = async () => 'known' as const;
      const here = () => withdrawnChargePaid({ ...money(), heard }, id);
      const there = () => other.back.withdrawnChargePaid({ ...w.deps(), heard, refund: async (attemptId, amount, key) => other.moves.membershipRefund(refunds(), { attemptId, amount, key, note: 'w', requestedBy: null, byMember: true }) }, id);
      for (let round = 0; round < 24; round += 1) {
        await w.meta.db.deleteFrom('adminium_refunds').where('attemptId', '=', id).execute();
        await w.meta.db.updateTable('adminium_payment_attempts').set({ refundCommitted: '0', problem: null, problemCode: null, flaggedAt: null }).where('id', '=', id).execute();
        sent = [];
        const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
        const outcomes = await Promise.all([here(), pause(round % 8).then(there), pause(round % 5).then(here)]);
        expect(outcomes.every((one) => one === 'asked' || one === 'covered'), outcomes.join()).toBe(true);
        expect(await mark(id)).toBeNull();
        expect((await refundsRepo(w.meta).forAttempt(id)).map((one) => one.amount)).toEqual(['29.03']);
        expect((await charge(id)).refundCommitted).toBe('29.03');
      }
    }, 60_000);

    it('marks the rest when an earlier refund on its way fails afterwards', async () => {
      await open();
      const { member, id } = await joined();
      later(DAY_MS);
      answers = ['pending'];
      const goodwill = await staff(id, '10.00');
      later(DAY_MS);
      await leave(member);
      expect(sent).toEqual(['10.00', '20.00']);
      later(DAY_MS);
      moved = [];
      await fails(goodwill.id);
      expect(moved, 'the membership hears of it').toEqual([id]);
      await settle(member);
      expect(await mark(id)).toBe('8.06');
      expect(sent).toHaveLength(2);
      // Given back by staff: settled, and not marked again.
      later(HOUR);
      await staff(id, '8.06');
      await settle(member);
      expect(await mark(id)).toBeNull();
    });

    it('is owed less what staff gave back meanwhile when its own refund fails', async () => {
      await open();
      const { member, id } = await joined();
      later(DAY_MS);
      await leave(member);
      later(DAY_MS);
      await staff(id, '0.97');
      later(DAY_MS);
      await fails((await own(id)).id);
      await settle(member);
      expect(await mark(id)).toBe('28.06');
    });

    it('counts a refund made beside Adminium’s own, and what the bank took before it was due', async () => {
      await open();
      const { id } = await joined();
      later(DAY_MS);
      const since = w.clock.now;
      const first = await staff(id, '20.00');
      const due = { amount: '28.06', since, key: first.idempotencyKey };
      later(HOUR);
      const second = await staff(id, '5.00');
      expect(await owedOf(w.meta, await charge(id), due)).toMatchObject({ amount: '3.06', left: '3.06' });
      later(HOUR);
      await staff(id, '4.00');
      expect(await owedOf(w.meta, await charge(id), due)).toMatchObject({ amount: '0', left: '0' });
      later(HOUR);
      await fails(second.id);
      expect(await owedOf(w.meta, await charge(id), due)).toMatchObject({ left: '4.06' });
      await w.close();

      await open();
      const paid = (await joined()).id;
      later(DAY_MS);
      for (const status of ['open', 'lost'] as const) await disputeEvent(refunds(), await charge(paid), { type: status === 'open' ? 'charge.dispute.created' : 'charge.dispute.closed', occurredAt: w.clock.now, dispute: { status, amount: '5.00', currency: 'EUR' } });
      later(DAY_MS);
      expect(await owedOf(w.meta, await charge(paid), { amount: '20.00', since: w.clock.now, key: 'none' })).toMatchObject({ amount: '15.00', left: '15.00' });
    });

    it('counts what staff gave back after a withdrawal while the charge was not on record', async () => {
      for (const [given, asked, refuses, left] of [['28.06', [], false, null], ['10.00', ['18.06'], false, null], ['10.00', ['18.06'], true, '18.06']] as const) {
        await open();
        const { member, id } = await joined();
        later(2 * DAY_MS);
        await offRecord(id);
        await withdraw({ ...money(), refund: async () => false }, w.mapping, await w.get(member));
        later(DAY_MS);
        await staff(id, given);
        later(HOUR);
        await onRecord(id);
        sent = [];
        if (refuses) answers = [false];
        await withdrawnChargePaid(money(), id);
        await settle(member);
        expect(sent).toEqual(asked);
        expect(await mark(id)).toBe(left);
        if (!refuses) await w.close();
      }
    });

    it('asks for what is left when staff refund at the very moment, and marks nothing', async () => {
      await open();
      const { member, id } = await joined();
      later(2 * DAY_MS);
      const { refund } = money();
      let first = true;
      const meanwhile = async (attemptId: string, amount: string, key: string) => {
        if (first) await staff(attemptId, '10.00');
        first = false;
        later(5);
        return refund(attemptId, amount, key);
      };
      await withdraw({ ...money(), refund: meanwhile }, w.mapping, await w.get(member));
      await settle(member);
      expect((await own(id)).amount).toBe('18.06');
      expect(await mark(id)).toBeNull();
      expect(await told()).toEqual([]);
    });

    describe('a charge whose dispute was opened just before', () => {
      const dispute = async (id: string, status: 'open' | 'won' | 'lost', amount = '30.00') =>
        disputeEvent(refunds(), await charge(id), { type: status === 'open' ? 'charge.dispute.created' : 'charge.dispute.closed', occurredAt: w.clock.now, dispute: { status, amount, currency: 'EUR' } });
      /** On the payment, and not read by the membership yet. */
      const disputed = async (make = joined) => {
        const { member, id } = await make();
        later(2 * DAY_MS - 1000);
        await dispute(id, 'open');
        later(1000);
        await leave(member);
        await settle(member);
        // Told once: it is owed, and nobody is to pay it another way.
        expect(sent).toEqual([]);
        expect((await charge(id)).problem).toMatchObject({ code: REFUND_OWED, amount: '28.06', waits: true });
        expect(await told()).toHaveLength(1);
        expect((await told())[0]).toMatch(/disput/);
        later(20 * DAY_MS);
        return { member, id };
      };

      it('waits, and is asked for once the dispute is won', async () => {
        await open();
        const { member, id } = await disputed();
        await dispute(id, 'won');
        await settle(member);
        await settle(member);
        expect(sent).toEqual(['28.06']);
        expect(await mark(id)).toBeNull();
      });

      it('counts what the bank gave back once it is lost, all of it or a part', async () => {
        for (const [lost, asked] of [['30.00', []], ['28.06', []], ['10.00', ['18.06']]] as const) {
          await open();
          const { member, id } = await disputed();
          await dispute(id, 'lost', lost);
          await settle(member);
          await settle(member);
          expect(sent).toEqual(asked);
          expect(await mark(id)).toBeNull();
          if (lost !== '10.00') await w.close();
        }
      });

      it('waits for as long as the bank decides, and the managers are told to look once it is very long', async () => {
        await open(true);
        const { id } = await disputed();
        await w.meta.db.updateTable('adminium_payment_attempts').set({ provider: 'stripe', mode: 'live' }).where('id', '=', id).execute();
        const watched = () => runPaymentWatch({ meta: w.meta, sources: w.deps().sources, serviceKeys: async () => [], now: () => w.clock.now } as never);
        const long = async () => (await told()).filter((one) => one.includes('has been open for')).length;
        await run();
        await watched();
        expect(await long()).toBe(0);
        later(DISPUTE_LONG_MS);
        for (let n = 0; n < 3; n += 1) {
          await run();
          await watched();
          later(DAY_MS);
        }
        expect([sent, await mark(id), await long()]).toEqual([[], '28.06', 1]);
        // Won after all, and the money is asked for.
        await dispute(id, 'won');
        await run();
        expect([sent, await mark(id)]).toEqual([['28.06'], null]);
      });

      const run = () => runMembershipsDaily({ ...w.deps(), withdrawnCharge: (attemptId: string) => withdrawnChargePaid(money(), attemptId) }, w.connectionId);

      it('is not asked for before what the bank gave back is written down, while its event may come again', async () => {
        for (const [make, again] of [[joined, true], [joined, false], [linked, true], [linked, false]] as const) {
          await open();
          const { id } = await disputed(make);
          // Stopped halfway through the event: decided, and nothing written of the bank's money.
          await paymentAttemptsRepo(w.meta).noteDispute(id, 'closed', w.clock.now, false, 'lost', null);
          // Whoever looks in between, for whatever reason.
          expect(await withdrawnChargePaid(money(), id)).toBe('waiting');
          later(HOUR);
          await run();
          expect(sent).toEqual([]);
          if (again) await dispute(id, 'lost', '10.00');
          else later(3 * DAY_MS);
          await run();
          await run();
          expect(sent).toEqual([again ? '18.06' : '28.06']);
          expect(await mark(id)).toBeNull();
          expect(await told()).toHaveLength(1);
          await w.close();
        }
        await open();
      });

      it('is looked at by the hourly run when it was decided and nobody heard, once', async () => {
        /** Weeks of runs, with what the managers were told long forgotten. */
        const stillQuiet = async (id: string, was: { sent: string[]; mark: string | null; told: number }) => {
          for (let week = 0; week < 7; week += 1) {
            later(7 * DAY_MS);
            await gcNoticeClaims(w.meta, w.clock.now + 400 * DAY_MS);
            await run();
          }
          expect({ sent, mark: await mark(id), told: (await told()).length }).toEqual(was);
        };
        for (const [status, amount, asked] of [['won', '30.00', ['28.06']], ['lost', '10.00', ['18.06']], ['lost', '30.00', []]] as const) {
          await open();
          const { id } = await disputed();
          // Decided, and the server stopped before anybody was told: no settle follows.
          await dispute(id, status, amount);
          expect(sent).toEqual([]);
          later(HOUR);
          await run();
          await stillQuiet(id, { sent: [...asked], mark: null, told: 1 });
          await w.close();
        }
        // Refused by the service: marked and told once, also when somebody checked it.
        for (const checked of [false, true]) {
          await open();
          const { id } = await disputed();
          await dispute(id, 'won');
          answers = [false];
          later(HOUR);
          await run();
          if (checked) await paymentAttemptsRepo(w.meta).check(id, owner, 'paid by transfer', w.clock.now);
          await stillQuiet(id, { sent: ['28.06'], mark: '28.06', told: 2 });
          if (!checked) await w.close();
        }
      });

      it('waits too when it was paid by pay link, and is looked at by a job once the dispute is decided', async () => {
        for (const [status, amount, asked] of [['won', '30.00', ['28.06']], ['lost', '10.00', ['18.06']], ['lost', '30.00', []]] as const) {
          await open();
          const { member, id } = await linked();
          later(2 * DAY_MS - 1000);
          await dispute(id, 'open');
          later(1000);
          await leave(member);
          expect([await mark(id), (await told()).length]).toEqual(['28.06', 1]);
          later(20 * DAY_MS);
          queued = [];
          await dispute(id, status, amount);
          // Queued, never asked from inside the telling: a give-back would wait for its own turn.
          expect(sent).toEqual([]);
          expect(new Set(queued.map((job) => `${job.kind} ${String(job.payload['attemptId'])}`))).toEqual(new Set([`${MEMBERSHIPS_PERIOD_PAID_JOB} ${id}`]));
          await withdrawnChargePaid(money(), id);
          await withdrawnChargePaid(money(), id);
          expect(sent).toEqual(asked);
          expect([await mark(id), (await told()).length]).toEqual([null, 1]);
          await w.close();
        }
        await open();
      });

      it('waits where staff ended the membership with a refund too, and is sent by itself once the dispute is won', async () => {
        for (const make of [joined, linked]) {
          for (const [status, amount, rest] of [['won', '30.00', ['12.00']], ['lost', '30.00', []]] as const) {
            await open();
            const { member, id } = await make();
            later(DAY_MS);
            await dispute(id, 'open');
            later(HOUR);
            expect(await cancelNow(money(), w.mapping, await w.get(member), '12.00')).toEqual({ ok: true, refunded: false, bank: '12.00' });
            expect([sent, await mark(id), (await told()).length]).toEqual([[], '12.00', 1]);
            later(20 * DAY_MS);
            await dispute(id, status, amount);
            later(HOUR);
            await run();
            expect([sent, await mark(id), (await told()).length]).toEqual([rest, null, 1]);
            await w.close();
          }
        }
        await open();
      });

      it('is told of once what the bank gave back is written down: nobody is sent to pay it as well', async () => {
        for (const make of [joined, linked]) {
          await open();
          const { member, id } = await make();
          later(2 * DAY_MS - 1000);
          await dispute(id, 'open');
          later(1000);
          await leave(member);
          later(20 * DAY_MS);
          answers = [false];
          let heard = 0;
          // As fast as a job can be: it looks the moment it is told.
          await disputeEvent(
            { ...(refunds() as object), onMoneyMoved: async () => { heard += 1; await withdrawnChargePaid(money(), id); } } as never,
            await charge(id),
            { type: 'charge.dispute.closed', occurredAt: w.clock.now, dispute: { status: 'lost', amount: '30.00', currency: 'EUR' } },
          );
          expect(heard).toBeGreaterThan(0);
          expect(sent).toEqual([]);
          expect([await mark(id), (await told()).length]).toEqual([null, 1]);
          await w.close();
        }
        await open();
      });

      it('is marked when the service refuses and no dispute is on record: nothing owed is silent', async () => {
        await open();
        const { member, id } = await joined();
        later(2 * DAY_MS);
        answers = [false];
        await leave(member);
        expect(await mark(id)).toBe('28.06');
        // The dispute is heard of afterwards: the mark stays through it, and staff decide once it is won.
        later(HOUR);
        await dispute(id, 'open');
        await settle(member);
        later(20 * DAY_MS);
        await dispute(id, 'won');
        await settle(member);
        expect(sent).toHaveLength(1);
        expect(await mark(id)).toBe('28.06');
      });
    });
  });
}

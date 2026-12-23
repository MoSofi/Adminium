// SPDX-License-Identifier: MIT
/**
 * A REFUND THE SERVICE REFUSES, of a membership staff end, on every meta
 * store: what staff read, what the member is told and what Payments ›
 * Activity shows all say it is owed, with the service's own reason for the
 * people who manage payments. Refused at once (a bank debit is given back
 * only some days after it was taken), or days after it was taken for asked.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { providerError, type ProviderError, type RefundInput, type RefundState } from '@adminium/add-on-contracts';
import { notificationsRepo, paymentAttemptsRepo, refundsRepo, rolesRepo, usersRepo, type Membership } from '@adminium/meta';

import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { seedBuiltinEmailTemplates } from '../src/email/builtins.js';
import { configureEmailRuntime, resetEmailRuntime } from '../src/email/send.js';
import { endByNotice, withdraw } from '../src/memberships/actions.js';
import { withdrawnChargePaid } from '../src/memberships/give-back.js';
import { decideRequest, recordLetter } from '../src/memberships/requests.js';
import { settleMembership } from '../src/memberships/settle.js';
import { periodMoneyMoved } from '../src/memberships/money.js';
import { heardRefundFailed, registerWithdrawalHandlers } from '../src/payments/withdrawals.js';
import { MEMBERSHIPS_PERIOD_PAID_JOB } from '../src/memberships/settle-job.js';
import { cancelNow, type EndRefund } from '../src/memberships/staff.js';
import { DAY_MS } from '../src/memberships/states.js';
import { REFUND_OWED, membershipRefund } from '../src/payments/refund-moves.js';
import { requestRefund, settleRefund, type RefundDeps } from '../src/payments/refunds.js';
import { attemptFlag } from '../src/routes/payments/activity.js';
import { TEST_SECRET } from './helpers.js';
import { makeWorld, type World } from './memberships-world.helpers.js';
import { META_ENGINES } from './meta-dialects.js';
import { mailOf, mailReady } from './person-fixture.js';

const T0 = Date.UTC(2027, 0, 5, 9);
const WHY = 'A payment can be refunded from 7 days after it was charged. Try again from 2027-01-12.';

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a refund the service refuses when staff end a membership [${engine.name}]`, () => {
    let w: World;
    let owner: string;
    let member: Membership;
    let attemptId: string;
    /** What the service answers to a refund, and to how one stands. */
    let answers: (input: RefundInput) => RefundState | ProviderError;
    let stands: RefundState | null;
    let queued: string[];
    const logs: { fields: unknown; message: string | undefined }[] = [];

    const refunding = (): RefundDeps => ({
      meta: w.meta,
      sources: w.deps().sources as never,
      providerFor: async () => ({ ok: true, provider: { refund: async (input: RefundInput) => answers(input), refundStatus: async () => stands ?? providerError('NOT_FOUND', 'no') } }) as never,
      notices: { meta: w.meta, now: () => w.clock.now },
      onMoneyMoved: async (attempt, failing) => failing !== undefined ? await heardRefundFailed(attempt, failing) : await periodMoneyMoved({ meta: w.meta, enqueue: async (job) => void queued.push(job.kind) }, attempt),
      subscriptionFor: async (key, mode) => {
        const found = await w.deps().subscriptionFor(key === 'stripe' ? 'demo' : key, key === 'stripe' ? 'test' : mode);
        return found.ok ? { ...found, provider: { ...found.provider, refund: async (input: RefundInput) => answers(input), refundStatus: async () => stands ?? providerError('NOT_FOUND', 'no') } } : found;
      },
      log: { warn: (fields: unknown, message?: string) => void logs.push({ fields, message }) } as never,
      now: () => w.clock.now,
    });
    const refund = async (attempt: string, amount: string, key: string) => await membershipRefund(refunding(), { attemptId: attempt, amount, key, note: 'Ended.', requestedBy: owner, byMember: false });
    const money = () => ({ ...w.deps(), refund, crypto: dsnCryptoFromSecret(TEST_SECRET) });

    const open = async () => {
      w = await makeWorld(engine, { at: T0, fresh: true });
      configureEmailRuntime({ secret: TEST_SECRET });
      await seedBuiltinEmailTemplates(w.meta);
      await mailReady(w.meta);
      await w.set({ ukRules: 'on' });
      const person = await usersRepo(w.meta).create({ email: 'mara@adminium.test', name: 'Mara', status: 'active' });
      await rolesRepo(w.meta).assignToUser(person.id, (await rolesRepo(w.meta).findBySlug('super-admin'))!.id);
      owner = person.id;
      member = await w.joined();
      attemptId = (await w.repo().periodsOf(member.id)).find((one) => one.kind === 'period')!.attemptId!;
      await w.meta.db.updateTable('adminium_payment_attempts').set({ state: 'recorded', recordedAt: T0 }).where('id', '=', attemptId).execute();
      w.clock.now = T0 + 2 * DAY_MS;
      answers = () => providerError('REFUND_REFUSED', WHY);
      stands = null;
      logs.length = 0;
      queued = [];
    };
    afterEach(async () => {
      resetEmailRuntime();
      await w.close();
    });
    const attempt = async () => (await paymentAttemptsRepo(w.meta).byId(attemptId))!;
    const told = async () => (await notificationsRepo(w.meta).listForUser(owner, { limit: 50 })).filter((note) => note.kind === 'payments.needs-look' || note.kind === 'payments.refund-failed');
    /** Charged by a real service, for real money. */
    const byStripe = async () => await w.meta.db.updateTable('adminium_payment_attempts').set({ provider: 'stripe', mode: 'live' }).where('id', '=', attemptId).execute();
    /** The looks queued for refunds that failed, run as the worker runs them. */
    const looks = async () => {
      const handlers: Record<string, (payload: unknown, ctx: unknown) => Promise<unknown>> = {};
      registerWithdrawalHandlers({ registerJobHandler: (kind: string, _schema: unknown, run: never) => void (handlers[kind] = run) } as never, { ...refunding(), withdrawnCharge: (id: string) => withdrawnChargePaid(money(), id) } as never);
      const jobs = await w.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', 'payments.withdraw-refund-failed').execute();
      const outcomes: unknown[] = [];
      for (const one of jobs) outcomes.push(await handlers['payments.withdraw-refund-failed']!(typeof one.payload === 'string' ? JSON.parse(one.payload) : one.payload, { attempt: 1, maxAttempts: 20 }));
      return outcomes;
    };
    const mail = async (template: string) => (await mailOf(w.meta)).filter((one) => one.template === template);

    it('is owed, in the answer, in Activity and in the member’s notice; the managers are told', async () => {
      await open();
      await byStripe();
      expect(await cancelNow(money(), w.mapping, member, '15.00')).toEqual({ ok: true, refunded: false, owed: { amount: '15.00', reason: WHY } });
      expect((await w.get(member.id)).status).toBe('ended');
      expect((await refundsRepo(w.meta).forAttempt(attemptId)).map((one) => [one.state, one.failureMessage])).toEqual([['failed', WHY]]);
      expect((await attempt()).problem).toMatchObject({ code: REFUND_OWED, amount: '15.00', reason: WHY, message: expect.stringContaining('15.00 EUR') });
      expect(attemptFlag(await attempt(), w.clock.now)).toMatchObject({ code: 'refund-owed', owed: '15.00', said: WHY });
      const notes = await told();
      expect(notes).toHaveLength(1);
      expect(notes[0]!.title).toBe('A refund is owed');
      expect(notes[0]!.body).toContain('€15.00');
      expect(notes[0]!.body).toContain('Try again from 2027-01-12');
      expect(JSON.stringify(notes)).not.toContain('mia@example.com');
      const [ending] = await mail('membership-ending');
      expect(ending!.text).toContain('We owe you a refund of €15.00');
      expect(ending!.text).not.toContain('We refund');
      // The service's reason is for the business, not for the member.
      expect(ending!.text).not.toContain('Try again from');
    });

    it('of a test payment: told as a test, never as money owed', async () => {
      await open();
      await byStripe();
      await w.meta.db.updateTable('adminium_payment_attempts').set({ mode: 'test' }).where('id', '=', attemptId).execute();
      expect(await cancelNow(money(), w.mapping, member, '15.00')).toMatchObject({ ok: true, refunded: false });
      expect((await attempt()).problem).toMatchObject({ code: REFUND_OWED, amount: '15.00' });
      const notes = await told();
      expect(notes.map((note) => note.title)).toEqual(['A test payment needs a look']);
      expect(notes[0]!.body).toContain('no money is owed');
      expect(notes[0]!.body).toContain('Try again from 2027-01-12');
    });

    it('is told by whoever asked, never as a failed refund too, while the membership goes on', async () => {
      await open();
      await byStripe();
      await refund(attemptId, '5.00', 'the-fee-of-a-pause');
      expect((await refundsRepo(w.meta).forAttempt(attemptId)).map((one) => one.state)).toEqual(['failed']);
      expect(await looks()).toEqual([]);
      expect(await told()).toEqual([]);
    });

    it('is owed no more once staff gave it back, by the service or another way', async () => {
      await open();
      await cancelNow(money(), w.mapping, member, '15.00');
      w.clock.now += 6 * DAY_MS;
      answers = (input) => ({ ok: true, ref: 'rf_1', status: 'succeeded', amount: input.amount, currency: input.currency, failureMessage: null, livemode: false }) as never;
      expect(await requestRefund(refunding(), { attemptId, amount: '15.00', key: 'by-hand-by-hand-by-hand', reason: 'requested_by_customer', note: null, requestedBy: owner })).toMatchObject({ ok: true, refund: { state: 'succeeded' } });
      expect((await attempt()).problem).toBeNull();
      // Looked at again: nothing is asked and nothing marked.
      expect(await withdrawnChargePaid(money(), attemptId)).toBe('covered');
      expect((await attempt()).problem).toBeNull();
      expect(await told()).toHaveLength(1);
    });

    it('is owed too when the service took it and refused it days later', async () => {
      await open();
      await byStripe();
      const state = (status: 'pending' | 'failed', failureMessage: string | null) => ({ ok: true, ref: 'rf_1', status, amount: '15.00', currency: 'EUR', failureMessage, livemode: false }) as never as RefundState;
      answers = () => state('pending', null);
      expect(await cancelNow(money(), w.mapping, member, '15.00')).toEqual({ ok: true, refunded: true, amount: '15.00' });
      expect((await mail('membership-ending'))[0]!.text).toContain('We refund €15.00 to you');
      expect((await attempt()).problem).toBeNull();
      w.clock.now += 2 * DAY_MS;
      stands = state('failed', 'The account is closed.');
      const [row] = await refundsRepo(w.meta).forAttempt(attemptId);
      await settleRefund(refunding(), row!.id);
      const settle = async () => await settleMembership({ ...w.deps(), withdrawnCharge: (id: string) => withdrawnChargePaid(money(), id) }, member.id);
      // Whichever looks first, the look at the failure or the settle, and however often: one mark and one notice.
      expect(await looks()).toEqual([{ outcome: 'looked' }]);
      expect((await attempt()).problem).toMatchObject({ code: REFUND_OWED, amount: '15.00', reason: 'The account is closed.' });
      await settle();
      await looks();
      await settle();
      expect((await told()).map((note) => note.title)).toEqual(['A refund is owed']);
      expect((await told())[0]!.body).toContain('The account is closed.');
    });

    it('is owed for a member who pays by link too, whom no settle looks at again', async () => {
      await open();
      const one = await w.joined({ way: 'link', customerKey: '2', email: 'noor@example.com' });
      await w.payDue(one);
      attemptId = (await w.repo().periodsOf(one.id))[0]!.attemptId!;
      await w.meta.db.updateTable('adminium_payment_attempts').set({ state: 'recorded', recordedAt: w.clock.now, takenAmount: '30.00', takenCurrency: 'EUR', paymentRef: 'pi_link' }).where('id', '=', attemptId).execute();
      const state = (status: 'pending' | 'failed', failureMessage: string | null) => ({ ok: true, ref: 'rf_2', status, amount: '15.00', currency: 'EUR', failureMessage, livemode: false }) as never as RefundState;
      answers = () => state('pending', null);
      expect(await cancelNow(money(), w.mapping, await w.get(one.id), '15.00')).toEqual({ ok: true, refunded: true, amount: '15.00' });
      stands = state('failed', 'The account is closed.');
      const [row] = await refundsRepo(w.meta).forAttempt(attemptId);
      await settleRefund(refunding(), row!.id);
      expect(queued).toEqual([MEMBERSHIPS_PERIOD_PAID_JOB]);
      expect(await withdrawnChargePaid(money(), attemptId)).toBe('owed');
      expect((await attempt()).problem).toMatchObject({ code: REFUND_OWED, amount: '15.00', reason: 'The account is closed.' });
    });

    it.each<[string, EndRefund]>([
      ['20.00', { refunded: false, owed: { amount: '10.00', reason: WHY } }],
      ['30.00', { refunded: false }],
    ])('owes what the charge still holds, where %s of it went back before', async (before, after) => {
      await open();
      const refused = answers;
      answers = (input) => ({ ok: true, ref: `rf_${input.idempotencyKey}`.slice(0, 40), status: 'succeeded', amount: input.amount, currency: input.currency, failureMessage: null, livemode: false }) as never;
      await requestRefund(refunding(), { attemptId, amount: before, key: 'goodwill-goodwill-goodwill', reason: 'requested_by_customer', note: null, requestedBy: owner });
      answers = refused;
      w.clock.now += 3_600_000;
      // Refunded in full, the period reads refunded once it settles: the panel was open since before.
      expect(await cancelNow(money(), w.mapping, member, '15.00')).toEqual({ ok: true, ...after });
      expect((await attempt()).problem?.amount).toBe(after.owed?.amount);
      expect(await told()).toHaveLength(after.owed === undefined ? 0 : 1);
      expect((await mail('membership-ending'))[0]!.text.includes('refund of €')).toBe(after.owed !== undefined);
    });

    it('is owed in the decision on a serious reason', async () => {
      await open();
      expect(await recordLetter(money(), w.mapping, member, { receivedAt: w.clock.now, kind: 'extraordinary', reason: 'Moved abroad.', endsOn: null, locale: 'en_US' })).toMatchObject({ ok: true, request: true });
      const [request] = await w.repo().cancelRequestsOf(w.table(), { open: true });
      expect(await decideRequest(money(), request!, { accept: true, end: 'now', refund: '15.00' }, owner)).toMatchObject({ ok: true, refunded: false, owed: { amount: '15.00', reason: WHY } });
      const [decision] = await mail('membership-cancel-decision');
      expect(decision!.text).toContain('We owe you a refund of €15.00');
      expect(decision!.text).not.toContain('We refund');
    });

    it('is owed for a letter whose end passed while it waited', async () => {
      await open();
      w.clock.now = Date.UTC(2027, 1, 7, 9);
      await settleMembership(w.deps(), member.id);
      const second = (await w.repo().periodsOf(member.id)).find((one) => one.startsAt === Date.UTC(2027, 1, 5, 9))!;
      attemptId = second.attemptId!;
      await w.meta.db.updateTable('adminium_payment_attempts').set({ state: 'recorded', recordedAt: w.clock.now }).where('id', '=', attemptId).execute();
      const done = await recordLetter(money(), w.mapping, await w.get(member.id), { receivedAt: Date.UTC(2027, 1, 3, 9), kind: 'ordinary', reason: null, endsOn: null, locale: 'en_US' });
      expect(done).toMatchObject({ ok: true, endsAt: w.clock.now, refunded: false, owed: { amount: '30.00', reason: WHY } });
      expect((await attempt()).problem).toMatchObject({ code: REFUND_OWED, amount: '30.00', reason: WHY });
    });

    it('is owed where a membership ends by notice, refused at once or days later: one mark, one notice, one sentence to the member', async () => {
      for (const later of [false, true]) {
        await open();
        await byStripe();
        let back = '';
        if (later) answers = (input) => ({ ok: true, ref: 'rf_1', status: 'pending', amount: (back = input.amount), currency: 'EUR', failureMessage: null, livemode: false }) as never;
        const done = await endByNotice(money(), w.mapping, await w.get(member.id), w.clock.now);
        const amount = later ? back : ((await attempt()).problem?.amount ?? '');
        expect(Number(amount)).toBeGreaterThan(20);
        expect(done).toEqual({ ok: true, refunded: later ? amount : null, bank: null, owed: later ? null : { amount, reason: WHY } });
        const [ending] = await mail('membership-ending');
        expect(ending!.text.includes('We owe you a refund of €')).toBe(!later);
        if (later) {
          w.clock.now += 2 * DAY_MS;
          stands = { ok: true, ref: 'rf_1', status: 'failed', amount, currency: 'EUR', failureMessage: WHY, livemode: false } as never;
          await settleRefund(refunding(), (await refundsRepo(w.meta).forAttempt(attemptId))[0]!.id);
        }
        await looks();
        await looks();
        expect((await attempt()).problem).toMatchObject({ code: REFUND_OWED, amount, reason: WHY });
        const notes = await told();
        expect(notes.map((note) => note.title)).toEqual(['A refund is owed']);
        expect(notes[0]!.body).toContain('ended by notice');
        expect(notes[0]!.body).toContain('Try again from 2027-01-12');
        if (!later) await w.close();
      }
    });

    it('is owed in the notice of a member who withdrew, with the reason beside the mark', async () => {
      await open();
      expect(await withdraw(money() as never, w.mapping, member)).toMatchObject({ ok: true });
      const [ending] = await mail('membership-ending');
      expect(ending!.text).toContain('We owe you a refund of €30.00');
      expect((await attempt()).problem).toMatchObject({ code: REFUND_OWED, amount: '30.00', reason: WHY });
      expect((await told())[0]!.body).toContain('Try again from 2027-01-12');
    });

    it('is logged with the service’s code and reason, and nothing that says who', async () => {
      await open();
      answers = () => providerError('REFUND_REFUSED', "Refund to 'Mia Berg' (mia@example.com, DE89 3704 0044 0532 0130 00) refused by key sandbox_Zk3hT9aPq7LmN2xW8vR4: try again from 2027-01-12.");
      await cancelNow(money(), w.mapping, member, '15.00');
      const line = logs.find((one) => one.message === 'refund refused by the payment service')!;
      expect(line.fields).toMatchObject({ provider: 'demo', code: 'REFUND_REFUSED', said: expect.stringContaining('try again from 2027-01-12') });
      for (const secret of ['Mia', 'example.com', '3704', 'Zk3hT9']) expect(JSON.stringify(logs)).not.toContain(secret);
    });
  });
}

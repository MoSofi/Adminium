// SPDX-License-Identifier: MIT
/**
 * ONE RECEIPT PER PAYMENT, on SQLite, Postgres and MySQL, through the whole
 * server: a live payment is recorded by the server's own job, and the mails
 * the buyer gets are counted.
 *
 * An app that says it mails its own receipts (`receipt: "app"`) does so for an
 * order paid in full, for a payment towards a job, and for a membership's
 * period, whose row a later job moves to paid. Adminium leaves its own out
 * only for a payment the app really mailed about; where the app has no mail
 * for it, or its mail is switched off, has nobody to go to, is taken back or
 * is refused on its way out, Adminium's goes. A refund brings no receipt.
 */
import { jobsRepo, membershipsRepo, payableProfilesRepo, paymentAttemptsRepo, type PaymentAttempt } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { app as studio, periodPayable, type Doc } from '../../../packages/manifest/test/memberships-fixture.js';
import { OUTBOX_SEND_JOB_KIND } from '../src/outbox/sender.js';
import { sendPayLinkEmail } from '../src/payments/emails.js';
import { linkSealFromSecret, mintLink } from '../src/payments/links.js';
import { createPayableSources } from '../src/payments/payables.js';
import { createReceiptSender, PAYMENTS_RECEIPT_JOB, RECEIPT_LOOK_AFTER_MS, RECEIPT_LOOK_AGAIN_MS, RECEIPT_WAIT_MS } from '../src/payments/receipt-mail.js';
import { enqueueRecord } from '../src/payments/record.js';
import { requestRefund, type RefundDeps } from '../src/payments/refunds.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.13' }));

const DAY = 86_400_000;
const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength = 120) => ({ ref, type: 'text', maxLength, nullable: true });
const link = (ref: string, references: string) => ({ ref, type: 'fk', references, nullable: true });
const template = (key: string, subject: string) => ({ key, name: key, locales: { 'en-US': { subject, blocks: [{ block: 'email.text', data: { text: 'Thank you.' } }] } } });

/** The studio with orders, jobs paid in parts, and memberships: it mails its own receipt for each. */
function club(): Doc {
  const doc = studio();
  (doc['requiredSchema'] as Doc)['prefixed'] = true;
  const tables = (doc['requiredSchema'] as { tables: { ref: string; columns: Doc[] }[] }).tables;
  const due = (name: string) => [
    text('number', 40),
    text('email', 200),
    text('billing_email', 200),
    { ref: 'total', type: 'money', default: 0 },
    { ref: 'paid', type: 'money', nullable: true, rules: { rollup: { from: `${name}_payments`, via: `${name}_id`, sum: 'amount', balance: { column: 'balance', of: 'total' } } } },
    { ref: 'balance', type: 'money', nullable: true },
  ];
  const payments = (name: string) => ({
    ref: `${name}_payments`,
    columns: [id, link(`${name}_id`, `${name}s`), { ref: 'amount', type: 'money', default: 0 }, { ref: 'paid_on', type: 'date', nullable: true }, { ref: 'method', type: 'enum', enum: ['cash', 'online'], default: 'cash' }, { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true }, text('provider', 40), { ref: 'refunded', type: 'money', default: 0 }],
  });
  const payable = (name: string) => ({
    table: `${name}s`,
    label: 'number',
    amount: { column: 'total' },
    currency: { fixed: 'EUR' },
    due: { column: 'balance' },
    payments: { kind: 'table', table: `${name}_payments`, link: `${name}_id`, amount: 'amount', date: 'paid_on', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref', provider: 'provider', refunded: 'refunded' },
    customerEmail: 'billing_email',
    receipt: 'app',
  });
  tables.push(
    { ref: 'orders', columns: [id, ...due('order'), { ref: 'kind', type: 'enum', enum: ['goods', 'gift'], default: 'goods' }, { ref: 'status', type: 'enum', enum: ['paying', 'paid', 'cancelled'], default: 'paying' }] } as never,
    payments('order') as never,
    { ref: 'jobs', columns: [id, ...due('job')] } as never,
    payments('job') as never,
    {
      ref: 'messages',
      columns: [
        id,
        { ref: 'kind', type: 'enum', enum: ['order-paid', 'job-paid', 'period-paid'] },
        { ref: 'status', type: 'enum', enum: ['held', 'queued', 'sent', 'failed', 'skipped'], default: 'queued' },
        text('to_address', 254),
        link('order_id', 'orders'),
        link('job_id', 'jobs'),
        link('period_id', 'membership_periods'),
        text('error', 200),
        text('skip_reason', 40),
        { ref: 'sent_at', type: 'timestamptz', nullable: true },
        { ref: 'due', type: 'timestamptz', nullable: true },
      ],
    },
  );
  tables.find((one) => one.ref === 'membership_periods')!.columns.push(text('holder_email', 200));
  doc['payments'] = { payables: [periodPayable({ customerEmail: 'holder_email', receipt: 'app' }), { ...payable('order'), status: { column: 'status', paid: 'paid', from: ['paying'] } }, payable('job')] };
  const to = { recipient: { column: 'email' } };
  doc['outbox'] = {
    table: 'messages',
    columns: { kind: 'kind', status: 'status', to: 'to_address', error: 'error', skipReason: 'skip_reason', sentAt: 'sent_at', due: 'due' },
    links: { order: 'order_id', job: 'job_id', period: 'period_id' },
    recipient: { via: 'order_id', table: 'orders', email: 'email', name: 'number' },
    kinds: { 'order-paid': 'studio-order-paid', 'job-paid': 'studio-job-paid', 'period-paid': 'studio-period-paid' },
    classes: { 'order-paid': 'service', 'job-paid': 'service', 'period-paid': 'service' },
    producers: [
      { kind: 'order-paid', link: 'order_id', onChange: { table: 'orders', column: 'status', to: 'paid', where: { column: 'kind', eq: 'goods' } }, holdSeconds: 5, dropWhen: [{ column: 'status', eq: 'cancelled', reason: 'no-longer-needed' }], ...to },
      { kind: 'job-paid', link: 'job_id', onCreate: { table: 'job_payments', via: 'job_id' }, ...to },
      { kind: 'period-paid', link: 'period_id', onChange: { table: 'membership_periods', column: 'state', to: 'paid', where: { column: 'kind', eq: 'period' } }, recipient: { column: 'holder_email' } },
    ],
  };
  doc['emailTemplates'] = [template('studio-order-paid', 'Your order is paid'), template('studio-job-paid', 'Your job is paid'), template('studio-period-paid', 'Your membership is paid')];
  return doc;
}

const ADMINIUM = 'payment-receipt';

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`one receipt per payment [${dialect}]`, () => {
    let s: WholeServer;
    let n = 0;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const attempts = () => paymentAttemptsRepo(s.meta);
    const refOf = (table: string, key: number) => ({ kind: 'profile' as const, connectionId: s.connectionId, tableName: s.t(table), rowKey: String(key) });
    const sources = () => createPayableSources({ meta: s.meta, manager: s.manager });
    /** Every mail waiting or gone since asked last, as its template and who it went to. */
    const mails = async () => (await s.emails()).map((mail) => `${mail.templateKey} → ${mail.to}`).sort();

    /** A live payment the service took, its record job queued as the service's event queues it. */
    async function pays(table: string, key: number, amount: string, linkId: string | null = null): Promise<PaymentAttempt> {
      n += 1;
      const attempt = (await attempts().create({ provider: 'payments-stripe', mode: 'live', accountId: 'acct', payable: refOf(table, key), payableLabel: `P-${String(key)}`, amount, currency: 'EUR', linkId, nonce: `one-${dialect}-${String(n)}`.padEnd(22, 'x'), createdBy: null }))!;
      await attempts().move(attempt.id, 'open', { providerRef: `cs_one_${dialect}_${String(n)}` });
      await attempts().move(attempt.id, 'succeeded', { takenAmount: amount, takenCurrency: 'EUR', paymentRef: `pi_one_${dialect}_${String(n)}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
      await enqueueRecord((input) => jobsRepo(s.meta).enqueue(input), attempt.id);
      return (await attempts().byId(attempt.id))!;
    }
    /** An order of Ada's, billed to her too; `email` is where the app writes, `billing_email` where Adminium does. */
    async function order(key: number, over: { email?: string | null; kind?: string } = {}): Promise<number> {
      const email = over.email === undefined ? "'ada@crumbandco.de'" : over.email === null ? 'NULL' : `'${over.email}'`;
      await s.rows(`INSERT INTO ${real('orders')} (id, number, email, billing_email, total, balance, kind, status) VALUES (${String(key)}, 'O-${String(key)}', ${email}, 'ada@crumbandco.de', 7.00, 7.00, '${over.kind ?? 'goods'}', 'paying')`);
      return key;
    }
    /** Recorded, and the app's mails made; none gone that waits its few seconds, and no later look taken. */
    const recorded = () => s.jobs({ except: [PAYMENTS_RECEIPT_JOB] });
    /** Then the app's waiting mails go, and a look is taken a minute later. */
    async function goes(): Promise<void> {
      await recorded();
      await s.rows(`UPDATE ${real('messages')} SET due = '2026-01-01 00:00:00' WHERE status = 'queued'`);
      await jobsRepo(s.meta).enqueue({ kind: OUTBOX_SEND_JOB_KIND, payload: { app: 'studio' }, dedupeKey: `${OUTBOX_SEND_JOB_KIND}:studio` });
      await recorded();
      await s.jobs();
    }
    const messages = async (column: string, key: number) => (await s.rows(`SELECT status FROM ${real('messages')} WHERE ${column} = ${String(key)}`)).map((row) => String(row['status']));
    /** A pay-link member with a period due, written in the app and in Adminium. */
    async function period(key: number, kind: 'period' | 'fee' = 'period'): Promise<number> {
      const now = Date.now();
      await s.rows(`INSERT INTO ${real('customers')} (id, name, email) VALUES (${String(key)}, 'Mia', 'mia-${String(key)}@crumbandco.de')`);
      await s.rows(`INSERT INTO ${real('memberships')} (id, customer_id, email, plan_id, status, way) VALUES (${String(key)}, ${String(key)}, 'mia-${String(key)}@crumbandco.de', 7, 'past_due', 'link')`);
      await s.rows(`INSERT INTO ${real('membership_periods')} (id, membership_id, kind, starts_on, ends_on, amount, due, state, holder_email) VALUES (${String(key)}, ${String(key)}, '${kind}', '2026-12-01', '2026-12-31', 30.00, 30.00, 'due', 'mia-${String(key)}@crumbandco.de')`);
      const started = await membershipsRepo(s.meta).start({ connectionId: s.connectionId, appKey: 'studio', membersTable: s.t('memberships'), memberKey: String(key), customerKey: String(key), way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'past_due' });
      if (!started.ok) throw new Error('slot');
      await membershipsRepo(s.meta).addPeriod({ membershipId: started.membership.id, kind, attemptId: null, providerRef: null, periodKey: String(key), amount: '30.00', currency: 'EUR', startsAt: now, endsAt: now + 30 * DAY, state: 'due' });
      return key;
    }

    beforeAll(async () => {
      s = await wholeServer(dialect, club(), { smtp: true });
      await s.meta.db.updateTable('adminium_connections').set({ currency: 'EUR' }).where('id', '=', s.connectionId).execute();
      await s.rows(`INSERT INTO ${real('membership_plans')} (id, name, price, period, period_count) VALUES (7, 'Monthly', 30.00, 'month', 1)`);
      for (const profile of await payableProfilesRepo(s.meta).list(s.connectionId)) await payableProfilesRepo(s.meta).update(profile.id, { enabled: true });
    }, 180_000);
    beforeEach(async () => {
      await s.jobs({ all: true });
      await s.emails();
    });
    afterAll(async () => {
      await s?.close();
    });

    it('for an order paid in full', async () => {
      await pays('orders', await order(1), '7.00');
      await goes();
      expect(await mails()).toEqual(['studio-order-paid → ada@crumbandco.de']);
    });

    it('for an order paid through a pay link staff sent', async () => {
      const key = await order(2);
      const minted = await mintLink(s.meta, linkSealFromSecret(TEST_SECRET), { payable: refOf('orders', key), mode: 'live', createdBy: s.ids['owner']! });
      expect(await sendPayLinkEmail({ meta: s.meta, secret: TEST_SECRET, sources: sources() }, { link: minted.link, url: 'https://pay.crumbandco.de/pay/x' })).toMatchObject({ sent: true });
      expect(await mails()).toEqual(['payment-link → ada@crumbandco.de']);
      await pays('orders', key, '7.00', minted.link.id);
      await goes();
      expect(await mails()).toEqual(['studio-order-paid → ada@crumbandco.de']);
    });

    it('for each payment towards a job: the app mails once about a job, so the next one is told by Adminium', async () => {
      await s.rows(`INSERT INTO ${real('jobs')} (id, number, email, billing_email, total, balance) VALUES (3, 'J-3', 'bo@crumbandco.de', 'bo@crumbandco.de', 9.00, 9.00)`);
      await pays('jobs', 3, '4.00');
      await goes();
      expect(await mails()).toEqual(['studio-job-paid → bo@crumbandco.de']);
      await new Promise((resolve) => setTimeout(resolve, 2_200));
      await pays('jobs', 3, '5.00');
      await goes();
      expect(await mails()).toEqual([`${ADMINIUM} → bo@crumbandco.de`]);
    });

    it("for a membership's period, whose row a later job moves to paid", async () => {
      await pays('membership_periods', await period(4), '30.00');
      await goes();
      expect((await s.rows(`SELECT state FROM ${real('membership_periods')} WHERE id = 4`))[0]).toMatchObject({ state: 'paid' });
      expect(await mails()).toEqual(['studio-period-paid → mia-4@crumbandco.de']);
    });

    it('and none for a refund', async () => {
      const attempt = await pays('orders', await order(5), '7.00');
      await goes();
      expect(await mails()).toHaveLength(1);
      const provider = { refund: async (input: { paymentRef: string; amount: string; currency: string }) => ({ ok: true as const, ref: 're_5', paymentRef: input.paymentRef, status: 'succeeded' as const, amount: input.amount, currency: input.currency, failureMessage: null }) };
      const deps: RefundDeps = { meta: s.meta, sources: sources(), providerFor: async () => ({ ok: true, provider }) as never, enqueue: async () => undefined, app: s.app };
      expect(await requestRefund(deps, { attemptId: attempt.id, amount: '7.00', reason: 'other', note: null, key: `one-refund-${dialect}-0123456789`, requestedBy: null })).toMatchObject({ ok: true, refund: { state: 'succeeded' } });
      expect(Number((await s.rows(`SELECT refunded FROM ${real('order_payments')} WHERE order_id = 5`))[0]!['refunded'])).toBe(7);
      await goes();
      expect(await mails()).toEqual([]);
    });

    it("Adminium's at once, where the app has no mail for the payment", async () => {
      // An order of a kind the app mails nothing about, one the app has no address for, and one while its mail is switched off.
      await pays('orders', await order(10, { kind: 'gift' }), '7.00');
      await recorded();
      expect(await mails()).toEqual([`${ADMINIUM} → ada@crumbandco.de`]);
      await pays('orders', await order(11, { email: null }), '7.00');
      await recorded();
      expect(await messages('order_id', 11)).toEqual(['skipped']);
      expect(await mails()).toEqual([`${ADMINIUM} → ada@crumbandco.de`]);

      const templates = async (enabled: boolean) => void (await s.meta.db.updateTable('adminium_email_templates').set({ enabled: (s.meta.dialect === 'sqlite' ? Number(enabled) : enabled) as never }).where('key', '=', 'studio-order-paid').execute());
      await templates(false);
      onTestFinished(() => templates(true));
      await pays('orders', await order(12), '7.00');
      await recorded();
      expect(await mails()).toEqual([`${ADMINIUM} → ada@crumbandco.de`]);
      await goes();
      expect(await messages('order_id', 12)).toEqual(['failed']);
      expect(await mails()).toEqual([]);
    });

    it("Adminium's a minute later, where the app's mail was queued and did not go", async () => {
      // Taken back before it went: the order was cancelled in its first seconds.
      await pays('orders', await order(13), '7.00');
      await recorded();
      expect(await messages('order_id', 13)).toEqual(['queued']);
      expect(await mails()).toEqual([]);
      await s.rows(`UPDATE ${real('orders')} SET status = 'cancelled' WHERE id = 13`);
      await goes();
      expect(await messages('order_id', 13)).toEqual(['skipped']);
      expect(await mails()).toEqual([`${ADMINIUM} → ada@crumbandco.de`]);
      // Refused on its way out: an address nothing is sent to.
      await pays('orders', await order(14, { email: 'ada@example.com' }), '7.00');
      await goes();
      expect(await messages('order_id', 14)).toEqual(['skipped']);
      expect(await mails()).toEqual([`${ADMINIUM} → ada@crumbandco.de`]);
      // A joining fee: its row moves to paid by the later job, and the app mails about periods only.
      await pays('membership_periods', await period(15, 'fee'), '30.00');
      await recorded();
      expect(await mails()).toEqual([]);
      await goes();
      expect(await mails()).toEqual([`${ADMINIUM} → mia-15@crumbandco.de`]);
    });

    it("waits while the app's mail waits, a day at most, and never doubles one it could not look for", async () => {
      const attempt = await pays('orders', await order(16), '7.00');
      await recorded();
      const done = (await attempts().byId(attempt.id))!;
      const looks: number[] = [];
      let sent = 0;
      let clock = done.recordedAt!;
      const live = () => (s.app as unknown as { outbox: { live: () => Promise<never[]> } }).outbox.live();
      const sender = (outboxes: () => Promise<never[]> = live) =>
        createReceiptSender({
          meta: s.meta,
          sources: sources(),
          outboxes,
          secret: TEST_SECRET,
          now: () => clock,
          enqueue: async (input) => looks.push(input.runAt! - clock),
          receipt: async () => (sent += 1),
        });
      await sender().recorded(done);
      expect(await sender().look(attempt.id)).toBe('waiting');
      await sender(async () => Promise.reject(new Error('its database is away'))).recorded(done);
      expect(looks).toEqual([RECEIPT_LOOK_AFTER_MS, RECEIPT_LOOK_AGAIN_MS, RECEIPT_LOOK_AFTER_MS]);
      expect(sent).toBe(0);
      clock += RECEIPT_WAIT_MS;
      expect(await sender().look(attempt.id)).toBe('adminium');
      expect(sent).toBe(1);
      expect(await sender().look('pat_unknown')).toBe('gone');
      // The mail goes: a look finds the buyer has it, and Adminium's own is not sent.
      await goes();
      expect(await sender().look(attempt.id)).toBe('app');
      expect(await mails()).toEqual(['studio-order-paid → ada@crumbandco.de']);
      expect(sent).toBe(1);
    });

    it("leaves an app that asks for Adminium's receipt with that one beside its own mail", async () => {
      const profiles = payableProfilesRepo(s.meta);
      const profile = (await profiles.byTable(s.connectionId, s.t('orders')))!;
      await profiles.update(profile.id, { mapping: { ...profile.mapping!, receipt: 'engine' } as never });
      onTestFinished(async () => void (await profiles.update(profile.id, { mapping: profile.mapping as never })));
      await pays('orders', await order(17), '7.00');
      await goes();
      expect(await mails()).toEqual([`${ADMINIUM} → ada@crumbandco.de`, 'studio-order-paid → ada@crumbandco.de']);
    });
  });
}

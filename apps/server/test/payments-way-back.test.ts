// SPDX-License-Identifier: MIT
/**
 * BACK FROM THE PAYMENT SERVICE, on SQLite, Postgres and MySQL, through the
 * whole server.
 *
 * Somebody pays an app's order and lands on "Thank you": the answer that page
 * reads names the way back into the app (its own customer address and the path
 * its payable names), whatever became of the payment. Only ever an address
 * the app is served on: the one the operator set, or, for a signed-in person
 * trying a test payment, a path on the host they are on. The request's `Host`
 * is never written into it.
 *
 * The same answer says whether a receipt goes out by email: not known until
 * the payment is written down, then what was really queued — Adminium's own,
 * or the app's where the app sends its receipts itself or the payment is a
 * test. Never yes for a mail to the business, one that waits for a person,
 * one from before the payment, or with no mail server to send it.
 */
import { paymentAttemptsRepo, payableProfilesRepo, settingsRepo, type PaymentAttempt } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';

import type { LiveOutbox } from '../src/outbox/producers.js';
import { createReceiptMail, RECEIPT_SETTLES_MS } from '../src/payments/receipt-mail.js';
import { createPayableSources } from '../src/payments/payables.js';
import { recordAttempt } from '../src/payments/record.js';
import { solveProof } from '../src/public-api/proof.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.3.63' }));

const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength = 120) => ({ ref, type: 'text', maxLength, nullable: true });
const template = (key: string, subject: string) => ({ key, name: key, locales: { 'en-US': { subject, blocks: [{ block: 'email.text', data: { text: 'Thank you.' } }] } } });

/** An order paid online, and a job whose payable names no way back. */
function counter(): Record<string, unknown> {
  const money = (link: string) => ({ kind: 'table', table: `${link}_payments`, link: `${link}_id`, amount: 'amount', date: 'paid_on', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref', provider: 'provider' });
  const due = (link: string) => [
    text('number', 40),
    text('email', 200),
    { ref: 'total', type: 'money', default: 0 },
    { ref: 'paid', type: 'money', nullable: true, rules: { rollup: { from: `${link}_payments`, via: `${link}_id`, sum: 'amount', balance: { column: 'balance', of: 'total' } } } },
    { ref: 'balance', type: 'money', nullable: true },
  ];
  const payments = (link: string, parent: string) => ({
    ref: `${link}_payments`,
    columns: [id, { ref: `${link}_id`, type: 'fk', references: parent }, { ref: 'amount', type: 'money', default: 0 }, { ref: 'paid_on', type: 'date', nullable: true }, { ref: 'method', type: 'enum', enum: ['cash', 'online'], default: 'cash' }, { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true }, text('provider', 40)],
  });
  const payable = (table: string, link: string) => ({ table, label: 'number', amount: { column: 'total' }, currency: { fixed: 'EUR' }, due: { column: 'balance' }, payments: money(link), customerEmail: 'email' });
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'counter',
    name: 'Counter',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.counter.desc', fallback: 'A counter.' },
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: '0.3.62', engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'counter', label: { 'en-US': 'Counter' }, order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'settings', columns: [id, text('name', 80), text('email', 200)] },
        { ref: 'orders', columns: [id, ...due('order'), { ref: 'status', type: 'enum', enum: ['paying', 'placed'], default: 'placed' }], states: { column: 'status', initial: 'placed', starts: ['paying'], moves: { paying: ['placed'], placed: [] } } },
        payments('order', 'orders'),
        { ref: 'jobs', columns: [id, ...due('job')] },
        payments('job', 'jobs'),
        {
          ref: 'messages',
          columns: [
            id,
            { ref: 'kind', type: 'enum', enum: ['order-paid', 'staff-order'] },
            { ref: 'status', type: 'enum', enum: ['held', 'queued', 'sent', 'failed', 'skipped'], default: 'queued' },
            text('to_address', 254),
            { ref: 'order_id', type: 'fk', references: 'orders', nullable: true },
            { ref: 'payment_id', type: 'fk', references: 'order_payments', nullable: true },
            text('error', 200),
            text('skip_reason', 40),
            { ref: 'sent_at', type: 'timestamptz', nullable: true },
          ],
        },
      ],
    },
    pages: [{ ref: 'counter-orders', template: 'page-crud', title: { key: 't.orders', fallback: 'Orders' }, nav: { group: 'counter', icon: 'list', order: 1 }, bindings: { rows: 'orders' } }],
    outbox: {
      table: 'messages',
      columns: { kind: 'kind', status: 'status', to: 'to_address', error: 'error', skipReason: 'skip_reason', sentAt: 'sent_at' },
      links: { order: 'order_id', payment: 'payment_id' },
      recipient: { via: 'order_id', table: 'orders', email: 'email', name: 'number' },
      settings: { table: 'settings', name: 'name' },
      kinds: { 'order-paid': 'counter-order-paid', 'staff-order': 'counter-staff-order' },
      classes: { 'order-paid': 'service', 'staff-order': 'service' },
      producers: [
        { kind: 'order-paid', link: 'order_id', onChange: { table: 'orders', column: 'status', to: 'placed' } },
        { kind: 'staff-order', link: 'order_id', onChange: { table: 'orders', column: 'status', to: 'placed' }, recipient: { setting: { table: 'settings', column: 'email' } } },
      ],
    },
    emailTemplates: [template('counter-order-paid', 'Order {{order.number}} is paid'), template('counter-staff-order', 'A new order')],
    payments: {
      payables: [
        { ...payable('orders', 'order'), status: { column: 'status', paid: 'placed', from: ['paying'] }, returnTo: '/orders', receipt: 'app' },
        payable('jobs', 'job'),
      ],
    },
    frontends: [
      { side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } },
      { side: 'customer', kind: 'spa', entry: 'index.html' },
    ],
  };
}

interface Told {
  state: string;
  back?: { url: string; app: string } | null;
  attempt: { receiptSent: boolean | null } | null;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`back from the payment service [${dialect}]`, () => {
    let s: WholeServer;
    let n = 0;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const attempts = () => paymentAttemptsRepo(s.meta);
    const refOf = (table: string, key: unknown) => ({ kind: 'profile' as const, connectionId: s.connectionId, tableName: s.t(table), rowKey: String(key) });
    const call = (method: 'GET' | 'POST', url: string, host: string, payload?: unknown, headers: Record<string, string> = {}) =>
      s.app.inject({ method, url, headers: { cookie: s.cookie['owner']!, host, ...headers }, ...(payload === undefined ? {} : { payload: payload as never }) });

    /** An order made in a rehearsal and taken to the demo service's page; what became of it there; and the page the buyer comes back to. */
    async function pays(table: 'orders' | 'jobs', action: 'succeeds' | 'fails' | 'leave', host = 'admin.crumbandco.test'): Promise<{ key: number; attempt: PaymentAttempt; back: (at?: string) => Promise<Told> }> {
      n += 1;
      const made = await s.make('owner', table, { number: `R-${String(n)}`, email: 'mo@crumbandco.de', total: '7.00', balance: '7.00', ...(table === 'orders' ? { status: 'paying' } : {}) });
      expect(said(made), made.body).toBe('ok');
      const key = Number((made.json() as { data: { id: unknown } }).data.id);
      const link = await call('POST', '/api/v1/payments/links', host, refOf(table, key));
      expect(said(link), link.body).toBe('ok');
      const token = (link.json() as { data: { link: { url: string } } }).data.link.url.split('/pay/')[1]!;
      const challenge = (await call('GET', `/pay/api/${token}/challenge`, host)).json() as { id: string; salt: string; difficulty: number };
      const started = await call('POST', `/pay/api/${token}/checkout`, host, { source: 'demo' }, { 'x-adminium-proof': `${challenge.id}.${solveProof(challenge.salt, challenge.difficulty)}` });
      expect(started.statusCode, started.body).toBe(200);
      expect((started.json() as { url?: string }).url, started.body).toContain('/pay/demo/');
      const [attempt] = await attempts().forPayable(refOf(table, key), 1);
      expect(said(await call('POST', `/pay/api/demo/${attempt!.id}`, host, { action }))).toBe('ok');
      return { key, attempt: attempt!, back: async (at = host) => (await call('GET', `/pay/api/back/${attempt!.nonce}`, at)).json() as Told };
    }

    /** A live payment the service took for an order. */
    async function taken(key: number): Promise<PaymentAttempt> {
      n += 1;
      const attempt = (await attempts().create({ provider: 'payments-stripe', mode: 'live', accountId: 'acct', payable: refOf('orders', key), payableLabel: 'C', amount: '7.00', currency: 'EUR', linkId: null, nonce: `back-${dialect}-${String(n)}`.padEnd(22, 'x'), createdBy: null }))!;
      await attempts().move(attempt.id, 'open', { providerRef: `cs_back_${dialect}_${String(n)}` });
      await attempts().move(attempt.id, 'succeeded', { takenAmount: '7.00', takenCurrency: 'EUR', paymentRef: `pi_back_${dialect}_${String(n)}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
      return (await attempts().byId(attempt.id))!;
    }
    const sources = () => createPayableSources({ meta: s.meta, manager: s.manager });
    const outboxes = async (): Promise<LiveOutbox[]> => (s.app as unknown as { outbox: { live: () => Promise<LiveOutbox[]> } }).outbox.live();
    const receipt = (attempt: PaymentAttempt, over: { boxes?: () => Promise<LiveOutbox[]>; now?: () => number } = {}) => createReceiptMail({ meta: s.meta, sources: sources(), outboxes: over.boxes ?? outboxes, secret: TEST_SECRET, now: over.now ?? (() => Date.now() + RECEIPT_SETTLES_MS + 1) })(attempt);

    beforeAll(async () => {
      s = await wholeServer(dialect, counter(), { smtp: true });
      await s.rows(`INSERT INTO ${real('settings')} (id, name, email) VALUES (1, 'Counter', 'desk@crumbandco.de')`);
      // The person rehearsing is mailed at an address the sender would really mail.
      await s.meta.db.updateTable('adminium_users').set({ email: 'rehearsal-owner@crumbandco.de' }).where('id', '=', s.ids['owner']!).execute();
      for (const profile of await payableProfilesRepo(s.meta).list(s.connectionId)) await payableProfilesRepo(s.meta).update(profile.id, { enabled: true });
      expect(said(await s.send('owner', 'PUT', '/api/v1/payments/rehearsal', { on: true }))).toBe('ok');
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('names the way back into the app once paid, on a server with no public address set, and says of the receipt what is known', async () => {
      const paid = await pays('orders', 'succeeds');
      // The service said yes; the payment is not written down yet, so neither is the app's mail about it.
      const first = await paid.back();
      expect(first).toMatchObject({ state: 'paid', back: { url: '/apps/counter/customer/orders', app: 'Counter' }, attempt: { receiptSent: null } });
      await s.jobs();
      // Written down: the app's own mail went to the person rehearsing.
      expect((await s.emails()).map((mail) => [mail.to, mail.subject])).toContainEqual(['rehearsal-owner@crumbandco.de', `[TEST] Order R-${String(n)} is paid`]);
      expect(await paid.back()).toMatchObject({ state: 'paid', back: { url: '/apps/counter/customer/orders' }, attempt: { receiptSent: true } });
    });

    it('names it for a payment that failed and one that was left, and none where the app names no way back', async () => {
      const failed = await (await pays('orders', 'fails')).back();
      expect(failed.state).not.toBe('paid');
      expect(failed.back).toEqual({ url: '/apps/counter/customer/orders', app: 'Counter' });
      expect(await (await pays('orders', 'leave')).back()).toMatchObject({ state: 'cancelled', back: { url: '/apps/counter/customer/orders' } });
      const job = await pays('jobs', 'succeeds');
      expect(await job.back()).toMatchObject({ state: 'paid', back: null });
      // No mail of the app's is about a job: once written down, the answer is no.
      await s.jobs();
      expect(await receipt((await attempts().byId(job.attempt.id))!)).toBe(false);
    });

    it("stays on the host a test payment is made on: the app's own there, the operator's address on a host of something else, never the Host header's", async () => {
      await settingsRepo(s.meta).set('surfaces.domains', { 'shop.crumbandco.de': { appKey: 'counter', side: 'customer' }, 'desk.crumbandco.de': { appKey: 'counter', side: 'staff' } } as never);
      onTestFinished(async () => {
        await settingsRepo(s.meta).set('surfaces.domains', {} as never);
      });
      const paid = await pays('orders', 'succeeds');
      const url = async (host: string) => (await paid.back(host)).back?.url;
      expect(await url('admin.crumbandco.test')).toBe('/apps/counter/customer/orders');
      expect(await url('evil.example')).toBe('/apps/counter/customer/orders');
      expect(await url('SHOP.crumbandco.de:443')).toBe('/orders');
      expect(await url('desk.crumbandco.de')).toBe('https://shop.crumbandco.de/orders');
    });

    it('says a receipt is coming for a live payment of an app that mails its own, and only for a mail that is that receipt', async () => {
      const key = 900;
      await s.rows(`INSERT INTO ${real('orders')} (id, number, email, total, balance, status) VALUES (${String(key)}, 'C-900', 'ada@crumbandco.de', 7.00, 7.00, 'paying')`);
      const attempt = await taken(key);
      expect(await receipt(attempt)).toBeNull();
      expect(await recordAttempt({ meta: s.meta, sources: sources(), app: s.app }, attempt.id)).toMatchObject({ state: 'recorded' });
      const recorded = (await attempts().byId(attempt.id))!;
      const statuses = async () => (await s.rows(`SELECT kind, status FROM ${real('messages')} WHERE order_id = ${String(key)} ORDER BY kind`)).map((row) => `${String(row['kind'])} ${String(row['status'])}`);
      // Queued and not gone yet: on its way, unless there is no mail server to take it.
      await vi.waitFor(async () => expect(await statuses()).toEqual(['order-paid queued', 'staff-order queued']));
      expect(await receipt(recorded)).toBe(true);
      expect(await s.mailOff(() => receipt(recorded))).toBe(false);
      await s.jobs();
      expect(await statuses()).toEqual(['order-paid sent', 'staff-order sent']);
      expect(await receipt(recorded)).toBe(true);
      // Gone, so it stays true with the mail server taken away since.
      expect(await s.mailOff(() => receipt(recorded))).toBe(true);
      // A mail from before this payment began is not its receipt.
      expect(await receipt({ ...recorded, createdAt: Date.now() + 60_000 })).toBe(false);

      // Told to the business, or waiting for a person: no receipt of the buyer's.
      const [box] = await outboxes();
      const [toBuyer, toDesk] = box!.definition.producers!;
      const only = (producers: unknown[]) => ({ boxes: async () => [{ ...box!, definition: { ...box!.definition, producers: producers as never } }] });
      expect(await receipt(recorded, only([toBuyer]))).toBe(true);
      expect(await receipt(recorded, only([toDesk]))).toBe(false);
      expect(await receipt(recorded, only([{ ...toBuyer!, hold: true }]))).toBe(false);
      expect(await receipt(recorded, only([{ ...toBuyer!, onChange: { table: s.t('orders'), column: 'status', to: 'paying' } }]))).toBe(false);
      // A mail made by the payment's own row, about the order or about that row.
      const onPayment = { table: s.t('order_payments') };
      expect(await receipt(recorded, only([{ kind: 'order-paid', link: 'order_id', onCreate: { ...onPayment, via: 'order_id' } }]))).toBe(true);
      expect(await receipt(recorded, only([{ kind: 'order-paid', link: 'payment_id', onCreate: onPayment }]))).toBe(false);
      await s.rows(`UPDATE ${real('messages')} SET payment_id = (SELECT id FROM ${real('order_payments')} WHERE order_id = ${String(key)}) WHERE order_id = ${String(key)} AND kind = 'order-paid'`);
      expect(await receipt(recorded, only([{ kind: 'order-paid', link: 'payment_id', onCreate: onPayment }]))).toBe(true);

      // An app that leaves its receipts to Adminium: its own mail about a live payment is not one.
      const profiles = payableProfilesRepo(s.meta);
      const profile = (await profiles.byTable(s.connectionId, s.t('orders')))!;
      const { receipt: _own, ...engine } = profile.mapping!;
      await profiles.update(profile.id, { mapping: engine as never });
      onTestFinished(async () => void (await profiles.update(profile.id, { mapping: profile.mapping as never })));
      expect(await receipt(recorded)).toBe(false);
      // …asked in the moment it was written down, while Adminium's own is being queued: not known yet.
      expect(await receipt(recorded, { now: () => recorded.recordedAt! + 100 })).toBeNull();
    });
  });
}

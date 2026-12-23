// SPDX-License-Identifier: MIT
/**
 * THE MAIL ABOUT WHAT ADMINIUM MAKES OUT OF A REHEARSAL, on SQLite, Postgres
 * and MySQL.
 *
 * A payments manager tries a studio's bookings out. A fee for a late cancel,
 * the call a rule books on it, the payment and its refund are written by
 * nobody's hand, and each is the rehearsal's as the booking is: its mail goes
 * to the person rehearsing, marked TEST, and to nobody the row names.
 *
 * The other way round nothing moves: a real booking's fee is a real one while
 * somebody rehearses, a fee of the app's sample data mails nobody, and a row
 * two people's rehearsals have a part in mails neither.
 */
import { providerError } from '@adminium/add-on-contracts';
import { automationsRepo, jobsRepo, paymentAttemptsRepo, refundsRepo, settingsRepo, type AutomationTriggerEvent } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { listRuleMadeRow, sampleListsNaming } from '../src/apps/sample-ledger.js';
import { walkRule } from '../src/automations/runner.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import type { EmailTransport } from '../src/email/types.js';
import { OUTBOX_SEND_JOB_KIND } from '../src/outbox/sender.js';
import { createPayableSources } from '../src/payments/payables.js';
import { PAYMENTS_AUTO_REFUND_JOB } from '../src/payments/refund-moves.js';
import { settleRefund } from '../src/payments/refunds.js';
import { heardRefundFailed } from '../src/payments/withdrawals.js';
import { PAYMENTS_RECORD_JOB } from '../src/payments/record.js';
import { noteRehearsalRow, rehearsalRowMaker } from '../src/payments/rehearsal-state.js';
import { runTimedMoves } from '../src/states/timed-moves.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.11' }));

const id = { ref: 'id', type: 'int', role: 'pk' };
const en = (text: string) => ({ 'en-US': text });
const text = (ref: string, maxLength = 120) => ({ ref, type: 'text', maxLength, nullable: true });
const fk = (ref: string, references: string, nullable = true) => ({ ref, type: 'fk', references, nullable });
const money = (ref: string) => ({ ref, type: 'money', default: 0 });
const KINDS = ['booked', 'fee', 'fee-asked', 'missed', 'call', 'paid', 'refunded'] as const;

function studio(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'studio',
    name: 'Studio',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.studio.desc', fallback: 'A studio.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.4.6', engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'studio', label: en('Studio'), order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'settings', columns: [id, text('name', 80)] },
        { ref: 'people', keyField: 'name', columns: [id, text('name', 80), text('email', 200)] },
        {
          ref: 'bookings',
          keyField: 'number',
          columns: [
            id,
            text('number', 40),
            fk('person_id', 'people'),
            text('write_to', 200),
            { ref: 'late', type: 'enum', enum: ['no', 'yes'], default: 'no' },
            money('total'),
            { ref: 'paid', type: 'money', nullable: true, rules: { rollup: { from: 'booking_payments', via: 'booking_id', sum: 'amount', balance: { column: 'balance', of: 'total' } } } },
            { ref: 'balance', type: 'money', nullable: true },
            { ref: 'status', type: 'enum', enum: ['paying', 'placed'], default: 'paying' },
            { ref: 'ends_at', type: 'timestamptz', nullable: true },
            { ref: 'turnout', type: 'enum', enum: ['planned', 'missed'], default: 'planned' },
          ],
          // Nobody came: the clock says so once it is over.
          states: { column: 'turnout', initial: 'planned', moves: { planned: ['missed'], missed: [] }, timed: [{ from: 'planned', to: 'missed', at: { column: 'ends_at' } }] },
        },
        // Made by Adminium when a booking is cancelled late (`issues`).
        { ref: 'fees', columns: [id, fk('booking_id', 'bookings'), fk('person_id', 'people'), { ref: 'state', type: 'enum', enum: ['waiting', 'unpaid'], default: 'waiting' }] },
        // Made by a rule: one that names the fee, and one that names nothing.
        { ref: 'calls', columns: [id, fk('fee_id', 'fees'), fk('person_id', 'people')] },
        { ref: 'reminders', columns: [id, text('about', 80)] },
        {
          ref: 'booking_payments',
          columns: [id, fk('booking_id', 'bookings'), money('amount'), { ref: 'paid_on', type: 'date', nullable: true }, { ref: 'method', type: 'enum', enum: ['cash', 'online'], default: 'cash' }, { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true }],
        },
        {
          ref: 'refunds',
          columns: [id, fk('payment_id', 'booking_payments'), money('amount'), { ref: 'method', type: 'enum', enum: ['cash', 'online'], default: 'cash' }, { ref: 'provider_ref', type: 'text', maxLength: 255, nullable: true }, { ref: 'refund_state', type: 'text', maxLength: 16, nullable: true }],
        },
        {
          ref: 'messages',
          columns: [
            id,
            { ref: 'kind', type: 'enum', enum: [...KINDS] },
            { ref: 'status', type: 'enum', enum: ['held', 'queued', 'sent', 'failed', 'skipped'], default: 'queued' },
            text('to_address', 254),
            fk('person_id', 'people'),
            fk('booking_id', 'bookings'),
            fk('fee_id', 'fees'),
            fk('call_id', 'calls'),
            fk('payment_id', 'booking_payments'),
            fk('refund_id', 'refunds'),
            { ref: 'due_at', type: 'timestamptz', nullable: true },
            text('error', 200),
            text('skip_reason', 40),
            { ref: 'sent_at', type: 'timestamptz', nullable: true },
          ],
        },
      ],
    },
    roles: [{ key: 'manager', name: 'Manager', permissions: ['app:@:staff', 'table:@bookings:read', 'page:@studio-bookings:view'] }],
    pages: [{ ref: 'studio-bookings', template: 'page-crud', title: { key: 't.bookings', fallback: 'Bookings' }, nav: { group: 'studio', icon: 'list', order: 1 }, bindings: { rows: 'bookings' } }],
    issues: [{ key: 'fee', when: { table: 'bookings', column: 'late', to: ['yes'] }, make: 'fees', link: 'booking_id', values: { person_id: { from: 'person_id' } } }],
    automations: [
      {
        key: 'call',
        name: en('A fee: a call and a reminder'),
        enabled: true,
        trigger: { kind: 'record', event: 'created', table: 'fees' },
        graph: {
          version: 1,
          nodes: [
            { id: 't', kind: 'trigger', title: 'When' },
            { id: 'call', kind: 'action', title: 'call', action: { kind: 'record.create', table: 'calls', values: { fee_id: '{{record.id}}', person_id: '{{record.person_id}}' } } },
            { id: 'reminder', kind: 'action', title: 'reminder', action: { kind: 'record.create', table: 'reminders', values: { about: 'Fee {{record.id}}' } } },
          ],
        },
      },
      {
        // Switched off: the test walks it by hand, with a transport that keeps what it is handed.
        key: 'write',
        name: en('A booking to write about'),
        enabled: false,
        trigger: { kind: 'record', event: 'updated', table: 'bookings' },
        graph: {
          version: 1,
          nodes: [
            { id: 't', kind: 'trigger', title: 'When' },
            { id: 'member', kind: 'action', title: 'member', action: { kind: 'email', templateKey: 'studio-written', to: { kind: 'field', column: 'write_to' }, class: 'service' } },
            { id: 'office', kind: 'action', title: 'office', action: { kind: 'email', templateKey: 'studio-written', to: { kind: 'fixed' } } },
          ],
        },
      },
    ],
    outbox: {
      table: 'messages',
      columns: { kind: 'kind', status: 'status', to: 'to_address', due: 'due_at', error: 'error', skipReason: 'skip_reason', sentAt: 'sent_at' },
      links: { person: 'person_id', booking: 'booking_id', fee: 'fee_id', call: 'call_id', payment: 'payment_id', refund: 'refund_id' },
      recipient: { via: 'person_id', table: 'people', email: 'email', name: 'name' },
      settings: { table: 'settings', name: 'name' },
      kinds: Object.fromEntries(KINDS.map((kind) => [kind, `studio-${kind}`])),
      classes: Object.fromEntries(KINDS.map((kind) => [kind, 'service'])),
      producers: [
        { kind: 'booked', link: 'booking_id', onCreate: { table: 'bookings' } },
        { kind: 'fee', link: 'fee_id', onCreate: { table: 'fees' } },
        { kind: 'fee-asked', link: 'fee_id', onChange: { table: 'fees', column: 'state', to: 'unpaid' }, repeat: true, holdSeconds: 60 },
        { kind: 'missed', link: 'booking_id', onChange: { table: 'bookings', column: 'turnout', to: 'missed' } },
        { kind: 'call', link: 'call_id', onCreate: { table: 'calls' } },
        { kind: 'paid', link: 'payment_id', onCreate: { table: 'booking_payments' } },
        { kind: 'refunded', link: 'refund_id', onCreate: { table: 'refunds' } },
      ],
    },
    emailTemplates: [...KINDS, 'written'].map((kind) => ({ key: `studio-${kind}`, name: kind, locales: { 'en-US': { subject: kind, blocks: [{ block: 'email.text', data: { text: `About: ${kind}` } }] } } })),
    payments: {
      payables: [
        {
          table: 'bookings',
          label: 'number',
          amount: { column: 'total' },
          currency: { fixed: 'EUR' },
          due: { column: 'balance' },
          payments: { kind: 'table', table: 'booking_payments', link: 'booking_id', amount: 'amount', date: 'paid_on', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref' },
          status: { column: 'status', paid: 'placed', from: ['paying'] },
          refunds: { model: 'rows', table: 'refunds', payment: 'payment_id', amount: 'amount', when: [{ column: 'method', eq: 'online' }], providerRef: 'provider_ref', state: 'refund_state', auto: { values: { method: 'online' } } },
          returnTo: '/bookings',
          receipt: 'app',
        },
      ],
    },
    sampleData: { file: 'seeds/studio.sample.json' },
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

const SAMPLE = {
  format: 'adminium.sample/1',
  app: 'studio',
  tables: [
    { ref: 'people', rows: [{ '@label': 'eva', name: 'Eva', email: 'eva@studio-sample.de' }] },
    { ref: 'bookings', rows: [{ number: 'S-1', person_id: { '@ref': 'eva' }, total: '10.00', balance: '10.00' }] },
  ],
};

const REHEARSER = 'rehearsal-owner@crumbandco.de';
const RUTH = 'ruth@okafor-studio.de';

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the mail about what a rehearsal leads to [${dialect}]`, () => {
    let s: WholeServer;
    let ruth = 0;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const all = (ref: string, where = '1 = 1') => s.rows(`SELECT * FROM ${real(ref)} WHERE ${where} ORDER BY id`);
    const made = async (table: string, values: Record<string, unknown>): Promise<number> => {
      const reply = await s.make('owner', table, values);
      expect(said(reply), reply.body).toBe('ok');
      return Number((reply.json() as { data: { id: unknown } }).data.id);
    };
    const change = async (table: string, key: unknown, values: Record<string, unknown>) => expect(said(await s.change('owner', table, key, values))).toBe('ok');
    const rehearse = async (on: boolean) => expect(said(await s.send('owner', 'PUT', '/api/v1/payments/rehearsal', { on }))).toBe('ok');
    /** Every message waiting goes now: who got which. */
    const sent = async (): Promise<string[]> => {
      await s.jobs();
      // A message queued while others were going out waits for the sweep.
      await jobsRepo(s.meta).enqueue({ kind: OUTBOX_SEND_JOB_KIND, payload: { app: 'studio' } });
      await s.jobs();
      return (await s.emails()).map((one) => `${one.to}: ${one.subject}`).sort();
    };
    const feeOf = async (booking: number) => Number((await all('fees', `booking_id = ${String(booking)}`))[0]!['id']);
    const makerOf = (ref: string, key: unknown) => rehearsalRowMaker(s.meta, s.connectionId, s.t(ref), { id: key });
    const listed = async (ref: string, key: unknown): Promise<boolean> => {
      const view = await loadSnapshotView(s.meta, s.connectionId);
      return (await sampleListsNaming(s.meta, (await s.manager.data(s.connectionId)).db, s.connectionId, view.table(s.t(ref)), { id: key })).length > 0;
    };
    /** A booking made while rehearsing, for the real Ruth. */
    const rehearsed = async (number: string): Promise<number> => {
      await rehearse(true);
      const booking = await made('bookings', { number, person_id: ruth, total: '10.00', balance: '10.00' });
      await rehearse(false);
      expect(await sent()).toEqual([`${REHEARSER}: [TEST] booked`]);
      return booking;
    };
    const paidInTest = async (booking: number, nonce: string, provider = 'demo'): Promise<string> => {
      const attempts = paymentAttemptsRepo(s.meta);
      const attempt = (await attempts.create({ provider, mode: 'test', accountId: 'demo', payable: { kind: 'profile', connectionId: s.connectionId, tableName: s.t('bookings'), rowKey: String(booking) }, payableLabel: nonce, amount: '10.00', currency: 'EUR', linkId: null, nonce: `${nonce}-${dialect}`.padEnd(22, 'x'), createdBy: null }))!;
      await attempts.move(attempt.id, 'open', { providerRef: `demo_${nonce}` });
      await attempts.move(attempt.id, 'succeeded', { takenAmount: '10.00', takenCurrency: 'EUR', paymentRef: `demo_pi_${nonce}`, paidWith: { method: 'card', label: 'Demo', delayed: false } });
      await jobsRepo(s.meta).enqueue({ kind: PAYMENTS_RECORD_JOB, payload: { attemptId: attempt.id } });
      return attempt.id;
    };

    /** The payment service answers the automatic refund asked of it before. */
    const answered = async (attempt: string, refund: (input: { paymentRef: string; amount: string; currency: string }) => unknown) => {
      const deps = { meta: s.meta, sources: createPayableSources({ meta: s.meta, manager: s.manager }), providerFor: async () => ({ ok: true, provider: { refund: async ({ paymentRef, amount, currency }: { paymentRef: string; amount: string; currency: string }) => refund({ paymentRef, amount, currency }) } }), enqueue: async () => undefined, notices: { meta: s.meta }, onMoneyMoved: async (of: never, failing: never) => (failing === undefined ? undefined : heardRefundFailed(of, failing)) };
      await settleRefund(deps as never, (await refundsRepo(s.meta).forAttempt(attempt))[0]!.id);
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, studio(), { smtp: true, files: { 'seeds/studio.sample.json': JSON.stringify(SAMPLE) } });
      await s.rows(`INSERT INTO ${real('settings')} (id, name) VALUES (1, 'Studio')`);
      await settingsRepo(s.meta).set('system.publicOrigin', 'https://studio.crumbandco.de');
      await s.meta.db.updateTable('adminium_users').set({ email: REHEARSER }).where('id', '=', s.ids['owner']!).execute();
      // A real member, on file before anyone rehearsed.
      ruth = await made('people', { name: 'Ruth Okafor', email: RUTH });
      expect(said(await s.send('owner', 'POST', '/api/v1/apps/studio/sample-data'))).toBe('ok');
      expect(await sent()).toEqual([]);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it("sends a rehearsed booking's fee, and what a rule makes of the fee, to whoever rehearses", async () => {
      const booking = await rehearsed('R-1');
      await change('bookings', booking, { late: 'yes' });
      expect(await sent()).toEqual([`${REHEARSER}: [TEST] call`, `${REHEARSER}: [TEST] fee`]);
      const fee = await feeOf(booking);
      expect(await makerOf('fees', fee)).toBe(s.ids['owner']);
      // The reminder names nothing, and is known by the fee its run came from.
      const reminder = (await all('reminders', `about = 'Fee ${String(fee)}'`))[0]!;
      expect(await makerOf('reminders', reminder['id'])).toBe(s.ids['owner']);
      // Asked for later, after its hold.
      await change('fees', fee, { state: 'unpaid' });
      await s.jobs();
      await s.rows(`UPDATE ${real('messages')} SET due_at = '${dialect === 'sqlite' ? '2026-01-02T00:00:00.000Z' : '2026-01-02 00:00:00'}' WHERE kind = 'fee-asked'`);
      expect(await sent()).toEqual([`${REHEARSER}: [TEST] fee-asked`]);
    }, 60_000);

    it('sends it days after the rehearsal too: a class is missed when it is held', async () => {
      const booking = await rehearsed('R-2');
      await noteRehearsalRow(s.meta, s.connectionId, s.t('bookings'), { id: booking }, s.ids['owner']!, Date.now() - 3 * 86_400_000);
      await change('bookings', booking, { late: 'yes' });
      expect(await sent()).toEqual([`${REHEARSER}: [TEST] call`, `${REHEARSER}: [TEST] fee`]);
    }, 60_000);

    it('sends what the clock says of the booking itself, days after the rehearsal', async () => {
      await rehearse(true);
      const booking = await made('bookings', { number: 'R-6', person_id: ruth, total: '10.00', balance: '10.00', ends_at: new Date(Date.now() - 60_000).toISOString() });
      await rehearse(false);
      expect(await sent()).toEqual([`${REHEARSER}: [TEST] booked`]);
      await noteRehearsalRow(s.meta, s.connectionId, s.t('bookings'), { id: booking }, s.ids['owner']!, Date.now() - 3 * 86_400_000, 'staff');
      await runTimedMoves({ meta: s.meta, manager: s.manager, app: s.app }, s.connectionId, {}, new Date());
      expect((await all('bookings', `id = ${String(booking)}`))[0]!['turnout']).toBe('missed');
      expect(await sent()).toEqual([`${REHEARSER}: [TEST] missed`]);
    }, 60_000);

    it("sends a test payment's mail and its refund's to whoever rehearses, never to the member", async () => {
      const booking = await rehearsed('R-3');
      const attempt = await paidInTest(booking, 'three');
      expect(await sent()).toEqual([`${REHEARSER}: [TEST] paid`]);
      const payment = Number((await all('booking_payments', `booking_id = ${String(booking)}`))[0]!['id']);
      expect(await listed('booking_payments', payment)).toBe(true);
      await jobsRepo(s.meta).enqueue({ kind: PAYMENTS_AUTO_REFUND_JOB, payload: { attemptId: attempt } });
      // Asked for: "refunded" is said once the service has taken it.
      expect(await sent()).toEqual([`${REHEARSER}: [TEST] refunded`]);
      await answered(attempt, (input) => ({ ok: true, ref: `re_${input.paymentRef}`, status: 'succeeded', failureMessage: null, ...input }));
      expect(await sent()).toEqual([`${REHEARSER}: Test payment refunded automatically`]);
      const refund = (await all('refunds', `payment_id = ${String(payment)}`))[0]!;
      expect(refund['refund_state']).not.toBeNull();
      expect(await listed('refunds', refund['id'])).toBe(true);
    }, 60_000);

    it("tells of a test payment's refund the service refuses as a test, never as money owed", async () => {
      const booking = await rehearsed('R-3b');
      const attempt = await paidInTest(booking, 'refused', 'stripe');
      expect(await sent()).toEqual([`${REHEARSER}: [TEST] paid`]);
      await jobsRepo(s.meta).enqueue({ kind: PAYMENTS_AUTO_REFUND_JOB, payload: { attemptId: attempt } });
      expect(await sent()).toEqual([`${REHEARSER}: [TEST] refunded`]);
      await answered(attempt, () => providerError('REFUND_REFUSED', 'Not before Monday.'));
      expect(await sent()).toEqual([`${REHEARSER}: A test payment needs a look`]);
      expect((await paymentAttemptsRepo(s.meta).byId(attempt))!.problem).toMatchObject({ code: 'REFUND_OWED', reason: 'Not before Monday.' });
    }, 60_000);

    it("keeps a real booking's fee real while somebody rehearses", async () => {
      const booking = await made('bookings', { number: 'C-1', person_id: ruth, total: '10.00', balance: '10.00' });
      expect(await sent()).toEqual([`${RUTH}: booked`]);
      await rehearse(true);
      await change('bookings', booking, { late: 'yes' });
      expect(await sent()).toEqual([`${RUTH}: call`, `${RUTH}: fee`]);
      await rehearse(false);
      const fee = await feeOf(booking);
      expect(await makerOf('fees', fee)).toBeNull();
      expect(await listed('fees', fee)).toBe(false);
    }, 60_000);

    it("a note that outlived its row makes a real booking's fee nobody's rehearsal", async () => {
      const booking = await made('bookings', { number: 'C-2', person_id: ruth, total: '10.00', balance: '10.00' });
      expect(await sent()).toEqual([`${RUTH}: booked`]);
      await noteRehearsalRow(s.meta, s.connectionId, s.t('bookings'), { id: booking }, s.ids['owner']!);
      await change('bookings', booking, { late: 'yes' });
      expect(await sent()).toEqual([`${RUTH}: call`, `${RUTH}: fee`]);
      expect(await makerOf('fees', await feeOf(booking))).toBeNull();
    }, 60_000);

    it("mails nobody about a row two people's rehearsals have a part in", async () => {
      const booking = await rehearsed('R-4');
      // Its person is a row of somebody else's rehearsal.
      const person = await made('people', { name: 'Tess', email: 'tess@okafor-studio.de' });
      const view = await loadSnapshotView(s.meta, s.connectionId);
      const { db } = await s.manager.data(s.connectionId);
      const lists = await sampleListsNaming(s.meta, db, s.connectionId, view.table(s.t('bookings')), { id: booking });
      await listRuleMadeRow(s.meta, { connectionId: s.connectionId, db, dialect, table: view.table(s.t('people')) }, { id: person }, lists, Date.now());
      await noteRehearsalRow(s.meta, s.connectionId, s.t('people'), { id: person }, 'usr_someone_else');
      await s.rows(`UPDATE ${real('bookings')} SET person_id = ${String(person)} WHERE id = ${String(booking)}`);
      await change('bookings', booking, { late: 'yes' });
      expect(await sent()).toEqual([]);
      const fee = await feeOf(booking);
      expect(await listed('fees', fee)).toBe(true);
      expect(await makerOf('fees', fee)).toBeNull();
    }, 60_000);

    it("a rule's own email never goes to the member a rehearsed booking names, before or after it is removed", async () => {
      const [write_to, total, balance] = [RUTH, '10.00', '10.00'];
      await rehearse(true);
      const tried = await made('bookings', { number: 'R-7', person_id: ruth, write_to, total, balance });
      await rehearse(false);
      // Hers for real: a booking nobody rehearsed.
      const own = await made('bookings', { number: 'C-3', person_id: ruth, write_to, total, balance });
      await sent();
      const rule = (await automationsRepo(s.meta).listManagedBy('studio', s.connectionId)).find((one) => one.templateKey === 'write')!;
      const office = 'office@okafor-studio.de';
      for (const node of rule.graph.nodes) if (node.kind === 'action' && node.action.kind === 'email' && node.action.to?.kind === 'fixed') node.action.to.addresses = [office];
      const out: string[] = [];
      const transport: EmailTransport = { send: async (mail) => (out.push(`${mail.to}: ${mail.subject}`), { response: '250 2.0.0 Ok' }) };
      let runs = 0;
      const walk = async (snapshot: Record<string, unknown>, event: 'record.updated' | 'record.deleted' = 'record.updated') => {
        out.length = 0;
        const happened = { event, origin: 'dashboard', ruleId: null, hops: 0, record: { connectionId: s.connectionId, table: s.t('bookings'), pk: { id: snapshot['id'] }, label: 'B' }, snapshot, occurredAt: Date.now() } as AutomationTriggerEvent;
        const ran = await walkRule({ meta: s.meta, manager: s.manager, app: s.app as never, secret: TEST_SECRET, now: () => Date.now(), createTransport: () => transport }, { rule, runId: `arun_write_${String((runs += 1))}`, event: happened });
        expect(ran.kind === 'finished' ? ran.status : ran.kind, JSON.stringify(ran)).toBe('succeeded');
        return [...out].sort();
      };
      const rowOf = async (key: number) => (await all('bookings', `id = ${String(key)}`))[0]!;
      const row = await rowOf(tried);
      expect(await walk(row)).toEqual([`${office}: [TEST] written`]);
      expect(await walk(await rowOf(own))).toEqual([`${office}: written`, `${RUTH}: written`]);
      await s.rows(`UPDATE ${real('messages')} SET booking_id = NULL WHERE booking_id = ${String(tried)}`);
      expect(said(await s.send('owner', 'DELETE', `/api/v1/data/${s.connectionId}/${s.t('bookings')}/${String(tried)}`))).toBe('ok');
      expect(await walk(row, 'record.deleted')).toEqual([`${office}: [TEST] written`]);
    }, 60_000);

    it("mails nobody about a fee of the app's sample data", async () => {
      const booking = Number((await all('bookings', `number = 'S-1'`))[0]!['id']);
      await change('bookings', booking, { late: 'yes' });
      expect(await sent()).toEqual([]);
      const fee = await feeOf(booking);
      expect(await listed('fees', fee)).toBe(true);
      expect(await makerOf('fees', fee)).toBeNull();
    }, 60_000);

    it("the removal keeps a fee beside a booking somebody typed, and takes both when a test payment shows it was a try", async () => {
      const remove = async () => {
        const reply = await s.send('owner', 'POST', '/api/v1/apps/studio/sample-data/remove', { keepChanged: true });
        expect(reply.statusCode, reply.body).toBe(200);
      };
      const typed = Number((await all('bookings', `number = 'R-1'`))[0]!['id']);
      const typedFee = await feeOf(typed);
      await rehearse(true);
      const tried = await made('bookings', { number: 'R-5', person_id: ruth, late: 'yes', total: '10.00', balance: '10.00' });
      await rehearse(false);
      await sent();
      const triedFee = await feeOf(tried);
      await paidInTest(tried, 'five');
      await sent();
      await remove();
      expect(await all('bookings', `id = ${String(typed)}`)).toHaveLength(1);
      expect(await all('fees', `booking_id = ${String(typed)}`)).toHaveLength(1);
      expect(await all('bookings', `id = ${String(tried)}`)).toEqual([]);
      expect(await all('fees', `booking_id = ${String(tried)}`)).toEqual([]);
      // What was made of a fee and names nothing stays, or goes, with that fee.
      const reminders = (await all('reminders')).map((row) => row['about']);
      expect(reminders).toContain(`Fee ${String(typedFee)}`);
      expect(reminders).not.toContain(`Fee ${String(triedFee)}`);
      expect(await all('refunds')).toEqual([]);
      expect(await all('booking_payments')).toEqual([]);
      // What is real is there, and so is who it is about.
      expect((await all('bookings', `number LIKE 'C-%'`)).length).toBe(3);
      expect(await all('people', `id = ${String(ruth)}`)).toHaveLength(1);
    }, 60_000);
  });
}

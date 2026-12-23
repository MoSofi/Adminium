// SPDX-License-Identifier: MIT
/** A bike workshop whose customers follow their repair by a private link: a job, its parts, and the mail and the text that carry the link. */
import { STATUS_PAGES_FLOOR } from '../src/index.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a loose fixture, changed by path in each case
export type Doc = Record<string, any>;

const id = { ref: 'id', type: 'int', role: 'pk' };
const words = (en: string, de: string) => ({ 'en-US': en, 'de-DE': de });

export function workshop(): Doc {
  return structuredClone({
    kind: 'app',
    manifestVersion: 1,
    key: 'workshop',
    name: 'Workshop',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'Repairs.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: STATUS_PAGES_FLOOR },
    frontends: [{ side: 'staff', kind: 'none' }],
    pages: [{ ref: 'workshop-jobs', template: 'page-crud', title: { key: 't', fallback: 'Jobs' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'jobs' } }],
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'customers',
          keyField: 'name',
          columns: [id, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'email', type: 'text', maxLength: 200, nullable: true }, { ref: 'mobile', type: 'text', maxLength: 32, nullable: true }],
        },
        {
          ref: 'jobs',
          keyField: 'number',
          belongs: [{ column: 'mechanic_id' }],
          columns: [
            id,
            { ref: 'number', type: 'text', maxLength: 20 },
            { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true },
            { ref: 'state', type: 'enum', enum: ['draft', 'waiting', 'working', 'ready', 'collected', 'cancelled'], default: 'waiting' },
            { ref: 'bike', type: 'text', maxLength: 80, nullable: true },
            { ref: 'pickup_address', type: 'text', maxLength: 200, nullable: true },
            { ref: 'total', type: 'money', scale: 2, nullable: true },
            { ref: 'margin', type: 'money', scale: 2, nullable: true },
            { ref: 'from_at', type: 'timestamptz', nullable: true },
            { ref: 'to_at', type: 'timestamptz', nullable: true },
            { ref: 'due_on', type: 'date', nullable: true },
            { ref: 'ready_at', type: 'timestamptz', nullable: true },
            { ref: 'collected_at', type: 'timestamptz', nullable: true },
            { ref: 'lang', type: 'text', maxLength: 10, nullable: true },
            { ref: 'mechanic_id', type: 'text', maxLength: 36, nullable: true, rules: { staff: true } },
            { ref: 'desk_key', type: 'text', maxLength: 80, nullable: true, rules: { secret: true } },
            { ref: 'pickup_code', type: 'text', maxLength: 32, nullable: true, rules: { code: { length: 8 } } },
            { ref: 'extra', type: 'json', nullable: true },
          ],
        },
        {
          ref: 'parts',
          keyField: 'name',
          columns: [id, { ref: 'job_id', type: 'fk', references: 'jobs' }, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'qty', type: 'int', default: 1 }, { ref: 'fitted', type: 'bool', default: false }],
        },
        {
          ref: 'messages',
          keyField: 'id',
          columns: [
            id,
            { ref: 'kind', type: 'enum', enum: ['job_ready', 'job_ready_text', 'thanks'] },
            { ref: 'status', type: 'enum', enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' },
            { ref: 'to', type: 'text', maxLength: 200, nullable: true },
            { ref: 'error', type: 'text', maxLength: 300, nullable: true },
            { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true },
            { ref: 'job_id', type: 'fk', references: 'jobs', nullable: true },
          ],
        },
      ],
    },
    people: [{ table: 'customers', kind: 'people', email: 'email', phone: 'mobile', name: 'name' }],
    roles: [
      { key: 'desk', name: 'Desk', permissions: ['table:@jobs:read', 'table:@jobs:create', 'table:@jobs:update', 'table:@parts:read', 'table:@customers:read', 'page:@workshop-jobs:view'] },
      {
        key: 'mechanic',
        name: 'Mechanic',
        permissions: ['table:@jobs:read', 'table:@jobs:update', 'table:@parts:read', 'page:@workshop-jobs:view'],
        limits: { jobs: { rows: { read: { reach: 'own' }, update: { reach: 'own' } } } },
      },
    ],
    statusPages: [
      {
        id: 'repair',
        table: 'jobs',
        title: words('Your repair', 'Ihre Reparatur'),
        steps: {
          column: 'state',
          path: [
            { in: ['waiting'], label: words('Booked in', 'Angenommen') },
            { in: ['working'], label: words('On the stand', 'In Arbeit') },
            { in: ['ready'], label: words('Ready to collect', 'Abholbereit'), at: 'ready_at' },
            { in: ['collected'], label: words('Collected', 'Abgeholt'), at: 'collected_at' },
          ],
          stopped: [{ in: ['cancelled'], label: words('Cancelled', 'Storniert') }],
        },
        show: [
          { column: 'number', label: words('Repair number', 'Auftragsnummer') },
          { column: 'bike', label: words('Bike', 'Fahrrad') },
          { column: 'total', label: words('Price', 'Preis') },
          { column: 'from_at', to: 'to_at', label: words('Pickup window', 'Abholzeit') },
          { column: 'due_on', label: words('Expected', 'Voraussichtlich') },
        ],
        lines: { table: 'parts', via: 'job_id', show: [{ column: 'name', label: words('Part', 'Teil') }, { column: 'qty', label: words('Quantity', 'Menge') }] },
        language: 'lang',
        person: 'customer_id',
        until: { after: 'collected_at', days: 30 },
      },
    ],
    outbox: {
      table: 'messages',
      columns: { kind: 'kind', status: 'status', to: 'to', error: 'error' },
      links: { job: 'job_id' },
      recipient: { via: 'customer_id', table: 'customers', email: 'email', phone: 'mobile', name: 'name' },
      kinds: { job_ready: 'workshop-ready', job_ready_text: 'workshop-ready-text', thanks: 'workshop-thanks' },
      channels: { job_ready_text: 'sms' },
      classes: { job_ready: 'service', job_ready_text: 'service', thanks: 'service' },
      statusLinks: [
        { kind: 'job_ready', page: 'repair' },
        { kind: 'job_ready_text', page: 'repair' },
      ],
    },
    emailTemplates: [
      { key: 'workshop-ready', name: 'Ready', locales: { 'en-US': { subject: 'Your bike is ready', blocks: [{ block: 'email.text', data: { text: 'Follow it here: {{status_link}}' } }] } } },
      { key: 'workshop-thanks', name: 'Thanks', locales: { 'en-US': { subject: 'Thank you', blocks: [{ block: 'email.text', data: { text: 'See you.' } }] } } },
    ],
    textTemplates: [{ key: 'workshop-ready-text', name: 'Ready', locales: { 'en-US': { body: '{{appName}}: your bike is ready. {{status_link}}' } } }],
  });
}

/** News of a job, by mail and by text, that goes also where nobody could open its link, in words that hold without it. */
export function mayGoWithout(doc: Doc): void {
  const box = doc['outbox'];
  const { columns } = doc['requiredSchema'].tables.find((table: Doc) => table['ref'] === 'messages');
  columns.find((column: Doc) => column['ref'] === 'kind').enum.push('job_news', 'job_news_text');
  columns.push({ ref: 'sent_at', type: 'timestamptz', nullable: true });
  box.columns.sentAt = 'sent_at';
  Object.assign(box.kinds, { job_news: 'workshop-news', job_news_text: 'workshop-news-text' });
  Object.assign(box.classes, { job_news: 'service', job_news_text: 'service' });
  box.channels.job_news_text = 'sms';
  box.statusLinks.push({ kind: 'job_news', page: 'repair', orWithout: true }, { kind: 'job_news_text', page: 'repair', orWithout: true });
  doc['emailTemplates'].push({
    key: 'workshop-news',
    name: 'News',
    locales: {
      'en-US': {
        subject: 'News of your bike',
        blocks: [
          { block: 'email.text', data: { text: 'Bike {{job.number}} is on the stand.' } },
          { block: 'email.text', showWhen: { var: 'status_link' }, otherwise: 'Ring us to hear how far it is.', data: { text: 'Follow it here: {{status_link}}' } },
          { block: 'email.text', data: { text: 'The page works until you have your bike.', onlyWith: 'status_link' } },
          { block: 'email.text', data: { text: 'We ring you when it is ready.', onlyWithout: 'status_link' } },
          { block: 'email.button', data: { label: 'See how far it is', url: '{{status_link}}' } },
        ],
      },
    },
  });
  doc['textTemplates'].push({ key: 'workshop-news-text', name: 'News', locales: { 'en-US': { body: '{{appName}}: your bike is on the stand. {{status_link|}}' } } });
}

const money = (ref: string, more: Doc = {}): Doc => ({ ref, type: 'money', scale: 2, nullable: true, ...more });

/** The words of the workshop's estimate on its page. */
export const estimateAnswers = (): Doc => ({
  table: 'estimates',
  via: 'job_id',
  title: words('Your estimate', 'Ihr Kostenvoranschlag'),
  state: { column: 'state', open: ['sent'], to: 'answered' },
  version: 'version',
  seal: 'seal',
  validUntil: 'valid_until',
  while: { column: 'state', in: ['waiting', 'working'] },
  show: [{ column: 'version', label: words('Estimate no.', 'Voranschlag Nr.') }],
  lines: {
    table: 'estimate_lines',
    via: 'estimate_id',
    orderBy: 'position',
    title: 'title',
    note: 'reason',
    marks: ['urgency'],
    pictures: 'pictures',
    net: 'net',
    tax: 'tax',
    gross: 'gross',
    choose: { unless: { column: 'kind', in: ['note'] } },
  },
  before: 'agreed',
  button: 'orderWork',
  say: ['call', 'question'],
  upTo: { table: 'settings', column: 'online_limit' },
  terms: { table: 'settings', column: 'terms_url' },
  record: { table: 'answers', row: 'job_id', of: 'estimate_id', lines: { table: 'answer_lines', via: 'answer_id', of: 'line_id' } },
});

/** The record of an answer and its lines, as Adminium wants them, hanging from any table. */
export const answerRecordTables = (row: string, of: string): Doc[] => [
  {
    ref: 'answers',
    columns: [
      id,
      { ref: row, type: 'fk', references: of },
      { ref: 'estimate_id', type: 'fk', references: 'estimates', nullable: true },
      { ref: 'kind', type: 'enum', enum: ['answered', 'call', 'question'] },
      { ref: 'channel', type: 'enum', enum: ['link', 'counter', 'phone', 'message'] },
      { ref: 'said_at', type: 'timestamptz' },
      { ref: 'version', type: 'int', nullable: true },
      { ref: 'seal', type: 'text', maxLength: 64, nullable: true },
      money('net'),
      money('tax'),
      money('gross'),
      { ref: 'currency', type: 'text', maxLength: 3, nullable: true },
      { ref: 'lines_yes', type: 'int', nullable: true },
      { ref: 'lines_no', type: 'int', nullable: true },
      { ref: 'button', type: 'text', maxLength: 160, nullable: true },
      { ref: 'language', type: 'text', maxLength: 10, nullable: true },
      { ref: 'question', type: 'text', maxLength: 500, nullable: true, rules: { personal: true } },
      { ref: 'sent_to', type: 'text', maxLength: 80, nullable: true, rules: { personal: true } },
      { ref: 'copied_at', type: 'timestamptz', nullable: true },
      { ref: 'copied_by', type: 'text', maxLength: 36, nullable: true },
      { ref: 'noted_by', type: 'text', maxLength: 36, nullable: true },
      { ref: 'name', type: 'text', maxLength: 120, nullable: true, rules: { personal: true } },
      { ref: 'once', type: 'text', maxLength: 64, unique: true },
    ],
  },
  {
    ref: 'answer_lines',
    columns: [
      id,
      { ref: 'answer_id', type: 'fk', references: 'answers' },
      { ref: 'line_id', type: 'fk', references: 'estimate_lines' },
      { ref: 'chosen', type: 'bool' },
      { ref: 'title', type: 'text', maxLength: 200 },
      money('net'),
      money('tax'),
      money('gross'),
    ],
  },
];

/**
 * The workshop that sends an estimate and has it answered on the page: the
 * estimate and its lines, the record of an answer and its lines, a part
 * ordered for each yes, an invoice to pay, and a limit in the settings.
 */
export function workshopWithAnswers(change: (doc: Doc) => void = () => undefined): Doc {
  const doc = workshop();
  const schema = doc['requiredSchema'] as { tables: Doc[] };
  const jobs = schema.tables.find((table) => table['ref'] === 'jobs')!;
  jobs['columns'].push(money('agreed', { rules: { rollup: { from: 'answers', via: 'job_id', sum: 'gross' } } }));
  schema.tables.push(
    { ref: 'settings', columns: [id, money('online_limit'), { ref: 'terms_url', type: 'text', maxLength: 300, nullable: true }] },
    {
      ref: 'estimates',
      columns: [
        id,
        { ref: 'job_id', type: 'fk', references: 'jobs' },
        { ref: 'version', type: 'int', default: 1 },
        { ref: 'state', type: 'enum', enum: ['draft', 'sent', 'answered', 'replaced'], default: 'draft' },
        { ref: 'valid_until', type: 'date', nullable: true },
        {
          ref: 'seal',
          type: 'text',
          maxLength: 64,
          nullable: true,
          rules: {
            stamp: {
              set: { hashOf: { columns: ['version', 'valid_until'], children: [{ table: 'estimate_lines', via: 'estimate_id', columns: ['position', 'kind', 'title', 'reason', 'urgency', 'net', 'tax', 'gross'], orderBy: 'position' }] } },
              on: { column: 'state', values: ['sent'] },
            },
          },
        },
      ],
      states: {
        column: 'state',
        initial: 'draft',
        moves: { draft: ['sent'], sent: ['answered', 'draft', 'replaced'], answered: [], replaced: [] },
        lock: { when: ['sent', 'answered', 'replaced'] },
        children: { estimate_lines: { via: 'estimate_id', lock: true } },
        supersedes: { by: 'job_id', from: ['sent'], to: 'replaced' },
      },
    },
    {
      ref: 'estimate_lines',
      columns: [
        id,
        { ref: 'estimate_id', type: 'fk', references: 'estimates' },
        { ref: 'position', type: 'int', default: 0 },
        { ref: 'kind', type: 'enum', enum: ['work', 'part', 'note'], default: 'work' },
        { ref: 'title', type: 'text', maxLength: 120 },
        { ref: 'reason', type: 'text', maxLength: 300, nullable: true },
        { ref: 'urgency', type: 'enum', enum: ['now', 'soon', 'later'], default: 'soon' },
        { ref: 'pictures', type: 'json', nullable: true, rules: { file: { accept: ['png', 'jpeg', 'webp'], maxBytes: 2_000_000, maxCount: 4 } } },
        money('net'),
        money('tax'),
        money('gross'),
      ],
    },
    ...answerRecordTables('job_id', 'jobs'),
    { ref: 'orders', columns: [id, { ref: 'answer_line_id', type: 'fk', references: 'answer_lines' }, { ref: 'title', type: 'text', maxLength: 200, nullable: true }] },
    {
      ref: 'invoices',
      columns: [
        id,
        { ref: 'number', type: 'text', maxLength: 20 },
        { ref: 'job_id', type: 'fk', references: 'jobs' },
        { ref: 'state', type: 'enum', enum: ['open', 'paid'], default: 'open' },
        money('due', { nullable: false, default: 0 }),
      ],
    },
    {
      ref: 'payments',
      columns: [
        id,
        { ref: 'invoice_id', type: 'fk', references: 'invoices' },
        money('amount'),
        { ref: 'paid_at', type: 'timestamptz', nullable: true },
        { ref: 'method', type: 'enum', enum: ['cash', 'online'], default: 'cash' },
        { ref: 'reference', type: 'text', maxLength: 120, nullable: true, unique: true },
        money('refunded'),
      ],
    },
  );
  doc['payments'] = {
    payables: [
      {
        table: 'invoices',
        label: 'number',
        amount: { column: 'due' },
        due: { column: 'due' },
        currency: { connection: true },
        payments: { kind: 'table', table: 'payments', link: 'invoice_id', amount: 'amount', paidAt: 'paid_at', method: { column: 'method', values: { '*': 'online' } }, reference: 'reference', refunded: 'refunded' },
        payableWhen: [{ column: 'state', eq: 'open' }],
      },
    ],
  };
  doc['issues'] = [{ key: 'order-part', when: { table: 'answer_lines', column: 'chosen', to: [true] }, make: 'orders', link: 'answer_line_id', values: { title: { from: 'title' } } }];
  const desk = doc['roles'][0];
  desk.permissions.push(...['estimates', 'estimate_lines'].flatMap((ref) => ['read', 'create', 'update'].map((action) => `table:@${ref}:${action}`)), 'table:@answers:read', 'table:@answer_lines:read', 'table:@invoices:read', 'answers:@:note');
  doc['roles'][1].permissions.push('table:@estimates:read', 'table:@estimate_lines:read', 'table:@answers:read');
  doc['people'][0].copies = ['name', 'question', 'sent_to'].map((column) => ({ table: 'answers', column, holds: 'details', via: ['job_id', 'customer_id'] }));
  const page = doc['statusPages'][0];
  page.answers = estimateAnswers();
  page.pay = { table: 'invoices', via: 'job_id' };
  change(doc);
  return doc;
}

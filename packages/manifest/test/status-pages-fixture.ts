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

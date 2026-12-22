// SPDX-License-Identifier: MIT
/**
 * A MESSAGE THAT WAITS FOR THE MORNING (`producers[].quiet`): made at night,
 * it is written at once and goes when the business's quiet hours are over; by
 * day it goes at once, and with no hours set at any hour.
 */
import { settingsRepo } from '@adminium/meta';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { encryptSecret } from '../src/config/secrets.js';
import type { Row } from '../src/crud/mask.js';
import { readInstant } from '../src/crud/moments.js';
import { createWriteService } from '../src/crud/write-service.js';
import { writeStores } from '../src/crud/write-stores.js';
import { emailSecretKey } from '../src/email/config.js';
import { createOutboxProducers } from '../src/outbox/producers.js';
import { createOutboxSender } from '../src/outbox/sender.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { TEST_SECRET } from './helpers.js';
import { installInvoicing, invoicingManifest, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

// The release that reads the word.
vi.mock('../src/version.js', async (load) => ({ ...(await load<typeof import('../src/version.js')>()), APP_VERSION: '0.4.9' }));

const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength = 120) => ({ ref, type: 'text', maxLength, nullable: true });

const manifest = (): Record<string, unknown> => ({
  ...invoicingManifest([
    { ref: 'settings', columns: [id, text('name'), text('quiet_from', 5), text('quiet_to', 5)] },
    { ref: 'places', columns: [id, text('email', 254), { ref: 'state', type: 'enum', enum: ['waiting', 'given', 'gone'], default: 'waiting' }] },
    {
      ref: 'messages',
      columns: [
        id,
        { ref: 'kind', type: 'enum', enum: ['given'] },
        { ref: 'status', type: 'enum', enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' },
        text('to_address', 254),
        { ref: 'place_id', type: 'fk', references: 'places', nullable: true },
        { ref: 'due', type: 'timestamptz', nullable: true },
        text('skip_reason', 24),
        { ref: 'sent_at', type: 'timestamptz', nullable: true },
        text('error', 200),
      ],
    },
  ]),
  compatibility: { minAdminiumVersion: '0.4.9' },
  pages: [{ ref: 'studio-places', template: 'page-crud', title: { key: 't', fallback: 'Places' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'places' } }],
  outbox: {
    table: 'messages',
    columns: { kind: 'kind', status: 'status', to: 'to_address', due: 'due', sentAt: 'sent_at', error: 'error', skipReason: 'skip_reason' },
    links: { place: 'place_id' },
    recipient: { via: 'place_id', table: 'places', email: 'email' },
    settings: { table: 'settings', name: 'name' },
    kinds: { given: 'studio-given' },
    classes: { given: 'service' },
    producers: [
      {
        kind: 'given',
        link: 'place_id',
        onChange: { table: 'places', column: 'state', to: 'given' },
        quiet: { from: { table: 'settings', column: 'quiet_from' }, to: { table: 'settings', column: 'quiet_to' } },
        dropWhen: [{ column: 'state', in: ['gone'], reason: 'no-longer-needed' }],
      },
    ],
  },
  emailTemplates: [{ key: 'studio-given', name: 'Given', locales: { 'en-US': { subject: 'You have a place', blocks: [{ block: 'email.text', data: { text: 'You are in.' } }] } } }],
});

describe.each(LEGS)('a message made in the quiet hours — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let give: (moment: string, state?: string) => Promise<Row>;
  let send: (moment: string) => Promise<void>;
  let move: (row: Row, state: string) => Promise<void>;
  const messages = async (row: Row) => (await h.rows(`SELECT status, due, skip_reason FROM ${h.real('messages')} WHERE place_id = ${String(row['id'])}`)).map((one) => ({ status: one['status'], due: readInstant(one['due'])?.toISOString() ?? null }));

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, manifest(), undefined, {}, { database: 'quiet_hours' });
    await settingsRepo(h.meta).set('email.smtp', { host: 'localhost', port: 587, user: 'postmaster', passEncrypted: encryptSecret('hunter2', emailSecretKey(TEST_SECRET)), from: 'Studio <no-reply@studio.test>', secure: false } as never);
    await h.meta.db.updateTable('adminium_connections').set({ timezone: 'Europe/London' } as never).where('id', '=', h.connectionId).execute();
    const views = createPublicViews(h.meta);
    const writes = createWriteService(writeStores(h.meta));
    const producers = createOutboxProducers({ meta: h.meta, manager: h.manager, viewFor: views.viewFor, writes });
    const sender = createOutboxSender({ meta: h.meta, manager: h.manager, viewFor: views.viewFor, writes, live: () => producers.live(), secret: TEST_SECRET });
    const w = await writerFor(h, 'Europe/London');
    await w.create('settings', { name: 'Studio', quiet_from: '22:00', quiet_to: '07:00' });
    const target = w.targetOf('places');
    move = async (row, state) => {
      const [before] = await h.rows(`SELECT * FROM ${h.real('places')} WHERE id = ${String(row['id'])}`);
      await w.update('places', row['id'], { state });
      await producers.onRecordEvent({ connectionId: h.connectionId, table: target.table, action: 'update', entity: { connectionId: h.connectionId, table: target.table.id, pk: { id: row['id'] }, label: String(row['id']) }, before: before!, after: { ...before, state }, origin: 'dashboard', hops: 0 });
    };
    give = async (moment) => {
      vi.setSystemTime(Date.parse(moment));
      const row = await w.create('places', { email: 'lena@studio.test' });
      await move(row, 'given');
      return row;
    };
    send = async (moment) => void (await sender.sendApp('studio', Date.parse(moment)));
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2027-01-14T14:00:00Z') });
  }, 180_000);
  afterEach(async () => {
    if (available) await h.rows(`UPDATE ${h.real('settings')} SET quiet_from = '22:00'`);
  });
  afterAll(async () => {
    vi.useRealTimers();
    if (available) await h.close();
  });

  it.skipIf(!available)('is told in the morning, not before, and by day at once', async () => {
    const night = await give('2027-01-14T23:40:00Z');
    expect(await messages(night)).toEqual([{ status: 'queued', due: '2027-01-15T07:00:00.000Z' }]);
    await send('2027-01-15T06:59:00Z');
    expect(await messages(night)).toMatchObject([{ status: 'queued' }]);
    await send('2027-01-15T07:00:00Z');
    expect((await messages(night))[0]!.status).not.toBe('queued');
    const day = await give('2027-01-15T14:00:00Z');
    expect(await messages(day)).toEqual([{ status: 'queued', due: null }]);
    await send('2027-01-15T14:00:00Z');
    expect((await messages(day))[0]!.status).not.toBe('queued');
  });

  it.skipIf(!available)('is never sent when what it says is no longer so by the morning; with no hours set nothing waits', async () => {
    const row = await give('2027-01-15T02:00:00Z');
    await move(row, 'gone');
    await send('2027-01-15T07:00:00Z');
    expect(await messages(row)).toMatchObject([{ status: 'skipped' }]);
    await h.rows(`UPDATE ${h.real('settings')} SET quiet_from = NULL`);
    expect(await messages(await give('2027-01-15T02:00:00Z'))).toEqual([{ status: 'queued', due: null }]);
  });
});

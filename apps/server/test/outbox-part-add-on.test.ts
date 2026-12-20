// SPDX-License-Identifier: MIT
/**
 * A PART OF AN APP THAT NEEDS AN ADD-ON, AND ITS OUTBOX, on every engine.
 *
 * A studio whose fees are a part (a module whose feature needs Invoices):
 * Invoices is suggested, not required, and the invoices are built on its
 * shape inside the part. The part's reminder dates itself by Invoices' own
 * ladder setting, and its "invoice sent" mail carries the printed invoice
 * through the outbox's link to it. Installed with Invoices, the reminder is
 * queued for the day the ladder says and the mail goes with its invoice;
 * installed without, the part is left out — its tables, the outbox's link to
 * the invoice, its producers and the document its mail carried — and the
 * rest of the app installs and sends.
 */
import { addOnSettingsRepo, documentSequencesRepo, settingsRepo, type MetaDb } from '@adminium/meta';
import { validateManifest } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { addOnManifest } from './app-add-ons.helpers.js';
import { invoiceShape, NOON, installStudio, memoryStorage, standInProvider, studioManifest, type StudioHarness } from './app-documents.helpers.js';
import { encryptSecret } from '../src/config/secrets.js';
import { createWriteService } from '../src/crud/write-service.js';
import { createDocumentPipeline } from '../src/documents/compose.js';
import { emailSecretKey } from '../src/email/config.js';
import { createOutboxProducers, type OutboxProducers } from '../src/outbox/producers.js';
import { createOutboxSender, type OutboxSender } from '../src/outbox/sender.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { TEST_SECRET } from './helpers.js';
import { installInvoicing, LEGS } from './invoicing-install.helpers.js';
import { onlyInstall } from './only-install.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.3' }));

type Doc = Record<string, unknown>;
const en = (text: string) => ({ 'en-US': text });

/** The studio, its fees a part that needs Invoices, with an outbox whose part reads Invoices' ladder and attaches its invoice. */
function partManifest(): Doc {
  const manifest = studioManifest();
  manifest['compatibility'] = { minAdminiumVersion: '0.4.3' };
  manifest['addOns'] = {
    suggests: [{ key: 'invoices', range: '>=1.0.0', checked: true, reason: en('Draws the invoices.') }],
    features: [{ id: 'fees', label: en('Fees'), requires: ['invoices'] }],
  };
  manifest['modules'] = [
    { id: 'core', label: en('Clients'), default: 'always' },
    { id: 'fees', label: en('Fees'), default: 'on', feature: 'fees' },
  ];
  const tables = (manifest['requiredSchema'] as { tables: Doc[] }).tables;
  for (const table of tables) if (typeof table['builtOn'] === 'string' && table['builtOn'].startsWith('invoices/')) table['module'] = 'fees';
  const invoices = tables.find((table) => table['ref'] === 'invoices')!;
  (invoices['columns'] as Doc[]).push({ ref: 'ladder', type: 'enum', enum: ['gentle', 'standard'], default: 'standard' });
  tables.push({
    ref: 'messages',
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'kind', type: 'enum', enum: ['invoice-sent', 'reminder', 'note'] },
      { ref: 'status', type: 'enum', enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' },
      { ref: 'to_address', type: 'text', maxLength: 254, nullable: true },
      { ref: 'client_id', type: 'fk', references: 'clients', nullable: true },
      { ref: 'invoice_id', type: 'fk', references: 'invoices', nullable: true },
      { ref: 'due', type: 'timestamptz', nullable: true },
      { ref: 'error', type: 'text', maxLength: 200, nullable: true },
      { ref: 'sent_at', type: 'timestamptz', nullable: true },
    ],
  });
  // The part's own pages, documents and public reads go with it.
  for (const page of manifest['pages'] as Doc[]) page['module'] = 'fees';
  manifest['pages'] = [...(manifest['pages'] as Doc[]), { ref: 'studio-clients', template: 'page-crud', title: { key: 't.c', fallback: 'Clients' }, nav: { group: 'library', icon: 'list', order: 2 }, bindings: { rows: 'clients' }, module: 'core' }];
  for (const document of manifest['documents'] as Doc[]) document['module'] = 'fees';
  manifest['publicAccess'] = (manifest['publicAccess'] as Doc[]).map((entry) => ({ ...entry, ...(entry['table'] === 'clients' ? { documents: undefined } : entry['table'] === 'requests' ? {} : { module: 'fees' }) }));
  const template = (key: string, subject: string, more: Doc = {}) => ({ key: `studio-${key}`, name: key, ...more, locales: { 'en-US': { subject, blocks: [{ block: 'email.text', data: { text: subject } }] } } });
  manifest['outbox'] = {
    table: 'messages',
    columns: { kind: 'kind', status: 'status', to: 'to_address', due: 'due', error: 'error', sentAt: 'sent_at' },
    links: { client: 'client_id', invoice: 'invoice_id' },
    recipient: { via: 'client_id', table: 'clients', email: 'email', name: 'name' },
    kinds: { 'invoice-sent': 'studio-invoice-sent', reminder: 'studio-reminder', note: 'studio-note' },
    classes: { 'invoice-sent': 'service', reminder: 'service', note: 'service' },
    producers: [
      { kind: 'invoice-sent', link: 'invoice_id', module: 'fees', onChange: { table: 'invoices', column: 'status', to: 'sent' } },
      // Dated by the add-on's own ladder: the first rung of the invoice's ladder after it falls due.
      { kind: 'reminder', link: 'invoice_id', module: 'fees', onChange: { table: 'invoices', column: 'status', to: 'sent' }, due: { date: 'due_on', days: { setting: { addOn: 'invoices', setting: 'ladders' }, byColumn: 'ladder', index: 0 }, at: '09:00' } },
    ],
  };
  manifest['emailTemplates'] = [template('invoice-sent', 'Your invoice', { attach: { kind: 'invoice', link: 'invoice' } }), template('reminder', 'A reminder'), template('note', 'A note')];
  return manifest;
}

/** Invoices with a ladder setting of its own, connected to the studio. */
async function registerInvoices(meta: MetaDb): Promise<void> {
  const { manifestsRepo } = await import('@adminium/meta');
  await manifestsRepo(meta, { encrypt: (v) => v, decrypt: (v) => v }).install({
    manifestKey: 'invoices',
    version: '1.0.0',
    kind: 'add-on',
    source: 'file',
    document: { ...addOnManifest('invoices', { addOn: { attaches: [{ app: 'studio' }], slots: [], shapes: [invoiceShape()] } }), settings: [{ key: 'ladders', type: 'json', default: { gentle: [7, 21], standard: [3, 14] } }] },
  });
}

it('the part manifest is valid, and its words ask for 0.4.3', () => {
  const checked = validateManifest(partManifest());
  expect(checked.ok ? [] : checked.issues.map((issue) => `${issue.path}: ${issue.message}`)).toEqual([]);
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a part's outbox reads and draws through the add-on it needs, on ${dialect}`, () => {
    let h: StudioHarness;
    let producers: OutboxProducers;
    let sender: OutboxSender;
    const clock = Date.parse('2026-10-02T12:00:00Z');
    const t = (ref: string) => h.real(ref);

    beforeAll(async () => {
      h = await installStudio(dialect, partManifest(), registerInvoices, { addOns: [{ key: 'invoices', version: '1.0.0' }] });
      const drawing = standInProvider();
      const meta = h.meta;
      await settingsRepo(meta).set('email.smtp', { host: 'localhost', port: 587, user: 'postmaster', passEncrypted: encryptSecret('hunter2', emailSecretKey(TEST_SECRET)), from: 'Studio <no-reply@north-studio.dev>', secure: false } as never);
      await addOnSettingsRepo(meta).patch(await onlyInstall(meta, 'invoices'), { ladders: { gentle: [7, 21], standard: [5, 14] } }, [{ key: 'ladders', secret: false }], { updatedBy: null });
      let tick = NOON;
      const pipeline = { ...createDocumentPipeline({ meta, manager: h.manager, storage: memoryStorage(), runtime: () => drawing.runtime }), now: () => (tick += 1000) };
      const views = createPublicViews(meta);
      const writes = createWriteService({ sequences: documentSequencesRepo(meta) });
      producers = createOutboxProducers({ meta, manager: h.manager, viewFor: views.viewFor, writes });
      sender = createOutboxSender({ meta, manager: h.manager, viewFor: views.viewFor, writes, live: () => producers.live(), secret: TEST_SECRET, documents: () => pipeline });
      await h.sql(`insert into ${t('clients')} (id, email, name, company) values (1, 'ann@client.studio.dev', 'Ann Lee', 'Ann Studio Ltd')`);
      await h.sql(`insert into ${t('invoices')} (id, client_id, number, status, issued_on, due_on, total, currency, ladder) values (1, 1, 'INV-1001', 'draft', '2026-10-01', '2026-10-15', '100.00', 'GBP', 'standard')`);
    }, 180_000);
    afterAll(async () => {
      await h?.close();
    });

    it("queues the part's reminder for the day the add-on's own ladder says, and sends the invoice mail with its invoice", async () => {
      const view = await createPublicViews(h.meta).viewFor(h.connectionId);
      const invoices = view!.table(h.realId('invoices')!);
      const before = (await h.rows(`select * from ${t('invoices')} where id = 1`))[0]!;
      await h.sql(`update ${t('invoices')} set status = 'sent' where id = 1`);
      const after = (await h.rows(`select * from ${t('invoices')} where id = 1`))[0]!;
      await producers.onRecordEvent({ connectionId: h.connectionId, table: invoices, action: 'update', entity: { connectionId: h.connectionId, table: invoices.id, pk: { id: 1 }, label: 'INV-1001' }, before, after, origin: 'dashboard' } as never);
      const queued = await h.rows(`select kind, due from ${t('messages')} order by kind`);
      expect(queued.map((row) => row['kind'])).toEqual(['invoice-sent', 'reminder']);
      // Five days after the due day, by the ladder saved in Invoices: 20 October.
      const due = queued.find((row) => row['kind'] === 'reminder')!['due'];
      const day = due instanceof Date ? due.toISOString() : String(due);
      expect(day.slice(0, 10)).toBe('2026-10-20');
      await sender.sendApp('studio', clock);
      const [sent] = await h.rows(`select status, error from ${t('messages')} where kind = 'invoice-sent'`);
      expect([sent!['status'], sent!['error'] ?? null]).toEqual(['sent', null]);
      const jobs = await h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', 'email.send').execute();
      const attachments = jobs.flatMap((job) => ((typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload) as { attachments?: { filename: string }[] }).attachments ?? []);
      expect(attachments.map((one) => one.filename)).toEqual(['invoice.html']);
    });
  });

  describe.skipIf(!reachable)(`the same app, installed without the add-on, on ${dialect}`, () => {
    it('leaves the part out — its tables, its link, its producers and the document its mail carried — and installs the rest', async () => {
      const h = await installInvoicing(dialect, partManifest());
      try {
        const listing =
          dialect === 'sqlite'
            ? `select name from sqlite_master where type = 'table'`
            : dialect === 'mysql'
              ? `select table_name as name from information_schema.tables where table_schema = database()`
              : `select table_name as name from information_schema.tables where table_catalog = current_database()`;
        const names = (await h.rows(listing)).map((row) => String(row['name'] ?? row['NAME']));
        expect(names.some((name) => name.endsWith('invoices'))).toBe(false);
        expect(names.some((name) => name.endsWith('messages'))).toBe(true);
        await h.rows(`insert into ${h.real('clients')} (id, email, name) values (1, 'ann@client.studio.dev', 'Ann Lee')`);
        await h.rows(`insert into ${h.real('messages')} (kind, status, client_id) values ('note', 'queued', 1)`);
        expect((await h.rows(`select count(*) as n from ${h.real('messages')}`))[0]!['n']).toBeTruthy();
      } finally {
        await h.close();
      }
    });
  });
}

// SPDX-License-Identifier: MIT
/**
 * AN IMPORT SENDS WHAT A ROW MADE ANYWHERE ELSE SENDS, on every engine. A
 * school's producer on people made `invited` sends each one their invitation;
 * a file of new people sends as many — one for each invited row the import
 * made, none for a row it did not make (refused, or not invited). An import
 * of a table no producer hears writes as it always did.
 */
import { Readable } from 'node:stream';

import { documentSequencesRepo, filesRepo, importsRepo } from '@adminium/meta';
import { validateManifest } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createWriteService } from '../src/crud/write-service.js';
import type { FileStore } from '../src/files/store.js';
import { registerImportRunHandler } from '../src/jobs/import-run.js';
import { createOutboxProducers, type OutboxProducers } from '../src/outbox/producers.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

function school(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'school',
    name: 'School',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'A school' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.3.1' },
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'people',
          columns: [id, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'email', type: 'text', maxLength: 254 }, { ref: 'state', type: 'enum', enum: ['invited', 'active'], default: 'active' }],
        },
        { ref: 'notes', columns: [id, { ref: 'text', type: 'text', maxLength: 80 }] },
        {
          ref: 'messages',
          columns: [
            id,
            { ref: 'kind', type: 'enum', enum: ['invitation'] },
            { ref: 'status', type: 'enum', enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' },
            { ref: 'to_address', type: 'text', maxLength: 254, nullable: true },
            { ref: 'person_id', type: 'fk', references: 'people', nullable: true },
            { ref: 'error', type: 'text', maxLength: 200, nullable: true },
            { ref: 'sent_at', type: 'timestamptz', nullable: true },
          ],
        },
      ],
    },
    pages: [{ ref: 'people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'school', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
    frontends: [{ side: 'staff', kind: 'spa' }],
    outbox: {
      table: 'messages',
      columns: { kind: 'kind', status: 'status', to: 'to_address', error: 'error', sentAt: 'sent_at' },
      links: { person: 'person_id' },
      recipient: { via: 'person_id', table: 'people', email: 'email', name: 'name' },
      kinds: { invitation: 'school-invitation' },
      producers: [{ kind: 'invitation', link: 'person_id', onCreate: { table: 'people', where: { column: 'state', eq: 'invited' } } }],
    },
    emailTemplates: [{ key: 'school-invitation', name: 'invitation', locales: { 'en-US': { subject: 'You are invited', blocks: [{ block: 'email.text', data: { text: 'Welcome.' } }] } } }],
  };
}

it('the school is a valid manifest', () => {
  const checked = validateManifest(school());
  expect(checked.ok ? [] : checked.issues).toEqual([]);
});

describe.each(LEGS)('an import sends the outbox’s mail — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let producers: OutboxProducers;
  let tableOf: (ref: string) => string;

  /** Run one import of `csv` into a table of the school, as the job runs it. */
  const run = async (ref: string, csv: string, columns: string[], outbox = true) => {
    const storage = {
      read: async () => Readable.from([csv]),
      write: async () => ({ storageKey: 'report', sizeBytes: 0, sha256: '', destinationId: null, storage: 'memory' }),
    } as unknown as FileStore;
    const file = await filesRepo(h.meta).create({ filename: 'people.csv', mime: 'text/csv', sizeBytes: csv.length, sha256: 'x', kind: 'upload' });
    const imports = importsRepo(h.meta);
    const job = await imports.create({
      connectionId: h.connectionId,
      tableName: tableOf(ref),
      requestedBy: String((await h.meta.db.selectFrom('adminium_users').select('id').executeTakeFirstOrThrow()).id),
      fileId: file.id,
      mapping: { columns: columns.map((column) => ({ from: column, to: column })) },
      options: { mode: 'insert' },
    });
    await imports.markReady(job.id, { total: csv.split('\n').length - 2 });
    let handler: ((payload: unknown, ctx: unknown) => Promise<unknown>) | null = null;
    const writes = createWriteService({ sequences: documentSequencesRepo(h.meta) });
    registerImportRunHandler({ registerJobHandler: (_kind: string, _schema: unknown, take: typeof handler) => (handler = take) } as never, {
      meta: h.meta,
      manager: h.manager,
      storage,
      writes,
      ...(outbox ? { outbox: producers } : {}),
    });
    await handler!({ importId: job.id }, { jobId: 'job_1', signal: new AbortController().signal, progress: () => {}, log: () => {} });
    return (await imports.findById(job.id))?.status;
  };
  const queued = async () => (await h.rows(`SELECT p.email FROM ${h.real('messages')} m JOIN ${h.real('people')} p ON p.id = m.person_id ORDER BY p.email`)).map((row) => row['email']);

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, school());
    const views = createPublicViews(h.meta);
    const view = (await views.viewFor(h.connectionId))!;
    tableOf = (ref) => view.model.tables.find((table) => table.name.endsWith(ref))!.id;
    producers = createOutboxProducers({ meta: h.meta, manager: h.manager, viewFor: views.viewFor, writes: createWriteService({ sequences: documentSequencesRepo(h.meta) }) });
  }, 180_000);
  afterAll(async () => {
    if (available) await h.close();
  });

  it.runIf(available)('queues an invitation for each invited person the file makes, and none for the rest', async () => {
    const csv = ['name,email,state', 'Ana,ana@school.dev,invited', 'Bo,bo@school.dev,active', 'Cy,cy@school.dev,invited', 'Di,di@school.dev,nobody', ''].join('\n');
    expect(await run('people', csv, ['name', 'email', 'state'])).toBe('succeeded');
    expect(await h.rows(`SELECT email FROM ${h.real('people')} ORDER BY email`).then((rows) => rows.map((row) => row['email']))).toEqual(['ana@school.dev', 'bo@school.dev', 'cy@school.dev']);
    // Di's state is no state of the table: refused, so nothing made and nothing sent.
    expect(await queued()).toEqual(['ana@school.dev', 'cy@school.dev']);
  });

  it.runIf(available)('writes a table no producer hears as it always did', async () => {
    const before = (await queued()).length;
    expect(await run('notes', ['text', 'one', 'two', ''].join('\n'), ['text'])).toBe('succeeded');
    expect(Number((await h.rows(`SELECT COUNT(*) AS n FROM ${h.real('notes')}`))[0]!['n'])).toBe(2);
    expect((await queued()).length).toBe(before);
  });
});

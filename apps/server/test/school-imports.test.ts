// SPDX-License-Identifier: AGPL-3.0-only
/**
 * AN OFFICE'S FILES AND INVITATIONS, on SQLite, Postgres and MySQL. A
 * file of what each student owns names the student by their e-mail and the
 * course by its code, never by a key; a line naming nobody is refused with
 * what it named. A message to a person that bounces stamps their row, while
 * it still holds the address that bounced.
 */
import { Readable } from 'node:stream';

import { documentSequencesRepo, filesRepo, importsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { schoolPeople, withClassMail } from '../../../packages/manifest/test/school-people-fixture.js';
import { createWriteService } from '../src/crud/write-service.js';
import type { FileStore } from '../src/files/store.js';
import { registerImportRunHandler } from '../src/jobs/import-run.js';
import { createOutboxProducers } from '../src/outbox/producers.js';
import { createOutboxSender } from '../src/outbox/sender.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { TEST_SECRET } from './helpers.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.16' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

describe.each(LEGS)('an office’s files and invitations — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let views: ReturnType<typeof createPublicViews>;
  /** A table of the app's, by its manifest name, as the snapshot holds it. */
  const tableOf = async (ref: string) => {
    const view = (await views.viewFor(h.connectionId))!;
    const real = h.real(ref);
    return view.table((view.model.tables.find((table) => table.name === real) ?? view.model.tables.find((table) => table.name === ref)!).id);
  };

  const run = async (csv: string, columns: { from: string; to: string | null; by?: string }[]) => {
    let report = '';
    const storage = {
      read: async () => Readable.from([csv]),
      write: async (input: { bytes: string }) => {
        report = input.bytes;
        return { storageKey: 'report', sizeBytes: 0, sha256: '', destinationId: null, storage: 'memory' };
      },
    } as unknown as FileStore;
    const file = await filesRepo(h.meta).create({ filename: 'owns.csv', mime: 'text/csv', sizeBytes: csv.length, sha256: 'x', kind: 'upload' });
    const office = await usersRepo(h.meta).create({ email: `office${String(Date.now())}@school.test`, name: 'Office', status: 'active' });
    await rolesRepo(h.meta).assignToUser(office.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    const table = (await tableOf('enrolments')).id;
    const job = await importsRepo(h.meta).create({ connectionId: h.connectionId, tableName: table, requestedBy: office.id, fileId: file.id, mapping: { columns }, options: { mode: 'insert' } });
    await importsRepo(h.meta).markReady(job.id, { total: csv.split('\n').length - 2 });
    let handler: ((payload: unknown, ctx: unknown) => Promise<unknown>) | null = null;
    registerImportRunHandler({ registerJobHandler: (_kind: string, _schema: unknown, fn: typeof handler) => (handler = fn) } as never, { meta: h.meta, manager: h.manager, storage });
    await handler!({ importId: job.id, userId: office.id }, { jobId: `job_${job.id}`, signal: new AbortController().signal, progress: () => {}, log: () => {} }).catch((error: unknown) => {
      report = String((error as Error).message);
    });
    return report;
  };

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, withClassMail(schoolPeople()));
    views = createPublicViews(h.meta);
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (2, 'Noor', 'noor@example.com')`);
    await h.rows(`insert into courses (id, title, code) values (1, 'Spanish', 'ES-B1'), (2, 'French', 'FR-A2')`);
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await h.close();
  });

  it.skipIf(!available)('brings in what each student owns, named by e-mail and course code', async () => {
    const csv = ['student,course,state,starts', 'mia@example.com,ES-B1,active,2026-09-01 08:00:00', 'noor@example.com,FR-A2,active,2026-09-01 08:00:00', 'eve@example.com,ES-B1,active,2026-09-01 08:00:00', 'mia@example.com,XX-99,active,2026-09-01 08:00:00', ''].join('\n');
    const report = await run(csv, [
      { from: 'student', to: 'person_id', by: 'email' },
      { from: 'course', to: 'course_id', by: 'code' },
      { from: 'state', to: 'state' },
      { from: 'starts', to: 'starts_at' },
    ]);
    const rows = (await h.rows(`select person_id, course_id from enrolments order by person_id`)).map((row) => [Number(row['person_id']), Number(row['course_id'])]);
    expect(rows).toEqual([
      [1, 1],
      [2, 2],
    ]);
    // The lines naming nobody: refused with what they named.
    expect(report).toContain('eve@example.com');
    expect(report).toContain('XX-99');
  });

  it.skipIf(!available)('refuses to name a row by a column two rows could share', async () => {
    const report = await run(['student,course', 'mia@example.com,Spanish', ''].join('\n'), [
      { from: 'student', to: 'person_id', by: 'email' },
      { from: 'course', to: 'course_id', by: 'title' },
    ]);
    // The import is refused whole, before a line is read: nothing is brought in.
    expect(report === '' || report.includes('title is not a column of')).toBe(true);
    expect(await h.rows(`select id from enrolments where course_id = 1 and person_id = 1`)).toHaveLength(1);
    const runs = await importsRepo(h.meta).list({ limit: 1 });
    expect(runs[0]?.status).toBe('failed');
  });

  it.skipIf(!available)('stamps the person a bounced message was to, while the row holds that address', async () => {
    const writes = createWriteService({ sequences: documentSequencesRepo(h.meta) });
    const producers = createOutboxProducers({ meta: h.meta, manager: h.manager, viewFor: views.viewFor, writes });
    const sender = createOutboxSender({ meta: h.meta, manager: h.manager, viewFor: views.viewFor, writes, live: () => producers.live(), secret: TEST_SECRET, hostFor: async () => 'school.example' });
    const messages = (await tableOf('messages')).id;
    await h.rows(
      `insert into messages (id, kind, status, to_address, customer_id, sent_at) values (1, 'class-change', 'sent', 'mia@example.com', 1, '2026-12-17 10:00:00'), (2, 'class-change', 'sent', 'old@example.com', 2, '2026-12-17 10:00:00')`,
    );
    await sender.markUndelivered({ app: 'studio', connectionId: h.connectionId, table: messages, pk: { id: 1 } } as never, new Error('550 mailbox unavailable'));
    await sender.markUndelivered({ app: 'studio', connectionId: h.connectionId, table: messages, pk: { id: 2 } } as never, new Error('550 mailbox unavailable'));
    const people = await h.rows(`select id, bounced_at from customers order by id`);
    expect(people[0]!['bounced_at']).not.toBeNull();
    // Noor's row holds another address than the one that bounced: not hers to be marked.
    expect(people[1]!['bounced_at']).toBeNull();
  });
});

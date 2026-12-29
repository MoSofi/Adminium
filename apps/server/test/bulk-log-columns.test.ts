// SPDX-License-Identifier: MIT
/**
 * The log's one entry for a change of many rows names the columns it moved,
 * worked-out ones too, on every engine: a bulk edit, its undo and an import.
 */
import { auditRepo, filesRepo, importsRepo, permissionsRepo, rolesRepo, type MetaDb } from '@adminium/meta';
import { Readable } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';

import { columnsMoved } from '../src/crud/write-values.js';
import type { FileStore } from '../src/files/store.js';
import { registerImportRunHandler } from '../src/jobs/import-run.js';
import { asUser } from './connections-helpers.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { dataRoutesOver, type DataRoutes } from './invoicing-routes.helpers.js';
import { seedSettings, settledWriter } from './invoicing-writes.helpers.js';

describe('the columns a change of many rows moved', () => {
  it('each once, a value written another way being no change, and none known once a row could not be read again', () => {
    expect(columnsMoved([{ before: { id: 1, a: '5.00', b: null }, after: { id: 1, a: 5, b: 'x' } }, { before: { id: 2, b: 'y' }, after: { id: 2, b: 'z' } }])).toEqual({ columns: ['b'] });
    expect(columnsMoved([])).toEqual({ columns: [] });
    expect(columnsMoved([{ before: { a: 1 }, after: { a: 2 } }, { before: { a: 1 }, after: undefined }])).toEqual({});
  });
});

let open: InvoicingHarness | null = null;
let routes: DataRoutes | null = null;
afterEach(async () => {
  await routes?.close();
  routes = null;
  await open?.close();
  open = null;
});

const last = async (meta: MetaDb, action: string) => (await auditRepo(meta).list({ limit: 100 })).find((one) => one.action === action)?.changes as { after: Record<string, unknown> } | undefined;

describe.each(LEGS)('the entry of a change of many rows, on %s', (dialect, reachable) => {
  it.skipIf(!reachable)('names the columns moved by a bulk edit, by its undo and by an import', async () => {
    const h = await installInvoicing(dialect);
    open = h;
    await seedSettings(h);
    const w = await settledWriter(h);
    const client = await w.create('clients', { email: 'ann@example.test', name: 'Ann' });
    const invoice = await w.create('invoices', { client_id: client['id'] });
    const other = await w.create('invoices', { client_id: client['id'] });
    for (const one of [invoice, other]) await w.create('invoice_lines', { invoice_id: one['id'], qty: '1', rate: '100' });
    const r = await dataRoutesOver(h, dialect);
    routes = r;
    const bulk = async (ref: string, body: unknown) => {
      const res = await r.t.app.inject({ method: 'POST', url: `/api/v1/data/${r.connectionId}/${r.table(ref)}/bulk`, headers: asUser(r.t.users.admin), payload: body as never });
      expect(res.statusCode, res.body).toBe(200);
      return res.json<{ undoToken?: string | null; data?: { undoToken?: string | null } }>();
    };

    // The totals are worked out from the rate: moved too.
    await bulk('invoices', { action: 'update', ids: [invoice, other].map((one) => String(one['id'])), values: { tax_rate: '7' } });
    expect((await last(r.t.meta, 'record.bulk-update'))!.after).toMatchObject({ succeeded: 2, columns: ['balance', 'tax', 'tax_rate', 'total'] });
    // A table with no worked-out money offers the undo.
    const reply = await bulk('clients', { action: 'update', ids: [String(client['id'])], values: { tax_rate: '9', name: 'Ann' } });
    const undone = await r.undo((reply.undoToken ?? reply.data?.undoToken)!);
    expect(undone.statusCode, undone.body).toBe(200);
    expect((await last(r.t.meta, 'record.undo'))!.after).toMatchObject({ restored: 1, columns: ['tax_rate'] });

    // An import that changes rows says which columns; one that only adds rows, that it changed none.
    const importer = String((await h.meta.db.selectFrom('adminium_users').select('id').executeTakeFirstOrThrow()).id);
    const table = w.targetOf('clients').table.id;
    const reads = await rolesRepo(h.meta).create({ slug: 'import-reader', name: 'Import reader' });
    await permissionsRepo(h.meta).grant(reads.id, 'table', `${h.connectionId}/${table}`, { read: true, create: true, update: true, delete: false, export: false, import: true } as never);
    await rolesRepo(h.meta).assignToUser(importer, reads.id);
    const bringIn = async (csv: string, options: Record<string, unknown>) => {
      const storage = { read: async () => Promise.resolve(Readable.from([csv])), write: async () => Promise.resolve({ storageKey: 'r', sizeBytes: 0, sha256: '', destinationId: null, storage: 'memory' }) } as unknown as FileStore;
      const file = await filesRepo(h.meta).create({ filename: 'clients.csv', mime: 'text/csv', sizeBytes: csv.length, sha256: 'x', kind: 'upload' });
      const job = await importsRepo(h.meta).create({
        connectionId: h.connectionId,
        tableName: table,
        requestedBy: importer,
        fileId: file.id,
        mapping: { columns: csv.split('\n')[0]!.split(',').map((column) => ({ from: column, to: column })) },
        options: options as never,
      });
      await importsRepo(h.meta).markReady(job.id, { total: 1 });
      let handler: ((payload: unknown, ctx: unknown) => Promise<unknown>) | null = null;
      registerImportRunHandler({ registerJobHandler: (_kind: string, _schema: unknown, run: typeof handler) => (handler = run) } as never, { meta: h.meta, manager: h.manager, storage });
      await handler!({ importId: job.id }, { jobId: 'job_1', signal: new AbortController().signal, progress: () => {}, log: () => {} });
      return (await last(h.meta, 'record.import'))!.after;
    };
    expect(await bringIn(`id,name\n${String(client['id'])},Anna\n`, { mode: 'upsert', matchColumn: 'id' })).toMatchObject({ inserted: 0, updated: 1, columns: ['name'] });
    expect(await bringIn('email,name\ncat@example.test,Cat\n', { mode: 'insert' })).toMatchObject({ inserted: 1, updated: 0, columns: [] });
  }, 120_000);
});

// SPDX-License-Identifier: MIT
/**
 * THE ORIGINAL IS OF THE MOMENT A ROW IS ISSUED, on every engine.
 *
 * The rows are written by the write service, as every door writes them, over
 * a manager whose saves tell what they issued. A job is only what was queued:
 * a test runs it when it says so, and what happens before that (a customer
 * renamed, a row voided, a server gone) must not reach the paper.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { addOnSettingsRepo, createSqliteMetaDb, documentProfilesRepo, documentsRepo, filesRepo, firstRun, manifestsRepo, originalDuesRepo, rolesRepo, settingsRepo, usersRepo, NO_HELD_KEYS, type DocumentProfile, type DocumentRow, type EnqueueJobInput, type OriginalDue } from '@adminium/meta';
import BetterSqlite3 from 'better-sqlite3';
import { MysqlDriver, PostgresDriver, SqliteDriver, sql, type Kysely } from 'kysely';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createSampleDataService, findSampleApp } from '../src/apps/sample-data.js';
import { createAppStore } from '../src/apps/store.js';
import { decryptSecret, encryptSecret } from '../src/config/secrets.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import type { AddOnRuntimeState } from '../src/add-ons/runtime.js';
import { insertRows, uncheckedForUndo, updateRows } from '../src/crud/write-service.js';
import { createDocumentPipeline } from '../src/documents/compose.js';
import { createDuesWatch, enqueueDues, makeDue, type DuesDeps } from '../src/documents/dues.js';
import { ORIGINAL_NOTICE_KIND } from '../src/documents/originals.js';
import { checkOriginal, renderDocument, renderOwed, type RenderDeps, type RenderRequest } from '../src/documents/render.js';
import { beatStore } from '../src/documents/store-away.js';
import { emailSecretKey } from '../src/email/config.js';
import { emailEnvelopeKey } from '../src/email/send.js';
import type { DestinationResolver } from '../src/files/destinations.js';
import { createLocalDriver } from '../src/files/drivers/local.js';
import { createS3Driver } from '../src/files/drivers/s3.js';
import { createSpool } from '../src/files/spool.js';
import { createFileStore } from '../src/files/store.js';
import { createOutboxProducers } from '../src/outbox/producers.js';
import { createOutboxSender, type OutboxSender } from '../src/outbox/sender.js';
import { findInMeta } from '../src/privacy/meta-sources.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { sweepDocuments } from '../src/retention/documents.js';
import { addOnManifest } from './app-add-ons.helpers.js';
import { installStudio, NOON, type StudioHarness } from './app-documents.helpers.js';
import { booksShape, drawingAddOn, HELD, lostOf, originalsManifest, SAMPLE } from './document-originals.helpers.js';
import { TEST_SECRET } from './helpers.js';
import { startS3Stub } from './helpers/s3-stub.js';
import { LEGS, writerFor } from './invoicing-install.helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const MINUTE = 60_000;
/** The sample's invoice, sent: it was never sent to anybody. */
const SENT_SAMPLE = { ...SAMPLE, tables: SAMPLE.tables.map((table) => (table.ref === 'invoices' ? { ...table, rows: table.rows.map((row) => ({ ...row, status: 'sent', issued_on: '2026-09-01' })) } : table)) };

/** Each engine, and SQLite once more with the app's rows and Adminium's own in one file, as a first start sets it up. */
const WHERE: [(typeof LEGS)[number][0], boolean, string][] = [...LEGS.map(([dialect, reachable]): [(typeof LEGS)[number][0], boolean, string] => [dialect, reachable, dialect]), ['sqlite', true, 'one SQLite file']];

for (const [dialect, reachable, named] of WHERE) {
  describe.skipIf(!reachable)(`an original made of the moment its row is issued on ${named}`, () => {
    const oneFile = named !== dialect;
    let h: StudioHarness;
    let store: MetaHandle;
    let pipeline: RenderDeps;
    let deps: DuesDeps;
    let writer: Awaited<ReturnType<typeof writerFor>>;
    let invoice: DocumentProfile;
    let cancellation: DocumentProfile;
    let served: Awaited<ReturnType<StudioHarness['serve']>>;
    let sender: OutboxSender;
    let owner: string;
    let clock = NOON;
    let people = 100;
    let queued: EnqueueJobInput[] = [];
    const addOn = drawingAddOn();
    let runtime: AddOnRuntimeState | null = addOn.now;
    const t = (ref: string) => h.real(ref);

    const run = async (statement: string, manager = h.manager): Promise<Record<string, unknown>[]> => {
      const { db } = await manager.data(h.connectionId);
      return (await sql.raw<Record<string, unknown>>(statement).execute(db)).rows;
    };
    /** A customer of their own, so that nothing of one test reaches another. */
    const customer = async (more: Record<string, unknown> = {}): Promise<number> => {
      const id = (people += 1);
      await writer.create('clients', { id, email: `c${String(id)}@north-studio.dev`, name: 'Cara', company: `Cara Makes ${String(id)}`, language: 'de-DE', ...more });
      return id;
    };
    const draft = async (client: number): Promise<number> => {
      const id = Number((await writer.create('invoices', { client_id: client, total: '100', currency: 'EUR' }))['id']);
      await writer.create('invoice_lines', { invoice_id: id, position: 1, description: 'Design', qty: '1', rate: '100' });
      return id;
    };
    const send = async (id: number) => await writer.update('invoices', id, { status: 'sent', issued_on: '2026-09-10' });
    const issue = async (client: number): Promise<number> => {
      const id = await draft(client);
      await send(id);
      return id;
    };
    /** Gone by somebody's own statement: no door of the app's deletes a numbered invoice. */
    const wipe = async (id: number): Promise<void> => {
      await run(`delete from ${t('invoice_lines')} where invoice_id = ${String(id)}`);
      await run(`delete from ${t('invoices')} where id = ${String(id)}`);
    };
    const cancel = async (id: number) => await writer.update('invoices', id, { status: 'void' });
    /** The queue's work, once each. */
    const work = async (): Promise<void> => {
      const jobs = queued;
      queued = [];
      for (const job of jobs) for (const id of (job.payload as { ids: string[] }).ids) await makeDue(deps, id, 'job_1');
    };
    const dues = async (id: number): Promise<OriginalDue[]> => await originalDuesRepo(h.meta).ofRow(h.connectionId, { table: invoice.table, pk: { id } });
    const registerOf = async (id: number) => (await h.meta.db.selectFrom('adminium_documents').selectAll().where('entityId', '=', `id=${String(id)}`).orderBy('id').execute()) as unknown as { id: string; status: string; error: string | null; originalKey: string | null; fileId: string | null; htmlFileId: string | null; subject: unknown }[];
    const originalsOf = async (id: number): Promise<DocumentRow[]> => await documentsRepo(h.meta).originalsOf(h.connectionId, { table: invoice.table, pk: { id } });
    const ask = async (id: number, more: Partial<RenderRequest> = {}, profile = invoice, by = pipeline) => await renderDocument(by, { profileId: profile.id, pk: { id }, reuse: true, ...more });
    const drawn = async (id: number, more: Partial<RenderRequest> = {}, profile = invoice, by = pipeline): Promise<DocumentRow> => {
      const outcome = await ask(id, more, profile, by);
      if (outcome.status !== 'rendered') throw new Error(`not drawn: ${JSON.stringify(outcome)}`);
      return outcome.document;
    };
    const textOf = async (document: DocumentRow): Promise<string> => {
      const file = (await filesRepo(h.meta).findById(document.fileId!))!;
      const chunks: Buffer[] = [];
      for await (const chunk of (await h.storage.read(file)) as unknown as AsyncIterable<Buffer>) chunks.push(Buffer.from(chunk));
      return Buffer.concat(chunks).toString('utf8');
    };
    const notices = async (number: string) => ((await h.meta.db.selectFrom('adminium_notifications').selectAll().where('kind', '=', ORIGINAL_NOTICE_KIND).where('userId', '=', owner).execute()) as unknown as { title: string; body: string }[]).filter((one) => one.title.includes(number));
    const numberOf = async (id: number): Promise<string> => String((await run(`select number from ${t('invoices')} where id = ${String(id)}`))[0]!['number']);
    /** The same server without a place to keep files. */
    const noStorage = (): RenderDeps => ({ ...pipeline, storage: { ...h.storage, write: async () => Promise.reject(new Error('no storage')) } as RenderDeps['storage'] });

    beforeAll(async () => {
      let file: string | undefined;
      if (oneFile) {
        file = join(await mkdtemp(join(tmpdir(), 'one-file-')), 'adminium.db');
        const database = new BetterSqlite3(file);
        database.pragma('journal_mode = WAL');
        const meta = createSqliteMetaDb({ database });
        await firstRun(meta);
        store = { meta, destroy: async () => meta.db.destroy().catch(() => undefined), again: async () => Promise.resolve({ meta, close: async () => Promise.resolve() }) };
      } else store = await META_ENGINES.find((one) => one.name === dialect)!.make();
      h = await installStudio(dialect, originalsManifest({ workedOut: true }), async (meta) => {
        await manifestsRepo(meta, { encrypt: (v) => v, decrypt: (v) => v }).install({ manifestKey: 'invoices', version: '1.0.0', kind: 'add-on', source: 'file', document: addOnManifest('invoices', { compatibility: { minAdminiumVersion: '0.4.22', requires: [] }, addOn: { attaches: [{ app: 'studio' }], slots: [], shapes: [booksShape()] } }) });
      }, undefined, store.meta, { 'seeds/studio.sample.json': JSON.stringify(SENT_SAMPLE) }, file);
      pipeline = { ...createDocumentPipeline({ meta: h.meta, manager: h.manager, storage: h.storage, runtime: () => runtime }), now: () => (clock += 10) };
      Object.assign(h.pipeline, pipeline);
      deps = { meta: h.meta, manager: h.manager, pipeline, enqueue: (job) => Promise.resolve(void queued.push(job)), now: () => clock };
      h.manager.watchCommits(createDuesWatch(deps));
      writer = await writerFor(h);
      const profiles = await documentProfilesRepo(h.meta).listOwnedBy(h.connectionId, 'studio');
      invoice = profiles.find((one) => one.kind === 'invoice')!;
      cancellation = profiles.find((one) => one.kind === 'credit-note')!;
      // Only a sent one has an invoice, as an app says it.
      await documentProfilesRepo(h.meta).patch(invoice.id, { options: { ...(invoice.options as object), where: { column: 'status', in: ['sent'] } } });
      const user = await usersRepo(h.meta).create({ email: 'boss@test', name: 'Boss' });
      await rolesRepo(h.meta).assignToUser(user.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
      owner = user.id;
      await settingsRepo(h.meta).set('email.smtp', { host: 'localhost', port: 587, user: 'postmaster', passEncrypted: encryptSecret('hunter2', emailSecretKey(TEST_SECRET)), from: 'Studio <no-reply@north-studio.dev>', secure: false } as never);
      const views = createPublicViews(h.meta);
      const producers = createOutboxProducers({ meta: h.meta, manager: h.manager, viewFor: views.viewFor, writes: writer.writes });
      sender = createOutboxSender({ meta: h.meta, manager: h.manager, viewFor: views.viewFor, writes: writer.writes, live: () => producers.live(), secret: TEST_SECRET, documents: () => pipeline });
      served = await h.serve();
    }, 180_000);

    beforeEach(() => {
      runtime = addOn.now;
      Object.assign(addOn.state, { deaf: false, on: true, bySettings: false, held: false, needsAddress: false, needsTown: false, refusesOld: false, fails: false, wait: null, prints: null, asks: null, inputs: [], checks: [] });
      queued = [];
      clock += 1000;
    });

    afterAll(async () => {
      await served?.close();
      await h?.close();
      await store?.destroy();
    });

    it('says what stood in the records when it was sent, whoever opens it and however late', async () => {
      const client = await customer();
      const id = await draft(client);
      expect([await dues(id), queued]).toEqual([[], []]);
      const sentAt = clock;
      await send(id);
      expect(queued).toHaveLength(1);
      // Before the mails: one about this row waits for it, and not for long.
      expect(queued[0]!.priority).toBe(1);
      expect(await dues(id)).toMatchObject([{ kind: 'invoice', state: 'waiting', number: await numberOf(id) }]);

      await writer.update('clients', client, { company: 'Renamed Ltd', language: 'fr-FR' });
      clock += 3 * 24 * 60 * MINUTE;
      const byStaff = await drawn(id, { actorKind: 'user', requestedBy: owner, locale: 'en-US' });
      const text = await textOf(byStaff);
      expect(text).toContain(`Cara Makes ${String(client)}`);
      expect(text).not.toContain('Renamed');
      expect(byStaff.locale).toBe('de-DE');
      // Its own day is the day it was sent on.
      expect(addOn.state.inputs[0]).toMatchObject({ original: { others: [] }, subject: { fields: { issuedAt: new Date(sentAt).toISOString().slice(0, 10) } } });
      expect(await dues(id)).toEqual([]);
      await work();
      expect((await drawn(id)).id).toBe(byStaff.id);
      expect(addOn.state.inputs).toHaveLength(1);
    });

    it('is made by the job when nobody opens it, and mailed to nobody by that', async () => {
      const id = await issue(await customer());
      await work();
      expect(await originalsOf(id)).toMatchObject([{ kind: 'invoice', status: 'rendered', delivery: null }]);
      expect(await dues(id)).toEqual([]);
    });

    it('is made whichever way the row was issued', async () => {
      const client = await customer();
      const { db } = await h.manager.data(h.connectionId);
      const table = writer.targetOf('invoices').table;
      // Moved to sent; and written many at once, issued already, as an import does.
      const one = await issue(client);
      const from = one + 1000;
      await insertRows(db, dialect, table, uncheckedForUndo([0, 1, 2].map((n) => ({ id: from + n, client_id: client, number: `IMP-${String(from + n)}`, status: n === 2 ? 'draft' : 'sent', issued_on: '2026-09-10', total: '5', currency: 'EUR' }))));
      await writer.update('clients', client, { company: 'Renamed Ltd' });
      await work();
      for (const id of [one, from, from + 1]) expect(await textOf((await originalsOf(id))[0]!)).toContain(`Cara Makes ${String(client)}`);
      expect(await originalsOf(from + 2)).toEqual([]);
    });

    it('is one, with the job, a person and a second server at the same moment', async () => {
      const id = await issue(await customer());
      const again = await store.again();
      const twin = await h.twin();
      const second = { ...createDocumentPipeline({ meta: again.meta, manager: twin.manager, storage: h.storage, runtime: () => addOn.now }), now: () => (clock += 10) };
      let here = 0;
      let open!: () => void;
      const all = new Promise<void>((resolve) => (open = resolve));
      addOn.state.wait = async () => {
        if ((here += 1) === 3) open();
        await all;
      };
      const [due] = await dues(id);
      const made = await Promise.all([makeDue(deps, due!.id), drawn(id), makeDue({ ...deps, meta: again.meta, pipeline: second }, due!.id)]);
      await twin.close();
      await again.close();
      expect(here).toBe(3);
      expect([made[0], made[2]]).toEqual(['made', 'made']);
      expect(await originalsOf(id)).toMatchObject([{ id: made[1].id }]);
      expect(await registerOf(id)).toHaveLength(1);
      expect(await dues(id)).toEqual([]);
    });

    it('is made after a server that stopped: before its job, before it knew its save was kept, and between file and register', async () => {
      const lost = await issue(await customer());
      const unsure = await issue(await customer());
      const torn = await issue(await customer());
      queued = [];
      await h.meta.db.updateTable('adminium_original_dues').set({ state: 'writing' }).where('entityId', '=', `id=${String(unsure)}`).execute();
      // Stopped right after the first of its files was kept: nothing of that server is heard again.
      const [due] = await dues(torn);
      const gone = stoppable(h.meta);
      const storage = {
        ...h.storage,
        write: async (...args: Parameters<typeof h.storage.write>) => {
          const kept = await h.storage.write(...args);
          gone.stop();
          return kept;
        },
      } as RenderDeps['storage'];
      await expect(makeDue({ ...deps, meta: gone.meta, pipeline: { ...pipeline, meta: gone.meta, storage } }, due!.id)).rejects.toThrow('stopped');
      expect(await originalsOf(torn)).toEqual([]);

      // The look leaves the first minute to the jobs.
      expect(await enqueueDues(deps)).toBe(0);
      clock += 2 * MINUTE;
      expect(await enqueueDues(deps)).toBeGreaterThanOrEqual(3);
      await work();
      for (const id of [lost, unsure, torn]) {
        expect(await originalsOf(id)).toHaveLength(1);
        expect((await registerOf(id)).filter((one) => one.status === 'rendered')).toHaveLength(1);
        expect(await dues(id)).toEqual([]);
      }
    });

    it('is one after a stop, on a disk and in a bucket', async () => {
      const bucket = await startS3Stub();
      const root = await mkdtemp(join(tmpdir(), 'originals-'));
      const drivers = {
        disk: createLocalDriver({ root: join(root, 'files') }),
        bucket: createS3Driver({ config: { endpoint: bucket.endpoint, region: 'us-east-1', bucket: bucket.bucket, prefix: 'p', forcePathStyle: true }, credentials: { accessKeyId: 'AK', secretAccessKey: 'SK' } }),
      };
      try {
        for (const driver of Object.values(drivers)) {
          const destinations = { driverFor: () => Promise.resolve(driver), defaultDestinationId: () => Promise.resolve(null) } as unknown as DestinationResolver;
          const storage = createFileStore({ spool: createSpool({ dataDir: root }), destinations, files: filesRepo(h.meta) });
          const id = await issue(await customer());
          const [due] = await dues(id);
          const gone = stoppable(h.meta);
          const stopping = { ...storage, write: async (...args: Parameters<typeof storage.write>) => storage.write(...args).finally(() => gone.stop()) };
          await expect(makeDue({ ...deps, meta: gone.meta, pipeline: { ...pipeline, meta: gone.meta, storage: stopping } }, due!.id)).rejects.toThrow('stopped');
          expect(await makeDue({ ...deps, pipeline: { ...pipeline, storage } }, due!.id)).toBe('made');
          const [made, ...more] = await originalsOf(id);
          expect(more).toEqual([]);
          const chunks: Buffer[] = [];
          for await (const chunk of (await storage.read((await filesRepo(h.meta).findById(made!.fileId!))!)) as unknown as AsyncIterable<Buffer>) chunks.push(Buffer.from(chunk));
          expect(Buffer.concat(chunks).toString('utf8')).toContain('Cara Makes');
        }
        expect(bucket.objects.size).toBeGreaterThanOrEqual(2);
      } finally {
        await bucket.close();
        await rm(root, { recursive: true, force: true });
      }
    });

    it('hands out the other’s when a second server makes it in the middle of this one’s draw', async () => {
      const id = await issue(await customer());
      const [due] = await dues(id);
      let raced = false;
      const db = new Proxy(h.meta.db, {
        get: (target, key) => {
          if (key === 'insertInto')
            return (table: string) => {
              const into = target.insertInto(table as never);
              if (table !== 'adminium_documents' || raced) return into;
              raced = true;
              // The other server is done right after this one wrote its row, and clears away what it finds of it.
              return { values: (row: never) => ({ execute: async () => { await into.values(row).execute(); expect(await makeDue(deps, due!.id)).toBe('made'); } }) };
            };
          const value = Reflect.get(target, key) as unknown;
          return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value;
        },
      });
      expect(await makeDue({ ...deps, pipeline: { ...pipeline, meta: { ...h.meta, db } as typeof h.meta } }, due!.id)).toBe('made');
      expect(raced).toBe(true);
      const [one, ...more] = await registerOf(id);
      expect(more).toEqual([]);
      const files = await h.meta.db.selectFrom('adminium_files').select('id').where('kind', '=', 'document').where('entityConnectionId', '=', h.connectionId).where('entityId', '=', String(id)).execute();
      expect(files.map((file) => file.id).sort()).toEqual([one!.fileId, one!.htmlFileId].filter((file) => file !== null).sort());
    });

    it('leaves no file behind when the register could not be told, and is made the next time', async () => {
      const id = await issue(await customer());
      const [due] = await dues(id);
      const filesOf = async () => await h.meta.db.selectFrom('adminium_files').select('id').where('kind', '=', 'document').where('entityConnectionId', '=', h.connectionId).where('entityId', '=', String(id)).execute();
      const db = new Proxy(h.meta.db, {
        get: (target, key) => {
          if (key === 'updateTable') return (table: string) => { if (table === 'adminium_documents') throw new Error('the register is away'); return target.updateTable(table as never); };
          // Its original is written in one transaction with the end of its number's hold.
          if (key === 'transaction') return () => { throw new Error('the register is away'); };
          const value = Reflect.get(target, key) as unknown;
          return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value;
        },
      });
      const away = { ...h.meta, db } as typeof h.meta;
      expect(await makeDue({ ...deps, pipeline: { ...pipeline, meta: away } }, due!.id)).toBe('later');
      expect(await originalsOf(id)).toEqual([]);
      expect(await filesOf()).toEqual([]);
      expect(await makeDue(deps, due!.id)).toBe('made');
      expect((await filesOf()).length).toBeGreaterThan(0);
    });

    it('issues nothing whose words could not be kept, and owes nothing for a save that was not', async () => {
      const id = await draft(await customer());
      await h.meta.db.schema.alterTable('adminium_original_dues').renameTo('dues_away').execute();
      try {
        await expect(send(id)).rejects.toThrow();
      } finally {
        await h.meta.db.schema.alterTable('dues_away').renameTo('adminium_original_dues').execute();
      }
      expect(await run(`select status from ${t('invoices')} where id = ${String(id)}`)).toMatchObject([{ status: 'draft' }]);

      const { db } = await h.manager.data(h.connectionId);
      await expect(
        (db as Kysely<SourceDatabase>).transaction().execute(async (tx) => {
          await writer.writes.update({ target: { ...writer.targetOf('invoices'), db: tx }, pk: { id }, values: { status: 'sent', issued_on: '2026-09-10' }, context: writer.desk, announce: async () => {} });
          throw new Error('taken back');
        }),
      ).rejects.toThrow('taken back');
      expect(await dues(id)).toEqual([]);

      // Written down by a server that stopped before its save was kept: the row says it was not.
      await send(id);
      queued = [];
      await run(`update ${t('invoices')} set status = 'draft' where id = ${String(id)}`);
      const [due] = await dues(id);
      expect(await makeDue(deps, due!.id)).toBe('later');
      clock += 61 * MINUTE;
      expect(await makeDue(deps, due!.id)).toBe('none');
      expect([await dues(id), await originalsOf(id)]).toEqual([[], []]);
    });

    it('waits for a missing detail, and takes nothing but that from the record as it is now', async () => {
      addOn.state.needsAddress = true;
      const client = await customer();
      const id = await issue(client);
      const number = await numberOf(id);
      await work();
      expect(await dues(id)).toMatchObject([{ state: 'held', error: 'HELD: the customer has no address' }]);
      const [told, ...more] = await notices(number);
      expect([told!.body.includes(HELD['en-US']), more]).toEqual([true, []]);
      // Looked at again by itself, and nobody is told the same twice.
      clock += 61 * MINUTE;
      expect(await enqueueDues(deps)).toBeGreaterThan(0);
      await work();
      expect(await notices(number)).toHaveLength(1);
      expect((await registerOf(id)).filter((one) => one.status === 'failed')).toHaveLength(1);

      await writer.update('clients', client, { company: 'Renamed Ltd', place: '7 New Road' });
      const made = await drawn(id);
      const text = await textOf(made);
      expect(text).toContain('7 New Road');
      expect(text).toContain(`Cara Makes ${String(client)}`);
      expect(text).not.toContain('Renamed');
      expect(await registerOf(id)).toMatchObject([{ id: made.id }]);
      expect(await dues(id)).toEqual([]);
    });

    it('takes a detail that was filled in before anybody asked, at the first question', async () => {
      addOn.state.needsAddress = true;
      const client = await customer();
      const id = await issue(client);
      expect(await dues(id)).toMatchObject([{ state: 'waiting' }]);
      await writer.update('clients', client, { company: 'Renamed Ltd', place: '7 New Road' });
      const made = await drawn(id, { actorKind: 'user' });
      const text = await textOf(made);
      expect([text.includes('7 New Road'), text.includes(`Cara Makes ${String(client)}`), text.includes('Renamed')]).toEqual([true, true, false]);
      expect(await registerOf(id)).toMatchObject([{ id: made.id }]);
      expect(await dues(id)).toEqual([]);
      expect(await notices(await numberOf(id))).toEqual([]);

      // The street of another place, filled in at once: the first answer already says that it does not go with the row.
      Object.assign(addOn.state, { needsAddress: false, needsTown: true });
      const moving = await customer({ place: '1 Old Road' });
      const moved = await issue(moving);
      await writer.update('clients', moving, { place: '9 New Road', town: 'Newville' });
      expect(await ask(moved, { actorKind: 'user' })).toMatchObject({ status: 'failed', held: { says: HELD } });
      expect(addOn.state.inputs.at(-1)!.original).toEqual({ others: [], parted: ['clientTown'] });

      // Nothing was filled in: asked once more, held as before, and the owner is told once.
      queued = [];
      const bare = await issue(await customer());
      Object.assign(addOn.state, { needsAddress: true, needsTown: false, inputs: [] });
      await work();
      expect(addOn.state.inputs).toHaveLength(2);
      expect(await dues(bare)).toMatchObject([{ state: 'held', attempts: 1, error: 'HELD: the customer has no address' }]);
      expect(await notices(await numberOf(bare))).toHaveLength(1);
      expect((await registerOf(bare)).filter((one) => one.status === 'failed')).toHaveLength(1);
    });

    it('names no address that never was: the town of a new address is no part of the old one', async () => {
      addOn.state.needsTown = true;
      const client = await customer({ place: '1 Old Road' });
      const moved = await issue(client);
      const same = await issue(await customer({ place: '3 Same Road' }));
      await work();
      expect(await dues(moved)).toMatchObject([{ state: 'held' }]);

      // Moved: the street it was issued with stays, and gets no town of another place.
      await writer.update('clients', client, { place: '9 New Road', town: 'Newville' });
      expect(await ask(moved)).toMatchObject({ status: 'failed', held: { says: HELD } });
      const last = addOn.state.inputs.at(-1)!;
      expect(last.original).toEqual({ others: [], parted: ['clientTown'] });
      expect(JSON.stringify(last.subject)).toContain('1 Old Road');
      expect(JSON.stringify(last.subject)).not.toContain('Newville');
      expect(await checkOriginal(pipeline, { profileId: invoice.id, pk: { id: moved } })).toMatchObject({ status: 'checked' });
      expect(addOn.state.checks.at(-1)!.original).toEqual({ others: [], parted: ['clientTown'] });
      expect([await originalsOf(moved), (await dues(moved)).map((one) => one.state)]).toEqual([[], ['held']]);

      // A street that only sounds like it is another one.
      await writer.update('clients', client, { place: 'North 1 Old Road' });
      expect(await ask(moved)).toMatchObject({ status: 'failed', held: { says: HELD } });
      expect(addOn.state.inputs.at(-1)!.original).toEqual({ others: [], parted: ['clientTown'] });

      await writer.update('clients', client, { place: '2 Old Road' });
      expect(await ask(moved)).toMatchObject({ status: 'failed', held: { says: HELD } });

      // Back where it was, the town is this street's again.
      await writer.update('clients', client, { place: ' 1  Old Road', town: 'Oldville' });
      expect(await textOf(await drawn(moved))).toMatch(/1 Old Road.*Oldville/);

      const row = (await run(`select client_id from ${t('invoices')} where id = ${String(same)}`))[0]!;
      await writer.update('clients', Number(row['client_id']), { town: 'Sameville' });
      expect(await textOf(await drawn(same))).toMatch(/3 Same Road.*Sameville/);
      expect(addOn.state.inputs.at(-1)!.original).toEqual({ others: [] });
    });

    it('knows an address that was only taken apart into its fields', async () => {
      const client = await customer({ place: '1 Market Road\nOakville' });
      addOn.state.held = true;
      const id = await issue(client);
      await work();
      expect(await dues(id)).toMatchObject([{ state: 'held' }]);
      addOn.state.held = false;
      await writer.update('clients', client, { place: '1 Market Road', town: 'Oakville' });
      expect((await textOf(await drawn(id))).match(/Oakville/g)).toHaveLength(1);
      const last = addOn.state.inputs.at(-1)!;
      expect(last.original).toEqual({ others: [] });
      expect((last.subject as { fields?: unknown }).fields).toMatchObject({ clientAddress: '1 Market Road', clientTown: 'Oakville' });
    });

    it('takes no detail from another customer the row went to', async () => {
      addOn.state.needsAddress = true;
      const id = await issue(await customer());
      await work();
      // Past the states' lock: what a rule of the owner's own may do.
      await updateRows((await h.manager.data(h.connectionId)).db, dialect, writer.targetOf('invoices').table, uncheckedForUndo([{ client_id: await customer({ place: '5 Other Road' }) }])[0]!, { id });
      expect(await ask(id)).toMatchObject({ status: 'failed', held: { says: HELD } });
      expect(addOn.state.inputs.at(-1)!.original).toMatchObject({ parted: ['clientAddress', 'clientTown'] });
      expect(JSON.stringify(addOn.state.inputs.at(-1)!.subject)).not.toContain('Other Road');
    });

    it('is of the moment of issue also when the database kept the save and its answer was lost', async () => {
      const client = await customer();
      const id = await draft(client);
      // The commit goes through, and what comes back is a cut connection.
      const cut = new Error('Connection terminated unexpectedly');
      const driver = { sqlite: SqliteDriver, postgres: PostgresDriver, mysql: MysqlDriver }[dialect as 'sqlite' | 'postgres' | 'mysql'].prototype as unknown as { commitTransaction(connection: unknown): Promise<void> };
      const commit = driver.commitTransaction;
      const lost = vi.spyOn(driver, 'commitTransaction').mockImplementation(async function (this: unknown, connection: unknown) {
        await commit.call(this, connection);
        throw cut;
      });
      try {
        await expect(send(id)).rejects.toThrow();
      } finally {
        lost.mockRestore();
      }
      expect(await run(`select status from ${t('invoices')} where id = ${String(id)}`)).toMatchObject([{ status: 'sent' }]);
      expect(await dues(id)).toMatchObject([{ state: 'writing' }]);
      expect(queued).toEqual([]);

      await writer.update('clients', client, { company: 'Renamed Ltd' });
      clock += 2 * MINUTE;
      expect(await enqueueDues(deps)).toBeGreaterThan(0);
      await work();
      const [made] = await originalsOf(id);
      expect(await textOf(made!)).toContain(`Cara Makes ${String(client)}`);
      expect(await dues(id)).toEqual([]);
    });

    it('tells the owner of one that cannot be made, and makes it by itself once it can', async () => {
      addOn.state.fails = true;
      const id = await issue(await customer());
      const number = await numberOf(id);
      await work();
      expect(await dues(id)).toMatchObject([{ state: 'failed', error: 'the font could not be read' }]);
      expect(await notices(number)).toHaveLength(1);
      expect(await registerOf(id)).toMatchObject([{ status: 'failed', error: 'the font could not be read' }]);
      addOn.state.fails = false;
      clock += 61 * MINUTE;
      await enqueueDues(deps);
      await work();
      expect(await registerOf(id)).toMatchObject([{ status: 'rendered' }]);
    });

    it('says that it is being prepared while its files cannot be kept, and tells the owner when that lasts', async () => {
      const client = await customer();
      const id = await issue(client);
      const number = await numberOf(id);
      const away = { ...deps, pipeline: noStorage() };
      expect(await ask(id, {}, invoice, away.pipeline)).toMatchObject({ status: 'failed', waiting: true });
      const held = h.storage.write;
      h.storage.write = async () => Promise.reject(new Error('no storage'));
      try {
        const session = await served.claim(`c${String(client)}@north-studio.dev`, '203.0.113.41');
        const res = await served.call('POST', '/documents/render', { session, payload: { kind: 'invoice', ref: 'studio_invoices_claimed', id } });
        expect(res.statusCode, res.body).toBe(409);
        expect(res.body).toContain('PUBLIC_DOCUMENT_BEING_MADE');
      } finally {
        h.storage.write = held;
      }
      expect(await notices(number)).toEqual([]);
      const [due] = await dues(id);
      for (let n = 0; n < 6; n += 1) await makeDue(away, due!.id);
      expect(await dues(id)).toMatchObject([{ state: 'failed', error: 'no storage' }]);
      expect(await notices(number)).toHaveLength(1);
      await makeDue(deps, due!.id);
      expect(await registerOf(id)).toMatchObject([{ status: 'rendered' }]);
    });

    it('makes the invoice of a row that was voided before anybody opened it, and then its cancellation', async () => {
      const client = await customer();
      const id = await issue(client);
      await writer.update('clients', client, { company: 'Renamed Ltd' });
      await cancel(id);
      queued = [];
      const cancelled = await drawn(id, {}, cancellation);
      const [first, second] = await originalsOf(id);
      expect([first!.kind, second!.kind]).toEqual(['invoice', 'credit-note']);
      expect(second!.id).toBe(cancelled.id);
      expect(addOn.state.inputs.at(-1)?.original).toEqual({ others: [{ kind: 'invoice', format: 'zugferd', profile: 'en16931', number: first!.number }] });
      expect(await textOf(first!)).toContain(`Cara Makes ${String(client)}`);
      // Whom the app shows an invoice stays as the app says it: a void one to nobody.
      expect(await ask(id)).toEqual({ status: 'skipped', reason: 'not-for-row' });
      expect(await dues(id)).toEqual([]);
    });

    it('cancels an invoice that cannot be made', async () => {
      addOn.state.needsAddress = true;
      const id = await issue(await customer());
      await cancel(id);
      await work();
      expect(await originalsOf(id)).toMatchObject([{ kind: 'credit-note' }]);
      expect(await dues(id)).toMatchObject([{ kind: 'invoice', state: 'held' }]);
    });

    it('puts a cancellation right by the records, which cannot be issued anew, and never an invoice', async () => {
      const client = await customer();
      const id = await issue(client);
      await drawn(id);
      const other = await issue(client);
      await cancel(id);
      addOn.state.refusesOld = true;
      await work();
      expect(await dues(id)).toMatchObject([{ kind: 'credit-note', state: 'held' }]);
      await writer.update('clients', client, { company: 'Put Right Ltd' });
      expect(await textOf(await drawn(id, {}, cancellation))).toContain('Put Right Ltd');
      expect((await registerOf(id)).map((one) => one.status)).toEqual(['rendered', 'rendered']);
      expect(await ask(other)).toMatchObject({ status: 'failed', held: { says: HELD } });
    });

    it('stays the only one when the day of the row is changed', async () => {
      const id = await issue(await customer());
      const made = await drawn(id);
      await run(`update ${t('invoices')} set issued_on = '2026-09-21' where id = ${String(id)}`);
      expect((await drawn(id)).id).toBe(made.id);
      // Set back to a draft and issued again under its number, too.
      await run(`update ${t('invoices')} set status = 'draft' where id = ${String(id)}`);
      queued = [];
      await run(`update ${t('invoices')} set status = 'sent' where id = ${String(id)}`);
      expect((await drawn(id)).id).toBe(made.id);
      expect(await originalsOf(id)).toHaveLength(1);
    });

    it('is never handed to another customer whose row has the same key, number and day', async () => {
      const again = async (by: 'writer' | 'statement', opened: boolean) => {
        const [first, second] = [await customer(), await customer()];
        const id = await issue(first);
        const number = await numberOf(id);
        const seq = Number((await run(`select number_seq from ${t('invoices')} where id = ${String(id)}`))[0]!['number_seq']);
        if (opened) await drawn(id);
        const made = (await originalsOf(id))[0];
        await wipe(id);
        const { db } = await h.manager.data(h.connectionId);
        const row = { id, client_id: second, number_seq: seq, number, status: 'sent', issued_on: '2026-09-10', total: '9', currency: 'EUR' };
        if (by === 'writer') await insertRows(db, dialect, writer.targetOf('invoices').table, uncheckedForUndo([row]));
        else await run(`insert into ${t('invoices')} (id, client_id, number_seq, number, status, issued_on, total, currency) values (${String(id)}, ${String(second)}, ${String(seq)}, '${number}', 'sent', '2026-09-10', '9', 'EUR')`);
        const outcome = await ask(id);
        if (opened) {
          expect(outcome).toMatchObject({ status: 'failed', held: { says: { 'en-US': expect.stringContaining(number) as string } } });
          expect((await originalsOf(id)).map((one) => one.id)).toEqual([made!.id]);
        } else {
          expect(outcome.status).toBe('rendered');
          expect(await textOf((outcome as { document: DocumentRow }).document)).toContain(`Cara Makes ${String(second)}`);
        }
        expect(JSON.stringify(outcome)).not.toContain(`Cara Makes ${String(first)}`);
      };
      await again('writer', true);
      await again('statement', true);
      await again('writer', false);
      await again('statement', false);
    });

    it('is still the row’s after the row goes to another customer', async () => {
      const [first, second] = [await customer(), await customer()];
      const [opened, unopened] = [await issue(first), await issue(first)];
      const made = await drawn(opened);
      // Past the states' lock: what a rule of the owner's own may do.
      for (const id of [opened, unopened]) await updateRows((await h.manager.data(h.connectionId)).db, dialect, writer.targetOf('invoices').table, uncheckedForUndo([{ client_id: second }])[0]!, { id });
      expect((await drawn(opened)).id).toBe(made.id);
      expect(await textOf(await drawn(unopened))).toContain(`Cara Makes ${String(first)}`);
    });

    it('is still the row’s after an undo puts the row back', async () => {
      const id = await issue(await customer());
      const made = await drawn(id);
      const [row] = await run(`select * from ${t('invoices')} where id = ${String(id)}`);
      await wipe(id);
      const { savesAs } = await import('../src/connections/before-commit.js');
      const { db } = await h.manager.data(h.connectionId);
      await db.transaction().execute(async (tx) => {
        await savesAs(tx, 'again');
        await insertRows(tx, dialect, writer.targetOf('invoices').table, uncheckedForUndo([row!]));
      });
      expect((await drawn(id)).id).toBe(made.id);
    });

    it('is owed for no sample, whose number the first real invoice may have', async () => {
      const service = createSampleDataService({ meta: h.meta, manager: h.manager, store: createAppStore({ dataDir: h.dataDir }), files: h.storage });
      const app = async () => (await findSampleApp(h.meta, 'studio'))!;
      await service.add(await app(), { locale: 'en-US', userId: null, userLabel: 'test', now: Date.now() });
      expect(queued).toEqual([]);
      const id = Number((await run(`select i.id as id from ${t('invoices')} i join ${t('clients')} c on c.id = i.client_id where c.email = 'sam@sample.example'`))[0]!['id']);
      expect(await dues(id)).toEqual([]);
      await run(`update ${t('invoices')} set number = 'FIRST-1' where id = ${String(id)}`);
      expect((await drawn(id)).number).toBe('FIRST-1');
      await service.remove(await app(), { keepChanged: false, userId: null, userLabel: 'test' });
      const real = id + 5000;
      await insertRows((await h.manager.data(h.connectionId)).db, dialect, writer.targetOf('invoices').table, uncheckedForUndo([{ id: real, client_id: await customer(), number: 'FIRST-1', status: 'sent', issued_on: '2026-09-10', total: '5', currency: 'EUR' }]));
      expect(await drawn(real)).toMatchObject({ number: 'FIRST-1', original: { format: 'zugferd' } });
    });

    it('is kept for the law like any original when its customer is erased, and goes when the law’s years are over', async () => {
      const client = await customer();
      const id = await issue(client);
      const found = await findInMeta(h.meta, `c${String(client)}@north-studio.dev`, [{ connectionId: h.connectionId, table: invoice.table, tableName: t('invoices'), key: String(id) } as never]);
      expect(found.find((one) => one.id === 'documents')).toMatchObject({ count: 1, originals: 1 });
      await writer.update('clients', client, { company: null, name: null });
      addOn.state.held = true;
      await work();
      expect(await dues(id)).toMatchObject([{ state: 'held' }]);
      await sweepDocuments({ meta: h.meta, storage: h.storage }, clock + 8 * 366 * 24 * 60 * MINUTE, 30, NO_HELD_KEYS);
      expect(await dues(id)).toHaveLength(1);
      addOn.state.held = false;
      expect(await textOf(await drawn(id))).toContain(`Cara Makes ${String(client)}`);
      const late = await issue(await customer());
      await sweepDocuments({ meta: h.meta, storage: h.storage }, clock + 11 * 366 * 24 * 60 * MINUTE, 30, NO_HELD_KEYS);
      expect(await dues(late)).toEqual([]);
    });

    describe('decided once, when the row is issued', () => {
      /** The add-on's own setting, as its panel saves it: the day originals start from, or none. */
      const from = async (day: string): Promise<void> => {
        const [installed] = await manifestsRepo(h.meta, { encrypt: (v) => v, decrypt: (v) => v }).listByKey('invoices');
        await addOnSettingsRepo(h.meta).patch({ manifestId: installed!.row.id, addOnKey: 'invoices' }, { originals_from: day }, [{ key: 'originals_from' }] as never);
      };
      const today = (): string => new Date(clock).toISOString().slice(0, 10);
      const table = () => writer.targetOf('invoices').table;
      const db = async () => (await h.manager.data(h.connectionId)).db;
      beforeEach(async () => {
        addOn.state.bySettings = true;
        await from('');
      });
      /** It opens as it always did, now and again, and nothing asks for an original of it. */
      const hasNone = async (id: number): Promise<void> => {
        expect((await drawn(id)).original).toBeNull();
        clock += 61 * MINUTE;
        await enqueueDues(deps);
        await work();
        expect((await drawn(id)).original).toBeNull();
        expect([await dues(id), await originalsOf(id)]).toEqual([[], []]);
        expect(await checkOriginal(pipeline, { profileId: invoice.id, pk: { id } })).toEqual({ status: 'checked', reasons: [], hints: [] });
      };

      it('starts from today or an earlier day with the next row that is issued', async () => {
        const client = await customer();
        const [opened, unopened, waiting] = [await issue(client), await issue(client), await issue(client)];
        const says = async (id: number): Promise<unknown> => {
          const { subject } = JSON.parse(await textOf(await drawn(id))) as { subject: Record<string, unknown> };
          return { ...subject, now: null };
        };
        const paper = await says(opened);
        for (const id of [opened, unopened]) for (const due of await dues(id)) await makeDue(deps, due.id);
        // One whose job has not run yet, too: what it is asked with is the setting of its own moment.
        expect(await dues(waiting)).toHaveLength(1);
        for (const day of [today(), '2020-01-01']) {
          await from(day);
          for (const id of [opened, unopened, waiting]) await hasNone(id);
        }
        expect(await says(opened)).toEqual(paper);
        const next = await issue(client);
        expect((await drawn(next)).original).toMatchObject({ format: 'zugferd' });
        // The customer's data has moved on since: it is drawn as any document is, and with the missing detail no less.
        await writer.update('clients', client, { company: 'Renamed Ltd' });
        addOn.state.held = true;
        for (const id of [opened, unopened, waiting]) await hasNone(id);
      });

      it('goes on for what was issued while it was on, and never for what was not', async () => {
        await from('2020-01-01');
        const client = await customer();
        const made = await issue(client);
        const first = await drawn(made);
        const late = await issue(client);
        addOn.state.needsAddress = true;
        const held = await issue(client);
        for (const due of await dues(held)) await makeDue(deps, due.id);
        await from('');
        const off = await issue(client);
        await hasNone(off);
        await from('2020-01-01');
        await hasNone(off);
        await from('');
        expect((await drawn(made)).id).toBe(first.id);
        expect(await ask(held)).toMatchObject({ status: 'failed', held: { says: HELD } });
        await writer.update('clients', client, { place: '7 New Road' });
        expect((await drawn(held)).original).toMatchObject({ format: 'zugferd' });
        addOn.state.needsAddress = false;
        expect((await drawn(late)).original).toMatchObject({ format: 'zugferd' });
      });

      it('keeps a cancellation that is held, also when originals are switched off', async () => {
        await from('2020-01-01');
        const client = await customer();
        const id = await issue(client);
        await drawn(id);
        addOn.state.held = true;
        await cancel(id);
        await work();
        expect(await dues(id)).toMatchObject([{ kind: 'credit-note', state: 'held' }]);
        await from('');
        expect(await ask(id, {}, cancellation)).toMatchObject({ status: 'failed', held: { says: HELD } });
        expect(await dues(id)).toMatchObject([{ kind: 'credit-note', state: 'held' }]);
        addOn.state.held = false;
        expect((await drawn(id, {}, cancellation)).original).toMatchObject({ format: 'zugferd' });
      });

      it('leaves alone what was issued before Adminium could keep one, opened or not', async () => {
        const client = await customer();
        const start = (await issue(client)) + 7000;
        // The rows an update finds: no save of this server's told of them.
        for (const id of [start, start + 1]) await run(`insert into ${t('invoices')} (id, client_id, number, status, issued_on, total, currency) values (${String(id)}, ${String(client)}, 'OLD-${String(id)}', 'sent', '${today()}', '9', 'EUR')`);
        await drawn(start);
        await from('2020-01-01');
        addOn.state.held = true;
        for (const id of [start, start + 1]) await hasNone(id);
        addOn.state.held = false;
        // Voided now, its cancellation is asked for now, and told that the invoice has none.
        await updateRows(await db(), dialect, table(), uncheckedForUndo([{ status: 'void', cancelled: 1 }])[0]!, { id: start });
        await drawn(start, {}, cancellation);
        expect(addOn.state.inputs.at(-1)?.original).toEqual({ others: [] });
        expect((await originalsOf(start)).map((one) => one.kind)).toEqual(['credit-note']);
      });

      it('is what the server said that issued it, whatever another one still believes', async () => {
        const again = await store.again();
        const twin = await h.twin();
        const other: RenderDeps = { ...createDocumentPipeline({ meta: again.meta, manager: twin.manager, storage: h.storage, runtime: () => addOn.now }), now: () => (clock += 10) };
        // Both ways round: the other server has the setting of before.
        let believes = '';
        const behind: RenderDeps = { ...other, settingsFor: () => Promise.resolve({ originals_from: believes }) };
        twin.manager.watchCommits(createDuesWatch({ ...deps, meta: again.meta, manager: twin.manager, pipeline: behind }));
        try {
          const client = await customer();
          const start = (await issue(client)) + 8000;
          const there = async (id: number) => await insertRows((await twin.manager.data(h.connectionId)).db, dialect, table(), uncheckedForUndo([{ id, client_id: client, number: `TWO-${String(id)}`, status: 'sent', issued_on: today(), total: '5', currency: 'EUR' }]));
          await from('2020-01-01');
          await there(start);
          await hasNone(start);
          const here = await issue(client);
          expect((await drawn(here, {}, invoice, behind)).original).toMatchObject({ format: 'zugferd' });

          believes = '2020-01-01';
          await from('');
          await there(start + 500);
          expect((await drawn(start + 500)).original).toMatchObject({ format: 'zugferd' });
          const last = await issue(client);
          expect((await drawn(last, {}, invoice, behind)).original).toBeNull();
          await hasNone(last);
        } finally {
          await twin.close();
          await again.close();
        }
      });

      it('is not decided again by an undo, a new number or a way back from void', async () => {
        const id = await issue(await customer());
        await hasNone(id);
        await from('2020-01-01');
        const [row] = await run(`select * from ${t('invoices')} where id = ${String(id)}`);
        await wipe(id);
        const { savesAs } = await import('../src/connections/before-commit.js');
        await (await db()).transaction().execute(async (tx) => {
          await savesAs(tx, 'again');
          await insertRows(tx, dialect, table(), uncheckedForUndo([row!]));
        });
        await hasNone(id);
        const set = async (values: Record<string, unknown>) => await updateRows(await db(), dialect, table(), uncheckedForUndo([values])[0]!, { id });
        await set({ number: `NEW-${String(id)}` });
        await hasNone(id);
        await set({ status: 'void', cancelled: 1 });
        await set({ status: 'sent', cancelled: 0 });
        expect((await drawn(id)).original).toBeNull();
        expect((await originalsOf(id)).filter((one) => one.kind === 'invoice')).toEqual([]);
      });

      it('is asked of an add-on that did not run at that moment once it does, about the settings of then', async () => {
        const client = await customer();
        for (const [day, later] of [['', '2020-01-01'], ['2020-01-01', '']] as const) {
          await from(day);
          const id = await draft(client);
          runtime = null;
          await send(id);
          const [due] = await dues(id);
          // Away for so long that its owner hears of it: still nothing is known of it but what was kept.
          for (let n = 0; n < 12; n += 1) await makeDue(deps, due!.id);
          expect(await dues(id)).toMatchObject([{ kind: 'invoice', state: 'failed' }]);
          await from(later);
          runtime = addOn.now;
          if (day === '') await hasNone(id);
          else expect((await drawn(id)).original).toMatchObject({ format: 'zugferd' });
        }
      });

      it.each(['with a condition on both', 'with one on the cancellation alone'])('is kept for a row voided while its add-on did not run, %s', async (mapped) => {
        const options = (await documentProfilesRepo(h.meta).findById(invoice.id))!.options as Record<string, unknown>;
        const { where, ...open } = options;
        // The invoice's own condition is one that its void row meets, or there is none.
        await documentProfilesRepo(h.meta).patch(invoice.id, { options: mapped === 'with a condition on both' ? { ...open, where: { column: 'currency', in: ['EUR'] } } : open });
        try {
          const client = await customer();
          for (const [day, later] of [['', '2020-01-01'], ['2020-01-01', '']] as const) {
            await from(day);
            const [made, plain, unmade] = [await issue(client), await issue(client), await draft(client)];
            const first = await drawn(made);
            expect(first.original === null).toBe(day === '');
            await work();
            runtime = null;
            await send(unmade);
            for (const id of [made, plain, unmade]) await cancel(id);
            expect((await dues(made)).map((one) => one.kind)).toContain('credit-note');
            await from(later);
            runtime = addOn.now;
            if (day === '') {
              // An ordinary invoice, voided meanwhile, is not asked about again.
              for (const id of [made, plain, unmade]) expect(await checkOriginal(pipeline, { profileId: invoice.id, pk: { id } })).toEqual({ status: 'checked', reasons: [], hints: [] });
              await work();
              for (const id of [made, plain, unmade]) {
                expect((await drawn(id)).original).toBeNull();
                expect((await drawn(id, {}, cancellation)).original).toBeNull();
                expect([await dues(id), await originalsOf(id)]).toEqual([[], []]);
              }
              continue;
            }
            for (const id of [made, plain, unmade]) expect((await drawn(id, {}, cancellation)).original).toMatchObject({ format: 'zugferd' });
            await work();
            expect((await drawn(made)).id).toBe(first.id);
            for (const id of [made, plain, unmade]) {
              expect((await originalsOf(id)).map((one) => one.kind).sort()).toEqual(['credit-note', 'invoice']);
              expect(await dues(id)).toEqual([]);
            }
          }
        } finally {
          await documentProfilesRepo(h.meta).patch(invoice.id, { options: { ...open, where } });
        }
      });

      it('is decided also for a row whose records could not be read then', async () => {
        const client = await customer();
        for (const [day, later] of [['', '2020-01-01'], ['2020-01-01', '']] as const) {
          await from(day);
          const id = await draft(client);
          const read = pipeline.readSource;
          pipeline.readSource = async () => Promise.reject(new Error('cannot be read'));
          try {
            await send(id);
          } finally {
            pipeline.readSource = read;
          }
          expect(await dues(id)).toMatchObject([{ error: 'cannot be read' }]);
          await from(later);
          if (day === '') await hasNone(id);
          else expect((await drawn(id)).original).toMatchObject({ format: 'zugferd' });
        }
      });
    });

    describe('gone with an older backup of this server that was put back', () => {
      const from = async (day: string): Promise<void> => {
        const [installed] = await manifestsRepo(h.meta, { encrypt: (v) => v, decrypt: (v) => v }).listByKey('invoices');
        await addOnSettingsRepo(h.meta).patch({ manifestId: installed!.row.id, addOnKey: 'invoices' }, { originals_from: day }, [{ key: 'originals_from' }] as never);
      };
      /** As a store from before the row was issued: neither its documents nor anything owed is known. */
      const forget = async (id: number): Promise<void> => {
        for (const table of ['adminium_documents', 'adminium_original_dues'] as const) await h.meta.db.deleteFrom(table).where('entityId', '=', `id=${String(id)}`).execute();
      };
      const told = async () => ((await h.meta.db.selectFrom('adminium_notifications').selectAll().where('kind', '=', ORIGINAL_NOTICE_KIND).where('userId', '=', owner).where('title', '=', 'An original document is missing').orderBy('id').execute()) as unknown as { body: string }[]).map((one) => one.body);
      const lines = async (id: number) => (await registerOf(id)).map((one) => (typeof one.subject === 'string' ? (JSON.parse(one.subject) as Record<string, unknown>) : (one.subject as Record<string, unknown>))['originalMissing']);
      const asked = () => addOn.state.checks.filter((one) => one.original?.missing !== undefined);
      const stamped = async (id: number, moment: string): Promise<void> => {
        const { db } = await h.manager.data(h.connectionId);
        await sql`update ${sql.raw(t('invoices'))} set sent_at = ${dialect === 'mysql' ? moment.slice(0, 19).replace('T', ' ') : moment} where id = ${id}`.execute(db);
      };
      const watchedAllAlong = async (): Promise<void> => {
        await h.meta.db.deleteFrom('adminium_payment_settings').where('name', 'like', 'store:%').execute();
      };
      const DAY = 24 * 60 * MINUTE;
      const today = (): string => new Date().toISOString().slice(0, 10);
      let mapping: Record<string, unknown>;

      beforeEach(async () => {
        addOn.state.bySettings = true;
        await from('2020-01-01');
        // Each of these tests has a day of its own for the one notice.
        clock += DAY;
        // As far as the store that was put back knows, no server ran since yesterday.
        await beatStore(h.meta, Date.now() - DAY);
        await beatStore(h.meta, Date.now() + DAY);
        mapping = invoice.mapping as Record<string, unknown>;
        await documentProfilesRepo(h.meta).patch(invoice.id, { mapping: { ...mapping, issuedAt: { column: 'issued_on' } } });
      });
      afterEach(async () => {
        await documentProfilesRepo(h.meta).patch(invoice.id, { mapping });
        await watchedAllAlong();
      });

      it('is said on the document that is drawn now, and to the owners once a day, never to the customer', async () => {
        const before = (await told()).length;
        const news = async () => (await told()).slice(before);
        const client = await customer();
        const [id, second] = [await issue(client), await issue(client)];
        expect((await drawn(id)).original).toMatchObject({ format: 'zugferd' });
        await drawn(second);
        expect([asked(), await news()]).toEqual([[], []]);
        await forget(id);
        await forget(second);

        const number = await numberOf(id);
        const session = await served.claim(`c${String(client)}@north-studio.dev`, '203.0.113.77');
        const res = await served.call('POST', '/documents/render', { session, payload: { kind: 'invoice', ref: 'studio_invoices_claimed', id } });
        expect(res.statusCode, res.body).toBeLessThan(300);
        for (const line of Object.values(lostOf(number))) expect(res.body).not.toContain(line);
        expect(res.body).not.toContain('originalMissing');
        expect(asked()).toMatchObject([{ kind: 'invoice', original: { others: [], missing: { notBefore: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) as unknown } } }]);
        expect(await lines(id)).toEqual([lostOf(number)]);
        const { subject } = JSON.parse(await textOf(await drawn(id))) as { subject: unknown };
        expect(JSON.stringify(subject)).not.toContain('originalMissing');
        expect(await news()).toEqual([lostOf(number)['en-US']]);

        expect((await drawn(second)).original).toBeNull();
        expect(await lines(second)).toEqual([lostOf(await numberOf(second))]);
        expect(await news()).toHaveLength(1);
        expect(await originalsOf(id)).toEqual([]);
        clock += DAY;
        await drawn(second);
        expect(await news()).toHaveLength(2);
        expect(await checkOriginal(pipeline, { profileId: invoice.id, pk: { id } })).toEqual({ status: 'checked', reasons: [], hints: [] });
      });

      it('is said of a cancellation too, by the moment it was voided', async () => {
        const id = await issue(await customer());
        await drawn(id);
        await cancel(id);
        await work();
        expect(await originalsOf(id)).toHaveLength(2);
        await stamped(id, '2019-05-05T10:00:00.000Z');
        await forget(id);
        expect((await drawn(id, {}, cancellation)).original).toBeNull();
        expect(await lines(id)).toEqual([lostOf(await numberOf(id))]);
        expect(asked()).toMatchObject([{ kind: 'credit-note' }]);
        expect(asked()[0]!.original!.missing!.notBefore > '2020-01-01').toBe(true);
      });

      it('is never said of what was issued before originals were switched on, before the update, or on that very day', async () => {
        const before = (await told()).length;
        const client = await customer();
        const tomorrow = new Date(Date.now() + DAY).toISOString().slice(0, 10);
        const plain = async (id: number, day: string, moment: string | null): Promise<number> => {
          await run(`insert into ${t('invoices')} (id, client_id, number, status, issued_on, total, currency) values (${String(id)}, ${String(client)}, 'OLD-${String(id)}', 'sent', '${day}', '9', 'EUR')`);
          if (moment !== null) await stamped(id, moment);
          return id;
        };
        const start = (await issue(client)) + 9000;
        const silent = async (id: number): Promise<void> => {
          expect((await drawn(id)).original).toBeNull();
          expect(await lines(id)).toEqual([undefined]);
          expect(await told()).toHaveLength(before);
        };
        await from(today());
        // From before the update: sent last year; and with a day on it that is still to come.
        await silent(await plain(start, '2025-03-01', '2025-03-01T09:00:00.000Z'));
        await silent(await plain(start + 1, '2099-01-01', '2025-03-01T09:00:00.000Z'));
        // No moment is known of it at all: nothing is even asked.
        const questions = asked().length;
        await silent(await plain(start + 2, '2099-01-01', null));
        expect(asked()).toHaveLength(questions);
        // Sent on the very day, before the switch; and before a day that is still to come, dated after it.
        await silent(await plain(start + 3, today(), new Date().toISOString()));
        await from(tomorrow);
        await silent(await plain(start + 4, '2099-01-01', new Date().toISOString()));
        // Switched off.
        await from('');
        await silent(await plain(start + 5, '2099-01-01', new Date().toISOString()));
        // The same row once more, so that it is seen that only the day is in the way.
        await from('2020-01-01');
        const real = await plain(start + 6, '2099-01-01', new Date().toISOString());
        await drawn(real);
        expect(await lines(real)).toEqual([lostOf(`OLD-${String(real)}`)]);
      });

      it('is never said of an ordinary invoice this server issued itself, whatever is set up later', async () => {
        await watchedAllAlong();
        await beatStore(h.meta, Date.now() - 2 * MINUTE);
        const before = (await told()).length;
        // Its app could not make originals yet, though they were switched on: the add-on answers that there is none.
        addOn.state.on = false;
        const [opened, unopened, unasked] = [await issue(await customer()), await issue(await customer()), await issue(await customer())];
        await work();
        expect((await drawn(opened)).original).toBeNull();
        // Nothing was even kept of this one: its app had no such document then.
        await forget(unasked);
        addOn.state.on = true;
        await beatStore(h.meta, Date.now());
        for (const id of [opened, unopened, unasked]) {
          expect((await drawn(id)).original).toBeNull();
          expect((await lines(id)).every((line) => line === undefined)).toBe(true);
        }
        expect([asked(), (await told()).length]).toEqual([[], before]);
        // The server stood still for a night after that: still nothing.
        await beatStore(h.meta, Date.now() + 12 * 60 * MINUTE);
        await drawn(unopened);
        expect(asked()).toEqual([]);
      });

      it('is asked of no draft, of no sample, and not taken from an add-on that does not know the question', async () => {
        const before = (await told()).length;
        await ask(await draft(await customer()));
        const service = createSampleDataService({ meta: h.meta, manager: h.manager, store: createAppStore({ dataDir: h.dataDir }), files: h.storage });
        const app = async () => (await findSampleApp(h.meta, 'studio'))!;
        await service.add(await app(), { locale: 'en-US', userId: null, userLabel: 'test', now: Date.now() });
        try {
          const sample = Number((await run(`select i.id as id from ${t('invoices')} i join ${t('clients')} c on c.id = i.client_id where c.email = 'sam@sample.example'`))[0]!['id']);
          await run(`update ${t('invoices')} set number = 'SAMPLE-9' where id = ${String(sample)}`);
          await stamped(sample, new Date().toISOString());
          await drawn(sample);
          expect([asked(), await lines(sample)]).toEqual([[], [undefined]]);
        } finally {
          await service.remove(await app(), { keepChanged: false, userId: null, userLabel: 'test' });
        }
        const id = await issue(await customer());
        await drawn(id);
        await forget(id);
        Object.assign(addOn.state, { deaf: true, held: true });
        expect((await drawn(id)).original).toBeNull();
        expect(asked()).toHaveLength(1);
        expect(await lines(id)).toEqual([undefined]);
        expect(await told()).toHaveLength(before);
      });
    });

    it('makes nothing for an add-on that says a row has none', async () => {
      addOn.state.on = false;
      const id = await issue(await customer());
      await work();
      expect([await dues(id), await registerOf(id)]).toEqual([[], []]);
      expect((await drawn(id)).original).toBeNull();
    });

    it('owes none where the app does not name what the document needs, and an ordinary one is drawn once it does', async () => {
      const mapping = (await documentProfilesRepo(h.meta).findById(invoice.id))!.mapping as Record<string, unknown>;
      const rest = Object.fromEntries(Object.entries(mapping).filter(([slot]) => slot !== 'clientName'));
      const names = async (it: Record<string, unknown>) => await documentProfilesRepo(h.meta).patch(invoice.id, { mapping: it } as never);
      const client = await customer();
      const sent = async (away: boolean): Promise<number> => {
        const id = await draft(client);
        runtime = away ? null : addOn.now;
        await send(id);
        expect(await dues(id)).toHaveLength(away ? 1 : 0);
        return id;
      };
      const before: number[] = [];
      await names(rest);
      try {
        // Its add-on runs, or is away in that moment and says so later: asked meanwhile, or not before the app names it.
        for (const [away, asked] of [[false, true], [true, true], [false, false], [true, false]] as const) {
          const id = await sent(away);
          before.push(id);
          runtime = asked ? addOn.now : null;
          if (!asked) continue;
          await work();
          expect(await dues(id)).toEqual([]);
          expect(await ask(id)).toMatchObject({ status: 'failed', error: expect.stringContaining('clientName') });
          expect(await notices(await numberOf(id))).toEqual([]);
        }
      } finally {
        await names(mapping);
      }

      // The app was updated and names it now. What was issued before has an ordinary document, for good.
      runtime = addOn.now;
      for (const id of before) {
        for (const more of [{}, { actorKind: 'system', isTheirs: async () => Promise.resolve(false) }] as Partial<RenderRequest>[]) {
          const document = await drawn(id, more);
          expect([document.original, document.status]).toEqual([null, 'rendered']);
          expect(await textOf(document)).toContain(`Cara Makes ${String(client)}`);
        }
        clock += 61 * MINUTE;
        await enqueueDues(deps);
        await work();
        expect([await dues(id), await originalsOf(id), await notices(await numberOf(id))]).toEqual([[], [], []]);
        // Cancelled later, its cancellation is made as any is, and still no original of the invoice.
        await cancel(id);
        await work();
        expect((await drawn(id, {}, cancellation)).original).toMatchObject({ format: 'zugferd' });
        expect((await originalsOf(id)).map((one) => one.kind)).toEqual(['credit-note']);
        expect([await dues(id), await notices(await numberOf(id))]).toEqual([[], []]);
      }
      expect((await drawn(await issue(client))).original).toMatchObject({ format: 'zugferd' });
    });

    it('an add-on that cannot say what it needs refuses no save, and one that asks for more is written to the log', async () => {
      const client = await customer();
      // It answers with an error in the moment the row is issued: the row is issued, and its original owed.
      addOn.state.asks = () => {
        throw new Error('no outline today');
      };
      const id = await issue(client);
      expect(await numberOf(id)).toMatch(/\d/);
      expect(await dues(id)).toHaveLength(1);

      // Its new version asks for a detail nobody names: what was owed is given up, and the log says so.
      addOn.state.asks = (slots) => [...slots, { id: 'vatOffice', type: 'text', required: true }];
      const warned: [unknown, string][] = [];
      const logger = { info: () => undefined, warn: (about: unknown, words: string) => void warned.push([about, words]) };
      expect(await renderOwed({ ...pipeline, logger } as RenderDeps, { profileId: invoice.id, pk: { id } })).toEqual({ status: 'skipped', reason: 'no-original' });
      expect(await dues(id)).toEqual([]);
      expect(warned).toEqual([[expect.objectContaining({ kind: 'invoice', number: await numberOf(id) }), expect.stringContaining('asks for a detail the app does not name')]]);
    });

    it('is owed still, and told of, where the app names it and one row has it empty', async () => {
      const client = await customer({ company: null });
      const id = await issue(client);
      expect(await dues(id)).toHaveLength(1);
      await work();
      expect(await dues(id)).toMatchObject([{ state: 'failed', error: expect.stringContaining('clientName') }]);
      expect(await notices(await numberOf(id))).toHaveLength(1);
      await writer.update('clients', client, { company: 'Named Later' });
      expect((await drawn(id)).original).toMatchObject({ format: 'zugferd' });
      expect(await dues(id)).toEqual([]);
    });

    it('holds a message for it a moment, and then sends it with a line about it', async () => {
      const client = await customer();
      const id = await issue(client);
      const mail = async (at: number) => {
        await sender.sendApp('studio', at);
        return (await run(`select status, error from ${t('messages')} where invoice_id = ${String(id)}`))[0]!;
      };
      const bodies = async () => (await h.meta.db.selectFrom('adminium_jobs').select('payload').where('kind', '=', 'email.send').execute()).map((job) => decryptSecret(((typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload) as { envelope: string }).envelope, emailEnvelopeKey(TEST_SECRET))).filter((one) => one.includes(`c${String(client)}@`));
      await run(`insert into ${t('messages')} (kind, status, client_id, invoice_id) values ('note', 'queued', ${String(client)}, ${String(id)})`);
      const held = h.storage.write;
      h.storage.write = async () => Promise.reject(new Error('no storage'));
      const since = (await dues(id))[0]!.createdAt;
      try {
        expect(await mail(since + 1000)).toMatchObject({ status: 'queued' });
        expect(await bodies()).toEqual([]);
        expect(await mail(since + 6 * MINUTE)).toMatchObject({ status: 'sent' });
      } finally {
        h.storage.write = held;
      }
      expect(await bodies()).toHaveLength(1);
      expect((await bodies())[0]).toContain('Das Dokument wird noch erstellt.');

      // Once it is made, the next message says nothing of it.
      await run(`insert into ${t('messages')} (kind, status, client_id, invoice_id) values ('note', 'queued', ${String(client)}, ${String(id)})`);
      await sender.sendApp('studio', since + 7 * MINUTE);
      expect(await originalsOf(id)).toHaveLength(1);
      expect((await bodies()).filter((one) => one.includes('Das Dokument wird noch erstellt.'))).toHaveLength(1);
      expect(await bodies()).toHaveLength(2);
    });

    it('names what it costs to issue one, and five hundred at once', async () => {
      const client = await customer();
      const { db } = await h.manager.data(h.connectionId);
      const table = writer.targetOf('invoices').table;
      const base = 1_000_000 + people * 1000;
      const rows = (from: number, status: string) => uncheckedForUndo(Array.from({ length: 500 }, (_, n) => ({ id: from + n, client_id: client, number: `T-${String(from + n)}`, status, issued_on: '2026-09-10', total: '5', currency: 'EUR' })));
      const took = async (work: () => Promise<unknown>): Promise<number> => {
        const at = performance.now();
        await work();
        return Math.round(performance.now() - at);
      };
      const one = await draft(client);
      const other = await draft(client);
      const plain = await took(() => writer.update('invoices', other, { terms: 'net7' }));
      const single = await took(() => send(one));
      const drafts = await took(() => db.transaction().execute((tx) => insertRows(tx, dialect, table, rows(base, 'draft'))));
      const sent = await took(() => db.transaction().execute((tx) => insertRows(tx, dialect, table, rows(base + 500, 'sent'))));
      const made = await took(work);
      console.info(`TIMING ${named}: a draft changed ${String(plain)} ms, one sent ${String(single)} ms; 500 drafts ${String(drafts)} ms, 500 sent ${String(sent)} ms, their originals ${String(made)} ms`);
      expect(await originalDuesRepo(h.meta).ofRow(h.connectionId, { table: invoice.table, pk: { id: base + 999 } })).toEqual([]);
      expect(await originalsOf(base + 999)).toHaveLength(1);
    }, 120_000);
  });
}

/** A store its server stops talking to, all at once, as a killed one does. */
function stoppable(meta: StudioHarness['meta']): { meta: StudioHarness['meta']; stop: () => void } {
  let stopped = false;
  const watched = <T extends object>(one: T): T =>
    new Proxy(one, {
      get: (target, key) => {
        const value = Reflect.get(target, key) as unknown;
        if (key === 'db') return watched(value as object);
        if (typeof value !== 'function') return value;
        return (...args: unknown[]) => {
          if (stopped) throw new Error('stopped');
          return (value as (...args: unknown[]) => unknown).apply(target, args);
        };
      },
    });
  return { meta: watched(meta), stop: () => void (stopped = true) };
}

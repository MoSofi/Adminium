// SPDX-License-Identifier: MIT
/**
 * THE ONE ORIGINAL OF AN ISSUED ROW, on every engine.
 *
 * A studio app built on the invoices add-on's shape, installed through the
 * real installer. The add-on stands in for the real one: it makes originals
 * of sent invoices and of cancelled ones, can be told not to (originals are
 * off, or the row was issued before), to hold one back, to fail, and to wait
 * so that two draws run at once. Every draw it makes prints another file, so
 * "the same bytes" is only ever the same file. The register lives on the
 * engine the app's rows do: which of two draws is the original is the
 * register's own decision.
 */
import { documentProfilesRepo, documentSequencesRepo, documentsRepo, filesRepo, originalKeptUntil, rolesRepo, settingsRepo, usersRepo, NO_HELD_KEYS, manifestsRepo, type DocumentProfile, type DocumentRow } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { AddOnRuntimeState } from '../src/add-ons/runtime.js';
import { createSampleDataService, findSampleApp } from '../src/apps/sample-data.js';
import { createAppStore } from '../src/apps/store.js';
import { createDocumentPipeline } from '../src/documents/compose.js';
import { createDuesWatch } from '../src/documents/dues.js';
import { DRAWN_MAX_BYTES } from '../src/documents/files.js';
import { ORIGINAL_NOTICE_KIND } from '../src/documents/originals.js';
import { renderDocument, type RenderDeps, type RenderRequest } from '../src/documents/render.js';
import { createWriteService, insertRows, uncheckedForUndo, updateRows } from '../src/crud/write-service.js';
import { encryptSecret } from '../src/config/secrets.js';
import { emailSecretKey } from '../src/email/config.js';
import { AppError, errorEnvelope } from '../src/errors.js';
import { createOutboxProducers } from '../src/outbox/producers.js';
import { createOutboxSender, type OutboxSender } from '../src/outbox/sender.js';
import { purgeRowFiles } from '../src/privacy/erase-meta.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { sweepDocuments } from '../src/retention/documents.js';
import { documentRoutes } from '../src/routes/documents/index.js';
import { addOnManifest } from './app-add-ons.helpers.js';
import { installStudio, NOON, type StudioHarness } from './app-documents.helpers.js';
import { booksShape, drawingAddOn, HELD, originalsManifest, REASONS, SAMPLE } from './document-originals.helpers.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS, writerFor } from './invoicing-install.helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`the original of an issued invoice on ${dialect}`, () => {
    let h: StudioHarness;
    let store: MetaHandle;
    let pipeline: RenderDeps;
    let runtime: AddOnRuntimeState;
    let invoice: DocumentProfile;
    let cancellation: DocumentProfile;
    let served: Awaited<ReturnType<StudioHarness['serve']>>;
    let staff: Awaited<ReturnType<typeof staffServer>>;
    let owner: string;
    let sender: OutboxSender;
    let next = 100;
    let writer: Awaited<ReturnType<typeof writerFor>>;
    const addOn = drawingAddOn();
    const t = (ref: string) => h.real(ref);

    /** An invoice of Cara's, sent unless said otherwise: written as an import writes it, and told of. */
    const issue = async (status = 'sent', client = 3, number?: string): Promise<number> => {
      const id = (next += 1);
      const { db } = await h.manager.data(h.connectionId);
      const draft = status === 'draft';
      await insertRows(db, dialect, writer.targetOf('invoices').table, uncheckedForUndo([{ id, client_id: client, number: draft ? null : (number ?? `INV-${String(id)}`), status, issued_on: draft ? null : '2026-09-10', total: '100', currency: 'EUR' }]));
      return id;
    };
    const save = async (id: number, values: Record<string, unknown>): Promise<void> => {
      const { db } = await h.manager.data(h.connectionId);
      await updateRows(db, dialect, writer.targetOf('invoices').table, uncheckedForUndo([values])[0]!, { id });
    };
    const ask = async (id: number, more: Partial<RenderRequest> = {}, profile = invoice) => await renderDocument(pipeline, { profileId: profile.id, pk: { id }, reuse: true, ...more });
    const drawn = async (id: number, more: Partial<RenderRequest> = {}, profile = invoice): Promise<DocumentRow> => {
      const outcome = await ask(id, more, profile);
      if (outcome.status !== 'rendered') throw new Error(`not drawn: ${JSON.stringify(outcome)}`);
      return outcome.document;
    };
    const bytesOf = async (fileId: string | null): Promise<string> => {
      const file = (await filesRepo(h.meta).findById(fileId!))!;
      const chunks: Buffer[] = [];
      for await (const chunk of (await h.storage.read(file)) as unknown as AsyncIterable<Buffer>) chunks.push(Buffer.from(chunk));
      return Buffer.concat(chunks).toString('utf8');
    };
    const registerOf = async (id: number) => (await h.meta.db.selectFrom('adminium_documents').selectAll().where('entityId', '=', `id=${String(id)}`).orderBy('id').execute()) as unknown as { id: string; status: string; originalKey: string | null; fileId: string | null }[];
    const notices = async () => (await h.meta.db.selectFrom('adminium_notifications').selectAll().where('kind', '=', ORIGINAL_NOTICE_KIND).where('userId', '=', owner).execute()) as unknown as { title: string; body: string }[];

    async function staffServer() {
      const Fastify = (await import('fastify')).default;
      const zod = await import('fastify-type-provider-zod');
      const app = Fastify();
      app.setValidatorCompiler(zod.validatorCompiler);
      app.setSerializerCompiler(zod.serializerCompiler);
      app.decorate('rbac', { require: () => async () => {} } as never);
      app.decorate('requireAuth', async () => {});
      app.setErrorHandler((error, _request, reply) =>
        error instanceof AppError ? reply.status(error.statusCode).send(errorEnvelope(error.code, error.message, 'req_test', error.details)) : reply.status(500).send(errorEnvelope('INTERNAL', String(error), 'req_test')),
      );
      app.addHook('onRequest', async (request) => {
        (request as { user?: unknown }).user = { id: owner };
        (request as { can?: unknown }).can = () => Promise.resolve(true);
      });
      await app.register(documentRoutes({ meta: h.meta, storage: h.storage, runtime: () => runtime, enqueue: () => Promise.resolve({ id: 'job_1' }), pipeline }), { prefix: '/api/v1' });
      await app.ready();
      return app;
    }

    beforeAll(async () => {
      const shape = booksShape();
      store = await META_ENGINES.find((one) => one.name === dialect)!.make();
      h = await installStudio(dialect, originalsManifest(), async (meta) => {
        await manifestsRepo(meta, { encrypt: (v) => v, decrypt: (v) => v }).install({ manifestKey: 'invoices', version: '1.0.0', kind: 'add-on', source: 'file', document: addOnManifest('invoices', { compatibility: { minAdminiumVersion: '0.4.22', requires: [] }, addOn: { attaches: [{ app: 'studio' }], slots: [], shapes: [shape] } }) });
      }, undefined, store.meta, { 'seeds/studio.sample.json': JSON.stringify(SAMPLE) });
      runtime = addOn.now;
      let tick = NOON;
      pipeline = { ...createDocumentPipeline({ meta: h.meta, manager: h.manager, storage: h.storage, runtime: () => runtime }), now: () => (tick += 1000) };
      Object.assign(h.pipeline, pipeline);
      h.manager.watchCommits(createDuesWatch({ meta: h.meta, manager: h.manager, pipeline, enqueue: () => Promise.resolve(null), now: () => tick }));
      writer = await writerFor(h);
      const profiles = await documentProfilesRepo(h.meta).listOwnedBy(h.connectionId, 'studio');
      invoice = profiles.find((one) => one.kind === 'invoice')!;
      cancellation = profiles.find((one) => one.kind === 'credit-note')!;
      const user = await usersRepo(h.meta).create({ email: 'boss@test', name: 'Boss' });
      const role = (await rolesRepo(h.meta).findBySlug('super-admin'))!;
      await rolesRepo(h.meta).assignToUser(user.id, role.id);
      owner = user.id;
      await h.sql(`insert into ${t('clients')} (id, email, name, company, language) values (3, 'cara@x.test', 'Cara', 'Cara Makes', 'de-DE'), (9, 'vera@x.test', 'Vera', 'Vera Makes', 'de-DE')`);
      await settingsRepo(h.meta).set('email.smtp', { host: 'localhost', port: 587, user: 'postmaster', passEncrypted: encryptSecret('hunter2', emailSecretKey(TEST_SECRET)), from: 'Studio <no-reply@north-studio.dev>', secure: false } as never);
      const views = createPublicViews(h.meta);
      const writes = createWriteService({ sequences: documentSequencesRepo(h.meta) });
      const producers = createOutboxProducers({ meta: h.meta, manager: h.manager, viewFor: views.viewFor, writes });
      sender = createOutboxSender({ meta: h.meta, manager: h.manager, viewFor: views.viewFor, writes, live: () => producers.live(), secret: TEST_SECRET, documents: () => pipeline });
      served = await h.serve();
      staff = await staffServer();
    }, 180_000);

    beforeEach(() => {
      Object.assign(addOn.state, { on: true, held: false, needsAddress: false, fails: false, wait: null, prints: null, xml: null, inputs: [], checks: [] });
      runtime = addOn.now;
    });

    afterAll(async () => {
      await staff?.close();
      await served?.close();
      await h?.close();
      await store?.destroy();
    });

    it('hands out one file for ever, after a payment, a new name and in another language', async () => {
      const id = await issue();
      const first = await drawn(id);
      expect(first.original).toMatchObject({ format: 'zugferd', profile: 'en16931' });
      expect(first.number).toBe(`INV-${String(id)}`);
      const bytes = [await bytesOf(first.fileId), await bytesOf(first.htmlFileId)];

      await h.sql(`insert into ${t('payments')} (id, invoice_id, client_id, amount, voided, paid_on) values (${String(id)}, ${String(id)}, 3, '60', ${dialect === 'postgres' ? 'false' : '0'}, '2026-09-20')`);
      await h.sql(`update ${t('clients')} set company = 'Cara Moved' where id = 3`);
      for (const more of [{}, { locale: 'de-DE' }, { reuse: false }] as Partial<RenderRequest>[]) {
        const again = await drawn(id, more);
        expect(again.id).toBe(first.id);
        expect([await bytesOf(again.fileId), await bytesOf(again.htmlFileId)]).toEqual(bytes);
      }
      expect(await registerOf(id)).toHaveLength(1);
      expect(addOn.state.inputs).toHaveLength(1);
      await h.sql(`update ${t('clients')} set company = 'Cara Makes' where id = 3`);
    });

    it('draws a copy of the row as it stands, beside the original and never in its place', async () => {
      const id = await issue();
      const first = await drawn(id);
      await h.sql(`update ${t('invoices')} set total = '40' where id = ${String(id)}`);
      const copy = await drawn(id, { copy: true });
      expect(copy.id).not.toBe(first.id);
      expect([copy.copy, copy.original, copy.number]).toEqual([true, null, first.number]);
      expect(addOn.state.inputs.at(-1)).toMatchObject({ copy: true });
      expect(await bytesOf(copy.fileId)).toContain('"copy":true');
      expect((await drawn(id)).id).toBe(first.id);
      expect((await drawn(id, { copy: true })).id).toBe(copy.id);
      expect(await documentsRepo(h.meta).replacedAmong([first.id, copy.id])).toEqual(new Set([copy.id]));
    });

    it('makes one of two draws at once the original, and leaves nothing of the other', async () => {
      const id = await issue();
      let here = 0;
      let open!: () => void;
      const both = new Promise<void>((resolve) => (open = resolve));
      addOn.state.wait = async () => {
        if ((here += 1) === 2) open();
        await both;
      };
      const filesBefore = Number((await h.meta.db.selectFrom('adminium_files').select((eb) => eb.fn.countAll().as('n')).executeTakeFirstOrThrow()).n);
      const [a, b] = await Promise.all([drawn(id), drawn(id)]);
      expect(here).toBe(2);
      expect(a.id).toBe(b.id);
      expect(a.fileId).toBe(b.fileId);
      expect(await registerOf(id)).toHaveLength(1);
      expect(Number((await h.meta.db.selectFrom('adminium_files').select((eb) => eb.fn.countAll().as('n')).executeTakeFirstOrThrow()).n) - filesBefore).toBe(2);
    });

    it('has no original after a stop before it was one, and makes it when asked again', async () => {
      const id = await issue();
      const stopped: RenderDeps = {
        ...pipeline,
        storage: {
          ...h.storage,
          write: async () => {
            throw new Error('stopped');
          },
        } as RenderDeps['storage'],
      };
      expect(await renderDocument(stopped, { profileId: invoice.id, pk: { id }, reuse: true })).toMatchObject({ status: 'failed', waiting: true });
      const left = await registerOf(id);
      expect(left.map((row) => [row.status, row.originalKey])).toEqual([['failed', null]]);
      // It may pass: nobody is told yet.
      expect((await notices()).filter((one) => one.title.includes(`INV-${String(id)}`))).toEqual([]);
      const made = await drawn(id);
      expect(made.original?.format).toBe('zugferd');
    });

    it('draws it whole and in the customer’s own words when a signed-in customer is the first to ask', async () => {
      const id = await issue();
      const session = await served.claim('cara@x.test', '203.0.113.40');
      const res = await served.call('POST', '/documents/render', { session, payload: { kind: 'invoice', ref: 'studio_invoices_claimed', id, locale: 'fr-FR' } });
      const body = res.json() as { data: { id: string; original: { format: string } | null; copy: boolean } };
      expect(res.statusCode, res.body).toBe(201);
      expect(body.data).toMatchObject({ original: { format: 'zugferd', profile: 'en16931' }, copy: false, locale: 'de-DE' });
      const again = await staff.inject({ method: 'POST', url: '/api/v1/apps/studio/documents/render', payload: { kind: 'invoice', ref: 'invoices', pk: { id } } });
      expect(again.statusCode, again.body).toBe(200);
      expect((again.json() as { id: string }).id).toBe(body.data.id);
      const copy = await staff.inject({ method: 'POST', url: '/api/v1/apps/studio/documents/render', payload: { kind: 'invoice', ref: 'invoices', pk: { id }, copy: true } });
      expect(copy.json()).toMatchObject({ document: { copy: true, original: null } });
    });

    it('makes the cancellation its own original, and keeps the invoice’s', async () => {
      const id = await issue();
      const first = await drawn(id);
      expect(await ask(id, {}, cancellation)).toEqual({ status: 'skipped', reason: 'not-for-row' });
      await save(id, { status: 'void' });
      const cancelled = await drawn(id, {}, cancellation);
      expect(cancelled.original?.format).toBe('zugferd');
      expect(addOn.state.inputs.at(-1)?.original).toEqual({ others: [{ kind: 'invoice', format: 'zugferd', profile: 'en16931', number: first.number }] });
      expect((await drawn(id)).id).toBe(first.id);
    });

    it('counts a kind whose rows bring no number on one series of its table', async () => {
      const options = cancellation.options as Record<string, unknown>;
      const { numberColumn, ...unnumbered } = options;
      expect(numberColumn).toBe('number');
      const profiles = documentProfilesRepo(h.meta);
      await profiles.patch(cancellation.id, { options: unnumbered });
      try {
        const one = await drawn(await issue('void'), {}, cancellation);
        const two = await drawn(await issue('void'), {}, cancellation);
        expect([one.number, two.number]).toEqual(['1', '2']);
        expect(two.original?.format).toBe('zugferd');
      } finally {
        await profiles.patch(cancellation.id, { options });
      }
    });

    it('keeps the number a cancellation prints, on its copy too', async () => {
      const id = await issue('void');
      addOn.state.prints = (input) => (input.subject.number!.startsWith('VOID-') ? input.subject.number! : `VOID-${input.subject.number!}`);
      const made = await drawn(id, {}, cancellation);
      expect(made.number).toBe(`VOID-INV-${String(id)}`);
      expect(made.subject?.['number']).toBe(made.number);
      expect((await drawn(id, {}, cancellation)).id).toBe(made.id);
      const copied = await drawn(id, { copy: true }, cancellation);
      expect(addOn.state.inputs.at(-1)?.subject.number).toBe(made.number);
      expect(copied).toMatchObject({ copy: true, number: made.number });
    });

    const TAKEN = (number: string) => `Another record’s document has the number ${number} already.`;

    it('never gives the number of an original again, also once its record was deleted', async () => {
      const id = await issue('void');
      const other = await issue('void');
      const number = `ONCE-${String(id)}`;
      addOn.state.prints = () => number;
      const first = await drawn(id, {}, cancellation);
      const before = (await notices()).length;
      expect(await ask(other, {}, cancellation)).toMatchObject({ status: 'failed', error: TAKEN(number), held: { says: { 'de-DE': `Das Dokument eines anderen Datensatzes hat bereits die Nummer ${number}.` } } });
      expect(await notices()).toHaveLength(before + 1);
      expect((await registerOf(other)).every((row) => row.originalKey === null && row.fileId === null)).toBe(true);
      expect((await drawn(id, {}, cancellation)).id).toBe(first.id);

      await h.sql(`delete from ${t('invoices')} where id = ${String(id)}`);
      const refused = await ask(other, {}, cancellation);
      const day = (locale: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(first.renderedAt!));
      expect(refused).toMatchObject({
        status: 'failed',
        error: `The number ${number} belongs to a document of ${day('en-US')} whose record was deleted. A number that was issued is never given again.`,
        held: { says: { 'de-DE': `Die Nummer ${number} gehört zu einem Dokument vom ${day('de-DE')}, dessen Datensatz gelöscht wurde. Eine ausgestellte Nummer wird nie wieder vergeben.` } },
      });

      addOn.state.prints = () => ' 7';
      expect((await ask(await issue('void'), {}, cancellation)).status).toBe('failed');
    });

    it('holds an invoice’s own number to the same rule', async () => {
      const id = await issue();
      await drawn(id);
      const again = await issue('sent', 3, `INV-${String(id)}`);
      expect(await ask(again)).toMatchObject({ status: 'failed', error: TAKEN(`INV-${String(id)}`) });
      await h.sql(`delete from ${t('invoices')} where id = ${String(id)}`);
      expect((await ask(again)).status).toBe('failed');
    });

    it('frees the number of a document that is no original with its record', async () => {
      addOn.state.on = false;
      const id = await issue('void');
      const other = await issue('void');
      const number = `LOOSE-${String(id)}`;
      addOn.state.prints = () => number;
      // On today's clock: a document from before the table was made is of a table that is gone.
      const today = async (row: number) => await renderDocument({ ...pipeline, now: Date.now }, { profileId: cancellation.id, pk: { id: row }, reuse: true });
      expect(await today(id)).toMatchObject({ status: 'rendered', document: { number, original: null } });
      expect(await today(other)).toMatchObject({ status: 'failed', error: TAKEN(number) });
      await h.sql(`delete from ${t('invoices')} where id = ${String(id)}`);
      expect(await today(other)).toMatchObject({ status: 'rendered', document: { number } });
    });

    it('frees the number of a sample invoice with the sample, for the first real one', async () => {
      const service = createSampleDataService({ meta: h.meta, manager: h.manager, store: createAppStore({ dataDir: h.dataDir }), files: h.storage });
      const app = async () => (await findSampleApp(h.meta, 'studio'))!;
      expect((await service.add(await app(), { locale: 'en-US', userId: null, userLabel: 'test', now: Date.now() })).counts).toMatchObject({ invoices: 1 });
      const sampleId = Number((await h.rows(`select i.id as id from ${t('invoices')} i join ${t('clients')} c on c.id = i.client_id where c.email = 'sam@sample.example'`))[0]!['id']);
      next = Math.max(next, sampleId);
      await save(sampleId, { status: 'sent', number: 'INV-FIRST', issued_on: '2026-09-10', total: '100' });
      const sample = await drawn(sampleId);
      expect(sample).toMatchObject({ number: 'INV-FIRST', original: { format: 'zugferd' } });

      const real = await issue('sent', 3, 'INV-FIRST');
      expect((await ask(real)).status).toBe('failed');
      await service.remove(await app(), { keepChanged: false, userId: null, userLabel: 'test' });
      expect(await h.rows(`select id from ${t('invoices')} where id = ${String(sampleId)}`)).toEqual([]);
      const made = await drawn(real);
      expect(made).toMatchObject({ number: 'INV-FIRST', original: { format: 'zugferd' } });
      expect(made.id).not.toBe(sample.id);
    });

    it('leaves drafts, switched-off originals and older add-ons as they are', async () => {
      const draft = await issue('draft');
      const sent = await issue();
      expect((await drawn(draft)).original).toBeNull();
      expect(addOn.state.inputs.every((input) => input.original === undefined && input.copy === undefined)).toBe(true);

      addOn.state.on = false;
      const one = await drawn(sent);
      expect(one.original).toBeNull();
      expect((await drawn(sent)).id).toBe(one.id);
      await h.sql(`update ${t('invoices')} set total = '70' where id = ${String(sent)}`);
      const other = await drawn(sent);
      expect(other.id).not.toBe(one.id);
      expect(await registerOf(sent)).toHaveLength(2);

      runtime = addOn.before;
      addOn.state.inputs.length = 0;
      const third = await issue();
      const old = await drawn(third);
      await h.sql(`update ${t('invoices')} set total = '70' where id = ${String(third)}`);
      expect((await drawn(third)).id).not.toBe(old.id);
      expect(addOn.state.inputs.map((input) => Object.keys(input).filter((key) => key === 'original' || key === 'copy'))).toEqual([[], []]);

      // Its update, and originals switched on, change nothing for what was issued before.
      runtime = addOn.now;
      addOn.state.on = true;
      for (const id of [sent, third]) expect((await drawn(id)).original).toBeNull();
    });

    it('says why nothing was made: to the person asking, and to the owner once when nobody was', async () => {
      addOn.state.held = true;
      const id = await issue();
      const other = (await notices()).length;
      const asked = await staff.inject({ method: 'POST', url: '/api/v1/apps/studio/documents/render', payload: { kind: 'invoice', ref: 'invoices', pk: { id } } });
      expect(asked.statusCode).toBe(422);
      expect(asked.body).toContain(HELD['en-US']);
      expect(asked.body).toContain('NO_ADDRESS');
      expect(await notices()).toHaveLength(other);

      const quiet = await ask(id);
      expect(quiet).toMatchObject({ status: 'failed', held: { says: HELD } });
      await ask(id);
      const told = (await notices()).filter((one) => one.title.includes(`INV-${String(id)}`));
      expect(told).toHaveLength(1);
      expect(told[0]!.title).toContain(`INV-${String(id)}`);
      expect(told[0]!.body).toContain(HELD['en-US']);

      const listed = await staff.inject({ method: 'GET', url: `/api/v1/documents?profileId=${invoice.id}` });
      expect((listed.json() as { documents: { entityId: string; held: unknown }[] }).documents.find((one) => one.entityId === `id=${String(id)}`)?.held).toMatchObject({ says: HELD });

      const broken = await issue();
      Object.assign(addOn.state, { held: false, fails: true });
      expect(await ask(broken)).toMatchObject({ status: 'failed', error: 'the font could not be read' });
      expect(await notices()).toHaveLength(other + 2);
      // Put right, it is made after all.
      addOn.state.fails = false;
      expect((await drawn(id)).original?.format).toBe('zugferd');
    });

    it('goes with the customer’s email, and a held one fails the email with the add-on’s words', async () => {
      // An address that mail may go to: the others here are reserved ones.
      await h.sql(`insert into ${t('clients')} (id, email, name, company, language) values (4, 'dora@north-studio.dev', 'Dora', 'Dora Makes', 'de-DE')`);
      const id = await issue('sent', 4);
      const mail = async () => {
        await h.sql(`insert into ${t('messages')} (kind, status, client_id, invoice_id) values ('invoice-sent', 'queued', 4, ${String(id)})`);
        await sender.sendApp('studio', Date.parse('2026-10-02T12:00:00Z'));
        return (await h.rows(`select status, error from ${t('messages')} where invoice_id = ${String(id)} order by id desc`))[0]!;
      };
      addOn.state.held = true;
      const before = (await notices()).length;
      expect(await mail()).toMatchObject({ status: 'failed', error: HELD['en-US'] });
      expect(await notices()).toHaveLength(before + 1);
      addOn.state.held = false;
      expect(await mail()).toMatchObject({ status: 'sent' });
      const [made] = await registerOf(id).then((rows) => rows.filter((row) => row.originalKey !== null));
      const jobs = (await h.meta.db.selectFrom('adminium_jobs').select('payload').where('kind', '=', 'email.send').execute()).map((job) => JSON.stringify(job.payload));
      expect(jobs.some((payload) => payload.includes(made!.fileId!))).toBe(true);
      expect((await drawn(id)).id).toBe(made!.id);
    });

    it('answers what would hold a draft back, and draws and keeps nothing', async () => {
      const id = await issue('draft');
      const check = async () => await staff.inject({ method: 'POST', url: '/api/v1/apps/studio/documents/check', payload: { kind: 'invoice', ref: 'invoices', pk: { id } } });
      expect((await check()).json()).toEqual({ reasons: [], hints: [] });
      addOn.state.held = true;
      expect((await check()).json()).toEqual({ reasons: REASONS, hints: [] });
      expect(addOn.state.checks).toHaveLength(2);
      expect(addOn.state.inputs).toHaveLength(0);
      expect(await registerOf(id)).toEqual([]);
      runtime = addOn.before;
      expect((await check()).json()).toEqual({ reasons: [], hints: [] });
    });

    it('keeps the file for the law’s years, whatever would delete it', async () => {
      const id = await issue();
      const made = await drawn(id);
      const files = filesRepo(h.meta);
      const kept = originalKeptUntil(made.renderedAt!);
      expect(new Date(kept).toISOString()).toBe('2035-01-01T12:00:00.000Z');
      expect(await files.markDeleted(made.fileId!, kept - 1)).toBe(false);
      expect(await purgeRowFiles(h.meta, h.storage, [made.fileId!, made.htmlFileId!], kept - 1)).toEqual({ purged: 0, failed: 0 });
      const voided = await staff.inject({ method: 'POST', url: `/api/v1/documents/${made.id}/void`, payload: { reason: 'operator' } });
      expect(voided.statusCode).toBe(409);
      expect(voided.body).toContain('DOCUMENT_IS_ORIGINAL');
      const others = async () => (await documentsRepo(h.meta).findById(made.id))!.fileId;
      await sweepDocuments({ meta: h.meta, storage: h.storage }, kept - 1, 30, NO_HELD_KEYS);
      expect(await others()).toBe(made.fileId);
      await sweepDocuments({ meta: h.meta, storage: h.storage }, kept, 30, NO_HELD_KEYS);
      expect(await others()).toBeNull();
      // What is drawn after that says that it is a copy, on the same number.
      const later = await drawn(id);
      expect([later.copy, later.original, later.number]).toEqual([true, null, made.number]);
    });

    it('keeps an e-invoice’s XML beside the original, asked for with it and with nothing else', async () => {
      addOn.state.xml = {};
      const id = await issue();
      const made = await drawn(id);
      expect(addOn.state.inputs.at(-1)).toMatchObject({ formats: ['pdf', 'html'], data: ['xml'] });
      expect([made.fileId, made.htmlFileId, made.xmlFileId].every((one) => typeof one === 'string')).toBe(true);
      expect(await bytesOf(made.xmlFileId)).toMatch(/^<Invoice>\d+<\/Invoice>$/);
      expect(await filesRepo(h.meta).findById(made.xmlFileId!)).toMatchObject({ mime: 'application/xml', filename: 'invoice.xml' });
      expect((await drawn(id)).xmlFileId).toBe(made.xmlFileId);

      const reply = (await staff.inject({ method: 'GET', url: `/api/v1/documents/${made.id}` })).json() as { hasContent: boolean; hasXml: boolean };
      expect([reply.hasContent, reply.hasXml]).toEqual([true, true]);
      const file = await staff.inject({ method: 'GET', url: `/api/v1/documents/${made.id}/content?format=xml` });
      expect([file.statusCode, file.headers['content-type'], file.headers['x-content-type-options']]).toEqual([200, 'application/xml', 'nosniff']);
      expect(file.headers['content-disposition']).toMatch(/^attachment; filename="invoice\.xml"/);
      expect(file.body).toBe(await bytesOf(made.xmlFileId));
      expect((await staff.inject({ method: 'GET', url: `/api/v1/documents/${made.id}/content` })).headers['content-type']).toBe('application/pdf');

      // A copy has none, also of an add-on that hands one over unasked; nor has a draft.
      addOn.state.xml = { unasked: true };
      const copy = await drawn(id, { copy: true });
      expect(addOn.state.inputs.at(-1)!.data).toBeUndefined();
      expect(copy.xmlFileId).toBeNull();
      expect((await drawn(await issue('draft'))).xmlFileId).toBeNull();
      expect((await staff.inject({ method: 'GET', url: `/api/v1/documents/${copy.id}/content?format=xml` })).statusCode).toBe(404);
    });

    it('hands the XML to the signed-in customer it is of, as a download, and to nobody else', async () => {
      addOn.state.xml = {};
      const id = await issue();
      const session = await served.claim('cara@x.test', '203.0.113.41');
      const made = (await served.call('POST', '/documents/render', { session, payload: { kind: 'invoice', ref: 'studio_invoices_claimed', id } })).json() as { data: { id: string; hasXml: boolean } };
      expect(made.data.hasXml).toBe(true);
      const file = await served.call('GET', `/documents/${made.data.id}/content?format=xml`, { session });
      expect([file.statusCode, file.headers['content-type'], file.headers['content-disposition'], file.headers['x-content-type-options']]).toEqual([200, 'application/xml', 'attachment; filename="invoice.xml"', 'nosniff']);
      expect(file.body).toMatch(/^<Invoice>/);
      expect((await served.call('GET', `/documents/${made.data.id}/content?format=xml`)).statusCode).toBeGreaterThanOrEqual(401);
      // Another customer, signed in as well, learns nothing: not the file, and not that there is one.
      const other = await served.claim('vera@x.test', '203.0.113.42');
      const theirs = await served.call('GET', `/documents/${made.data.id}/content?format=xml`, { session: other });
      expect([theirs.statusCode, theirs.body.includes('<Invoice>')]).toEqual([404, false]);
      expect(theirs.statusCode).toBe((await served.call('GET', '/documents/doc_none/content?format=xml', { session: other })).statusCode);
      addOn.state.xml = null;
      const plain = (await served.call('POST', '/documents/render', { session, payload: { kind: 'invoice', ref: 'studio_invoices_claimed', id: await issue() } })).json() as { data: { id: string; hasXml: boolean } };
      expect(plain.data.hasXml).toBe(false);
      expect((await served.call('GET', `/documents/${plain.data.id}/content?format=xml`, { session })).statusCode).toBe(404);
    });

    it('takes the XML itself as the original, and an answer without one', async () => {
      addOn.state.xml = { isOriginal: true };
      const made = await drawn(await issue());
      expect(made.original).toMatchObject({ format: 'xrechnung' });
      expect(made.xmlFileId).not.toBeNull();
      addOn.state.xml = { none: true };
      const without = await drawn(await issue());
      expect([without.original === null, without.xmlFileId]).toEqual([false, null]);
    });

    it('keeps nothing of a draw whose XML is far too large to be one, and says so', async () => {
      const id = await issue();
      const files = async () => (await h.meta.db.selectFrom('adminium_files').select('id').execute()).length;
      const before = await files();
      addOn.state.xml = { bytes: DRAWN_MAX_BYTES.xml + 1 };
      const outcome = await ask(id);
      expect(outcome).toMatchObject({ status: 'failed' });
      expect((outcome as { error: string }).error).toContain('XML of 11 MB, and the most is 10 MB');
      expect(await files()).toBe(before);
      addOn.state.xml = { bytes: DRAWN_MAX_BYTES.xml };
      expect((await drawn(id)).xmlFileId).not.toBeNull();
    });

    it('mails both files, the XML alone or the PDF alone, as the add-on says for the customer', async () => {
      await h.sql(`insert into ${t('clients')} (id, email, name, company, language) values (5, 'emil@north-studio.dev', 'Emil', 'Emil Makes', 'de-DE')`);
      const mailed = async (xml: NonNullable<typeof addOn.state.xml>): Promise<{ made: DocumentRow; files: string[] }> => {
        addOn.state.xml = xml;
        const id = await issue('sent', 5);
        await h.sql(`insert into ${t('messages')} (kind, status, client_id, invoice_id) values ('invoice-sent', 'queued', 5, ${String(id)})`);
        await sender.sendApp('studio', Date.parse('2026-10-02T12:00:00Z'));
        const made = await drawn(id);
        const jobs = (await h.meta.db.selectFrom('adminium_jobs').select('payload').where('kind', '=', 'email.send').execute()).map((job) => JSON.stringify(job.payload));
        const of = [made.fileId!, made.htmlFileId!, made.xmlFileId!];
        const job = jobs.find((payload) => of.some((file) => payload.includes(file)))!;
        return { made, files: of.filter((file) => job.includes(file)) };
      };
      const both = await mailed({});
      expect(both.files).toEqual([both.made.fileId, both.made.xmlFileId]);
      const alone = await mailed({ leftOut: ['pdf'], isOriginal: true });
      expect(alone.files).toEqual([alone.made.xmlFileId]);
      const pdf = await mailed({ leftOut: ['xml'] });
      expect(pdf.files).toEqual([pdf.made.fileId]);
      // Everything left out: never a mail with nothing in it.
      const none = await mailed({ leftOut: ['pdf', 'xml'] });
      expect(none.files).toEqual([none.made.fileId]);
    });

    it('holds the XML for the law’s years with the original, and lets it go with it', async () => {
      addOn.state.xml = {};
      const made = await drawn(await issue());
      const files = filesRepo(h.meta);
      const kept = originalKeptUntil(made.renderedAt!);
      expect(await files.markDeleted(made.xmlFileId!, kept - 1)).toBe(false);
      expect(await purgeRowFiles(h.meta, h.storage, [made.xmlFileId!], kept - 1)).toEqual({ purged: 0, failed: 0 });
      await sweepDocuments({ meta: h.meta, storage: h.storage }, kept - 1, 30, NO_HELD_KEYS);
      expect((await documentsRepo(h.meta).findById(made.id))!.xmlFileId).toBe(made.xmlFileId);
      await sweepDocuments({ meta: h.meta, storage: h.storage }, kept, 30, NO_HELD_KEYS);
      expect((await documentsRepo(h.meta).findById(made.id))!.xmlFileId).toBeNull();
      expect((await files.findById(made.xmlFileId!))?.deletedAt ?? 'gone').not.toBeNull();
    });

    it('is no row’s of a table made again', async () => {
      const id = await issue();
      const made = await drawn(id);
      const table = invoice.table;
      expect(await documentsRepo(h.meta).letGoOfOriginals(h.connectionId, [table])).toBeGreaterThan(0);
      const other = await drawn(id, { locale: 'de-DE' });
      expect(other.id).not.toBe(made.id);
      expect(other.original).toBeNull();
      expect((await documentsRepo(h.meta).findById(made.id))?.fileId).toBe(made.fileId);
      expect(await filesRepo(h.meta).markDeleted(made.fileId!)).toBe(false);
    });
  });
}

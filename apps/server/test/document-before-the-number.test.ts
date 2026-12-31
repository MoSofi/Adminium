// SPDX-License-Identifier: MIT
/**
 * NO NUMBER BEFORE THE PAPER CAN BE MADE, on every engine.
 *
 * Somebody at the desk sends an invoice whose document would be held back:
 * the save is refused with the reasons, the row stays a draft and the number
 * is the next one's. A payment, a customer or a rule cannot put anything
 * right, so what they issue is issued and held; and what it waits for may be
 * filled in on the locked row, until its original is made.
 */
import { documentProfilesRepo, documentsRepo, manifestsRepo, originalDuesRepo, type DocumentProfile, type EnqueueJobInput } from '@adminium/meta';
import { CREDIT_NOTES_FLOOR } from '@adminium/manifest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { WriteContext } from '../src/crud/write-context.js';
import { createDocumentPipeline } from '../src/documents/compose.js';
import { createDuesWatch, makeDue, type DuesDeps } from '../src/documents/dues.js';
import { heldOf } from '../src/documents/originals.js';
import { checkOriginal, renderDocument, type RenderDeps } from '../src/documents/render.js';
import { addOnManifest } from './app-add-ons.helpers.js';
import { installStudio, NOON, type StudioHarness } from './app-documents.helpers.js';
import { creditsManifest, creditsShape, drawingAddOn, HELD, HINTS, REASONS, SAMPLE } from './document-originals.helpers.js';
import { LEGS, writerFor } from './invoicing-install.helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).CREDIT_NOTES_FLOOR }));

type Values = Record<string, unknown>;

/** The invoice says the town itself, beside the name; the address stands with the client. */
function manifest(): Values {
  const made = creditsManifest();
  const { tables } = made['requiredSchema'] as { tables: { ref: string; columns: Values[] }[] };
  tables.find((table) => table.ref === 'invoices')!.columns.push({ ref: 'billed_town', type: 'text', maxLength: 80, nullable: true });
  (made['documents'] as { kind: string; mapping: Values }[]).find((one) => one.kind === 'invoice')!.mapping['clientTown'] = { column: 'billed_town' };
  // As the shape with credit notes keeps them: written once, never changed.
  const notes = tables.find((table) => table.ref === 'credit_notes')! as Values & { columns: Values[] };
  notes.columns.push({ ref: 'state', type: 'enum', enum: ['issued'], default: 'issued' });
  notes['states'] = { column: 'state', initial: 'issued', moves: { issued: [] }, lock: { when: ['issued'] } };
  made['compatibility'] = { minAdminiumVersion: CREDIT_NOTES_FLOOR };
  Object.assign(made['outbox'] as Values, { classes: { 'invoice-sent': 'service', note: 'service', 'invoice-maybe': 'service' } });
  return made;
}

describe.each(LEGS)('an invoice sent before its document can be made, on %s', (dialect, reachable) => {
  let h: StudioHarness;
  let store: MetaHandle;
  let pipeline: RenderDeps;
  let writer: Awaited<ReturnType<typeof writerFor>>;
  let deps: DuesDeps;
  let [invoice, note]: DocumentProfile[] = [];
  let queued: EnqueueJobInput[] = [];
  const addOn = drawingAddOn();
  const KEY: WriteContext = { origin: 'dashboard', hops: 0, actor: { kind: 'api-key', id: 'key_1', label: 'Shop' }, request: null };
  const RULE: WriteContext = { origin: 'automation', hops: 1, actor: { kind: 'automation', id: 'rule_1', label: 'Send on the first' }, request: null };

  const draft = async (more: Values = {}): Promise<number> => {
    const id = Number((await writer.create('invoices', { client_id: 1, billed_to: 'Ann Ltd', total: '100', currency: 'EUR', ...more }))['id']);
    await writer.create('invoice_lines', { invoice_id: id, position: 1, description: 'Design', amount: '100' });
    return id;
  };
  const send = async (id: number, context?: WriteContext) => await writer.update('invoices', id, { status: 'sent', issued_on: '2026-09-10' }, context);
  const row = async (id: number): Promise<Values> => (await h.rows(`select status, number, billed_town, billed_to from ${h.real('invoices')} where id = ${String(id)}`))[0]!;
  const owed = async (id: number, profile = invoice!) => await originalDuesRepo(h.meta).ofRow(h.connectionId, { table: profile.table, pk: { id } });
  const work = async (): Promise<void> => {
    const jobs = queued;
    queued = [];
    for (const job of jobs) for (const id of (job.payload as { ids: string[] }).ids) await makeDue(deps, id, 'job_1');
  };

  beforeAll(async () => {
    if (!reachable) return;
    store = await META_ENGINES.find((one) => one.name === dialect)!.make();
    h = await installStudio(dialect, manifest(), async (meta) => {
      await manifestsRepo(meta, { encrypt: (v) => v, decrypt: (v) => v }).install({ manifestKey: 'invoices', version: '1.0.0', kind: 'add-on', source: 'file', document: addOnManifest('invoices', { compatibility: { minAdminiumVersion: CREDIT_NOTES_FLOOR, requires: [] }, addOn: { attaches: [{ app: 'studio' }], slots: [], shapes: [creditsShape()] } }) });
    }, undefined, store.meta, { 'seeds/studio.sample.json': JSON.stringify(SAMPLE) });
    let clock = NOON;
    pipeline = { ...createDocumentPipeline({ meta: h.meta, manager: h.manager, storage: h.storage, runtime: () => addOn.now }), now: () => (clock += 10) };
    Object.assign(h.pipeline, pipeline);
    deps = { meta: h.meta, manager: h.manager, pipeline, enqueue: (job) => Promise.resolve(void queued.push(job)), now: () => clock };
    h.manager.watchCommits(createDuesWatch(deps));
    writer = await writerFor(h);
    const profiles = await documentProfilesRepo(h.meta).listOwnedBy(h.connectionId, 'studio');
    const of = (kind: string, ref: string) => profiles.find((one) => one.kind === kind && one.table === writer.targetOf(ref).table.id)!;
    [invoice, note] = [of('invoice', 'invoices'), of('credit-note', 'credit_notes')];
    await h.sql(`insert into ${h.real('clients')} (id, email, name, company) values (1, 'ann@north-studio.dev', 'Ann', 'Ann Ltd')`);
  }, 180_000);

  beforeEach(() => {
    queued = [];
    Object.assign(addOn.state, { credits: true, first: true, on: true, held: false, needsAddress: false, needsTown: true, fails: false, hints: false, inputs: [], checks: [] });
  });

  afterAll(async () => {
    if (!reachable) return;
    await h.close();
    await store.destroy();
  });

  it.skipIf(!reachable)('is refused with the reasons, stays a draft, and its number is still there for it', async () => {
    const good = await draft({ billed_town: 'Annville' });
    await send(good);
    const last = Number(/\d+$/.exec(String((await row(good))['number']))![0]);
    const id = await draft();
    for (const context of [undefined, KEY]) {
      await expect(send(id, context)).rejects.toMatchObject({ statusCode: 422, code: 'DOCUMENT_HELD_BACK', message: `Not issued yet, and no number was used. ${HELD['en-US']}`, details: { reasons: REASONS } });
    }
    expect(await row(id)).toMatchObject({ status: 'draft' });
    expect([await owed(id), queued.length]).toEqual([[], 1]);
    // It was asked of the row as the save would have left it.
    expect(addOn.state.checks.at(-1)).toMatchObject({ kind: 'invoice', original: { others: [], first: true } });
    expect(addOn.state.checks.at(-1)!.subject['fields']).toMatchObject({ number: expect.stringMatching(new RegExp(`0*${String(last + 1)}$`)), issuedAt: expect.stringMatching(/^2026-09-/) });
    await writer.update('invoices', id, { billed_town: 'Annville' });
    await send(id);
    expect(await row(id)).toMatchObject({ status: 'sent', number: expect.stringMatching(new RegExp(`0*${String(last + 1)}$`)) });
  });

  it.skipIf(!reachable)('is issued all the same by a rule, and by anybody where the add-on does not ask first or cannot say', async () => {
    const ruled = await draft();
    await send(ruled, RULE);
    addOn.state.first = false;
    const old = await draft();
    await send(old);
    addOn.state.first = true;
    addOn.state.fails = true;
    const mute = await draft();
    await send(mute);
    for (const id of [ruled, old, mute]) expect([await row(id), (await owed(id)).length]).toMatchObject([{ status: 'sent' }, 1]);
  });

  it.skipIf(!reachable)('is not refused for what is only worth a look, which the check says beside the reasons', async () => {
    addOn.state.hints = true;
    const id = await draft();
    const { hint: _, ...said } = HINTS[0]!;
    expect(await checkOriginal(pipeline, { profileId: invoice!.id, pk: { id }, actorKind: 'user' })).toEqual({ status: 'checked', reasons: REASONS, hints: [said] });
    await expect(send(id)).rejects.toMatchObject({ details: { reasons: REASONS } });
    await writer.update('invoices', id, { billed_town: 'Annville' });
    expect(await checkOriginal(pipeline, { profileId: invoice!.id, pk: { id }, actorKind: 'user' })).toEqual({ status: 'checked', reasons: [], hints: [said] });
    await send(id);
    await work();
    expect([await row(id), await owed(id)]).toMatchObject([{ status: 'sent' }, []]);
  });

  it.skipIf(!reachable)('one that is held may be filled in where it is empty, and nowhere else; then it is made and the row is closed', async () => {
    const id = await draft();
    await send(id, RULE);
    const fill = async (values: Values) => await writer.update('invoices', id, values);
    // Nobody has tried it yet: what it waits for is not known.
    await expect(fill({ billed_town: 'Annville' })).rejects.toMatchObject({ code: 'RECORD_LOCKED' });
    await work();
    expect(await owed(id)).toMatchObject([{ state: 'held' }]);
    const [failed] = (await documentsRepo(h.meta).list({ entityTable: invoice!.table, entityId: `id=${String(id)}` } as never)) as { subject: Values }[];
    expect(heldOf(failed!.subject)).toMatchObject({ says: HELD, open: ['billed_town'] });
    for (const values of [{ billed_to: 'Ben Co' }, { billed_town: 'Annville', billed_to: 'Ben Co' }, { currency: 'USD' }]) await expect(fill(values)).rejects.toMatchObject({ code: 'RECORD_LOCKED' });
    await fill({ billed_town: 'Annville' });
    // What says something now is not changed any more.
    await expect(fill({ billed_town: 'Benville' })).rejects.toMatchObject({ code: 'RECORD_LOCKED' });
    const made = await renderDocument(pipeline, { profileId: invoice!.id, pk: { id }, reuse: true });
    expect(made).toMatchObject({ status: 'rendered', document: { original: { format: 'zugferd' }, subject: { fields: { clientTown: 'Annville' } } } });
    expect(await owed(id)).toEqual([]);
    await expect(fill({ billed_town: null })).rejects.toMatchObject({ code: 'RECORD_LOCKED' });
  });

  it.skipIf(!reachable)('holds for a credit note as well: it is not written, and waits for its invoice', async () => {
    const id = await draft({ billed_town: 'Annville' });
    await send(id);
    await work();
    const credit = async (on: number, number: string) => await writer.create('credit_notes', { invoice_id: on, number, issued_on: '2026-09-12', amount: '10' });
    const written = async (): Promise<string[]> => (await h.rows(`select number from ${h.real('credit_notes')} order by id`)).map((one) => String(one['number']));
    addOn.state.held = true;
    await expect(credit(id, 'CN-1')).rejects.toMatchObject({ statusCode: 422, code: 'DOCUMENT_HELD_BACK', details: { reasons: REASONS } });
    expect(await written()).toEqual([]);
    // It was told of the invoice's original.
    expect(addOn.state.checks.at(-1)).toMatchObject({ kind: 'credit-note', original: { others: [{ kind: 'invoice', format: 'zugferd' }] } });
    addOn.state.held = false;
    await credit(id, 'CN-1');
    expect(await written()).toEqual(['CN-1']);
    const waiting = await draft();
    await send(waiting, RULE);
    await work();
    await expect(credit(waiting, 'CN-2')).rejects.toMatchObject({ code: 'DOCUMENT_HELD_BACK', details: { reasons: [{ code: 'document-first', about: 'invoice' }] } });
    expect(await written()).toEqual(['CN-1']);
    expect(note!.kind).toBe('credit-note');
  });
});

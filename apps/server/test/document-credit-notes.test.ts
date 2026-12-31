// SPDX-License-Identifier: MIT
/**
 * THE ORIGINAL OF A CREDIT NOTE ON A PART OF AN INVOICE, on every engine.
 *
 * A row of its own, with a number of its own, that hangs on its invoice. It
 * is issued once it has its number, and what it says is kept then: the
 * invoice's lines, the notes before it, and whom it is for. That is whom the
 * invoice was issued to, wherever the invoice's row went since.
 */
import { documentProfilesRepo, documentsRepo, manifestsRepo, originalDuesRepo, originalNumbersRepo, type DocumentProfile, type DocumentRow, type EnqueueJobInput } from '@adminium/meta';
import { CREDIT_NOTES_FLOOR } from '@adminium/manifest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { insertRows, uncheckedForUndo, updateRows } from '../src/crud/write-service.js';
import { createDocumentPipeline } from '../src/documents/compose.js';
import { createDuesWatch, makeDue, type DuesDeps } from '../src/documents/dues.js';
import { renderDocument, type RenderDeps, type RenderRequest } from '../src/documents/render.js';
import { addOnManifest } from './app-add-ons.helpers.js';
import { installStudio, NOON, type StudioHarness } from './app-documents.helpers.js';
import { creditsManifest, creditsShape, drawingAddOn, SAMPLE, type Input } from './document-originals.helpers.js';
import { LEGS, writerFor } from './invoicing-install.helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).CREDIT_NOTES_FLOOR }));

type Values = Record<string, unknown>;
const [ANN, BEN] = [1, 2];
const INVOICES = 'studio_invoices_claimed';
const NOTES = 'studio_credit_notes_claimed';

/** Clients see their invoices, and the notes on them through these. */
function manifest(): Values {
  const made = creditsManifest();
  const entries = made['publicAccess'] as Values[];
  entries[1] = { ...entries[1], filters: [{ column: 'status', op: 'in', value: ['sent', 'void'] }], documents: ['invoice', 'credit-note'] };
  entries.push({ table: 'credit_notes', methods: ['GET'], visibleWith: { table: 'invoices', via: 'invoice_id' }, select: ['id', 'number', 'amount'], documents: ['credit-note'] });
  made['compatibility'] = { minAdminiumVersion: CREDIT_NOTES_FLOOR };
  made['people'] = [{ table: 'clients', kind: 'people', email: 'email', name: 'name' }];
  Object.assign(made['outbox'] as Values, { classes: { 'invoice-sent': 'service', note: 'service', 'invoice-maybe': 'service' } });
  Object.assign((made['documents'] as Values[]).find((one) => one['kind'] === 'invoice')!, { issuedTo: { column: 'client_id' } });
  return made;
}

describe.each(LEGS)('the original of a credit note, on %s', (dialect, reachable) => {
  let h: StudioHarness;
  let store: MetaHandle;
  let pipeline: RenderDeps;
  let writer: Awaited<ReturnType<typeof writerFor>>;
  let deps: DuesDeps;
  let [invoice, note, cancellation]: DocumentProfile[] = [];
  let queued: EnqueueJobInput[] = [];
  let next = 100;
  const addOn = drawingAddOn();

  const db = async () => (await h.manager.data(h.connectionId)).db;
  const insert = async (ref: string, values: Values): Promise<number> => {
    const id = (next += 1);
    await insertRows(await db(), dialect, writer.targetOf(ref).table, uncheckedForUndo([{ id, ...values }]));
    return id;
  };
  const save = async (ref: string, id: number, values: Values): Promise<void> => {
    await updateRows(await db(), dialect, writer.targetOf(ref).table, uncheckedForUndo([values])[0]!, { id });
  };
  /** An invoice of Ann's over two lines, sent. */
  const bill = async (values: Values = {}): Promise<number> => {
    const id = await insert('invoices', { client_id: ANN, billed_to: 'Ann Ltd', number: null, status: 'draft', issued_on: '2026-09-10', total: '100', currency: 'EUR', ...values });
    for (const [position, amount] of ['60', '40'].entries()) await insert('invoice_lines', { invoice_id: id, position, description: `Part ${String(position + 1)}`, amount });
    await save('invoices', id, { status: 'sent', number: `INV-${String(id)}` });
    return id;
  };
  const credit = async (invoiceId: number, amount: string, values: Values = {}): Promise<number> => await insert('credit_notes', { invoice_id: invoiceId, number: `CN-${String(next + 1)}`, issued_on: '2026-09-12', amount, ...values });
  const work = async (): Promise<void> => {
    const jobs = queued;
    queued = [];
    for (const job of jobs) for (const id of (job.payload as { ids: string[] }).ids) await makeDue(deps, id, 'job_1');
  };
  const originals = async (profile: DocumentProfile, id: number): Promise<DocumentRow[]> => (await documentsRepo(h.meta).originalsOf(h.connectionId, { table: profile.table, pk: { id } })).filter((one) => one.kind === profile.kind);
  const owed = async (profile: DocumentProfile, id: number) => await originalDuesRepo(h.meta).ofRow(h.connectionId, { table: profile.table, pk: { id } });
  const original = async (profile: DocumentProfile, id: number): Promise<DocumentRow> => {
    await work();
    const [made, ...others] = await originals(profile, id);
    if (made === undefined || others.length > 0) throw new Error(`${String(others.length)} others: ${JSON.stringify(await owed(profile, id))}`);
    return made;
  };
  const ask = async (profile: DocumentProfile, id: number, more: Partial<RenderRequest> = {}) => await renderDocument(pipeline, { profileId: profile.id, pk: { id }, actorKind: 'user', reuse: true, ...more });
  const fieldsOf = (row: DocumentRow) => (row.subject as { fields: Values }).fields;
  const listOf = (row: DocumentRow, slot: string) => (row.subject as { collections: Record<string, Values[]> }).collections[slot]!;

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
    [invoice, note, cancellation] = [of('invoice', 'invoices'), of('credit-note', 'credit_notes'), of('credit-note', 'invoices')];
    await h.sql(`insert into ${h.real('clients')} (id, email, name, company) values (1, 'ann@north-studio.dev', 'Ann', 'Ann Ltd'), (2, 'ben@north-studio.dev', 'Ben', 'Ben Co')`);
  }, 180_000);

  beforeEach(() => {
    Object.assign(addOn.state, { credits: true, on: true, held: false, needsAddress: false, inputs: [], checks: [] });
  });

  afterAll(async () => {
    if (!reachable) return;
    await h.close();
    await store.destroy();
  });

  it.skipIf(!reachable)('is made once, of what was said when it was written, with the number of its own row', async () => {
    const id = await bill();
    const first = await credit(id, '20');
    // Said since, and no more of its business.
    await h.sql(`update ${h.real('invoice_lines')} set description = 'Changed' where invoice_id = ${String(id)}`);
    await save('invoices', id, { billed_to: 'Ann & Daughters' });
    const second = await credit(id, '15');
    const made = await original(note!, first);
    expect(made).toMatchObject({ number: (await h.rows(`select number from ${h.real('credit_notes')} where id = ${String(first)}`))[0]!['number'], kind: 'credit-note' });
    expect(fieldsOf(made)).toMatchObject({ clientName: 'Ann Ltd', invoiceNumber: `INV-${String(id)}` });
    expect(listOf(made, 'lines').map((line) => line['description'])).toEqual(['Part 1', 'Part 2']);
    expect(listOf(made, 'notes').map((line) => line['number'])).toEqual([made.number]);
    // The next one knows the one before it.
    expect(listOf(await original(note!, second), 'notes').map((line) => line['number'])).toEqual([made.number, `CN-${String(second)}`]);
    // The add-on was told of the invoice's original, which was made first.
    const [bills, credits] = [await original(invoice!, id), addOn.state.inputs.filter((one: Input) => one.kind === 'credit-note' && one.original !== undefined)];
    expect(credits[0]!.original!.others).toEqual([{ kind: 'invoice', format: 'zugferd', profile: 'en16931', number: bills.number }]);
    // Whoever asks gets the same file, and a copy says that it is one.
    expect(await ask(note!, first)).toMatchObject({ status: 'rendered', reused: true, document: { id: made.id, fileId: made.fileId } });
    await save('credit_notes', first, { amount: '99' });
    expect(await ask(note!, first)).toMatchObject({ document: { id: made.id } });
    expect(await ask(note!, first, { copy: true })).toMatchObject({ status: 'rendered', document: { copy: true, number: made.number } });
    expect(await owed(note!, first)).toEqual([]);
  });

  it.skipIf(!reachable)('is owed as soon as it has its number, and not before', async () => {
    const id = await bill();
    const drafted = await credit(id, '10', { number: null });
    expect(await owed(note!, drafted)).toEqual([]);
    await save('credit_notes', drafted, { number: `CN-${String(drafted)}` });
    expect(await owed(note!, drafted)).toHaveLength(1);
    expect((await original(note!, drafted)).number).toBe(`CN-${String(drafted)}`);
  });

  it.skipIf(!reachable)('names whom the invoice was issued to, and is theirs, though it is written after the invoice’s row went to somebody else', async () => {
    const id = await bill();
    await original(invoice!, id);
    const early = await original(note!, await credit(id, '20'));
    await save('invoices', id, { client_id: BEN, billed_to: 'Ben Co' });
    const lateId = await credit(id, '10');
    const late = await original(note!, lateId);
    expect(fieldsOf(late)['clientName']).toBe('Ann Ltd');
    expect(JSON.stringify(late.subject)).not.toContain('Ben Co');
    const door = await h.serve();
    try {
      const [ann, ben] = [await door.claim('ann@north-studio.dev', '198.51.100.1'), await door.claim('ben@north-studio.dev', '198.51.100.2')];
      const opens = async (session: string, document: DocumentRow) => (await door.call('GET', `/documents/${document.id}/content`, { session, ip: '198.51.100.3' })).statusCode;
      const drawnFor = async (session: string) => (await door.call('POST', '/documents/render', { session, ip: '198.51.100.4', payload: { ref: NOTES, id: lateId, kind: 'credit-note' } })).statusCode;
      for (const document of [early, late]) expect([await opens(ann, document), await opens(ben, document)]).toEqual([404, 404]);
      expect(await drawnFor(ben)).toBe(404);
      const may = async (client: number) => await pipeline.holders!.mayBeSentTo(note!, late, { table: writer.targetOf('clients').table.id, value: client }, `${client === ANN ? 'ann' : 'ben'}@north-studio.dev`);
      expect([await may(ANN), await may(BEN)]).toEqual([false, false]);
      await save('invoices', id, { client_id: ANN });
      for (const document of [early, late]) expect([await opens(ann, document), await opens(ben, document)]).toEqual([200, 404]);
      expect([await may(ANN), await may(BEN)]).toEqual([true, false]);
      const listed = await door.call('GET', `/documents?ref=${NOTES}&id=${String(lateId)}`, { session: ann, ip: '198.51.100.5' });
      expect((listed.json() as { data: { id: string }[] }).data.map((one) => one.id)).toEqual([late.id]);
      expect((await door.call('GET', `/documents?ref=${INVOICES}&id=${String(id)}`, { session: ann, ip: '198.51.100.6' })).body).not.toContain(late.id);
    } finally {
      await door.close();
    }
  });

  it.skipIf(!reachable)('waits for the invoice’s own original, and says so', async () => {
    addOn.state.needsAddress = true;
    const id = await bill();
    const first = await credit(id, '20');
    await work();
    expect(await originals(note!, first)).toEqual([]);
    const outcome = await ask(note!, first);
    expect(outcome).toMatchObject({ status: 'failed', held: { says: { 'en-US': `The document INV-${String(id)}, which this one is written on, has not been made yet. Put that one right first.` } } });
    await h.sql(`update ${h.real('clients')} set place = '1 Long Road' where id = 1`);
    try {
      expect(await ask(note!, first)).toMatchObject({ status: 'rendered', document: { kind: 'credit-note' } });
      expect(await originals(invoice!, id)).toHaveLength(1);
      expect(await originals(note!, first)).toHaveLength(1);
    } finally {
      await h.sql(`update ${h.real('clients')} set place = null where id = 1`);
    }
  });

  it.skipIf(!reachable)('of an invoice without an original is its add-on’s to decide, told that there is none', async () => {
    addOn.state.on = false;
    const id = await bill();
    await work();
    addOn.state.on = true;
    const first = await credit(id, '20');
    const made = await original(note!, first);
    expect(addOn.state.inputs.findLast((one: Input) => one.kind === 'credit-note')!.original!.others).toEqual([]);
    // Nothing else says whom it is for: the record as it was when the note was written.
    expect(fieldsOf(made)['clientName']).toBe('Ann Ltd');
  });

  it.skipIf(!reachable)('names the customer of the invoice where its own mapping names nobody and the invoice has no original, or says what to map', async () => {
    const profiles = documentProfilesRepo(h.meta);
    const { clientName, ...unnamed } = note!.mapping as Values;
    await profiles.patch(note!.id, { mapping: unnamed });
    addOn.state.on = false;
    // As the add-on's own outline has it: a credit note without a name is drawn all the same.
    addOn.state.asks = (slots) => (slots as Values[]).map((slot) => (slot['id'] === 'clientName' ? { ...slot, required: false } : slot));
    try {
      const id = await bill();
      const first = await credit(id, '20');
      const drawn = await ask(note!, first);
      expect(drawn).toMatchObject({ status: 'rendered', document: { original: null } });
      expect(fieldsOf((drawn as { document: DocumentRow }).document)['clientName']).toBe('Ann Ltd');
      // The same file as long as the invoice says the same of them.
      expect(await ask(note!, first)).toMatchObject({ reused: true });
      await save('invoices', id, { billed_to: 'Ann & Daughters' });
      const again = await ask(note!, first);
      expect(again).not.toMatchObject({ reused: true });
      expect(fieldsOf((again as { document: DocumentRow }).document)['clientName']).toBe('Ann & Daughters');
      // A customer's own access was asked of the credit note alone, so nothing else is read for them.
      expect(await ask(note!, first, { readFilters: new Map() })).toMatchObject({ status: 'failed', document: null, error: expect.stringMatching(/^INVALID_SUBJECT: this credit-note does not say whom it is for: clientName/) });
      // The original of one, where only the invoice has none: not of whoever has the invoice since.
      addOn.state.on = true;
      const late = await credit(id, '5');
      await save('invoices', id, { client_id: BEN, billed_to: 'Ben Co' });
      await work();
      const made = await originals(note!, late);
      expect(JSON.stringify(made.map((one) => one.subject))).not.toContain('Ben Co');
    } finally {
      addOn.state.asks = null;
      await profiles.patch(note!.id, { mapping: { ...unnamed, clientName } });
    }
  });

  describe('after the invoice went from Ann to Ben', () => {
    const named = { clientName: { via: 'invoice_id', column: 'billed_to' }, clientAddress: { via: 'invoice_id', column: 'billed_to' } };
    /** Drawn by a mapping of the test's own; a name is asked for, and not insisted on. */
    const mapped = async (mapping: Values, run: () => Promise<void>): Promise<void> => {
      const profiles = documentProfilesRepo(h.meta);
      const { clientName: _name, ...rest } = note!.mapping as Values;
      await profiles.patch(note!.id, { mapping: { ...rest, ...mapping } });
      addOn.state.asks = (slots) => (slots as Values[]).map((slot) => (slot['id'] === 'clientName' ? { ...slot, required: false } : slot));
      try {
        await run();
      } finally {
        addOn.state.asks = null;
        await profiles.patch(note!.id, { mapping: note!.mapping as never });
      }
    };
    const without = async (): Promise<number> => {
      addOn.state.on = false;
      const id = await bill();
      await work();
      addOn.state.on = true;
      return id;
    };
    const toBen = async (id: number): Promise<void> => await save('invoices', id, { client_id: BEN, billed_to: 'Ben Co' });

    it.skipIf(!reachable)('a copy of her credit note names her, as its original does, also where only the invoice’s mapping says who she is', async () => {
      await mapped({}, async () => {
        const id = await without();
        const first = await credit(id, '20');
        expect(fieldsOf(await original(note!, first))['clientName']).toBe('Ann Ltd');
        await toBen(id);
        const copy = await ask(note!, first, { copy: true });
        expect(copy).toMatchObject({ status: 'rendered', document: { copy: true } });
        expect(fieldsOf((copy as { document: DocumentRow }).document)['clientName']).toBe('Ann Ltd');
        expect(JSON.stringify((copy as { document: DocumentRow }).document.subject)).not.toContain('Ben Co');
      });
    });

    it.skipIf(!reachable)('one that was held is not made of his row: it waits until the row is given back', async () => {
      await mapped(named, async () => {
        const id = await without();
        const first = await credit(id, '20');
        addOn.state.held = true;
        await work();
        expect(await owed(note!, first)).toMatchObject([{ state: 'held' }]);
        await toBen(id);
        expect(await ask(note!, first)).toMatchObject({ status: 'failed', held: { says: { 'en-US': expect.stringContaining('was issued to somebody else than its record names now') } } });
        addOn.state.held = false;
        // Of what was kept it can be made by now, and names her.
        const made = await ask(note!, first);
        expect(made).toMatchObject({ status: 'rendered', document: { original: { format: 'zugferd' } } });
        expect(JSON.stringify((made as { document: DocumentRow }).document.subject)).not.toContain('Ben Co');
      });
    });

    it.skipIf(!reachable)('what only the credit note’s own mapping reads of him is left out, where her invoice’s original did not say it', async () => {
      await mapped(named, async () => {
        const id = await bill();
        await original(invoice!, id);
        await toBen(id);
        const made = await original(note!, await credit(id, '20'));
        expect(fieldsOf(made)).toMatchObject({ clientName: 'Ann Ltd', invoiceNumber: `INV-${String(id)}` });
        expect(fieldsOf(made)['clientAddress']).toBe('');
        expect(JSON.stringify(made.subject)).not.toContain('Ben Co');
      });
    });

    it.skipIf(!reachable)('the ways his row leads to people are no ways to her credit note', async () => {
      const id = await bill();
      const { claim } = await original(invoice!, id);
      const before = await original(note!, await credit(id, '20'));
      expect(Object.keys(before.claim!.holders!.by)).not.toEqual([]);
      await toBen(id);
      const late = await original(note!, await credit(id, '10'));
      expect(late.claim!.holders).toMatchObject({ salt: claim!.holders!.salt, by: {}, issued: { to: { is: claim!.holders!.issued!.to!.is } } });
    });

    it.skipIf(!reachable)('one drawn while the row goes to him is nobody’s to open again', async () => {
      await mapped({}, async () => {
        addOn.state.on = false;
        const id = await bill();
        const first = await credit(id, '20');
        // Neither has an original: what is drawn from now on is an ordinary document.
        await work();
        // The row goes on once the credit note's own row was read, and before the name on the invoice is.
        const { readSource } = pipeline;
        let reads = 0;
        pipeline.readSource = async (input) => {
          if (input.profile.table === invoice!.table && (reads += 1) === 1) await toBen(id);
          return await readSource(input);
        };
        try {
          const drawn = await ask(note!, first);
          expect(reads).toBeGreaterThan(0);
          expect(drawn).toMatchObject({ status: 'rendered', document: { original: null } });
          const { document } = drawn as { document: DocumentRow };
          expect(fieldsOf(document)['clientName']).toBe('Ben Co');
          // It names Ben, and the row was Ann's when it was begun: kept as neither's.
          expect(Object.values(document.claim?.holders?.by ?? {}).flat()).toEqual([]);
        } finally {
          pipeline.readSource = readSource;
        }
      });
    });
  });

  it.skipIf(!reachable)('two of one number, made at the same moment by two servers, are one original and one that says why not', async () => {
    const [one, two] = [await bill(), await bill()];
    await original(invoice!, one);
    await original(invoice!, two);
    const number = `CN-TWICE-${String(one)}`;
    const notes = [await credit(one, '5', { number }), await credit(two, '5', { number })];
    // Both have looked for the number, on two pools of one store, before either writes its files.
    let here = 0;
    let free = (): void => undefined;
    const both = new Promise<void>((resolve) => (free = resolve));
    const { meta: other, close } = await store.again();
    try {
      const server = (meta: MetaHandle['meta']): RenderDeps => ({
        ...pipeline,
        meta,
        storage: {
          ...h.storage,
          write: async (...given: Parameters<RenderDeps['storage']['write']>) => {
            here += 1;
            if (here > 1) free();
            // The other one waits for the number, and never gets here while this one writes.
            await Promise.race([both, new Promise((resolve) => setTimeout(resolve, 700))]);
            return await h.storage.write(...given);
          },
        } as RenderDeps['storage'],
      });
      const outcomes = await Promise.all(notes.map(async (id, at) => await renderDocument(server(at === 0 ? h.meta : other), { profileId: note!.id, pk: { id }, reuse: true })));
      expect(outcomes.map((outcome) => outcome.status).sort()).toEqual(['failed', 'rendered']);
      expect(outcomes.find((outcome) => outcome.status === 'failed')).toMatchObject({ error: `Another record’s document has the number ${number} already.` });
      expect((await Promise.all(notes.map(async (id) => await originals(note!, id)))).flat()).toHaveLength(1);
      // Nothing is held any more.
      expect(await h.meta.db.selectFrom('adminium_original_numbers').selectAll().execute()).toEqual([]);
    } finally {
      await close();
    }
  });

  it.skipIf(!reachable)('one that is still being written, under a hold its row gave back and took up again, is not a second one of a number that went to another row', async () => {
    const [one, two] = [await bill(), await bill()];
    await original(invoice!, one);
    await original(invoice!, two);
    const number = `CN-AGAIN-${String(one)}`;
    const [mine, theirs] = [await credit(one, '5', { number }), await credit(two, '5', { number })];
    const gate = () => {
      let open = (): void => undefined;
      const done = new Promise<void>((resolve) => (open = resolve));
      return { open, done };
    };
    const [firstIn, firstOut, secondIn, secondOut] = [gate(), gate(), gate(), gate()];
    const writing = (write: RenderDeps['storage']['write']): RenderDeps => ({ ...pipeline, storage: { ...h.storage, write } as RenderDeps['storage'] });
    const draw = async (server: RenderDeps, id: number) => await renderDocument(server, { profileId: note!.id, pk: { id }, reuse: true });
    // The first one of the row cannot keep its file, and gives the hold back that the second one still writes under.
    const first = draw(
      writing(async () => {
        firstIn.open();
        await firstOut.done;
        throw new Error('no storage');
      }),
      mine,
    );
    await firstIn.done;
    let waits = true;
    const second = draw(
      writing(async (...given) => {
        if (waits) {
          waits = false;
          secondIn.open();
          await secondOut.done;
        }
        return await h.storage.write(...given);
      }),
      mine,
    );
    await secondIn.done;
    firstOut.open();
    expect(await first).toMatchObject({ status: 'failed' });
    // The number goes to the other row; a third one of the first row takes the hold up again, and the second ends while that asks whose the number is.
    expect(await draw(pipeline, theirs)).toMatchObject({ status: 'rendered' });
    let ended: Awaited<typeof second> | undefined;
    const third = await draw(
      {
        ...pipeline,
        readSource: async (input) => {
          if (input.profile.table === note!.table && Number(input.pk['id']) === theirs && ended === undefined) {
            secondOut.open();
            ended = await second;
          }
          return await pipeline.readSource(input);
        },
      },
      mine,
    );
    expect(ended, 'the second one ended while the third one asked').toMatchObject({ status: 'failed' });
    expect(third).toMatchObject({ status: 'failed', error: `Another record’s document has the number ${number} already.` });
    expect([await originals(note!, mine), await originals(note!, theirs)]).toMatchObject([[], [{ number }]]);
    expect(await h.meta.db.selectFrom('adminium_original_numbers').selectAll().execute()).toEqual([]);
  });

  it.skipIf(!reachable)('gives its number back when it could not be made, and takes one over that a stopped server left', async () => {
    const id = await bill();
    await original(invoice!, id);
    const first = await credit(id, '20');
    const broken: RenderDeps = { ...pipeline, storage: { ...h.storage, write: async () => Promise.reject(new Error('no storage')) } as RenderDeps['storage'] };
    expect(await renderDocument(broken, { profileId: note!.id, pk: { id: first }, reuse: true })).toMatchObject({ status: 'failed' });
    const numbers = originalNumbersRepo(h.meta);
    expect(await h.meta.db.selectFrom('adminium_original_numbers').selectAll().execute()).toEqual([]);
    const [mine, theirs] = [{ key: 'k'.repeat(64), holder: 'row_1' }, { key: 'k'.repeat(64), holder: 'row_2' }];
    const own = (await numbers.hold(mine, 1000, 0))!;
    expect([await numbers.hold(mine, 1000, 0), await numbers.hold(theirs, 1100, 1000)]).toEqual([own, null]);
    const over = (await numbers.hold(theirs, 9000, 1001))!;
    // It is the other's by now: neither given back nor written under by the first.
    await numbers.release(own);
    const [document] = await originals(invoice!, id);
    await expect(documentsRepo(h.meta).markOriginal(document!.id, { number: 'X', fileId: null, htmlFileId: null, format: 'pdf', subject: {}, original: { key: 'x', format: 'pdf', profile: null }, hold: own })).rejects.toThrow('taken over');
    await numbers.release(over);
    expect(await h.meta.db.selectFrom('adminium_original_numbers').selectAll().execute()).toEqual([]);
    expect((await original(note!, first)).number).toBe(`CN-${String(first)}`);
  });

  it.skipIf(!reachable)('stands beside the cancellation of the rest, and never shares a number with it', async () => {
    const id = await bill();
    const part = await original(note!, await credit(id, '20'));
    await save('invoices', id, { status: 'void' });
    const whole = await original(cancellation!, id);
    expect(whole.id).not.toBe(part.id);
    expect(addOn.state.inputs.findLast((one: Input) => one.kind === 'credit-note' && one.original !== undefined)!.original!.others).toHaveLength(1);
    // The cancellation took a number of the table's own series; a note that says the same one is held.
    const clash = await credit(id, '5', { number: whole.number });
    await work();
    expect(await originals(note!, clash)).toEqual([]);
    expect(await ask(note!, clash)).toMatchObject({ status: 'failed', error: `Another record’s document has the number ${whole.number!} already.` });
  });

  it.skipIf(!reachable)('has none where its add-on makes none of a part, and what is owed since is dropped', async () => {
    const id = await bill();
    addOn.state.credits = false;
    const first = await credit(id, '20');
    expect(await owed(note!, first)).toEqual([]);
    expect(await ask(note!, first)).toMatchObject({ status: 'rendered', document: { original: null } });
    addOn.state.credits = true;
    const second = await credit(id, '10');
    expect(await owed(note!, second)).toHaveLength(1);
    addOn.state.credits = false;
    expect(await ask(note!, second)).toMatchObject({ status: 'rendered', document: { original: null } });
    expect(await owed(note!, second)).toEqual([]);
  });
});

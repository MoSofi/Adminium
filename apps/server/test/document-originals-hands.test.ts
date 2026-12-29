// SPDX-License-Identifier: MIT
/**
 * WHOSE AN ORIGINAL IS, on every engine: whose its row was when it was issued.
 *
 * The app names the one column that says it: a client, or an address, on the
 * row or on the one above it. Whom it held at that moment opens the original,
 * whatever an update changes about how customers find their rows, as long as it
 * holds them still; nobody else does, whatever else the row says of them, and
 * they are drawn nothing in its place: one number never names two people.
 */
import { ISSUED_TO_FLOOR } from '@adminium/manifest';
import { auditRepo, documentProfilesRepo, documentsRepo, manifestsRepo, originalDuesRepo, rolesRepo, settingsRepo, usersRepo, type DocumentProfile, type DocumentRow, type EnqueueJobInput } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { encryptSecret } from '../src/config/secrets.js';
import { insertRows, uncheckedForUndo, updateRows } from '../src/crud/write-service.js';
import { createDocumentPipeline } from '../src/documents/compose.js';
import { createDuesWatch, makeDue, type DuesDeps } from '../src/documents/dues.js';
import { ORIGINAL_NOTICE_KIND } from '../src/documents/originals.js';
import { renderDocument, type RenderDeps } from '../src/documents/render.js';
import { emailSecretKey } from '../src/email/config.js';
import { createOutboxProducers } from '../src/outbox/producers.js';
import { createOutboxSender, type OutboxSender } from '../src/outbox/sender.js';
import { createConsentService } from '../src/consent/index.js';
import { findPerson } from '../src/privacy/sources.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { addOnManifest } from './app-add-ons.helpers.js';
import { installStudio, NOON, type StudioHarness } from './app-documents.helpers.js';
import { booksShape, drawingAddOn, originalsManifest, SAMPLE } from './document-originals.helpers.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS, writerFor } from './invoicing-install.helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).ISSUED_TO_FLOOR }));

type Values = Record<string, unknown>;
type Served = Awaited<ReturnType<StudioHarness['serve']>>;

const OWN = 'studio_invoices_claimed';
const [ANN, BEN, CAT] = [1, 2, 3];
const SHOWN = [true, 200, 200];
const HIDDEN = [false, 404, 404];

/** The studio whose clients see what was sent to them, or open it by its own link. `guests`: whoever ordered is on the invoice alone. */
function manifest(guests: boolean, parent = false, issuedTo?: Values, foundBy = 'client_id'): Values {
  const made = originalsManifest();
  const invoices = (made['requiredSchema'] as { tables: ({ ref: string; columns: Values[] } & Values)[] }).tables.find((table) => table.ref === 'invoices')!;
  invoices.columns = invoices.columns.map((column) => (column['ref'] === 'client_id' ? { ...column, nullable: true } : column));
  invoices.columns.push(
    { ref: 'link_token', type: 'text', maxLength: 16, nullable: true, rules: { code: { length: 16 } } },
    { ref: 'link_email', type: 'text', maxLength: 254, nullable: true, semantic: 'email' },
    { ref: 'contact_id', type: 'fk', references: 'clients', nullable: true },
    { ref: 'shown_on', type: 'date', nullable: true },
    { ref: 'bill_to', type: 'text', maxLength: 120, nullable: true },
    { ref: 'gift_email', type: 'text', maxLength: 254, nullable: true, semantic: 'email' },
  );
  // Kept by law, so the rows that point at a client are read as theirs in their personal data.
  invoices['keep'] = { law: 'tax' };
  made['compatibility'] = { minAdminiumVersion: ISSUED_TO_FLOOR };
  made['people'] = [{ table: 'clients', kind: 'people', email: 'email', name: 'name' }];
  Object.assign(made['outbox'] as Values, { classes: { 'invoice-sent': 'service', note: 'service', 'invoice-maybe': 'service' } });
  made['publicKeys'] = { link: {} };
  const entries = made['publicAccess'] as Values[];
  entries[1] = { ...entries[1], filters: [{ column: 'status', op: 'in', value: ['sent', 'void'] }], documents: ['invoice', 'credit-note'], claimedBy: { table: 'clients', column: foundBy } };
  entries.push({ table: 'invoices', key: 'link', methods: ['GET'], claim: { by: 'token', column: 'link_token', own: true, address: 'link_email' }, select: ['id', 'number', 'status'], documents: ['invoice'] });
  // Whoever ordered is named on the invoice itself, and the app says where.
  if (guests) (made['people'] as Values[])[0]!['copies'] = [{ table: 'invoices', column: 'bill_to', holds: 'name', via: 'client_id' }];
  if (guests) (made['documents'] as { kind: string; mapping: Values }[]).find((one) => one.kind === 'invoice')!.mapping['clientName'] = { column: 'bill_to' };
  // An account proves its address by a code sent there.
  if (guests) entries[0] = { ...entries[0], claim: { match: ['email'], verify: 'email-code', email: 'email' }, writable: [] };
  if (parent) {
    // The invoice names nobody: whose it is stands on the request it belongs to.
    const requests = (made['requiredSchema'] as { tables: ({ ref: string; columns: Values[] } & Values)[] }).tables.find((table) => table.ref === 'requests')!;
    requests.columns = requests.columns.map((column) => (column['ref'] === 'client_id' ? { ...column, nullable: true } : column));
    requests.columns.push({ ref: 'link_token', type: 'text', maxLength: 16, nullable: true, rules: { code: { length: 16 } } }, { ref: 'link_email', type: 'text', maxLength: 254, nullable: true, semantic: 'email' });
    invoices.columns = invoices.columns.filter((column) => column['ref'] !== 'link_token' && column['ref'] !== 'link_email');
    invoices.columns.push({ ref: 'request_id', type: 'fk', references: 'requests', nullable: true });
    const { claimedBy: _, ...claimed } = entries[1]!;
    entries[1] = { ...claimed, visibleWith: { table: 'requests', via: 'request_id' } };
    entries.pop();
    entries.push({ table: 'requests', key: 'link', methods: ['GET'], claim: { by: 'token', column: 'link_token', own: true, address: 'link_email' }, select: ['id', 'note'] });
    entries.push({ table: 'invoices', key: 'link', methods: ['GET'], level: 'verified', visibleWith: { table: 'requests', via: 'request_id' }, select: ['id', 'number', 'status'], documents: ['invoice'] });
  }
  Object.assign((made['documents'] as Values[]).find((one) => one['kind'] === 'invoice')!, { issuedTo: issuedTo ?? (!guests ? { column: 'client_id' } : parent ? { via: 'request_id', column: 'link_email' } : { column: 'link_email' }) });
  return made;
}

async function studio(dialect: (typeof LEGS)[number][0], guests: boolean, parent = false, issuedTo?: Values, foundBy?: string, change?: (made: Values) => void) {
  const store: MetaHandle = await META_ENGINES.find((one) => one.name === dialect)!.make();
  const addOn = drawingAddOn();
  const made = manifest(guests, parent, issuedTo, foundBy);
  change?.(made);
  const h = await installStudio(dialect, made, async (meta) => {
    await manifestsRepo(meta, { encrypt: (v) => v, decrypt: (v) => v }).install({ manifestKey: 'invoices', version: '1.0.0', kind: 'add-on', source: 'file', document: addOnManifest('invoices', { compatibility: { minAdminiumVersion: '0.4.22', requires: [] }, addOn: { attaches: [{ app: 'studio' }], slots: [], shapes: [booksShape()] } }) });
  }, undefined, store.meta, { 'seeds/studio.sample.json': JSON.stringify(SAMPLE) });
  let clock = NOON;
  const pipeline: RenderDeps = { ...createDocumentPipeline({ meta: h.meta, manager: h.manager, storage: h.storage, runtime: () => addOn.now }), now: () => (clock += 10) };
  Object.assign(h.pipeline, pipeline);
  let queued: EnqueueJobInput[] = [];
  const deps: DuesDeps = { meta: h.meta, manager: h.manager, pipeline, enqueue: (job) => Promise.resolve(void queued.push(job)), now: () => clock };
  h.manager.watchCommits(createDuesWatch(deps));
  const writer = await writerFor(h);
  const profiles = await documentProfilesRepo(h.meta).listOwnedBy(h.connectionId, 'studio');
  const boss = await usersRepo(h.meta).create({ email: 'boss@north-studio.dev', name: 'Boss' });
  await rolesRepo(h.meta).assignToUser(boss.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
  const [invoice, cancellation] = ['invoice', 'credit-note'].map((kind) => profiles.find((one) => one.kind === kind)!) as [DocumentProfile, DocumentProfile];
  await h.sql(`insert into ${h.real('clients')} (id, email, name, company) values (1, 'ann@north-studio.dev', 'Ann', 'Ann Ltd'), (2, 'ben@north-studio.dev', 'Ben', 'Ben Co'), (3, 'cat@north-studio.dev', 'Cat', 'Cat & Co')`);
  let next = 100;
  const table = writer.targetOf('invoices').table;
  const db = async () => (await h.manager.data(h.connectionId)).db;

  /** Written as an import writes it, and told of. */
  const put = async (values: Values = {}): Promise<number> => {
    const id = (next += 1);
    const draft = values['status'] === 'draft';
    await insertRows(await db(), dialect, table, uncheckedForUndo([{ id, client_id: ANN, number: draft ? null : `INV-${String(id)}`, status: 'sent', issued_on: draft ? null : '2026-09-10', total: '100', currency: 'EUR', ...values }]));
    return id;
  };
  const save = async (id: number, values: Values): Promise<void> => {
    await updateRows(await db(), dialect, table, uncheckedForUndo([values])[0]!, { id });
  };
  /** The queue's work: the originals of what was issued. */
  const work = async (): Promise<void> => {
    const jobs = queued;
    queued = [];
    for (const job of jobs) for (const id of (job.payload as { ids: string[] }).ids) await makeDue(deps, id, 'job_1');
  };
  const originalOf = async (id: number, kind = 'invoice'): Promise<DocumentRow> => {
    await work();
    const found = (await documentsRepo(h.meta).originalsOf(h.connectionId, { table: invoice.table, pk: { id } })).find((one) => one.kind === kind);
    if (found === undefined) throw new Error(`no ${kind} was made: ${JSON.stringify(await originalDuesRepo(h.meta).ofRow(h.connectionId, { table: invoice.table, pk: { id } }))}`);
    return found;
  };
  /** The office asks. */
  const drawn = async (id: number, profile = invoice): Promise<DocumentRow> => {
    const outcome = await renderDocument(pipeline, { profileId: profile.id, pk: { id }, actorKind: 'user', reuse: true });
    if (outcome.status !== 'rendered') throw new Error(`not drawn: ${JSON.stringify(outcome)}`);
    return outcome.document;
  };
  let visitors = 0;
  const ip = () => `198.51.100.${String((visitors += 1))}`;
  /** What somebody finds of one document: in the list of its row, by its id, its file. */
  const finds = async (door: Served, session: string, document: { id: string }, id: number, ref = OWN) => {
    const list = await door.call('GET', `/documents?ref=${ref}&id=${String(id)}`, { session, ip: ip() });
    expect(list.statusCode, list.body).toBe(200);
    const one = await door.call('GET', `/documents/${document.id}`, { session, ip: ip() });
    const file = await door.call('GET', `/documents/${document.id}/content`, { session, ip: ip() });
    return [(list.json() as { data: { id: string }[] }).data.some((found) => found.id === document.id), one.statusCode, file.statusCode];
  };
  const ask = async (door: Served, session: string, id: number, ref = OWN, more: Values = {}) => {
    const res = await door.call('POST', '/documents/render', { session, ip: ip(), payload: { ref, id, kind: 'invoice', ...more } });
    return { status: res.statusCode, document: (res.json() as { data: { id: string; number: string; copy: boolean; original: unknown } }).data };
  };
  /** Whoever is signed in has typed the code sent to their address. */
  const prove = async (): Promise<void> => void (await h.meta.db.updateTable('adminium_public_sessions').set({ level: 'verified' }).execute());
  return { h, store, pipeline, prove, writer, invoice, cancellation, put, save, work, originalOf, drawn, finds, ask, ip, addOn };
}

describe.each(LEGS)('whose an original is, on %s', (dialect, reachable) => {
  let s: Awaited<ReturnType<typeof studio>>;
  let door: Served;
  let sender: OutboxSender;
  const session: Record<string, string> = {};
  const finds = async (who: string, document: { id: string }, id: number) => await s.finds(door, session[who]!, document, id);

  const claimAll = async () => {
    for (const who of ['ann', 'ben', 'cat']) session[who] = await door.claim(`${who}@north-studio.dev`, s.ip());
  };
  /** The key's scope, as an update of the app writes it anew. */
  const updated = async (change: (invoices: Values) => void, run: () => Promise<void>): Promise<void> => {
    const rows = await s.h.meta.db.selectFrom('adminium_public_scopes').selectAll().execute();
    const textOf = (value: unknown): string => (typeof value === 'string' ? value : JSON.stringify(value));
    const mine = rows.find((row) => textOf(row.document).includes(`"${OWN}"`))!;
    const before = textOf(mine.document);
    const document = JSON.parse(before) as { resources: Values[] };
    change(document.resources.find((one) => one['ref'] === OWN)!);
    const keep = async (text: string) => await s.h.meta.db.updateTable('adminium_public_scopes').set({ document: text as never }).where('id', '=', mine.id).execute();
    await keep(JSON.stringify(document));
    const was = door;
    door = await s.h.serve();
    try {
      await claimAll();
      await run();
    } finally {
      await keep(before);
      await door.close();
      door = was;
      await claimAll();
    }
  };

  beforeAll(async () => {
    if (!reachable) return;
    s = await studio(dialect, false);
    await settingsRepo(s.h.meta).set('email.smtp', { host: 'localhost', port: 587, user: 'postmaster', passEncrypted: encryptSecret('hunter2', emailSecretKey(TEST_SECRET)), from: 'Studio <no-reply@north-studio.dev>', secure: false } as never);
    const views = createPublicViews(s.h.meta);
    const producers = createOutboxProducers({ meta: s.h.meta, manager: s.h.manager, viewFor: views.viewFor, writes: s.writer.writes });
    sender = createOutboxSender({ meta: s.h.meta, manager: s.h.manager, viewFor: views.viewFor, writes: s.writer.writes, live: () => producers.live(), secret: TEST_SECRET, documents: () => s.pipeline });
    door = await s.h.serve();
    await claimAll();
  }, 180_000);

  afterAll(async () => {
    if (!reachable) return;
    await door.close();
    await s.h.close();
    await s.store.destroy();
  });

  it.skipIf(!reachable)('drafted for one client and sent to another: theirs it was sent to', async () => {
    const id = await s.put({ status: 'draft' });
    const draft = await s.drawn(id);
    expect(draft.original).toBeNull();
    await s.save(id, { client_id: BEN, status: 'sent', number: `INV-${String(id)}`, issued_on: '2026-09-10' });
    const made = await s.originalOf(id);
    expect(await finds('ben', made, id)).toEqual(SHOWN);
    expect(await finds('ann', made, id)).toEqual(HIDDEN);
    expect(await finds('ben', draft, id)).toEqual(HIDDEN);
    expect(await s.ask(door, session['ben']!, id)).toMatchObject({ status: 200, document: { id: made.id } });
    expect((await s.ask(door, session['ann']!, id)).status).toBe(404);
    // Whose it is, is kept as no more than a hash.
    expect(made.claim?.holders?.issued).toBeDefined();
  });

  it.skipIf(!reachable)('stays theirs once it is paid, given back, renamed, and copied by the office', async () => {
    const id = await s.put();
    const made = await s.originalOf(id);
    const no = dialect === 'postgres' ? 'false' : '0';
    await s.h.sql(`insert into ${s.h.real('payments')} (id, invoice_id, client_id, amount, voided, paid_on) values (${String(id)}, ${String(id)}, 1, '100', ${no}, '2026-09-20')`);
    await s.h.sql(`insert into ${s.h.real('payments')} (id, invoice_id, client_id, amount, voided, paid_on) values (${String(id + 5000)}, ${String(id)}, 1, '-40', ${no}, '2026-09-21')`);
    await s.save(id, { total: '60' });
    await s.h.sql(`update ${s.h.real('clients')} set company = 'Ann & Daughters' where id = 1`);
    const copied = await renderDocument(s.pipeline, { profileId: s.invoice.id, pk: { id }, actorKind: 'user', copy: true });
    expect(copied).toMatchObject({ status: 'rendered', document: { copy: true } });
    expect(await finds('ann', made, id)).toEqual(SHOWN);
    // A later copy never stands in the original's place.
    expect(await finds('ann', (copied as { document: DocumentRow }).document, id)).toEqual([false, 200, 200]);
    expect(await s.ask(door, session['ann']!, id)).toMatchObject({ status: 200, document: { id: made.id } });
    await s.h.sql(`update ${s.h.real('clients')} set company = 'Ann Ltd' where id = 1`);
  });

  it.skipIf(!reachable)('is not theirs whom the row went to afterwards, nor is anything drawn for them; the first client has it again when the row comes back', async () => {
    const id = await s.put();
    const made = await s.originalOf(id);
    await s.save(id, { client_id: BEN });
    expect(await finds('ben', made, id)).toEqual(HIDDEN);
    expect(await finds('ann', made, id)).toEqual(HIDDEN);
    const papers = async () => (await s.h.meta.db.selectFrom('adminium_documents').select('id').where('entityId', '=', `id=${String(id)}`).execute()).length;
    for (const more of [{}, { copy: true }]) expect((await s.ask(door, session['ben']!, id, OWN, more)).status).toBe(404);
    expect(await papers()).toBe(1);
    // The owner reads of it, once.
    const told = await s.h.meta.db.selectFrom('adminium_notifications').select(['title', 'body']).where('kind', '=', ORIGINAL_NOTICE_KIND).execute();
    expect(told.filter((one) => one.title === `${made.number!} was issued to somebody else, or to another address`)).toHaveLength(1);
    // The office has the original all the same. A copy it draws names whom the original names, and is theirs.
    expect((await s.drawn(id)).id).toBe(made.id);
    const copied = (await renderDocument(s.pipeline, { profileId: s.invoice.id, pk: { id }, actorKind: 'user', copy: true })) as { document: DocumentRow };
    expect(copied.document.copy).toBe(true);
    expect(JSON.stringify(copied.document.subject)).toContain('Ann Ltd');
    expect(JSON.stringify(copied.document.subject)).not.toContain('Ben Co');
    expect(await finds('ben', copied.document, id)).toEqual(HIDDEN);
    await s.save(id, { client_id: ANN });
    expect(await finds('ann', made, id)).toEqual(SHOWN);
    expect(await finds('ann', copied.document, id)).toEqual([false, 200, 200]);
    expect(await s.ask(door, session['ann']!, id, OWN, { copy: true })).toMatchObject({ status: 201, document: { copy: true, number: made.number } });
  });

  it.skipIf(!reachable)('is theirs it was issued to also when it is made only after the row went on', async () => {
    const id = await s.put();
    await s.save(id, { client_id: BEN });
    expect((await s.ask(door, session['ben']!, id)).status).toBe(404);
    const made = await s.originalOf(id);
    expect(JSON.stringify(made.subject)).toContain('Ann Ltd');
    expect(await finds('ben', made, id)).toEqual(HIDDEN);
    await s.save(id, { client_id: ANN });
    expect(await finds('ann', made, id)).toEqual(SHOWN);
  });

  it.skipIf(!reachable)('issued to one, given to another and voided there: the cancellation names the first, and is theirs', async () => {
    const id = await s.put();
    const made = await s.originalOf(id);
    await s.save(id, { client_id: BEN });
    await s.save(id, { status: 'void' });
    const ask = async (who: string) => (await s.ask(door, session[who]!, id, OWN, { kind: 'credit-note' })).status;
    expect(await ask('ben')).toBe(404);
    const cancelled = await s.originalOf(id, 'credit-note');
    expect(JSON.stringify(cancelled.subject)).toContain('Ann Ltd');
    expect(JSON.stringify(cancelled.subject)).not.toContain('Ben Co');
    for (const one of [made, cancelled]) expect(await finds('ben', one, id)).toEqual(HIDDEN);
    expect((await s.drawn(id, s.cancellation)).id).toBe(cancelled.id);
    // A mail takes it to whom it is for once the row names them again.
    const may = async (client: number) => await s.pipeline.holders!.mayBeSentTo(s.cancellation, cancelled, { table: s.writer.targetOf('clients').table.id, value: client }, `${client === ANN ? 'ann' : 'ben'}@north-studio.dev`);
    expect([await may(ANN), await may(BEN)]).toEqual([false, false]);
    await s.save(id, { client_id: ANN });
    expect([await may(ANN), await may(BEN)]).toEqual([true, false]);
    for (const one of [made, cancelled]) expect(await finds('ann', one, id)).toEqual(SHOWN);
  });

  it.skipIf(!reachable)('names nobody else before what it cancels is made: it is held until the row is back', async () => {
    s.addOn.state.needsAddress = true;
    try {
      const id = await s.put();
      await s.work();
      await s.save(id, { client_id: BEN });
      await s.save(id, { status: 'void' });
      await s.work();
      const dues = async () => await originalDuesRepo(s.h.meta).ofRow(s.h.connectionId, { table: s.invoice.table, pk: { id } });
      expect((await dues()).map((one) => [one.kind, one.state])).toEqual([['invoice', 'held'], ['credit-note', 'held']]);
      expect((await dues())[1]!.error).toContain('was issued to somebody else');
      await s.save(id, { client_id: ANN });
      expect(JSON.stringify((await s.drawn(id, s.cancellation)).subject)).toContain('Ann Ltd');
    } finally {
      s.addOn.state.needsAddress = false;
    }
  });

  it.skipIf(!reachable)('a voided invoice and its cancellation are both theirs, and nobody else’s', async () => {
    const id = await s.put({ status: 'draft' });
    await s.save(id, { client_id: BEN, status: 'sent', number: `INV-${String(id)}`, issued_on: '2026-09-10' });
    const made = await s.originalOf(id);
    await s.save(id, { status: 'void' });
    const cancelled = await s.originalOf(id, 'credit-note');
    for (const one of [made, cancelled]) {
      expect(await finds('ben', one, id)).toEqual(SHOWN);
      expect(await finds('ann', one, id)).toEqual(HIDDEN);
    }
    // Voided before anybody made the invoice: both all the same.
    const late = await s.put();
    await s.save(late, { status: 'void' });
    for (const kind of ['invoice', 'credit-note']) {
      const one = await s.originalOf(late, kind);
      expect(await finds('ann', one, late)).toEqual(SHOWN);
      expect(await finds('ben', one, late)).toEqual(HIDDEN);
    }
  });

  it.skipIf(!reachable)('an update that changes what the entry shows locks nobody out, and lets nobody in', async () => {
    const [id, voided, moved] = [await s.put(), await s.put(), await s.put()];
    const [made, first, other] = [await s.originalOf(id), await s.originalOf(voided), await s.originalOf(moved)];
    await s.save(voided, { status: 'void' });
    const cancelled = await s.originalOf(voided, 'credit-note');
    await s.save(moved, { client_id: BEN });
    await updated((invoices) => (invoices['where'] = [{ column: 'number', op: 'not_null' }]), async () => {
      expect(await finds('ann', made, id)).toEqual(SHOWN);
      expect(await finds('ben', made, id)).toEqual(HIDDEN);
      for (const one of [first, cancelled]) expect(await finds('ann', one, voided)).toEqual(SHOWN);
      expect(await finds('ben', other, moved)).toEqual(HIDDEN);
      expect((await s.ask(door, session['ann']!, id)).document.id).toBe(made.id);
    });
  });

  it.skipIf(!reachable)('theirs also where the entry showed them the row only after it was issued', async () => {
    await updated((invoices) => (invoices['where'] = [{ column: 'shown_on', op: 'not_null' }]), async () => {
      const id = await s.put();
      const made = await s.originalOf(id);
      expect(await finds('ann', made, id)).toEqual(HIDDEN);
      await s.save(id, { shown_on: '2026-09-12' });
      expect(await finds('ann', made, id)).toEqual(SHOWN);
      await s.save(id, { client_id: BEN });
      expect(await finds('ben', made, id)).toEqual(HIDDEN);
    });
  });

  it.skipIf(!reachable)('an update that finds the client by another column: theirs it was issued to, by whichever column they come, while it names them', async () => {
    const [id, given, contact, moved] = [await s.put({ contact_id: ANN }), await s.put(), await s.put({ contact_id: ANN }), await s.put({ contact_id: ANN })];
    const made = [await s.originalOf(id), await s.originalOf(given), await s.originalOf(contact), await s.originalOf(moved)] as const;
    const other = await s.put();
    const another = await s.originalOf(other);
    await s.save(given, { contact_id: ANN });
    await s.save(other, { contact_id: CAT });
    await s.save(contact, { contact_id: CAT });
    await s.save(moved, { client_id: BEN });
    await updated((invoices) => (invoices['claim'] = { ...(invoices['claim'] as object), column: 'contact_id' }), async () => {
      expect(await finds('ann', made[0], id)).toEqual(SHOWN);
      // Named there only since, but she is the client it was issued to; somebody else named there is not.
      expect(await finds('ann', made[1], given)).toEqual(SHOWN);
      expect(await finds('cat', another, other)).toEqual(HIDDEN);
      expect(await finds('cat', made[2], contact)).toEqual(HIDDEN);
      // It has another client by now: she finds the row by the other column, and the original stays with the office.
      expect(await finds('ann', made[3], moved)).toEqual(HIDDEN);
    });
  });

  it.skipIf(!reachable)('is in the personal data of whose it is, also while it is still to be made', async () => {
    const deps = { meta: s.h.meta, manager: s.h.manager, consent: createConsentService({ meta: s.h.meta, secret: TEST_SECRET }), secret: TEST_SECRET } as never;
    const papers = async (who: string) => (await findPerson(deps, `${who}@north-studio.dev`)).sources.find((one) => one.id === 'documents')?.keys ?? [];
    const id = await s.put();
    await s.save(id, { client_id: BEN });
    const [due] = await originalDuesRepo(s.h.meta).ofRow(s.h.connectionId, { table: s.invoice.table, pk: { id } });
    expect([(await papers('ann')).includes(due!.id), (await papers('ben')).includes(due!.id)]).toEqual([true, false]);
    const made = await s.originalOf(id);
    expect([(await papers('ann')).includes(made.id), (await papers('ben')).includes(made.id)]).toEqual([true, false]);
    const his = await s.drawn(id);
    expect(his.id).toBe(made.id);
  });

  it.skipIf(!reachable)('goes with the mail of whose it is; to somebody the row went to no mail goes, and the office reads why', async () => {
    const id = await s.put();
    const made = await s.originalOf(id);
    const jobs = async () => await s.h.meta.db.selectFrom('adminium_jobs').select(['id', 'payload']).where('kind', '=', 'email.send').execute();
    /** The mail this message became, and what its row says. */
    const mailed = async (client: number): Promise<{ mail: string | null; status: unknown; error: unknown }> => {
      const before = new Set((await jobs()).map((job) => job.id));
      await s.h.sql(`insert into ${s.h.real('messages')} (kind, status, client_id, invoice_id) values ('invoice-sent', 'queued', ${String(client)}, ${String(id)})`);
      await sender.sendApp('studio', Date.parse('2026-10-02T12:00:00Z'));
      const [row] = await s.h.rows(`select status, error from ${s.h.real('messages')} where invoice_id = ${String(id)} order by id desc`);
      const sent = (await jobs()).filter((job) => !before.has(job.id));
      return { mail: sent.length === 0 ? null : JSON.stringify(sent[0]!.payload), status: row!['status'], error: row!['error'] };
    };
    const hers = await mailed(ANN);
    expect(hers).toMatchObject({ status: 'sent', error: null });
    expect(hers.mail).toContain(made.fileId!);
    await s.save(id, { client_id: BEN });
    const his = await mailed(BEN);
    expect(his).toMatchObject({ mail: null, status: 'failed' });
    expect(his.error).toContain('was issued to somebody else');
    expect(await s.h.meta.db.selectFrom('adminium_documents').select('id').where('entityId', '=', `id=${String(id)}`).execute()).toHaveLength(1);
  });

  it.skipIf(!reachable)('goes to an address nobody is known by only where it is that of the client named', async () => {
    const [id, contact] = [await s.put(), await s.put({ contact_id: BEN })];
    const [made, other] = [await s.originalOf(id), await s.originalOf(contact)];
    const may = async (document: DocumentRow, to: string) => await s.pipeline.holders!.mayBeSentTo(s.invoice, document, null, to);
    expect([await may(made, 'Ann@North-Studio.dev'), await may(made, 'office@ann.test')]).toEqual([true, false]);
    await s.save(id, { client_id: BEN });
    for (const to of ['ann@north-studio.dev', 'ben@north-studio.dev']) expect(await may(made, to)).toBe(false);
    // Who else is linked to the row is not whom it was issued to.
    expect([await may(other, 'ann@north-studio.dev'), await may(other, 'ben@north-studio.dev')]).toEqual([true, false]);
    expect(await s.pipeline.holders!.mayBeSentTo(s.invoice, other, { table: s.writer.targetOf('clients').table.id, value: BEN }, 'ben@north-studio.dev')).toBe(false);
  });

  it.skipIf(!reachable)('a link opens it where it goes to the client named, and not where it goes to anybody else', async () => {
    const link = await s.h.serve('link');
    try {
      const opens = async (token: string, document: { id: string }) => {
        const res = await link.call('POST', '/claim/token', { payload: { token }, ip: s.ip() });
        expect(res.statusCode, res.body).toBe(200);
        return (await link.call('GET', `/documents/${document.id}/content`, { session: (res.json() as { data: { session: string } }).data.session, ip: s.ip() })).statusCode;
      };
      for (const [token, address, status] of [['AAAABBBBCCCCDDF1', 'ann@north-studio.dev', 200], ['AAAABBBBCCCCDDF2', 'ben@north-studio.dev', 404], ['AAAABBBBCCCCDDF3', null, 404]] as const) {
        const id = await s.put({ link_token: token, link_email: address });
        const made = await s.originalOf(id);
        expect(await opens(token, made), token).toBe(status);
        await s.save(id, { client_id: BEN });
        expect(await opens(token, made), token).toBe(404);
      }
    } finally {
      await link.close();
    }
  });

  it.skipIf(!reachable)('the office is told when the link of whose it is opens nothing, though the row names them still', async () => {
    const link = await s.h.serve('link');
    try {
      for (const [token, address, told] of [['AAAABBBBCCCCDDE1', 'ann@north-studio.dev', 0], ['AAAABBBBCCCCDDE2', null, 1], ['AAAABBBBCCCCDDE3', 'accounts@ann.test', 1]] as const) {
        const id = await s.put({ link_token: token, link_email: address });
        const made = await s.originalOf(id);
        const claimed = await link.call('POST', '/claim/token', { payload: { token }, ip: s.ip() });
        const as = (claimed.json() as { data: { session: string } }).data.session;
        const { refs } = ((await link.call('GET', '/config', { session: as, ip: s.ip() })).json() as { data: { refs: Values } }).data;
        const ref = Object.keys(refs).find((name) => name.startsWith('studio_invoices'))!;
        for (const _ of [1, 2]) expect((await s.ask(link, as, id, ref)).status, token).toBe(told === 0 ? 200 : 404);
        const notices = await s.h.meta.db.selectFrom('adminium_notifications').select('title').where('kind', '=', ORIGINAL_NOTICE_KIND).execute();
        expect(notices.filter((one) => one.title.startsWith(`${made.number!} `)), token).toHaveLength(told);
        // Her account opens it all the same.
        expect(await finds('ann', made, id)).toEqual(SHOWN);
      }
    } finally {
      await link.close();
    }
  });

  it.skipIf(!reachable)('stays with the office where the app names no column', async () => {
    // The same app without its word: its two entries find an invoice's customer by two ways, which says nothing.
    const app = s.h.meta.db.selectFrom('adminium_manifests').selectAll().where('manifestKey', '=', 'studio');
    const { manifest: before } = (await app.executeTakeFirstOrThrow()) as unknown as { manifest: unknown };
    const keep = async (document: unknown) => await s.h.meta.db.updateTable('adminium_manifests').set({ manifest: document } as never).where('manifestKey', '=', 'studio').execute();
    const text = typeof before === 'string' ? before : JSON.stringify(before);
    const silent = JSON.parse(text) as { documents: Values[] };
    for (const one of silent.documents) delete one['issuedTo'];
    await keep(JSON.stringify(silent));
    try {
      const unsaid = await s.put();
      const second = await s.originalOf(unsaid);
      expect(second.claim?.holders?.issued).toEqual({});
      expect(await finds('ann', second, unsaid)).toEqual(HIDDEN);
      expect((await s.ask(door, session['ann']!, unsaid)).status).toBe(404);
      expect(await s.pipeline.holders!.mayBeSentTo(s.invoice, second, { table: s.writer.targetOf('clients').table.id, value: ANN }, 'ann@north-studio.dev')).toBe(false);
      expect((await s.drawn(unsaid)).id).toBe(second.id);
      // What cancels it is made all the same, and names whom the invoice names.
      await s.save(unsaid, { status: 'void' });
      expect(JSON.stringify((await s.originalOf(unsaid, 'credit-note')).subject)).toContain('Ann Ltd');
    } finally {
      await keep(text);
    }
  });
});

/*
 * Whoever ordered without an account: no client on the row, only a link and the
 * address it went to, which the app names as whom the row is for.
 */
describe.each(LEGS)("whose the original of a guest's invoice is, on %s", (dialect, reachable) => {
  let s: Awaited<ReturnType<typeof studio>>;
  let door: Served;
  let accounts: Served;
  const LINK = 'studio_invoices';

  const open = async (token: string): Promise<string> => {
    const res = await door.call('POST', '/claim/token', { payload: { token }, ip: s.ip() });
    expect(res.statusCode, res.body).toBe(200);
    return (res.json() as { data: { session: string } }).data.session;
  };
  const opens = async (token: string, document: { id: string }) => (await door.call('GET', `/documents/${document.id}/content`, { session: await open(token), ip: s.ip() })).statusCode;
  const asked = async (token: string, id: number) => {
    const as = await open(token);
    const config = await door.call('GET', '/config', { session: as, ip: s.ip() });
    const ref = Object.keys((config.json() as { data: { refs: Values } }).data.refs).find((name) => name.startsWith(LINK))!;
    return await s.ask(door, as, id, ref);
  };

  beforeAll(async () => {
    if (!reachable) return;
    s = await studio(dialect, true);
    door = await s.h.serve('link');
    accounts = await s.h.serve();
  }, 180_000);

  afterAll(async () => {
    if (!reachable) return;
    await door.close();
    await accounts.close();
    await s.h.close();
    await s.store.destroy();
  });

  it.skipIf(!reachable)('by any link to the address it was issued to, and by none once the office wrote another one', async () => {
    const id = await s.put({ client_id: null, bill_to: 'A guest', link_token: 'AAAABBBBCCCCDDA1', link_email: 'gina@x.tset' });
    const made = await s.originalOf(id);
    expect(await opens('AAAABBBBCCCCDDA1', made)).toBe(200);
    await s.save(id, { link_email: 'gina@x.test' });
    expect(await opens('AAAABBBBCCCCDDA1', made)).toBe(404);
    expect((await asked('AAAABBBBCCCCDDA1', id)).status).toBe(404);
    // The office has it, and sends it itself.
    expect((await s.drawn(id)).id).toBe(made.id);
    await s.save(id, { link_email: 'Gina@X.tset' });
    expect(await asked('AAAABBBBCCCCDDA1', id)).toMatchObject({ status: 200, document: { id: made.id } });

    const again = await s.put({ client_id: null, bill_to: 'A guest', link_token: 'AAAABBBBCCCCDDA2', link_email: 'gina@x.test' });
    const second = await s.originalOf(again);
    await s.save(again, { link_token: 'AAAABBBBCCCCDDB2' });
    expect(await opens('AAAABBBBCCCCDDB2', second)).toBe(200);
  });

  it.skipIf(!reachable)('not by a new link to another address, whose reader is drawn nothing either', async () => {
    const id = await s.put({ client_id: null, bill_to: 'A guest', link_token: 'AAAABBBBCCCCDDA3', link_email: 'gina@x.test' });
    const made = await s.originalOf(id);
    await s.save(id, { link_token: 'AAAABBBBCCCCDDB3', link_email: 'hugo@x.test' });
    expect(await opens('AAAABBBBCCCCDDB3', made)).toBe(404);
    expect((await asked('AAAABBBBCCCCDDB3', id)).status).toBe(404);
    expect(await s.pipeline.holders!.mayBeSentTo(s.invoice, made, null, 'hugo@x.test')).toBe(false);
    expect(JSON.stringify(made.claim)).not.toMatch(/gina|AAAABBBB/);
  });

  it.skipIf(!reachable)('given later to the account with their address it opens there, and not to another account', async () => {
    const id = await s.put({ client_id: null, bill_to: 'A guest', link_token: 'AAAABBBBCCCCDDA4', link_email: 'ann@north-studio.dev' });
    const made = await s.originalOf(id);
    const [ann, ben] = [await accounts.claim('ann@north-studio.dev', s.ip()), await accounts.claim('ben@north-studio.dev', s.ip())];
    await s.save(id, { client_id: ANN });
    // Found by what she typed, she has proved nothing yet.
    expect((await s.finds(accounts, ann, made, id))[0]).toBe(false);
    await s.prove();
    expect(await s.finds(accounts, ann, made, id)).toEqual(SHOWN);
    expect(await opens('AAAABBBBCCCCDDA4', made)).toBe(200);
    await s.save(id, { client_id: BEN, link_token: 'AAAABBBBCCCCDDB4', link_email: 'ben@north-studio.dev' });
    expect(await s.finds(accounts, ben, made, id)).toEqual(HIDDEN);
    expect(await opens('AAAABBBBCCCCDDB4', made)).toBe(404);
    expect((await s.ask(accounts, ben, id)).status).toBe(404);
  });

  it.skipIf(!reachable)('on the same link another name changes nothing, and another address is somebody else', async () => {
    const id = await s.put({ client_id: null, bill_to: 'Gina Guest', link_token: 'AAAABBBBCCCCDDA7', link_email: 'gina@x.test' });
    const made = await s.originalOf(id);
    const may = async (to: string) => await s.pipeline.holders!.mayBeSentTo(s.invoice, made, null, to);
    await s.save(id, { bill_to: 'Gina Married' });
    expect([await opens('AAAABBBBCCCCDDA7', made), await may('Gina@X.test')]).toEqual([200, true]);
    await s.save(id, { bill_to: 'Hugo Guest', link_email: 'hugo@x.test' });
    expect([await opens('AAAABBBBCCCCDDA7', made), await may('hugo@x.test'), await may('gina@x.test')]).toEqual([404, false, false]);
    expect((await asked('AAAABBBBCCCCDDA7', id)).status).toBe(404);
    // What cancels it names whoever it was issued to.
    await s.save(id, { status: 'void' });
    const cancelled = await s.originalOf(id, 'credit-note');
    expect(JSON.stringify(cancelled.subject)).toContain('Gina Guest');
    expect(JSON.stringify(cancelled.subject)).not.toContain('Hugo');
    await s.save(id, { status: 'sent', link_email: 'gina@x.test' });
    expect([await opens('AAAABBBBCCCCDDA7', made), await may('gina@x.test')]).toEqual([200, true]);
  });

  it.skipIf(!reachable)('an address the office typed proves nobody: neither the account it belongs to nor its mail gets the original', async () => {
    const [ann, ben] = [await accounts.claim('ann@north-studio.dev', s.ip()), await accounts.claim('ben@north-studio.dev', s.ip())];
    await s.prove();
    const client = (value: number) => ({ table: s.writer.targetOf('clients').table.id, value });
    const may = async (made: DocumentRow, who: number, to: string) => await s.pipeline.holders!.mayBeSentTo(s.invoice, made, client(who), to);
    // Given to another account: with its address, with its address and name, and alone.
    for (const [token, values, link] of [
      ['AAAABBBBCCCCDDC1', { link_email: 'ben@north-studio.dev' }, 404],
      ['AAAABBBBCCCCDDC2', { link_email: 'ben@north-studio.dev', bill_to: 'Ben' }, 404],
      ['AAAABBBBCCCCDDC3', {}, 200],
    ] as const) {
      const id = await s.put({ client_id: null, bill_to: 'Gina Guest', link_token: token, link_email: 'gina@x.test' });
      const made = await s.originalOf(id);
      await s.save(id, { client_id: BEN, ...values });
      expect(await s.finds(accounts, ben, made, id), token).toEqual(HIDDEN);
      expect((await s.ask(accounts, ben, id)).status, token).toBe(404);
      expect(await may(made, BEN, 'ben@north-studio.dev'), token).toBe(false);
      expect(await opens(token, made), token).toBe(link);
    }
    // Named on it for something else (a gift, a colleague, a copy), he is not whom it was issued to.
    const gift = await s.put({ client_id: null, bill_to: 'Gina Guest', link_token: 'AAAABBBBCCCCDDC4', link_email: 'gina@x.test', gift_email: 'ben@north-studio.dev' });
    const hers = await s.originalOf(gift);
    const mailed = async (to: string) => await s.pipeline.holders!.mayBeSentTo(s.invoice, hers, null, to);
    expect([await mailed('ben@north-studio.dev'), await mailed('gina@x.test')]).toEqual([false, true]);
    await s.save(gift, { client_id: BEN });
    expect(await s.finds(accounts, ben, hers, gift)).toEqual(HIDDEN);
    expect(await may(hers, BEN, 'ben@north-studio.dev')).toBe(false);
    // Nor by a link: a new one to him, or the first one the row was ever given.
    await s.save(gift, { client_id: null, link_token: 'AAAABBBBCCCCDDC5', link_email: 'ben@north-studio.dev' });
    expect(await opens('AAAABBBBCCCCDDC5', hers)).toBe(404);
    const unlinked = await s.put({ client_id: null, bill_to: 'Gina Guest', link_email: 'gina@x.test', gift_email: 'ben@north-studio.dev' });
    const second = await s.originalOf(unlinked);
    await s.save(unlinked, { link_token: 'AAAABBBBCCCCDDC6' });
    expect(await opens('AAAABBBBCCCCDDC6', second)).toBe(200);
    await s.save(unlinked, { link_email: 'ben@north-studio.dev' });
    expect(await opens('AAAABBBBCCCCDDC6', second)).toBe(404);
    // Corrected by the office it opens to nobody: neither on her link, nor by mail, nor in her account.
    const corrected = await s.put({ client_id: null, bill_to: 'Ann', link_token: 'AAAABBBBCCCCDDA6', link_email: 'ann@nort-studio.dev' });
    const made = await s.originalOf(corrected);
    await s.save(corrected, { link_email: 'Ann@North-Studio.dev' });
    expect(await opens('AAAABBBBCCCCDDA6', made)).toBe(404);
    expect(await s.pipeline.holders!.mayBeSentTo(s.invoice, made, null, 'ann@north-studio.dev')).toBe(false);
    await s.save(corrected, { client_id: ANN });
    expect(await s.finds(accounts, ann, made, corrected)).toEqual(HIDDEN);
    expect((await s.ask(accounts, ann, corrected)).status).toBe(404);
    // Her personal data has what was issued to her address, though the row is another client's.
    const deps = { meta: s.h.meta, manager: s.h.manager, consent: createConsentService({ meta: s.h.meta, secret: TEST_SECRET }), secret: TEST_SECRET } as never;
    const ordered = await s.originalOf(await s.put({ client_id: BEN, bill_to: 'Ann', link_email: 'ann@north-studio.dev' }));
    expect((await findPerson(deps, 'ann@north-studio.dev')).sources.find((one) => one.id === 'documents')?.keys).toContain(ordered.id);
    // Nothing on the row said who it was: nobody can prove it is theirs.
    const silent = await s.put({ client_id: null, bill_to: 'A guest' });
    const third = await s.originalOf(silent);
    await s.save(silent, { client_id: ANN });
    expect(await s.finds(accounts, ann, third, silent)).toEqual(HIDDEN);
  });

  it.skipIf(!reachable)('with neither a link nor a client, it is mailed only to the address it was issued to, while the row holds it', async () => {
    const id = await s.put({ client_id: null, bill_to: 'Gina Guest', link_email: 'gina@x.test' });
    const made = await s.originalOf(id);
    const may = async (to: string, document = made, reader: number | null = null) => await s.pipeline.holders!.mayBeSentTo(s.invoice, document, reader === null ? null : { table: s.writer.targetOf('clients').table.id, value: reader }, to);
    expect([await may('Gina@X.test'), await may('hugo@x.test')]).toEqual([true, false]);
    await s.save(id, { link_email: 'hugo@x.test' });
    expect([await may('hugo@x.test'), await may('gina@x.test')]).toEqual([false, false]);
    // A client named since is not whom it was issued to.
    const other = await s.put({ client_id: null, bill_to: 'Gina Guest', link_email: 'gina@x.test' });
    const second = await s.originalOf(other);
    await s.save(other, { client_id: BEN });
    expect([await may('ben@north-studio.dev', second, BEN), await may('gina@x.test', second)]).toEqual([false, true]);
    // The address of whoever gets the gift is not hers, be it beside hers or the only one there is.
    for (const [hers, open] of [['gina@x.test', true], [null, false]] as const) {
      const gift = await s.originalOf(await s.put({ client_id: null, bill_to: 'Gina Guest', link_email: hers, gift_email: 'ben@north-studio.dev' }));
      expect([await may('gina@x.test', gift), await may('ben@north-studio.dev', gift), await may('ben@north-studio.dev', gift, BEN)]).toEqual([open, false, false]);
    }
    // No address on it: to nobody.
    expect(await may('gina@x.test', await s.originalOf(await s.put({ client_id: null, bill_to: 'Gina Guest' })))).toBe(false);
  });
});

/* The invoice says nothing of whose it is: the row above it does, and that one may be given to somebody else. */
describe.each(LEGS)('whose an original under another row is, on %s', (dialect, reachable) => {
  let s: Awaited<ReturnType<typeof studio>>;
  let accounts: Served;
  let door: Served;
  beforeAll(async () => {
    if (!reachable) return;
    s = await studio(dialect, true, true);
    accounts = await s.h.serve();
    door = await s.h.serve('link');
  }, 180_000);

  afterAll(async () => {
    if (!reachable) return;
    await accounts.close();
    await door.close();
    await s.h.close();
    await s.store.destroy();
  });

  it.skipIf(!reachable)('theirs whose the row above was when it was issued, or who prove that address; not theirs it is given to', async () => {
    const [ann, ben] = [await accounts.claim('ann@north-studio.dev', s.ip()), await accounts.claim('ben@north-studio.dev', s.ip())];
    await s.prove();
    const config = await accounts.call('GET', '/config', { session: ben, ip: s.ip() });
    const ref = Object.keys((config.json() as { data: { refs: Values } }).data.refs).find((name) => name.startsWith('studio_invoices'))!;
    const requests = s.h.real('requests');
    let next = 50;
    const under = async (client: string, address: string, more: Values = {}): Promise<{ id: number; request: number; token: string; made: DocumentRow }> => {
      const request = (next += 1);
      const token = `AAAABBBBCCCCDD${String(request)}`;
      await s.h.sql(`insert into ${requests} (id, client_id, note, link_token, link_email) values (${String(request)}, ${client}, 'a job', '${token}', '${address}')`);
      const id = await s.put({ client_id: null, bill_to: 'Gina Guest', request_id: request, ...more });
      return { id, request, token, made: await s.originalOf(id) };
    };
    const change = async (request: number, set: string) => await s.h.sql(`update ${requests} set ${set} where id = ${String(request)}`);
    const opens = async (token: string, document: { id: string }) => {
      const res = await door.call('POST', '/claim/token', { payload: { token }, ip: s.ip() });
      expect(res.statusCode, res.body).toBe(200);
      return (await door.call('GET', `/documents/${document.id}/content`, { session: (res.json() as { data: { session: string } }).data.session, ip: s.ip() })).statusCode;
    };

    const hers = await under('1', 'ann@north-studio.dev');
    expect(await s.finds(accounts, ann, hers.made, hers.id, ref)).toEqual(SHOWN);
    await change(hers.request, 'client_id = 2');
    expect(await s.finds(accounts, ben, hers.made, hers.id, ref)).toEqual(HIDDEN);

    // A guest's, given to an account: with its address on the same link, with a new link too, and alone.
    for (const [set, link] of [
      [`client_id = 2, link_email = 'ben@north-studio.dev'`, 404],
      [`client_id = 2, link_email = 'ben@north-studio.dev', link_token = 'AAAABBBBCCCCDDE7'`, 404],
      ['client_id = 2', 200],
    ] as const) {
      const one = await under('null', 'gina@x.test');
      expect(await opens(one.token, one.made)).toBe(200);
      await change(one.request, set);
      expect(await s.finds(accounts, ben, one.made, one.id, ref), set).toEqual(HIDDEN);
      expect((await s.ask(accounts, ben, one.id, ref)).status, set).toBe(404);
      expect(await opens(set.includes('link_token') ? 'AAAABBBBCCCCDDE7' : one.token, one.made), set).toBe(link);
    }

    // Another address on the invoice itself is not whom the row above says it is for.
    const gift = await under('null', 'gina@x.test', { gift_email: 'ben@north-studio.dev' });
    const may = async (reader: number | null, to: string) => await s.pipeline.holders!.mayBeSentTo(s.invoice, gift.made, reader === null ? null : { table: s.writer.targetOf('clients').table.id, value: reader }, to);
    expect([await may(null, 'ben@north-studio.dev'), await may(null, 'gina@x.test')]).toEqual([false, true]);
    await change(gift.request, 'client_id = 2');
    expect(await s.finds(accounts, ben, gift.made, gift.id, ref)).toEqual(HIDDEN);
    expect((await s.ask(accounts, ben, gift.id, ref)).status).toBe(404);
    expect([await may(BEN, 'ben@north-studio.dev'), await opens(gift.token, gift.made)]).toEqual([false, 200]);

    const guest = await under('null', 'ann@north-studio.dev');
    await change(guest.request, 'client_id = 1');
    expect(await s.finds(accounts, ann, guest.made, guest.id, ref)).toEqual(SHOWN);
  });
});

/* The client stands on the row above, and that is the column the app names. */
describe.each(LEGS)('whose an original is where the row above names the client, on %s', (dialect, reachable) => {
  let s: Awaited<ReturnType<typeof studio>>;
  let accounts: Served;
  beforeAll(async () => {
    if (!reachable) return;
    s = await studio(dialect, true, true, { via: 'request_id', column: 'client_id' });
    accounts = await s.h.serve();
  }, 180_000);

  afterAll(async () => {
    if (!reachable) return;
    await accounts.close();
    await s.h.close();
    await s.store.destroy();
  });

  it.skipIf(!reachable)('that client’s, under whichever of their rows, and nobody’s else', async () => {
    const [ann, ben] = [await accounts.claim('ann@north-studio.dev', s.ip()), await accounts.claim('ben@north-studio.dev', s.ip())];
    const config = await accounts.call('GET', '/config', { session: ann, ip: s.ip() });
    const ref = Object.keys((config.json() as { data: { refs: Values } }).data.refs).find((name) => name.startsWith('studio_invoices'))!;
    const requests = s.h.real('requests');
    for (const [request, client] of [[61, 1], [62, 1], [63, 2]] as const) await s.h.sql(`insert into ${requests} (id, client_id, note, link_email) values (${String(request)}, ${String(client)}, 'a job', 'gina@x.test')`);
    const id = await s.put({ client_id: BEN, bill_to: 'Ann', request_id: 61 });
    const made = await s.originalOf(id);
    const may = async (value: number) => await s.pipeline.holders!.mayBeSentTo(s.invoice, made, { table: s.writer.targetOf('clients').table.id, value }, `${value === ANN ? 'ann' : 'ben'}@north-studio.dev`);
    expect(await s.finds(accounts, ann, made, id, ref)).toEqual(SHOWN);
    // Named on the invoice itself, he is not whom the app says it is for.
    expect([await may(ANN), await may(BEN)]).toEqual([true, false]);
    await s.save(id, { request_id: 62 });
    expect(await s.finds(accounts, ann, made, id, ref)).toEqual(SHOWN);
    await s.save(id, { request_id: 63 });
    expect(await s.finds(accounts, ben, made, id, ref)).toEqual(HIDDEN);
    expect([await may(ANN), await may(BEN)]).toEqual([false, false]);
    await s.save(id, { request_id: 61 });
    await s.h.sql(`update ${requests} set client_id = 2 where id = 61`);
    expect(await s.finds(accounts, ben, made, id, ref)).toEqual(HIDDEN);
  });
});

/** An app that issues its invoices to the client and shows them to the contact. */
describe.each(LEGS)('whose personal data an original is in where somebody else is on its row, on %s', (dialect, reachable) => {
  it.skipIf(!reachable)('in that of whom it was issued to alone, whoever is on the row then or later', async () => {
    const s = await studio(dialect, false, false, undefined, 'contact_id');
    try {
      const deps = { meta: s.h.meta, manager: s.h.manager, consent: createConsentService({ meta: s.h.meta, secret: TEST_SECRET }), secret: TEST_SECRET } as never;
      const having = async (of: string): Promise<boolean[]> => {
        const out: boolean[] = [];
        for (const who of ['ann', 'ben', 'cat']) out.push(((await findPerson(deps, `${who}@north-studio.dev`)).sources.find((one) => one.id === 'documents')?.keys ?? []).includes(of));
        return out;
      };
      const id = await s.put({ contact_id: BEN });
      const [due] = await originalDuesRepo(s.h.meta).ofRow(s.h.connectionId, { table: s.invoice.table, pk: { id } });
      expect(await having(due!.id)).toEqual([true, false, false]);
      const made = await s.originalOf(id);
      expect(await having(made.id)).toEqual([true, false, false]);
      await s.save(id, { contact_id: CAT });
      expect(await having(made.id)).toEqual([true, false, false]);
      await s.save(id, { client_id: CAT, contact_id: null });
      expect(await having(made.id)).toEqual([true, false, false]);
    } finally {
      await s.h.close();
      await s.store.destroy();
    }
  }, 240_000);
});

/*
 * An app may also say in which states of the row its customers open a kind
 * (`documents: [{ kind, when }]`). Both hold then: it is theirs it was issued
 * to, and the row stands so or once did.
 */
describe.each(LEGS)('an original that opens only in some states, on %s', (dialect, reachable) => {
  let s: Awaited<ReturnType<typeof studio>>;
  let accounts: Served;
  let links: Served;
  const LATER = 60_000;

  beforeAll(async () => {
    if (!reachable) return;
    s = await studio(dialect, false, false, undefined, undefined, (made) => {
      const invoices = (made['requiredSchema'] as { tables: { ref: string; columns: Values[] }[] }).tables.find((table) => table.ref === 'invoices')!;
      invoices.columns.push({ ref: 'payment', type: 'enum', enum: ['open', 'paid', 'refunded'], default: 'open' });
      const entries = made['publicAccess'] as Values[];
      // Signed in, an invoice is theirs once it is sent and its cancellation once it is void; by the row's own link, once it is paid.
      entries[1] = { ...entries[1], documents: [{ kind: 'invoice', when: { status: ['sent'] } }, { kind: 'credit-note', when: { status: ['void'] } }] };
      const link = entries.findIndex((entry) => entry['key'] === 'link');
      entries[link] = { ...entries[link], documents: [{ kind: 'invoice', when: { payment: ['paid'] } }] };
    });
    accounts = await s.h.serve();
    links = await s.h.serve('link');
  }, 180_000);

  afterAll(async () => {
    if (!reachable) return;
    await accounts.close();
    await links.close();
    await s.h.close();
    await s.store.destroy();
  });

  const papers = async (id: number) => (await s.h.meta.db.selectFrom('adminium_documents').select('id').where('entityId', '=', `id=${String(id)}`).execute()).length;
  /** An invoice with a link of its own, and that link opened. */
  const linked = async (values: Values = {}) => {
    const token = `AAAABBBBCCCCDD${String((codes += 1))}`;
    const id = await s.put({ link_token: token, link_email: 'ann@north-studio.dev', ...values });
    const made = await s.originalOf(id);
    const res = await links.call('POST', '/claim/token', { payload: { token }, ip: s.ip() });
    expect(res.statusCode, res.body).toBe(200);
    const session = (res.json() as { data: { session: string } }).data.session;
    const config = await links.call('GET', '/config', { session, ip: s.ip() });
    const ref = Object.keys((config.json() as { data: { refs: Values } }).data.refs).find((name) => name.startsWith('studio_invoices'))!;
    return { id, made, finds: async () => await s.finds(links, session, made, id, ref), ask: async () => await s.ask(links, session, id, ref) };
  };
  let codes = 10;
  /** What the log of changes says of a payment that moved. */
  const logged = async (id: number, from: string, to: string, at: number) =>
    await auditRepo(s.h.meta).append(
      { actorKind: 'user', actorLabel: 'desk', category: 'data', action: 'record.update', connectionId: s.h.connectionId, entity: { connectionId: s.h.connectionId, table: s.invoice.table, pk: { id }, label: `#${String(id)}` }, changes: { before: { payment: from }, after: { payment: to } } } as never,
      at,
    );

  it.skipIf(!reachable)('a voided one stays theirs, and its cancellation is theirs too; nothing is drawn anew, and nobody else has either', async () => {
    const [ann, ben] = [await accounts.claim('ann@north-studio.dev', s.ip()), await accounts.claim('ben@north-studio.dev', s.ip())];
    const id = await s.put();
    const made = await s.originalOf(id);
    expect(await s.finds(accounts, ann, made, id)).toEqual(SHOWN);
    // Not void: there is no cancellation to ask for.
    expect((await s.ask(accounts, ann, id, OWN, { kind: 'credit-note' })).status).toBe(404);

    await s.save(id, { status: 'void' });
    expect(await s.finds(accounts, ann, made, id)).toEqual(SHOWN);
    const cancelled = await s.originalOf(id, 'credit-note');
    const before = await papers(id);
    // Asked for anew the row no longer stands right, for a copy neither.
    for (const more of [{}, { copy: true }]) expect((await s.ask(accounts, ann, id, OWN, more)).status).toBe(404);
    expect(await s.ask(accounts, ann, id, OWN, { kind: 'credit-note' })).toMatchObject({ status: 200, document: { id: cancelled.id } });
    expect(await papers(id)).toBe(before);
    expect(await s.finds(accounts, ann, cancelled, id)).toEqual(SHOWN);
    for (const one of [made, cancelled]) expect(await s.finds(accounts, ben, one, id)).toEqual(HIDDEN);

    // Voided before anybody made it: it says how the row stood when it was issued.
    const late = await s.put();
    await s.save(late, { status: 'void' });
    expect(await s.finds(accounts, ann, await s.originalOf(late), late)).toEqual(SHOWN);
  });

  it.skipIf(!reachable)('one issued before it is paid opens once it is paid, the same one, and stays open when the money goes back', async () => {
    const one = await linked();
    expect(await one.finds()).toEqual(HIDDEN);
    expect((await one.ask()).status).toBe(404);
    expect(await papers(one.id)).toBe(1);
    // The office has it, and may send it.
    expect((await s.drawn(one.id)).id).toBe(one.made.id);
    expect(await s.pipeline.holders!.mayBeSentTo(s.invoice, one.made, { table: s.writer.targetOf('clients').table.id, value: ANN }, 'ann@north-studio.dev')).toBe(true);

    await s.save(one.id, { payment: 'paid' });
    expect(await one.finds()).toEqual(SHOWN);
    expect(await one.ask()).toMatchObject({ status: 200, document: { id: one.made.id } });
    await s.save(one.id, { payment: 'refunded' });
    // That it was paid in between, only the log can say.
    expect(await one.finds()).toEqual(HIDDEN);
    await logged(one.id, 'open', 'paid', one.made.createdAt + LATER);
    await logged(one.id, 'paid', 'refunded', one.made.createdAt + 2 * LATER);
    expect(await one.finds()).toEqual(SHOWN);
    expect((await one.ask()).status).toBe(404);
    expect(await papers(one.id)).toBe(1);

    const never = await linked();
    await s.save(never.id, { payment: 'refunded' });
    await logged(never.id, 'open', 'refunded', never.made.createdAt + LATER);
    expect(await never.finds()).toEqual(HIDDEN);
  });

  it.skipIf(!reachable)('one paid when it was issued needs no log to stay open, and is nobody’s the row went to since', async () => {
    const one = await linked({ payment: 'paid' });
    expect(await one.finds()).toEqual(SHOWN);
    await s.save(one.id, { payment: 'refunded' });
    expect(await one.finds()).toEqual(SHOWN);
    await s.save(one.id, { payment: 'paid', client_id: BEN });
    expect(await one.finds()).toEqual(HIDDEN);
    expect((await one.ask()).status).toBe(404);
  });
});

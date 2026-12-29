// SPDX-License-Identifier: MIT
/**
 * A document an app opens to its customers only while the row stands right
 * (`documents: [{ kind, when }]`), on every engine, signed in and by the
 * row's own link.
 *
 * An invoice is a customer's once it is sent. Asked for before, by a request
 * the app's page would never make, it is not there, and nothing is drawn. The
 * one the office drew before stays the office's, also later; the customer's
 * is then drawn anew under the same number. One drawn while it was sent stays
 * theirs when the invoice is voided. An email the office sends carries the
 * document itself, whatever state it opens in.
 */
import { DOCUMENTS_WHEN_FLOOR } from '@adminium/manifest';
import { auditRepo, documentProfilesRepo, documentsRepo, type DocumentProfile, type DocumentRow } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { documentsNarrowedBy } from '../src/apps/documents-narrowed.js';
import { renderDocument } from '../src/documents/render.js';
import { installStudio, studioManifest, type StudioHarness } from './app-documents.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).DOCUMENTS_WHEN_FLOOR }));

type Served = Awaited<ReturnType<StudioHarness['serve']>>;
type Values = Record<string, unknown>;

const SENT = { kind: 'invoice', when: { status: ['sent'] } };

/** The studio whose clients see every invoice of theirs, and open its document while it is sent; a receipt while its payment stands. */
function manifest(): Record<string, unknown> {
  const made = studioManifest();
  made['compatibility'] = { minAdminiumVersion: DOCUMENTS_WHEN_FLOOR };
  const tables = (made['requiredSchema'] as { tables: { ref: string; columns: Values[] }[] }).tables;
  tables.find((table) => table.ref === 'invoices')!.columns.push(
    { ref: 'link_token', type: 'text', maxLength: 16, nullable: true, rules: { code: { length: 16 } } },
    { ref: 'link_email', type: 'text', maxLength: 254, nullable: true, semantic: 'email' },
  );
  made['publicKeys'] = { link: {} };
  const entries = made['publicAccess'] as Values[];
  entries[1] = { ...entries[1], documents: [SENT] };
  entries[2] = { ...entries[2], documents: [{ kind: 'receipt', when: { voided_at: [null] } }] };
  entries.push({ table: 'invoices', key: 'link', methods: ['GET'], claim: { by: 'token', column: 'link_token', own: true, address: 'link_email' }, select: ['id', 'number', 'status'], documents: [SENT] });
  return made;
}

describe.each(LEGS)('a document that opens only in some states, on %s', (dialect, reachable) => {
  let h: StudioHarness;
  let served: Served;
  let byLink: Served;
  let profiles: DocumentProfile[];
  let visitors = 0;
  const t = (ref: string) => h.real(ref);
  const quoted = (value: unknown) => (value === null ? 'null' : typeof value === 'number' ? String(value) : `'${String(value)}'`);
  const code = (id: number) => `AAAABBBBCCCCDD${String(id)}`;

  const put = async (id: number, status: string) =>
    await h.sql(
      `insert into ${t('invoices')} (id, client_id, number, status, issued_on, total, currency, link_token, link_email) values (${String(id)}, 1, 'INV-${String(id)}', '${status}', '2026-01-15', '100.00', 'EUR', '${code(id)}', 'ann@x.test')`,
    );
  const set = async (ref: string, id: number, values: Values) =>
    await h.sql(`update ${t(ref)} set ${Object.entries(values).map(([column, value]) => `${column} = ${quoted(value)}`).join(', ')} where id = ${String(id)}`);
  const profileOf = (kind: string) => profiles.find((one) => one.kind === kind)!;
  const draw = async (id: number, kind = 'invoice', reuse = false): Promise<DocumentRow> => {
    const outcome = await renderDocument(h.pipeline, { profileId: profileOf(kind).id, pk: { id }, actorKind: 'user', reuse });
    if (outcome.status !== 'rendered') throw new Error(`not drawn: ${JSON.stringify(outcome)}`);
    return outcome.document;
  };
  const kept = async (ref: string, id: number) => await documentsRepo(h.meta).listForEntity({ table: h.realId(ref)!, pk: { id } });

  /** Ann at one of her two doors, on one of her rows. */
  interface Way {
    door: Served;
    session: string;
    ref: string;
  }
  const signedIn = async (ref = 'studio_invoices_claimed'): Promise<Way> => ({ door: served, session: await served.claim('ann@x.test', `198.51.100.${String((visitors += 1))}`), ref });
  const linked = async (id: number): Promise<Way> => {
    const res = await byLink.call('POST', '/claim/token', { payload: { token: code(id) }, ip: `198.51.100.${String((visitors += 1))}` });
    expect(res.statusCode, res.body).toBe(200);
    const session = (res.json() as { data: { session: string } }).data.session;
    const config = await byLink.call('GET', '/config', { session });
    const ref = Object.keys((config.json() as { data: { refs: Values } }).data.refs).find((name) => name.startsWith('studio_invoices'))!;
    return { door: byLink, session, ref };
  };
  const finds = async (way: Way, document: { id: string }) => {
    const list = await way.door.call('GET', '/documents', { session: way.session });
    expect(list.statusCode, list.body).toBe(200);
    const one = await way.door.call('GET', `/documents/${document.id}`, { session: way.session });
    const file = await way.door.call('GET', `/documents/${document.id}/content`, { session: way.session });
    return [(list.json() as { data: { id: string }[] }).data.some((found) => found.id === document.id), one.statusCode, file.statusCode];
  };
  const SHOWN = [true, 200, 200];
  const HIDDEN = [false, 404, 404];
  const ask = async (way: Way, id: number, kind = 'invoice') => {
    const res = await way.door.call('POST', '/documents/render', { session: way.session, payload: { ref: way.ref, id, kind } });
    return { status: res.statusCode, document: (res.json() as { data?: { id: string; number: string | null } }).data };
  };

  /** As a document drawn before whom it was for was kept. */
  const older = async (document: DocumentRow): Promise<DocumentRow> => {
    await h.meta.db.updateTable('adminium_documents').set({ claim: null }).where('id', '=', document.id).execute();
    return document;
  };
  const moved = async (id: number, from: string, to: string, at: number) => {
    await set('invoices', id, { status: to });
    await auditRepo(h.meta).append(
      { actorKind: 'user', actorLabel: 'desk', category: 'data', action: 'record.update', connectionId: h.connectionId, entity: { connectionId: h.connectionId, table: h.realId('invoices')!, pk: { id }, label: `#${String(id)}` }, changes: { before: { status: from }, after: { status: to } } } as never,
      at,
    );
  };
  const LATER = 60_000;

  beforeAll(async () => {
    if (!reachable) return;
    h = await installStudio(dialect, manifest());
    await h.sql(`insert into ${t('clients')} (id, email, name, company) values (1, 'ann@x.test', 'Ann', 'Ann Ltd'), (2, 'ben@x.test', 'Ben', 'Ben Co')`);
    profiles = await documentProfilesRepo(h.meta).listOwnedBy(h.connectionId, 'studio');
    served = await h.serve();
    byLink = await h.serve('link');
  }, 180_000);

  afterAll(async () => {
    if (!reachable) return;
    await served.close();
    await byLink.close();
    await h.close();
  });

  it.skipIf(!reachable).each([
    ['signed in', 10],
    ['by its own link', 11],
  ] as const)('is not there before: nothing is drawn, and once the row stands right it is drawn: %s', async (how, id) => {
    await put(id, 'draft');
    const way = how === 'signed in' ? await signedIn() : await linked(id);
    // The row itself is theirs to read.
    expect((await way.door.call('GET', `/records/${way.ref}/${String(id)}`, { session: way.session })).statusCode).toBe(200);
    const draws = h.drawn.length;
    expect((await ask(way, id)).status).toBe(404);
    expect([h.drawn.length - draws, await kept('invoices', id)]).toEqual([0, []]);

    await set('invoices', id, { status: 'sent' });
    const theirs = await ask(way, id);
    expect([theirs.status, theirs.document?.number]).toEqual([201, `INV-${String(id)}`]);
    expect(await finds(way, theirs.document!)).toEqual(SHOWN);
  });

  it.skipIf(!reachable).each([
    ['signed in', 12],
    ['by its own link', 13],
  ] as const)('the one the office drew before stays the office’s; theirs is drawn anew under the same number, and stays when the row moves on: %s', async (how, id) => {
    await put(id, 'draft');
    const way = how === 'signed in' ? await signedIn() : await linked(id);
    const offices = await draw(id);
    expect(await finds(way, offices)).toEqual(HIDDEN);
    await set('invoices', id, { status: 'sent' });
    expect(await finds(way, offices)).toEqual(HIDDEN);

    const theirs = await ask(way, id);
    expect([theirs.status, theirs.document!.id === offices.id, theirs.document!.number]).toEqual([201, false, offices.number]);
    // Asked again, the same one.
    const again = await ask(way, id);
    expect([again.status, again.document!.id]).toEqual([200, theirs.document!.id]);

    await set('invoices', id, { status: 'void' });
    expect(await finds(way, theirs.document!)).toEqual(SHOWN);
    // Another is not drawn for them now, and one the office draws now is not theirs.
    expect((await ask(way, id)).status).toBe(404);
    expect(await finds(way, await draw(id))).toEqual(HIDDEN);
    expect(await finds(way, theirs.document!)).toEqual(SHOWN);
    // The office has all three.
    expect(await kept('invoices', id)).toHaveLength(3);
  });

  it.skipIf(!reachable)('one with a number of its own keeps it, and "empty" is a state too', async () => {
    await put(14, 'sent');
    await h.sql(`insert into ${t('payments')} (id, invoice_id, client_id, amount, paid_on, voided_at) values (140, 14, 1, '10.00', '2026-02-01', '2026-02-02 10:00:00')`);
    const way = await signedIn('studio_payments_claimed');
    const offices = await draw(140, 'receipt');
    expect(offices.number).toEqual(expect.any(String));
    expect((await ask(way, 140, 'receipt')).status).toBe(404);
    await set('payments', 140, { voided_at: null });
    const theirs = await ask(way, 140, 'receipt');
    expect([theirs.status, theirs.document!.id === offices.id, theirs.document!.number]).toEqual([201, false, offices.number]);
    expect([await finds(way, offices), await finds(way, theirs.document!)]).toEqual([HIDDEN, SHOWN]);
  });

  it.skipIf(!reachable)('an email carries it to the person it is for in any state: the office sends what it chose to', async () => {
    await put(15, 'draft');
    const offices = await draw(15);
    const mayGoTo = async (client: number) => await h.pipeline.holders!.mayBeSentTo(profileOf('invoice'), offices, { table: h.realId('clients')!, value: client }, '');
    expect([await mayGoTo(1), await mayGoTo(2)]).toEqual([true, false]);
  });

  it.skipIf(!reachable)('one from before this was kept: theirs where the log says the row stood right, and nobody’s where it does not say', async () => {
    const way = await signedIn();
    await put(20, 'sent');
    const hers = await older(await draw(20));
    expect(await finds(way, hers)).toEqual(SHOWN);
    await moved(20, 'sent', 'void', hers.createdAt + LATER);
    expect(await finds(way, hers)).toEqual(SHOWN);

    await put(21, 'draft');
    const early = await older(await draw(21));
    // Still a draft, and nothing has moved since.
    expect(await finds(way, early)).toEqual(HIDDEN);
    await moved(21, 'draft', 'sent', early.createdAt + LATER);
    expect(await finds(way, early)).toEqual(HIDDEN);

    // Many rows changed at once: which, the log does not say, so not how this one stood either.
    await put(22, 'sent');
    const unsure = await older(await draw(22));
    expect(await finds(way, unsure)).toEqual(SHOWN);
    await auditRepo(h.meta).append({ actorKind: 'user', actorLabel: 'desk', category: 'data', action: 'record.bulk-update', connectionId: h.connectionId, changes: { after: { table: h.realId('invoices')!, count: 3 } } } as never);
    expect(await finds(way, unsure)).toEqual(HIDDEN);
    const anew = await ask(way, 22);
    expect([anew.status, anew.document!.id === unsure.id, anew.document!.number]).toEqual([201, false, unsure.number]);
    expect(await finds(way, anew.document!)).toEqual(SHOWN);
  });
});

describe('what an update says of the documents it closes', () => {
  const app = (documents: unknown[]) => ({
    kind: 'app',
    publicAccess: [{ table: 'invoices', methods: ['GET'], claimedBy: { table: 'clients', column: 'client_id' }, documents }],
    documents: [{ kind: 'invoice', table: 'invoices', name: { 'en-US': 'Invoice' } }],
  });
  const narrowed = (before: unknown[], after: unknown[]) => documentsNarrowedBy(app(before) as never, app(after) as never).map((one) => one.kind);
  const when = (states: Values) => ({ kind: 'invoice', when: states });

  it('names a kind that opens in fewer states, and no other', () => {
    expect(documentsNarrowedBy(app(['invoice']) as never, app([SENT]) as never)).toEqual([{ kind: 'invoice', table: 'invoices', name: { 'en-US': 'Invoice' } }]);
    expect(narrowed([when({ status: ['sent', 'void'] })], [SENT])).toEqual(['invoice']);
    expect(narrowed([SENT], [when({ status: ['sent'], paid: [true] })])).toEqual(['invoice']);
    for (const [before, after] of [
      [['invoice'], ['invoice']],
      [[SENT], ['invoice']],
      [[SENT], [when({ status: ['sent', 'void'] })]],
      [[when({ status: ['sent'], paid: [true] })], [SENT]],
      // A kind that is new to customers takes nothing from them.
      [['statement'], ['statement', SENT]],
    ] as const) expect(narrowed([...before], [...after])).toEqual([]);
    expect(documentsNarrowedBy(null, app([SENT]) as never)).toEqual([]);
  });
});

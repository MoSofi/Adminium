// SPDX-License-Identifier: MIT
/**
 * A document is opened by the person it was drawn for, on every engine.
 *
 * Its row may have changed hands since: an invoice drafted for Ann and sent
 * to Ben, a sent one moved to him, a payment whose invoice is his now. The
 * document drawn before still prints Ann. Ben reaches the row, and never that
 * document: not in his list, not by its id, not its file, and not by asking
 * for the row's document again. Nor does anybody open a document drawn while
 * the row was a draft their entry does not show. The office keeps them all.
 *
 * And a document drawn before whom it was for was written down opens to the
 * person it was always for — as the log of changes, or what it prints, says —
 * and to nobody when neither can say.
 */
import { auditRepo, documentProfilesRepo, documentsRepo, type DocumentProfile, type DocumentRow } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createDocumentHolders } from '../src/documents/holders.js';
import { renderDocument } from '../src/documents/render.js';
import { compileScope } from '../src/public-api/scope.js';
import { installStudio, studioManifest, type StudioHarness } from './app-documents.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

type Served = Awaited<ReturnType<StudioHarness['serve']>>;
type Values = Record<string, unknown>;

const OWN = 'studio_invoices_claimed';
const RECEIPTS = 'studio_payments_claimed';

/** The studio whose clients see sent invoices alone, their payments with them, and an invoice by its own link too. */
function manifest(): Record<string, unknown> {
  const made = studioManifest();
  const tables = (made['requiredSchema'] as { tables: { ref: string; columns: Values[] }[] }).tables;
  tables.find((table) => table.ref === 'invoices')!.columns.push(
    { ref: 'link_token', type: 'text', maxLength: 16, nullable: true, rules: { code: { length: 16 } } },
    { ref: 'link_email', type: 'text', maxLength: 254, nullable: true, semantic: 'email' },
    { ref: 'share_token', type: 'text', maxLength: 16, nullable: true, rules: { code: { length: 16 } } },
  );
  made['publicKeys'] = { link: {}, share: {} };
  const entries = made['publicAccess'] as Values[];
  const filters = [
    { column: 'status', op: 'in', value: ['sent', 'void'] },
    { column: 'issued_on', op: 'gte', value: '1970-01-01' },
  ];
  entries[1] = { ...entries[1], filters };
  entries[2] = { table: 'payments', methods: ['GET'], select: ['id', 'amount'], visibleWith: { table: 'invoices', via: 'invoice_id' }, documents: ['receipt'] };
  entries.push({
    table: 'invoices',
    key: 'link',
    methods: ['GET'],
    claim: { by: 'token', column: 'link_token', own: true, address: 'link_email' },
    select: ['id', 'number', 'status'],
    documents: ['invoice'],
  });
  // Shared with whoever the client passes the code to.
  entries.push({ table: 'invoices', key: 'share', methods: ['GET'], claim: { by: 'token', column: 'share_token' }, select: ['id', 'number', 'status'], documents: ['invoice'] });
  return made;
}

describe.each(LEGS)('a document of a row that changed hands, on %s', (dialect, reachable) => {
  let h: StudioHarness;
  let served: Served;
  let byLink: Served;
  let profiles: DocumentProfile[];
  const session: Record<string, string> = {};
  const t = (ref: string) => h.real(ref);
  const quoted = (value: unknown) => (value === null ? 'null' : typeof value === 'number' ? String(value) : `'${String(value)}'`);

  const put = async (id: number, values: Values = {}) => {
    const row: Values = { id, client_id: 1, number: `INV-${String(id)}`, status: 'sent', issued_on: '2026-01-15', total: '100.00', currency: 'EUR', ...values };
    await h.sql(`insert into ${t('invoices')} (${Object.keys(row).join(', ')}) values (${Object.values(row).map(quoted).join(', ')})`);
  };
  const set = async (ref: string, id: number, values: Values) =>
    await h.sql(`update ${t(ref)} set ${Object.entries(values).map(([column, value]) => `${column} = ${quoted(value)}`).join(', ')} where id = ${String(id)}`);
  /** The office draws the row's document. */
  const draw = async (id: number, kind = 'invoice', reuse = false): Promise<DocumentRow> => {
    const outcome = await renderDocument(h.pipeline, { profileId: profiles.find((p) => p.kind === kind)!.id, pk: { id }, actorKind: 'user', reuse });
    if (outcome.status !== 'rendered') throw new Error(`not drawn: ${JSON.stringify(outcome)}`);
    return outcome.document;
  };
  /** What somebody finds of one document: in the list, by its id, its file. */
  const finds = async (who: string, document: { id: string }, id: number, ref = OWN) => {
    const door = who.startsWith('link') ? byLink : served;
    const own = who.startsWith('link') ? '' : `?ref=${ref}&id=${String(id)}`;
    const list = await door.call('GET', `/documents${own}`, { session: session[who] });
    expect(list.statusCode, list.body).toBe(200);
    const one = await door.call('GET', `/documents/${document.id}`, { session: session[who] });
    const file = await door.call('GET', `/documents/${document.id}/content`, { session: session[who] });
    return [(list.json() as { data: { id: string }[] }).data.some((found) => found.id === document.id), one.statusCode, file.statusCode];
  };
  const SHOWN = [true, 200, 200];
  const HIDDEN = [false, 404, 404];
  const ask = async (who: string, id: number) => {
    const res = await served.call('POST', '/documents/render', { session: session[who], payload: { ref: OWN, id, kind: 'invoice' } });
    return { status: res.statusCode, document: (res.json() as { data: { id: string; number: string | null } }).data };
  };
  const openLink = async (who: string, token: string, ip: string) => {
    const res = await byLink.call('POST', '/claim/token', { payload: { token }, ip });
    expect(res.statusCode, res.body).toBe(200);
    session[who] = (res.json() as { data: { session: string } }).data.session;
  };

  /** As a document drawn before whom it was for was kept. */
  const older = async (document: DocumentRow): Promise<DocumentRow> => {
    await h.meta.db.updateTable('adminium_documents').set({ claim: null }).where('id', '=', document.id).execute();
    return document;
  };
  const logged = async (ref: string, id: number, before: Values, after: Values, at: number) =>
    await auditRepo(h.meta).append(
      { actorKind: 'user', actorLabel: 'desk', category: 'data', action: 'record.update', connectionId: h.connectionId, entity: { connectionId: h.connectionId, table: h.realId(ref)!, pk: { id }, label: `#${String(id)}` }, changes: { before, after } } as never,
      at,
    );
  const LATER = 60_000;

  beforeAll(async () => {
    if (!reachable) return;
    h = await installStudio(dialect, manifest());
    await h.sql(
      `insert into ${t('clients')} (id, email, name, company) values (1, 'ann@x.test', 'Ann', 'Ann Ltd'), (2, 'ben@x.test', 'Ben', 'Ben Co'), (3, 'cat@x.test', 'Cat', 'Ann Ltd')`,
    );
    profiles = await documentProfilesRepo(h.meta).listOwnedBy(h.connectionId, 'studio');
    served = await h.serve();
    byLink = await h.serve('link');
    for (const [at, who] of ['ann', 'ben', 'cat'].entries()) session[who] = await served.claim(`${who}@x.test`, `198.51.100.${String(at + 1)}`);
  }, 180_000);

  afterAll(async () => {
    if (!reachable) return;
    await served.close();
    await byLink.close();
    await h.close();
  });

  it.skipIf(!reachable)('drafted for one client and sent to another: neither opens it, and each asks for their own', async () => {
    await put(10, { status: 'draft', issued_on: null });
    const draft = await draw(10);
    expect(await finds('ann', draft, 10)).toEqual(HIDDEN);
    await set('invoices', 10, { client_id: 2, status: 'sent', issued_on: '2026-01-20' });
    expect(await finds('ben', draft, 10)).toEqual(HIDDEN);
    expect(await finds('ann', draft, 10)).toEqual(HIDDEN);
    const his = await ask('ben', 10);
    expect([his.status, his.document.id === draft.id, his.document.number]).toEqual([201, false, 'INV-10']);
    expect(await finds('ben', his.document, 10)).toEqual(SHOWN);
    expect(await finds('ben', draft, 10)).toEqual(HIDDEN);
    // The office has both.
    expect((await documentsRepo(h.meta).listForEntity({ table: h.realId('invoices')!, pk: { id: 10 } })).map((d) => d.id).sort()).toEqual([draft.id, his.document.id].sort());
  });

  it.skipIf(!reachable)('a draft sent to the same client is a draft still: asked for, the sent one is drawn under the same number', async () => {
    await put(11, { status: 'draft', issued_on: '2026-01-20' });
    const draft = await draw(11);
    await set('invoices', 11, { status: 'sent' });
    expect(await finds('ann', draft, 11)).toEqual(HIDDEN);
    const hers = await ask('ann', 11);
    expect([hers.status, hers.document.id === draft.id, hers.document.number]).toEqual([201, false, draft.number]);
    expect(await finds('ann', hers.document, 11)).toEqual(SHOWN);
    expect((await ask('ann', 11)).document.id).toBe(hers.document.id);
  });

  it.skipIf(!reachable)('a sent one moved to another client is not theirs, though it would print the same', async () => {
    await put(12);
    const hers = await draw(12, 'invoice', true);
    expect(await finds('ann', hers, 12)).toEqual(SHOWN);
    // Cat's company is called what Ann's is: the same document to print, another person's to open.
    await set('invoices', 12, { client_id: 3 });
    expect(await finds('cat', hers, 12)).toEqual(HIDDEN);
    expect(await finds('ann', hers, 12)).toEqual(HIDDEN);
    const cats = await ask('cat', 12);
    expect([cats.status, cats.document.id === hers.id]).toEqual([201, false]);
    expect(await finds('cat', cats.document, 12)).toEqual(SHOWN);
    // Back with Ann, hers opens to her again, and Cat's to nobody: the later one does not hide it.
    await set('invoices', 12, { client_id: 1 });
    expect(await finds('ann', hers, 12)).toEqual(SHOWN);
    expect(await finds('ann', cats.document, 12)).toEqual(HIDDEN);
  });

  it.skipIf(!reachable)('one that never changed hands stays, however the row and the person change', async () => {
    await put(13);
    const hers = await draw(13);
    await set('invoices', 13, { total: '55.00', status: 'void' });
    await set('clients', 1, { company: 'Ann & Daughters' });
    expect(await finds('ann', hers, 13)).toEqual(SHOWN);
    await set('clients', 1, { company: 'Ann Ltd' });
  });

  it.skipIf(!reachable)("a receipt goes with its payment's invoice", async () => {
    await put(14);
    await h.sql(`insert into ${t('payments')} (id, invoice_id, client_id, amount, paid_on) values (140, 14, 1, '10.00', '2026-02-01')`);
    const receipt = await draw(140, 'receipt');
    expect(await finds('ann', receipt, 140, RECEIPTS)).toEqual(SHOWN);
    await set('invoices', 14, { client_id: 2 });
    expect(await finds('ben', receipt, 140, RECEIPTS)).toEqual(HIDDEN);
    expect(await finds('ann', receipt, 140, RECEIPTS)).toEqual(HIDDEN);
  });

  it.skipIf(!reachable)("by the row's own link: whoever it was drawn for, by the person on the row or the address beside the code", async () => {
    await put(15, { link_token: 'AAAABBBBCCCCDDD1', link_email: 'ann@x.test' });
    const hers = await draw(15);
    await openLink('link-ann', 'AAAABBBBCCCCDDD1', '198.51.100.20');
    expect(await finds('link-ann', hers, 15)).toEqual(SHOWN);
    // Moved to Ben, with a link of his.
    await set('invoices', 15, { client_id: 2, link_token: 'AAAABBBBCCCCDDD2', link_email: 'ben@x.test' });
    await openLink('link-ben', 'AAAABBBBCCCCDDD2', '198.51.100.21');
    expect(await finds('link-ben', hers, 15)).toEqual(HIDDEN);
    const his = await draw(15, 'invoice', true);
    expect(his.id).not.toBe(hers.id);
    expect(await finds('link-ben', his, 15)).toEqual(SHOWN);
    // A new link for another address is another reader's, though the row still names Ben.
    await set('invoices', 15, { link_token: 'AAAABBBBCCCCDDD3', link_email: 'cat@x.test' });
    await openLink('link-cat', 'AAAABBBBCCCCDDD3', '198.51.100.22');
    expect(await finds('link-cat', his, 15)).toEqual(HIDDEN);
    // The same link with its address corrected, and a new code for the same address, are his still.
    await set('invoices', 15, { link_token: 'AAAABBBBCCCCDDD2', link_email: 'ben@y.test' });
    await openLink('link-ben', 'AAAABBBBCCCCDDD2', '198.51.100.24');
    expect(await finds('link-ben', his, 15)).toEqual(SHOWN);
    await set('invoices', 15, { link_token: 'AAAABBBBCCCCDDD4', link_email: 'ben@x.test' });
    await openLink('link-ben', 'AAAABBBBCCCCDDD4', '198.51.100.23');
    expect(await finds('link-ben', his, 15)).toEqual(SHOWN);
    // Neither the address nor the code is kept as it is.
    expect(JSON.stringify((await documentsRepo(h.meta).findById(his.id))!.claim)).not.toMatch(/ben@x\.test|AAAABBBBCCCCDDD2/);
  });

  it.skipIf(!reachable)('by a link a client shared: closed once the row is another client’s, though the code is the same', async () => {
    const shared = await h.serve('share');
    try {
      const open = async (token: string, ip: string) => {
        const res = await shared.call('POST', '/claim/token', { payload: { token }, ip });
        expect(res.statusCode, res.body).toBe(200);
        return (res.json() as { data: { session: string } }).data.session;
      };
      const opens = async (code: string, ip: string, id: string) => {
        const as = { session: await open(code, ip) };
        const list = (await shared.call('GET', '/documents', as)).json() as { data: { id: string }[] };
        return [list.data.some((one) => one.id === id), (await shared.call('GET', `/documents/${id}/content`, as)).statusCode];
      };
      await put(18, { share_token: 'AAAABBBBCCCCDDE1' });
      const hers = await draw(18);
      expect(await opens('AAAABBBBCCCCDDE1', '198.51.100.30', hers.id)).toEqual([true, 200]);
      await set('invoices', 18, { client_id: 2 });
      expect(await opens('AAAABBBBCCCCDDE1', '198.51.100.31', hers.id)).toEqual([false, 404]);
      const his = await draw(18, 'invoice', true);
      expect(await opens('AAAABBBBCCCCDDE1', '198.51.100.32', his.id)).toEqual([true, 200]);
      await set('invoices', 18, { share_token: 'AAAABBBBCCCCDDE2' });
      expect(await opens('AAAABBBBCCCCDDE2', '198.51.100.33', his.id)).toEqual([true, 200]);
    } finally {
      await shared.close();
    }
  });

  it.skipIf(!reachable)('of a row that names its person by an address: theirs however the row writes it, where the database finds it for them', async () => {
    const scope = compileScope({
      version: 1,
      side: 'customer',
      timezone: 'UTC',
      claim: { strategy: 'lookup', ref: 'clients', match: ['email'] },
      resources: [
        { ref: 'clients', table: h.realId('clients')!, actions: ['read'], expose: ['id'], claim: { column: 'email' } },
        { ref: 'invoices', table: h.realId('invoices')!, actions: ['read'], expose: ['id'], claim: { column: 'link_email', ref: 'clients' } },
      ],
    } as never);
    const holders = createDocumentHolders({ meta: h.meta, manager: h.manager, resolver: { resolveId: async () => ({ connectionId: h.connectionId, scope }) } as never });
    await put(17, { link_email: 'Ann@X.test' });
    const profile = profiles.find((p) => p.kind === 'invoice')!;
    const outcome = await renderDocument({ ...h.pipeline, holders }, { profileId: profile.id, pk: { id: 17 }, actorKind: 'user' });
    if (outcome.status !== 'rendered') throw new Error('not drawn');
    const shownTo = async (holder: string) => await holders.drawnFor({ scope, resource: scope.byRef.get('invoices')!, holder, profile, document: outcome.document });
    const found = await h.rows(`select id from ${t('invoices')} where id = 17 and link_email = 'ann@x.test'`);
    expect(found).toHaveLength(dialect === 'mysql' ? 1 : 0);
    expect([await shownTo('Ann@X.test'), await shownTo('ann@x.test'), await shownTo('ben@x.test')]).toEqual([true, dialect === 'mysql', false]);
    // The address is that person's key here, and no more readable for it.
    expect(JSON.stringify(outcome.document.claim)).not.toMatch(/ann@x\.test/i);
  });

  it.skipIf(!reachable)('one read while the row changed hands is nobody’s', async () => {
    await put(16);
    const pipeline = {
      ...h.pipeline,
      readSource: async (...args: Parameters<typeof h.pipeline.readSource>) => {
        const read = await h.pipeline.readSource(...args);
        await set('invoices', 16, { client_id: 2 });
        return read;
      },
    };
    const outcome = await renderDocument(pipeline, { profileId: profiles.find((p) => p.kind === 'invoice')!.id, pk: { id: 16 }, actorKind: 'user' });
    if (outcome.status !== 'rendered') throw new Error('not drawn');
    expect(await finds('ben', outcome.document, 16)).toEqual(HIDDEN);
    expect(await finds('ann', outcome.document, 16)).toEqual(HIDDEN);
  });

  describe('drawn before whom it was for was kept', () => {
    it.skipIf(!reachable)('stays with the person it was always for: unchanged, paid, voided, and after they were renamed', async () => {
      await put(20);
      const hers = await older(await draw(20));
      expect(await finds('ann', hers, 20)).toEqual(SHOWN);
      await set('invoices', 20, { status: 'void', total: '1.00' });
      await logged('invoices', 20, { status: 'sent', total: '100.00' }, { status: 'void', total: '1.00' }, hers.createdAt + LATER);
      expect(await finds('ann', hers, 20)).toEqual(SHOWN);
      await set('clients', 1, { company: 'Ann & Daughters' });
      await logged('clients', 1, { company: 'Ann Ltd' }, { company: 'Ann & Daughters' }, hers.createdAt + 2 * LATER);
      expect(await finds('ann', hers, 20)).toEqual(SHOWN);
      await set('clients', 1, { company: 'Ann Ltd' });
      await logged('clients', 1, { company: 'Ann & Daughters' }, { company: 'Ann Ltd' }, hers.createdAt + 3 * LATER);
    });

    it.skipIf(!reachable)('does not open once the log says the row was another’s, or a draft', async () => {
      await put(21);
      const hers = await older(await draw(21));
      await set('invoices', 21, { client_id: 3 });
      await logged('invoices', 21, { client_id: 1 }, { client_id: 3 }, hers.createdAt + LATER);
      expect(await finds('cat', hers, 21)).toEqual(HIDDEN);
      const cats = await ask('cat', 21);
      expect([cats.status, cats.document.id === hers.id]).toEqual([201, false]);

      await put(22, { status: 'draft', issued_on: null });
      const draft = await older(await draw(22));
      await set('invoices', 22, { status: 'sent', issued_on: '2026-01-20' });
      await logged('invoices', 22, { status: 'draft', issued_on: null }, { status: 'sent', issued_on: '2026-01-20' }, draft.createdAt + LATER);
      expect(await finds('ann', draft, 22)).toEqual(HIDDEN);
    });

    it.skipIf(!reachable)('does not open when it prints somebody else and no change says why', async () => {
      await put(23);
      const hers = await older(await draw(23));
      await set('invoices', 23, { client_id: 2 });
      expect(await finds('ben', hers, 23)).toEqual(HIDDEN);
    });

    it.skipIf(!reachable)("a receipt, which prints nobody: theirs by the log, and nobody's once its invoice moved or many rows changed at once", async () => {
      await put(24);
      await h.sql(`insert into ${t('payments')} (id, invoice_id, client_id, amount, paid_on) values (240, 24, 1, '10.00', '2026-02-01')`);
      const receipt = await older(await draw(240, 'receipt'));
      expect(await finds('ann', receipt, 240, RECEIPTS)).toEqual(SHOWN);
      await set('invoices', 24, { client_id: 2 });
      await logged('invoices', 24, { client_id: 1 }, { client_id: 2 }, receipt.createdAt + LATER);
      expect(await finds('ben', receipt, 240, RECEIPTS)).toEqual(HIDDEN);

      await put(25);
      await h.sql(`insert into ${t('payments')} (id, invoice_id, client_id, amount, paid_on) values (250, 25, 1, '10.00', '2026-02-01')`);
      const [invoice, other] = [await older(await draw(25)), await older(await draw(250, 'receipt'))];
      expect(await finds('ann', other, 250, RECEIPTS)).toEqual(SHOWN);
      // Written now, long after the drawing: the log is read on from where it was last read to.
      await auditRepo(h.meta).append(
        { actorKind: 'user', actorLabel: 'desk', category: 'data', action: 'record.bulk-update', connectionId: h.connectionId, changes: { after: { table: h.realId('invoices')!, count: 3 } } } as never,
      );
      expect(await finds('ann', other, 250, RECEIPTS)).toEqual(HIDDEN);
      // What it prints says whose it is, whatever the log leaves open.
      expect(await finds('ann', invoice, 25)).toEqual(SHOWN);
      // Asked for again, the receipt is drawn anew, and is hers.
      const again = await draw(250, 'receipt', true);
      expect(again.id).not.toBe(other.id);
      expect([other.number, again.number]).toEqual([expect.any(String), other.number]);
      expect(await finds('ann', again, 250, RECEIPTS)).toEqual(SHOWN);
    });

    it.skipIf(!reachable)('a change of many rows hides a receipt only where it may have moved what the entry asks about', async () => {
      const many = async (action: string, after: Values) =>
        await auditRepo(h.meta).append({ actorKind: 'user', actorLabel: 'desk', category: 'data', action, connectionId: h.connectionId, changes: { after: { table: h.realId('invoices')!, ...after } } } as never);
      const receipt = async (id: number) => {
        await put(id);
        await h.sql(`insert into ${t('payments')} (id, invoice_id, client_id, amount, paid_on) values (${String(id)}0, ${String(id)}, 1, '10.00', '2026-02-01')`);
        const document = await older(await draw(id * 10, 'receipt'));
        // Drawn now, after every entry the tests before this one wrote.
        await h.meta.db.updateTable('adminium_documents').set({ createdAt: Date.now() + 1 }).where('id', '=', document.id).execute();
        await h.meta.db.updateTable('adminium_audit_log').set({ createdAt: Date.now() + 1 }).where('entityId', '=', `${String(id)}0`).execute();
        await new Promise((done) => setTimeout(done, 10));
        return async () => await finds('ann', document, id * 10, RECEIPTS);
      };
      const first = await receipt(26);
      await many('record.bulk-update', { succeeded: 3, columns: ['balance', 'total'] });
      await many('record.undo', { restored: 3, columns: ['total'] });
      await many('record.import', { inserted: 3, updated: 3, columns: ['total'] });
      // One that only added rows moved none, also as an entry said it before the columns were named.
      await many('record.import', { inserted: 5, updated: 0 });
      expect(await first()).toEqual(SHOWN);
      await many('record.bulk-update', { succeeded: 3, columns: ['client_id'] });
      expect(await first()).toEqual(HIDDEN);
      const second = await receipt(27);
      expect(await second()).toEqual(SHOWN);
      // What the entry's own filter asks about.
      await many('record.import', { inserted: 0, updated: 2, columns: ['status'] });
      expect(await second()).toEqual(HIDDEN);
    });
  });
});

/*
 * An order nobody signed in for: no person stands on it, and its own link is
 * the one way to it. The address was typed wrong and the office corrects it.
 * The document that names the wrong one is nobody's then, and whoever opens
 * the link and asks has a new one at once, under the same number.
 */
describe.each(LEGS)("a guest's document once the office corrected their address, on %s", (dialect, reachable) => {
  let h: StudioHarness;
  let door: Served;
  let profile: DocumentProfile;
  let visitors = 0;
  const invoices = () => h.real('invoices');

  const open = async (token: string): Promise<string> => {
    visitors += 1;
    const res = await door.call('POST', '/claim/token', { payload: { token }, ip: `198.51.100.${String(100 + visitors)}` });
    expect(res.statusCode, res.body).toBe(200);
    return (res.json() as { data: { session: string } }).data.session;
  };
  const opens = async (session: string, id: string) => (await door.call('GET', `/documents/${id}/content`, { session })).statusCode;
  const ask = async (session: string, id: number) => {
    const config = await door.call('GET', '/config', { session });
    const ref = Object.keys((config.json() as { data: { refs: Record<string, unknown> } }).data.refs).find((name) => name.startsWith('studio_invoices'))!;
    const res = await door.call('POST', '/documents/render', { session, payload: { ref, id, kind: 'invoice' } });
    return { status: res.statusCode, document: (res.json() as { data: { id: string; number: string | null } }).data };
  };
  const draw = async (id: number, reuse = false): Promise<DocumentRow> => {
    const outcome = await renderDocument(h.pipeline, { profileId: profile.id, pk: { id }, actorKind: 'user', reuse });
    if (outcome.status !== 'rendered') throw new Error(`not drawn: ${JSON.stringify(outcome)}`);
    return outcome.document;
  };

  beforeAll(async () => {
    if (!reachable) return;
    const made = manifest();
    const invoiced = (made['requiredSchema'] as { tables: { ref: string; columns: Values[] }[] }).tables.find((table) => table.ref === 'invoices')!;
    invoiced.columns = invoiced.columns.map((column) => (column['ref'] === 'client_id' ? { ...column, nullable: true } : column));
    // The bill names whoever ordered by what they typed.
    (made['documents'] as { kind: string; mapping: Values }[]).find((one) => one.kind === 'invoice')!.mapping['clientName'] = { column: 'link_email' };
    h = await installStudio(dialect, made);
    profile = (await documentProfilesRepo(h.meta).listOwnedBy(h.connectionId, 'studio')).find((one) => one.kind === 'invoice')!;
    door = await h.serve('link');
  }, 180_000);

  afterAll(async () => {
    if (!reachable) return;
    await door.close();
    await h.close();
  });

  it.skipIf(!reachable).each([
    ['by the same link', 31, 'AAAABBBBCCCCDDA1', 'AAAABBBBCCCCDDA1', false],
    ['by a new link', 32, 'AAAABBBBCCCCDDA2', 'AAAABBBBCCCCDDB2', false],
    ['by the same link, for a document from before whom it was for was kept', 33, 'AAAABBBBCCCCDDA3', 'AAAABBBBCCCCDDA3', true],
    ['by a new link, for a document from before whom it was for was kept', 34, 'AAAABBBBCCCCDDA4', 'AAAABBBBCCCCDDB4', true],
  ] as const)('they have one for the asking: %s', async (_how, id, code, codeNow, before) => {
    await h.sql(`insert into ${invoices()} (id, number, status, issued_on, total, currency, link_token, link_email) values (${String(id)}, 'INV-${String(id)}', 'sent', '2026-01-15', '100.00', 'EUR', '${code}', 'gina@x.tset')`);
    const first = await draw(id);
    expect(await opens(await open(code), first.id)).toBe(200);
    if (before) await h.meta.db.updateTable('adminium_documents').set({ claim: null }).where('id', '=', first.id).execute();

    await h.sql(`update ${invoices()} set link_email = 'gina@x.test', link_token = '${codeNow}' where id = ${String(id)}`);
    const session = await open(codeNow);
    expect(await opens(session, first.id)).toBe(404);
    const asked = await ask(session, id);
    expect([asked.status, asked.document.id === first.id, asked.document.number]).toEqual([201, false, first.number]);
    expect(await opens(session, asked.document.id)).toBe(200);
    // Asked again, the same one; and what the office draws opens as well.
    expect((await ask(session, id)).document.id).toBe(asked.document.id);
    const sentAgain = await draw(id);
    expect(sentAgain.number).toBe(first.number);
    expect(await opens(session, sentAgain.id)).toBe(200);
  });
});

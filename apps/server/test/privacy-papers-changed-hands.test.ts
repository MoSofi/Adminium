// SPDX-License-Identifier: MIT
/**
 * A person's data holds the papers drawn for them, whoever the row belongs to
 * now, on every engine: an invoice drawn for Ann and moved to Ben is in her
 * download and not in his, and nothing says it stays of him after an erasure.
 */
import { auditRepo, documentProfilesRepo, packJson, type DocumentProfile } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createConsentService } from '../src/consent/index.js';
import { renderDocument } from '../src/documents/render.js';
import { drawnForThem, documentIsTheirs, type Named } from '../src/privacy/meta-sources.js';
import { findPerson } from '../src/privacy/sources.js';
import { whatStays } from '../src/privacy/what-stays.js';
import { installStudio, studioManifest, type StudioHarness } from './app-documents.helpers.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

type Values = Record<string, unknown>;

describe('whom a paper was drawn for, by its row then and what it prints', () => {
  const ben: Named = { address: 'ben@x.test', name: 'Ben', also: new Set(['ben co']) };
  const says = (fields: Values, on: 'alone' | 'none', was: 'theirs' | 'others' | 'unknown') => drawnForThem({ fields }, ben, on, was, documentIsTheirs({ fields }, ben, on));
  it.each([
    ['their row then, in another name: they were renamed', { customerName: 'Benny' }, 'theirs', true, true],
    ["somebody else's then", { customerName: 'Ann Ltd' }, 'others', false, false],
    ["somebody else's then, of the same name", { customerName: 'Ben' }, 'others', null, false],
    ["somebody else's then, and made out to their address", { customerName: 'Ann Ltd', customerEmail: 'ben@x.test' }, 'others', true, true],
    ['nobody can say, in another name', { customerName: 'Ann Ltd' }, 'unknown', null, false],
    ['nobody can say, in their name', { customerName: 'Ben' }, 'unknown', true, null],
    ['nobody can say, made out to their company', { customerName: 'Ben Co' }, 'unknown', true, false],
    ['nobody can say, and it prints nobody', { total: 1 }, 'unknown', true, false],
  ] as const)('%s', (_why, fields, was, alone, none) => {
    expect([says(fields, 'alone', was), says(fields, 'none', was)]).toEqual([alone, none]);
  });
});

describe.each(LEGS)('the papers in a person’s data, on %s', (dialect, reachable) => {
  let h: StudioHarness;
  let profiles: DocumentProfile[];
  const t = (ref: string) => h.real(ref);
  const quoted = (value: unknown) => (value === null ? 'null' : typeof value === 'number' ? String(value) : `'${String(value)}'`);
  const put = async (id: number, values: Values = {}) => {
    const row: Values = { id, client_id: 1, number: `INV-${String(id)}`, status: 'sent', issued_on: '2026-01-15', total: '100.00', currency: 'EUR', ...values };
    await h.sql(`insert into ${t('invoices')} (${Object.keys(row).join(', ')}) values (${Object.values(row).map(quoted).join(', ')})`);
  };
  const set = async (ref: string, id: number, values: Values) =>
    await h.sql(`update ${t(ref)} set ${Object.entries(values).map(([column, value]) => `${column} = ${quoted(value)}`).join(', ')} where id = ${String(id)}`);
  const LATER = 60_000;
  const logged = async (ref: string, id: number, before: Values, after: Values, at: number) =>
    await auditRepo(h.meta).append(
      { actorKind: 'user', actorLabel: 'desk', category: 'data', action: 'record.update', connectionId: h.connectionId, entity: { connectionId: h.connectionId, table: h.realId(ref)!, pk: { id }, label: `#${String(id)}` }, changes: { before, after } } as never,
      at,
    );
  /** The office draws the row's paper; `before`: as one from before whom it was for was kept. */
  const draw = async (id: number, options: { before?: boolean; kind?: string; prints?: Values } = {}) => {
    const outcome = await renderDocument(h.pipeline, { profileId: profiles.find((p) => p.kind === (options.kind ?? 'invoice'))!.id, pk: { id }, actorKind: 'user', reuse: false });
    if (outcome.status !== 'rendered') throw new Error(`not drawn: ${JSON.stringify(outcome)}`);
    const { document } = outcome;
    // The stand-in add-on calls the client otherwise than the real one does.
    const { clientName, ...fields } = (document.subject?.['fields'] ?? {}) as Values;
    const subject = { ...document.subject, fields: { ...fields, ...(clientName === undefined ? {} : { customerName: clientName }), ...options.prints } };
    await h.meta.db
      .updateTable('adminium_documents')
      .set({ subject: packJson(subject), ...(options.before === true ? { claim: null } : {}) })
      .where('id', '=', document.id)
      .execute();
    return document;
  };
  const data = async (who: string) => await findPerson({ meta: h.meta, manager: h.manager, consent: createConsentService({ meta: h.meta, secret: TEST_SECRET }), secret: TEST_SECRET } as never, `${who}@x.test`);
  /** What somebody's data says of a paper: in it with its file, named for a look, or not there. */
  const has = async (who: string, document: { id: string; fileId: string | null; htmlFileId?: string | null }) => {
    const { sources, unsure } = await data(who);
    const keys = (of: typeof sources, id: string) => of.find((one) => one.id === id)?.keys ?? [];
    const files = [document.fileId, document.htmlFileId ?? null].filter((id): id is string => id !== null);
    expect(files.length).toBeGreaterThan(0);
    const [paper, file] = [keys(sources, 'documents').includes(document.id), files.every((id) => keys(sources, 'files').includes(id))];
    expect(file, 'a file goes with its paper').toBe(paper);
    if (!paper) expect(files.some((id) => keys(sources, 'files').includes(id))).toBe(false);
    return paper ? 'theirs' : keys(unsure, 'documents-unsure').includes(document.id) ? 'to look at' : 'no';
  };
  const both = async (document: Awaited<ReturnType<typeof draw>>) => [await has('ann', document), await has('ben', document)];

  beforeAll(async () => {
    if (!reachable) return;
    const made = studioManifest();
    made['compatibility'] = { minAdminiumVersion: '0.4.0' };
    // Kept by law: the rows that point at a person are read as theirs.
    for (const table of (made['requiredSchema'] as { tables: Values[] }).tables) if (['invoices', 'payments'].includes(String(table['ref']))) table['keep'] = { law: 'tax' };
    made['people'] = [{ table: 'clients', kind: 'people', email: 'email', name: 'name' }];
    h = await installStudio(dialect, made);
    await h.sql(`insert into ${t('clients')} (id, email, name, company) values (1, 'ann@x.test', 'Ann', 'Ann Ltd'), (2, 'ben@x.test', 'Ben', 'Ben Co'), (3, 'cat@x.test', 'Cat', 'Ann Ltd')`);
    profiles = await documentProfilesRepo(h.meta).listOwnedBy(h.connectionId, 'studio');
  }, 180_000);
  afterAll(async () => {
    if (reachable) await h.close();
  });

  it.skipIf(!reachable)('drawn for one and moved to another: in the download of the first, and nothing of it stays of the second', async () => {
    const stays = async (who: string) => (await whatStays(h.meta, await data(who), true)).find((one) => one.kind === 'documents')?.count ?? 0;
    const [anns, bens] = [await stays('ann'), await stays('ben')];
    await put(10);
    const paper = await draw(10);
    expect(await both(paper)).toEqual(['theirs', 'no']);
    await set('invoices', 10, { client_id: 2 });
    expect(await both(paper)).toEqual(['theirs', 'no']);
    // What the new one is given is his, and only his.
    const his = await draw(10);
    expect(await both(his)).toEqual(['no', 'theirs']);
    expect([(await stays('ann')) - anns, (await stays('ben')) - bens]).toEqual([1, 1]);
    // Somebody whose company is called the same has neither.
    expect([await has('cat', paper), await has('cat', his)]).toEqual(['no', 'no']);
  });

  it.skipIf(!reachable)('of a person renamed since, or whose company is called otherwise: theirs still', async () => {
    await put(11);
    const [kept, older] = [await draw(11), await draw(11, { before: true })];
    await set('clients', 1, { name: 'Anna', company: 'Anna & Daughters' });
    await logged('clients', 1, { name: 'Ann', company: 'Ann Ltd' }, { name: 'Anna', company: 'Anna & Daughters' }, older.createdAt + LATER);
    try {
      expect([await both(kept), await both(older)]).toEqual([['theirs', 'no'], ['theirs', 'no']]);
    } finally {
      await set('clients', 1, { name: 'Ann', company: 'Ann Ltd' });
    }
  });

  it.skipIf(!reachable)('from before whom it was for was kept: by the log, and to look at where it cannot say', async () => {
    await put(12);
    const moved = await draw(12, { before: true });
    expect(await both(moved)).toEqual(['theirs', 'no']);
    await set('invoices', 12, { client_id: 2 });
    // No change in the log says so, and it prints somebody else.
    expect(await both(moved)).toEqual(['no', 'to look at']);
    await logged('invoices', 12, { client_id: 1 }, { client_id: 2 }, moved.createdAt + LATER);
    expect(await both(moved)).toEqual(['theirs', 'no']);

    // The log no longer reaches back to the drawing.
    await put(13, { client_id: 2 });
    const [anothers, his, nobodys] = [await draw(13, { before: true, prints: { customerName: 'Ann Ltd' } }), await draw(13, { before: true }), await draw(13, { before: true, prints: { customerName: null } })];
    await h.meta.db.deleteFrom('adminium_audit_log').where('entityTable', '=', h.realId('invoices')!).where('entityId', '=', '13').execute();
    expect([await has('ben', anothers), await has('ben', his), await has('ben', nobodys)]).toEqual(['to look at', 'theirs', 'theirs']);
  });

  it.skipIf(!reachable)("a receipt goes with its payment's invoice as it was", async () => {
    await put(14);
    await h.sql(`insert into ${t('payments')} (id, invoice_id, client_id, amount, paid_on) values (140, 14, 1, '10.00', '2026-02-01')`);
    const [kept, older] = [await draw(140, { kind: 'receipt' }), await draw(140, { kind: 'receipt', before: true })];
    expect([await both(kept), await both(older)]).toEqual([['theirs', 'no'], ['theirs', 'no']]);
    await set('payments', 140, { client_id: 2 });
    await logged('payments', 140, { client_id: 1 }, { client_id: 2 }, older.createdAt + LATER);
    // It prints nobody: the log says whose the older one was.
    expect([await both(kept), await both(older)]).toEqual([['theirs', 'no'], ['theirs', 'no']]);
  });

  it.skipIf(!reachable)('of a row two people are on: by what it prints, as before', async () => {
    await put(15, { referrer_id: 2 });
    const [toAnn, silent] = [await draw(15, { prints: { customerName: 'Ann', customerEmail: 'ann@x.test' } }), await draw(15, { prints: { customerName: null } })];
    expect([await both(toAnn), await both(silent)]).toEqual([['theirs', 'no'], ['to look at', 'to look at']]);
  });
});

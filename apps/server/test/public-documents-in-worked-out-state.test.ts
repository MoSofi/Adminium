// SPDX-License-Identifier: MIT
/**
 * A document that opens in a state Adminium works out itself: an invoice once
 * its payments come to a sum. No change of that sum is in the log of changes,
 * so a document from before a drawing kept whom it was for opens to nobody by
 * itself; asked for, it is drawn anew.
 */
import { DOCUMENTS_WHEN_FLOOR } from '@adminium/manifest';
import { documentProfilesRepo, type DocumentProfile, type DocumentRow } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderDocument } from '../src/documents/render.js';
import { installStudio, studioManifest, type StudioHarness } from './app-documents.helpers.js';
import { LEGS, writerFor } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).DOCUMENTS_WHEN_FLOOR }));

type Served = Awaited<ReturnType<StudioHarness['serve']>>;
type Values = Record<string, unknown>;

const PAID = { kind: 'invoice', when: { paid_sum: [10] } };

/** The studio whose clients open an invoice's document once 10.00 is paid of it. */
function manifest(): Record<string, unknown> {
  const made = studioManifest();
  made['compatibility'] = { minAdminiumVersion: DOCUMENTS_WHEN_FLOOR };
  const tables = (made['requiredSchema'] as { tables: { ref: string; columns: Values[] }[] }).tables;
  tables.find((table) => table.ref === 'invoices')!.columns.push(
    { ref: 'paid_sum', type: 'decimal', scale: 2, default: 0, rules: { rollup: { from: 'payments', via: 'invoice_id', sum: 'amount' } } },
  );
  const entries = made['publicAccess'] as Values[];
  entries[1] = { ...entries[1], documents: [PAID] };
  return made;
}

describe.each(LEGS)('a document that opens by a sum Adminium works out, on %s', (dialect, reachable) => {
  let h: StudioHarness;
  let served: Served;
  let profiles: DocumentProfile[];
  let visitors = 0;
  const t = (ref: string) => h.real(ref);
  const put = async (id: number, status: string) =>
    await h.sql(
      `insert into ${t('invoices')} (id, client_id, number, status, issued_on, total, currency) values (${String(id)}, 1, 'INV-${String(id)}', '${status}', '2026-01-15', '100.00', 'EUR')`,
    );
  const profileOf = (kind: string) => profiles.find((one) => one.kind === kind)!;
  const draw = async (id: number, kind = 'invoice', reuse = false): Promise<DocumentRow> => {
    const outcome = await renderDocument(h.pipeline, { profileId: profileOf(kind).id, pk: { id }, actorKind: 'user', reuse });
    if (outcome.status !== 'rendered') throw new Error(`not drawn: ${JSON.stringify(outcome)}`);
    return outcome.document;
  };
  /** Ann, signed in. */
  interface Way {
    door: Served;
    session: string;
    ref: string;
  }
  const signedIn = async (ref = 'studio_invoices_claimed'): Promise<Way> => ({ door: served, session: await served.claim('ann@x.test', `198.51.100.${String((visitors += 1))}`), ref });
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
  beforeAll(async () => {
    if (!reachable) return;
    h = await installStudio(dialect, manifest());
    await h.sql(`insert into ${t('clients')} (id, email, name, company) values (1, 'ann@x.test', 'Ann', 'Ann Ltd'), (2, 'ben@x.test', 'Ben', 'Ben Co')`);
    profiles = await documentProfilesRepo(h.meta).listOwnedBy(h.connectionId, 'studio');
    served = await h.serve();
  }, 180_000);

  afterAll(async () => {
    if (!reachable) return;
    await served.close();
    await h.close();
  });

  it.skipIf(!reachable)('drawn before it was paid, and paid since: the office’s, also one from before this was kept; theirs is drawn anew under the same number', async () => {
    const way = await signedIn();
    const w = await writerFor(h as never);
    for (const [id, old] of [[30, true], [31, false]] as const) {
      await put(id, 'sent');
      const unpaid = old ? await older(await draw(id)) : await draw(id);
      expect(await finds(way, unpaid)).toEqual(HIDDEN);
      await w.create('payments', { id: 300 + id, invoice_id: id, client_id: 1, amount: '10.00', paid_on: '2026-02-01' });
      expect(await finds(way, unpaid)).toEqual(HIDDEN);
      const theirs = await ask(way, id);
      expect([theirs.status, theirs.document!.id === unpaid.id, theirs.document!.number]).toEqual([201, false, unpaid.number]);
      expect(await finds(way, theirs.document!)).toEqual(SHOWN);
    }
  });
});

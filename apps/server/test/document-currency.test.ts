// SPDX-License-Identifier: MIT
/**
 * The currency a customer's invoice, receipt and statement are in: the one
 * the record is paid in, as the app says it — fixed, a column of any name, a
 * setting — then the row's own `currency`, then the connection's. Where
 * nobody said one, the paper says that, and is never put in dollars.
 */
import { connectionsRepo, documentProfilesRepo, payableProfilesRepo, type DocumentProfile, type PayableMapping } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { renderDocument, renderIntent } from '../src/documents/render.js';
import { installStudio, studioManifest, type StudioHarness } from './app-documents.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

/** The studio, whose invoices name what they are paid in under a name of their own. */
function manifest(): Record<string, unknown> {
  const app = studioManifest();
  const tables = (app['requiredSchema'] as { tables: { ref: string; columns: Record<string, unknown>[] }[] }).tables;
  tables.find((one) => one.ref === 'invoices')!.columns.push({ ref: 'paid_in', type: 'text', maxLength: 3, nullable: true });
  return app;
}

describe.each(LEGS)('the currency of a document on %s', (dialect, reachable) => {
  let h: StudioHarness;
  let profiles: DocumentProfile[];
  const t = (ref: string) => h.real(ref);
  beforeAll(async () => {
    if (!reachable) return;
    h = await installStudio(dialect, manifest());
    profiles = await documentProfilesRepo(h.meta).listOwnedBy(h.connectionId, 'studio');
    await h.sql(`insert into ${t('clients')} (id, email, name, company) values (1, 'ann@x.test', 'Ann', 'Ann Studio Ltd')`);
    await h.sql(
      `insert into ${t('invoices')} (id, client_id, number, status, issued_on, total, currency, paid_in) values ` +
        "(1, 1, 'INV-1', 'sent', '2026-02-01', '1200', null, null), (2, 1, 'INV-2', 'sent', '2026-02-01', '1200', 'JPY', null), (3, 1, 'INV-3', 'sent', '2026-02-01', '1200', null, 'jpy')",
    );
    const no = dialect === 'postgres' ? 'false' : '0';
    await h.sql(`insert into ${t('payments')} (id, invoice_id, client_id, amount, voided, paid_on) values (1, 1, 1, '1200', ${no}, '2026-02-02'), (2, 2, 1, '1200', ${no}, '2026-02-02'), (3, 3, 1, '1200', ${no}, '2026-02-02')`);
    await h.sql(`insert into ${t('requests')} (id, client_id, note) values (1, 1, 'CHF')`);
  }, 120_000);
  afterAll(async () => {
    if (reachable) await h.close();
  });

  /** The currency printed, and the sum in its smallest unit. */
  const drawn = async (kind: 'invoice' | 'receipt' | 'statement', id: number): Promise<[unknown, unknown]> => {
    const out = await renderDocument(h.pipeline, { profileId: profiles.find((one) => one.kind === kind)!.id, pk: { id } });
    expect(out.status).toBe('rendered');
    const { subject } = h.drawn.at(-1)!;
    const fields = subject['fields'] as Record<string, unknown>;
    return [subject['currency'], fields[{ invoice: 'total', receipt: 'amount', statement: 'documentsTotal' }[kind]]];
  };
  const connection = (currency: string | null) => connectionsRepo(h.meta, { encrypt: (v: string) => v, decrypt: (v: string) => v } as never).update(h.connectionId, { currency } as never);
  /** The invoices as something paid in this currency, their payments landing in the app's own table. */
  const paidIn = async (currency: PayableMapping['currency'] | null) => {
    const repo = payableProfilesRepo(h.meta);
    for (const one of await repo.list(h.connectionId)) await repo.remove(one.id);
    if (currency === null) return;
    const mapping = {
      label: 'number', amount: { column: 'total', unit: null }, currency, due: { column: 'balance' }, status: null, customerEmail: null, customerCountry: null, pageFields: [],
      payments: { kind: 'table', table: h.realId('payments')!, link: 'invoice_id', amount: 'amount', date: 'paid_on', method: { column: 'method', values: {} }, note: null, voided: 'voided', reference: 'reference' },
    } as PayableMapping;
    expect(await repo.create({ connectionId: h.connectionId, tableName: h.realId('invoices')!, mapping, ownerApp: null, createdBy: null })).not.toBeNull();
  };

  it.skipIf(!reachable)('an invoice paid in a fixed currency is in it, and so are its receipt and the statement, whatever the connection has', async () => {
    await paidIn({ fixed: 'JPY' });
    for (const own of [null, 'USD']) {
      await connection(own);
      expect([await drawn('invoice', 1), await drawn('receipt', 1), (await drawn('statement', 1))[0]]).toEqual([['JPY', 1200], ['JPY', 1200], 'JPY']);
    }
  });

  it.skipIf(!reachable)('a column of another name, and one of the settings, say it as well', async () => {
    await connection('USD');
    await paidIn({ column: 'paid_in' });
    expect([await drawn('invoice', 3), await drawn('receipt', 3)]).toEqual([['JPY', 1200], ['JPY', 1200]]);
    await paidIn({ setting: { table: h.realId('requests')!, column: 'note' } });
    expect([await drawn('invoice', 1), await drawn('receipt', 1)]).toEqual([['CHF', 120000], ['CHF', 120000]]);
  });

  it.skipIf(!reachable)('with no payable: the row’s own currency, for its receipt too; else the connection’s', async () => {
    await paidIn(null);
    await connection('GBP');
    expect([await drawn('invoice', 2), await drawn('receipt', 2)]).toEqual([['JPY', 1200], ['JPY', 1200]]);
    expect([await drawn('invoice', 1), await drawn('receipt', 1)]).toEqual([['GBP', 120000], ['GBP', 120000]]);
  });

  it.skipIf(!reachable)('nobody said one: the document says so, and no dollar is printed', async () => {
    await paidIn(null);
    await connection(null);
    expect([await drawn('invoice', 1), await drawn('receipt', 1), (await drawn('statement', 1))[0]]).toEqual([['XXX', 120000], ['XXX', 120000], 'XXX']);
    // What every add-on's number format makes of it.
    expect(new Intl.NumberFormat('en-US', { style: 'currency', currency: 'XXX', minimumFractionDigits: 2 }).format(1200)).toBe('¤1,200.00');
    const made = await renderIntent(h.pipeline, { kind: 'receipt', fields: { amount: '12.50' }, collections: {}, connectionId: h.connectionId });
    expect([made.status, h.drawn.at(-1)!.subject['currency']]).toEqual(['rendered', 'XXX']);
  });
});

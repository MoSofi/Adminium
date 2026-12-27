// SPDX-License-Identifier: MIT
/**
 * The currency a customer's invoice, receipt and statement are in: the one
 * the record is paid in, as the app says it — fixed, a column of any name, a
 * setting — then the row's own `currency`, then what it was paid in, then the
 * connection's. Where nobody said one, its amounts are plain numbers, and
 * staff are told why beside it.
 */
import { connectionsRepo, documentProfilesRepo, keptPaymentsRepo, payableProfilesRepo, paymentAttemptsRepo, rolesRepo, usersRepo, type DocumentProfile, type PayableMapping } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { renderDocument, renderEphemeral, renderIntent } from '../src/documents/render.js';
import { documentRoutes } from '../src/routes/documents/index.js';
import { installStudio, studioManifest, type StudioHarness } from './app-documents.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

/** The studio, whose invoices name what they are paid in under a name of their own. */
function manifest(): Record<string, unknown> {
  const app = studioManifest();
  const tables = (app['requiredSchema'] as { tables: { ref: string; columns: Record<string, unknown>[] }[] }).tables;
  tables.find((one) => one.ref === 'invoices')!.columns.push({ ref: 'paid_in', type: 'text', maxLength: 3, nullable: true });
  tables.find((one) => one.ref === 'payments')!.columns.push({ ref: 'currency', type: 'text', maxLength: 3, nullable: true });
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
        "(1, 1, 'INV-1', 'sent', '2026-02-01', '1200', null, null), (2, 1, 'INV-2', 'sent', '2026-02-01', '1200', 'JPY', null), (3, 1, 'INV-3', 'sent', '2026-02-01', '1200', null, 'jpy'), (4, 1, 'INV-4', 'sent', '2026-02-01', '1200', null, null), (5, 1, 'INV-5', 'sent', '2026-02-01', '1200', null, null)",
    );
    const no = dialect === 'postgres' ? 'false' : '0';
    await h.sql(`insert into ${t('payments')} (id, invoice_id, client_id, amount, voided, paid_on) values (1, 1, 1, '1200', ${no}, '2026-02-02'), (2, 2, 1, '1200', ${no}, '2026-02-02'), (3, 3, 1, '1200', ${no}, '2026-02-02'), (4, 4, 1, '1200', ${no}, '2026-02-02'), (5, 5, 1, '1200', ${no}, '2026-02-02')`);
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
  const paidIn = async (currency: PayableMapping['currency'] | null, rows: { currency?: string } = {}) => {
    const repo = payableProfilesRepo(h.meta);
    for (const one of await repo.list(h.connectionId)) await repo.remove(one.id);
    if (currency === null) return;
    const mapping = {
      label: 'number', amount: { column: 'total', unit: null }, currency, due: { column: 'balance' }, status: null, customerEmail: null, customerCountry: null, pageFields: [],
      payments: { kind: 'table', table: h.realId('payments')!, link: 'invoice_id', amount: 'amount', date: 'paid_on', method: { column: 'method', values: {} }, note: null, voided: 'voided', reference: 'reference', ...rows },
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

  it.skipIf(!reachable)('a payment made for the record says it, where nothing else does', async () => {
    await connection(null);
    const payable = (id: number) => ({ kind: 'profile' as const, connectionId: h.connectionId, tableName: h.realId('invoices')!, rowKey: String(id) });
    const kept = keptPaymentsRepo(h.meta);
    const paidByHand = { provider: null, mode: 'live' as const, method: 'cash', methodNote: null, attemptId: null, approvalCode: null, cardLast4: null, note: null, paidOn: 1, recordedBy: 'Front desk', recordedByUser: null };
    // By hand…
    await paidIn(null);
    expect(await drawn('invoice', 4)).toEqual(['', 120000]);
    const row = await kept.insert({ ...paidByHand, payable: payable(4), number: 'P-4', amount: '1200', currency: 'GBP' } as never);
    expect([await drawn('invoice', 4), await drawn('receipt', 4)]).toEqual([['GBP', 120000], ['GBP', 120000]]);
    expect(await kept.void(row!.id, 'a mistake')).toBe(true);
    expect(await drawn('invoice', 4)).toEqual(['', 120000]);
    // …online…
    const attempts = paymentAttemptsRepo(h.meta);
    const attempt = (await attempts.create({ provider: 'payments-stripe', mode: 'live', accountId: 'acct', payable: payable(5), payableLabel: 'INV-5', amount: '1200', currency: 'JPY', linkId: null, nonce: `cur-${dialect}`.padEnd(22, 'x'), createdBy: null }))!;
    expect(await drawn('invoice', 5)).toEqual(['', 120000]);
    await attempts.move(attempt.id, 'open', { providerRef: `cs_cur_${dialect}` });
    await attempts.move(attempt.id, 'succeeded', { takenAmount: '1200', takenCurrency: 'JPY', paymentRef: `pi_cur_${dialect}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
    expect([await drawn('invoice', 5), await drawn('receipt', 5)]).toEqual([['JPY', 1200], ['JPY', 1200]]);
    // …and in the app's own payment rows, a void one apart.
    await paidIn({ connection: true }, { currency: 'currency' });
    expect(await drawn('invoice', 1)).toEqual(['', 120000]);
    await h.sql(`update ${t('payments')} set currency = 'chf' where id = 1`);
    expect(await drawn('invoice', 1)).toEqual(['CHF', 120000]);
    await h.sql(`update ${t('payments')} set voided = ${dialect === 'postgres' ? 'true' : '1'} where id = 1`);
    expect(await drawn('invoice', 1)).toEqual(['', 120000]);
    await h.sql(`update ${t('payments')} set currency = null, voided = ${dialect === 'postgres' ? 'false' : '0'} where id = 1`);
  });

  it.skipIf(!reachable)('a record in the connection’s dollars, for which the service took euros: its invoice and receipt stay in dollars', async () => {
    await paidIn({ connection: true });
    await connection('USD');
    const attempts = paymentAttemptsRepo(h.meta);
    const payable = { kind: 'profile' as const, connectionId: h.connectionId, tableName: h.realId('invoices')!, rowKey: '4' };
    const one = (await attempts.create({ provider: 'payments-stripe', mode: 'live', accountId: 'acct', payable, payableLabel: 'INV-4', amount: '1200.00', currency: 'USD', linkId: null, nonce: `other-${dialect}`.padEnd(22, 'x'), createdBy: null }))!;
    await attempts.move(one.id, 'open', { providerRef: `cs_other_${dialect}` });
    await attempts.move(one.id, 'succeeded', { takenAmount: '1100.00', takenCurrency: 'EUR', paymentRef: `pi_other_${dialect}`, paidWith: { method: 'card', label: 'Visa', delayed: false } });
    await attempts.move(one.id, 'recording', {});
    await attempts.move(one.id, 'record_refused', { problem: { code: 'CURRENCY_DIFFERS', message: 'The payment service took EUR; the record is in USD.' } });
    expect((await attempts.byId(one.id))!.state).toBe('record_refused');
    expect([await drawn('invoice', 4), await drawn('receipt', 4)]).toEqual([['USD', 120000], ['USD', 120000]]);
  });

  describe('nobody said one', () => {
    /** The staff's own routes over the studio. */
    const staff = async () => {
      const owner = (await usersRepo(h.meta).findByEmail('owner@test'))!;
      await rolesRepo(h.meta).assignToUser(owner.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
      const zod = await import('fastify-type-provider-zod');
      const app = (await import('fastify')).default();
      app.setValidatorCompiler(zod.validatorCompiler);
      app.setSerializerCompiler(zod.serializerCompiler);
      app.decorate('rbac', { meta: h.meta, require: () => async () => {} } as never);
      app.decorate('requireAuth', async () => {});
      app.addHook('onRequest', async (request) => {
        Object.assign(request, { user: { id: owner.id }, can: () => Promise.resolve(true) });
      });
      await app.register(documentRoutes({ meta: h.meta, storage: h.storage, runtime: h.pipeline.runtime, enqueue: () => Promise.resolve({ id: 'job_1' }) }), { prefix: '/api/v1' });
      await app.ready();
      return app;
    };
    const said = async (app: Awaited<ReturnType<typeof staff>>, url: string) => ((await app.inject({ method: 'GET', url: `/api/v1/documents${url}` })).json() as { noCurrency: boolean; profiles: { name: string; noCurrency: boolean }[] });

    it.skipIf(!reachable)('the amounts are plain numbers with their two decimals: no dollar, no sign, no code', async () => {
      await paidIn(null);
      await connection(null);
      expect([await drawn('invoice', 1), await drawn('receipt', 1), (await drawn('statement', 1))[0]]).toEqual([['', 120000], ['', 120000], '']);
      const made = await renderIntent(h.pipeline, { kind: 'receipt', fields: { amount: '12.50' }, collections: {}, connectionId: h.connectionId });
      expect([made.status, h.drawn.at(-1)!.subject['currency']]).toEqual(['rendered', '']);
    });

    it.skipIf(!reachable)('the document says so to staff until the connection has one, and never on the paper', async () => {
      await paidIn(null);
      await connection(null);
      const app = await staff();
      try {
        const bare = await renderDocument(h.pipeline, { profileId: profiles.find((one) => one.kind === 'invoice')!.id, pk: { id: 1 } });
        expect(h.drawn.at(-1)!.subject).not.toHaveProperty('noCurrency');
        const own = await renderDocument(h.pipeline, { profileId: profiles.find((one) => one.kind === 'invoice')!.id, pk: { id: 2 } });
        const id = (made: typeof bare) => (made as { document: { id: string } }).document.id;
        expect([(await said(app, `/${id(bare)}`)).noCurrency, (await said(app, `/${id(own)}`)).noCurrency]).toEqual([true, false]);
        await connection('EUR');
        expect((await said(app, `/${id(bare)}`)).noCurrency).toBe(false);
      } finally {
        await app.close();
      }
    });

    it.skipIf(!reachable)('a mapping with amounts that nothing names a currency for says so on the Documents page', async () => {
      await paidIn(null);
      await connection(null);
      const repo = documentProfilesRepo(h.meta);
      const base = { addOnKey: 'invoices', connectionId: h.connectionId, options: {}, trigger: null, deliver: {}, createdBy: null };
      const bare = await repo.create({ ...base, kind: 'receipt', name: 'Bare', table: h.realId('clients')!, mapping: { amount: { column: 'id' } } } as never);
      const unknown = await repo.create({ ...base, kind: 'letter', name: 'No amounts', table: h.realId('clients')!, mapping: {} } as never);
      const app = await staff();
      try {
        const told = async () => Object.fromEntries((await said(app, '/profiles')).profiles.map((one) => [one.name, one.noCurrency]));
        // An invoice's own `currency` column may say it: its documents tell, one by one.
        expect(await told()).toMatchObject({ Bare: true, 'No amounts': false, 'Studio invoice': false });
        await connection('EUR');
        expect(await told()).toMatchObject({ Bare: false });
      } finally {
        await app.close();
        await repo.remove(bare.id);
        await repo.remove(unknown.id);
      }
    });

    it.skipIf(!reachable)('an add-on that trips over an empty currency draws its paper as it always did, and staff are told', async () => {
      await paidIn(null);
      await connection(null);
      const { module } = h.pipeline.runtime()!.providers.get('document-render@1')![0]! as unknown as { module: { render: (input: { subject: { currency: string } }) => Promise<unknown> } };
      const { render } = module;
      const app = await staff();
      try {
        const printed: string[] = [];
        module.render = async (input) => {
          printed.push(new Intl.NumberFormat('en-US', { style: 'currency', currency: input.subject.currency }).format(1200));
          return render(input);
        };
        const kept = await renderDocument(h.pipeline, { profileId: profiles.find((one) => one.kind === 'invoice')!.id, pk: { id: 1 } });
        const once = await renderEphemeral(h.pipeline, { profileId: profiles.find((one) => one.kind === 'invoice')!.id, pk: { id: 1 } });
        const asked = await renderIntent(h.pipeline, { kind: 'receipt', fields: { amount: '12.50' }, collections: {}, connectionId: h.connectionId });
        expect([kept.status, once.status, asked.status, printed]).toEqual(['rendered', 'drawn', 'rendered', ['$1,200.00', '$1,200.00', '$1,200.00']]);
        expect((await said(app, `/${(kept as { document: { id: string } }).document.id}`)).noCurrency).toBe(true);
        // Any other fault stays one, and is not asked twice.
        let asks = 0;
        module.render = () => ((asks += 1), Promise.reject(new Error('the writer exploded')));
        const broken = await renderDocument(h.pipeline, { profileId: profiles.find((one) => one.kind === 'invoice')!.id, pk: { id: 1 } });
        expect([(broken as { error: string }).error, asks]).toEqual(['the writer exploded', 1]);
      } finally {
        module.render = render;
        await app.close();
      }
    });

    it.skipIf(!reachable)('a kind that cannot do without a code is not made, and gives that reason', async () => {
      await paidIn(null);
      await connection(null);
      const invoice = profiles.find((one) => one.kind === 'invoice')!.id;
      const { module } = h.pipeline.runtime()!.providers.get('document-render@1')![0]! as unknown as { module: { describe: (kind: string) => { slots: unknown[] }; render: (input: never) => Promise<unknown> } };
      const { describe: outline, render } = module;
      const reason = 'NO_CURRENCY: No currency is set for this connection.';
      const app = await staff();
      try {
        // An electronic invoice asks for the code outright.
        module.describe = (kind) => ({ slots: [...outline(kind).slots, { id: 'code', type: 'currency', required: true, default: 'connection' }] });
        const asked = await renderDocument(h.pipeline, { profileId: invoice, pk: { id: 1 } });
        module.describe = outline;
        // …or its add-on refuses.
        module.render = () => Promise.resolve({ code: 'UNSUPPORTED_CURRENCY' });
        const refused = await renderDocument(h.pipeline, { profileId: invoice, pk: { id: 1 } });
        for (const out of [asked, refused]) {
          expect(out.status).toBe('failed');
          expect((out as { error: string }).error).toContain(reason);
          expect((await said(app, `/${(out as { document: { id: string } }).document.id}`)).noCurrency).toBe(true);
        }
        // With a currency, its own words stand.
        await connection('EUR');
        expect(((await renderDocument(h.pipeline, { profileId: invoice, pk: { id: 1 } })) as { error: string }).error).toContain('UNSUPPORTED_CURRENCY');
      } finally {
        module.describe = outline;
        module.render = render;
        await app.close();
      }
    });
  });
});

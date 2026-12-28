// SPDX-License-Identifier: MIT
/**
 * A rate of 0 % by law (`solar-zero-rate`) in the books of three services: it
 * is a sale at 0 %, so it reaches the account and the tax code of that rate,
 * and an exempt invoice reaches its own. Each service is the add-on's own code
 * with the stand-in it is tested with there; everything before it is this
 * server's: the invoice, the matching, the sending and the file.
 *
 * It needs a checkout of the add-ons' repository (`ADMINIUM_ADD_ONS_REPO`),
 * not built. Where the three are not there the suites are skipped, by name.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { demoAccountingFile, type AccountingFileWriter, type AccountingProvider } from '@adminium/add-on-contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BILLER, INVOICES_ADD_ON, openShop, type Shop } from '../../books-days.helpers.js';
import { LEGS, type Dialect } from '../../whole-server.helpers.js';
import { ADD_ONS_REPO } from '../harness.js';

// The word needs the version that brings it, which this tree may not be yet.
vi.mock('../../../src/version.js', async (original) => ({ ...(await original<typeof import('../../../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).BOOKS_FLOOR }));

type Row = Record<string, unknown>;
type Named = Record<string, unknown>;
const at = (path: string): string => join(ADD_ONS_REPO ?? '', 'packages', path);
const here = (path: string): boolean => ADD_ONS_REPO !== undefined && ADD_ONS_REPO !== '' && existsSync(at(path));
const from = async <T>(path: string): Promise<T> => (await import(/* @vite-ignore */ pathToFileURL(at(path)).href)) as T;
const COMPANY = 'acme';

/** What a sale at 0 % and an exempt one are matched to. */
interface Matched {
  zero: [account: string, taxCode: string];
  exempt: [account: string, taxCode: string];
}
interface Service extends Matched {
  provider: AccountingProvider;
  company: string;
  /** Each invoice there: its number, and the account and the tax code of its one line. */
  held(): [number: string, account: string, taxCode: string][];
}
type Make = (deps: { http: unknown; subject: string; signal: AbortSignal }) => AccountingProvider;
const providerOf = (make: Make, http: unknown, subject: string) => make({ http, subject, signal: new AbortController().signal });

async function xero(): Promise<Service> {
  const { createAccountingProvider } = await from<{ createAccountingProvider: Make }>('accounting-xero/src/provider.ts');
  const { createFakeXero, DEMO } = await from<{ createFakeXero: (options: Named) => { http: unknown; books(id: string): { invoices: Row[] } }; DEMO: Named }>('accounting-xero/src/testing/fake-xero.ts');
  const company = String(DEMO['tenantId']);
  const fake = createFakeXero({ organisations: [{ ...DEMO, BaseCurrency: 'EUR' }] });
  return {
    provider: providerOf(createAccountingProvider, fake.http, 'somebody'),
    company,
    zero: ['200', 'ZERORATEDOUTPUT'],
    exempt: ['260', 'NONE'],
    held: () => fake.books(company).invoices.flatMap((one) => (one['LineItems'] as Row[]).map((line): [string, string, string] => [String(one['InvoiceNumber']), String(line['AccountCode']), String(line['TaxType'])])),
  };
}

async function quickbooks(): Promise<Service> {
  const { createAccountingProvider } = await from<{ createAccountingProvider: Make }>('accounting-quickbooks/src/provider.ts');
  const { createFakeQuickBooks, BRITISH } = await from<{ createFakeQuickBooks: (options: Named) => { http: unknown; books(id: string): { lists: Record<string, Row[]> } }; BRITISH: Named }>('accounting-quickbooks/src/testing/fake-quickbooks.ts');
  const company = String(BRITISH['realm']);
  const fake = createFakeQuickBooks({ companies: [{ ...BRITISH, home: 'EUR' }] });
  const named = (row: unknown, key: string): string => String(((row as Row)[key] as Row | undefined)?.['value']);
  return {
    provider: providerOf(createAccountingProvider, fake.http, company),
    company,
    zero: ['79', '5'],
    exempt: ['80', '2'],
    held: () => {
      const { Invoice, Item } = fake.books(company).lists;
      return Invoice!.flatMap((one) =>
        (one['Line'] as Row[]).flatMap((line) => {
          const sold = line['SalesItemLineDetail'];
          if (sold === undefined) return [];
          return [[String(one['DocNumber']), named(Item!.find((item) => item['Id'] === named(sold, 'ItemRef')), 'IncomeAccountRef'), named(sold, 'TaxCodeRef')] as [string, string, string]];
        }),
      );
    },
  };
}

/** The service answers under the name this server knows the company by. */
function standing({ provider, company }: Service): AccountingProvider {
  const there = (input: unknown): unknown => (typeof input === 'object' && input !== null && (input as Row)['company'] === COMPANY ? { ...input, company } : input);
  return new Proxy(provider, {
    get(target, key) {
      const mine = Reflect.get(target, key) as unknown;
      if (typeof mine !== 'function') return mine;
      if (key !== 'companies') return (input: unknown) => (mine as (input: unknown) => unknown).call(target, there(input));
      return async () => ({ companies: [{ id: COMPANY, name: 'Acme Ltd', country: null, currency: 'EUR' }] });
    },
  });
}

/** Two invoices without tax, one at a rate of 0 % and one exempt, each line matched to its own account. */
async function sold(shop: Shop, { zero, exempt }: Matched): Promise<void> {
  const client = await shop.put('clients', { company: 'Nordlicht GmbH', address: 'Hafenstr. 1', tax_number: 'DE123456789' });
  for (const [number, tax_note] of [['Z-1', 'solar-zero-rate'], ['Z-2', 'exempt']] as const) {
    const key = await shop.put('bills', { number, status: 'draft', issued_on: '2026-03-02', due_on: '2026-03-16', currency: 'EUR', client_id: client, net: '1000.00', tax: '0.00', total: '1000.00', tax_note });
    await shop.put('bill_lines', { document_id: key, net: '1000.00', tax: '0.00', tax_rate: '0' });
    await shop.set('bills', key, { status: 'sent' });
  }
  const lines = [['biller:sales.0', ...zero], ['biller:exempt', ...exempt]].map(([line, account, taxCode]) => ({ line, account, taxCode }));
  const matched = await shop.s.send('owner', 'PUT', `/api/v1/books/company/${shop.channel.id}/lines`, { lines });
  expect(matched.statusCode, matched.body).toBe(200);
  await shop.gear('invoices', 'self');
}

let shop: Shop | undefined;
afterEach(async () => {
  await shop?.close();
  shop = undefined;
  vi.restoreAllMocks();
});
const open = async (dialect: Dialect, byFile: boolean): Promise<Shop> => (shop = await openShop(dialect, '2026-03-02', BILLER(), { key: 'biller', addOns: [INVOICES_ADD_ON()], ...(byFile ? { byFile } : {}) }));

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a rate of 0 % by law, on ${dialect}`, () => {
    for (const [name, path, service] of [['Xero', 'accounting-xero/src/testing/fake-xero.ts', xero], ['QuickBooks', 'accounting-quickbooks/src/testing/fake-quickbooks.ts', quickbooks]] as const) {
      it.skipIf(!here(path))(`goes to ${name} as a sale at 0 %`, async () => {
        const books = await service();
        const mine = await open(dialect, false);
        vi.spyOn(mine.s.books.demo!, 'providerFor').mockImplementation(() => standing(books));
        await sold(mine, books);
        for (const minute of ['00', '20', '40']) await mine.at(`2026-03-02T10:${minute}:00Z`);
        expect((await mine.sends()).map((one) => [one.number, one.state, one.code])).toEqual([['Z-1', 'sent', null], ['Z-2', 'sent', null]]);
        expect(books.held().sort()).toEqual([['Z-1', ...books.zero], ['Z-2', ...books.exempt]]);
      }, 240_000);
    }

    it.skipIf(!here('accounting-datev/src/testing/practice.ts'))('goes into the file for DATEV as a sale at 0 %', async () => {
      const { accountingFile } = await from<{ accountingFile: AccountingFileWriter }>('accounting-datev/src/writer.ts');
      const { settings: filled } = await from<{ settings: (accounts: readonly string[]) => Parameters<AccountingFileWriter['about']>[0] }>('accounting-datev/src/testing/practice.ts');
      // Of the chart SKR 03: 8290 is for sales at 0 %, 8100 for exempt ones.
      const matched: Matched = { zero: ['8290', 'auto-0'], exempt: ['8100', 'auto-0'] };
      const settings = filled(['8290/auto-0', '8100/auto-0']);
      vi.spyOn(demoAccountingFile, 'about').mockImplementation(() => ({ ...accountingFile.about(settings), company: { id: 'Practice books', name: 'Practice books', currency: 'EUR' } }));
      vi.spyOn(demoAccountingFile, 'build').mockImplementation((input) => accountingFile.build({ ...input, settings }));
      const mine = await open(dialect, true);
      await sold(mine, matched);
      // Day by day: after a long time without a look, sending waits for a person.
      for (let day = 2; day <= 31; day += 1) await mine.at(`2026-03-${String(day).padStart(2, '0')}T10:00:00Z`);
      await mine.at('2026-04-01T10:00:00Z');
      const made = await mine.s.send('owner', 'POST', `/api/v1/books/company/${mine.channel.id}/files`, { month: '2026-03' });
      expect(made.statusCode, made.body).toBe(200);
      const { files } = (await mine.s.send('owner', 'GET', `/api/v1/books/company/${mine.channel.id}/files`)).json() as { files: { id: string }[] };
      expect(files.length).toBe(1);
      const written = (await mine.s.send('owner', 'GET', `/api/v1/books/files/${files[0]!.id}`)).body.split('\r\n').slice(2, -1).map((line) => line.split(';'));
      // The amount, the shared customers' account, the account of the sale, its tax key (none: the account knows), and the number.
      expect(written.map((cells) => [cells[0], cells[6], cells[7], cells[8], cells[10]])).toEqual([['1000,00', '10000', '8290', '""', '"Z-1"'], ['1000,00', '10000', '8100', '""', '"Z-2"']]);
    }, 240_000);
  });
}

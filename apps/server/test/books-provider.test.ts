// SPDX-License-Identifier: MIT
/**
 * From an account to the bookkeeping provider its add-on ships: which one is
 * built, what it is handed, and what is said when there is none to use now.
 */
import { ACCOUNTING_PROVIDER_CONTRACT, ACCOUNTING_PROVIDER_VERSION, createDemoAccountingBackend, isAccountingError, type AccountingProviderInput } from '@adminium/add-on-contracts';
import { describe, expect, it } from 'vitest';

import { booksProviderFor, type BooksProviderDeps } from '../src/books/provider.js';
import { AccountTokenError, type AccountFailure } from '../src/connected-accounts/tokens.js';

const KEY = 'demo-ledger';
const TOKEN = 'never-to-be-seen';

function world(options: { module?: unknown; addOnKey?: string; failure?: AccountFailure; gone?: boolean; off?: boolean; state?: string; nothingLoaded?: boolean } = {}) {
  let now = 1_000;
  const handed: AccountingProviderInput[] = [];
  const asked: string[] = [];
  const backend = createDemoAccountingBackend();
  backend.addCompany('sub-1', { id: 'c1', name: 'Tidewater', country: null, currency: null });
  const createAccountingProvider = (input: AccountingProviderInput) => {
    handed.push(input);
    return { ...backend.providerFor(input.subject), key: KEY };
  };
  const deps = {
    now: () => now,
    demo: null,
    accounts: {
      repo: { find: async (id: string) => (id === 'acc' ? { id, manifestId: 'install', subject: 'sub-1', state: options.state ?? 'connected' } : null) },
      switchedOff: async () => options.off === true,
      installOf: async () => (options.gone === true ? null : { spec: { key: KEY } }),
      tokens: {
        clientFor: async (_id: string, { mayCall }: { mayCall: () => boolean }) => {
          if (options.failure !== undefined) throw new AccountTokenError(options.failure);
          return {
            accessToken: TOKEN,
            http: async (url: string) => {
              if (!mayCall()) throw new Error('over');
              asked.push(url);
              return new Response('{}');
            },
          };
        },
      },
    },
    runtime: () =>
      options.nothingLoaded === true
        ? null
        : { providers: new Map([[`${ACCOUNTING_PROVIDER_CONTRACT}@${ACCOUNTING_PROVIDER_VERSION}`, [{ addOnKey: options.addOnKey ?? KEY, contract: ACCOUNTING_PROVIDER_CONTRACT, version: ACCOUNTING_PROVIDER_VERSION, module: options.module ?? { createAccountingProvider } }]]]) },
  } as unknown as BooksProviderDeps;
  const stop = new AbortController();
  const look = (id: string | null = 'acc') => booksProviderFor(deps, id, { signal: stop.signal, until: 5_000 });
  return { look, handed, asked, stop, createAccountingProvider, at: (time: number) => (now = time) };
}

describe('the bookkeeping provider of an account', () => {
  it('is built for one operation from what the add-on exports, and is handed a client and no token', async () => {
    const w = world();
    const found = await w.look();
    expect(found).toMatchObject({ ok: true, key: KEY });
    if (!found.ok) return;
    expect(await found.provider.companies()).toMatchObject({ companies: expect.arrayContaining([expect.objectContaining({ id: 'c1', name: 'Tidewater' })]) });
    expect(Object.keys(w.handed[0]!).sort()).toEqual(['http', 'signal', 'subject']);
    expect(JSON.stringify(w.handed)).not.toContain(TOKEN);
    await w.look();
    expect(w.handed).toHaveLength(2);
  });

  it('takes a factory from a default export too, and nothing that is no factory', async () => {
    const w = world();
    expect(await world({ module: { default: { createAccountingProvider: w.createAccountingProvider } } }).look()).toMatchObject({ ok: true });
    expect(await world({ module: { createAccountingProvider: 'no' } }).look()).toEqual({ ok: false, reason: 'unavailable' });
    expect(await world({ module: { createAccountingProvider: () => { throw new Error('broken'); } } }).look()).toEqual({ ok: false, reason: 'unavailable' });
  });

  it('never takes the provider of another add-on', async () => {
    expect(await world({ addOnKey: 'other-ledger' }).look()).toEqual({ ok: false, reason: 'unavailable' });
    expect(await world({ nothingLoaded: true }).look()).toEqual({ ok: false, reason: 'unavailable' });
    expect(await world({ gone: true }).look()).toEqual({ ok: false, reason: 'unavailable' });
  });

  it('may not call once its time is over, or once the core stopped waiting', async () => {
    const w = world();
    await w.look();
    const { http } = w.handed[0]!;
    await http('https://books.example/1');
    w.at(5_000);
    await expect(http('https://books.example/2')).rejects.toThrow();
    w.at(1_000);
    w.stop.abort();
    await expect(http('https://books.example/3')).rejects.toThrow();
    expect(w.asked).toEqual(['https://books.example/1']);
  });

  it('turns an answer outside the contract into an error', async () => {
    const w = world();
    const found = await world({ module: { createAccountingProvider: (input: AccountingProviderInput) => ({ ...w.createAccountingProvider(input), companies: async () => ({ companies: 'all' }) }) } }).look();
    expect(found.ok).toBe(true);
    if (found.ok) expect(isAccountingError(await found.provider.companies())).toBe(true);
  });

  it('says why there is none: who has to do what', async () => {
    expect(await world().look(null)).toEqual({ ok: false, reason: 'sign-in' });
    expect(await world().look('gone')).toEqual({ ok: false, reason: 'sign-in' });
    expect(await world({ state: 'reconnect' }).look()).toEqual({ ok: false, reason: 'sign-in' });
    expect(await world({ off: true }).look()).toEqual({ ok: false, reason: 'switched-off' });
    for (const [failure, reason] of [['reconnect', 'sign-in'], ['keys', 'sign-in'], ['setup', 'setup'], ['transient', 'unavailable']] as const) {
      expect(await world({ failure }).look(), failure).toEqual({ ok: false, reason });
    }
  });
});

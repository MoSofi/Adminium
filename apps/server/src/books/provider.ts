// SPDX-License-Identifier: MIT
/**
 * The factory seam: one bookkeeping provider, built for one account and one
 * operation, never kept. A switched-off add-on stops at the next call.
 *
 * The provider gets a client that adds the bearer header, never the token, and
 * that client dies with the operation: by its signal, and by the clock on the
 * wall, because a process that slept wakes up in the middle of a call. Every
 * answer goes through the contract's guard.
 */
import {
  ACCOUNTING_PROVIDER_CONTRACT,
  ACCOUNTING_PROVIDER_FACTORY,
  ACCOUNTING_PROVIDER_VERSION,
  DEMO_ACCOUNTING_KEY,
  DEMO_ACCOUNTING_SUBJECT_PREFIX,
  createDemoAccountingBackend,
  guardAccountingProvider,
  type AccountingProvider,
  type CreateAccountingProvider,
  type DemoAccountingBackend,
} from '@adminium/add-on-contracts';
import type { ConnectedAccount, OutsideChannel } from '@adminium/meta';

import { providerByKey, type AddOnRuntimeState } from '../add-ons/runtime.js';
import { AccountTokenError, type ConnectedAccounts } from '../connected-accounts/service.js';

export type BooksProviderLookup =
  | { ok: true; key: string; provider: AccountingProvider }
  /** `setup`: the business's own client was refused. `unavailable`: try again later. */
  | { ok: false; reason: 'sign-in' | 'setup' | 'switched-off' | 'unavailable' };

export interface BooksProviderDeps {
  accounts: Pick<ConnectedAccounts, 'repo' | 'tokens' | 'installOf' | 'switchedOff'>;
  runtime: () => AddOnRuntimeState | null;
  /** The in-process demo books, where this server offers them. */
  demo: DemoAccountingBackend | null;
  now?: () => number;
  log?: (message: string, fields: Record<string, unknown>) => void;
}

/** The demo books, only where the server says it is a developer's or a test's: unset is neither. */
export function demoBooksFor(nodeEnv: string | undefined): DemoAccountingBackend | null {
  return nodeEnv === 'test' || nodeEnv === 'development' ? createDemoAccountingBackend() : null;
}

export const isDemoBooks = (account: Pick<ConnectedAccount, 'subject'>): boolean => account.subject.startsWith(DEMO_ACCOUNTING_SUBJECT_PREFIX);

/**
 * A line is to one company OF ONE SERVICE: two services may well both have a
 * company "1", and what was sent to one was not sent to the other.
 */
export const placeOf = (service: string, company: string): string => `${service}:${company}`;
export const companyOf = (channel: Pick<OutsideChannel, 'remoteKey'>): string => channel.remoteKey.slice(channel.remoteKey.indexOf(':') + 1);
export const serviceOf = (channel: Pick<OutsideChannel, 'remoteKey'>): string => channel.remoteKey.slice(0, channel.remoteKey.indexOf(':'));

/** The service an account signs in to: its add-on's key, whichever install of it. Null: the add-on is not there. */
export async function serviceOfAccount(deps: Pick<BooksProviderDeps, 'accounts'>, account: ConnectedAccount): Promise<string | null> {
  if (isDemoBooks(account)) return DEMO_ACCOUNTING_KEY;
  return (await deps.accounts.installOf(account.manifestId).catch(() => null))?.spec.key ?? null;
}

function factoryOf(module: unknown): CreateAccountingProvider | null {
  const own = module as (Record<string, unknown> & { default?: Record<string, unknown> }) | null;
  const found = own?.[ACCOUNTING_PROVIDER_FACTORY] ?? own?.default?.[ACCOUNTING_PROVIDER_FACTORY];
  return typeof found === 'function' ? (found as CreateAccountingProvider) : null;
}

/** `until`: the moment on the clock after which no call may start. */
export async function booksProviderFor(deps: BooksProviderDeps, accountId: string | null, operation: { signal: AbortSignal; until: number }): Promise<BooksProviderLookup> {
  const now = deps.now ?? Date.now;
  const account = accountId === null ? null : await deps.accounts.repo.find(accountId);
  if (account === null || account.state !== 'connected') return { ok: false, reason: 'sign-in' };
  if (await deps.accounts.switchedOff(account)) return { ok: false, reason: 'switched-off' };
  if (isDemoBooks(account)) {
    if (deps.demo === null) return { ok: false, reason: 'unavailable' };
    return { ok: true, key: DEMO_ACCOUNTING_KEY, provider: guardAccountingProvider(deps.demo.providerFor(account.subject), deps.log) };
  }
  const install = await deps.accounts.installOf(account.manifestId).catch(() => null);
  if (install === null) return { ok: false, reason: 'unavailable' };
  const state = deps.runtime();
  const entry = state === null ? null : providerByKey(state, ACCOUNTING_PROVIDER_CONTRACT, ACCOUNTING_PROVIDER_VERSION, install.spec.key);
  const factory = entry === null ? null : factoryOf(entry.module);
  if (factory === null) return { ok: false, reason: 'unavailable' };
  try {
    // Asked again after a token was fetched anew: that takes time as well.
    const { http } = await deps.accounts.tokens.clientFor(account.id, { mayCall: () => !operation.signal.aborted && now() < operation.until });
    return {
      ok: true,
      key: install.spec.key,
      provider: guardAccountingProvider(factory({ http: http as (input: string | URL, init?: RequestInit) => Promise<Response>, subject: account.subject, signal: operation.signal }), deps.log),
    };
  } catch (error) {
    if (error instanceof AccountTokenError) {
      if (error.failure === 'reconnect' || error.failure === 'keys') return { ok: false, reason: 'sign-in' };
      if (error.failure === 'setup') return { ok: false, reason: 'setup' };
    }
    return { ok: false, reason: 'unavailable' };
  }
}

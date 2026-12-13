// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Settings → Mailboxes → Resend.
 *
 * Worth proving: the steps go in order, each waiting for the one before; a key
 * that may only send is refused with what to do, and no key stays in any
 * cache; the address is the one Resend receives at, and the person gives it;
 * Gmail's code shows only once the server has one, with why it shows here;
 * mail waiting too long says when Resend lets it go; with network features off
 * nothing can be saved and the page says why; removing says what Resend still
 * holds, and says so when its webhook could not be deleted.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Suspense } from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { bootstrapQuery } from '../../app/bootstrap.js';
import { createQueryClient } from '../../app/query.js';
import { installTestI18n } from '../../i18n/testing.js';
import { AppToastProvider } from '../../pages/toasts.js';
import { PageActionsProvider, PageActionsSlot } from '../../shell/PageActionsProvider.js';
import { jsonResponse, makeBootstrap } from '../../test/fixtures.js';
import type { MailboxesList } from './mailboxesApi.js';
import { MailboxesPage } from './MailboxesPage.js';
import type { ResendAccount, ResendState } from './resendApi.js';

const AT = Date.UTC(2026, 11, 1, 9, 30);
const KEY = 're_live_abcdefgh12345678';

const account = (over: Partial<ResendAccount> = {}): ResendAccount => ({
  id: 'rsd_1',
  revision: 1,
  address: null,
  keyHint: '5678',
  webhook: 'registered',
  reader: null,
  health: 'waiting-for-app',
  error: null,
  failingSince: null,
  checkedAt: AT,
  okAt: AT,
  lastMessageAt: null,
  waitingSince: null,
  keptUntil: null,
  backlog: 0,
  heldBack: 'no-reader',
  gmailCode: null,
  baselineAt: AT,
  createdAt: AT,
  ...over,
});

const stateOf = (over: Partial<ResendState> = {}): ResendState => ({ account: null, available: true, reason: null, reachable: true, readers: [{ key: 'desk', name: 'Support Desk' }], ...over });

interface Call {
  method: string;
  url: string;
  body: Record<string, unknown> | undefined;
}
type Reply = { status: number; body: unknown };

function mount(stage: { state?: ResendState | ResendState[]; replies?: Record<string, Reply | Reply[]>; mailboxId?: string | undefined; list?: MailboxesList } = {}) {
  const calls: Call[] = [];
  const replies = stage.replies ?? {};
  const states = Array.isArray(stage.state) ? stage.state : [stage.state ?? stateOf()];
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown, init?: RequestInit) => {
      const url = String(input).replace(/\?.*$/, '');
      const method = init?.method ?? 'GET';
      calls.push({ method, url, body: init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as Record<string, unknown>) });
      const tail = `${method} ${url.replace('/api/v1/mail/resend', '')}`;
      const planned = replies[tail];
      const reply = Array.isArray(planned) ? planned.shift() : planned;
      if (reply !== undefined) return Promise.resolve(jsonResponse(reply.status, reply.body));
      if (url === '/api/v1/mail/resend' && method === 'GET') return Promise.resolve(jsonResponse(200, { data: states.length > 1 ? states.shift() : states[0] }));
      if (url === '/api/v1/mailboxes' && stage.list !== undefined) return Promise.resolve(jsonResponse(200, { data: stage.list }));
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'no', requestId: 'r' } }));
    }),
  );
  const client = createQueryClient();
  client.setQueryData(bootstrapQuery().queryKey, makeBootstrap({ roles: ['owner'], systemActions: ['settings.manage'] as never }));
  const opened: (string | null)[] = [];
  render(
    <QueryClientProvider client={client}>
      <AppToastProvider>
        <PageActionsProvider>
          <PageActionsSlot />
          <Suspense fallback={null}>
            <MailboxesPage mailboxId={'mailboxId' in stage ? stage.mailboxId : 'resend'} onOpenMailbox={(id) => opened.push(id)} onOpenEmailSettings={() => undefined} />
          </Suspense>
        </PageActionsProvider>
      </AppToastProvider>
    </QueryClientProvider>,
  );
  return { calls, client, opened, writes: () => calls.filter((call) => call.method !== 'GET') };
}

const ok = (data: unknown): Reply => ({ status: 200, body: { data } });
const step = (n: number) => document.querySelector<HTMLElement>(`[data-part="resend-step-${String(n)}"]`)!;

beforeAll(() => installTestI18n());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
afterAll(() => vi.restoreAllMocks());

describe('connecting Resend', () => {
  it('goes in order: the address and the app wait for a saved key', async () => {
    mount();
    expect(await screen.findByRole('heading', { name: 'Paste your Resend API key' })).toBeTruthy();
    expect(step(2).textContent).toContain('Appears here once the key is saved.');
    expect(step(4).textContent).toContain('Once the key is saved.');
    expect(within(step(2)).queryByRole('textbox')).toBeNull();
  });

  it('refuses a key that may only send, says what to do, and keeps no key in any cache', async () => {
    const user = userEvent.setup();
    const { writes, client } = mount({
      state: [stateOf(), stateOf({ account: account() })],
      replies: {
        'POST ': [ok({ connected: false, account: null, failure: 'sending-only' }), ok({ connected: true, account: account(), webhook: 'not-reachable' })],
      },
    });
    const input = await screen.findByLabelText('API key');
    await user.type(input, 'sk_not_resend');
    await user.click(screen.getByRole('button', { name: 'Save key' }));
    expect(await screen.findByText('That is not a Resend API key. It starts with re_.')).toBeTruthy();
    expect(writes()).toEqual([]);

    await user.clear(input);
    await user.type(input, KEY);
    await user.click(screen.getByRole('button', { name: 'Save key' }));
    expect(await screen.findByText(/This key may only send mail/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Save key' }));
    expect(await screen.findByText(/Resend cannot reach this server, so Adminium checks for new mail every minute/)).toBeTruthy();
    expect(writes().map((call) => call.body)).toEqual([{ key: KEY }, { key: KEY }]);
    await waitFor(() => expect(step(1).textContent).toContain('Key saved, ending in 5678'));
    expect(JSON.stringify(client.getQueryCache().getAll().map((query) => query.state.data))).not.toContain(KEY);
    expect(JSON.stringify(client.getMutationCache().getAll().map((mutation) => mutation.state.variables))).not.toContain(KEY);
  });

  it('takes the address Resend receives at, and offers to copy it', async () => {
    const user = userEvent.setup();
    const { writes } = mount({ state: [stateOf({ account: account() }), stateOf({ account: account({ revision: 2, address: 'help@abc.resend.app' }) })], replies: { 'PUT /address': ok(account({ revision: 2, address: 'help@abc.resend.app' })) } });
    const input = await screen.findByLabelText('Address');
    expect(step(2).textContent).toContain('ends in .resend.app');
    expect(step(2).textContent).toContain('The address belongs to your Resend account');
    await user.type(input, 'help@abc.resend.app');
    await user.click(screen.getByRole('button', { name: 'Save address' }));
    expect(writes()[0]).toMatchObject({ method: 'PUT', body: { revision: 1, address: 'help@abc.resend.app' } });
    expect(await screen.findByRole('button', { name: 'Copy the Resend address' })).toBeTruthy();
  });
});

describe('forwarding', () => {
  it('shows Gmail’s code only once the server has one, and why it shows here', async () => {
    mount({ state: stateOf({ account: account({ address: 'help@abc.resend.app', gmailCode: { code: '718204935', at: AT } }) }) });
    const code = await screen.findByText('718204935');
    const box = code.closest('[data-part="resend-gmail-code"]') as HTMLElement;
    expect(box.textContent).toContain('That address belongs to your Resend account and has no inbox, so Adminium shows the code here.');
    expect(within(box).getByRole('button', { name: 'Copy the confirmation code' })).toBeTruthy();
    expect(screen.getByText(/a genuine mail may land in Held mail/)).toBeTruthy();
  });

  it('without a code, shows the steps and no code box', async () => {
    const user = userEvent.setup();
    mount({ state: stateOf({ account: account({ address: 'help@abc.resend.app' }) }) });
    expect(await screen.findByText(/Choose Add a forwarding address/)).toBeTruthy();
    expect(document.querySelector('[data-part="resend-gmail-code"]')).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'Microsoft 365' }));
    expect(await screen.findByText(/Keep a copy of forwarded messages/)).toBeTruthy();
  });
});

describe('a connected account', () => {
  it('says when Resend lets mail go that waited too long', async () => {
    const kept = AT + 30 * 24 * 3_600_000;
    mount({ state: stateOf({ account: account({ address: 'help@abc.resend.app', health: 'window-closing', waitingSince: AT, keptUntil: kept }) }) });
    const warning = await screen.findByText('Mail has waited at Resend unread for weeks');
    expect(warning.closest('[data-part="resend-window"]')?.textContent).toContain('Resend keeps received mail for 30 days');
  });

  it('with network features off, saves nothing and says why', async () => {
    mount({ state: stateOf({ available: false, reason: 'network-off' }) });
    expect(await screen.findByText('Resend is unavailable on this server.')).toBeTruthy();
    expect(screen.getByText(/ADMINIUM_NETWORK_FEATURES=off/)).toBeTruthy();
    expect((screen.getByLabelText('API key') as HTMLInputElement).disabled).toBe(true);
  });

  it('removing says what Resend still holds, and says so when its webhook could not be deleted', async () => {
    const user = userEvent.setup();
    const { writes } = mount({ state: [stateOf({ account: account({ address: 'help@abc.resend.app' }) }), stateOf()], replies: { 'DELETE ': ok({ webhookDeleted: false }) } });
    await user.click(await screen.findByRole('button', { name: /Remove the Resend address/ }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain('Resend keeps the mail it received, in your Resend account');
    expect(dialog.textContent).toContain('Revoke it there under API Keys');
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));
    expect(await screen.findByText(/Resend could not be asked to delete its webhook/)).toBeTruthy();
    expect(writes().map((call) => call.method)).toEqual(['DELETE']);
  });

  it('shows on the list of mailboxes, and opens its page', async () => {
    const user = userEvent.setup();
    const { opened } = mount({
      mailboxId: undefined,
      state: stateOf({ account: account({ address: 'help@abc.resend.app', reader: 'desk', health: 'healthy' }) }),
      list: { mailboxes: [], ways: [{ way: 'imap', available: true, reason: null }, { way: 'resend', available: true, reason: null }], sending: true, readers: [{ key: 'desk', name: 'Support Desk' }], apps: [], callback: { uri: null, problems: { microsoft: null, google: null } } },
    });
    const card = (await screen.findByText('help@abc.resend.app')).closest('[data-part="resend-card"]') as HTMLElement;
    expect(card.textContent).toContain('Support Desk');
    await user.click(within(card).getByRole('button', { name: 'Details' }));
    await user.click(document.querySelector<HTMLButtonElement>('[data-part="way-resend"]')!);
    expect(opened).toEqual(['resend', 'resend']);
  });
});

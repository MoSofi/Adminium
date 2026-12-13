// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Settings → Mailboxes.
 *
 * Worth proving: someone without the server's settings right sees who may and
 * the page asks the server nothing; the ways that cannot be used say why, and
 * with network features off only the provider ways do; connecting guesses the
 * host from the address, shows each step of the server's test, the server's
 * own words as plain left-to-right text and what to do, and keeps the password
 * out of every cache; once it works the app is chosen next; a paused mailbox
 * offers "start from now", and "bring it in" only while few enough wait; a
 * mailbox's page names no subject and no sender; removing says what stays.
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
import type { Mailbox, MailboxConnectResult, MailboxDay, MailboxesList, MailboxWayView } from './mailboxesApi.js';
import { MailboxesPage } from './MailboxesPage.js';

const AT = Date.UTC(2026, 11, 1, 9, 30);
const PASSWORD = 'abcd efgh ijkl mnop';

const mailbox = (over: Partial<Mailbox> = {}): Mailbox => ({
  id: 'mbx_1',
  revision: 1,
  way: 'imap',
  address: 'help@gmail.com',
  host: 'imap.gmail.com',
  port: 993,
  username: 'help@gmail.com',
  passwordSaved: true,
  shared: false,
  signInEndsAt: null,
  reader: 'desk',
  health: 'healthy',
  paused: null,
  error: null,
  failingSince: null,
  checkedAt: AT,
  okAt: AT,
  lastMessageAt: AT,
  backlog: 0,
  heldBack: null,
  plusAddressing: 'unknown',
  test: null,
  senderCheck: null,
  baselineAt: AT,
  createdAt: AT,
  ...over,
});

const LATER: MailboxWayView[] = [
  { way: 'imap', available: true, reason: null },
  { way: 'microsoft', available: false, reason: 'later' },
  { way: 'google', available: false, reason: 'later' },
  { way: 'resend', available: false, reason: 'later' },
];

const NO_APPS: MailboxesList['apps'] = (['microsoft', 'google'] as const).map((provider) => ({ provider, saved: false, clientId: null, audience: null, tenant: null, secretSaved: false, updatedAt: null }));
const CALLBACK = 'https://desk.example.com/api/v1/mailboxes/sign-in/callback';
const listOf = (over: Partial<MailboxesList> = {}): MailboxesList => ({
  mailboxes: [],
  ways: LATER,
  sending: true,
  readers: [{ key: 'desk', name: 'Support Desk' }],
  apps: NO_APPS,
  callback: { uri: CALLBACK, problems: { microsoft: null, google: null } },
  ...over,
});

interface Call {
  method: string;
  url: string;
  body: Record<string, unknown> | undefined;
}
type Reply = { status: number; body: unknown };

interface Stage {
  actions?: string[];
  list?: MailboxesList;
  day?: MailboxDay;
  mailboxId?: string;
  /** The answer to a write, by `METHOD /tail`; a list is used up in order. */
  replies?: Record<string, Reply | Reply[]>;
}

function mount(stage: Stage = {}) {
  const calls: Call[] = [];
  const replies = stage.replies ?? {};
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      calls.push({ method, url, body: init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as Record<string, unknown>) });
      const tail = `${method} ${url.replace('/api/v1/mailboxes', '').replace(/\?.*$/, '')}`;
      const planned = replies[tail];
      const reply = Array.isArray(planned) ? planned.shift() : planned;
      if (reply !== undefined) return Promise.resolve(jsonResponse(reply.status, reply.body));
      if (tail === 'GET ') return Promise.resolve(jsonResponse(200, { data: stage.list ?? listOf() }));
      if (tail.startsWith('GET /') && stage.day !== undefined) return Promise.resolve(jsonResponse(200, { data: stage.day }));
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'no', requestId: 'r' } }));
    }),
  );
  const client = createQueryClient();
  client.setQueryData(bootstrapQuery().queryKey, makeBootstrap({ roles: ['owner'], systemActions: (stage.actions ?? ['settings.manage']) as never }));
  const opened: (string | null)[] = [];
  const emailSettings = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <AppToastProvider>
        <PageActionsProvider>
          <PageActionsSlot />
          <Suspense fallback={null}>
            <MailboxesPage mailboxId={stage.mailboxId} onOpenMailbox={(id) => opened.push(id)} onOpenEmailSettings={emailSettings} />
          </Suspense>
        </PageActionsProvider>
      </AppToastProvider>
    </QueryClientProvider>,
  );
  return { calls, client, opened, emailSettings, writes: () => calls.filter((call) => call.method !== 'GET') };
}

const ok = (data: unknown): Reply => ({ status: 200, body: { data } });

beforeAll(() => installTestI18n());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
afterAll(() => vi.restoreAllMocks());

describe('the gate', () => {
  it('tells someone without the server’s settings right who may, with no button, and asks the server nothing', async () => {
    const { calls } = mount({ actions: ['users.manage'] });
    const notice = await screen.findByText('Only people who manage this server’s settings can manage mailboxes');
    expect(notice.closest('[data-part="mailboxes-no-permission"]')?.querySelector('button')).toBeNull();
    expect(calls.some((call) => call.url.includes('/mailboxes'))).toBe(false);
  });
});

describe('the list', () => {
  it('offers Mailbox login, says the other ways come later, and keeps sending mail a separate setting', async () => {
    const user = userEvent.setup();
    const { emailSettings } = mount();
    expect(await screen.findByRole('heading', { name: 'Connect a mailbox' })).toBeTruthy();
    const imap = screen.getByText('Mailbox login').closest('button')!;
    expect(imap.disabled).toBe(false);
    for (const way of ['microsoft', 'google', 'resend']) {
      const card = document.querySelector<HTMLButtonElement>(`[data-part="way-${way}"]`)!;
      expect(card.disabled).toBe(true);
      expect(card.textContent).toContain('Comes in a later version.');
    }
    expect(screen.getByText('Mailboxes bring mail in.')).toBeTruthy();
    expect(screen.getByText(/Replies sent straight from a mailbox, outside Adminium/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Email settings/ }));
    expect(emailSettings).toHaveBeenCalledOnce();
  });

  it('with network features off, keeps Mailbox login and names the setting on each provider way', async () => {
    mount({ list: listOf({ ways: [{ way: 'imap', available: true, reason: null }, ...(['microsoft', 'google', 'resend'] as const).map((way) => ({ way, available: false, reason: 'network-off' as const }))] }) });
    await screen.findByRole('heading', { name: 'Connect a mailbox' });
    expect(document.querySelector<HTMLButtonElement>('[data-part="way-imap"]')!.disabled).toBe(false);
    for (const way of ['microsoft', 'google', 'resend']) expect(document.querySelector(`[data-part="way-${way}"]`)!.textContent).toContain('ADMINIUM_NETWORK_FEATURES=off');
  });

  it('on a trial, offers no way and says why', async () => {
    mount({ list: listOf({ ways: LATER.map((one) => ({ ...one, available: false, reason: 'trial-mode' })) }) });
    expect(await screen.findByText('Mailboxes are off on this server.')).toBeTruthy();
    expect(document.querySelector<HTMLButtonElement>('[data-part="way-imap"]')!.disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Connect a mailbox' })).toBeNull();
  });

  it('names a mailbox that stopped, and opens it', async () => {
    const user = userEvent.setup();
    const { opened } = mount({ list: listOf({ mailboxes: [mailbox({ health: 'failing', error: { code: 'auth', step: 'sign-in', detail: null, at: AT }, failingSince: AT })] }) });
    const stopped = await screen.findByText('help@gmail.com stopped receiving mail');
    const banner = stopped.closest('[data-part="mailbox-stopped"]') as HTMLElement;
    expect(banner.textContent).toContain('The server refused the password');
    await user.click(within(banner).getByRole('button', { name: 'Open the mailbox' }));
    expect(opened).toEqual(['mbx_1']);
  });

  it('sends a test, and says when this server sends no mail', async () => {
    const user = userEvent.setup();
    const { writes } = mount({
      list: listOf({ mailboxes: [mailbox()] }),
      replies: { 'POST /mbx_1/test': [ok(mailbox({ test: { state: 'waiting', sentAt: AT, plainAt: null, plusAt: null } })), { status: 409, body: { error: { code: 'CONFLICT', message: 'x', requestId: 'r', details: { reason: 'sending-off' } } } }] },
    });
    await user.click(await screen.findByRole('button', { name: 'Send a test to help@gmail.com' }));
    expect(await screen.findByText(/Two test mails are on their way to help@gmail.com/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Send a test to help@gmail.com' }));
    expect(await screen.findByText('This server sends no mail yet. Set up sending in Email settings first.')).toBeTruthy();
    expect(writes().map((call) => `${call.method} ${call.url}`)).toEqual(['POST /api/v1/mailboxes/mbx_1/test', 'POST /api/v1/mailboxes/mbx_1/test']);
  });
});

describe('connecting', () => {
  const refused: MailboxConnectResult = { connected: false, mailbox: null, passed: ['find', 'secure'], failure: { step: 'sign-in', code: 'auth', detail: 'NO [AUTHENTICATIONFAILED] Invalid credentials (Failure)' } };
  const works = (): MailboxConnectResult => ({ connected: true, mailbox: mailbox({ reader: null, health: 'waiting-for-app', heldBack: 'no-reader' }), passed: ['find', 'secure', 'sign-in', 'open', 'read'], failure: null });

  it('guesses the host, shows each step and the server’s words, then saves and asks which app reads it — and the password is in no cache', async () => {
    const user = userEvent.setup();
    const { client, writes } = mount({ replies: { 'POST ': [ok(refused), ok(works())], 'PUT /mbx_1/reader': ok(mailbox()) } });
    await user.click(await screen.findByText('Mailbox login'));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));

    await user.type(within(dialog).getByLabelText('Email address'), 'help@gmail.com');
    expect((within(dialog).getByLabelText('Incoming server (IMAP)') as HTMLInputElement).value).toBe('imap.gmail.com');
    await user.type(within(dialog).getByLabelText('App password'), PASSWORD);
    await user.click(within(dialog).getByRole('button', { name: 'Test and save' }));

    const refusal = await within(dialog).findByText('The server refused the password', { selector: 'h3' });
    const steps = (step: string) => dialog.querySelector(`[data-part="step-${step}"]`)?.getAttribute('data-state');
    expect([steps('find'), steps('secure'), steps('sign-in'), steps('open'), steps('read')]).toEqual(['done', 'done', 'fail', 'wait', 'wait']);
    const words = refusal.closest('[data-part="refused"]')!.querySelector('pre')!;
    expect(words.getAttribute('dir')).toBe('ltr');
    expect(words.textContent).toBe('NO [AUTHENTICATIONFAILED] Invalid credentials (Failure)');
    expect(within(dialog).getByText(/create an app password/)).toBeTruthy();

    await user.click(within(dialog).getByRole('button', { name: 'Try again' }));
    expect(await within(dialog).findByText('It works. help@gmail.com is saved.')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Choose which app reads it' }));

    const reader = await screen.findByRole('dialog', { name: 'Which app reads it' });
    await user.click(within(reader).getByText('Support Desk'));
    await user.click(within(reader).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const sent = writes();
    expect(sent.map((call) => `${call.method} ${call.url}`)).toEqual(['POST /api/v1/mailboxes', 'POST /api/v1/mailboxes', 'PUT /api/v1/mailboxes/mbx_1/reader']);
    expect(sent[0]!.body).toEqual({ address: 'help@gmail.com', host: 'imap.gmail.com', port: 993, password: PASSWORD });
    expect(sent[2]!.body).toEqual({ revision: 1, reader: 'desk' });
    expect(JSON.stringify(client.getQueryCache().getAll().map((query) => query.state.data))).not.toContain(PASSWORD);
    expect(JSON.stringify(client.getMutationCache().getAll().map((mutation) => mutation.state.variables))).not.toContain(PASSWORD);
  });

  it('asks for what is missing before asking the server, and offers port 143 with STARTTLS', async () => {
    const user = userEvent.setup();
    const { writes } = mount();
    await user.click(await screen.findByText('Mailbox login'));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await user.click(within(dialog).getByRole('button', { name: 'Test and save' }));
    expect(within(dialog).getByText('Enter one e-mail address, like help@example.com.')).toBeTruthy();
    expect(within(dialog).getByText('Enter the password.')).toBeTruthy();
    expect(writes()).toEqual([]);
    await user.type(within(dialog).getByLabelText('Email address'), 'desk@wren.example');
    expect((within(dialog).getByLabelText('Incoming server (IMAP)') as HTMLInputElement).value).toBe('imap.wren.example');
    expect(within(dialog).getByRole('option', { name: '143 · STARTTLS' })).toBeTruthy();
  });

  it('says QQ Mail’s steps in its own words too', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByText('Mailbox login'));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await user.type(within(dialog).getByLabelText('Email address'), 'kefu@qq.com');
    expect((within(dialog).getByLabelText('Incoming server (IMAP)') as HTMLInputElement).value).toBe('imap.qq.com');
    expect(within(dialog).getByLabelText('Authorization code (授权码)')).toBeTruthy();
    expect(dialog.querySelector('[lang="zh-Hans"]')?.textContent).toContain('授权码');
  });
});

describe('one mailbox', () => {
  const day = (over: Partial<Mailbox> = {}): MailboxDay => ({
    mailbox: mailbox(over),
    hours: Array.from({ length: 24 }, (_, index) => ({ at: AT - (23 - index) * 3_600_000, received: index === 23 ? 3 : 0, done: index === 23 ? 2 : 0, ignored: 0, failed: 0, waiting: index === 23 ? 1 : 0 })),
    recent: [
      { at: AT, state: 'done', reason: null, tooLarge: false },
      { at: AT - 60_000, state: 'waiting', reason: null, tooLarge: true },
    ],
  });

  it('after a renumbering offers both ways on, and starts from now', async () => {
    const user = userEvent.setup();
    const { writes } = mount({
      mailboxId: 'mbx_1',
      list: listOf({ mailboxes: [mailbox()] }),
      day: day({ health: 'needs-person', paused: { reason: 'numbering-changed', at: AT, count: 12 } }),
      replies: { 'POST /mbx_1/start-from-now': ok({ connected: true, mailbox: mailbox(), passed: ['find', 'secure', 'sign-in', 'open', 'read'], failure: null }) },
    });
    expect(await screen.findByText('The mail server renumbered this mailbox')).toBeTruthy();
    expect(screen.getByText(/12 messages are in the inbox/)).toBeTruthy();
    expect((document.querySelector('[data-part="bring-in"]') as HTMLButtonElement).disabled).toBe(false);
    await user.click(document.querySelector('[data-part="start-from-now"]') as HTMLButtonElement);
    await waitFor(() => expect(writes().map((call) => `${call.method} ${call.url}`)).toEqual(['POST /api/v1/mailboxes/mbx_1/start-from-now']));
    expect(writes()[0]!.body).toEqual({ revision: 1 });
  });

  it.each([
    ['before a test', {}, 'Not known yet. Send a test to find out.'],
    ['the server a test found', { senderCheck: { state: 'found', server: 'mx.mailbox.example', at: AT } }, 'Done by mx.mailbox.example'],
    ['a server with no DMARC verdict', { senderCheck: { state: 'no-dmarc', server: null, at: AT } }, 'This mail server gives no DMARC verdict, so senders are not confirmed.'],
    ['Microsoft 365', { way: 'microsoft', senderCheck: { state: 'provider', server: null, at: null } }, 'Done by Microsoft 365, for mail from outside your organisation'],
  ] as const)('says whose sender checks its mail is judged by: %s', async (_case, over, words) => {
    mount({ mailboxId: 'mbx_1', list: listOf({ mailboxes: [mailbox()] }), day: day(over as Partial<Mailbox>) });
    expect(await screen.findByText('Sender checks')).toBeTruthy();
    expect(screen.getByText(words)).toBeTruthy();
  });

  it('does not offer to bring in more than a read takes', async () => {
    mount({ mailboxId: 'mbx_1', list: listOf({ mailboxes: [mailbox()] }), day: day({ health: 'needs-person', paused: { reason: 'gap', at: AT, count: 501 } }) });
    expect(await screen.findByText('Reading stopped after a long break')).toBeTruthy();
    expect((document.querySelector('[data-part="bring-in"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('says what became of each message, with no subject or sender, and how it is reached', async () => {
    mount({ mailboxId: 'mbx_1', list: listOf({ mailboxes: [mailbox()] }), day: day() });
    await screen.findByText('What happened');
    const list = document.querySelector<HTMLElement>('[data-part="mailbox-recent"]')!;
    expect(within(list).getByText('Read by the app')).toBeTruthy();
    expect(within(list).getByText('Waiting for the app')).toBeTruthy();
    expect(within(list).getByText(/Over 25 MB/)).toBeTruthy();
    expect(screen.getByText('imap.gmail.com:993')).toBeTruthy();
    expect(screen.getByText('Saved, never shown')).toBeTruthy();
    expect(screen.getByText('3 messages arrived in the last 24 hours.')).toBeTruthy();
    const totals = document.querySelector('[data-part="mailbox-day-totals"]')!;
    expect([...totals.querySelectorAll('dt')].map((term) => `${term.textContent} ${term.nextElementSibling!.textContent}`)).toEqual(['Read by the app 2', 'Waiting for the app 1', 'Skipped by the app 0', 'The app could not read it 0']);
  });

  it('changes the connection without sending the password unless one is typed', async () => {
    const user = userEvent.setup();
    const { writes } = mount({
      mailboxId: 'mbx_1',
      list: listOf({ mailboxes: [mailbox()] }),
      day: day(),
      replies: { 'PATCH /mbx_1': ok({ connected: true, mailbox: mailbox({ revision: 2, port: 143 }), passed: ['find', 'secure', 'sign-in', 'open', 'read'], failure: null }) },
    });
    await user.click(await screen.findByRole('button', { name: 'Change connection' }));
    const dialog = await screen.findByRole('dialog');
    await user.selectOptions(within(dialog).getByLabelText('Port'), '143');
    await user.click(within(dialog).getByRole('button', { name: 'Test and save' }));
    expect(await within(dialog).findByText('It works. help@gmail.com is saved.')).toBeTruthy();
    expect(writes()[0]!.body).toEqual({ revision: 1, host: 'imap.gmail.com', port: 143 });
  });

  it('says what stops and what stays before removing, then goes back to the list', async () => {
    const user = userEvent.setup();
    const { writes, opened } = mount({ mailboxId: 'mbx_1', list: listOf({ mailboxes: [mailbox()] }), day: day(), replies: { 'DELETE /mbx_1': { status: 204, body: null } } });
    await user.click(await screen.findByRole('button', { name: 'Remove' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Every message stays in the mailbox. Nothing in it is changed.')).toBeTruthy();
    expect(within(dialog).getByText('No new mail from it reaches Support Desk.')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Remove mailbox' }));
    await waitFor(() => expect(opened).toEqual([null]));
    expect(writes().map((call) => `${call.method} ${call.url}`)).toEqual(['DELETE /api/v1/mailboxes/mbx_1']);
  });
});

describe('signing in with Microsoft or Google', () => {
  const OPEN: MailboxWayView[] = [
    { way: 'imap', available: true, reason: null },
    { way: 'microsoft', available: true, reason: null },
    { way: 'google', available: true, reason: null },
    { way: 'resend', available: false, reason: 'later' },
  ];
  const SECRET = 'Qx8~fake-client-secret-value';
  const AUTHORIZE = 'https://login.microsoftonline.com/tenant/oauth2/v2.0/authorize?state=s';
  const signedIn = mailbox({ id: 'mbx_2', way: 'microsoft', address: 'help@hearth.example', host: 'graph.microsoft.com', port: 443, username: 'help@hearth.example', reader: null, health: 'waiting-for-app', heldBack: 'no-reader' });
  const waiting = ok({ state: 'waiting', outcome: null, signedInAs: null, mailboxId: null, signInEndsAt: null });
  const savedApp = (provider: 'microsoft' | 'google'): MailboxesList['apps'] =>
    NO_APPS.map((one) => (one.provider === provider ? { ...one, saved: true, clientId: provider === 'google' ? '123-abc.apps.googleusercontent.com' : '11111111-2222-3333-4444-555555555555', audience: 'work', tenant: provider === 'google' ? null : '99999999-2222-3333-4444-555555555555', secretSaved: true, updatedAt: AT } : one));

  it('walks the registration with the real return address, saves the app, signs in in a new tab, and asks which app reads it — the secret in no cache', async () => {
    const user = userEvent.setup();
    const opened = vi.fn();
    vi.stubGlobal('open', opened);
    const { client, writes } = mount({
      list: listOf({ ways: OPEN }),
      day: { mailbox: signedIn, hours: [], recent: [] },
      replies: {
        'PUT /apps/microsoft': ok(savedApp('microsoft')[0]),
        'POST /sign-in': ok({ id: 'si_1', authorizeUrl: AUTHORIZE }),
        'GET /sign-in/si_1': [waiting, ok({ state: 'ended', outcome: 'connected', signedInAs: 'help@hearth.example', mailboxId: 'mbx_2', signInEndsAt: null })],
        'PUT /mbx_2/reader': ok(signedIn),
      },
    });
    await user.click(await screen.findByText('Sign in with Microsoft'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(CALLBACK)).toBeTruthy();
    expect(within(dialog).getByText('Mail.Read')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'I’ve registered it' }));

    await user.click(within(dialog).getByRole('button', { name: 'Save and continue' }));
    expect(within(dialog).getByText('Paste the client ID.')).toBeTruthy();
    await user.type(within(dialog).getByLabelText('Application (client) ID'), '11111111-2222-3333-4444-555555555555');
    await user.type(within(dialog).getByLabelText('Directory (tenant) ID'), '99999999-2222-3333-4444-555555555555');
    await user.type(within(dialog).getByLabelText('Client secret Value'), SECRET);
    await user.click(within(dialog).getByRole('button', { name: 'Save and continue' }));

    await user.type(await within(dialog).findByLabelText('Email address'), 'help@hearth.example');
    expect(within(dialog).getByText('Read your mail')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Sign in with Microsoft' }));
    expect(opened).toHaveBeenCalledWith(AUTHORIZE, '_blank', 'noopener,noreferrer');
    expect(await within(dialog).findByText(/Waiting for you to sign in/)).toBeTruthy();
    expect(await within(dialog).findByText('Connected. Signed in as help@hearth.example.', {}, { timeout: 6000 })).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Choose which app reads it' }));
    expect(await screen.findByRole('dialog', { name: 'Which app reads it' })).toBeTruthy();

    const sent = writes();
    expect(sent.map((call) => `${call.method} ${call.url}`)).toEqual(['PUT /api/v1/mailboxes/apps/microsoft', 'POST /api/v1/mailboxes/sign-in']);
    expect(sent[0]!.body).toEqual({ clientId: '11111111-2222-3333-4444-555555555555', clientSecret: SECRET, audience: 'work', tenant: '99999999-2222-3333-4444-555555555555' });
    expect(sent[1]!.body).toEqual({ provider: 'microsoft', address: 'help@hearth.example' });
    expect(JSON.stringify(client.getQueryCache().getAll().map((query) => query.state.data))).not.toContain(SECRET);
  }, 15_000);

  it('a saved app goes straight to signing in, shows its secret only as saved, and a shared mailbox asks for the shared permission', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('open', vi.fn());
    const { writes } = mount({
      list: listOf({ ways: OPEN, apps: savedApp('microsoft') }),
      replies: { 'POST /sign-in': ok({ id: 'si_1', authorizeUrl: AUTHORIZE }), 'GET /sign-in/si_1': ok({ state: 'ended', outcome: 'no-access', signedInAs: 'rhea@hearth.example', mailboxId: null, signInEndsAt: null }) },
    });
    await user.click(await screen.findByText('Sign in with Microsoft'));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Email address'), 'returns@hearth.example');
    await user.click(within(dialog).getByText('A shared mailbox'));
    expect(within(dialog).getByText('Mail.Read.Shared')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Sign in with Microsoft' }));
    expect(await within(dialog).findByText(/rhea@hearth.example cannot open returns@hearth.example/, {}, { timeout: 6000 })).toBeTruthy();
    expect(writes()[0]!.body).toEqual({ provider: 'microsoft', address: 'returns@hearth.example', shared: true });

    await user.click(within(dialog).getByRole('button', { name: 'Change your app’s details' }));
    expect(within(dialog).getByText('Client secret saved. It is never shown again.')).toBeTruthy();
    expect(within(dialog).queryByLabelText('Client secret Value')).toBeNull();
  }, 15_000);

  it('says why signing in cannot work on this address, and offers personal Gmail the Mailbox login', async () => {
    const user = userEvent.setup();
    mount({ list: listOf({ ways: OPEN, callback: { uri: 'http://192.168.1.20:4600/api/v1/mailboxes/sign-in/callback', problems: { microsoft: 'raw-ip', google: 'raw-ip' } } }) });
    await user.click(await screen.findByText('Sign in with Google'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/is a raw IP address/)).toBeTruthy();
    expect((within(dialog).getByRole('button', { name: 'I’ve registered it' }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(within(dialog).getByRole('button', { name: 'Use Mailbox login instead' }));
    expect(await screen.findByRole('dialog', { name: /Connect a mailbox/ })).toBeTruthy();
  });

  it('an ended sign-in says whose, and signing in again names the same account', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('open', vi.fn());
    const ended = mailbox({ ...signedIn, reader: 'desk', health: 'failing', heldBack: null, error: { code: 'signed-out', step: 'sign-in', detail: null, at: AT }, failingSince: AT });
    const { writes } = mount({ list: listOf({ ways: OPEN, apps: savedApp('microsoft'), mailboxes: [ended] }), replies: { 'POST /sign-in': ok({ id: 'si_1', authorizeUrl: AUTHORIZE }), 'GET /sign-in/si_1': waiting } });
    const banner = (await screen.findByText('help@hearth.example stopped receiving mail')).closest('[data-part="mailbox-stopped"]') as HTMLElement;
    expect(banner.textContent).toContain('Sign in again as help@hearth.example');
    await user.click(screen.getByRole('button', { name: 'Sign in again' }));
    const dialog = await screen.findByRole('dialog', { name: 'Sign in again to help@hearth.example' });
    expect(within(dialog).queryByLabelText('Email address')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Sign in with Microsoft' }));
    await waitFor(() => expect(writes()[0]?.body).toEqual({ provider: 'microsoft', mailboxId: 'mbx_2' }));
  });
});

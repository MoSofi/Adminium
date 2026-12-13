// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Microsoft and Google mailboxes, against a local fake of their sign-in and
 * their read calls (`helpers/oauth-fake.ts`).
 *
 *   1. On every engine: the owner's app, whose secret is never shown; a
 *      sign-in that connects only the address named (or a shared mailbox it
 *      can open), at "now", read only; the inbox read once a minute, each mail
 *      once; an ended sign-in told at once and mended only by the same
 *      account; a forgotten place read again from the last mail less an hour;
 *      the bounds.
 *   2. The return address: https on a name, or this computer.
 *   3. The whole server: the routes under the settings grant, the callback
 *      that reads no session, no secret or token in any reply or audit entry,
 *      and nothing read with network features off.
 */
import { settingsRepo, usersRepo } from '@adminium/meta';
import { sql } from 'kysely';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createMailInboundChannel, MAIL_INBOUND_CHANNEL, MAIL_TOO_LARGE_KIND } from '../src/email/inbound/index.js';
import {
  callbackOf,
  createMailboxPoller,
  createMailboxService,
  createMailboxSignIn,
  createMailboxStore,
  fetchApi,
  MAILBOX_MESSAGE_MAX,
  MAILBOX_POLL_MAX,
  MAILBOX_WAITING_MAX,
  readerFor,
  SIGN_IN_MS,
  type MailboxAlert,
  type MailboxSignIn,
  type MailboxStore,
} from '../src/email/mailbox/index.js';
import { createInboundCore, inboundCatchUpSchedule, type InboundCore } from '../src/inbound/index.js';
import { adminPasswordHash } from './auth-helpers.js';
import { FAKE_CLIENTS, OAuthFake, type FakeAccount } from './helpers/oauth-fake.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const T0 = 1_800_000_000_000;
const ORIGIN = 'https://desk.example';
const ADDRESS = 'help@desk.example';
const ME: FakeAccount = { subject: 'subject-help', address: ADDRESS };
const WORDS = 'my parcel never came';
const reach = async () => ({ open: true, origin: ORIGIN });

function mail(n: number | string, extra = ''): string {
  return [`From: Marta <marta@lumen.example>`, `To: ${ADDRESS}`, `Subject: Order ${String(n)}`, `Message-ID: <${String(n)}@lumen.example>`, ...(extra === '' ? [] : [extra]), '', `${WORDS} ${String(n)}`, ''].join('\r\n');
}

const stateOf = (authorizeUrl: string): string => new URL(authorizeUrl).searchParams.get('state')!;
const scopeOf = (authorizeUrl: string): string => new URL(authorizeUrl).searchParams.get('scope')!;

describe.each(META_ENGINES)('Microsoft and Google mailboxes — $name', (engine) => {
  const only = engine.available ? it : it.skip;
  const SECRET = 'a-mailbox-test-secret-of-some-length';
  let handle: MetaHandle;
  let fake: OAuthFake;
  let clock: number;
  let store: MailboxStore;
  let core: InboundCore;
  let alerts: MailboxAlert[];
  let signIn: MailboxSignIn;
  let service: ReturnType<typeof createMailboxService>;
  let poller: ReturnType<typeof createMailboxPoller>;
  let person: string;

  beforeAll(async () => {
    if (!engine.available) return;
    handle = await engine.make();
    person = (await usersRepo(handle.meta).create({ email: 'owner@desk.example', name: 'Owner', passwordHash: await adminPasswordHash() })).id;
  }, 120_000);
  afterAll(async () => {
    if (engine.available) await handle.destroy();
  });
  beforeEach(async () => {
    if (!engine.available) return;
    for (const table of ['adminium_inbound_events', 'adminium_mailbox_sign_ins', 'adminium_mailboxes', 'adminium_mailbox_apps']) await sql`delete from ${sql.table(table)}`.execute(handle.meta.db);
    clock = T0;
    alerts = [];
    fake = await new OAuthFake().start();
    const now = () => clock;
    store = createMailboxStore(handle.meta);
    core = createInboundCore({ meta: handle.meta, secret: SECRET, channels: [createMailInboundChannel({ reach })], now, enqueue: async () => undefined });
    signIn = createMailboxSignIn({ meta: handle.meta, store, secret: SECRET, publicOrigin: async () => ORIGIN, endpoints: fake.endpoints, fetch: fetchApi, now });
    const api = { context: signIn.contextFor, reader: (kind: 'microsoft' | 'google') => readerFor(kind, fetchApi, fake.endpoints) };
    poller = createMailboxPoller({ meta: handle.meta, store, secret: SECRET, allowed: () => true, alert: async (_mailbox, why) => void alerts.push(why), now, api });
    service = createMailboxService({
      meta: handle.meta,
      store,
      secret: SECRET,
      policy: () => ({ allowed: true, reason: null }),
      networkFeatures: true,
      readers: async () => [{ key: 'desk', name: 'Desk' }],
      sending: async () => true,
      api,
      now,
    });
  });
  afterEach(async () => {
    if (engine.available) await fake.stop();
  });

  const events = () => handle.meta.db.selectFrom('adminium_inbound_events').select(['account', 'kind', 'source', 'providerId', 'occurredAt']).orderBy('providerId').execute();
  const poll = async (id: string) => poller.pollOne((await store.get(id))!, (input) => core.accept(input));
  const row = async (id: string) => (await store.get(id))!;

  async function appSaved(provider: 'microsoft' | 'google'): Promise<void> {
    await signIn.saveApp(provider, { clientId: FAKE_CLIENTS[provider].id, clientSecret: FAKE_CLIENTS[provider].secret, audience: 'work', tenant: 'contoso.onmicrosoft.com' }, person);
  }

  /** Signs in as `account` for `address`, and gives back how it ended. */
  async function signedIn(provider: 'microsoft' | 'google', account: FakeAccount, input: { address?: string; shared?: boolean; mailboxId?: string } = { address: account.address }) {
    const started = await signIn.start({ provider, ...input }, person);
    const code = fake.codeFor(provider, account, scopeOf(started.authorizeUrl));
    const ended = await signIn.complete({ state: stateOf(started.authorizeUrl), code, error: null });
    return { ...ended, started };
  }

  /** Connected, read by the desk. */
  async function connected(provider: 'microsoft' | 'google', account: FakeAccount = ME): Promise<string> {
    await appSaved(provider);
    const ended = await signedIn(provider, account);
    expect(ended.outcome).toBe('connected');
    await service.setReader(ended.mailboxId!, (await row(ended.mailboxId!)).revision, 'desk');
    return ended.mailboxId!;
  }

  only('keeps the owner’s app, and never shows its secret again', async () => {
    expect((await signIn.apps()).map((one) => [one.provider, one.saved])).toEqual([
      ['microsoft', false],
      ['google', false],
    ]);
    await expect(signIn.saveApp('microsoft', { clientId: 'not-a-guid', clientSecret: 'x' }, person)).rejects.toMatchObject({ reason: 'client-id' });
    await expect(signIn.saveApp('microsoft', { clientId: FAKE_CLIENTS.microsoft.id, clientSecret: 'x', audience: 'work' }, person)).rejects.toMatchObject({ reason: 'tenant' });
    await expect(signIn.saveApp('google', { clientId: FAKE_CLIENTS.google.id }, person)).rejects.toMatchObject({ reason: 'secret' });
    const saved = await signIn.saveApp('microsoft', { clientId: FAKE_CLIENTS.microsoft.id, clientSecret: FAKE_CLIENTS.microsoft.secret, audience: 'work', tenant: 'contoso.onmicrosoft.com' }, person);
    expect(saved).toMatchObject({ provider: 'microsoft', saved: true, secretSaved: true, clientId: FAKE_CLIENTS.microsoft.id, audience: 'work', tenant: 'contoso.onmicrosoft.com' });
    expect(JSON.stringify(await signIn.apps())).not.toContain(FAKE_CLIENTS.microsoft.secret);
    const kept = await handle.meta.db.selectFrom('adminium_mailbox_apps').select('sealedSecret').executeTakeFirstOrThrow();
    expect(kept.sealedSecret).not.toContain(FAKE_CLIENTS.microsoft.secret);
    // Saved again without a secret: the one kept stays. A personal app has no directory.
    await signIn.saveApp('microsoft', { clientId: FAKE_CLIENTS.microsoft.id, audience: 'personal' }, person);
    expect((await signIn.app('microsoft'))).toMatchObject({ clientSecret: FAKE_CLIENTS.microsoft.secret, audience: 'personal', tenant: null });
    const started = await signIn.start({ provider: 'microsoft', address: ADDRESS }, person);
    expect(new URL(started.authorizeUrl).pathname).toBe('/ms-login/consumers/oauth2/v2.0/authorize');
  });

  only('Microsoft: connects the address named, at "now", and reads only new inbox mail, once, read only', async () => {
    await appSaved('microsoft');
    fake.deliver(ADDRESS, mail('old'), clock - HOUR);
    const { started, outcome, mailboxId } = await signedIn('microsoft', ME);
    const url = new URL(started.authorizeUrl);
    expect(url.pathname).toBe('/ms-login/contoso.onmicrosoft.com/oauth2/v2.0/authorize');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: FAKE_CLIENTS.microsoft.id,
      redirect_uri: `${ORIGIN}/api/v1/mailboxes/sign-in/callback`,
      response_type: 'code',
      code_challenge_method: 'S256',
      login_hint: ADDRESS,
    });
    // Read only, and never a shared mailbox's permission unless one was named.
    expect(scopeOf(started.authorizeUrl).split(' ')).toEqual(['openid', 'offline_access', 'https://graph.microsoft.com/User.Read', 'https://graph.microsoft.com/Mail.Read']);
    expect(outcome).toBe('connected');
    expect(await signIn.status(started.id, person)).toMatchObject({ state: 'ended', outcome: 'connected', signedInAs: ADDRESS, mailboxId });
    // Only the person who started can ask.
    expect(await signIn.status(started.id, 'usr_someone_else')).toBeNull();
    // The state is spent once.
    expect((await signIn.complete({ state: stateOf(started.authorizeUrl), code: 'again', error: null })).outcome).toBe('expired');

    const id = mailboxId!;
    expect(await row(id)).toMatchObject({ kind: 'microsoft', address: ADDRESS, username: ADDRESS, subject: ME.subject, host: 'graph.microsoft.com', reader: null });
    expect((await service.get(id)).shared).toBe(false);
    // Nothing read until an app reads it: the place holds.
    expect(await poll(id)).toEqual({ outcome: 'held', stored: 0 });
    await service.setReader(id, (await row(id)).revision, 'desk');

    clock += MINUTE;
    fake.deliver(ADDRESS, mail(1), clock);
    fake.deliver(ADDRESS, mail(2), clock);
    fake.deliver(ADDRESS, mail('junk'), clock, 'junk');
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 2 });
    const stored = await events();
    expect(stored.map((one) => one.source)).toEqual(['graph', 'graph']);
    expect(stored.every((one) => one.account === stored[0]!.account && Number(one.occurredAt) === clock)).toBe(true);
    expect(await row(id)).toMatchObject({ lastMessageAt: clock, backlog: 0, error: null, heldBack: null });
    expect((await service.get(id)).health).toBe('healthy');
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 0 });

    // A mail rescued from Junk is new to the inbox.
    const junk = fake.deliver(ADDRESS, mail('rescued'), clock, 'junk');
    fake.rescue(junk);
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 1 });
    expect(await events()).toHaveLength(3);
    // Only reads, ever, besides the token calls.
    expect(fake.calls.filter((call) => !call.startsWith('GET ') && !/^POST \/ms-login\/[^/]+\/oauth2\/v2\.0\/token$/.test(call))).toEqual([]);
  });

  only('Google: the same through Gmail’s history, and a sign-in Google ends after 7 days is said', async () => {
    fake.googleRefreshLife = 604_799;
    await appSaved('google');
    fake.deliver(ADDRESS, mail('old'), clock - HOUR);
    const { started, outcome, mailboxId } = await signedIn('google', ME);
    const params = new URL(started.authorizeUrl).searchParams;
    expect(params.get('scope')).toBe('openid email https://www.googleapis.com/auth/gmail.readonly');
    expect(params.get('access_type')).toBe('offline');
    expect(outcome).toBe('connected');
    const id = mailboxId!;
    expect((await row(id)).signInEndsAt).toBe(clock + 604_799_000);
    expect(await signIn.status(started.id, person)).toMatchObject({ signInEndsAt: clock + 604_799_000 });
    await service.setReader(id, (await row(id)).revision, 'desk');

    clock += MINUTE;
    fake.deliver(ADDRESS, mail(1), clock);
    fake.deliver(ADDRESS, mail('sent'), clock, 'sent');
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 1 });
    expect((await events()).map((one) => one.source)).toEqual(['gmail']);
    expect(Number((await events())[0]!.occurredAt)).toBe(clock);
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 0 });
    expect(fake.calls.filter((call) => !call.startsWith('GET ') && call !== 'POST /g-token/token')).toEqual([]);
  });

  only('connects nothing for another account, a missing permission or a no', async () => {
    await appSaved('microsoft');
    await appSaved('google');
    expect((await signedIn('microsoft', { subject: 's-2', address: 'marta@desk.example' }, { address: ADDRESS })).outcome).toBe('other-account');
    fake.googleGrants = 'openid email';
    expect((await signedIn('google', ME)).outcome).toBe('missing-permission');
    fake.googleGrants = null;
    const started = await signIn.start({ provider: 'google', address: ADDRESS }, person);
    expect((await signIn.complete({ state: stateOf(started.authorizeUrl), code: null, error: 'access_denied' })).outcome).toBe('declined');
    expect((await signIn.status(started.id, person))!.outcome).toBe('declined');
    // Too late.
    const late = await signIn.start({ provider: 'google', address: ADDRESS }, person);
    clock += SIGN_IN_MS + 1;
    expect((await signIn.complete({ state: stateOf(late.authorizeUrl), code: 'x', error: null })).outcome).toBe('expired');
    expect((await signIn.status(late.id, person))!.outcome).toBe('expired');
    // A wrong secret at the provider.
    fake.secrets.microsoft = 'rotated';
    expect((await signedIn('microsoft', ME)).outcome).toBe('app-refused');
    expect(await store.list()).toEqual([]);
  });

  only('Microsoft: a shared mailbox is asked for only when named, and connects only when the account can open it', async () => {
    await appSaved('microsoft');
    const shared = 'returns@desk.example';
    const marta: FakeAccount = { subject: 's-marta', address: 'marta@desk.example' };
    const refused = await signedIn('microsoft', marta, { address: shared, shared: true });
    expect(scopeOf(refused.started.authorizeUrl)).toContain('Mail.Read.Shared');
    expect(new URL(refused.started.authorizeUrl).searchParams.get('login_hint')).toBeNull();
    expect(refused.outcome).toBe('no-access');
    marta.canOpen = [shared];
    const made = await signedIn('microsoft', marta, { address: shared, shared: true });
    expect(made.outcome).toBe('connected');
    const id = made.mailboxId!;
    expect(await service.get(id)).toMatchObject({ address: shared, username: marta.address, shared: true });
    await service.setReader(id, (await row(id)).revision, 'desk');
    clock += MINUTE;
    fake.deliver(shared, mail('to-returns'), clock);
    fake.deliver(marta.address, mail('to-marta'), clock);
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 1 });
    expect(fake.calls.some((call) => call.includes('/users/returns%40desk.example/'))).toBe(true);
    // Google reads only the account that signed in.
    await appSaved('google');
    await expect(signIn.start({ provider: 'google', address: 'other@desk.example', shared: true }, person)).rejects.toMatchObject({ reason: 'not-shared' });
  });

  only('an ended sign-in tells the admins at once, naming it; only the same account signing in again mends it', async () => {
    const id = await connected('microsoft');
    clock += 2 * HOUR;
    fake.revoke(ADDRESS);
    expect(await poll(id)).toEqual({ outcome: 'failed', stored: 0 });
    expect(await row(id)).toMatchObject({ error: { code: 'signed-out', step: 'sign-in' } });
    expect((await service.get(id)).health).toBe('failing');
    expect(alerts).toEqual(['signed-out']);
    clock += MINUTE;
    expect(await poll(id)).toEqual({ outcome: 'failed', stored: 0 });
    expect(alerts).toEqual(['signed-out']);

    expect((await signedIn('microsoft', { subject: 'someone-else', address: ADDRESS }, { mailboxId: id })).outcome).toBe('another-account');
    expect((await row(id)).error).not.toBeNull();
    const again = await signedIn('microsoft', ME, { mailboxId: id });
    expect(again).toMatchObject({ outcome: 'signed-in-again', mailboxId: id });
    expect(await row(id)).toMatchObject({ error: null, alertedAt: null, failingSince: null });
    clock += MINUTE;
    fake.deliver(ADDRESS, mail('after'), clock);
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 1 });

    // An access token refused even right after it was renewed: ended too.
    fake.refuseAccess = true;
    clock += 2 * HOUR;
    expect(await poll(id)).toEqual({ outcome: 'failed', stored: 0 });
    expect(await row(id)).toMatchObject({ error: { code: 'signed-out' } });
    fake.refuseAccess = false;
  });

  only('a forgotten place is read again from the last mail less an hour: nothing twice, nothing older', async () => {
    for (const provider of ['microsoft', 'google'] as const) {
      await sql`delete from adminium_inbound_events`.execute(handle.meta.db);
      await sql`delete from adminium_mailboxes`.execute(handle.meta.db);
      const address = `${provider}@desk.example`;
      const account = { subject: `s-${provider}`, address };
      const id = await connected(provider, account);
      clock += MINUTE;
      fake.deliver(address, mail(`${provider}-1`), clock);
      expect(await poll(id)).toEqual({ outcome: 'read', stored: 1 });
      const lastMessageAt = clock;
      // Older than the last mail less an hour: never read again.
      fake.deliver(address, mail(`${provider}-old`), lastMessageAt - 2 * HOUR);
      fake.forgetPlaces();
      fake.forgetWithCode = provider === 'microsoft';
      clock += 3 * MINUTE;
      fake.deliver(address, mail(`${provider}-2`), clock);
      const before = (await row(id)).cursor;
      expect(await poll(id)).toEqual({ outcome: 'read', stored: 1 });
      expect((await row(id)).cursor).not.toBe(before);
      expect((await events()).map((one) => one.providerId).length).toBe(2);
      clock += MINUTE;
      fake.deliver(address, mail(`${provider}-3`), clock);
      expect(await poll(id)).toEqual({ outcome: 'read', stored: 1 });
      expect(await events()).toHaveLength(3);
    }
  });

  only(`Gmail: more than ${String(MAILBOX_POLL_MAX)} since a forgotten place stops for a person`, async () => {
    const id = await connected('google');
    clock += MINUTE;
    for (let n = 0; n <= MAILBOX_POLL_MAX; n += 1) fake.deliver(ADDRESS, mail(`many-${String(n)}`), clock);
    fake.forgetPlaces();
    clock += MINUTE;
    expect(await poll(id)).toEqual({ outcome: 'paused', stored: 0 });
    expect(await row(id)).toMatchObject({ paused: { reason: 'gap', count: MAILBOX_POLL_MAX + 1 } });
    expect(alerts).toEqual(['gap']);
    // Start from now: what waits stays in the mailbox.
    const restarted = await service.startFromNow(id, (await row(id)).revision);
    expect(restarted.connected).toBe(true);
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 0 });
  });

  only(`the bounds: ${String(MAILBOX_POLL_MAX)} a poll, nothing more while ${String(MAILBOX_WAITING_MAX)} wait, a mail too large kept as its header`, async () => {
    const id = await connected('microsoft');
    clock += MINUTE;
    for (let n = 0; n < MAILBOX_WAITING_MAX + 10; n += 1) fake.deliver(ADDRESS, mail(`b-${String(n)}`), clock);
    expect(await poll(id)).toEqual({ outcome: 'read', stored: MAILBOX_WAITING_MAX + 10 });
    // Nothing reads them yet: nothing more is fetched.
    fake.deliver(ADDRESS, mail('waits'), clock);
    expect(await poll(id)).toEqual({ outcome: 'held', stored: 0 });
    expect(await row(id)).toMatchObject({ heldBack: 'backpressure' });
    await sql`delete from adminium_inbound_events`.execute(handle.meta.db);

    fake.deliver(ADDRESS, `${mail('large')}${'a'.repeat(MAILBOX_MESSAGE_MAX)}\r\n`, clock);
    for (let n = 0; n < MAILBOX_POLL_MAX + 20; n += 1) fake.deliver(ADDRESS, mail(`c-${String(n)}`), clock);
    const first = await poll(id);
    expect(first.outcome).toBe('read');
    expect(first.stored).toBeLessThanOrEqual(MAILBOX_POLL_MAX);
    expect((await row(id)).backlog).toBeGreaterThan(0);
    const kinds = await handle.meta.db.selectFrom('adminium_inbound_events').select('kind').where('kind', '=', MAIL_TOO_LARGE_KIND).execute();
    expect(kinds).toHaveLength(1);
    await sql`delete from adminium_inbound_events`.execute(handle.meta.db);
    const second = await poll(id);
    expect(first.stored + second.stored).toBe(MAILBOX_POLL_MAX + 22);
    expect((await row(id)).backlog).toBe(0);
  }, 60_000);
});

describe('the sign-in’s return address', () => {
  it('is https on a name, or this computer', () => {
    expect(callbackOf('https://desk.example.com')).toEqual({ uri: 'https://desk.example.com/api/v1/mailboxes/sign-in/callback', problems: { microsoft: null, google: null } });
    expect(callbackOf('http://localhost:4600').problems).toEqual({ microsoft: null, google: null });
    expect(callbackOf('http://127.0.0.1:4600').problems).toEqual({ microsoft: null, google: null });
    expect(callbackOf('http://desk.example.com').problems).toEqual({ microsoft: 'not-https', google: 'not-https' });
    expect(callbackOf('https://192.168.1.20').problems).toEqual({ microsoft: 'raw-ip', google: 'raw-ip' });
    expect(callbackOf('https://desk.local').problems).toEqual({ microsoft: null, google: 'local-name' });
    expect(callbackOf(null)).toEqual({ uri: null, problems: { microsoft: 'not-set', google: 'not-set' } });
  });
});

const idColumn = { ref: 'id', type: 'int', role: 'pk' };
function deskApp(): Record<string, unknown> {
  const en = (value: string) => ({ 'en-US': value });
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'desk',
    name: 'Desk',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'AGPL-3.0-only',
    description: { key: 'mft.desk.desc', fallback: 'A desk.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.3.38', engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'desk', label: en('Desk'), order: 1 }],
    requiredSchema: { prefixed: true, tables: [{ ref: 'notes', keyField: 'name', columns: [idColumn, { ref: 'name', type: 'text', maxLength: 80 }] }] },
    pages: [{ ref: 'desk-notes', template: 'page-crud', title: { key: 't.notes', fallback: 'Notes' }, nav: { group: 'desk', icon: 'list', order: 1 }, bindings: { rows: 'notes' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

describe('the whole server, with a Microsoft mailbox', () => {
  let s: WholeServer;
  let fake: OAuthFake;
  const replies: string[] = [];
  const said = (res: Reply): Reply => {
    replies.push(res.body);
    return res;
  };
  const dataOf = <T>(res: Reply): T => (res.json() as { data: T }).data;

  beforeAll(async () => {
    fake = await new OAuthFake().start();
    s = await wholeServer('sqlite', deskApp(), {
      people: { clerk: [] },
      compose: { mailboxSeams: { endpoints: fake.endpoints, readers: async () => [{ key: 'desk', name: 'Desk' }] } },
    });
    await settingsRepo(s.meta).set('system.publicOrigin', ORIGIN, { updatedBy: null });
  }, 240_000);
  afterAll(async () => {
    await s?.close();
    await fake?.stop();
  });

  it('saves the app, signs in through the callback with no session, and reads on the channel’s own minute', async () => {
    const listed = said(await s.get('owner', '/api/v1/mailboxes'));
    expect(listed.statusCode, listed.body).toBe(200);
    expect(dataOf<Record<string, unknown>>(listed)).toMatchObject({
      ways: [{ way: 'imap', available: true }, { way: 'microsoft', available: true, reason: null }, { way: 'google', available: true, reason: null }, { way: 'resend', reason: 'later' }],
      apps: [{ provider: 'microsoft', saved: false }, { provider: 'google', saved: false }],
      callback: { uri: `${ORIGIN}/api/v1/mailboxes/sign-in/callback`, problems: { microsoft: null, google: null } },
    });
    const early = said(await s.send('owner', 'POST', '/api/v1/mailboxes/sign-in', { provider: 'microsoft', address: ADDRESS }));
    expect(early.statusCode).toBe(409);
    expect(early.json()).toMatchObject({ error: { details: { reason: 'no-app' } } });

    const saved = said(await s.send('owner', 'PUT', '/api/v1/mailboxes/apps/microsoft', { clientId: FAKE_CLIENTS.microsoft.id, clientSecret: FAKE_CLIENTS.microsoft.secret, audience: 'work', tenant: 'contoso.onmicrosoft.com' }));
    expect(saved.statusCode, saved.body).toBe(200);
    expect(dataOf<Record<string, unknown>>(saved)).toMatchObject({ saved: true, secretSaved: true });
    expect((await s.send('owner', 'PUT', '/api/v1/mailboxes/apps/microsoft', { clientId: 'nope' })).statusCode).toBe(422);

    const started = said(await s.send('owner', 'POST', '/api/v1/mailboxes/sign-in', { provider: 'microsoft', address: ADDRESS }));
    expect(started.statusCode, started.body).toBe(200);
    const { id, authorizeUrl } = dataOf<{ id: string; authorizeUrl: string }>(started);
    expect(dataOf<Record<string, unknown>>(await s.get('owner', `/api/v1/mailboxes/sign-in/${id}`))).toMatchObject({ state: 'waiting', outcome: null });

    // The provider's return: no session, maybe another browser.
    const code = fake.codeFor('microsoft', ME, scopeOf(authorizeUrl));
    const back = await s.app.inject({ method: 'GET', url: `/api/v1/mailboxes/sign-in/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(stateOf(authorizeUrl))}` });
    expect(back.statusCode, back.body).toBe(303);
    const status = dataOf<{ outcome: string; mailboxId: string }>(await s.get('owner', `/api/v1/mailboxes/sign-in/${id}`));
    expect(status).toMatchObject({ outcome: 'connected', signedInAs: ADDRESS });
    expect(back.headers.location).toBe(`/settings/mailboxes/${status.mailboxId}?signIn=connected`);
    expect(back.headers['cache-control']).toBe('no-store');
    // The same answer again does nothing.
    const twice = await s.app.inject({ method: 'GET', url: `/api/v1/mailboxes/sign-in/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(stateOf(authorizeUrl))}` });
    expect(twice.headers.location).toBe('/settings/mailboxes?signIn=expired');

    const mailbox = dataOf<{ mailboxes: { id: string; revision: number; way: string }[] }>(await s.get('owner', '/api/v1/mailboxes')).mailboxes[0]!;
    expect(mailbox.way).toBe('microsoft');
    expect((await s.send('owner', 'PATCH', `/api/v1/mailboxes/${mailbox.id}`, { revision: mailbox.revision, host: 'x.example', port: 993 })).statusCode).toBe(409);
    said(await s.send('owner', 'PUT', `/api/v1/mailboxes/${mailbox.id}/reader`, { revision: mailbox.revision, reader: 'desk' }));
    fake.deliver(ADDRESS, mail('after'), Date.now() + 1000);
    await s.scheduler.trigger(inboundCatchUpSchedule(MAIL_INBOUND_CHANNEL));
    await s.jobs();
    expect(await s.meta.db.selectFrom('adminium_inbound_events').select(['source', 'kind']).execute()).toEqual([{ source: 'graph', kind: 'message' }]);
  });

  it('answers only a signed-in person who manages settings, and no reply or audit entry carries a secret or a token', async () => {
    expect((await s.get('clerk', '/api/v1/mailboxes')).statusCode).toBe(403);
    expect((await s.send('clerk', 'PUT', '/api/v1/mailboxes/apps/google', { clientId: FAKE_CLIENTS.google.id, clientSecret: 'x' })).statusCode).toBe(403);
    expect((await s.send('clerk', 'POST', '/api/v1/mailboxes/sign-in', { provider: 'microsoft', address: 'x@desk.example' })).statusCode).toBe(403);
    const audit = await s.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', 'like', 'mail.mailbox.%').execute();
    expect(audit.map((one) => one.action)).toEqual(expect.arrayContaining(['mail.mailbox.app-saved', 'mail.mailbox.sign-in-started', 'mail.mailbox.connected', 'mail.mailbox.reader']));
    const tokens = await s.meta.db.selectFrom('adminium_mailboxes').select('sealedSecret').execute();
    for (const text of [...replies, JSON.stringify(audit)]) {
      expect(text).not.toContain(FAKE_CLIENTS.microsoft.secret);
      expect(text).not.toMatch(/\b(at|rt)-[a-z0-9]{6,}/);
      for (const one of tokens) expect(text).not.toContain(one.sealedSecret);
    }
  });
});

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The server's own mail going out through a Microsoft or Google sign-in, against
 * the local fake of their sign-in and send calls (`helpers/oauth-fake.ts`).
 *
 *   1. On every engine: a sign-in of its own that asks only to send, never to
 *      read; `email.smtp` naming it, the From's name kept; the message as
 *      nodemailer builds it handed to Graph `sendMail` or Gmail `send`; an
 *      access token renewed when it ends; an ended sign-in stamped and told
 *      once, and mended by signing in again; a reading token that cannot
 *      send; a message too large for Graph refused in words.
 *   2. The whole server: the routes under the settings grant, the callback
 *      back to Email settings, a password reset going out through Graph, and
 *      a password saved forgetting the sign-in, its tokens with it.
 */
import { createFirstSuperAdmin, settingsRepo } from '@adminium/meta';
import { sql } from 'kysely';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { configureMailSignIn, createSmtpTransport, emailSecretKey, resolveSmtpConfig } from '../src/email/config.js';
import { createMailboxSignIn, createMailboxStore, createMailSendGrant, fetchApi, MAIL_SENDING_NOTICE, type MailboxSignIn, type MailSendGrant } from '../src/email/mailbox/index.js';
import { GRAPH_SEND_MAX } from '../src/email/mailbox/send-grant.js';
import { PERMISSIONS } from '../src/rbac/permissions.js';
import { adminPasswordHash } from './auth-helpers.js';
import { FAKE_CLIENTS, OAuthFake, type FakeAccount } from './helpers/oauth-fake.js';
import { createJobRegistry } from '../src/jobs/registry.js';
import { registerEmailSendHandler } from '../src/jobs/email-send.js';
import { JobWorker } from '../src/jobs/worker.js';
import { RealtimeHub } from '../src/realtime/hub.js';
import { TEST_SECRET } from './helpers.js';
import { deskApp } from './helpers/desk-app.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

const T0 = 1_800_000_000_000;
const ORIGIN = 'https://desk.example';
const SENDER: FakeAccount = { subject: 'subject-sender', address: 'hello@desk.example' };

const stateOf = (authorizeUrl: string): string => new URL(authorizeUrl).searchParams.get('state')!;
const scopeOf = (authorizeUrl: string): string => new URL(authorizeUrl).searchParams.get('scope')!;

const message = { to: 'marta@lumen.example', subject: 'Your receipt', text: 'Thank you.', html: '<p>Thank you.</p>' };

describe.each(META_ENGINES)('mail going out through a sign-in — $name', (engine) => {
  const only = engine.available ? it : it.skip;
  const SECRET = 'a-mail-send-test-secret-of-some-length';
  let handle: MetaHandle;
  let fake: OAuthFake;
  let clock: number;
  let signIn: MailboxSignIn;
  let grant: MailSendGrant;
  let person: string;

  beforeAll(async () => {
    if (!engine.available) return;
    handle = await engine.make();
    // A Super Admin: who manages this server's settings, and is told when sending stops.
    person = (await createFirstSuperAdmin(handle.meta, { email: 'owner@desk.example', name: 'Owner', passwordHash: await adminPasswordHash() })).id;
  }, 120_000);
  afterAll(async () => {
    if (engine.available) await handle.destroy();
  });
  beforeEach(async () => {
    if (!engine.available) return;
    for (const table of ['adminium_mail_send_grants', 'adminium_mailbox_sign_ins', 'adminium_mailbox_apps', 'adminium_notifications']) await sql`delete from ${sql.table(table)}`.execute(handle.meta.db);
    await settingsRepo(handle.meta).set('email.smtp', { host: 'smtp.office365.com', port: 587, user: 'hello@desk.example', passEncrypted: 'old', from: 'Desk Support <hello@desk.example>', secure: false }, { updatedBy: null });
    clock = T0;
    fake = await new OAuthFake().start();
    const now = () => clock;
    let held: MailSendGrant | null = null;
    signIn = createMailboxSignIn({
      meta: handle.meta,
      store: createMailboxStore(handle.meta),
      secret: SECRET,
      publicOrigin: async () => ORIGIN,
      endpoints: fake.endpoints,
      fetch: fetchApi,
      now,
      onSendGrant: (input, by) => held!.save(input, by),
    });
    held = createMailSendGrant({ meta: handle.meta, secret: SECRET, endpoints: fake.endpoints, fetch: fetchApi, app: signIn.app, manageGrant: PERMISSIONS.settingsManage, now });
    grant = held;
    configureMailSignIn(handle.meta, () => grant.sender());
  });
  afterEach(async () => {
    if (!engine.available) return;
    configureMailSignIn(handle.meta, null);
    await fake.stop();
  });

  async function appSaved(provider: 'microsoft' | 'google'): Promise<void> {
    await signIn.saveApp(provider, { clientId: FAKE_CLIENTS[provider].id, clientSecret: FAKE_CLIENTS[provider].secret, audience: 'work', tenant: 'contoso.onmicrosoft.com' }, person);
  }

  async function signedInToSend(provider: 'microsoft' | 'google', account: FakeAccount = SENDER) {
    const started = await signIn.start({ provider, purpose: 'send', address: account.address }, person);
    const code = fake.codeFor(provider, account, scopeOf(started.authorizeUrl));
    return { ...(await signIn.complete({ state: stateOf(started.authorizeUrl), code, error: null })), started };
  }

  const send = async (msg: Parameters<ReturnType<typeof createSmtpTransport>['send']>[0] = message) => {
    const config = await resolveSmtpConfig(handle.meta, emailSecretKey(SECRET));
    return createSmtpTransport(config!).send(msg);
  };

  only('asks only to send, and a reading sign-in asks only to read', async () => {
    await appSaved('microsoft');
    await appSaved('google');
    const ms = await signIn.start({ provider: 'microsoft', purpose: 'send' }, person);
    expect(scopeOf(ms.authorizeUrl).split(' ')).toEqual(['openid', 'offline_access', 'https://graph.microsoft.com/User.Read', 'https://graph.microsoft.com/Mail.Send']);
    const google = await signIn.start({ provider: 'google', purpose: 'send' }, person);
    expect(scopeOf(google.authorizeUrl).split(' ')).toEqual(['openid', 'email', 'https://www.googleapis.com/auth/gmail.send']);
    const read = await signIn.start({ provider: 'google', address: 'help@desk.example' }, person);
    expect(scopeOf(read.authorizeUrl)).not.toContain('gmail.send');
  });

  only('sends a password reset’s kind of mail through Graph, as the account, keeping the From’s name', async () => {
    await appSaved('microsoft');
    const ended = await signedInToSend('microsoft');
    expect(ended).toMatchObject({ outcome: 'connected', purpose: 'send', mailboxId: null });
    expect(await settingsRepo(handle.meta).get('email.smtp')).toMatchObject({ signIn: 'microsoft', user: SENDER.address, from: `Desk Support <${SENDER.address}>`, passEncrypted: '' });
    expect(await grant.view()).toMatchObject({ provider: 'microsoft', account: SENDER.address, error: null });

    const answer = await send({ ...message, attachments: [{ filename: 'receipt.pdf', content: Buffer.from('%PDF-1.4 receipt'), contentType: 'application/pdf' }] });
    if (!answer) throw new Error('the send gave no answer');
    expect(answer.response).toMatch(/^250 /);
    expect(answer.messageId).toMatch(/@/);
    expect(fake.sent).toHaveLength(1);
    const mime = fake.sent[0]!.mime;
    expect(mime).toContain(`From: Desk Support <${SENDER.address}>`);
    expect(mime).toContain('Subject: Your receipt');
    expect(mime).toContain('filename=receipt.pdf');
    expect(mime).toContain('\r\n');
    // Nothing reads: no mailbox call was made.
    expect(fake.calls.filter((one) => one.includes('mailFolders') || one.includes('messages/'))).toEqual([]);
  });

  only('sends through Gmail, and Google’s send-only grant says who signed in by its ID token', async () => {
    await appSaved('google');
    const ended = await signedInToSend('google');
    expect(ended.outcome).toBe('connected');
    expect(fake.calls).not.toContain('GET /gmail/gmail/v1/users/me/profile');
    await send();
    expect(fake.sent.map((one) => [one.provider, one.account])).toEqual([['google', SENDER.address]]);
    expect(fake.sent[0]!.mime).toContain('Subject: Your receipt');
  });

  only('a grant without the send permission keeps nothing', async () => {
    await appSaved('google');
    fake.googleGrants = 'openid email';
    expect((await signedInToSend('google')).outcome).toBe('missing-permission');
    expect(await grant.view()).toBeNull();
    expect((await settingsRepo(handle.meta).get('email.smtp'))?.signIn).toBeUndefined();
  });

  only('renews an ended access token, and an ended sign-in is told once and mended by signing in again', async () => {
    await appSaved('microsoft');
    fake.accessLife = 60;
    await signedInToSend('microsoft');
    clock += 10 * 60_000;
    await send();
    expect(fake.calls.filter((one) => one.endsWith('/oauth2/v2.0/token'))).toHaveLength(2);

    fake.revoke(SENDER.address);
    clock += 10 * 60_000;
    await expect(send()).rejects.toThrow(/has ended\. Sign in again under Settings → Email/);
    await expect(send()).rejects.toThrow(/Sign in again/);
    expect(await grant.view()).toMatchObject({ error: 'signed-out' });
    const notices = await handle.meta.db.selectFrom('adminium_notifications').select(['kind', 'actionUrl']).execute();
    expect(notices.filter((one) => one.kind === MAIL_SENDING_NOTICE)).toEqual([{ kind: MAIL_SENDING_NOTICE, actionUrl: '/studio/settings#email' }]);

    await signedInToSend('microsoft');
    await send();
    expect(await grant.view()).toMatchObject({ error: null });
    expect(fake.sent).toHaveLength(2);
  });

  only('a reading token cannot send, and a message too large for Graph is refused in words', async () => {
    await appSaved('microsoft');
    const read = await signIn.start({ provider: 'microsoft', address: SENDER.address }, person);
    const code = fake.codeFor('microsoft', SENDER, scopeOf(read.authorizeUrl));
    const token = await fetch(`${fake.base}/ms-login/contoso.onmicrosoft.com/oauth2/v2.0/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: FAKE_CLIENTS.microsoft.id, client_secret: FAKE_CLIENTS.microsoft.secret, grant_type: 'authorization_code', code, code_verifier: 'v', redirect_uri: 'r' }).toString(),
    }).then((res) => res.json() as Promise<{ access_token: string }>);
    const refused = await fetch(`${fake.base}/graph/v1.0/me/sendMail`, { method: 'POST', headers: { authorization: `Bearer ${token.access_token}`, 'content-type': 'text/plain' }, body: 'eA==' });
    expect(refused.status).toBe(403);

    await signedInToSend('microsoft');
    await expect(send({ ...message, attachments: [{ filename: 'big.bin', content: Buffer.alloc(GRAPH_SEND_MAX), contentType: 'application/octet-stream' }] })).rejects.toThrow(/more than Microsoft takes through a sign-in/);
    expect(fake.sent).toEqual([]);
  });

  only('says in words when the sign-in this row names is gone', async () => {
    await settingsRepo(handle.meta).set('email.smtp', { host: 'graph.microsoft.com', port: 443, user: SENDER.address, passEncrypted: '', from: SENDER.address, secure: true, signIn: 'microsoft' }, { updatedBy: null });
    await expect(send()).rejects.toThrow(/sign-in to send mail is gone|through a sign-in that is gone/);
  });
});

describe('the whole server, sending through a Microsoft sign-in', () => {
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
    s = await wholeServer('sqlite', deskApp(), { smtp: true, people: { clerk: [] }, compose: { mailboxSeams: { endpoints: fake.endpoints } } });
    await settingsRepo(s.meta).set('system.publicOrigin', ORIGIN, { updatedBy: null });
  }, 240_000);
  afterAll(async () => {
    await s?.close();
    await fake?.stop();
  });

  it('signs in from Email settings, sends a password reset through Graph, and a saved password forgets the sign-in', async () => {
    expect((await s.send('clerk', 'POST', '/api/v1/settings/email/sign-in', { provider: 'microsoft' })).statusCode).toBe(403);
    const early = said(await s.send('owner', 'POST', '/api/v1/settings/email/sign-in', { provider: 'microsoft' }));
    expect(early.statusCode).toBe(409);
    said(await s.send('owner', 'PUT', '/api/v1/mailboxes/apps/microsoft', { clientId: FAKE_CLIENTS.microsoft.id, clientSecret: FAKE_CLIENTS.microsoft.secret, audience: 'work', tenant: 'contoso.onmicrosoft.com' }));

    const started = said(await s.send('owner', 'POST', '/api/v1/settings/email/sign-in', { provider: 'microsoft' }));
    expect(started.statusCode, started.body).toBe(200);
    const { id, authorizeUrl } = dataOf<{ id: string; authorizeUrl: string }>(started);
    const code = fake.codeFor('microsoft', SENDER, scopeOf(authorizeUrl));
    const back = await s.app.inject({ method: 'GET', url: `/api/v1/mailboxes/sign-in/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(stateOf(authorizeUrl))}` });
    expect(back.statusCode).toBe(303);
    expect(back.headers.location).toBe('/studio/settings?signIn=connected#email');
    expect(dataOf<Record<string, unknown>>(said(await s.get('owner', `/api/v1/settings/email/sign-in/${id}`)))).toMatchObject({ outcome: 'connected', signedInAs: SENDER.address });
    expect(dataOf<Record<string, unknown>>(said(await s.get('owner', '/api/v1/settings/email')))).toMatchObject({
      configured: true,
      host: 'graph.microsoft.com',
      user: SENDER.address,
      from: `Desk <${SENDER.address}>`,
      signIn: { provider: 'microsoft', account: SENDER.address, error: null },
    });

    const owner = (await s.meta.db.selectFrom('adminium_users').select('email').where('id', '=', s.ids['owner']!).executeTakeFirst())!.email;
    const forgot = await s.app.inject({ method: 'POST', url: '/api/v1/auth/password/forgot', payload: { email: owner } });
    expect(forgot.statusCode).toBe(200);
    // The whole server shelves mail as it is queued: it is put back and run by the mail job itself, with the real transport.
    await s.jobs();
    await s.meta.db.updateTable('adminium_jobs').set({ status: 'pending', runAt: 0 }).where('kind', '=', 'email.send').execute();
    const registry = createJobRegistry();
    registerEmailSendHandler(registry, { meta: s.meta, secret: TEST_SECRET });
    expect(await new JobWorker({ meta: s.meta, registry, hub: new RealtimeHub(), workerId: 'send-sign-in:1' }).runOnce()).toBe(1);
    expect(fake.sent.map((one) => one.account)).toEqual([SENDER.address]);
    expect(fake.sent[0]!.mime).toContain(`To: ${owner}`);
    expect(await s.meta.db.selectFrom('adminium_jobs').select(['status']).where('kind', '=', 'email.send').execute()).toEqual([{ status: 'succeeded' }]);

    const saved = said(await s.send('owner', 'PUT', '/api/v1/settings/email', { smtp: { host: 'smtp.example.com', port: 587, user: 'postmaster', pass: 'a-password', from: 'Desk <no-reply@desk.test>', secure: false } }));
    expect(saved.statusCode, saved.body).toBe(200);
    expect(dataOf<Record<string, unknown>>(saved)).toMatchObject({ host: 'smtp.example.com', signIn: null });
    expect(await s.meta.db.selectFrom('adminium_mail_send_grants').selectAll().execute()).toEqual([]);

    const audit = await s.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', 'like', 'settings.email.%').execute();
    expect(audit.map((one) => one.action)).toEqual(expect.arrayContaining(['settings.email.sign-in-started', 'settings.email.signed-in', 'settings.email.update']));
    for (const text of [...replies, JSON.stringify(audit)]) {
      expect(text).not.toContain(FAKE_CLIENTS.microsoft.secret);
      expect(text).not.toMatch(/\b(at|rt)-[a-z0-9]{6,}/);
    }
  });
});

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Several customer surfaces on one install, over the wire, on every engine
 * this run can reach: one customer key for all of them, the audience of each
 * held against the customer's SESSION on every request.
 *
 * What it holds: an install that never adds a surface answers as it always
 * did; a surface open to signed-in customers or to a group refuses a visitor
 * with no session, but keeps its sign-in doors and the entries the app keeps
 * open everywhere; a sign-in link asked on a surface names that surface's
 * primary host and opens an ACCOUNT there that lasts weeks; a session is a
 * session only on its own surface; a group is read on every request, so
 * taking someone off shuts the surface to them at once; a surface switched
 * off, or a host whose surface is gone, answers only what stays open
 * everywhere.
 */
import { documentSequencesRepo, publicSessionsRepo, rolesRepo, settingsRepo, surfaceMembersRepo, usersRepo, type MetaDb } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { decryptSecret, encryptSecret } from '../src/config/secrets.js';
import { emailSecretKey } from '../src/email/config.js';
import { emailEnvelopeKey } from '../src/email/send.js';
import { createWriteService } from '../src/crud/write-service.js';
import { createOutboxProducers } from '../src/outbox/producers.js';
import { createOutboxSender } from '../src/outbox/sender.js';
import { surfaceInviteSources } from '../src/privacy/sources.js';
import { addressKey, hashAddress } from '../src/public-api/claim-code.js';
import { solveProof } from '../src/public-api/proof.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { SIGN_IN_LINK_JOB_KIND, hashLinkToken } from '../src/public-api/sign-in-link.js';
import { ACCOUNT_SESSION_IDLE_MS } from '../src/surfaces/customer-surfaces.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { installInvoicing, invoicingManifest, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';
import { TEST_SECRET } from './helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

function shopManifest(): Record<string, unknown> {
  return {
    ...invoicingManifest([
      {
        ref: 'clients',
        columns: [id, { ref: 'contact_name', type: 'text', maxLength: 120, nullable: true }, { ref: 'email', type: 'text', maxLength: 254, unique: true }],
      },
      { ref: 'orders', columns: [id, { ref: 'title', type: 'text', maxLength: 120 }] },
      {
        ref: 'messages',
        columns: [
          id,
          { ref: 'kind', type: 'enum', enum: ['placed'] },
          { ref: 'status', type: 'enum', enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' },
          { ref: 'to_address', type: 'text', maxLength: 254, nullable: true },
          { ref: 'client_id', type: 'fk', references: 'clients', nullable: true },
          { ref: 'order_id', type: 'fk', references: 'orders', nullable: true },
          { ref: 'error', type: 'text', maxLength: 200, nullable: true },
          { ref: 'sent_at', type: 'timestamptz', nullable: true },
        ],
      },
      { ref: 'deliverables', columns: [id, { ref: 'client_id', type: 'fk', references: 'clients' }, { ref: 'title', type: 'text', maxLength: 120 }] },
      { ref: 'notices', columns: [id, { ref: 'title', type: 'text', maxLength: 120 }] },
      { ref: 'products', columns: [id, { ref: 'title', type: 'text', maxLength: 120 }] },
      { ref: 'withdrawals', columns: [id, { ref: 'note', type: 'text', maxLength: 120 }] },
      { ref: 'enquiries', columns: [id, { ref: 'note', type: 'text', maxLength: 120 }] },
    ]),
    publicAccess: [
      { table: 'clients', methods: ['GET'], select: ['contact_name'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
      { table: 'deliverables', methods: ['GET'], select: ['id', 'title'], claimedBy: { table: 'clients', column: 'client_id' }, level: 'verified' },
      // The shop's legal pages: open on every surface, a closed one too.
      { table: 'notices', methods: ['GET'], select: ['id', 'title'], everySurface: true },
      { table: 'products', methods: ['GET'], select: ['id', 'title'] },
      { table: 'orders', methods: ['POST'], select: ['id', 'title'], writable: ['title'] },
      // "Cancel a contract": open on every surface, and asks for the human check.
      { table: 'withdrawals', methods: ['POST'], select: ['id'], writable: ['note'], everySurface: true, humanCheck: true },
      // A create that asks for the check and is NOT kept open everywhere.
      { table: 'enquiries', methods: ['POST'], select: ['id'], writable: ['note'], humanCheck: true },
    ],
    outbox: {
      table: 'messages',
      columns: { kind: 'kind', status: 'status', to: 'to_address', error: 'error', sentAt: 'sent_at' },
      links: { client: 'client_id', order: 'order_id' },
      recipient: { via: 'client_id', table: 'clients', email: 'email', name: 'contact_name' },
      pages: { manage: '/orders' },
      kinds: { placed: 'studio-placed' },
    },
    emailTemplates: [
      { key: 'studio-placed', name: 'placed', locales: { 'en-US': { subject: 'Order {{order.title}}', blocks: [{ block: 'email.text', data: { text: 'See it at {{manage_url}}' } }] } } },
    ],
    frontends: [
      { side: 'staff', kind: 'spa', entry: 'index.html' },
      { side: 'customer', kind: 'spa', entry: 'index.html' },
    ],
  };
}

const PUBLIC_ORIGIN = 'https://studio.example.com';

/** What a privacy search finds of an address's invitations. */
const sourcesOf = async (meta: MetaDb, address: string) => (await surfaceInviteSources(meta, TEST_SECRET, address))[0];

async function mail(meta: MetaDb) {
  const jobs = await meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', 'email.send').orderBy('createdAt').execute();
  return jobs.map((job) => {
    const payload = (typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload) as { templateKey: string; envelope: string };
    const envelope = JSON.parse(decryptSecret(payload.envelope, emailEnvelopeKey(TEST_SECRET))) as { to: string; text: string; html?: string };
    return { template: payload.templateKey, to: envelope.to, text: envelope.text, html: envelope.html ?? '' };
  });
}

describe.each(LEGS)('customer surfaces over the public API — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let served: Served;
  let cookie = '';
  let ip = 0;
  const from = () => {
    ip += 1;
    return `10.9.${String((ip >> 8) & 255)}.${String(ip & 255)}`;
  };
  const proof = async () => {
    const res = await served.composed.app.inject({ method: 'GET', url: '/api/v1/public/challenge?purpose=claim', remoteAddress: from(), headers: served.headers() });
    const challenge = (res.json() as { data: { id: string; salt: string; difficulty: number } }).data;
    return `${challenge.id}.${solveProof(challenge.salt, challenge.difficulty)}`;
  };
  const read = (ref: string, host?: string, session?: string) =>
    served.composed.app.inject({ method: 'GET', url: `/api/v1/public/records/${ref}`, remoteAddress: from(), headers: served.headers(session, host === undefined ? {} : { host }) });
  const send = async (url: string, payload: Record<string, unknown>, host?: string, opts: { proof?: boolean } = {}) =>
    served.composed.app.inject({
      method: 'POST',
      url: `/api/v1/public${url}`,
      remoteAddress: from(),
      headers: served.headers(undefined, { ...(opts.proof === false ? {} : { 'x-adminium-proof': await proof() }), ...(host === undefined ? {} : { host }) }),
      payload,
    });
  const drain = async () => {
    const queued = await h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', SIGN_IN_LINK_JOB_KIND).where('status', '=', 'pending').orderBy('createdAt').execute();
    const entry = served.composed.jobs.registry.get(SIGN_IN_LINK_JOB_KIND)!;
    for (const job of queued) {
      await entry.run(entry.schema.parse(typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload), {} as never);
      await h.meta.db.deleteFrom('adminium_jobs').where('id', '=', job.id).execute();
    }
  };
  /** Sign Ada in by a link asked on `host`: the session and the link's address. */
  const signIn = async (host: string | undefined, email = 'ada@example.com') => {
    // Each sign-in here is its own: the per-address caps on links are another test's.
    await h.meta.db.deleteFrom('adminium_public_challenges').execute();
    expect((await send('/claim/link', { email }, host)).statusCode).toBe(202);
    await drain();
    const sent = (await mail(h.meta)).filter((m) => m.template === 'sign-in-link' && m.to === email).at(-1)!;
    const url = /(https?:\/\/\S+\/c#[A-Za-z0-9_-]{43})/.exec(sent.text + sent.html)![1]!;
    const opened = await send('/claim/link/verify', { token: url.slice(-43) }, host, { proof: false });
    expect(opened.statusCode, opened.body).toBe(200);
    return { url, ...(opened.json() as { data: { session: string; expiresAt: number; surface?: string; home?: string } }).data };
  };
  const ref = (table: string, suffix = '') => `${h.real(table)}${suffix}`;
  const code = (res: { json: () => unknown }) => served.codeOf(res);
  const staff = (method: 'GET' | 'POST' | 'DELETE' | 'PUT', url: string, payload?: Record<string, unknown>) =>
    served.composed.app.inject({ method, url: `/api/v1${url}`, headers: { cookie }, ...(payload === undefined ? {} : { payload }) });

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, shopManifest(), undefined, { 'customer/index.html': '<!doctype html><html><body data-side="customer"></body></html>' });
    const made = h.reply['publicAccess'] as { keyId: string };
    await h.rows(`insert into ${h.real('clients')} (contact_name, email) values ('Ada Lovelace', 'ada@example.com')`);
    await h.rows(`insert into ${h.real('clients')} (contact_name, email) values ('Ben Ames', 'ben@example.org')`);
    await h.rows(`insert into ${h.real('deliverables')} (client_id, title) values (1, 'Ada logo')`);
    await h.rows(`insert into ${h.real('notices')} (title) values ('Legal notice')`);
    await h.rows(`insert into ${h.real('products')} (title) values ('Mug')`);
    const settings = settingsRepo(h.meta);
    await settings.set('system.publicOrigin', PUBLIC_ORIGIN);
    await settings.set('email.smtp', { host: 'localhost', port: 587, user: 'postmaster', passEncrypted: encryptSecret('hunter2', emailSecretKey(TEST_SECRET)), from: 'Studio <no-reply@studio.test>', secure: false } as never);
    await settings.set('surfaces.apps', {
      studio: {
        customerSurfaces: [
          { id: 'trade', name: 'Trade', audience: 'group' },
          { id: 'members', name: 'Members', audience: 'signed-in' },
          { id: 'shut', name: 'Shut', off: true },
        ],
      },
    });
    await settings.set('surfaces.domains', {
      'shop.example': { appKey: 'studio', side: 'customer' },
      'trade-b.example': { appKey: 'studio', side: 'customer', surface: 'trade' },
      'trade.example': { appKey: 'studio', side: 'customer', surface: 'trade', primary: true },
      'members.example': { appKey: 'studio', side: 'customer', surface: 'members' },
      'shut.example': { appKey: 'studio', side: 'customer', surface: 'shut' },
      // A host whose surface was taken away by hand: it serves nothing.
      'gone.example': { appKey: 'studio', side: 'customer', surface: 'old' },
    });
    // The app's own files served, so its customer side answers on its hosts.
    served = await servePublic(h, made.keyId, { ADMINIUM_DATA_DIR: h.dataDir });
    const desk = await usersRepo(h.meta).create({ email: 'desk@studio.dev', name: 'Desk', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(desk.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'desk@studio.dev', password: ADMIN_PASSWORD } });
    cookie = sessionCookie(login.headers['set-cookie']);
  }, 120_000);

  afterAll(async () => {
    if (!available) return;
    await served.close();
    await h.close();
  });

  it.skipIf(!available)('answers surface one as it always did, on its own host and on none', async () => {
    for (const host of [undefined, 'shop.example']) {
      const res = await read(ref('products'), host);
      expect(res.statusCode, res.body).toBe(200);
    }
    // Signed in on surface one: the link names its first host, as before surfaces; the session is a short one.
    const ada = await signIn('shop.example');
    expect(ada.url.startsWith('https://shop.example/c#')).toBe(true);
    const row = await publicSessionsRepo(h.meta).findById((await h.meta.db.selectFrom('adminium_public_sessions').select('id').orderBy('createdAt', 'desc').executeTakeFirstOrThrow()).id);
    expect(row?.kind).toBe('link');
    expect(row?.surface ?? null).toBeNull();
    expect((await read(ref('deliverables', '_verified'), 'shop.example', ada.session)).statusCode).toBe(200);
  });

  it.skipIf(!available)('closes a signed-in surface to a visitor, but not its doors in nor what stays open everywhere', async () => {
    const shut = await read(ref('products'), 'members.example');
    expect(shut.statusCode).toBe(401);
    expect(code(shut)).toBe('SURFACE_SIGN_IN_REQUIRED');
    expect((await read(ref('notices'), 'members.example')).statusCode).toBe(200);
    const config = await served.composed.app.inject({ method: 'GET', url: '/api/v1/public/config', headers: served.headers(undefined, { host: 'members.example' }) });
    expect(config.statusCode).toBe(200);
    const member = await signIn('members.example');
    expect(member.url.startsWith('https://members.example/c#')).toBe(true);
    expect(member.surface).toBe('members');
    // An account: it lasts two weeks from its last use, not half an hour.
    expect(member.expiresAt).toBeGreaterThan(Date.now() + ACCOUNT_SESSION_IDLE_MS - 60_000);
    expect((await read(ref('products'), 'members.example', member.session)).statusCode).toBe(200);
  });

  it.skipIf(!available)('opens a session only on the surface it was opened on', async () => {
    const open = await signIn(undefined);
    const elsewhere = await read(ref('products'), 'members.example', open.session);
    expect(elsewhere.statusCode).toBe(401);
    expect(code(elsewhere)).toBe('SURFACE_SIGN_IN_REQUIRED');
    // And a members' session is nobody on surface one: its own rows are not read there.
    const member = await signIn('members.example');
    expect((await read(ref('deliverables', '_verified'), 'shop.example', member.session)).statusCode).not.toBe(200);
  });

  it.skipIf(!available)('names the surface’s primary host in a link asked on another of its hosts', async () => {
    const asked = await signIn('trade-b.example');
    expect(asked.url.startsWith('https://trade.example/c#')).toBe(true);
    expect(asked.surface).toBe('trade');
    // Opened on the other host of the same surface: no need to go anywhere.
    expect(asked.home).toBeUndefined();
  });

  it.skipIf(!available)('spends nothing for a link or its code used on another surface’s address, and sends the page there with it', async () => {
    await h.meta.db.deleteFrom('adminium_public_challenges').execute();
    expect((await send('/claim/link', { email: 'ada@example.com' }, 'members.example')).statusCode).toBe(202);
    // A stranger's address on the same surface: its link is a decoy, never mailed.
    expect((await send('/claim/link', { email: 'nobody@example.net' }, 'members.example')).statusCode).toBe(202);
    await drain();
    const sent = (await mail(h.meta)).filter((m) => m.template === 'sign-in-link' && m.to === 'ada@example.com').at(-1)!;
    const token = /\/c#([A-Za-z0-9_-]{43})/.exec(sent.text + sent.html)![1]!;
    const typed = /\b(\d{6})\b/.exec(sent.text)![1]!;
    const elsewhereReply = { error: { code: 'SURFACE_ELSEWHERE', params: { surface: 'members', home: 'https://members.example' }, message: expect.any(String) } };
    const sessionCount = async () => (await h.meta.db.selectFrom('adminium_public_sessions').select('id').execute()).length;
    const sessionsBefore = await sessionCount();
    for (const host of ['shop.example', undefined, 'trade.example']) {
      const link = await send('/claim/link/verify', { token }, host, { proof: false });
      expect(link.statusCode, link.body).toBe(409);
      expect(link.json()).toEqual(elsewhereReply);
      // The code from the same mail, typed on the wrong address: the same answer, the code kept.
      const code = await send('/claim/link/verify', { email: 'ada@example.com', code: typed }, host, { proof: false });
      expect(code.statusCode, code.body).toBe(409);
      expect(code.json()).toEqual(elsewhereReply);
    }
    // Nothing spent, nobody signed in.
    expect(await sessionCount()).toBe(sessionsBefore);
    const real = await h.meta.db.selectFrom('adminium_public_challenges').selectAll().where('tokenHash', '=', hashLinkToken(token)).executeTakeFirstOrThrow();
    expect(real.consumedAt).toBeNull();
    // The decoy, given a token and the code a test knows: on the wrong address it answers exactly as the client's link and code do.
    const decoy = 'd'.repeat(43);
    const decoyRow = await h.meta.db.selectFrom('adminium_public_challenges').select('id').where('consumedAt', 'is', null).where('purpose', '=', 'link').where('id', '!=', real.id).executeTakeFirstOrThrow();
    await h.meta.db.updateTable('adminium_public_challenges').set({ tokenHash: hashLinkToken(decoy), codeHash: real.codeHash, createdAt: real.createdAt }).where('id', '=', decoyRow.id).execute();
    expect((await send('/claim/link/verify', { token: decoy }, 'shop.example', { proof: false })).json()).toEqual(elsewhereReply);
    expect((await send('/claim/link/verify', { email: 'nobody@example.net', code: typed }, 'shop.example', { proof: false })).json()).toEqual(elsewhereReply);
    // On its own surface the decoy opens nothing, as any dead link or code; a token that names no link says nothing of a surface.
    expect(code(await send('/claim/link/verify', { token: decoy }, 'members.example', { proof: false }))).toBe('LINK_EXPIRED');
    expect(code(await send('/claim/link/verify', { email: 'nobody@example.net', code: typed }, 'members.example', { proof: false }))).toBe('PUBLIC_CODE_EXPIRED');
    expect(code(await send('/claim/link/verify', { token: 'n'.repeat(43) }, 'shop.example', { proof: false }))).toBe('LINK_EXPIRED');
    // At home, the same link opens, once.
    const opened = await send('/claim/link/verify', { token }, 'members.example', { proof: false });
    expect(opened.statusCode, opened.body).toBe(200);
    const session = (opened.json() as { data: { session: string; surface: string; home?: string } }).data;
    expect(session).toMatchObject({ surface: 'members' });
    expect(session.home).toBeUndefined();
    expect((await read(ref('products'), 'members.example', session.session)).statusCode).toBe(200);
    // Spent: on the wrong address a used link, and its code, are as dead as anywhere.
    expect(code(await send('/claim/link/verify', { token }, 'shop.example', { proof: false }))).toBe('LINK_EXPIRED');
    expect(code(await send('/claim/link/verify', { email: 'ada@example.com', code: typed }, 'shop.example', { proof: false }))).toBe('PUBLIC_CODE_EXPIRED');

    // A code carried home opens there.
    await h.meta.db.deleteFrom('adminium_public_challenges').execute();
    expect((await send('/claim/link', { email: 'ada@example.com' }, 'members.example')).statusCode).toBe(202);
    await drain();
    const again = /\b(\d{6})\b/.exec((await mail(h.meta)).filter((m) => m.template === 'sign-in-link' && m.to === 'ada@example.com').at(-1)!.text)![1]!;
    expect((await send('/claim/link/verify', { email: 'ada@example.com', code: again }, 'shop.example', { proof: false })).statusCode).toBe(409);
    const home = await send('/claim/link/verify', { email: 'ada@example.com', code: again }, 'members.example', { proof: false });
    expect(home.statusCode, home.body).toBe(200);
    expect((home.json() as { data: { surface: string } }).data.surface).toBe('members');
  });

  it.skipIf(!available)('reads a group on every request: an invitation lets in, taking it back shuts at once', async () => {
    const ada = await signIn('trade.example');
    const before = await read(ref('products'), 'trade.example', ada.session);
    expect(before.statusCode).toBe(403);
    expect(code(before)).toBe('SURFACE_NOT_MEMBER');

    const invited = await staff('POST', '/surfaces/studio/customer-surfaces/trade/members', { email: ' Ada@Example.com ' });
    expect(invited.statusCode, invited.body).toBe(200);
    const member = (invited.json() as { member: { id: string; email: string } }).member;
    expect(member.email).toBe('ada@example.com');
    expect((await read(ref('products'), 'trade.example', ada.session)).statusCode).toBe(200);
    expect((await read(ref('deliverables', '_verified'), 'trade.example', ada.session)).json()).toMatchObject({ data: [{ id: 1, title: 'Ada logo' }] });
    // Ben is signed in there too, but nobody invited him.
    const ben = await signIn('trade.example', 'ben@example.org');
    expect(code(await read(ref('products'), 'trade.example', ben.session))).toBe('SURFACE_NOT_MEMBER');

    const listed = await staff('GET', '/surfaces/studio/customer-surfaces/trade/members');
    expect((listed.json() as { members: { email: string }[] }).members.map((m) => m.email)).toEqual(['ada@example.com']);
    expect((await staff('DELETE', `/surfaces/studio/customer-surfaces/trade/members/${member.id}`)).statusCode).toBe(200);
    // The very next request.
    expect(code(await read(ref('products'), 'trade.example', ada.session))).toBe('SURFACE_NOT_MEMBER');
  });

  it.skipIf(!available)('tells a signed-in visitor the group keeps out who they are signed in as, and nothing more', async () => {
    const session = (sessionToken: string | undefined, host: string) =>
      served.composed.app.inject({ method: 'GET', url: '/api/v1/public/session', remoteAddress: from(), headers: served.headers(sessionToken, { host }) });
    const ben = await signIn('trade.example', 'ben@example.org');
    expect(code(await read(ref('products'), 'trade.example', ben.session))).toBe('SURFACE_NOT_MEMBER');
    const asked = await session(ben.session, 'trade.example');
    expect(asked.statusCode, asked.body).toBe(200);
    expect(asked.json()).toEqual({ data: { level: 'verified', surface: 'trade', email: 'ben@example.org' } });
    // No session, or one opened on another surface: nobody.
    expect((await session(undefined, 'trade.example')).json()).toEqual({ data: null });
    expect((await session(ben.session, 'shop.example')).json()).toEqual({ data: null });
    // On the open surface, the same for a session of its own.
    const open = await signIn('shop.example', 'ben@example.org');
    expect((await session(open.session, 'shop.example')).json()).toEqual({ data: { level: 'verified', surface: 'main', email: 'ben@example.org' } });
  });

  it.skipIf(!available)('answers only what stays open everywhere on a surface switched off, and on a host whose surface is gone', async () => {
    for (const host of ['shut.example', 'gone.example']) {
      const res = await read(ref('products'), host);
      expect(res.statusCode).toBe(403);
      expect(code(res)).toBe('SURFACE_CLOSED');
      expect((await read(ref('notices'), host)).statusCode).toBe(200);
      // Not even a way in.
      expect(code(await send('/claim/link', { email: 'ada@example.com' }, host))).toBe('SURFACE_CLOSED');
    }
  });

  /** A write's human check asked on `host` and solved: the proof header. */
  const writeProof = async (host?: string) => {
    const res = await served.composed.app.inject({ method: 'GET', url: '/api/v1/public/challenge?purpose=write', remoteAddress: from(), headers: served.headers(undefined, host === undefined ? {} : { host }) });
    expect(res.statusCode, res.body).toBe(200);
    const challenge = (res.json() as { data: { id: string; salt: string; difficulty: number } }).data;
    return `${challenge.id}.${solveProof(challenge.salt, challenge.difficulty)}`;
  };
  const create = (table: string, proofHeader: string, host?: string) =>
    served.composed.app.inject({
      method: 'POST',
      url: `/api/v1/public/records/${ref(table)}`,
      remoteAddress: from(),
      headers: served.headers(undefined, { 'x-adminium-proof': proofHeader, ...(host === undefined ? {} : { host }) }),
      payload: { values: { note: `from ${host ?? 'the bare address'}` } },
    });

  it.skipIf(!available)('takes a cancellation on a closed surface, with a check that spends on nothing else', async () => {
    for (const host of ['shut.example', 'gone.example']) {
      // The check for a write is handed out; any other is not (no way in, no upload).
      for (const purpose of ['claim', 'upload', 'pay-start']) {
        const refused = await served.composed.app.inject({ method: 'GET', url: `/api/v1/public/challenge?purpose=${purpose}`, remoteAddress: from(), headers: served.headers(undefined, { host }) });
        expect(refused.statusCode, `${host} ${purpose}`).toBe(403);
        expect(code(refused)).toBe('SURFACE_CLOSED');
      }
      const sent = await create('withdrawals', await writeProof(host), host);
      expect(sent.statusCode, sent.body).toBe(201);
      // Solved on the closed surface, spent on an entry that is not kept open everywhere: refused, wherever it is sent.
      for (const where of [host, 'shop.example', undefined]) {
        const elsewhere = await create('enquiries', await writeProof(host), where);
        expect(elsewhere.statusCode, `${host} → ${String(where)}`).toBe(403);
        expect(code(elsewhere)).toBe(where === host ? 'SURFACE_CLOSED' : 'PUBLIC_PROOF_REQUIRED');
      }
      // …and on the open shop, the same proof still sends a cancellation.
      expect((await create('withdrawals', await writeProof(host), 'shop.example')).statusCode).toBe(201);
    }
    // The open shop's own check spends on either, as it always did.
    expect((await create('enquiries', await writeProof('shop.example'), 'shop.example')).statusCode).toBe(201);
    expect((await create('withdrawals', await writeProof(), 'shop.example')).statusCode).toBe(201);
    expect(await h.rows(`select note from ${h.real('enquiries')} where note like 'from shut%' or note like 'from gone%'`)).toEqual([]);
  });

  it.skipIf(!available)('marks the write check a gated surface hands a visitor it keeps out, and keeps its way in', async () => {
    for (const host of ['members.example', 'trade.example']) {
      const kept = await writeProof(host);
      expect(code(await create('enquiries', kept, 'shop.example'))).toBe('PUBLIC_PROOF_REQUIRED');
      expect((await create('withdrawals', await writeProof(host), host)).statusCode).toBe(201);
      // The way in still takes a check asked there.
      const claim = await served.composed.app.inject({ method: 'GET', url: '/api/v1/public/challenge?purpose=claim', remoteAddress: from(), headers: served.headers(undefined, { host }) });
      const challenge = (claim.json() as { data: { id: string; salt: string; difficulty: number } }).data;
      await h.meta.db.deleteFrom('adminium_public_challenges').execute();
      const asked = await served.composed.app.inject({
        method: 'POST',
        url: '/api/v1/public/claim/link',
        remoteAddress: from(),
        headers: served.headers(undefined, { host, 'x-adminium-proof': `${challenge.id}.${solveProof(challenge.salt, challenge.difficulty)}` }),
        payload: { email: 'ada@example.com' },
      });
      expect(asked.statusCode, asked.body).toBe(202);
      // Never mailed: the links of the tests after this one are their own.
      await h.meta.db.deleteFrom('adminium_jobs').where('kind', '=', SIGN_IN_LINK_JOB_KIND).execute();
    }
    // Signed in where the surface lets them in, a visitor's check is an ordinary one.
    const member = await signIn('members.example');
    const res = await served.composed.app.inject({ method: 'GET', url: '/api/v1/public/challenge?purpose=write', remoteAddress: from(), headers: served.headers(member.session, { host: 'members.example' }) });
    const challenge = (res.json() as { data: { id: string; salt: string; difficulty: number } }).data;
    expect((await create('enquiries', `${challenge.id}.${solveProof(challenge.salt, challenge.difficulty)}`, 'shop.example')).statusCode).toBe(201);
  });

  it.skipIf(!available)('answers a closed surface’s config with only what stays open everywhere, and no way in', async () => {
    const config = (host: string) => served.composed.app.inject({ method: 'GET', url: '/api/v1/public/config', remoteAddress: from(), headers: served.headers(undefined, { host }) });
    const open = (await config('shop.example')).json() as { data: Record<string, unknown> & { refs: Record<string, unknown> } };
    for (const host of ['shut.example', 'gone.example']) {
      const res = await config(host);
      expect(res.statusCode, res.body).toBe(200);
      const { now: _now, ...data } = (res.json() as { data: Record<string, unknown> & { refs: Record<string, unknown> } }).data;
      // Where the customer side is counted (`door`) belongs to an open surface only: nothing is counted behind a closed one.
      const { now: _openNow, refs: openRefs, door: _door, ...openRest } = open.data;
      const kept = Object.fromEntries(Object.entries(openRefs).filter(([, entry]) => (entry as { everySurface?: boolean }).everySurface === true));
      // The legal pages and the cancellation: the zone, the currency, and nothing of the catalogue or the way in.
      expect(Object.keys(kept).sort()).toEqual([ref('notices'), ref('withdrawals')].sort());
      expect(data).toEqual({ ...openRest, claim: null, documents: { create: false }, refs: kept });
      expect(open.data['door']).toBeDefined();
    }
    // A gated surface answers its whole config, as it did: its page draws the sign-in from it.
    expect(((await config('members.example')).json() as { data: { claim: unknown } }).data.claim).not.toBeNull();
  });

  it.skipIf(!available)('tells the app which surface it is, and serves nothing on a host whose surface is gone', async () => {
    const config = (host: string) => served.composed.app.inject({ method: 'GET', url: '/surface-config.json', headers: { host } });
    const trade = await config('trade-b.example');
    expect(trade.statusCode, trade.body).toBe(200);
    expect((trade.json() as { surface: unknown }).surface).toEqual({ id: 'trade', name: 'Trade', audience: 'group', open: true, primary: 'trade.example' });
    expect((((await config('shop.example')).json()) as { surface: unknown }).surface).toEqual({ id: 'main', name: null, audience: 'open', open: true, primary: 'shop.example' });
    // Switched off, with entries kept open everywhere: still served, so the app can say "closed" beside its legal pages.
    expect(((await config('shut.example')).json() as { surface: { open: boolean } }).surface.open).toBe(false);
    const gone = await config('gone.example');
    expect(gone.statusCode).toBe(503);
    expect(code(gone)).toBe('SURFACE_CLOSED');
    const page = await served.composed.app.inject({ method: 'GET', url: '/', headers: { host: 'gone.example', 'sec-fetch-mode': 'navigate' } });
    expect(page.statusCode).toBe(503);
    expect(page.body).toContain('available right now');
    const open = await served.composed.app.inject({ method: 'GET', url: '/', headers: { host: 'shut.example', 'sec-fetch-mode': 'navigate' } });
    expect(open.body).toContain('data-side="customer"');
  });

  it.skipIf(!available)('lists, saves and refuses an install’s surfaces in Studio', async () => {
    const listed = await staff('GET', '/surfaces/studio/customer-surfaces');
    expect(listed.statusCode, listed.body).toBe(200);
    const body = listed.json() as { surfaces: { id: string; domains: string[]; primary: string | null; audience: string; open: boolean }[] };
    expect(body.surfaces.map((s) => s.id)).toEqual(['main', 'trade', 'members', 'shut']);
    expect(body.surfaces[1]).toMatchObject({ domains: ['trade.example', 'trade-b.example'], primary: 'trade.example', audience: 'group' });
    expect(body.surfaces[3]).toMatchObject({ open: false });

    const keep = [{ id: 'main' }, { id: 'trade', name: 'Trade', audience: 'group' }, { id: 'members', name: 'Members', audience: 'signed-in' }, { id: 'shut', name: 'Shut', open: false }];
    // Surface one cannot go; a surface with a domain cannot go; a skin must be this install's.
    for (const [surfaces, issue] of [
      [keep.slice(1), 'main_surface_required'],
      [keep.slice(0, 3), 'SURFACE_IN_USE'],
      [[...keep.slice(0, 3), { id: 'shut', name: 'Shut', skin: 'local-nobody' }], 'unknown_skin'],
      [[...keep, { id: 'Bad Id', name: 'x' }], 'invalid_surface_id'],
      [[...keep, { id: 'extra' }], 'surface_name_required'],
    ] as const) {
      const refused = await staff('PUT', '/surfaces/studio/customer-surfaces', { surfaces });
      expect(refused.statusCode, refused.body).toBe(422);
      expect(JSON.stringify(refused.json())).toContain(issue);
    }
    const saved = await staff('PUT', '/surfaces/studio/customer-surfaces', { surfaces: [...keep, { id: 'clubs', name: 'Clubs', audience: 'group' }] });
    expect(saved.statusCode, saved.body).toBe(200);
    expect((saved.json() as { surfaces: { id: string }[] }).surfaces.map((s) => s.id)).toEqual(['main', 'trade', 'members', 'shut', 'clubs']);
    // Surface one as it always was is not written down.
    expect((await settingsRepo(h.meta).get('surfaces.apps')).studio?.customerSurfaces?.map((s) => s.id)).toEqual(['trade', 'members', 'shut', 'clubs']);
    // A surface that goes takes its group.
    await staff('POST', '/surfaces/studio/customer-surfaces/clubs/members', { email: 'ben@example.org' });
    expect((await staff('PUT', '/surfaces/studio/customer-surfaces', { surfaces: keep })).statusCode).toBe(200);
    expect(await h.meta.db.selectFrom('adminium_surface_members').select('id').where('surface', '=', 'clubs').execute()).toEqual([]);
  });

  it.skipIf(!available)('keeps a domain’s surface and refuses two primaries or a surface the install lacks', async () => {
    const domains = (await settingsRepo(h.meta).get('surfaces.domains')) as Record<string, Record<string, unknown>>;
    const { 'gone.example': _gone, ...kept } = domains;
    void _gone;
    const two = await staff('PUT', '/surfaces/domains', { domains: { ...kept, 'trade-b.example': { appKey: 'studio', side: 'customer', surface: 'trade', primary: true } } });
    expect(two.statusCode).toBe(422);
    expect(JSON.stringify(two.json())).toContain('two_primaries');
    const unknown = await staff('PUT', '/surfaces/domains', { domains: { ...kept, 'gone.example': { appKey: 'studio', side: 'customer', surface: 'old' } } });
    expect(unknown.statusCode).toBe(422);
    expect(JSON.stringify(unknown.json())).toContain('unknown_customer_surface');
  });

  it.skipIf(!available)('invites by e-mail to the surface’s primary host, and makes the customer record of someone not on file', async () => {
    const invited = await staff('POST', '/surfaces/studio/customer-surfaces/trade/members', { email: 'New@Buyers-Co.dev' });
    expect(invited.statusCode, invited.body).toBe(200);
    expect(invited.json()).toMatchObject({ created: true, mail: 'sent' });
    const sent = (await mail(h.meta)).filter((m) => m.template === 'surface-invite' && m.to === 'new@buyers-co.dev').at(-1)!;
    const url = /(https?:\/\/\S+\/c#[A-Za-z0-9_-]{43})/.exec(sent.text + sent.html)![1]!;
    expect(url.startsWith('https://trade.example/c#')).toBe(true);
    expect(sent.text).toContain('Trade');
    const token = url.slice(-43);
    // Nobody to greet yet, and nothing spent.
    expect((await send('/claim/link/peek', { token }, 'trade.example', { proof: false })).json()).toEqual({ data: { firstName: '' } });
    expect(await h.rows(`select id from ${h.real('clients')} where email = 'new@buyers-co.dev'`)).toEqual([]);
    const opened = await send('/claim/link/verify', { token }, 'trade.example', { proof: false });
    expect(opened.statusCode, opened.body).toBe(200);
    const session = (opened.json() as { data: { session: string; surface: string } }).data;
    expect(session.surface).toBe('trade');
    expect(await h.rows(`select email from ${h.real('clients')} where email = 'new@buyers-co.dev'`)).toHaveLength(1);
    expect((await read(ref('products'), 'trade.example', session.session)).statusCode).toBe(200);
    // Once.
    expect(code(await send('/claim/link/verify', { token }, 'trade.example', { proof: false }))).toBe('LINK_EXPIRED');

    // An order placed on the trade shop: its mail links to the trade shop's own domain.
    const placed = await served.composed.app.inject({ method: 'POST', url: `/api/v1/public/records/${ref('orders')}`, remoteAddress: from(), headers: served.headers(session.session, { host: 'trade.example' }), payload: { values: { title: 'Trade mugs' } } });
    expect(placed.statusCode, placed.body).toBe(201);
    const orderId = Number((placed.json() as { data: { id: number } }).data.id);
    const open = await served.composed.app.inject({ method: 'POST', url: `/api/v1/public/records/${ref('orders')}`, remoteAddress: from(), headers: served.headers(undefined, { host: 'shop.example' }), payload: { values: { title: 'Shop mug' } } });
    const openId = Number((open.json() as { data: { id: number } }).data.id);
    const client = Number((await h.rows(`select id from ${h.real('clients')} where email = 'new@buyers-co.dev'`))[0]!['id']);
    for (const order of [orderId, openId]) await h.rows(`insert into ${h.real('messages')} (kind, status, to_address, client_id, order_id) values ('placed', 'queued', 'new@buyers-co.dev', ${String(client)}, ${String(order)})`);
    const views = createPublicViews(h.meta);
    const writes = createWriteService({ sequences: documentSequencesRepo(h.meta) });
    const producers = createOutboxProducers({ meta: h.meta, manager: h.manager, viewFor: views.viewFor, writes });
    const sender = createOutboxSender({ meta: h.meta, manager: h.manager, viewFor: views.viewFor, writes, live: () => producers.live(), secret: TEST_SECRET, hostFor: async () => 'shop.example' });
    expect(await sender.sendApp('studio', Date.now())).toBe(2);
    const orders = (await mail(h.meta)).filter((m) => m.text.includes('See it at'));
    expect(orders.map((m) => m.text).join(' | ')).toContain('https://trade.example/orders');
    expect(orders.find((m) => m.text.includes('https://shop.example/orders'))).toBeDefined();
  });

  it.skipIf(!available)('opens no invitation once its address is taken off, and holds a fourth mail in fifteen minutes', async () => {
    const invited = await staff('POST', '/surfaces/studio/customer-surfaces/trade/members', { email: 'gone@trade.example' });
    const member = (invited.json() as { member: { id: string } }).member;
    const sent = (await mail(h.meta)).filter((m) => m.template === 'surface-invite' && m.to === 'gone@trade.example').at(-1)!;
    const token = /\/c#([A-Za-z0-9_-]{43})/.exec(sent.text + sent.html)![1]!;
    await staff('DELETE', `/surfaces/studio/customer-surfaces/trade/members/${member.id}`);
    expect(code(await send('/claim/link/verify', { token }, 'trade.example', { proof: false }))).toBe('LINK_EXPIRED');
    expect(await h.rows(`select id from ${h.real('clients')} where email = 'gone@trade.example'`)).toEqual([]);
    const outcomes: string[] = [];
    for (let i = 0; i < 4; i += 1) outcomes.push((await staff('POST', '/surfaces/studio/customer-surfaces/trade/members', { email: 'often@trade.example' })).json<{ mail: string }>().mail);
    expect(outcomes).toEqual(['sent', 'sent', 'sent', 'held']);
  });

  it.skipIf(!available)('finds an address’s invitations, and erases as many as it found', async () => {
    await staff('POST', '/surfaces/studio/customer-surfaces/members/members', { email: 'twice@trade.example' });
    await staff('POST', '/surfaces/studio/customer-surfaces/trade/members', { email: 'twice@trade.example' });
    const found = await sourcesOf(h.meta, 'twice@trade.example');
    expect(found).toMatchObject({ count: 2, rows: expect.arrayContaining([expect.objectContaining({ app: 'studio', surface: 'trade', email: 'twice@trade.example' }), expect.objectContaining({ surface: 'members' })]) });
    const erased = await surfaceMembersRepo(h.meta).eraseAddress(hashAddress(addressKey(TEST_SECRET), 'twice@trade.example'));
    expect(erased).toBe(found!.count);
    expect(await sourcesOf(h.meta, 'twice@trade.example')).toBeUndefined();
  });
});

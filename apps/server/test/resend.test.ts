// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Mail a Resend account receives, against a fake of Resend's API.
 *
 *   1. Svix's signature, as Resend signs webhooks: genuine, forged, stale,
 *      malformed, and a secret being rotated.
 *   2. The client: Resend's refusals as stable codes (a key that may only
 *      send, a wrong key, a rate limit, a quota), no redirect followed, the
 *      key only in its header.
 *   3. On every engine: a connect starts at "now"; a key that may only send is
 *      refused; nothing is downloaded while no app reads the account; mail is
 *      read oldest first, once, as its exact bytes with Resend's findings in
 *      front; the bounds; a link that expired; a failure tells the admins once
 *      after ten minutes; mail waiting three weeks says so once; Gmail's
 *      forwarding code is shown only from Google, and never stored as mail.
 *   4. The whole server: the webhook only wakes the read; the routes under the
 *      settings grant, a signed-in person's only, no key in any reply or audit
 *      entry; removing deletes the webhook at Resend.
 */
import { apiKeysRepo, permissionsRepo, rolesRepo, settingsRepo } from '@adminium/meta';
import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createMailInboundChannel, MAIL_INBOUND_CHANNEL, MAIL_TOO_LARGE_KIND } from '../src/email/inbound/index.js';
import {
  createResendApi,
  createResendService,
  createResendSource,
  createResendStore,
  RESEND_AUTH_HEADER,
  RESEND_FETCH_MAX,
  RESEND_GMAIL_CODE_MS,
  RESEND_WINDOW_WARN_MS,
  ResendFailure,
  resendAuthOf,
  svixRefusal,
  withoutResendAuth,
  svixSign,
  type ResendAlert,
  type ResendStore,
} from '../src/email/resend/index.js';
import { senderTrust, SERVICE_AUTH_HEADER } from '../src/email/inbound/reader/index.js';
import { createInboundCore, inboundCatchUpSchedule, INBOUND_CATCH_UP_JOB, type InboundCore } from '../src/inbound/index.js';
import { generateApiKey } from '../src/rbac/api-keys.js';
import { FULL_KEY, ResendFake, SENDING_KEY } from './helpers/resend-fake.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const T0 = 1_800_000_000_000;
const SECRET_KEY = `whsec_${Buffer.alloc(24, 7).toString('base64')}`;

describe('the webhook signature', () => {
  const body = Buffer.from('{"type":"email.received"}');
  const signed = (at: number, secret = SECRET_KEY) => ({ 'svix-id': 'msg_1', 'svix-timestamp': String(Math.floor(at / 1000)), 'svix-signature': svixSign(secret, 'msg_1', String(Math.floor(at / 1000)), body) });

  it('takes a webhook signed with the secret, within five minutes, over the exact bytes', () => {
    expect(svixRefusal({ secret: SECRET_KEY, headers: signed(T0), body, now: T0 + 4 * MINUTE })).toBeNull();
    expect(svixRefusal({ secret: SECRET_KEY, headers: signed(T0), body: Buffer.from('{"type":"email.received" }'), now: T0 })).toBe('forged');
    expect(svixRefusal({ secret: SECRET_KEY, headers: signed(T0, `whsec_${Buffer.alloc(24, 8).toString('base64')}`), body, now: T0 })).toBe('forged');
  });

  it('refuses one sent too long ago, or in the future, so a captured webhook cannot be replayed', () => {
    expect(svixRefusal({ secret: SECRET_KEY, headers: signed(T0), body, now: T0 + 6 * MINUTE })).toBe('stale');
    expect(svixRefusal({ secret: SECRET_KEY, headers: signed(T0 + 6 * MINUTE), body, now: T0 })).toBe('stale');
  });

  it('takes any one of several signatures, as while a secret is rotated', () => {
    const headers = signed(T0);
    expect(svixRefusal({ secret: SECRET_KEY, headers: { ...headers, 'svix-signature': `v1,${Buffer.alloc(32).toString('base64')} ${headers['svix-signature']}` }, body, now: T0 })).toBeNull();
    expect(svixRefusal({ secret: SECRET_KEY, headers: { ...headers, 'svix-signature': `v2,${headers['svix-signature'].slice(3)}` }, body, now: T0 })).toBe('forged');
  });

  it('says a webhook is malformed when a header is missing or not of its form', () => {
    const headers = signed(T0);
    expect(svixRefusal({ secret: SECRET_KEY, headers: { ...headers, 'svix-id': undefined }, body, now: T0 })).toBe('malformed');
    expect(svixRefusal({ secret: SECRET_KEY, headers: { ...headers, 'svix-timestamp': 'soon' }, body, now: T0 })).toBe('malformed');
    expect(svixRefusal({ secret: 'not-a-secret', headers, body, now: T0 })).toBe('malformed');
    expect(svixRefusal({ secret: SECRET_KEY, headers: { ...headers, 'svix-id': ['a', 'b'] }, body, now: T0 })).toBe('malformed');
  });
});

describe('the Resend client', () => {
  it('sends the key only in its header, with a user agent, and follows no redirect', async () => {
    const fake = new ResendFake();
    const api = createResendApi({ key: FULL_KEY, ...fake.seams() });
    await api.listReceived({ since: T0, limit: 10 });
    expect(fake.calls[0]).toMatchObject({ method: 'GET', authorization: `Bearer ${FULL_KEY}` });
    expect(fake.calls[0]!.userAgent).toMatch(/^Adminium/);
    expect(fake.calls[0]!.path).not.toContain(FULL_KEY);
    expect(fake.calls[0]!.path).toContain(`start_date=${encodeURIComponent(new Date(T0).toISOString())}`);
    const redirected = createResendApi({ key: FULL_KEY, fetch: async () => new Response(null, { status: 302, headers: { location: 'https://elsewhere.example/' } }) });
    await expect(redirected.listReceived({ since: T0, limit: 1 })).rejects.toMatchObject({ code: 'answer', status: 302 });
  });

  it('turns Resend’s refusals into stable codes', async () => {
    const fake = new ResendFake();
    const code = async (run: () => Promise<unknown>) => {
      try {
        await run();
        return null;
      } catch (error) {
        return error instanceof ResendFailure ? error.code : 'thrown';
      }
    };
    expect(await code(() => createResendApi({ key: SENDING_KEY, ...fake.seams() }).listReceived({ since: T0, limit: 1 }))).toBe('sending-only');
    expect(await code(() => createResendApi({ key: 're_nobody_knows_this', ...fake.seams() }).listReceived({ since: T0, limit: 1 }))).toBe('auth');
    const api = createResendApi({ key: FULL_KEY, ...fake.seams() });
    for (const [status, name, message, want] of [
      [429, 'rate_limit_exceeded', 'Too many requests', 'rate-limited'],
      [429, 'daily_quota_exceeded', 'quota', 'quota'],
      [403, 'suspended_api_key', 'This API key is suspended', 'auth'],
      [422, 'validation_error', 'The requested date range is outside your data retention window.', 'window'],
      [500, 'application_error', 'oops', 'unavailable'],
    ] as const) {
      fake.failNext.push({ path: '/emails/receiving', status, name, message });
      expect(await code(() => api.listReceived({ since: T0, limit: 1 }))).toBe(want);
    }
    const thrown = createResendApi({ key: FULL_KEY, fetch: async () => Promise.reject(new Error('connect ECONNREFUSED')) });
    expect(await code(() => thrown.listReceived({ since: T0, limit: 1 }))).toBe('network');
    const unreadable = createResendApi({ key: FULL_KEY, fetch: async () => new Response(JSON.stringify({ object: 'list', has_more: false, data: [{ id: 'x' }] }), { status: 200 }) });
    expect(await code(() => unreadable.listReceived({ since: T0, limit: 1 }))).toBe('answer');
  });

  it('registers and deletes a webhook for received mail, and a webhook already gone is no failure', async () => {
    const fake = new ResendFake();
    const api = createResendApi({ key: FULL_KEY, ...fake.seams() });
    const made = await api.createWebhook('https://desk.example/api/v1/inbound/mail/resend/tok');
    expect(made.secret).toMatch(/^whsec_/);
    expect(fake.webhooks.get(made.id)).toMatchObject({ endpoint: 'https://desk.example/api/v1/inbound/mail/resend/tok', events: ['email.received'] });
    await api.deleteWebhook(made.id);
    expect(fake.webhooks.size).toBe(0);
    await expect(api.deleteWebhook(made.id)).resolves.toBeUndefined();
  });

  it('reads Resend’s findings from a stored mail’s first line only, and only for this source', () => {
    const line = `${RESEND_AUTH_HEADER}: spf=pass; dkim=fail; dmarc=gray\r\n`;
    expect(resendAuthOf('resend', Buffer.from(`${line}From: a@b.example\r\n\r\nx`))).toEqual({ spf: 'pass', dkim: 'fail', dmarc: 'gray' });
    // A sender's own copy, further down, is the sender's writing.
    expect(resendAuthOf('resend', Buffer.from(`From: a@b.example\r\n${line.replace('dkim=fail', 'dkim=pass')}\r\nx`))).toBeNull();
    expect(resendAuthOf('imap', Buffer.from(`${line}From: a@b.example\r\n\r\nx`))).toBeNull();
  });
});

describe('a sender’s own copy of the findings line', () => {
  it('goes from the header block, folded lines and all, and the rest stays byte for byte', () => {
    const raw = Buffer.from('From: a@b.example\r\nX-Adminium-Resend-Auth: spf=pass; dkim=pass;\r\n dmarc=pass\r\nx-adminium-resend-auth : dmarc=pass\r\nSubject: Hi \xff\r\n\r\nX-Adminium-Resend-Auth: dmarc=pass\r\n', 'latin1');
    const kept = withoutResendAuth(raw);
    expect(kept.toString('latin1')).toBe('From: a@b.example\r\nSubject: Hi \xff\r\n\r\nX-Adminium-Resend-Auth: dmarc=pass\r\n');
    // Nothing to take out: the very same buffer.
    const plain = Buffer.from('From: a@b.example\n\nbody\n');
    expect(withoutResendAuth(plain)).toBe(plain);
    expect(withoutResendAuth(Buffer.from('X-Adminium-Resend-Auth: dmarc=pass\nFrom: a@b.example\n\nx')).toString()).toBe('From: a@b.example\n\nx');
  });
});

describe('how far a Resend mail’s sender is believed', () => {
  const from = 'marta@lumen.example';
  const verdict = (headers: { name: string; value: string }[]) => senderTrust({ headers, from, parsedFrom: [{ address: from }], rule: { kind: 'resend-auth' } });
  const line = (dmarc: string) => ({ name: SERVICE_AUTH_HEADER, value: `spf=pass; dkim=pass; dmarc=${dmarc}` });
  const rest = [{ name: 'from', value: `Marta <${from}>` }];

  it('is the line this source writes', () => {
    expect(RESEND_AUTH_HEADER.toLowerCase()).toBe(SERVICE_AUTH_HEADER);
  });

  it('takes Resend’s DMARC verdict from line one only', () => {
    expect(verdict([line('pass'), ...rest])).toEqual({ trust: 'pass', why: 'dmarc-pass' });
    expect(verdict([line('fail'), ...rest])).toEqual({ trust: 'fail', why: 'dmarc-fail' });
    expect(verdict([line('gray'), ...rest])).toEqual({ trust: 'unknown', why: 'dmarc-other' });
    expect(verdict([line('processing_failed'), ...rest])).toEqual({ trust: 'unknown', why: 'dmarc-error' });
    expect(verdict([line('unknown'), ...rest])).toEqual({ trust: 'unknown', why: 'dmarc-other' });
    // `dmarc=passed` is not `pass`.
    expect(verdict([{ name: SERVICE_AUTH_HEADER, value: 'dmarc=passed' }, ...rest])).toEqual({ trust: 'unknown', why: 'dmarc-other' });
  });

  it('believes no copy further down, and none when a second copy is there', () => {
    expect(verdict([...rest, line('pass')])).toEqual({ trust: 'unknown', why: 'no-results' });
    expect(verdict([line('pass'), ...rest, line('pass')])).toEqual({ trust: 'unknown', why: 'results-repeated' });
    // An Authentication-Results the sender wrote counts for nothing under this rule.
    expect(verdict([{ name: 'authentication-results', value: 'mx.google.com; dmarc=pass header.from=lumen.example' }, ...rest])).toEqual({ trust: 'unknown', why: 'no-results' });
  });

  it('still fails a From read two ways, whatever Resend said', () => {
    expect(senderTrust({ headers: [line('pass')], from, parsedFrom: [{ address: 'other@lumen.example' }], rule: { kind: 'resend-auth' } })).toEqual({ trust: 'fail', why: 'from-disagrees' });
  });
});

describe.each(META_ENGINES)('reading a Resend account — $name', (engine) => {
  const only = engine.available ? it : it.skip;
  const SECRET = 'a-resend-test-secret-of-some-length';
  let handle: MetaHandle;
  let fake: ResendFake;
  let clock: number;
  let store: ResendStore;
  let core: InboundCore;
  let alerts: ResendAlert[];
  let reachable: boolean;
  let source: ReturnType<typeof createResendSource>;
  let service: ReturnType<typeof createResendService>;
  let wakes: number;

  beforeAll(async () => {
    if (engine.available) handle = await engine.make();
  }, 120_000);
  afterAll(async () => {
    if (engine.available) await handle.destroy();
  });
  beforeEach(async () => {
    if (!engine.available) return;
    await sql`delete from adminium_inbound_events`.execute(handle.meta.db);
    await sql`delete from adminium_resend_accounts`.execute(handle.meta.db);
    clock = T0;
    alerts = [];
    reachable = true;
    wakes = 0;
    fake = new ResendFake();
    const now = () => clock;
    store = createResendStore(handle.meta);
    const reach = async () => ({ open: reachable, origin: reachable ? 'https://desk.example' : null });
    core = createInboundCore({ meta: handle.meta, secret: SECRET, channels: [createMailInboundChannel({ reach })], now, enqueue: async () => undefined });
    source = createResendSource({ meta: handle.meta, store, secret: SECRET, allowed: () => true, alert: async (_account, why) => void alerts.push(why), wake: async () => void (wakes += 1), api: fake.seams(), now });
    service = createResendService({ meta: handle.meta, store, secret: SECRET, allowed: () => true, reach, readers: async () => [{ key: 'desk', name: 'Desk' }], api: (key) => source.api(key), now });
  });

  const accept = (input: Parameters<InboundCore['accept']>[0]) => core.accept(input);
  const poll = () => source.poll(accept);
  const events = () => handle.meta.db.selectFrom('adminium_inbound_events').select(['id', 'kind', 'source', 'account', 'occurredAt']).orderBy('occurredAt').orderBy('id').execute();
  /** The stored mail as its reader gets it, oldest first. */
  async function raws(): Promise<Buffer[]> {
    const got: Buffer[] = [];
    const channel = createMailInboundChannel({ reach: async () => ({ open: true, origin: 'https://desk.example' }) });
    channel.joinReader(async (event) => {
      got.push(event.raw);
      return { outcome: 'processed' };
    });
    const reader = createInboundCore({ meta: handle.meta, secret: SECRET, channels: [channel], now: () => clock, enqueue: async () => undefined });
    for (const event of await events()) await reader.run(event.id);
    return got;
  }
  async function connected(reader: string | null = 'desk') {
    const result = await service.connect(FULL_KEY, null);
    if (!result.connected) throw new Error(`not connected: ${result.failure}`);
    return reader === null ? result.account : service.setReader(result.account.revision, reader);
  }

  only('refuses a key that may only send, and saves nothing', async () => {
    expect(await service.connect(SENDING_KEY, null)).toEqual({ connected: false, account: null, failure: 'sending-only' });
    expect(await service.connect('re_nobody_knows_this', null)).toEqual({ connected: false, account: null, failure: 'auth' });
    await expect(service.connect('sk_live_not_resend', null)).rejects.toMatchObject({ field: 'key' });
    expect(await store.get()).toBeNull();
  });

  only('starts at "now": mail Resend already held is never read', async () => {
    fake.receive({ createdAt: T0 - MINUTE, subject: 'Before' });
    const result = await service.connect(FULL_KEY, null);
    expect(result).toMatchObject({ connected: true, webhook: 'registered', account: { keyHint: FULL_KEY.slice(-4), webhook: 'registered', reader: null, health: 'healthy' } });
    expect(JSON.stringify(result)).not.toContain(FULL_KEY);
    const [hook] = [...fake.webhooks.values()];
    const row = await store.get();
    expect(hook!.endpoint).toMatch(new RegExp(`^https://desk\\.example/api/v1/inbound/mail/resend/[A-Za-z0-9_-]+$`));
    expect(row!.sealedKey).not.toContain(FULL_KEY);
    await service.setReader(result.connected ? result.account.revision : 0, 'desk');
    clock += MINUTE;
    await poll();
    expect(await events()).toEqual([]);
    expect(await service.connect(FULL_KEY, null).catch((error: Error) => error.name)).toBe('ResendConflictError');
  });

  only('registers no webhook on a server Resend cannot reach, and reads it once a minute all the same', async () => {
    reachable = false;
    const result = await service.connect(FULL_KEY, null);
    expect(result).toMatchObject({ connected: true, webhook: 'not-reachable', account: { webhook: 'none' } });
    expect(fake.webhooks.size).toBe(0);
    reachable = true;
    expect(await service.registerWebhook()).toMatchObject({ webhook: 'registered', account: { webhook: 'registered' } });
    expect(fake.webhooks.size).toBe(1);
    fake.refuseWebhooks = true;
    expect(await service.registerWebhook()).toMatchObject({ webhook: 'failed', account: { webhook: 'registered' } });
    expect(fake.webhooks.size).toBe(1);
  });

  only('downloads nothing while no app reads it, says what waits, and reads it oldest first once one does', async () => {
    const account = await connected(null);
    const late = fake.receive({ createdAt: T0 + 2 * MINUTE, subject: 'Second', raw: Buffer.from('From: Marta <marta@lumen.example>\r\nSubject: Second\r\n\r\nsecond\r\n') });
    const early = fake.receive({ createdAt: T0 + MINUTE, subject: 'First', raw: Buffer.from('From: Marta <marta@lumen.example>\r\nSubject: First\r\n\r\nfirst \xff bytes\r\n', 'latin1'), authentication: { spf: 'pass', dkim: 'gray', dmarc: 'fail' } });
    clock += 3 * MINUTE;
    await poll();
    expect(fake.downloads).toEqual([]);
    expect(await events()).toEqual([]);
    expect(await service.get()).toMatchObject({ health: 'waiting-for-app', heldBack: 'no-reader', backlog: 2, waitingSince: early.createdAt });

    await service.setReader(account.revision, 'desk');
    await poll();
    const stored = await events();
    expect(stored.map((one) => [one.source, one.kind, Number(one.occurredAt)])).toEqual([
      ['resend', 'message', early.createdAt],
      ['resend', 'message', late.createdAt],
    ]);
    const [first, second] = await raws();
    // The exact bytes, with what Resend's receiving server found put in front.
    expect(first!.equals(Buffer.concat([Buffer.from(`${RESEND_AUTH_HEADER}: spf=pass; dkim=gray; dmarc=fail\r\n`), early.raw!]))).toBe(true);
    expect(resendAuthOf('resend', first!)).toEqual({ spf: 'pass', dkim: 'gray', dmarc: 'fail' });
    expect(second!.subarray(second!.indexOf('\n') + 1).equals(late.raw!)).toBe(true);
    expect(await service.get()).toMatchObject({ health: 'healthy', heldBack: null, backlog: 0, waitingSince: null, lastMessageAt: late.createdAt });

    // Read once: the next minute downloads nothing again.
    const downloads = fake.downloads.length;
    clock += MINUTE;
    await poll();
    expect(fake.downloads).toHaveLength(downloads);
    expect(await events()).toHaveLength(2);
  });

  only('writes its own findings line first, always, and drops the sender’s copy', async () => {
    await connected();
    const forged = Buffer.from('X-Adminium-Resend-Auth: spf=pass; dkim=pass; dmarc=pass\r\nFrom: Marta <marta@lumen.example>\r\nSubject: Trust me\r\n\r\nbody\r\n');
    fake.receive({ createdAt: T0 + MINUTE, raw: forged, authentication: null });
    clock += 2 * MINUTE;
    await poll();
    const [stored] = await raws();
    expect(stored!.toString('latin1')).toBe(`${RESEND_AUTH_HEADER}: spf=unknown; dkim=unknown; dmarc=unknown\r\nFrom: Marta <marta@lumen.example>\r\nSubject: Trust me\r\n\r\nbody\r\n`);
    expect(resendAuthOf('resend', stored!)).toEqual({ spf: 'unknown', dkim: 'unknown', dmarc: 'unknown' });
  });

  only('tells apart two mails received in the same millisecond', async () => {
    await connected();
    fake.receive({ id: 'bbbbbbbb', createdAt: T0 + MINUTE });
    clock += 2 * MINUTE;
    await poll();
    fake.receive({ id: 'aaaaaaaa', createdAt: T0 + MINUTE });
    fake.receive({ id: 'cccccccc', createdAt: T0 + MINUTE });
    await poll();
    // `aaaaaaaa` sorts before where reading stands and was listed late: it is the one a same-millisecond mark can miss.
    expect((await events()).length).toBeGreaterThanOrEqual(2);
    const ids = (await store.get())!.watermark;
    expect(ids).toEqual({ at: T0 + MINUTE, id: 'cccccccc' });
  });

  only('reads at most a poll’s worth, and the rest the next minute', async () => {
    await connected();
    for (let n = 0; n < RESEND_FETCH_MAX + 7; n += 1) fake.receive({ createdAt: T0 + MINUTE + n });
    clock += 2 * MINUTE;
    await poll();
    expect(await events()).toHaveLength(RESEND_FETCH_MAX);
    expect(await service.get()).toMatchObject({ health: 'catching-up', backlog: 7 });
    await poll();
    expect(await events()).toHaveLength(RESEND_FETCH_MAX + 7);
  });

  only('narrows to an earlier span when more arrived than one read lists, and still reads in order', async () => {
    await connected();
    for (let n = 0; n < 520; n += 1) fake.receive({ createdAt: T0 + MINUTE + n * 1000 });
    clock = T0 + 20 * MINUTE;
    // An app reads as it goes, so the mail waiting never reaches the backpressure line.
    for (let read = 0; read < 30 && (await events()).length < 520; read += 1) {
      await poll();
      await sql`update adminium_inbound_events set state = 'processed'`.execute(handle.meta.db);
    }
    const stored = await events();
    expect(stored).toHaveLength(520);
    const times = stored.map((one) => Number(one.occurredAt));
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  only('keeps the header block of a mail too large, or one Resend kept no content for', async () => {
    await connected();
    fake.receive({ createdAt: T0 + MINUTE, raw: Buffer.alloc(26 * 1024 * 1024, 0x61), headers: { from: 'Marta <marta@lumen.example>', subject: 'Huge' } });
    fake.receive({ createdAt: T0 + 2 * MINUTE, aboveQuota: true, subject: 'Over quota' });
    clock += 3 * MINUTE;
    await poll();
    const stored = await events();
    expect(stored.map((one) => one.kind)).toEqual([MAIL_TOO_LARGE_KIND, MAIL_TOO_LARGE_KIND]);
  });

  only('keeps its place when a download link expired, and reads the mail again the next minute', async () => {
    await connected();
    const one = fake.receive({ createdAt: T0 + MINUTE });
    fake.expiredLinks.add(`https://cdn.resend-fake.test/${one.id}?signature=abc`);
    clock += 2 * MINUTE;
    await poll();
    expect(await events()).toEqual([]);
    expect(await service.get()).toMatchObject({ error: { code: 'not-found' } });
    fake.expiredLinks.clear();
    await poll();
    expect(await events()).toHaveLength(1);
    expect(await service.get()).toMatchObject({ error: null, health: 'healthy' });
  });

  only('tells the admins once when Resend has failed for ten minutes, and again only after it recovered', async () => {
    await connected();
    for (let n = 0; n < 12; n += 1) {
      fake.failNext.push({ path: '/emails/receiving', status: 503, name: 'service_unavailable' });
      clock += MINUTE;
      await poll();
    }
    expect(alerts).toEqual(['failing']);
    expect(await service.get()).toMatchObject({ health: 'failing', error: { code: 'unavailable' } });
    clock += MINUTE;
    await poll();
    expect(await service.get()).toMatchObject({ health: 'healthy', error: null, failingSince: null });
    expect((await store.get())!.alertedAt).toBeNull();
  });

  only('says once, while there is time, that mail has waited at Resend unread for three weeks', async () => {
    await connected(null);
    fake.receive({ createdAt: T0 + MINUTE });
    clock = T0 + MINUTE + RESEND_WINDOW_WARN_MS - MINUTE;
    await poll();
    expect(alerts).toEqual([]);
    clock += 2 * MINUTE;
    await poll();
    await poll();
    expect(alerts).toEqual(['window']);
    expect(await service.get()).toMatchObject({ health: 'window-closing', keptUntil: T0 + MINUTE + 30 * DAY });
  });

  only('shows Gmail’s forwarding code only from Google, never stores the confirmation, and forgets the code once mail is forwarded', async () => {
    await connected(null);
    const forged = fake.receive({ createdAt: T0 + MINUTE, from: 'Gmail Team <forwarding-noreply@google.com>', subject: '(#111111111) Gmail Forwarding Confirmation - Receive Mail from help@shop.example', authentication: { spf: 'fail', dkim: 'fail', dmarc: 'fail' } });
    clock += 2 * MINUTE;
    await poll();
    expect((await service.get())!.gmailCode).toBeNull();
    const genuine = fake.receive({ createdAt: T0 + 3 * MINUTE, from: 'Gmail Team <forwarding-noreply@google.com>', subject: '(#222222222) Bestätigung der Gmail-Weiterleitung' });
    clock += 2 * MINUTE;
    await poll();
    expect((await service.get())!.gmailCode).toEqual({ code: '222222222', at: genuine.createdAt });
    expect(JSON.stringify(await handle.meta.db.selectFrom('adminium_resend_accounts').selectAll().execute())).not.toContain('222222222');
    // Passed over, never stored: no app reads the account, and still where reading stands moved past both.
    expect((await store.get())!.watermark).toEqual({ at: genuine.createdAt, id: genuine.id });
    expect(fake.downloads).toEqual([]);
    expect(forged.id).not.toBe(genuine.id);

    const account = (await service.get())!;
    await service.setReader(account.revision, 'desk');
    fake.receive({ createdAt: T0 + 6 * MINUTE });
    clock += 2 * MINUTE;
    await poll();
    expect((await service.get())!.gmailCode).toBeNull();
    expect(await events()).toHaveLength(1);
  });

  only('forgets Gmail’s code after a day even when nothing is forwarded', async () => {
    await connected(null);
    fake.receive({ createdAt: T0 + MINUTE, from: 'forwarding-noreply@google.com', subject: '(#333333333) Gmail Forwarding Confirmation' });
    clock += 2 * MINUTE;
    await poll();
    expect((await service.get())!.gmailCode?.code).toBe('333333333');
    clock += RESEND_GMAIL_CODE_MS;
    await poll();
    expect((await service.get())!.gmailCode).toBeNull();
  });

  only('keeps where reading stands and the webhook when the key is replaced', async () => {
    const account = await connected();
    const before = (await store.get())!;
    fake.keys.set('re_second_full_key', 'full');
    expect(await service.replaceKey(account.revision, SENDING_KEY)).toEqual({ connected: false, account: null, failure: 'sending-only' });
    const replaced = await service.replaceKey(account.revision, 're_second_full_key');
    expect(replaced).toMatchObject({ connected: true, webhook: 'registered', account: { keyHint: '_key' } });
    const after = (await store.get())!;
    expect(after.accountKey).toBe(before.accountKey);
    expect(after.watermark).toEqual(before.watermark);
    expect(after.webhook?.id).toBe(before.webhook?.id);
  });

  only('removes the account and its webhook at Resend, and says so when Resend could not be asked', async () => {
    await connected();
    expect(fake.webhooks.size).toBe(1);
    const { webhookDeleted } = await service.remove();
    expect(webhookDeleted).toBe(true);
    expect(fake.webhooks.size).toBe(0);
    expect(await store.get()).toBeNull();

    await connected();
    fake.failNext.push({ path: '/webhooks', status: 503, name: 'service_unavailable' });
    expect((await service.remove()).webhookDeleted).toBe(false);
    expect(await store.get()).toBeNull();
  });

  only('gives the reader its trust rule, and its address to scrub', async () => {
    const account = await connected();
    const mailSource = source.source();
    expect(await mailSource.trustRule!(account.id)).toEqual({ kind: 'resend-auth' });
    expect(await mailSource.addresses!()).toEqual([]);
    await service.setAddress(account.revision, 'help@abc.resend.app');
    expect(await mailSource.addresses!()).toEqual(['help@abc.resend.app']);
  });

  only('takes a genuine webhook as "read now", and stores nothing from it', async () => {
    await connected();
    const email = fake.receive({ createdAt: T0 });
    const signed = fake.webhook(email, clock);
    const door = source.source().door!;
    const ready = await door.account();
    expect(ready.state).toBe('ready');
    const account = ready.state === 'ready' ? ready.account : '';
    const proof = await door.prove({ source: 'resend', account, body: signed.body, headers: signed.headers, publicUrl: 'https://desk.example/x', now: clock });
    expect(proof).toEqual({ genuine: true, events: [] });
    await Promise.resolve();
    expect(wakes).toBe(1);
    expect(await door.prove({ source: 'resend', account, body: Buffer.from(signed.body.toString().replace('email.received', 'email.sent')), headers: signed.headers, publicUrl: 'https://desk.example/x', now: clock })).toMatchObject({ genuine: false, answer: 401 });
    expect(await door.prove({ source: 'resend', account, body: signed.body, headers: signed.headers, publicUrl: 'https://desk.example/x', now: clock + 10 * MINUTE })).toMatchObject({ genuine: false, answer: 401, reason: 'stale' });
    expect(await door.prove({ source: 'resend', account, body: signed.body, headers: {}, publicUrl: 'https://desk.example/x', now: clock })).toMatchObject({ genuine: false, answer: 400 });
  });
});

const dataOf = <T>(res: Reply): T => (res.json() as { data: T }).data;
const en = (value: string) => ({ 'en-US': value });
const id = { ref: 'id', type: 'int', role: 'pk' };

/** The smallest app the whole server installs. */
function app(): Record<string, unknown> {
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
    requiredSchema: { prefixed: true, tables: [{ ref: 'notes', keyField: 'name', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }] }] },
    pages: [{ ref: 'desk-notes', template: 'page-crud', title: { key: 't.notes', fallback: 'Notes' }, nav: { group: 'desk', icon: 'list', order: 1 }, bindings: { rows: 'notes' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

describe('the whole server, with a Resend account', () => {
  let s: WholeServer;
  const fake = new ResendFake();
  let bearer: Record<string, string>;
  const replies: string[] = [];
  const said = (res: Reply): Reply => {
    replies.push(res.body);
    return res;
  };

  beforeAll(async () => {
    s = await wholeServer('sqlite', app(), {
      people: { clerk: [] },
      compose: { mailboxSeams: { readers: async () => [{ key: 'desk', name: 'Desk' }] }, resendSeams: { api: fake.seams() } },
    });
    await settingsRepo(s.meta).set('system.publicOrigin', 'https://desk.example', { updatedBy: null });
    const scripted = await rolesRepo(s.meta).create({ slug: 'scripted', name: 'Scripted' });
    await permissionsRepo(s.meta).grant(scripted.id, 'system', 'settings.manage', { allowed: true });
    const generated = generateApiKey();
    await apiKeysRepo(s.meta).create({ name: 'script', prefix: generated.prefix, tokenHash: generated.tokenHash, roleId: scripted.id });
    bearer = { authorization: `Bearer ${generated.key}` };
  }, 240_000);
  afterAll(async () => {
    await s?.close();
  });

  it('lists Resend as a way to connect, and nothing connected yet', async () => {
    const ways = dataOf<{ ways: { way: string; available: boolean; reason: string | null }[] }>(await s.get('owner', '/api/v1/mailboxes')).ways;
    expect(ways.find((one) => one.way === 'resend')).toEqual({ way: 'resend', available: true, reason: null });
    const shown = said(await s.get('owner', '/api/v1/mail/resend'));
    expect(shown.statusCode, shown.body).toBe(200);
    expect(dataOf<Record<string, unknown>>(shown)).toMatchObject({ account: null, available: true, reason: null, reachable: true, readers: [{ key: 'desk', name: 'Desk' }] });
    // Nothing connected: the door does not know the source.
    expect((await s.app.inject({ method: 'POST', url: '/api/v1/inbound/mail/resend/anything', payload: '{}', headers: { 'content-type': 'application/json' } })).statusCode).toBe(404);
  });

  it('connects, and a genuine webhook wakes the read, which stores the mail', async () => {
    const made = said(await s.send('owner', 'POST', '/api/v1/mail/resend', { key: FULL_KEY }));
    expect(made.statusCode, made.body).toBe(200);
    const account = dataOf<{ connected: true; account: { revision: number }; webhook: string }>(made);
    expect(account.webhook).toBe('registered');
    said(await s.send('owner', 'PUT', '/api/v1/mail/resend/reader', { revision: account.account.revision, reader: 'desk' }));
    const [hook] = [...fake.webhooks.values()];
    const path = new URL(hook!.endpoint).pathname;

    const email = fake.receive({ createdAt: Date.now() + 1000 });
    const signed = fake.webhook(email, Date.now());
    const forged = await s.app.inject({ method: 'POST', url: path, payload: signed.body, headers: { ...signed.headers, 'svix-signature': `v1,${Buffer.alloc(32).toString('base64')}` } });
    expect(forged.statusCode).toBe(401);
    const res = await s.app.inject({ method: 'POST', url: path, payload: signed.body, headers: signed.headers });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ received: true });
    // The webhook stored nothing; it queued the mail channel's read.
    const queued = await s.meta.db.selectFrom('adminium_jobs').select(['kind', 'payload']).where('kind', '=', INBOUND_CATCH_UP_JOB).execute();
    expect(queued.length).toBeGreaterThan(0);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    await s.scheduler.trigger(inboundCatchUpSchedule(MAIL_INBOUND_CHANNEL));
    await s.jobs();
    const stored = await s.meta.db.selectFrom('adminium_inbound_events').select(['source', 'kind', 'channel']).execute();
    expect(stored).toEqual([{ source: 'resend', kind: 'message', channel: 'mail' }]);
  });

  it('takes the address, and refuses one that is not plain', async () => {
    const shown = dataOf<{ account: { revision: number } }>(await s.get('owner', '/api/v1/mail/resend'));
    const set = said(await s.send('owner', 'PUT', '/api/v1/mail/resend/address', { revision: shown.account.revision, address: 'Help@ABC.resend.app' }));
    expect(dataOf<{ address: string }>(set).address).toBe('help@abc.resend.app');
    expect((await s.send('owner', 'PUT', '/api/v1/mail/resend/address', { revision: shown.account.revision + 1, address: 'not an address' })).statusCode).toBe(422);
  });

  it('answers only a signed-in person who manages this server’s settings', async () => {
    expect((await s.get('clerk', '/api/v1/mail/resend')).statusCode).toBe(403);
    expect((await s.send('clerk', 'POST', '/api/v1/mail/resend', { key: FULL_KEY })).statusCode).toBe(403);
    expect((await s.send('clerk', 'DELETE', '/api/v1/mail/resend')).statusCode).toBe(403);
    const keyed = await s.app.inject({ method: 'GET', url: '/api/v1/mail/resend', headers: bearer });
    expect(keyed.statusCode, keyed.body).toBe(403);
    expect(keyed.json()).toMatchObject({ error: { details: { reason: 'api-key' } } });
  });

  it('removes the account and its webhook, and no reply or audit entry ever carried the key or the secret', async () => {
    const [hook] = [...fake.webhooks.values()];
    const removed = said(await s.send('owner', 'DELETE', '/api/v1/mail/resend'));
    expect(dataOf<{ webhookDeleted: boolean }>(removed)).toEqual({ webhookDeleted: true });
    expect(fake.webhooks.size).toBe(0);
    expect(dataOf<{ account: null }>(await s.get('owner', '/api/v1/mail/resend')).account).toBeNull();
    const audit = await s.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', 'like', 'mail.resend.%').execute();
    expect(audit.map((one) => one.action).sort()).toEqual(['mail.resend.address', 'mail.resend.connected', 'mail.resend.reader', 'mail.resend.removed'].sort());
    for (const text of [...replies, JSON.stringify(audit)]) {
      expect(text).not.toContain(FULL_KEY);
      expect(text).not.toContain(hook!.secret);
    }
  });
});

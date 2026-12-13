// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Mailboxes this server reads, against a local IMAP fake.
 *
 *   1. On every engine: a connect starts at "now", and only mail after it is
 *      read, once; a mailbox no app reads holds its place; the numbering
 *      changing, or a long gap, stops reading until a person chooses; the
 *      bounds (500 a poll, nothing while 200 wait, a message too large); a
 *      failure tells the admins once after ten minutes; the plus-address test,
 *      whose mails are never stored; the host guard and the ports.
 *   2. The whole server: the routes under the settings grant, a signed-in
 *      person's only, no password in any reply or audit entry, read on the
 *      mail channel's own minute.
 *   3. The trial profile: nothing is connected or read, and every way says why.
 */
import { apiKeysRepo, permissionsRepo, rolesRepo, settingsRepo, type MetaDb } from '@adminium/meta';
import { sql } from 'kysely';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { encryptSecret } from '../src/config/secrets.js';
import { emailSecretKey } from '../src/email/config.js';
import { createMailInboundChannel, mailCandidate, MAIL_INBOUND_CHANNEL, MAIL_TOO_LARGE_KIND } from '../src/email/inbound/index.js';
import {
  createMailboxAlerts,
  createMailboxPoller,
  createMailboxService,
  createMailboxStore,
  createMailboxWiring,
  IMAP_STEPS,
  MailboxConflictError,
  mailboxReplyAddressing,
  MAILBOX_ALERT_AFTER_MS,
  MAILBOX_GAP_MS,
  MAILBOX_MESSAGE_MAX,
  MAILBOX_NOTICE,
  MAILBOX_POLL_MAX,
  MAILBOX_TEST_HEADER,
  MAILBOX_TEST_WINDOW_MS,
  MAILBOX_WAITING_MAX,
  sealMailboxSecret,
  type MailboxAlert,
  type MailboxStore,
} from '../src/email/mailbox/index.js';
import type { MailboxTestDeps } from '../src/email/mailbox/test-mail.js';
import type { OutboundEmail } from '../src/email/types.js';
import { HostLookupFailedError, ValidationFailedError } from '../src/errors.js';
import { createInboundCore, inboundCatchUpSchedule, type InboundCore } from '../src/inbound/index.js';
import { generateApiKey } from '../src/rbac/api-keys.js';
import { PERMISSIONS } from '../src/rbac/permissions.js';
import { trialPolicy } from '../src/trial/policy.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import { ImapFake, plainNet } from './helpers/imap-fake.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { makeFixture, offBy, serveProfile, TRIAL, type Fixture } from './profile-server.helpers.js';
import { wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const T0 = 1_800_000_000_000;
const ADDRESS = 'help@desk.example';
const PASSWORD = 'app-password';
const WORDS = 'my parcel never came';
const reach = async () => ({ open: true, origin: 'https://desk.example' });
/** Every name is the fake, on this machine. */
const anywhere = async () => '127.0.0.1';

function mail(n: number | string, extra = ''): string {
  return [`From: Marta <marta@lumen.example>`, `To: ${ADDRESS}`, `Subject: Order ${String(n)}`, `Message-ID: <${String(n)}@lumen.example>`, ...(extra === '' ? [] : [extra]), '', `${WORDS} ${String(n)}`, ''].join('\r\n');
}

/** The verbs a reader may send: none of them changes a mailbox. */
const READ_ONLY = new Set(['CAPABILITY', 'STARTTLS', 'LOGIN', 'EXAMINE', 'UID SEARCH', 'UID FETCH', 'LOGOUT', 'NOOP']);

/** A mail transport that delivers into the fake, as the mail server would; a plus-address only while `plus` says so. */
function deliverer(fake: ImapFake, at: () => number, plus: { delivers: boolean }) {
  const sent: OutboundEmail[] = [];
  const transport: NonNullable<MailboxTestDeps['transport']> = () => ({
    send: async (message: OutboundEmail) => {
      sent.push(message);
      if (message.to.includes('+') && !plus.delivers) return;
      const headers = Object.entries(message.headers ?? {}).map(([name, value]) => `${name}: ${value}`);
      fake.add([`From: Desk <no-reply@desk.example>`, `To: ${message.to}`, `Subject: ${message.subject}`, ...headers, '', message.text ?? '', ''].join('\r\n'), at());
    },
  });
  return { sent, transport };
}

async function sendingSetUp(meta: MetaDb, secret: string): Promise<void> {
  await settingsRepo(meta).set(
    'email.smtp',
    { host: '127.0.0.1', port: 9, user: 'postmaster', passEncrypted: encryptSecret('not-a-real-password', emailSecretKey(secret)), from: 'Desk <no-reply@desk.example>', secure: false },
    { updatedBy: null },
  );
}

describe.each(META_ENGINES)('reading a mailbox — $name', (engine) => {
  const only = engine.available ? it : it.skip;
  const SECRET = 'a-mailbox-test-secret-of-some-length';
  let handle: MetaHandle;
  let fake: ImapFake;
  let clock: number;
  let store: MailboxStore;
  let core: InboundCore;
  let alerts: MailboxAlert[];
  let plus: { delivers: boolean };
  let sent: OutboundEmail[];
  let checkHost: (host: string) => Promise<string | null>;
  let service: ReturnType<typeof createMailboxService>;
  let poller: ReturnType<typeof createMailboxPoller>;

  beforeAll(async () => {
    if (engine.available) {
      handle = await engine.make();
      await sendingSetUp(handle.meta, SECRET);
    }
  }, 120_000);
  afterAll(async () => {
    if (engine.available) await handle.destroy();
  });
  beforeEach(async () => {
    if (!engine.available) return;
    await sql`delete from adminium_inbound_events`.execute(handle.meta.db);
    await sql`delete from adminium_mailboxes`.execute(handle.meta.db);
    clock = T0;
    alerts = [];
    plus = { delivers: true };
    checkHost = anywhere;
    fake = await new ImapFake().start();
    const now = () => clock;
    store = createMailboxStore(handle.meta);
    core = createInboundCore({ meta: handle.meta, secret: SECRET, channels: [createMailInboundChannel({ reach })], now, enqueue: async () => undefined });
    const mailer = deliverer(fake, now, plus);
    sent = mailer.sent;
    const seams = { hostCheck: (host: string) => checkHost(host), net: plainNet(fake), now };
    poller = createMailboxPoller({ meta: handle.meta, store, secret: SECRET, allowed: () => true, alert: async (_mailbox, why) => void alerts.push(why), ...seams });
    service = createMailboxService({
      meta: handle.meta,
      store,
      secret: SECRET,
      policy: () => ({ allowed: true, reason: null }),
      networkFeatures: true,
      readers: async () => [{ key: 'desk', name: 'Desk' }],
      sending: async () => true,
      transport: mailer.transport,
      ...seams,
    });
  });
  afterEach(async () => {
    if (engine.available) await fake.stop();
  });

  const events = () => handle.meta.db.selectFrom('adminium_inbound_events').select(['account', 'kind', 'source', 'channel']).execute();
  const poll = async (id: string) => poller.pollOne((await store.get(id))!, (input) => core.accept(input));
  const row = async (id: string) => (await store.get(id))!;

  /** Connected, read by the desk. */
  async function connected(): Promise<string> {
    const result = await service.connect({ address: ADDRESS, host: 'imap.desk.example', port: 993, password: PASSWORD }, null);
    expect(result.failure).toBeNull();
    const id = result.mailbox!.id;
    await service.setReader(id, result.mailbox!.revision, 'desk');
    return id;
  }

  only('starts at "now": mail already in the mailbox is never read, and each new one is stored once', async () => {
    fake.add(mail('old-1'), clock - DAY);
    fake.add(mail('old-2'), clock - DAY);
    const result = await service.connect({ address: ' Help@Desk.example ', host: 'IMAP.desk.example.', port: 993, password: PASSWORD }, null);
    expect(result).toMatchObject({ connected: true, passed: [...IMAP_STEPS], failure: null });
    expect(result.mailbox).toMatchObject({ address: ADDRESS, host: 'imap.desk.example', username: ADDRESS, passwordSaved: true, reader: null, plusAddressing: 'unknown' });
    expect(JSON.stringify(result)).not.toContain(PASSWORD);
    const id = result.mailbox!.id;
    expect(await row(id)).toMatchObject({ lastUid: 2, uidValidity: fake.uidValidity, baselineAt: T0 });
    // The password is sealed, never kept as it was typed.
    expect((await row(id)).sealedSecret).not.toContain(PASSWORD);
    // The source names the mailbox's own address, so a reader can leave it out of a mail's people.
    expect(await (poller.source() as unknown as { addresses(): Promise<string[]> }).addresses()).toEqual([ADDRESS]);

    await service.setReader(id, (await row(id)).revision, 'desk');
    clock += MINUTE;
    fake.add(mail(1), clock);
    fake.add(mail(2), clock);
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 2 });
    const stored = await events();
    const account = (await row(id)).accountKey;
    expect(stored).toHaveLength(2);
    expect(stored.every((one) => one.channel === MAIL_INBOUND_CHANNEL && one.source === 'imap' && one.account === account)).toBe(true);
    expect(await row(id)).toMatchObject({ lastUid: 4, lastMessageAt: clock, movedAt: clock, backlog: 0, heldBack: null, error: null });
    expect((await service.get(id)).health).toBe('healthy');

    // Nothing new: nothing stored. Read again from an older place (a crash before the place was kept): nothing twice.
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 0 });
    await store.record(id, (await row(id)).accountKey, { lastUid: 2 }, clock);
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 0 });
    expect(await events()).toHaveLength(2);
    // Only read-only commands, ever: the mailbox is opened with EXAMINE and fetched with PEEK.
    expect(fake.commands.filter((verb) => !READ_ONLY.has(verb))).toEqual([]);
    expect(fake.messages).toHaveLength(4);
  });

  only('reads nothing while no app reads the mailbox, holds its place and counts what waits', async () => {
    const result = await service.connect({ address: ADDRESS, host: 'imap.desk.example', port: 993, password: PASSWORD }, null);
    const id = result.mailbox!.id;
    fake.add(mail(1), clock);
    fake.add(mail(2), clock);
    expect(await poll(id)).toEqual({ outcome: 'held', stored: 0 });
    expect(await row(id)).toMatchObject({ lastUid: 0, backlog: 2, heldBack: 'no-reader' });
    expect((await service.get(id)).health).toBe('waiting-for-app');
    expect(await events()).toHaveLength(0);
    await service.setReader(id, (await row(id)).revision, 'desk');
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 2 });
    await expect(service.setReader(id, (await row(id)).revision, 'not-an-app')).rejects.toMatchObject({ reason: 'unknown-reader' });
  });

  only('saves nothing when a step fails, and says which, never with the password', async () => {
    const wrong = await service.connect({ address: ADDRESS, host: 'imap.desk.example', port: 993, password: 'not-it' }, null);
    expect(wrong).toMatchObject({ connected: false, mailbox: null, passed: ['find', 'secure'], failure: { step: 'sign-in', code: 'auth' } });
    expect(JSON.stringify(wrong)).not.toContain('not-it');
    expect(await store.list()).toEqual([]);

    checkHost = async () => Promise.reject(new HostLookupFailedError('imap.nowhere.example'));
    expect((await service.connect({ address: ADDRESS, host: 'imap.nowhere.example', port: 993, password: PASSWORD }, null)).failure).toMatchObject({ step: 'find', code: 'not-found' });
    expect(await store.list()).toEqual([]);
  });

  only('dials only the two IMAP ports and hosts the guard lets through, at save and at every poll', async () => {
    await expect(service.connect({ address: ADDRESS, host: 'imap.desk.example', port: 25, password: PASSWORD }, null)).rejects.toMatchObject({ field: 'port' });
    await expect(service.connect({ address: 'not one address', host: 'imap.desk.example', port: 993, password: PASSWORD }, null)).rejects.toMatchObject({ field: 'address' });
    const before = fake.connections;
    checkHost = async () => Promise.reject(new ValidationFailedError('That host is on this server’s own network.'));
    expect((await service.connect({ address: ADDRESS, host: 'imap.desk.example', port: 993, password: PASSWORD }, null)).failure).toMatchObject({ step: 'find', code: 'network-policy' });
    // The real guard: a metadata address is refused whatever the network policy, and a URL is no host.
    const real = createMailboxService({ meta: handle.meta, store, secret: SECRET, policy: () => ({ allowed: true, reason: null }), networkFeatures: true, readers: async () => [], sending: async () => true, net: plainNet(fake) });
    expect((await real.connect({ address: ADDRESS, host: '169.254.169.254', port: 993, password: PASSWORD }, null)).failure).toMatchObject({ step: 'find', code: 'network-policy' });
    expect((await real.connect({ address: ADDRESS, host: 'imap://imap.desk.example', port: 993, password: PASSWORD }, null)).failure).toMatchObject({ step: 'find', code: 'not-found' });
    expect(fake.connections).toBe(before);

    checkHost = anywhere;
    const id = await connected();
    // A name that points somewhere else by the next minute is refused then too.
    checkHost = async () => Promise.reject(new ValidationFailedError('That host is on this server’s own network.'));
    const dialled = fake.connections;
    expect(await poll(id)).toEqual({ outcome: 'failed', stored: 0 });
    expect((await row(id)).error).toMatchObject({ code: 'network-policy', step: 'find' });
    expect(fake.connections).toBe(dialled);
  });

  only('stops when the numbering changes, tells the admins, and goes on from where a person says', async () => {
    const id = await connected();
    fake.add(mail(1), clock);
    fake.add(mail(2), clock);
    expect(await poll(id)).toMatchObject({ stored: 2 });

    fake.renumber('1700000099');
    fake.add(mail(3), clock);
    expect(await poll(id)).toEqual({ outcome: 'paused', stored: 0 });
    expect(await row(id)).toMatchObject({ paused: { reason: 'numbering-changed', count: 3 }, error: { code: 'numbering-changed' } });
    expect(alerts).toEqual(['numbering-changed']);
    expect((await service.get(id)).health).toBe('needs-person');
    // Stopped: nothing is read, and nobody is told twice.
    expect(await poll(id)).toEqual({ outcome: 'skipped', stored: 0 });
    expect(await poller.pollAll((input) => core.accept(input))).toEqual([]);
    expect(alerts).toEqual(['numbering-changed']);

    // "Start from now": what waits stays in the mailbox.
    expect((await service.startFromNow(id, (await row(id)).revision)).connected).toBe(true);
    expect(await row(id)).toMatchObject({ paused: null, error: null, uidValidity: '1700000099', lastUid: 3 });
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 0 });
    fake.add(mail(4), clock);
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 1 });

    // "Bring them in": from the day before the last stored mail.
    fake.renumber('1700000100');
    expect(await poll(id)).toMatchObject({ outcome: 'paused' });
    await expect(service.bringIn(id, (await row(id)).revision - 1)).rejects.toBeInstanceOf(MailboxConflictError);
    expect((await service.bringIn(id, (await row(id)).revision)).connected).toBe(true);
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 4 });
    await expect(service.bringIn(id, (await row(id)).revision)).rejects.toMatchObject({ reason: 'not-paused' });
  });

  only('asks a person before reading after more than a week without reading, when mail waits', async () => {
    const id = await connected();
    // A quiet week with nothing waiting goes on by itself.
    clock += MAILBOX_GAP_MS + MINUTE;
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 0 });
    // Nothing read it for over a week (no app read it), and mail waits.
    await service.setReader(id, (await row(id)).revision, null);
    fake.add(mail(1), clock);
    expect(await poll(id)).toMatchObject({ outcome: 'held' });
    clock += MAILBOX_GAP_MS + MINUTE;
    fake.add(mail(2), clock);
    await service.setReader(id, (await row(id)).revision, 'desk');
    expect(await poll(id)).toEqual({ outcome: 'paused', stored: 0 });
    expect(await row(id)).toMatchObject({ paused: { reason: 'gap', count: 2 }, backlog: 2 });
    expect(alerts).toEqual(['gap']);
    expect((await service.bringIn(id, (await row(id)).revision)).connected).toBe(true);
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 2 });
  });

  only('fetches nothing more while 200 of its mail wait to be read', async () => {
    const id = await connected();
    const account = (await row(id)).accountKey;
    await core.accept({ channel: MAIL_INBOUND_CHANNEL, account, source: 'imap', events: Array.from({ length: MAILBOX_WAITING_MAX }, (_, k) => mailCandidate({ providerId: `queued:${String(k)}`, raw: Buffer.from(mail(`q${String(k)}`)), occurredAt: clock })) });
    fake.add(mail(1), clock);
    expect(await poll(id)).toEqual({ outcome: 'held', stored: 0 });
    expect(await row(id)).toMatchObject({ heldBack: 'backpressure', backlog: 1, lastUid: 0 });
    expect((await service.get(id)).health).toBe('held-back');
    await sql`update adminium_inbound_events set state = 'processed'`.execute(handle.meta.db);
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 1 });
  });

  only('reads at most 500 a poll, the rest the next minute; a renumbering past 500 can only start from now', async () => {
    const id = await connected();
    for (let n = 1; n <= MAILBOX_POLL_MAX + 1; n += 1) fake.add(mail(n), clock);
    expect(await poll(id)).toEqual({ outcome: 'read', stored: MAILBOX_POLL_MAX });
    expect(await row(id)).toMatchObject({ lastUid: MAILBOX_POLL_MAX, backlog: 1 });
    expect((await service.get(id)).health).toBe('catching-up');
    // 500 wait for the reader now: nothing more until it has read them.
    expect(await poll(id)).toEqual({ outcome: 'held', stored: 0 });
    await sql`update adminium_inbound_events set state = 'processed'`.execute(handle.meta.db);
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 1 });
    fake.renumber('1700000200');
    expect(await poll(id)).toMatchObject({ outcome: 'paused' });
    await expect(service.bringIn(id, (await row(id)).revision)).rejects.toMatchObject({ reason: 'too-many' });
    expect((await service.startFromNow(id, (await row(id)).revision)).connected).toBe(true);
  }, 60_000);

  only('keeps a message too large to read whole as its header block, never dropping it', async () => {
    const id = await connected();
    const huge = `${mail('big')}${'x'.repeat(MAILBOX_MESSAGE_MAX)}\r\n`;
    fake.add(huge, clock);
    fake.add(mail('small'), clock);
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 2 });
    expect((await events()).map((one) => one.kind).sort()).toEqual([MAIL_TOO_LARGE_KIND, 'message'].sort());
    expect(fake.commands).not.toContain('UID STORE');
  }, 60_000);

  only('tells the admins once when a mailbox fails for ten minutes, and forgets it once it reads again', async () => {
    const id = await connected();
    fake.down = true;
    expect(await poll(id)).toEqual({ outcome: 'failed', stored: 0 });
    expect(await row(id)).toMatchObject({ failingSince: T0, alertedAt: null });
    expect((await service.get(id)).health).toBe('failing');
    clock += MAILBOX_ALERT_AFTER_MS - 1;
    await poll(id);
    expect(alerts).toEqual([]);
    clock += 1;
    await poll(id);
    expect(alerts).toEqual(['failing']);
    clock += MINUTE;
    await poll(id);
    expect(alerts).toEqual(['failing']);
    fake.down = false;
    expect(await poll(id)).toMatchObject({ outcome: 'read' });
    expect(await row(id)).toMatchObject({ error: null, failingSince: null, alertedAt: null });
    expect((await service.get(id)).health).toBe('healthy');
  });

  only('the plus-address test: replies go to a plus-address only once one arrived, and no test mail is ever stored', async () => {
    const id = await connected();
    expect(await mailboxReplyAddressing(store, (await row(id)).accountKey)).toBe('plain');
    const view = await service.sendTest(id, null);
    expect(view.test).toMatchObject({ state: 'waiting', plainAt: null, plusAt: null });
    expect(sent.map((one) => one.to)).toEqual([ADDRESS, expect.stringMatching(/^help\+t[0-9a-f]{6}@desk\.example$/)]);
    expect(sent.every((one) => one.headers?.['Auto-Submitted'] === 'auto-generated' && /^[A-Za-z0-9_-]{24}\.(plain|plus)$/.test(one.headers[MAILBOX_TEST_HEADER] ?? ''))).toBe(true);
    // Only the secret's hash is kept.
    const secret = sent[0]!.headers![MAILBOX_TEST_HEADER]!.split('.')[0]!;
    expect(JSON.stringify(await row(id))).not.toContain(secret);
    fake.add(mail(1), clock);
    clock += MINUTE;
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 1 });
    expect((await service.get(id)).test).toMatchObject({ state: 'passed', plainAt: clock, plusAt: clock });
    expect(await row(id)).toMatchObject({ plusAddressing: 'yes' });
    expect(await mailboxReplyAddressing(store, (await row(id)).accountKey)).toBe('plus');
    expect(await events()).toHaveLength(1);

    // A host that drops plus-addresses: the plain one arrives, the plus one never does.
    plus.delivers = false;
    await service.sendTest(id, null);
    clock += MINUTE;
    await poll(id);
    expect((await service.get(id)).test).toMatchObject({ state: 'waiting' });
    expect(await row(id)).toMatchObject({ plusAddressing: 'yes' });
    clock += MAILBOX_TEST_WINDOW_MS;
    await poll(id);
    expect((await service.get(id)).test).toMatchObject({ state: 'plus-failed' });
    expect(await row(id)).toMatchObject({ plusAddressing: 'no' });
    expect(await mailboxReplyAddressing(store, (await row(id)).accountKey)).toBe('plain');
    // The plus mail arriving late is still a test mail: not stored.
    plus.delivers = true;
    const late = sent.at(-1)!;
    fake.add([`To: ${late.to}`, `${MAILBOX_TEST_HEADER}: ${late.headers![MAILBOX_TEST_HEADER]!}`, '', 'late', ''].join('\r\n'), clock);
    expect(await poll(id)).toEqual({ outcome: 'read', stored: 0 });
    expect(await events()).toHaveLength(1);
  });

  only('keeps its place when the password changes, and starts again from now for another account', async () => {
    const id = await connected();
    fake.add(mail(1), clock);
    await poll(id);
    const first = await row(id);
    const same = await service.change(id, first.revision, { host: 'imap.desk.example', port: 993, password: PASSWORD });
    expect(same.connected).toBe(true);
    expect(await row(id)).toMatchObject({ accountKey: first.accountKey, lastUid: 1 });
    fake.add(mail(2), clock);
    const moved = await service.change(id, (await row(id)).revision, { host: 'imap2.desk.example', port: 993 });
    expect(moved.connected).toBe(true);
    const after = await row(id);
    expect(after.accountKey).not.toBe(first.accountKey);
    expect(after).toMatchObject({ host: 'imap2.desk.example', lastUid: 2, baselineAt: clock, plusAddressing: 'unknown', test: null });
    // A failed change keeps everything as it was.
    expect((await service.change(id, after.revision, { host: 'imap.desk.example', port: 993, password: 'not-it' })).failure).toMatchObject({ code: 'auth' });
    expect(await row(id)).toMatchObject({ host: 'imap2.desk.example', revision: after.revision });
    // Two saves at once: the slower one changes nothing.
    await expect(service.setReader(id, after.revision - 1, null)).rejects.toBeInstanceOf(MailboxConflictError);
    await expect(service.connect({ address: ADDRESS, host: 'imap.desk.example', port: 993, password: PASSWORD }, null)).rejects.toBeInstanceOf(MailboxConflictError);
  });

  only('forgets a removed mailbox and leaves its mail where it is; a poll that ends after it writes nothing', async () => {
    const id = await connected();
    fake.add(mail(1), clock);
    const stale = await row(id);
    await service.remove(id);
    expect(await store.list()).toEqual([]);
    expect(fake.messages).toHaveLength(1);
    expect(await store.record(id, stale.accountKey, { checkedAt: clock }, clock)).toBe(false);
    await expect(service.remove(id)).rejects.toMatchObject({ reason: 'gone' });
  });

  only('lists no mailbox of a kind this version cannot read, and keeps its row', async () => {
    const id = await connected();
    await handle.meta.db.updateTable('adminium_mailboxes').set({ kind: 'pop3' }).where('id', '=', id).execute();
    expect(await store.list()).toEqual([]);
    expect(await handle.meta.db.selectFrom('adminium_mailboxes').select('id').execute()).toHaveLength(1);
  });

  only('names a way it cannot use with its reason', async () => {
    expect(await service.ways()).toEqual([
      { way: 'imap', available: true, reason: null },
      { way: 'microsoft', available: false, reason: 'later' },
      { way: 'google', available: false, reason: 'later' },
      // A Resend address has a page of its own (`email/resend`), open wherever the network is.
      { way: 'resend', available: true, reason: null },
    ]);
    const off = createMailboxService({ meta: handle.meta, store, secret: SECRET, policy: () => ({ allowed: true, reason: null }), networkFeatures: false, readers: async () => [], sending: async () => true });
    expect((await off.ways()).map((one) => [one.way, one.available, one.reason])).toEqual([
      ['imap', true, null],
      ['microsoft', false, 'network-off'],
      ['google', false, 'network-off'],
      ['resend', false, 'network-off'],
    ]);
  });
});

const id = { ref: 'id', type: 'int', role: 'pk' };
const en = (value: string) => ({ 'en-US': value });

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

const dataOf = <T>(res: Reply): T => (res.json() as { data: T }).data;

describe('the whole server, with a mailbox', () => {
  let s: WholeServer;
  let fake: ImapFake;
  let bearer: Record<string, string>;
  let failSending = false;
  const replies: string[] = [];
  const said = (res: Reply): Reply => {
    replies.push(res.body);
    return res;
  };

  beforeAll(async () => {
    fake = await new ImapFake().start();
    const mailer = deliverer(fake, Date.now, { delivers: true });
    s = await wholeServer('sqlite', app(), {
      people: { clerk: [] },
      smtp: true,
      compose: {
        mailboxSeams: {
          net: plainNet(fake),
          hostCheck: anywhere,
          readers: async () => [{ key: 'desk', name: 'Desk' }],
          transport: (config) => {
            const real = mailer.transport(config);
            return { send: async (message) => (failSending ? Promise.reject(new Error('550 relay refused, password app-password')) : real.send(message)) };
          },
        },
      },
    });
    const scripted = await rolesRepo(s.meta).create({ slug: 'scripted', name: 'Scripted' });
    await permissionsRepo(s.meta).grant(scripted.id, 'system', 'settings.manage', { allowed: true });
    const generated = generateApiKey();
    await apiKeysRepo(s.meta).create({ name: 'script', prefix: generated.prefix, tokenHash: generated.tokenHash, roleId: scripted.id });
    bearer = { authorization: `Bearer ${generated.key}` };
  }, 240_000);
  afterAll(async () => {
    await s?.close();
    await fake?.stop();
  });

  it('on an ordinary server: a mailbox is connected and read', async () => {
    fake.add(mail('before'), Date.now());
    const listed = said(await s.get('owner', '/api/v1/mailboxes'));
    expect(listed.statusCode, listed.body).toBe(200);
    expect(dataOf<Record<string, unknown>>(listed)).toMatchObject({ mailboxes: [], sending: true, readers: [{ key: 'desk', name: 'Desk' }], ways: [{ way: 'imap', available: true, reason: null }, { way: 'microsoft', available: true, reason: null }, { way: 'google', available: true, reason: null }, { way: 'resend', available: true, reason: null }] });

    const failed = said(await s.send('owner', 'POST', '/api/v1/mailboxes', { address: ADDRESS, host: 'imap.desk.example', port: 993, password: 'not-it' }));
    expect(dataOf<Record<string, unknown>>(failed)).toMatchObject({ connected: false, mailbox: null, failure: { step: 'sign-in', code: 'auth' } });
    const made = said(await s.send('owner', 'POST', '/api/v1/mailboxes', { address: ADDRESS, host: 'imap.desk.example', port: 993, password: PASSWORD }));
    expect(made.statusCode, made.body).toBe(200);
    const mailbox = dataOf<{ connected: boolean; mailbox: { id: string; revision: number } }>(made).mailbox;
    expect((await s.send('owner', 'POST', '/api/v1/mailboxes', { address: ADDRESS, host: 'imap.desk.example', port: 993, password: PASSWORD })).statusCode).toBe(409);
    expect((await s.send('owner', 'POST', '/api/v1/mailboxes', { address: ADDRESS, host: 'imap.desk.example', port: 25, password: PASSWORD })).statusCode).toBe(422);

    const read = said(await s.send('owner', 'PUT', `/api/v1/mailboxes/${mailbox.id}/reader`, { revision: mailbox.revision, reader: 'desk' }));
    expect(dataOf<{ reader: string }>(read).reader).toBe('desk');
    fake.add(mail('after'), Date.now());
    // The mail channel's own minute.
    await s.scheduler.trigger(inboundCatchUpSchedule(MAIL_INBOUND_CHANNEL));
    await s.jobs();
    const stored = await s.meta.db.selectFrom('adminium_inbound_events').select(['source', 'kind']).execute();
    expect(stored).toEqual([{ source: 'imap', kind: 'message' }]);

    const day = said(await s.get('owner', `/api/v1/mailboxes/${mailbox.id}`));
    expect(day.statusCode, day.body).toBe(200);
    const shown = dataOf<{ mailbox: { health: string; lastMessageAt: number | null }; hours: { received: number }[]; recent: { state: string; tooLarge: boolean }[] }>(day);
    expect(shown.hours).toHaveLength(24);
    expect(shown.hours.reduce((sum, hour) => sum + hour.received, 0)).toBe(1);
    expect(shown.recent).toHaveLength(1);
    expect(shown.recent[0]).toMatchObject({ state: 'waiting', tooLarge: false });
    expect(Object.keys(shown.recent[0]!).sort()).toEqual(['at', 'reason', 'state', 'tooLarge']);
    // Never a word of the mail, nor its sender.
    expect(day.body).not.toContain(WORDS);
    expect(day.body).not.toContain('marta');
  });

  it('sends the test through this server’s mail settings, and says plainly when it cannot', async () => {
    const [mailbox] = dataOf<{ mailboxes: { id: string }[] }>(await s.get('owner', '/api/v1/mailboxes')).mailboxes;
    const tested = said(await s.send('owner', 'POST', `/api/v1/mailboxes/${mailbox!.id}/test`));
    expect(tested.statusCode, tested.body).toBe(200);
    expect(dataOf<{ test: { state: string } }>(tested).test.state).toBe('waiting');
    failSending = true;
    const refused = said(await s.send('owner', 'POST', `/api/v1/mailboxes/${mailbox!.id}/test`));
    failSending = false;
    expect(refused.statusCode).toBe(502);
    expect(refused.json()).toMatchObject({ error: { code: 'MAIL_SEND_FAILED' } });
    expect(refused.body).not.toContain('550');
    const off = await s.mailOff(() => s.send('owner', 'POST', `/api/v1/mailboxes/${mailbox!.id}/test`));
    expect(off.statusCode).toBe(409);
    expect(off.json()).toMatchObject({ error: { details: { reason: 'sending-off' } } });
  });

  it('answers only a signed-in person who manages this server’s settings', async () => {
    const [mailbox] = dataOf<{ mailboxes: { id: string }[] }>(await s.get('owner', '/api/v1/mailboxes')).mailboxes;
    expect((await s.get('clerk', '/api/v1/mailboxes')).statusCode).toBe(403);
    expect((await s.send('clerk', 'POST', '/api/v1/mailboxes', { address: 'other@desk.example', host: 'imap.desk.example', port: 993, password: PASSWORD })).statusCode).toBe(403);
    expect((await s.send('clerk', 'DELETE', `/api/v1/mailboxes/${mailbox!.id}`)).statusCode).toBe(403);
    const keyed = await s.app.inject({ method: 'GET', url: '/api/v1/mailboxes', headers: bearer });
    expect(keyed.statusCode, keyed.body).toBe(403);
    expect(keyed.json()).toMatchObject({ error: { details: { reason: 'api-key' } } });
  });

  it('tells the people who manage settings, with a link to the mailbox', async () => {
    const [mailbox] = await createMailboxStore(s.meta).list();
    await createMailboxAlerts({ meta: s.meta, manageGrant: PERMISSIONS.settingsManage })(mailbox!, 'failing');
    const notices = await s.meta.db.selectFrom('adminium_notifications').select(['userId', 'actionUrl', 'body']).where('kind', '=', MAILBOX_NOTICE).execute();
    expect(notices.map((one) => one.userId)).toEqual([s.ids['owner']]);
    expect(notices[0]).toMatchObject({ actionUrl: `/settings/mailboxes/${mailbox!.id}` });
    expect(notices[0]!.body).toContain(ADDRESS);
  });

  it('removes a mailbox, and no reply or audit entry ever carried its password', async () => {
    const [mailbox] = dataOf<{ mailboxes: { id: string }[] }>(await s.get('owner', '/api/v1/mailboxes')).mailboxes;
    expect((await s.send('owner', 'DELETE', `/api/v1/mailboxes/${mailbox!.id}`)).statusCode).toBe(204);
    expect((await s.get('owner', `/api/v1/mailboxes/${mailbox!.id}`)).statusCode).toBe(404);
    const audit = await s.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', 'like', 'mail.mailbox.%').execute();
    expect(audit.map((one) => one.action).sort()).toEqual(['mail.mailbox.connect-failed', 'mail.mailbox.connected', 'mail.mailbox.reader', 'mail.mailbox.removed', 'mail.mailbox.tested'].sort());
    for (const text of [...replies, JSON.stringify(audit)]) {
      expect(text).not.toContain(PASSWORD);
      expect(text).not.toContain('not-it');
    }
  });
});

describe('the trial profile', () => {
  let fixture: Fixture;
  let fake: ImapFake;

  beforeAll(async () => {
    fixture = await makeFixture('mailboxes-trial-');
    fake = await new ImapFake().start();
  });
  afterAll(async () => {
    await fixture?.remove();
    await fake?.stop();
  });

  it('on a trial: no mailbox is connected or read, and every way says why', async () => {
    const server = await serveProfile(TRIAL, { fixture });
    try {
      const listed = await server.api('GET', '/api/v1/mailboxes');
      expect(listed.status, JSON.stringify(listed.body)).toBe(200);
      const ways = (listed.body['data'] as { ways: { available: boolean; reason: string }[] }).ways;
      expect(ways).toHaveLength(4);
      expect(ways.every((one) => !one.available && one.reason === 'trial-mode')).toBe(true);
      const connect = await server.api('POST', '/api/v1/mailboxes', { address: ADDRESS, host: 'imap.desk.example', port: 993, password: PASSWORD });
      expect(connect.status).toBe(403);
      expect(connect.body).toMatchObject(offBy('mailboxes'));
      expect(fake.connections).toBe(0);

      // A mailbox saved before the server became a trial is shown as off, and never read.
      const policy = trialPolicy(makeEnv(TRIAL));
      const wiring = createMailboxWiring({
        meta: server.meta,
        secret: TEST_SECRET,
        channel: createMailInboundChannel({ reach }),
        policy: () => ({ allowed: policy.allows('mailboxes').allowed, reason: 'trial-mode' }),
        networkFeatures: true,
        manageGrant: PERMISSIONS.settingsManage,
        net: plainNet(fake),
        hostCheck: anywhere,
      });
      await wiring.store.create({ kind: 'imap', address: ADDRESS, host: 'imap.desk.example', port: 993, username: ADDRESS, sealedSecret: sealMailboxSecret(PASSWORD, TEST_SECRET), uidValidity: '1', lastUid: 0, uidNext: 1 }, null, Date.now());
      expect(policy.allows('mailboxes').allowed).toBe(false);
      expect(await wiring.poller.source().connected()).toBe(false);
      expect(await wiring.poller.pollAll(async () => ({ stored: 0, duplicates: 0 }))).toEqual([]);
      expect((await wiring.service.list()).map((one) => one.health)).toEqual(['off']);
      expect(fake.connections).toBe(0);
    } finally {
      await server.close();
    }
  }, 60_000);
});

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The mail channel on the inbound core.
 *
 *   1. The first look at a raw mail: its header block and its one `From`.
 *   2. The channel: sources join it, the door and the minute's catch-up reach
 *      them, and a mail waits (never fails) until a reader is joined.
 *   3. Through the door and the core on every engine: stored as exact bytes,
 *      found and erased by its sender's address however it is spelt.
 *   4. The whole server: the channel, its schedule, its door, the failed-list
 *      routes, the keeping row and the erasure are wired in.
 */
import { permissionsRepo, rolesRepo } from '@adminium/meta';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  createMailErasure,
  createMailInboundChannel,
  fromAddressOf,
  mailCandidate,
  mailHeadOf,
  MAIL_CATCH_UP_CRON,
  MAIL_INBOUND_CHANNEL,
  MAIL_UNATTRIBUTED_BODY_MS,
  type MailInboundChannel,
  type MailSource,
} from '../src/email/inbound/index.js';
import { INBOUND_FAILED_BODY_MS, INBOUND_HEAD_MAX, InboundFailedError, InboundJobError, createInboundCore, inboundCatchUpSchedule, inboundRoutes, inboundToken, type InboundCore } from '../src/inbound/index.js';
import { REDACTED, scrubPathForLog } from '../src/log-scrub.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

const DAY = 24 * 60 * 60 * 1000;
const T0 = 1_800_000_000_000;
const WORDS = 'my order never came and here is my card';

function mail(from: string | null, extra = ''): Buffer {
  const lines = [...(from === null ? [] : [`From: ${from}`]), 'To: help@desk.example', 'Subject: Where is it', 'Content-Type: text/plain; charset=iso-8859-1', 'Content-Transfer-Encoding: 8bit', extra].filter((line) => line !== '');
  // An 8-bit body (Latin-1 "ü"): UTF-8 reading would change it.
  return Buffer.concat([Buffer.from(`${lines.join('\r\n')}\r\n\r\n${WORDS} `, 'latin1'), Buffer.from([0xfc, 0x0d, 0x0a])]);
}

const reach = async () => ({ open: true, origin: 'https://desk.example' });

async function toTheEnd(core: Pick<InboundCore, 'run'>, id: string): Promise<{ state: string }> {
  for (let tries = 0; tries < 6; tries += 1) {
    try {
      return await core.run(id);
    } catch (error) {
      if (!(error instanceof InboundJobError)) throw error;
    }
  }
  throw new Error('The event never ended.');
}

describe('the first look at a raw mail', () => {
  it('reads the one address of a From, however it is written, and normalises it', () => {
    const head = (from: string) => mailHeadOf(mail(from));
    expect(fromAddressOf(head('Marta Kovač <Marta.Kovac@Lumen.Example>'))).toBe('marta.kovac@lumen.example');
    expect(fromAddressOf(head('marta@lumen.example'))).toBe('marta@lumen.example');
    expect(fromAddressOf(head('marta@lumen.example (Marta, at home)'))).toBe('marta@lumen.example');
    expect(fromAddressOf(head('"Kovac, Marta <boss@evil.example>" <marta@lumen.example>'))).toBe('marta@lumen.example');
    expect(fromAddressOf(head('=?utf-8?q?Marta_Kova=C4=8D?= <marta@lumen.example>'))).toBe('marta@lumen.example');
    // Folded onto a second line.
    expect(fromAddressOf(mailHeadOf(Buffer.from('From: Marta\r\n <marta@lumen.example>\r\nTo: x@y.example\r\n\r\nhi')))).toBe('marta@lumen.example');
    // Bare LF line ends.
    expect(fromAddressOf(mailHeadOf(Buffer.from('From: marta@lumen.example\nTo: x@y.example\n\nhi')))).toBe('marta@lumen.example');
  });

  it('gives no sender when the From is not exactly one plain address', () => {
    const head = (from: string | null, extra = '') => mailHeadOf(mail(from, extra));
    expect(fromAddressOf(head(null))).toBeNull();
    expect(fromAddressOf(head('a@lumen.example, b@lumen.example'))).toBeNull();
    expect(fromAddressOf(head('Friends: a@lumen.example;'))).toBeNull();
    expect(fromAddressOf(head('<a@lumen.example> <b@lumen.example>'))).toBeNull();
    expect(fromAddressOf(head('undisclosed'))).toBeNull();
    expect(fromAddressOf(head('marta@localhost'))).toBeNull();
    expect(fromAddressOf(head('<>'))).toBeNull();
    // Two From lines: one of them is lying.
    expect(fromAddressOf(head('marta@lumen.example', 'From: boss@evil.example'))).toBeNull();
  });

  it('reads only the header block, bounded: a From in the body is never the sender', () => {
    const raw = Buffer.from('To: help@desk.example\r\nSubject: hi\r\n\r\nFrom: boss@evil.example\r\n');
    expect(mailHeadOf(raw)).toBe('To: help@desk.example\r\nSubject: hi');
    expect(fromAddressOf(mailHeadOf(raw))).toBeNull();
    const huge = Buffer.concat([Buffer.from('X-Pad: '), Buffer.alloc(INBOUND_HEAD_MAX * 4, 0x61), Buffer.from('\r\nFrom: late@lumen.example\r\n\r\nbody')]);
    expect(mailHeadOf(huge).length).toBe(INBOUND_HEAD_MAX);
    expect(fromAddressOf(mailHeadOf(huge))).toBeNull();
  });

  it('makes a candidate of the exact bytes, its head and the sender as a mailto subject', () => {
    const raw = mail('Marta <MARTA@lumen.example>');
    const made = mailCandidate({ providerId: 'imap:7:42', raw, occurredAt: T0 });
    expect(made).toMatchObject({ providerId: 'imap:7:42', kind: 'message', subject: 'mailto:marta@lumen.example', occurredAt: T0 });
    expect(Buffer.isBuffer(made.body) && made.body.equals(raw)).toBe(true);
    expect(made.head).toContain('Subject: Where is it');
    expect(made.head).not.toContain(WORDS);
    expect(mailCandidate({ providerId: 'x', raw: mail(null), occurredAt: null }).subject).toBeNull();
  });
});

describe('the mail channel', () => {
  const source = (name: string, over: Partial<MailSource> = {}): MailSource => ({ name, connected: async () => true, ...over });

  it('asks for nothing while no source is connected, and takes its own minute schedule and a week for nameless mail', async () => {
    const channel = createMailInboundChannel({ reach });
    expect(channel).toMatchObject({ channel: 'mail', catchUpCron: MAIL_CATCH_UP_CRON, unattributedBodyMs: 7 * DAY });
    expect(channel.failedBodyMs).toBeUndefined();
    expect(await channel.hasSource!()).toBe(false);
    channel.addSource(source('imap', { connected: async () => false }));
    expect(await channel.hasSource!()).toBe(false);
    channel.addSource(source('graph', { connected: async () => Promise.reject(new Error('cannot say')) }));
    expect(await channel.hasSource!()).toBe(true);
  });

  it('takes only plain, new source names, and a door only under a name the request log hides', () => {
    const channel = createMailInboundChannel({ reach });
    channel.addSource(source('imap'));
    expect(() => channel.addSource(source('imap'))).toThrow(/already/);
    expect(() => channel.addSource(source('IMAP box'))).toThrow(/plain/);
    expect(() => channel.addSource(source('postmark', { door: { account: async () => ({ state: 'unknown' }), prove: async () => ({ genuine: false, answer: 401, reason: 'x' }) } }))).toThrow(/MAIL_DOOR_SOURCES/);
    expect(() => channel.addSource(source('resend', { door: { account: async () => ({ state: 'unknown' }), prove: async () => ({ genuine: false, answer: 401, reason: 'x' }) } }))).not.toThrow();
  });

  it('polls every connected mailbox, and one in trouble keeps no other from being read', async () => {
    const channel = createMailInboundChannel({ reach });
    const asked: string[] = [];
    channel.addSource(source('imap', { poll: async () => Promise.reject(new Error('login failed')) }));
    channel.addSource(source('graph', { connected: async () => false, poll: async () => void asked.push('graph') }));
    channel.addSource(source('gmail', { poll: async () => void asked.push('gmail') }));
    await channel.catchUp!(async () => ({ stored: 0, duplicates: 0 }));
    expect(asked).toEqual(['gmail']);
  });

  it('answers the door only for a door source', async () => {
    const channel = createMailInboundChannel({ reach });
    channel.addSource(source('imap'));
    expect(await channel.account('imap')).toEqual({ state: 'unknown' });
    expect(await channel.account('resend')).toEqual({ state: 'unknown' });
  });

  it('masks the sender for the failed list, and never holds what is sent to them', () => {
    const channel = createMailInboundChannel({ reach });
    expect(channel.summarize!({ kind: 'message', body: mailHeadOf(mail('Marta <marta@lumen.example>')) })).toEqual({ masked: 'm•••@l•••.example', holds: false });
    expect(channel.summarize!({ kind: 'message', body: '' })).toEqual({ masked: null, holds: false });
  });
});

describe.each(META_ENGINES)('mail through the door and the core — $name', (engine) => {
  let handle: MetaHandle;
  let clock: number;
  let channel: MailInboundChannel;
  let core: InboundCore;
  let door: { account: 'ready' | 'unknown'; proofs: Buffer[] };
  const only = engine.available ? it : it.skip;
  const SECRET = 'a-mail-inbound-test-secret-of-length';

  beforeAll(async () => {
    if (engine.available) handle = await engine.make();
  }, 120_000);
  afterAll(async () => {
    if (engine.available) await handle.destroy();
  });
  beforeEach(async () => {
    if (!engine.available) return;
    await sql`delete from adminium_inbound_events`.execute(handle.meta.db);
    clock = T0;
    door = { account: 'ready', proofs: [] };
    channel = createMailInboundChannel({ reach });
    channel.addSource({
      name: 'resend',
      connected: async () => true,
      door: {
        account: async () => (door.account === 'ready' ? { state: 'ready', account: 'acct-resend' } : { state: 'unknown' }),
        // The service's notice names the mail; here it carries it, as raw bytes, for the test.
        prove: async (delivery) => {
          door.proofs.push(delivery.body);
          return { genuine: true, events: [mailCandidate({ providerId: `resend:${String(door.proofs.length)}`, raw: delivery.body, occurredAt: delivery.now })] };
        },
      },
    });
    core = createInboundCore({ meta: handle.meta, secret: SECRET, channels: [channel], now: () => clock, enqueue: async () => undefined });
  });

  const rows = () => handle.meta.db.selectFrom('adminium_inbound_events').selectAll().execute() as Promise<Record<string, unknown>[]>;

  only('stores a mail from the door as its exact bytes, waits for a reader without using a try, then gives the reader those bytes', async () => {
    const app = Fastify({ logger: false });
    app.setValidatorCompiler(validatorCompiler);
    app.setSerializerCompiler(serializerCompiler);
    await app.register(inboundRoutes({ core, channels: [channel], secret: SECRET, now: () => clock }), { prefix: '/api/v1' });
    const raw = mail('Marta <marta@lumen.example>');
    const token = inboundToken(SECRET, 'mail', 'resend', 'acct-resend');
    const res = await app.inject({ method: 'POST', url: `/api/v1/inbound/mail/resend/${token}`, headers: { 'content-type': 'message/rfc822' }, payload: raw });
    expect(res.statusCode, res.body).toBe(200);
    expect(door.proofs[0]!.equals(raw)).toBe(true);
    expect((await app.inject({ method: 'POST', url: '/api/v1/inbound/mail/imap/anything', payload: raw })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: `/api/v1/inbound/mail/resend/${token}x`, payload: raw })).statusCode).toBe(401);
    await app.close();

    const [row] = await rows();
    expect(row).toMatchObject({ channel: 'mail', source: 'resend', kind: 'message', state: 'pending', bodyForm: 'bytes' });
    expect(row!['subjectHash']).not.toBeNull();
    expect(String(row!['sealedBody'])).not.toContain('order');
    const id = String(row!['id']);
    // No reader yet: it waits, and the wait is no try.
    expect(await core.run(id)).toEqual({ state: 'pending' });
    expect(await core.run(id)).toEqual({ state: 'pending' });
    expect((await rows())[0]).toMatchObject({ state: 'pending', attempts: 0, reason: 'no-reader' });
    let given: Buffer | null = null;
    channel.joinReader(async (event) => {
      given = event.raw;
      return { outcome: 'processed' };
    });
    expect(await core.run(id)).toEqual({ state: 'processed' });
    expect((given as Buffer | null)?.equals(raw)).toBe(true);
  });

  only('finds and erases a person\'s mail by their address however it is spelt, with its files, and leaves nameless mail', async () => {
    await core.accept({ channel: 'mail', account: 'acct1', source: 'imap', events: [mailCandidate({ providerId: 'a', raw: mail('Marta <Marta@Lumen.example>'), occurredAt: null }), mailCandidate({ providerId: 'b', raw: mail('marta@lumen.example'), occurredAt: null }), mailCandidate({ providerId: 'c', raw: mail(null), occurredAt: null })] });
    // The files those mails brought are asked for by the mails, before they are emptied.
    const filesOf: string[] = [];
    const erasure = createMailErasure(core, { eraseEvents: async (ids) => (filesOf.push(...ids), 0) });
    expect(await erasure.count('MARTA@lumen.example')).toBe(2);
    expect(await erasure.erase(' marta@LUMEN.example ')).toBe(2);
    const marta = (await rows()).filter((one) => one['state'] === 'erased').map((one) => String(one['id']));
    expect([...filesOf].sort()).toEqual([...marta].sort());
    expect(await erasure.count('marta@lumen.example')).toBe(0);
    const after = await rows();
    expect(after.filter((one) => one['state'] === 'erased')).toHaveLength(2);
    expect(after.find((one) => one['state'] !== 'erased')?.['sealedBody']).not.toBeNull();
  });

  only('a failed mail naming no sender keeps its body a week; one naming its sender keeps it three months', async () => {
    const failing = { ...channel, handle: async () => Promise.reject(new InboundFailedError('cannot-read')) };
    core = createInboundCore({ meta: handle.meta, secret: SECRET, channels: [failing], now: () => clock, enqueue: async () => undefined });
    await core.accept({ channel: 'mail', account: 'acct1', source: 'imap', events: [mailCandidate({ providerId: 'named', raw: mail('marta@lumen.example'), occurredAt: null }), mailCandidate({ providerId: 'nameless', raw: mail(null), occurredAt: null })] });
    for (const row of await rows()) expect((await toTheEnd(core, String(row['id']))).state).toBe('failed');
    const list = (await core.failed.list({ channel: 'mail', limit: 10 })).events;
    expect(list.map((one) => one.masked).sort()).toEqual(['m•••@l•••.example', null].sort());
    clock += MAIL_UNATTRIBUTED_BODY_MS + DAY;
    expect((await core.sweep()).bodiesWiped).toBe(1);
    expect((await rows()).find((one) => one['subjectHash'] === null)?.['sealedBody']).toBeNull();
    clock = T0 + INBOUND_FAILED_BODY_MS + DAY;
    expect((await core.sweep()).bodiesWiped).toBe(1);
  });
});

describe('the request log', () => {
  it('hides a mail door\'s token, and everything after an unknown source', () => {
    expect(scrubPathForLog('/api/v1/inbound/mail/resend/tok3n-value')).toBe(`/api/v1/inbound/mail/resend/${REDACTED}`);
    expect(scrubPathForLog('/api/v1/inbound/mail/tok3n-value')).toBe(`/api/v1/inbound/mail/${REDACTED}`);
    expect(scrubPathForLog('/api/v1/inbound/%6Dail/resend/tok3n-value')).toBe(`/api/v1/inbound/%6Dail/resend/${REDACTED}`);
  });
});

const id = { ref: 'id', type: 'int', role: 'pk' };
const en = (value: string) => ({ 'en-US': value });

/** The smallest app the whole server installs: one people table. */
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
    requiredSchema: { prefixed: true, tables: [{ ref: 'customers', keyField: 'name', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'email', type: 'text', maxLength: 254, nullable: true, rules: { personal: true } }] }] },
    people: [{ table: 'customers', kind: 'people', email: 'email', name: 'name' }],
    pages: [{ ref: 'desk-customers', template: 'page-crud', title: { key: 't.customers', fallback: 'Customers' }, nav: { group: 'desk', icon: 'list', order: 1 }, bindings: { rows: 'customers' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

const dataOf = <T>(res: Reply): T => (res.json() as { data: T }).data;
const MARTA = 'marta.kovac@lumen.example';

describe('the whole server, with mail coming in', () => {
  let s: WholeServer;
  let core: InboundCore;

  beforeAll(async () => {
    s = await wholeServer('sqlite', app(), { people: { pia: [], clerk: [] } });
    const officer = await rolesRepo(s.meta).create({ slug: 'privacy-officer', name: 'Privacy officer' });
    await permissionsRepo(s.meta).grant(officer.id, 'system', 'privacy.manage', { allowed: true });
    await rolesRepo(s.meta).assignToUser(s.ids['pia']!, officer.id);
    // A core of the test's own over the same store and keys, with a mail channel whose reader always fails.
    const failing = { ...createMailInboundChannel({ reach }), handle: async () => Promise.reject(new InboundFailedError('cannot-read')) };
    core = createInboundCore({ meta: s.meta, secret: TEST_SECRET, channels: [failing], enqueue: async () => undefined });
  }, 240_000);
  afterAll(async () => {
    await s?.close();
  });

  it('has the mail channel, its door and its own schedule', async () => {
    expect(s.scheduler.names()).toEqual(expect.arrayContaining(['inbound-sweep', inboundCatchUpSchedule(MAIL_INBOUND_CHANNEL)]));
    // The door is there and knows no source yet: its own refusal, not the router's.
    const res = await s.app.inject({ method: 'POST', url: '/api/v1/inbound/mail/resend/anything', payload: 'x', headers: { 'content-type': 'text/plain' } });
    expect([404, 503]).toContain(res.statusCode);
    expect(res.json()).toEqual({ received: false });
  });

  it('shows no received-mail row on the keeping page before any mail', async () => {
    const res = await s.get('owner', '/api/v1/privacy/keeping');
    expect(res.statusCode, res.body).toBe(200);
    expect(dataOf<{ rows: { key: string }[] }>(res).rows.map((one) => one.key)).not.toContain('received-mail');
  });

  it('lists a mail that could not be read, masked, to whoever manages settings, and to nobody else', async () => {
    await core.accept({ channel: 'mail', account: 'acct1', source: 'imap', events: [mailCandidate({ providerId: 'one', raw: mail(`Marta <${MARTA}>`), occurredAt: null }), mailCandidate({ providerId: 'two', raw: mail(null), occurredAt: null })] });
    for (const row of await s.meta.db.selectFrom('adminium_inbound_events').select('id').execute()) await toTheEnd(core, row.id);
    const res = await s.get('owner', '/api/v1/mail/inbound/failed');
    expect(res.statusCode, res.body).toBe(200);
    const page = res.json() as { data: { id: string; source: string; masked: string | null; retryable: boolean }[]; summary: { failed: number } };
    expect(page.summary.failed).toBe(2);
    expect(page.data.map((one) => one.masked).sort()).toEqual(['m•••@l•••.example', null].sort());
    expect(res.body).not.toContain(MARTA);
    expect(res.body).not.toContain('order never came');
    expect((await s.get('clerk', '/api/v1/mail/inbound/failed')).statusCode).toBe(403);
    // Retry puts it back to waiting (the server's own channel has no reader yet); dismiss closes the other.
    const [first, second] = page.data;
    expect(dataOf<{ retried: boolean }>(await s.send('owner', 'POST', `/api/v1/mail/inbound/failed/${first!.id}/retry`))).toEqual({ retried: true });
    expect((await s.send('owner', 'POST', `/api/v1/mail/inbound/failed/${second!.id}/dismiss`)).statusCode).toBe(204);
    expect((await s.send('owner', 'POST', `/api/v1/mail/inbound/failed/${second!.id}/dismiss`)).statusCode).toBe(404);
    expect(dataOf<{ retried: number }>(await s.send('owner', 'POST', '/api/v1/mail/inbound/failed/retry-all'))).toMatchObject({ retried: 0 });
    const audit = await s.meta.db.selectFrom('adminium_audit_log').select('action').where('action', 'like', 'mail.inbound.%').execute();
    expect(audit.map((one) => one.action).sort()).toEqual(['mail.inbound.dismissed', 'mail.inbound.failed.read', 'mail.inbound.retried', 'mail.inbound.retried-all']);
  });

  it('shows the received-mail row once mail is stored', async () => {
    const rows = dataOf<{ rows: { key: string; fixed: boolean; keptFor: unknown }[] }>(await s.get('owner', '/api/v1/privacy/keeping')).rows;
    expect(rows.find((one) => one.key === 'received-mail')).toEqual({ key: 'received-mail', fixed: true, keptFor: 'until-read', options: [] });
  });

  it('counts the mail a person sent in when they are to be erased, and erases it', async () => {
    const preview = dataOf<{ goes: { kind: string; count: number }[] }>(await s.send('pia', 'POST', '/api/v1/privacy/erase/preview', { address: MARTA.toUpperCase() }));
    expect(preview.goes).toEqual(expect.arrayContaining([{ kind: 'received-mail', count: 1 }]));
    const res = await s.send('pia', 'POST', '/api/v1/privacy/erase', { address: MARTA, confirm: MARTA });
    expect(res.statusCode, res.body).toBe(200);
    expect(dataOf<{ counts: Record<string, number> }>(res).counts['received-mail']).toBe(1);
    const theirs = await s.meta.db.selectFrom('adminium_inbound_events').select(['state', 'sealedBody', 'subjectHash']).where('providerId', 'is not', null).execute();
    expect(theirs.filter((one) => one.state === 'erased')).toEqual([{ state: 'erased', sealedBody: null, subjectHash: null }]);
    const again = dataOf<{ goes: { kind: string }[] }>(await s.send('pia', 'POST', '/api/v1/privacy/erase/preview', { address: MARTA }));
    expect(again.goes.map((one) => one.kind)).not.toContain('received-mail');
  });
});

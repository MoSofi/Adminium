// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Whose sender checks a mailbox's mail is judged by.
 *
 *   1. Microsoft 365 (`microsoft-365`), against mail in the shape Microsoft
 *      documents for received mail: results with no server ID, believed only
 *      on mail Exchange stamped `X-MS-Exchange-Organization-AuthAs: Anonymous`.
 *   2. Gmail (`mx.google.com`): its results above the mail's own; a copy a
 *      sender wrote, below them, makes nothing pass.
 *   3. What a test mail shows of the server that received it (`senderCheckOf`).
 *   4. On every engine: an IMAP mailbox learns its server's name from the plain
 *      test mail, and its mail is judged by it, end to end through the reader;
 *      another host forgets it; the Graph and Gmail sources give their rules.
 */
import { sql } from 'kysely';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { encryptSecret } from '../src/config/secrets.js';
import { emailSecretKey } from '../src/email/config.js';
import {
  createMailInboundChannel,
  createMailReader,
  headerLines,
  mailHeadOf,
  MICROSOFT_AUTH_AS,
  parseHere,
  parseIdlessAuthResults,
  senderCheckOf,
  senderTrust,
  MAIL_WORKER_LIMITS,
  type MailTrustRule,
} from '../src/email/inbound/index.js';
import { createMailboxPoller, createMailboxService, createMailboxStore, GMAIL_AUTHSERV_ID, type MailboxStore } from '../src/email/mailbox/index.js';
import type { MailboxTestDeps } from '../src/email/mailbox/test-mail.js';
import type { OutboundEmail } from '../src/email/types.js';
import { settingsRepo } from '@adminium/meta';
import { ImapFake, plainNet } from './helpers/imap-fake.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const T0 = 1_800_000_000_000;
const MINUTE = 60_000;
const MICROSOFT: MailTrustRule = { kind: 'microsoft-365' };
const GMAIL: MailTrustRule = { kind: 'authentication-results', authservIds: [GMAIL_AUTHSERV_ID] };

const crlf = (lines: readonly string[]): string => `${lines.join('\r\n')}\r\n`;

/** Reads one mail's headers as the reader does, and its verdict under `rule`. */
function verdictOf(raw: string, rule: MailTrustRule) {
  const headers = headerLines(mailHeadOf(Buffer.from(raw, 'utf8')));
  return senderTrust({ headers, from: 'marta@lumen.example', parsedFrom: [{ address: 'marta@lumen.example' }], rule });
}

/** Microsoft's results for mail from lumen.example, as Microsoft documents them: no server ID, `;` without a space. */
const MICROSOFT_PASS =
  'Authentication-Results: spf=pass (sender IP is 192.0.2.25) smtp.mailfrom=lumen.example; dkim=pass (signature was verified) header.d=lumen.example;dmarc=pass action=none header.from=lumen.example;compauth=pass reason=100';

/**
 * A mail as a Microsoft 365 mailbox keeps it (Graph's `$value`): Exchange's own
 * lines on top, its stamps, then the sender's own block.
 */
function microsoftMail(input: { results?: readonly string[]; stamps?: readonly string[]; senders?: readonly string[] } = {}): string {
  return crlf([
    'Received: from AM0PR02MB5555.eurprd02.prod.outlook.com (2603:10a6:208:1b::21) by DB9PR02MB7777.eurprd02.prod.outlook.com with HTTPS; Tue, 15 Dec 2026 09:14:06 +0000',
    'Received: from mail.lumen.example (192.0.2.25) by AM4PEPF00027A5F.mail.protection.outlook.com (10.167.16.69) with Microsoft SMTP Server (version=TLS1_3) id 15.20.8000.0 via Frontend Transport; Tue, 15 Dec 2026 09:14:05 +0000',
    ...(input.results ?? [MICROSOFT_PASS]),
    'Received-SPF: Pass (protection.outlook.com: domain of lumen.example designates 192.0.2.25 as permitted sender) receiver=protection.outlook.com; client-ip=192.0.2.25; helo=mail.lumen.example; pr=C',
    'X-MS-Exchange-Organization-ExpirationStartTime: 15 Dec 2026 09:14:05.8000 (UTC)',
    'X-MS-Exchange-Organization-Network-Message-Id: 0b1c2d3e-4f50-6172-8394-a5b6c7d8e9f0',
    'X-MS-Exchange-Organization-AuthSource: AM4PEPF00027A5F.eurprd04.prod.outlook.com',
    ...(input.stamps ?? [`X-MS-Exchange-Organization-AuthAs: Anonymous`]),
    'X-MS-Exchange-Organization-SCL: 1',
    ...(input.senders ?? []),
    'From: Marta <marta@lumen.example>',
    'To: help@hearth.example',
    'Subject: My kettle arrived cracked',
    'Message-ID: <a1@lumen.example>',
    'Date: Tue, 15 Dec 2026 10:14:03 +0100',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    '',
    'The box was crushed.',
  ]);
}

/** A mail as a Gmail mailbox keeps it (`format=raw`). */
function gmailMail(input: { results?: readonly string[]; senders?: readonly string[] } = {}): string {
  return crlf([
    'Delivered-To: help@hearth.example',
    'Received: by 2002:a05:7300:5b0e:b0:12f:3c1:9a2 with SMTP id k14csp223190dyb; Tue, 15 Dec 2026 01:14:05 -0800 (PST)',
    'ARC-Seal: i=1; a=rsa-sha256; t=1797325645; cv=none; d=google.com; s=arc-20240605; b=AbCd',
    'ARC-Authentication-Results: i=1; mx.google.com; dkim=pass header.i=@lumen.example header.s=s1; dmarc=pass (p=QUARANTINE sp=QUARANTINE dis=NONE) header.from=lumen.example',
    'Return-Path: <marta@lumen.example>',
    'Received: from mail.lumen.example (mail.lumen.example. [192.0.2.25]) by mx.google.com with ESMTPS id a1si; Tue, 15 Dec 2026 01:14:05 -0800 (PST)',
    'Received-SPF: pass (google.com: domain of marta@lumen.example designates 192.0.2.25 as permitted sender) client-ip=192.0.2.25;',
    ...(input.results ?? [
      'Authentication-Results: mx.google.com;',
      '       dkim=pass header.i=@lumen.example header.s=s1 header.b=AbCdEf12;',
      '       spf=pass (google.com: domain of marta@lumen.example designates 192.0.2.25 as permitted sender) smtp.mailfrom=marta@lumen.example;',
      '       dmarc=pass (p=QUARANTINE sp=QUARANTINE dis=NONE) header.from=lumen.example',
    ]),
    ...(input.senders ?? []),
    'From: Marta <marta@lumen.example>',
    'To: help@hearth.example',
    'Subject: My kettle arrived cracked',
    'Message-ID: <a1@lumen.example>',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    '',
    'The box was crushed.',
  ]);
}

describe('Microsoft 365', () => {
  it('reads its results, which name no server', () => {
    expect(parseIdlessAuthResults(MICROSOFT_PASS.slice('Authentication-Results: '.length))?.map((one) => [one.method, one.result, one.props['header.from'] ?? null])).toEqual([
      ['spf', 'pass', null],
      ['dkim', 'pass', null],
      ['dmarc', 'pass', 'lumen.example'],
      ['compauth', 'pass', null],
    ]);
    // A header that names its server is not Microsoft's.
    expect(parseIdlessAuthResults('mx.google.com; dmarc=pass header.from=lumen.example')).toBeNull();
  });

  it('a DMARC pass for the From, on mail Exchange stamped as from outside, passes; a fail fails', () => {
    expect(verdictOf(microsoftMail(), MICROSOFT)).toEqual({ trust: 'pass', why: 'dmarc-pass' });
    const failing = 'Authentication-Results: spf=fail (sender IP is 198.51.100.66) smtp.mailfrom=lumen.example; dkim=none (message not signed) header.d=none;dmarc=fail action=oreject header.from=lumen.example;compauth=fail reason=000';
    expect(verdictOf(microsoftMail({ results: [failing] }), MICROSOFT)).toEqual({ trust: 'fail', why: 'dmarc-fail' });
    // Microsoft's guess for a domain with no DMARC record is not a pass.
    const guess = 'Authentication-Results: spf=pass (sender IP is 192.0.2.25) smtp.mailfrom=lumen.example; dkim=none (message not signed) header.d=none;dmarc=bestguesspass action=none header.from=lumen.example;compauth=pass reason=109';
    expect(verdictOf(microsoftMail({ results: [guess] }), MICROSOFT)).toEqual({ trust: 'unknown', why: 'dmarc-other' });
    // A pass for another domain than the From.
    expect(verdictOf(microsoftMail({ results: [MICROSOFT_PASS.replace('header.from=lumen.example', 'header.from=other.example')] }), MICROSOFT)).toEqual({ trust: 'fail', why: 'dmarc-unaligned' });
  });

  it('a sender’s copy of the results, below Exchange’s, makes nothing pass', () => {
    const forged = 'Authentication-Results: spf=pass smtp.mailfrom=lumen.example; dkim=pass header.d=lumen.example;dmarc=pass action=none header.from=lumen.example';
    const failing = 'Authentication-Results: spf=fail (sender IP is 198.51.100.66) smtp.mailfrom=lumen.example; dmarc=fail action=oreject header.from=lumen.example';
    expect(verdictOf(microsoftMail({ results: [failing], senders: [forged] }), MICROSOFT)).toEqual({ trust: 'unknown', why: 'results-repeated' });
    // A copy that names a server, above (no Exchange results at all): not Microsoft's.
    expect(verdictOf(microsoftMail({ results: ['Authentication-Results: mx.lumen.example; dmarc=pass header.from=lumen.example'] }), MICROSOFT)).toEqual({ trust: 'unknown', why: 'untrusted-server' });
    expect(verdictOf(microsoftMail({ results: [] }), MICROSOFT)).toEqual({ trust: 'unknown', why: 'no-results' });
  });

  it('only on mail stamped once, as from outside: inside the organisation, or unstamped, is unknown', () => {
    expect(MICROSOFT_AUTH_AS).toBe('x-ms-exchange-organization-authas');
    expect(verdictOf(microsoftMail({ stamps: ['X-MS-Exchange-Organization-AuthAs: Internal'] }), MICROSOFT)).toEqual({ trust: 'unknown', why: 'exchange-internal' });
    expect(verdictOf(microsoftMail({ stamps: ['X-MS-Exchange-Organization-AuthAs: Partner'] }), MICROSOFT)).toEqual({ trust: 'unknown', why: 'exchange-internal' });
    expect(verdictOf(microsoftMail({ stamps: [] }), MICROSOFT)).toEqual({ trust: 'unknown', why: 'exchange-unstamped' });
    expect(verdictOf(microsoftMail({ stamps: ['X-MS-Exchange-Organization-AuthAs: Anonymous', 'X-MS-Exchange-Organization-AuthAs: Anonymous'] }), MICROSOFT)).toEqual({ trust: 'unknown', why: 'exchange-unstamped' });
    // The From checks come first, as for every rule.
    const headers = headerLines(mailHeadOf(Buffer.from(microsoftMail())));
    expect(senderTrust({ headers, from: 'marta@lumen.example', parsedFrom: [{ address: 'boss@lumen.example' }], rule: MICROSOFT })).toEqual({ trust: 'fail', why: 'from-disagrees' });
  });
});

describe('Gmail', () => {
  it('its results pass; a spoofed sender fails; the ARC copy is not read as results', () => {
    expect(verdictOf(gmailMail(), GMAIL)).toEqual({ trust: 'pass', why: 'dmarc-pass' });
    const spoofed = 'Authentication-Results: mx.google.com; spf=fail (google.com: domain of marta@lumen.example does not designate 198.51.100.66 as permitted sender) smtp.mailfrom=marta@lumen.example; dmarc=fail (p=REJECT sp=REJECT dis=REJECT) header.from=lumen.example';
    expect(verdictOf(gmailMail({ results: [spoofed] }), GMAIL)).toEqual({ trust: 'fail', why: 'dmarc-fail' });
    expect(verdictOf(gmailMail({ results: [] }), GMAIL)).toEqual({ trust: 'unknown', why: 'no-results' });
  });

  it('a sender’s copy under Gmail’s name, below Gmail’s own, makes nothing pass', () => {
    const spoofed = 'Authentication-Results: mx.google.com; spf=softfail smtp.mailfrom=marta@lumen.example; dmarc=none header.from=lumen.example';
    const forged = 'Authentication-Results: mx.google.com; dkim=pass; spf=pass; dmarc=pass header.from=lumen.example';
    expect(verdictOf(gmailMail({ results: [spoofed], senders: [forged] }), GMAIL)).toEqual({ trust: 'unknown', why: 'results-repeated' });
    // Another server's results on top, under a name this source does not trust.
    expect(verdictOf(gmailMail({ results: ['Authentication-Results: mx.lumen.example; dmarc=pass header.from=lumen.example'] }), GMAIL)).toEqual({ trust: 'unknown', why: 'untrusted-server' });
  });
});

describe('what a test mail shows of the server that received it', () => {
  const lines = (raw: string) => headerLines(mailHeadOf(Buffer.from(raw)));
  const test = (results: readonly string[]) => crlf([...results, 'From: Desk <no-reply@hearth.example>', 'To: help@hearth.example', 'X-Adminium-Mailbox-Test: abc.plain', '', 'test']);

  it('the name of its one topmost results with a DMARC verdict', () => {
    expect(senderCheckOf(lines(test(['Authentication-Results: MX.Mailbox.Example 1; spf=pass smtp.mailfrom=hearth.example; dmarc=fail header.from=hearth.example'])))).toEqual({ state: 'found', server: 'mx.mailbox.example' });
    expect(senderCheckOf(lines(gmailMail()))).toEqual({ state: 'found', server: 'mx.google.com' });
  });

  it('none, no DMARC verdict, or unclear: then nothing is believed', () => {
    expect(senderCheckOf(lines(test([])))).toEqual({ state: 'none', server: null });
    expect(senderCheckOf(lines(test(['Authentication-Results: mx.mailbox.example; spf=pass smtp.mailfrom=hearth.example'])))).toEqual({ state: 'no-dmarc', server: null });
    expect(senderCheckOf(lines(test(['Authentication-Results: mx.mailbox.example; none'])))).toEqual({ state: 'no-dmarc', server: null });
    // Microsoft's, with no name: over IMAP it cannot be told from a copy.
    expect(senderCheckOf(lines(microsoftMail()))).toEqual({ state: 'unclear', server: null });
    // Two under one name: the server does not stand apart from what came with the mail.
    expect(senderCheckOf(lines(test(['Authentication-Results: mx.mailbox.example; dmarc=pass header.from=hearth.example', 'Authentication-Results: mx.mailbox.example; dmarc=pass header.from=hearth.example'])))).toEqual({ state: 'unclear', server: null });
    expect(senderCheckOf(lines(test(['Authentication-Results: "mx.mailbox.example"; dmarc=pass header.from=hearth.example'])))).toEqual({ state: 'unclear', server: null });
  });
});

describe.each(META_ENGINES)('a mailbox’s sender checks — $name', (engine) => {
  const only = engine.available ? it : it.skip;
  const SECRET = 'a-sender-check-secret-of-some-length';
  const ADDRESS = 'help@hearth.example';
  const PASSWORD = 'app-password';
  let handle: MetaHandle;
  let fake: ImapFake;
  let clock: number;
  let store: MailboxStore;
  let sent: OutboundEmail[];
  /** What the receiving server writes on top of every mail it delivers. */
  let stamp: string[];
  let service: ReturnType<typeof createMailboxService>;
  let poller: ReturnType<typeof createMailboxPoller>;
  let channel: ReturnType<typeof createMailInboundChannel>;

  beforeAll(async () => {
    if (!engine.available) return;
    handle = await engine.make();
    await settingsRepo(handle.meta).set(
      'email.smtp',
      { host: '127.0.0.1', port: 9, user: 'postmaster', passEncrypted: encryptSecret('not-a-real-password', emailSecretKey(SECRET)), from: 'Desk <no-reply@hearth.example>', secure: false },
      { updatedBy: null },
    );
  }, 120_000);
  afterAll(async () => {
    if (engine.available) await handle.destroy();
  });
  beforeEach(async () => {
    if (!engine.available) return;
    await sql`delete from adminium_mailboxes`.execute(handle.meta.db);
    clock = T0;
    sent = [];
    stamp = ['Authentication-Results: mx.mailbox.example; spf=pass smtp.mailfrom=hearth.example; dkim=none; dmarc=none header.from=hearth.example'];
    fake = await new ImapFake({ user: ADDRESS, pass: PASSWORD }).start();
    const now = () => clock;
    store = createMailboxStore(handle.meta);
    const transport: NonNullable<MailboxTestDeps['transport']> = () => ({
      send: async (message: OutboundEmail) => {
        sent.push(message);
        const headers = Object.entries(message.headers ?? {}).map(([name, value]) => `${name}: ${value}`);
        fake.add(crlf([...stamp, 'From: Desk <no-reply@hearth.example>', `To: ${message.to}`, `Subject: ${message.subject}`, ...headers, '', message.text ?? '']), clock);
      },
    });
    const seams = { hostCheck: async () => '127.0.0.1', net: plainNet(fake), now };
    poller = createMailboxPoller({ meta: handle.meta, store, secret: SECRET, allowed: () => true, alert: async () => undefined, ...seams });
    service = createMailboxService({
      meta: handle.meta,
      store,
      secret: SECRET,
      policy: () => ({ allowed: true, reason: null }),
      networkFeatures: true,
      readers: async () => [{ key: 'desk', name: 'Desk' }],
      sending: async () => true,
      transport,
      ...seams,
    });
    channel = createMailInboundChannel({ reach: async () => ({ open: false, origin: null }) });
    channel.addSource(poller.source());
    for (const source of poller.apiSources()) channel.addSource(source);
  });
  afterEach(async () => {
    if (engine.available) await fake.stop();
  });

  const row = async (id: string) => (await store.get(id))!;
  const poll = async (id: string) => poller.pollOne((await store.get(id))!, async () => ({ stored: 0, repeated: 0 }) as never);

  /** One mail read end to end, its rule from the channel, as the reader reads it. */
  async function readAs(source: string, account: string, raw: string) {
    const bytes = Buffer.from(raw, 'utf8');
    const answer = await parseHere(new Uint8Array(bytes).buffer, MAIL_WORKER_LIMITS, false);
    if (!answer.ok) throw new Error(answer.reason);
    const reader = createMailReader({ trustRule: (name, key) => channel.trustRule(name, key), scrubScope: async () => ({ hosts: [], addresses: [ADDRESS] }), parse: async () => answer });
    return (await reader.reading({ raw: bytes, source, account, occurredAt: T0, storedAt: T0 })).trust;
  }

  const customer = (results: readonly string[]) =>
    crlf([...results, 'From: Marta <marta@lumen.example>', `To: ${ADDRESS}`, 'Subject: My kettle', 'Message-ID: <k1@lumen.example>', 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', '', 'Cracked.']);
  const PASS = 'Authentication-Results: mx.mailbox.example; dkim=pass header.d=lumen.example; spf=pass smtp.mailfrom=lumen.example; dmarc=pass (policy=none) header.from=lumen.example';

  async function connected(host = 'imap.hearth.example'): Promise<string> {
    const result = await service.connect({ address: ADDRESS, host, port: 993, password: PASSWORD }, null);
    expect(result.failure).toBeNull();
    await service.setReader(result.mailbox!.id, result.mailbox!.revision, 'desk');
    return result.mailbox!.id;
  }

  only('learns its server’s name from the plain test mail, and judges its mail by it', async () => {
    const id = await connected();
    const account = (await row(id)).accountKey;
    // Before any test, nothing is believed, even a header that would pass.
    expect((await service.get(id)).senderCheck).toBeNull();
    expect(await channel.trustRule('imap', account)).toEqual({ kind: 'none' });
    expect(await readAs('imap', account, customer([PASS]))).toEqual({ trust: 'unknown', why: 'no-rule' });

    await service.sendTest(id, null);
    clock += MINUTE;
    await poll(id);
    expect((await service.get(id)).senderCheck).toEqual({ state: 'found', server: 'mx.mailbox.example', at: clock });
    expect(await channel.trustRule('imap', account)).toEqual({ kind: 'authentication-results', authservIds: ['mx.mailbox.example'] });
    expect(await readAs('imap', account, customer([PASS]))).toEqual({ trust: 'pass', why: 'dmarc-pass' });
    // A sender's copy below the server's own: nothing passes.
    const theirs = 'Authentication-Results: mx.mailbox.example; spf=fail smtp.mailfrom=lumen.example; dmarc=none header.from=lumen.example';
    expect(await readAs('imap', account, customer([theirs, PASS]))).toEqual({ trust: 'unknown', why: 'results-repeated' });
    // Another server's name on top is not this one's.
    expect(await readAs('imap', account, customer([PASS.replace('mx.mailbox.example', 'mx.elsewhere.example')]))).toEqual({ trust: 'unknown', why: 'untrusted-server' });
    // The test mail was never stored, nor its secret kept.
    expect(JSON.stringify(await row(id))).not.toContain(sent[0]!.headers!['X-Adminium-Mailbox-Test']!.split('.')[0]!);
  });

  only('a test that shows no checks leaves nothing believed; a later one that shows them is taken', async () => {
    const id = await connected();
    const account = (await row(id)).accountKey;
    stamp = [];
    await service.sendTest(id, null);
    clock += MINUTE;
    await poll(id);
    expect((await service.get(id)).senderCheck).toEqual({ state: 'none', server: null, at: clock });
    expect(await channel.trustRule('imap', account)).toEqual({ kind: 'none' });

    stamp = ['Authentication-Results: mx.mailbox.example; spf=pass smtp.mailfrom=hearth.example'];
    await service.sendTest(id, null);
    clock += MINUTE;
    await poll(id);
    expect((await service.get(id)).senderCheck).toMatchObject({ state: 'no-dmarc', server: null });

    stamp = ['Authentication-Results: mx2.mailbox.example; spf=pass smtp.mailfrom=hearth.example; dmarc=pass header.from=hearth.example'];
    await service.sendTest(id, null);
    clock += MINUTE;
    await poll(id);
    expect((await service.get(id)).senderCheck).toMatchObject({ state: 'found', server: 'mx2.mailbox.example' });
    expect(await channel.trustRule('imap', account)).toEqual({ kind: 'authentication-results', authservIds: ['mx2.mailbox.example'] });
  });

  only('another host forgets the name; the same host with a new password keeps it', async () => {
    const id = await connected();
    await service.sendTest(id, null);
    clock += MINUTE;
    await poll(id);
    expect((await row(id)).senderCheck).toMatchObject({ state: 'found' });
    await service.change(id, (await row(id)).revision, { host: 'imap.hearth.example', port: 993, password: PASSWORD });
    expect((await row(id)).senderCheck).toMatchObject({ state: 'found', server: 'mx.mailbox.example' });
    await service.change(id, (await row(id)).revision, { host: 'imap2.hearth.example', port: 993 });
    expect((await row(id)).senderCheck).toBeNull();
    expect(await channel.trustRule('imap', (await row(id)).accountKey)).toEqual({ kind: 'none' });
  });

  only('Microsoft and Google mailboxes are judged by the provider’s own checks; a gone mailbox by none', async () => {
    const at = clock;
    const base = { host: '', port: 443, sealedSecret: 'sealed', uidValidity: null, lastUid: null, uidNext: null };
    const microsoft = await store.create({ ...base, kind: 'microsoft', address: 'help@hearth.example', username: 'help@hearth.example', subject: 'ms-1', cursor: null }, null, at);
    const google = await store.create({ ...base, kind: 'google', address: 'desk@hearth.example', username: 'desk@hearth.example', subject: 'g-1', cursor: null }, null, at);
    expect(await channel.trustRule('graph', microsoft.accountKey)).toEqual(MICROSOFT);
    expect(await channel.trustRule('gmail', google.accountKey)).toEqual(GMAIL);
    // A source asked about another kind's account, or one gone: nothing believed.
    expect(await channel.trustRule('gmail', microsoft.accountKey)).toEqual({ kind: 'none' });
    expect(await channel.trustRule('imap', google.accountKey)).toEqual({ kind: 'none' });
    expect(await channel.trustRule('graph', 'mbx_gone')).toEqual({ kind: 'none' });
    expect(await readAs('graph', microsoft.accountKey, microsoftMail())).toEqual({ trust: 'pass', why: 'dmarc-pass' });
    expect(await readAs('gmail', google.accountKey, gmailMail())).toEqual({ trust: 'pass', why: 'dmarc-pass' });
    expect((await service.get(microsoft.id)).senderCheck).toEqual({ state: 'provider', server: null, at: null });
    expect((await service.get(google.id)).senderCheck).toEqual({ state: 'provider', server: 'mx.google.com', at: null });
  });
});

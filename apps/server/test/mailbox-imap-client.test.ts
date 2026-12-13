// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The IMAP reader against a local fake.
 *
 *   1. The wire: responses with literals, values, status lines, a server's words.
 *   2. A session: sign-in (quoted and literal), the inbox opened read-only,
 *      searches, fetches; nothing that changes a mailbox is ever sent.
 *   3. Each failure says its step and code, and never the command sent.
 *   4. Real TLS, from the first byte and after STARTTLS, with a certificate a
 *      test made: a certificate nobody trusts, or for another name, is refused.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { connect as netConnect, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TLSSocket } from 'node:tls';

import { afterEach, describe, expect, it } from 'vitest';

import { createImapNet, ImapFailure, ImapSession, uidSet, type ImapNet } from '../src/email/mailbox/imap-client.js';
import { fetchItems, ImapResponseReader, ImapWireError, internalDateMs, parseValues, searchDay, serverWords, statusOf } from '../src/email/mailbox/imap-wire.js';
import { ImapFake } from './helpers/imap-fake.js';

/** A net that dials the fake in the clear and pretends to wrap: the wire is under test, not TLS. */
export function plainNet(fake: { port: number }): ImapNet {
  return {
    open: () =>
      new Promise((resolve, reject) => {
        const socket: Socket = netConnect({ host: '127.0.0.1', port: fake.port }, () => resolve(socket));
        socket.once('error', reject);
      }),
    upgrade: async (socket) => socket as unknown as TLSSocket,
  };
}

const fakes: ImapFake[] = [];
afterEach(async () => {
  for (const fake of fakes.splice(0)) await fake.stop();
});

async function fakeWith(options: ConstructorParameters<typeof ImapFake>[0] = {}): Promise<ImapFake> {
  const fake = await new ImapFake(options).start();
  fakes.push(fake);
  return fake;
}

const base = { host: 'imap.desk.example', address: null, username: 'help@desk.example', password: 'app-password' } as const;

async function failureOf(run: Promise<unknown>): Promise<ImapFailure> {
  try {
    await run;
  } catch (error) {
    if (error instanceof ImapFailure) return error;
    throw error;
  }
  throw new Error('It did not fail.');
}

describe('the wire', () => {
  it('reads a response whose literal holds CRLF and bytes past ASCII', () => {
    const reader = new ImapResponseReader(1024);
    const body = Buffer.concat([Buffer.from('a\r\nb '), Buffer.from([0xfc, 0x00])]);
    const out = reader.push(Buffer.concat([Buffer.from(`* 1 FETCH (UID 7 BODY[] {${body.length}}\r\n`), body.subarray(0, 3)]));
    expect(out).toEqual([]);
    const done = reader.push(Buffer.concat([body.subarray(3), Buffer.from(' RFC822.SIZE 6)\r\n* 2 EXISTS\r\n')]));
    expect(done).toHaveLength(2);
    const items = fetchItems(done[0]!);
    expect(items.get('UID')).toBe('7');
    expect(Buffer.compare(items.get('BODY[]') as Buffer, body)).toBe(0);
    expect(items.get('RFC822.SIZE')).toBe('6');
    expect(statusOf(done[1]!)).toMatchObject({ tag: '*', word: 'EXISTS', number: 2 });
  });

  it('refuses a literal larger than it takes, and a line without end', () => {
    expect(() => new ImapResponseReader(10).push(Buffer.from('* 1 FETCH (BODY[] {11}\r\n'))).toThrow(ImapWireError);
    expect(() => new ImapResponseReader(10).push(Buffer.alloc(70 * 1024, 0x41))).toThrow(ImapWireError);
  });

  it('reads bracketed atoms, quoted strings, NIL and lists', () => {
    const values = parseValues({ text: '(BODY[HEADER.FIELDS (X-A)] "a \\"b\\"" NIL (1 2))', literals: [] });
    expect(values).toEqual([['BODY[HEADER.FIELDS (X-A)]', 'a "b"', null, ['1', '2']]]);
    expect(() => parseValues({ text: '((a)', literals: [] })).toThrow(ImapWireError);
  });

  it('reads status codes, and a server’s words safely', () => {
    expect(statusOf({ text: '* OK [UIDNEXT 42] next', literals: [] })).toMatchObject({ word: 'OK', code: 'UIDNEXT 42', rest: 'next' });
    expect(statusOf({ text: 'a2 NO [AUTHENTICATIONFAILED] nope', literals: [] })).toMatchObject({ tag: 'a2', word: 'NO', code: 'AUTHENTICATIONFAILED' });
    expect(serverWords('bad\u0007 ü words')).toBe('bad  words');
    expect(serverWords('x'.repeat(300))).toHaveLength(200);
    expect(serverWords('   ')).toBeNull();
  });

  it('reads dates and folds UID sets', () => {
    expect(internalDateMs('17-Nov-2026 10:32:00 +0100')).toBe(Date.UTC(2026, 10, 17, 9, 32));
    expect(internalDateMs(' 7-Nov-2026 10:32:00 -0030')).toBe(Date.UTC(2026, 10, 7, 11, 2));
    expect(internalDateMs('yesterday')).toBeNull();
    expect(searchDay(Date.UTC(2026, 10, 7))).toBe('7-Nov-2026');
    expect(uidSet([9, 3, 4, 5, 7, 4])).toBe('3:5,7,9');
  });
});

describe('a session', () => {
  it('signs in, opens the inbox read-only, and reads without marking anything', async () => {
    const fake = await fakeWith();
    fake.add('From: a@customer.example\r\nSubject: one\r\nX-Adminium-Mailbox-Test: tok\r\n\r\nbody one', Date.UTC(2026, 10, 1));
    fake.add('From: b@customer.example\r\nSubject: two\r\n\r\nbody two', Date.UTC(2026, 10, 2));
    const steps: string[] = [];
    const session = await ImapSession.open({ ...base, port: 993, net: plainNet(fake), onStep: (step) => steps.push(step) });
    const inbox = await session.examineInbox();
    expect(inbox).toEqual({ uidValidity: '1700000001', uidNext: 3, exists: 2 });
    expect(await session.uidsFrom(2)).toEqual([2]);
    // `3:*` names the last message on the wire; the reader leaves it out.
    expect(await session.uidsFrom(3)).toEqual([]);
    expect(await session.uidsSince(Date.UTC(2026, 10, 2))).toEqual([2]);
    expect(await session.fetchMeta([1, 2])).toEqual([
      { uid: 1, size: expect.any(Number), receivedAt: Date.UTC(2026, 10, 1) },
      { uid: 2, size: expect.any(Number), receivedAt: Date.UTC(2026, 10, 2) },
    ]);
    const bodies = await session.fetchBodies([1, 2]);
    expect(bodies.get(2)?.toString()).toContain('body two');
    expect((await session.fetchHeaders([1])).get(1)?.toString()).not.toContain('body one');
    expect((await session.fetchHeaderField([1, 2], 'X-Adminium-Mailbox-Test')).get(1)?.toString()).toContain('tok');
    await session.close();
    expect(steps).toEqual(['secure', 'sign-in', 'open']);
    expect(fake.commands).toEqual(['CAPABILITY', 'LOGIN', 'EXAMINE', 'UID SEARCH', 'UID SEARCH', 'UID SEARCH', 'UID FETCH', 'UID FETCH', 'UID FETCH', 'UID FETCH', 'LOGOUT']);
    expect(fake.commands.some((verb) => ['SELECT', 'STORE', 'UID STORE', 'EXPUNGE', 'COPY', 'UID COPY', 'MOVE', 'UID MOVE', 'DELETE'].includes(verb))).toBe(false);
  });

  it('sends a password that needs it as a literal', async () => {
    const fake = await fakeWith({ pass: 'pässwörd "quoted"' });
    const session = await ImapSession.open({ ...base, password: 'pässwörd "quoted"', port: 993, net: plainNet(fake) });
    await session.close();
    const quotedFake = await fakeWith({ pass: 'a "b" \\c' });
    await (await ImapSession.open({ ...base, password: 'a "b" \\c', port: 993, net: plainNet(quotedFake) })).close();
  });

  it('finds the next UID where a server does not say it', async () => {
    const fake = await fakeWith({ noUidNext: true });
    fake.add('Subject: a\r\n\r\nx');
    fake.add('Subject: b\r\n\r\nx');
    const session = await ImapSession.open({ ...base, port: 993, net: plainNet(fake) });
    expect((await session.examineInbox()).uidNext).toBe(3);
    await session.close();
  });

  it('upgrades on 143 before it signs in, and refuses a server that cannot', async () => {
    const fake = await fakeWith();
    await (await ImapSession.open({ ...base, port: 143, net: plainNet(fake) })).close();
    expect(fake.commands.slice(0, 4)).toEqual(['CAPABILITY', 'STARTTLS', 'CAPABILITY', 'LOGIN']);
    const plain = await fakeWith({ starttls: false });
    const failure = await failureOf(ImapSession.open({ ...base, port: 143, net: plainNet(plain) }));
    expect(failure).toMatchObject({ step: 'secure', code: 'no-starttls' });
    expect(plain.commands).not.toContain('LOGIN');
  });
});

describe('each failure says its step and code', () => {
  it('a refused sign-in shows the server’s words, never the command', async () => {
    const fake = await fakeWith();
    const failure = await failureOf(ImapSession.open({ ...base, password: 'wrong-secret', port: 993, net: plainNet(fake) }));
    expect(failure).toMatchObject({ step: 'sign-in', code: 'auth' });
    expect(failure.detail).toBe('NO [AUTHENTICATIONFAILED] Invalid credentials (Failure)');
    expect(failure.detail).not.toContain('wrong-secret');
    expect(failure.message).not.toContain('wrong-secret');
  });

  it('no password sign-in, not IMAP, a server that will not talk', async () => {
    expect(await failureOf(ImapSession.open({ ...base, port: 993, net: plainNet(await fakeWith({ loginDisabled: true })) }))).toMatchObject({ step: 'sign-in', code: 'login-disabled' });
    expect(await failureOf(ImapSession.open({ ...base, port: 993, net: plainNet(await fakeWith({ greeting: '220 smtp.desk.example ESMTP' })) }))).toMatchObject({ code: 'not-imap', detail: null });
    expect(await failureOf(ImapSession.open({ ...base, port: 993, net: plainNet(await fakeWith({ greeting: '* BYE too busy' })) }))).toMatchObject({ code: 'refused' });
  });

  it('nothing listening, and a name that does not resolve', async () => {
    const fake = await fakeWith();
    const port = fake.port;
    await fake.stop();
    fakes.splice(fakes.indexOf(fake), 1);
    const net = createImapNet({ portFor: () => port });
    expect(await failureOf(ImapSession.open({ ...base, address: '127.0.0.1', port: 143, net }))).toMatchObject({ code: 'refused' });
    expect(await failureOf(ImapSession.open({ ...base, host: 'no-such-host.invalid', port: 993 }))).toMatchObject({ step: 'find', code: 'not-found' });
  });

  it('a server that stops answering times out', async () => {
    const fake = await fakeWith({ greeting: '' });
    const failure = await failureOf(ImapSession.open({ ...base, port: 993, net: plainNet(fake), commandTimeoutMs: 150 }));
    expect(failure.code).toMatch(/timeout|not-imap/);
  });
});

let openssl = true;
try {
  execFileSync('openssl', ['version'], { stdio: 'ignore' });
} catch {
  openssl = false;
}

describe.skipIf(!openssl)('real TLS', () => {
  const dir = mkdtempSync(join(tmpdir(), 'imap-tls-'));
  const make = (name: string, cn: string) => {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(dir, `${name}.key`), '-out', join(dir, `${name}.crt`), '-days', '1', '-subj', `/CN=${cn}`, '-addext', `subjectAltName=DNS:${cn}`], { stdio: 'ignore' });
    return { key: readFileSync(join(dir, `${name}.key`), 'utf8'), cert: readFileSync(join(dir, `${name}.crt`), 'utf8') };
  };
  const good = make('good', 'imap.desk.example');
  afterEach(() => undefined);

  it('reads over TLS from the first byte, dialling the checked address with the typed name', async () => {
    const fake = await fakeWith({ tls: 'implicit', cert: good });
    const session = await ImapSession.open({ ...base, address: '127.0.0.1', port: 993, net: createImapNet({ ca: good.cert, portFor: () => fake.port }) });
    expect((await session.examineInbox()).uidValidity).toBe('1700000001');
    await session.close();
  });

  it('upgrades with STARTTLS', async () => {
    const fake = await fakeWith({ tls: 'starttls', cert: good });
    const session = await ImapSession.open({ ...base, address: '127.0.0.1', port: 143, net: createImapNet({ ca: good.cert, portFor: () => fake.port }) });
    await session.examineInbox();
    await session.close();
  });

  it('refuses a certificate nobody trusts, and one for another name', async () => {
    const fake = await fakeWith({ tls: 'implicit', cert: good });
    expect(await failureOf(ImapSession.open({ ...base, address: '127.0.0.1', port: 993, net: createImapNet({ portFor: () => fake.port }) }))).toMatchObject({ step: 'secure', code: 'tls' });
    expect(await failureOf(ImapSession.open({ ...base, host: 'imap.other.example', address: '127.0.0.1', port: 993, net: createImapNet({ ca: good.cert, portFor: () => fake.port }) }))).toMatchObject({ step: 'secure', code: 'tls' });
    const starttls = await fakeWith({ tls: 'starttls', cert: good });
    expect(await failureOf(ImapSession.open({ ...base, address: '127.0.0.1', port: 143, net: createImapNet({ portFor: () => starttls.port }) }))).toMatchObject({ step: 'secure', code: 'tls' });
    expect(starttls.commands).not.toContain('LOGIN');
    rmSync(dir, { recursive: true, force: true });
  });
});

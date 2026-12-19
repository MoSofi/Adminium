// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SIGNED-IN VISITOR'S TOKEN, read on its own (`chat/identity.ts`), and a
 * website's key as pasted (`forms/websites.ts`): every refusal by its reason,
 * the one header, the clock's edges, the spent row's key, and the day's tally.
 */
import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { createIdentityTally, IDENTITY_HEADER, identityProofExpiry, identityProofId, identityProofKey, readChatIdentity, type IdentityRead } from '../src/chat/identity.js';
import { keyFingerprint, readPastedKey } from '../src/forms/websites.js';

const SITE = 'https://app.lumen.example';
const AUD = 'https://help.hearth.example/x/chat/live-chat';
const NOW = Date.parse('2026-12-19T12:00:00Z');
const S = Math.floor(NOW / 1000);
const pair = generateKeyPairSync('ed25519');
const other = generateKeyPairSync('ed25519');
const keys = new Map([[SITE, pair.publicKey]]);

function mint(over: Record<string, unknown> = {}, opts: { key?: KeyObject; header?: string } = {}): string {
  const header = opts.header ?? IDENTITY_HEADER;
  const payload = Buffer.from(JSON.stringify({ iss: SITE, aud: AUD, sub: 'acc_1', email: 'Marta@Lumen.example', name: 'Marta Kovac', jti: randomBytes(16).toString('base64url'), iat: S, exp: S + 600, ...over })).toString('base64url');
  return `${header}.${payload}.${sign(null, Buffer.from(`${header}.${payload}`), opts.key ?? pair.privateKey).toString('base64url')}`;
}
const read = (token: unknown, facts: Partial<Parameters<typeof readChatIdentity>[1]> = {}): IdentityRead => readChatIdentity(token, { keys, audience: AUD, now: NOW, site: SITE, ...facts });
const reason = (answer: IdentityRead): string | null => (answer.ok ? null : answer.reason);

describe('a signed-in visitor’s token', () => {
  it('reads a good token: the website, the account, the address as every door keeps one, the name', () => {
    const answer = read(mint());
    expect(answer).toMatchObject({ ok: true, identity: { site: SITE, account: 'acc_1', email: 'marta@lumen.example', name: 'Marta Kovac', exp: S + 600 } });
  });

  it('fixes the header byte for byte: no algorithm is ever chosen by the token', () => {
    expect(IDENTITY_HEADER).toBe('eyJhbGciOiJFZERTQSIsInR5cCI6ImFkbWluaXVtLWNoYXQtaWQrand0In0');
    const header = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
    expect(reason(read(mint({}, { header: header({ alg: 'none', typ: 'adminium-chat-id+jwt' }) })))).toBe('header');
    expect(reason(read(mint({}, { header: header({ alg: 'HS256', typ: 'adminium-chat-id+jwt' }) })))).toBe('header');
    // The same words in another order are another header.
    expect(reason(read(mint({}, { header: header({ typ: 'adminium-chat-id+jwt', alg: 'EdDSA' }) })))).toBe('header');
    // Unsigned: an empty signature part.
    const [h, p] = mint().split('.');
    expect(reason(read(`${h!}.${p!}.`))).toBe('shape');
  });

  it('refuses a forged signature, a changed payload, another website’s key, an unlisted or lifted website', () => {
    expect(reason(read(mint({}, { key: other.privateKey })))).toBe('signature');
    const [h, , sig] = mint().split('.');
    const changed = Buffer.from(JSON.stringify({ iss: SITE, aud: AUD, sub: 'acc_admin', email: 'boss@lumen.example', jti: 'x'.repeat(22), iat: S, exp: S + 600 })).toString('base64url');
    expect(reason(read(`${h!}.${changed}.${sig!}`))).toBe('signature');
    expect(reason(read(mint({ iss: 'https://evil.example' })))).toBe('issuer');
    // A key removed: the website vouches for nobody.
    expect(reason(read(mint(), { keys: new Map() }))).toBe('issuer');
    // Lifted from one listed website to a frame on another.
    expect(reason(read(mint(), { site: 'https://shop.lumen.example' }))).toBe('site');
    expect(reason(read(mint(), { site: undefined }))).toBe('site');
  });

  it('holds the audience, and takes none without a public address', () => {
    expect(reason(read(mint({ aud: 'https://help.hearth.example/x/chat/other' })))).toBe('audience');
    expect(reason(read(mint({ aud: [AUD] })))).toBe('audience');
    expect(reason(read(mint(), { audience: null }))).toBe('origin');
  });

  it('holds the clock: ended, made ahead of it, longer than ten minutes', () => {
    expect(reason(read(mint({ iat: S - 600, exp: S })))).toBe('expired');
    expect(read(mint({ iat: S - 599, exp: S + 1 })).ok).toBe(true);
    expect(read(mint({ iat: S + 60, exp: S + 600 })).ok).toBe(true);
    expect(reason(read(mint({ iat: S + 61, exp: S + 600 })))).toBe('early');
    expect(reason(read(mint({ iat: S, exp: S + 601 })))).toBe('lifetime');
    expect(reason(read(mint({ iat: S, exp: S })))).toBe('lifetime');
    expect(reason(read(mint({ iat: String(S), exp: S + 60 })))).toBe('lifetime');
  });

  it('refuses claims that do not fit: an account, an id, an address; a name that may not be is dropped, never the identity', () => {
    for (const over of [{ sub: 'x'.repeat(65) }, { sub: 'acc 1' }, { sub: 7 }, { jti: 'short' }, { jti: 'x'.repeat(129) }, { email: 'not an address' }, { email: `${'a'.repeat(250)}@b.example` }, { email: undefined }]) {
      expect(reason(read(mint(over))), JSON.stringify(over)).toBe('claims');
    }
    expect(read(mint({ name: 'see https://evil.example' }))).toMatchObject({ ok: true, identity: { name: null } });
    expect(read(mint({ name: undefined }))).toMatchObject({ ok: true, identity: { name: null } });
  });

  it('refuses what is no token at all', () => {
    for (const raw of [null, undefined, 42, '', 'a.b', 'a.b.c.d', 'a!.b.c', `${'a'.repeat(2100)}.b.c`]) expect(reason(read(raw)), String(raw)).toBe('shape');
    const [h, , sig] = mint().split('.');
    expect(reason(read(`${h!}.${Buffer.from('[1,2]').toString('base64url')}.${sig!}`))).toBe('shape');
  });

  it('keeps a spent token under its website and id, hashed to fit, until it could not be taken anyway', () => {
    const id = identityProofId({ site: SITE, jti: 'abc'.repeat(8) });
    expect(id).toBe(`cid${createHash('sha256').update(`${SITE}\nabc${'abc'.repeat(7)}`).digest('base64url')}`);
    expect(id.length).toBeLessThanOrEqual(64);
    expect(identityProofId({ site: 'https://shop.lumen.example', jti: 'abc'.repeat(8) })).not.toBe(id);
    expect(identityProofKey('live-chat')).toHaveLength(36);
    // Kept five minutes past its end: a process with a fast clock never purges a row a slower one still needs.
    expect(identityProofExpiry({ exp: S + 600 })).toBe((S + 900) * 1000);
  });

  it('counts the day’s refusals by reason, most first, and forgets those older than a day', () => {
    const tally = createIdentityTally();
    tally.count('live-chat', 'expired', NOW - 25 * 3_600_000);
    tally.count('live-chat', 'audience', NOW - 1000);
    tally.count('live-chat', 'expired', NOW - 500);
    tally.count('live-chat', 'expired', NOW);
    tally.count('other-chat', 'replay', NOW);
    expect(tally.day('live-chat', NOW)).toEqual([
      { reason: 'expired', count: 2 },
      { reason: 'audience', count: 1 },
    ]);
  });
});

describe('a website’s key as pasted', () => {
  const spki = pair.publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');

  it('takes a PEM block or the key in base64 or base64url, kept one way', () => {
    expect(readPastedKey(pair.publicKey.export({ format: 'pem', type: 'spki' }).toString())).toBe(spki);
    expect(readPastedKey(`  ${pair.publicKey.export({ format: 'pem', type: 'spki' }).toString()}\n\n`)).toBe(spki);
    expect(readPastedKey(Buffer.from(spki, 'base64url').toString('base64'))).toBe(spki);
    expect(readPastedKey(spki)).toBe(spki);
  });

  it('refuses every other key and anything else', () => {
    const rsa = generateKeyPairSync('rsa', { modulusLength: 1024 }).publicKey.export({ format: 'pem', type: 'spki' }).toString();
    const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey.export({ format: 'pem', type: 'spki' }).toString();
    const privatePem = pair.privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
    for (const raw of [rsa, ec, privatePem, '', 'hello', 'A'.repeat(3000), '-----BEGIN PUBLIC KEY-----\nAAAA\n-----END PUBLIC KEY-----']) expect(readPastedKey(raw)).toBeNull();
  });

  it('shows a key by its fingerprint: SHA256 and the base64url of its digest', () => {
    expect(keyFingerprint(spki)).toBe(`SHA256:${createHash('sha256').update(Buffer.from(spki, 'base64url')).digest('base64url')}`);
  });
});

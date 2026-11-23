// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A ROOM OF PEOPLE ON ONE NETWORK. Forty-eight of them sign in within a minute,
 * while nobody can guess one name's password or spray one password across
 * names. A printed code redeems however it is typed, and a wrong token never
 * earns a counter of its own.
 */
import { passwordResetsRepo, usersRepo } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import { canonicalResetToken, hashToken, mintSlipCode, slipCodeText } from '../src/auth/sessions.js';
import { RATE_BUCKETS } from '../src/plugins/core.js';
import { mintInvite, mintIssued } from '../src/routes/users/invite.js';
import { ADMIN_PASSWORD, adminPasswordHash, buildAuthApp, type AuthTestApp } from './auth-helpers.js';

let t: AuthTestApp | undefined;
afterEach(async () => {
  await t?.destroy();
  t = undefined;
});

const ROOM = '203.0.113.9';
const NEW_PASSWORD = 'Correct-Horse-Battery-9!';
const signIn = (email: string, password: string, remoteAddress = ROOM) => t!.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress, payload: { email, password } });
const redeem = (token: string, remoteAddress = ROOM) => t!.app.inject({ method: 'POST', url: '/api/v1/auth/password/reset', remoteAddress, payload: { token, newPassword: NEW_PASSWORD } });

async function people(count: number): Promise<string[]> {
  const hash = await adminPasswordHash();
  const out: string[] = [];
  for (let at = 0; at < count; at += 1) out.push((await usersRepo(t!.meta).create({ email: `p${String(at)}@example.test`, name: `P ${String(at)}`, passwordHash: hash })).email);
  return out;
}

describe('signing in', () => {
  it('forty-eight people on one address all get in', async () => {
    t = await buildAuthApp();
    for (const email of await people(48)) expect((await signIn(email, ADMIN_PASSWORD)).statusCode, email).toBe(200);
  }, 120_000);

  it('one name has five tries from one address, however it is spelt', async () => {
    t = await buildAuthApp();
    const [email] = await people(1);
    for (const typed of [email!, email!.toUpperCase(), ` ${email!} `, email!, email!]) expect((await signIn(typed, 'wrong-password')).statusCode).toBe(401);
    expect((await signIn(email!, ADMIN_PASSWORD)).statusCode).toBe(429);
  });

  it('a bare name and its stored address are one counter', async () => {
    t = await buildAuthApp();
    await usersRepo(t.meta).create({ email: 'noa.hughes@no-mailbox.invalid', name: 'Noa', passwordHash: await adminPasswordHash() });
    for (let at = 0; at < 3; at += 1) await signIn('noa.hughes', 'wrong-password');
    for (let at = 0; at < 2; at += 1) await signIn('noa.hughes@no-mailbox.invalid', 'wrong-password');
    expect((await signIn('NOA.HUGHES', ADMIN_PASSWORD)).statusCode).toBe(429);
  });

  it('somebody locked out by a neighbour\'s guesses is not: another name still signs in', async () => {
    t = await buildAuthApp();
    const [victim, other] = await people(2);
    for (let at = 0; at < 6; at += 1) await signIn(victim!, 'wrong-password');
    expect((await signIn(other!, ADMIN_PASSWORD)).statusCode).toBe(200);
    expect((await signIn(victim!, ADMIN_PASSWORD, '198.51.100.20')).statusCode).toBe(200);
  });

  it('spraying one password across names stops at the address\'s ceiling', async () => {
    t = await buildAuthApp();
    const max = RATE_BUCKETS['auth-login-ip'].max;
    for (let at = 0; at < max; at += 1) expect((await signIn(`nobody${String(at)}@example.test`, 'Summer2026!')).statusCode).toBe(401);
    expect((await signIn('one-more@example.test', 'Summer2026!')).statusCode).toBe(429);
  }, 120_000);
});

describe('redeeming a link', () => {
  it('a wrong token earns no counter of its own: five from one address, then none', async () => {
    t = await buildAuthApp();
    for (let at = 0; at < 5; at += 1) expect((await redeem(mintSlipCode())).statusCode).toBe(401);
    expect((await redeem(mintSlipCode())).statusCode).toBe(429);
  });

  it('a room of genuine slips is not held to the address\'s five', async () => {
    t = await buildAuthApp();
    const hash = await adminPasswordHash();
    for (let at = 0; at < 8; at += 1) {
      const user = await usersRepo(t.meta).create({ email: `slip${String(at)}@example.test`, name: 'S', passwordHash: hash });
      const link = await mintIssued(t.meta, user.id, Date.now(), Date.now() + 60_000, { short: true });
      expect((await redeem(link.token)).statusCode, `slip ${String(at)}`).toBe(200);
    }
  }, 60_000);

  it('genuine slips do not lift the limit on guessing', async () => {
    t = await buildAuthApp();
    const user = await usersRepo(t.meta).create({ email: 'slip@example.test', name: 'S', passwordHash: await adminPasswordHash() });
    const link = await mintIssued(t.meta, user.id, Date.now(), Date.now() + 60_000, { short: true });
    for (let at = 0; at < 5; at += 1) await redeem(mintSlipCode());
    expect((await redeem(mintSlipCode())).statusCode).toBe(429);
    expect((await redeem(link.token)).statusCode).toBe(200);
  });
});

describe('a printed code', () => {
  it('is ten characters nobody misreads', () => {
    for (let at = 0; at < 200; at += 1) expect(mintSlipCode()).toMatch(/^[0-9A-HJKMNP-TV-Z]{10}$/);
    expect(slipCodeText('ABCDE12345')).toBe('ABCDE-12345');
  });

  it.each([
    ['abcde-12345', 'ABCDE12345'],
    [' ABCDE 12345 ', 'ABCDE12345'],
    ['AB0DE-1I1L1', 'AB0DE11111'],
    ['oOiIl-LOoiL', '00111100011'.slice(0, 5) + '10011'],
  ])('reads %j', (typed, stored) => {
    expect(canonicalResetToken(typed)).toBe(stored);
  });

  it.each(['admr_abcde-12345', 'short', 'ABCDE-12345-X', 'UUUUU-UUUUU'])('leaves %j as it came', (typed) => {
    expect(canonicalResetToken(typed)).toBe(typed);
  });

  it('opens the account however it was typed, once', async () => {
    t = await buildAuthApp();
    const user = await usersRepo(t.meta).create({ email: 'typed@example.test', name: 'T', passwordHash: null, status: 'invited' });
    const invite = await mintInvite(t.meta, user.id, Date.now(), { short: true });
    expect(invite.short).toMatch(/^[0-9A-Z]{5}-[0-9A-Z]{5}$/);
    expect(await passwordResetsRepo(t.meta).findValidByTokenHash(hashToken(invite.token))).not.toBeNull();
    const typed = ` ${invite.short!.toLowerCase().replaceAll('0', 'o').replaceAll('1', 'l')} `;
    expect((await redeem(typed)).statusCode).toBe(200);
    expect((await usersRepo(t.meta).findById(user.id))!.status).toBe('active');
    expect((await redeem(invite.token, '198.51.100.21')).statusCode).toBe(401);
  });
});

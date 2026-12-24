// SPDX-License-Identifier: MIT
/** What a PIN door keeps secret: the hashes, the tickets, and the lock a tablet closes and only this server opens. */
import { describe, expect, it } from 'vitest';

import { createPinKeys, easyPin, PIN_SHAPE } from '../src/pin/keys.js';
import { lockPin } from './pin-lock.helpers.js';

const keys = createPinKeys('a'.repeat(64));
const other = createPinKeys('b'.repeat(64));
const ali = { installId: 'i1', door: 'clock', whoKey: '2' };
const about = { person: '2', act: 'in', key: 'press-0000000001', saidAt: '2026-11-12T07:50:00.000Z' };
const PAGE_MADE = 'BOMCDnJqEljv74MP5xFl-iEue302hFD1RdIYIRmJPP3R6MHncsHpo4M0JByOwjRZ3Af5mbxoxnDRupT05mGIJ9LPpAKXv-0Xi4lfLCByUXSFqwh5aYSia579R9FoMqbRyw';

describe('the keys of a PIN door', () => {
  it('knows a PIN again for its person, door and install alone, and on this server alone', async () => {
    const hash = await keys.hashPin(ali, '2580');
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(await keys.isPin(ali, '2580', hash)).toBe(true);
    for (const [who, pin, with_] of [
      [ali, '2581', keys],
      [{ ...ali, whoKey: '3' }, '2580', keys],
      [{ ...ali, door: 'other' }, '2580', keys],
      [{ ...ali, installId: 'i2' }, '2580', keys],
      [ali, '2580', other],
    ] as const) expect(await with_.isPin(who, pin, hash)).toBe(false);
    expect(await keys.isPin(ali, '2580', null)).toBe(false);
  });

  it('opens what the page locked, for that very press alone', () => {
    // Made by the page itself, for this secret and this press.
    expect(keys.unlock(PAGE_MADE, about)).toBe('2580');
    const locked = lockPin(keys.publicKey, '2580', about);
    expect(locked.length).toBeLessThanOrEqual(400);
    expect(keys.unlock(locked, about)).toBe('2580');
    for (const changed of [{ person: '3' }, { act: 'out' }, { key: 'press-0000000002' }, { saidAt: '2026-11-12T07:00:00.000Z' }]) expect(keys.unlock(locked, { ...about, ...changed })).toBeNull();
    expect(other.unlock(locked, about)).toBeNull();
  });

  it('takes rubbish for nothing', () => {
    const point = Buffer.from(keys.publicKey, 'base64url');
    for (const given of ['', 'x', 'A'.repeat(400), Buffer.concat([Buffer.alloc(65, 4), Buffer.alloc(32)]).toString('base64url'), Buffer.concat([point, Buffer.alloc(32)]).toString('base64url')]) expect(keys.unlock(given, about)).toBeNull();
    for (const given of ['', 'x', 'v1.a.b.c']) {
      expect(keys.readTicket(given)).toBeNull();
      expect(keys.keptPin(given)).toBeNull();
    }
  });

  it('seals a ticket and a kept PIN for itself', () => {
    const ticket = { device: 'd', row: null, typed: { person: '2', pin: '2580' }, nonce: 'n', until: 1 };
    const sealed = keys.ticket(ticket);
    expect(sealed).not.toContain('2580');
    expect(keys.readTicket(sealed)).toEqual(ticket);
    expect(other.readTicket(sealed)).toBeNull();
    expect(keys.keptPin(keys.keepPin('2580'))).toBe('2580');
  });

  it('makes six digits that open one door', () => {
    const { code, hash } = keys.newCode('a');
    expect(code).toMatch(/^\d{6}$/);
    expect(keys.sameHash(hash, keys.codeHash('a', code))).toBe(true);
    expect(keys.sameHash(hash, keys.codeHash('b', code))).toBe(false);
    expect(keys.sameHash(hash, 'short')).toBe(false);
  });

  it('refuses a PIN that is easy to guess', () => {
    for (const [pin, why] of [['0000', 'same'], ['1234', 'run'], ['9876', 'run'], ['7890', 'run'], ['0987', 'run'], ['2026', 'year'], ['202612', 'year'], ['2580', null], ['1235', null], ['112233', null]] as const) expect(easyPin(pin, 2026), pin).toBe(why);
    expect(['2580', '258012'].every((pin) => PIN_SHAPE.test(pin))).toBe(true);
    expect(['258', '25801', '٢٥٨٠', '2580\n'].some((pin) => PIN_SHAPE.test(pin))).toBe(false);
  });
});

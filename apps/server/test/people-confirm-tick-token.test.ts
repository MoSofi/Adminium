// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The pieces of a tick that waits for its click that need no database: when
 * a tick waits (`confirm: true` always; `by-country` by the database's time
 * zone, and wherever none is set), and the link's token (this install's,
 * signed, naming the held tick and nothing about the person, for 30 days).
 */
import { describe, expect, it } from 'vitest';

import { asksConfirmation } from '../src/people/confirm-tick.js';
import { makeTickConfirmToken, readTickConfirmToken, tickConfirmKey, tickConfirmLive, tickConfirmUrl, TICK_CONFIRM_MS } from '../src/people/confirm-tick-token.js';
import { TEST_SECRET } from './helpers.js';

describe('when a tick waits for its click', () => {
  it('always with true, never without confirm', () => {
    expect(asksConfirmation(true, 'America/New_York')).toBe(true);
    expect(asksConfirmation(undefined, 'Europe/Berlin')).toBe(false);
  });

  it('by country: on a database in Germany, and on one with no time zone; not elsewhere', () => {
    expect(asksConfirmation('by-country', 'Europe/Berlin')).toBe(true);
    expect(asksConfirmation('by-country', 'Europe/Busingen')).toBe(true);
    expect(asksConfirmation('by-country', null)).toBe(true);
    expect(asksConfirmation('by-country', '')).toBe(true);
    expect(asksConfirmation('by-country', 'Europe/London')).toBe(false);
    expect(asksConfirmation('by-country', 'America/New_York')).toBe(false);
  });
});

describe('the tick confirm token', () => {
  const key = tickConfirmKey(TEST_SECRET);
  const claim = { confirmation: 'ccf_01J8ME7Q2RZX4V9T6W3YB0KD5N', issuedAt: 1_750_000_000_000 };

  it('reads back on this install alone, and not once a byte is changed', () => {
    const token = makeTickConfirmToken(key, 'inst-a', claim);
    expect(readTickConfirmToken(key, 'inst-a', token)).toEqual(claim);
    expect(readTickConfirmToken(key, 'inst-b', token)).toBeNull();
    expect(readTickConfirmToken(tickConfirmKey(`${TEST_SECRET}x`), 'inst-a', token)).toBeNull();
    const changed = `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`;
    expect(readTickConfirmToken(key, 'inst-a', changed)).toBeNull();
    expect(readTickConfirmToken(key, 'inst-a', `${token}/x`)).toBeNull();
    expect(readTickConfirmToken(key, 'inst-a', 42)).toBeNull();
  });

  it('carries nothing about the person, and works for thirty days', () => {
    const token = makeTickConfirmToken(key, 'inst-a', claim);
    const payload = Buffer.from(token.split('~')[0]!, 'base64url').toString('utf8');
    expect(Object.keys(JSON.parse(payload) as object).sort()).toEqual(['c', 'i', 't', 'v']);
    expect(tickConfirmLive(claim.issuedAt, claim.issuedAt + TICK_CONFIRM_MS)).toBe(true);
    expect(tickConfirmLive(claim.issuedAt, claim.issuedAt + TICK_CONFIRM_MS + 1)).toBe(false);
    expect(tickConfirmUrl('https://shop.example.com/', token)).toBe(`https://shop.example.com/m/s/${token}`);
  });
});

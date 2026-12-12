// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The pieces of a tick that waits for its click that need no database: when
 * a tick waits (`confirm: true` always; `by-country` in the EU and the EEA, by
 * the business's own country, else the database's time zone, else always),
 * and the link's token (this install's,
 * signed, naming the held tick and nothing about the person, for 30 days).
 */
import { describe, expect, it } from 'vitest';

import { asksConfirmation, DOUBLE_OPT_IN_COUNTRIES, DOUBLE_OPT_IN_ZONES } from '../src/people/confirm-tick.js';
import { makeTickConfirmToken, readTickConfirmToken, tickConfirmKey, tickConfirmLive, tickConfirmUrl, TICK_CONFIRM_MS } from '../src/people/confirm-tick-token.js';
import { TEST_SECRET } from './helpers.js';

describe('when a tick waits for its click', () => {
  const at = (country: string | null, timezone: string | null) => ({ country, timezone });

  it('always with true, never without confirm', () => {
    expect(asksConfirmation(true, at('US', 'America/New_York'))).toBe(true);
    expect(asksConfirmation(undefined, at('DE', 'Europe/Berlin'))).toBe(false);
  });

  it('by country: the business\'s own country first, in the EU or the EEA', () => {
    for (const country of ['DE', 'FR', 'AT', 'IE', 'NO', 'IS', 'LI']) expect(asksConfirmation('by-country', at(country, 'America/New_York')), country).toBe(true);
    for (const country of ['US', 'GB', 'CH', 'EG', 'CN']) expect(asksConfirmation('by-country', at(country, 'Europe/Berlin')), country).toBe(false);
  });

  it('with no country set, the database\'s time zone; with neither, it waits', () => {
    for (const zone of ['Europe/Berlin', 'Europe/Busingen', 'Europe/Paris', 'Europe/Copenhagen', 'Europe/Prague', 'Atlantic/Canary', 'Indian/Reunion', 'Europe/Oslo']) {
      expect(asksConfirmation('by-country', at(null, zone)), zone).toBe(true);
    }
    for (const zone of ['Europe/London', 'Europe/Zurich', 'America/New_York', 'Africa/Cairo', 'Asia/Shanghai']) expect(asksConfirmation('by-country', at(null, zone)), zone).toBe(false);
    expect(asksConfirmation('by-country', at(null, null))).toBe(true);
    expect(asksConfirmation('by-country', at(null, ''))).toBe(true);
  });

  it('asks in the thirty countries of the EU and the EEA, and names only real time zones', () => {
    expect(DOUBLE_OPT_IN_COUNTRIES.size).toBe(30);
    for (const zone of DOUBLE_OPT_IN_ZONES) expect(() => new Intl.DateTimeFormat('en-US', { timeZone: zone }), zone).not.toThrow();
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

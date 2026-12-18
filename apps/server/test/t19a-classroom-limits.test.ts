// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): a classroom's seats
 * multiply the `public-token` rung (opening a row shared by link: each try
 * a guess at its code). `classrooms.ts` keeps a claim and a typed code to
 * one address ("no number of students makes more legitimate"), and plan 92
 * T08 S4 says "Never: sessions, claims, code guesses"; `ONE_ADDRESS_ALWAYS`
 * holds only the two claim rungs, so a named address guesses up to 200 times
 * as fast. Fails today; passes once fixed.
 *
 * Not asserted: `public-link` and `public-link-verify`. The design multiplies
 * them on purpose ("sign-in links asked for and opened", `classrooms.ts`).
 *
 * Engine-free: the in-memory limiter, no database.
 */
import { describe, expect, it } from 'vitest';

import { createPublicRateLimiter, PUBLIC_LIMITS } from '../src/public-api/limiter.js';

describe('a classroom and the shared-link code guesses', () => {
  it('holds a guess at a shared row’s code to one address, however many seats sit behind it', () => {
    const limiter = createPublicRateLimiter();
    const max = PUBLIC_LIMITS['public-token'].max;
    const identity = { keyId: 'pk_1', ip: '198.51.100.4', seats: 30 };
    let allowed = 0;
    for (let i = 0; i < max; i++) if (limiter.hit('public-token', identity).allowed) allowed += 1;
    expect(allowed).toBe(max);
    const next = limiter.hit('public-token', identity);
    expect(next.allowed, `guess ${String(max + 1)} was allowed (limit ${String(next.limit)})`).toBe(false);
    expect(next.limit).toBe(max);
  });
});

// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import { FETCH_BAD_PORTS, fetchablePorts, isFetchBadPort } from '../../src/testing/index.js';

/** Why `fetch` failed on a port nothing listens on: "bad port", or a refused connection. */
async function whyFetchFails(port: number): Promise<string> {
  try {
    await fetch(`http://127.0.0.1:${String(port)}/`, { signal: AbortSignal.timeout(3000) });
    return 'answered';
  } catch (err) {
    const cause = (err as { cause?: unknown }).cause;
    return String((cause as { message?: unknown } | undefined)?.message ?? cause ?? err);
  }
}

describe('ports a contract may hand its servers', () => {
  it('refuses a range that holds a port fetch refuses, naming it', () => {
    expect(() => fetchablePorts(5058, 4, 'the sqlite server')).toThrow(/the sqlite server cannot use ports 5058–5061: fetch refuses 5060, 5061/);
    expect(() => fetchablePorts(6000, 1)).toThrow(/refuses 6000/);
    expect(() => fetchablePorts(65535, 2)).toThrow(/65536 is no port/);
    expect(() => fetchablePorts(0, 1)).toThrow(/0 is no port/);
  });

  it('hands out a range fetch takes', () => {
    expect(fetchablePorts(4941, 4)).toEqual([4941, 4942, 4943, 4944]);
    expect(fetchablePorts(5065, 12)).toHaveLength(12);
    expect(isFetchBadPort(5061)).toBe(true);
    expect(isFetchBadPort(5062)).toBe(false);
  });

  it("is the list this Node's fetch refuses: each listed port refused, its free neighbours not", async () => {
    const listed = [...FETCH_BAD_PORTS];
    const neighbours = [...new Set(listed.flatMap((p) => [p - 1, p + 1]))].filter((p) => p > 0 && !FETCH_BAD_PORTS.has(p));
    const said = await Promise.all([...listed, ...neighbours].map(async (p) => [p, await whyFetchFails(p)] as const));
    const notRefused = said.filter(([p, why]) => FETCH_BAD_PORTS.has(p) && !/bad port/i.test(why)).map(([p]) => p);
    const refusedUnlisted = said.filter(([p, why]) => !FETCH_BAD_PORTS.has(p) && /bad port/i.test(why)).map(([p]) => p);
    expect(notRefused, 'listed, but this fetch takes them').toEqual([]);
    expect(refusedUnlisted, 'refused by this fetch, but not listed').toEqual([]);
    expect(FETCH_BAD_PORTS.size).toBe(82);
  });
});

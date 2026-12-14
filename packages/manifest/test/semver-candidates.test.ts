// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A candidate orders below its release, and candidates by their number: a
 * floor of `0.4.0-rc.5` holds between rcs, so rc.0 to rc.4 answer "needs a
 * newer Adminium" rather than meeting it. The desk word's own rc floor is
 * held the same way.
 */
import { describe, expect, it } from 'vitest';

import { compareSemver, DESK_MIN, satisfiesSemverRange, validateManifest } from '../src/index.js';
import { deskManifest, type Doc } from './ticket-desk-fixture.js';

const messages = (document: Doc): string[] => {
  const result = validateManifest(document);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};

describe('compareSemver with a candidate tail', () => {
  it('orders an rc below its release, rc.N by N, and ignores a build tail', () => {
    expect(compareSemver('0.4.0-rc.3', '0.4.0')).toBeLessThan(0);
    expect(compareSemver('0.4.0', '0.4.0-rc.3')).toBeGreaterThan(0);
    expect(compareSemver('0.4.0-rc.2', '0.4.0-rc.10')).toBeLessThan(0);
    expect(compareSemver('0.4.0-rc.10', '0.4.0-rc.2')).toBeGreaterThan(0);
    expect(compareSemver('0.4.0-rc.3', '0.4.0-rc.3')).toBe(0);
    expect(compareSemver('0.4.0-rc.3+build.7', '0.4.0-rc.3')).toBe(0);
    expect(compareSemver('0.4.0-rc.0', '0.3.99')).toBeGreaterThan(0);
    // Semver's own order of identifiers: numbers below words, a shorter list first.
    expect(compareSemver('1.0.0-alpha', '1.0.0-alpha.1')).toBeLessThan(0);
    expect(compareSemver('1.0.0-alpha.1', '1.0.0-alpha.beta')).toBeLessThan(0);
    expect(compareSemver('1.0.0-beta.11', '1.0.0-rc.1')).toBeLessThan(0);
  });

  it('holds a floor between candidates', () => {
    expect(satisfiesSemverRange('0.4.0-rc.4', '>=0.4.0-rc.5')).toBe(false);
    expect(satisfiesSemverRange('0.4.0-rc.5', '>=0.4.0-rc.5')).toBe(true);
    expect(satisfiesSemverRange('0.4.0-rc.12', '>=0.4.0-rc.5')).toBe(true);
    expect(satisfiesSemverRange('0.4.0', '>=0.4.0-rc.5')).toBe(true);
    expect(satisfiesSemverRange('0.4.0-rc.9', '>=0.4.0')).toBe(false);
  });

  it('keeps a release upper bound closed to its own candidates', () => {
    expect(satisfiesSemverRange('0.4.0-rc.1', '^0.3.0')).toBe(false);
    expect(satisfiesSemverRange('0.3.99', '^0.3.0')).toBe(true);
    expect(satisfiesSemverRange('1.0.0-rc.1', '>=0.2.0 <1.0.0')).toBe(false);
    expect(satisfiesSemverRange('0.4.0-rc.1', '<0.4.0-rc.2')).toBe(true);
  });
});

describe('the desk word\'s rc floor', () => {
  it('is a candidate, and refuses a floor of an earlier candidate or of the release before', () => {
    expect(DESK_MIN).toMatch(/^\d+\.\d+\.\d+-rc\.\d+$/);
    const [release, n] = DESK_MIN.split('-rc.') as [string, string];
    expect(messages(deskManifest({ floor: DESK_MIN }))).toEqual([]);
    // A later candidate, and the release itself, meet it.
    expect(messages(deskManifest({ floor: `${release}-rc.${String(Number(n) + 1)}` }))).toEqual([]);
    expect(messages(deskManifest({ floor: release }))).toEqual([]);
    // An earlier candidate of the same release does not: before, its triple matched and it passed.
    if (Number(n) > 0) {
      const earlier = `${release}-rc.${String(Number(n) - 1)}`;
      expect(messages(deskManifest({ floor: earlier })).some((message) => message.includes(`set it to ${DESK_MIN} or later`))).toBe(true);
    }
    expect(compareSemver(`${release}-rc.0`, DESK_MIN)).toBeLessThan(0);
  });
});

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The wording ledger (wave 0168, plan 89 N8) on every available dialect: showing a group's words opens a version once
 * and closes the group's other open one; showing an older version again opens it again; an answer adds to its
 * version's day, from many callers at once; the widths are held. And, with no store, a setting's lowerings (Q13 B,
 * PL-10): the server's, each place's and each region's asking below its class, and GPC no longer honoured, each with
 * its own key and sentence, matched whatever the case and spaces.
 */
import { describe, expect, it } from 'vitest';

import { LEDGER_GROUP_WIDTH, LEDGER_VERSION_WIDTH, loweringKey, loweringSentence, loweringsOf, sentenceMatches, trackingWith, viewLedgerRepo } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const V1 = `g-${'1'.repeat(24)}`;
const V2 = `g-${'2'.repeat(24)}`;

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`the wording ledger [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);

    it('opens a version once, closes the group\'s other one, and opens an older one again', async () => {
      const ledger = viewLedgerRepo(meta());
      expect(await ledger.show('measure', V1, { signals: { measure: { on: true } } }, 1_000)).toBe(true);
      expect(await ledger.show('measure', V1, {}, 2_000)).toBe(false);
      expect(await ledger.show('remember', V1, {}, 2_000)).toBe(true);
      expect(await ledger.show('measure', V2, {}, 3_000)).toBe(true);
      expect(await ledger.versions()).toEqual([
        { group: 'measure', version: V1, fromAt: 1_000, toAt: 3_000, snapshot: { signals: { measure: { on: true } } } },
        { group: 'measure', version: V2, fromAt: 3_000, toAt: null, snapshot: {} },
        { group: 'remember', version: V1, fromAt: 2_000, toAt: null, snapshot: {} },
      ]);
      await ledger.show('measure', V1, {}, 4_000);
      const measure = (await ledger.versions()).filter((one) => one.group === 'measure');
      expect(measure.map((one) => [one.version, one.toAt])).toEqual([
        [V1, null],
        [V2, 4_000],
      ]);
    });

    it('adds answers to a version\'s day, from many callers at once', async () => {
      const ledger = viewLedgerRepo(meta());
      await Promise.all(Array.from({ length: 8 }, (_, i) => ledger.answer('measure', V1, '2026-12-10', i % 4 === 0 ? 'no' : 'yes')));
      await ledger.answer('measure', V2, '2026-12-10', 'yes');
      await ledger.answer('measure', V1, '2026-12-11', 'no');
      expect(await ledger.days({ from: '2026-12-10', to: '2026-12-10' })).toEqual([
        { group: 'measure', version: V1, day: '2026-12-10', yes: 6, no: 2 },
        { group: 'measure', version: V2, day: '2026-12-10', yes: 1, no: 0 },
      ]);
      await expect(ledger.answer('measure', V1, '10.12.2026', 'yes')).rejects.toThrow(/YYYY-MM-DD/);
    });

    it('holds its widths and refuses one more', async () => {
      const ledger = viewLedgerRepo(meta());
      const group = 'g'.repeat(LEDGER_GROUP_WIDTH);
      const version = 'v'.repeat(LEDGER_VERSION_WIDTH);
      await ledger.show(group, version, {}, 1);
      await ledger.answer(group, version, '2026-12-10', 'yes');
      expect((await ledger.versions()).map((one) => [one.group, one.version])).toEqual([[group, version]]);
      await expect(ledger.show(`${group}x`, version, {}, 1)).rejects.toThrow(/group/);
      await expect(ledger.answer(group, `${version}x`, '2026-12-10', 'yes')).rejects.toThrow(/version/);
    });
  });
}

describe('a setting\'s lowerings', () => {
  it('lists the server\'s, each place\'s and each region\'s asking below its class, and GPC no longer honoured', () => {
    const tracking = trackingWith(['views', 'measure', 'referrer', 'perVisitor'], 1);
    expect(loweringsOf(tracking)).toEqual([]);
    tracking.signals.measure.consent = 'notice';
    // Stricter than its class is no lowering.
    tracking.signals.visitors.consent = 'yes';
    tracking.doors['site:bakery'] = { perVisitor: { consent: 'none' }, referrer: { consent: 'yes' } };
    tracking.regions = [{ name: 'Americas', countries: ['US'], consent: { referrer: 'none', measure: 'yes' } }];
    tracking.leaveOut.honourGpc = false;
    const keys = loweringsOf(tracking).map(loweringKey);
    expect(keys).toEqual(['measure|server|notice', 'perVisitor|door:site:bakery|none', 'referrer|region:Americas|none', 'gpc']);
  });

  it('words each one as the admin types it, matched whatever the case and spaces', () => {
    const one = { kind: 'consent' as const, signal: 'measure' as const, door: null, region: 'Americas', to: 'none' as const };
    const sentence = loweringSentence(one);
    expect(sentence).toBe('I just count for screen size, time on page and scrolling in Americas, for visitors outside the EU, the EEA, the UK and Switzerland. I am the controller.');
    expect(sentence).not.toMatch(/liab/i);
    expect(sentenceMatches(`  ${sentence.toUpperCase().replace(/\s/g, '  ')}`, one)).toBe(true);
    expect(sentenceMatches(sentence.replace(/\.$/, ''), one)).toBe(true);
    expect(sentenceMatches('I accept.', one)).toBe(false);
    expect(loweringSentence({ kind: 'gpc' })).toMatch(/Global Privacy Control/);
  });
});

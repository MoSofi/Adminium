// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE MAPPING AN INSTALL KEEPS READS BACK WHOLE. The install stores the
 * memberships word with its tables made real (`main.members`), a plan's
 * currency kept in a setting included; reading it back must give every one of
 * them back, or the member panel, the desk's actions and the sample's members
 * find nothing.
 */
import type { MembershipSettings } from '@adminium/meta';
import { describe, expect, it } from 'vitest';

import { entry } from '../../../packages/manifest/test/memberships-fixture.js';
import { entryOf } from '../src/memberships/plans.js';

const kept = (mapping: Record<string, unknown>): MembershipSettings => ({ mapping }) as unknown as MembershipSettings;

const real = (word: Record<string, unknown>): Record<string, unknown> => {
  const plans = word['plans'] as Record<string, unknown>;
  const periods = word['periods'] as Record<string, unknown>;
  return { ...word, members: `main.${String(word['members'])}`, plans: { ...plans, table: `main.${String(plans['table'])}` }, periods: { ...periods, table: `main.${String(periods['table'])}` } };
};

describe('a kept memberships mapping, read back', () => {
  it('gives back the real tables of a plan with its own currency column', async () => {
    const word = entry();
    const read = await entryOf(kept(real(word)));
    expect(read).not.toBeNull();
    expect(read!.members).toBe(`main.${String(word['members'])}`);
  });

  it('gives back the real table of a currency kept in a setting', async () => {
    const word = entry({ plans: { ...(entry()['plans'] as Record<string, unknown>), currency: { setting: { table: 'school_settings', column: 'currency' } } } });
    const stored = real(word);
    (stored['plans'] as Record<string, unknown>)['currency'] = { setting: { table: 'main.school_settings', column: 'currency' } };
    const read = await entryOf(kept(stored));
    expect(read).not.toBeNull();
    expect(read!.plans.currency).toEqual({ setting: { table: 'main.school_settings', column: 'currency' } });
    expect(read!.plans.table).toBe((stored['plans'] as Record<string, unknown>)['table']);
  });

  it('reads nothing from a setting whose table is not named', async () => {
    const stored = real(entry());
    (stored['plans'] as Record<string, unknown>)['currency'] = { setting: { table: '', column: 'currency' } };
    expect(await entryOf(kept(stored))).toBeNull();
  });
});

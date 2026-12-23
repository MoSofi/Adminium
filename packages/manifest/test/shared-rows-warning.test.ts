// SPDX-License-Identifier: MIT
/** An add-on's rows that are somebody's, read by apps' roles, with nothing that says which app a row is of: advice, never a refusal. */
import { describe, expect, it } from 'vitest';

import { validateManifest } from '../src/index.js';
import { deliveries } from './deliveries-fixture.js';

const SHIFTS = { readable: ['id', 'day', 'state'], actions: ['read'] };
const said = (shifts: Record<string, unknown>, table = 'shifts') => {
  const doc = deliveries({ [table]: shifts });
  const read = validateManifest({ ...doc, compatibility: { minAdminiumVersion: '0.4.14' } });
  expect(read.ok, JSON.stringify(read.ok ? [] : read.issues)).toBe(true);
  return read.warnings.filter((one) => one.path.endsWith('appGrants'));
};
const app = { ref: 'app', type: 'text', maxLength: 80, nullable: true };

describe('rows of an add-on that several apps share', () => {
  it('are advised about where apps\' roles read rows that are somebody\'s and no column names the app', () => {
    const [advice, ...more] = said({ appGrants: SHIFTS });
    expect(more).toEqual([]);
    expect(advice!.path).toBe('requiredSchema.tables.4.appGrants');
    expect(advice!.message).toContain('"shifts" says whose its rows are and names no "appColumn"');
  });

  it('are not where a column names it, where nobody\'s they are, or where no app reads them', () => {
    expect(said({ columns: [...((deliveries()['requiredSchema'] as { tables: { ref: string; columns: unknown[] }[] }).tables.find((one) => one.ref === 'shifts')!.columns), app], appGrants: { ...SHIFTS, appColumn: 'app' } })).toEqual([]);
    expect(said({ appGrants: { actions: ['read'], readable: ['id'] } }, 'people')).toEqual([]);
    expect(said({})).toEqual([]);
  });
});

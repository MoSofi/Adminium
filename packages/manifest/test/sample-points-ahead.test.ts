// SPDX-License-Identifier: MIT
/** A sample row's link may name a row further down the file where it may be empty; any other column still needs the earlier row. */
import { describe, expect, it } from 'vitest';

import { SAMPLE_AHEAD_FLOOR, sampleBundleIssues, sampleBundleSchema, samplePointsAhead, validateManifest, WORD_FLOORS, type Manifest } from '../src/index.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const MANIFEST = {
  kind: 'app',
  manifestVersion: 1,
  key: 'club',
  name: 'Club',
  version: '1.0.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'd', fallback: 'A club.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.4.0' },
  requiredSchema: {
    tables: [
      {
        ref: 'people',
        columns: [
          id,
          { ref: 'name', type: 'text' },
          { ref: 'mandate_id', type: 'fk', references: 'mandates', nullable: true },
          { ref: 'club_id', type: 'fk', references: 'clubs' },
          { ref: 'note', type: 'text', nullable: true },
          { ref: 'page', type: 'json', nullable: true },
          { ref: 'joined_at', type: 'timestamptz', nullable: true },
        ],
      },
      { ref: 'mandates', columns: [id, { ref: 'person_id', type: 'fk', references: 'people' }] },
      { ref: 'clubs', columns: [id, { ref: 'name', type: 'text' }] },
    ],
  },
  pages: [{ ref: 'club-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
};
const checked = validateManifest(MANIFEST);
if (!checked.ok) throw new Error(JSON.stringify(checked.issues));
const manifest = checked.manifest as Manifest;

const read = (ada: Record<string, unknown>, clubs: Record<string, unknown> = {}) =>
  sampleBundleSchema.parse({
    format: 'adminium.sample/1',
    app: 'club',
    tables: [
      { ref: 'people', rows: [{ '@label': 'ada', name: 'Ada', ...ada }] },
      { ref: 'mandates', rows: [{ '@label': 'm:ada', person_id: { '@ref': 'ada' } }] },
      { ref: 'clubs', rows: [{ '@label': 'rowing', name: 'Rowing' }], ...clubs },
    ],
  });
const issues = (ada: Record<string, unknown>, clubs?: Record<string, unknown>) => sampleBundleIssues(read(ada, clubs), manifest).map((issue) => `${issue.path}: ${issue.message}`);
const LATER = (label: string, column: string) => `"${label}" comes later in the file, and "${column}" cannot wait for it: only a link that may be empty does. List "${label}" first.`;

describe('a sample row that points at one further down', () => {
  it('may, by a link that may be empty', () => {
    expect(issues({ mandate_id: { '@ref': 'm:ada' } })).toEqual([]);
    expect(issues({ joined_at: { '@day': 0, '@time': '10:00' }, '@byClock': { at: 'joined_at', before: { mandate_id: { '@ref': 'm:ada' } } } })).toEqual([]);
  });

  it('may not by a link that needs a value, by any other column, or from inside a json value', () => {
    expect(issues({ club_id: { '@ref': 'rowing' } })).toEqual([`tables.0.rows.0.club_id: ${LATER('rowing', 'club_id')}`]);
    expect(issues({ note: { '@ref': 'rowing' } })).toEqual([`tables.0.rows.0.note: ${LATER('rowing', 'note')}`]);
    expect(issues({ page: { club: { '@ref': 'rowing' } } })).toEqual(['tables.0.rows.0.page: "rowing" is not an earlier row: a referenced row must come first.']);
    expect(issues({ joined_at: { '@day': 0, '@time': '10:00' }, '@byClock': { at: 'joined_at', before: { club_id: { '@ref': 'rowing' } } } })).toEqual([`tables.0.rows.0.@byClock.before.club_id: ${LATER('rowing', 'club_id')}`]);
  });

  it('may not name a row the file does not hold, itself, or one that may be left out as a whole', () => {
    const missing = (label: string) => `tables.0.rows.0.mandate_id: "${label}" is not an earlier row: a referenced row must come first.`;
    expect(issues({ mandate_id: { '@ref': 'm:nobody' } })).toEqual([missing('m:nobody')]);
    expect(issues({ mandate_id: { '@ref': 'ada' } })).toEqual([missing('ada')]);
    expect(issues({ mandate_id: { '@ref': 'rowing' } }, { onlyIfEmpty: true })).toEqual(['tables.0.rows.0.mandate_id: "rowing" is in a table only for an empty table, so it may not be written: nothing points at it.']);
  });

  it('is told apart from a file every server reads', () => {
    expect(samplePointsAhead(read({}))).toBe(false);
    expect(samplePointsAhead(read({ mandate_id: { '@ref': 'm:ada' } }))).toBe(true);
    expect(samplePointsAhead(read({ joined_at: { '@day': 0, '@time': '10:00' }, '@byClock': { at: 'joined_at', before: { mandate_id: { '@ref': 'm:ada' } } } }))).toBe(true);
    expect(WORD_FLOORS['sampleData.pointsAhead']).toBe(SAMPLE_AHEAD_FLOOR);
  });
});

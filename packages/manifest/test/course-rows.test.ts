// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A course's own rows held through the course (plan 92 LA35): one gated read
 * of the courses a person holds, named, beside the catalogue anyone reads; the
 * catalogue's children name the catalogue as their parent; a course's posts
 * and work are held through the gated read, and a report or a hand-in through
 * the post or the work: two steps, never three.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, parentEntryIndex, validateManifest, viaEntryIndex, WORD_FLOORS, type PublicAccess } from '../src/index.js';
import { lessonsHolds, school } from './courses-fixture.js';

type Doc = Record<string, unknown>;
const pk = { ref: 'id', type: 'int', role: 'pk' };
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, ...(nullable ? { nullable: true } : {}) });
const text = (ref: string) => ({ ref, type: 'text', maxLength: 500 });

/** The ways into a course, as a gate on the course row itself. */
function heldCourses(): Doc {
  const rows = (lessonsHolds()['rows'] as Doc[]).slice(0, 2).map((source) => ({ ...source, match: { column: 'course_id', row: 'id' }, after: undefined }));
  return { rows: rows.map(({ after: _after, ...source }) => source) };
}

const catalogue = { table: 'courses', name: 'catalogue', methods: ['GET'], select: ['id', 'title'] };
const held = { table: 'courses', name: 'held', methods: ['GET'], select: ['id', 'title'], level: 'verified', holds: heldCourses() };
const outline = { table: 'modules', methods: ['GET'], select: ['id', 'course_id', 'title'], visibleWith: { table: 'courses', via: 'course_id', entry: 'catalogue' } };
const mine = { claimedBy: { table: 'customers', column: 'person_id' }, level: 'verified' };
const posts = { table: 'posts', methods: ['GET', 'POST'], select: ['id', 'course_id', 'body'], writable: ['course_id', 'body'], ...mine, holds: { via: { column: 'course_id', table: 'courses', entry: 'held' } } };
const reports = { table: 'reports', methods: ['POST'], select: ['id', 'post_id'], writable: ['post_id', 'reason'], ...mine, holds: { via: { column: 'post_id', table: 'posts' } } };

function doc(entries: Doc[]): Doc {
  const out = school({ more: entries });
  out['compatibility'] = { minAdminiumVersion: WORD_FLOORS['publicAccess.holds.viaTwo'] };
  (out['requiredSchema'] as { tables: Doc[] }).tables.push(
    { ref: 'modules', columns: [pk, fk('course_id', 'courses'), { ref: 'title', type: 'text', maxLength: 120 }] },
    { ref: 'posts', columns: [pk, fk('course_id', 'courses'), fk('person_id', 'customers'), text('body')] },
    { ref: 'reports', columns: [pk, fk('post_id', 'posts'), fk('person_id', 'customers'), text('reason')] },
    { ref: 'flags', columns: [pk, fk('report_id', 'reports'), fk('person_id', 'customers'), text('note')] },
  );
  return out;
}
const said = (one: Doc): string => {
  const result = validateManifest(one);
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
};

describe('a course\'s own rows held through the course', () => {
  it('names the catalogue as the outline\'s parent beside a gated read of the same table', () => {
    expect(said(doc([catalogue, held, outline]))).toBe('');
    const entries = (doc([catalogue, held, outline])['publicAccess'] as PublicAccess[]);
    const child = entries.findIndex((one) => one.table === 'modules');
    expect(entries[parentEntryIndex(entries, child)]!.name).toBe('catalogue');
    // The outline is still a child of a list anyone reads: the named parent asks nothing.
    expect(installFloorWords(doc([catalogue, held, outline])).map((one) => one.word)).toEqual(expect.arrayContaining(['publicAccess.visibleWith.open', 'publicAccess.name']));
  });

  it('refuses an unnamed parent among two, a name no entry has, a name given twice', () => {
    const { entry: _named, ...unnamed } = outline.visibleWith;
    expect(said(doc([catalogue, held, { ...outline, visibleWith: unnamed }]))).toContain('more than one entry reads "courses" on the "customer" key, so the parent is not clear: name it (visibleWith.entry)');
    expect(said(doc([catalogue, held, { ...outline, visibleWith: { ...outline.visibleWith, entry: 'shelf' } }]))).toContain('no entry named "shelf" reads "courses" on the "customer" key');
    expect(said(doc([catalogue, { ...held, name: 'catalogue' }, outline]))).toContain('is named "catalogue" already');
    expect(said(doc([{ ...catalogue, name: 'Catalogue' }]))).toContain('a name is a lower-case letter');
  });

  it('holds a course\'s posts through the named gated read, and a report through the post: two steps', () => {
    expect(said(doc([catalogue, held, outline, posts, reports]))).toBe('');
    const entries = (doc([catalogue, held, outline, posts, reports])['publicAccess'] as PublicAccess[]);
    expect(entries[viaEntryIndex(entries, entries.findIndex((one) => one.table === 'posts'))]!.name).toBe('held');
    expect(entries[viaEntryIndex(entries, entries.findIndex((one) => one.table === 'reports'))]!.table).toBe('posts');
    const words = installFloorWords(doc([catalogue, held, outline, posts, reports]));
    expect(words.filter((one) => one.word === 'publicAccess.holds.viaTwo').map((one) => one.path)).toEqual([`publicAccess.${String(entries.findIndex((one) => one.table === 'reports'))}.holds.via`]);
    expect(WORD_FLOORS['publicAccess.holds.viaTwo']).toBe(WORD_FLOORS['publicAccess.name']);
  });

  it('refuses a third step, a via naming an entry with no holds, and an unnamed via among two gated reads', () => {
    const flags = { table: 'flags', methods: ['POST'], select: ['id'], writable: ['report_id', 'note'], ...mine, holds: { via: { column: 'report_id', table: 'reports' } } };
    // A report read back (GET) so a flag has a gated read to be held through.
    const readReports = { ...reports, methods: ['GET', 'POST'] };
    expect(said(doc([catalogue, held, posts, readReports, flags]))).toContain('"reports" is held through a row that is itself held through another: two steps at most');
    expect(said(doc([catalogue, held, { ...posts, holds: { via: { column: 'course_id', table: 'courses', entry: 'catalogue' } } }]))).toContain('no entry named "catalogue" reads "courses" with holds on this key');
    const twice = { ...held, name: 'held_again' };
    expect(said(doc([held, twice, { ...posts, holds: { via: { column: 'course_id', table: 'courses' } } }]))).toContain('with holds, and the key has 2: name it (holds.via.entry)');
  });
});

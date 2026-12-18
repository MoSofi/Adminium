// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A child of a list anyone reads (plan 92 LA24): a published course's
 * modules and lesson titles, visible with the course list anyone reads. Read
 * only, asking no session, serving no file and showing no personal data; from
 * the release that reads it.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, validateManifest, WORD_FLOORS } from '../src/index.js';

type Doc = Record<string, unknown>;
const pk = { ref: 'id', type: 'int', role: 'pk' };

function school(children: Doc[] = []): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'school',
    name: 'School',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'AGPL-3.0-only',
    description: { key: 'd', fallback: 'School.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: WORD_FLOORS['publicAccess.visibleWith.open'] },
    requiredSchema: {
      tables: [
        { ref: 'courses', columns: [pk, { ref: 'title', type: 'text', maxLength: 120 }, { ref: 'state', type: 'enum', enum: ['draft', 'published'], default: 'draft' }] },
        { ref: 'modules', columns: [pk, { ref: 'course_id', type: 'fk', references: 'courses' }, { ref: 'title', type: 'text', maxLength: 120 }] },
        {
          ref: 'lessons',
          columns: [
            pk,
            { ref: 'module_id', type: 'fk', references: 'modules' },
            { ref: 'title', type: 'text', maxLength: 120 },
            { ref: 'preview', type: 'bool', default: false },
            { ref: 'body', type: 'text', maxLength: 1000, nullable: true },
            { ref: 'author_email', type: 'text', maxLength: 254, nullable: true, rules: { personal: true } },
            { ref: 'handout', type: 'text', maxLength: 500, nullable: true },
          ],
        },
      ],
    },
    pages: [{ ref: 'school-courses', template: 'page-crud', title: { key: 't', fallback: 'Courses' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'courses' } }],
    frontends: [
      { side: 'staff', kind: 'spa', entry: 'index.html' },
      { side: 'customer', kind: 'spa', entry: 'index.html' },
    ],
    publicAccess: [
      { table: 'courses', methods: ['GET'], select: ['id', 'title'], filters: [{ column: 'state', op: 'eq', value: 'published' }] },
      { table: 'modules', methods: ['GET'], select: ['id', 'course_id', 'title'], visibleWith: { table: 'courses', via: 'course_id' } },
      ...children,
    ],
  };
}

const said = (doc: Doc): string => {
  const result = validateManifest(doc);
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
};
const outline = { table: 'lessons', methods: ['GET'], select: ['id', 'module_id', 'title'], visibleWith: { table: 'modules', via: 'module_id' } };

describe('a child of a list anyone reads', () => {
  it('reads a published course\'s modules and lessons, two steps down, and names its word', () => {
    expect(said(school([outline]))).toBe('');
    expect(installFloorWords(school([outline])).filter((one) => one.word === 'publicAccess.visibleWith.open')).toEqual([
      { word: 'publicAccess.visibleWith.open', path: 'publicAccess.1.visibleWith' },
      { word: 'publicAccess.visibleWith.open', path: 'publicAccess.2.visibleWith' },
    ]);
    // A preview lesson's body, beside the outline: another child of the same modules.
    expect(said(school([outline, { ...outline, select: ['id', 'title', 'body'], filters: [{ column: 'preview', op: 'eq', value: true }] }]))).toBe('');
  });

  it('only reads, asks no session, serves no file and shows no personal data', () => {
    expect(said(school([{ ...outline, methods: ['GET', 'PATCH'], writable: ['title'] }]))).toContain('GET only');
    expect(said(school([{ ...outline, level: 'verified' }]))).toContain('asks no session');
    expect(said(school([{ ...outline, select: ['id', 'handout'], files: ['handout'] }]))).toContain('serves no file');
    expect(said(school([{ ...outline, select: ['id', 'author_email'] }]))).toContain('anyone may call this entry');
  });

  it('asks for the release that reads it, and still refuses a chain that ends on a session alone', () => {
    const early = school([outline]);
    (early['compatibility'] as Doc)['minAdminiumVersion'] = '0.4.0-rc.16';
    expect(said(early)).toContain('"publicAccess.visibleWith.open" is read by Adminium');
    const sessionList = school([outline]);
    (sessionList['publicAccess'] as Doc[])[0]!['level'] = 'verified';
    expect(said(sessionList)).toContain('lead to no claimed person');
  });
});

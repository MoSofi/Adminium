// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A link Adminium fills by matching columns (plan 92 LA38) and a person's
 * short name copied onto their rows (LA39), through a real install on every
 * engine, written by staff:
 *
 *  - progress written with an enrolment there is linked at once, and the
 *    enrolment counts it; progress written before the enrolment is linked
 *    once the enrolment is made (a job), and counted then; a writer's own
 *    value for the link is dropped; an enrolment moved to another course lets
 *    go of the progress that no longer matches;
 *  - a person's "first name and initial" is worked out from their name and
 *    copied onto their posts, kept in step when the name changes, and emptied
 *    with it when the name is erased.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.18' }));

const id = { ref: 'id', type: 'int', role: 'pk' };
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, nullable });

const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'linkapp',
  name: 'School',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'School.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['rules.linkBy'] },
  requiredSchema: {
    prefixed: true,
    tables: [
      {
        ref: 'people',
        keyField: 'name',
        columns: [id, { ref: 'name', type: 'text', maxLength: 120, nullable: true }, { ref: 'short_name', type: 'text', maxLength: 80, nullable: true, rules: { formula: { shortName: 'name' } } }],
      },
      { ref: 'courses', keyField: 'title', columns: [id, { ref: 'title', type: 'text', maxLength: 120 }] },
      { ref: 'lessons', keyField: 'title', columns: [id, fk('course_id', 'courses'), { ref: 'title', type: 'text', maxLength: 120 }] },
      {
        ref: 'enrolments',
        unique: [['person_id', 'course_id']],
        columns: [id, fk('person_id', 'people'), fk('course_id', 'courses'), { ref: 'lessons_done', type: 'int', default: 0, rules: { rollup: { from: 'progress', via: 'enrolment_id', count: true } } }],
      },
      {
        ref: 'progress',
        columns: [
          id,
          fk('person_id', 'people'),
          fk('lesson_id', 'lessons'),
          { ref: 'course_id', type: 'fk', references: 'courses', rules: { copy: { via: 'lesson_id', from: 'course_id', mode: 'always' } } },
          { ref: 'enrolment_id', type: 'fk', references: 'enrolments', nullable: true, rules: { linkBy: { table: 'enrolments', on: [{ column: 'person_id', equals: 'person_id' }, { column: 'course_id', equals: 'course_id' }] } } },
        ],
      },
      {
        ref: 'posts',
        columns: [
          id,
          fk('person_id', 'people'),
          { ref: 'body', type: 'text', maxLength: 500 },
          { ref: 'author_name', type: 'text', maxLength: 80, nullable: true, rules: { copy: { via: 'person_id', from: 'short_name', mode: 'always', follow: true } } },
        ],
      },
    ],
  },
  pages: [{ ref: 'link-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a link filled by matching, a short name copied [${dialect}]`, () => {
    let s: WholeServer;
    let mia = '';
    let course = '';
    let other = '';
    let hola = '';
    let ciao = '';
    const add = async (ref: string, values: Record<string, unknown>): Promise<string> => {
      const res = await s.make('owner', ref, values);
      expect(said(res), res.body).toBe('ok');
      return String((res.json() as { data: { id: unknown } }).data.id);
    };
    const bare = (ref: string) => s.t(ref).split('.').pop()!;
    const quoted = (ref: string) => (dialect === 'postgres' ? `"${s.t(ref).split('.')[0]!}"."${bare(ref)}"` : bare(ref));
    const one = async (ref: string, key: string, column: string) => (await s.rows(`SELECT ${column} AS v FROM ${quoted(ref)} WHERE id = ${key}`))[0]?.['v'];
    const linked = async (key: string) => {
      const value = await one('progress', key, 'enrolment_id');
      return value === null || value === undefined ? null : String(value);
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), {});
      mia = await add('people', { name: 'Mia Kowalska' });
      course = await add('courses', { title: 'Spanish' });
      other = await add('courses', { title: 'Italian' });
      hola = await add('lessons', { course_id: Number(course), title: 'Hola' });
      ciao = await add('lessons', { course_id: Number(other), title: 'Ciao' });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('links progress written before the enrolment once it is made, and counts it then; drops a writer\'s own link', async () => {
      const early = await add('progress', { person_id: Number(mia), lesson_id: Number(hola) });
      expect(await linked(early)).toBeNull();
      const enrolment = await add('enrolments', { person_id: Number(mia), course_id: Number(course) });
      await s.jobs();
      expect(await linked(early)).toBe(enrolment);
      expect(Number(await one('enrolments', enrolment, 'lessons_done'))).toBe(1);
      // Written with the enrolment there: linked at once, whatever link the writer sent.
      const later = await add('progress', { person_id: Number(mia), lesson_id: Number(hola), enrolment_id: 999 });
      expect(await linked(later)).toBe(enrolment);
      expect(Number(await one('enrolments', enrolment, 'lessons_done'))).toBe(2);
      // Moved to another lesson of another course, with no enrolment there: no link, and the count goes down.
      expect(said(await s.change('owner', 'progress', later, { lesson_id: Number(ciao) }))).toBe('ok');
      expect(await linked(later)).toBeNull();
      expect(Number(await one('enrolments', enrolment, 'lessons_done'))).toBe(1);
      // The enrolment moves to the other course: the progress that no longer matches lets go, the one that does links.
      expect(said(await s.change('owner', 'enrolments', enrolment, { course_id: Number(other) }))).toBe('ok');
      await s.jobs();
      expect(await linked(early)).toBeNull();
      expect(await linked(later)).toBe(enrolment);
      expect(Number(await one('enrolments', enrolment, 'lessons_done'))).toBe(1);
    });

    it('copies a person\'s first name and initial onto their posts, in step with their name, and erased with it', async () => {
      const post = await add('posts', { person_id: Number(mia), body: 'Hola!' });
      expect(await one('people', mia, 'short_name')).toBe('Mia K.');
      expect(await one('posts', post, 'author_name')).toBe('Mia K.');
      expect(said(await s.change('owner', 'people', mia, { name: 'Mia Nowak' }))).toBe('ok');
      expect(await one('people', mia, 'short_name')).toBe('Mia N.');
      expect(await one('posts', post, 'author_name')).toBe('Mia N.');
      // Erased: the name goes, and so does every copy of its short form.
      expect(said(await s.change('owner', 'people', mia, { name: null }))).toBe('ok');
      expect(await one('people', mia, 'short_name')).toBeNull();
      expect(await one('posts', post, 'author_name')).toBeNull();
    });
  });
}

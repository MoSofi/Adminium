// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A ROW ISSUED WHEN A TOTAL MOVES IT, through the whole server on every
 * engine. A learner's progress is saved; the enrolment counts its lessons
 * reached (a rollup), a formula says whether that is all of them, and a
 * certificate is issued when it is: nobody wrote the enrolment. The formula
 * is announced, so the settle tells its move once the save has committed,
 * and the issue hears it. A watcher of a total nothing tells of (the formula
 * not announced, or the rollup itself) would wait for ever: refused where it
 * is written, for an issue, an outbox producer and a rule alike.
 */
import { WORD_FLOORS, validateManifest } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.20' }));

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, nullable = false) => ({ ref, type: 'text', maxLength: 120, nullable });
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, nullable });

function app(announce = true): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'totapp',
    name: 'School',
    version: '1.0.0',
    publisher: { id: 'local', name: 'Made here' },
    license: 'AGPL-3.0-only',
    description: { key: 'd', fallback: 'School.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: WORD_FLOORS['issues'] },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'people', keyField: 'name', columns: [id, text('name')] },
        { ref: 'courses', keyField: 'title', columns: [id, text('title')] },
        {
          ref: 'enrolments',
          columns: [
            id,
            fk('person_id', 'people'),
            fk('course_id', 'courses'),
            { ref: 'lessons_of', type: 'int', default: 2 },
            { ref: 'lessons_done', type: 'int', nullable: true, rules: { rollup: { from: 'progress', via: 'enrolment_id', count: true, where: { column: 'reached', eq: 1 } } } },
            { ref: 'complete', type: 'int', nullable: true, rules: { formula: { if: [{ gte: [{ coalesce: ['lessons_done', 0] }, { coalesce: ['lessons_of', 1] }] }, 1, 0] }, ...(announce ? { announce: true } : {}) } },
          ],
        },
        {
          ref: 'progress',
          columns: [
            id,
            fk('enrolment_id', 'enrolments'),
            text('lesson'),
            { ref: 'seconds', type: 'int', default: 0 },
            { ref: 'reached', type: 'int', rules: { formula: { if: [{ gte: [{ coalesce: ['seconds', 0] }, 60] }, 1, 0] } } },
          ],
        },
        {
          ref: 'certificates',
          columns: [
            id,
            { ref: 'code', type: 'text', maxLength: 16, unique: true, rules: { code: { prefix: 'CRT-', length: 10 } } },
            fk('person_id', 'people'),
            fk('enrolment_id', 'enrolments', true),
            text('title'),
          ],
        },
      ],
    },
    issues: [
      {
        key: 'certificate',
        when: { table: 'enrolments', column: 'complete', to: [1] },
        make: 'certificates',
        link: 'enrolment_id',
        values: { person_id: { from: 'person_id' }, title: { from: 'course_id.title' } },
      },
    ],
    roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@people:read', 'page:@tot-people:view'] }],
    pages: [{ ref: 'tot-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

const issuesOf = (doc: Doc): string[] => {
  const result = validateManifest({ ...doc, publisher: { id: 'adminium', name: 'Adminium' } });
  return result.ok ? [] : result.issues.map((issue) => `${String(issue.path)}: ${issue.message}`);
};

describe('a watcher of a total nothing tells of', () => {
  const untold = (column: string) => `"enrolments.${column}" moves when a total Adminium settles after a save, and nothing is told of that move: watch a formula column over the total that carries "announce": true`;

  it('is refused for an issue: on the formula over the total when it is not announced, and on the total itself', () => {
    expect(issuesOf(app())).toEqual([]);
    expect(issuesOf(app(false))).toEqual([`issues.0.when.column: ${untold('complete')}`]);
    const onTotal = app();
    (onTotal['issues'] as Doc[])[0]!['when'] = { table: 'enrolments', column: 'lessons_done', to: [2] };
    expect(issuesOf(onTotal)).toEqual([`issues.0.when.column: ${untold('lessons_done')}`]);
  });

  it('is refused for an outbox producer listening for a change, and for a rule', () => {
    const mailed = (announce: boolean, change: Doc): Doc => {
      const doc = app(announce);
      const at = (ref: string, nullable = true) => ({ ref, type: 'timestamptz', nullable });
      (doc['requiredSchema'] as { tables: Doc[] }).tables.push({
        ref: 'outbox',
        columns: [id, text('kind'), text('status'), text('to_address', true), at('due_at'), at('sent_at'), text('error', true), fk('enrolment_id', 'enrolments', true), fk('person_id', 'people', true)],
      });
      return {
      ...doc,
      issues: undefined,
      outbox: {
        table: 'outbox',
        columns: { kind: 'kind', status: 'status', to: 'to_address', due: 'due_at', sentAt: 'sent_at', error: 'error' },
        recipient: { via: 'person_id', table: 'people', email: 'name', name: 'name' },
        kinds: { done: 'totapp-done' },
        producers: [{ kind: 'done', link: 'enrolment_id', onChange: { table: 'enrolments', ...change } }],
      },
      };
    };
    const producerSaid = (announce: boolean, change: Doc) => issuesOf(mailed(announce, change)).filter((issue) => issue.includes('settles after a save'));
    expect(producerSaid(false, { column: 'complete', to: [1] })).toEqual([`outbox.producers.0.onChange.column: ${untold('complete')}`]);
    expect(producerSaid(true, { column: 'complete', to: [1] })).toEqual([]);
    expect(producerSaid(true, { columns: ['lessons_of', 'lessons_done'], changed: true })).toEqual([`outbox.producers.0.onChange.columns.1: ${untold('lessons_done')}`]);
    const ruled = (announce: boolean): Doc => ({
      ...app(announce),
      issues: undefined,
      automations: [
        {
          key: 'done',
          name: { 'en-US': 'Done' },
          enabled: false,
          trigger: { kind: 'record', event: 'updated', table: 'enrolments', changedColumn: 'complete' },
          graph: { version: 1, nodes: [{ id: 't', kind: 'trigger', title: 'When' }, { id: 'n', kind: 'action', title: 'Tell', action: { kind: 'notification', to: { roles: ['clerk'] }, title: { 'en-US': 'Done' } } }] },
        },
      ],
    });
    expect(issuesOf(ruled(false)).filter((issue) => issue.includes('settles after a save'))).toEqual([`automations.0.trigger.changedColumn: ${untold('complete')}`]);
    expect(issuesOf(ruled(true)).filter((issue) => issue.includes('settles after a save'))).toEqual([]);
  });
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a certificate issued when a total completes the enrolment [${dialect}]`, () => {
    let s: WholeServer;
    let enrolment = '';
    const add = async (ref: string, values: Doc): Promise<string> => {
      const res = await s.make('owner', ref, values);
      expect(said(res), res.body).toBe('ok');
      return String((res.json() as { data: { id: unknown } }).data.id);
    };
    const quoted = (ref: string) => {
      const bare = s.t(ref).split('.').pop()!;
      return dialect === 'postgres' ? `"${s.t(ref).split('.')[0]!}"."${bare}"` : bare;
    };
    const certificates = () => s.rows(`SELECT enrolment_id, title FROM ${quoted('certificates')} ORDER BY id`);
    const done = async () => (await s.rows(`SELECT lessons_done, complete FROM ${quoted('enrolments')} WHERE id = ${enrolment}`))[0]!;

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), {});
      const maya = await add('people', { name: 'Maya' });
      const course = await add('courses', { title: 'Teen B1' });
      enrolment = await add('enrolments', { person_id: Number(maya), course_id: Number(course) });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('issues one once the learner’s progress completes the enrolment, though nobody wrote it', async () => {
      const first = await add('progress', { enrolment_id: Number(enrolment), lesson: 'Hola', seconds: 90 });
      await s.jobs();
      expect(Number((await done())['complete'])).toBe(0);
      expect(await certificates()).toEqual([]);
      await add('progress', { enrolment_id: Number(enrolment), lesson: 'Adiós', seconds: 75 });
      await s.jobs();
      expect([Number((await done())['lessons_done']), Number((await done())['complete'])]).toEqual([2, 1]);
      const made = await certificates();
      expect(made).toHaveLength(1);
      expect(made[0]).toMatchObject({ title: 'Teen B1' });
      expect(Number(made[0]!['enrolment_id'])).toBe(Number(enrolment));
      // A lesson taken back and given again: complete again, still one.
      expect(said(await s.change('owner', 'progress', first, { seconds: 0 }))).toBe('ok');
      expect(Number((await done())['complete'])).toBe(0);
      expect(said(await s.change('owner', 'progress', first, { seconds: 120 }))).toBe('ok');
      await s.jobs();
      expect(await certificates()).toHaveLength(1);
    });

    it('refuses a rule made by hand that waits on a total nobody tells of, and takes one on the announced formula', async () => {
      const rule = (changedColumn: string) =>
        s.send('owner', 'POST', '/api/v1/automations', {
          name: `When ${changedColumn} moves`,
          connectionId: s.connectionId,
          trigger: { kind: 'record', connectionId: s.connectionId, table: s.t('enrolments'), event: 'updated', changedColumn },
          graph: { version: 1, nodes: [{ id: 't', kind: 'trigger', title: 'When' }] },
          enabled: false,
        });
      const onTotal = await rule('lessons_done');
      expect(onTotal.statusCode, onTotal.body).toBe(422);
      expect(onTotal.body).toContain('moves when a total Adminium settles after a save');
      const onAnnounced = await rule('complete');
      expect(onAnnounced.statusCode, onAnnounced.body).toBe(201);
    });
  });
}

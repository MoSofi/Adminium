// SPDX-License-Identifier: AGPL-3.0-only
/**
 * AN ATTEMPT HAS ONE DOOR (plan 92, LA5): the quiz door makes and moves it.
 *
 * The gate alone: every origin but the quiz door and an app's own rows is
 * refused a create or a delete of an attempt, and a change of a column the
 * `quiz` word holds; staff move the state only into the word's `staffMoves`;
 * the app's other columns, and every other table, change as usual.
 *
 * Then on a whole server, each engine: the install stores `table.quiz` with
 * the word's columns against the real table; the app's sample attempts come
 * in; the Super Admin's own hand cannot make, score, restart or delete an
 * attempt, through any data route; a void goes through.
 */
import { overridesRepo } from '@adminium/meta';
import { quizDoorColumns, validateManifest, type AppManifest } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { schoolManifest } from '../../../packages/manifest/test/quiz-fixture.js';
import { ruleDecidedColumns } from '../src/crud/decided-columns.js';
import type { WriteContext, WriteOrigin } from '../src/crud/write-context.js';
import { refuseQuizWrite, type QuizGateTarget } from '../src/quizzes/gate.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

// The quiz word's floor: this server is the release that brings it.
vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.16' }));

const parsed = (doc: Record<string, unknown>): AppManifest => {
  const result = validateManifest(doc);
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.manifest as AppManifest;
};
const school = parsed(schoolManifest());
const word = school.requiredSchema.tables.find((table) => table.ref === 'attempts')!.quiz!;
const columns = quizDoorColumns(word);
const attempts: QuizGateTarget = { table: { id: 'main.attempts', table: { quiz: { columns: [...columns], state: 'state', staffMoves: ['graded', 'void'] } } } };
const plain: QuizGateTarget = { table: { id: 'main.grades', table: {} } };
const by = (origin: WriteOrigin, stamps?: 'left-out'): Pick<WriteContext, 'origin' | 'stamps'> => ({ origin, stamps });
const answer = (run: () => void): string => {
  try {
    run();
    return 'through';
  } catch (error) {
    return (error as { code?: string }).code ?? 'threw';
  }
};
const EVERY_OTHER = ['dashboard', 'bulk', 'undo', 'public', 'automation', 'hook', 'action', 'ledger', 'payment', 'leave', 'desk', 'membership', 'shipping'] as const;
const HELD = { id: 1, state: 'handed_in', handed_in_at: '2026-12-01T09:15:00.000Z', score: '3.00', score_of: '4.00', n: 1, started_at: '2026-12-01T09:00:00.000Z', copy_hash: 'a'.repeat(64) };

describe('the gate', () => {
  it('names every column the word holds, and nothing else of the table', () => {
    for (const column of ['assignment_id', 'person_id', 'n', 'state', 'started_at', 'ends_at', 'handed_in_at', 'score', 'score_of', 'copy_hash', 'answers', 'response_id', 'passed', 'essay_waiting', 'extra_time', 'course_id']) {
      expect(columns, column).toContain(column);
    }
    expect(columns).not.toContain('id');
  });

  it('leaves every other table alone', () => {
    for (const origin of [...EVERY_OTHER, 'import', 'quiz'] as const) {
      for (const action of ['create', 'delete'] as const) expect(answer(() => refuseQuizWrite(plain, by(origin), { action }))).toBe('through');
    }
  });

  it("lets the quiz door and an app's own rows through", () => {
    for (const action of ['create', 'delete'] as const) {
      expect(answer(() => refuseQuizWrite(attempts, by('quiz'), { action }))).toBe('through');
      expect(answer(() => refuseQuizWrite(attempts, by('import'), { action }))).toBe('through');
    }
    expect(answer(() => refuseQuizWrite(attempts, by('quiz'), { action: 'update', values: [{ score: '4.00', state: 'scored' }], stored: [HELD] }))).toBe('through');
  });

  it("refuses a create or a delete by anyone else, a person's file and an undo included", () => {
    for (const action of ['create', 'delete'] as const) {
      expect(answer(() => refuseQuizWrite(attempts, by('import', 'left-out'), { action }))).toBe('QUIZ_DOOR_ONLY');
      for (const origin of EVERY_OTHER) expect(answer(() => refuseQuizWrite(attempts, by(origin), { action })), origin).toBe('QUIZ_DOOR_ONLY');
    }
    expect(answer(() => refuseQuizWrite(attempts, by('undo'), { action: 'create' }))).toBe('QUIZ_DOOR_ONLY');
  });

  it('refuses a change of a held column, and names it; a value the row already holds goes through', () => {
    let details: unknown;
    try {
      refuseQuizWrite(attempts, by('dashboard'), { action: 'update', values: [{ score: '4.00', n: 1 }], stored: [HELD] });
    } catch (error) {
      details = (error as { details?: unknown }).details;
    }
    expect(details).toEqual({ table: 'main.attempts', columns: ['score'] });
    expect(answer(() => refuseQuizWrite(attempts, by('dashboard'), { action: 'update', values: [{ score: '3.00', n: 1 }], stored: [HELD] }))).toBe('through');
    for (const origin of EVERY_OTHER) {
      for (const values of [{ score_of: '10.00' }, { started_at: '2026-12-02T09:00:00.000Z' }, { copy_hash: 'b'.repeat(64) }, { n: 2 }, { person_id: 9 }, { handed_in_at: null }]) {
        expect(answer(() => refuseQuizWrite(attempts, by(origin), { action: 'update', values: [values], stored: [HELD] })), `${origin} ${JSON.stringify(values)}`).toBe('QUIZ_DOOR_ONLY');
      }
    }
  });

  it("lets staff move the state only into the word's own moves", () => {
    expect(answer(() => refuseQuizWrite(attempts, by('dashboard'), { action: 'update', values: [{ state: 'void' }], stored: [HELD] }))).toBe('through');
    expect(answer(() => refuseQuizWrite(attempts, by('bulk'), { action: 'update', values: [{ state: 'graded' }], stored: [HELD] }))).toBe('through');
    for (const state of ['open', 'handed_in', 'scored']) {
      expect(answer(() => refuseQuizWrite(attempts, by('dashboard'), { action: 'update', values: [{ state }], stored: [{ ...HELD, state: 'void' }] })), state).toBe('QUIZ_DOOR_ONLY');
    }
    // A move into a staff state does not carry a score with it.
    expect(answer(() => refuseQuizWrite(attempts, by('dashboard'), { action: 'update', values: [{ state: 'void', score: '0.00' }], stored: [HELD] }))).toBe('QUIZ_DOOR_ONLY');
  });

  it('fails closed with no stored row to compare with', () => {
    expect(answer(() => refuseQuizWrite(attempts, by('dashboard'), { action: 'update', values: [{ score: '3.00' }] }))).toBe('QUIZ_DOOR_ONLY');
  });

  it('marks the held columns as decided by a rule', () => {
    const decided = ruleDecidedColumns({ id: 'main.attempts', quiz: { columns: ['score', 'copy_hash'], state: 'state', staffMoves: ['void'] } } as never, { tables: [], relations: [] } as never);
    for (const column of ['score', 'copy_hash']) expect([...decided], column).toContain(column);
  });
});

const SAMPLE = {
  format: 'adminium.sample/1',
  app: 'school',
  tables: [
    { ref: 'students', rows: [{ id: 1, name: 'Robin', email: 'robin@example.com' }] },
    { ref: 'courses', rows: [{ id: 1, title: 'French A1' }] },
    { ref: 'assignments', rows: [{ id: 1, course_id: '1', title: 'Unit 3 check', kind: 'quiz', attempts: 2, minutes: 20, reveal: 'after_close' }] },
    {
      ref: 'attempts',
      rows: [{ id: 1, assignment_id: '1', course_id: '1', person_id: '1', n: 1, started_at: '2026-12-01T09:00:00.000Z', ends_at: '2026-12-01T09:20:00.000Z', handed_in_at: '2026-12-01T09:15:00.000Z', state: 'scored', score: '3.00', score_of: '4.00' }],
    },
  ],
};

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`an attempt's one door [${dialect}]`, () => {
    let s: WholeServer;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const count = async (ref: string): Promise<number> => Number((await s.rows(`SELECT COUNT(*) AS n FROM ${real(ref)}`))[0]!['n']);
    const url = (ref: string, rest = '') => `/api/v1/data/${s.connectionId}/${s.t(ref)}${rest}`;
    const code = (reply: { body: string }): string | undefined => (JSON.parse(reply.body) as { error?: { code?: string } }).error?.code;
    const refused = (reply: { statusCode: number; body: string }) => {
      expect(reply.statusCode, reply.body).toBe(403);
      expect(code(reply), reply.body).toBe('QUIZ_DOOR_ONLY');
    };
    const held = async () => (await s.rows(`SELECT state, score, n FROM ${real('attempts')} WHERE id = 1`)).map((row) => [row['state'], Number(row['score']), Number(row['n'])]);

    beforeAll(async () => {
      s = await wholeServer(dialect, schoolManifest({ sampleData: { file: 'seeds/school.json' } }), { files: { 'seeds/school.json': JSON.stringify(SAMPLE) } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it("stores the quiz word against the table's real name", async () => {
      const stored = (await overridesRepo(s.meta).listForConnection(s.connectionId)).filter((row) => row.op === 'table.quiz');
      expect(stored.map((row) => row.tableName)).toEqual([s.t('attempts')]);
      const value = stored[0]!.value as { columns: string[]; state: string; staffMoves: string[] };
      expect(value.state).toBe('state');
      expect(value.staffMoves).toEqual(['graded', 'void']);
      expect([...value.columns].sort()).toEqual([...columns].sort());
    });

    it("loads the app's sample attempts as they are", async () => {
      const queued = await s.send('owner', 'POST', '/api/v1/apps/school/sample-data', {});
      expect(said(queued), queued.body).toBe('ok');
      await s.jobs();
      expect(await count('attempts')).toBe(1);
      expect(await held()).toEqual([['scored', 3, 1]]);
    });

    it("refuses the Super Admin's own hand on an attempt, through every data route", async () => {
      refused(await s.make('owner', 'attempts', { assignment_id: '1', course_id: '1', person_id: '1', n: 2, started_at: '2026-12-02T09:00:00.000Z', state: 'open' }));
      refused(await s.change('owner', 'attempts', 1, { score: '4.00' }));
      refused(await s.change('owner', 'attempts', 1, { state: 'open' }));
      refused(await s.change('owner', 'attempts', 1, { n: 2 }));
      refused(await s.send('owner', 'DELETE', url('attempts', '/1')));
      refused(await s.send('owner', 'DELETE', url('attempts', '/1?confirm=true')));
      refused(await s.send('owner', 'POST', url('attempts', '/bulk'), { action: 'delete', ids: [1] }));
      refused(await s.send('owner', 'POST', url('attempts', '/bulk'), { action: 'update', ids: [1], values: { score: '4.00' } }));
      const changes = await s.send('owner', 'POST', url('attempts', '/one-by-one'), { ids: [1], values: { score_of: '10.00' } });
      expect(JSON.stringify(changes.json()), changes.body).toContain('QUIZ_DOOR_ONLY');
      expect(await held()).toEqual([['scored', 3, 1]]);
      expect(await count('attempts')).toBe(1);
    });

    it('lets staff void an attempt', async () => {
      const voided = await s.change('owner', 'attempts', 1, { state: 'void' });
      expect(voided.statusCode, voided.body).toBe(200);
      expect(await held()).toEqual([['void', 3, 1]]);
    });

    it("leaves the app's other tables to the staff", async () => {
      const graded = await s.make('owner', 'grades', { course_id: '1', person_id: '1', attempt_id: '1', mark: '3.50' });
      expect(graded.statusCode, graded.body).toBe(201);
    });
  });
}

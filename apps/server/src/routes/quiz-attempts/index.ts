// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A STUDENT'S GO AT A QUIZ, FOR THE PERSON WHO GRADES IT (plan 92, LA5):
 *
 *   GET /quiz-attempts/:connectionId/:table/:id          the go as drawn: each question, the answer, its worth
 *                                                         and points, the right answer the scorer marks by, and
 *                                                         which wait for a person's points
 *   PUT /quiz-attempts/:connectionId/:table/:id/grades   points for the questions a person grades (an essay)
 *
 * `:table` is an app's attempts table (the one its `quiz` word is on), `:id`
 * the go's key. Both are a signed-in person's who may change that row: the
 * table's update grant, and the row inside their update reach. An app gives
 * a teacher that reach where their listing on the course says they grade
 * (`rows.update: { reach: "own", listedWhile: … }`). Never an API key; anyone
 * else is answered as if the go were not there.
 *
 * The points are kept in the engine's store with the go's copy; the score,
 * the pass and the move to graded are written by the quiz door, whose
 * columns no other writer changes. The audit log keeps who gave which points.
 */
import type { MetaDb } from '@adminium/meta';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import type { AddOnInstalls } from '../../apps/table-ref.js';
import { audited } from '../../audit/coverage.js';
import type { ConnectionManager } from '../../connections/manager.js';
import type { Row } from '../../crud/mask.js';
import { fetchByPk, parseRecordId, pkLabel } from '../../crud/records.js';
import { rowLimitContextOf } from '../../crud/row-limit-context.js';
import { fetchVisible } from '../../crud/row-limit.js';
import type { RecordWriteService } from '../../crud/write-service.js';
import { ForbiddenError, NotFoundError } from '../../errors.js';
import { getPrincipal } from '../../rbac/principal.js';
import { createQuizDoor, type QuizAt } from '../../quizzes/door.js';
import { quizOfAttempts } from '../../quizzes/word.js';
import { factsViewFor } from '../pages/column-facts.js';

export interface QuizAttemptRoutesDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  writes: RecordWriteService;
  installs: () => Promise<AddOnInstalls>;
  now?: () => number;
}

const params = z.object({ connectionId: z.string().min(1).max(200), table: z.string().min(1).max(300), id: z.string().min(1).max(200) });
const attempt = z.object({ n: z.number().int(), state: z.string(), startedAt: z.string().nullable(), endsAt: z.string().nullable(), handedInAt: z.string().nullable() });
const markingReply = z.object({
  data: z.object({
    attempt,
    score: z.number().nullable(),
    scoreOf: z.number().nullable(),
    passed: z.boolean().nullable(),
    /** The questions that wait for a person's points. */
    waiting: z.array(z.string()),
    questions: z.array(
      z.object({
        /** The question as the go was drawn it. */
        question: z.unknown(),
        answer: z.unknown(),
        worth: z.number(),
        /** Its points: the scorer's, or a person's; null while it waits. */
        got: z.number().nullable(),
        /** A person grades it. */
        byHand: z.boolean(),
        /** The right answer the scorer marks by; null for one a person grades. */
        right: z.unknown(),
      }),
    ),
  }),
});
const gradesBody = z.object({ points: z.record(z.string().min(1).max(64), z.number()).refine((points) => Object.keys(points).length >= 1 && Object.keys(points).length <= 60, 'one to 60 questions') }).strict();

export function quizAttemptRoutes(deps: QuizAttemptRoutesDeps): FastifyPluginAsyncZod {
  return async (app) => {
    const door = createQuizDoor({ meta: deps.meta, writes: deps.writes, app: app as unknown as FastifyInstance });
    const now = deps.now ?? Date.now;

    /** The go the route names, in the reader's reach for a change; a 404 for everything else. */
    const goInReach = async (request: FastifyRequest, wanted: z.infer<typeof params>): Promise<{ at: QuizAt; row: Row }> => {
      const gone = () => new NotFoundError('No such go.', { connectionId: wanted.connectionId, table: wanted.table, id: wanted.id });
      if (getPrincipal(request)?.kind !== 'user') throw new ForbiddenError('A go is graded by a person, never by a key.');
      const view = await factsViewFor(deps.meta, wanted.connectionId);
      if (view === null) throw gone();
      const setup = await quizOfAttempts(deps.meta, await deps.installs(), view, wanted.table);
      if (setup === null || setup.attempts.primaryKey.length !== 1) throw gone();
      if (!(await request.can(`table:${wanted.connectionId}:${setup.attempts.id}:update`))) throw gone();
      let pk: Row;
      try {
        pk = parseRecordId(setup.attempts, wanted.id);
      } catch {
        throw gone();
      }
      const { db, dialect } = await deps.manager.data(wanted.connectionId);
      const limits = await rowLimitContextOf(deps.meta, await app.rbac.resolve(request), wanted.connectionId, view.model);
      const row = limits === null ? await fetchByPk(db, setup.attempts, pk) : await fetchVisible(limits, db, setup.attempts, pk, 'update');
      if (row === undefined) throw gone();
      const host = setup.host.primaryKey.length === 1 ? await fetchByPk(db, setup.host, { [setup.host.primaryKey[0]!]: row[setup.word.host] }) : undefined;
      if (host === undefined) throw gone();
      return { at: { connectionId: wanted.connectionId, db, dialect, view, setup, hostRow: host, person: row[setup.word.person], sessionEnds: null, now: now() }, row };
    };

    app.get(
      '/quiz-attempts/:connectionId/:table/:id',
      { preHandler: app.requireAuth, config: { audit: audited('rbac') }, schema: { params, response: { 200: markingReply } } },
      async (request, reply) => {
        const { at, row } = await goInReach(request, request.params);
        return reply.send({ data: await door.marking(at, row) });
      },
    );

    app.put(
      '/quiz-attempts/:connectionId/:table/:id/grades',
      { preHandler: app.requireAuth, config: { audit: audited('rbac') }, schema: { params, body: gradesBody, response: { 200: markingReply } } },
      async (request, reply) => {
        const { at, row } = await goInReach(request, request.params);
        const before = row[at.setup.word.score] ?? null;
        const graded = await door.grade(at, row, request.body.points);
        const table = at.setup.attempts;
        const pk = { [table.primaryKey[0]!]: row[table.primaryKey[0]!] };
        // Who gave which points, and the score before and after.
        await app.rbac.audit(request, {
          category: 'data',
          action: 'quiz.graded',
          connectionId: at.connectionId,
          entity: { connectionId: at.connectionId, table: table.id, pk, label: pkLabel(table, pk) },
          changes: { before: { score: before }, after: { score: graded[at.setup.word.score] ?? null, points: request.body.points } },
        });
        return reply.send({ data: await door.marking(at, graded) });
      },
    );
  };
}

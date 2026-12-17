// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE QUIZ DOOR ON AN APP'S PAGE (plan 92, LA4): a student's goes at the quiz
 * a host row holds (a lesson's quiz), through their own session.
 *
 *   GET  /public/records/:ref/:id/quiz                          the rules, their goes, whether one may start
 *   POST /public/records/:ref/:id/quiz/attempts                 start one (or answer the open one)
 *   GET  /public/records/:ref/:id/quiz/attempts/:n              its questions as drawn, its saved answers, its end
 *   PUT  /public/records/:ref/:id/quiz/attempts/:n/answers      save answers until its end
 *   POST /public/records/:ref/:id/quiz/attempts/:n/hand-in      hand it in: scored, once
 *   GET  /public/records/:ref/:id/quiz/attempts/:n/result       score, pass, and by the reveal rule the answers
 *
 * `:ref/:id` is the host row as the session reads it: whatever gates its
 * entry gates the quiz. Only a session that signed in on the people's
 * table and proved the mailbox: never a row's own link, never one that only
 * found the person. Anything else, a host with no quiz, another's go: the
 * one 404 an unknown row gets. The key never goes out; the door is
 * `quizzes/door.ts`.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import type { AddOnInstalls } from '../../apps/table-ref.js';
import { audited, auditExempt } from '../../audit/coverage.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import type { Row } from '../../crud/mask.js';
import type { Dialect } from '@adminium/engine';
import type { RecordWriteService } from '../../crud/write-service.js';
import type { PublicSessionContext } from '../../public-api/claim.js';
import type { PublicLimit } from '../../public-api/limiter.js';
import type { ResolvedKey } from '../../public-api/resolve.js';
import { createQuizDoor, QuizRefused, type QuizAt } from '../../quizzes/door.js';
import { quizOfHost } from '../../quizzes/word.js';
import type { MetaDb } from '@adminium/meta';
import type { Kysely } from 'kysely';
import type { SourceDatabase } from '../../connections/manager.js';
import { publicErrorReply, publicRecordParams, type PublicErrorCode } from './schema.js';

type Ok = { key: ResolvedKey; session: PublicSessionContext | null };

/** The host row as the session reads it, with where it was read. */
export interface QuizHostRead {
  row: Row;
  table: ResolvedTable;
  view: SnapshotView;
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
}

/** The person a proved session is, on the people's table it signed in on. */
export interface QuizPerson {
  table: ResolvedTable;
  row: Row;
  /** When the session ends at the latest, whatever it is used for; null when unknown. */
  sessionEnds: number | null;
}

export interface QuizPublicDeps {
  meta: MetaDb;
  writes: RecordWriteService;
  installs(): Promise<AddOnInstalls>;
  gate(request: FastifyRequest, reply: FastifyReply, limit: PublicLimit): Promise<Ok | null>;
  fail(reply: FastifyReply, status: number, code: PublicErrorCode, message: string, params?: Record<string, unknown>): FastifyReply;
  preflight(request: FastifyRequest, reply: FastifyReply): Promise<null>;
  /** The host row as the session reads it; null once it has replied (not there, not theirs). */
  hostRow(request: FastifyRequest, reply: FastifyReply, ok: Ok, ref: string, id: string): Promise<QuizHostRead | null>;
  /** The person of a signed-in session that proved the mailbox; null once it has replied. */
  person(request: FastifyRequest, reply: FastifyReply, ok: Ok): Promise<QuizPerson | null>;
  now?: () => number;
  random?: () => number;
}

const errors = { 400: publicErrorReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 409: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply };
const attemptParams = publicRecordParams.extend({ n: z.coerce.number().int().min(1).max(10_000) });
const answersBody = z.object({ answers: z.record(z.string().max(64), z.unknown()) }).strict();
const handInBody = z.object({ answers: z.record(z.string().max(64), z.unknown()).optional() }).strict();

const attemptReply = z.object({ n: z.number(), state: z.string(), startedAt: z.string().nullable(), endsAt: z.string().nullable(), handedInAt: z.string().nullable() });
const quizStateReply = z.object({
  data: z.object({
    attempts: z.number(),
    used: z.number(),
    minutes: z.number().nullable(),
    opensAt: z.string().nullable(),
    closesAt: z.string().nullable(),
    reveal: z.string(),
    goes: z.array(attemptReply),
    open: z.number().nullable(),
    start: z.boolean(),
    why: z.string().nullable(),
  }),
});
const startReply = z.object({ data: z.object({ attempt: attemptReply }) });
const questionsReply = z.object({ data: z.object({ attempt: attemptReply, questions: z.array(z.unknown()), answers: z.record(z.string(), z.unknown()) }) });
const savedReply = z.object({ data: z.object({ savedAt: z.string() }) });
const resultReply = z.object({
  data: z.object({
    attempt: attemptReply,
    score: z.number().nullable(),
    scoreOf: z.number().nullable(),
    passed: z.boolean().nullable(),
    waiting: z.boolean(),
    revealed: z.boolean(),
    questions: z.array(z.object({ id: z.string(), answer: z.unknown(), worth: z.number(), got: z.number().nullable(), right: z.unknown() })).nullable(),
  }),
});

/** What a refusal says, by why: the page shows it in the reader's language by `params.reason`. */
const REFUSED: Record<string, string> = {
  'not-open': 'This quiz is not open yet.',
  closed: 'This quiz is closed.',
  'no-tries': 'You have used every try at this quiz.',
  unavailable: 'This quiz cannot be taken right now.',
  'time-up': 'The time for this go is up.',
  'sign-in-again': 'Sign in again before you start: your session ends before the quiz does.',
  'not-open-attempt': 'This go is handed in already.',
};

export function registerQuizPublic(app: FastifyInstance, deps: QuizPublicDeps): void {
  const { fail, preflight } = deps;
  const now = deps.now ?? Date.now;
  const door = createQuizDoor({ meta: deps.meta, writes: deps.writes, app, ...(deps.random === undefined ? {} : { random: deps.random }) });
  const notFound = (reply: FastifyReply) => fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
  const refused = (reply: FastifyReply, error: unknown) => {
    if (error instanceof QuizRefused) return fail(reply, 409, 'PUBLIC_QUIZ_REFUSED', REFUSED[error.reason] ?? 'Refused.', { reason: error.reason });
    throw error;
  };

  /** The person's quiz on the host row, or null once it has replied. The person first: no read for a stranger. */
  const quizAt = async (request: FastifyRequest, reply: FastifyReply, params: { ref: string; id: string }, limit: PublicLimit): Promise<QuizAt | null> => {
    const ok = await deps.gate(request, reply, limit);
    if (ok === null) return null;
    if (ok.key.managedBy === null || ok.key.requiresStaff !== null || ok.session === null) {
      notFound(reply);
      return null;
    }
    const person = await deps.person(request, reply, ok);
    if (person === null) return null;
    const host = await deps.hostRow(request, reply, ok, params.ref, params.id);
    if (host === null) return null;
    const setup = await quizOfHost(deps.meta, await deps.installs(), host.view, ok.key.managedBy, host.table.id);
    // A quiz's goes are of the people its person link names: a session on another table takes none.
    if (setup === null || setup.people.id !== person.table.id || person.table.primaryKey.length !== 1) {
      notFound(reply);
      return null;
    }
    return {
      connectionId: ok.key.connectionId,
      db: host.db,
      dialect: host.dialect,
      view: host.view,
      timezone: ok.key.scope.timezone,
      setup,
      hostRow: host.row,
      person: person.row[person.table.primaryKey[0]!],
      sessionEnds: person.sessionEnds,
      now: now(),
    };
  };
  const attemptAt = async (request: FastifyRequest, reply: FastifyReply, params: { ref: string; id: string; n: number }, limit: PublicLimit, settle = true) => {
    const at = await quizAt(request, reply, params, limit);
    if (at === null) return null;
    const row = await door.attempt(at, params.n, settle);
    if (row === null) {
      notFound(reply);
      return null;
    }
    return { at, row };
  };

  for (const path of ['/public/records/:ref/:id/quiz', '/public/records/:ref/:id/quiz/attempts', '/public/records/:ref/:id/quiz/attempts/:n', '/public/records/:ref/:id/quiz/attempts/:n/answers', '/public/records/:ref/:id/quiz/attempts/:n/hand-in', '/public/records/:ref/:id/quiz/attempts/:n/result']) {
    app.options(path, { schema: { hide: true } }, preflight);
  }

  app.get<{ Params: z.infer<typeof publicRecordParams> }>(
    '/public/records/:ref/:id/quiz',
    { config: { rateLimitBucket: 'public', audit: auditExempt("Reads a quiz's rules and the person's own goes; a go left open past its time is handed in through the write service, which audits it.") }, schema: { params: publicRecordParams, response: { 200: quizStateReply, ...errors } } },
    async (request, reply) => {
      const at = await quizAt(request, reply, request.params, 'public-read');
      if (at === null) return reply;
      const state = await door.state(at);
      const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());
      return reply.send({
        data: {
          attempts: state.rules.attempts,
          used: state.used,
          minutes: state.rules.minutes,
          opensAt: iso(state.rules.opensAt),
          closesAt: iso(state.rules.closesAt),
          reveal: state.rules.reveal,
          goes: state.attempts,
          open: state.open,
          start: state.start,
          why: state.why,
        },
      });
    },
  );

  app.post<{ Params: z.infer<typeof publicRecordParams> }>(
    '/public/records/:ref/:id/quiz/attempts',
    { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { params: publicRecordParams, response: { 200: startReply, 201: startReply, ...errors } } },
    async (request, reply) => {
      const at = await quizAt(request, reply, request.params, 'public-write');
      if (at === null) return reply;
      try {
        const started = await door.start(at);
        return reply.code(started.made ? 201 : 200).send({ data: { attempt: started.attempt } });
      } catch (error) {
        return refused(reply, error);
      }
    },
  );

  app.get<{ Params: z.infer<typeof attemptParams> }>(
    '/public/records/:ref/:id/quiz/attempts/:n',
    { config: { rateLimitBucket: 'public', audit: auditExempt("Reads the person's own go: its questions without their key, and the answers they saved.") }, schema: { params: attemptParams, response: { 200: questionsReply, ...errors } } },
    async (request, reply) => {
      const found = await attemptAt(request, reply, request.params, 'public-read');
      if (found === null) return reply;
      const { questions, answers } = await door.questions(found.at, found.row);
      return reply.send({ data: { attempt: door.viewOf(found.at, found.row), questions, answers } });
    },
  );

  app.put<{ Params: z.infer<typeof attemptParams>; Body: z.infer<typeof answersBody> }>(
    '/public/records/:ref/:id/quiz/attempts/:n/answers',
    { config: { rateLimitBucket: 'public', audit: auditExempt("Keeps a go's answers in Adminium's own store until it is handed in; the hand-in is audited.") }, schema: { params: attemptParams, body: answersBody, response: { 200: savedReply, ...errors } } },
    async (request, reply) => {
      const found = await attemptAt(request, reply, request.params, 'public-write');
      if (found === null) return reply;
      try {
        const issue = await door.save(found.at, found.row, request.body.answers);
        if (issue !== null) return fail(reply, 400, 'PUBLIC_WRITE_REJECTED', 'An answer is not one this question takes.', { question: issue });
      } catch (error) {
        return refused(reply, error);
      }
      return reply.send({ data: { savedAt: new Date(found.at.now).toISOString() } });
    },
  );

  app.post<{ Params: z.infer<typeof attemptParams>; Body: z.infer<typeof handInBody> | undefined }>(
    '/public/records/:ref/:id/quiz/attempts/:n/hand-in',
    { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { params: attemptParams, body: handInBody, response: { 200: resultReply, ...errors } } },
    async (request, reply) => {
      // Not settled first: a hand-in past the grace is refused as late, not answered as handed in.
      const found = await attemptAt(request, reply, request.params, 'public-write', false);
      if (found === null) return reply;
      try {
        const handed = await door.handIn(found.at, found.row, request.body?.answers);
        if (handed.issue !== null) return fail(reply, 400, 'PUBLIC_WRITE_REJECTED', 'An answer is not one this question takes.', { question: handed.issue });
        return reply.send({ data: await door.result(found.at, handed.row) });
      } catch (error) {
        return refused(reply, error);
      }
    },
  );

  app.get<{ Params: z.infer<typeof attemptParams> }>(
    '/public/records/:ref/:id/quiz/attempts/:n/result',
    { config: { rateLimitBucket: 'public', audit: auditExempt("Reads the person's own go's result, by the quiz's reveal rule.") }, schema: { params: attemptParams, response: { 200: resultReply, ...errors } } },
    async (request, reply) => {
      const found = await attemptAt(request, reply, request.params, 'public-read');
      if (found === null) return reply;
      return reply.send({ data: await door.result(found.at, found.row) });
    },
  );
}

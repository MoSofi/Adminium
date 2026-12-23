// SPDX-License-Identifier: MIT
/**
 * HEALTH QUESTIONS ON AN APP'S PAGE: what a signed-in person may say of their
 * health, or a guardian for a child, and take back at any time.
 *
 *   GET    /public/health            the questions as they stand, and what is kept (`?for=<child>` for a child)
 *   PUT    /public/health            answers given, or given again in place of the old ones, under the consent shown
 *   POST   /public/health/agree      the second yes, where two people answer for somebody
 *   POST   /public/health/confirm    "still right": kept another year
 *   DELETE /public/health            withdrawn: the answers and the consent are gone when this answers
 *
 * Only a session that signed in on the app's people and proved the mailbox;
 * never a row's own link, a shared screen's key or a session that only found
 * the person. A child is reached through a guardian link that is active NOW,
 * read on each request. Such a person of an app that has health questions and
 * asks none now (no form published, or the add-on that keeps them not added)
 * is told that, with nothing in it: `form` and `kept` null, `not-asked`.
 * Everything else, an app that says nothing of health included, is the one
 * 404 an unknown ref gets.
 *
 * Nothing else asks whether somebody answered: no other door reads these
 * tables, so no booking, purchase or sign-up can come to depend on it.
 *
 * Nothing said is ever in a reply's error, the request log or an audit line:
 * a refused answer is named by its question's id and a code. Replies are never
 * kept by a browser or a proxy.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { MetaDb } from '@adminium/meta';

import type { AddOnInstalls } from '../../apps/table-ref.js';
import { audited, auditExempt } from '../../audit/coverage.js';
import type { ConnectionManager } from '../../connections/manager.js';
import type { ResolvedTable } from '../../crud/identifiers.js';
import type { Row } from '../../crud/mask.js';
import { loadSnapshotView } from '../../data-io/snapshot-view.js';
import { ConflictError } from '../../errors.js';
import { agreeToAnswers, answerOf, answersShown, bandOf, confirmAnswers, giveAnswers, HealthAnswerRefused, HealthRefused, markOf, maySee, monthsAfter, withdrawAnswers, type HealthActor, type HealthClock } from '../../health/store.js';
import { healthFormOf, healthOf, ownAge, type HealthSetup } from '../../health/word.js';
import type { PublicSessionContext } from '../../public-api/claim.js';
import type { PublicLimit } from '../../public-api/limiter.js';
import type { ResolvedKey } from '../../public-api/resolve.js';
import { readInstant } from '../../crud/moments.js';
import { publicErrorReply, type PublicErrorCode } from './schema.js';

type Ok = { key: ResolvedKey; session: PublicSessionContext | null };

export interface HealthPublicDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  installs(): Promise<AddOnInstalls>;
  /** Whether a forms add-on's package may serve questions here (`forms/vouched.ts`). */
  vouched?: ((pkg: { key: string; version: string }) => boolean | Promise<boolean>) | undefined;
  /** Whether a privacy notice is set, the server's or this install's own: nothing is asked before one is. */
  noticeReady(installId: string): Promise<boolean>;
  gate(request: FastifyRequest, reply: FastifyReply, limit: PublicLimit): Promise<Ok | null>;
  fail(reply: FastifyReply, status: number, code: PublicErrorCode, message: string, params?: Record<string, unknown>): FastifyReply;
  preflight(request: FastifyRequest, reply: FastifyReply): Promise<null>;
  /** The person of a signed-in session that proved the mailbox; null once it has replied. */
  person(request: FastifyRequest, reply: FastifyReply, ok: Ok): Promise<{ table: ResolvedTable; row: Row } | null>;
  /** The key of a child the signed-in person follows now, as their guardian; null once it has replied. */
  childOf(request: FastifyRequest, reply: FastifyReply, ok: Ok, child: string): Promise<string | null>;
  /** One audit line, about one person's row. */
  audit(request: FastifyRequest, ok: Ok, action: string, changes: Record<string, unknown>, at: { table: string; personKey: string }): Promise<void>;
  now?: (() => number) | undefined;
}

const errors = { 400: publicErrorReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 409: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply };
const child = z.string().min(1).max(200);
const forQuery = z.object({ for: child.optional() }).strict();
/** `seen`: `kept.seen` of the answers the yes is to, as they were shown. */
const consentBody = z.object({ for: child.optional(), consent: z.boolean(), version: z.number().int().min(1), seen: z.string().min(1).max(100) }).strict();
const answersBody = z.object({ for: child.optional(), language: z.string().min(2).max(20), values: z.record(z.string().max(64), z.unknown()), consent: z.boolean(), version: z.number().int().min(1) }).strict();

const formReply = z.object({
  title: z.record(z.string(), z.string()),
  intro: z.record(z.string(), z.string()).optional(),
  sections: z.array(z.unknown()),
  questions: z.array(z.unknown()),
  languages: z.array(z.string()),
  defaultLanguage: z.string(),
  consent: z.object({ words: z.record(z.string(), z.string()), version: z.number() }),
});
const keptReply = z.object({
  /** `waiting`: for the second yes. `kept`: agreed, and read by the staff the app lets. */
  state: z.enum(['waiting', 'kept']),
  asked: z.array(z.unknown()),
  values: z.record(z.string(), z.unknown()),
  language: z.string(),
  consentVersion: z.number(),
  givenBy: z.enum(['self', 'guardian']),
  givenAt: z.string().nullable(),
  confirmedAt: z.string().nullable(),
  /** Kept at most until then without a word from anybody; sooner where nothing holds them any more. */
  confirmBy: z.string().nullable(),
  /** Stands for these answers as they are shown here: sent back with a yes to them. */
  seen: z.string(),
  /** This reader's own yes is the one that is waited for. */
  yours: z.boolean(),
});
const healthReply = z.object({
  data: z.object({
    /** The questions asked now; null when none are. */
    form: formReply.nullable(),
    kept: keptReply.nullable(),
    /** Whether this reader may answer now, and why not. */
    may: z.object({ answer: z.boolean(), why: z.string().nullable(), both: z.boolean() }),
  }),
});
const doneReply = z.object({ data: z.object({ state: z.enum(['waiting', 'kept']), version: z.number() }) });
const goneReply = z.object({ data: z.object({ withdrawn: z.boolean() }) });

/** What a refusal says, by why: the page words it in the reader's language by `params.reason`. */
const SAYS: Record<string, string> = {
  'age-unknown': 'We need the date of birth first.',
  'guardian-only': 'A parent or guardian answers this.',
  'self-only': 'They decide this alone now.',
  'not-asked': 'No health questions are asked now.',
  consent: 'Nothing is kept without the consent.',
  version: 'The consent was reworded: read it again.',
  nothing: 'There is nothing here to agree to or confirm.',
  both: 'Answer the questions again, so that both of you agree.',
};

/** The most an answer sheet weighs on the wire: sixty questions, five of them essays, and room. */
const BODY_LIMIT = 256 * 1024;

export function registerHealthPublic(app: FastifyInstance, deps: HealthPublicDeps): void {
  const { fail } = deps;
  const now = deps.now ?? Date.now;
  const notFound = (reply: FastifyReply) => fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');

  interface At {
    ok: Ok;
    setup: HealthSetup;
    db: Awaited<ReturnType<ConnectionManager['data']>>['db'];
    dialect: Awaited<ReturnType<ConnectionManager['data']>>['dialect'];
    person: Row;
    personKey: string;
    actor: HealthActor;
    own: number;
    clock: HealthClock;
    form: Awaited<ReturnType<typeof healthFormOf>>;
  }

  /**
   * Whose health this request is about, and who asks; null once it has replied. The person first: nothing is read for a
   * stranger. `tells`: a read, told that nothing is asked where the add-on that keeps the answers is not here at all.
   */
  async function open(request: FastifyRequest, reply: FastifyReply, limit: PublicLimit, forChild: string | undefined, tells = false): Promise<At | null> {
    reply.header('cache-control', 'no-store');
    const ok = await deps.gate(request, reply, limit);
    if (ok === null) return null;
    // An app's own page and nobody else's: not a shared screen's key, which many hands hold.
    if (ok.key.managedBy === null || ok.key.requiresStaff !== null) {
      notFound(reply);
      return null;
    }
    const me = await deps.person(request, reply, ok);
    if (me === null) return null;
    const view = await loadSnapshotView(deps.meta, ok.key.connectionId);
    const found = await healthOf(deps.meta, await deps.installs(), view, ok.key.managedBy, deps.vouched);
    if (tells && found.state === 'broken' && found.alone !== undefined) {
      if (forChild !== undefined && forChild !== String(me.row[me.table.primaryKey[0]!]) && (await deps.childOf(request, reply, ok, forChild)) === null) return null;
      reply.send({ data: { form: null, kept: null, may: { answer: false, why: 'not-asked', both: false } } });
      return null;
    }
    if (found.state !== 'here' || found.setup.people.id !== me.table.id) {
      notFound(reply);
      return null;
    }
    const { setup } = found;
    const { db, dialect } = await deps.manager.data(ok.key.connectionId);
    const keyColumn = setup.people.primaryKey[0]!;
    const myKey = String(me.row[keyColumn]);
    let person = me.row;
    let actor: HealthActor = { is: 'self' };
    if (forChild !== undefined && forChild !== myKey) {
      const key = await deps.childOf(request, reply, ok, forChild);
      if (key === null) return null;
      const rows = (await db.selectFrom(setup.people.id as never).selectAll().where((eb) => eb(db.dynamic.ref(keyColumn), '=', key as never)).limit(1).execute()) as Row[];
      if (rows[0] === undefined) {
        notFound(reply);
        return null;
      }
      person = rows[0];
      actor = { is: 'guardian', key: myKey };
    }
    const form = (await deps.noticeReady(setup.installId)) ? await healthFormOf(db, setup) : null;
    return { ok, setup, db, dialect, person, personKey: String(person[keyColumn]), actor, own: await ownAge(db, setup), clock: { now: now(), timezone: ok.key.scope.timezone }, form };
  }

  const refused = (reply: FastifyReply, error: unknown): FastifyReply => {
    if (error instanceof HealthRefused) {
      const status = error.reason === 'consent' ? 400 : error.reason === 'version' || error.reason === 'nothing' || error.reason === 'both' || error.reason === 'not-asked' ? 409 : 403;
      return fail(reply, status, 'PUBLIC_HEALTH_REFUSED', SAYS[error.reason] ?? 'Refused.', { reason: error.reason });
    }
    if (error instanceof HealthAnswerRefused) return fail(reply, 400, 'PUBLIC_WRITE_REJECTED', 'An answer is not one its question takes.', { questions: error.errors });
    if (error instanceof ConflictError) return fail(reply, 409, 'PUBLIC_HEALTH_REFUSED', 'The answers changed since they were shown: look again.', { reason: 'changed' });
    throw error;
  };

  const line = (at: At, action: string, changes: Record<string, unknown> = {}) => (request: FastifyRequest) =>
    deps.audit(request, at.ok, action, { app: at.setup.app, by: at.actor.is === 'guardian' ? { guardian: at.actor.key } : 'self', ...changes }, { table: at.setup.consents.id, personKey: at.personKey });

  for (const path of ['/public/health', '/public/health/agree', '/public/health/confirm']) app.options(path, { schema: { hide: true } }, deps.preflight);

  app.get<{ Querystring: z.infer<typeof forQuery> }>(
    '/public/health',
    { config: { rateLimitBucket: 'public', audit: auditExempt("A person reads their own answers; a guardian's look at a child's is written down by the handler.") }, schema: { querystring: forQuery, response: { 200: healthReply, ...errors } } },
    async (request, reply) => {
      const at = await open(request, reply, 'public-read', request.query.for, true);
      if (at === null) return reply;
      const band = bandOf(at.setup, at.person, at.own, at.clock);
      if (!maySee(band, at.actor)) return refused(reply, new HealthRefused('self-only'));
      const row = await answerOf(at.db, at.setup, at.personKey);
      const why = band === 'unknown' ? 'age-unknown' : band === 'guardian' && at.actor.is === 'self' ? 'guardian-only' : at.form === null ? 'not-asked' : null;
      if (row !== null && at.actor.is === 'guardian') await line(at, 'health.read')(request);
      const iso = (value: unknown) => readInstant(value)?.toISOString() ?? null;
      const confirmed = row === null ? null : readInstant(row['confirmed_at']);
      const by = confirmed === null ? null : new Date(monthsAfter(confirmed.getTime(), at.setup.word.kept.months));
      const givenBy = row !== null && row['given_by'] !== null && row['given_by'] !== '' ? ('guardian' as const) : ('self' as const);
      const waiting = row !== null && iso(row['agreed_at']) === null;
      const d = at.form?.form.definition;
      return reply.send({
        data: {
          form:
            d === undefined
              ? null
              : { title: d.title, ...(d.intro === undefined ? {} : { intro: d.intro }), sections: d.sections ?? [], questions: d.questions, languages: d.languages, defaultLanguage: d.defaultLanguage, consent: { words: d.health!.consent, version: d.health!.version } },
          kept:
            row === null
              ? null
              : {
                  state: waiting ? ('waiting' as const) : ('kept' as const),
                  ...answersShown(row),
                  seen: markOf(at.setup, row),
                  language: String(row['language'] ?? ''),
                  consentVersion: Number(row['consent_version']),
                  givenBy,
                  givenAt: iso(row['given_at']),
                  confirmedAt: iso(row['confirmed_at']),
                  confirmBy: by?.toISOString() ?? null,
                  yours: waiting && band !== 'unknown' && (givenBy === 'guardian') === (at.actor.is === 'self'),
                },
          may: { answer: why === null, why, both: band === 'both' },
        },
      });
    },
  );

  app.put<{ Body: z.infer<typeof answersBody> }>(
    '/public/health',
    { bodyLimit: BODY_LIMIT, config: { rateLimitBucket: 'public', audit: audited('worker') }, schema: { body: answersBody, response: { 200: doneReply, ...errors } } },
    async (request, reply) => {
      const { for: forChild, ...given } = request.body;
      const at = await open(request, reply, 'public-write', forChild);
      if (at === null) return reply;
      try {
        const done = await giveAnswers(at, at.actor, given);
        await line(at, 'health.given', { version: done.version, state: done.agreed ? 'kept' : 'waiting' })(request);
        return reply.send({ data: { state: done.agreed ? ('kept' as const) : ('waiting' as const), version: done.version } });
      } catch (error) {
        return refused(reply, error);
      }
    },
  );

  app.post<{ Body: z.infer<typeof consentBody> }>(
    '/public/health/agree',
    { config: { rateLimitBucket: 'public', audit: audited('worker') }, schema: { body: consentBody, response: { 200: doneReply, ...errors } } },
    async (request, reply) => {
      const at = await open(request, reply, 'public-write', request.body.for);
      if (at === null) return reply;
      try {
        const done = await agreeToAnswers(at, at.actor, request.body);
        await line(at, 'health.agreed', { version: done.version })(request);
        return reply.send({ data: { state: 'kept' as const, version: done.version } });
      } catch (error) {
        return refused(reply, error);
      }
    },
  );

  app.post<{ Body: z.infer<typeof consentBody> }>(
    '/public/health/confirm',
    { config: { rateLimitBucket: 'public', audit: audited('worker') }, schema: { body: consentBody, response: { 200: doneReply, ...errors } } },
    async (request, reply) => {
      const at = await open(request, reply, 'public-write', request.body.for);
      if (at === null) return reply;
      try {
        const done = await confirmAnswers(at, at.actor, request.body);
        await line(at, 'health.confirmed', { version: done.version })(request);
        return reply.send({ data: { state: 'kept' as const, version: done.version } });
      } catch (error) {
        return refused(reply, error);
      }
    },
  );

  app.delete<{ Querystring: z.infer<typeof forQuery> }>(
    '/public/health',
    { config: { rateLimitBucket: 'public', audit: audited('worker') }, schema: { querystring: forQuery, response: { 200: goneReply, ...errors } } },
    async (request, reply) => {
      const at = await open(request, reply, 'public-write', request.query.for);
      if (at === null) return reply;
      try {
        const withdrawn = await withdrawAnswers(at, at.actor);
        if (withdrawn) await line(at, 'health.withdrawn')(request);
        return reply.send({ data: { withdrawn } });
      } catch (error) {
        return refused(reply, error);
      }
    },
  );
}

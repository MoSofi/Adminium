// SPDX-License-Identifier: MIT
/**
 * A FAMILY'S OWN DOORS, on a key whose app tells its minors by their birth
 * date (`guardians.minor`):
 *
 *   GET  /public/age            whether I (or a child of mine, `for`) may buy, and whether my birth date is asked for
 *   POST /public/age            a birth date, given once
 *
 * ── A BIRTH DATE IS GIVEN ONCE ─────────────────────────────────────────────
 * Who may buy hangs on it, so it is written while none is kept and never
 * again: by the person for themself, or by an active guardian for a child.
 * One the business knows as somebody's child (a link that reached, or that the
 * office or a guardian stands behind) does not give their own: their guardian
 * does, or the office. Staff change it afterwards. The change is one
 * conditional statement, so two at once keep one.
 */
import { sql, type Kysely } from 'kysely';
import type { Dialect } from '@adminium/engine';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { auditExempt, audited } from '../../audit/coverage.js';
import type { SourceDatabase } from '../../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import type { Row } from '../../crud/mask.js';
import type { WriteContext } from '../../crud/write-context.js';
import type { RecordWriteService } from '../../crud/write-service.js';
import { localDate } from '../../payments/record.js';
import type { PublicSessionContext } from '../../public-api/claim.js';
import { linkedStudent, type GuardiansSpec } from '../../public-api/guardians.js';
import type { PublicLimit } from '../../public-api/limiter.js';
import { agedBy, minorNow, plausibleBirth, type AgedSpec, type MinorAnswer } from '../../public-api/minors.js';
import type { ResolvedKey } from '../../public-api/resolve.js';
import { publicErrorReply, type PublicErrorCode } from './schema.js';

type Ok = { key: ResolvedKey; session: PublicSessionContext | null };

/** The person signed in on a key that names guardians: their row, and the link table. */
export interface FamilyPlace {
  spec: GuardiansSpec;
  links: ResolvedTable;
  /** The person's own key, as links name them. */
  me: string;
  row: Row | null;
  /** The column of the people's table a session, and a link, names a person by. */
  keyColumn: string;
  found: { view: SnapshotView; table: ResolvedTable; db: Kysely<SourceDatabase>; dialect: Dialect };
  connectionId: string;
  timezone: string;
}

export interface FamilyDeps {
  writes: RecordWriteService;
  gate(request: FastifyRequest, reply: FastifyReply, limit: PublicLimit): Promise<Ok | null>;
  fail(reply: FastifyReply, status: number, code: PublicErrorCode, message: string, params?: Record<string, unknown>): FastifyReply;
  preflight(request: FastifyRequest, reply: FastifyReply): Promise<null>;
  /** The signed-in person of a proved session, on a key that names guardians; null once it has replied. */
  placeOf(request: FastifyRequest, reply: FastifyReply, ok: Ok): Promise<FamilyPlace | null>;
  /** The context a public write is made in. */
  contextOf(request: FastifyRequest, ok: Ok): Promise<WriteContext>;
  /** Tells everyone who must hear of a row written here: the audit, and what is drawn from the table. */
  wrote(request: FastifyRequest, ok: Ok, action: string, table: ResolvedTable, row: Row): Promise<void>;
  /** A statement's failure as the public door answers it. */
  mapError(error: unknown): never;
  /** A value of the app's settings row. */
  settingOf(connectionId: string, table: string, column: string): Promise<unknown>;
  /** What a person reads here is theirs alone: never kept by a browser or a cache. */
  personal(request: FastifyRequest): void;
  now?: () => number;
}

const key = z.string().min(1).max(200);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const familyAgeQuery = z.object({ for: key.optional() }).strict();
export const familyAgeBody = z.object({ born: day, for: key.optional() }).strict();
const ANSWERS = ['minor', 'of-age', 'unknown'] as const satisfies readonly MinorAnswer[];
/** `asks`: the birth date is not known, and may be given here. */
export const familyAgeReply = z.object({ data: z.object({ age: z.enum(ANSWERS), asks: z.boolean() }) });

const errors = { 400: publicErrorReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 409: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply };
const filled = (value: unknown): boolean => value !== null && value !== undefined && value !== '';

/** The row of the people's table a link names by this key; null for none. */
export async function personOf(place: FamilyPlace, value: unknown): Promise<Row | null> {
  const { db, table } = place.found;
  const rows = (await db.selectFrom(table.id).selectAll().where(db.dynamic.ref(place.keyColumn), '=', value as never).limit(2).execute()) as Row[];
  return rows.length === 1 ? rows[0]! : null;
}

/** How old a person of this place is, by the age in force now. */
export async function answerOf(deps: Pick<FamilyDeps, 'settingOf' | 'now'>, place: FamilyPlace, spec: AgedSpec, row: Row | null): Promise<MinorAnswer> {
  const aged = await agedBy(spec, (table, column) => deps.settingOf(place.connectionId, table, column));
  return minorNow(aged, row, { now: (deps.now ?? Date.now)(), timezone: place.timezone });
}

export function registerFamilyPublic(app: FastifyInstance, deps: FamilyDeps): void {
  const { fail } = deps;
  const now = () => (deps.now ?? Date.now)();

  /** The person asked about: the caller, or a child they follow now. Null once it has replied. */
  async function personAsked(request: FastifyRequest, reply: FastifyReply, ok: Ok, child: string | undefined): Promise<{ place: FamilyPlace; spec: AgedSpec; row: Row; mine: boolean } | null> {
    const place = await deps.placeOf(request, reply, ok);
    if (place === null) return null;
    const spec = place.spec.minor;
    if (spec === undefined || typeof spec === 'string' || place.row === null) {
      fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      return null;
    }
    deps.personal(request);
    if (child === undefined) return { place, spec, row: place.row, mine: true };
    const value = await linkedStudent({ db: place.found.db as never, view: place.found.view, dialect: place.found.dialect }, place.spec, place.me, child.trim());
    const row = value === null ? null : await personOf(place, value);
    if (row === null) {
      fail(reply, 403, 'PUBLIC_NOT_GUARDIAN', 'You do not follow this person.');
      return null;
    }
    return { place, spec, row, mine: false };
  }

  /** Whether the business knows this person as somebody's child: a link naming them that is more than an invitation. */
  async function someonesChild(place: FamilyPlace): Promise<boolean> {
    const { db } = place.found;
    const { spec } = place;
    const ref = (column: string) => db.dynamic.ref(column);
    const row = await db
      .selectFrom(spec.table)
      .select(sql<number>`1`.as('one'))
      .where((eb) => eb.and([eb(ref(spec.student), '=', place.row![place.keyColumn] as never), eb.or([eb(ref(spec.state.column), '=', spec.state.active as never), ...[spec.proofs.student, spec.proofs.office].map((column) => eb(ref(column), 'is not', null))])]))
      .limit(1)
      .executeTakeFirst();
    return row !== undefined;
  }

  const mayGive = async (at: { place: FamilyPlace; spec: AgedSpec; row: Row; mine: boolean }): Promise<boolean> => at.spec.once === true && !filled(at.row[at.spec.born]) && (!at.mine || !(await someonesChild(at.place)));

  app.options('/public/age', { schema: { hide: true } }, deps.preflight);
  app.get<{ Querystring: z.infer<typeof familyAgeQuery> }>(
    '/public/age',
    { config: { rateLimitBucket: 'public', audit: auditExempt('Reads whether the signed-in person, or a child of theirs, is of age; writes nothing.') }, schema: { querystring: familyAgeQuery, response: { 200: familyAgeReply, ...errors } } },
    async (request, reply) => {
      const ok = await deps.gate(request, reply, 'public-read');
      if (ok === null) return reply;
      const asked = await personAsked(request, reply, ok, request.query.for);
      if (asked === null) return reply;
      return reply.send({ data: { age: await answerOf(deps, asked.place, asked.spec, asked.row), asks: await mayGive(asked) } });
    },
  );

  app.post<{ Body: z.infer<typeof familyAgeBody> }>(
    '/public/age',
    { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { body: familyAgeBody, response: { 200: familyAgeReply, ...errors } } },
    async (request, reply) => {
      const ok = await deps.gate(request, reply, 'public-write');
      if (ok === null) return reply;
      const asked = await personAsked(request, reply, ok, request.body.for);
      if (asked === null) return reply;
      const { place, spec, row } = asked;
      if (spec.once !== true) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      if (!plausibleBirth(request.body.born, localDate(now(), place.timezone))) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That is not a date of birth.', { column: spec.born });
      const kept = () => fail(reply, 409, 'PUBLIC_WRITE_REFUSED', 'A date of birth is kept already. Ask us to change it.', { reason: 'kept' });
      if (filled(row[spec.born])) return kept();
      if (!(await mayGive(asked))) return fail(reply, 403, 'PUBLIC_WRITE_REFUSED', 'Your parent or guardian gives your date of birth.', { reason: 'guardian' });
      const { found } = place;
      const pk = Object.fromEntries(found.table.primaryKey.map((column) => [column, row[column]]));
      const values: Row = { [spec.born]: request.body.born };
      const done = await deps.writes.update({
        target: { connectionId: place.connectionId, view: found.view, table: found.table, db: found.db, dialect: found.dialect, timezone: place.timezone },
        pk,
        values,
        before: row,
        // Only while none is kept: a second one, sent at the same moment, matches no row.
        refine: (query) => query.where(found.db.dynamic.ref(spec.born) as never, 'is', null as never),
        skipIfNone: true,
        context: await deps.contextOf(request, ok),
        mapError: deps.mapError,
        announce: async () => deps.wrote(request, ok, 'public.age.given', found.table, row),
      });
      if (done.count === 0) return kept();
      return reply.send({ data: { age: await answerOf(deps, place, spec, { ...row, ...values }), asks: false } });
    },
  );
}

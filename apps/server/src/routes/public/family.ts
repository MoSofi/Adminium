// SPDX-License-Identifier: MIT
/**
 * A FAMILY'S OWN DOORS, on a key whose app tells its minors by their birth
 * date (`guardians.minor`):
 *
 *   GET  /public/age                             whether I (or a child of mine, `for`) may buy, and whether my birth date is asked for
 *   POST /public/age                             a birth date, given once
 *   POST /public/guardians/children              a child of mine, added by name and birth date (`guardians.adds`)
 *   POST /public/guardians/children/:key/login   an address for a child's own sign-in, which it accepts by the mail it gets
 *   DELETE /public/guardians/children/:key/login that sign-in taken back, while nobody has used it
 *   POST /public/guardians/invites               somebody asked to follow my child with me, or a child who has an account
 *
 * ── A BIRTH DATE IS GIVEN ONCE ─────────────────────────────────────────────
 * Who may buy hangs on it, so it is written while none is kept and never
 * again: by the person for themself, or by an active guardian for a child.
 * One the business knows as somebody's child (a link that reached, or that the
 * office or a guardian stands behind) does not give their own: their guardian
 * does, or the office. Staff change it afterwards. The change is one
 * conditional statement, so two at once keep one.
 *
 * ── A MAILBOX PROVED JUST NOW ──────────────────────────────────────────────
 * Adding a child, a child's own sign-in and an invitation each give something
 * away for good, so each asks for the mailbox proved in the last minutes, as
 * ending a link does: a session left open on a shared computer does none of
 * them. Taking a sign-in back gives nothing away and asks for no code.
 *
 * ── A CHILD ADDED BY A GUARDIAN ────────────────────────────────────────────
 * The child is a person with no address, so nobody signs in as them, and the
 * link reaches at once: proved by the guardian's session and by `made`, which
 * this door alone writes. Only an adult adds one, only somebody under age is
 * added, and so many at most, those whose link has ended included. The same
 * name and day sent again is the same child, two at once as well: the look and
 * the write are one guardian's turn.
 *
 * ── SOMEBODY ELSE, BY THEIR ADDRESS ────────────────────────────────────────
 * An invitation reaches nothing: the other person proves their own mailbox and
 * says yes, or the office checks, as for any link. The answer is the same for
 * an address on file, one nobody has, one invited before and one with an ended
 * link, and a list of links names nobody who has not acted (`index.ts`,
 * `linkView`): typing an address tells nothing about whose it is.
 */
import { sql, type Kysely } from 'kysely';
import type { Dialect } from '@adminium/engine';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { auditExempt, audited } from '../../audit/coverage.js';
import type { SourceDatabase } from '../../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import type { Row } from '../../crud/mask.js';
import { withNamedLocks } from '../../crud/capacity/locks.js';
import { compileFilter, type RecordFilter } from '../../crud/filters.js';
import { readDay } from '../../crud/moments.js';
import { isUniqueViolation } from '../../crud/decided-columns.js';
import { invitationExpired } from '../../crud/guardian-links.js';
import type { WriteContext } from '../../crud/write-context.js';
import type { RecordWriteService } from '../../crud/write-service.js';
import { localDate } from '../../payments/record.js';
import type { PublicSessionContext } from '../../public-api/claim.js';
import { agreedBy, linkedStudent, reachingFilter, type GuardiansSpec } from '../../public-api/guardians.js';
import { maskAddress, normaliseAddress, plausibleAddress } from '../../public-api/claim-code.js';
import { PLAIN_TEXT_REFUSED } from '../../public-api/anonymous-caps.js';
import { linkFreeText } from '../../public-api/plain-text.js';
import type { PublicLimit } from '../../public-api/limiter.js';
import { agedBy, buyerRefusal, minorNow, plausibleBirth, type AgedSpec, type MinorAnswer } from '../../public-api/minors.js';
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
  /** The people's address column. */
  email: string;
  /** The column of the people's table a session, and a link, names a person by. */
  keyColumn: string;
  found: { view: SnapshotView; table: ResolvedTable; db: Kysely<SourceDatabase>; dialect: Dialect };
  connectionId: string;
  timezone: string;
  session: PublicSessionContext;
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
  /** The people's row with this address, found or made; its key as links hold it, or null when neither could be. */
  personFor(request: FastifyRequest, ok: Ok, place: FamilyPlace, address: string, values: Readonly<Row>): Promise<unknown>;
  /** Whether the session proved its mailbox within the last minutes; false once it has replied that a new code is needed. */
  fresh(reply: FastifyReply, ok: Ok): Promise<boolean>;
  /** Counts one mail to somebody else against who asks; false when they have had their share. */
  countMail(ok: Ok, place: FamilyPlace): Promise<boolean>;
  /** Takes back the sign-in asked for a child. */
  takeBackLogin(place: FamilyPlace, child: string): Promise<void>;
  /** Mails the address a link that makes it the child's own sign-in, and tells every guardian of the child. */
  inviteLogin(request: FastifyRequest, ok: Ok, place: FamilyPlace, login: { child: string; address: string }): Promise<'sent' | 'held' | 'no-mail' | 'no-key' | 'no-address'>;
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

const values = (given: Readonly<Record<string, string | number | boolean>> | undefined): Row => ({ ...(given ?? {}) });
/** A name as it is told apart from another: its words, whatever the spaces and capitals. */
const sameName = (value: unknown): string => String(value ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

const familyChildBody = z.object({ name: z.string().trim().min(1).max(120), born: day }).strict();
const familyChildParams = z.object({ key }).strict();
const familyLoginBody = z.object({ email: z.string().trim().min(3).max(254) }).strict();
const familyInviteBody = z.discriminatedUnion('as', [z.object({ as: z.literal('guardian'), for: key, email: z.string().trim().min(3).max(254) }).strict(), z.object({ as: z.literal('child'), email: z.string().trim().min(3).max(254) }).strict()]);
/** `created`: false when this child was added before. */
export const familyChildReply = z.object({ data: z.object({ key: z.string(), name: z.string(), link: z.string(), created: z.boolean() }) });
export const familyTakenBackReply = z.object({ data: z.object({ takenBack: z.literal(true) }) });
export const familySentReply = z.object({ data: z.object({ sentTo: z.string() }) });

/** How many children one guardian may add, where the app says no number; and how many invitations of theirs wait at once. */
const MOST_CHILDREN = 8;
const MOST_INVITED = 5;

const LIMIT_WORDS = 'As many as can be asked for by one person have been asked for. Please get in touch.';

/** The day a stored birth date is, or null. */
const dayText = (value: unknown): string | null => readDay(value) ?? null;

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
      .where((eb) => eb.and([eb(ref(spec.student), '=', place.row![place.keyColumn] as never), eb.or([eb(ref(spec.state.column), '=', spec.state.active as never), ...agreedBy(spec).map((column) => eb(ref(column), 'is not', null))])]))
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

  /* ------------------------------------------------- a child, and invitations */

  type Adds = NonNullable<GuardiansSpec['adds']>;

  /** An adult on an app whose families add to themselves. Null once it has replied. */
  async function adult(request: FastifyRequest, reply: FastifyReply, ok: Ok): Promise<{ place: FamilyPlace; aged: AgedSpec; adds: Adds; row: Row } | null> {
    const place = await deps.placeOf(request, reply, ok);
    if (place === null) return null;
    const { minor, adds } = place.spec;
    if (adds === undefined || minor === undefined || typeof minor === 'string' || place.spec.proofs.made === undefined || place.row === null) {
      fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      return null;
    }
    deps.personal(request);
    const refusal = buyerRefusal(await answerOf(deps, place, minor, place.row));
    if (refusal !== null) {
      fail(reply, 403, 'PUBLIC_BUYER_REFUSED', refusal.reason === 'minor' ? 'Only an adult can do this.' : refusal.message, { reason: refusal.reason });
      return null;
    }
    return { place, aged: minor, adds, row: place.row };
  }

  /** Links of this place that meet a filter, at most a page. */
  async function linksWhere(place: FamilyPlace, filter: RecordFilter): Promise<Row[]> {
    const { found, links } = place;
    const db = found.db as unknown as Kysely<Record<string, Record<string, unknown>>>;
    return (await db
      .selectFrom(links.id)
      .selectAll()
      .where((eb) => compileFilter(eb as never, { view: found.view, table: links, canReadPii: true, dynamic: db.dynamic as never, dialect: found.dialect }, filter) as never)
      .limit(200)
      .execute()) as Row[];
  }

  /** One person's turn at their family: the look and the write that hangs on it, in one transaction that no second request of theirs shares. */
  const inTurn = <T>(place: FamilyPlace, whose: string, run: (place: FamilyPlace) => Promise<T>): Promise<T> =>
    withNamedLocks(place.found, [{ name: `family|${place.connectionId}|${place.links.id}|${whose}`, busy: 'CAPACITY_BUSY' }], (db) => run({ ...place, found: { ...place.found, db } }));

  const targetOf = (place: FamilyPlace, table: ResolvedTable) => ({ connectionId: place.connectionId, view: place.found.view, table, db: place.found.db, dialect: place.found.dialect, timezone: place.timezone });

  for (const path of ['/public/guardians/children', '/public/guardians/children/:key/login', '/public/guardians/invites']) app.options(path, { schema: { hide: true } }, deps.preflight);

  app.post<{ Body: z.infer<typeof familyChildBody> }>(
    '/public/guardians/children',
    { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { body: familyChildBody, response: { 200: familyChildReply, 201: familyChildReply, ...errors } } },
    async (request, reply) => {
      const ok = await deps.gate(request, reply, 'public-write');
      if (ok === null) return reply;
      const at = await adult(request, reply, ok);
      if (at === null) return reply;
      const { place, aged, adds } = at;
      const { spec, found, links } = place;
      const { name, born } = request.body;
      if (!linkFreeText(name)) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', PLAIN_TEXT_REFUSED, { column: adds.name });
      if (!plausibleBirth(born, localDate(now(), place.timezone))) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That is not a date of birth.', { column: aged.born });
      // Somebody of age adds themself: a person with no address and no way in is made of a child alone.
      if ((await answerOf(deps, place, aged, { [aged.born]: born })) !== 'minor') return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'Only somebody under age is added here.', { reason: 'of-age' });

      if (!(await deps.fresh(reply, ok))) return reply;

      const linkKey = links.primaryKey[0]!;
      const me = place.row![place.keyColumn];
      const written: { table: ResolvedTable; row: Row }[] = [];
      const context = { ...(await deps.contextOf(request, ok)), guardianDoor: true as const };
      const made = await inTurn(at.place, String(me), async (place) => {
        const mine = await linksWhere(place, { and: [{ column: spec.guardian, op: 'eq', value: me }, reachingFilter(spec)] });
        for (const link of mine) {
          const child = await personOf(place, link[spec.student]);
          if (child !== null && sameName(child[adds.name]) === sameName(name) && dayText(child[aged.born]) === born) return { key: String(link[spec.student]), name: String(child[adds.name]), link: String(link[linkKey]), created: false };
        }
        // Every child they ever added: ending a link frees no place, or adding and ending would have no end.
        const added = await linksWhere(place, { and: [{ column: spec.guardian, op: 'eq', value: me }, { column: spec.proofs.made!, op: 'not_null' }] });
        if (added.length >= (adds.most ?? MOST_CHILDREN)) return null;

        const moment = new Date(now()).toISOString();
        const outcome = await deps.writes.createTree({
          root: {
            name: found.table.name,
            target: targetOf(place, found.table),
            values: { ...values(adds.person), [adds.name]: name, [aged.born]: born },
            at: [],
            children: [
              {
                name: links.name,
                target: targetOf(place, links),
                values: { ...values(adds.link), [spec.guardian]: me, [spec.state.column]: spec.state.active, [spec.proofs.guardian]: moment, [spec.proofs.made!]: moment },
                via: { column: spec.student, parentKey: place.keyColumn },
                at: [links.name, 0],
                children: [],
              },
            ],
          },
          context,
          mode: 'save',
          announce: async (one) => void written.push({ table: one.node.target.table, row: one.record }),
          mapError: (error) => deps.mapError(error),
        });
        return { key: String(outcome.root[place.keyColumn]), name, link: String(written.find((one) => one.table.id === links.id)!.row[linkKey]), created: true };
      });
      if (made === null) return fail(reply, 409, 'PUBLIC_LIMIT_REACHED', 'You have added as many children as can be added here. Please get in touch.');
      for (const one of written) await deps.wrote(request, ok, one.table.id === links.id ? 'public.guardian.child-linked' : 'public.guardian.child-added', one.table, one.row);
      return reply.code(made.created ? 201 : 200).send({ data: made });
    },
  );

  app.post<{ Params: z.infer<typeof familyChildParams>; Body: z.infer<typeof familyLoginBody> }>(
    '/public/guardians/children/:key/login',
    { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { params: familyChildParams, body: familyLoginBody, response: { 202: familySentReply, ...errors } } },
    async (request, reply) => {
      const ok = await deps.gate(request, reply, 'public-write');
      if (ok === null) return reply;
      const at = await adult(request, reply, ok);
      if (at === null) return reply;
      const { place, aged, adds } = at;
      if (adds.login === undefined) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      const value = await linkedStudent({ db: place.found.db as never, view: place.found.view, dialect: place.found.dialect }, place.spec, place.me, request.params.key.trim());
      const child = value === null ? null : await personOf(place, value);
      if (child === null) return fail(reply, 403, 'PUBLIC_NOT_GUARDIAN', 'You do not follow this person.');
      const address = normaliseAddress(request.body.email);
      if (!plausibleAddress(address)) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That address cannot be used.', { reason: 'address' });
      if (address === normaliseAddress(String(at.row[place.email] ?? ''))) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'Your child needs an address of their own.', { reason: 'own-address' });
      if (filled(child[place.email])) return fail(reply, 409, 'PUBLIC_WRITE_REFUSED', 'They sign in with an address of their own already.', { reason: 'has-login' });
      const old = await answerOf(deps, place, { ...adds.login, born: aged.born }, child);
      if (old !== 'of-age') return fail(reply, 403, 'PUBLIC_WRITE_REFUSED', 'They are too young for a sign-in of their own.', { reason: old === 'unknown' ? 'age-unknown' : 'too-young' });
      if (!(await deps.fresh(reply, ok))) return reply;
      if (!(await deps.countMail(ok, place))) return fail(reply, 409, 'PUBLIC_LIMIT_REACHED', LIMIT_WORDS);
      const sent = await deps.inviteLogin(request, ok, place, { child: String(value), address });
      if (sent === 'no-key' || sent === 'no-address' || sent === 'no-mail') return fail(reply, 503, 'PUBLIC_CODE_UNAVAILABLE', 'An invitation cannot be sent right now. Get in touch instead.');
      await deps.wrote(request, ok, 'public.guardian.login-invited', place.found.table, child);
      return reply.code(202).send({ data: { sentTo: maskAddress(address) } });
    },
  );

  app.delete<{ Params: z.infer<typeof familyChildParams> }>(
    '/public/guardians/children/:key/login',
    { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { params: familyChildParams, response: { 200: familyTakenBackReply, ...errors } } },
    async (request, reply) => {
      const ok = await deps.gate(request, reply, 'public-write');
      if (ok === null) return reply;
      const place = await deps.placeOf(request, reply, ok);
      if (place === null) return reply;
      if (place.spec.adds?.login === undefined) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      deps.personal(request);
      const store = { db: place.found.db as never, view: place.found.view, dialect: place.found.dialect };
      const value = await linkedStudent(store, place.spec, place.me, request.params.key.trim());
      if (value === null) return fail(reply, 403, 'PUBLIC_NOT_GUARDIAN', 'You do not follow this person.');
      // Taken back first, then looked at: one used in the same moment is told as used.
      await deps.takeBackLogin(place, String(value));
      const child = await personOf(place, value);
      if (child === null || filled(child[place.email])) return fail(reply, 409, 'PUBLIC_WRITE_REFUSED', 'They sign in with it already. Get in touch, and we will put it right.', { reason: 'has-login' });
      await deps.wrote(request, ok, 'public.guardian.login-taken-back', place.found.table, child);
      return reply.send({ data: { takenBack: true as const } });
    },
  );

  app.post<{ Body: z.infer<typeof familyInviteBody> }>(
    '/public/guardians/invites',
    { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { body: familyInviteBody, response: { 202: familySentReply, ...errors } } },
    async (request, reply) => {
      const ok = await deps.gate(request, reply, 'public-write');
      if (ok === null) return reply;
      const at = await adult(request, reply, ok);
      if (at === null) return reply;
      const { place, adds } = at;
      const { spec, links } = place;
      if (adds.invites === undefined || spec.state.invited === undefined) return fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      const body = request.body;
      const me = place.row![place.keyColumn];
      let child: unknown = null;
      if (body.as === 'guardian') {
        child = await linkedStudent({ db: place.found.db as never, view: place.found.view, dialect: place.found.dialect }, spec, place.me, body.for.trim());
        if (child === null) return fail(reply, 403, 'PUBLIC_NOT_GUARDIAN', 'You do not follow this person.');
      }
      const address = normaliseAddress(body.email);
      if (!plausibleAddress(address)) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That address cannot be used.', { reason: 'address' });
      if (address === normaliseAddress(String(at.row[place.email] ?? ''))) return fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That is your own address.', { reason: 'own-address' });
      if (!(await deps.fresh(reply, ok))) return reply;
      // What waits already, of mine or for this child: counted before anything about the address is looked up, and again when it is written.
      const full = async (at: FamilyPlace): Promise<boolean> => {
        const waiting = await linksWhere(at, { and: [body.as === 'guardian' ? { column: spec.student, op: 'eq', value: child } : { column: spec.guardian, op: 'eq', value: me }, { column: spec.state.column, op: 'eq', value: spec.state.invited }] });
        return waiting.filter((link) => !invitationExpired(spec, link, now())).length >= MOST_INVITED;
      };
      const tooMany = () => fail(reply, 409, 'PUBLIC_LIMIT_REACHED', 'As many invitations as can wait are waiting. Please get in touch.');
      if (await full(place)) return tooMany();
      if (!(await deps.countMail(ok, place))) return fail(reply, 409, 'PUBLIC_LIMIT_REACHED', LIMIT_WORDS);

      const answer = { data: { sentTo: maskAddress(address) } };
      const other = await deps.personFor(request, ok, place, address, values(adds.invites.person));
      if (other === null || other === undefined) return reply.code(202).send(answer);
      const pair: Row = body.as === 'guardian' ? { [spec.guardian]: other, [spec.student]: child } : { [spec.guardian]: me, [spec.student]: other };
      // The child themself is nobody's guardian here, and one link joins a pair: whatever became of an earlier one is not told.
      if (String(pair[spec.guardian]) === String(pair[spec.student])) return reply.code(202).send(answer);
      const context = await deps.contextOf(request, ok);
      try {
        const made = await inTurn(place, String(body.as === 'guardian' ? child : me), async (at) => {
          if ((await linksWhere(at, { and: [spec.guardian, spec.student].map((column) => ({ column, op: 'eq', value: pair[column] }) as RecordFilter) })).length > 0) return 'known' as const;
          if (await full(at)) return 'full' as const;
          return await deps.writes.create({ target: targetOf(at, links), values: { ...values(adds.link), ...pair, [spec.state.column]: spec.state.invited }, context, announce: async () => undefined });
        });
        if (made === 'full') return tooMany();
        if (made !== 'known') await deps.wrote(request, ok, 'public.guardian.invited', links, made);
      } catch (error) {
        // Two at once: the unique pair kept one.
        if (!isUniqueViolation(error)) deps.mapError(error);
      }
      return reply.code(202).send(answer);
    },
  );
}

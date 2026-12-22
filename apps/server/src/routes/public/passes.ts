// SPDX-License-Identifier: MIT
/**
 * A PASS, OUTSIDE THE DASHBOARD (`lookUp`):
 *
 *   GET  /public/passes/:id      my pass (or a child's, `for`): the code of one row of mine, while it is still to come or running
 *   POST /public/passes/enter    on a screen by a door: a code read, and whoever holds it let in
 *
 * ── THE CODE IS GIVEN TO ITS PERSON ────────────────────────────────────────
 * To a session that proved its mailbox, for a row of the person signed in, or
 * of a child they follow now. Not the row of anybody else, and no code of a
 * row that is called off, used or over.
 *
 * ── A SCREEN ANYBODY WALKS UP TO ───────────────────────────────────────────
 * It works through the app's staff-bound key, so beside a staff sign-in that
 * still holds its role, and it lets people in at the places that staff member
 * belongs to and at no other. Reading and letting in are one request: the
 * screen is never handed a row's key, and takes none, so a list of keys walked
 * through it opens nothing. A pass lets in once: the move is one conditional
 * statement on the row, and of two readers at once one is told `in`.
 *
 * A good pass is greeted by a first name. A refusal names nobody. A typed
 * address that finds nothing good answers `none`, whatever the reason.
 */
import type { MetaDb } from '@adminium/meta';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { auditExempt, audited } from '../../audit/coverage.js';
import type { ConnectionManager } from '../../connections/manager.js';
import { afterRecordWrite } from '../../crud/after-record-write.js';
import { isUniqueViolation } from '../../crud/decided-columns.js';
import type { SnapshotView } from '../../crud/identifiers.js';
import { staffInstants } from '../../crud/instants.js';
import { maskRow, type Row } from '../../crud/mask.js';
import { readInstant } from '../../crud/moments.js';
import { parseRecordId, pkLabel } from '../../crud/records.js';
import type { WriteContext } from '../../crud/write-context.js';
import type { RecordWriteService, WriteTarget } from '../../crud/write-service.js';
import { AppError } from '../../errors.js';
import { hasSigned, judge, judgeAddress, keyOf, PASS_WHYS, personOf, placeOf, rowOfCode, textNow, timely, type PassJudged } from '../../passes/judge.js';
import { staffRows } from '../../passes/staff-rows.js';
import { passSetupOf, type PassSetup } from '../../passes/word.js';
import type { PublicSessionContext } from '../../public-api/claim.js';
import type { PublicLimit } from '../../public-api/limiter.js';
import { agedBy, minorNow } from '../../public-api/minors.js';
import { linkFreeText } from '../../public-api/plain-text.js';
import type { ResolvedKey } from '../../public-api/resolve.js';
import { publicErrorReply, type PublicErrorCode } from './schema.js';

type Actor = { kind: 'user'; id: string; label: string };
type Ok = { key: ResolvedKey; session: PublicSessionContext | null };

export interface PassPublicDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  writes: RecordWriteService;
  app: FastifyInstance;
  viewFor(connectionId: string): Promise<SnapshotView | null>;
  gate(request: FastifyRequest, reply: FastifyReply, limit: PublicLimit): Promise<Ok | null>;
  fail(reply: FastifyReply, status: number, code: PublicErrorCode, message: string, params?: Record<string, unknown>): FastifyReply;
  preflight(request: FastifyRequest, reply: FastifyReply): Promise<null>;
  /** The person of a signed-in session that proved the mailbox: their row's key as links hold it; null once it has replied. */
  person(request: FastifyRequest, reply: FastifyReply, ok: Ok): Promise<{ table: string; column: string; value: unknown } | null>;
  /** The same of a child the signed-in person follows now; null once it has replied. */
  childOf(reply: FastifyReply, ok: Ok, child: string): Promise<unknown>;
  /** Reserves a guess at an address: false once it has answered that too many were made. */
  guess(request: FastifyRequest, reply: FastifyReply, ok: Ok, typed: string): boolean;
  /** The guess found nothing. */
  missed(request: FastifyRequest): void;
  /** What a person reads here is theirs alone: never kept by a browser or a cache. */
  personal(request: FastifyRequest): void;
  now?: (() => number) | undefined;
}

const key = z.string().min(1).max(200);
export const passOfParams = z.object({ id: key }).strict();
export const passOfQuery = z.object({ for: key.optional() }).strict();
export const passOfReply = z.object({
  data: z.object({
    /** What the screen shows as a picture, and nothing else; null while there is none to show, with `why`. */
    code: z.string().nullable(),
    why: z.enum(['in', 'none', 'over']).nullable(),
    /** From when, and until when, it lets in. */
    from: z.string().nullable(),
    until: z.string().nullable(),
    place: z.string().nullable(),
  }),
});
/** `sign`: the full name typed under the text shown on the screen, and which text that was. */
export const passEnterBody = z.object({ value: z.string().min(1).max(254), sign: z.object({ name: z.string().trim().min(2).max(120), text: key }).strict().optional() }).strict();
export const passEnterReply = z.object({
  data: z.union([
    z.object({ ok: z.literal(true), first: z.string(), startsAt: z.string().nullable(), place: z.string().nullable(), record: z.record(z.string(), z.unknown()) }),
    z.object({
      ok: z.literal(false),
      why: z.enum(PASS_WHYS),
      at: z.string().nullable(),
      place: z.string().nullable(),
      /** With `rules`: the text to show, when it may be agreed to here; null sends them to the desk. */
      sign: z.object({ text: z.string() }).nullable(),
    }),
  ]),
});
const errors = { 400: publicErrorReply, 401: publicErrorReply, 403: publicErrorReply, 404: publicErrorReply, 409: publicErrorReply, 429: publicErrorReply, 503: publicErrorReply };
const iso = (value: unknown): string | null => readInstant(value)?.toISOString() ?? null;

export function registerPassesPublic(app: FastifyInstance, deps: PassPublicDeps): void {
  const now = () => (deps.now ?? Date.now)();
  for (const url of ['/public/passes/:id', '/public/passes/enter']) app.options(url, { config: { rateLimitBucket: 'public', audit: auditExempt('answers a browser\'s preflight and reads nothing') } }, async (request, reply) => deps.preflight(request, reply));

  /** The app's look-up on the key's database; null once it has replied. */
  const setupOf = async (reply: FastifyReply, ok: Ok): Promise<PassSetup | null> => {
    const view = await deps.viewFor(ok.key.connectionId);
    const handle = view === null ? null : await deps.manager.data(ok.key.connectionId).catch(() => null);
    if (view === null || handle === null) {
      deps.fail(reply, 503, 'PUBLIC_UPSTREAM_UNAVAILABLE', 'The resource is unavailable.');
      return null;
    }
    const setup = ok.key.managedBy === null ? null : await passSetupOf({ meta: deps.meta, view, db: handle.db as never, dialect: handle.dialect, timezone: ok.key.scope.timezone }, ok.key.managedBy);
    if (setup === null) deps.fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
    return setup;
  };

  app.get<{ Params: z.infer<typeof passOfParams>; Querystring: z.infer<typeof passOfQuery> }>(
    '/public/passes/:id',
    { config: { rateLimitBucket: 'public' }, schema: { params: passOfParams, querystring: passOfQuery, response: { 200: passOfReply, ...errors } } },
    async (request, reply) => {
      const ok = await deps.gate(request, reply, 'public-read');
      if (ok === null) return reply;
      // A screen by a door is given nobody's code.
      if (ok.key.requiresStaff !== null) return deps.fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      const person = await deps.person(request, reply, ok);
      if (person === null) return reply;
      const setup = await setupOf(reply, ok);
      if (setup === null) return reply;
      const none = () => deps.fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such record.');
      // Whose link the row holds is asked of the very table and column the session names its person by.
      if (person.table !== setup.people.id || person.column !== setup.personKey) return none();
      const whose = request.query.for === undefined ? person.value : await deps.childOf(reply, ok, request.query.for);
      if (whose === null || whose === undefined) return reply;
      let pk: Row;
      try {
        pk = parseRecordId(setup.table, request.params.id);
      } catch {
        return none();
      }
      const id = setup.table.primaryKey[0]!;
      const { db } = setup;
      const row = (await db.selectFrom(setup.table.id as never).selectAll().where(db.dynamic.ref(id) as never, '=', pk[id] as never).where(db.dynamic.ref(setup.word.person.column) as never, '=', whose as never).limit(1).executeTakeFirst()) as Row | undefined;
      if (row === undefined) return none();
      deps.personal(request);
      const minutes = await setup.opens();
      const time = timely(setup, row, minutes, now());
      const starts = readInstant(row[setup.word.starts]);
      const code = row[setup.word.code];
      const shows = (time.ok || time.why === 'early') && typeof code === 'string' && code !== '';
      return reply.send({
        data: {
          code: shows ? code : null,
          why: shows ? null : time.ok || time.why === 'early' ? ('none' as const) : time.why,
          from: starts === null ? null : new Date(starts.getTime() - minutes * 60_000).toISOString(),
          until: iso(row[setup.word.ends]),
          place: (await placeOf(setup, row)) ?? null,
        },
      });
    },
  );

  app.post<{ Body: z.infer<typeof passEnterBody> }>(
    '/public/passes/enter',
    { config: { rateLimitBucket: 'public', audit: audited('rbac') }, schema: { body: passEnterBody, response: { 200: passEnterReply, ...errors } } },
    async (request, reply) => {
      const ok = await deps.gate(request, reply, 'public-staff-claim');
      if (ok === null) return reply;
      const user = request.user;
      // The gate has asked for the staff sign-in a bound key needs; a key that needs none opens no door.
      if (ok.key.requiresStaff === null || user === null) return deps.fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      const setup = await setupOf(reply, ok);
      if (setup === null) return reply;
      const { screen } = setup.word;
      if (screen === undefined || screen.key !== ok.key.purpose) return deps.fail(reply, 404, 'PUBLIC_REF_NOT_FOUND', 'No such resource.');
      deps.personal(request);

      const rows = await staffRows(deps.meta, setup.connectionId, setup.view, [setup.table.id], user.id);
      const typed = request.body.value.trim();
      const byAddress = typed.includes('@');
      const refuse = (judged: Extract<PassJudged, { ok: false }>, sign: { text: string } | null = null) =>
        reply.send({ data: byAddress && judged.why !== 'rules' ? { ok: false as const, why: 'none' as const, at: null, place: null, sign: null } : { ok: false as const, why: judged.why, at: judged.at ?? null, place: judged.place ?? null, sign } });

      let judged: PassJudged;
      if (byAddress) {
        if (screen.address !== true) return refuse({ ok: false, why: 'none', row: null });
        if (!deps.guess(request, reply, ok, typed)) return reply;
        judged = (await judgeAddress(setup, typed, rows, now())) ?? { ok: false, why: 'none', row: null };
        if (!judged.ok && judged.why !== 'rules') deps.missed(request);
      } else {
        const row = await rowOfCode(setup, typed);
        judged = row === null ? { ok: false, why: 'unknown', row: null } : await judge(setup, row, rows, now());
      }

      // The staff member's own act, as the audit log and the row's stamps name them.
      const actor: Actor = { kind: 'user', id: user.id, label: user.name };
      const context: WriteContext = { origin: 'dashboard', hops: 0, actor, request: null };
      if (!judged.ok && judged.why === 'rules' && judged.row !== null) {
        const row = judged.row;
        const text = await textNow(setup);
        // A child agrees to nothing here, nor somebody whose age nobody knows: who may is not known by a pass, so it is the desk's.
        const age = setup.minor === null ? 'of-age' : minorNow(await agedBy(setup.minor, setup.setting), await personOf(setup, row), { now: now(), timezone: setup.timezone });
        const may = screen.signs !== undefined && setup.signed !== null && setup.word.signed !== undefined && text !== null && age === 'of-age';
        const asked = may ? { text: String(text) } : null;
        const { sign } = request.body;
        // Another text came into force while this one was being read: that one is shown.
        if (sign === undefined || !may || sign.text !== String(text)) return refuse(judged, asked);
        if (!linkFreeText(sign.name)) return deps.fail(reply, 400, 'PUBLIC_WRITE_REFUSED', 'That is not a name.', { column: screen.signs!.name });
        await agree(setup, row, text, { ...(screen.signs!.set ?? {}), [screen.signs!.name]: sign.name }, context, actor);
        if ((await hasSigned(setup, row)) !== true) return refuse(judged, asked);
        judged = { ok: true, row };
      }
      if (!judged.ok) return refuse(judged);

      const came = await letIn(setup, judged.row, screen.set ?? {}, context, actor);
      if (came === null) {
        // Read again as it is now: somebody came in on it a moment ago, or it was called off.
        const id = setup.table.primaryKey[0]!;
        const after = (await setup.db.selectFrom(setup.table.id as never).selectAll().where(setup.db.dynamic.ref(id) as never, '=', keyOf(setup, judged.row) as never).limit(1).executeTakeFirst()) as Row | undefined;
        const again = after === undefined ? null : await judge(setup, after, rows, now());
        return refuse(again !== null && !again.ok ? again : { ok: false, why: 'none', row: null });
      }
      const person = await personOf(setup, came);
      const name = setup.word.person.name === undefined ? null : person?.[setup.word.person.name];
      const { table } = setup;
      // As somebody who may read no personal data sees the row: what stands on a screen, everybody reads.
      const seen = staffInstants(maskRow(came, table, false), table, setup.dialect);
      return reply.send({
        data: {
          ok: true as const,
          first: typeof name === 'string' ? (name.trim().split(/\s+/)[0] ?? '') : '',
          startsAt: iso(came[setup.word.starts]),
          place: (await placeOf(setup, came)) ?? null,
          record: Object.fromEntries((screen.show ?? []).filter((column) => table.columns.has(column)).map((column) => [column, seen[column]])),
        },
      });
    },
  );

  const targetOf = (setup: PassSetup, table: WriteTarget['table']): WriteTarget => ({ connectionId: setup.connectionId, view: setup.view, table, db: setup.db, dialect: setup.dialect, timezone: setup.timezone });

  /** Writes that the row's person agreed to this text; one that stands already is the same yes. */
  async function agree(setup: PassSetup, row: Row, text: unknown, values: Row, context: WriteContext, actor: Actor): Promise<void> {
    const signed = setup.word.signed!;
    const { table } = setup.signed!;
    try {
      await deps.writes.create({
        target: targetOf(setup, table),
        values: { ...values, [signed.person]: row[setup.word.person.column], [signed.of]: text },
        context,
        announce: async (record) => {
          const pk = Object.fromEntries(table.primaryKey.map((column) => [column, record[column]]));
          await afterRecordWrite(deps.app, { request: null, actor, meta: deps.meta, connectionId: setup.connectionId, table, action: 'create', entity: { connectionId: setup.connectionId, table: table.id, pk, label: pkLabel(table, pk) }, before: null, after: record, origin: 'dashboard' });
        },
      });
    } catch (error) {
      if (!isUniqueViolation(error) && !(error instanceof AppError)) throw error;
    }
  }

  /** Moves the row to "in", if it is still as good as it was read; null when it is not, or its app's own rules refuse the move. */
  async function letIn(setup: PassSetup, row: Row, set: Row, context: WriteContext, actor: Actor): Promise<Row | null> {
    const { table, word, db } = setup;
    const id = table.primaryKey[0]!;
    const pk = { [id]: row[id] };
    try {
      const done = await deps.writes.update({
        target: targetOf(setup, table),
        pk,
        values: { ...set, [word.state.column]: word.state.in },
        before: row,
        context,
        skipIfNone: true,
        refine: (update) => update.where(db.dynamic.ref(word.state.column) as never, '=', row[word.state.column] as never),
        announce: async (moved) => {
          if (moved.after === null) return;
          await afterRecordWrite(deps.app, { request: null, actor, meta: deps.meta, connectionId: setup.connectionId, table, action: 'update', entity: { connectionId: setup.connectionId, table: table.id, pk, label: pkLabel(table, pk) }, before: moved.before, after: moved.after, origin: 'dashboard' });
        },
      });
      return done.count === 0 ? null : (done.after ?? row);
    } catch (error) {
      if (error instanceof AppError) return null;
      throw error;
    }
  }
}

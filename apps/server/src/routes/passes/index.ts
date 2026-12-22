// SPDX-License-Identifier: MIT
/**
 * `POST /apps/:key/look-up` — a pass read at the desk (`lookUp`).
 *
 * Whether whoever holds the code may come in now, or why not (`passes/judge.ts`),
 * and what the app shows of the row, as far as the caller's own role reads it.
 * The code is in no answer: the page knows what was scanned. A row the caller
 * does not reach is told apart from an unknown code by its place alone.
 *
 * It lets nobody in: that is the move of the row's own state, made as any
 * change of the row is, with the caller's own right to make it.
 *
 * A POST, so a code never rides an address. Counted in the look-up bucket. Not
 * audited: it reads, and a line for every scan would bury the trail.
 */
import type { MetaDb } from '@adminium/meta';
import { connectionTenantConfig, manifestsRepo } from '@adminium/meta';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { shown } from '../../add-ons/look-up.js';
import { auditExempt } from '../../audit/coverage.js';
import type { ConnectionManager } from '../../connections/manager.js';
import { readInstant } from '../../crud/moments.js';
import { readViewFor } from '../../crud/read-view.js';
import { fetchVisible } from '../../crud/row-limit.js';
import { rowsForRequest } from '../../crud/row-reach-request.js';
import { loadSnapshotView } from '../../data-io/snapshot-view.js';
import { ForbiddenError, NotFoundError } from '../../errors.js';
import { installReachOf } from '../../installs/reach.js';
import { requireInstall, selectorOf } from '../../installs/resolve.js';
import { hasSigned, judge, judgeAddress, keyOf, PASS_WHYS, personOf, placeOf, rowOfCode, type PassJudged } from '../../passes/judge.js';
import { passSetupOf } from '../../passes/word.js';
import { NO_SECRETS } from '../../privacy/sources.js';

export interface PassRoutesDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  now?: (() => number) | undefined;
}

export const passParams = z.object({ key: z.string().min(1).max(64) });
export const passBody = z.object({ value: z.string().min(1).max(254) }).strict();
const about = {
  /** The row's key, to let them in by. */
  key: z.string(),
  /** Whose it is, as far as the caller reads people. */
  person: z.object({ key: z.string(), name: z.string().nullable() }).nullable(),
  startsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  place: z.string().nullable(),
  /** The columns the app shows. */
  record: z.record(z.string(), z.unknown()),
  /** Whether they agreed to the text in force; null when the app asks for none. */
  signed: z.boolean().nullable(),
};
export const passReply = z.object({
  data: z.union([
    z.object({ ok: z.literal(true), ...about }),
    z.object({
      ok: z.literal(false),
      why: z.enum(PASS_WHYS),
      /** When it opens (`early`), or when they came in (`in`). */
      at: z.string().nullable(),
      /** Where it is good (`elsewhere`). */
      place: z.string().nullable(),
      /** The row, where the caller reaches it. */
      row: z.object(about).nullable(),
    }),
  ]),
});

const iso = (value: unknown): string | null => readInstant(value)?.toISOString() ?? null;

export function passRoutes(deps: PassRoutesDeps): FastifyPluginAsyncZod {
  return async (app) => {
    app.post(
      '/apps/:key/look-up',
      {
        preHandler: [app.requireAuth],
        config: { rateLimitBucket: 'look-up', audit: auditExempt('reads rows the caller may already read; one audit row per scanned code would bury the trail') },
        schema: { params: passParams, body: passBody, response: { 200: passReply } },
      },
      async (request, reply) => {
        const { meta, manager } = deps;
        const none = () => new NotFoundError('This app has no look-up here.', { app: request.params.key });
        const install = await requireInstall(manifestsRepo(meta, NO_SECRETS), request.params.key, selectorOf(request), { kind: 'app', reaches: installReachOf(meta, request), unreached: none });
        const { connectionId } = install.row;
        if (connectionId === null) throw none();
        const view = await loadSnapshotView(meta, connectionId);
        const { db, dialect } = await manager.data(connectionId);
        const timezone = (await connectionTenantConfig(meta, connectionId))?.timezone ?? 'UTC';
        const setup = await passSetupOf({ meta, view, db: db as never, dialect, timezone }, request.params.key);
        if (setup === null) throw none();
        if (!(await request.can(`table:${connectionId}:${setup.table.id}:read`))) throw new ForbiddenError('Your role does not read these rows.');
        const rows = await rowsForRequest(meta, request, connectionId, view.model);
        const readView = await readViewFor(request, view);
        const reads = await request.can(`table:${connectionId}:${setup.people.id}:read`);
        const now = (deps.now ?? Date.now)();

        const typed = request.body.value.trim();
        let judged: PassJudged;
        if (typed.includes('@')) {
          // A column the caller does not read is not theirs to search by either.
          const { email } = setup.word.person;
          const column = email === undefined ? undefined : readView.table(setup.people.id).columns.get(email);
          const found = !reads || column === undefined || column.unreadable === true ? null : await judgeAddress(setup, typed, rows, now);
          judged = found ?? { ok: false, why: 'none', row: null };
        } else {
          const row = await rowOfCode(setup, typed);
          judged = row === null ? { ok: false, why: 'unknown', row: null } : await judge(setup, row, rows, now);
        }

        const reader = { readView, request, connectionId, dialect };
        const say = async (row: NonNullable<PassJudged['row']>) => {
          const found = !reads ? null : await personOf(setup, row);
          // Their booking is within the caller's reach; they are named only where they are too.
          const person = found === null || rows === null || (await fetchVisible(rows, setup.db as never, setup.people, Object.fromEntries(setup.people.primaryKey.map((column) => [column, found[column]])), 'read')) !== undefined ? found : null;
          const name = setup.word.person.name;
          const read = person === null || name === undefined ? null : (await shown(reader, setup.people, person, [name]))[name];
          return {
            key: String(keyOf(setup, row)),
            person: person === null ? null : { key: String(person[setup.personKey]), name: typeof read === 'string' ? read : null },
            startsAt: iso(row[setup.word.starts]),
            endsAt: iso(row[setup.word.ends]),
            place: (await placeOf(setup, row)) ?? null,
            record: await shown(reader, setup.table, row, setup.word.show ?? []),
            signed: await hasSigned(setup, row),
          };
        };
        // Whether a person may come in is nobody's to keep.
        reply.header('Cache-Control', 'no-store');
        if (judged.ok) return { data: { ok: true as const, ...(await say(judged.row)) } };
        return { data: { ok: false as const, why: judged.why, at: judged.at ?? null, place: judged.place ?? null, row: judged.row === null ? null : await say(judged.row) } };
      },
    );
  };
}

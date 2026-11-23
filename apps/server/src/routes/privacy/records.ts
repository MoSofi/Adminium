// SPDX-License-Identifier: AGPL-3.0-only
/**
 * RECORD KEEPING (`/privacy/records/*`): what this server keeps and for how
 * long, who is on hold, and who opened whose record.
 *
 *   GET  /privacy/records/classes             what is kept: this server, then each app
 *   PUT  /privacy/records/classes/:app/:key   a class's period, or back to the app's
 *   GET  /privacy/records/holds               every hold
 *   POST /privacy/records/holds               place one
 *   POST /privacy/records/holds/:id/lift      lift one
 *   GET  /privacy/records/log                 who opened what; the page is itself logged
 *   POST /privacy/records/log/export          the same as a file; logged with its filters
 *   GET  /privacy/records/sweep               how the last night's sweep went
 *   POST /privacy/records/sweep/retry         the classes that failed, again
 *
 * `privacy.records` opens the page, the log and the holds. Changing a period
 * and retrying the sweep take `privacy.manage`. What happens at the end of a
 * period is the app's, and no route changes it.
 *
 * The log holds keys. A row's title is looked up here only for a reader who
 * holds that table's very `read` (and its personal columns, where the title is
 * one). Everyone else reads "A confidential document".
 */
import type { RecordClass } from '@adminium/manifest';
import {
  HoldExistsError,
  appTablesRepo,
  holdsRepo,
  manifestsRepo,
  readLogRepo,
  realTableOf,
  recordPeriodsRepo,
  settingsRepo,
  sweepRunsRepo,
  type Hold,
  type MetaDb,
  type ReadLogEntry,
  type SweepClasses,
} from '@adminium/meta';
import { Cron } from 'croner';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Kysely } from 'kysely';
import { z } from 'zod';

import { audited, auditExempt } from '../../audit/coverage.js';
import type { ConnectionManager, SourceDatabase } from '../../connections/manager.js';
import { labelColumnFor } from '../../crud/labels.js';
import { unmaskAllows } from '../../crud/mask.js';
import { logOpens } from '../../crud/read-log-door.js';
import { fetchByPk, parseRecordId } from '../../crud/records.js';
import { loadSnapshotView } from '../../data-io/snapshot-view.js';
import { serializeCsvRow, EXPORT_BOM } from '../../data-io/csv.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationFailedError } from '../../errors.js';
import { NO_SECRETS } from '../../privacy/sources.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { permissionSetAllows, type PermissionSet } from '../../rbac/resolver.js';
import { effectiveDays, logFloorApplies, LOG_FLOOR_DAYS } from '../../retention/floors.js';
import { refreshHoldKeys } from '../../retention/holds.js';
import { classFigures, sweepRecordClasses } from '../../retention/record-classes.js';

export interface RecordKeepingDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  /** When the nightly sweep runs, as its schedule says. */
  sweepCron: string;
}

const CONFIDENTIAL = 'A confidential document';
const SHORT_KEEP_DAYS = 30;
const LOG_PAGE_MAX = 200;
const LOG_FILE_MAX = 10_000;

const periodSchema = z.object({ n: z.number().int().min(1).max(1200), unit: z.enum(['days', 'months', 'years']) }).strict();
const classBody = z.object({ keep: periodSchema.nullable(), reason: z.string().trim().min(1).max(500) }).strict();
const classParams = z.object({ app: z.string().min(1).max(80), key: z.string().min(1).max(60) });
const serverParams = z.object({ key: z.enum(['activity-log', 'read-log']) });
const serverBody = z.object({ days: z.number().int().min(1).max(3650), reason: z.string().trim().min(1).max(500) }).strict();
const serverReply = z.object({ data: z.object({ days: z.number() }) });
const classQuery = z.object({ connectionId: z.string().min(1).max(64).optional() });
const holdBody = z.object({ person: z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(200), key: z.string().min(1).max(200) }).strict(), reason: z.string().trim().min(1).max(2000) }).strict();
const holdParams = z.object({ id: z.string().min(1).max(64) });
const logQuery = z.object({
  who: z.string().min(1).max(64).optional(),
  whose: z.string().min(1).max(200).optional(),
  kind: z.enum(['list', 'record', 'file', 'export', 'privacy', 'zip', 'read-log']).optional(),
  from: z.coerce.number().int().min(0).optional(),
  to: z.coerce.number().int().min(0).optional(),
  beforeAt: z.coerce.number().int().min(0).optional(),
  beforeId: z.string().min(1).max(64).optional(),
  limit: z.coerce.number().int().min(1).max(LOG_PAGE_MAX).optional(),
});
const logFileBody = logQuery.pick({ who: true, whose: true, kind: true, from: true, to: true }).strict();

const labelsReply = z.record(z.string(), z.string());
const classesReply = z.object({
  data: z.object({
    /** The next nightly sweep. */
    nextSweepAt: z.number().nullable(),
    server: z.array(z.object({ key: z.string(), days: z.number(), setting: z.number(), floorDays: z.number().nullable(), changeable: z.boolean() })),
    apps: z.array(
      z.object({
        app: z.string(),
        name: z.unknown(),
        connectionId: z.string(),
        classes: z.array(
          z.object({
            key: z.string(),
            label: labelsReply,
            what: labelsReply.nullable(),
            tables: z.array(z.string()),
            then: z.string(),
            law: z.string().nullable(),
            declared: periodSchema,
            keep: periodSchema,
            changed: z.object({ by: z.string(), at: z.number(), reason: z.string() }).nullable(),
            counts: z.array(z.object({ ref: z.string(), label: z.string(), rows: z.number().nullable() })),
            firstDue: z.string().nullable(),
            logged: z.boolean(),
          }),
        ),
      }),
    ),
  }),
});
const classReply = z.object({ data: z.object({ keep: periodSchema }) });
const holdReplyRow = z.object({
  id: z.string(),
  connectionId: z.string(),
  app: z.string(),
  table: z.string(),
  person: z.string(),
  userId: z.string().nullable(),
  reason: z.string(),
  placedBy: z.string(),
  placedAt: z.number(),
  liftedBy: z.string().nullable(),
  liftedAt: z.number().nullable(),
  active: z.boolean(),
});
const holdsReply = z.object({ data: z.array(holdReplyRow) });
const holdReply = z.object({ data: holdReplyRow });
const logReply = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      at: z.number(),
      actorId: z.string(),
      actorLabel: z.string(),
      connectionId: z.string(),
      table: z.string(),
      row: z.string(),
      subject: z.string().nullable(),
      door: z.string(),
      title: z.string().nullable(),
    }),
  ),
  next: z.object({ beforeAt: z.number(), beforeId: z.string() }).nullable(),
});
const sweepState = z.enum(['ran', 'did-not-run', 'partial', 'never-ran']);
const sweepReply = z.object({
  data: z.object({
    state: sweepState,
    at: z.number().nullable(),
    reason: z.string().nullable(),
    classes: z.record(z.string(), z.object({ action: z.string(), count: z.number(), failed: z.boolean() })),
  }),
});
const retryReply = z.object({ data: z.object({ retried: z.number(), state: sweepState }) });

/** The signed-in person asking: never an API key. */
function personOf(request: FastifyRequest): string {
  if (request.apiKeyPrincipal != null) throw new ForbiddenError('Record keeping is used by a signed-in person, not an API key.', 'FORBIDDEN');
  const id = (request as unknown as { user?: { id?: string } }).user?.id;
  if (id === undefined) throw new UnauthorizedError();
  return id;
}

const holdView = (hold: Hold) => ({
  id: hold.id,
  connectionId: hold.connectionId,
  app: hold.appKey,
  table: hold.personTable,
  person: hold.personKey,
  userId: hold.userId,
  reason: hold.reason,
  placedBy: hold.placedBy,
  placedAt: hold.placedAt,
  liftedBy: hold.liftedBy,
  liftedAt: hold.liftedAt,
  active: hold.liftedAt === null,
});

export function recordKeepingRoutes(deps: RecordKeepingDeps): FastifyPluginAsyncZod {
  const { meta, manager } = deps;
  return async (app) => {
    const records = app.rbac.require(PERMISSIONS.privacyRecords);
    const manage = app.rbac.require(PERMISSIONS.privacyManage);
    const eitherKey = async (request: FastifyRequest): Promise<void> => {
      if ((await request.can(PERMISSIONS.privacyRecords)) || (await request.can(PERMISSIONS.privacyManage))) return;
      throw new ForbiddenError('You may not open Record keeping.', 'FORBIDDEN');
    };

    /** The installed apps that declare record classes, on their databases. */
    async function classApps(): Promise<{ app: string; name: unknown; connectionId: string; classes: readonly RecordClass[] }[]> {
      const installed = await manifestsRepo(meta, NO_SECRETS).list('app');
      return installed.flatMap((entry) => {
        const document = entry.document as { recordClasses?: readonly RecordClass[]; name?: unknown };
        return entry.row.connectionId === null || document.recordClasses === undefined
          ? []
          : [{ app: entry.row.manifestKey, name: document.name ?? entry.row.manifestKey, connectionId: entry.row.connectionId, classes: document.recordClasses }];
      });
    }

    // ── what we keep ─────────────────────────────────────────────────────
    app.get('/privacy/records/classes', { preHandler: eitherKey, config: { audit: auditExempt('reading how long things are kept changes nothing') }, schema: { response: { 200: classesReply } } }, async (request) => {
      const at = app.rbac.now();
      const days = await effectiveDays(meta, at);
      const settings = settingsRepo(meta);
      const periods = new Map((await recordPeriodsRepo(meta).list()).map((one) => [`${one.connectionId}/${one.appKey}/${one.classKey}`, one]));
      const apps = [];
      for (const one of await classApps()) {
        const classes = [];
        for (const entry of one.classes) {
          const changed = periods.get(`${one.connectionId}/${one.app}/${entry.key}`);
          const keep = changed === undefined ? { n: entry.keep.n, unit: entry.keep.unit } : { n: changed.n, unit: changed.unit };
          // A database that cannot be read leaves its figures out, and the periods still show.
          const figures = await classFigures({ meta, manager, log: request.log }, one.connectionId, one.app, entry, keep).catch(() => ({ tables: [], firstDue: null, logged: false }));
          classes.push({
            key: entry.key,
            label: entry.label,
            what: entry.what ?? null,
            tables: entry.tables,
            then: entry.then,
            law: entry.law ?? null,
            declared: { n: entry.keep.n, unit: entry.keep.unit },
            keep,
            changed: changed === undefined ? null : { by: changed.changedBy, at: changed.changedAt, reason: changed.reason },
            counts: figures.tables,
            firstDue: figures.firstDue,
            logged: figures.logged,
          });
        }
        apps.push({ app: one.app, name: one.name, connectionId: one.connectionId, classes });
      }
      return {
        data: {
          nextSweepAt: new Cron(deps.sweepCron, { paused: true }).nextRun()?.getTime() ?? null,
          server: [
            { key: 'read-log', days: days.readLogDays, setting: await settings.get('retention.readLogDays'), floorDays: LOG_FLOOR_DAYS, changeable: true },
            { key: 'sign-in-events', days: SHORT_KEEP_DAYS, setting: SHORT_KEEP_DAYS, floorDays: null, changeable: false },
            { key: 'activity-log', days: days.auditLogDays, setting: await settings.get('retention.auditLogDays'), floorDays: days.floor ? LOG_FLOOR_DAYS : null, changeable: true },
          ],
          apps,
        },
      };
    });

    // The server's own two logs: a period in days, never under the floor the sweep would hold it to anyway.
    app.put(
      '/privacy/records/server/:key',
      { preHandler: manage, config: { audit: audited('rbac') }, schema: { params: serverParams, body: serverBody, response: { 200: serverReply } } },
      async (request) => {
        personOf(request);
        const { key } = request.params;
        const { days, reason } = request.body;
        const at = app.rbac.now();
        const floor = key === 'read-log' || (await logFloorApplies(meta, at)) ? LOG_FLOOR_DAYS : 30;
        if (days < floor || days > 3650) throw new ValidationFailedError(`Keep this between ${String(floor)} and 3650 days.`, { days: 'out-of-range', floor });
        const setting = key === 'read-log' ? 'retention.readLogDays' : 'retention.auditLogDays';
        const settings = settingsRepo(meta);
        const before = await settings.get(setting);
        await settings.set(setting, days, { updatedBy: personOf(request), at });
        await app.rbac.audit(request, { category: 'settings', action: 'privacy.records.server-period', changes: { before: { key, days: before }, after: { key, days, reason } } });
        return { data: { days } };
      },
    );

    app.put(
      '/privacy/records/classes/:app/:key',
      { preHandler: manage, config: { audit: audited('rbac') }, schema: { params: classParams, querystring: classQuery, body: classBody, response: { 200: classReply } } },
      async (request) => {
        const userId = personOf(request);
        const { app: appKey, key } = request.params;
        const matches = (await classApps()).filter((one) => one.app === appKey && (request.query.connectionId === undefined || one.connectionId === request.query.connectionId));
        if (matches.length > 1) throw new ValidationFailedError('This app is installed on more than one database: say which.', { connectionId: 'required' });
        const install = matches[0];
        const entry = install?.classes.find((one) => one.key === key);
        if (install === undefined || entry === undefined) throw new NotFoundError('No such record class.', { app: appKey, key });
        const repo = recordPeriodsRepo(meta);
        const name = { connectionId: install.connectionId, appKey, classKey: key };
        const before = await repo.find(name);
        const { keep, reason } = request.body;
        if (keep === null) await repo.clear(name);
        else await repo.set({ ...name, n: keep.n, unit: keep.unit, reason, changedBy: userId, changedAt: app.rbac.now() });
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'privacy.records.period',
          connectionId: install.connectionId,
          changes: { before: { app: appKey, class: key, keep: before === null ? null : { n: before.n, unit: before.unit } }, after: { app: appKey, class: key, keep, reason } },
        });
        return { data: { keep: keep ?? { n: entry.keep.n, unit: entry.keep.unit } } };
      },
    );

    // ── holds ────────────────────────────────────────────────────────────
    app.get('/privacy/records/holds', { preHandler: records, config: { audit: auditExempt('reading the holds changes nothing') }, schema: { response: { 200: holdsReply } } }, async () => ({
      data: (await holdsRepo(meta).list()).map(holdView),
    }));

    app.post(
      '/privacy/records/holds',
      { preHandler: records, config: { audit: audited('rbac') }, schema: { body: holdBody, response: { 201: holdReply } } },
      async (request, reply) => {
        const placedBy = personOf(request);
        const { person, reason } = request.body;
        const view = await loadSnapshotView(meta, person.connectionId, { forPrivacy: true }).catch(() => null);
        const table = view?.linkTable(person.table) ?? null;
        if (view === null || table === null) throw new NotFoundError('No such table.', { table: person.table });
        const owner = (await appTablesRepo(meta).forConnection(person.connectionId)).find((record) => {
          const real = realTableOf(record);
          return real === table.id || real === table.name;
        });
        if (owner === undefined) throw new ValidationFailedError('Holds are placed on a person of an installed app.', { table: 'not-an-app-table' });
        let pk;
        try {
          pk = parseRecordId(table, person.key);
        } catch {
          throw new NotFoundError('No such person.', { key: person.key });
        }
        const { db } = await manager.data(person.connectionId);
        const row = await fetchByPk(db as unknown as Kysely<SourceDatabase>, table, pk);
        if (row === undefined) throw new NotFoundError('No such person.', { key: person.key });
        // Their account, where the table says which column holds it.
        const identity = (table.table.belongs ?? []).find((way) => 'column' in way && (way as { identity?: true }).identity === true) as { column: string } | undefined;
        const account = identity === undefined ? null : row[identity.column];
        let hold: Hold;
        try {
          hold = await holdsRepo(meta).place(
            { connectionId: person.connectionId, appKey: owner.appKey, personTable: table.id, personKey: person.key, userId: typeof account === 'string' ? account : null, reason, placedBy },
            app.rbac.now(),
          );
        } catch (error) {
          if (error instanceof HoldExistsError) throw new ConflictError(error.message, 'CONFLICT', { reason: 'HOLD_EXISTS', holdId: error.holdId });
          throw error;
        }
        await app.rbac.audit(request, { category: 'settings', action: 'privacy.records.hold', connectionId: person.connectionId, changes: { after: { holdId: hold.id, table: table.id, person: person.key } } });
        return reply.status(201).send({ data: holdView(hold) });
      },
    );

    app.post(
      '/privacy/records/holds/:id/lift',
      { preHandler: records, config: { audit: audited('rbac') }, schema: { params: holdParams, response: { 200: holdReply } } },
      async (request) => {
        const by = personOf(request);
        const hold = await holdsRepo(meta).findById(request.params.id);
        if (hold === null) throw new NotFoundError('No such hold.', { id: request.params.id });
        if (!(await holdsRepo(meta).lift(hold.id, by, app.rbac.now()))) throw new ConflictError('This hold has already been lifted.', 'CONFLICT', { reason: 'HOLD_LIFTED' });
        await app.rbac.audit(request, { category: 'settings', action: 'privacy.records.lift', connectionId: hold.connectionId, changes: { after: { holdId: hold.id } } });
        return { data: holdView((await holdsRepo(meta).findById(hold.id))!) };
      },
    );

    // ── who opened what ──────────────────────────────────────────────────
    /** Each entry's title, for a reader who may read it; one row per table and key is looked up once. */
    async function titled(set: PermissionSet, rows: readonly ReadLogEntry[]): Promise<Map<string, string>> {
      const titles = new Map<string, string>();
      const views = new Map<string, Awaited<ReturnType<typeof loadSnapshotView>> | null>();
      for (const row of rows) {
        const key = `${row.connectionId}\u0000${row.tableRef}\u0000${row.rowKey}`;
        if (titles.has(key) || row.tableRef === '*') continue;
        titles.set(key, CONFIDENTIAL);
        if (!set.superAdmin && !set.grants.has(`table:${row.connectionId}:${row.tableRef}:read`)) continue;
        if (!permissionSetAllows(set, `table:${row.connectionId}:${row.tableRef}:read`)) continue;
        if (!views.has(row.connectionId)) views.set(row.connectionId, await loadSnapshotView(meta, row.connectionId, { forPrivacy: true }).catch(() => null));
        const view = views.get(row.connectionId) ?? null;
        const table = view?.linkTable(row.tableRef) ?? null;
        if (view === null || table === null) continue;
        const named = table.table.keyField ?? labelColumnFor(view, table);
        const column = named === null || named === undefined ? undefined : table.columns.get(named);
        if (column === undefined || column.secret) continue;
        if (column.masked === true && !unmaskAllows(set, row.connectionId, table.id)) continue;
        try {
          const { db } = await manager.data(row.connectionId);
          const stored = await fetchByPk(db as unknown as Kysely<SourceDatabase>, table, parseRecordId(table, row.rowKey));
          const value = stored?.[column.name];
          if (typeof value === 'string' && value.length > 0) titles.set(key, value);
        } catch {
          // A row that cannot be read now keeps the plain words.
        }
      }
      return titles;
    }

    const filterOf = (query: z.infer<typeof logFileBody>) => ({
      ...(query.who === undefined ? {} : { actorId: query.who }),
      ...(query.whose === undefined ? {} : { subjectKey: query.whose }),
      ...(query.kind === undefined ? {} : { door: query.kind }),
      ...(query.from === undefined ? {} : { from: query.from }),
      ...(query.to === undefined ? {} : { to: query.to }),
    });

    /** One row for what was just shown of the log: never one per title, or reading the log would fill it. */
    const logTheLog = async (request: FastifyRequest, rows: readonly ReadLogEntry[], what: string): Promise<void> => {
      const first = rows[0];
      if (first === undefined) return;
      await logOpens(meta, request, [{ connectionId: first.connectionId, tableRef: 'read-log', rowKey: what, subjectKey: null, door: 'read-log' }]);
    };

    app.get(
      '/privacy/records/log',
      { preHandler: records, config: { audit: auditExempt('reading the log is written to the log itself') }, schema: { querystring: logQuery, response: { 200: logReply } } },
      async (request) => {
        const { beforeAt, beforeId, limit, ...filters } = request.query;
        const size = limit ?? 50;
        const rows = await readLogRepo(meta).list({
          ...filterOf(filters),
          ...(beforeAt === undefined || beforeId === undefined ? {} : { before: { at: beforeAt, id: beforeId } }),
          limit: size + 1,
        });
        const page = rows.slice(0, size);
        await logTheLog(request, page, 'page');
        const titles = await titled(await app.rbac.resolve(request), page);
        const last = page[page.length - 1];
        return {
          data: page.map((row) => ({
            id: row.id,
            at: row.at,
            actorId: row.actorId,
            actorLabel: row.actorLabel,
            connectionId: row.connectionId,
            table: row.tableRef,
            row: row.rowKey,
            subject: row.subjectKey,
            door: row.door,
            title: titles.get(`${row.connectionId}\u0000${row.tableRef}\u0000${row.rowKey}`) ?? null,
          })),
          next: rows.length > size && last !== undefined ? { beforeAt: last.at, beforeId: last.id } : null,
        };
      },
    );

    app.post(
      '/privacy/records/log/export',
      { preHandler: records, config: { audit: audited('rbac') }, schema: { body: logFileBody } },
      async (request, reply) => {
        personOf(request);
        const rows = await readLogRepo(meta).list({ ...filterOf(request.body), limit: LOG_FILE_MAX });
        await logTheLog(request, rows, 'export');
        await app.rbac.audit(request, { category: 'export', action: 'privacy.records.log-export', changes: { after: { filters: request.body, rows: rows.length } } });
        const lines = [
          serializeCsvRow(['at', 'who', 'door', 'connection', 'table', 'row', 'whose']),
          ...rows.map((row) => serializeCsvRow([new Date(row.at).toISOString(), row.actorLabel, row.door, row.connectionId, row.tableRef, row.rowKey, row.subjectKey ?? ''])),
        ];
        return reply
          .header('content-type', 'text/csv; charset=utf-8')
          .header('content-disposition', 'attachment; filename="read-log.csv"')
          .header('cache-control', 'no-store')
          .send(`${EXPORT_BOM}${lines.join('')}`);
      },
    );

    // ── the sweep ────────────────────────────────────────────────────────
    app.get('/privacy/records/sweep', { preHandler: records, config: { audit: auditExempt('reading how the sweep went changes nothing') }, schema: { response: { 200: sweepReply } } }, async () => {
      const last = await sweepRunsRepo(meta).latest();
      return {
        data:
          last === null
            ? { state: 'never-ran' as const, at: null, reason: null, classes: {} as SweepClasses }
            : { state: last.state, at: last.startedAt, reason: last.reason, classes: last.classes },
      };
    });

    app.post('/privacy/records/sweep/retry', { preHandler: manage, config: { audit: audited('rbac') }, schema: { response: { 200: retryReply } } }, async (request) => {
      personOf(request);
      const last = await sweepRunsRepo(meta).latest();
      const failed = new Set(Object.entries(last?.classes ?? {}).filter(([, one]) => one.failed).map(([name]) => name));
      if (last === null || failed.size === 0) return { data: { retried: 0, state: last?.state ?? ('never-ran' as const) } };
      const at = app.rbac.now();
      let held;
      try {
        await refreshHoldKeys({ meta, manager });
        held = await holdsRepo(meta).heldKeys();
      } catch {
        throw new AppError(503, 'HOLDS_UNREADABLE', 'The people on hold could not be read, so nothing was deleted. Try again in a moment.');
      }
      const again = await sweepRecordClasses({ meta, manager, log: request.log }, at, held, failed);
      const classes = { ...last.classes, ...again };
      const state = Object.values(classes).some((one) => one.failed) ? ('partial' as const) : ('ran' as const);
      await sweepRunsRepo(meta).record({ startedAt: at, finishedAt: app.rbac.now(), state, classes });
      await app.rbac.audit(request, { category: 'settings', action: 'privacy.records.sweep-retry', changes: { after: { classes: [...failed], state } } });
      return { data: { retried: failed.size, state } };
    });
  };
}

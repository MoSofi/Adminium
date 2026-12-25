// SPDX-License-Identifier: MIT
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
 *   …    /privacy/records/files-left           files nothing names any more, for a Super Admin (`files-left.ts`)
 *   GET  /apps/:key/records-statement         what one app records, for its own staff (`records-statement.ts`)
 *
 * `privacy.records` opens the page, the log and the holds. Changing a period
 * and retrying the sweep take `privacy.manage`. What happens at the end of a
 * period is the app's, and no route changes it.
 *
 * The log holds keys. A row's title is looked up here only for a reader who
 * holds that table's very `read` (and its personal columns, where the title is
 * one). Everyone else reads "A confidential document".
 */
import { RECORD_CLASS_WHILE_DAYS_MIN, type RecordClass } from '@adminium/manifest';
import {
  HoldExistsError,
  connectionsRepo,
  appTablesRepo,
  holdsRepo,
  isRowHeld,
  manifestsRepo,
  type CredentialCrypto,
  readLogRepo,
  realTableOf,
  recordPeriodsRepo,
  rolesRepo,
  settingsRepo,
  sweepRunsRepo,
  usersRepo,
  type Hold,
  type MetaDb,
  type ReadLogEntry,
  type SweepClasses,
} from '@adminium/meta';
import { Cron } from 'croner';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { sql, type Kysely } from 'kysely';
import { z } from 'zod';

import { audited, auditExempt } from '../../audit/coverage.js';
import type { ConnectionManager, SourceDatabase } from '../../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import { withNamedLocks } from '../../crud/capacity/locks.js';
import { labelColumnFor } from '../../crud/labels.js';
import { unmaskAllows } from '../../crud/mask.js';
import { PRIVACY_EXPORT_REF, logOpens } from '../../crud/read-log-door.js';
import { fetchByPk, parseRecordId } from '../../crud/records.js';
import { loadSnapshotView } from '../../data-io/snapshot-view.js';
import { serializeCsvRow, EXPORT_BOM } from '../../data-io/csv.js';
import { grantKeyOf } from '../../installs/resolve.js';
import { labelEdits, type LabelEdits, labelFor, labelIn, NO_EDITS, packageScope } from '../../i18n/label-for.js';
import { recipientLocale } from '../../i18n/server-i18n.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationFailedError } from '../../errors.js';
import { tellForgetAsked } from '../../privacy/forget-later.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { SUPER_ADMIN_SLUG, permissionSetAllows, type PermissionSet } from '../../rbac/resolver.js';
import { periodTouched, printOf, waitingUntil } from '../../retention/counted-first.js';
import { effectiveDays, logFloorApplies, LOG_FLOOR_DAYS } from '../../retention/floors.js';
import { holdsLock } from '../../retention/hold-now.js';
import { refreshHoldKeys } from '../../retention/holds.js';
import { lawPeriodOf, periodInForce, shorterThan } from '../../retention/period.js';
import { classFigures, sweepRecordClasses, type ClassSweepDeps } from '../../retention/record-classes.js';
import { stayingRows } from '../../retention/stays.js';
import { onSpecialRows } from '../../special/rows.js';
import { resolveTableRef, tableRefIndex } from '../../apps/table-ref.js';
import type { FileStore } from '../../files/store.js';
import { registerFilesLeft } from './files-left.js';
import { registerRecordsStatement } from './records-statement.js';

export interface RecordKeepingDeps {
  meta: MetaDb;
  crypto: CredentialCrypto;
  manager: Pick<ConnectionManager, 'data'>;
  /** When the nightly sweep runs, as its schedule says. */
  sweepCron: string;
  /** The leave engine's step for a `bundle` class, as the nightly sweep runs it. */
  bundle?: ClassSweepDeps['bundle'];
  /** The message links that let go of a row as it goes, as the nightly sweep reads them. */
  releases?: ClassSweepDeps['releases'];
  /** The bin a deleted row's files go to. */
  files?: ClassSweepDeps['files'];
  /** Where files are kept: with it, the files left behind are listed. */
  storage?: FileStore | undefined;
}

const CONFIDENTIAL = 'A confidential document';
const SHORT_KEEP_DAYS = 30;
const LOG_PAGE_MAX = 200;
const LOG_FILE_MAX = 10_000;
const PEOPLE_MAX = 30;
/** How long somebody who presses Try again waits, at most; what is left goes the next night. */
const RETRY_MS = 2 * 60_000;
/** How far back the log's two filters look for names to offer. */
const OPTIONS_FROM = 500;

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
  kind: z.enum(['list', 'record', 'file', 'export', 'privacy', 'zip', 'read-log', 'count']).optional(),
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
            /** It only counts for now: the first day it deletes, how many rows would go, and why it waits. */
            waits: z.object({ from: z.string(), rows: z.number(), why: z.enum(['new', 'import', 'many']), of: z.array(z.object({ label: z.string(), rows: z.number() })) }).nullable(),
            /** Rows past their time that stay for as long as other records do that no class deletes, and which. */
            stays: z.object({ rows: z.number(), by: z.array(z.string()) }).nullable(),
            /** Rows past their time that go once other records have gone in their own class's time, and which. */
            together: z.object({ rows: z.number(), by: z.array(z.string()) }).nullable(),
            /** Files of rows that are not there any more: an earlier version deleted the rows and left them. */
            filesLeft: z.number(),
            /** Rows add-ons hold of rows of this class that are gone: they stay because they may be somebody's who is on hold. In which tables. */
            copiesHeld: z.object({ rows: z.number(), by: z.array(z.string()) }).nullable(),
            /** Some of its tables are kept by law, and the app names no period the law asks for. */
            lawKept: z.boolean(),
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
  /** The person, by the name their row gives; null when it can no longer be read. */
  personName: z.string().nullable(),
  placedByName: z.string().nullable(),
  appName: z.string().nullable(),
});
/** Somebody whose "delete my details" a hold refused, until they are deleted. */
const forgetAskedRow = z.object({
  connectionId: z.string(),
  table: z.string(),
  person: z.string(),
  personName: z.string().nullable(),
  appName: z.string(),
  askedAt: z.number(),
  /** What they answered when the app asked what becomes of what they made. */
  choice: z.string().nullable(),
  /** No hold is in the way any more. */
  due: z.boolean(),
});
const holdsReply = z.object({ data: z.array(holdReplyRow), asked: z.array(forgetAskedRow) });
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
      /** Whose record, by name, when it can be said. */
      whose: z.string().nullable(),
      app: z.string().nullable(),
      /** The opener is the top administrator. */
      top: z.boolean(),
    }),
  ),
  next: z.object({ beforeAt: z.number(), beforeId: z.string() }).nullable(),
  /** What this filter finds, and the whole log. */
  total: z.number(),
  all: z.number(),
  /** Who has opened something, and whose records were opened: what the two filters offer. */
  options: z.object({
    who: z.array(z.object({ id: z.string(), label: z.string() })),
    whose: z.array(z.object({ key: z.string(), label: z.string() })),
  }),
});
const peopleQuery = z.object({ q: z.string().trim().max(80).default('') });
const peopleReply = z.object({
  data: z.array(z.object({ connectionId: z.string(), app: z.string(), appName: z.string(), table: z.string(), key: z.string(), name: z.string(), onHold: z.boolean() })),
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

/** What an app's manifest calls one of its tables. */
interface TableWords {
  ref: string;
  label?: unknown;
  labelPlural?: unknown;
  keep?: { law?: unknown };
}

/** The manifest's word for `rows` of a table, in `locale`: its one-row label for one, its plural otherwise. */
function countLabel(table: TableWords | undefined, rows: number | null, locale: string, edits: LabelEdits): string | undefined {
  const words = (value: unknown): string | undefined =>
    typeof value === 'string' ? labelFor(edits, value, value) : value !== null && typeof value === 'object' ? labelIn(edits, value as Record<string, string>, locale) : undefined;
  if (table === undefined) return undefined;
  return rows === 1 ? words(table.label) : (words(table.labelPlural) ?? words(table.label));
}

/** A table's name without its schema: a record keeps `people`, the log `public.people`. */
const bareName = (table: string): string => table.slice(table.lastIndexOf('.') + 1);

/** The signed-in person asking: never an API key. */
function personOf(request: FastifyRequest): string {
  if (request.apiKeyPrincipal != null) throw new ForbiddenError('Record keeping is used by a signed-in person, not an API key.', 'FORBIDDEN');
  const id = (request as unknown as { user?: { id?: string } }).user?.id;
  if (id === undefined) throw new UnauthorizedError();
  return id;
}

const holdRow = (hold: Hold) => ({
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
  const { meta, crypto, manager } = deps;
  return async (app) => {
    const records = app.rbac.require(PERMISSIONS.privacyRecords);
    const manage = app.rbac.require(PERMISSIONS.privacyManage);
    const eitherKey = async (request: FastifyRequest): Promise<void> => {
      if ((await request.can(PERMISSIONS.privacyRecords)) || (await request.can(PERMISSIONS.privacyManage))) return;
      throw new ForbiddenError('You may not open Record keeping.', 'FORBIDDEN');
    };

    /** The installed apps that declare record classes, on their databases. */
    async function classApps(): Promise<{ app: string; id: string; install: string; name: unknown; connectionId: string; classes: readonly RecordClass[]; tables: readonly TableWords[] }[]> {
      const installed = await manifestsRepo(meta, crypto).list('app');
      return installed.flatMap((entry) => {
        const document = entry.document as { recordClasses?: readonly RecordClass[]; name?: unknown; requiredSchema?: { tables?: readonly TableWords[] } };
        return entry.row.connectionId === null || document.recordClasses === undefined
          ? []
          : [{ app: entry.row.manifestKey, id: entry.row.id, install: grantKeyOf(entry.row), name: document.name ?? entry.row.manifestKey, connectionId: entry.row.connectionId, classes: document.recordClasses, tables: document.requiredSchema?.tables ?? [] }];
      });
    }

    /** What an add-on calls one of its tables. */
    async function addOnTable(connectionId: string, table: string, locale: string): Promise<string> {
      for (const entry of await manifestsRepo(meta, crypto).list('add-on')) {
        const tables = (entry.document as { requiredSchema?: { tables?: readonly TableWords[] } } | null)?.requiredSchema?.tables ?? [];
        const ref = Object.entries(await appTablesRepo(meta).realNames(connectionId, entry.row.manifestKey)).find(([, real]) => bareName(real) === bareName(table))?.[0];
        const words = ref === undefined ? undefined : tables.find((one) => one.ref === ref);
        if (words !== undefined) return countLabel(words, null, locale, NO_EDITS) ?? words.ref;
      }
      return bareName(table);
    }

    // ── what we keep ─────────────────────────────────────────────────────
    app.get('/privacy/records/classes', { preHandler: [app.requireAuth, eitherKey], config: { audit: auditExempt('reading how long things are kept changes nothing') }, schema: { response: { 200: classesReply } } }, async (request) => {
      const at = app.rbac.now();
      const days = await effectiveDays(meta, at);
      const settings = settingsRepo(meta);
      const periods = new Map((await recordPeriodsRepo(meta).list()).map((one) => [`${one.connectionId}/${one.appKey}/${one.classKey}`, one]));
      const apps = [];
      const staying = await stayingRows(meta);
      const locale = await recipientLocale(meta, request.apiKeyPrincipal != null ? null : ((request as unknown as { user?: { id?: string } }).user?.id ?? null));
      for (const one of await classApps()) {
        const edits = await labelEdits(meta, packageScope('app', one.app), one.install, locale);
        const classes = [];
        const refOf = new Map(Object.entries(await appTablesRepo(meta).realNames(one.connectionId, one.app)).map(([ref, real]) => [bareName(real), ref]));
        const nameOf = (table: string): string => countLabel(one.tables.find((words) => words.ref === refOf.get(bareName(table))), null, locale, edits) ?? refOf.get(bareName(table)) ?? bareName(table);
        for (const entry of one.classes) {
          const changed = periods.get(`${one.connectionId}/${one.app}/${entry.key}`);
          const keep = periodInForce(entry, changed);
          // A database that cannot be read leaves its figures out, and the periods still show.
          const figures = await classFigures({ meta, crypto, manager, log: request.log }, one.connectionId, one.app, entry, keep).catch(() => ({ tables: [], firstDue: null, logged: false }));
          const waits = await waitingUntil(meta, `${one.connectionId}/${one.app}/${entry.key}`, printOf(one.id, entry, keep), at);
          const stays = staying[`${one.connectionId}/${one.app}/${entry.key}`];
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
            // A count says its rows in the reader's language: "1 letter", "2 letters".
            counts: figures.tables.map((count) => ({ ...count, label: countLabel(one.tables.find((table) => table.ref === count.ref), count.rows, locale, edits) ?? count.label })),
            firstDue: waits?.from ?? figures.firstDue,
            waits: waits === null ? null : { ...waits, of: waits.of.map((of) => ({ label: nameOf(of.table), rows: of.rows })) },
            stays: stays === undefined || stays.rows === 0 ? null : { rows: stays.rows, by: stays.by.map(nameOf) },
            together: stays === undefined || stays.waits === 0 ? null : { rows: stays.waits, by: stays.waitsFor.map(nameOf) },
            filesLeft: stays?.files ?? 0,
            copiesHeld: stays?.copies === undefined ? null : { rows: stays.copies.rows, by: await Promise.all(stays.copies.by.map((table) => addOnTable(one.connectionId, table, locale))) },
            lawKept: entry.law === undefined && entry.tables.some((ref) => one.tables.find((table) => table.ref === ref)?.keep?.law !== undefined),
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
        // As the app may not write one shorter: a membership that lapses for a weekend.
        if (keep !== null && entry.keep.while !== undefined && keep.unit === 'days' && keep.n < RECORD_CLASS_WHILE_DAYS_MIN) {
          throw new ValidationFailedError(`Keep this at least ${String(RECORD_CLASS_WHILE_DAYS_MIN)} days.`, { days: 'out-of-range', floor: RECORD_CLASS_WHILE_DAYS_MIN });
        }
        // What the law asks for, as the app names it, is the least there is.
        const least = lawPeriodOf(entry);
        if (keep !== null && least !== null && shorterThan(keep, least)) {
          throw new ValidationFailedError(`The law asks that these are kept for ${String(least.n)} ${least.unit}: a shorter period is not taken.`, { keep: 'out-of-range', floor: least });
        }
        // The week before the period: stopped in between, the class waits for no reason, and nothing goes too early.
        const [had, has] = [periodInForce(entry, before), periodInForce(entry, keep)];
        if (had.n !== has.n || had.unit !== has.unit) await periodTouched(meta, `${install.connectionId}/${appKey}/${key}`, app.rbac.now());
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

    // ── names ────────────────────────────────────────────────────────────
    const viewOf = (connectionId: string, kept: Map<string, Promise<SnapshotView | null>>): Promise<SnapshotView | null> => {
      let view = kept.get(connectionId);
      if (view === undefined) kept.set(connectionId, (view = loadSnapshotView(meta, connectionId, { forPrivacy: true }).catch(() => null)));
      return view;
    };

    /** The name a row goes by, or null. Never a personal or secret column for somebody who may not read it. */
    async function nameOfRow(view: SnapshotView, connectionId: string, table: ResolvedTable, key: string, set: PermissionSet): Promise<string | null> {
      const named = table.table.keyField ?? labelColumnFor(view, table);
      const column = named === null || named === undefined ? undefined : table.columns.get(named);
      if (column === undefined || column.secret) return null;
      if (table.table.readLog !== undefined && !set.superAdmin && !set.grants.has(`table:${connectionId}:${table.id}:read`)) return null;
      try {
        const { db } = await manager.data(connectionId);
        const row = await fetchByPk(db as unknown as Kysely<SourceDatabase>, table, parseRecordId(table, key));
        const value = row?.[column.name];
        return typeof value === 'string' && value.length > 0 ? value : null;
      } catch {
        return null;
      }
    }

    /** The app a table belongs to, by its name. */
    async function appNames(connectionId: string): Promise<Map<string, { key: string; name: string }>> {
      const names = new Map((await classApps()).filter((one) => one.connectionId === connectionId).map((one) => [one.app, typeof one.name === 'string' ? one.name : one.app]));
      const out = new Map<string, { key: string; name: string }>();
      for (const record of await appTablesRepo(meta).forConnection(connectionId)) {
        const app = { key: record.appKey, name: names.get(record.appKey) ?? record.appKey };
        out.set(bareName(realTableOf(record)), app);
      }
      return out;
    }

    /** Holds as the page shows them: who, who placed it, and which app. */
    async function holdsShown(holds: readonly Hold[], set: PermissionSet) {
      const views = new Map<string, Promise<SnapshotView | null>>();
      const apps = new Map<string, Map<string, { key: string; name: string }>>();
      const out = [];
      for (const hold of holds) {
        const view = await viewOf(hold.connectionId, views);
        const table = view?.linkTable(hold.personTable) ?? null;
        if (!apps.has(hold.connectionId)) apps.set(hold.connectionId, await appNames(hold.connectionId));
        const placer = await usersRepo(meta).findById(hold.placedBy).catch(() => null);
        out.push({
          ...holdRow(hold),
          personName: view === null || table === null ? null : await nameOfRow(view, hold.connectionId, table, hold.personKey, set),
          placedByName: placer?.name ?? null,
          appName: apps.get(hold.connectionId)?.get(bareName(hold.personTable))?.name ?? hold.appKey,
        });
      }
      return out;
    }

    /** Who asked to be deleted while a hold stood in the way and still holds an address: one line a person, the longest waiting first. */
    async function askedShown(set: PermissionSet): Promise<z.infer<typeof forgetAskedRow>[]> {
      const holds = await holdsRepo(meta).asked();
      if (holds.length === 0) return [];
      const held = await holdsRepo(meta).heldKeys();
      const views = new Map<string, Promise<SnapshotView | null>>();
      const out = new Map<string, z.infer<typeof forgetAskedRow>>();
      for (const hold of holds) {
        const names = await appNames(hold.connectionId);
        for (const ask of hold.asks) {
          const id = `${hold.connectionId}\u0000${ask.table}\u0000${ask.key}`;
          const before = out.get(id);
          const due = hold.liftedAt !== null && !isRowHeld(held, hold.connectionId, ask.table, ask.key);
          if (before !== undefined) {
            before.due &&= due;
            if (ask.at < before.askedAt) before.askedAt = ask.at;
            continue;
          }
          const view = await viewOf(hold.connectionId, views);
          const table = view?.linkTable(ask.table) ?? null;
          // A database that cannot be read now loses nobody's request: it is listed without a name.
          let done = false;
          if (table !== null) {
            try {
              const { db } = await manager.data(hold.connectionId);
              const row = await fetchByPk(db as unknown as Kysely<SourceDatabase>, table, parseRecordId(table, ask.key));
              done = row === undefined || row[ask.email] === null || row[ask.email] === '';
            } catch {
              done = false;
            }
          }
          if (done) continue;
          out.set(id, {
            connectionId: hold.connectionId,
            table: ask.table,
            person: ask.key,
            personName: view === null || table === null ? null : await nameOfRow(view, hold.connectionId, table, ask.key, set),
            appName: names.get(bareName(ask.table))?.name ?? hold.appKey,
            askedAt: ask.at,
            choice: ask.choice,
            due,
          });
        }
      }
      return [...out.values()].sort((a, b) => a.askedAt - b.askedAt);
    }

    // People to place a hold on: the tables an app's record classes say a row's person lives in.
    app.get(
      '/privacy/records/people',
      { preHandler: records, config: { audit: auditExempt('finding a name to place a hold on changes nothing') }, schema: { querystring: peopleQuery, response: { 200: peopleReply } } },
      async (request) => {
        // `!` escapes the wildcards: a backslash reads differently on MySQL.
        const needle = request.query.q.toLowerCase().replace(/[!%_]/g, (one) => `!${one}`);
        const held = new Set((await holdsRepo(meta).active()).map((hold) => `${hold.connectionId}\u0000${hold.personTable}\u0000${hold.personKey}`));
        const out: z.infer<typeof peopleReply>['data'] = [];
        for (const install of await classApps()) {
          const view = await loadSnapshotView(meta, install.connectionId, { forPrivacy: true }).catch(() => null);
          if (view === null) continue;
          const real = await appTablesRepo(meta).realNames(install.connectionId, install.app);
          const tables = new Map<string, ResolvedTable>();
          for (const entry of install.classes) {
            for (const ref of entry.tables) {
              const own = real[ref] === undefined ? null : view.linkTable(real[ref]!);
              const column = entry.person?.[ref];
              if (own === null || column === undefined) continue;
              const relation = view.model.relations.find((one) => one.from.tableId === own.id && one.from.columns.length === 1 && one.from.columns[0] === column);
              const target = relation === undefined ? (own.primaryKey.length === 1 && own.primaryKey[0] === column ? own : null) : view.linkTable(relation.to.tableId);
              // A read-logged table gives no names here: this list is no door of its log.
              if (target !== null && target.table.readLog === undefined) tables.set(target.id, target);
            }
          }
          const { db } = await manager.data(install.connectionId);
          const source = db as unknown as Kysely<SourceDatabase>;
          for (const table of tables.values()) {
            const label = table.table.keyField ?? labelColumnFor(view, table);
            const pk = table.primaryKey[0];
            if (label === null || label === undefined || pk === undefined || table.primaryKey.length !== 1) continue;
            let query = source.selectFrom(table.id as never).select([sql.ref(pk).as('person_key'), sql.ref(label).as('person_name')] as never);
            if (needle !== '') query = query.where(sql<boolean>`lower(${sql.ref(label)}) like ${`%${needle}%`} escape '!'` as never);
            const rows = (await query.orderBy(sql.ref(label) as never).limit(PEOPLE_MAX).execute()) as { person_key: unknown; person_name: unknown }[];
            for (const row of rows) {
              if (typeof row.person_name !== 'string') continue;
              const key = String(row.person_key);
              out.push({ connectionId: install.connectionId, app: install.app, appName: typeof install.name === 'string' ? install.name : install.app, table: table.id, key, name: row.person_name, onHold: held.has(`${install.connectionId}\u0000${table.id}\u0000${key}`) });
            }
          }
        }
        return { data: out.slice(0, PEOPLE_MAX) };
      },
    );

    // ── holds ────────────────────────────────────────────────────────────
    app.get('/privacy/records/holds', { preHandler: records, config: { audit: auditExempt('reading the holds changes nothing') }, schema: { response: { 200: holdsReply } } }, async (request) => {
      const set = await app.rbac.resolve(request);
      return { data: await holdsShown(await holdsRepo(meta).list({ active: true }), set), asked: await askedShown(set) };
    });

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
        const { db, dialect } = await manager.data(person.connectionId);
        const source = db as unknown as Kysely<SourceDatabase>;
        const row = await fetchByPk(source, table, pk);
        if (row === undefined) throw new NotFoundError('No such person.', { key: person.key });
        // Their account, where the table says which column holds it.
        const identity = (table.table.belongs ?? []).find((way) => 'column' in way && (way as { identity?: true }).identity === true) as { column: string } | undefined;
        const account = identity === undefined ? null : row[identity.column];
        let hold: Hold;
        try {
          // Waits for the rows the nightly deletion is taking at this moment: whatever it takes after is asked about this hold.
          hold = await withNamedLocks({ db: source, dialect }, [holdsLock(person.connectionId)], () =>
            holdsRepo(meta).place(
              { connectionId: person.connectionId, appKey: owner.appKey, personTable: table.id, personKey: person.key, userId: typeof account === 'string' ? account : null, reason, placedBy },
              app.rbac.now(),
            ),
          );
        } catch (error) {
          if (error instanceof HoldExistsError) throw new ConflictError(error.message, 'CONFLICT', { reason: 'HOLD_EXISTS', holdId: error.holdId });
          throw error;
        }
        await app.rbac.audit(request, { category: 'settings', action: 'privacy.records.hold', connectionId: person.connectionId, changes: { after: { holdId: hold.id, table: table.id, person: person.key } } });
        return reply.status(201).send({ data: (await holdsShown([hold], await app.rbac.resolve(request)))[0]! });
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
        const set = await app.rbac.resolve(request);
        // Whoever asked to be deleted while it stood: due from now on, unless another hold is on them.
        const asks = (await holdsRepo(meta).asked()).find((one) => one.id === hold.id)?.asks ?? [];
        if (asks.length > 0) {
          const due = (await askedShown(set)).find((one) => one.due && one.connectionId === hold.connectionId && asks.some((ask) => ask.table === one.table && ask.key === one.person));
          if (due !== undefined) await tellForgetAsked({ meta, hub: app.hasDecorator('realtime') ? app.realtime : undefined }, 'due', due.appName, app.rbac.now());
        }
        return { data: (await holdsShown([(await holdsRepo(meta).findById(hold.id))!], set))[0]! };
      },
    );

    // ── who opened what ──────────────────────────────────────────────────
    /** Each entry's title, for a reader who may read it; one row per table and key is looked up once. */
    async function titled(set: PermissionSet, rows: readonly ReadLogEntry[]): Promise<Map<string, string>> {
      const titles = new Map<string, string>();
      const views = new Map<string, Awaited<ReturnType<typeof loadSnapshotView>> | null>();
      for (const row of rows) {
        const key = `${row.connectionId}\u0000${row.tableRef}\u0000${row.rowKey}`;
        // A count names no row: there is no title to look up.
        if (titles.has(key) || row.tableRef === '*' || row.door === 'count') continue;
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

    const whoseKey = (row: ReadLogEntry): string => `${row.connectionId}\u0000${row.tableRef}\u0000${row.subjectKey ?? ''}`;

    /** The people's table a special table's subject names: by its link, or, on an add-on's, by the table the row says. Null when it cannot be told. */
    async function specialPeople(connectionId: string, tableRef: string, subjectKey: string): Promise<ResolvedTable | null> {
      const view = await loadSnapshotView(meta, connectionId).catch(() => null);
      const table = view?.linkTable(tableRef) ?? null;
      const special = table?.table.special;
      if (view === null || table === null || special === undefined) return null;
      const link = view.model.relations.find((one) => one.through === null && one.from.tableId === table.id && one.from.columns.length === 1 && one.from.columns[0] === special.subject);
      if (link !== undefined) return view.linkTable(link.to.tableId);
      if (!table.columns.has('person_table')) return null;
      const { db } = await manager.data(connectionId);
      const [row] = (await onSpecialRows(table, () => db.selectFrom(table.id as never).select(sql.ref('person_table').as('ref') as never).where(sql.ref(special.subject), '=', subjectKey).limit(1).execute())) as { ref?: unknown }[];
      const at = typeof row?.ref === 'string' ? resolveTableRef(await tableRefIndex(meta, connectionId, view.model), row.ref) : null;
      return at === null ? null : view.linkTable(at.tableId);
    }

    /** Whose each entry is by name, which app it is of, and which openers are the top administrator: each asked once. */
    async function whoseNames(set: PermissionSet, rows: readonly ReadLogEntry[]) {
      const views = new Map<string, Promise<SnapshotView | null>>();
      const apps = new Map<string, string>();
      const whose = new Map<string, string>();
      const top = new Set<string>();
      const appsOf = new Map<string, Map<string, { key: string; name: string }>>();
      const actors = new Set<string>();
      for (const row of rows) {
        actors.add(row.actorId);
        if (row.tableRef === '*' || row.tableRef === 'read-log' || row.tableRef === PRIVACY_EXPORT_REF) continue;
        if (!appsOf.has(row.connectionId)) appsOf.set(row.connectionId, await appNames(row.connectionId));
        const owner = appsOf.get(row.connectionId)?.get(bareName(row.tableRef));
        if (owner !== undefined) apps.set(`${row.connectionId}\u0000${row.tableRef}`, owner.name);
        const key = whoseKey(row);
        if (row.subjectKey === null || whose.has(key)) continue;
        const view = await viewOf(row.connectionId, views);
        const table = view?.linkTable(row.tableRef) ?? null;
        const subject = table?.table.readLog?.subject;
        if (view !== null && table === null) {
          // A special table is in no view of this page. Whose the row is says the people's own table, never that one.
          const people = await specialPeople(row.connectionId, row.tableRef, row.subjectKey);
          const name = people === null ? null : await nameOfRow(view, row.connectionId, people, row.subjectKey, set);
          if (name !== null) whose.set(key, name);
          continue;
        }
        if (view === null || table === null || subject === undefined) continue;
        const relation = view.model.relations.find((one) => one.from.tableId === table.id && one.from.columns.length === 1 && one.from.columns[0] === subject);
        const target = relation === undefined ? table : view.linkTable(relation.to.tableId);
        const name = target === null ? null : await nameOfRow(view, row.connectionId, target, row.subjectKey, set);
        if (name !== null) whose.set(key, name);
      }
      for (const actor of actors) {
        const held = await rolesRepo(meta).rolesForUser(actor).catch(() => []);
        if (held.some((role) => role.slug === SUPER_ADMIN_SLUG)) top.add(actor);
      }
      return { whose, apps, top };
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
        const log = readLogRepo(meta);
        // Counted before this page is written to the log, so the count is of what the page shows.
        const total = await log.count(filterOf(filters));
        const all = await log.count();
        await logTheLog(request, page, 'page');
        const set = await app.rbac.resolve(request);
        const titles = await titled(set, page);
        const last = page[page.length - 1];
        const recent = await log.list({ limit: OPTIONS_FROM });
        const named = await whoseNames(set, [...page, ...recent]);
        const whose = new Map<string, string>();
        for (const row of recent) if (row.subjectKey !== null) whose.set(row.subjectKey, named.whose.get(whoseKey(row)) ?? row.subjectKey);
        return {
          total,
          all,
          options: {
            who: [...new Map(recent.map((row) => [row.actorId, row.actorLabel])).entries()].map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label)),
            whose: [...whose.entries()].map(([key, label]) => ({ key, label })).sort((a, b) => a.label.localeCompare(b.label)),
          },
          data: page.map((row) => ({
            whose: named.whose.get(whoseKey(row)) ?? null,
            app: named.apps.get(`${row.connectionId}\u0000${row.tableRef}`) ?? null,
            top: named.top.has(row.actorId),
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
        await refreshHoldKeys({ meta, crypto, manager });
        held = await holdsRepo(meta).heldKeys();
      } catch {
        throw new AppError(503, 'HOLDS_UNREADABLE', 'The people on hold could not be read, so nothing was deleted. Try again in a moment.');
      }
      const again = await sweepRecordClasses({ meta, crypto, manager, log: request.log, bundle: deps.bundle, releases: deps.releases, files: deps.files, forMs: RETRY_MS }, at, held, failed);
      const classes = { ...last.classes, ...again };
      const state = Object.values(classes).some((one) => one.failed) ? ('partial' as const) : ('ran' as const);
      await sweepRunsRepo(meta).record({ startedAt: at, finishedAt: app.rbac.now(), state, classes });
      await app.rbac.audit(request, { category: 'settings', action: 'privacy.records.sweep-retry', changes: { after: { classes: [...failed], state } } });
      return { data: { retried: failed.size, state } };
    });

    if (deps.storage !== undefined) registerFilesLeft(app, { meta, storage: deps.storage, connections: () => connectionsRepo(meta, crypto).list() });
    registerRecordsStatement(app, { meta, crypto });
  };
}

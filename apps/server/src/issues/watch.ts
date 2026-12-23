// SPDX-License-Identifier: MIT
/**
 * A ROW ISSUED WHEN ANOTHER MOVES (`issues`, plan 92 LA32): a certificate
 * when an enrolment completes.
 *
 * Heard at every write any door announces, a total worked out after a save
 * (`cause: 'settled'`) included: a watched column that moved into one of its
 * values (or a row made holding one) queues a job, once per watched row
 * (`issues.make:<install>:<key>:<row>`). The job, after the write committed:
 *
 *  - reads the install's manifest and the watched row again, and makes
 *    nothing when the row is gone, its column moved away, or a `where` no
 *    longer holds;
 *  - makes nothing when a row of the made table already names it (`link`):
 *    once per watched row, whoever made the first;
 *  - otherwise writes the made row as Adminium (never a person, never a rule
 *    the owner may delete) through the write service, so the made table's
 *    own rules give it its code and stamps, and announces it as any new row
 *    (the audit row, the app's mail on it, live screens, rules).
 *
 * A database away throws, and the job tries again; a write refused for good
 * (a required column the values left empty) is logged and not tried again.
 * An undo and a forgetting are never heard: they put back or empty, and
 * issue nothing.
 */
import { issuesSchema, type Issue } from '@adminium/manifest';
import { appTablesRepo, connectionTenantConfig, manifestsRepo, type MetaDb } from '@adminium/meta';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { z } from 'zod';

import { afterRecordWrite, publishChildWrite, tellRowBelow, type RecordWriteEvent } from '../crud/after-record-write.js';
import type { Row } from '../crud/mask.js';
import { pkLabel } from '../crud/records.js';
import { venueClock } from '../crud/venue-time.js';
import { isUniqueViolation } from '../crud/decided-columns.js';
import { readInstant } from '../crud/moments.js';
import { normalizeWriteValue } from '../crud/write-values.js';
import { createWriteService, type RecordWriteService } from '../crud/write-service.js';
import { writeStores } from '../crud/write-stores.js';
import type { JobRegistry } from '../jobs/registry.js';
import { tellPostings } from '../ledgers/announce.js';
import { rowKeyOf, type PayableSources } from '../payments/payables.js';

export const ISSUES_MAKE_JOB = 'issues.make';

/** How long the list of installs that issue rows is kept before it is read again. */
const LIST_TTL_MS = 30_000;

/** A manifest reader that never touches a credential. */
const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('issuing a row never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('issuing a row never reads a credential');
  },
};

export interface IssueDeps {
  meta: MetaDb;
  sources: Pick<PayableSources, 'table' | 'readRow'>;
  writes?: RecordWriteService | undefined;
  app?: FastifyInstance | undefined;
  enqueue?: ((input: { kind: string; payload: Record<string, unknown>; dedupeKey: string; maxAttempts: number }) => Promise<unknown>) | undefined;
  now?: (() => number) | undefined;
  warn?: ((fields: Record<string, unknown>, message: string) => void) | undefined;
}

/** One install's issue, with its tables' real names. */
export interface Declared {
  installId: string;
  appKey: string;
  connectionId: string;
  issue: Issue;
  names: Readonly<Record<string, string>>;
  /** The app's tables as its manifest declares them: which table a link column names. */
  links: ReadonlyMap<string, ReadonlyMap<string, string>>;
}

/** The app's declared links: table ref → (link column → the table ref it names). */
function linksOf(document: Record<string, unknown>): Map<string, Map<string, string>> {
  const out = new Map<string, Map<string, string>>();
  const tables = ((document['requiredSchema'] as { tables?: unknown[] } | undefined)?.tables ?? []) as { ref?: string; columns?: { ref?: string; type?: string; references?: string }[] }[];
  for (const table of tables) {
    if (typeof table.ref !== 'string') continue;
    out.set(table.ref, new Map((table.columns ?? []).flatMap((column) => (column.type === 'fk' && typeof column.ref === 'string' && typeof column.references === 'string' ? [[column.ref, column.references] as const] : []))));
  }
  return out;
}

/** Whether a stored value is one of the word's values: a yes as 1 or true, a number as its text. */
export function among(value: unknown, values: readonly (string | number | boolean)[]): boolean {
  const said = (one: unknown): string | null => (one === null || one === undefined ? null : one === true ? '1' : one === false ? '0' : typeof one === 'bigint' ? one.toString() : String(one));
  const here = said(value);
  return here !== null && values.some((candidate) => said(candidate) === here);
}

/** A day so many whole months after `day` (YYYY-MM-DD), kept to the month's last day: 31 January and a month is 28 February. */
export function addMonths(day: string, months: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const index = y * 12 + (m - 1) + months;
  const year = Math.floor(index / 12);
  const month = index - year * 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return `${String(year).padStart(4, '0')}-${String(month + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

/**
 * The first day of the month a stored date (or moment) falls in, on the
 * venue's calendar: `YYYY-MM-01`. A day is its own month; a moment is read
 * on the venue's clock (a completion at 00:30 on 1 April in Lisbon is April's,
 * whatever UTC says). Null for an empty or unreadable value.
 */
export function monthOf(value: unknown, zone: string): string | null {
  if (value === null || value === undefined || value === '') return null;
  const text = value instanceof Date ? null : String(value);
  if (text !== null && /^\d{4}-\d{2}-\d{2}$/.test(text)) return `${text.slice(0, 7)}-01`;
  const at = value instanceof Date ? value : readInstant(text!);
  if (at === null || Number.isNaN(at.getTime())) return null;
  return `${venueClock(at, zone).day.slice(0, 7)}-01`;
}

/** Every install that issues rows, read at most every 30 seconds. */
export function declaredList(meta: MetaDb) {
  let cached: { at: number; list: Declared[] } | null = null;
  return async (now: number): Promise<Declared[]> => {
    if (cached !== null && now - cached.at < LIST_TTL_MS) return cached.list;
    const list: Declared[] = [];
    for (const entry of await manifestsRepo(meta, NO_SECRETS).list('app')) {
      if (entry.row.status !== 'installed' || entry.row.connectionId === null) continue;
      const document = entry.document as Record<string, unknown>;
      const parsed = issuesSchema.safeParse(document['issues']);
      if (!parsed.success) continue;
      const names = await appTablesRepo(meta).realNames(entry.row.connectionId, entry.row.manifestKey);
      for (const issue of parsed.data) list.push({ installId: entry.row.id, appKey: entry.row.manifestKey, connectionId: entry.row.connectionId, issue, names, links: linksOf(document) });
    }
    cached = { at: now, list };
    return list;
  };
}

/** Whether a table is the one a real name says (`public.enrolments`, `enrolments`). */
export const isTable = (table: { id: string; name: string }, real: string | undefined): boolean => real !== undefined && (table.id === real || table.name === real || table.id.endsWith(`.${real}`));

/** The one job that makes what a watched row is owed. */
export const issueJobKey = (one: Pick<Declared, 'installId' | 'issue'>, rowKey: string): string => `${ISSUES_MAKE_JOB}:${one.installId}:${one.issue.key}:${rowKey}`;

/** Hears every announced write: a watched column moved into its values queues its row. Never throws. */
export function createIssueWatch(deps: IssueDeps) {
  const declared = declaredList(deps.meta);
  return {
    async onRecordEvent(event: RecordWriteEvent): Promise<void> {
      if (event.action === 'delete' || event.after === null || event.cause === 'undo' || event.cause === 'forget') return;
      try {
        for (const one of await declared((deps.now ?? Date.now)())) {
          const { issue } = one;
          if (one.connectionId !== event.connectionId || !isTable(event.table, one.names[issue.when.table])) continue;
          const moved = among(event.after[issue.when.column], issue.when.to) && (event.before === null || !among(event.before[issue.when.column], issue.when.to));
          if (!moved) continue;
          const rowKey = rowKeyOf(event.table, event.after);
          await deps.enqueue?.({ kind: ISSUES_MAKE_JOB, payload: { installId: one.installId, key: issue.key, connectionId: one.connectionId, rowKey }, dedupeKey: issueJobKey(one, rowKey), maxAttempts: 10 });
        }
      } catch (error) {
        deps.warn?.({ err: error, table: event.table.id }, 'issues: a move could not be heard');
      }
    },
  };
}

export type IssueOutcome = 'made' | 'had' | 'gone' | 'not-now' | 'refused';

/** Makes the row a watched row is owed, once. Throws while it cannot finish (a database away), so the job tries again. */
export async function makeIssued(deps: IssueDeps, input: { installId: string; key: string; connectionId: string; rowKey: string }): Promise<IssueOutcome> {
  const installed = await manifestsRepo(deps.meta, NO_SECRETS).findById(input.installId);
  if (installed === null || installed.row.status !== 'installed' || installed.row.connectionId !== input.connectionId) return 'gone';
  const document = installed.document as Record<string, unknown>;
  const parsed = issuesSchema.safeParse(document['issues']);
  const issue = parsed.success ? parsed.data.find((one) => one.key === input.key) : undefined;
  if (issue === undefined) return 'gone';
  const names = await appTablesRepo(deps.meta).realNames(input.connectionId, installed.row.manifestKey);
  const links = linksOf(document);
  const watchedName = names[issue.when.table];
  const madeName = names[issue.make];
  if (watchedName === undefined || madeName === undefined) return 'gone';
  const watched = await deps.sources.table(input.connectionId, watchedName);
  const made = await deps.sources.table(input.connectionId, madeName);
  if (watched === null || made === null || watched.table.primaryKey.length !== 1) return 'gone';
  const row = await deps.sources.readRow(input.connectionId, watchedName, input.rowKey);
  if (row === null) return 'gone';

  /** A path's value: a column of the watched row, or of the row its link names (read once). */
  const linked = new Map<string, Row | null>();
  const valueAt = async (path: string): Promise<unknown> => {
    const [first, second] = path.split('.') as [string, string | undefined];
    if (second === undefined) return row[first];
    const target = links.get(issue.when.table)?.get(first);
    const key = row[first];
    if (target === undefined || names[target] === undefined || key === null || key === undefined) return null;
    if (!linked.has(first)) linked.set(first, await deps.sources.readRow(input.connectionId, names[target]!, String(key)));
    return linked.get(first)?.[second] ?? null;
  };

  // Still owed now: the column holds one of its values, and every `where` holds.
  if (!among(row[issue.when.column], issue.when.to)) return 'not-now';
  for (const condition of issue.where ?? []) if (!among(await valueAt(condition.column), condition.in)) return 'not-now';

  const key = row[watched.table.primaryKey[0]!];
  const db = made.target.db;
  const now = (deps.now ?? Date.now)();
  const zone = (await connectionTenantConfig(deps.meta, input.connectionId))?.timezone ?? 'UTC';
  const today = venueClock(new Date(now), zone).day;
  const values: Row = issue.link === undefined ? {} : { [issue.link]: key };
  for (const [column, value] of Object.entries(issue.values)) {
    if ('from' in value) {
      values[column] = (await valueAt(value.from)) ?? null;
      continue;
    }
    if ('monthOf' in value) {
      values[column] = monthOf(await valueAt(value.monthOf), zone);
      continue;
    }
    if (value.months === undefined) {
      values[column] = today;
      continue;
    }
    const months = Number(await valueAt(value.months));
    values[column] = (await valueAt(value.months)) === null || !Number.isInteger(months) || months < 0 ? null : addMonths(today, months);
  }

  if (issue.per === undefined) {
    // Once per watched row: a row that names it already, whoever made it.
    const had = (await db.selectFrom(made.table.id as never).select(sql.lit(1).as('one')).where(sql.ref(issue.link!), '=', key as never).limit(1).execute()) as unknown[];
    if (had.length > 0) return 'had';
  } else {
    // Once per key (`per`): a row holding those values already, whichever watched row made it. A key with an empty part is none.
    if (issue.per.some((column) => values[column] === null || values[column] === undefined)) return 'not-now';
    let query = db.selectFrom(made.table.id as never).select(sql.lit(1).as('one'));
    for (const column of issue.per) query = query.where(sql.ref(column), '=', normalizeWriteValue(made.table.columns.get(column)!, values[column]) as never);
    if (((await query.limit(1).execute()) as unknown[]).length > 0) return 'had';
  }

  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  const actor = { kind: 'system' as const, id: null, label: 'Issued by Adminium' };
  try {
    await writes.create({
      target: made.target,
      values,
      context: { origin: 'automation', hops: 0, actor, request: null },
      // The rows a template gave it, told as new rows too.
      announceChild: async (of, row) => {
        if (deps.app === undefined) return;
        const { connectionId } = input;
        publishChildWrite(deps.app, { connectionId, table: of, action: 'create', pk: Object.fromEntries(of.primaryKey.map((column) => [column, row[column]])), row });
        await tellRowBelow(deps.app, { connectionId, table: of, row, origin: 'automation' });
      },
      // Told as any new row is: the audit row, the app's mail on it ("certificate earned"), live screens, rules.
      announce: async (created, _values, postings) => {
        if (deps.app === undefined) return;
        const pk = Object.fromEntries(made.table.primaryKey.map((column) => [column, created[column]]));
        await afterRecordWrite(deps.app, {
          request: null,
          actor,
          meta: deps.meta,
          connectionId: input.connectionId,
          table: made.table,
          action: 'create',
          entity: { connectionId: input.connectionId, table: made.table.id, pk, label: pkLabel(made.table, pk) },
          before: null,
          after: created,
          origin: 'automation',
        });
        // What the made row handed to a ledger, told as at any door: an add-on's own rules hear its rows move.
        await tellPostings(deps.app, { connectionId: input.connectionId, view: made.target.view, postings, origin: 'automation', actor });
      },
    });
  } catch (error) {
    // Two first rows of one key at once: the other one made it, and its unique set kept this one out.
    if (issue.per !== undefined && isUniqueViolation(error)) return 'had';
    // A database away is tried again; a row its own table refuses (a required column left empty) is said, once.
    if (error instanceof Error && /ECONN|timeout|terminat|closed/i.test(error.message)) throw error;
    deps.warn?.({ err: error, install: input.installId, key: input.key }, 'issues: the row could not be made');
    return 'refused';
  }
  return 'made';
}

const issuePayload = z.object({ installId: z.string().min(1).max(64), key: z.string().min(1).max(60), connectionId: z.string().min(1).max(64), rowKey: z.string().min(1).max(400) }).strict();

export function registerIssueHandler(registry: JobRegistry, deps: IssueDeps): void {
  registry.registerJobHandler(ISSUES_MAKE_JOB, issuePayload, async (payload) => ({ outcome: await makeIssued(deps, payload) }), { internal: true });
}

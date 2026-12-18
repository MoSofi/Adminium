// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A MATCHED LINK FILLED LATER (`column.linkBy`, plan 92 LA38): the learner's
 * progress saved before their enrolment was written is linked to it once it
 * is.
 *
 * Heard at every write any door announces: a row of a matched table made, or
 * one whose `on` columns moved, queues a job per rule and row
 * (`linkBy.fill:<install>:<table>.<column>:<row>`). The job, after the write
 * committed, reads the matched row again and picks the link again for the
 * rows that name none and match it, and for the rows that named it (they may
 * match another now, or none): at most {@link FILL_MOST} rows a run, each
 * written through the write service as Adminium, so the totals over the link
 * settle and the change is announced as any other. The rest are picked by
 * their own next write.
 *
 * A database away throws, and the job tries again. An undo and a forgetting
 * are never heard: they put back or empty.
 */
import { appTablesRepo, manifestsRepo, type MetaDb } from '@adminium/meta';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { z } from 'zod';

import type { JobRegistry } from '../jobs/registry.js';
import { pkOfRowKey, rowKeyOf, type PayableSources } from '../payments/payables.js';
import { afterRecordWrite, type RecordWriteEvent } from '../crud/after-record-write.js';
import { sameLink } from '../crud/decided-columns.js';
import { linkBysOf, pickLink } from '../crud/link-by.js';
import type { Row } from '../crud/mask.js';
import { pkLabel } from '../crud/records.js';
import { createWriteService, type RecordWriteService } from '../crud/write-service.js';
import { writeStores } from '../crud/write-stores.js';

export const LINK_FILL_JOB = 'linkBy.fill';

/** The most rows one run picks again. */
export const FILL_MOST = 500;

/** How long the list of installs that match links is kept before it is read again. */
const LIST_TTL_MS = 30_000;

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('filling a link never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('filling a link never reads a credential');
  },
};

export interface LinkFillDeps {
  meta: MetaDb;
  sources: Pick<PayableSources, 'table' | 'readRow'>;
  writes?: RecordWriteService | undefined;
  app?: FastifyInstance | undefined;
  enqueue?: ((input: { kind: string; payload: Record<string, unknown>; dedupeKey: string; maxAttempts: number }) => Promise<unknown>) | undefined;
  now?: (() => number) | undefined;
  warn?: ((fields: Record<string, unknown>, message: string) => void) | undefined;
}

/** One matched link of an install: the table it is on, its column, the matched table and the columns it reads there. */
interface Declared {
  installId: string;
  connectionId: string;
  table: string;
  column: string;
  matched: string;
  on: readonly string[];
  names: Readonly<Record<string, string>>;
}

const linkByShape = z.object({ table: z.string(), on: z.array(z.object({ column: z.string(), equals: z.string() })).min(1) });

/** The app's matched links, by the tables its manifest declares. */
function linksOf(document: Record<string, unknown>): { table: string; column: string; matched: string; on: string[] }[] {
  const tables = ((document['requiredSchema'] as { tables?: unknown[] } | undefined)?.tables ?? []) as { ref?: unknown; columns?: { ref?: unknown; rules?: Record<string, unknown> }[] }[];
  return tables.flatMap((table) =>
    (table.columns ?? []).flatMap((column) => {
      const parsed = linkByShape.safeParse(column.rules?.['linkBy']);
      if (!parsed.success || typeof table.ref !== 'string' || typeof column.ref !== 'string') return [];
      return [{ table: table.ref, column: column.ref, matched: parsed.data.table, on: parsed.data.on.map((pair) => pair.column) }];
    }),
  );
}

/** Every install that matches links, read at most every 30 seconds. */
function declaredList(meta: MetaDb) {
  let cached: { at: number; list: Declared[] } | null = null;
  return async (now: number): Promise<Declared[]> => {
    if (cached !== null && now - cached.at < LIST_TTL_MS) return cached.list;
    const list: Declared[] = [];
    for (const entry of await manifestsRepo(meta, NO_SECRETS).list('app')) {
      if (entry.row.status !== 'installed' || entry.row.connectionId === null) continue;
      const links = linksOf(entry.document as Record<string, unknown>);
      if (links.length === 0) continue;
      const names = await appTablesRepo(meta).realNames(entry.row.connectionId, entry.row.manifestKey);
      for (const link of links) list.push({ installId: entry.row.id, connectionId: entry.row.connectionId, ...link, names });
    }
    cached = { at: now, list };
    return list;
  };
}

/** Whether a table is the one a real name says (`public.enrolments`, `enrolments`). */
const isTable = (table: { id: string; name: string }, real: string | undefined): boolean => real !== undefined && (table.id === real || table.name === real || table.id.endsWith(`.${real}`));

/** Hears every announced write: a matched row made, or moved, queues the links it may fill. Never throws. */
export function createLinkFillWatch(deps: LinkFillDeps) {
  const declared = declaredList(deps.meta);
  return {
    async onRecordEvent(event: RecordWriteEvent): Promise<void> {
      if (event.action === 'delete' || event.after === null || event.cause === 'undo' || event.cause === 'forget' || event.cause === 'settled') return;
      try {
        for (const one of await declared((deps.now ?? Date.now)())) {
          if (one.connectionId !== event.connectionId || !isTable(event.table, one.names[one.matched])) continue;
          const before = event.before;
          const moved = before === null || one.on.some((column) => !sameLink(before[column], event.after![column]));
          if (!moved) continue;
          const rowKey = rowKeyOf(event.table, event.after);
          await deps.enqueue?.({
            kind: LINK_FILL_JOB,
            payload: { installId: one.installId, connectionId: one.connectionId, table: one.table, column: one.column, rowKey },
            dedupeKey: `${LINK_FILL_JOB}:${one.installId}:${one.table}.${one.column}:${rowKey}`,
            maxAttempts: 10,
          });
        }
      } catch (error) {
        deps.warn?.({ err: error, table: event.table.id }, 'linkBy: a move could not be heard');
      }
    },
  };
}

export type LinkFillOutcome = { outcome: 'gone' } | { outcome: 'filled'; rows: number };

/** Picks again the links a matched row may fill or leave. Throws while it cannot finish (a database away), so the job tries again. */
export async function fillLinks(deps: LinkFillDeps, input: { installId: string; connectionId: string; table: string; column: string; rowKey: string }): Promise<LinkFillOutcome> {
  const installed = await manifestsRepo(deps.meta, NO_SECRETS).findById(input.installId);
  if (installed === null || installed.row.status !== 'installed' || installed.row.connectionId !== input.connectionId) return { outcome: 'gone' };
  const declaredLink = linksOf(installed.document as Record<string, unknown>).find((one) => one.table === input.table && one.column === input.column);
  if (declaredLink === undefined) return { outcome: 'gone' };
  const names = await appTablesRepo(deps.meta).realNames(input.connectionId, installed.row.manifestKey);
  const childName = names[declaredLink.table];
  const matchedName = names[declaredLink.matched];
  if (childName === undefined || matchedName === undefined) return { outcome: 'gone' };
  const child = await deps.sources.table(input.connectionId, childName);
  const matched = await deps.sources.table(input.connectionId, matchedName);
  if (child === null || matched === null || child.table.table === undefined) return { outcome: 'gone' };
  const rule = linkBysOf(child.table.table, child.target.view?.model).find((one) => one.column === input.column);
  if (rule === undefined || child.table.primaryKey.length === 0) return { outcome: 'gone' };
  const row = await deps.sources.readRow(input.connectionId, matchedName, input.rowKey);
  const db = child.target.db;
  const key = row?.[rule.key] ?? pkOfRowKey(matched.table, input.rowKey)?.[rule.key] ?? null;

  // The rows that name none and match the row as it stands, and the rows that named it.
  let query = db.selectFrom(child.table.id as never).selectAll();
  const matching = row === null ? null : rule.on.map((pair) => ({ column: pair.equals, value: row[pair.column] }));
  const canMatch = matching !== null && matching.every((one) => one.value !== null && one.value !== undefined);
  query = query.where((eb) =>
    eb.or([
      ...(canMatch ? [eb.and([eb(eb.ref(rule.column as never), 'is', null), ...matching.map((one) => eb(db.dynamic.ref(one.column), '=', one.value as never))])] : []),
      ...(key === null ? [] : [eb(db.dynamic.ref(rule.column), '=', key as never)]),
    ]) as never,
  );
  if (!canMatch && key === null) return { outcome: 'filled', rows: 0 };
  const rows = (await query.orderBy(sql.ref(child.table.primaryKey[0]!)).limit(FILL_MOST).execute()) as Row[];

  const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
  const actor = { kind: 'system' as const, id: null, label: 'Linked by Adminium' };
  let filled = 0;
  for (const found of rows) {
    const link = await pickLink(db, rule, found);
    if (sameLink(found[rule.column], link)) continue;
    const pk = Object.fromEntries(child.table.primaryKey.map((column) => [column, found[column]]));
    await writes.update({
      target: child.target,
      pk,
      values: { [rule.column]: link },
      before: found,
      context: { origin: 'automation', hops: 0, actor, request: null, linkFill: true },
      skipIfNone: true,
      announce: async (outcome) => {
        if (deps.app === undefined || outcome.after === null) return;
        await afterRecordWrite(deps.app, {
          request: null,
          actor,
          meta: deps.meta,
          connectionId: input.connectionId,
          table: child.table,
          action: 'update',
          entity: { connectionId: input.connectionId, table: child.table.id, pk, label: pkLabel(child.table, pk) },
          before: outcome.before,
          after: outcome.after,
          origin: 'automation',
        });
      },
    });
    filled += 1;
  }
  return { outcome: 'filled', rows: filled };
}

const fillPayload = z
  .object({ installId: z.string().min(1).max(64), connectionId: z.string().min(1).max(64), table: z.string().min(1).max(128), column: z.string().min(1).max(128), rowKey: z.string().min(1).max(400) })
  .strict();

export function registerLinkFillHandler(registry: JobRegistry, deps: LinkFillDeps): void {
  registry.registerJobHandler(LINK_FILL_JOB, fillPayload, async (payload) => fillLinks(deps, payload), { internal: true });
}

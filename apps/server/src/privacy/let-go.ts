// SPDX-License-Identifier: MIT
/**
 * WHAT THE ROWS OF A FORGOTTEN PERSON LET GO OF, once a choice emptied them
 * (`forget-choice.ts`): their files, their words in the log and in the kept
 * removed rows, their lines in staff calendars.
 *
 * None of that is in the app's database, so none of it is in the transaction
 * that empties the rows, and afterwards the columns that named the files are
 * empty: a server stopped in between would leave files nothing points at. So
 * what is about to be let go is written down first, as jobs that run some
 * minutes later ({@link noteLetGo}). The delete does the work itself as soon
 * as it stands; a job finds it done, or does it. A row a job still finds
 * filled was never emptied, its delete was refused, and is left alone.
 */
import { filesRepo, type EnqueueJobInput, type MetaDb } from '@adminium/meta';
import type { Kysely } from 'kysely';
import { z } from 'zod';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { filesStillNamed } from '../files/named-still.js';
import type { FileStore } from '../files/store.js';
import type { JobRegistry } from '../jobs/registry.js';
import { rowKeyOf } from '../payments/payables.js';
import { copyFileIds, purgeRowFiles, scrubAuditImages, scrubRemovedRows, type ImageTarget } from './erase-meta.js';
import { withTold } from './erase-rows.js';
import { forgottenFiles, stillFilled, type ForgottenRow } from './forget-choice.js';

export const LET_GO_JOB = 'privacy.let-go';
/** How long after it was written down a job looks: well past the longest a delete takes. */
export const LET_GO_AFTER_MS = 5 * 60_000;
/** Rows a job. */
const ROWS_A_JOB = 200;

export interface LetGoDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  storage?: FileStore | undefined;
  calendars?: { onErased(input: { address: string; rows: readonly { connectionId: string; table: string; key: string }[] }): Promise<unknown> } | undefined;
  now?: (() => number) | undefined;
  /** Hears of each table whose rows changed. */
  changed?: ((connectionId: string, table: string) => void) | undefined;
  /** A part that could not be done; without it, it is thrown. */
  failed?: ((error: unknown, what: string) => void) | undefined;
}

type Gone = Pick<ForgottenRow, 'key' | 'emptied'> & { table: ResolvedTable | Pick<ResolvedTable, 'id'> };

/** Lets go of it all, now. `files`: the ids the rows named, read while they did ({@link filesOf}). */
export async function letGoOf(deps: LetGoDeps, connectionId: string, rows: readonly Gone[], files: readonly string[]): Promise<void> {
  if (rows.length === 0) return;
  const now = (deps.now ?? Date.now)();
  const attempt = async (what: string, run: () => Promise<unknown>): Promise<void> => {
    try {
      await run();
    } catch (error) {
      if (deps.failed === undefined) throw error;
      deps.failed(error, what);
    }
  };
  for (const table of new Set(rows.map((one) => one.table.id))) deps.changed?.(connectionId, table);
  // Out of reach at once, then deleted. One that cannot be deleted now is in the bin, whose sweep tries again.
  await attempt('files', async () => {
    if (files.length === 0) return;
    // One that another row, or another column, names as well is still needed there.
    const { db, dialect } = await deps.manager.data(connectionId);
    const named = await filesStillNamed(db as Kysely<SourceDatabase>, dialect, await loadSnapshotView(deps.meta, connectionId, { forPrivacy: true }), files);
    const going = files.filter((id) => !named.has(id));
    for (const id of going) await filesRepo(deps.meta).markDeleted(id, now);
    if (deps.storage !== undefined) await purgeRowFiles(deps.meta, deps.storage, going, now);
  });
  await attempt('the log', async () => {
    const byTable = new Map<string, Map<string, string[]>>();
    for (const one of rows) byTable.set(one.table.id, (byTable.get(one.table.id) ?? new Map<string, string[]>()).set(one.key, 'columns' in one.table ? withTold(one.table, one.emptied) : one.emptied));
    const images = [...byTable].map(([table, columns]): ImageTarget => ({ connectionId, table, keys: [...columns.keys()], columns, own: false }));
    const removed = await scrubRemovedRows(deps.meta, images, []);
    await scrubAuditImages(deps.meta, [...images, ...removed.copies]);
  });
  await attempt('calendars', async () => await deps.calendars?.onErased({ address: '', rows: rows.map((one) => ({ connectionId, table: one.table.id, key: one.key })) }));
}

/** The files the rows name in the columns that go, read before or after they went. */
export const filesOf = (meta: MetaDb, connectionId: string, rows: readonly ForgottenRow[]): Promise<string[]> => copyFileIds(meta, forgottenFiles(connectionId, rows));

/** Writes down what rows about to be emptied will let go of. */
export async function noteLetGo(meta: MetaDb, enqueue: (job: EnqueueJobInput) => Promise<unknown>, connectionId: string, rows: readonly ForgottenRow[], now: number = Date.now()): Promise<void> {
  const byTable = new Map<string, ForgottenRow[]>();
  for (const row of rows) if (row.emptied.length > 0) byTable.set(row.table.id, [...(byTable.get(row.table.id) ?? []), row]);
  for (const [table, all] of byTable) {
    for (let i = 0; i < all.length; i += ROWS_A_JOB) {
      const some = all.slice(i, i + ROWS_A_JOB);
      const payload: z.infer<typeof letGoSchema> = { connectionId, table, columns: some[0]!.emptied, rows: [] };
      for (const row of some) payload.rows.push({ key: row.key, files: await filesOf(meta, connectionId, [row]) });
      await enqueue({ kind: LET_GO_JOB, payload, runAt: now + LET_GO_AFTER_MS, maxAttempts: 10 });
    }
  }
}

const letGoSchema = z.object({
  connectionId: z.string().min(1),
  table: z.string().min(1),
  columns: z.array(z.string()),
  rows: z.array(z.object({ key: z.string(), files: z.array(z.string()) })),
});

/** The job: whatever of it the delete did not get to. A part that fails is tried again with the whole. */
export function registerLetGoJob(registry: JobRegistry, deps: LetGoDeps): void {
  registry.registerJobHandler(
    LET_GO_JOB,
    letGoSchema,
    async (payload) => {
      const { connectionId, columns } = payload;
      const view = await loadSnapshotView(deps.meta, connectionId, { forPrivacy: true });
      let table: ResolvedTable | null = null;
      try {
        table = view.table(payload.table);
      } catch {
        // The table is gone, and its rows with it.
      }
      const now = new Map<string, Row>();
      if (table !== null && table.primaryKey.length === 1) {
        const { db } = await deps.manager.data(connectionId);
        const rows = (await (db as Kysely<SourceDatabase>).selectFrom(table.id as never).selectAll().where(table.primaryKey[0]! as never, 'in', payload.rows.map((row) => row.key) as never).execute()) as Row[];
        for (const row of rows) now.set(rowKeyOf(table, row), row);
      }
      const gone = payload.rows.filter((one) => {
        const row = now.get(one.key);
        return row === undefined || table === null || !stillFilled(table, row, columns);
      });
      await letGoOf(deps, connectionId, gone.map((one) => ({ key: one.key, emptied: columns, table: table ?? { id: payload.table } })), [...new Set(gone.flatMap((one) => one.files))]);
      return { rows: gone.length };
    },
    { internal: true },
  );
}

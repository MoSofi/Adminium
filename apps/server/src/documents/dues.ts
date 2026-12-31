// SPDX-License-Identifier: MIT
/**
 * WHAT AN ISSUED ROW IS OWED: its original, made of what the document said
 * when the row was issued.
 *
 * ─── KEPT BY THE SAVE ITSELF ───────────────────────────────────────────────
 *
 * Right before a save that issued a row is kept (`connections/before-commit.ts`),
 * everything its document would be drawn with is read through that very save
 * and written down (`adminium_original_dues`): the row, its lines, the
 * customer, the letterhead, the language. If it cannot be written down, the
 * row is not issued. A customer renamed a second later is not on the paper.
 *
 * Whichever door issues a row, it is one save on one of two writers, and both
 * tell of it (`insertRow`, `updateRows`). A row was issued by a save when its
 * state and number say so after it and did not before it, by the one reading
 * of both (`issuedStateOf`).
 *
 * ─── MADE AFTER IT ─────────────────────────────────────────────────────────
 *
 * A job makes the original as soon as the save is kept. Whoever asks for the
 * document first makes it there and then, from the same: the register keeps
 * one. A look every minute finds what a lost job or a stopped server left.
 *
 * ─── DECIDED ONCE ──────────────────────────────────────────────────────────
 *
 * Whether a row has an original at all is its add-on's word, and that word is
 * given about what was kept: the settings are those the row was issued under.
 * Originals switched on, off or from another day change nothing for a row
 * that was issued before. So a row nothing was kept of has none, for good: it
 * was issued before this, by somebody's own SQL, or with the add-on off. An
 * undo issues nothing, and neither does a new number or a second state of a
 * row that was issued without one.
 *
 * ─── A SERVER THAT STOPS IN BETWEEN ────────────────────────────────────────
 *
 * The source database and the store are two databases, so what is owed is
 * written before the save is kept, as `writing`. Found so later, the row
 * itself says whether its save was kept: issued under this number, it is
 * owed; not so after an hour, it never was. A commit that answers with an
 * error is no other case: the database may have kept it before the
 * connection was cut.
 *
 * SQLite alone: the store and the app's rows may be one file, whose one
 * writer is this very save. Then it is written through it.
 */
import type { Dialect } from '@adminium/engine';
import type { AppManifest } from '@adminium/manifest';
import { appTablesRepo, documentProfilesRepo, documentsRepo, entityKeyOf, manifestsRepo, originalDuesRepo, type DocumentProfile, type EnqueueJobInput, type MetaDb, type OriginalDue, type RecordRef } from '@adminium/meta';
import { CamelCasePlugin, sql, type Kysely } from 'kysely';
import { z } from 'zod';

import { providerByKey } from '../add-ons/runtime.js';
import type { BeforeCommit, CommitWatch, ToldRow, WrittenTable } from '../connections/before-commit.js';
import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import { sameValue } from '../crud/write-values.js';
import { recipientLocale } from '../i18n/server-i18n.js';
import type { JobRegistry } from '../jobs/registry.js';
import { appDocumentDetached } from './app-documents.js';
import { keptAs } from './frozen.js';
import { issuedColumns, issuedStateOf, issuingTable, movedMark, notIssued, originalKeyOf, tellNotMade, type IssuingTable } from './originals.js';
import { DOCUMENT_RENDER_CONTRACT, DOCUMENT_RENDER_VERSION, renderingProviderOf, type IssuedState } from './provider.js';
import { HELD_AGAIN_MS, keepForLater, keepWithoutSource, heldAtOnce, renderOwed, type RenderDeps } from './render.js';
import { neverDrawn } from './subject.js';

export const ORIGINALS_JOB_KIND = 'documents.originals';
export const ORIGINALS_SCHEDULE_NAME = 'documents-originals';
/** Originals one job makes: a send of many hundreds is many jobs. */
const PER_JOB = 20;
/** How long what is known of a table's words is used before they are read again. */
const WORDS_MS = 1_000;
/** The look leaves what is new to its own job. */
const JOB_HEAD_START_MS = 60_000;
/** After this long, a save that is not known to have been kept was not. */
const UNKEPT_MS = 60 * 60_000;
/** The add-on is off, or not loaded: this often, and the owner hears of it after so many. */
const OFF_AGAIN_MS = 10 * 60_000;
const OFF_TIMES = 12;
/** What is written down of a row that was issued and is gone: an undo may still put it back. */
const GONE = 'row-gone';

/** Manifests are only read here. */
const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('the documents never write a manifest');
  },
  decrypt: (value: string): string => value,
};

type Db = Kysely<SourceDatabase>;

export interface DuesDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data' | 'metaSharesDatabaseWith' | 'connections'>;
  pipeline: RenderDeps;
  enqueue: (input: EnqueueJobInput) => Promise<unknown>;
  now?: (() => number) | undefined;
}

/** Before mail: a mail about the row waits for its original, and only for minutes. */
const jobFor = (ids: readonly string[]): EnqueueJobInput => ({ kind: ORIGINALS_JOB_KIND, payload: { ids: [...ids] }, dedupeKey: `${ORIGINALS_JOB_KIND}:${ids[0]!}`, maxAttempts: 3, priority: 1 });

const chunks = (ids: readonly string[]): string[][] => Array.from({ length: Math.ceil(ids.length / PER_JOB) }, (_, n) => ids.slice(n * PER_JOB, (n + 1) * PER_JOB));

/** The watch over the saves of one connection. */
export function createDuesWatch(deps: DuesDeps): (connectionId: string) => CommitWatch {
  const { meta, pipeline } = deps;
  const now = deps.now ?? Date.now;

  return (connectionId) => {
    const known = new Map<string, { until: number; table: Promise<IssuingTable | null> }>();
    let shares: Promise<boolean> | undefined;

    const issuing = (table: WrittenTable): Promise<IssuingTable | null> => {
      const at = Date.now();
      const kept = known.get(table.id);
      if (kept !== undefined && kept.until > at && kept.until - at <= WORDS_MS) return kept.table;
      const asked = issuingTable(meta, connectionId, table);
      known.set(table.id, { until: at + WORDS_MS, table: asked });
      asked.catch(() => known.delete(table.id));
      return asked;
    };

    /** The store, as this save may write to it. */
    const storeWithin = async (db: Db, dialect: Dialect): Promise<Pick<MetaDb, 'db'>> => {
      if (dialect !== 'sqlite') return meta;
      shares ??= deps.manager.connections.getDsns(connectionId).then((dsns) => deps.manager.metaSharesDatabaseWith(dsns?.dataDsn ?? null));
      return (await shares) ? { db: db.withPlugin(new CamelCasePlugin({ maintainNestedObjectKeys: true })) as unknown as MetaDb['db'] } : meta;
    };

    /** The add-on a document is drawn by is the app's and switched on. One that does not run then starts, or failed to. */
    const isOn = async (appKey: string, profile: DocumentProfile): Promise<boolean> => {
      const app = await manifestsRepo(meta, NO_SECRETS).findInScope(appKey, connectionId);
      return app !== null && !(await appDocumentDetached(meta, app.document as AppManifest, undefined, profile.kind, profile.addOnKey, undefined, connectionId));
    };

    /** The app's documents that are originals of a row in this state. */
    const profilesFor = async ({ table, appKey }: { table: WrittenTable; appKey: string }, state: IssuedState): Promise<DocumentProfile[]> => {
      const runtime = pipeline.runtime();
      const owned = (await documentProfilesRepo(meta).listOwnedBy(connectionId, appKey)).filter((one) => one.enabled && one.table === table.id);
      const out = new Map<string, DocumentProfile>();
      for (const profile of owned) {
        if (out.has(profile.kind)) continue;
        const entry = runtime === null ? null : providerByKey(runtime, DOCUMENT_RENDER_CONTRACT, DOCUMENT_RENDER_VERSION, profile.addOnKey);
        const provider = entry === null ? null : renderingProviderOf(entry.module);
        // An add-on that is switched on and not running cannot be asked which kinds it makes for such a row: what it needs to answer later is kept for each.
        // An add-on that answers with an error is asked again when the original is made. The row is issued all the same.
        const says = (ask: (of: NonNullable<typeof provider>) => boolean, otherwise: boolean): boolean => {
          try {
            return ask(provider!);
          } catch (cause) {
            pipeline.logger?.warn({ err: cause, connectionId, addOnKey: profile.addOnKey, kind: profile.kind }, 'an add-on could not say what its document needs; the original is owed');
            return otherwise;
          }
        };
        // Switched off for the app, it draws nothing: nothing is owed, and no mail waits for it.
        const makes = (await isOn(appKey, profile)) && (provider === null || says((of) => of.originals?.().some((one) => one.kind === profile.kind && one.when === state) === true, true));
        // An app that does not say what the document needs can have none made of it: nothing is owed, and nobody is told of it for ever.
        if (makes && !(provider !== null && says((of) => neverDrawn(of.describe(profile.kind).slots, profile as { mapping: object; options: object }), false))) out.set(profile.kind, profile);
      }
      return [...out.values()];
    };

    return {
      columns: async (table) => {
        const found = await issuing(table);
        if (found === null) return null;
        const { person } = found;
        return [...new Set([...issuedColumns(found), ...(person !== null && table.columns.has(person) ? [person] : [])])];
      },

      before: async (db, rows, as): Promise<BeforeCommit | null> => {
        const { dialect } = await deps.manager.data(connectionId);
        const store = await storeWithin(db, dialect);
        const dues = originalDuesRepo(store);
        const at = now();
        const ids: string[] = [];
        let language: string | undefined;
        // Read once for a save of many rows.
        const makers = new Map<string, Promise<DocumentProfile[]>>();

        // A row made just now is no row an original was ever made of.
        const made = new Map<string, ToldRow[]>();
        for (const row of rows) if (row.was === null) made.set(row.table.id, [...(made.get(row.table.id) ?? []), row]);
        if (as !== 'again') for (const [table, some] of made) {
          const pks = some.map((one) => one.pk);
          await documentsRepo(store as MetaDb).endRows(connectionId, table, pks);
          await dues.forgetRows(connectionId, table, pks);
        }
        if (as === 'sample') return null;

        for (const written of rows) {
          const found = await issuing(written.table);
          if (found === null) continue;
          const row = await currentRow(db, written);
          if (row === undefined) continue;
          const entity: RecordRef = { connectionId, table: written.table.id, pk: written.pk as RecordRef['pk'], label: entityKeyOf(written.pk) };
          if (written.was !== null && found.person !== null && String(written.was[found.person]) !== String(row[found.person])) await follow(store, entity, written.was[found.person], row[found.person]);
          const is = issuedStateOf(found, row);
          if (is.state === null || is.number === null) continue;
          const state = is.state;
          const was = written.was === null ? null : issuedStateOf(found, written.was);
          if (was !== null && was.state === is.state && was.number === is.number) continue;
          // An undo puts back what was there, with what was decided of it.
          if (as === 'again') continue;
          // Issued before this save: under what number it was, or null.
          const before = was !== null && was.state !== null && (was.state === is.state || is.state === 'issued') ? was.number : null;
          const which = `${written.table.id} ${is.state}`;
          const profiles = makers.get(which) ?? profilesFor({ table: written.table, appKey: found.appKey }, state);
          makers.set(which, profiles);
          for (const profile of await profiles) {
            const forRows = (profile.options as { where?: { column: string; in: unknown[] } }).where;
            if (forRows !== undefined && !forRows.in.some((value) => sameValue(value, row[forRows.column]))) continue;
            const key = originalKeyOf(entity, profile.kind, is.number);
            const have = (await documentsRepo(meta).originalsOf(connectionId, entity)).map((one) => one.original!.key);
            if (have.includes(key)) continue;
            if (before !== null) {
              const owed = (await dues.ofRow(connectionId, entity)).map((one) => one.key);
              if (owed.includes(key) || ![...have, ...owed].includes(originalKeyOf(entity, profile.kind, before))) continue;
            }
            // What it has been owed since it was issued is not taken for what it is now that it is void.
            if (state === 'void' && (await dues.ofRow(connectionId, entity)).some((one) => one.key === key && keptAs(one) === 'issued')) continue;
            language ??= (await recipientLocale(meta, null)).replaceAll('_', '-');
            const ownLanguage = language;
            let kept: { frozen: string; row: string | null } | null;
            let error: string | null = null;
            try {
              kept = await reading(db, dialect, () => keepForLater(pipeline, { profile, pk: written.pk, at, as: state, db, ownLanguage }));
              if (kept === null) continue;
            } catch (cause) {
              // It cannot be read now, and could not have been before: no reason not to issue the row, and the owner is told by whoever makes it.
              pipeline.logger?.warn({ err: cause, connectionId, table: written.table.id }, 'what an issued row says could not be read for its original');
              kept = { frozen: await keepWithoutSource(pipeline, { profile, at, as: state, db, ownLanguage }), row: null };
              error = cause instanceof Error ? cause.message : String(cause);
            }
            // Whoever issues it can put it right now, and not once it is locked under a number.
            if (written.by !== undefined && error === null) {
              const { frozen } = kept;
              const reasons = await reading(db, dialect, () => heldAtOnce(pipeline, { profile, pk: written.pk, as: state, frozen, db })).catch((cause: unknown) => {
                pipeline.logger?.warn({ err: cause, connectionId, table: written.table.id }, 'an add-on could not say whether the document of a row can be made; the row is issued');
                return [];
              });
              if (reasons.length > 0) throw await notIssued(meta, reasons, written.by.userId);
            }
            ids.push(await dues.write({ key, profileId: profile.id, kind: profile.kind, connectionId, entity, entityRow: kept.row, number: is.number, frozen: kept.frozen, error }, at));
          }
        }
        if (ids.length === 0) return null;

        return {
          kept: async () => {
            try {
              await originalDuesRepo(meta).kept(ids, now() + JOB_HEAD_START_MS);
              for (const some of chunks(ids)) await deps.enqueue(jobFor(some));
            } catch (error) {
              pipeline.logger?.warn({ err: error, connectionId }, 'the originals of issued rows are made a little later');
            }
          },
        };
      },
    };
  };
}

/** A row that goes to another customer stays the row its originals are of. */
async function follow(store: Pick<MetaDb, 'db'>, entity: RecordRef, from: unknown, to: unknown): Promise<void> {
  const documents = documentsRepo(store as MetaDb);
  const dues = originalDuesRepo(store);
  for (const one of await documents.originalsOf(entity.connectionId, entity)) {
    const mark = movedMark(one.original!.row, from, to);
    if (mark !== null) await documents.setOriginalRow(one.id, mark);
  }
  for (const one of await dues.ofRow(entity.connectionId, entity)) {
    const mark = movedMark(one.entityRow, from, to);
    if (mark !== null) await dues.setRow(one.id, mark);
  }
}

async function currentRow(db: Db, written: ToldRow): Promise<Record<string, unknown> | undefined> {
  let query = db.selectFrom(written.table.id).selectAll();
  for (const [column, value] of Object.entries(written.pk)) query = query.where((eb) => eb(db.dynamic.ref(column), '=', value));
  return (await query.executeTakeFirst()) as Record<string, unknown> | undefined;
}

/** `read`, which may fail without taking the save with it: Postgres ends a transaction at its first failed statement. */
async function reading<T>(db: Db, dialect: Dialect, read: () => Promise<T>): Promise<T> {
  if (dialect !== 'postgres') return await read();
  await sql`savepoint adm_original`.execute(db);
  try {
    const out = await read();
    await sql`release savepoint adm_original`.execute(db);
    return out;
  } catch (error) {
    await sql`rollback to savepoint adm_original`.execute(db);
    throw error;
  }
}

/** One due looked at: its original made, or when it is tried again written down. */
export async function makeDue(deps: Pick<DuesDeps, 'meta' | 'pipeline' | 'now'>, id: string, jobId: string | null = null): Promise<'made' | 'none' | 'later'> {
  const dues = originalDuesRepo(deps.meta);
  const due = await dues.findById(id);
  if (due === null) return 'none';
  const at = (deps.now ?? Date.now)();
  const drop = async (): Promise<'none'> => {
    await dues.remove([due.id]);
    return 'none';
  };
  const profile = await profileOf(deps.meta, due);
  let reason: string;
  try {
    const outcome = await renderOwed(deps.pipeline, { profileId: profile?.id ?? due.profileId, pk: due.entity.pk, jobId });
    if (outcome.status === 'rendered') {
      await dues.remove([due.id]);
      return 'made';
    }
    // Why, and when it is tried again, is written down already.
    if (outcome.status === 'failed') return 'later';
    if (outcome.reason === 'no-original') return 'none';
    if (outcome.reason === 'row-gone' || outcome.reason === 'nothing-owed' || outcome.reason === 'not-for-row') {
      // The row does not say what it was issued as. Another server may be about to keep that save.
      if (due.state === 'writing' && at - due.createdAt > UNKEPT_MS) return await drop();
      if (due.state !== 'writing') {
        if (due.error === GONE && at >= due.nextAt) return await drop();
        await dues.tried(due.id, { state: due.state, attempts: due.attempts, nextAt: due.error === GONE ? due.nextAt : at + UNKEPT_MS, error: GONE });
        return 'later';
      }
      await dues.tried(due.id, { state: due.state, attempts: due.attempts, nextAt: at + OFF_AGAIN_MS, error: due.error });
      return 'later';
    }
    reason = outcome.reason;
  } catch (error) {
    // The whole connection is gone, and its rows with it.
    if ((await deps.meta.db.selectFrom('adminium_connections').select('id').where('id', '=', due.connectionId).executeTakeFirst()) === undefined) return await drop();
    reason = error instanceof Error ? error.message : String(error);
    deps.pipeline.logger?.warn({ err: error, dueId: due.id }, 'an original that is owed could not be made yet');
  }
  // Nothing draws it now: its add-on is off or being updated, or a database is away.
  const attempts = due.attempts + 1;
  const long = attempts >= OFF_TIMES;
  await dues.tried(due.id, { state: long ? 'failed' : due.state === 'writing' ? 'waiting' : due.state, attempts, nextAt: at + (long ? HELD_AGAIN_MS : OFF_AGAIN_MS), error: reason });
  if (attempts === OFF_TIMES) await tellNotMade(deps.pipeline, { entity: due.entity, number: due.number, error: reason, says: null, at });
  return 'later';
}

/** The mapping it is drawn by: its own, else, for an app installed again, the one of the same kind on the same table. */
async function profileOf(meta: MetaDb, due: OriginalDue): Promise<DocumentProfile | null> {
  const profiles = documentProfilesRepo(meta);
  const own = await profiles.findById(due.profileId);
  if (own !== null) return own;
  for (const record of await appTablesRepo(meta).forConnection(due.connectionId)) {
    const found = (await profiles.listOwnedBy(due.connectionId, record.appKey)).find((one) => one.kind === due.kind && one.table === due.entity.table);
    if (found !== undefined) return found;
  }
  return null;
}

export function registerOriginalsHandler(registry: JobRegistry, deps: Pick<DuesDeps, 'meta' | 'pipeline' | 'now'>): void {
  registry.registerJobHandler(
    ORIGINALS_JOB_KIND,
    z.object({ ids: z.array(z.string().max(36)).min(1).max(PER_JOB) }).strict(),
    async ({ ids }, ctx) => {
      const out = { made: 0, none: 0, later: 0 };
      for (const id of ids) {
        if (ctx.signal.aborted) break;
        out[await makeDue(deps, id, ctx.jobId)] += 1;
      }
      return out;
    },
    { internal: true },
  );
}

/** The minute's look: what is owed and has no job. */
export async function enqueueDues(deps: Pick<DuesDeps, 'meta' | 'enqueue' | 'now'>): Promise<number> {
  const found = await originalDuesRepo(deps.meta).next((deps.now ?? Date.now)(), 10 * PER_JOB);
  for (const some of chunks(found.map((one) => one.id))) await deps.enqueue(jobFor(some));
  return found.length;
}

/** Whether anything is owed at all of a connection's rows: asked once, before any row is. */
export const anyOwed = async (meta: MetaDb, connectionId: string): Promise<boolean> => await originalDuesRepo(meta).any(connectionId);

/**
 * The originals of one row, made now if they can be. `waiting`: one is on its
 * way, and since when; `held`: nobody can say when there will be one.
 */
export async function settleOwed(deps: Pick<DuesDeps, 'meta' | 'pipeline' | 'now'>, connectionId: string, entity: { table: string; pk: Readonly<Record<string, unknown>> }): Promise<{ state: 'none' } | { state: 'waiting' | 'held'; since: number }> {
  const dues = originalDuesRepo(deps.meta);
  for (const due of await dues.ofRow(connectionId, entity)) await makeDue(deps, due.id);
  const left = await dues.ofRow(connectionId, entity);
  if (left.length === 0) return { state: 'none' };
  return { state: left.some((one) => one.state === 'held' || one.state === 'failed') ? 'held' : 'waiting', since: Math.min(...left.map((one) => one.createdAt)) };
}

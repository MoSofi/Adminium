// SPDX-License-Identifier: MIT
/**
 * THE STORED SCHEMA, KEPT IN MEMORY BY ITS VERSION.
 *
 * The schema of an app's database is a document of several hundred kilobytes,
 * and its rules are as many rows again. Who writes, reads or tells of a row
 * needs both, so they are read once and the view built from them is kept.
 *
 * The rule for when it is thrown away: whoever asks reads the VERSION first
 * ({@link schemaVersion}, one small statement), and what is kept answers only
 * under the very same version. The version moves with a schema read again or
 * another one made active, a rule made, changed, switched or removed, an
 * option list edited, and anything installed, updated, attached, switched or
 * recorded. It is read from the store, never counted in this process, so a
 * change made by another server on the same database is seen as soon as one
 * made here. Within one save of many rows the version is asked once a second
 * at most (`keptRead`).
 *
 * The version is read before what it stands for. A change that lands between
 * the two is then in what was read, under the version before it, and the next
 * question reads it once more: never the other way about.
 */
import { keptRead, optionListsRepo, overridesRepo, snapshotsRepo, withPlainReads, type MetaDb, type SchemaOverride } from '@adminium/meta';
import type { DatabaseModel } from '@adminium/engine';
import { builtinOptionValues } from '@adminium/engine/config';

import { addOnTablesFor, stampOf, STAMPED_TABLES, stampParts } from '../apps/add-on-tables.js';
import { SnapshotView } from '../crud/identifiers.js';
import { applyOverrides, withoutPrivateTables } from './effective-schema.js';

/**
 * Views kept per store: a few kinds and languages of each database in use, so
 * well over a hundred on a server with many of them. The one longest unused
 * goes first. A view of a large schema (half a megabyte) holds about 0.7 MB.
 */
const KEPT_VIEWS = 300;

/** An `updatedAt` less this stays a whole number when many are added up. */
const SUM_FROM = 1_600_000_000_000;

export interface SchemaVersion {
  /** The active snapshot's id (else the newest one's). */
  snapshotId: string;
  /** Everything a view is built from, in one word. */
  stamp: string;
}

/** The version of a connection's schema and rules as they stand now, or null when it was never read. */
export function schemaVersion(meta: MetaDb, connectionId: string): Promise<SchemaVersion | null> {
  return keptRead(meta, [...STAMPED_TABLES, 'adminium_schema_overrides', 'adminium_option_lists'], `schema-version:${connectionId}`, async () => {
    const row = await meta.db
      .selectNoFrom((eb) => [
        // The snapshot `snapshotsRepo.latest` answers with: the active one, else the newest.
        eb.selectFrom('adminium_schema_snapshots').select('id').where('connectionId', '=', connectionId).orderBy('isActive', 'desc').orderBy('createdAt', 'desc').orderBy('id', 'desc').limit(1).as('snapshotId'),
        eb.selectFrom('adminium_schema_overrides').select((e) => e.fn.countAll<number>().as('n')).where('connectionId', '=', connectionId).where('status', '=', 'active').as('rules'),
        // A sum, not the newest: a rule changed by a process whose clock runs behind still moves it.
        eb.selectFrom('adminium_schema_overrides').select((e) => e.fn.sum(e('updatedAt', '-', SUM_FROM)).as('at')).where('connectionId', '=', connectionId).where('status', '=', 'active').as('rulesAt'),
        eb.selectFrom('adminium_schema_overrides').select((e) => e.fn.max('id').as('id')).where('connectionId', '=', connectionId).where('status', '=', 'active').as('newestRule'),
        eb.selectFrom('adminium_option_lists').select((e) => e.fn.countAll<number>().as('n')).as('lists'),
        eb.selectFrom('adminium_option_lists').select((e) => e.fn.sum(e('updatedAt', '-', SUM_FROM)).as('at')).as('listsAt'),
        ...stampParts(eb),
      ])
      .executeTakeFirstOrThrow();
    if (row.snapshotId === null) return null;
    return { snapshotId: row.snapshotId, stamp: [row.snapshotId, row.rules, row.rulesAt, row.newestRule, row.lists, row.listsAt, stampOf(row)].map((part) => String(part ?? '')).join(':') };
  });
}

export interface KeptViewOptions {
  /** `custom`: carry the values of each option list a rule names, a built-in list left open. `all`: the built-in lists' too. */
  lists?: 'custom' | 'all';
  /** Without the private tables; `keep-logged` still holds a read-logged one. */
  without?: 'private' | 'private-keep-logged';
  /** The reader's language, for labels kept in several. */
  locale?: string;
}

interface KeptView {
  stamp: string;
  view: SnapshotView;
}

/** By the store: two stores in one process never answer for each other. */
const keptOf = new WeakMap<object, Map<string, KeptView>>();

/** The view of a connection as it stands now, or null when its schema was never read. Shared by everyone who asks: never changed by one of them. */
export async function keptView(meta: MetaDb, connectionId: string, options: KeptViewOptions = {}): Promise<SnapshotView | null> {
  const version = await schemaVersion(meta, connectionId);
  if (version === null) return null;
  let kept = keptOf.get(meta.db);
  if (kept === undefined) keptOf.set(meta.db, (kept = new Map()));
  const key = JSON.stringify([connectionId, options.lists ?? '', options.without ?? '', options.locale ?? '']);
  const held = kept.get(key);
  if (held !== undefined && held.stamp === version.stamp) {
    kept.delete(key);
    kept.set(key, held);
    return held.view;
  }
  const view = await withPlainReads(() => buildView(meta, connectionId, version.snapshotId, options));
  // Deleted between the two reads: as if there were none, and the next question asks the version again.
  if (view === null) return null;
  kept.delete(key);
  kept.set(key, { stamp: version.stamp, view });
  if (kept.size > KEPT_VIEWS) kept.delete(kept.keys().next().value!);
  return view;
}

async function buildView(meta: MetaDb, connectionId: string, snapshotId: string, options: KeptViewOptions): Promise<SnapshotView | null> {
  const snapshot = await snapshotsRepo(meta).findById(snapshotId);
  if (snapshot === null) return null;
  const active = await overridesRepo(meta).listForConnection(connectionId, { status: 'active' });
  const model = snapshot.schema as DatabaseModel;
  const whole = applyOverrides(model, active, { addOnTables: await addOnTablesFor(meta, connectionId, model), ...(options.locale === undefined ? {} : { defaultLocale: options.locale }) });
  const effective = options.without === undefined ? whole : withoutPrivateTables(whole, options.without === 'private-keep-logged' ? { keepLogged: true } : undefined);
  return new SnapshotView(connectionId, effective, options.lists === undefined ? undefined : await listValues(meta, active, options.lists));
}

/**
 * The VALUES of every list a rule names, resolved once per view rather than
 * per write. A rule naming a list that no longer exists contributes NOTHING:
 * the column goes back to accepting anything, which is the same degradation a
 * rule this build cannot read gets, and the alternative is a column nobody can
 * write to because of a list somebody deleted.
 */
async function listValues(meta: MetaDb, active: readonly SchemaOverride[], which: 'custom' | 'all'): Promise<Map<string, readonly string[]>> {
  const values = new Map<string, readonly string[]>();
  for (const row of active) {
    const key = row.op === 'column.options' ? (row.value as { list?: unknown }).list : undefined;
    if (typeof key !== 'string' || values.has(key)) continue;
    const builtin = which === 'all' ? builtinOptionValues(key) : null;
    if (builtin !== null) {
      values.set(key, builtin);
      continue;
    }
    const stored = await optionListsRepo(meta).findByKey(key);
    if (stored !== null) values.set(key, stored.items.map((item) => item.value));
  }
  return values;
}

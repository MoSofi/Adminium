// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Generation pipeline glue: latest classified snapshot (introspect first
 * when none) → `generatePages()` (@adminium/engine) → validate every
 * envelope against the frozen config contract (the server is the single
 * write-time validator) → persist idempotently via
 * `pagesRepo.upsertGenerated`.
 *
 * Pure orchestration — no Fastify types here so the demo script and tests
 * can drive it directly.
 */

import {
  generatePages,
  hashEnvelope,
  parseDatabaseModel,
  type DatabaseModel,
  type GenerateIntent,
} from '@adminium/engine';
import { pageEnvelopeSchema, type PageEnvelope } from '@adminium/engine/config';
import {
  appTablesRepo,
  overridesRepo,
  pagesRepo,
  snapshotsRepo,
  type GeneratedPageInput,
  type MetaDb,
  type SchemaOverride,
  type UpsertGeneratedResult,
} from '@adminium/meta';

import {
  activeTableLabels,
  applyCompositionOverrides,
  applyRelationOverrides,
} from '../connections/effective-schema.js';
import { runIntrospection } from '../connections/introspect.js';
import type { ConnectionManager } from '../connections/manager.js';
import { materializeLlmPages } from './materialize-llm.js';

export interface RunGenerationOptions {
  manager: ConnectionManager;
  meta: MetaDb;
  connectionId: string;
  createdBy?: string | null | undefined;
  /** Overrides the connection's stored intent for this run. */
  intent?: GenerateIntent | undefined;
}

export interface GenerationRunResult {
  snapshotId: string;
  /** True when a fresh introspection ran because no snapshot existed. */
  introspected: boolean;
  intent: GenerateIntent;
  pages: PageEnvelope[];
  navGroups: string[];
  warnings: string[];
  persistence: UpsertGeneratedResult;
  /** `origin: 'llm'` seed rows expanded into envelopes this run. */
  llmPagesMaterialized: number;
  durationMs: number;
}

/**
 * Table inclusion: when the wizard persisted
 * `settings.includedTables` (PATCH /connections/:id), restrict the model to
 * that set before generation. Join/system tables stay in the graph (they
 * power M2M detection and are never paged anyway); relations and FK mirrors
 * that point at excluded tables are dropped so envelopes cannot reference
 * pages that will not exist.
 */
export function filterModelToIncludedTables(
  model: DatabaseModel,
  includedTables: readonly string[] | undefined,
): DatabaseModel {
  if (includedTables === undefined || includedTables.length === 0) return model;
  const keep = new Set(includedTables);
  const tables = model.tables.filter(
    (table) => keep.has(table.id) || table.system || table.semantics?.role === 'join-table',
  );
  const ids = new Set(tables.map((table) => table.id));
  return {
    ...model,
    tables: tables.map((table) => ({
      ...table,
      columns: table.columns.map((column) =>
        column.references !== null && !ids.has(column.references.tableId)
          ? { ...column, references: null }
          : column,
      ),
    })),
    relations: model.relations.filter(
      (relation) =>
        ids.has(relation.from.tableId) &&
        ids.has(relation.to.tableId) &&
        (relation.through === null || ids.has(relation.through.tableId)),
    ),
  };
}

/**
 * Overlay the accepted `relation.add` / `relation.remove` overrides onto the
 * snapshot's model so they reach `generatePages` (an accepted relation
 * re-enters future regenerations at confidence 1.0, `kind: 'override'`).
 *
 * The loop was open at exactly one end. `effective-schema.ts` folded these ops
 * in on the READ path, so a relation a user accepted in the Studio remap
 * editor appeared in the schema browser and in the data API — and then the
 * next regeneration re-parsed the raw snapshot, saw none of it, and emitted
 * pages with no FK chip, no related-list, and no join. The user's correction
 * was visible everywhere except the thing it was made to correct.
 *
 * A stale op — one whose table or column the schema has since dropped — is
 * DROPPED with a warning rather than passed through. The write route
 * (routes/schema) validates targets against the snapshot of the day, so the
 * only way to get here is schema drift, and a relation pointing at a column
 * that no longer exists generates a page that cannot load.
 *
 * Inference is deliberately NOT re-run here: it ran once at introspection and
 * its output is in the snapshot. Re-deriving it would resurrect every relation
 * a `relation.remove` was written to suppress, because rule 1 would find the
 * column unclaimed again and re-infer it on every single run.
 */
export function applyAcceptedRelations(
  model: DatabaseModel,
  overrides: readonly SchemaOverride[],
): { model: DatabaseModel; warnings: string[] } {
  // A column marked as holding a staff member names a person: a link guessed from its name (`rep_id` → `reps`) is
  // dropped, as the effective model drops it (`connections/effective-schema.ts`), so no page offers a rep's row for it.
  const staff = new Set(overrides.filter((row) => row.status === 'active' && (row.op as string) === 'column.staff' && row.columnName !== null).map((row) => `${row.tableName}\u0000${String(row.columnName)}`));
  const guessed = (relation: (typeof model.relations)[number]): boolean =>
    (relation.kind === 'inferred-name' || relation.kind === 'inferred-join-table') &&
    (relation.through === null
      ? relation.from.columns.some((column) => staff.has(`${relation.from.tableId}\u0000${column}`))
      : [...relation.through.fromColumns, ...relation.through.toColumns].some((column) => staff.has(`${relation.through!.tableId}\u0000${column}`)));
  const resolved = applyRelationOverrides(model.relations, overrides).filter((relation) => !guessed(relation));

  const columnsByTable = new Map(
    model.tables.map((table) => [table.id, new Set(table.columns.map((c) => c.name))]),
  );
  const resolves = (tableId: string, columns: readonly string[]): boolean => {
    const known = columnsByTable.get(tableId);
    return known !== undefined && columns.every((column) => known.has(column));
  };

  // Only the OVERRIDE-authored rows are re-validated. Everything else in the
  // list came out of introspection and is self-consistent by construction;
  // re-checking it here would just be a second, weaker copy of the parser.
  const warnings: string[] = [];
  const relations = resolved.filter((relation) => {
    if (relation.kind !== 'override') return true;
    if (resolves(relation.from.tableId, relation.from.columns) && resolves(relation.to.tableId, relation.to.columns)) {
      return true;
    }
    warnings.push(
      `accepted relation ${relation.from.tableId}.${relation.from.columns.join(',')} → ${relation.to.tableId} was skipped — the schema no longer has that table or column. Re-map it in Studio → Schema.`,
    );
    return false;
  });

  if (relations.length === model.relations.length && relations.every((r, i) => r === model.relations[i])) {
    return { model, warnings };
  }
  return {
    model: { ...model, relations, stats: { ...model.stats, relationCount: relations.length } },
    warnings,
  };
}

/** The identity of a table-bound page: which template, for which table. */
function coordinateKey(table: string, template: string): string {
  return `${table}\u0000${template}`;
}

/**
 * `(table, template)` pairs already covered by an `origin: 'llm'` page of this
 * connection — the accepted template pages, seeds and materialized envelopes
 * alike (both carry `config.source.table`). Dashboards bind to no table and
 * never claim a pair.
 */
async function llmCoveredTemplates(meta: MetaDb, connectionId: string): Promise<Set<string>> {
  const covered = new Set<string>();
  for (const page of await pagesRepo(meta).listForConnection(connectionId)) {
    if (page.origin !== 'llm') continue;
    const source = (page.config as { source?: { table?: unknown } } | null)?.source;
    const table = source?.table;
    if (typeof table === 'string') covered.add(coordinateKey(table, page.type));
  }
  return covered;
}

/** Envelope → the opaque row shape `pagesRepo` persists. */
export function toGeneratedPageInput(envelope: PageEnvelope): GeneratedPageInput {
  return {
    id: envelope.id,
    slug: envelope.nav.slug ?? envelope.id.replace(/^page_/, ''),
    type: envelope.template,
    title: envelope.title.fallback,
    icon: envelope.nav.icon,
    // `nav.hidden` (cascade-owned children, 30 follow-up) projects to the row
    // as a NULL group — the same state Studio's "Hide from sidebar" writes, so
    // one predicate serves both. The envelope keeps its `group` either way;
    // that is what "Show in sidebar" restores. A group-less document (hidden
    // by a pre-fix Studio build) stays hidden.
    navGroup: envelope.nav.hidden === true ? null : (envelope.nav.group ?? null),
    navOrder: envelope.nav.order,
    config: envelope,
  };
}

/**
 * The model pages are generated from: the snapshot's classified model with the accepted relations and the
 * operator's column tags folded in, restricted to the tables the wizard included, without an app's sample-data
 * ledger, and with the tables' own labels. What generation reads, and what an automatic board is drawn from.
 */
export async function generationModel(
  meta: MetaDb,
  connectionId: string,
  snapshot: { schema: unknown },
  includedTables: readonly string[] | undefined,
): Promise<{ model: DatabaseModel; warnings: string[] }> {
  const overrides = await overridesRepo(meta).listForConnection(connectionId, { status: 'active' });
  const overrideWarnings: string[] = [];

  // Snapshots store the classified model — declared FKs plus the relations
  // `applyInference` derived at introspection time (connections/introspect.ts).
  //
  // Accepted relations are folded in BEFORE the table filter, so an override
  // pointing at a table the wizard excluded is dropped by the same rule that
  // drops a declared FK into an excluded table, rather than surviving as a
  // dangling edge.
  const accepted = applyAcceptedRelations(parseDatabaseModel(snapshot.schema), overrides);
  overrideWarnings.push(...accepted.warnings);
  // What an operator asserted about their columns is folded in for the same
  // reason accepted relations are: without it a regeneration re-parses the raw
  // snapshot, and a tag saying "this column IS the event date" changes what
  // CRUD shows and nothing about which pages the table can back. This is a
  // BEHAVIOUR CHANGE on a shipped surface — a re-run over an unchanged schema
  // can now emit a different set of pages than before, which is the point, but
  // it is why the overlay is applied here rather than hidden inside
  // `parseDatabaseModel`.
  const included = filterModelToIncludedTables(
    applyCompositionOverrides(accepted.model, overrides),
    includedTables,
  );
  // An app's sample-data ledger is Adminium's own bookkeeping in the
  // operator's database: never a page.
  const ledgers = new Set(
    (await appTablesRepo(meta).forConnection(connectionId))
      .filter((record) => record.role === 'sample-ledger')
      .map((record) => record.tableName),
  );
  const model =
    ledgers.size === 0 ? included : { ...included, tables: included.tables.filter((table) => !ledgers.has(table.name)) };

  // Overlay effective table labels (user `table.label` > accepted `llm.label`,
  // provenance) onto the parsed model BEFORE generation, so every
  // renamed table's page titles — and through `adminium_pages`, the sidebar
  // nav — carry the rename. The stored snapshot stays label-free; this is a
  // per-run, in-memory attachment. L10n bundles resolve to the connection's
  // default locale (en_US in v1).
  const labels = activeTableLabels(overrides);
  if (labels.size > 0) {
    for (const table of model.tables) {
      const label = labels.get(table.id);
      if (label !== undefined) table.label = label;
    }
  }

  return { model, warnings: overrideWarnings };
}

export async function runGeneration(opts: RunGenerationOptions): Promise<GenerationRunResult> {
  const { manager, meta, connectionId } = opts;
  const startedAt = Date.now();
  const snapshots = snapshotsRepo(meta);
  const connection = await manager.mustFind(connectionId);
  const intent = opts.intent ?? connection.settings.intent ?? 'full-admin';

  let snapshot = await snapshots.latest(connectionId);
  let introspected = false;
  if (snapshot === null) {
    const result = await runIntrospection({
      manager,
      meta,
      connectionId,
      createdBy: opts.createdBy ?? null,
    });
    snapshot = result.snapshot;
    introspected = true;
  }

  const { model, warnings: overrideWarnings } = await generationModel(meta, connectionId, snapshot, connection.settings.includedTables);

  // NOTE (nav groups): an accepted `group` suggestion is NOT fed in
  // here, so a generated page keeps its heuristic group and the apply's
  // `nav_group` stamping is rewritten on the next run. That is deliberate until
  // the rail can render domain groups: `buildNavTree` (routes/bootstrap) drops
  // any row whose group is not one of the five fixed keys, so making the
  // accepted placement authoritative removes every page of a member table from
  // the sidebar. Making it stick and teaching the rail to show it are one
  // change, not two.
  const { pages, warnings } = generatePages(model, { connectionId, intent });
  warnings.unshift(...overrideWarnings);

  // Belt and braces: the engine validated on emit; the server re-validates
  // at the write boundary because it is the single write-time authority.
  const validated = pages.map((page) => pageEnvelopeSchema.parse(page));

  // One page per (table, template): an accepted LLM template page and the
  // generator's own archetype for that table are the SAME page under two slug
  // schemes (`orders-board` vs `public-orders-page-board`). The apply executor
  // holds the common order — it declines to insert an llm page a generated one
  // already covers — and this is the other order: when the apply landed first
  // (or a schema change only now makes the table earn that archetype), the
  // generated twin is dropped from the run instead of appearing beside it. Any
  // twin persisted by an earlier run is then pruned below as an orphan, unless
  // it was hand-edited, which keeps it under "user delta wins".
  const covered = await llmCoveredTemplates(meta, connectionId);
  const emitted = validated.filter((page) => {
    const table = page.source.table;
    if (table === null || !covered.has(coordinateKey(table, page.template))) return true;
    warnings.push(
      `${page.template} for ${table} skipped — an accepted LLM page already covers this table+template`,
    );
    return false;
  });

  const persistence = await pagesRepo(meta).upsertGenerated(
    connectionId,
    emitted.map(toGeneratedPageInput),
    // `hashEnvelope` arms the H5 edited-page guard:
    // stored documents whose embedded generatedHash went stale were edited by a
    // human and are skipped, not overwritten.
    { snapshotId: snapshot.id, createdBy: opts.createdBy ?? null, hashEnvelope },
  );
  for (const id of persistence.skippedEdited) {
    warnings.push(`page ${id} was edited after generation — kept as-is (user delta wins)`);
  }
  for (const id of persistence.keptEdited) {
    warnings.push(
      `page ${id} is no longer generated but was edited by hand — kept instead of pruned (user delta wins)`,
    );
  }
  for (const blocked of persistence.blockedSlugs) {
    // Surfacing this is the whole point of not throwing: the run succeeded, but
    // one generated page silently does not exist because a hand-authored page
    // (Studio → Pages) holds its URL. Naming the slug is what lets an admin
    // rename either side and re-run.
    warnings.push(
      `page ${blocked.id} could not be written — another page already uses the slug "${blocked.slug}". Rename it in Studio → Pages, then regenerate.`,
    );
  }

  // The apply tail: expand `origin: 'llm'` seed rows into real envelopes.
  const llm = await materializeLlmPages({ meta, model, connectionId });
  warnings.push(...llm.warnings);

  const navGroups = [
    ...new Set(emitted.map((page) => page.nav.group).filter((group) => group !== undefined)),
  ];
  return {
    snapshotId: snapshot.id,
    introspected,
    intent,
    pages: emitted,
    navGroups,
    warnings,
    persistence,
    llmPagesMaterialized: llm.materialized.length,
    durationMs: Date.now() - startedAt,
  };
}

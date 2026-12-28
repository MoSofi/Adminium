// SPDX-License-Identifier: MIT
/**
 * The page-archetype step — hooks **H1/H2/H4** of the auto-instantiation
 * pipeline as the Engine drives them:
 *
 * H1/H2 `emitCandidates` + `selectArchetype` (`@adminium/widgets/generate`) H4
 *   `composeTemplate(templateId, candidates, ctx)` → the in-memory
 *   intermediate, which THIS module wraps into the page envelope that
 *   `generatePages()` persists.
 *
 * research/widget-registry.md in full: "Per table emit: `page-crud` always;
 * **plus the highest-scoring archetype triggers**; plus KPI candidates and 2–4
 * chart candidates". `./crud.ts` + `./dashboard.ts` deliver the first and last
 * clauses through the same leaf (`composeCrudBody`,
 * `emitDomainDashboardCandidates`), fed by this module's adapter; this module
 * adds the middle clause. Archetype pages are **purely additive** — a table
 * that earns one keeps its `page-crud` unchanged, and a table that earns none
 * loses nothing.
 *
 * WHERE THE RULES LIVE: in `@adminium/widgets`, not here — assigns the
 * catalog and its triggers to the Registry ("so the catalog and its trigger
 * logic never drift apart") and only the pipeline to the Engine. That package
 * cannot see `TableModel`/`ClassifiedTable` (forbids widgets → engine beyond
 * the config leaf), so it declares the fields its rules read as its own
 * structural contract and this module is the **adapter**: `toCandidateModel`
 * below is the single place the two vocabularies meet, and it is compile-time
 * checked against both.
 */

import {
  buildColumnDef,
  composeTemplate,
  crudDisplayColumns,
  emitCandidates,
  fkDisplayFor,
  isRegisteredWidgetId,
  type ArchetypeSelection,
  type CandidateContext,
  type CandidateTable,
  type CandidateTableInput,
  type ClassifiedColumnInput,
  type ClassifiedTableInput,
  type ComposeWarning,
  type GridColumnSpecInput,
  type TemplateCandidate,
  type WidgetCandidate,
} from '@adminium/widgets/generate';

import { classifyModel, classifyTable, type ClassifiedTable } from '../classify/index.js';
import type { ColumnSemantics, DatabaseModel, TableModel } from '../schema-model.js';
import { ID_SLUG_BUDGET, humanize, pageIdFor } from './util.js';

/**
 * Nav placement archetype (the five groups are fixed; `icon` is a lucide name).
 * `slugSuffix` keeps the archetype page's slug distinct from its table's
 * `page-crud` slug — the two are siblings in the nav.
 */
export interface ArchetypeNav {
  group: 'workspace' | 'library' | 'planning' | 'people' | 'account';
  icon: string;
  slugSuffix: string;
}

/**
 * Exported for the same reason as `generate/index.ts`'s `SHAPE_ICONS`: these
 * icons are what a freshly generated app paints before an admin has chosen
 * anything, and an `icon` lucide cannot resolve costs a wrong glyph plus a
 * catalogue fetch on that first paint (`test/generate-nav-icons.test.ts`).
 */
export const ARCHETYPE_NAV: Readonly<Record<string, ArchetypeNav>> = {
  'page-board': { group: 'planning', icon: 'square-kanban', slugSuffix: 'board' },
  'page-calendar': { group: 'planning', icon: 'calendar', slugSuffix: 'calendar' },
  'page-scheduler': { group: 'planning', icon: 'calendar-clock', slugSuffix: 'schedule' },
  'page-directory': { group: 'people', icon: 'users', slugSuffix: 'directory' },
  'page-chat': { group: 'people', icon: 'message-square', slugSuffix: 'chat' },
  'page-queue-inbox': { group: 'workspace', icon: 'inbox', slugSuffix: 'queue' },
  'page-log-viewer': { group: 'library', icon: 'scroll-text', slugSuffix: 'log' },
  'page-files': { group: 'library', icon: 'folder', slugSuffix: 'files' },
  'page-master-detail': { group: 'library', icon: 'layout-list', slugSuffix: 'detail' },
};

/** Human-readable page-title suffix per archetype. */
const ARCHETYPE_TITLE: Readonly<Record<string, string>> = {
  'page-board': 'Board',
  'page-calendar': 'Calendar',
  'page-scheduler': 'Schedule',
  'page-directory': 'Directory',
  'page-chat': 'Chat',
  'page-queue-inbox': 'Queue',
  'page-log-viewer': 'Log',
  'page-files': 'Files',
  'page-master-detail': 'Detail',
};

/**
 * Archetype slugs are built inside `pageIdFor`'s slug budget (`./util.ts`) so the
 * page id stays a readable 1:1 image of the (unique) slug rather than the
 * digest-suffixed form an over-budget slug earns. Either way the id is unique —
 * `pageIdFor` is injective — but a nav-visible archetype page reads better as
 * `page_<scope>_orders-board` than `page_<scope>_orders-bo-1f4c9ab2`.
 */

/* ---------------------------------------------------------------- adapter */

/** Resolve a column's enum values (the rules match on the value vocabulary). */
function enumValuesFor(model: DatabaseModel, column: { enumRef: string | null }): string[] | undefined {
  if (column.enumRef === null) return undefined;
  return model.enums.find((e) => e.id === column.enumRef)?.values;
}

/**
 * `TableModel` → the rules' structural table contract. Beyond what the
 * triggers read, the mirror carries the crud-body facts (`ordinal`,
 * `defaultKind`, `isGenerated`, `maxLength`, `primaryKey`) — `composeCrudBody`
 * reproduces the bespoke builder byte-for-byte only when these map exactly
 * (undefined ⇔ the engine's null for `enumValues`; `default?.kind ?? null`).
 */
/** A column's reference, with what a person calls the table it points at (when it has a name). */
function referenceOf(model: DatabaseModel, column: TableModel['columns'][number]): CandidateTable['columns'][number]['references'] {
  if (column.references === null) return null;
  const label = model.tables.find((t) => t.id === column.references?.tableId)?.label;
  return label === undefined ? column.references : { ...column.references, label };
}

function toCandidateTable(model: DatabaseModel, table: TableModel): CandidateTable {
  const activity = table.activity;
  return {
    id: table.id,
    schema: table.schema,
    name: table.name,
    label: table.label,
    kind: table.kind,
    rowCountEstimate: table.rowCountEstimate,
    writeVelocity:
      activity === null ? null : activity.inserts + activity.updates + activity.deletes,
    primaryKey: table.primaryKey,
    columns: table.columns.map((column) => ({
      name: column.name,
      ...(column.label === undefined ? {} : { label: column.label }),
      ordinal: column.ordinal,
      logicalType: column.logicalType,
      nullable: column.nullable,
      isPrimaryKey: column.isPrimaryKey,
      isUnique: column.isUnique,
      isGenerated: column.isGenerated,
      ...(column.place === true ? { place: true as const } : {}),
      ...(column.area === true ? { area: true as const } : {}),
      ...(column.hidden === true ? { hidden: true as const } : {}),
      defaultKind: column.default?.kind ?? null,
      isArray: column.isArray,
      maxLength: column.maxLength,
      enumValues: enumValuesFor(model, column),
      references: referenceOf(model, column),
    })),
  };
}

/**
 * `ClassifiedTable` → the rules' structural classification contract.
 *
 * SEMANTIC SOURCE: recomputed heuristics are authoritative for the model *as
 * generated* — post `includedTables` filtering, a join table whose partner is
 * excluded genuinely stops being a join table, and its columns reclassify on
 * the filtered model (deliberate change from the bespoke dashboard builder,
 * which read full-model stamps). But a column stamped `source: 'llm' |
 * 'override'` is an explicit enrichment, not a heuristic, so it beats the
 * recomputed tag — the same rule `applyClassification` uses when stamping the
 * model. Table semantics carry no `source`, so roles stay recomputed-only.
 */
function toClassifiedInput(table: TableModel, classified: ClassifiedTable): ClassifiedTableInput {
  const stampedByName = new Map(table.columns.map((c) => [c.name, c.semantics]));
  const semanticsFor = (column: string, recomputed: ColumnSemantics): ColumnSemantics => {
    const stamped = stampedByName.get(column);
    return stamped !== null && stamped !== undefined && stamped.source !== 'heuristic'
      ? stamped
      : recomputed;
  };
  return {
    tableId: classified.tableId,
    shape: classified.shape.kind,
    role: classified.semantics.role,
    displayColumn: classified.displayColumn,
    naturalKey: classified.naturalKey,
    hierarchyColumn: classified.semantics.hierarchy?.parentColumn ?? null,
    columns: classified.columns.map((column) => {
      const semantics = semanticsFor(column.column, column.semantics);
      return {
        column: column.column,
        semantic: semantics.primary,
        format: semantics.format,
        secret: semantics.flags.secret,
        pii: semantics.flags.pii,
        maskedByDefault: semantics.flags.maskedByDefault,
        pair: semantics.pair,
      };
    }),
  };
}

/**
 * Adapt a classified model into the rules' input. `tables` is the *included*
 * set (`settings.includedTables` has already been applied upstream, and system
 * / join tables have already been split out) — the cross-table triggers only
 * ever pair tables that will actually get pages.
 */
export function toCandidateModel(
  model: DatabaseModel,
  tables: readonly TableModel[],
  classified: ReadonlyMap<string, ClassifiedTable>,
): CandidateTableInput[] {
  const out: CandidateTableInput[] = [];
  for (const table of tables) {
    const info = classified.get(table.id);
    if (info === undefined) continue;
    out.push({
      table: toCandidateTable(model, table),
      classified: toClassifiedInput(table, info),
    });
  }
  return out;
}

/**
 * EVERY column of one table as a `config.columns[]` spec — the same
 * `buildColumnDef` a regeneration calls, over the same classification, with
 * the same `fk.display` stamping.
 *
 * WHO ASKS. The server's page reply carries `columnFacts` so a create dialog
 * describes the table as it is TODAY rather than as it was when the page was
 * generated: a stored spec goes stale the moment a column is added (and
 * regeneration skips an edited page for good), while these facts do not. The
 * server may not import `@adminium/widgets`, so it reaches the composer the
 * way generation already does — through here.
 *
 * NOT the generated page's column list: `composeCrudBody` ranks and CAPS at
 * eight, which is right for a grid and wrong for a form, where a column that
 * did not make the grid still has to be settable. This returns them all, in
 * the table's own order, and the caller decides what to do with each.
 *
 * The FK targets are classified too, and only them: `fk.display` needs the
 * referenced table's display column, and classifying a whole model to answer
 * for one table would be the expensive way to get the same answer.
 */
export function columnSpecsForTable(model: DatabaseModel, table: TableModel): GridColumnSpecInput[] {
  const wanted = new Set<string>([table.id]);
  for (const column of table.columns) {
    if (column.references !== null) wanted.add(column.references.tableId);
  }
  const tables = model.tables.filter((candidate) => wanted.has(candidate.id));
  const classified = new Map<string, ClassifiedTable>(
    tables.map((candidate) => [candidate.id, classifyTable(model, candidate)]),
  );
  const candidates = toCandidateModel(model, tables, classified);
  const displayColumns = crudDisplayColumns(candidates);
  const self = candidates.find((candidate) => candidate.table.id === table.id);
  if (self === undefined) return [];
  const semantics = new Map(self.classified.columns.map((column) => [column.column, column]));
  const plain: ClassifiedColumnInput = {
    column: '',
    semantic: 'plain',
    format: null,
    secret: false,
    pii: null,
    maskedByDefault: false,
    pair: null,
  };
  return self.table.columns.map((column) =>
    buildColumnDef(
      column,
      semantics.get(column.name) ?? { ...plain, column: column.name },
      fkDisplayFor(self.table, column, displayColumns),
    ),
  );
}

/**
 * A candidate as `composeTemplate` takes it: the binding moves inside `config`,
 * which is where the stored layout item carries it (exactly as
 * `buildDashboardEnvelope` writes it today).
 */
export function toTemplateCandidate(candidate: WidgetCandidate): TemplateCandidate {
  return {
    widget: candidate.widget,
    shape: candidate.shape,
    score: candidate.score,
    config: { ...candidate.config, binding: candidate.binding },
  };
}

/* -------------------------------------------------------------- envelopes */

export interface ArchetypeBuildContext {
  connectionId: string;
  /** Unique, already-claimed slug for this page. */
  slug: string;
  /**
   * Explicit page id — the materialization path targets an existing
   * `page_<sha30>` row. Defaults to `pageIdFor(connectionId, slug)`.
   */
  id?: string | undefined;
  navOrder: number;
  /** Live registry membership test, threaded to H1 and H4. */
  isRegistered?: ((widgetId: string) => boolean) | undefined;
}

export interface ArchetypeBuildResult {
  /**
   * Unhashed, unvalidated envelope — `generatePages` stamps + validates it.
   * `null` ⇔ composition failed (a `required` slot had no accepted candidate),
   * the `buildDashboardEnvelope` → null + caller-records-a-warning idiom. The
   * table simply keeps just its `page-crud`.
   */
  envelope: Record<string, unknown> | null;
  warnings: readonly ComposeWarning[];
}

/** Compose one archetype page for a table and wrap it into the envelope. */
export function buildArchetypeEnvelope(
  table: TableModel,
  selection: ArchetypeSelection,
  candidates: readonly WidgetCandidate[],
  ctx: ArchetypeBuildContext,
): ArchetypeBuildResult {
  const nav = ARCHETYPE_NAV[selection.template];
  if (nav === undefined) {
    // Unreachable via `selectArchetype` (its ids are a subset of ARCHETYPE_NAV's,
    // asserted by generate-archetypes.test.ts) — a marketplace template reaching
    // here would have no nav placement, so it gets no page rather than a bad one.
    return { envelope: null, warnings: [] };
  }

  const composed = composeTemplate(
    selection.template,
    candidates.map(toTemplateCandidate),
    ctx.isRegistered === undefined ? {} : { isRegistered: ctx.isRegistered },
  );
  if (composed.page === null) return { envelope: null, warnings: composed.warnings };

  const suffix = ARCHETYPE_TITLE[selection.template] ?? 'Page';
  const title = `${table.label ?? humanize(table.name)} ${suffix}`;

  return {
    warnings: composed.warnings,
    envelope: {
      v: 1,
      kind: composed.page.type,
      id: ctx.id ?? pageIdFor(ctx.connectionId, ctx.slug),
      template: composed.page.template,
      title: { key: `nav.${ctx.slug}`, fallback: title },
      source: { connectionId: ctx.connectionId, table: table.id },
      nav: { group: nav.group, icon: nav.icon, order: ctx.navOrder, slug: ctx.slug },
      access: { minRole: 'viewer', permissions: [`table:${table.id}:read`] },
      config: {
        templateVersion: composed.page.templateVersion,
        toolbar: composed.page.toolbar,
        overlays: composed.page.overlays,
        // Why this table earned this template — the Studio "why this page?"
        // panel and the H3 LLM prompt read it back off the stored document.
        archetype: { score: selection.score, reasons: selection.reasons },
        layout: withoutRedundantKpis(selection.template, composed.page.layout),
      },
    },
  };
}

/**
 * A shift rota draws its own figures above the grid (the Shift Scheduler
 * comp: staff, shifts, hours, uncovered days — all of the week shown), so the
 * table's generic count card would only repeat one of them for all time; a
 * calendar has none at all (the Calendar Scheduler comp), and the generic
 * cards read wrong over events ("Total Ticket Price" of every event ever).
 * They are left out of a generated rota or calendar, and the rest moves up.
 */
function withoutRedundantKpis<T extends { items: readonly { i?: string; widget: string; y: number; h: number }[] }>(template: string, layout: T): T {
  const ownFigures =
    (template === 'page-scheduler' && layout.items.some((item) => item.widget === 'schedule-matrix')) ||
    (template === 'page-calendar' && layout.items.some((item) => item.widget === 'calendar-month'));
  if (!ownFigures) return layout;
  // Whatever filled the template's KPI row (a count card, a gauge): `kpi-row`, `kpi-row-1`, …
  const kept = layout.items.filter((item) => !(item as { i?: string }).i?.match(/^kpi-row(-\d+)?$/));
  if (kept.length === layout.items.length) return layout;
  const top = Math.min(...kept.map((item) => item.y));
  return { ...layout, items: kept.map((item) => ({ ...item, y: item.y - top })) };
}

/**
 * Compose one REQUESTED archetype page — the materialization path: an
 * accepted LLM template suggestion seeds a page row carrying only `{type,
 * table, source: 'llm'}`, and the regeneration hook expands it here from the
 * active snapshot. Nothing is scored — the template id was chosen upstream —
 * but the candidates, the manifest and the required-slot failure mode are
 * exactly the pass's. Returns a null envelope when the table is
 * missing/system/join or composition fails; the caller records a warning and
 * the seed row stays as it was.
 */
export function composeRequestedArchetype(
  model: DatabaseModel,
  tableId: string,
  template: string,
  ctx: ArchetypeBuildContext,
): ArchetypeBuildResult {
  const classified = new Map(classifyModel(model).tables.map((t) => [t.tableId, t]));
  // The same include rule as generatePages' splitTables: system and join
  // tables never earn a page.
  const tables = [...model.tables]
    .filter((table) => {
      const role = classified.get(table.id)?.semantics.role ?? table.semantics?.role ?? 'entity';
      return !table.system && role !== 'system' && role !== 'join-table';
    })
    .sort((a, b) => a.id.localeCompare(b.id));
  const table = tables.find((t) => t.id === tableId);
  if (table === undefined) return { envelope: null, warnings: [] };

  const isRegistered = ctx.isRegistered ?? isRegisteredWidgetId;
  const candidateModel = toCandidateModel(model, tables, classified);
  const entry = candidateModel.find((e) => e.table.id === tableId);
  if (entry === undefined) return { envelope: null, warnings: [] };

  const candidateCtx: CandidateContext = { connectionId: ctx.connectionId, model: candidateModel, isRegistered };
  const candidates = emitCandidates(entry.table, entry.classified, candidateCtx);
  return buildArchetypeEnvelope(
    table,
    { template, score: 0, reasons: ['accepted LLM suggestion'] },
    candidates,
    { ...ctx, isRegistered },
  );
}

/** Slug for a table's archetype page, inside the {@link ID_SLUG_BUDGET}. */
export function archetypeSlug(tableSlug: string, template: string): string {
  const suffix = ARCHETYPE_NAV[template]?.slugSuffix ?? 'page';
  const head = tableSlug.slice(0, Math.max(1, ID_SLUG_BUDGET - suffix.length - 1));
  return `${head.replace(/-+$/, '')}-${suffix}`;
}

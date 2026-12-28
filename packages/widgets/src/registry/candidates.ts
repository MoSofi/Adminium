// SPDX-License-Identifier: MIT
/**
 * Candidate rules — hook **H1 (candidate emission)** and **H2 (scoring &
 * pruning)** of the auto-instantiation pipeline, encoding the per-family
 * "Auto-instantiation" paragraphs of research/widget-registry.md and the
 * decision summary (step 3: "per table emit … KPI candidates and 2–4 chart
 * candidates ranked by column-pair scoring").
 *
 * WHY THE RULES LIVE HERE AND NOT IN THE ENGINE (verbatim): "The Engine owns
 * introspection/classification/generation; the Registry owns **what can be
 * instantiated and why** … encoded as data-driven rules living in this package
 * so the catalog and its trigger logic never drift apart."
 *
 * WHY THE INPUT TYPES ARE STRUCTURAL: `@adminium/widgets` must never import
 * `@adminium/engine` beyond the pure-Zod `@adminium/engine/config` leaf, so
 * this module cannot name `TableModel` / `ClassifiedTable`. Instead it declares
 * the **fields the rules read** as its own contract ({@link CandidateTable} /
 * {@link ClassifiedTableInput}) and the Engine adapts its model into them
 * (`@adminium/engine/generate/archetype.ts`). The two are kept in lockstep by
 * the engine-side adapter's compile-time types plus
 * `packages/engine/test/generate-archetypes.test.ts`.
 *
 * PURITY / DETERMINISM: no `Date.now()`, no `Math.random()`, no I/O. Generation
 * output is content-hashed (`generated_hash`, H5), so identical inputs must
 * produce byte-identical candidates — every ordering decision below is total
 * (score → rule id → widget id → emission order) and every score is rounded to
 * three decimals so float association can never reorder a tie.
 */
import type { DataShape } from '../page-config/data-shapes.js';
import type { QueryDescriptor } from '../page-config/query-descriptor.js';
import { BOARD_CARD_DAYS_ALIAS, BOARD_CARD_LANE_ALIAS, BOARD_CARD_LINK_ALIAS, BOARD_CARD_OWNER_ALIAS, type BoardBadge, type BoardCardFacts, type BoardNote, type BoardStat, type BoardToolbar } from './board-facts.js';
import type { WidgetFamily } from './types.js';

/* ------------------------------------------------------------------ inputs */

/**
 * The `TableModel` fields the rules read (structural mirror — see the module
 * docstring). Optional fields mirror the engine defaults.
 */
export interface CandidateColumn {
  name: string;
  /** The column's own name for a person, when it has one (a rename); else it is humanized. */
  label?: string | undefined;
  /** 1-based position (pg attnum-style); 0/absent = unspecified (imports). */
  ordinal?: number | undefined;
  /** `@adminium/engine`'s `LogicalType`, widened: 'text' | 'integer' | 'enum' | … */
  logicalType: string;
  nullable?: boolean | undefined;
  isPrimaryKey?: boolean | undefined;
  isUnique?: boolean | undefined;
  /** Computed/stored generated column — never a form field. */
  isGenerated?: boolean | undefined;
  /** The column's rule says it holds a position on the map (`{ lat, lng, by }`). */
  place?: true | undefined;
  /** The column's rule says it holds an area on the map (a GeoJSON polygon). */
  area?: true | undefined;
  /** Marked as kept off lists and forms, by its app or the operator. */
  hidden?: true | undefined;
  /**
   * `ColumnDefault.kind` ('literal' | 'expression' | 'autoincrement' | 'now' |
   * 'uuid'); null/absent ⇔ no DB default. The crud composer needs the kind, not
   * just presence: literal/expression defaults still make a natural PK a create
   * input, while autoincrement/now/uuid PKs are skipped.
   */
  defaultKind?: string | null | undefined;
  /** A Postgres array; `logicalType` is its element's. */
  isArray?: boolean | undefined;
  maxLength?: number | null | undefined;
  /** Resolved `EnumDef.values` for `logicalType: 'enum'` (or CHECK-derived). */
  enumValues?: readonly string[] | undefined;
  /** `label`: what a person calls the referenced table, when it has a name. */
  references?: { tableId: string; column: string; label?: string | undefined } | null | undefined;
}

export interface CandidateTable {
  /** `${schema}.${name}`. */
  id: string;
  schema?: string | undefined;
  name: string;
  /**
   * Effective display label (override channel, provenance user > llm >
   * heuristic). No rule reads it — it rides the mirror so the engine's
   * envelope wrap can title pages `label ?? humanize(name)`.
   */
  label?: string | undefined;
  kind?: 'table' | 'view' | 'materialized-view' | undefined;
  /** ESTIMATE only; null ⇔ unknown. */
  rowCountEstimate?: number | null | undefined;
  /** pg_stat write activity (inserts+updates+deletes); null ⇔ unknown. */
  writeVelocity?: number | null | undefined;
  /** Ordered PK column names; []/absent ⇔ no PK (table renders read-only). */
  primaryKey?: readonly string[] | undefined;
  columns: readonly CandidateColumn[];
}

/** The `ClassifiedColumn` fields the rules read (structural mirror). */
export interface ClassifiedColumnInput {
  column: string;
  /** `@adminium/engine`'s `SemanticTag`, widened: 'money' | 'status-workflow' | … */
  semantic: string;
  format?: string | null | undefined;
  secret?: boolean | undefined;
  pii?: string | null | undefined;
  /** `ColumnSemantics.flags.maskedByDefault` — drives the spec's `pii` flag. */
  maskedByDefault?: boolean | undefined;
  pair?: { role: string; partner: string } | null | undefined;
}

/** The `ClassifiedTable` fields the rules read (structural mirror). */
export interface ClassifiedTableInput {
  tableId: string;
  /** `TableShapeKind`: 'people' | 'workflow' | 'events' | 'catalog' | 'log' | … */
  shape: string;
  /** `TableRole`: 'entity' | 'join-table' | 'log' | 'people' | 'messages' | … */
  role: string;
  displayColumn?: string | null | undefined;
  naturalKey?: string | null | undefined;
  /** `TableSemantics.hierarchy.parentColumn` — the self-FK. */
  hierarchyColumn?: string | null | undefined;
  columns: readonly ClassifiedColumnInput[];
}

/** One table of the model, as the rules see it. */
export interface CandidateTableInput {
  table: CandidateTable;
  classified: ClassifiedTableInput;
}

/**
 * The `Relation` fields the generator leaves read (structural mirror). The
 * crud-body composer derives detail tabs from inbound FKs, and the domain
 * dashboard assembly derives hub adjacency — neither needs kind/cardinality.
 */
export interface CandidateRelation {
  /** Stable relation id — detail-tab ordering sorts on it. */
  id: string;
  /** FK side ("many" side for 1:N). */
  from: { tableId: string; columns: readonly string[] };
  /** Referenced side. */
  to: { tableId: string };
  /** 1.0 declared/override; <1 inferred (thresholds). */
  confidence: number;
}

export interface CandidateContext {
  /** `adminium_connections.id` every emitted binding scopes to. */
  connectionId: string;
  /**
   * Live registry membership test. Supplying it is what enforces invariant that
   * "candidates only ever carry registered ids" — the rules are written against
   * the full annex catalog, so ids whose family has not shipped are dropped
   * here rather than reaching a page as `widget-missing`. Omitted ⇒ every id is
   * treated as registered (unit tests, annex-completeness checks).
   */
  isRegistered?: ((widgetId: string) => boolean) | undefined;
  /**
   * Every table of the model, including `table` itself. Cross-table triggers
   * read it: the annex conversation+message **pair**, person/project FK targets.
   * Omitted ⇒ single-table rules only.
   */
  model?: readonly CandidateTableInput[] | undefined;
  /**
   * What the columns of a board over THIS table are, when somebody names them
   * (an app's `config.board`). The board is then drawn by these — the rows of
   * a table a link points at, or the values of an enum — and the workflow-enum
   * guess is not made. Absent ⇒ the guess, as before.
   */
  board?: BoardColumns | undefined;
}

export { BOARD_CARD_DAYS_ALIAS, BOARD_CARD_LANE_ALIAS, BOARD_CARD_LINK_ALIAS, BOARD_CARD_OWNER_ALIAS, type BoardBadge, type BoardCardFacts, type BoardNote, type BoardStat, type BoardToolbar };

/** How a board header's figure is worked out of a column's cards. */
export type BoardTotalFn = 'sum' | 'avg';

/** A board's columns, as an app names them. */
export interface BoardColumns {
  /** The column of the table a card is placed by: a link to `columnsFrom.table`, or an enum. */
  column: string;
  /** The table whose rows are the board's columns, every row of it. */
  columnsFrom?:
    | {
        /** That table's id, as the data routes name it (`public.stages`). */
        table: string;
        /** The column a board column is headed by. */
        label: string;
        /** The column the board's columns are ordered by; absent ⇒ by their key. */
        order?: string | undefined;
        /** One more column of those rows, shown small beside the heading (a stage's odds). */
        badge?: BoardBadge | undefined;
      }
    | undefined;
  /** What a card shows under its title, each from a column of the cards' table. */
  card?: BoardCardFacts | undefined;
  /** One sentence drawn above the board. */
  note?: BoardNote | undefined;
  /** A line above the board: the server's total of every card, and a filter by a person. */
  toolbar?: BoardToolbar | undefined;
  /** The column a card is titled with; absent ⇒ the table's display column. */
  title?: string | undefined;
  /** Figures a column's header shows beside its count (two at most). */
  totals?: readonly { column: string; fn: BoardTotalFn }[] | undefined;
  /**
   * Which cards are on the board: those whose every column named holds one of
   * its values (three columns at most). The cards listed and each header's
   * count and totals are of these cards alike. Absent ⇒ every row.
   */
  only?: readonly BoardOnly[] | undefined;
}

/** One test a card passes to be on its board: `column` holds one of `in`. */
export interface BoardOnly {
  column: string;
  in: readonly (string | number | boolean)[];
}

/**
 * The column a named board places its cards by, or null when the table cannot
 * carry that board: the column is missing, is no link to the columns' table,
 * or — with no table named — holds no enum values.
 *
 * ONE test, asked by the candidate rule, by the archetype's gate and by the
 * fit report, for the reason {@link boardStatus} is one.
 */
export function namedBoardColumn(view: CandidateView, board: BoardColumns): ViewColumn | null {
  const column = view.columns.find((c) => c.name === board.column);
  if (column === undefined) return null;
  if (board.columnsFrom === undefined) return column.enumValues.length > 0 ? column : null;
  return column.references !== null && column.references.tableId === board.columnsFrom.table ? column : null;
}

/* ----------------------------------------------------------------- outputs */

/**
 * One instantiable widget a rule proposes for a table (verbatim fields:
 * `widget` / `score` / `binding` / `config` / `reason`).
 *
 * `shape`, `family` and `rule` extend the listing with what the downstream
 * hooks need and would otherwise have to re-derive: `composeTemplate` matches
 * `accepts.shapes` on **the shape the binding produces**, H2 caps are per
 * family, and `rule` is both the provenance the Studio review UI shows and the
 * first tiebreak that keeps ordering total.
 */
export interface WidgetCandidate {
  /** Registry id. */
  widget: string;
  /** 0–1 heuristic confidence (H2 output: base × modifiers, rounded to 1e-3). */
  score: number;
  binding: QueryDescriptor;
  /** Stored instance config; pre-shaped for the widget's `configSchema`. */
  config: Record<string, unknown>;
  /** Human-readable — surfaced in the Studio review UI and in the LLM prompt. */
  reason: string;
  /** The data contract `binding` produces. */
  shape: DataShape;
  family: WidgetFamily;
  /** Emitting {@link CandidateRule.id}. */
  rule: string;
}

/**
 * A table + its classification, pre-joined per column. Rules receive this
 * instead of `(table, cols, stats)` triple: it carries exactly those three
 * ({@link CandidateView.table}, {@link CandidateView.columns}, {@link
 * CandidateView.stats}) with the column/semantics join done once per table
 * rather than once per rule.
 */
export interface CandidateView {
  table: CandidateTable;
  classified: ClassifiedTableInput;
  columns: readonly ViewColumn[];
  stats: { rowCount: number | null; writeVelocity: number | null };
  shape: string;
  role: string;
  displayColumn: string | null;
  hierarchyColumn: string | null;
  /** Query-descriptor `source` for this table. */
  source: QueryDescriptor['source'];
}

/** A column with its classification folded in. */
export interface ViewColumn {
  name: string;
  /** The column's own name for a person, when it has one. */
  label?: string | undefined;
  logicalType: string;
  nullable: boolean;
  isPrimaryKey: boolean;
  isUnique: boolean;
  enumValues: readonly string[];
  references: { tableId: string; column: string } | null;
  semantic: string;
  format: string | null;
  secret: boolean;
  pii: string | null;
  pair: { role: string; partner: string } | null;
  /** The column's rule says it holds a position on the map: one column where a lat/lng pair would be. */
  place?: true | undefined;
}

export interface CandidateRule {
  /** 'kpi.count-total', 'charts.time-numeric', 'boards.workflow-enum', … */
  id: string;
  family: WidgetFamily;
  match(view: CandidateView, ctx: CandidateContext): WidgetCandidate[];
}

/* ----------------------------------------------------------------- helpers */

/**
 * `order_details` → `Order Details`. A three-line copy of the Engine's
 * `generate/util.ts` helper: candidate configs carry human titles, and the
 * package boundary (see the module docstring) forbids importing it. Kept
 * behaviourally identical — `packages/engine/test/generate-archetypes.test.ts`
 * asserts the titles the engine ends up persisting. Exported for the sibling
 * generator-leaf modules (`../generate/crud-body.ts`, `dashboard-domain.ts`),
 * whose labels must match what the bespoke generator produced byte-for-byte.
 */
export function humanize(name: string): string {
  const bare = name.includes('.') ? (name.split('.').pop() ?? name) : name;
  return bare
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/**
 * What a composed widget calls a table: its own name for a person — a rename,
 * or the one its app installed — else its humanized name. Titles read
 * "Reservations", not "Pos Reservations".
 */
export function tableTitle(table: { name: string; label?: string | undefined }): string {
  return table.label ?? humanize(table.name);
}

/** The same for a column: "Unit price", never a humanized `unit_price` it has a name for. */
export const columnTitle = tableTitle;

/** "Total Unit Price" → "Total unit price": a board stat's label style. */
function sentenceCase(title: string): string {
  return title.charAt(0) + title.slice(1).toLowerCase();
}

/**
 * The title of a money column's SUM: "Total Amount" for `amount`. A column
 * already called a total keeps its own name ("Order Total", "Total Amount"),
 * and one called just "Total" is "Total Value", never "Total Total".
 */
export function moneySumTitle(column: { name: string; label?: string | undefined }): string {
  const title = columnTitle(column);
  if (!/\btotal\b/i.test(title)) return `Total ${title}`;
  return title.trim().toLowerCase() === 'total' ? 'Total Value' : title;
}

/** Deterministic 3-decimal rounding — float association must never reorder ties. */
function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/**
 * H2 scoring: "Base score per rule × modifiers (row count, null ratio,
 * cardinality fit, name-match strength)".
 */
function score(base: number, ...modifiers: number[]): number {
  let value = base;
  for (const modifier of modifiers) value *= modifier;
  return round3(clamp01(value));
}

/**
 * Row-count modifier: a widget over an empty table renders an empty state, so
 * few rows means low confidence. Deliberately capped at 1 — a *busy* table is
 * not evidence that a widget suits it better, and letting row count push a score
 * up would make cross-rule ordering (which decides who wins a template slot)
 * depend on data volume rather than on shape.
 */
function byRowCount(view: CandidateView): number {
  const rows = view.stats.rowCount;
  if (rows === null) return 1;
  if (rows === 0) return 0.6;
  if (rows < 100) return 0.9;
  return 1;
}

/** Name-match strength modifier. */
function byName(matches: boolean, hit = 1.1, miss = 0.95): number {
  return matches ? hit : miss;
}

/** Cardinality fit: an enum breakdown reads best at 2–6 slices (annex). */
function byCardinality(count: number, best: number, worst: number): number {
  if (count <= 0) return 0.5;
  if (count <= best) return 1.05;
  if (count <= worst) return 1;
  return 0.8;
}

const NUMERIC_TYPES: ReadonlySet<string> = new Set(['integer', 'bigint', 'decimal', 'float']);
const TEXTISH_TYPES: ReadonlySet<string> = new Set(['text', 'varchar']);
const DATE_TYPES: ReadonlySet<string> = new Set(['date', 'timestamp', 'timestamptz']);

/** Annex: money name vocabulary that upgrades a SUM card to a currency hero. */
const MONEY_NAME_RE = /(amount|price|mrr|arr|total|budget|revenue)/i;
/** Annex: the "currently open" state a status KPI counts. */
const ACTIVE_STATE_RE = /^(open|pending|new|in_progress|active|todo|backlog|queued|draft)$/i;
/**
 * Annex: kanban-worthy workflow value vocabulary (subset). Shared with
 * `./archetypes.ts` — the `page-board` trigger is "a status enum classified as
 * workflow", i.e. exactly what puts a `kanban-board` on the page.
 */
export const BOARD_STATE_RE =
  /^(todo|to_do|backlog|open|new|draft|in_progress|inprogress|doing|review|in_review|blocked|on_hold|done|completed?|closed|cancell?ed|archived|active|paused|shipped|q[1-4])$/i;
/** Annex: read/unread notification booleans. Shared with `./archetypes.ts`. */
export const READ_FLAG_RE = /(^|_)(read|seen|opened|acknowledged|unread)(_|$)/i;
/** Annex: verb-ish activity text. */
const VERBISH_RE = /(^|_)(action|event|activity|verb|operation)(_type|_name)?(_|$)/i;
/** Annex: changelog version strings. */
const VERSION_RE = /(^|_)(version|release|tag|semver)(_|$)/i;
/** Annex: shift-type vocabulary. */
const SHIFT_TYPE_RE = /(^|_)(shift|slot|rota|duty)(_type|_kind|_name)?(_|$)/i;
/** Annex: hours-per-project capacity numerics. */
const HOURS_RE = /(^|_)(hours?|capacity|allocation|workload|effort|load)(_|$)/i;
/** Annex: project/phase FK targets. */
const PROJECT_RE = /(^|_)(projects?|phases?|epics?|milestones?|sprints?|initiatives?)(_|$)/i;
/** Annex: people FK targets (mirrors the engine's PEOPLE_TABLE_RE). */
const PEOPLE_TARGET_RE =
  /(^|_)(users?|people|persons?|employees?|staff|members?|contacts?|customers?|profiles?|teachers?|students?|drivers?|agents?|authors?|patients?)(_|$)/i;
/** Annex: file-shaped size columns. */
const SIZE_RE = /(^|_)(size|bytes|filesize|file_size|storage|quota)(_|$)/i;
/** Annex: conversation containers. */
const CONVERSATION_RE = /(^|_)(conversations?|threads?|chats?|channels?|rooms?|tickets?)(_|$)/i;

/** `public.orders` → the last segment. */
function bareName(id: string): string {
  return id.includes('.') ? (id.split('.').pop() ?? id) : id;
}

function normalize(name: string): string {
  return name.trim().toLowerCase();
}

/* ------------------------------------------------------------------- view */

/** Join a table with its classification once, for every rule to read. */
export function buildCandidateView(
  table: CandidateTable,
  classified: ClassifiedTableInput,
): CandidateView {
  const semanticsByColumn = new Map(classified.columns.map((c) => [c.column, c]));
  const columns: ViewColumn[] = table.columns.map((column) => {
    const info = semanticsByColumn.get(column.name);
    return {
      name: column.name,
      ...(column.label === undefined ? {} : { label: column.label }),
      logicalType: column.logicalType,
      nullable: column.nullable ?? true,
      isPrimaryKey: column.isPrimaryKey ?? false,
      isUnique: column.isUnique ?? false,
      enumValues: column.enumValues ?? [],
      references: column.references ?? null,
      semantic: info?.semantic ?? 'plain',
      format: info?.format ?? null,
      secret: info?.secret ?? false,
      pii: info?.pii ?? null,
      pair: info?.pair ?? null,
      ...(column.place === true ? { place: true as const } : {}),
    };
  });

  const source: QueryDescriptor['source'] = {
    name: table.name,
    type: table.kind === 'view' || table.kind === 'materialized-view' ? 'view' : 'table',
  };
  if (table.schema !== undefined) source.schema = table.schema;

  return {
    table,
    classified,
    columns,
    stats: {
      rowCount: table.rowCountEstimate ?? null,
      writeVelocity: table.writeVelocity ?? null,
    },
    shape: classified.shape,
    role: classified.role,
    displayColumn: classified.displayColumn ?? null,
    hierarchyColumn: classified.hierarchyColumn ?? null,
    source,
  };
}

/* --------------------------------------------------------- view predicates */

export function withSemantic(view: CandidateView, ...tags: string[]): ViewColumn[] {
  const wanted = new Set(tags);
  return view.columns.filter((c) => wanted.has(c.semantic) && !c.secret);
}

export function firstWithSemantic(view: CandidateView, ...tags: string[]): ViewColumn | null {
  return withSemantic(view, ...tags)[0] ?? null;
}

/** Best time axis for a chart/KPI window: created-at, then event timestamps. */
function timeAxis(view: CandidateView): ViewColumn | null {
  return (
    firstWithSemantic(view, 'created-at') ??
    view.columns.find(
      (c) =>
        (c.semantic === 'event-timestamp' || c.semantic === 'date-range') &&
        DATE_TYPES.has(c.logicalType),
    ) ??
    null
  );
}

/**
 * Newest rows first, for a list that stops at its limit: by the time axis, else
 * by a single-column key (a later row has the larger key as often as not).
 * Without an order a board read the table's FIRST rows — on a table with
 * history all of them long done — and its working columns came up empty.
 */
function newestFirst(view: CandidateView): { orderBy: { column: string; dir: 'desc' }[] } | Record<string, never> {
  const axis = timeAxis(view);
  if (axis !== null) return { orderBy: [{ column: axis.name, dir: 'desc' }] };
  const keys = view.columns.filter((c) => c.isPrimaryKey);
  return keys.length === 1 && keys[0] !== undefined ? { orderBy: [{ column: keys[0].name, dir: 'desc' }] } : {};
}

/* ------------------------------------------------------- a board's cards */

/** A choice column drawn as a card's priority pill. */
const PRIORITY_RE = /(^|_)(priority|severity|urgency|importance)(_|$)/i;
/** The aliases a rota reads a person's name and role under (`adm_person_0`, `adm_person_1`, `adm_person_role`). */
export const SCHEDULE_PERSON_ALIAS = 'adm_person';
export const SCHEDULE_ROLE_ALIAS = 'adm_person_role';
/** A link that names who a card is for: preferred as its owner over any other link to people. */
const OWNER_COLUMN_RE = /(^|_)(owner|assignee|assigned(_to)?|responsible|lead|manager|agent|host|rep|roaster|staff|employee|user|author|creator)(_id)?$/i;
/** A table of the people who work the board, as opposed to the customers it is for. */
const STAFF_TABLE_RE = /(^|_)(users?|employees?|staff|members?|agents?|team|teams|workers?|reps?)(_|$)/i;
/** A date a card is due by: the comp's due chip. */
const DUE_RE = /(^|_)(due|deadline|target|ends?|until|eta|finish)(_on|_at|_date)?$/i;
/** A status value that means the work is under way, and one that means it is done (the summary's figures). */
const WORKING_RE = /(^|_)(in_?progress|doing|active|working|started|roasting|open)(_|$)/i;
const DONE_RE = /^(done|completed?|closed|shipped|delivered|paid|resolved|solved|won|released|published|approved|finished)$/i;

/** The table a link points at, as the rules see it; null when the model does not hold it. */
function targetViewOf(ctx: CandidateContext, column: ViewColumn): CandidateView | null {
  const target = column.references === null ? undefined : ctx.model?.find((entry) => entry.table.id === column.references?.tableId);
  return target === undefined ? null : buildCandidateView(target.table, target.classified);
}

/**
 * What a person reached through `link` is called: a first and a last name
 * where the table keeps them apart, else its display column. Columns that
 * are secret are never read.
 */
function namePathsOf(ctx: CandidateContext, link: ViewColumn): string[] {
  const target = targetViewOf(ctx, link);
  if (target === null) return [];
  const usable = (c: ViewColumn) => !c.secret && TEXTISH_TYPES.has(c.logicalType);
  const first = target.columns.find((c) => usable(c) && /(^|_)(first|given)_?name$/i.test(c.name));
  const last = target.columns.find((c) => usable(c) && /(^|_)(last|family|sur)_?name$/i.test(c.name));
  if (first !== undefined && last !== undefined) return [`${link.name}.${first.name}`, `${link.name}.${last.name}`];
  const display = target.displayColumn === null ? undefined : target.columns.find((c) => c.name === target.displayColumn && usable(c));
  return display === undefined ? [] : [`${link.name}.${display.name}`];
}


/**
 * What a generated board's card shows — the comp's card: who it is for (a
 * link's name under the title), its owner (an avatar), its amount, the day
 * it is due, its priority — each only where the table has one. Returned with
 * the columns and lookups the rows are read with.
 */
function boardCardOf(
  view: CandidateView,
  ctx: CandidateContext,
  picked: { status: ViewColumn; lane: ViewColumn | null; priority: ViewColumn | null },
): { facts: BoardCardFacts; read: string[]; lookups: string[] } {
  const links = view.columns.filter((c) => c.references !== null && c.references.tableId !== view.table.id && !c.secret);
  const toPeople = (c: ViewColumn) => c.references !== null && PEOPLE_TARGET_RE.test(normalize(bareName(c.references.tableId)));
  const toStaff = (c: ViewColumn) => c.references !== null && STAFF_TABLE_RE.test(normalize(bareName(c.references.tableId)));
  // The owner: a link to the people who do the work, one named for it first.
  const owner = links.find((c) => toStaff(c) && OWNER_COLUMN_RE.test(c.name)) ?? links.find((c) => toStaff(c)) ?? null;
  const ownerPaths = owner === null ? [] : namePathsOf(ctx, owner);
  // The line under the title: the first other link with a name to read — a company, a project — before a person.
  const others = links.filter((c) => c.name !== owner?.name && c.name !== picked.lane?.name);
  const linkColumn = others.find((c) => !toPeople(c) && namePathsOf(ctx, c).length > 0) ?? others.find((c) => namePathsOf(ctx, c).length > 0) ?? null;
  const linkPath = linkColumn === null ? undefined : namePathsOf(ctx, linkColumn)[0];
  // A lane that is a link is called by the row it points at.
  const laneIsLink = picked.lane !== null && picked.lane.references !== null;
  const lanePaths = !laneIsLink || picked.lane === null ? [] : picked.lane.name === owner?.name ? [] : namePathsOf(ctx, picked.lane).slice(0, 1);
  const money = withSemantic(view, 'money').find((c) => c.name !== picked.status.name) ?? null;
  const due =
    view.columns.find((c) => DATE_TYPES.has(c.logicalType) && DUE_RE.test(c.name) && c.semantic !== 'created-at' && c.semantic !== 'updated-at') ??
    view.columns.find((c) => c.semantic === 'date-range' && c.pair?.role === 'end' && DATE_TYPES.has(c.logicalType)) ??
    null;

  // At most four lookups a read: the link gives way first.
  const budget = 4 - ownerPaths.length - lanePaths.length;
  const facts: BoardCardFacts = {
    ...(linkPath === undefined || budget < 1 ? {} : { link: linkPath }),
    ...(ownerPaths.length === 0 ? {} : { owner: ownerPaths }),
    ...(money === null ? {} : { amount: money.name }),
    ...(due === null ? {} : { date: due.name }),
    ...(picked.priority === null ? {} : { priority: picked.priority.name }),
    ...(laneIsLink && picked.lane?.name === owner?.name && ownerPaths.length > 0 ? { laneName: 'owner' as const } : lanePaths.length === 0 ? {} : { laneName: lanePaths }),
  };
  const lookups = [
    ...(facts.link === undefined ? [] : [`${BOARD_CARD_LINK_ALIAS}:${facts.link}`]),
    ...ownerPaths.map((path, index) => `${BOARD_CARD_OWNER_ALIAS}_${String(index)}:${path}`),
    ...lanePaths.map((path, index) => `${BOARD_CARD_LANE_ALIAS}_${String(index)}:${path}`),
  ];
  const read = [
    ...(linkColumn === null || facts.link === undefined ? [] : [linkColumn.name]),
    ...(owner === null || ownerPaths.length === 0 ? [] : [owner.name]),
    ...(money === null ? [] : [money.name]),
    ...(due === null ? [] : [due.name]),
    ...(picked.priority === null ? [] : [picked.priority.name]),
    ...(picked.lane === null ? [] : [picked.lane.name]),
  ];
  return { facts, read, lookups };
}

/**
 * The figures above a generated board (the comp's four summary cards): every
 * card, with how many were added in the last 30 days; those under way and
 * those done, each with its share; and a money column's sum, else the people
 * on the cards. Four at most.
 */
function boardStatsOf(
  view: CandidateView,
  ctx: CandidateContext,
  status: ViewColumn,
  facts: BoardCardFacts,
): { stats: BoardStat[]; bindings: QueryDescriptor[] } {
  const stats: BoardStat[] = [];
  const bindings: QueryDescriptor[] = [];
  const ask = (rest: Omit<QueryDescriptor, 'kind' | 'connectionId' | 'source' | 'shape'>): number => {
    bindings.push(descriptor(view, ctx, 'single-metric', rest));
    return bindings.length - 1;
  };
  const count = [{ fn: 'count' as const, alias: 'value' }];
  const created = firstWithSemantic(view, 'created-at');
  const total = ask({ aggregations: count });
  stats.push({
    kind: 'total',
    label: `Total ${humanize(view.table.name).toLowerCase()}`,
    figure: total,
    ...(created === null ? {} : { delta: ask({ aggregations: count, window: { column: created.name, last: 30, unit: 'day', compareToPrior: false } }) }),
  });
  const working = status.enumValues.find((value) => WORKING_RE.test(value));
  const done = status.enumValues.find((value) => DONE_RE.test(value));
  for (const value of [working, done]) {
    if (value === undefined) continue;
    stats.push({ kind: 'column', value, share: true, figure: ask({ aggregations: count, filters: [{ column: status.name, op: 'eq', value }] }) });
  }
  if (facts.amount !== undefined) {
    const money = view.columns.find((c) => c.name === facts.amount);
    stats.push({ kind: 'amount', column: facts.amount, label: sentenceCase(moneySumTitle(money ?? { name: facts.amount })), figure: ask({ aggregations: [{ fn: 'sum', column: facts.amount, alias: 'value' }] }) });
  } else if (facts.owner !== undefined) {
    const ownerColumn = facts.owner[0]?.split('.')[0];
    if (ownerColumn !== undefined) stats.push({ kind: 'people', label: 'People', figure: ask({ aggregations: [{ fn: 'count_distinct', column: ownerColumn, alias: 'value' }] }) });
  }
  return { stats: stats.slice(0, 4), bindings };
}

/** A link that groups work into streams: a team, a department, a project. */
const STREAM_TABLE_RE = /(^|_)(teams?|departments?|groups?|squads?|workstreams?|streams?|units?|divisions?|projects?|epics?|categories)(_|$)/i;
/** Fewer cards a lane than this on average, and lanes only scatter the board (one card a row). */
const LANE_MIN_CARDS = 4;

/**
 * A board's lanes (the Kanban Swimlanes comp: "Group: Workstream"): a second
 * choice column, or a link to the teams, departments or projects the work is
 * grouped by — never a priority (drawn on the card) and never a person (one
 * lane each would scatter the board). Only where each lane would hold a few
 * cards on average; else the board is plain columns, as the Project Board comp.
 */
function boardLaneOf(view: CandidateView, ctx: CandidateContext, status: ViewColumn, priority: ViewColumn | null): ViewColumn | null {
  const rows = view.stats.rowCount;
  const enough = (lanes: number | null | undefined): boolean => rows === null || lanes === null || lanes === undefined || lanes <= 0 || rows / lanes >= LANE_MIN_CARDS;
  const choice = enumColumns(view).find((c) => c.name !== status.name && c.semantic === 'category-enum' && c.name !== priority?.name && enough(c.enumValues.length));
  if (choice !== undefined) return choice;
  const stream = view.columns.find((c) => {
    if (c.references === null || c.references.tableId === view.table.id || c.secret) return false;
    if (!STREAM_TABLE_RE.test(normalize(bareName(c.references.tableId)))) return false;
    return enough(targetViewOf(ctx, c)?.stats.rowCount);
  });
  return stream ?? null;
}

/**
 * A table that reads as a plan over time (the Gantt Chart comp): a start/end
 * pair, and either a progress figure or a link the work is grouped by — a
 * project, a phase, a team. Day dates, or a grouping link: a pair of
 * timestamps with no group (a roast slot, a booking) is minutes long, and a
 * Gantt of it is a row of diamonds.
 */
export function ganttPlanOf(view: CandidateView): { start: ViewColumn; end: string; progress: ViewColumn | null; group: ViewColumn | null } | null {
  const start = dateRangeStart(view);
  if (start === null || start.pair === null) return null;
  const progress = firstWithSemantic(view, 'percent');
  const group =
    projectFk(view) ??
    view.columns.find(
      (c) => c.references !== null && c.references.tableId !== view.table.id && !c.secret && STREAM_TABLE_RE.test(normalize(bareName(c.references.tableId))),
    ) ??
    null;
  if (progress === null && group === null) return null;
  if (start.logicalType !== 'date' && group === null) return null;
  return { start, end: start.pair.partner, progress, group };
}

/** The lookup aliases a generated Gantt reads its groups' names and owners through. */
export const GANTT_GROUP_ALIAS = 'adm_gantt_group';
export const GANTT_OWNER_ALIAS = 'adm_gantt_owner';

/**
 * Whether a card made of a title and a status can be saved: every other
 * column fills itself (a key, a default, a generated value) or may be left
 * empty. Where one cannot, a board that offered "+" would only be refused.
 */
function quickAddable(view: CandidateView, statusColumn: string): boolean {
  if (view.displayColumn === null || view.table.kind === 'view' || view.table.kind === 'materialized-view') return false;
  const title = view.displayColumn;
  return view.table.columns.every(
    (c) => c.name === title || c.name === statusColumn || c.nullable !== false || c.isGenerated === true || (c.defaultKind !== null && c.defaultKind !== undefined),
  );
}

/** A point-in-time event column — the annex `calendar-month` axis. */
export function eventDate(view: CandidateView): ViewColumn | null {
  return (
    view.columns.find((c) => c.semantic === 'event-timestamp' && DATE_TYPES.has(c.logicalType)) ??
    null
  );
}

/** The `start` half of a -row-11 start/end pair (annex scheduling signal). */
export function dateRangeStart(view: CandidateView): ViewColumn | null {
  return view.columns.find((c) => c.semantic === 'date-range' && c.pair?.role === 'start') ?? null;
}

/** An FK whose target table name reads as people (annex). */
export function personFk(view: CandidateView): ViewColumn | null {
  return (
    view.columns.find(
      (c) =>
        c.references !== null &&
        c.references.tableId !== view.table.id &&
        PEOPLE_TARGET_RE.test(normalize(bareName(c.references.tableId))),
    ) ?? null
  );
}

/** An FK whose target reads as a project/phase container (annex). */
export function projectFk(view: CandidateView): ViewColumn | null {
  return (
    view.columns.find(
      (c) => c.references !== null && PROJECT_RE.test(normalize(bareName(c.references.tableId))),
    ) ?? null
  );
}

/** Low-cardinality enum columns, richest breakdown first (annex). */
export function enumColumns(view: CandidateView): ViewColumn[] {
  const wanted = ['status-workflow', 'category-enum'];
  return view.columns
    .filter((c) => wanted.includes(c.semantic) && !c.secret)
    .sort((a, b) => wanted.indexOf(a.semantic) - wanted.indexOf(b.semantic));
}

/** Grid/list `select` — display column first, then the informative columns. */
function listSelect(view: CandidateView, limit = 8): string[] {
  const out: string[] = [];
  if (view.displayColumn !== null) out.push(view.displayColumn);
  const priority = [
    'status-workflow',
    'money',
    'created-at',
    'event-timestamp',
    'date-range',
    'fk',
    'category-enum',
    'person-name',
    'email',
    'boolean-flag',
    'percent',
    'score',
  ];
  for (const tag of priority) {
    for (const column of withSemantic(view, tag)) {
      if (out.length >= limit) break;
      if (!out.includes(column.name)) out.push(column.name);
    }
  }
  return out.slice(0, limit);
}

/* ------------------------------------------------------------- descriptors */

function descriptor(
  view: CandidateView,
  ctx: CandidateContext,
  shape: DataShape,
  rest: Omit<QueryDescriptor, 'kind' | 'connectionId' | 'source' | 'shape'> = {},
): QueryDescriptor {
  return {
    kind: 'table-query',
    connectionId: ctx.connectionId,
    source: view.source,
    shape,
    ...rest,
  };
}

/** A binding against a *sibling* table (the annex pair rule needs one). */
function siblingDescriptor(
  sibling: CandidateView,
  ctx: CandidateContext,
  shape: DataShape,
  rest: Omit<QueryDescriptor, 'kind' | 'connectionId' | 'source' | 'shape'> = {},
): QueryDescriptor {
  return {
    kind: 'table-query',
    connectionId: ctx.connectionId,
    source: sibling.source,
    shape,
    ...rest,
  };
}

/* ------------------------------------------------------------------ rules */

/** Annex — "For every table the introspector emits KPI candidates". */
const kpiCountTotal: CandidateRule = {
  id: 'kpi.count-total',
  family: 'kpi',
  match(view, ctx) {
    const label = tableTitle(view.table);
    return [
      {
        widget: 'kpi-stat-card',
        score: score(0.9, byRowCount(view)),
        shape: 'single-metric',
        family: 'kpi',
        rule: 'kpi.count-total',
        reason: `COUNT(*) over ${view.table.id} — the total card every table gets`,
        binding: descriptor(view, ctx, 'single-metric', {
          aggregations: [{ fn: 'count', alias: 'value' }],
        }),
        config: { title: `Total ${label}` },
      },
    ];
  },
};

/** Annex — money-typed numeric → SUM card with currency format. */
const kpiMoneySum: CandidateRule = {
  id: 'kpi.money-sum',
  family: 'kpi',
  match(view, ctx) {
    return withSemantic(view, 'money')
      .slice(0, 2)
      .map((column) => ({
        widget: 'kpi-stat-card',
        score: score(0.85, byRowCount(view), byName(MONEY_NAME_RE.test(column.name))),
        shape: 'single-metric' as const,
        family: 'kpi' as const,
        rule: 'kpi.money-sum',
        reason: `money column "${column.name}" — SUM card with currency format`,
        binding: descriptor(view, ctx, 'single-metric', {
          aggregations: [{ fn: 'sum', column: column.name, alias: 'value' }],
        }),
        // `metricFormat`, not `format`: the shared `format` key is an OBJECT
        // ({locale, currency, number, date}), so the string form failed
        // validation and was pruned on every mount — every money KPI on a
        // generated dashboard rendered unformatted, and `format` is skipped by
        // the config drawer so it could not be repaired by hand either.
        // A minor-unit column (`amount_cents`) sums to cents: a currency
        // format would print them as whole units ("$490K" for €4,900.00).
        config: { title: moneySumTitle(column), metricFormat: column.format === 'currency-cents' ? 'plain' : 'currency' },
      }));
  },
};

/** Annex — `created_at` → "new this period" + delta vs prior period. */
const kpiNewThisPeriod: CandidateRule = {
  id: 'kpi.new-this-period',
  family: 'kpi',
  match(view, ctx) {
    const column = firstWithSemantic(view, 'created-at');
    if (column === null) return [];
    return [
      {
        widget: 'kpi-stat-card',
        score: score(0.8, byRowCount(view)),
        shape: 'metric+delta',
        family: 'kpi',
        rule: 'kpi.new-this-period',
        reason: `created-at "${column.name}" — new-this-period card with a prior-period delta`,
        binding: descriptor(view, ctx, 'metric+delta', {
          aggregations: [{ fn: 'count', alias: 'value' }],
          window: { column: column.name, last: 30, unit: 'day', compareToPrior: true },
        }),
        config: { title: `New ${tableTitle(view.table)} (30d)`, deltaMode: 'pct' },
      },
    ];
  },
};

/** Annex — enum/status column → per-state counts (Pending/Approved…). */
const kpiStatusCount: CandidateRule = {
  id: 'kpi.status-count',
  family: 'kpi',
  match(view, ctx) {
    const column = firstWithSemantic(view, 'status-workflow');
    if (column === null) return [];
    const active = column.enumValues.find((v) => ACTIVE_STATE_RE.test(v)) ?? column.enumValues[0];
    if (active === undefined) return [];
    return [
      {
        widget: 'kpi-stat-card',
        score: score(0.75, byRowCount(view), byName(ACTIVE_STATE_RE.test(active))),
        shape: 'single-metric',
        family: 'kpi',
        rule: 'kpi.status-count',
        reason: `status enum "${column.name}" — count of the "${active}" state`,
        binding: descriptor(view, ctx, 'single-metric', {
          aggregations: [{ fn: 'count', alias: 'value' }],
          filters: [{ column: column.name, op: 'eq', value: active }],
        }),
        config: { title: `${humanize(active)} ${tableTitle(view.table)}` },
      },
    ];
  },
};

/** Annex — score-like 0–100 column → `gauge-ring`. */
const kpiScoreGauge: CandidateRule = {
  id: 'kpi.score-gauge',
  family: 'kpi',
  match(view, ctx) {
    const column = firstWithSemantic(view, 'score', 'percent');
    if (column === null) return [];
    return [
      {
        widget: 'gauge-ring',
        score: score(0.6, byRowCount(view)),
        shape: 'single-metric',
        family: 'kpi',
        rule: 'kpi.score-gauge',
        reason: `${column.semantic} column "${column.name}" — average as a 0–100 ring`,
        binding: descriptor(view, ctx, 'single-metric', {
          aggregations: [{ fn: 'avg', column: column.name, alias: 'value' }],
        }),
        config: { title: `Average ${columnTitle(column)}`, max: 100 },
      },
    ];
  },
};

/**
 * Annex — "numeric + configured cap … → `usage-meter`". No `adminium_settings`
 * cap is available at generation time, so the rule fires on the storage shape
 * the annex `page-files` template meters (a byte/size numeric); the limit stays
 * a config default the admin edits in Studio.
 */
const kpiStorageUsage: CandidateRule = {
  id: 'kpi.storage-usage',
  family: 'kpi',
  match(view, ctx) {
    const column = view.columns.find(
      (c) => NUMERIC_TYPES.has(c.logicalType) && !c.isPrimaryKey && SIZE_RE.test(normalize(c.name)),
    );
    if (column === undefined) return [];
    return [
      {
        widget: 'usage-meter',
        score: score(0.6, byRowCount(view)),
        shape: 'single-metric',
        family: 'kpi',
        rule: 'kpi.storage-usage',
        reason: `size numeric "${column.name}" — quota meter over SUM(${column.name})`,
        binding: descriptor(view, ctx, 'single-metric', {
          aggregations: [{ fn: 'sum', column: column.name, alias: 'value' }],
        }),
        // Same class of bug as `kpi.money-sum` above: `format: 'filesize'` never
        // parsed and was pruned on every mount. Dropped rather than translated —
        // UsageMeter's `unit` is a free-text SUFFIX ("12 of 100 GB"), not a
        // formatter, and the generator cannot know the unit of an arbitrary size
        // column. Falling through to the metric's own `unit` is the honest
        // default; a wrong hardcoded suffix would be worse than none.
        config: { title: `${tableTitle(view.table)} Storage` },
      },
    ];
  },
};

/** Annex — "timestamp column + numeric column → `chart-line-area`". */
const chartsHeroTimeseries: CandidateRule = {
  id: 'charts.time-numeric',
  family: 'charts',
  match(view, ctx) {
    const axis = timeAxis(view);
    if (axis === null) return [];
    const money = firstWithSemantic(view, 'money');
    const title =
      money !== null
        ? `${columnTitle(money)} per Month`
        : `${tableTitle(view.table)} per Month`;
    return [
      {
        widget: 'chart-line-area',
        score: score(0.95, byRowCount(view), byName(money !== null, 1.05, 1)),
        shape: 'timeseries',
        family: 'charts',
        rule: 'charts.time-numeric',
        reason:
          money !== null
            ? `time axis "${axis.name}" × money "${money.name}" — the hero timeseries`
            : `time axis "${axis.name}" — row counts per month as the hero timeseries`,
        binding: descriptor(view, ctx, 'timeseries', {
          aggregations: [
            money !== null
              ? { fn: 'sum', column: money.name, alias: 'value' }
              : { fn: 'count', alias: 'value' },
          ],
          bucket: { column: axis.name, unit: 'month' },
        }),
        config: { title },
      },
    ];
  },
};

/** Annex — "timestamp alone → `chart-heatmap-calendar` of row counts". */
const chartsTimeHeatmap: CandidateRule = {
  id: 'charts.time-only',
  family: 'charts',
  match(view, ctx) {
    const axis = timeAxis(view);
    if (axis === null) return [];
    if (withSemantic(view, 'money', 'percent', 'score').length > 0) return [];
    return [
      {
        widget: 'chart-heatmap-calendar',
        score: score(0.5, byRowCount(view)),
        shape: 'timeseries',
        family: 'charts',
        rule: 'charts.time-only',
        reason: `time axis "${axis.name}" with no numeric measure — daily row-count heatmap`,
        binding: descriptor(view, ctx, 'timeseries', {
          aggregations: [{ fn: 'count', alias: 'value' }],
          bucket: { column: axis.name, unit: 'day' },
        }),
        config: { title: `${tableTitle(view.table)} Activity` },
      },
    ];
  },
};

/** Annex — "low-cardinality enum/text (≤8 distinct) → `chart-donut`". */
const chartsCategoricalDonut: CandidateRule = {
  id: 'charts.low-cardinality-enum',
  family: 'charts',
  match(view, ctx) {
    const column = enumColumns(view)[0];
    if (column === undefined) return [];
    if (column.enumValues.length > 8) return [];
    return [
      {
        widget: 'chart-donut',
        score: score(0.8, byRowCount(view), byCardinality(column.enumValues.length, 6, 8)),
        shape: 'categorical',
        family: 'charts',
        rule: 'charts.low-cardinality-enum',
        reason: `enum "${column.name}" with ${column.enumValues.length} values — part-to-whole donut`,
        binding: descriptor(view, ctx, 'categorical', {
          aggregations: [{ fn: 'count', alias: 'value' }],
          groupBy: [column.name],
          limit: 8,
        }),
        config: { title: `${tableTitle(view.table)} by ${columnTitle(column)}` },
      },
    ];
  },
};

/** Annex — "two numerics → `chart-scatter-bubble`". */
const chartsScatter: CandidateRule = {
  id: 'charts.two-numerics',
  family: 'charts',
  match(view, ctx) {
    const numerics = withSemantic(view, 'money', 'percent', 'score', 'duration').filter((c) =>
      NUMERIC_TYPES.has(c.logicalType),
    );
    const x = numerics[0];
    const y = numerics[1];
    if (x === undefined || y === undefined) return [];
    return [
      {
        widget: 'chart-scatter-bubble',
        score: score(0.5, byRowCount(view)),
        shape: 'record-list',
        family: 'charts',
        rule: 'charts.two-numerics',
        reason: `numeric pair "${x.name}" × "${y.name}" — correlation scatter`,
        binding: descriptor(view, ctx, 'record-list', {
          select: [x.name, y.name],
          limit: 500,
        }),
        config: { title: `${columnTitle(x)} vs ${columnTitle(y)}` },
      },
    ];
  },
};

/** Annex — "per-row latency/duration numeric → `chart-boxplot`". */
const chartsDurationBoxplot: CandidateRule = {
  id: 'charts.duration-distribution',
  family: 'charts',
  match(view, ctx) {
    const column = firstWithSemantic(view, 'duration');
    if (column === null) return [];
    return [
      {
        widget: 'chart-boxplot',
        score: score(0.55, byRowCount(view)),
        shape: 'distribution',
        family: 'charts',
        rule: 'charts.duration-distribution',
        reason: `duration column "${column.name}" — quantile distribution`,
        binding: descriptor(view, ctx, 'distribution', {
          aggregations: [
            { fn: 'percentile', column: column.name, p: 0.5, alias: 'p50' },
            { fn: 'percentile', column: column.name, p: 0.9, alias: 'p90' },
            { fn: 'percentile', column: column.name, p: 0.99, alias: 'p99' },
          ],
        }),
        config: { title: `${columnTitle(column)} Distribution` },
      },
    ];
  },
};

/** Annex — "region codes → `chart-choropleth-grid`". */
const chartsGeoRegion: CandidateRule = {
  id: 'charts.geo-region',
  family: 'charts',
  match(view, ctx) {
    const column = firstWithSemantic(view, 'geo-region');
    if (column === null) return [];
    return [
      {
        widget: 'chart-choropleth-grid',
        score: score(0.6, byRowCount(view), byName(/country/i.test(column.name))),
        shape: 'geo-points',
        family: 'charts',
        rule: 'charts.geo-region',
        reason: `region code "${column.name}" — grid choropleth of row counts`,
        binding: descriptor(view, ctx, 'geo-points', {
          aggregations: [{ fn: 'count', alias: 'value' }],
          groupBy: [column.name],
          limit: 60,
        }),
        config: { title: `${tableTitle(view.table)} by ${columnTitle(column)}` },
      },
    ];
  },
};

/** Annex — "every included table gets a `data-grid`". */
const tablesDataGrid: CandidateRule = {
  id: 'tables.data-grid',
  family: 'tables',
  match(view, ctx) {
    return [
      {
        widget: 'data-grid',
        // Deliberately below the specialised lists: `page-crud` already gives
        // every table its grid, so as an archetype-slot candidate
        // the grid is the last-resort filler, not the first choice.
        score: score(0.55, byRowCount(view)),
        shape: 'record-list',
        family: 'tables',
        rule: 'tables.data-grid',
        reason: `every included table gets a typed data-grid`,
        binding: descriptor(view, ctx, 'record-list', {
          select: listSelect(view),
          limit: 50,
        }),
        config: { title: tableTitle(view.table) },
      },
    ];
  },
};

/**
 * Annex — "enum column present → `master-list` + detail split candidate".
 *
 * Also fires for the domain-card shape (start/end + progress/phase), which
 * `./archetypes.ts` routes to `page-master-detail` as well: that manifest's
 * `master` slot is `required`, so the split view needs its rail whether the
 * detail pane ends up a key-value list or a gantt.
 *
 * SCORING — `master-list` is deliberately flat 0.95, unmodified: `page-master-
 * detail`'s `master` slot accepts **any** `record-list` (shape match) and is
 * filled before `detail`, so the rail must outrank every other record-list
 * candidate on the table or it would consume the very domain card the detail
 * pane exists to show (a `gantt-chart` in the 4-column master rail, and an
 * unfillable `detail` → no page at all). No modifier may lift another candidate
 * past it — see `byRowCount`'s cap and the ordering test in
 * `candidates.test.ts`.
 */
const tablesMasterDetail: CandidateRule = {
  id: 'tables.master-detail',
  family: 'tables',
  match(view, ctx) {
    const enums = enumColumns(view);
    const plan = ganttPlanOf(view);
    const start = plan?.start ?? null;
    const domainCard = plan !== null;
    if (enums.length === 0 && !domainCard) return [];

    const enumColumn = enums[0];
    const reason =
      enumColumn === undefined
        ? `start/end pair "${start?.name}" — master rail of the domain-card split view`
        : `enum "${enumColumn.name}" — master list of the split view`;
    return [
      {
        widget: 'master-list',
        score: score(0.95),
        shape: 'record-list',
        family: 'tables',
        rule: 'tables.master-detail',
        reason,
        binding: descriptor(view, ctx, 'record-list', {
          select: listSelect(view, 4),
          limit: 100,
        }),
        config: {
          title: tableTitle(view.table),
          ...(enumColumn === undefined ? {} : { groupBy: enumColumn.name }),
        },
      },
      {
        widget: 'detail-key-value',
        score: score(0.7, byRowCount(view)),
        shape: 'record',
        family: 'tables',
        rule: 'tables.master-detail',
        reason: `per-record detail pane for the ${tableTitle(view.table)} split view`,
        binding: descriptor(view, ctx, 'record', { limit: 1 }),
        config: { title: `${tableTitle(view.table)} Detail` },
      },
    ];
  },
};

/** Annex — "table with `name`+`image/avatar/logo` columns → `card-gallery`". */
const tablesCardGallery: CandidateRule = {
  id: 'tables.card-gallery',
  family: 'tables',
  match(view, ctx) {
    const image = firstWithSemantic(view, 'image-url');
    if (image === null || view.displayColumn === null) return [];
    return [
      {
        widget: 'card-gallery',
        score: score(0.75, byRowCount(view), byName(view.shape === 'people', 1.1, 1)),
        shape: 'record-list',
        family: 'tables',
        rule: 'tables.card-gallery',
        reason: `display column "${view.displayColumn}" + image "${image.name}" — card gallery`,
        binding: descriptor(view, ctx, 'record-list', {
          select: listSelect(view),
          limit: 60,
        }),
        config: {
          title: tableTitle(view.table),
          titleColumn: view.displayColumn,
          imageColumn: image.name,
        },
      },
    ];
  },
};

/** Annex — "audit/log-named tables (`*_log`, `*_events`, `audit*`) →
 * `log-table`". */
const tablesLogTable: CandidateRule = {
  id: 'tables.log-table',
  family: 'tables',
  match(view, ctx) {
    if (view.shape !== 'log' && view.role !== 'log') return [];
    const axis = timeAxis(view);
    return [
      {
        widget: 'log-table',
        score: score(0.85, byRowCount(view)),
        shape: 'record-list',
        family: 'tables',
        rule: 'tables.log-table',
        reason: `${view.table.id} classified as a log table — dense log grid`,
        binding: descriptor(view, ctx, 'record-list', {
          select: listSelect(view),
          ...(axis === null ? {} : { orderBy: [{ column: axis.name, dir: 'desc' as const }] }),
          limit: 100,
        }),
        config: { title: tableTitle(view.table) },
      },
    ];
  },
};

/** Annex — "parent-child FK self-reference → `schema-tree`-style tree view". */
const tablesTree: CandidateRule = {
  id: 'tables.self-fk-tree',
  family: 'tables',
  match(view, ctx) {
    if (view.hierarchyColumn === null) return [];
    return [
      {
        widget: 'schema-tree',
        score: score(0.5, byRowCount(view)),
        shape: 'hierarchy/tree',
        family: 'tables',
        rule: 'tables.self-fk-tree',
        reason: `self-FK "${view.hierarchyColumn}" — collapsible tree view`,
        binding: descriptor(view, ctx, 'hierarchy/tree', {
          select: listSelect(view, 4),
          limit: 500,
        }),
        config: {
          title: tableTitle(view.table),
          parentColumn: view.hierarchyColumn,
          labelColumn: view.displayColumn,
        },
      },
    ];
  },
};

/** Annex — "(actor FK | user_id) + timestamp + verb-ish text →
 * `activity-feed`". */
const feedsActivity: CandidateRule = {
  id: 'feeds.actor-timestamp-verb',
  family: 'feeds',
  match(view, ctx) {
    const actor = personFk(view);
    const axis = timeAxis(view);
    const verb = view.columns.find(
      (c) => TEXTISH_TYPES.has(c.logicalType) && VERBISH_RE.test(normalize(c.name)),
    );
    if (actor === null || axis === null || verb === undefined) return [];
    return [
      {
        widget: 'activity-feed',
        score: score(0.7, byRowCount(view)),
        shape: 'record-list',
        family: 'feeds',
        rule: 'feeds.actor-timestamp-verb',
        reason: `actor FK "${actor.name}" + "${axis.name}" + verb text "${verb.name}" — activity feed`,
        binding: descriptor(view, ctx, 'record-list', {
          select: listSelect(view),
          orderBy: [{ column: axis.name, dir: 'desc' }],
          limit: 50,
        }),
        config: { title: `${tableTitle(view.table)} Activity` },
      },
    ];
  },
};

/** Annex — "`read`/`seen` boolean → `notification-feed` with unread logic". */
const feedsNotification: CandidateRule = {
  id: 'feeds.read-flag',
  family: 'feeds',
  match(view, ctx) {
    const flag = view.columns.find(
      (c) =>
        (c.logicalType === 'boolean' || c.semantic === 'boolean-flag') &&
        READ_FLAG_RE.test(normalize(c.name)),
    );
    if (flag === undefined) return [];
    const axis = timeAxis(view);
    return [
      {
        widget: 'notification-feed',
        score: score(0.8, byRowCount(view)),
        shape: 'record-list',
        family: 'feeds',
        rule: 'feeds.read-flag',
        reason: `read/unread flag "${flag.name}" — notification feed with unread logic`,
        binding: descriptor(view, ctx, 'record-list', {
          select: listSelect(view),
          ...(axis === null ? {} : { orderBy: [{ column: axis.name, dir: 'desc' as const }] }),
          limit: 50,
        }),
        config: { title: tableTitle(view.table), readColumn: flag.name },
      },
    ];
  },
};

/** Annex — "high write-rate tables → `realtime-feed` candidate". */
const feedsRealtime: CandidateRule = {
  id: 'feeds.high-write-rate',
  family: 'feeds',
  match(view, ctx) {
    const velocity = view.stats.writeVelocity;
    if (velocity === null || velocity < 10_000) return [];
    const axis = timeAxis(view);
    if (axis === null) return [];
    return [
      {
        widget: 'realtime-feed',
        score: score(0.5, byRowCount(view)),
        shape: 'stream',
        family: 'feeds',
        rule: 'feeds.high-write-rate',
        reason: `write velocity ${velocity} — streamed realtime feed`,
        binding: descriptor(view, ctx, 'stream', {
          select: listSelect(view),
          orderBy: [{ column: axis.name, dir: 'desc' }],
          limit: 50,
        }),
        config: { title: `${tableTitle(view.table)} Live` },
      },
    ];
  },
};

/** Annex — "version-string column + date → changelog `timeline-vertical`". */
const feedsTimeline: CandidateRule = {
  id: 'feeds.version-timeline',
  family: 'feeds',
  match(view, ctx) {
    const axis = timeAxis(view);
    const version = view.columns.find(
      (c) => TEXTISH_TYPES.has(c.logicalType) && VERSION_RE.test(normalize(c.name)),
    );
    const trace = view.shape === 'log' || view.role === 'log';
    if (axis === null || (version === undefined && !trace)) return [];
    return [
      {
        widget: 'timeline-vertical',
        score: score(version === undefined ? 0.45 : 0.55, byRowCount(view)),
        shape: 'record-list',
        family: 'feeds',
        rule: 'feeds.version-timeline',
        reason:
          version === undefined
            ? `log table with time axis "${axis.name}" — vertical trace timeline`
            : `version column "${version.name}" + "${axis.name}" — changelog timeline`,
        binding: descriptor(view, ctx, 'record-list', {
          select: listSelect(view),
          orderBy: [{ column: axis.name, dir: 'desc' }],
          limit: 50,
        }),
        config: { title: `${tableTitle(view.table)} Timeline` },
      },
    ];
  },
};

/** Annex — "date/timestamp column + title-ish text column → `calendar-month` +
 * `day-agenda`". */
const calendarMonth: CandidateRule = {
  id: 'calendar.date-title',
  family: 'calendar',
  match(view, ctx) {
    const date = eventDate(view) ?? dateRangeStart(view);
    if (date === null || view.displayColumn === null) return [];
    const rowScore = byRowCount(view);
    const eventsShape = byName(view.shape === 'events', 1.05, 1);
    // The colour of each event and the calendars it can be shown or hidden by (the comp's legend): a choice of its own.
    const category = firstWithSemantic(view, 'category-enum') ?? firstWithSemantic(view, 'status-workflow');
    const end = date.pair?.role === 'start' ? date.pair.partner : undefined;
    const binding = (): QueryDescriptor =>
      descriptor(view, ctx, 'calendar-events', {
        select: [...new Set([date.name, view.displayColumn as string, ...(end === undefined ? [] : [end]), ...(category === null ? [] : [category.name]), ...listSelect(view)])],
        orderBy: [{ column: date.name, dir: 'asc' }],
        limit: 500,
      });
    const config = {
      titleColumn: view.displayColumn,
      startColumn: date.name,
      ...(end === undefined ? {} : { endColumn: end }),
      ...(category === null ? {} : { categoryColumn: category.name }),
    };
    return [
      {
        widget: 'calendar-month',
        score: score(0.85, rowScore, eventsShape),
        shape: 'calendar-events',
        family: 'calendar',
        rule: 'calendar.date-title',
        reason: `date "${date.name}" + title "${view.displayColumn}" — month calendar`,
        binding: binding(),
        config: { title: tableTitle(view.table), ...config },
      },
      {
        widget: 'day-agenda',
        score: score(0.6, rowScore, eventsShape),
        shape: 'calendar-events',
        family: 'calendar',
        rule: 'calendar.date-title',
        reason: `date "${date.name}" + title "${view.displayColumn}" — day agenda beside the calendar`,
        binding: binding(),
        config: { title: 'Agenda', ...config },
      },
      ...(category === null
        ? []
        : [
            {
              widget: 'calendar-legend-filter',
              score: score(0.55, rowScore, eventsShape),
              shape: 'calendar-events' as const,
              family: 'calendar' as const,
              rule: 'calendar.date-title',
              reason: `choice "${category.name}" — the calendars an event is shown or hidden by`,
              binding: binding(),
              config: { title: 'Calendars', ...config },
            },
          ]),
    ];
  },
};

/** Annex — "FK-to-people + date + enum(type) → `schedule-matrix`". */
const calendarScheduleMatrix: CandidateRule = {
  id: 'calendar.person-date-shift',
  family: 'calendar',
  match(view, ctx) {
    const person = personFk(view);
    const date = eventDate(view) ?? dateRangeStart(view);
    if (person === null || date === null) return [];
    const type = enumColumns(view).find(
      (c) => SHIFT_TYPE_RE.test(normalize(c.name)) || c.semantic === 'category-enum',
    );
    if (type === undefined) return [];
    // The comp's rota: each person by name and role, each shift with its hours (the end of its range).
    // Its end: the other half of the range, else a time column named for an end (`ends_at` beside `starts_at`).
    const end =
      (date.pair?.role === 'start' ? view.columns.find((c) => c.name === date.pair?.partner) : undefined) ??
      view.columns.find((c) => c.name !== date.name && DATE_TYPES.has(c.logicalType) && c.logicalType === date.logicalType && /(^|_)(ends?|finish(es)?|until|to)(_at|_on|_time)?$/i.test(c.name)) ??
      null;
    const namePaths = namePathsOf(ctx, person);
    const target = targetViewOf(ctx, person);
    const role = target?.columns.find((c) => !c.secret && TEXTISH_TYPES.has(c.logicalType) && /(^|_)(job_?title|title|role|position|job)$/i.test(c.name)) ?? null;
    const lookups = [
      ...namePaths.map((path, index) => `${SCHEDULE_PERSON_ALIAS}_${String(index)}:${path}`),
      ...(role === null ? [] : [`${SCHEDULE_ROLE_ALIAS}:${person.name}.${role.name}`]),
    ];
    return [
      {
        widget: 'schedule-matrix',
        score: score(
          0.75,
          byRowCount(view),
          byName(SHIFT_TYPE_RE.test(normalize(type.name)) || view.shape === 'events'),
        ),
        shape: 'record-list',
        family: 'calendar',
        rule: 'calendar.person-date-shift',
        reason: `person FK "${person.name}" × date "${date.name}" × type "${type.name}" — shift matrix`,
        binding: descriptor(view, ctx, 'record-list', {
          select: [...new Set([person.name, date.name, type.name, ...(end === null ? [] : [end.name]), ...listSelect(view)])],
          ...(lookups.length === 0 ? {} : { lookups }),
          orderBy: [{ column: date.name, dir: 'asc' }],
          limit: 500,
        }),
        config: {
          title: tableTitle(view.table),
          personColumn: person.name,
          dateColumn: date.name,
          typeColumn: type.name,
          ...(end === null ? {} : { endColumn: end.name }),
          ...(namePaths.length === 0 ? {} : { personName: namePaths }),
          ...(role === null ? {} : { personRole: `${person.name}.${role.name}` }),
        },
      },
    ];
  },
};

/** Annex — "numeric hours + FK person + FK project → `capacity-board`". */
const calendarCapacityBoard: CandidateRule = {
  id: 'calendar.hours-per-project',
  family: 'calendar',
  match(view, ctx) {
    const person = personFk(view);
    const project = projectFk(view);
    const hours = view.columns.find(
      (c) => NUMERIC_TYPES.has(c.logicalType) && !c.isPrimaryKey && HOURS_RE.test(normalize(c.name)),
    );
    if (person === null || project === null || hours === undefined) return [];
    return [
      {
        widget: 'capacity-board',
        score: score(0.75, byRowCount(view)),
        shape: 'record-list',
        family: 'calendar',
        rule: 'calendar.hours-per-project',
        reason: `hours "${hours.name}" × person "${person.name}" × project "${project.name}" — capacity board`,
        binding: descriptor(view, ctx, 'record-list', {
          select: listSelect(view),
          limit: 500,
        }),
        config: {
          title: tableTitle(view.table),
          personColumn: person.name,
          projectColumn: project.name,
          hoursColumn: hours.name,
        },
      },
    ];
  },
};

/**
 * Annex — "status-like enum (≤6 values, names matching `todo|progress|…` or
 * LLM-classified as workflow states) → kanban candidate alongside the
 * `data-grid`; **second orthogonal enum or team FK → swimlanes**; numeric
 * `pct/progress` column → card progress bar".
 *
 * One rule, two widget ids: the lane dimension *is* the discriminator between
 * `kanban-board` and `kanban-swimlane-grid` (annex lists them as one
 * composition, "`kanban-board`/`kanban-swimlane-grid` … optional lane
 * dimension"). Emitting both and letting them fight over `page-board`'s slot on
 * score would make the winner an artefact of modifier arithmetic; picking here
 * makes it an artefact of the schema, which is the point.
 */
const boardsKanban: CandidateRule = {
  id: 'boards.workflow-enum',
  family: 'boards',
  match(view, ctx) {
    // Somebody named the board's columns: the guess is not made beside it.
    if (ctx.board !== undefined) return [];
    // A roadmap's columns are its quarters (`boards.roadmap`), not its statuses.
    if (roadmapOf(view) !== null) return [];
    const status = firstWithSemantic(view, 'status-workflow');
    if (status === null || status.enumValues.length === 0 || status.enumValues.length > 6) return [];
    const boardish = status.enumValues.filter((v) => BOARD_STATE_RE.test(v.trim())).length;
    if (boardish === 0) return [];

    // A priority is drawn on the card (the comp's pill), so it is no lane of its own.
    const priority = view.columns.find((c) => c.name !== status.name && c.enumValues.length > 0 && !c.secret && PRIORITY_RE.test(c.name)) ?? null;
    const lane = boardLaneOf(view, ctx, status, priority);
    const progress = firstWithSemantic(view, 'percent');
    const card = boardCardOf(view, ctx, { status, lane, priority });
    const stats = boardStatsOf(view, ctx, status, card.facts);
    return [
      {
        widget: lane === null ? 'kanban-board' : 'kanban-swimlane-grid',
        score: score(
          0.85,
          byRowCount(view),
          byCardinality(status.enumValues.length, 6, 6),
          byName(boardish === status.enumValues.length),
        ),
        shape: 'record-list',
        family: 'boards',
        rule: 'boards.workflow-enum',
        reason:
          lane === null
            ? `workflow enum "${status.name}" with ${status.enumValues.length} states — kanban columns`
            : `workflow enum "${status.name}" × lane dimension "${lane.name}" — swimlane grid`,
        binding: descriptor(view, ctx, 'record-list', {
          // The card's own facts are read with the rows: what it shows is what was asked for.
          select: [...new Set([...listSelect(view), ...card.read])],
          ...(card.lookups.length === 0 ? {} : { lookups: card.lookups }),
          // The cards drawn stop at the limit: the newest are the ones still being worked.
          ...newestFirst(view),
          limit: 200,
        }),
        config: {
          title: tableTitle(view.table),
          statusColumn: status.name,
          columns: [...status.enumValues],
          ...(lane === null ? {} : { laneColumn: lane.name }),
          ...(view.displayColumn === null ? {} : { titleColumn: view.displayColumn }),
          ...(progress === null ? {} : { progressColumn: progress.name }),
          ...(Object.keys(card.facts).length === 0 ? {} : { card: card.facts }),
          ...(stats.stats.length === 0 ? {} : { stats: stats.stats, statBindings: stats.bindings }),
          // "+" on a column, and "New …" above the board: only where a card of a title and a status can be saved.
          ...(quickAddable(view, status.name) ? { allowAdd: true } : {}),
        },
      },
    ];
  },
};

/** A table of the bets a team plans by quarter: initiatives, epics, goals. */
const ROADMAP_TABLE_RE = /(^|_)(initiatives?|epics?|features?|goals?|okrs?|objectives?|themes?|roadmaps?|bets?)(_|$)/i;
/** The day an initiative is planned for. */
const ROADMAP_DATE_RE = /(^|_)(target|due|launch|release|ship|planned|deliver(y|ed)?|quarter|eta)(_|$)/i;

/**
 * A table that reads as a roadmap (the Kanban Roadmap comp): named for
 * initiatives, epics or goals, with the day each is planned for (a day, not
 * an instant). Its cards go in the quarter that day falls in.
 */
export function roadmapOf(view: CandidateView): { date: ViewColumn } | null {
  if (!ROADMAP_TABLE_RE.test(normalize(view.table.name))) return null;
  const days = view.columns.filter((c) => !c.secret && c.logicalType === 'date' && c.semantic !== 'created-at' && c.semantic !== 'updated-at');
  const date =
    days.find((c) => ROADMAP_DATE_RE.test(c.name)) ??
    days.find((c) => c.semantic === 'date-range' && c.pair?.role === 'end') ??
    days.find((c) => c.semantic === 'date-range' && c.pair?.role === 'start') ??
    null;
  return date === null ? null : { date };
}

/**
 * The Kanban Roadmap comp: a column a quarter, each card an initiative with
 * its theme (a choice column, in its tones), its owner and how far along it
 * is. A drop into another quarter moves the planned day to that quarter's
 * first day.
 */
const boardsRoadmap: CandidateRule = {
  id: 'boards.roadmap',
  family: 'boards',
  match(view, ctx) {
    if (ctx.board !== undefined) return [];
    const plan = roadmapOf(view);
    if (plan === null) return [];
    const status = firstWithSemantic(view, 'status-workflow');
    const theme = view.columns.find((c) => c.semantic === 'category-enum' && !c.secret && c.name !== status?.name && !PRIORITY_RE.test(c.name)) ?? null;
    const progress = firstWithSemantic(view, 'percent');
    const links = view.columns.filter((c) => c.references !== null && c.references.tableId !== view.table.id && !c.secret);
    const toStaff = (c: ViewColumn) => c.references !== null && STAFF_TABLE_RE.test(normalize(bareName(c.references.tableId)));
    const owner = links.find((c) => toStaff(c) && OWNER_COLUMN_RE.test(c.name)) ?? links.find((c) => toStaff(c)) ?? null;
    const ownerPaths = owner === null ? [] : namePathsOf(ctx, owner);
    const facts: BoardCardFacts = {
      ...(theme === null ? {} : { tag: theme.name }),
      ...(ownerPaths.length === 0 ? {} : { owner: ownerPaths }),
    };
    const read = [
      plan.date.name,
      ...(status === null ? [] : [status.name]),
      ...(theme === null ? [] : [theme.name]),
      ...(progress === null ? [] : [progress.name]),
      ...(owner === null || ownerPaths.length === 0 ? [] : [owner.name]),
    ];
    const lookups = ownerPaths.map((path, index) => `${BOARD_CARD_OWNER_ALIAS}_${String(index)}:${path}`);
    return [
      {
        widget: 'kanban-board',
        score: score(0.9, byRowCount(view)),
        shape: 'record-list',
        family: 'boards',
        rule: 'boards.roadmap',
        reason: `initiatives "${view.table.name}" planned by "${plan.date.name}" — a roadmap by quarter`,
        binding: descriptor(view, ctx, 'record-list', {
          select: [...new Set([...listSelect(view), ...read])],
          ...(lookups.length === 0 ? {} : { lookups }),
          // The latest plans: a roadmap looks ahead.
          orderBy: [{ column: plan.date.name, dir: 'desc' }],
          limit: 200,
        }),
        config: {
          title: tableTitle(view.table),
          bucketBy: 'quarter',
          dateColumn: plan.date.name,
          statusColumn: status?.name ?? plan.date.name,
          ...(view.displayColumn === null ? {} : { titleColumn: view.displayColumn }),
          ...(progress === null ? {} : { progressColumn: progress.name }),
          ...(Object.keys(facts).length === 0 ? {} : { card: facts }),
        },
      },
    ];
  },
};

/** The most columns an enum board asks the server to count: past this a board is not a board. */
const NAMED_BOARD_ENUM_MAX = 50;

/** The most people a board's person filter offers: the ones with the most cards. */
export const BOARD_PEOPLE_MAX = 30;

/**
 * A board whose columns somebody named (`ctx.board`): the rows of a table its
 * cards link to, or the values of an enum of its own.
 *
 * Always the plain `kanban-board`: a named board says what its columns are and
 * nothing about lanes, so no lane is guessed for it.
 *
 * What each column's header counts is the server's to say, never the number
 * of cards fetched (the list stops at its limit). A board over a table reads
 * its columns — with a count and each total — from that table, where the host
 * asks (`columnsFrom`); a board over an enum carries a second query here, one
 * group per value (`columnsBinding`).
 */
const boardsNamed: CandidateRule = {
  id: 'boards.named-columns',
  family: 'boards',
  match(view, ctx) {
    const board = ctx.board;
    if (board === undefined) return [];
    const status = namedBoardColumn(view, board);
    if (status === null) return [];
    const from = board.columnsFrom;
    const title = board.title ?? view.displayColumn;
    const totals = (board.totals ?? []).filter((total) => view.columns.some((c) => c.name === total.column));
    /*
     * What a card shows. Each piece is kept only where the table can answer
     * it (the install says which could not, `boardColumnsProblem`): a link
     * column, a staff column, a number, a date. The rows are asked for them
     * here, so the card draws what the SERVER read as this reader: a name
     * looked up through a link is empty out of their reach, a person is
     * named by the people list's rule, and the days are the server's count.
     */
    const has = (name: string | undefined): name is string => name !== undefined && view.columns.some((c) => c.name === name);
    const asked = board.card ?? {};
    const linkColumn = asked.link?.split('.')[0];
    const card: BoardCardFacts = {
      ...(asked.link !== undefined && has(linkColumn) ? { link: asked.link } : {}),
      ...(has(asked.person) ? { person: asked.person } : {}),
      ...(has(asked.amount) ? { amount: asked.amount } : {}),
      ...(asked.secondAmount !== undefined && has(asked.secondAmount.column) ? { secondAmount: { ...asked.secondAmount, ...(asked.secondAmount.labels === undefined ? {} : { labels: { ...asked.secondAmount.labels } }) } } : {}),
      ...(asked.daysSince !== undefined && has(asked.daysSince.column) ? { daysSince: { ...asked.daysSince, ...(asked.daysSince.labels === undefined ? {} : { labels: { ...asked.daysSince.labels } }) } } : {}),
      ...(has(asked.date) ? { date: asked.date } : {}),
    };
    const shown = [card.link === undefined ? undefined : linkColumn, card.person, card.amount, card.secondAmount?.column, card.daysSince?.column, card.date].filter((name): name is string => name !== undefined);
    const read = [...new Set([status.name, ...(title === null ? [] : [title]), ...totals.map((total) => total.column), ...shown])];
    const select = listSelect(view);
    // The cards on the board. A test of a column the table lacks is no board at all: left out, it would draw every row.
    const only = board.only ?? [];
    if (only.some((test) => test.in.length === 0 || !view.columns.some((c) => c.name === test.column))) return [];
    // One condition a test, on the cards listed and on an enum board's counts alike; the host says the same of a table board's (`config.only`).
    const filters = only.length === 0 ? {} : { filters: only.map((test) => ({ column: test.column, op: 'in' as const, value: [...test.in] })) };
    /*
     * The toolbar. Its total is the SERVER's, one figure a query over every
     * card the reader reaches (their row limits, `only`): never a sum of the
     * cards listed, which stop at the list's limit. Its person filter offers
     * the people who hold cards on the board, each counted, named by the
     * server as a chart's group of a staff column is. A host that narrows the
     * board to one person adds that test to the cards, the columns' figures
     * and the total alike, and never to the people offered.
     */
    const wanted = board.toolbar;
    const person = wanted?.person !== undefined && has(wanted.person) ? wanted.person : undefined;
    const toolbar = wanted === undefined || (wanted.total !== true && person === undefined) ? undefined : { ...(wanted.total === true ? { total: true } : {}), ...(person === undefined ? {} : { person }) };
    const toolbarBindings =
      toolbar?.total !== true
        ? undefined
        : [
            descriptor(view, ctx, 'single-metric', { aggregations: [{ fn: 'count', alias: 'cards' }], ...filters }),
            ...totals.map((total) => descriptor(view, ctx, 'single-metric', { aggregations: [{ fn: total.fn, column: total.column, alias: 'total' }], ...filters })),
          ];
    const personBinding =
      person === undefined
        ? undefined
        : descriptor(view, ctx, 'categorical', {
            aggregations: [{ fn: 'count', alias: 'cards' }],
            groupBy: [person],
            // Somebody, never "nobody": a card with no person is among everyone's, and is no choice of its own.
            filters: [...(filters.filters ?? []), { column: person, op: 'not_null' as const }],
            limit: BOARD_PEOPLE_MAX,
          });
    return [
      {
        widget: 'kanban-board',
        score: score(0.95, byRowCount(view)),
        shape: 'record-list',
        family: 'boards',
        rule: 'boards.named-columns',
        reason:
          from === undefined
            ? `enum "${status.name}" named as the board's columns`
            : `link "${status.name}" — one column for each row of ${from.table}`,
        binding: descriptor(view, ctx, 'record-list', {
          select: [...read.filter((name) => !select.includes(name)), ...select],
          ...filters,
          ...(card.link === undefined ? {} : { lookups: [`${BOARD_CARD_LINK_ALIAS}:${card.link}`] }),
          ...(card.person === undefined ? {} : { people: [card.person] }),
          // The longest-waiting first: the cards drawn stop at the list's limit, and those are the ones to see.
          ...(card.daysSince === undefined ? {} : { daysSince: [`${BOARD_CARD_DAYS_ALIAS}:${card.daysSince.column}`], orderBy: [{ column: card.daysSince.column, dir: 'asc' as const }] }),
          limit: 200,
        }),
        config: {
          title: tableTitle(view.table),
          statusColumn: status.name,
          ...(only.length === 0 ? {} : { only: only.map((test) => ({ column: test.column, in: [...test.in] })) }),
          ...(from === undefined
            ? {
                columns: [...status.enumValues],
                ...(status.enumValues.length > NAMED_BOARD_ENUM_MAX
                  ? {}
                  : {
                      columnsBinding: descriptor(view, ctx, 'categorical', {
                        aggregations: [
                          { fn: 'count', alias: 'cards' },
                          ...totals.map((total, index) => ({ fn: total.fn, column: total.column, alias: `total${String(index)}` })),
                        ],
                        groupBy: [status.name],
                        /*
                         * The enum's own values and no other group. The groups come back biggest first and
                         * stop at `limit`, one for each value: rows with NO value (or one the enum has since
                         * lost) made one group more, and the smallest real one was cut — its column then
                         * read 0 over the cards drawn in it. `in` leaves a row with no value out as well.
                         */
                        filters: [...(filters.filters ?? []), { column: status.name, op: 'in' as const, value: [...status.enumValues] }],
                        limit: Math.max(status.enumValues.length, 1),
                      }),
                    }),
              }
            : {
                columnsFrom: {
                  table: from.table,
                  // The column of that table the link holds: what a card's value is matched with.
                  key: (status.references as { column: string }).column,
                  label: from.label,
                  ...(from.order === undefined ? {} : { order: from.order }),
                  ...(from.badge === undefined ? {} : { badge: { column: from.badge.column, ...(from.badge.as === undefined ? {} : { as: from.badge.as }) } }),
                },
              }),
          ...(Object.keys(card).length === 0 ? {} : { card }),
          ...(toolbar === undefined ? {} : { toolbar }),
          ...(toolbarBindings === undefined ? {} : { toolbarBindings }),
          ...(personBinding === undefined ? {} : { personBinding }),
          ...(board.note === undefined ? {} : { note: { text: board.note.text, ...(board.note.texts === undefined ? {} : { texts: { ...board.note.texts } }), ...(board.note.href === undefined ? {} : { href: board.note.href }) } }),
          ...(title === null ? {} : { titleColumn: title }),
          ...(totals.length === 0 ? {} : { totals: totals.map((total) => ({ column: total.column, fn: total.fn })) }),
        },
      },
    ];
  },
};

/** A column a map may name its pins by or size them with: one a reader may be shown, and none of `taken` (the position itself). */
const nameable =
  (taken: ReadonlySet<string>) =>
  (c: ViewColumn): boolean =>
    !c.secret && !taken.has(c.name);

/** Annex — "paired `lat`/`lng` … numeric columns → `map-bubble`". */
const geoMapBubble: CandidateRule = {
  id: 'geo.lat-lng-pair',
  family: 'geo',
  match(view, ctx) {
    const lat = view.columns.find((c) => c.semantic === 'geo-point' && c.pair?.role === 'lat');
    const lng = view.columns.find((c) => c.semantic === 'geo-point' && c.pair?.role === 'lng');
    if (lat === undefined || lng === undefined) return [];
    // `geo-points` reads its columns BY POSITION: `[name, lat, lng, ...metrics]`
    // (the server's `geoColumnRoles`). This bound the list's columns instead —
    // display column, status, money… — so the pair was never the second and
    // third, every row was read as a region with a code, and the map drew
    // nothing: the coordinates were not even asked for.
    const usable = nameable(new Set([lat.name, lng.name]));
    const display = view.columns.find((c) => c.name === view.displayColumn && usable(c));
    const name = (display ?? view.columns.find((c) => c.isPrimaryKey && usable(c)) ?? view.columns.find(usable))?.name;
    if (name === undefined) return [];
    // What sizes the pins: the table's own figures, a few of them.
    const metrics = withSemantic(view, 'money', 'score', 'percent', 'duration')
      .filter((c) => usable(c) && c.name !== name)
      .slice(0, 3)
      .map((c) => c.name);
    return [
      {
        widget: 'map-bubble',
        score: score(0.9, byRowCount(view)),
        shape: 'geo-points',
        family: 'geo',
        rule: 'geo.lat-lng-pair',
        reason: `lat/lng pair "${lat.name}"/"${lng.name}" — bubble map`,
        binding: descriptor(view, ctx, 'geo-points', {
          select: [name, lat.name, lng.name, ...metrics],
          limit: 1000,
        }),
        config: { title: tableTitle(view.table), nameField: name, latColumn: lat.name, lngColumn: lng.name, ...(metrics.length === 0 ? {} : { metrics }) },
      },
    ];
  },
};

/**
 * The pair's sibling: ONE column whose rule says it is a place (`column.place`,
 * `{ lat, lng, by }`). The rule says so, never the column's type or name. The
 * binding names that one column where the pair would be —
 * `[name, place, ...metrics]` — and each point then carries how its position
 * is known (`by`), which the map draws: a pin known by its town is hollow.
 */
const geoPlaceColumn: CandidateRule = {
  id: 'geo.place-column',
  family: 'geo',
  match(view, ctx) {
    const place = view.columns.find((c) => c.place === true && !c.secret);
    if (place === undefined) return [];
    // What a pin is called: a column a reader may be shown, and never the place itself (the pair rule's test). The
    // table's display column first; failing that its key, or the first column that is — an opaque uuid only when
    // there is nothing else to call a pin by.
    const usable = nameable(new Set([place.name]));
    const display = view.columns.find((c) => c.name === view.displayColumn && usable(c));
    const others = [...view.columns.filter((c) => c.isPrimaryKey && usable(c)), ...view.columns.filter((c) => !c.isPrimaryKey && usable(c))];
    const name = (display ?? others.find((c) => c.logicalType !== 'uuid') ?? others[0])?.name;
    if (name === undefined) return [];
    // What sizes the pins: the table's own figures, a few of them.
    const metrics = withSemantic(view, 'money', 'score', 'percent', 'duration')
      .filter((c) => usable(c) && c.name !== name)
      .slice(0, 3)
      .map((c) => c.name);
    return [
      {
        widget: 'map-bubble',
        // Above the pair: a rule somebody wrote beats two column names that look like coordinates.
        score: score(0.92, byRowCount(view)),
        shape: 'geo-points',
        family: 'geo',
        rule: 'geo.place-column',
        reason: `place column "${place.name}" — map`,
        binding: descriptor(view, ctx, 'geo-points', { select: [name, place.name, ...metrics], limit: 1000 }),
        config: { title: tableTitle(view.table), nameField: name, placeColumn: place.name, ...(metrics.length === 0 ? {} : { metrics }) },
      },
    ];
  },
};

/** Annex — "column typed storage-URL or named file|attachment|… →
 * `attachment-list`". */
const mediaAttachmentList: CandidateRule = {
  id: 'media.file-ref',
  family: 'media',
  match(view, ctx) {
    const file = firstWithSemantic(view, 'file-ref');
    if (file === null) return [];
    return [
      {
        widget: 'attachment-list',
        score: score(0.7, byRowCount(view)),
        shape: 'record-list',
        family: 'media',
        rule: 'media.file-ref',
        reason: `file reference "${file.name}" — attachment list`,
        binding: descriptor(view, ctx, 'record-list', {
          select: listSelect(view),
          limit: 50,
        }),
        config: { title: `${tableTitle(view.table)} Attachments`, fileColumn: file.name },
      },
    ];
  },
};

/** Annex — "`image-board`/`card-gallery` thumbnails when multiple images". */
const mediaImageBoard: CandidateRule = {
  id: 'media.image-url',
  family: 'media',
  match(view, ctx) {
    const images = withSemantic(view, 'image-url');
    if (images.length === 0) return [];
    const image = images[0] as ViewColumn;
    return [
      {
        widget: 'image-board',
        score: score(0.5, byRowCount(view), byName(images.length > 1)),
        shape: 'record-list',
        family: 'media',
        rule: 'media.image-url',
        reason: `image column "${image.name}" — thumbnail board`,
        binding: descriptor(view, ctx, 'record-list', {
          select: listSelect(view),
          limit: 60,
        }),
        config: { title: `${tableTitle(view.table)} Media`, imageColumn: image.name },
      },
    ];
  },
};

/** Annex — "table with name+size+parent self-FK → `file-browser`". */
const mediaFileBrowser: CandidateRule = {
  id: 'media.file-shaped-table',
  family: 'media',
  match(view, ctx) {
    if (!isFileShaped(view)) return [];
    return [
      {
        widget: 'file-browser',
        score: score(0.9, byRowCount(view)),
        shape: 'record-list',
        family: 'media',
        rule: 'media.file-shaped-table',
        reason: `file-shaped table (name + size + file reference) — file browser`,
        binding: descriptor(view, ctx, 'record-list', {
          select: listSelect(view),
          limit: 200,
        }),
        config: {
          title: tableTitle(view.table),
          ...(view.displayColumn === null ? {} : { nameColumn: view.displayColumn }),
          ...(view.hierarchyColumn === null ? {} : { parentColumn: view.hierarchyColumn }),
        },
      },
    ];
  },
};

/** Annex — "URL columns → `link-list`". */
const mediaLinkList: CandidateRule = {
  id: 'media.url-column',
  family: 'media',
  match(view, ctx) {
    const url = firstWithSemantic(view, 'url');
    if (url === null) return [];
    return [
      {
        widget: 'link-list',
        score: score(0.4, byRowCount(view)),
        shape: 'record-list',
        family: 'media',
        rule: 'media.url-column',
        reason: `URL column "${url.name}" — link list`,
        binding: descriptor(view, ctx, 'record-list', {
          select: listSelect(view),
          limit: 50,
        }),
        config: { title: `${tableTitle(view.table)} Links`, urlColumn: url.name },
      },
    ];
  },
};

/**
 * Annex — "table pair shaped like conversations(id, participants) +
 * messages(conversation_fk, sender_fk, body, created_at) →
 * `conversation-inbox`
 * + `chat-thread` page". Emitted on the **conversation** side (the page's
 * subject); the thread binds to the messages child.
 */
const communicationPair: CandidateRule = {
  id: 'communication.conversation-message-pair',
  family: 'communication',
  match(view, ctx) {
    const messages = messagesChildOf(view, ctx);
    if (messages === null) return [];
    const axis = timeAxis(messages);
    const rowScore = byRowCount(view);
    return [
      {
        widget: 'conversation-inbox',
        score: score(0.9, rowScore),
        shape: 'record-list',
        family: 'communication',
        rule: 'communication.conversation-message-pair',
        reason: `conversation table paired with messages "${messages.table.id}" — inbox rail`,
        binding: descriptor(view, ctx, 'record-list', {
          select: listSelect(view),
          limit: 100,
        }),
        config: { title: tableTitle(view.table) },
      },
      {
        widget: 'chat-thread',
        score: score(0.85, rowScore),
        shape: 'record-list',
        family: 'communication',
        rule: 'communication.conversation-message-pair',
        reason: `messages "${messages.table.id}" of ${view.table.id} — chat thread pane`,
        binding: siblingDescriptor(messages, ctx, 'record-list', {
          select: listSelect(messages),
          ...(axis === null ? {} : { orderBy: [{ column: axis.name, dir: 'asc' as const }] }),
          limit: 200,
        }),
        config: { title: 'Thread' },
      },
    ];
  },
};

/** Annex — "self-FK on a people table (`manager_id`) → `org-chart`". */
const domainOrgChart: CandidateRule = {
  id: 'domain.people-self-fk',
  family: 'domain',
  match(view, ctx) {
    if (view.hierarchyColumn === null) return [];
    if (view.shape !== 'people' && view.role !== 'people') return [];
    return [
      {
        widget: 'org-chart',
        score: score(0.9, byRowCount(view)),
        shape: 'hierarchy/tree',
        family: 'domain',
        rule: 'domain.people-self-fk',
        reason: `people table with self-FK "${view.hierarchyColumn}" — org chart`,
        binding: descriptor(view, ctx, 'hierarchy/tree', {
          select: listSelect(view),
          limit: 500,
        }),
        config: {
          title: tableTitle(view.table),
          parentColumn: view.hierarchyColumn,
          ...(view.displayColumn === null ? {} : { labelColumn: view.displayColumn }),
        },
      },
    ];
  },
};

/**
 * Annex — "start+end dates + phase FK → `gantt-chart`": the Gantt Chart comp.
 * Bars grouped by the link the plan is cut into (its name read through a
 * lookup), each with its owner's avatar and its progress; the newest plans,
 * not the oldest.
 */
const domainGanttChart: CandidateRule = {
  id: 'domain.start-end-phase',
  family: 'domain',
  match(view, ctx) {
    const plan = ganttPlanOf(view);
    if (plan === null) return [];
    const { start, end, progress, group } = plan;
    const groupName = group === null ? [] : namePathsOf(ctx, group).slice(0, 1);
    const links = view.columns.filter((c) => c.references !== null && c.references.tableId !== view.table.id && !c.secret);
    const toStaff = (c: ViewColumn) => c.references !== null && STAFF_TABLE_RE.test(normalize(bareName(c.references.tableId)));
    const owner = links.find((c) => toStaff(c) && OWNER_COLUMN_RE.test(c.name)) ?? links.find((c) => toStaff(c)) ?? null;
    const ownerPaths = owner === null ? [] : namePathsOf(ctx, owner).slice(0, 3);
    const lookups = [
      ...groupName.map((path) => `${GANTT_GROUP_ALIAS}:${path}`),
      ...ownerPaths.map((path, index) => `${GANTT_OWNER_ALIAS}_${String(index)}:${path}`),
    ];
    const read = [
      ...(view.displayColumn === null ? [] : [view.displayColumn]),
      start.name,
      end,
      ...(progress === null ? [] : [progress.name]),
      ...(group === null ? [] : [group.name]),
    ];
    return [
      {
        widget: 'gantt-chart',
        score: score(0.85, byRowCount(view), byName(progress !== null && group !== null)),
        shape: 'record-list',
        family: 'domain',
        rule: 'domain.start-end-phase',
        reason: `start/end pair "${start.name}"/"${end}"${group === null ? '' : ` + group link "${group.name}"`} — gantt chart`,
        binding: descriptor(view, ctx, 'record-list', {
          select: [...new Set([...read, ...listSelect(view)])],
          ...(lookups.length === 0 ? {} : { lookups }),
          // The newest plans: an old table's first 200 rows by start are years gone.
          orderBy: [{ column: start.name, dir: 'desc' }],
          limit: 200,
        }),
        config: {
          title: tableTitle(view.table),
          startColumn: start.name,
          endColumn: end,
          ...(view.displayColumn === null ? {} : { labelColumn: view.displayColumn }),
          ...(progress === null ? {} : { progressColumn: progress.name }),
          ...(group === null ? {} : { groupColumn: group.name }),
          ...(groupName.length === 0 ? {} : { phaseLabelField: GANTT_GROUP_ALIAS }),
          ...(ownerPaths.length === 0 ? {} : { ownerFields: ownerPaths.map((_, index) => `${GANTT_OWNER_ALIAS}_${String(index)}`) }),
        },
      },
    ];
  },
};

/* ------------------------------------------------- cross-table predicates */

/** Annex `page-files` shape: a display name + a size numeric or a file ref. */
export function isFileShaped(view: CandidateView): boolean {
  if (view.displayColumn === null) return false;
  const hasSize = view.columns.some(
    (c) => NUMERIC_TYPES.has(c.logicalType) && !c.isPrimaryKey && SIZE_RE.test(normalize(c.name)),
  );
  const hasFileRef = view.columns.some((c) => c.semantic === 'file-ref');
  // name + size + parent self-FK (the annex's literal trigger), or the weaker
  // name + explicit file reference — an attachments table with a storage URL and
  // no size column, which is what the "or storage integration" clause covers.
  return (hasSize && view.hierarchyColumn !== null) || hasFileRef;
}

/**
 * The messages child of a conversation container (annex): a `messages`-role
 * table with an FK back to `view`. Returns the child's view, or null.
 */
export function messagesChildOf(
  view: CandidateView,
  ctx: CandidateContext,
): CandidateView | null {
  if (ctx.model === undefined) return null;
  if (view.role === 'messages') return null; // the child never hosts the pair page
  const conversationish =
    CONVERSATION_RE.test(normalize(bareName(view.table.id))) || view.role === 'entity';
  if (!conversationish) return null;
  const children = ctx.model
    .filter((entry) => entry.classified.role === 'messages' && entry.table.id !== view.table.id)
    .filter((entry) =>
      entry.table.columns.some((c) => (c.references ?? null)?.tableId === view.table.id),
    )
    .sort((a, b) => a.table.id.localeCompare(b.table.id));
  const child = children[0];
  return child === undefined ? null : buildCandidateView(child.table, child.classified);
}

/* -------------------------------------------------------------- rule table */

/**
 * Every rule, in family order (`candidateRules`). Order here is only a
 * reading aid — {@link emitCandidates} imposes a total order on the output.
 */
export const candidateRules: readonly CandidateRule[] = [
  // KPI / Stat
  kpiCountTotal,
  kpiMoneySum,
  kpiNewThisPeriod,
  kpiStatusCount,
  kpiScoreGauge,
  kpiStorageUsage,
  // Charts
  chartsHeroTimeseries,
  chartsTimeHeatmap,
  chartsCategoricalDonut,
  chartsScatter,
  chartsDurationBoxplot,
  chartsGeoRegion,
  // Tables & Lists
  tablesDataGrid,
  tablesMasterDetail,
  tablesCardGallery,
  tablesLogTable,
  tablesTree,
  // Feeds
  feedsActivity,
  feedsNotification,
  feedsRealtime,
  feedsTimeline,
  // Calendar
  calendarMonth,
  calendarScheduleMatrix,
  calendarCapacityBoard,
  // Boards
  boardsKanban,
  boardsRoadmap,
  boardsNamed,
  // Geo
  geoMapBubble,
  geoPlaceColumn,
  // Media
  mediaAttachmentList,
  mediaImageBoard,
  mediaFileBrowser,
  mediaLinkList,
  // Communication
  communicationPair,
  // Domain
  domainOrgChart,
  domainGanttChart,
];

/**
 * H2 per-family caps. The listing fixes the dashboard-facing ones — "≤4 KPI
 * candidates per dashboard, exactly 1 hero chart, ≤4 secondary charts" (charts
 * = 1 + 4) — and the remaining families cap at the widest slot any template
 * offers them, so pruning can never starve a template.
 */
export const FAMILY_CAPS: Readonly<Record<WidgetFamily, number>> = {
  kpi: 4,
  charts: 5,
  tables: 4,
  feeds: 2,
  // A calendar page is a month, its day agenda and its legend — beside a rota or a timeline the same table may earn.
  calendar: 5,
  boards: 2,
  geo: 1,
  media: 4,
  communication: 2,
  forms: 0, // page chrome, not candidates — the crud form owns them
  chrome: 0, // app shell, mounted by the template's `chrome` block
  system: 0, // states/pills wired by the host widgets themselves
  domain: 2,
};

/** Total order: score desc → rule id → widget id → emission order. */
function compareCandidates(
  a: { candidate: WidgetCandidate; order: number },
  b: { candidate: WidgetCandidate; order: number },
): number {
  return (
    b.candidate.score - a.candidate.score ||
    a.candidate.rule.localeCompare(b.candidate.rule) ||
    a.candidate.widget.localeCompare(b.candidate.widget) ||
    a.order - b.order
  );
}

/**
 * **H1 + H2** for one table: run every {@link candidateRules} `match`, drop ids
 * the live registry does not know (`ctx.isRegistered`), then sort by the total
 * order above and apply {@link FAMILY_CAPS}.
 *
 * Pure and deterministic — the same `(table, classified, ctx)` always yields the
 * same array, including score values and ordering.
 */
export function emitCandidates(
  table: CandidateTable,
  classified: ClassifiedTableInput,
  ctx: CandidateContext,
): WidgetCandidate[] {
  const view = buildCandidateView(table, classified);
  // System and join tables are never paged — they get no widgets.
  if (view.role === 'system' || view.role === 'join-table') return [];

  const emitted: { candidate: WidgetCandidate; order: number }[] = [];
  for (const rule of candidateRules) {
    for (const candidate of rule.match(view, ctx)) {
      if (ctx.isRegistered !== undefined && !ctx.isRegistered(candidate.widget)) continue;
      if (candidate.score <= 0) continue;
      emitted.push({ candidate, order: emitted.length });
    }
  }

  emitted.sort(compareCandidates);

  const used = new Map<WidgetFamily, number>();
  const out: WidgetCandidate[] = [];
  for (const entry of emitted) {
    const family = entry.candidate.family;
    const taken = used.get(family) ?? 0;
    if (taken >= FAMILY_CAPS[family]) continue;
    used.set(family, taken + 1);
    out.push(entry.candidate);
  }
  return out;
}

/**
 * **H1 for a whole model** — `emitCandidates(schemaModel)`, keyed by table id.
 * `ctx.model` is threaded through automatically so cross-table rules (annex
 * conversation+message pair) see every table.
 */
export function emitModelCandidates(
  model: readonly CandidateTableInput[],
  ctx: CandidateContext,
): Map<string, WidgetCandidate[]> {
  const withModel: CandidateContext = { ...ctx, model };
  const out = new Map<string, WidgetCandidate[]>();
  for (const entry of [...model].sort((a, b) => a.table.id.localeCompare(b.table.id))) {
    out.set(entry.table.id, emitCandidates(entry.table, entry.classified, withModel));
  }
  return out;
}

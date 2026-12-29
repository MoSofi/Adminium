// SPDX-License-Identifier: MIT
/**
 * The automations API client.
 *
 * TYPE-ONLY MIRROR of `apps/server/src/routes/automations/schema.ts`: the
 * dashboard may not import server runtime code (the dep-cruiser rule
 * `dashboard-no-meta-adapters-llm`), so the reply shapes are restated here by
 * hand and the two files change together. The server file carries the same
 * SYNC NOTE; `automations-routes.test.ts` is what notices a drift, because it
 * asserts the wire from the other side.
 */

import { api } from '../app/api.js';
import type { ShownIn } from '../shown-in/model.js';
import type { Graph, RecordEvent, Trigger } from './model/graph.js';
import type { RunStatus } from './model/vocabulary.js';

const BASE = '/api/v1/automations';
const RUNS = '/api/v1/automation-runs';

export interface RuleStats {
  runs30d: number;
  /** succeeded ÷ (succeeded + failed); null with no finished runs. */
  successRate30d: number | null;
  lastRunAt: number | null;
}

export interface RuleView {
  id: string;
  connectionId: string | null;
  name: string;
  description: string | null;
  enabled: boolean;
  trigger: Trigger;
  graph: Graph;
  timeSavedMinutes: number | null;
  nextRunAt: number | null;
  /** Complete enough to switch on. */
  valid: boolean;
  incompleteNodeId: string | null;
  /** What a person should look at that does not stop the rule. Absent from a server before it said so. */
  warnings?: { nodeId: string; code: 'recipient-not-address'; column: string }[];
  stats: RuleStats;
  /**
   * What shipped the rule, for one an app or an add-on brought with it; null
   * (or absent, from an older server) for a rule somebody made here.
   */
  managed?: {
    key: string;
    name: string;
    kind: 'app' | 'add-on';
    templateKey: string;
    edited: boolean;
    /** The part of the app it belongs to. Null, or absent from an older server, for a rule of no part. */
    part?: { id: string; name: string; order: number; on: boolean } | null;
  } | null;
  /** Switched off once by an update: it could never start before, and matched this many records then. Absent from an older server. */
  heldBack?: { matches: number; at: number } | null;
  createdAt: number;
  updatedAt: number;
}

export interface CreateRuleInput {
  name: string;
  connectionId: string | null;
  trigger: Trigger;
  graph: Graph;
  enabled: boolean;
  timeSavedMinutes?: number | null;
  description?: string | null;
}

export interface PatchRuleInput {
  name?: string;
  trigger?: Trigger;
  graph?: Graph;
  enabled?: boolean;
  timeSavedMinutes?: number | null;
  description?: string | null;
}

// --- the source catalogue ---------------------------------------------------

export interface SourceColumn {
  name: string;
  label: string;
  logicalType: string;
  isPk: boolean;
  /** Masked or secret — readable by a rule, never writable by one. */
  pii: boolean;
  emailLike: boolean;
  dateLike: boolean;
  /** Holds a staff member: a step may tell "the person in this column". Absent from a server before it said. */
  staff?: boolean;
}

export interface SourceTable {
  id: string;
  label: string;
  canRead: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  /** Which column the poller could watch, per event; null = cannot. */
  watch: { created: string | null; updated: string | null };
  columns: SourceColumn[];
  /**
   * Where this table's links lead, one hop: what a step may name as
   * `<link>.<column>` (the order's customer's email). Absent from a server
   * before rules could reach a related row.
   */
  links?: SourceLink[];
  /**
   * The tables that list people against this table's rows: what a step may
   * tell as "the people listed". Absent from a server before it said.
   */
  listings?: { table: string; label: string }[];
  /**
   * Tables whose rows point at this one — collection picker.
   *
   * Already filtered by the server to edges a document mapping can store; see
   * `apps/server/src/connections/child-tables.ts` for why that filter is the
   * pipeline's join rule rather than a preference.
   */
  children: SourceChildTable[];
  pageSlug: string | null;
  /** An app declares the table as people: a step's person may be one of its rows. Absent when it does not. */
  people?: true | undefined;
  /** The columns that name a row of a table of people, one hop (a link, or a column that copies one). Absent when none does. */
  personLinks?: { column: string; table: string }[] | undefined;
}

/** One link of a table: the column that holds it, the table it points at, and that table's columns. */
export interface SourceLink {
  column: string;
  table: string;
  label: string;
  columns: SourceColumn[];
}

export interface SourceChildTable {
  table: string;
  column: string;
  /** The engine called it line items — an ordering hint, never a selection. */
  lineItems: boolean;
}

export interface SourceConnection {
  id: string;
  name: string;
  dialect: string;
  timezone: string;
  tables: SourceTable[];
  /** The steps installed add-ons give here. Absent from a server that offers none. */
  steps?: SourceStep[] | undefined;
  /** "Fill in the company": each lead source add-on here, its free registers and the companies tables it fills. Absent from an older server. */
  companyFill?: CompanyFillSource[] | undefined;
}

/** A lead source add-on a rule may fill companies in with: only its free registers, only on its companies tables. */
export interface CompanyFillSource {
  addOn: string;
  addOnName: string;
  registers: string[];
  tables: string[];
}

/** A text in each of the product's languages, as an add-on's manifest carries it. */
export type EveryLanguage = Readonly<Record<string, string>>;

export interface SourceStepInput {
  key: string;
  label: EveryLanguage;
  kind: 'text' | 'email' | 'number' | 'choice' | 'record' | 'person';
  required: boolean;
  /** One line under the field, from the add-on. */
  help?: EveryLanguage | undefined;
  /** For `choice`: what may be chosen; with a `help` line on each, the choice is drawn as cards. */
  options?: { value: string; label: EveryLanguage; help?: EveryLanguage | undefined }[] | undefined;
  /** For `record`: the table a row is picked from, and its key column. */
  table?: string | null | undefined;
  tableKey?: string | null | undefined;
  /** For `record`: the column its rows are shown by. */
  tableLabel?: string | null | undefined;
  /** For `record`: the unique column a rule names the row by, in place of its key (a survey's slug). */
  by?: string | undefined;
  /** For `record`: what a row must hold to be listed (only live surveys). */
  where?: { column: string; eq: string | number | boolean }[] | undefined;
}

/** A step an installed add-on gives to a rule on one database. */
export interface SourceStep {
  addOn: string;
  addOnName: string;
  key: string;
  name: EveryLanguage;
  does: EveryLanguage;
  table: string | null;
  /** Whether the person may create rows in the step's table: only then can a rule of theirs use it. */
  canCreate: boolean;
  inputs: SourceStepInput[];
}

export interface SourceTemplate {
  key: string;
  name: string;
  /** Every `{{name}}` the template reads, in reading order. */
  placeholders: string[];
  /** Those of them nothing has to fill: the template says itself what to write when they are missing. */
  backed?: string[] | undefined;
  /** An app shipped it, and that app's own sender is what fills it. */
  ownedByApp: boolean;
  /** Where it is listed (every language of a key alike). Absent from an older server: every workspace. */
  shownIn?: ShownIn | undefined;
}

export interface Sources {
  connections: SourceConnection[];
  templates: SourceTemplate[];
  /** Template keys that exist and are switched off in every language: not in `templates`. */
  templatesOff?: number;
  /**
   * Live keys not listed in the tab's workspace: never offered, but a step
   * that already names one still sends it, and reads it from here.
   */
  hiddenTemplates?: SourceTemplate[] | undefined;
  roles: { id: string; name: string }[];
  /** What a Send text step may name, with its US English words for the counter. Absent from a server before texts. */
  textTemplates?: { key: string; name: string; body: string }[] | undefined;
  /** Whether a text provider is connected. Absent: not known. */
  textsConnected?: boolean | undefined;
}

/**
 * Whether the poller could follow THIS event on this table.
 *
 * The column differs per event — a table can carry `updated_at` and no
 * creation stamp — and a delete has no watcher at all, so the answer is not
 * `watch.created` for all three. Lives here, beside the `watch` shape it
 * reads, because both places that pick a table (the New-rule modal and the
 * trigger inspector) have to give the same answer.
 */
export function watchesFor(event: RecordEvent, table: SourceTable | undefined | null): boolean {
  if (event === 'created') return (table?.watch.created ?? null) !== null;
  if (event === 'updated') return (table?.watch.updated ?? null) !== null;
  return false;
}

/**
 * The connection a rule reads and writes: its OWN, never "the first one that
 * happens to have a table with this id".
 *
 * A schedule's `connectionId` may be null (a bare tick has no record); the
 * pickers that can set it fall back to the first connection, so this does
 * too, and the two agree about which tables a scan could reach.
 */
export function connectionForTrigger(
  sources: Sources | null,
  trigger: Trigger | null,
): SourceConnection | null {
  if (sources === null || trigger === null) return null;
  return (
    sources.connections.find((row) => row.id === trigger.connectionId) ??
    sources.connections[0] ??
    null
  );
}

/**
 * The table a rule is about — the record trigger's, or a schedule's for-each
 * scan target — resolved INSIDE that rule's connection.
 *
 * Two connections can hold the same `schema.table`, and a flat search across
 * all of them returns whichever came first: the inspector would then show one
 * connection's columns for the other connection's rows.
 */
export function tableForTrigger(sources: Sources | null, trigger: Trigger | null): SourceTable | null {
  if (trigger === null) return null;
  // A figure is a number, not a record: its rule has no table to act on.
  const id = trigger.kind === 'record' ? trigger.table : trigger.kind === 'schedule' ? (trigger.forEach?.table ?? null) : null;
  if (id === null || id === '') return null;
  return connectionForTrigger(sources, trigger)?.tables.find((row) => row.id === id) ?? null;
}

// --- stats ------------------------------------------------------------------

export interface RulesStats {
  activeRules: number;
  rulesCreated7d: number;
  runsToday: number;
  runsYesterday: number;
  successToday: number | null;
  successYesterday: number | null;
  timeSavedMinutes30d: number;
  timeSavedMinutesPrev30d: number;
}

// --- runs -------------------------------------------------------------------

export interface RunRow {
  id: string;
  automationId: string;
  ruleName: string;
  status: RunStatus;
  origin: string;
  trigger: string;
  startedAt: number;
  finishedAt: number | null;
  durationMs: number | null;
  wakeAt: number | null;
}

export interface TraceStep {
  nodeId: string;
  name: string;
  kind: 'trigger' | 'action' | 'condition' | 'branch' | 'wait' | 'stop';
  status: 'ok' | 'fail' | 'run' | 'skip' | 'wait';
  startedAt: number;
  durationMs: number | null;
  log: string | null;
}

export interface Trace {
  version: 1;
  steps: TraceStep[];
  resume: number[] | null;
}

export interface RunView extends RunRow {
  trace: Trace | null;
  triggerEvent: {
    event: string;
    origin: string;
    hops: number;
    record: { connectionId: string; table: string; pk: Record<string, unknown>; label: string } | null;
    snapshot: Record<string, unknown> | null;
    occurredAt: number;
  };
  error: string | null;
}

export interface RunsPage {
  runs: RunRow[];
  cursor: { next: string | null };
  counts: { all: number; success: number; failed: number; running: number };
}

export interface RunsStats {
  runsToday: number;
  successRateToday: number | null;
  failedToday: number;
  avgDurationMsToday: number | null;
}

export type RunFilter = 'success' | 'failed' | 'running';

export interface RunsQuery {
  status?: RunFilter | undefined;
  automationId?: string | undefined;
  /** One workspace's runs: the runs of rules on its databases. */
  workspaceId?: string | undefined;
  cursor?: string | undefined;
}

/** The viewer's own zone — "today" is theirs, not the server's. */
function tz(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
}

function query(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, value);
  }
  const encoded = search.toString();
  return encoded === '' ? '' : `?${encoded}`;
}

export const automationsApi = {
  /** `workspaceId` narrows to one workspace's databases; never sent with `connectionId`. */
  list: (connectionId?: string, workspaceId?: string) =>
    api.get<{ rules: RuleView[] }>(`${BASE}${query({ connectionId, workspaceId })}`),
  detail: (id: string) => api.get<RuleView>(`${BASE}/${id}`),
  create: (input: CreateRuleInput) => api.post<RuleView>(BASE, input),
  patch: (id: string, input: PatchRuleInput) => api.patch<RuleView>(`${BASE}/${id}`, input),
  remove: (id: string) => api.delete<{ deleted: true }>(`${BASE}/${id}`),
  duplicate: (id: string) => api.post<RuleView>(`${BASE}/${id}/duplicate`),
  /** The ON-SCREEN document, not the stored one. */
  test: (id: string, body: { trigger: Trigger; graph: Graph; sampleRecordId?: string }) =>
    api.post<{ trace: Trace; sample: { table: string; pk: Record<string, unknown>; label: string } | null }>(
      `${BASE}/${id}/test`,
      body,
    ),
  /** With `workspaceId`, the templates are cut to those listed there (the rest come back as `hiddenTemplates`). */
  sources: (workspaceId?: string) => api.get<Sources>(`${BASE}/sources${query({ workspaceId })}`),
  stats: () => api.get<RulesStats>(`${BASE}/stats${query({ tz: tz() })}`),

  runs: (params: RunsQuery) => api.get<RunsPage>(`${RUNS}${query({ ...params, tz: tz() })}`),
  run: (id: string) => api.get<{ run: RunView }>(`${RUNS}/${id}`),
  runStats: () => api.get<RunsStats>(`${RUNS}/stats${query({ tz: tz() })}`),
};

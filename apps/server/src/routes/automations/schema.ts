// SPDX-License-Identifier: MIT
/**
 * The wire shapes for `/automations` and
 * `/automation-runs`.
 *
 * The STORED shapes live in `@adminium/meta`'s `json-payloads.ts` and are
 * reused verbatim for the bodies — a rule the API accepts and a rule the
 * store holds are the same document, and re-declaring it here is how the two
 * drift. What is declared here is everything the wire adds: the computed
 * `stats` a card draws, the `valid` flag the toggle reads, the source
 * catalogue every select is built from, and the run views Workflow Logs
 * renders.
 */

import { workspaceIdQuery } from '../../workspaces/list-filter.js';
import { shownInView } from '../../workspaces/shown-in.js';
import { z } from 'zod';
import {
  automationGraphSchema,
  automationTriggerSchema,
  automationRunStatusSchema,
  automationTraceSchema,
  automationTriggerEventSchema,
} from '@adminium/meta';

// --- rules ------------------------------------------------------------------

const ruleStatsSchema = z.object({
  /** Last 30 days. */
  runs30d: z.number().int(),
  /** succeeded ÷ (succeeded + failed); null with no finished runs. */
  successRate30d: z.number().nullable(),
  lastRunAt: z.number().int().nullable(),
});

export const ruleViewSchema = z.object({
  id: z.string(),
  connectionId: z.string().nullable(),
  name: z.string(),
  description: z.string().nullable(),
  enabled: z.boolean(),
  trigger: automationTriggerSchema,
  graph: automationGraphSchema,
  timeSavedMinutes: z.number().int().nullable(),
  nextRunAt: z.number().int().nullable(),
  /** Complete enough to switch on. */
  valid: z.boolean(),
  /** The first step that is not finished; null when `valid`. */
  incompleteNodeId: z.string().nullable(),
  /**
   * What a person should look at that does not stop the rule: today, an email
   * step addressed to a column that does not hold addresses. Drawn on the step.
   */
  warnings: z.array(z.object({ nodeId: z.string(), code: z.literal('recipient-not-address'), column: z.string() })),
  stats: ruleStatsSchema,
  /**
   * What shipped the rule, for one an app or an add-on brought with it; null
   * for a rule somebody made here. Such a rule is switched on and off like
   * any other, and may be changed — it is then `edited`, the owner's, and an
   * update of what shipped it leaves it alone. It cannot be deleted: an
   * update would bring it back.
   */
  managed: z
    .object({
      key: z.string(),
      /** The app's or add-on's own name; its key when it is no longer installed. */
      name: z.string(),
      kind: z.enum(['app', 'add-on']),
      templateKey: z.string(),
      edited: z.boolean(),
      /** The part of the app the rule belongs to: its name in the reader's language, its place among the app's parts, and whether it is on. Null for a rule of no part. */
      part: z.object({ id: z.string(), name: z.string(), order: z.number().int(), on: z.boolean() }).nullable(),
    })
    .nullable(),
  /**
   * Switched off once by an update, because the rule could never start before
   * and would now start for `matches` records at once; null for every other
   * rule, and once somebody switches it on or changes it.
   */
  heldBack: z.object({ matches: z.number().int(), at: z.number().int() }).nullable(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
});
export type RuleView = z.infer<typeof ruleViewSchema>;

export const automationsListQuery = z.object({ connectionId: z.string().optional(), workspaceId: workspaceIdQuery });
export const automationsListReply = z.object({ rules: z.array(ruleViewSchema) });
export const automationIdParams = z.object({ id: z.string().min(1).max(36) });

export const automationCreateBody = z.object({
  name: z.string().min(1).max(120),
  connectionId: z.string().nullable(),
  trigger: automationTriggerSchema,
  graph: automationGraphSchema,
  enabled: z.boolean().default(false),
  timeSavedMinutes: z.number().int().min(0).max(10_000).nullable().optional(),
  description: z.string().max(500).nullable().optional(),
});

export const automationPatchBody = z.object({
  name: z.string().min(1).max(120).optional(),
  trigger: automationTriggerSchema.optional(),
  graph: automationGraphSchema.optional(),
  enabled: z.boolean().optional(),
  timeSavedMinutes: z.number().int().min(0).max(10_000).nullable().optional(),
  description: z.string().max(500).nullable().optional(),
});

export const automationTestBody = z.object({
  /** The ON-SCREEN document, not the stored one. */
  trigger: automationTriggerSchema,
  graph: automationGraphSchema,
  /** Defaults to the newest row of the trigger table. */
  sampleRecordId: z.string().max(400).optional(),
});

export const automationTestReply = z.object({
  trace: automationTraceSchema,
  sample: z
    .object({ table: z.string(), pk: z.record(z.string(), z.unknown()), label: z.string() })
    .nullable(),
});

// --- the source catalogue (every table/column select is built from this) ----

const sourceColumnSchema = z.object({
  name: z.string(),
  label: z.string(),
  logicalType: z.string(),
  isPk: z.boolean(),
  /** Masked or secret — a rule may read it but never write it. */
  pii: z.boolean(),
  /** The classifier read this as an address; the email step offers it first. */
  emailLike: z.boolean(),
  /** Holds a staff member: a step may tell "the person in this column". */
  staff: z.boolean().optional(),
  /** A relative-time operator is offered only on these. */
  dateLike: z.boolean(),
});

const sourceTableSchema = z.object({
  id: z.string(),
  label: z.string(),
  canRead: z.boolean(),
  canCreate: z.boolean(),
  canUpdate: z.boolean(),
  /** Which column the poller could watch, per event; null = cannot. */
  watch: z.object({ created: z.string().nullable(), updated: z.string().nullable() }),
  columns: z.array(sourceColumnSchema),
  /**
   * Where this table's own links lead, one hop: the column that holds the
   * link, the table it points at, and that table's columns. What a step may
   * name as `<link>.<column>`: the order's customer's email. Only a table the
   * asker may read is listed, with the columns their role is shown.
   */
  links: z.array(z.object({ column: z.string(), table: z.string(), label: z.string(), columns: z.array(sourceColumnSchema) })),
  /**
   * The tables that list people against this one's rows (its `belongs` ways
   * `through` them): what a step may tell as "the people listed". Only a
   * table the asker may read is listed. Absent from a server before it said.
   */
  listings: z.array(z.object({ table: z.string(), label: z.string() })).optional(),
  /**
   * Tables whose rows point AT this one, and the column that does it —
   * child-table picker, seeded from foreign keys.
   *
   * ONLY EDGES THE PIPELINE CAN ACTUALLY JOIN appear here. `readSource` reads
   * children with `where <fk> = row[<parent pk[0]>]`, so a composite foreign
   * key, or one pointing at a unique column that is not the first primary-key
   * column, cannot be expressed by the single `fkColumn` a mapping stores. The
   * filter lives here, on the side that has the whole relation, rather than in
   * an editor that would have to be told the pipeline's join rule to repeat it.
   *
   * `lineItems` carries the engine's own classification, which is a SUGGESTION
   * for ordering and never a selection: the rule needs two foreign keys plus
   * qty × rate numerics, so a one-FK child like `invoice_items` is not tagged
   * and still has to be pickable.
   */
  children: z.array(
    z.object({ table: z.string(), column: z.string(), lineItems: z.boolean() }),
  ),
  /** The record page a notification would link to, when one exists. */
  pageSlug: z.string().nullable(),
  /** An app declares the table as people: a step's person may be its rows, or the rows a link of another table names. */
  people: z.literal(true).optional(),
  /** The columns that name a row of a table of people, one hop (a link, or a column that copies one): what a step's person may be. */
  personLinks: z.array(z.object({ column: z.string(), table: z.string() })).optional(),
});

/** A text in each of the product's languages, as an add-on's manifest carries it; the screen picks its own. */
const everyLanguage = z.record(z.string(), z.string());

/** A step an installed add-on gives to a rule on this database (`addOn.steps`). */
const sourceStepSchema = z.object({
  addOn: z.string(),
  addOnName: z.string(),
  key: z.string(),
  name: everyLanguage,
  does: everyLanguage,
  /** The table its row is written to; null while the add-on's table is not there. */
  table: z.string().nullable(),
  /** Whether the person asking may create rows there: a rule of theirs can use the step only then. */
  canCreate: z.boolean(),
  inputs: z.array(
    z.object({
      key: z.string(),
      label: everyLanguage,
      kind: z.enum(['text', 'email', 'number', 'choice', 'record', 'person']),
      required: z.boolean(),
      /** One line under the field, from the add-on. */
      help: everyLanguage.optional(),
      /** For `choice`: what may be chosen, each with a line under it when the add-on gives one (drawn as cards). */
      options: z.array(z.object({ value: z.string(), label: everyLanguage, help: everyLanguage.optional() })).optional(),
      /** For `record`: the table a row is picked from; null while it is not there. */
      table: z.string().nullable().optional(),
      /** For `record`: that table's key column, which is what the step is given. */
      tableKey: z.string().nullable().optional(),
      /** For `record`: the column its rows are shown by in the picker; null when it has none. */
      tableLabel: z.string().nullable().optional(),
      /** For `record`: the unique column the rule names the row by, in place of its key (a survey's slug). */
      by: z.string().optional(),
      /** For `record`: what a row must hold to be listed and picked (only live surveys). */
      where: z.array(z.object({ column: z.string(), eq: z.union([z.string(), z.number(), z.boolean()]) })).optional(),
    }),
  ),
});

/** One live template key, as the email step's select lists it. */
const sourceTemplateSchema = z.object({
  key: z.string(),
  name: z.string(),
  /** Every `{{name}}` the template reads, in reading order. */
  placeholders: z.array(z.string()),
  backed: z.array(z.string()),
  /** An app shipped it, and that app's own sender is what fills it. */
  ownedByApp: z.boolean(),
  /** The workspaces it is listed in (every language of a key alike). */
  shownIn: shownInView,
});

/** The template select narrows to one workspace (never a send: a rule naming a hidden key still sends it). */
export const automationSourcesQuery = z.object({ workspaceId: workspaceIdQuery });

export const automationSourcesReply = z.object({
  connections: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      dialect: z.string(),
      timezone: z.string(),
      tables: z.array(sourceTableSchema),
      /** The steps installed add-ons give here, add-on by add-on. */
      steps: z.array(sourceStepSchema),
      /**
       * "Fill in the company", per lead source add-on installed here: its
       * free registers (the only sources a rule may ask) and the companies
       * tables a rule may fill. Empty where none is installed.
       */
      companyFill: z.array(z.object({ addOn: z.string(), addOnName: z.string(), registers: z.array(z.string()), tables: z.array(z.string()) })),
    }),
  ),
  /**
   * How many template keys exist and are switched off in every language: not
   * in `templates`, and said under the list so nobody wonders where one went.
   */
  templatesOff: z.number().int(),
  /**
   * Live template keys for the email step's select: one row a key, whatever
   * its languages. With `workspaceId`, only those shown in that workspace.
   */
  templates: z.array(sourceTemplateSchema),
  /**
   * With `workspaceId`: the live keys NOT shown in that workspace. Never
   * offered, but a rule that already names one still sends it, and its step
   * reads it as hidden here, with its chips. Empty without `workspaceId`.
   */
  hiddenTemplates: z.array(sourceTemplateSchema),
  /** Roles a notification can address. */
  roles: z.array(z.object({ id: z.string(), name: z.string() })),
  /** What a Send text step may name: every text template with a language switched on, its US English words for the counter. */
  textTemplates: z.array(z.object({ key: z.string(), name: z.string(), body: z.string() })).optional(),
  /** Whether a text provider is connected, so the step can say to connect one first. Absent: not known here. */
  textsConnected: z.boolean().optional(),
});

// --- stats ------------------------------------------------------------------

export const automationStatsQuery = z.object({
  /** The VIEWER's IANA zone — "today" is theirs, not the server's. */
  tz: z.string().max(64).optional(),
});

export const automationStatsReply = z.object({
  activeRules: z.number().int(),
  rulesCreated7d: z.number().int(),
  runsToday: z.number().int(),
  runsYesterday: z.number().int(),
  successToday: z.number().nullable(),
  successYesterday: z.number().nullable(),
  timeSavedMinutes30d: z.number().int(),
  timeSavedMinutesPrev30d: z.number().int(),
});

// --- runs -------------------------------------------------------------------

export const runRowSchema = z.object({
  id: z.string(),
  automationId: z.string(),
  ruleName: z.string(),
  status: automationRunStatusSchema,
  origin: z.string(),
  trigger: z.string(),
  startedAt: z.number().int(),
  finishedAt: z.number().int().nullable(),
  durationMs: z.number().int().nullable(),
  wakeAt: z.number().int().nullable(),
});

export const runViewSchema = runRowSchema.extend({
  trace: automationTraceSchema.nullable(),
  // A deleted row's values are the run's own, never served: the trace reads the masked snapshot.
  triggerEvent: automationTriggerEventSchema.omit({ values: true, before: true, reads: true }),
  error: z.string().nullable(),
});

export const automationRunsListQuery = z.object({
  /** The comp's three filters: running = pending + running + waiting. */
  status: z.enum(['success', 'failed', 'running']).optional(),
  automationId: z.string().max(36).optional(),
  /** `<startedAt>:<id>` from the previous page's `cursor.next`. */
  cursor: z.string().max(80).optional(),
  tz: z.string().max(64).optional(),
  /** Narrows to the runs of rules on one workspace's databases (never widens). */
  workspaceId: workspaceIdQuery,
});

export const automationRunsListReply = z.object({
  runs: z.array(runRowSchema),
  cursor: z.object({ next: z.string().nullable() }),
  counts: z.object({
    all: z.number().int(),
    success: z.number().int(),
    failed: z.number().int(),
    running: z.number().int(),
  }),
});

export const automationRunIdParams = z.object({ id: z.string().min(1).max(36) });
export const automationRunReply = z.object({ run: runViewSchema });

export const automationRunStatsReply = z.object({
  runsToday: z.number().int(),
  successRateToday: z.number().nullable(),
  failedToday: z.number().int(),
  avgDurationMsToday: z.number().int().nullable(),
});

export const automationDeleteReply = z.object({ deleted: z.literal(true) });

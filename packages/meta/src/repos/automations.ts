// SPDX-License-Identifier: MIT
/**
 * automationsRepo — adminium_automations (migration 0006 + 0028).
 *
 * One row per rule: WHAT fires it (`trigger`), WHAT it does (`graph`), and the
 * bookkeeping the engine keeps against it (`last_run_at`, `next_run_at`,
 * `watch_cursor`).
 *
 * ─── Why the trigger is not queried ────────────────────────────────────────
 *
 * `listEnabledFor(connection, table, event)` loads every enabled rule and
 * filters in JavaScript rather than reaching into the `trigger` json. That is
 * the store's rule (json columns are opaque, never queried with JSON
 * operators — the three dialects spell those operators three different ways),
 * and it costs nothing here: the matcher keeps an in-memory index built from
 * this list and rebuilt on every rule write, so the query runs on boot and on
 * edit, not per record.
 *
 * `next_run_at` IS a column, because `listDue` runs every minute and is the
 * one question that must be answerable by an index.
 */

import type { Selectable } from 'kysely';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import {
  automationFigureStateSchema,
  automationGraphSchema,
  automationTriggerSchema,
  automationWatchCursorSchema,
  type AutomationFigureState,
  type AutomationGraph,
  type AutomationTrigger,
  type AutomationWatchCursor,
} from '../schema/json-payloads.js';
import type { AdminiumAutomationsTable } from '../schema/tables.js';
import { affected, packJson, readBool, readJson, readJsonOrNull, rowsInOrder, writeBool } from './util.js';

export interface Automation {
  id: string;
  connectionId: string | null;
  name: string;
  description: string | null;
  enabled: boolean;
  trigger: AutomationTrigger;
  graph: AutomationGraph;
  lastRunAt: number | null;
  nextRunAt: number | null;
  watchCursor: AutomationWatchCursor | null;
  timeSavedMinutes: number | null;
  createdBy: string | null;
  /** The app or add-on that shipped the rule; null for an owner's own. */
  managedBy: string | null;
  /** The install that shipped it (wave 0076); null with `managedBy`. */
  installId: string | null;
  templateKey: string | null;
  contentHash: string | null;
  /** The part of its app a shipped rule belongs to: not run while that part is off. */
  module: string | null;
  /** A figure rule's side of its line (`''` before its first read, and for every other rule). */
  figureSide: string;
  /** What a figure rule last read; null for every other rule. */
  figureState: AutomationFigureState | null;
  createdAt: number;
  updatedAt: number;
}

export interface CreateAutomationInput {
  connectionId: string | null;
  name: string;
  description?: string | null | undefined;
  enabled?: boolean | undefined;
  trigger: AutomationTrigger;
  graph: AutomationGraph;
  /** Computed by the caller (the schedule module) — null parks a schedule. */
  nextRunAt?: number | null | undefined;
  timeSavedMinutes?: number | null | undefined;
  createdBy?: string | null | undefined;
  /** A rule a manifest ships: its manifest's key and the rule's own name there. */
  managedBy?: string | null | undefined;
  /** The install shipping it, with `managedBy` (wave 0076). */
  installId?: string | null | undefined;
  templateKey?: string | null | undefined;
  contentHash?: string | null | undefined;
  module?: string | null | undefined;
}

export interface UpdateAutomationInput {
  name?: string | undefined;
  description?: string | null | undefined;
  enabled?: boolean | undefined;
  trigger?: AutomationTrigger | undefined;
  graph?: AutomationGraph | undefined;
  nextRunAt?: number | null | undefined;
  timeSavedMinutes?: number | null | undefined;
  /** Who answers for it from now on. */
  createdBy?: string | null | undefined;
}

/** What a tick or a poll writes back — never the rule's authored fields. */
export interface AdvanceAutomationInput {
  lastRunAt?: number | undefined;
  nextRunAt?: number | null | undefined;
  watchCursor?: AutomationWatchCursor | null | undefined;
}

/** The rules already said to be unreadable, by id: each is said once a process, not once a minute. */
const toldUnreadable = new Set<string>();

/**
 * A stored rule, or null for one this build cannot read: a trigger of a kind
 * a newer build wrote (the `figure`, read by an older process in a
 * rolling deploy or after a rollback). Such a rule is left out of every list
 * and tick, with a warning, rather than taking the whole list down.
 */
function decode(row: Selectable<AdminiumAutomationsTable>): Automation | null {
  const trigger = automationTriggerSchema.safeParse(readJson(row.trigger));
  if (!trigger.success) {
    if (!toldUnreadable.has(row.id)) {
      toldUnreadable.add(row.id);
      const kind = (readJsonOrNull(row.trigger) as { kind?: unknown } | null)?.kind;
      console.warn(`[adminium/meta] automation ${row.id} is left out: its trigger (${JSON.stringify(kind ?? null)}) is not one this version reads`);
    }
    return null;
  }
  return decodeReadable(row, trigger.data);
}

function decodeReadable(row: Selectable<AdminiumAutomationsTable>, trigger: AutomationTrigger): Automation {
  const cursor = readJsonOrNull(row.watchCursor);
  const figure = readJsonOrNull(row.figureState ?? null);
  return {
    id: row.id,
    connectionId: row.connectionId,
    name: row.name,
    description: row.description,
    enabled: readBool(row.enabled),
    trigger,
    graph: automationGraphSchema.parse(readJson(row.graph)),
    lastRunAt: row.lastRunAt,
    nextRunAt: row.nextRunAt,
    watchCursor: cursor === null ? null : automationWatchCursorSchema.parse(cursor),
    timeSavedMinutes: row.timeSavedMinutes,
    createdBy: row.createdBy,
    managedBy: row.managedBy ?? null,
    installId: row.installId ?? null,
    templateKey: row.templateKey ?? null,
    contentHash: row.contentHash ?? null,
    module: row.module ?? null,
    figureSide: row.figureSide ?? '',
    figureState: figure === null ? null : (automationFigureStateSchema.safeParse(figure).data ?? null),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** The readable rules of some rows. */
function decodeAll(rows: Selectable<AdminiumAutomationsTable>[]): Automation[] {
  return rows.map(decode).filter((rule): rule is Automation => rule !== null);
}

export function automationsRepo(meta: MetaDb) {
  const { db } = meta;

  async function findById(id: string): Promise<Automation | null> {
    const row = await db
      .selectFrom('adminium_automations')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();
    return row ? decode(row) : null;
  }

  async function listEnabled(): Promise<Automation[]> {
    const rows = await rowsInOrder(
      db,
      'adminium_automations',
      db
        .selectFrom('adminium_automations')
        .select('id')
        .where('enabled', '=', writeBool(meta, true))
        .orderBy('createdAt', 'asc')
        .orderBy('id', 'asc'),
    );
    return decodeAll(rows);
  }

  return {
    findById,
    listEnabled,

    async create(input: CreateAutomationInput, at: number = Date.now()): Promise<Automation> {
      const row = {
        id: newId('auto'),
        connectionId: input.connectionId,
        name: input.name,
        description: input.description ?? null,
        enabled: writeBool(meta, input.enabled ?? false),
        trigger: packJson(automationTriggerSchema.parse(input.trigger)),
        graph: packJson(automationGraphSchema.parse(input.graph)),
        lastRunAt: null,
        nextRunAt: input.nextRunAt ?? null,
        watchCursor: null,
        timeSavedMinutes: input.timeSavedMinutes ?? null,
        createdBy: input.createdBy ?? null,
        managedBy: input.managedBy ?? null,
        // Written only when given: a store not yet past 0076 has no such column.
        ...(input.installId === undefined || input.installId === null ? {} : { installId: input.installId }),
        templateKey: input.templateKey ?? null,
        contentHash: input.contentHash ?? null,
        ...(input.module === undefined || input.module === null ? {} : { module: input.module }),
        createdAt: at,
        updatedAt: at,
      };
      await db.insertInto('adminium_automations').values(row).execute();
      return decodeReadable({ ...row, figureSide: '', figureState: null } as unknown as Selectable<AdminiumAutomationsTable>, automationTriggerSchema.parse(input.trigger));
    },

    /** The part of its app a shipped rule belongs to. Not an edit: the rule's own fingerprint does not read it. */
    async setModule(id: string, module: string | null): Promise<void> {
      await db.updateTable('adminium_automations').set({ module }).where('id', '=', id).execute();
    },

    /** Newest first — the rule list's order (comp 217-233 is a recency list). */
    async list(opts: { connectionId?: string | null } = {}): Promise<Automation[]> {
      let query = db.selectFrom('adminium_automations').select('id');
      if (opts.connectionId !== undefined) {
        query =
          opts.connectionId === null
            ? query.where('connectionId', 'is', null)
            : query.where('connectionId', '=', opts.connectionId);
      }
      const rows = await rowsInOrder(db, 'adminium_automations', query.orderBy('createdAt', 'desc').orderBy('id', 'desc'));
      return decodeAll(rows);
    },

    async update(
      id: string,
      patch: UpdateAutomationInput,
      at: number = Date.now(),
    ): Promise<Automation | null> {
      const set: Record<string, unknown> = { updatedAt: at };
      if (patch.name !== undefined) set['name'] = patch.name;
      if (patch.description !== undefined) set['description'] = patch.description;
      if (patch.enabled !== undefined) set['enabled'] = writeBool(meta, patch.enabled);
      if (patch.trigger !== undefined) {
        set['trigger'] = packJson(automationTriggerSchema.parse(patch.trigger));
      }
      if (patch.graph !== undefined) {
        set['graph'] = packJson(automationGraphSchema.parse(patch.graph));
      }
      if (patch.nextRunAt !== undefined) set['nextRunAt'] = patch.nextRunAt;
      if (patch.createdBy !== undefined) set['createdBy'] = patch.createdBy;
      if (patch.timeSavedMinutes !== undefined) set['timeSavedMinutes'] = patch.timeSavedMinutes;
      const res = await db
        .updateTable('adminium_automations')
        .set(set)
        .where('id', '=', id)
        .executeTakeFirst();
      if (affected(res.numUpdatedRows) === 0) return null;
      return findById(id);
    },

    /** The rules one manifest shipped onto one database, oldest first. */
    async listManagedBy(managedBy: string, connectionId: string | null): Promise<Automation[]> {
      let query = db.selectFrom('adminium_automations').select('id').where('managedBy', '=', managedBy);
      query = connectionId === null ? query.where('connectionId', 'is', null) : query.where('connectionId', '=', connectionId);
      const rows = await rowsInOrder(db, 'adminium_automations', query.orderBy('createdAt', 'asc').orderBy('id', 'asc'));
      return decodeAll(rows);
    },

    /** The fingerprint of what was written for the manifest; `updatedAt` is left alone, so a re-hash is no edit. */
    async setHash(id: string, contentHash: string | null): Promise<void> {
      await db.updateTable('adminium_automations').set({ contentHash }).where('id', '=', id).execute();
    },

    async remove(id: string): Promise<boolean> {
      const res = await db.deleteFrom('adminium_automations').where('id', '=', id).executeTakeFirst();
      return affected(res.numDeletedRows as bigint | undefined) === 1;
    },

    /**
     * Enabled record-triggered rules for one (connection, table, event). The
     * JS filter is deliberate — see the header.
     */
    async listEnabledFor(
      connectionId: string,
      table: string,
      event: 'created' | 'updated' | 'deleted',
    ): Promise<Automation[]> {
      const rules = await listEnabled();
      return rules.filter(
        (rule) =>
          rule.trigger.kind === 'record' &&
          rule.trigger.connectionId === connectionId &&
          rule.trigger.table === table &&
          rule.trigger.event === event,
      );
    },

    /** Enabled rules whose trigger asks the poller to watch. `deleted` cannot be watched. */
    async listWatching(): Promise<Automation[]> {
      const rules = await listEnabled();
      return rules.filter(
        (rule) =>
          rule.trigger.kind === 'record' && rule.trigger.watch && rule.trigger.event !== 'deleted',
      );
    },

    /** Enabled schedule rules whose tick has passed — the scanner's worklist, every minute. */
    async listDue(at: number = Date.now()): Promise<Automation[]> {
      const rows = await rowsInOrder(
        db,
        'adminium_automations',
        db
          .selectFrom('adminium_automations')
          .select('id')
          .where('enabled', '=', writeBool(meta, true))
          .where('nextRunAt', 'is not', null)
          .where('nextRunAt', '<=', at)
          .orderBy('nextRunAt', 'asc'),
      );
      return decodeAll(rows).filter((rule) => rule.trigger.kind === 'schedule');
    },

    /** Enabled figure rules whose check is due: the figure scanner's worklist, oldest due first. */
    async listDueFigures(at: number = Date.now()): Promise<Automation[]> {
      const rows = await rowsInOrder(
        db,
        'adminium_automations',
        db
          .selectFrom('adminium_automations')
          .select('id')
          .where('enabled', '=', writeBool(meta, true))
          .where('nextRunAt', 'is not', null)
          .where('nextRunAt', '<=', at)
          .orderBy('nextRunAt', 'asc'),
      );
      return decodeAll(rows).filter((rule) => rule.trigger.kind === 'figure');
    },

    /**
     * Claim a figure rule's due check: its next check moved on only if it is
     * still the one seen due. One process of several wins; the others see 0.
     */
    async claimFigureCheck(id: string, due: number, next: number): Promise<boolean> {
      const res = await db
        .updateTable('adminium_automations')
        .set({ nextRunAt: next })
        .where('id', '=', id)
        .where('nextRunAt', '=', due)
        .executeTakeFirst();
      return affected(res.numUpdatedRows) === 1;
    },

    /**
     * What a figure rule read. With `from`, its side is set to `side` only if
     * it still is `from` (a compare-and-set: of two readers that saw the same
     * crossing, one wins and the other is told no). Without, the side is left.
     */
    async recordFigure(id: string, input: { state: AutomationFigureState; side?: { from: string; to: string } | undefined; lastRunAt?: number | undefined; pause?: boolean | undefined }): Promise<boolean> {
      const set: Record<string, unknown> = { figureState: packJson(automationFigureStateSchema.parse(input.state)) };
      if (input.side !== undefined) set['figureSide'] = input.side.to;
      if (input.lastRunAt !== undefined) set['lastRunAt'] = input.lastRunAt;
      if (input.pause === true) set['enabled'] = writeBool(meta, false);
      let query = db.updateTable('adminium_automations').set(set).where('id', '=', id);
      if (input.side !== undefined) query = query.where('figureSide', '=', input.side.from);
      const res = await query.executeTakeFirst();
      return affected(res.numUpdatedRows) === 1;
    },

    /** A figure rule saved anew starts afresh: no side, nothing read. */
    async resetFigure(id: string): Promise<void> {
      await db.updateTable('adminium_automations').set({ figureSide: '', figureState: null }).where('id', '=', id).execute();
    },

    /**
     * Engine bookkeeping only. Separate from `update` so a tick can never
     * touch what a person authored — and so `updated_at`, which the UI reads
     * as "when was this rule last edited", does not move every minute.
     */
    async advance(id: string, input: AdvanceAutomationInput): Promise<boolean> {
      const set: Record<string, unknown> = {};
      if (input.lastRunAt !== undefined) set['lastRunAt'] = input.lastRunAt;
      if (input.nextRunAt !== undefined) set['nextRunAt'] = input.nextRunAt;
      if (input.watchCursor !== undefined) {
        set['watchCursor'] =
          input.watchCursor === null
            ? null
            : packJson(automationWatchCursorSchema.parse(input.watchCursor));
      }
      if (Object.keys(set).length === 0) return false;
      const res = await db
        .updateTable('adminium_automations')
        .set(set)
        .where('id', '=', id)
        .executeTakeFirst();
      return affected(res.numUpdatedRows) === 1;
    },

    /**
     * Switches a rule off that nobody changed since `updatedAt`, and leaves
     * that stamp alone: nobody edited it. False when it is off already or
     * was changed meanwhile.
     */
    async holdBack(id: string, updatedAt: number): Promise<boolean> {
      const res = await db
        .updateTable('adminium_automations')
        .set({ enabled: writeBool(meta, false) })
        .where('id', '=', id)
        .where('updatedAt', '=', updatedAt)
        .where('enabled', '=', writeBool(meta, true))
        .executeTakeFirst();
      return affected(res.numUpdatedRows) === 1;
    },
  };
}

export type AutomationsRepo = ReturnType<typeof automationsRepo>;

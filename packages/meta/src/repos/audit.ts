// SPDX-License-Identifier: MIT
/**
 * auditRepo — adminium_audit_log. Append-only; actor label denormalized so
 * entries survive principal deletion; `changes` capped at 16 KB serialized
 * (replaced by `{ "_truncated": true }` beyond it).
 */

import type { Selectable } from 'kysely';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import {
  AUDIT_CHANGES_MAX_BYTES,
  actorKindSchema,
  auditCategorySchema,
  auditEntityKeyOf,
  auditEntityKeyPart,
  recordRefSchema,
  type ActorKind,
  type AuditCategory,
  type AuditChanges,
  type RecordRef,
} from '../schema/json-payloads.js';
import type { AdminiumAuditLogTable } from '../schema/tables.js';
import { holdsNothing, sweepKeeping } from './held-sweep.js';
import { isRowHeld, type HeldKeys } from './holds.js';
import { packJson, readJsonOrNull, writeBool } from './util.js';

/** How long a screens-only person's sign-in event is kept. */
export const SHORT_KEEP_DAYS = 30;

export interface AuditEntryInput {
  actorKind: ActorKind;
  actorId?: string | null;
  actorLabel: string;
  category: AuditCategory;
  /** Dotted verb, e.g. `record.update`, `session.create`. */
  action: string;
  /** A screens-only person's sign-in event, kept 30 days (`gcShortKeep`). */
  shortKeep?: boolean | undefined;
  connectionId?: string | null;
  entity?: RecordRef | null;
  changes?: {
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
    /** Set when the write was confirmed in a conversation with the assistant: which one. */
    via?: { assistant: { sessionId: string; turnId: string } };
  } | null;
  ip?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

export interface AuditEntry {
  id: string;
  createdAt: number;
  actorKind: ActorKind;
  actorId: string | null;
  actorLabel: string;
  category: AuditCategory;
  action: string;
  connectionId: string | null;
  entity: RecordRef | null;
  changes: Record<string, unknown> | null;
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
}

function mapEntry(row: Selectable<AdminiumAuditLogTable>): AuditEntry {
  return {
    id: row.id,
    createdAt: row.createdAt,
    actorKind: actorKindSchema.parse(row.actorKind),
    actorId: row.actorId,
    actorLabel: row.actorLabel,
    category: auditCategorySchema.parse(row.category),
    action: row.action,
    connectionId: row.connectionId,
    entity: readJsonOrNull<RecordRef>(row.entity),
    changes: readJsonOrNull<Record<string, unknown>>(row.changes),
    ip: row.ip,
    userAgent: row.userAgent,
    requestId: row.requestId,
  };
}

/** Serialize `changes` under the 16 KB cap. */
function packChanges(changes: AuditEntryInput['changes']): string | null {
  if (changes === null || changes === undefined) return null;
  const serialized = packJson(changes);
  if (Buffer.byteLength(serialized, 'utf8') <= AUDIT_CHANGES_MAX_BYTES) return serialized;
  // What was changed is dropped; that it came through the assistant is kept.
  return packJson(changes.via === undefined ? { _truncated: true } : { _truncated: true, via: changes.via });
}

export function auditRepo(meta: MetaDb) {
  const { db } = meta;
  return {
    async append(input: AuditEntryInput, at: number = Date.now()): Promise<AuditEntry> {
      const entity = input.entity === null || input.entity === undefined ? null : recordRefSchema.parse(input.entity);
      // Denormalized per-record lookup keys (WS-A): the
      // indexed columns the activity feed filters on, derived once at write.
      const entityKeys = entity === null ? null : auditEntityKeyOf(entity);
      const row = {
        id: newId('aud'),
        createdAt: at,
        actorKind: actorKindSchema.parse(input.actorKind),
        actorId: input.actorId ?? null,
        actorLabel: input.actorLabel,
        category: auditCategorySchema.parse(input.category),
        action: input.action,
        connectionId: input.connectionId ?? null,
        entity: entity === null ? null : packJson(entity),
        entityTable: entityKeys?.entityTable ?? null,
        entityId: entityKeys?.entityId ?? null,
        changes: packChanges(input.changes),
        ip: input.ip ?? null,
        userAgent: input.userAgent ?? null,
        requestId: input.requestId ?? null,
        ...(input.shortKeep === true ? { shortKeep: writeBool(meta, true) } : {}),
      };
      await db.insertInto('adminium_audit_log').values(row).execute();
      return mapEntry(row as Selectable<AdminiumAuditLogTable>);
    },

    async list(
      filter: { actorId?: string; category?: AuditCategory; action?: string; limit?: number } = {},
    ): Promise<AuditEntry[]> {
      let q = db.selectFrom('adminium_audit_log').selectAll();
      if (filter.actorId !== undefined) q = q.where('actorId', '=', filter.actorId);
      if (filter.category !== undefined) q = q.where('category', '=', filter.category);
      if (filter.action !== undefined) q = q.where('action', '=', filter.action);
      const rows = await q
        .orderBy('createdAt', 'desc')
        .orderBy('id', 'desc')
        .limit(filter.limit ?? 100)
        .execute();
      return rows.map(mapEntry);
    },

    /** What the log holds of these rows of one table, as each entry had them: the images before and after a write. `made`: the row began with it. */
    async imagesOf(connectionId: string, entityTable: string, entityIds: readonly string[]): Promise<{ entityId: string; image: Record<string, unknown>; made: boolean }[]> {
      const out: { entityId: string; image: Record<string, unknown>; made: boolean }[] = [];
      const keys = entityIds.map(auditEntityKeyPart);
      for (let from = 0; from < keys.length; from += 200) {
        const rows = await db.selectFrom('adminium_audit_log').select(['entityId', 'changes']).where('connectionId', '=', connectionId).where('entityTable', '=', auditEntityKeyPart(entityTable)).where('entityId', 'in', keys.slice(from, from + 200)).execute();
        for (const row of rows) {
          const changes = readJsonOrNull<AuditChanges>(row.changes);
          for (const image of [changes?.before, changes?.after]) if (image !== null && image !== undefined) out.push({ entityId: row.entityId ?? '', image, made: (changes?.before ?? null) === null });
        }
      }
      return out;
    },

    /** Every change of these rows since a moment, oldest first, as the entry has them before and after. */
    async changesSince(connectionId: string, entityTable: string, entityIds: readonly string[], since: number): Promise<{ entityId: string; at: number; before: Record<string, unknown> | null; after: Record<string, unknown> | null }[]> {
      const out: { entityId: string; at: number; before: Record<string, unknown> | null; after: Record<string, unknown> | null }[] = [];
      const keys = entityIds.map(auditEntityKeyPart);
      for (let from = 0; from < keys.length; from += 200) {
        const rows = await db.selectFrom('adminium_audit_log').select(['entityId', 'createdAt', 'changes']).where('connectionId', '=', connectionId).where('entityTable', '=', auditEntityKeyPart(entityTable)).where('entityId', 'in', keys.slice(from, from + 200)).where('createdAt', '>=', since).orderBy('createdAt').orderBy('id').execute();
        for (const row of rows) {
          const changes = readJsonOrNull<AuditChanges>(row.changes);
          out.push({ entityId: row.entityId ?? '', at: Number(row.createdAt), before: changes?.before ?? null, after: changes?.after ?? null });
        }
      }
      return out;
    },

    /** The entries of some actions on one connection since a moment, in no order: when each was made, and what it says after. */
    async entriesNamed(connectionId: string, category: AuditCategory, actions: readonly string[], since: number): Promise<{ id: string; at: number; after: Record<string, unknown> | null }[]> {
      const rows = await db.selectFrom('adminium_audit_log').select(['id', 'createdAt', 'changes']).where('category', '=', category).where('createdAt', '>=', since).where('connectionId', '=', connectionId).where('action', 'in', [...actions]).execute();
      return rows.map((row) => ({ id: row.id, at: Number(row.createdAt), after: readJsonOrNull<AuditChanges>(row.changes)?.after ?? null }));
    },

    /** Whether a person (or somebody's key) changed one of these columns of a row since a moment, as the log has it. An entry that does not say what it changed counts, and so does a column it keeps hidden. */
    async changedByPerson(connectionId: string, entityTable: string, entityId: string, since: number, columns: readonly string[]): Promise<boolean> {
      const found = await db
        .selectFrom('adminium_audit_log')
        .select('changes')
        .where('connectionId', '=', connectionId)
        .where('entityTable', '=', auditEntityKeyPart(entityTable))
        .where('entityId', '=', auditEntityKeyPart(entityId))
        .where('createdAt', '>=', since)
        .where('actorKind', 'in', ['user', 'api-key'])
        .where('action', '!=', 'record.create')
        .execute();
      return found.some((row) => {
        const { before, after } = readJsonOrNull<AuditChanges>(row.changes) ?? {};
        if (before == null || after == null) return true;
        const hidden = [before['_masked'], after['_masked']].flatMap((one) => (Array.isArray(one) ? one : []));
        return columns.some((column) => hidden.includes(column) || !(column in before) || !(column in after) || JSON.stringify(before[column]) !== JSON.stringify(after[column]));
      });
    },

    /** Every entry of some actions, oldest first, read a page at a time: `categories` are the ones they are logged under. */
    async *actsNamed(actions: readonly string[], categories: readonly AuditCategory[], page = 500): AsyncGenerator<AuditEntry> {
      let last: { createdAt: number; id: string } | null = null;
      for (;;) {
        const after: { createdAt: number; id: string } | null = last;
        let q = db.selectFrom('adminium_audit_log').selectAll().where('category', 'in', [...categories]).where('action', 'in', [...actions]);
        if (after !== null) q = q.where((eb) => eb.or([eb('createdAt', '>', after.createdAt), eb.and([eb('createdAt', '=', after.createdAt), eb('id', '>', after.id)])]));
        const rows = await q.orderBy('createdAt', 'asc').orderBy('id', 'asc').limit(page).execute();
        for (const row of rows) yield mapEntry(row);
        if (rows.length < page) return;
        const end = rows[rows.length - 1]!;
        last = { createdAt: Number(end.createdAt), id: String(end.id) };
      }
    },

    /** Retention `audit-log` policy (archive handling lives in the server GC
     * job). */
    /**
     * Q17: sign-in events of screens-only people, past 30 days. It reads no
     * setting, so nothing lengthens or shortens it, and a hold still keeps them.
     */
    async gcShortKeep(at: number, held?: HeldKeys): Promise<number> {
      const cutoff = at - SHORT_KEEP_DAYS * 86_400_000;
      const marked = writeBool(meta, true);
      if (held === undefined || holdsNothing(held)) {
        const res = await db.deleteFrom('adminium_audit_log').where('category', '=', 'auth').where('shortKeep', '=', marked).where('createdAt', '<', cutoff).executeTakeFirst();
        return Number(res.numDeletedRows);
      }
      return sweepKeeping({
        read: (after, limit) => {
          const page = db.selectFrom('adminium_audit_log').select(['id', 'actorId', 'connectionId', 'entityTable', 'entityId']).where('category', '=', 'auth').where('shortKeep', '=', marked).where('createdAt', '<', cutoff);
          return (after === null ? page : page.where('id', '>', after)).orderBy('id').limit(limit).execute();
        },
        keep: (row) => (row.actorId !== null && held.users.has(row.actorId)) || isRowHeld(held, row.connectionId, row.entityTable, row.entityId),
        remove: async (ids) => Number((await db.deleteFrom('adminium_audit_log').where('id', 'in', [...ids]).executeTakeFirst()).numDeletedRows),
      });
    },

    async gc(at: number, retentionDays: number, held?: HeldKeys): Promise<number> {
      const cutoff = at - retentionDays * 86_400_000;
      if (held === undefined || holdsNothing(held)) {
        const res = await db.deleteFrom('adminium_audit_log').where('createdAt', '<', cutoff).executeTakeFirst();
        return Number(res.numDeletedRows);
      }
      return sweepKeeping({
        read: (after, limit) => {
          const page = db.selectFrom('adminium_audit_log').select(['id', 'actorId', 'connectionId', 'entityTable', 'entityId']).where('createdAt', '<', cutoff);
          return (after === null ? page : page.where('id', '>', after)).orderBy('id').limit(limit).execute();
        },
        keep: (row) => (row.actorId !== null && held.users.has(row.actorId)) || isRowHeld(held, row.connectionId, row.entityTable, row.entityId),
        remove: async (ids) => Number((await db.deleteFrom('adminium_audit_log').where('id', 'in', [...ids]).executeTakeFirst()).numDeletedRows),
      });
    },
  };
}

export type AuditRepo = ReturnType<typeof auditRepo>;

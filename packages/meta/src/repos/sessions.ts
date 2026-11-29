// SPDX-License-Identifier: AGPL-3.0-only
/**
 * sessionsRepo — adminium_sessions. Cookie tokens are
 * opaque; only their SHA-256 hex is stored (hashing in
 * server).
 */

import type { Selectable } from 'kysely';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import type { AdminiumSessionsTable } from '../schema/tables.js';
import { DAY_MS, writeBool } from './util.js';

/** `last_seen_at` updates are throttled to at most one per this interval. */
export const SESSION_TOUCH_INTERVAL_MS = 60_000;

export type Session = Selectable<AdminiumSessionsTable>;

export interface CreateSessionInput {
  userId: string;
  tokenHash: string;
  expiresAt: number;
  ip?: string | null;
  userAgent?: string | null;
  /** "Keep me signed in" — decides the cookie's `Max-Age`. Default true. */
  persistent?: boolean;
  /** This session's own idle limit in ms; absent, the server's. */
  idleMs?: number | null;
}

export function sessionsRepo(meta: MetaDb) {
  const { db } = meta;
  return {
    async create(input: CreateSessionInput, at: number = Date.now()): Promise<Session> {
      const row: Session = {
        id: newId('sess'),
        tokenHash: input.tokenHash,
        userId: input.userId,
        createdAt: at,
        expiresAt: input.expiresAt,
        lastSeenAt: at,
        ip: input.ip ?? null,
        userAgent: input.userAgent ?? null,
        revokedAt: null,
        persistent: writeBool(meta, input.persistent ?? true),
        idleMs: input.idleMs ?? null,
      };
      // Left out when empty: a store on an older wave (a migration's own test) has no such column.
      const { idleMs, ...always } = row;
      await db.insertInto('adminium_sessions').values(idleMs === null ? always : row).execute();
      return row;
    },

    /** One row by id, in whatever state it is — revoked and expired included. */
    async findById(sessionId: string): Promise<Session | null> {
      const row = await db
        .selectFrom('adminium_sessions')
        .selectAll()
        .where('id', '=', sessionId)
        .executeTakeFirst();
      return row ?? null;
    },

    /**
     * A user's live rows (un-revoked, unexpired at `at`), most recently active
     * first — the "where am I signed in" list. Absolute expiry only: the
     * sliding idle window and the 2FA-challenge rows that share this table are
     * the server's vocabulary, so it filters those on top (auth/sessions.ts).
     */
    async listForUser(userId: string, at: number = Date.now()): Promise<Session[]> {
      return db
        .selectFrom('adminium_sessions')
        .selectAll()
        .where('userId', '=', userId)
        .where('revokedAt', 'is', null)
        .where('expiresAt', '>', at)
        .orderBy('lastSeenAt', 'desc')
        .execute();
    },

    /** A session is valid when un-revoked and unexpired at `at`. */
    async findValidByTokenHash(tokenHash: string, at: number = Date.now()): Promise<Session | null> {
      const row = await db
        .selectFrom('adminium_sessions')
        .selectAll()
        .where('tokenHash', '=', tokenHash)
        .where('revokedAt', 'is', null)
        .where('expiresAt', '>', at)
        .executeTakeFirst();
      return row ?? null;
    },

    /**
     * Throttled `last_seen_at` bump: writes only when the previous value is at
     * least `interval` old ({@link SESSION_TOUCH_INTERVAL_MS} unless a session
     * with a short idle limit needs it sooner). Returns true when written.
     */
    async touch(sessionId: string, at: number = Date.now(), interval: number = SESSION_TOUCH_INTERVAL_MS): Promise<boolean> {
      const res = await db
        .updateTable('adminium_sessions')
        .set({ lastSeenAt: at })
        .where('id', '=', sessionId)
        .where('lastSeenAt', '<=', at - interval)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    async revoke(sessionId: string, at: number = Date.now()): Promise<boolean> {
      const res = await db
        .updateTable('adminium_sessions')
        .set({ revokedAt: at })
        .where('id', '=', sessionId)
        .where('revokedAt', 'is', null)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    async revokeAllForUser(userId: string, at: number = Date.now()): Promise<number> {
      const res = await db
        .updateTable('adminium_sessions')
        .set({ revokedAt: at })
        .where('userId', '=', userId)
        .where('revokedAt', 'is', null)
        .executeTakeFirst();
      return Number(res.numUpdatedRows);
    },

    /** Retention `sessions` policy: expired, or revoked > 24 h ago. */
    async gc(at: number = Date.now()): Promise<number> {
      const res = await db
        .deleteFrom('adminium_sessions')
        .where((eb) => eb.or([eb('expiresAt', '<', at), eb('revokedAt', '<', at - DAY_MS)]))
        .executeTakeFirst();
      return Number(res.numDeletedRows);
    },
  };
}

export type SessionsRepo = ReturnType<typeof sessionsRepo>;

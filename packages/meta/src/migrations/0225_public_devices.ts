// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0225 — "keep me signed in on this device" (plan 92 LA13, Q20).
 *
 * ─── `adminium_public_devices` ─────────────────────────────────────────────
 * One row per device a customer ticked "keep me signed in" on. The device
 * holds a long-lived token that opens nothing by itself: it only mints a
 * short session (`POST /public/session/renew`), and is replaced by a new
 * token on every use. `token_hash` is the token in use now; `previous_hash`
 * the one it replaced, at `rotated_at`. The old token presented again after
 * a short grace is a copy someone else holds: the whole device ends
 * (`reused`), and every session it minted with it.
 *
 * A device lasts while it is used, `idle_ms` from its last use, never past
 * `cap_at` (its sign-in plus the app's, or the school's, limit). A device
 * ends with its person's "sign out everywhere" (`elsewhere`), "delete my
 * details" (`forgotten`), one press in their device list (`ended`), or a
 * change of their address (removed). `label` is a rough name for the device
 * ("Firefox on Windows"), kept so its person can tell their devices apart.
 *
 * ─── `adminium_public_sessions.device_id` ──────────────────────────────────
 * The device a session was minted from: ending the device ends it, and a
 * session minted by a device never counts as a code typed moments ago (the
 * step-up of erase and money actions asks for a new one).
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists, createIndexUnlessMade } from './probe.js';

/** The longest device label kept. */
export const DEVICE_LABEL_WIDTH = 80;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const devices = metaTable('public_devices');
  await db.schema
    .createTable(devices)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('key_id', c.id, (col) => col.notNull())
    .addColumn('token_hash', c.str(128), (col) => col.notNull())
    .addColumn('previous_hash', c.str(128))
    .addColumn('rotated_at', c.ts)
    // The resolved claim, as a session's (`grants`), and the person it is about.
    .addColumn('grants', c.json, (col) => col.notNull())
    .addColumn('subject', c.str(191), (col) => col.notNull())
    .addColumn('surface', c.str(32))
    .addColumn('label', c.str(DEVICE_LABEL_WIDTH))
    .addColumn('idle_ms', c.bigint, (col) => col.notNull())
    .addColumn('cap_at', c.ts, (col) => col.notNull())
    .addColumn('expires_at', c.ts, (col) => col.notNull())
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addColumn('last_used_at', c.ts, (col) => col.notNull())
    .addColumn('ended_at', c.ts)
    .addColumn('ended_reason', c.str(16))
    .addForeignKeyConstraint('fk_adminium_public_devices_key', ['key_id'], metaTable('public_keys'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_public_devices_token', devices, ['token_hash'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_public_devices_previous', devices, ['previous_hash']);
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_public_devices_subject', devices, ['subject']);
  const sessions = metaTable('public_sessions');
  if (!(await columnExists(db, c.dialect, sessions, 'device_id'))) await db.schema.alterTable(sessions).addColumn('device_id', c.id).execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_public_sessions_device', sessions, ['device_id']);
}

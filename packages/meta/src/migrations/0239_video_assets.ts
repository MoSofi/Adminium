// SPDX-License-Identifier: MIT
/**
 * Wave 0239 — films kept by a streaming video service (`video-provider@1`).
 *
 * ─── `adminium_video_assets` ───────────────────────────────────────────────
 * One row per film sent to the service. Its id (`vid_…`) is what a media
 * column holds, as a file column holds `file_…`. The row says which
 * service has it and under what id, its playback id and length once the
 * service has made it ready, and its state: `waiting` (the browser has the
 * upload address), `processing`, `ready`, `errored`, `deleted`. The service
 * tells the state by webhook. The record it is for (connection, table, row,
 * column) is written when the upload is asked for, and is what a link is
 * checked against: a `vid_` id named in another row plays nothing.
 * `unused_since` is when the daily sweep first found it in no row.
 *
 * ─── `adminium_video_providers` ────────────────────────────────────────────
 * One row per service this server talks to: the signing key it made there
 * once (`POST /v1/signing-keys`), its private half sealed with this server's
 * secret, and the last usage state the service said (`usage.threshold`).
 * Neither adminium.app nor the service keeps the private half.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { AUDIT_ENTITY_KEY_MAX } from '../schema/json-payloads.js';
import { createIndexUnlessMade } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const assets = metaTable('video_assets');
  await db.schema
    .createTable(assets)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('provider', c.str(64), (col) => col.notNull())
    .addColumn('asset_id', c.str(191), (col) => col.notNull())
    .addColumn('playback_id', c.str(191))
    // `waiting` | `processing` | `ready` | `errored` | `deleted`.
    .addColumn('state', c.str(16), (col) => col.notNull())
    .addColumn('duration_ms', c.bigint)
    .addColumn('error', c.str(320))
    .addColumn('connection_id', c.id, (col) => col.notNull())
    .addColumn('entity_table', c.str(AUDIT_ENTITY_KEY_MAX), (col) => col.notNull())
    .addColumn('entity_id', c.str(AUDIT_ENTITY_KEY_MAX), (col) => col.notNull())
    .addColumn('column_ref', c.str(128), (col) => col.notNull())
    .addColumn('title', c.str(200))
    .addColumn('created_by', c.id)
    .addColumn('unused_since', c.ts)
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addColumn('updated_at', c.ts, (col) => col.notNull())
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_video_assets_asset', assets, ['provider', 'asset_id'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_video_assets_record', assets, ['connection_id', 'entity_table', 'entity_id']);

  const providers = metaTable('video_providers');
  await db.schema
    .createTable(providers)
    .ifNotExists()
    .addColumn('provider', c.str(64), (col) => col.primaryKey())
    .addColumn('signing_key_id', c.str(191))
    .addColumn('signing_key_encrypted', c.text)
    .addColumn('usage_metric', c.str(64))
    .addColumn('usage_state', c.str(32))
    .addColumn('usage_at', c.ts)
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addColumn('updated_at', c.ts, (col) => col.notNull())
    .execute();
}

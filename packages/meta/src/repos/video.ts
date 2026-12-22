// SPDX-License-Identifier: MIT
/**
 * videoRepo — films kept by a streaming video service, and what this server
 * keeps of each service (wave 0239).
 *
 * A film's row is made when an upload is asked for, with the record it is
 * for; the service's webhook moves its state. A service's row holds the
 * signing key this server made there once, sealed by the caller: this repo
 * never sees a private key in the clear.
 */
import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';

export const VIDEO_STATES = ['waiting', 'processing', 'ready', 'errored', 'deleted'] as const;
export type VideoState = (typeof VIDEO_STATES)[number];

/** A film, as a media column's `vid_` id names it. */
export interface VideoAsset {
  id: string;
  provider: string;
  assetId: string;
  playbackId: string | null;
  state: VideoState;
  durationMs: number | null;
  error: string | null;
  connectionId: string;
  entityTable: string;
  entityId: string;
  column: string;
  title: string | null;
  createdBy: string | null;
  /** When the daily sweep first found it in no row; null while a row holds it. */
  unusedSince: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface NewVideoAsset {
  /** Minted by the caller before the service is asked, so the service's `passthrough` can name it. */
  id?: string;
  provider: string;
  assetId: string;
  connectionId: string;
  entityTable: string;
  entityId: string;
  column: string;
  title?: string | null;
  createdBy?: string | null;
  at?: number;
}

export interface VideoProviderRow {
  provider: string;
  signingKeyId: string | null;
  signingKeyEncrypted: string | null;
  usageMetric: string | null;
  usageState: string | null;
  usageAt: number | null;
}

const asState = (value: string): VideoState => ((VIDEO_STATES as readonly string[]).includes(value) ? (value as VideoState) : 'errored');

export function videoRepo(meta: MetaDb) {
  const { db } = meta;

  const toAsset = (row: {
    id: string;
    provider: string;
    assetId: string;
    playbackId: string | null;
    state: string;
    durationMs: number | string | bigint | null;
    error: string | null;
    connectionId: string;
    entityTable: string;
    entityId: string;
    columnRef: string;
    title: string | null;
    createdBy: string | null;
    unusedSince: number | string | bigint | null;
    createdAt: number | string | bigint;
    updatedAt: number | string | bigint;
  }): VideoAsset => ({
    id: row.id,
    provider: row.provider,
    assetId: row.assetId,
    playbackId: row.playbackId,
    state: asState(row.state),
    durationMs: row.durationMs === null ? null : Number(row.durationMs),
    error: row.error,
    connectionId: row.connectionId,
    entityTable: row.entityTable,
    entityId: row.entityId,
    column: row.columnRef,
    title: row.title,
    createdBy: row.createdBy,
    unusedSince: row.unusedSince === null ? null : Number(row.unusedSince),
    createdAt: Number(row.createdAt),
    updatedAt: Number(row.updatedAt),
  });

  const findById = async (id: string): Promise<VideoAsset | null> => {
    const row = await db.selectFrom('adminium_video_assets').selectAll().where('id', '=', id).executeTakeFirst();
    return row === undefined ? null : toAsset(row);
  };

  const providerRow = async (provider: string): Promise<VideoProviderRow | null> => {
    const row = await db.selectFrom('adminium_video_providers').selectAll().where('provider', '=', provider).executeTakeFirst();
    if (row === undefined) return null;
    return {
      provider: row.provider,
      signingKeyId: row.signingKeyId,
      signingKeyEncrypted: row.signingKeyEncrypted,
      usageMetric: row.usageMetric,
      usageState: row.usageState,
      usageAt: row.usageAt === null ? null : Number(row.usageAt),
    };
  };

  return {
    /** A new film's id, for the service's `passthrough`, before the row is written. */
    newId: (): string => newId('vid'),

    async create(input: NewVideoAsset): Promise<VideoAsset> {
      const at = input.at ?? Date.now();
      const id = input.id ?? newId('vid');
      await db
        .insertInto('adminium_video_assets')
        .values({
          id,
          provider: input.provider,
          assetId: input.assetId,
          playbackId: null,
          state: 'waiting',
          durationMs: null,
          error: null,
          connectionId: input.connectionId,
          entityTable: input.entityTable,
          entityId: input.entityId,
          columnRef: input.column,
          title: input.title ?? null,
          createdBy: input.createdBy ?? null,
          unusedSince: null,
          createdAt: at,
          updatedAt: at,
        })
        .execute();
      return (await findById(id))!;
    },

    findById,

    async findByAsset(provider: string, assetId: string): Promise<VideoAsset | null> {
      const row = await db.selectFrom('adminium_video_assets').selectAll().where('provider', '=', provider).where('assetId', '=', assetId).executeTakeFirst();
      return row === undefined ? null : toAsset(row);
    },

    /** The films uploaded for one record, newest first. */
    async listByRecord(connectionId: string, entityTable: string, entityId: string): Promise<VideoAsset[]> {
      const rows = await db
        .selectFrom('adminium_video_assets')
        .selectAll()
        .where('connectionId', '=', connectionId)
        .where('entityTable', '=', entityTable)
        .where('entityId', '=', entityId)
        .orderBy('createdAt', 'desc')
        .execute();
      return rows.map(toAsset);
    },

    /** One service's films that are not deleted, made before `before`, in id order: the daily sweep's worklist. */
    async listKept(provider: string, before: number, page: { afterId?: string | undefined; limit: number }): Promise<VideoAsset[]> {
      let query = db.selectFrom('adminium_video_assets').selectAll().where('provider', '=', provider).where('state', '!=', 'deleted').where('createdAt', '<', before);
      if (page.afterId !== undefined) query = query.where('id', '>', page.afterId);
      return (await query.orderBy('id').limit(page.limit).execute()).map(toAsset);
    },

    /** When the film was first found in no row; null once a row holds it again. */
    async setUnusedSince(id: string, at: number | null): Promise<void> {
      await db.updateTable('adminium_video_assets').set({ unusedSince: at }).where('id', '=', id).execute();
    },

    /** What the service said of a film. A film already deleted moves only when the service says it is back. */
    async setState(
      id: string,
      change: { state: VideoState; playbackId?: string | null; durationMs?: number | null; error?: string | null },
      at: number = Date.now(),
    ): Promise<void> {
      await db
        .updateTable('adminium_video_assets')
        .set({
          state: change.state,
          ...(change.playbackId === undefined ? {} : { playbackId: change.playbackId }),
          ...(change.durationMs === undefined ? {} : { durationMs: change.durationMs === null ? null : Math.round(change.durationMs) }),
          ...(change.error === undefined ? {} : { error: change.error === null ? null : change.error.slice(0, 320) }),
          updatedAt: at,
        })
        .where('id', '=', id)
        .execute();
    },

    provider: providerRow,

    /**
     * Keep a signing key, only while none is kept: true when this one was kept, false when another was there first
     * (two first uses at once). The caller then gives its own back to the service.
     */
    async keepSigningKey(provider: string, keyId: string, sealed: string, at: number = Date.now()): Promise<boolean> {
      const held = await providerRow(provider);
      if (held === null) {
        try {
          await db
            .insertInto('adminium_video_providers')
            .values({ provider, signingKeyId: keyId, signingKeyEncrypted: sealed, usageMetric: null, usageState: null, usageAt: null, createdAt: at, updatedAt: at })
            .execute();
          return true;
        } catch {
          // Another first use wrote the row a moment ago: fall through to the conditional update.
        }
      }
      const res = await db
        .updateTable('adminium_video_providers')
        .set({ signingKeyId: keyId, signingKeyEncrypted: sealed, updatedAt: at })
        .where('provider', '=', provider)
        .where('signingKeyId', 'is', null)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) > 0;
    },

    /** Forget the signing key (the service refused it): the next use makes a new one. */
    async dropSigningKey(provider: string, keyId: string, at: number = Date.now()): Promise<void> {
      await db
        .updateTable('adminium_video_providers')
        .set({ signingKeyId: null, signingKeyEncrypted: null, updatedAt: at })
        .where('provider', '=', provider)
        .where('signingKeyId', '=', keyId)
        .execute();
    },

    /** The last usage state the service said (`usage.threshold`). */
    async setUsage(provider: string, usage: { metric: string; state: string }, at: number = Date.now()): Promise<void> {
      const res = await db
        .updateTable('adminium_video_providers')
        .set({ usageMetric: usage.metric.slice(0, 64), usageState: usage.state.slice(0, 32), usageAt: at, updatedAt: at })
        .where('provider', '=', provider)
        .executeTakeFirst();
      if (Number(res.numUpdatedRows) > 0) return;
      try {
        await db
          .insertInto('adminium_video_providers')
          .values({ provider, signingKeyId: null, signingKeyEncrypted: null, usageMetric: usage.metric.slice(0, 64), usageState: usage.state.slice(0, 32), usageAt: at, createdAt: at, updatedAt: at })
          .execute();
      } catch {
        await db
          .updateTable('adminium_video_providers')
          .set({ usageMetric: usage.metric.slice(0, 64), usageState: usage.state.slice(0, 32), usageAt: at, updatedAt: at })
          .where('provider', '=', provider)
          .execute();
      }
    },
  };
}

export type VideoRepo = ReturnType<typeof videoRepo>;

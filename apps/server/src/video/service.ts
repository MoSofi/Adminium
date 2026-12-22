// SPDX-License-Identifier: MIT
/**
 * The video seam this server runs: one streaming service, its signing key,
 * the films uploaded to it, and what its webhooks say (`video-provider@1`,
 * `video/provider.ts`).
 *
 * ── CONFIGURED BY THE OPERATOR ─────────────────────────────────────────────
 * `ADMINIUM_VIDEO_URL`, `ADMINIUM_VIDEO_API_KEY` and
 * `ADMINIUM_VIDEO_WEBHOOK_SECRET` (`config/env.ts`): adminium.app sets them on
 * a deployment whose video is switched on; a self-hoster sets their own.
 * Unset, there is no seam: no upload route, no webhook, no provider kind.
 *
 * ── THE SIGNING KEY, ONCE ──────────────────────────────────────────────────
 * The first film that plays asks the service for a key (`POST
 * /v1/signing-keys`) and keeps its private half sealed with this server's
 * secret. Two first plays at once in this process share one ask; two
 * processes on one store each ask, one key is kept, and the other is given
 * back to the service.
 *
 * ── HOURS USED UP ──────────────────────────────────────────────────────────
 * The service is the one that knows: it refuses an upload with 402 when the
 * stored hours are full, and a film's playlist with 402 when the watched
 * hours are (`routes/video`, the player). The last `usage.threshold` it sent
 * is kept for Studio to show, never to refuse a film here: a pack bought an
 * hour later would not reach this server's copy of the state.
 *
 * ── THE VIEWER ─────────────────────────────────────────────────────────────
 * A token names its viewer by a keyed hash of the person the session is
 * for (`mediaPersonOf`), under a key of its own derived from the secret:
 * the service can count and refuse a viewer, and can never learn who they
 * are, nor match them across schools.
 */
import { createHmac, hkdfSync } from 'node:crypto';

import { videoRepo, type DsnCrypto, type MetaDb, type VideoAsset } from '@adminium/meta';

import { hoursUsedUp, VideoProviderError, type ProviderEvent, type ProviderSigningKey, type ProviderUpload, type VideoProvider } from './provider.js';

/** A record a film is uploaded for, as a file's own record is kept. */
export interface VideoTarget {
  connectionId: string;
  entityTable: string;
  entityId: string;
  column: string;
}

/** What a player is handed for a film: its state, and, once ready, where it plays. */
export type VideoPlayback =
  | { state: 'ready'; hlsUrl: string; thumbnailUrl: string; storyboardUrl: string; durationMs: number | null }
  | { state: 'processing' | 'errored' | 'gone'; durationMs: number | null };

export interface VideoService {
  readonly provider: VideoProvider;
  /** The films' state and record, by `vid_` id. */
  find(id: string): Promise<VideoAsset | null>;
  /** An upload the browser PUTs the file to, for one record's column; the film's row is made first. */
  createUpload(target: VideoTarget, input: { title?: string | undefined; createdBy: string | null }): Promise<{ video: VideoAsset; upload: ProviderUpload }>;
  /** A film the service pulls from an address (a rendered course video, a file in the school's bucket). */
  createFromUrl(target: VideoTarget, input: { url: string; title?: string | undefined; createdBy: string | null }): Promise<VideoAsset>;
  /** Where a ready film plays, for this viewer, for `expiresInS`; the state otherwise. Signed here, no call per view. */
  playback(video: VideoAsset, person: string, expiresInS: number): Promise<VideoPlayback>;
  /** Act on one webhook event. */
  handle(event: ProviderEvent): Promise<void>;
  /** A film no row holds any more (`video/unused.ts`): the service moves it to its own "recently deleted", where it can come back from. */
  remove(video: VideoAsset): Promise<void>;
  /** "Sign out everywhere": the service refuses this person's tokens made before now. */
  revoke(person: string): Promise<void>;
  /** The viewer id a token names for a person: a keyed hash, never the person. */
  viewerOf(person: string): string;
}

export interface VideoServiceDeps {
  meta: MetaDb;
  /** Seals the signing key's private half (`storageCryptoFromSecret`). */
  crypto: DsnCrypto;
  provider: VideoProvider;
  /** `ADMINIUM_SECRET`: the viewer key is derived from it. */
  secret: string;
  warn?: (message: string) => void;
  now?: () => number;
}

export function createVideoService(deps: VideoServiceDeps): VideoService {
  const repo = videoRepo(deps.meta);
  const provider = deps.provider;
  const now = deps.now ?? Date.now;
  const warn = deps.warn ?? (() => {});
  const viewerKey = Buffer.from(hkdfSync('sha256', deps.secret, 'adminium-video-viewer-v1', provider.id, 32));

  let held: ProviderSigningKey | null = null;
  let asking: Promise<ProviderSigningKey> | null = null;

  const readKept = async (): Promise<ProviderSigningKey | null> => {
    const row = await repo.provider(provider.id);
    if (row?.signingKeyId == null || row.signingKeyEncrypted == null) return null;
    return { id: row.signingKeyId, privateKeyPem: deps.crypto.decrypt(row.signingKeyEncrypted) };
  };

  const signingKey = async (): Promise<ProviderSigningKey> => {
    if (held !== null) return held;
    asking ??= (async () => {
      const kept = await readKept();
      if (kept !== null) return kept;
      const made = await provider.createSigningKey();
      if (await repo.keepSigningKey(provider.id, made.id, deps.crypto.encrypt(made.privateKeyPem), now())) return made;
      // Another process kept one first: use that one, and give this one back.
      await provider.deleteSigningKey(made.id).catch((error: unknown) => warn(`A spare video signing key could not be given back: ${String(error)}`));
      const theirs = await readKept();
      if (theirs === null) throw new Error('No video signing key is kept.');
      return theirs;
    })();
    try {
      held = await asking;
      return held;
    } finally {
      asking = null;
    }
  };

  const viewerOf = (person: string): string => createHmac('sha256', viewerKey).update(person).digest('base64url');

  const ofEvent = async (assetId: string, passthrough: string | null): Promise<VideoAsset | null> =>
    (await repo.findByAsset(provider.id, assetId)) ?? (passthrough === null ? null : await repo.findById(passthrough).then((one) => (one !== null && one.provider === provider.id && one.assetId === assetId ? one : null)));

  return {
    provider,
    find: (id) => repo.findById(id),

    async createUpload(target, input) {
      const id = repo.newId();
      const upload = await provider.createUpload({ title: input.title, passthrough: id });
      const video = await repo.create({ id, provider: provider.id, assetId: upload.assetId, ...target, title: input.title ?? null, createdBy: input.createdBy, at: now() });
      return { video, upload };
    },

    async createFromUrl(target, input) {
      const id = repo.newId();
      const made = await provider.createFromUrl({ url: input.url, title: input.title, passthrough: id });
      const video = await repo.create({ id, provider: provider.id, assetId: made.assetId, ...target, title: input.title ?? null, createdBy: input.createdBy, at: now() });
      await repo.setState(video.id, { state: 'processing' }, now());
      return (await repo.findById(video.id))!;
    },

    async playback(video, person, expiresInS) {
      if (video.provider !== provider.id) return { state: 'gone', durationMs: video.durationMs };
      if (video.state === 'deleted') return { state: 'gone', durationMs: video.durationMs };
      if (video.state === 'errored') return { state: 'errored', durationMs: video.durationMs };
      if (video.state !== 'ready' || video.playbackId === null) return { state: 'processing', durationMs: video.durationMs };
      const key = await signingKey();
      const urls = provider.playback(video.playbackId, key, { id: viewerOf(person), expiresInS }, now());
      return { state: 'ready', ...urls, durationMs: video.durationMs };
    },

    async handle(event) {
      const at = now();
      switch (event.type) {
        case 'asset.ready':
        case 'asset.restored': {
          const video = await ofEvent(event.asset.id, event.asset.passthrough);
          if (video === null) return;
          await repo.setState(video.id, { state: event.asset.status === 'ready' ? 'ready' : 'processing', playbackId: event.asset.playbackId, durationMs: event.asset.durationS === null ? null : event.asset.durationS * 1000, error: null }, at);
          // Back from the service's "recently deleted": the days it was in no row start again.
          if (event.type === 'asset.restored') await repo.setUnusedSince(video.id, null);
          return;
        }
        case 'asset.errored': {
          const video = await ofEvent(event.asset.id, event.asset.passthrough);
          if (video === null) return;
          await repo.setState(video.id, { state: 'errored', error: event.asset.error ?? 'The video service could not make this film.' }, at);
          return;
        }
        case 'asset.deleted': {
          const video = await ofEvent(event.assetId, event.passthrough);
          if (video === null) return;
          await repo.setState(video.id, { state: 'deleted' }, at);
          return;
        }
        case 'usage.threshold':
          if (event.state !== null) await repo.setUsage(provider.id, { metric: event.metric, state: event.state }, at);
          return;
      }
    },

    async remove(video) {
      try {
        await provider.deleteAsset(video.assetId);
      } catch (error) {
        // The service has it no more: nothing left to take away.
        if (!(error instanceof VideoProviderError) || error.status !== 404) throw error;
      }
      await repo.setState(video.id, { state: 'deleted' }, now());
    },

    async revoke(person) {
      await provider.revokeViewer(viewerOf(person));
    },

    viewerOf,
  };
}

/** The upload's refusal as this server says it: the account's hours are used up, or the service is not there. */
export function uploadRefusal(error: unknown): 'hours-used-up' | 'unavailable' {
  return hoursUsedUp(error) ? 'hours-used-up' : 'unavailable';
}

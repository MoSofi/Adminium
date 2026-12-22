// SPDX-License-Identifier: MIT
/**
 * The video players a customer page may embed, and what a customer page's
 * policy says about media (plan 92, LA3).
 *
 * ── PLAYERS ────────────────────────────────────────────────────────────────
 * A school that keeps its films on a video service embeds that service's
 * player in a frame. The engine's policy refuses every frame from another
 * origin (`default-src 'self'`, no `frame-src`), so a page cannot. The owner
 * switches players on in Studio (`media.players`), from THIS list only: each
 * name stands for its player's own frame origins, written here, so a setting
 * can never put an origin the engine did not name into a policy.
 *
 * ── WHERE ──────────────────────────────────────────────────────────────────
 * Guest replies only: the pages of an app's customer side
 * (`/apps/<key>/[<surface>/]customer/…`, which a customer host's address is
 * served as). The dashboard, the staff side and every other reply keep their
 * policy as it is: a player is something customers watch.
 *
 * ── MEDIA ──────────────────────────────────────────────────────────────────
 * On the same pages, `media-src` names this server and the stores a signed
 * media link may send a player to (`routes/public/media.ts` hands an S3
 * store's films out by a minutes-long presigned address), and `blob:` for a
 * player that builds its stream in the page.
 *
 * ── A VIDEO SERVICE ────────────────────────────────────────────────────────
 * When the operator set one (`ADMINIUM_VIDEO_URL`), its origin goes into
 * `media-src` (a browser that plays HLS itself), `connect-src` (a player
 * that reads the playlists and pieces with fetch) and `img-src` (a film's
 * picture), on the same pages only. It comes from the operator's
 * environment, never from a setting a Studio admin can change.
 *
 * An app's staff pages gain it in `connect-src` alone: a lesson editor sends
 * its film straight to the service (`POST /video/uploads`), and plays none.
 */
import { MEDIA_PLAYER_KEYS, type MediaPlayerKey } from '@adminium/meta';
import { visitorCell } from '../demo/per-visitor.js';

/** Each player's frame origins: the only origins a setting can add to `frame-src`. */
export const MEDIA_PLAYER_ORIGINS: Readonly<Record<MediaPlayerKey, readonly string[]>> = {
  // The privacy-enhanced player: it sets no cookie until the film is played.
  youtube: ['https://www.youtube-nocookie.com'],
  vimeo: ['https://player.vimeo.com'],
  bunny: ['https://iframe.mediadelivery.net', 'https://player.mediadelivery.net'],
  mux: ['https://player.mux.com'],
  wistia: ['https://fast.wistia.net'],
  loom: ['https://www.loom.com'],
  cloudflare: ['https://iframe.videodelivery.net'],
};

/** The frame origins of the players switched on, each once; a name off the list adds nothing. */
export function playerOrigins(players: readonly string[]): string[] {
  const out = new Set<string>();
  for (const name of players) {
    if (!(MEDIA_PLAYER_KEYS as readonly string[]).includes(name)) continue;
    for (const origin of MEDIA_PLAYER_ORIGINS[name as MediaPlayerKey]) out.add(origin);
  }
  return [...out];
}

/** An app's customer page: the guest replies a player and a store's media are allowed on. */
const CUSTOMER_PAGE = /^\/apps\/[a-z][a-z0-9-]{1,79}\/(?:([a-z0-9][a-z0-9-]{0,62})\/)?customer(?:\/|$)/;

/** Whether a request's path is a page of an app's customer side (never its staff side). */
export function isCustomerPage(path: string): boolean {
  const found = CUSTOMER_PAGE.exec(path);
  return found !== null && found[1] !== 'staff' && found[1] !== 'customer';
}

/** An app's staff page: where an editor uploads a film from. */
const STAFF_PAGE = /^\/apps\/[a-z][a-z0-9-]{1,79}\/(?:([a-z0-9][a-z0-9-]{0,62})\/)?staff(?:\/|$)/;

/** Whether a request's path is a page of an app's staff side (never its customer side). */
export function isStaffPage(path: string): boolean {
  const found = STAFF_PAGE.exec(path);
  return found !== null && found[1] !== 'staff' && found[1] !== 'customer';
}

/** A policy with origins added to one directive, started from `base` when the policy has none. */
function withOrigins(policy: string, directive: string, base: string, origins: readonly string[]): string {
  const found = new RegExp(`(^|;\\s*)${directive}\\s([^;]*)`).exec(policy);
  if (found !== null) return policy.replace(found[0], `${found[0]} ${origins.join(' ')}`);
  return `${policy.replace(/;\s*$/, '')}; ${directive} ${base} ${origins.join(' ')}`;
}

/** A staff page's policy with the video service in `connect-src`, where a film is uploaded to. */
export function withVideoUpload(policy: string, video: readonly string[]): string {
  return video.length === 0 ? policy : withOrigins(policy, 'connect-src', "'self'", video);
}

/**
 * A customer page's policy with its players in `frame-src` and its stores in
 * `media-src`. A policy that already says either keeps what it says and gains
 * the origins; one that says neither gains both, starting from `'self'`.
 */
export function withMediaSources(policy: string, input: { frames: readonly string[]; media: readonly string[]; video?: readonly string[] }): string {
  let out = policy;
  const add = (directive: string, base: string, origins: readonly string[]) => {
    out = withOrigins(out, directive, base, origins);
  };
  const video = input.video ?? [];
  if (input.frames.length > 0) add('frame-src', "'self'", input.frames);
  add('media-src', "'self' blob:", [...input.media, ...video]);
  if (video.length > 0) {
    add('connect-src', "'self'", video);
    add('img-src', "'self'", video);
  }
  return out.replace(/\s+;/g, ';').replace(/\s{2,}/g, ' ').trim();
}

export interface MediaPolicy {
  /** The policy an app's page goes out with; any other path keeps its own. */
  apply: (path: string, policy: string) => Promise<string>;
}

/** Players and store origins, read at most every `ttlMs` (a setting changed shows within it). */
export function createMediaPolicy(deps: { players: () => Promise<readonly string[]>; storeOrigins: () => Promise<readonly string[]>; videoOrigin?: string | null; ttlMs?: number; now?: () => number }): MediaPolicy {
  const video = deps.videoOrigin === undefined || deps.videoOrigin === null ? [] : [deps.videoOrigin];
  const ttl = deps.ttlMs ?? 30_000;
  const now = deps.now ?? Date.now;
  const kept = visitorCell<{ at: number; frames: string[]; media: string[] } | null>(() => null);
  const read = async () => {
    if (kept.value !== null && now() - kept.value.at < ttl) return kept.value;
    const [players, stores] = await Promise.all([deps.players().catch(() => []), deps.storeOrigins().catch(() => [])]);
    const held = { at: now(), frames: playerOrigins(players), media: [...new Set(stores)] };
    kept.value = held;
    return held;
  };
  return {
    async apply(path, policy) {
      // The engine's page policy only: a reply with a policy of its own (a sandboxed skin file) keeps it whole.
      if (!policy.includes("default-src 'self'")) return policy;
      if (isStaffPage(path)) return withVideoUpload(policy, video);
      if (!isCustomerPage(path)) return policy;
      const { frames, media } = await read();
      return withMediaSources(policy, { frames, media, video });
    },
  };
}

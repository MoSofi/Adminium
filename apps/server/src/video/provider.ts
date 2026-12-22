// SPDX-License-Identifier: MIT
/**
 * `video-provider@1`: what this server asks of a streaming video service,
 * and the one implementation it ships, for Adminium Video.
 *
 * A school that keeps its films on such a service uploads them from the
 * browser straight to it, is told by a signed webhook when a film is ready,
 * and plays it by a playback id and a short token this server signs itself,
 * after its own gate said yes (`routes/public/media.ts`): no call to the
 * service per view. Mux and Cloudflare Stream have the same shape, so a
 * self-hoster can bring their own account behind this contract.
 *
 * ── THE SIGNING KEY ────────────────────────────────────────────────────────
 * Made once by this server (`POST /v1/signing-keys`): the service keeps the
 * public half and hands the private half over once. It is sealed in this
 * server's store (`video/service.ts`), so neither the service nor whoever
 * runs this server's hosting can make a token for a school's films.
 *
 * ── TOKENS ─────────────────────────────────────────────────────────────────
 * Small JWTs signed with Ed25519 (`alg: EdDSA`): `sub` the playback id,
 * `aud` `v` (the film) or `t` (its picture), `iat`, `exp`, and `viewer`, a
 * keyed hash of the person (never an address or a row id), for "sign out
 * everywhere" and the service's watched share. The token rides in the path
 * (`/hls/<playback id>/<token>/master.m3u8`), so every playlist and piece the
 * player reads carries it without the playlists being written again.
 */
import { createHmac, createPrivateKey, sign as signBytes, timingSafeEqual } from 'node:crypto';

/** The contract's name and version, as a manifest or a log says it. */
export const VIDEO_PROVIDER_CONTRACT = 'video-provider@1';

/** The webhook signature header: `t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.body">`. */
export const VIDEO_SIGNATURE_HEADER = 'adminium-video-signature';
/** How old a webhook's signature may be, either way, in seconds. */
export const VIDEO_WEBHOOK_TOLERANCE_S = 300;
/** How long a call to the service may take before it is given up. */
export const VIDEO_CALL_TIMEOUT_MS = 15_000;

export type ProviderAssetStatus = 'waiting' | 'preparing' | 'ready' | 'errored';

export interface ProviderAsset {
  id: string;
  status: ProviderAssetStatus;
  playbackId: string | null;
  durationS: number | null;
  /** What this server passed in: the `vid_` id of its own row. */
  passthrough: string | null;
  error: string | null;
}

export type ProviderEvent =
  | { type: 'asset.ready'; asset: ProviderAsset }
  | { type: 'asset.errored'; asset: ProviderAsset }
  | { type: 'asset.deleted'; assetId: string; passthrough: string | null; restorableUntil: string | null }
  | { type: 'asset.restored'; asset: ProviderAsset }
  | { type: 'usage.threshold'; metric: string; threshold: number; used: number; included: number; state: string | null };

export interface ProviderSigningKey {
  id: string;
  privateKeyPem: string;
}

export interface ProviderUpload {
  /** Where the browser PUTs the file: once, within the hour. */
  uploadUrl: string;
  assetId: string;
  expiresAt: string;
  /** The largest file it takes, when the service says. */
  maxBytes: number | null;
}

export interface VideoProvider {
  /** The service's name, kept on each film's row. */
  readonly id: string;
  /** The service's origin: the only one a customer page's policy adds for it. */
  readonly origin: string;
  createSigningKey(): Promise<ProviderSigningKey>;
  deleteSigningKey(keyId: string): Promise<void>;
  createUpload(input: { title?: string | undefined; passthrough: string; publicPlayback?: boolean }): Promise<ProviderUpload>;
  /** A film already somewhere the service can fetch (a presigned link): it pulls it. */
  createFromUrl(input: { url: string; title?: string | undefined; passthrough: string }): Promise<{ assetId: string }>;
  getAsset(assetId: string): Promise<ProviderAsset>;
  deleteAsset(assetId: string): Promise<void>;
  /** Made here, with no call to the service. */
  playback(playbackId: string, key: ProviderSigningKey, viewer: { id: string; expiresInS: number }, now?: number): { hlsUrl: string; thumbnailUrl: string; storyboardUrl: string };
  /** "Sign out everywhere": the service refuses this viewer's tokens made before now. */
  revokeViewer(viewerId: string): Promise<void>;
  /** Whether a webhook delivery's signature holds over these exact bytes, made within the tolerance. */
  verifyWebhook(rawBody: string, headers: Readonly<Record<string, string | undefined>>, now?: number): boolean;
  /** The event a webhook carries; null when its signature does not hold, or for an event this server does not act on. */
  parseWebhook(rawBody: string, headers: Readonly<Record<string, string | undefined>>, now?: number): ProviderEvent | null;
}

/** The service said no. `status` is its HTTP status, `code` its own word (`video_storage_full`, `spend_cap_reached`). */
export class VideoProviderError extends Error {
  override readonly name = 'VideoProviderError';
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null,
  ) {
    super(message);
  }
}

/** The service's refusals that mean the account's hours (or its cap) are used up for the month. */
export function hoursUsedUp(error: unknown): boolean {
  return error instanceof VideoProviderError && error.status === 402;
}

const json64 = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString('base64url');

/** A playback token: `sub` the playback id, `aud` `v` or `t`, valid `expiresInS` from `now`. */
export function signPlaybackToken(key: ProviderSigningKey, input: { playbackId: string; aud: 'v' | 't'; expiresInS: number; viewer: string }, now: number = Date.now()): string {
  const iat = Math.floor(now / 1000);
  const claims = { sub: input.playbackId, aud: input.aud, iat, exp: iat + Math.max(1, Math.floor(input.expiresInS)), viewer: input.viewer };
  const signingInput = `${json64({ alg: 'EdDSA', typ: 'JWT', kid: key.id })}.${json64(claims)}`;
  const signature = signBytes(null, Buffer.from(signingInput), createPrivateKey(key.privateKeyPem));
  return `${signingInput}.${signature.toString('base64url')}`;
}

/** Whether a webhook's signature header holds for this body, made within the tolerance. */
export function verifyVideoWebhook(secret: string, rawBody: string, header: string | undefined, now: number = Date.now()): boolean {
  if (header === undefined || header.length > 512) return false;
  const parts = new Map<string, string>();
  for (const pair of header.split(',')) {
    const at = pair.indexOf('=');
    if (at > 0) parts.set(pair.slice(0, at).trim(), pair.slice(at + 1).trim());
  }
  const t = Number(parts.get('t'));
  const given = parts.get('v1');
  if (!Number.isSafeInteger(t) || given === undefined || !/^[0-9a-f]{64}$/.test(given)) return false;
  if (Math.abs(now / 1000 - t) > VIDEO_WEBHOOK_TOLERANCE_S) return false;
  const expected = createHmac('sha256', secret).update(`${String(t)}.${rawBody}`).digest();
  return timingSafeEqual(expected, Buffer.from(given, 'hex'));
}

/** Signs a webhook body as the service does: for tests, and for a fake service. */
export function signVideoWebhook(secret: string, rawBody: string, now: number = Date.now()): string {
  const t = Math.floor(now / 1000);
  return `t=${String(t)},v1=${createHmac('sha256', secret).update(`${String(t)}.${rawBody}`).digest('hex')}`;
}

const text = (value: unknown, max: number): string | null => (typeof value === 'string' && value.length > 0 && value.length <= max ? value : null);
const STATUSES: readonly ProviderAssetStatus[] = ['waiting', 'preparing', 'ready', 'errored'];

function assetOf(raw: unknown): ProviderAsset | null {
  if (raw === null || typeof raw !== 'object') return null;
  const a = raw as Record<string, unknown>;
  const id = text(a['id'], 191);
  const status = STATUSES.find((one) => one === a['status']);
  if (id === null || status === undefined) return null;
  const duration = a['duration_s'];
  return {
    id,
    status,
    playbackId: text(a['playback_id'], 191),
    durationS: typeof duration === 'number' && Number.isFinite(duration) && duration >= 0 ? duration : null,
    passthrough: text(a['passthrough'], 500),
    error: text(a['error'], 2000),
  };
}

/** One event from a webhook body already checked; null for one this server does not act on. */
export function eventOf(rawBody: string): ProviderEvent | null {
  let event: unknown;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return null;
  }
  if (event === null || typeof event !== 'object') return null;
  const { type, data } = event as { type?: unknown; data?: unknown };
  const d = (data ?? {}) as Record<string, unknown>;
  switch (type) {
    case 'asset.ready':
    case 'asset.errored':
    case 'asset.restored': {
      const asset = assetOf(data);
      return asset === null ? null : { type, asset };
    }
    case 'asset.deleted': {
      const assetId = text(d['id'], 191);
      return assetId === null ? null : { type, assetId, passthrough: text(d['passthrough'], 500), restorableUntil: text(d['restorable_until'], 64) };
    }
    case 'usage.threshold': {
      const metric = text(d['metric'], 64);
      if (metric === null) return null;
      const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
      return { type, metric, threshold: num(d['threshold']), used: num(d['used']), included: num(d['included']), state: text(d['state'], 32) };
    }
    default:
      return null;
  }
}

export interface AdminiumVideoOptions {
  /** `ADMINIUM_VIDEO_URL`: the service's address, `https://media.adminium.app`. */
  baseUrl: string;
  /** `ADMINIUM_VIDEO_API_KEY`: this installation's key there. */
  apiKey: string;
  /** `ADMINIUM_VIDEO_WEBHOOK_SECRET`: what the service signs its webhooks with. */
  webhookSecret: string;
  fetchImpl?: typeof fetch;
}

/** Adminium Video (adminium-video, `media.adminium.app`) behind `video-provider@1`. */
export function adminiumVideoProvider(options: AdminiumVideoOptions): VideoProvider {
  const base = options.baseUrl.replace(/\/+$/, '');
  const origin = new URL(base).origin;
  const fetchImpl = options.fetchImpl ?? fetch;

  const call = async (method: string, path: string, body?: unknown): Promise<Record<string, unknown>> => {
    let res: Response;
    try {
      res = await fetchImpl(`${base}${path}`, {
        method,
        headers: { authorization: `Bearer ${options.apiKey}`, accept: 'application/json', ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        redirect: 'error',
        signal: AbortSignal.timeout(VIDEO_CALL_TIMEOUT_MS),
      });
    } catch (error) {
      throw new VideoProviderError(`The video service could not be reached (${error instanceof Error ? error.message : String(error)}).`, 503, null);
    }
    let parsed: unknown = null;
    try {
      parsed = await res.json();
    } catch {
      parsed = null;
    }
    const out = (parsed !== null && typeof parsed === 'object' ? parsed : {}) as Record<string, unknown>;
    if (!res.ok) {
      const error = (out['error'] ?? {}) as { code?: unknown; message?: unknown };
      const code = typeof error.code === 'string' ? error.code : null;
      throw new VideoProviderError(`The video service refused ${method} ${path.split('?')[0] ?? path}: ${String(res.status)}${code === null ? '' : ` ${code}`}`, res.status, code);
    }
    return out;
  };

  const asset = (raw: unknown): ProviderAsset => {
    const found = assetOf(raw);
    if (found === null) throw new VideoProviderError('The video service answered with no film.', 502, null);
    return found;
  };

  return {
    id: 'adminium-video',
    origin,

    async createSigningKey() {
      const out = await call('POST', '/v1/signing-keys');
      const id = text(out['id'], 191);
      const privateKeyPem = text(out['private_key'], 4000);
      if (id === null || privateKeyPem === null) throw new VideoProviderError('The video service answered with no signing key.', 502, null);
      return { id, privateKeyPem };
    },

    async deleteSigningKey(keyId) {
      await call('DELETE', `/v1/signing-keys/${encodeURIComponent(keyId)}`);
    },

    async createUpload(input) {
      const out = await call('POST', '/v1/uploads', { title: input.title, passthrough: input.passthrough, playback_policy: input.publicPlayback === true ? 'public' : 'signed' });
      const upload = (out['upload'] ?? {}) as Record<string, unknown>;
      const url = text(upload['url'], 4000);
      const expiresAt = text(upload['expires_at'], 64);
      if (url === null || expiresAt === null) throw new VideoProviderError('The video service answered with no upload address.', 502, null);
      const maxBytes = upload['max_bytes'];
      return { uploadUrl: url, assetId: asset(out['asset']).id, expiresAt, maxBytes: typeof maxBytes === 'number' && Number.isSafeInteger(maxBytes) ? maxBytes : null };
    },

    async createFromUrl(input) {
      const out = await call('POST', '/v1/assets', { input_url: input.url, title: input.title, passthrough: input.passthrough });
      return { assetId: asset(out['asset']).id };
    },

    async getAsset(assetId) {
      return asset((await call('GET', `/v1/assets/${encodeURIComponent(assetId)}`))['asset']);
    },

    async deleteAsset(assetId) {
      await call('DELETE', `/v1/assets/${encodeURIComponent(assetId)}`);
    },

    playback(playbackId, key, viewer, now = Date.now()) {
      const pid = encodeURIComponent(playbackId);
      const film = signPlaybackToken(key, { playbackId, aud: 'v', expiresInS: viewer.expiresInS, viewer: viewer.id }, now);
      return { hlsUrl: `${base}/hls/${pid}/${film}/master.m3u8`, thumbnailUrl: `${base}/thumb/${pid}/${film}/thumbnail.jpg`, storyboardUrl: `${base}/thumb/${pid}/${film}/storyboard.vtt` };
    },

    async revokeViewer(viewerId) {
      await call('POST', '/v1/revocations', { viewer: viewerId });
    },

    verifyWebhook(rawBody, headers, now = Date.now()) {
      return verifyVideoWebhook(options.webhookSecret, rawBody, headers[VIDEO_SIGNATURE_HEADER], now);
    },

    parseWebhook(rawBody, headers, now = Date.now()) {
      if (!verifyVideoWebhook(options.webhookSecret, rawBody, headers[VIDEO_SIGNATURE_HEADER], now)) return null;
      return eventOf(rawBody);
    },
  };
}

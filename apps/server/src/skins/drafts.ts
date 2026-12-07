// SPDX-License-Identifier: AGPL-3.0-only
/**
 * SKIN DRAFTS: a skin not yet packed, held in this server's memory so a
 * preview can wear it (the Designer's skin mode, an API-staged try).
 *
 * Nothing is stored: a restart forgets every draft, and a preview of one then
 * shows the shop's own look. Limits keep it from becoming a file host:
 *  - one draft per staff session and address: staging again replaces it;
 *  - each at most {@link DRAFT_MAX_BYTES}, only files a skin may carry;
 *  - all drafts together at most {@link DRAFTS_TOTAL_BYTES}, the least
 *    recently worn dropped first;
 *  - a draft no preview has worn for {@link DRAFT_IDLE_MS} is dropped (the
 *    preview cookie's own life).
 * A draft is served under the key `draft-<id>` and version
 * {@link DRAFT_VERSION}; its files are read from here, `no-store`.
 */
import { createHash, randomBytes } from 'node:crypto';

import { assetType, SIZE_CAPS } from '@adminium/skin-kit';

import type { SkinFiles } from './state.js';

declare module 'fastify' {
  interface FastifyInstance {
    /** Skins not yet packed, in memory, for a preview to wear (`skins/drafts.ts`). */
    skinDrafts: SkinDrafts;
  }
}

export const DRAFT_KEY_PREFIX = 'draft-';
export const DRAFT_VERSION = '0.0.0-draft';
export const DRAFT_MAX_BYTES = SIZE_CAPS.total;
export const DRAFTS_TOTAL_BYTES = 200 * 1024 * 1024;
export const DRAFT_IDLE_MS = 4 * 60 * 60_000;

export interface SkinDraft {
  id: string;
  appKey: string;
  /** Who staged it: one draft per session and address. */
  sessionId: string;
  address: string;
  files: ReadonlyMap<string, Buffer>;
  bytes: number;
  lastUsed: number;
}

export class DraftError extends Error {}

type StoreFiles = SkinFiles & { readVerifiedFile(key: string, version: string, relativePath: string): Promise<{ bytes: Buffer; sha256: string }> };

export interface SkinDrafts {
  /** Stage (or replace) the session's draft for an address. Throws `DraftError` saying what is wrong. */
  stage(input: { appKey: string; sessionId: string; address: string; files: ReadonlyMap<string, Buffer> }): SkinDraft;
  /** The package a draft stands for, or null when it is gone. Marks it worn. */
  packageOf(id: string, appKey: string): { key: string; version: string; document: unknown } | null;
  drop(id: string): void;
  /** Who staged a draft, or null when it is gone. */
  ownerOf(id: string): Pick<SkinDraft, 'appKey' | 'sessionId' | 'address' | 'bytes'> | null;
  /** The store's files, with a draft's read from here under its own key. */
  wrap(store: StoreFiles): StoreFiles;
  /** Bytes held in all. */
  size(): number;
  /** The newest draft a session staged for an address, or null. */
  latestOf(sessionId: string, address: string): string | null;
  /**
   * A frame of the Designer's skin preview on the preview's own address: a token its cookie carries, standing for a
   * session's drafts of one address (whichever is newest when a page is asked for), until {@link DRAFT_IDLE_MS}.
   */
  openFrame(frame: Omit<SkinFrame, 'expires'>): string;
  /** What a frame's token stands for, or null when it is unknown or old. */
  frameOf(token: string): SkinFrame | null;
  /** A session's frames of an address wear its drafts again, no built-in look: the look was copied. */
  wearDrafts(sessionId: string, address: string): void;
}

/** A framed skin preview: whose drafts, of which address, and who may hear what the frame reports. */
export interface SkinFrame {
  appKey: string;
  sessionId: string;
  address: string;
  /** The Designer's own origin: the one window the framed page reports to. */
  parentOrigin: string;
  /**
   * One of the app's built-in looks, worn by this frame alone in place of the drafts while the Designer copies it:
   * the shop's config served to this frame carries `look: <id>` and no skin. No other page or visitor sees it.
   */
  look?: string;
  expires: number;
}

/** The framed skin preview's helper, served on the preview's own address (`designer/skin/frame-script.ts`). */
export const SKIN_FRAME_SCRIPT = '/designer-preview/skin-frame.js';

/** The cookie a framed skin preview carries on the preview's own address. */
export const SKIN_FRAME_COOKIE = 'adminium_skin_frame';

export function createSkinDrafts(now: () => number = Date.now): SkinDrafts {
  const drafts = new Map<string, SkinDraft>();
  const frames = new Map<string, SkinFrame>();
  const total = () => [...drafts.values()].reduce((sum, d) => sum + d.bytes, 0);
  const sweep = () => {
    const at = now();
    for (const [id, draft] of drafts) if (draft.lastUsed + DRAFT_IDLE_MS <= at) drafts.delete(id);
  };
  const draftOfKey = (key: string): SkinDraft | null => {
    if (!key.startsWith(DRAFT_KEY_PREFIX)) return null;
    return drafts.get(key.slice(DRAFT_KEY_PREFIX.length)) ?? null;
  };
  const fileOf = (key: string, path: string): Buffer => {
    const draft = draftOfKey(key);
    const bytes = draft?.files.get(path);
    if (bytes === undefined) throw new DraftError('no such draft file');
    return bytes;
  };
  return {
    stage({ appKey, sessionId, address, files }) {
      sweep();
      if (!files.has('skin.json')) throw new DraftError('A draft needs its skin.json.');
      let bytes = 0;
      for (const [path, data] of files) {
        if (path !== 'skin.json' && (assetType(path) === null || path === 'manifest.json')) throw new DraftError(`"${path}" is not a file a skin may carry.`);
        bytes += data.byteLength;
      }
      if (files.size > SIZE_CAPS.files) throw new DraftError(`A draft carries up to ${String(SIZE_CAPS.files)} files.`);
      if (bytes > DRAFT_MAX_BYTES) throw new DraftError(`A draft is at most ${String(DRAFT_MAX_BYTES / 1024 / 1024)} MB.`);
      for (const [id, draft] of drafts) if (draft.sessionId === sessionId && draft.address === address) drafts.delete(id);
      const draft: SkinDraft = { id: randomBytes(18).toString('base64url'), appKey, sessionId, address, files: new Map(files), bytes, lastUsed: now() };
      drafts.set(draft.id, draft);
      // The least recently worn go first, never the one just staged.
      while (total() > DRAFTS_TOTAL_BYTES) {
        const oldest = [...drafts.values()].filter((d) => d.id !== draft.id).sort((a, b) => a.lastUsed - b.lastUsed)[0];
        if (oldest === undefined) break;
        drafts.delete(oldest.id);
      }
      return draft;
    },
    packageOf(id, appKey) {
      sweep();
      const draft = drafts.get(id);
      if (draft === undefined || draft.appKey !== appKey) return null;
      draft.lastUsed = now();
      let of: { app: string; contract: string } = { app: appKey, contract: '0.0' };
      try {
        const skin = JSON.parse(draft.files.get('skin.json')?.toString('utf8') ?? '') as { of?: { app?: unknown; contract?: unknown } };
        of = { app: String(skin.of?.app ?? appKey), contract: String(skin.of?.contract ?? '0.0') };
      } catch {
        // An unreadable skin.json is still the draft: its verdict says why.
      }
      const key = `${DRAFT_KEY_PREFIX}${id}`;
      const assets = [...draft.files.keys()].filter((p) => p !== 'skin.json').sort();
      return { key, version: DRAFT_VERSION, document: { key, version: DRAFT_VERSION, addOn: { skin: { of, data: 'skin.json', assets } } } };
    },
    drop(id) {
      drafts.delete(id);
    },
    ownerOf(id) {
      sweep();
      const draft = drafts.get(id);
      return draft === undefined ? null : { appKey: draft.appKey, sessionId: draft.sessionId, address: draft.address, bytes: draft.bytes };
    },
    wrap(store) {
      const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
      return {
        async readFile(key, version, path) {
          return key.startsWith(DRAFT_KEY_PREFIX) ? fileOf(key, path) : store.readFile(key, version, path);
        },
        async pinnedSha256(key, version, path) {
          return key.startsWith(DRAFT_KEY_PREFIX) ? sha(fileOf(key, path)) : store.pinnedSha256(key, version, path);
        },
        async readVerifiedFile(key, version, path) {
          if (!key.startsWith(DRAFT_KEY_PREFIX)) return store.readVerifiedFile(key, version, path);
          const bytes = fileOf(key, path);
          return { bytes, sha256: sha(bytes) };
        },
      };
    },
    size: total,
    latestOf(sessionId, address) {
      sweep();
      for (const draft of drafts.values()) if (draft.sessionId === sessionId && draft.address === address) return draft.id;
      return null;
    },
    openFrame(frame) {
      const at = now();
      for (const [token, held] of frames) if (held.expires <= at) frames.delete(token);
      // A server holds at most a few hundred frames: the oldest go first.
      while (frames.size >= 500) {
        const first = frames.keys().next().value;
        if (first === undefined) break;
        frames.delete(first);
      }
      const token = randomBytes(24).toString('base64url');
      frames.set(token, { ...frame, expires: at + DRAFT_IDLE_MS });
      return token;
    },
    frameOf(token) {
      const frame = frames.get(token);
      if (frame === undefined) return null;
      if (frame.expires <= now()) {
        frames.delete(token);
        return null;
      }
      return frame;
    },
    wearDrafts(sessionId, address) {
      for (const frame of frames.values()) if (frame.sessionId === sessionId && frame.address === address) delete frame.look;
    },
  };
}

/** The framed skin preview a request's cookies name (`cookie` is its header), or null. Where it came in is the caller's to check. */
export function skinFrameOfCookies(drafts: SkinDrafts, cookie: string | string[] | undefined): SkinFrame | null {
  if (typeof cookie !== 'string') return null;
  for (const part of cookie.split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === SKIN_FRAME_COOKIE) {
      const token = part.slice(at + 1).trim();
      return token === '' ? null : drafts.frameOf(token);
    }
  }
  return null;
}

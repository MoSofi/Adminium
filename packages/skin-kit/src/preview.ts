// SPDX-License-Identifier: MIT
/**
 * THE LOOK'S PREVIEW, BETWEEN AN APP'S STAFF SIDE AND A CUSTOMER TAB IT
 * OPENED.
 *
 * Preview on a Look screen opens the customer side in a new tab with the
 * owner's unsaved values, marked "Preview: not live". The values never leave
 * the owner's browser and never reach a shopper:
 *
 *   - The tab is opened at the customer side's own address with a fragment
 *     naming a one-time number (`#look-preview=<nonce>`): a fragment is never
 *     sent to a server, and it carries no value.
 *   - The customer tab, opened by the staff page, asks its opener for the
 *     values (`<prefix>-ready`, with the number). The staff side answers only
 *     that tab (the window it opened), only at the customer side's origin,
 *     and only for a number it gave out, once; the customer side takes them
 *     only from its opener, only from an origin it trusts (from its served
 *     config, never from the address), only with its number.
 *   - Every value is read through the app's own checkers, the same ones the
 *     saved row goes through (a hex colour, an allowed face, a checked link,
 *     the Markdown subset): a column that fails is left as saved. Anything
 *     else is ignored.
 *   - The values live in that tab's memory only: nothing is stored, sent to
 *     a server or written to the address. Reloading asks again; a shopper
 *     opening the same address has no opener and sees the live shop.
 *   - "Make it live" in the tab asks the staff side to save
 *     (`<prefix>-live`); it saves as its own button does and says so
 *     (`<prefix>-saved`).
 *
 * Browser (both sides); `readPreviewMessage` is pure.
 */

/** The fragment a preview tab is opened with. */
export const PREVIEW_FRAGMENT = /^#look-preview=([A-Za-z0-9_-]{16,64})$/;
const NONCE = /^[A-Za-z0-9_-]{16,64}$/;

/** A plain value a preview carries. */
export type PreviewValue = string | number | boolean | null;
/** A row of one of a Look screen's lists: plain values only. */
export type PreviewRow = Record<string, PreviewValue>;

/** A picture the owner uploaded but hasn't made live (kit 1.2): its bytes, sent to the preview tab only. */
export interface PreviewPicture {
  type: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/avif';
  bytes: ArrayBuffer;
}

/** The unsaved look: its settings columns, and its lists. */
export interface PreviewValues {
  settings: Record<string, string | boolean | null>;
  lists: Record<string, PreviewRow[]>;
  /**
   * Kit 1.2: pictures not yet written, by the settings column they will fill. The tab shows each through an
   * object URL (`pictureUrls`), made in its own memory; nothing is uploaded or stored.
   */
  pictures?: Record<string, PreviewPicture>;
  /** Filled by `startPreview` for the app: each picture's object URL, by column. */
  pictureUrls?: Record<string, string>;
}

/** The most a preview picture may weigh. */
export const PREVIEW_PICTURE_MAX = 4 * 1024 * 1024;

/** The picture type its first bytes say, or null when they are no picture a preview takes. */
export function pictureTypeOf(bytes: ArrayBuffer): PreviewPicture['type'] | null {
  const b = new Uint8Array(bytes, 0, Math.min(16, bytes.byteLength));
  const at = (i: number, ...xs: number[]) => xs.every((x, k) => b[i + k] === x);
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
  if (at(4, 0x66, 0x74, 0x79, 0x70) && (at(8, 0x61, 0x76, 0x69, 0x66) || at(8, 0x61, 0x76, 0x69, 0x73))) return 'image/avif';
  return null;
}

/**
 * What the preview may carry, and how each value is checked: a checker per
 * settings column (true keeps the value), and a list's row checker.
 */
export interface PreviewShape {
  /** The messages' kind prefix (`maker-look-preview`): one per app. */
  prefix: string;
  columns: Readonly<Record<string, (value: string | boolean | null) => boolean>>;
  lists?: Readonly<Record<string, { max?: number; row?: (row: PreviewRow) => boolean }>>;
  /** Kit 1.2: the settings columns a preview may fill with an unsaved picture, and how much each may weigh. */
  pictures?: Readonly<Record<string, { maxBytes?: number }>>;
}

export type PreviewMessage =
  | { kind: 'ready'; nonce: string }
  | { kind: 'values'; nonce: string; values: PreviewValues }
  | { kind: 'live'; nonce: string }
  | { kind: 'saved'; nonce: string; ok: boolean };

/** A preview's one-time number, from the fragment the tab was opened with; null for any other address. */
export function previewNonceOf(hash: string): string | null {
  return PREVIEW_FRAGMENT.exec(hash)?.[1] ?? null;
}

const plain = (v: unknown): v is PreviewValue => v === null || typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v)) || typeof v === 'boolean';
const isRecord = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

function rowsOf(value: unknown, spec: { max?: number; row?: (row: PreviewRow) => boolean }): PreviewRow[] | null {
  if (!Array.isArray(value) || value.length > (spec.max ?? 50)) return null;
  const out: PreviewRow[] = [];
  for (const row of value) {
    if (!isRecord(row)) return null;
    const entries = Object.entries(row);
    if (entries.length > 10 || !entries.every(([k, v]) => /^[a-z][a-z0-9_]{0,63}$/.test(k) && plain(v) && (typeof v !== 'string' || v.length <= 2000))) return null;
    const kept = Object.fromEntries(entries) as PreviewRow;
    if (spec.row === undefined || spec.row(kept)) out.push(kept);
  }
  return out;
}

/** The message names an app's prefix gives. */
export function previewKinds(prefix: string): Record<PreviewMessage['kind'], string> {
  return { ready: `${prefix}-ready`, values: prefix, live: `${prefix}-live`, saved: `${prefix}-saved` };
}

/**
 * A preview message, read strictly: its kind, its number, and for the values
 * only the columns and lists the shape names, each through its checker.
 */
export function readPreviewMessage(data: unknown, shape: PreviewShape): PreviewMessage | null {
  if (!isRecord(data)) return null;
  const nonce = data['nonce'];
  if (typeof nonce !== 'string' || !NONCE.test(nonce)) return null;
  const kinds = previewKinds(shape.prefix);
  switch (data['kind']) {
    case kinds.ready:
      return { kind: 'ready', nonce };
    case kinds.live:
      return { kind: 'live', nonce };
    case kinds.saved:
      return { kind: 'saved', nonce, ok: data['ok'] === true };
    case kinds.values: {
      const values = data['values'];
      if (!isRecord(values) || !isRecord(values['settings'])) return null;
      const raw = values['settings'];
      const settings: PreviewValues['settings'] = {};
      for (const [column, check] of Object.entries(shape.columns)) {
        if (!Object.hasOwn(raw, column)) continue;
        const value = raw[column] as unknown;
        if (value !== null && typeof value !== 'string' && typeof value !== 'boolean') return null;
        if (typeof value === 'string' && value.length > 2000) return null;
        if (check(value)) settings[column] = value;
      }
      const lists: PreviewValues['lists'] = {};
      // Lists under `lists`, or (as the first app wrote them) beside `settings`.
      const rawLists = isRecord(values['lists']) ? values['lists'] : {};
      for (const [name, spec] of Object.entries(shape.lists ?? {})) {
        const given = Object.hasOwn(rawLists, name) ? rawLists[name] : name !== 'settings' && name !== 'lists' && Object.hasOwn(values, name) ? values[name] : undefined;
        if (given === undefined) continue;
        const rows = rowsOf(given, spec);
        if (rows === null) return null;
        lists[name] = rows;
      }
      const pictures: Record<string, PreviewPicture> = {};
      const rawPictures = isRecord(values['pictures']) ? values['pictures'] : {};
      for (const [column, spec] of Object.entries(shape.pictures ?? {})) {
        const given = Object.hasOwn(rawPictures, column) ? rawPictures[column] : undefined;
        if (given === undefined) continue;
        const bytes = isRecord(given) ? given['bytes'] : undefined;
        if (!(bytes instanceof ArrayBuffer) || bytes.byteLength === 0 || bytes.byteLength > Math.min(spec.maxBytes ?? PREVIEW_PICTURE_MAX, PREVIEW_PICTURE_MAX)) return null;
        // The bytes say what they are: a type that doesn't match them (an SVG, a page) is refused.
        const type = pictureTypeOf(bytes);
        if (type === null || (given as Record<string, unknown>)['type'] !== type) return null;
        pictures[column] = { type, bytes };
      }
      return { kind: 'values', nonce, values: { settings, lists, ...(Object.keys(pictures).length > 0 ? { pictures } : {}) } };
    }
    default:
      return null;
  }
}

/** The window a preview tab runs in, as much of it as the handshake needs. */
export interface PreviewWindow {
  location: { hash: string };
  opener: { postMessage(message: unknown, targetOrigin: string): void } | null;
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  removeEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
}

export interface PreviewTab {
  /** Stop listening. */
  stop: () => void;
  /** "Make it live": ask the staff side to save. */
  askLive: () => void;
}

/**
 * The customer side: listen for the staff side's values when this tab is a
 * preview it opened. Only from the window that opened it, only from the
 * origins given (the customer side's own and the staff side's, from the
 * served config), only with the tab's number. Null when this tab is no
 * preview (no number, or no opener).
 *
 * `hash` is the fragment the page OPENED with: read it before the app's own
 * router rewrites the address.
 */
export function startPreview(
  shape: PreviewShape,
  handlers: {
    origins: readonly string[];
    onValues: (values: PreviewValues) => void;
    onSaved?: (ok: boolean) => void;
    /** Make and drop an object URL (the browser's own by default). */
    objectUrl?: { create: (blob: Blob) => string; revoke: (url: string) => void };
  },
  win: PreviewWindow = globalThis as unknown as PreviewWindow,
  hash: string = win.location.hash,
): PreviewTab | null {
  const nonce = previewNonceOf(hash);
  const opener = win.opener;
  if (nonce === null || opener === null || opener === undefined) return null;
  const trusted = [...new Set(handlers.origins.filter((o) => /^https?:\/\/[^/\s]+$/.test(o)))];
  if (trusted.length === 0) return null;
  const kinds = previewKinds(shape.prefix);
  const urls = handlers.objectUrl ?? { create: (blob: Blob) => URL.createObjectURL(blob), revoke: (url: string) => URL.revokeObjectURL(url) };
  let made: string[] = [];
  const dropUrls = () => {
    for (const url of made) urls.revoke(url);
    made = [];
  };
  const onMessage = (event: MessageEvent) => {
    if (event.source !== (opener as unknown) || !trusted.includes(event.origin)) return;
    const message = readPreviewMessage(event.data, shape);
    if (message === null || message.nonce !== nonce) return;
    if (message.kind === 'values') {
      dropUrls();
      const pictureUrls: Record<string, string> = {};
      for (const [column, picture] of Object.entries(message.values.pictures ?? {})) {
        const url = urls.create(new Blob([picture.bytes], { type: picture.type }));
        made.push(url);
        pictureUrls[column] = url;
      }
      handlers.onValues(Object.keys(pictureUrls).length > 0 ? { ...message.values, pictureUrls } : message.values);
    }
    else if (message.kind === 'saved') handlers.onSaved?.(message.ok);
  };
  win.addEventListener('message', onMessage);
  const ask = (kind: string) => {
    for (const origin of trusted) opener.postMessage({ kind, nonce }, origin);
  };
  let stopped = false;
  ask(kinds.ready);
  return {
    stop: () => {
      stopped = true;
      dropUrls();
      win.removeEventListener('message', onMessage);
    },
    askLive: () => {
      if (!stopped) ask(kinds.live);
    },
  };
}

/** A new one-time number: 24 random bytes, base64url (32 characters). */
export function newPreviewNonce(): string {
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The staff window, as much of it as the handshake needs. */
export interface PreviewHostWindow {
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  removeEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
}

interface Tab {
  win: { postMessage(message: unknown, targetOrigin: string): void; closed?: boolean };
  nonce: string;
}

export interface PreviewHost {
  /** A fresh one-time number for the next Preview link (`#look-preview=<nonce>`); each is answered once. */
  issue: () => string;
  /** Send the current values to every open preview tab (call when the owner changes something). */
  push: () => void;
  /** Stop listening. */
  stop: () => void;
}

/**
 * The staff side: answer the preview tabs this page opened. A tab is taken
 * on its first `ready` with a number this page issued (the number is then
 * spent), only from the customer side's origin and never from this window;
 * after that it is answered by its window and number only.
 */
export function createPreviewHost(
  shape: PreviewShape,
  options: { shopOrigin: string; values: () => PreviewValues | null; makeLive: () => Promise<boolean>; newNonce?: () => string },
  win: PreviewHostWindow = globalThis as unknown as PreviewHostWindow,
): PreviewHost {
  const issued = new Set<string>();
  let tabs: Tab[] = [];
  const kinds = previewKinds(shape.prefix);
  const post = (tab: Tab, message: unknown) => tab.win.postMessage(message, options.shopOrigin);
  const onMessage = (event: MessageEvent) => {
    if (event.origin !== options.shopOrigin || event.source === null || event.source === (win as unknown)) return;
    const message = readPreviewMessage(event.data, shape);
    if (message === null) return;
    let tab = tabs.find((x) => x.win === (event.source as unknown) && x.nonce === message.nonce);
    if (tab === undefined && message.kind === 'ready' && issued.has(message.nonce)) {
      issued.delete(message.nonce);
      tab = { win: event.source as unknown as Tab['win'], nonce: message.nonce };
      tabs.push(tab);
    }
    if (tab === undefined) return;
    const found = tab;
    if (message.kind === 'ready') {
      const values = options.values();
      if (values !== null) post(found, { kind: kinds.values, nonce: found.nonce, values });
    } else if (message.kind === 'live') {
      void options.makeLive().then(
        (ok) => post(found, { kind: kinds.saved, nonce: found.nonce, ok }),
        () => post(found, { kind: kinds.saved, nonce: found.nonce, ok: false }),
      );
    }
  };
  win.addEventListener('message', onMessage);
  return {
    issue: () => {
      const nonce = (options.newNonce ?? newPreviewNonce)();
      issued.add(nonce);
      return nonce;
    },
    push: () => {
      tabs = tabs.filter((tab) => tab.win.closed !== true);
      const values = options.values();
      if (values === null) return;
      for (const tab of tabs) post(tab, { kind: kinds.values, nonce: tab.nonce, values });
    },
    stop: () => win.removeEventListener('message', onMessage),
  };
}

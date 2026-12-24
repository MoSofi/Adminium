// SPDX-License-Identifier: MIT
/**
 * A STAFF SIDE'S START, with a signal or without one.
 *
 * An app whose manifest says `offline` starts here instead of at
 * `loadStaffConfig`: with a signal it is the same document, and the side's
 * worker, frame and rows are kept for the next time; without one, the frame
 * kept last answers in its place, until its time is over.
 *
 * What is kept of the document is the least the screens are drawn with: ids,
 * the tables' names, the venue's zone and money, the person's name and what
 * they may do. Never their address, the token their writes carry, a browser
 * key, or a setting the app did not name.
 */
import { endsKept, openFrame, phoneKept, type KeptStore } from './kept.js';
import { openOfflinePage, type OfflinePage } from './page.js';
import type { renewOffline } from './worker.js';
import { configBase, parseStaffConfig } from '../staff/config.js';
import { isSameOriginPath } from '../staff/session.js';

type Doc = Record<string, unknown>;

export type StaffOpening =
  /** The server answered. `page` keeps this side on the phone; null when nothing here opens without a signal. */
  | { state: 'live'; document: Doc; folder: string; page: OfflinePage | null }
  /** No signal: the document as it was kept, `asOf` when. The screens say so, and only the routes that say `offline` open. */
  | { state: 'kept'; document: Doc; folder: string; page: OfflinePage; asOf: Date }
  /** The server answered, and not to this person: "Sign in again". What was kept is gone; saves that wait stay. */
  | { state: 'refused'; folder: string; status: number }
  /** Nothing was heard and nothing is kept. */
  | { state: 'none'; folder: string };

export interface OpenStaffOptions {
  /** The base the app was built with (`/apps/<key>/staff/`). */
  base: string;
  /** `location.pathname`. */
  pathname: string;
  /** The phone's own clock. */
  now: () => Date;
  /** The app's settings its kept screens are drawn with, by name. None is kept unasked. */
  settings?: readonly string[];
  /** Whether saves still wait to be sent (`queue.busy()`): a newer version of the page waits for them. */
  held?: () => boolean;
  fetch?: typeof fetch;
  /** How long to wait for the server before the kept side opens (ms). */
  wait?: number;
  store?: KeptStore;
  renew?: typeof renewOffline;
}

/** The fields of the document a kept side is drawn with. */
const KEPT_FIELDS = ['connectionId', 'installId', 'slug', 'appName', 'tables', 'sharedTables', 'timezone', 'timezoneSource', 'serverTimezone', 'currency', 'access', 'modules', 'locale', 'dir', 'theme', 'kit', 'offline', 'translations', 'languages'] as const;
/** The server's own word that the app or this side is switched off: an answer, not a lost signal. */
const SWITCHED_OFF = new Set(['APP_DISABLED', 'SURFACE_OFF']);

interface KeptDocument {
  document: Doc;
  /** How far the server's clock was from the phone's (ms). */
  ahead: number;
}

function frameOf(doc: Doc, settings: readonly string[], at: Date): KeptDocument {
  const kept: Doc = Object.fromEntries(KEPT_FIELDS.filter((field) => doc[field] !== undefined).map((field) => [field, doc[field]]));
  const user = doc['user'] as { id?: unknown; name?: unknown } | undefined;
  kept['user'] = { id: user?.id, name: user?.name };
  const all = (doc['settings'] ?? {}) as Doc;
  kept['settings'] = Object.fromEntries(settings.filter((name) => all[name] !== undefined).map((name) => [name, all[name]]));
  const said = typeof doc['now'] === 'string' ? new Date(doc['now']).getTime() : NaN;
  return { document: kept, ahead: Number.isNaN(said) ? 0 : said - at.getTime() };
}

export async function openStaff(options: OpenStaffOptions): Promise<StaffOpening> {
  const folder = configBase(options.base, options.pathname);
  const store = options.store ?? phoneKept();
  if (!isSameOriginPath(folder)) return { state: 'none', folder };
  const send = options.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init));

  const pageOf = (doc: Doc): OfflinePage | null => {
    const config = parseStaffConfig(doc);
    if (config === null || config.offline === null || config.user === null || config.connectionId === null) return null;
    const at = options.now();
    return openOfflinePage({
      owner: { scope: folder, page: 'side', connection: config.connectionId, person: config.user.id },
      limits: { hours: config.offline.hours, rows: config.offline.rows },
      frame: () => frameOf(doc, options.settings ?? [], at),
      now: options.now,
      store,
      ...(options.held === undefined ? {} : { held: options.held }),
      ...(options.renew === undefined ? {} : { renew: options.renew }),
      ...(options.wait === undefined ? {} : { wait: options.wait }),
    });
  };
  const kept = async (): Promise<StaffOpening> => {
    const frame = await openFrame(folder, 'side', options.now(), store);
    const held = frame?.data as KeptDocument | undefined;
    if (frame === null || held === undefined) return { state: 'none', folder };
    const document = { ...held.document, now: new Date(options.now().getTime() + held.ahead).toISOString() };
    const page = pageOf(document);
    return page === null ? { state: 'none', folder } : { state: 'kept', document, folder, page, asOf: new Date(frame.at) };
  };
  /** This side's rows and frame gone, whoever they were for; what waits to be sent is another store. */
  const refused = async (status: number): Promise<StaffOpening> => {
    await store
      .change((held) => ({ held: { rows: held.rows.filter((one) => one.scope !== folder), frames: held.frames.filter((one) => one.scope !== folder) }, answer: undefined }))
      .catch(() => undefined);
    return { state: 'refused', folder, status };
  };

  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), options.wait ?? 4_000);
  try {
    const res = await send(`${folder}surface-config.json`, { cache: 'no-store', credentials: 'same-origin', signal: stop.signal });
    const doc: unknown = await res.json().catch(() => null);
    if (endsKept(res)) return await refused(res.status);
    if (!res.ok) {
      const code = (doc as { error?: { code?: unknown } } | null)?.error?.code;
      return typeof code === 'string' && SWITCHED_OFF.has(code) ? await refused(res.status) : await kept();
    }
    if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) return await kept();
    const page = pageOf(doc as Doc);
    // The switch is off, or the side says `offline` no more: what an earlier day kept goes with it.
    if (page === null) await refused(200);
    else void page.renew();
    return { state: 'live', document: doc as Doc, folder, page };
  } catch {
    return await kept();
  } finally {
    clearTimeout(timer);
  }
}

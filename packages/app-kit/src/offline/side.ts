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
 *
 * A side that opened from the phone may send nothing before it knows who is
 * signed in now: `token()` asks the server for the document again and gives
 * the token only when it names the same person, install and connection.
 */
import { endsKept, keepOnly, keepWhere, openFrame, phoneKept, type KeptStore } from './kept.js';
import { openOfflinePage, type OfflinePage } from './page.js';
import { leaveOffline, type renewOffline } from './worker.js';
import { configBase, parseStaffConfig } from '../staff/config.js';
import { isSameOriginPath, SessionPortError } from '../staff/session.js';

type Doc = Record<string, unknown>;

export type StaffOpening =
  /** The server answered. `page` keeps this side on the phone; null when nothing here opens without a signal. */
  | { state: 'live'; document: Doc; folder: string; page: OfflinePage | null; token: () => Promise<string | null> }
  /** No signal: the document as it was kept, `asOf` when. The screens say so, and only the routes that say `offline` open. */
  | { state: 'kept'; document: Doc; folder: string; page: OfflinePage; asOf: Date; token: () => Promise<string | null> }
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

/** How long `token()` waits for the server (ms). */
const TOKEN_WAIT = 10_000;
/** Nothing was heard back. The queue reads the name: the line waits. */
class LostReply extends Error {
  override readonly name = 'LostReply';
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
  // Said to be missing, not left out: whoever sends for this document must ask first (`token`).
  kept['csrfToken'] = '';
  return { document: kept, ahead: Number.isNaN(said) ? 0 : said - at.getTime() };
}

export async function openStaff(options: OpenStaffOptions): Promise<StaffOpening> {
  const folder = configBase(options.base, options.pathname);
  const store = options.store ?? phoneKept();
  if (!isSameOriginPath(folder)) return { state: 'none', folder };
  const send = options.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init));

  const pageOf = (doc: Doc, fromPhone = false): OfflinePage | null => {
    const config = parseStaffConfig(doc);
    if (config === null || config.offline === null || config.user === null || config.connectionId === null) return null;
    const at = options.now();
    return openOfflinePage({
      owner: { scope: folder, page: 'side', install: config.installId ?? '', connection: config.connectionId, person: config.user.id },
      limits: { hours: config.offline.hours, rows: config.offline.rows },
      reads: config.offline.reads,
      frame: () => frameOf(doc, options.settings ?? [], at),
      now: options.now,
      store,
      fromPhone,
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
    const page = pageOf(document, true);
    return page === null ? { state: 'none', folder } : { state: 'kept', document, folder, page, asOf: new Date(frame.at), token: tokenFor(document) };
  };
  /** This side's rows, frame and files gone, whoever they were for; what waits to be sent is another store. */
  const refused = async (status: number): Promise<StaffOpening> => {
    await keepWhere((one) => one.scope !== folder, store);
    void leaveOffline(folder);
    return { state: 'refused', folder, status };
  };

  /** What the server says of this side now: its document, its no, or null when nothing was heard. */
  const ask = async (ms: number): Promise<{ document: Doc } | { status: number; code: string } | null> => {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), ms);
    try {
      const res = await send(`${folder}surface-config.json`, { cache: 'no-store', credentials: 'same-origin', signal: stop.signal });
      const doc: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const code = (doc as { error?: { code?: unknown } } | null)?.error?.code;
        return typeof code === 'string' && (endsKept({ status: res.status, code }) || SWITCHED_OFF.has(code)) ? { status: res.status, code } : null;
      }
      return doc === null || typeof doc !== 'object' || Array.isArray(doc) ? null : { document: doc as Doc };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };
  /** The token of the person `drawn` is for, asked now; refused when the server names another person, install or connection. */
  const tokenFor = (drawn: Doc) => async (): Promise<string | null> => {
    const now = await ask(TOKEN_WAIT);
    if (now === null) throw new LostReply('Not heard from the server yet.');
    if ('status' in now) {
      await refused(now.status);
      throw new SessionPortError('The server knows this person no more.', now.status, now.code);
    }
    const [was, is] = [parseStaffConfig(drawn), parseStaffConfig(now.document)];
    if (was?.user == null || was.user.id !== is?.user?.id || was.installId !== is.installId || was.connectionId !== is.connectionId) {
      await keepOnly(is?.user?.id ?? '', store);
      throw new SessionPortError('Somebody else is signed in on this browser now.', 401, 'UNAUTHENTICATED');
    }
    return is.csrfToken;
  };

  const heard = await ask(options.wait ?? 4_000);
  if (heard === null) return await kept();
  if ('status' in heard) return await refused(heard.status);
  const { document } = heard;
  const page = pageOf(document);
  // The switch is off, or the side says `offline` no more: what an earlier day kept goes with it.
  if (page === null) await refused(200);
  else void page.renew();
  return { state: 'live', document, folder, page, token: tokenFor(document) };
}

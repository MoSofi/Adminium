// SPDX-License-Identifier: MIT
/**
 * The same-origin transport: an app served by Adminium, reading through the
 * signed-in person's own session instead of a publishable key.
 *
 * A standalone build talks to Adminium's public API with a key, which consults
 * no roles and reaches only what a scope allows: right for a shop's customers,
 * wrong for staff screens that read every customer's records. Served at
 * Adminium's own origin under `/apps/<key>/staff/`, the browser already holds
 * the session cookie, so this reads `/api/v1/data/:connectionId/:table` as the
 * dashboard does: same session, same roles, no key, no CORS.
 *
 * Three facts about the wire:
 *
 * 1. CSRF has two legs. The origin leg passes for free here (same origin is
 *    the point). The other is a session-bound token from `GET /api/v1/bootstrap`
 *    (or the staff config), echoed in `x-adminium-csrf` on every write. Reads
 *    never carry it.
 * 2. `limit` caps at 200 on the data route, so paging is not optional.
 * 3. `credentials: 'same-origin'` is always sent, and every path must be one
 *    on this origin: this transport is never used cross-origin.
 *
 * The tenant's timezone comes from the connection (or the staff config), never
 * from the reader's clock. No zone means the server's own zone, flagged, or
 * UTC from a server too old to say; see `config()`.
 */
import type { ListOptions, SnapshotPort } from './snapshot-port.js';

/**
 * Ref name to table name. Passed in by the app, because it is the only part of
 * this transport that differs between apps.
 */
export type TableOfRef = Readonly<Record<string, string>>;

/** The CSRF token's header. */
const CSRF_HEADER = 'x-adminium-csrf';

/**
 * Which install of the app a call is from. One app may be installed once per
 * database; each install's sides are served a config naming its own
 * `installId`, and every call says it back so the server acts on that install
 * (add-on routes included).
 */
export const INSTALL_HEADER = 'x-adminium-install';

/**
 * Whose call this is: `<person>[;<install>[;<connection>]]`. The server
 * refuses it with a 401 when somebody else is signed in on this browser by
 * then, or the install is gone or on another database, so what one person kept on a phone is never
 * read or written as another. From Adminium 0.4.17; an older one ignores it.
 */
export const ACTING_HEADER = 'x-adminium-as';
export const actingAs = (person: string, installId?: string | null, connectionId?: string | null): string => (installId ? `${person};${installId}${connectionId ? `;${connectionId}` : ''}` : person);

/** The data route's `limit` maximum. */
const PAGE_MAX = 200;

/** The write methods the dashboard's routes take. */
export type WriteMethod = 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface SessionPortOptions {
  /** Ref to table. See {@link TableOfRef}. */
  tableOfRef: TableOfRef;
  /** Overrides the connection's timezone, for a deployment that knows better; leave it out and the connection decides. */
  timezone?: string;
  /** Overrides the connection's currency. */
  currency?: string | null;
  /**
   * Which connection holds the app's tables. Discovered from
   * `GET /api/v1/connections` when omitted, which is right for a single
   * connection and refused as ambiguous when there are several.
   */
  connectionId?: string | undefined;
  /**
   * This install's id, from the staff config. Sent as {@link INSTALL_HEADER}
   * on every call when present; absent or empty (an Adminium older than
   * installs per database), nothing is sent.
   */
  installId?: string | null | undefined;
  /**
   * The person the screens were drawn for (`document.user.id`). Named, every
   * call says it is theirs (`ACTING_HEADER`) and no token of anybody else's is
   * taken: a page that opened from the phone (`openStaff`) must name them.
   */
  person?: string;
  /**
   * The staff config's own facts, when the screens were served one: the
   * person's token and the venue's zone and money. With a token and a
   * `connectionId` the transport reads neither the dashboard's bootstrap nor
   * its connections list, which a screens-only person may read neither of.
   */
  staff?: {
    csrfToken: string | null;
    timezone?: string | null;
    timezoneSource?: string | null;
    serverTimezone?: string | null;
    currency?: string | null;
  };
  /** A fresh token after `CSRF_FAILED`: the staff config again, for screens booted from it. */
  refreshToken?: () => Promise<string | null>;
  /** Test seam. */
  fetchImpl?: typeof fetch;
  /** Test seam: how a read waits out a rate limit. */
  sleep?: (ms: number) => Promise<void>;
}

/** How long one request may take when its caller gives it a deadline (a door's scans, a payment). */
export interface CallOptions {
  /** Past this many milliseconds the request is given up and answers {@link NoAnswerError}. */
  deadlineMs?: number;
}

/** A write's options: a deadline, and headers of its own (a write that says which fields to keep). */
export interface MutateOptions extends CallOptions {
  headers?: Record<string, string>;
}

/**
 * No answer in time. Venue Wi-Fi that stays joined but drops packets never
 * fails a request, it hangs. A request given a deadline is abandoned when it
 * passes and says so with this: not a refusal (Adminium said nothing), so a
 * caller reads it as a lost connection. A write abandoned this way may still
 * have landed; the caller's own retry rule settles that.
 */
export class NoAnswerError extends Error {
  constructor(ms: number) {
    super(`No answer from Adminium within ${String(Math.round(ms / 1000))} s.`);
    this.name = 'NoAnswerError';
  }
}

/** Whether a refusal says the session is over: the person must sign in again before anything is taken. */
const sessionOver = (status: number, code: string | undefined): boolean =>
  status === 401 && (code === undefined || code === 'UNAUTHENTICATED' || code === 'SESSION_EXPIRED');

/*
 * A read refused for rate is read again. Adminium answers 429 before it runs
 * anything, so repeating a GET is safe, and screens opening need a burst of
 * them. Twice, after what `Retry-After` asks (capped), then the refusal
 * stands. A write is never repeated here: the person sees it refused and
 * decides.
 */
const RATE_RETRIES = 2;
const RATE_WAIT_CAP_MS = 30_000;
const RATE_WAIT_DEFAULT_MS = 5_000;

/** `Retry-After` in seconds, as milliseconds, uncapped; null when it says nothing usable. */
export function retryAfterMs(retryAfter: string | null): number | null {
  const seconds = retryAfter === null || retryAfter.trim() === '' ? Number.NaN : Number(retryAfter);
  return !Number.isFinite(seconds) || seconds < 0 ? null : Math.ceil(seconds * 1000);
}

/** How long a 429 asks to wait, from `Retry-After` in seconds, capped; a default when it says nothing usable. */
export function rateLimitWait(retryAfter: string | null): number {
  return Math.min(retryAfterMs(retryAfter) ?? RATE_WAIT_DEFAULT_MS, RATE_WAIT_CAP_MS);
}

/*
 * The wire shapes, copied from a live server, not inferred. Each envelope
 * differs from the others:
 *
 *   GET /api/v1/bootstrap                -> { data: { csrfToken, systemActions } }
 *   GET /api/v1/connections              -> { connections: [ ... ] }      not `data`
 *   GET /api/v1/connections/:id/schema   -> { model: { tables: [ ... ] } } not `tables`
 *   GET /api/v1/data/:conn/:table        -> { data: [ ... ], page: { ... } }
 */
interface BootstrapReply {
  data?: { csrfToken?: string; systemActions?: unknown; user?: { id?: unknown } };
}

interface ConnectionRow {
  id: string;
  name?: string;
  /** The tenant's timezone; null when nobody configured one. */
  timezone?: string | null;
  /** Who chose `timezone`: `operator`, or `host` when Adminium seeded its own zone. Absent means no claim. */
  timezoneSource?: string | null;
  /** Adminium's own zone, reported on every connection: the fallback when `timezone` is null. */
  serverTimezone?: string | null;
  currency?: string | null;
  /** Paused by an operator: Adminium opens no connection to it. Absent means serving. */
  disabled?: boolean;
}

interface ConnectionsReply {
  connections?: ConnectionRow[];
}

/**
 * Where the zone the app renders dates in came from: `operator` and `host` as
 * Adminium says them, `fallback` this transport's own substitute. Null (a
 * source this build does not know, or none sent) is no claim, and renders as
 * silence rather than as a guess.
 */
export type TimezoneSource = 'operator' | 'host' | 'fallback';

/** The stored source for a row, an explicit override winning. Anything unknown is no claim, never `host`. */
function sourceOf(override: string | undefined, row: ConnectionRow): TimezoneSource | null {
  if (override !== undefined) return 'operator';
  if (row.timezone === null || row.timezone === undefined) return null;
  return row.timezoneSource === 'operator' || row.timezoneSource === 'host' ? row.timezoneSource : null;
}

/** The Studio actions a bootstrap says this person holds (`manifests.manage`...); none where it says nothing. */
function actionsOf(boot: BootstrapReply): readonly string[] {
  const list = boot.data?.systemActions;
  return Array.isArray(list) ? list.filter((a): a is string => typeof a === 'string') : [];
}

interface SchemaReply {
  model?: {
    tables?: { id?: string; name: string; columns?: { name: string }[] }[];
    /** A foreign key, by the id the data API names it with in `children`. */
    relations?: {
      id: string;
      through?: unknown;
      from?: { tableId?: string; columns?: string[] };
      to?: { tableId?: string };
    }[];
  };
}

/**
 * A path on this origin. It starts with one `/`, holds no control character
 * (a browser drops tabs and line breaks before it reads a URL, so `/\t/x.example`
 * would become `//x.example`), and resolves to the page's own host: never `//`
 * or `/\`, which a browser reads as another host.
 */
export function isSameOriginPath(path: string): boolean {
  // eslint-disable-next-line no-control-regex
  if (!path.startsWith('/') || /[\u0000-\u001f\u007f]/.test(path)) return false;
  try {
    return new URL(path, 'http://same-origin.invalid').host === 'same-origin.invalid';
  } catch {
    return false;
  }
}

export class SessionPortError extends Error {
  readonly status: number;
  readonly code: string;
  /** What the server said beyond the message: a refused write's column issues. */
  readonly details: unknown;
  /**
   * On a 429, how long `Retry-After` asks to wait, uncapped, counted from the
   * answer, so a device clock set wrong does not matter. Null otherwise.
   */
  readonly retryAfterMs: number | null;

  constructor(message: string, status: number, code: string, details?: unknown, retryAfterMs: number | null = null) {
    super(message);
    this.name = 'SessionPortError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfterMs = retryAfterMs;
  }
}

/**
 * A write and the reads a port has no method for, through the same session.
 * Returned beside the port, because the CSRF token is captured during
 * `config()` and a caller holding only a `SnapshotPort` has no way to reach it.
 */
export interface SessionTransport {
  port: SnapshotPort;
  /**
   * A write against a dashboard route, carrying the session and the CSRF
   * token. Throws `SessionPortError` until `config()` (or a call that
   * discovers) has run: a tokenless write fails with a `CSRF_FAILED` that
   * reads like a permissions problem.
   */
  mutate: <T>(path: string, method: WriteMethod, body?: unknown, options?: MutateOptions) => Promise<T>;
  /**
   * A `GET` of a dashboard route through the same session, for reads a port
   * has no method for. The path is the caller's, whole; the answer is the
   * route's own envelope. Never carries the CSRF token.
   */
  get: <T>(path: string, options?: CallOptions) => Promise<T>;
  /** The connection the app's tables are in (discovered on first use). */
  connection: () => Promise<string>;
  /** A table's id in the connection's schema (`public.pos_tickets`): what a live-updates channel names it by. */
  tableId: (name: string) => Promise<string>;
  /** The id the data API names a child link by in a write's `children`: the foreign key `child.column`. */
  relation: (child: string, column: string) => Promise<string>;
  /** A fresh CSRF token, after a write came back `CSRF_FAILED`. */
  refresh: () => Promise<void>;
  /**
   * The Studio actions this person holds, as the bootstrap says them, read
   * once. Discovery only, to offer a link the server would answer: it guards
   * every route itself. None where the bootstrap is refused or says nothing.
   */
  systemActions: () => Promise<readonly string[]>;
  /**
   * Told whenever Adminium answers that the session is over (401: signed out
   * here or elsewhere, timed out). Nothing written after that is taken until
   * the person signs in again, so screens can say so instead of calling each
   * write refused.
   */
  onSessionEnded: (listener: (code: string) => void) => void;
  /** The CSRF token the session holds now, for a request made outside this transport. */
  csrf: () => string | null;
  /**
   * A file sent to Adminium's files route through the same session (`POST /api/v1/files`), under the person's own
   * grants: with `table`, they need to create there (or update the row `recordId` names); with `column`, its file
   * rule narrows what is taken. Answers the file and the ref to write in the row's file column. Adminium 0.3.0 and
   * later; this method from app-kit's plan 92 release (LA33).
   */
  upload: (file: Blob, target: StaffFileTarget, options?: CallOptions) => Promise<StaffFileSent>;
  /**
   * A file's bytes through the same session (`GET /api/v1/files/:id/content`, or another same-origin path that
   * answers bytes): an attached file needs a read of its row. The name and inline-or-attachment are the server's.
   */
  bytes: (path: string, options?: CallOptions) => Promise<StaffFileBytes>;
}

/** Where a staff upload goes: the connection (the transport's own when left out), and the table, row and column it is for. */
export interface StaffFileTarget {
  filename: string;
  connectionId?: string;
  table?: string;
  /** The row it is attached to on upload; left out on a form whose row is not made yet. */
  recordId?: string;
  /** The file column whose rule narrows the types and sizes taken, and shapes the ref. */
  column?: string;
}

/** A file Adminium took: its id, and the ref a file column holds (absent when no column was named). */
export interface StaffFileSent {
  file: { id: string; filename: string; mime: string; sizeBytes: number; sha256: string } & Record<string, unknown>;
  ref?: string;
}

/** A file read: its bytes, its name and whether the server offered it inline. */
export interface StaffFileBytes {
  blob: Blob;
  filename: string | null;
  inline: boolean;
}

/**
 * A `SnapshotPort` backed by the dashboard's own API and the person's
 * session. Discovery (bootstrap, then connections) happens once, inside the
 * first `config()` call.
 */
export function sessionPort(opts: SessionPortOptions): SnapshotPort {
  return createSessionTransport(opts).port;
}

export function createSessionTransport(opts: SessionPortOptions): SessionTransport {
  const doFetch = opts.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let csrfToken: string | null = null;
  let connectionId: string | null = opts.connectionId ?? null;
  /** Adminium's own zone, for the fallback. Null from an older Adminium. */
  let serverTimezone: string | null = null;
  let tenantTimezone: string | null = opts.timezone ?? null;
  /** Where the zone came from. A build that pins one has decided it, so an override counts as `operator`. */
  let tenantTimezoneSource: TimezoneSource | null = opts.timezone === undefined ? null : 'operator';
  let tenantCurrency: string | null = opts.currency ?? null;
  /** Names of the connections Adminium is not serving, for one message only (`pausedHint`). */
  let pausedNames: string[] = [];
  /** The Studio actions the person holds, once a bootstrap said them. */
  let heldActions: readonly string[] | null = null;
  /** Who wants to hear that the session ended. */
  const endedListeners: ((code: string) => void)[] = [];

  const installId = typeof opts.installId === 'string' && opts.installId.length > 0 ? opts.installId : null;

  async function call<T>(path: string, init?: RequestInit, options: CallOptions = {}, raw: RawExchange = {}): Promise<T> {
    const deadline = options.deadlineMs;
    return deadline === undefined
      ? exchange<T>(path, init, undefined, false, raw)
      : within(deadline, (signal) => exchange<T>(path, init, signal, true, raw));
  }

  /** One request given `ms` to answer, its body included: the fetch is aborted then, and the wait ends then even if the fetch ignores the abort. */
  async function within<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const ctl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        ctl.abort();
        reject(new NoAnswerError(ms));
      }, ms);
    });
    try {
      return await Promise.race([
        run(ctl.signal).catch((error: unknown) => {
          if (ctl.signal.aborted) throw new NoAnswerError(ms);
          throw error;
        }),
        late,
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  async function exchange<T>(path: string, init: RequestInit | undefined, signal: AbortSignal | undefined, hurried = false, raw: RawExchange = {}): Promise<T> {
    if (!isSameOriginPath(path)) {
      throw new SessionPortError(`"${path}" is not a path on this origin`, 400, 'NOT_SAME_ORIGIN');
    }
    const mutating = (init?.method ?? 'GET').toUpperCase() !== 'GET';
    const send = () =>
      doFetch(path, {
        credentials: 'same-origin',
        ...init,
        ...(signal === undefined ? {} : { signal }),
        headers: {
          accept: raw.bytes === true ? '*/*' : 'application/json',
          ...(init?.body !== undefined ? { 'content-type': raw.contentType ?? 'application/json' } : {}),
          ...(mutating && csrfToken !== null ? { [CSRF_HEADER]: csrfToken } : {}),
          ...(installId !== null ? { [INSTALL_HEADER]: installId } : {}),
          ...(opts.person === undefined ? {} : { [ACTING_HEADER]: actingAs(opts.person, installId, opts.connectionId) }),
          ...(init?.headers as Record<string, string> | undefined),
        },
      });
    let response = await send();
    // A request on a deadline never waits out a rate limit: its caller keeps the work and tries again later.
    for (let retry = 0; !mutating && !hurried && response.status === 429 && retry < RATE_RETRIES; retry += 1) {
      await sleep(rateLimitWait(response.headers.get('retry-after')));
      response = await send();
    }

    // Bytes asked for and answered: the file itself, its name and how it is offered, as the server sent them.
    if (raw.bytes === true && response.ok) {
      const disposition = response.headers.get('content-disposition') ?? '';
      const named = /filename\*=UTF-8''([^;]+)/.exec(disposition)?.[1];
      return { blob: await response.blob(), filename: named === undefined ? null : decodeURIComponent(named), inline: disposition.startsWith('inline') } as T;
    }

    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      // 204, or a proxy's non-JSON error page.
    }

    if (!response.ok) {
      const envelope = body as { error?: { code?: string; message?: string; details?: unknown } } | null;
      const code = envelope?.error?.code;
      if (sessionOver(response.status, code)) for (const hear of endedListeners) hear(code ?? 'UNAUTHENTICATED');
      throw new SessionPortError(
        envelope?.error?.message ?? `Request failed with status ${String(response.status)}.`,
        response.status,
        code ?? 'INTERNAL',
        envelope?.error?.details,
        response.status === 429 ? retryAfterMs(response.headers.get('retry-after')) : null,
      );
    }
    return body as T;
  }

  /** The connection's schema, read once. */
  let schemaRead: Promise<SchemaReply> | null = null;
  async function schemaOf(): Promise<SchemaReply> {
    schemaRead ??= discover().then((conn) => call<SchemaReply>(`/api/v1/connections/${encodeURIComponent(conn)}/schema`));
    try {
      return await schemaRead;
    } catch (error) {
      schemaRead = null;
      throw error;
    }
  }

  /** Somebody else is signed in on this browser now: nothing is asked or sent for the person the screens are for. */
  function changedHands(): SessionPortError {
    for (const hear of endedListeners) hear('UNAUTHENTICATED');
    return new SessionPortError('Somebody else is signed in on this browser now.', 401, 'UNAUTHENTICATED');
  }

  let discovered = false;
  async function discover(): Promise<string> {
    // Booted from the staff config: the person, the token and the venue are known, and asking the dashboard would be refused for a screens-only person.
    const staff = opts.staff;
    // A page that opened from the phone holds no token. Whose it gets is asked where the page came from, never taken from whoever is signed in.
    if (staff?.csrfToken === '' && opts.person === undefined) throw new SessionPortError('This page opened from the phone: name its `person` before anything is asked for them.', 401, 'UNAUTHENTICATED');
    if (connectionId !== null && staff !== undefined && (staff.csrfToken || (opts.person !== undefined && opts.refreshToken !== undefined))) {
      if (!discovered) {
        csrfToken = staff.csrfToken || ((await opts.refreshToken?.()) ?? null);
        if (csrfToken === null) throw changedHands();
        discovered = true;
        serverTimezone = staff.serverTimezone ?? null;
        tenantTimezone = opts.timezone ?? staff.timezone ?? null;
        tenantTimezoneSource = sourceOf(opts.timezone, {
          id: connectionId,
          timezone: staff.timezone ?? null,
          timezoneSource: staff.timezoneSource ?? null,
        });
        tenantCurrency = opts.currency ?? staff.currency ?? null;
      }
      return connectionId;
    }
    const boot = await call<BootstrapReply>('/api/v1/bootstrap');
    if (opts.person !== undefined && boot.data?.user?.id !== opts.person) throw changedHands();
    csrfToken = boot.data?.csrfToken ?? null;
    heldActions = actionsOf(boot);

    // The list is read even for a pinned id: it carries the tenant's zone and money as well as the identity.
    const conns = await call<ConnectionsReply>('/api/v1/connections');
    const all = conns.connections ?? [];

    // A paused connection is not a candidate: the server refuses to open it. `!== true`, as an older Adminium sends no such field.
    const rows = all.filter((r) => r.disabled !== true);
    pausedNames = all.filter((r) => r.disabled === true).map((r) => r.name ?? r.id);

    if (connectionId !== null) {
      // Searched in all rows: a pinned id on a paused connection is worth naming here, not refused later.
      const pinned = all.find((r) => r.id === connectionId);
      if (pinned !== undefined) {
        if (pinned.disabled === true) {
          throw new SessionPortError(
            `the connection this app is pinned to (${pinned.name ?? pinned.id}) is paused in ` +
              'Adminium: resume it in Connections, or point this app at another one',
            412,
            'CONNECTION_PAUSED',
          );
        }
        tenantTimezone = opts.timezone ?? pinned.timezone ?? null;
        tenantTimezoneSource = sourceOf(opts.timezone, pinned);
        serverTimezone = pinned.serverTimezone ?? null;
        tenantCurrency = opts.currency ?? pinned.currency ?? null;
      }
      return connectionId;
    }

    if (rows.length === 0) {
      // "None exists" and "every one is paused" are one click apart, with opposite fixes.
      if (all.length > 0) {
        throw new SessionPortError(
          all.length === 1
            ? `the connection this app reads (${all[0]?.name ?? all[0]?.id ?? 'unnamed'}) is paused in Adminium: resume it in Connections`
            : `all ${String(all.length)} connections are paused in Adminium: resume the one that holds this app's data`,
          412,
          'CONNECTION_PAUSED',
        );
      }
      throw new SessionPortError(
        "no source connection is configured: connect this app's database in Adminium first",
        412,
        'NO_CONNECTION',
      );
    }
    if (rows.length > 1) {
      // Refuse rather than pick: the wrong database renders a plausible screen full of somebody else's records.
      throw new SessionPortError(
        `${String(rows.length)} connections are serving in Adminium: pause the ones this app ` +
          'does not read, or pass connectionId to say which one holds it',
        409,
        'AMBIGUOUS_CONNECTION',
      );
    }
    const row = rows[0]!;
    tenantTimezone = opts.timezone ?? row.timezone ?? null;
    tenantTimezoneSource = sourceOf(opts.timezone, row);
    serverTimezone = row.serverTimezone ?? null;
    tenantCurrency = opts.currency ?? row.currency ?? null;
    connectionId = row.id;
    return connectionId;
  }

  /** A paused connection is invisible to this app, so a schema mismatch names it: it may be the database meant. */
  function pausedHint(): string {
    if (pausedNames.length === 0) return '';
    const names = pausedNames.join(', ');
    return pausedNames.length === 1
      ? `\n\n${names} is paused in Adminium. If that is this app's database, resume it in Connections: this app read a different one.`
      : `\n\n${String(pausedNames.length)} connections are paused in Adminium (${names}). If this app's database is one of them, ` +
          'resume it in Connections: this app read a different one.';
  }

  const port: SnapshotPort = {
    async config() {
      await discover();
      if (tenantTimezone === null) {
        /*
         * Fall back, loudly, and never refuse: a refusal made the whole
         * surface unreachable for what is at worst an hour's offset. The
         * fallback is the server's zone, never the reader's (two people would
         * see different times for one appointment); UTC only from a server
         * too old to say its own.
         */
        tenantTimezone = serverTimezone ?? 'UTC';
        tenantTimezoneSource = serverTimezone === null ? 'fallback' : 'host';
        console.warn(
          `[adminium] this connection has no timezone; dates render in ${tenantTimezone}` +
            (serverTimezone === null ? '' : ', the zone of the server running Adminium') +
            ". Set one on the connection in Adminium so they render in the business's zone.",
        );
      } else if (tenantTimezoneSource === 'host') {
        // A real zone nobody chose: probably right, and worth saying.
        console.info(
          `[adminium] dates render in ${tenantTimezone}, the zone of the server running Adminium. ` +
            "Confirm it on the connection (Connections, this database) if it is this business's zone.",
        );
      }
      return {
        // A session is the staff side. There is no customer-side session.
        side: 'staff',
        timezone: tenantTimezone,
        timezoneSource: tenantTimezoneSource,
        currency: tenantCurrency,
        // No per-ref limits: this transport's cap is the route's, not a scope's.
        refs: {},
      };
    },

    async assertRefs(required) {
      const schema = await schemaOf();
      const byTable = new Map((schema.model?.tables ?? []).map((t) => [t.name, new Set((t.columns ?? []).map((c) => c.name))]));

      const problems: string[] = [];
      for (const [ref, columns] of Object.entries(required)) {
        const table = opts.tableOfRef[ref];
        if (table === undefined) {
          problems.push(`${ref}: no table mapping`);
          continue;
        }
        const present = byTable.get(table);
        if (present === undefined) {
          problems.push(`${ref}: table "${table}" is absent`);
          continue;
        }
        const missing = columns.filter((c) => !present.has(c));
        if (missing.length > 0) problems.push(`${table}: missing ${missing.join(', ')}`);
      }
      if (problems.length > 0) {
        // One error naming everything: someone fixing a schema wants the whole list.
        throw new SessionPortError(
          `this database does not match what this app reads:\n  ${problems.join('\n  ')}${pausedHint()}`,
          412,
          'SCHEMA_MISMATCH',
        );
      }
    },

    async list<T>(ref: string, { limit, offset, where, order, count }: ListOptions) {
      const conn = await discover();
      const table = opts.tableOfRef[ref];
      if (table === undefined) throw new SessionPortError(`unknown ref "${ref}"`, 400, 'UNKNOWN_REF');
      const size = Math.min(limit, PAGE_MAX);
      let query = `limit=${String(size)}&offset=${String(offset)}`;
      if (where !== undefined) query += `&where=${encodeURIComponent(JSON.stringify(where))}`;
      if (order !== undefined) query += `&order=${encodeURIComponent(order)}`;
      if (count === true) query += '&count=exact';
      const res = await call<{ data?: T[]; page?: { total?: number | null } }>(
        `/api/v1/data/${encodeURIComponent(conn)}/${encodeURIComponent(table)}?${query}`,
      );
      // Only a count that was asked for is reported: an absent one is not zero.
      return count === true ? { data: res.data ?? [], total: res.page?.total ?? null } : { data: res.data ?? [] };
    },
  };

  return {
    port,
    connection: discover,
    async tableId(name: string): Promise<string> {
      const table = ((await schemaOf()).model?.tables ?? []).find((t) => t.name === name);
      if (table === undefined) throw new SessionPortError(`table "${name}" is absent`, 412, 'SCHEMA_MISMATCH');
      return table.id ?? name;
    },
    async relation(child: string, column: string): Promise<string> {
      const model = (await schemaOf()).model;
      const table = (model?.tables ?? []).find((t) => t.name === child);
      const found = (model?.relations ?? []).find(
        (r) =>
          (r.through === null || r.through === undefined) &&
          r.from?.tableId === (table?.id ?? child) &&
          r.from?.columns?.length === 1 &&
          r.from.columns[0] === column,
      );
      if (found === undefined) throw new SessionPortError(`nothing links "${child}.${column}" to its parent`, 412, 'SCHEMA_MISMATCH');
      return found.id;
    },
    async refresh(): Promise<void> {
      if (opts.refreshToken !== undefined) {
        csrfToken = (await opts.refreshToken()) ?? csrfToken;
        return;
      }
      const boot = await call<BootstrapReply>('/api/v1/bootstrap');
      if (opts.person !== undefined && boot.data?.user?.id !== opts.person) throw changedHands();
      csrfToken = boot.data?.csrfToken ?? null;
      heldActions = actionsOf(boot);
    },
    async systemActions(): Promise<readonly string[]> {
      if (heldActions !== null) return heldActions;
      try {
        heldActions = actionsOf(await call<BootstrapReply>('/api/v1/bootstrap'));
        return heldActions;
      } catch {
        // A screens-only session the dashboard's bootstrap refuses holds none of them.
        return [];
      }
    },
    async get<T>(path: string, options?: CallOptions): Promise<T> {
      // Discovered first, so a transport booted from the config has its session, as a list would.
      await discover();
      return call<T>(path, undefined, options);
    },
    async mutate<T>(path: string, method: WriteMethod, body?: unknown, options: MutateOptions = {}): Promise<T> {
      if (csrfToken === null && opts.person !== undefined) await discover();
      if (csrfToken === null) {
        // Not a fallback: a tokenless write answers CSRF_FAILED, which reads like a permissions problem.
        throw new SessionPortError('call config() before mutate(): the CSRF token is captured there', 500, 'CSRF_TOKEN_MISSING');
      }
      const { headers, ...timing } = options;
      return call<T>(
        path,
        {
          method,
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          ...(headers === undefined ? {} : { headers }),
        },
        timing,
      );
    },
    onSessionEnded(listener: (code: string) => void): void {
      endedListeners.push(listener);
    },
    csrf(): string | null {
      return csrfToken;
    },
    async upload(file: Blob, target: StaffFileTarget, options?: CallOptions): Promise<StaffFileSent> {
      const conn = target.connectionId ?? (await discover());
      if (csrfToken === null) throw new SessionPortError('call config() before upload(): the CSRF token is captured there', 500, 'CSRF_TOKEN_MISSING');
      const query = new URLSearchParams({ filename: target.filename, connectionId: conn });
      if (target.table !== undefined) query.set('table', target.table);
      if (target.recordId !== undefined) query.set('recordId', target.recordId);
      if (target.column !== undefined) query.set('column', target.column);
      const sent = await call<{ data: StaffFileSent['file']; ref?: string }>(`/api/v1/files?${query.toString()}`, { method: 'POST', body: file }, options, {
        contentType: file.type === '' ? 'application/octet-stream' : file.type,
      });
      return { file: sent.data, ...(sent.ref === undefined ? {} : { ref: sent.ref }) };
    },
    async bytes(path: string, options?: CallOptions): Promise<StaffFileBytes> {
      await discover();
      return call<StaffFileBytes>(path, undefined, options, { bytes: true });
    },
  };
}

/** How one exchange differs from a JSON one: a body of its own type, or bytes answered. */
interface RawExchange {
  contentType?: string;
  bytes?: boolean;
}

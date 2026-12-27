// SPDX-License-Identifier: MIT
/**
 * Minimal fetch client for `/api/v1` (envelope). Cookie-session auth
 * (same-origin); every non-2xx response is normalized to an `ApiError`
 * carrying the canonical `code`, HTTP status, and `requestId` (the support
 * handshake). Network-level failures surface as the browser's `TypeError`
 * and are mapped to the `offline` state by `stateIdForError`.
 *
 * CSRF: every mutating call carries the session-bound token `GET /bootstrap`
 * issued, in `x-adminium-csrf`. The token lives in a module-level holder
 * rather than React state because FOUR of the five mutating fetch call sites
 * in this app do not go through `api` at all — `studio/api.ts` (deleteJson),
 * `studio/remap/api.ts` (putJson), `app/branding.ts` (raw image bytes),
 * `data-io/api.ts` (raw text/csv) and — since 37 — `files/api.ts` (raw upload
 * bytes, and the only one that uses `XMLHttpRequest` rather than `fetch`,
 * because `fetch` has no upload-progress event) all hand-roll their transport
 * because this client is JSON-only. They import {@link csrfHeaders} from here;
 * patching only this file would ship a dashboard that 403s on schema-override
 * saves, logo uploads, CSV imports and the delete-connection confirm.
 *
 * There are exactly TWO writers, and the second one is not an afterthought:
 * `app/bootstrap.ts` (every load of an authed surface) and
 * `setup/setupApi.ts` (the call that CREATES the session, whose reply carries
 * the token for it). The rule that generates both: whatever hands this tab a
 * session must hand it the token in the same breath, because from that moment
 * on the tab is making credentialed mutations. See {@link csrfHeaders}.
 */
import { reloadIfAsleep } from './asleep.js';
import { hasRefusalWords, isRefusal, loadRefusalWords, refusalText } from './refusals.js';
import { t } from '../i18n/t.js';

export class ApiError extends Error {
  override readonly name = 'ApiError';
  readonly status: number;
  /** SCREAMING_SNAKE canonical code, e.g. `SESSION_EXPIRED`. */
  readonly code: string;
  readonly requestId: string | null;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, requestId: string | null, details?: unknown) {
    // A refusal the server says in English is said in the person's words, once they are in (`refusals.ts`).
    super(refusalText(code, details) ?? readersWords(code, message));
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }
}

/**
 * A refusal whose words are in the eager `errors` namespace, said in the
 * reader's language wherever a screen shows `error.message`: a create in a
 * table an app keeps to one row (its settings), from a records page, a file
 * brought in or a form; or a save MySQL refuses for how it keeps its log.
 */
function readersWords(code: string, message: string): string {
  if (code === 'ONE_ROW_TABLE') return t('errors:ONE_ROW_TABLE', 'This table holds the app’s settings: it has one row. Edit that row.');
  if (code === 'BINLOG_STATEMENT') {
    return t(
      'errors:BINLOG_STATEMENT',
      'The MySQL server keeps its binary log by statement (binlog_format=STATEMENT), and this save cannot run that way, so nothing was saved. Whoever looks after the database can set binlog_format to ROW, in the server’s settings file or with SET GLOBAL. Then restart Adminium.',
    );
  }
  return message;
}

interface ErrorEnvelope {
  error?: { code?: unknown; message?: unknown; requestId?: unknown; details?: unknown };
}

/** The header `security/csrf.ts` reads the token out of. */
export const CSRF_HEADER = 'x-adminium-csrf';

let csrfToken: string | null = null;

/** Called with the token the server just issued. Two callers — see the header. */
export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

/**
 * Is a token in hand? For surfaces that hold a session but never bootstrap and
 * therefore have to prime the holder themselves — today only the desktop
 * first-run wizard, resuming after a reload. Deliberately not a getter for the
 * token itself: nothing outside this module needs the value.
 */
export function hasCsrfToken(): boolean {
  return csrfToken !== null;
}

/**
 * Headers to merge into any mutating request. Empty before `/bootstrap`
 * resolves.
 *
 * That is safe today for ONE structural reason, which is worth naming because
 * it is the thing a refactor can quietly remove: `app/router.tsx`'s `appRoute`
 * awaits `ensureQueryData(bootstrapQuery())` in `beforeLoad`, and the query fn
 * calls {@link setCsrfToken} before it resolves — so no authed surface is
 * mounted, and no authed mutation is reachable, until the token is here. The
 * pre-auth screens (`/login`, `/setup`, `/forgot`, `/reset`) do mutate with an
 * empty holder and are fine for a different reason: they carry no session, and
 * a session is the ambient credential the server's check exists to protect
 * (`security/csrf.ts` skips sessionless requests).
 *
 * `/desktop/setup` is the one surface that satisfies NEITHER clause, and it is
 * the reason this paragraph is no longer the whole story: it is a child of the
 * router root (it cannot bootstrap — there is no account yet), and step 3
 * creates a session it then keeps mutating with. It closes the gap itself, at
 * both moments a session can appear on it: `setup/setupApi.ts` installs the
 * token that `POST /setup/super-admin` returns, and `desktopSetupHost.tsx`
 * primes from `/bootstrap` when a reload lands it back on the wizard with a
 * session already in the cookie jar. Any FUTURE session-bearing surface outside
 * `appRoute` owes the same two answers.
 *
 * What is NOT true — the earlier version of this comment claimed it — is that
 * a missing token would surface as "a clean 403 rather than a silent no-op".
 * At least one call site swallows it: the root `onPrefChange` catches and
 * discards a failed `PATCH /me/prefs` so a pref write cannot crash the app,
 * which means a tokenless (or 429'd, or otherwise refused) write disappears
 * with the axis still applied locally. So if the invariant above is ever
 * broken, the symptom will be a preference that silently does not persist —
 * not a visible error. Move a mutation earlier than `appRoute` and this holder
 * needs to become awaitable (a shared in-flight promise) first.
 */
export function csrfHeaders(): Record<string, string> {
  return csrfToken === null ? {} : { [CSRF_HEADER]: csrfToken };
}

/** GET/HEAD are never checked server-side, so they never carry the token. */
function isMutating(method: string | undefined): boolean {
  const verb = (method ?? 'GET').toUpperCase();
  return verb !== 'GET' && verb !== 'HEAD';
}

/**
 * The header that says which install of an app or add-on a request means: the
 * same app may be installed once per database, and a key alone no longer
 * names one (`installs/resolve.ts` on the server).
 */
export const INSTALL_HEADER = 'x-adminium-install';

/** Per-call options: extra headers, and a signal that cancels the request itself (an add-on's Stop). */
export interface ApiOptions {
  headers?: Record<string, string>;
  /** Aborting it cancels the fetch, so the server sees the request close and stops its own work. */
  signal?: AbortSignal;
}

/** The fetch options a call's own options carry: its headers and its signal, when given. */
function initOf(options: ApiOptions | undefined): RequestInit {
  return {
    ...(options?.headers === undefined ? {} : { headers: options.headers }),
    ...(options?.signal === undefined ? {} : { signal: options.signal }),
  };
}

/** The options that name one install, or none when there is no install to name. */
export function installOptions(installId: string | null | undefined): ApiOptions | undefined {
  return installId === null || installId === undefined || installId === '' ? undefined : { headers: { [INSTALL_HEADER]: installId } };
}

/**
 * Paths whose requests name an install without their caller saying so: an
 * add-on's own page calls its routes through this client (the host API's
 * `api`), and cannot know which copy of the add-on it was opened for. The
 * page host scopes its add-on's paths to the install it shows while it is
 * mounted. Longest prefix wins; an explicit header always does.
 *
 * Each mount holds its own scope. Two copies of one add-on drawn at once (a
 * record's panels of two databases) cannot be told apart by a path, so a
 * request under that prefix names neither and the server asks which (409,
 * even when the person reaches only one), never the copy mounted last; the
 * host's own calls name their copy explicitly. When one of them unmounts, the
 * other's scope is whole again.
 */
const installScopes = new Map<string, { installId: string }[]>();

/** Name `installId` on every request under `prefix` while this mount lasts: until the returned function is called. */
export function scopeInstall(prefix: string, installId: string): () => void {
  const mount = { installId };
  installScopes.set(prefix, [...(installScopes.get(prefix) ?? []), mount]);
  return () => {
    const left = (installScopes.get(prefix) ?? []).filter((one) => one !== mount);
    if (left.length === 0) installScopes.delete(prefix);
    else installScopes.set(prefix, left);
  };
}

/** The install a path's mounted scope names: one copy, or none when copies of different installs are mounted under it. */
export function scopedInstallOf(path: string): string | null {
  let best: string | null = null;
  for (const prefix of installScopes.keys()) {
    if ((path === prefix || path.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`) || path.startsWith(`${prefix}?`)) && (best === null || prefix.length > best.length)) best = prefix;
  }
  if (best === null) return null;
  const ids = new Set((installScopes.get(best) ?? []).map((mount) => mount.installId));
  return ids.size === 1 ? [...ids][0]! : null;
}

function scopedInstall(path: string): Record<string, string> {
  const installId = scopedInstallOf(path);
  return installId === null ? {} : { [INSTALL_HEADER]: installId };
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...init,
    headers: {
      accept: 'application/json',
      ...(init?.body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(isMutating(init?.method) ? csrfHeaders() : {}),
      ...scopedInstall(path),
      ...init?.headers,
    },
  });

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Empty or non-JSON body (204, proxies) — leave null.
  }

  if (!response.ok) {
    // An operator's proxy says the instance is asleep: a page open wakes it (`asleep.ts`). Only for a read: a
    // reload on a save would throw away what the person typed, so a save just fails with the proxy's message.
    if (!isMutating(init?.method)) reloadIfAsleep(response);
    const envelope = (body ?? {}) as ErrorEnvelope;
    const code = typeof envelope.error?.code === 'string' ? envelope.error.code : 'INTERNAL';
    const message =
      typeof envelope.error?.message === 'string'
        ? envelope.error.message
        : `Request failed with status ${response.status}.`;
    const requestId =
      typeof envelope.error?.requestId === 'string'
        ? envelope.error.requestId
        : (response.headers.get('x-request-id') ?? null);
    if (!hasRefusalWords() && isRefusal(code, envelope.error?.details)) await loadRefusalWords().catch(() => undefined);
    throw new ApiError(response.status, code, message, requestId, envelope.error?.details);
  }

  return body as T;
}

export const api = {
  get: <T>(path: string, options?: ApiOptions) => apiFetch<T>(path, initOf(options)),
  post: <T>(path: string, payload?: unknown, options?: ApiOptions) =>
    apiFetch<T>(path, { method: 'POST', ...(payload === undefined ? {} : { body: JSON.stringify(payload) }), ...initOf(options) }),
  put: <T>(path: string, payload: unknown, options?: ApiOptions) => apiFetch<T>(path, { method: 'PUT', body: JSON.stringify(payload), ...initOf(options) }),
  patch: <T>(path: string, payload: unknown, options?: ApiOptions) => apiFetch<T>(path, { method: 'PATCH', body: JSON.stringify(payload), ...initOf(options) }),
  delete: <T>(path: string, payload?: unknown, options?: ApiOptions) =>
    apiFetch<T>(path, { method: 'DELETE', ...(payload === undefined ? {} : { body: JSON.stringify(payload) }), ...initOf(options) }),
};

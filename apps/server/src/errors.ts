// SPDX-License-Identifier: MIT
/**
 * Application errors + the one non-2xx envelope.
 *
 * Every non-2xx response has the shape
 * `{ error: { code, message, requestId, details? } }` with a SCREAMING_SNAKE
 * `code` from the canonical table. Handlers throw `AppError` subclasses; the
 * global error handler in `app.ts` serializes them.
 */

/** Canonical error codes relevant to the M2 skeleton. */
export type ErrorCode =
  | 'LEAVE_DOOR_ONLY'
  | 'DESK_DOOR_ONLY'
  /** The record of an answer given on a status page, or the answered state, written by anyone but its door. */
  | 'ANSWER_DOOR_ONLY'
  /** A write of a membership's own columns or rows by anyone but the engine. */
  | 'MEMBERSHIP_DOOR_ONLY'
  /** A write of a quiz attempt's door columns or rows by anyone but the quiz door. */
  | 'QUIZ_DOOR_ONLY'
  /** Making a ticket from a chat, or adding a chat to one, by someone who is not an active agent of the desk. */
  | 'DESK_NOT_AGENT'
  /** A customer's rating of a request not done, or one already rated: the public door tells the reason. */
  | 'DESK_RATING_REFUSED'
  | 'VALIDATION_FAILED'
  | 'UNAUTHENTICATED'
  | 'SESSION_EXPIRED'
  | 'FORBIDDEN'
  | 'TABLE_FORBIDDEN'
  | 'COLUMN_FORBIDDEN'
  | 'PAGE_FORBIDDEN'
  | 'CSRF_FAILED'
  | 'READ_ONLY_MODE'
  /** The source database refused the connection's role a READ (a schema or table it may not see). */
  | 'SOURCE_READ_REFUSED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'UNIQUE_VIOLATION'
  | 'FK_VIOLATION'
  | 'CAPACITY_FULL'
  | 'CAPACITY_BUSY'
  | 'CAPACITY_TOO_LATE'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNKNOWN_IDENTIFIER'
  | 'RATE_LIMITED'
  | 'SOURCE_DB_UNREACHABLE'
  /**
   * A host this server was about to call (a source database, a webhook, a
   * storage endpoint) could not be looked up, so it could not be checked and
   * is not called. 502, not 422: nothing the caller typed was refused by a
   * rule, and the same request can pass once the name resolves.
   */
  | 'HOST_LOOKUP_FAILED'
  /**
   * The operator PAUSED this connection (meta wave 0019). 503 and not 403: the
   * caller did nothing wrong and nothing about them needs to change — the
   * source is administratively unavailable and will answer again when somebody
   * resumes it. Distinct from `SOURCE_DB_UNREACHABLE`, which reports a database
   * that failed to answer; this one never dialled.
   */
  | 'CONNECTION_DISABLED'
  // The two meta-store placement refusals. Both are
  // thrown by `connections/dsn.ts` subclasses and both were missing from this
  // union while already travelling the wire — `META_PLACEMENT_INVALID` has been
  // served by `POST /connections` since M3 and asserted by name in
  // `connections.test.ts`, so the canonical table here was simply out of date.
  | 'META_PLACEMENT_INVALID'
  | 'META_PREFIX_COLLISION'
  /** 403: the first-run wizard's one-time setup token is missing or wrong (`setup/token.ts`). */
  | 'SETUP_TOKEN_INVALID'
  /** 409: the server's operator set this in the environment, so it cannot be changed here (`trial/operator-lock.ts`). */
  | 'SET_BY_OPERATOR'
  /** 403: the server's operator switched this action off for this installation (`trial/refuse.ts`). */
  | 'OFF_BY_OPERATOR'
  | 'INTERNAL';

/** The wire shape of every non-2xx response. */
export interface ErrorEnvelope {
  error: {
    code: string;
    message: string;
    requestId: string;
    details?: unknown;
  };
}

/**
 * Builds the envelope. `details` is included only when defined so
 * successful `JSON.stringify` output never carries a `"details": undefined`
 * hole (and `exactOptionalPropertyTypes` stays happy).
 */
export function errorEnvelope(
  code: string,
  message: string,
  requestId: string,
  details?: unknown,
): ErrorEnvelope {
  return details === undefined
    ? { error: { code, message, requestId } }
    : { error: { code, message, requestId, details } };
}

/**
 * Base class for expected, route-throwable errors. Carries the HTTP status,
 * the SCREAMING_SNAKE code, and optional Zod-safe JSON `details`.
 */
export class AppError extends Error {
  override readonly name: string = 'AppError';
  readonly statusCode: number;
  readonly code: string;
  readonly details: unknown;
  /** For the server log only, never the reply ({@link withLogged}). */
  logged?: Record<string, unknown>;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

/** Give an error what the server log says of it and the reply does not: the error handler logs it. */
export function withLogged<T extends AppError>(error: T, logged: Record<string, unknown>): T {
  error.logged = logged;
  return error;
}

/** 404 — resource or record absent. */
export class NotFoundError extends AppError {
  override readonly name = 'NotFoundError';

  constructor(message = 'Resource not found.', details?: unknown) {
    super(404, 'NOT_FOUND', message, details);
  }
}

/** 422 — Zod schema rejection or semantically invalid input. */
export class ValidationFailedError extends AppError {
  override readonly name = 'ValidationFailedError';

  constructor(message = 'Request validation failed.', details?: unknown) {
    super(422, 'VALIDATION_FAILED', message, details);
  }
}

/**
 * 502 — the host could not be looked up, so the guard could not check where
 * it points and nothing was called (`HOST_LOOKUP_FAILED`). Kept apart from the
 * 422 a policy refusal is: a name that does not resolve now may resolve in a
 * minute, and nothing about the request has to change.
 */
export class HostLookupFailedError extends AppError {
  override readonly name = 'HostLookupFailedError';

  constructor(host: string) {
    super(502, 'HOST_LOOKUP_FAILED', `Could not look up ${host}. Check the name, or try again if it was just created.`, { host });
  }
}

/** 401 — no/invalid session (`UNAUTHENTICATED`) or expired (`SESSION_EXPIRED`). */
export class UnauthorizedError extends AppError {
  override readonly name = 'UnauthorizedError';

  constructor(
    code: 'UNAUTHENTICATED' | 'SESSION_EXPIRED' = 'UNAUTHENTICATED',
    message = code === 'SESSION_EXPIRED' ? 'Your session has expired.' : 'Authentication required.',
    details?: unknown,
  ) {
    super(401, code, message, details);
  }
}

/** 403 — RBAC/CSRF denial; `code` narrows the flavor. */
export class ForbiddenError extends AppError {
  override readonly name = 'ForbiddenError';

  constructor(
    message = 'You do not have access to this resource.',
    code:
      | 'FORBIDDEN'
      | 'TABLE_FORBIDDEN'
      | 'COLUMN_FORBIDDEN'
      | 'PAGE_FORBIDDEN'
      | 'CSRF_FAILED'
      | 'READ_ONLY_MODE'
      | 'SOURCE_READ_REFUSED'
      // Someone whose every role opens only an app's own screens.
      | 'APP_SCREENS_ONLY'
      | 'PAYMENT_REFUND_NOT_ALLOWED'
      // An app keeps recording payments to some of its roles.
      | 'PAYMENT_RECORD_NOT_ALLOWED'
      | 'LEAVE_DOOR_ONLY'
      | 'DESK_DOOR_ONLY'
      | 'ANSWER_DOOR_ONLY'
      | 'MEMBERSHIP_DOOR_ONLY'
      | 'QUIZ_DOOR_ONLY'
      | 'DESK_NOT_AGENT' = 'FORBIDDEN',
    details?: unknown,
  ) {
    super(403, code, message, details);
  }
}

/** 409 — optimistic-concurrency/state conflict or mapped constraint violation. */
export class ConflictError extends AppError {
  override readonly name = 'ConflictError';

  constructor(
    message = 'The resource changed since you loaded it.',
    code:
      | 'CONFLICT'
      // A file a record keeps in an app's own file column, asked to be taken off, renamed or thrown away by itself.
      | 'FILE_HELD'
      // The one original of an issued record, asked to be voided in the register.
      | 'DOCUMENT_IS_ORIGINAL'
      // A plain column the writer saw (`seen`) holds another value now.
      | 'ROW_CHANGED'
      // The page a form was drawn from changed its settings since the form opened.
      | 'PAGE_CHANGED'
      // A point to check has another revision than the one the person read; `details.rev` is the one now, null when it is gone.
      | 'POINT_CHANGED'
      | 'UNIQUE_VIOLATION'
      | 'FK_VIOLATION'
      // The booking guard: the slot has no room for this row, or another
      // writer held it for longer than a writer waits.
      | 'CAPACITY_FULL'
      | 'CAPACITY_BUSY'
      // A guest cancelling through the public API inside the venue's window.
      | 'CAPACITY_TOO_LATE'
      // Booking people: the person is already booked for part of that time,
      // they are away that day, or another writer held the day too long.
      | 'BOOKING_TAKEN'
      | 'BOOKING_CLOSED'
      | 'BOOKING_BUSY'
      // A guest cancelling (mode `refuse`) or moving a visit inside the
      // cancellation window: only the practice may now.
      | 'BOOKING_TOO_LATE'
      // A payment or a write-off larger than what is left to pay, or a lower
      // fee than what is already paid: a balance kept at zero or above.
      | 'BALANCE_EXCEEDED'
      // Two writers wanted the same rows at once and the database gave this
      // one up (a deadlock, a serialization failure, a busy SQLite file).
      // `details.retry` is true: the same write a moment later goes through.
      | 'WRITE_CONFLICT'
      // The plan was built against a schema that has since moved — either the
      // snapshot (another admin applied a plan) or the database itself
      // (somebody ran DDL outside Adminium). Both mean the same thing to the
      // caller: re-plan and look at it again.
      | 'SCHEMA_DRIFT'
      // A connection delete refused because publishable keys on its public
      // scopes are still live; `details.keys` names them (0014's restrict).
      | 'PUBLIC_KEYS_LIVE'
      // A key create named a generated endpoint that is no longer what the
      // page showed; `details.refs` names them.
      | 'PUBLIC_ENDPOINT_CHANGED'
      // An app install stopped part way; `details` says at which
      // stage and which tables exist. POSTing the same install resumes it.
      | 'APP_INSTALL_INCOMPLETE'
      // An app installed on one connection, asked to be installed on another:
      // `details` names the connection it is on.
      | 'APP_INSTALLED_ELSEWHERE'
      // A write naming the state a strict row already holds (a ticket let in
      // once): `details.at` and `details.by` say when and by whom it got there.
      | 'STATE_UNCHANGED'
      // A move a late rule turns away inside its window before a moment.
      | 'STATE_TOO_LATE'
      // A move made after the last day its row gives it (`details.date` the column, `details.until` the day).
      | 'STATE_DATE_PASSED'
      // A move refused while a payment for its row is on its way (`details.column`, `from`, `to`).
      | 'PAYMENT_IN_FLIGHT'
      // A public change outside the window its entry opens (`details.bound`, `details.at`).
      | 'WRITE_WINDOW_CLOSED'
      // A price by the night whose rate rule cannot be read (`details.table`, `key`, `column`).
      | 'NIGHTLY_RATE_UNREADABLE'
      // More child rows follow the changed row than one write moves (`details.table`, `count`).
      | 'FOLLOW_TOO_MANY'
      // A create in a table an app keeps to one row (its settings) that already holds it (`details.table`).
      | 'ONE_ROW_TABLE'
      // MySQL keeps its binary log by statement and refuses the kind of transaction this save runs in (`details.setting`).
      | 'BINLOG_STATEMENT'
      // A desk's save came to another figure than the price it showed (`details.column`, `total`): nothing kept.
      | 'PRICE_CHANGED'
      // An add-on with tables, several databases, and none named: `details.connections` lists them.
      | 'ADD_ON_SCHEMA_CONNECTION'
      // An uninstall while something posts into the add-on: `details.postings`, `details.features`.
      | 'ADD_ON_IN_USE'
      // An add-on install or update stopped part way; `details.stage` says where. The same call resumes it.
      | 'ADD_ON_INSTALL_INCOMPLETE'
      | 'ADD_ON_UPDATE_INCOMPLETE'
      // A rule an app or an add-on ships is switched off or copied, never deleted.
      | 'AUTOMATION_MANAGED'
      // A key installed on several databases, asked for with nothing naming which:
      // `details.installs[{installId, connectionId, connectionName, slug}]`. Send
      // `X-Adminium-Install` or `?connectionId=`.
      | 'APP_INSTALL_AMBIGUOUS'
      // A connection delete refused while apps or add-ons are installed on it: `details.installs` names them.
      | 'CONNECTION_HAS_INSTALLS'
      // A quiz students have taken: its published copy, key and kind, and the form itself, are held (plan 92, LA4).
      | 'QUIZ_HAS_ATTEMPTS'
      // Points for a go that is not handed in (open, or void), or was drawn no copy (plan 92, LA5).
      | 'QUIZ_NOT_GRADABLE'
      // An uninstall while memberships of the app live: `details.live` counts them.
      | 'MEMBERSHIPS_LIVE' = 'CONFLICT',
    details?: unknown,
  ) {
    super(409, code, message, details);
  }
}

/**
 * 503 — the connection is paused by an operator (meta wave 0019).
 *
 * Thrown by `ConnectionManager` before any dial, so it is the one connection
 * failure that costs the source database nothing. `Retry-After` is deliberately
 * NOT set: nobody knows when a human will resume it, and a made-up number turns
 * a deliberate pause into a promise.
 */
export class ConnectionDisabledError extends AppError {
  override readonly name = 'ConnectionDisabledError';

  constructor(connectionId: string, connectionName?: string) {
    super(
      503,
      'CONNECTION_DISABLED',
      connectionName === undefined
        ? 'This connection is paused. Resume it in Admin → Data connections to load data again.'
        : `The connection “${connectionName}” is paused. Resume it in Admin → Data connections to load data again.`,
      { connectionId },
    );
  }
}

/**
 * 409 — something of a part of an app that its owner switched off (or whose
 * add-on is not connected): a page, a document, a public entry. Nothing was
 * deleted; the answer changes when the part is switched on.
 */
export class PartOffError extends AppError {
  override readonly name = 'PartOffError';

  constructor(appKey: string, module: string) {
    super(409, 'PART_OFF', `This part of "${appKey}" is switched off. Switch it on in Admin → Apps.`, { appKey, module });
  }
}

/**
 * 503 — an installed app is switched off by an operator: the whole app
 * (`APP_DISABLED`) or one of its sides (`SURFACE_OFF`).
 *
 * Nothing is broken and nothing was deleted, so, like a paused connection, no
 * `Retry-After`: the answer changes when a person switches it back on.
 */
export class AppUnavailableError extends AppError {
  override readonly name = 'AppUnavailableError';

  constructor(appKey: string, reason: 'app-disabled' | 'side-off', side: 'staff' | 'customer') {
    super(
      503,
      reason === 'app-disabled' ? 'APP_DISABLED' : 'SURFACE_OFF',
      reason === 'app-disabled'
        ? `The app "${appKey}" is switched off. Switch it on again in Admin → Apps.`
        : `The ${side} screens of "${appKey}" are switched off. Switch them on again in Admin → Apps.`,
      { appKey, side },
    );
  }
}

/**
 * 429 — thrown by the limiter in `plugins/core.ts` when a bucket is
 * exhausted; the plugin sets `Retry-After` on the reply before the global
 * handler serializes this envelope. `details` carries `{ bucket, limit,
 * resetAt }` when known.
 */
export class RateLimitedError extends AppError {
  override readonly name = 'RateLimitedError';

  constructor(message = 'Too many requests. Try again shortly.', details?: unknown) {
    super(429, 'RATE_LIMITED', message, details);
  }
}

/**
 * Why a posting was refused, beyond what the ledger's own code says
 * (`out-of-stock`, `not-valid`, … — the add-on contract's reasons). These are
 * Adminium's own.
 */
export const POSTING_ENGINE_REASONS = [
  // The add-on's code threw, timed out, or answered outside what its ledger declares.
  'planner-failed',
  // More rows read or written than one posting may.
  'too-large',
  // A save from outside that hands an add-on's code more than one save may: refused before the code is asked.
  'too-much',
  // Rows saved before this without their answer are still being worked out, and this needs them first.
  'rows-waiting',
  // The add-on is updating, switched off (one that lowers no price), without its files, or not one Adminium can vouch for.
  'add-on-unavailable',
  // The owner switched the add-on off for the app: nothing new of it is put on a row…
  'add-on-off',
  // …and a row that has something of it keeps it, so what only the add-on could work out again is not changed.
  'add-on-keeps',
  // An add-on that cannot be asked has something of its own on the row, and this change would leave it behind.
  'add-on-holds',
  // The row's posting is still open: put it back first.
  'receipt-open',
  // A door that writes many rows at once cannot post: change the rows one at a time.
  'one-at-a-time',
  // Project code changes this table inside the save, so the posting cannot be planned ahead.
  'hooked',
  // A ledger table carries a booking guard or a number without gaps.
  'guarded',
  // A column the open posting read has changed.
  'mapped-changed',
  // A card may not pay for a card.
  'card-pays-card',
  // Too many wrong proofs of who somebody is, for that person or by this user: wait.
  'too-many-tries',
] as const;
export type PostingEngineReason = (typeof POSTING_ENGINE_REASONS)[number];
/** What is said of a save from outside that hands over too much. */
export const TOO_MUCH_WORDS = 'This is more than can be taken in one go. Make it smaller, or send it in two parts.';

/**
 * 409 `POSTING_REFUSED`: a ledger refused what a row asked of it, or a
 * posting rule did. `details.reason` is one of the add-on contract's reasons
 * or one of `POSTING_ENGINE_REASONS`; `left` and `item` are told only to a
 * caller who may read the ledger's own tables.
 */
export class PostingRefusedError extends AppError {
  override readonly name = 'PostingRefusedError';

  constructor(
    message: string,
    details: {
      reason: string;
      ledger?: string;
      posting?: string;
      line?: number;
      path?: (string | number)[];
      left?: string;
      item?: string;
      rows?: number;
      /** How many receipts this waits for (`rows-waiting`). */
      waiting?: number;
      table?: string;
      column?: string;
      phase?: 'reserve' | 'post' | 'reverse';
      /** Seconds until the next proof is taken (`too-many-tries`). */
      retryAfterSeconds?: number;
      /** Which public answer the ledger's own refusals become. */
      family?: 'stock' | 'value';
      /** Which add-on has something on the row, and why it cannot be asked (`add-on-holds`). */
      addOn?: string;
      name?: string;
      cause?: 'off' | 'away' | 'unread';
    },
  ) {
    super(409, 'POSTING_REFUSED', message, details);
  }
}

/**
 * 422 `ADD_ON_UNTRUSTED`: a package whose code would decide inside a save,
 * from a source Adminium cannot vouch for. It is stored and never run.
 */
export class AddOnUntrustedError extends AppError {
  override readonly name = 'AddOnUntrustedError';

  constructor(key: string, version: string) {
    super(
      422,
      'ADD_ON_UNTRUSTED',
      `"${key}" ${version} carries code that decides inside a save, and this package is neither one Adminium ships nor one from its catalogue. It is stored, and nothing of it runs.`,
      { key, version, stored: true },
    );
  }
}

/**
 * 409 `ADJUST_REFUSED`: a typed code, or a reduction staff gave by hand, was
 * refused in a staff save. `details.column` is where it was typed;
 * `details.reason` is one of the add-on contract's reasons or one of
 * Adminium's own (`frozen`, `not-allowed`, `refund-over`); `max`, `amount`
 * and `name` say what would be accepted, where the reason has one.
 */
export class AdjustRefusedError extends AppError {
  override readonly name = 'AdjustRefusedError';

  constructor(message: string, details: { column?: string; reason: string; max?: string; amount?: string; name?: string }) {
    super(409, 'ADJUST_REFUSED', message, details);
  }
}

/**
 * 409 `CHECK_REFUSED`: an order line's design may not be ordered as it is, in
 * a staff save. `details.column` is the line's design link; `details.reason`
 * is one of the design-check contract's reasons or one of Adminium's own (a
 * feature used and not paid for, one paid for and not used, one paid twice,
 * a design too large to check, an add-on that cannot be asked or did not
 * answer); `part` is the part of the design it is about, `feature` the
 * feature; `refusals` every reason the add-on gave.
 */
export class CheckRefusedError extends AppError {
  override readonly name = 'CheckRefusedError';

  constructor(message: string, details: { column: string; reason: string; part?: string; feature?: string; refusals?: { part?: string; reason: string }[] }) {
    super(409, 'CHECK_REFUSED', message, details);
  }
}

/**
 * The database as a whole is away: refused, reset, out of connections,
 * shutting down. Anything else an operation meets is that operation's own.
 */
export function isConnectionWideError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const code = String((error as { code?: unknown }).code ?? '');
  const message = String((error as { message?: unknown }).message ?? '');
  return (
    /^(ECONNREFUSED|ECONNRESET|ETIMEDOUT|EPIPE|ENOTFOUND|EHOSTUNREACH|EAI_AGAIN|PROTOCOL_CONNECTION_LOST|ER_CON_COUNT_ERROR|ER_ACCESS_DENIED_ERROR|08\w{3}|57P0[1-3]|53300|SQLITE_CANTOPEN|SQLITE_NOTADB|SQLITE_CORRUPT)$/.test(code) ||
    /Connection terminated|connection is closed|Pool is closed|pool has ended|Cannot enqueue|database connection is not open/i.test(message)
  );
}

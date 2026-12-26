// SPDX-License-Identifier: MIT
/**
 * Session mechanics.
 *
 * Opaque tokens: `adms_` + 32 random bytes base64url; only the SHA-256 hex of
 * the full token string is stored in `adminium_sessions`. The cookie
 * `adminium_session` is httpOnly, SameSite=Lax, signed, path `/`, and Secure
 * whenever the request arrived over https. Expiry is sliding: 7 days idle
 * (from `last_seen_at`) and an absolute lifetime the workspace sets
 * (`auth.sessionTtlHours`, default 720 h = 30 days) counted from `created_at`
 * and persisted as `expires_at`. 2FA login challenges reuse the same table
 * with an `admc_` token prefix and a 5-minute TTL — the prefix guarantees a
 * challenge token can never authenticate as a session.
 *
 * "Keep me signed in" is the row's `persistent` flag, and it decides only the
 * cookie: `Max-Age` when ticked, a browser-session cookie when not. The row
 * expires on the same schedule either way. A challenge carries the flag to
 * the session it becomes, and a re-minted session inherits it.
 */
import { createHash, randomBytes, randomInt } from 'node:crypto';

import type { FastifyReply, FastifyRequest } from 'fastify';
import { SESSION_TOUCH_INTERVAL_MS, readBool, sessionsRepo, settingsRepo, type MetaDb, type Session } from '@adminium/meta';

import { forgetKeeper } from '../offline/owner.js';
import { isSecureRequest } from '../security/secure-request.js';

export { isSecureRequest };

export const SESSION_COOKIE = 'adminium_session';

export const SESSION_TOKEN_PREFIX = 'adms_';
export const CHALLENGE_TOKEN_PREFIX = 'admc_';
export const RESET_TOKEN_PREFIX = 'admr_';

/** Sliding-expiry defaults. */
export const SESSION_IDLE_TTL_MS = 7 * 86_400_000; // 7 days idle
/** Absolute-lifetime fallback when `auth.sessionTtlHours` cannot be read. */
export const SESSION_ABSOLUTE_TTL_MS = 30 * 86_400_000; // 30 days absolute
/** 2FA login challenge: 5 minutes, single-use. */
export const CHALLENGE_TTL_MS = 5 * 60_000;
/** Password-reset tokens: single-use, 30-minute TTL. */
export const RESET_TOKEN_TTL_MS = 30 * 60_000;

/** `<prefix>` + 32 random bytes base64url (43 chars of payload). */
export function mintToken(prefix: string): string {
  return `${prefix}${randomBytes(32).toString('base64url')}`;
}

/** Crockford's base 32: no I, L, O or U to misread off a printed slip. */
const SLIP_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const SLIP_LENGTH = 10;

/** A code short enough to type off a printed slip: 50 bits, only as good as the limit on guessing it. */
export function mintSlipCode(): string {
  let code = '';
  for (let at = 0; at < SLIP_LENGTH; at += 1) code += SLIP_ALPHABET[randomInt(SLIP_ALPHABET.length)];
  return code;
}

/** As a person reads it off the paper: `ABCDE-FGHJK`. */
export const slipCodeText = (code: string): string => `${code.slice(0, 5)}-${code.slice(5)}`;

/**
 * A sign-in link's token as it was stored. A printed code may come back in
 * lower case, with spaces or a hyphen, and with I, L and O for 1 and 0.
 * Anything else is left exactly as it came.
 */
export function canonicalResetToken(input: string): string {
  const trimmed = input.trim();
  if (trimmed.startsWith(RESET_TOKEN_PREFIX)) return trimmed;
  const code = trimmed.toUpperCase().replace(/[\s-]/g, '').replace(/[IL]/g, '1').replace(/O/g, '0');
  return code.length === SLIP_LENGTH && [...code].every((char) => SLIP_ALPHABET.includes(char)) ? code : trimmed;
}

/** SHA-256 hex of the full token string — the only form stored at rest. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export interface RequestMeta {
  ip?: string | null | undefined;
  userAgent?: string | null | undefined;
}

export interface MintedSession {
  token: string;
  session: Session;
}

export interface MintOptions {
  /**
   * "Keep me signed in". Default true — the behaviour of every client that
   * never asked, and of the sign-ins that have no checkbox (first-run setup,
   * the desktop shell).
   */
  persistent?: boolean | undefined;
  /** This session's own idle limit; absent, the server's. A shared device's is short. */
  idleMs?: number | null | undefined;
}

/** How long a session on a shared device lasts untouched: the next person must not find it open. */
export const SHARED_DEVICE_IDLE_MS = 120_000;

/** How long this session may sit untouched. */
export function sessionIdleMs(session: Pick<Session, 'idleMs'>): number {
  return session.idleMs ?? SESSION_IDLE_TTL_MS;
}

/**
 * How often its last-seen time is written. The usual minute would eat half of a
 * two-minute limit: somebody working steadily could still be timed out.
 */
export function sessionTouchInterval(session: Pick<Session, 'idleMs'>): number {
  return session.idleMs == null ? SESSION_TOUCH_INTERVAL_MS : Math.min(SESSION_TOUCH_INTERVAL_MS, Math.floor(session.idleMs / 4));
}

const HOUR_MS = 3_600_000;

/**
 * The workspace's absolute session lifetime (`auth.sessionTtlHours`), read
 * per mint rather than cached: an admin who shortens the policy expects the
 * very next sign-in to obey it, and sessions are minted rarely enough that
 * one indexed read costs nothing. Unset ⇒ the registry default (720 h),
 * which is {@link SESSION_ABSOLUTE_TTL_MS}.
 */
export async function sessionAbsoluteTtlMs(meta: MetaDb): Promise<number> {
  return (await settingsRepo(meta).get('auth.sessionTtlHours')) * HOUR_MS;
}

/**
 * Creates a full session row and returns the plaintext token exactly once.
 * `absoluteDeadline` caps `expires_at` below the workspace's horizon so
 * rotation never extends the original absolute lifetime.
 */
export async function createSession(
  meta: MetaDb,
  userId: string,
  reqMeta: RequestMeta = {},
  at: number = Date.now(),
  options: MintOptions & { absoluteDeadline?: number | undefined } = {},
): Promise<MintedSession> {
  const token = mintToken(SESSION_TOKEN_PREFIX);
  const expiresAt = Math.min(
    at + (await sessionAbsoluteTtlMs(meta)),
    options.absoluteDeadline ?? Number.MAX_SAFE_INTEGER,
  );
  const session = await sessionsRepo(meta).create(
    {
      userId,
      tokenHash: hashToken(token),
      expiresAt,
      ip: reqMeta.ip ?? null,
      userAgent: reqMeta.userAgent ?? null,
      persistent: options.persistent ?? true,
      idleMs: options.idleMs ?? null,
    },
    at,
  );
  return { token, session };
}

export type SessionResolution =
  | { state: 'none' }
  | { state: 'expired'; session: Session }
  | { state: 'active'; session: Session };

/**
 * Resolves a cookie token to a session, distinguishing "no such session"
 * (`none` → UNAUTHENTICATED) from "existed but timed out" (`expired` →
 * SESSION_EXPIRED). Revoked sessions resolve to `none` — sign-out is not the
 * expired-session UX. Idle timeout: `last_seen_at + 7d`; absolute: `expires_at`.
 */
export async function resolveSessionByToken(
  meta: MetaDb,
  token: string,
  at: number = Date.now(),
): Promise<SessionResolution> {
  if (!token.startsWith(SESSION_TOKEN_PREFIX)) return { state: 'none' };
  const session = await meta.db
    .selectFrom('adminium_sessions')
    .selectAll()
    .where('tokenHash', '=', hashToken(token))
    .executeTakeFirst();
  if (session === undefined || session.revokedAt !== null) return { state: 'none' };
  if (at >= session.expiresAt || at >= session.lastSeenAt + sessionIdleMs(session)) {
    return { state: 'expired', session };
  }
  return { state: 'active', session };
}

/** The row's "Keep me signed in" answer — challenge rows included. */
export function isPersistentSession(session: Session): boolean {
  return readBool(session.persistent);
}

/**
 * Privilege-boundary rotation hook: revokes the old row and mints a fresh
 * token for the same user, keeping the original absolute deadline and the
 * "Keep me signed in" answer. Call on
 * login step-ups, role changes, and password changes that keep the current
 * session alive.
 */
export async function rotateSession(
  meta: MetaDb,
  session: Session,
  reqMeta: RequestMeta = {},
  at: number = Date.now(),
): Promise<MintedSession> {
  await sessionsRepo(meta).revoke(session.id, at);
  return createSession(meta, session.userId, reqMeta, at, {
    absoluteDeadline: session.expiresAt,
    persistent: isPersistentSession(session),
    idleMs: session.idleMs,
  });
}

/**
 * Mints a 5-minute single-use 2FA challenge row (`admc_` prefix). `persistent`
 * is stored on it so /auth/2fa/verify can honour the checkbox it never saw.
 */
export async function createChallenge(
  meta: MetaDb,
  userId: string,
  reqMeta: RequestMeta = {},
  at: number = Date.now(),
  options: MintOptions = {},
): Promise<MintedSession> {
  const token = mintToken(CHALLENGE_TOKEN_PREFIX);
  const session = await sessionsRepo(meta).create(
    {
      userId,
      tokenHash: hashToken(token),
      expiresAt: at + CHALLENGE_TTL_MS,
      ip: reqMeta.ip ?? null,
      userAgent: reqMeta.userAgent ?? null,
      persistent: options.persistent ?? true,
      idleMs: options.idleMs ?? null,
    },
    at,
  );
  return { token, session };
}

/**
 * True for the 2FA-challenge rows that share `adminium_sessions`, which would
 * otherwise show up in a user's device list for their five-minute life.
 *
 * The test is exact, not a threshold: {@link createChallenge} is the only
 * writer whose window is precisely {@link CHALLENGE_TTL_MS}, while a real
 * session's is `auth.sessionTtlHours` (registry floor 1 h) or — when rotation
 * caps it at an older deadline — an arbitrary millisecond value that would
 * have to land on exactly five minutes to collide.
 */
export function isChallengeSession(session: Session): boolean {
  return session.expiresAt - session.createdAt === CHALLENGE_TTL_MS;
}

/**
 * Atomically consumes a challenge token: the first caller revokes the row and
 * wins; replays, expired, or non-challenge tokens return `null`.
 */
export async function consumeChallenge(
  meta: MetaDb,
  token: string,
  at: number = Date.now(),
): Promise<Session | null> {
  if (!token.startsWith(CHALLENGE_TOKEN_PREFIX)) return null;
  const row = await sessionsRepo(meta).findValidByTokenHash(hashToken(token), at);
  if (row === null) return null;
  const consumed = await sessionsRepo(meta).revoke(row.id, at);
  return consumed ? row : null;
}


/**
 * Cookie contract: httpOnly, SameSite=Lax, signed, path /.
 *
 * `maxAge` stays the 30-day ceiling even when `auth.sessionTtlHours` is
 * shorter: the row's `expires_at` is the authority, and a cookie that outlives
 * it resolves to `expired` — "your session has expired" — instead of silently
 * vanishing into "you were never signed in".
 *
 * A non-persistent session ("Keep me signed in" unticked) gets no `maxAge`
 * and no `expires` at all: a browser-session cookie, dropped when the browser
 * closes. Browsers that restore the last session may keep it, which is why
 * the row's own expiry still applies.
 */
export function sessionCookieOptions(secure: boolean, persistent = true) {
  const base = { path: '/', httpOnly: true, sameSite: 'lax', signed: true, secure } as const;
  return persistent ? { ...base, maxAge: Math.floor(SESSION_ABSOLUTE_TTL_MS / 1000) } : base;
}

/**
 * The session cookie's name on this server: `adminium_session`, or one named
 * for the port while the server runs `adminium design` (browsers send a
 * cookie to every port of a host, so two projects would read each other's).
 */
export function sessionCookieNameOf(request: FastifyRequest): string {
  const server = request.server as { sessionCookieName?: unknown };
  return typeof server.sessionCookieName === 'string' ? server.sessionCookieName : SESSION_COOKIE;
}

/** Sets the cookie for a freshly minted session; its row decides persistence. */
export function setSessionCookie(reply: FastifyReply, minted: MintedSession, request: FastifyRequest): void {
  void reply.setCookie(
    sessionCookieNameOf(request),
    minted.token,
    sessionCookieOptions(isSecureRequest(request), isPersistentSession(minted.session)),
  );
  // Somebody else signs in here: what this browser keeps is not theirs.
  forgetKeeper(reply, request, minted.session.userId);
}

export function clearSessionCookie(reply: FastifyReply, request: FastifyRequest): void {
  const { path, httpOnly, sameSite, signed, secure } = sessionCookieOptions(isSecureRequest(request));
  void reply.clearCookie(sessionCookieNameOf(request), { path, httpOnly, sameSite, signed, secure });
  forgetKeeper(reply, request);
}

/** Reads and unsigns the session cookie; `null` on absent/tampered values. */
export function readSessionCookie(request: FastifyRequest): string | null {
  const raw = request.cookies[sessionCookieNameOf(request)];
  if (raw === undefined) return null;
  const unsigned = request.unsignCookie(raw);
  return unsigned.valid && unsigned.value !== null ? unsigned.value : null;
}

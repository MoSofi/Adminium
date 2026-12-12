// SPDX-License-Identifier: AGPL-3.0-only
/**
 * PACKAGES CHECKED BY THE SERVER'S OPERATOR BEFORE THEY ARE SERVED.
 *
 * With `ADMINIUM_PACKAGE_REVIEW=operator` (off by default: an ordinary server
 * is unchanged), a package nobody vouches for is HELD until the operator's
 * verdict on its bytes:
 *
 *  - vouched means the bytes are the build's own bundle, a catalogue download
 *    the store checked against the catalogue's hash, or a kept copy of one of
 *    those (`decider-trust.ts`). Anything else, an upload above all, is not;
 *  - a verdict is a row of `adminium_package_reviews` naming the package's
 *    `sha512` (its tarball's, as the store's pin records it). A package is
 *    served only while a row with THAT sha512 says `passed`, so a pass never
 *    covers other bytes under the same key and version;
 *  - held means: it cannot be installed or updated to (so the version that is
 *    live stays live), and an installed one (restored from an archive, put
 *    back after a redeploy, installed before the switch) is not served to
 *    visitors, and its dashboard code only to the install's admins.
 *
 * Every door asks {@link PackageReviews.held}: the installer for an install or
 * an update, the skin's config and file route, the add-on code routes and the
 * customer config. No door keeps a flag of its own.
 *
 * The operator is told of each package to check by a signed instance event
 * (`package.uploaded`), and answers on the operator endpoint
 * (`POST /api/v1/operator/packages/<id>/verdict`). Its renderer may look at a
 * held skin through a one-use preview ticket ({@link PackageReviews.issueTicket}),
 * on the preview's own address only, as a viewer with no role.
 *
 * The rows are never archived: a restore holds every such package again, and
 * the start-up sweep tells the operator of each one ({@link PackageReviews.sweep}).
 */
import { createHash, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { auditRepo, packageReviewsRepo, type MetaDb, type PackageReview, type PackageReviewKind } from '@adminium/meta';

import { AppError, NotFoundError } from '../errors.js';
import { deciderTrusted } from './decide.js';
import { trustSources } from './decider-trust.js';
import { TREE_PIN_SUFFIX, type AddOnStore } from './store.js';

declare module 'fastify' {
  interface FastifyInstance {
    /** The operator's check of uploaded packages (`add-ons/package-review.ts`); review off on an ordinary server. */
    packageReviews: PackageReviews;
  }
}

/** The day an upload cap counts over. */
export const UPLOAD_WINDOW_MS = 24 * 60 * 60 * 1000;
/** How long a preview ticket may wait to be opened. */
export const PREVIEW_TICKET_MS = 5 * 60_000;
/** How long the preview it opens lasts. */
export const PREVIEW_SESSION_MS = 15 * 60_000;
/** The preview's cookie. */
export const PREVIEW_COOKIE = 'adminium_package_preview';
/** How long Studio keeps telling the admin of a refused upload. */
export const REFUSED_NOTICE_MS = 30 * 24 * 60 * 60 * 1000;
/** How long an answer of {@link PackageReviews.held} is kept before it is read again. */
const HELD_MEMO_MS = 30_000;

/** 409 `PACKAGE_UNDER_REVIEW`: the operator has not passed these bytes. `details: { kind, key, version, state, reason }`. */
export class PackageUnderReviewError extends AppError {
  override readonly name = 'PackageUnderReviewError';

  constructor(kind: PackageReviewKind, key: string, version: string, held: Held) {
    super(
      409,
      'PACKAGE_UNDER_REVIEW',
      held.state === 'refused'
        ? `"${key}" ${version} was refused by the server operator's check${held.reason === null ? '' : `: ${held.reason}`}. It is not installed or served.`
        : `"${key}" ${version} is being checked by the server's operator. It can be installed once the check passes; this usually takes a few minutes.`,
      { kind, key, version, state: held.state, reason: held.reason },
    );
  }
}

/** 429 `UPLOAD_LIMIT_REACHED`: this server's uploads for the day are used. `details: { limit, retryAfter }` (seconds). */
export class UploadLimitError extends AppError {
  override readonly name = 'UploadLimitError';

  constructor(limit: number, retryAfter: number) {
    super(
      429,
      'UPLOAD_LIMIT_REACHED',
      limit === 0
        ? 'This server takes no package uploads.'
        : `This server takes ${String(limit)} package uploads a day, and they are used. Try again later.`,
      { limit, retryAfter },
    );
  }
}

/** Why a package is held: waiting for the check, refused by it, or never told (an install found with no verdict). */
export interface Held {
  state: 'pending' | 'refused' | 'unreviewed';
  reviewId: string | null;
  reason: string | null;
}

/** A preview a ticket opened: one held skin package, for one app's customer side, until it ends. */
export interface PreviewSession {
  reviewId: string;
  sha512: string;
  key: string;
  version: string;
  /** The app the skin is for: its customer side is the only place the preview applies. */
  appKey: string;
  /** Where the ticket sends the renderer once it is spent: the first customer page. */
  path: string;
  expiresAt: number;
}

export interface PackageReviewsOptions {
  meta: MetaDb;
  /** `ADMINIUM_PACKAGE_REVIEW=operator`. */
  on: boolean;
  /** `ADMINIUM_PACKAGE_UPLOADS_PER_DAY`. */
  perDay: number;
  stores: Record<PackageReviewKind, Pick<AddOnStore, 'dirFor' | 'removeVersion'>>;
  /**
   * The add-on releases the catalogue publishes, `key@version` → `sha512-…`,
   * as this server last fetched them (the cached feed a catalogue download is
   * checked against). An installed add-on whose bytes are a published release
   * is the catalogue's, and is never held. Absent: none known.
   */
  catalogue?: (() => Promise<ReadonlyMap<string, string>>) | undefined;
  now?: () => number;
}

export interface PackageReviews {
  readonly on: boolean;
  /** Null when the package may be served; why not otherwise. Always null with review off. */
  held(kind: PackageReviewKind, key: string, version: string): Promise<Held | null>;
  /** Throws {@link PackageUnderReviewError} when {@link held} says so. */
  refuseHeld(kind: PackageReviewKind, key: string, version: string): Promise<void>;
  /** The `sha512-…` the store's pin records for a package version; null when it has none it can read. */
  integrityOf(kind: PackageReviewKind, key: string, version: string): Promise<string | null>;
  /** Throws {@link UploadLimitError} when the day's uploads are used. Nothing with review off. */
  refuseOverCap(): Promise<void>;
  /**
   * An upload was staged: its row, `pending` and told to the operator, or the
   * passed row of the same bytes (passed at once, nothing told). Null with
   * review off, or when its bytes are vouched for.
   */
  recordUpload(input: { kind: PackageReviewKind; key: string; version: string; sha512: string; userId: string | null }): Promise<PackageReview | null>;
  /**
   * A kept copy repacked from a tree whose bytes the operator passed: its own
   * hash is passed too (the same files), so a package put back from it after a
   * redeploy is served at once. Nothing with review off, or when the tree's
   * bytes have no pass.
   */
  carryPass(input: { kind: PackageReviewKind; key: string; version: string; treeSha512: string; copySha512: string }): Promise<boolean>;
  /** Installed packages that are held and were never told: a `pending` row each, told. Returns how many. */
  sweep(installed: readonly { kind: PackageReviewKind; key: string; version: string }[]): Promise<number>;
  /**
   * Uploads the operator refused in the last {@link REFUSED_NOTICE_MS} whose
   * version was not checked again since: what Studio tells the admin, with the
   * operator's words. Empty with review off.
   */
  recentRefusals(): Promise<{ kind: PackageReviewKind; key: string; version: string; reason: string | null; decidedAt: number }[]>;
  /** The newest row for a package version's current bytes; null when none. */
  reviewOf(kind: PackageReviewKind, key: string, version: string): Promise<PackageReview | null>;
  /** The operator's verdict, bound to the bytes it read. */
  verdict(id: string, input: { verdict: 'pass' | 'refuse'; sha512: string; reason: string | null }, request: { ip: string | null; requestId: string }): Promise<PackageReview>;
  /** A one-use ticket to look at a held skin as a visitor would. */
  issueTicket(review: PackageReview, appKey: string, path: string): { ticket: string; expiresAt: number };
  /** Spends a ticket: the preview's cookie value and its session, or null when the ticket is unknown, spent or past its time. */
  redeem(ticket: string): { token: string; session: PreviewSession } | null;
  /** The preview a cookie value names, while it lasts and its package is still held with the same bytes. */
  preview(token: string): Promise<PreviewSession | null>;
  /** Tell the operator of a row (set once the instance events exist). */
  setTeller(tell: ((reviewId: string) => void) | null): void;
  /** Hear each verdict (a package passed or refused): what is served may have changed. */
  onDecided(listener: (review: PackageReview) => void): () => void;
  /** Forget what {@link held} keeps. */
  forget(): void;
}

/** What Studio is told of a review: its state and, refused, the operator's words. */
export interface ReviewDto {
  id: string;
  state: 'pending' | 'passed' | 'refused' | 'unreviewed';
  reason: string | null;
}

export function reviewDto(review: PackageReview): ReviewDto {
  return { id: review.id, state: review.state, reason: review.reason };
}

/** A held package as Studio is told of it. */
export function heldDto(held: Held): ReviewDto {
  return { id: held.reviewId ?? '', state: held.state, reason: held.reason };
}

const hashed = (value: string): string => createHash('sha256').update(value, 'utf8').digest('hex');

export function createPackageReviews(opts: PackageReviewsOptions): PackageReviews {
  const { meta, on } = opts;
  const now = opts.now ?? Date.now;
  // Made at first use: a server with review off never reads the table.
  let made: ReturnType<typeof packageReviewsRepo> | null = null;
  const r = (): ReturnType<typeof packageReviewsRepo> => (made ??= packageReviewsRepo(meta));
  const memo = new Map<string, { at: number; value: Held | null }>();
  const tickets = new Map<string, Omit<PreviewSession, 'expiresAt'> & { expiresAt: number }>();
  const sessions = new Map<string, PreviewSession>();
  const listeners = new Set<(review: PackageReview) => void>();
  let tell: ((reviewId: string) => void) | null = null;

  async function integrityOf(kind: PackageReviewKind, key: string, version: string): Promise<string | null> {
    try {
      const pin = JSON.parse(await readFile(`${opts.stores[kind].dirFor(key, version)}${TREE_PIN_SUFFIX}`, 'utf8')) as { key?: unknown; version?: unknown; integrity?: unknown };
      return pin.key === key && pin.version === version && typeof pin.integrity === 'string' ? pin.integrity : null;
    } catch {
      return null;
    }
  }

  /** Whether the bytes are vouched for without a verdict: an add-on's bundle, catalogue download or trusted kept copy. */
  async function vouched(kind: PackageReviewKind, key: string, version: string, sha512: string): Promise<boolean> {
    // No environment: a developer's list is not a judgement of the bytes.
    if (kind === 'add-on') return deciderTrusted({ key, version, integrity: sha512 }, await trustSources(meta, {}));
    // An app carries no deciding code, so nothing records its catalogue bytes: one is held only once an upload made a row for it.
    return (await r().ofVersion('app', key, version)).length === 0;
  }

  /**
   * Bytes the catalogue publishes for this release: recorded as a passed
   * review from the catalogue (never as trust for deciding code), once.
   * Covers a catalogue add-on installed before downloads recorded their hash.
   */
  async function catalogueRelease(kind: PackageReviewKind, key: string, version: string, sha512: string): Promise<boolean> {
    if (kind !== 'add-on' || opts.catalogue === undefined) return false;
    let published: string | undefined;
    try {
      published = (await opts.catalogue()).get(`${key}@${version}`);
    } catch {
      return false;
    }
    if (published !== sha512) return false;
    const rows = await r().ofVersion(kind, key, version);
    if (!rows.some((row) => row.sha512 === sha512 && row.state === 'passed')) {
      await r().create({ kind, key, version, sha512, source: 'catalogue', state: 'passed' }, now());
    }
    return true;
  }

  async function heldNow(kind: PackageReviewKind, key: string, version: string): Promise<Held | null> {
    const sha512 = await integrityOf(kind, key, version);
    if (sha512 !== null && (await catalogueRelease(kind, key, version, sha512))) return null;
    const rows = await r().ofVersion(kind, key, version);
    // No pin to read: what was installed cannot be told from what is on disk, so it is held (said as refused when it was, and removed).
    if (sha512 === null) {
      const newest = rows[0];
      return newest?.state === 'refused' ? { state: 'refused', reviewId: newest.id, reason: newest.reason } : { state: 'unreviewed', reviewId: newest?.id ?? null, reason: null };
    }
    if (await vouched(kind, key, version, sha512)) return null;
    const mine = rows.filter((row) => row.sha512 === sha512);
    if (mine.some((row) => row.state === 'passed')) return null;
    const newest = mine[0];
    if (newest === undefined) return { state: 'unreviewed', reviewId: null, reason: null };
    return { state: newest.state === 'refused' ? 'refused' : 'pending', reviewId: newest.id, reason: newest.reason };
  }

  async function held(kind: PackageReviewKind, key: string, version: string): Promise<Held | null> {
    if (!on) return null;
    const id = `${kind}:${key}@${version}`;
    const kept = memo.get(id);
    if (kept !== undefined && now() - kept.at < HELD_MEMO_MS) return kept.value;
    const value = await heldNow(kind, key, version);
    memo.set(id, { at: now(), value });
    return value;
  }

  function forget(): void {
    memo.clear();
  }

  async function told(row: PackageReview): Promise<void> {
    forget();
    tell?.(row.id);
  }

  return {
    on,
    held,
    async refuseHeld(kind, key, version) {
      const reason = await held(kind, key, version);
      if (reason !== null) throw new PackageUnderReviewError(kind, key, version, reason);
    },
    integrityOf,
    async refuseOverCap() {
      if (!on) return;
      const since = now() - UPLOAD_WINDOW_MS;
      const { count, oldest } = await r().uploadsSince(since);
      if (count < opts.perDay) return;
      const retryAfter = oldest === null ? 60 : Math.max(1, Math.ceil((oldest + UPLOAD_WINDOW_MS - now()) / 1000));
      throw new UploadLimitError(opts.perDay, retryAfter);
    },
    async recordUpload(input) {
      if (!on) return null;
      const { kind, key, version, sha512 } = input;
      if (kind === 'add-on' && (await vouched(kind, key, version, sha512))) return null;
      const rows = await r().ofVersion(kind, key, version);
      // The same bytes again: their verdict stands, whichever it was. Only a pass needs no new row.
      const passed = rows.find((row) => row.sha512 === sha512 && row.state === 'passed');
      if (passed !== undefined) return passed;
      const waiting = rows.find((row) => row.sha512 === sha512 && row.state === 'pending');
      if (waiting !== undefined) return waiting;
      const row = await r().create({ kind, key, version, sha512, source: 'upload', uploadedBy: input.userId }, now());
      await told(row);
      return row;
    },
    async carryPass(input) {
      if (!on) return false;
      const rows = await r().ofVersion(input.kind, input.key, input.version);
      if (!rows.some((row) => row.sha512 === input.treeSha512 && row.state === 'passed')) return false;
      if (rows.some((row) => row.sha512 === input.copySha512 && row.state === 'passed')) return true;
      // A refusal of the copy's bytes stands: a pass of the original does not undo it.
      if (rows.some((row) => row.sha512 === input.copySha512 && row.state === 'refused')) return false;
      await r().create({ kind: input.kind, key: input.key, version: input.version, sha512: input.copySha512, source: 'installed', state: 'passed' }, now());
      forget();
      return true;
    },
    async sweep(installed) {
      if (!on) return 0;
      let count = 0;
      for (const pkg of installed) {
        const sha512 = await integrityOf(pkg.kind, pkg.key, pkg.version);
        if (sha512 === null) continue;
        if (await vouched(pkg.kind, pkg.key, pkg.version, sha512)) continue;
        if (await catalogueRelease(pkg.kind, pkg.key, pkg.version, sha512)) continue;
        const rows = (await r().ofVersion(pkg.kind, pkg.key, pkg.version)).filter((row) => row.sha512 === sha512);
        if (rows.length > 0) continue;
        const row = await r().create({ kind: pkg.kind, key: pkg.key, version: pkg.version, sha512, source: 'installed' }, now());
        await told(row);
        count += 1;
      }
      return count;
    },
    async recentRefusals() {
      if (!on) return [];
      const since = now() - REFUSED_NOTICE_MS;
      const newest = new Map<string, PackageReview>();
      // Newest first: the first row seen for a version is its latest word.
      for (const row of await r().list({ limit: 500 })) {
        const id = `${row.kind}:${row.key}@${row.version}`;
        if (!newest.has(id)) newest.set(id, row);
      }
      return [...newest.values()]
        .filter((row) => row.state === 'refused' && row.source === 'upload' && (row.decidedAt ?? 0) >= since)
        .map((row) => ({ kind: row.kind, key: row.key, version: row.version, reason: row.reason, decidedAt: row.decidedAt ?? row.createdAt }));
    },
    async reviewOf(kind, key, version) {
      const sha512 = await integrityOf(kind, key, version);
      return (await r().ofVersion(kind, key, version)).find((row) => row.sha512 === sha512) ?? null;
    },
    async verdict(id, input, request) {
      const row = await r().get(id);
      if (row === null) throw new NotFoundError('No package review has this id.');
      if (row.sha512 !== input.sha512) {
        throw new AppError(409, 'CONFLICT', 'This verdict is for other bytes than the package this review holds.', { reason: 'REVIEW_HASH_MISMATCH', sha512: row.sha512 });
      }
      const state = input.verdict === 'pass' ? 'passed' : 'refused';
      if (row.state === state) return row;
      if (!(await r().decide(id, { state, reason: state === 'refused' ? input.reason : null }, now()))) {
        throw new AppError(409, 'CONFLICT', `This package was ${row.state} already, and a refused package cannot be passed.`, { reason: 'REVIEW_DECIDED', state: row.state });
      }
      const after = (await r().get(id)) as PackageReview;
      forget();
      // Refused and installed nowhere: the bytes go. An installed one stays, held, for its admins to uninstall (its tables are theirs).
      if (state === 'refused') {
        // key-wide: installed on any database keeps the bytes.
        const installed = await meta.db
          .selectFrom('adminium_manifests')
          .select('version')
          .where('kind', '=', row.kind)
          .where('manifestKey', '=', row.key)
          .where('version', '=', row.version)
          .executeTakeFirst();
        if (installed === undefined && (await integrityOf(row.kind, row.key, row.version)) === row.sha512) {
          await opts.stores[row.kind].removeVersion(row.key, row.version).catch(() => undefined);
        }
      }
      // A preview of a decided package ends now.
      for (const [token, session] of sessions) if (session.reviewId === id) sessions.delete(token);
      await auditRepo(meta).append({
        actorKind: 'system',
        actorLabel: 'Server operator',
        category: 'add-on',
        action: state === 'passed' ? 'operator.package.passed' : 'operator.package.refused',
        changes: { before: { state: row.state }, after: { kind: row.kind, key: row.key, version: row.version, sha512: row.sha512, state, reason: after.reason } },
        ip: request.ip,
        requestId: request.requestId,
      });
      for (const listener of listeners) listener(after);
      return after;
    },
    issueTicket(review, appKey, path) {
      const ticket = randomBytes(32).toString('base64url');
      const expiresAt = now() + PREVIEW_TICKET_MS;
      for (const [id, kept] of tickets) if (kept.expiresAt <= now()) tickets.delete(id);
      tickets.set(hashed(ticket), { reviewId: review.id, sha512: review.sha512, key: review.key, version: review.version, appKey, path, expiresAt });
      return { ticket, expiresAt };
    },
    redeem(ticket) {
      const id = hashed(ticket);
      const kept = tickets.get(id);
      // Spent before anything else: a ticket opens one preview, however it ends.
      tickets.delete(id);
      if (kept === undefined || kept.expiresAt <= now()) return null;
      const token = randomBytes(32).toString('base64url');
      const session: PreviewSession = { ...kept, expiresAt: now() + PREVIEW_SESSION_MS };
      for (const [other, seen] of sessions) if (seen.expiresAt <= now()) sessions.delete(other);
      sessions.set(hashed(token), session);
      return { token, session };
    },
    async preview(token) {
      const id = hashed(token);
      const session = sessions.get(id);
      if (session === undefined) return null;
      if (session.expiresAt <= now()) {
        sessions.delete(id);
        return null;
      }
      // Still the bytes the operator is looking at, and still waiting: otherwise the preview is over.
      const row = await r().get(session.reviewId);
      if (row === null || row.state !== 'pending' || row.sha512 !== session.sha512 || (await integrityOf('add-on', session.key, session.version)) !== session.sha512) {
        sessions.delete(id);
        return null;
      }
      return session;
    },
    setTeller(next) {
      tell = next;
    },
    onDecided(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    forget,
  };
}

/** A server with review off: nothing is ever held. For harnesses that build a route without one. */
export const NO_PACKAGE_REVIEWS: PackageReviews = createPackageReviews({
  meta: null as unknown as MetaDb,
  on: false,
  perDay: 0,
  stores: { 'add-on': { dirFor: () => '', removeVersion: async () => undefined }, app: { dirFor: () => '', removeVersion: async () => undefined } },
});

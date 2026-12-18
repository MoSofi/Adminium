// SPDX-License-Identifier: AGPL-3.0-only
/**
 * End-customer claims and the predicate they buy.
 *
 * ── ADMINIUM GROWS NO SECOND IDENTITY SYSTEM ───────────────────────────────
 * A claimed customer is a row in `adminium_public_sessions` and nothing else.
 * There is no user, no password, no profile — deliberately. The whole of what a
 * claim produces is a `ClaimGrant`: one column, one value, on one resource.
 * Everything downstream is that grant ANDed into a query.
 *
 * ── THE HONEST LIMIT, STATED WHERE THE CODE IS ─────────────────────────────
 * In the `lookup` tier, POSSESSION OF A REFERENCE **IS** THE CREDENTIAL. Someone
 * who knows an order number and an email is that customer as far as this
 * module is concerned. That is acceptable for "track my order" and is not
 * acceptable for a medical record, which is why `compileScope` refuses the
 * `lookup` strategy on a resource the operator marked `sensitive` —
 * boot-fatal, not advisory. The rate limiter is the only thing bounding a walk
 * of the reference space, and it is an in-process `Map`; both facts are
 * recorded rather than hidden.
 *
 * ── EVERY FAILURE IS THE SAME FAILURE ──────────────────────────────────────
 * No match, several matches, missing field, unknown column, wrong tier — one
 * outcome, `null`, and the route answers one code. A claim endpoint that says
 * "that reference exists but the email is wrong" is an oracle that turns a
 * two-factor lookup into two one-factor lookups.
 */

import { createHmac } from 'node:crypto';

import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import { compileFilter, type RecordFilter } from '../crud/filters.js';
import type { SnapshotView } from '../crud/identifiers.js';
import type { Dialect } from '@adminium/engine';
import type { CompiledResource, CompiledScope } from './scope.js';
import { mandatoryAt } from './relative-filters.js';

/** What a session is: one column pinned to one value, on one resource. */
export interface ClaimGrant {
  /** The ref the claim was made against. */
  ref: string;
  /** The column on THAT resource which identifies the claimant. */
  column: string;
  /** The value it must equal. Never sent to the browser. */
  value: unknown;
  /**
   * A session found by what the person typed (`/claim`): a keyed hash of the
   * values it was found by, as the row held them (`typedDigest`). The row is
   * asked again on every request, and a session whose row no longer holds
   * them ends: it reads back only what it typed.
   */
  typed?: string;
  /** A session that proved a mailbox: a keyed hash of the address it proved, asked again as it is used. */
  addr?: string;
}

export const CLAIM_SESSION_TTL_MS = 30 * 60_000;
/** A session found at a kiosk: one patient after another, so minutes, not half an hour. */
export const KIOSK_SESSION_TTL_MS = 3 * 60_000;

/** A resolved session, as the request path sees it. */
export interface PublicSessionContext {
  id: string;
  keyId: string;
  grant: ClaimGrant;
  /** `lookup` from matching a row's details; `verified` once an emailed code is confirmed. */
  level: 'lookup' | 'verified';
  /** How it was opened: `claim` (details), `link` (an emailed sign-in link), `token` (a row's link). Absent: a claim. */
  kind?: string | undefined;
  /** When it was opened (ms): a link's session proves the mailbox as recently as this. */
  openedAt?: number | undefined;
  /** The customer surface it was opened on; null or absent is surface one. */
  surface?: string | null | undefined;
  /** When it ends as it stands (ms), before a use slides it on: a quiz is not started past it (plan 92, LA4). */
  expiresAt?: number | undefined;
  /** The remembered device that minted it (LA13): never a code typed moments ago. */
  deviceId?: string | null | undefined;
  /**
   * Set only while a guardian acts for a linked student (`public-api/guardians.ts`): the guardian's own key. The
   * grant then carries the student's, for that one request, on an entry that lets a guardian in.
   */
  guardian?: string | undefined;
}

export function parseGrant(json: string): ClaimGrant | null {
  try {
    const parsed: unknown = JSON.parse(json);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      typeof (parsed as ClaimGrant).ref === 'string' &&
      typeof (parsed as ClaimGrant).column === 'string'
    ) {
      return parsed as ClaimGrant;
    }
  } catch {
    /* fall through */
  }
  return null;
}

/**
 * The digits of a phone number, as dialled at home: the punctuation and
 * spaces go, a `00` international prefix reads as `+`, and a national trunk
 * `0` ("07700 900123") is dropped.
 */
export function phoneDigits(value: unknown): string {
  const text = String(value ?? '').trim();
  const digits = text.replace(/\D+/g, '');
  if (text.startsWith('+')) return digits;
  if (digits.startsWith('00')) return digits.slice(2);
  return digits.startsWith('0') ? digits.slice(1) : digits;
}

/**
 * The same number, however it was typed (55 DP24): "(415) 555-0166" is
 * "+1 415 555 0166", and "07700 900123" is "+44 7700 900123". The WHOLE number
 * has to agree — never a last-four match — with room only for the country
 * code a guest leaves off: one to three digits in front of at least seven.
 */
export function samePhone(stored: unknown, supplied: unknown): boolean {
  const a = phoneDigits(stored);
  const b = phoneDigits(supplied);
  if (a.length < 7 || b.length < 7) return false;
  if (a === b) return true;
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  const extra = long.length - short.length;
  return extra >= 1 && extra <= 3 && long.endsWith(short);
}

/**
 * A code as the column's `code` rule writes it (55 F15): upper case, read as
 * Crockford — O is 0, I and L are 1 — with spaces gone and the prefix put back
 * the way the rule spells it, so "mr 4829", "MR4829" and "4829" are MR-4829.
 */
export function normaliseCode(value: unknown, rule: { prefix?: string; length: number }): string {
  const prefix = (rule.prefix ?? '').toUpperCase();
  let text = String(value ?? '')
    .toUpperCase()
    .replace(/\s+/g, '');
  const bare = prefix.replace(/[^A-Z0-9]/g, '');
  if (prefix !== '' && !text.startsWith(prefix)) {
    const body = text.replace(/[^A-Z0-9]/g, '');
    text = prefix + (body.startsWith(bare) ? body.slice(bare.length) : body);
  }
  const head = text.slice(0, prefix.length);
  const tail = text
    .slice(prefix.length)
    .replace(/[^A-Z0-9]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  return head + tail;
}

/**
 * Resolve a claim against the database.
 *
 * `match` values are compared with EQUALITY ONLY, against exactly the columns
 * the scope declared. No `like`, no ranges, no partial matches — a claim is an
 * identity check, and every operator the filter grammar offers is a way to turn
 * one into a search.
 *
 * Two kinds of column are compared by what they MEAN rather than by their
 * bytes, because a guest types them from memory: a column with a `code` rule
 * (its value normalised as the rule writes codes, then equality), and a
 * `phone` column (the whole number, however punctuated — `samePhone`). A phone
 * column is compared after the others have found the row, so it never becomes
 * a search: a claim whose every factor is a phone number keeps plain equality.
 *
 * Returns the grant on exactly one match, and `null` on anything else.
 */
export async function resolveClaim(opts: ClaimLookup): Promise<ClaimGrant | null> {
  return (await findClaim(opts))?.grant ?? null;
}

/** What a claim is resolved with. */
export interface ClaimLookup {
  db: Kysely<SourceDatabase>;
  table: ResolvedTable;
  resource: CompiledResource;
  scope: CompiledScope;
  /** Caller-supplied `{ column: value }`. */
  match: Record<string, unknown>;
  /** What the endpoint's mandatory filter is compiled against. */
  view: SnapshotView;
  dialect: Dialect;
}

/** {@link resolveClaim}, with the one row it matched. */
export async function findClaim(opts: ClaimLookup): Promise<{ grant: ClaimGrant; row: Record<string, unknown> } | null> {
  const { db, table, resource, scope, match } = opts;
  const claim = scope.claim;
  // `CompiledScope.claim` is `PublicScopeDocument['claim'] | null`, and that
  // field is itself optional — so `undefined` has to be refused alongside null.
  if (claim === null || claim === undefined) return null;
  if (resource.claim?.column === undefined) return null;

  /*
   * EVERY declared column must be supplied, and NOTHING else may be. A caller
   * who can omit one factor has a one-factor lookup; a caller who can add one
   * has a search.
   */
  const declared = [...claim.match].sort();
  const supplied = Object.keys(match).sort();
  if (declared.length !== supplied.length) return null;
  if (declared.some((c, i) => c !== supplied[i])) return null;

  const ruleOf = (column: string) => table.table.columns.find((c) => c.name === column);
  const phones = declared.filter((column) => ruleOf(column)?.validation?.format === 'phone');
  const byPhone = phones.length < declared.length ? phones : [];

  let query = db.selectFrom(table.id).selectAll();
  for (const column of declared) {
    // Resolved against the snapshot, so the identifier reaching SQL is the
    // snapshot's own — never the caller's string.
    if (!table.columns.has(column)) return null;
    if (byPhone.includes(column)) continue;
    const code = ruleOf(column)?.code;
    const value = code === undefined ? match[column] : normaliseCode(match[column], code);
    query = query.where(db.dynamic.ref(column), '=', value as never);
  }

  /*
   * THE ENDPOINT'S OWN FILTER, TOO. A claim looked rows up by
   * its match columns alone, so a row the endpoint's mandatory predicate hides
   * from every read — a cancelled booking, another venue's order — could still
   * be claimed, and the session then read it through the claim. ANDed here
   * exactly as the list path ANDs it (`crud/list.ts`).
   */
  const mandatory = mandatoryAt(resource.where, table, scope.timezone);
  if (mandatory !== null) {
    const ctx = { view: opts.view, table, canReadPii: true, dynamic: db.dynamic, dialect: opts.dialect };
    query = query.where((eb) => compileFilter(eb as never, ctx, mandatory));
  }

  // Two rows is a failed identity check, not an ambiguous one. Fetching a
  // third would tell us nothing more, so the limit is 2 — or, when a phone
  // number is still to be compared, enough rows that the one it names is there.
  const fetched = (await query.limit(byPhone.length === 0 ? 2 : 50).execute()) as Record<string, unknown>[];
  const rows = fetched.filter((row) => byPhone.every((column) => samePhone(row[column], match[column])));
  if (rows.length !== 1) return null;

  const row = rows[0] as Record<string, unknown>;
  const value = row[resource.claim.column];
  if (value === undefined || value === null) return null;

  return { grant: { ref: claim.ref, column: resource.claim.column, value }, row };
}

/**
 * A keyed hash of the values a row holds in `columns`: what a found session
 * keeps of the details it was found by, never the details themselves. Each
 * value is read as the claim compares it (a phone by its digits, a code as its
 * rule writes it, text without case or surrounding spaces), so the same row
 * hashes the same on every read, and any change to one of them does not.
 */
export function typedDigest(secret: Buffer, table: ResolvedTable, columns: readonly string[], row: Readonly<Record<string, unknown>>): string {
  const ruleOf = (column: string) => table.table.columns.find((c) => c.name === column);
  const parts = [...columns].sort().map((column) => {
    const value = row[column];
    if (value === null || value === undefined) return [column, null];
    const rule = ruleOf(column);
    if (rule?.validation?.format === 'phone') return [column, phoneDigits(value)];
    if (rule?.code !== undefined) return [column, normaliseCode(value, rule.code)];
    if (value instanceof Date) return [column, value.toISOString()];
    if (typeof value === 'string') return [column, value.normalize('NFC').trim().toLowerCase()];
    return [column, String(value)];
  });
  return createHmac('sha256', secret).update(`typed:${JSON.stringify(parts)}`).digest('hex');
}

/**
 * The predicate a session adds to ONE resource, or `null` when it adds none.
 *
 * ── THE RULE THAT MATTERS ──────────────────────────────────────────────────
 * A resource that DECLARES a claim is unreachable without a session. Not
 * "unfiltered" — unreachable. The alternative is a resource whose scoping
 * silently evaporates when the session expires, which is precisely the failure
 * this design exists to make impossible.
 *
 * Callers must therefore treat `{ reachable: false }` as a 404, using the same
 * body as an unknown ref.
 */
export function claimPredicateFor(
  resource: CompiledResource,
  session: PublicSessionContext | null,
): { reachable: true; predicate: RecordFilter | null } | { reachable: false } {
  if (resource.claim === null) return { reachable: true, predicate: null };
  // A create that may go without a session goes without one; with one, the
  // grant fills its claim column (`prepareValues`), and reaches nothing more.
  if (session === null) return resource.claim.optional === true ? { reachable: true, predicate: null } : { reachable: false };
  // A resource opened through ONE identity is not opened by a session claimed
  // through another, whatever value that session carries.
  if (resource.claim.ref !== undefined && session.grant.ref !== resource.claim.ref) return { reachable: false };

  if (resource.claim.column !== undefined) {
    /*
     * The grant applies to EVERY resource that declared a claim column, not
     * only the ref it was minted against — that is what makes "my invoices"
     * work from a session claimed on an order.
     *
     * It is not a hole, and the reason is worth stating: the operator wrote
     * `claim.column` on each of those resources in a document that `compileScope`
     * checked, so "this column identifies the same customer" is an assertion
     * they made deliberately, not one inferred from two columns sharing a name.
     * A resource without `claim` gets no predicate; a resource with one gets
     * exactly this.
     */
    return {
      reachable: true,
      predicate: { column: resource.claim.column, op: 'eq', value: session.grant.value },
    };
  }

  /*
   * `via` — ONE hop. The referencing column on this resource must equal the
   * grant's value, which is what makes "my order's line items" work without a
   * join. Two hops is a join planner with an authorization boundary inside it
   * refuses it; `compileScope` has already rejected anything deeper.
   */
  if (resource.claim.via !== undefined) {
    return {
      reachable: true,
      predicate: { column: resource.claim.via.localColumn, op: 'eq', value: session.grant.value },
    };
  }

  return { reachable: false };
}

/**
 * Combine the scope's mandatory predicate with the session's.
 *
 * Both are ANDed and neither is optional. Order is irrelevant to correctness
 * and fixed anyway so the compiled SQL is stable across requests.
 */
export function combinePredicates(
  mandatory: RecordFilter | null,
  claim: RecordFilter | null,
): RecordFilter | null {
  if (mandatory === null) return claim;
  if (claim === null) return mandatory;
  return { and: [mandatory, claim] };
}

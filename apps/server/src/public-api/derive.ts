// SPDX-License-Identifier: MIT
/**
 * DERIVED scope documents: the scope a key made from endpoint grants runs on.
 * Pure — `endpoint-service.ts` does the reading, the
 * compare-and-set and the writing.
 *
 * ── THE RUNTIME DOES NOT CHANGE ────────────────────────────────────────────
 * A key made the new way still points at a scope row, and that row holds an
 * ordinary scope document — one this file writes from the key's grants
 * instead of one an operator typed. So the resolver, `compileScope`,
 * `/public/config`, the hosted surfaces' key lookup and the DDL preflight all
 * read what they always read. "Adminium writes the scope for you" is literal.
 *
 * A key's `access` is never rewritten by an endpoint save. A method
 * the endpoint no longer offers is SUSPENDED — dropped from the document, kept
 * in the grant — and comes back if the endpoint offers it again.
 */

import type { PublicEndpoint } from '@adminium/meta';

import type { SnapshotView } from '../crud/identifiers.js';
import { plainTextLoosened } from './anonymous-caps.js';
import { personLoosened } from './person-caps.js';
import {
  canonicalMethods,
  parseDefinition,
  PUBLIC_METHODS,
  sourceTable,
  definitionToResource,
  type PublicEndpointDefinition,
  type PublicMethod,
} from './endpoint.js';
import { unbuiltEntryRuleOf } from '../crud/unbuilt-rules.js';
import {
  compileScope,
  ScopeCompileError,
  type InheritedTenantConfig,
  type PublicScopeDocument,
  type PublicScopeResource,
  type ScopeIssue,
} from './scope.js';

/* -------------------------------------------------------------- derivation */

import { hasVisitorReach, type PublicKeyKind } from './keys.js';

export type { PublicKeyKind } from './keys.js';

/** A key's grant: `{ endpointId: methods }`. */
export type AccessMap = Readonly<Record<string, readonly PublicMethod[]>>;

export interface DeriveKey {
  kind: PublicKeyKind;
  access: AccessMap;
  /**
   * The app whose own customer key this is (its manifest key), or none: a
   * key the owner made, an add-on's own link key, an app's other keys. An
   * add-on's endpoint held to an app (`app_column`) is served only through
   * such a key, held to that app's rows.
   */
  app?: string | null | undefined;
}

/** The app a key is the customer key of: what an add-on's endpoint held to an app is held to. */
export function keyApp(key: { managedBy?: string | null | undefined; purpose?: string | null | undefined }): string | null {
  return key.managedBy !== null && key.managedBy !== undefined && key.purpose === CUSTOMER_KEY_PURPOSE ? key.managedBy : null;
}

/** The purpose of the browser key every app's install makes for its public side. */
const CUSTOMER_KEY_PURPOSE = 'customer';

/**
 * An add-on's resource held to the app whose key serves it: the app's rows
 * only (a condition ANDed into every read and change), its key written on a
 * create whatever the browser sends, and the column never written by one.
 */
function heldToApp(resource: PublicScopeResource, column: string, app: string): PublicScopeResource {
  const { [column]: _values, ...writableValues } = resource.writableValues ?? {};
  const { [column]: _when, ...writableWhen } = resource.writableWhen ?? {};
  return {
    ...resource,
    where: [...resource.where, { column, op: 'eq', value: app }],
    writable: resource.writable.filter((name) => name !== column),
    defaults: { ...resource.defaults, [column]: app },
    ...(resource.writableValues === undefined ? {} : { writableValues }),
    ...(resource.writableWhen === undefined ? {} : { writableWhen }),
  };
}

export interface DeriveEndpoint {
  id: string;
  ref: string;
  definition: PublicEndpointDefinition;
}

/** A granted method the endpoint does not (or no longer) offer, or an endpoint that is gone. */
export interface SuspendedGrant {
  endpointId: string;
  /** Null when the endpoint no longer exists. */
  ref: string | null;
  methods: PublicMethod[];
}

export interface Derivation {
  document: PublicScopeDocument;
  /** Problems with the KEY's combination of grants, beyond any one endpoint. */
  issues: ScopeIssue[];
  suspended: SuspendedGrant[];
}

/** Parse a stored `access` column. Anything unreadable is an empty grant. */
export function parseAccess(text: string | null): Record<string, PublicMethod[]> {
  if (text === null) return {};
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
    const out: Record<string, PublicMethod[]> = {};
    for (const [id, methods] of Object.entries(value as Record<string, unknown>)) {
      if (!Array.isArray(methods)) continue;
      out[id] = canonicalMethods(methods.filter((m): m is PublicMethod => (PUBLIC_METHODS as readonly string[]).includes(m as string)));
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * The scope document a key's grants add up to.
 *
 * `side` follows the key's KIND and nothing else: a server key is
 * staff-side, a browser key customer-side. So a save can never flip a key's
 * side under the `adminium_public_keys.side` column the hosted surfaces
 * filter on.
 *
 * Time zone and currency are left out on purpose: they inherit from the
 * connection, so changing a business's zone is one edit.
 */
export function deriveScopeDocument(
  key: DeriveKey,
  endpointsById: ReadonlyMap<string, DeriveEndpoint>,
  view: SnapshotView | null,
): Derivation {
  const issues: ScopeIssue[] = [];
  const suspended: SuspendedGrant[] = [];
  const resources: PublicScopeResource[] = [];
  const identities: { ref: string; definition: PublicEndpointDefinition; methods: PublicMethod[] }[] = [];
  /** Each resource's endpoint and methods, by ref. */
  const served = new Map<string, { endpointId: string; methods: PublicMethod[] }>();

  for (const [endpointId, granted] of Object.entries(key.access)) {
    const endpoint = endpointsById.get(endpointId);
    if (endpoint === undefined) {
      if (granted.length > 0) suspended.push({ endpointId, ref: null, methods: canonicalMethods(granted) });
      continue;
    }
    const offered = new Set(endpoint.definition.methods);
    const effective = canonicalMethods(granted.filter((m) => offered.has(m)));
    const lost = canonicalMethods(granted.filter((m) => !offered.has(m)));
    if (lost.length > 0) suspended.push({ endpointId, ref: endpoint.ref, methods: lost });
    // A grant narrowed to nothing contributes no resource at all.
    if (effective.length === 0) continue;
    // An entry declaring a rule this server does not run yet serves nothing
    // (its filter or its limits would be skipped); kept in the grant, it
    // comes back once the rule is built and the scope is derived again.
    // A sign-in entry is never suspended (the key would have nobody to sign in
    // by, and every entry it opens would go with it): a write through it still
    // meets its table's own refusal while that table's rules are not built.
    if (endpoint.definition.identity === undefined && unbuiltEntryRuleOf(endpoint.definition as unknown as Readonly<Record<string, unknown>>) !== null) {
      suspended.push({ endpointId, ref: endpoint.ref, methods: effective });
      continue;
    }

    if (endpoint.definition.auth.role === 'service_role' && hasVisitorReach(key.kind)) {
      issues.push({
        code: 'KEY_SERVICE_ROLE_BROWSER',
        message: `"${endpoint.ref}" is a service-role endpoint, which only a server key may be granted`,
        ref: endpoint.ref,
      });
      // Left out of the document as well as reported: a browser key never
      // carries a staff resource, even in a document stored while broken.
      continue;
    }
    // Held to an app, and served through a key no app made: there is no app to hold it to, so nothing of it is served.
    const appColumn = endpoint.definition.app_column;
    if (appColumn !== undefined && (key.app ?? null) === null) {
      suspended.push({ endpointId, ref: endpoint.ref, methods: effective });
      continue;
    }
    if (endpoint.definition.identity !== undefined) {
      identities.push({ ref: endpoint.ref, definition: endpoint.definition, methods: effective });
    }
    const table = view === null ? null : sourceTable(view, endpoint.definition.source);
    const resource = definitionToResource(endpoint.ref, endpoint.definition, effective, table);
    resources.push(appColumn === undefined ? resource : heldToApp(resource, appColumn, key.app!));
    served.set(endpoint.ref, { endpointId, methods: effective });
  }

  // An entry read through a suspended one (visible with it, or claimed by
  // way of it) has nothing to read through: it is suspended with it.
  const gone = new Set(suspended.filter((s) => s.ref !== null && !served.has(s.ref)).map((s) => s.ref as string));
  for (let changed = gone.size > 0; changed; ) {
    changed = false;
    for (let i = resources.length - 1; i >= 0; i -= 1) {
      const r = resources[i]!;
      const through = [r.visibleWith?.ref, r.claim?.via?.ref].filter((ref): ref is string => ref !== undefined);
      if (!through.some((ref) => gone.has(ref))) continue;
      resources.splice(i, 1);
      gone.add(r.ref);
      const grant = served.get(r.ref);
      if (grant !== undefined) suspended.push({ endpointId: grant.endpointId, ref: r.ref, methods: grant.methods });
      changed = true;
    }
  }

  const document: PublicScopeDocument = {
    version: 1,
    side: hasVisitorReach(key.kind) ? 'customer' : 'staff',
    resources: resources.sort((a, b) => (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0)),
  };

  /*
   * The document-level claim comes from the ONE granted endpoint that carries
   * an identity. Two would be two ways to be somebody, and the claim
   * route could only honour one of them.
   */
  if (identities.length > 1) {
    issues.push({
      code: 'KEY_IDENTITY_AMBIGUOUS',
      message: `this key is granted ${identities.length} identity endpoints (${identities.map((i) => i.ref).join(', ')}); grant one`,
    });
  } else if (identities.length === 1) {
    const identity = identities[0] as (typeof identities)[number];
    const spec = identity.definition.identity;
    if (spec !== undefined) {
      if (!identity.methods.includes('GET')) {
        issues.push({
          code: 'KEY_IDENTITY_NEEDS_GET',
          message: `a claim is resolved by reading "${identity.ref}", so the key needs GET on it`,
          ref: identity.ref,
        });
      }
      document.claim = {
        strategy: spec.strategy,
        ref: identity.ref,
        match: [...spec.match],
        ...(spec.verify === undefined ? {} : { verify: spec.verify }),
        ...(spec.email === undefined ? {} : { email: spec.email }),
        ...(spec.expires === undefined ? {} : { expires: spec.expires }),
        ...(spec.stopped === undefined ? {} : { stopped: spec.stopped }),
        ...(spec.own === true ? { own: true as const } : {}),
        ...(spec.address === undefined ? {} : { address: [...spec.address] }),
        ...(spec.remember === undefined ? {} : { remember: structuredClone(spec.remember) }),
        // Every claim through this identity is proved to be a person's.
        ...(identity.definition.human_check === undefined ? {} : { humanCheck: true as const }),
      };
    }
  }
  if (identities.length === 0 && resources.some((r) => r.claim !== undefined)) {
    const gated = resources.filter((r) => r.claim !== undefined).map((r) => r.ref);
    issues.push({
      code: 'KEY_IDENTITY_MISSING',
      message: `${gated.join(', ')} need a signed-in customer, and this key is granted no identity endpoint to sign in with`,
    });
  }

  return { document, issues, suspended };
}

/** Column existence exactly as the resolver sees it, so a save and a request agree. */
function lookupOf(view: SnapshotView | null): ((table: string) => ReadonlySet<string> | null) | undefined {
  if (view === null) return undefined;
  return (table) => {
    const resolved = sourceTable(view, table);
    return resolved === null ? null : new Set(resolved.columns.keys());
  };
}

/** Every issue a derived document raises against the current schema, never thrown. */
export function derivedDocumentIssues(
  document: unknown,
  view: SnapshotView | null,
  inherited: InheritedTenantConfig | undefined,
): ScopeIssue[] {
  try {
    compileScope(document, lookupOf(view), inherited, { derived: true });
    return [];
  } catch (error) {
    if (error instanceof ScopeCompileError) return [...error.issues];
    throw error;
  }
}

const issueKey = (i: ScopeIssue): string => `${i.code}|${i.ref ?? ''}|${i.column ?? ''}`;

/** The issues in `after` that `before` did not have, by code + ref + column. */
export function introducedIssues(before: readonly ScopeIssue[], after: readonly ScopeIssue[]): ScopeIssue[] {
  const seen = new Set(before.map(issueKey));
  return after.filter((i) => !seen.has(issueKey(i)));
}

/** What a key would gain from a save, per ref — the warning before Save. */
export interface Widening {
  ref: string;
  methods: string[];
  columns: string[];
  /**
   * True when the save removes or changes a mandatory filter — or loosens
   * what a caller may write: a value it may set, the state a row must be in
   * before it changes, or the limits on a stranger's create.
   */
  rows: boolean;
  /** Columns a caller may newly fill or change. Absent: none. */
  writes?: string[];
  /** A check a caller had to pass is gone or another one, or a door is new that hands out or makes more. Absent: neither. */
  freer?: true;
}

/** What a caller has to pass, or is held to: gone, or another, is more than was allowed. A list may grow, which only asks more. */
const HELD_TO = ['claim', 'level', 'holds', 'family', 'ofStaff', 'requireSetting', 'requirePayments', 'sessionCode', 'humanCheck', 'maxOpen', 'agrees', 'withhold'] as const;
/** What lets a caller do or have something of its own: new, or another, is more than was allowed. */
const DOORS = ['guardian', 'guardians', 'seats', 'enrol', 'book', 'findOrCreate', 'shareLink', 'newLink', 'download'] as const;

function freed(before: Partial<PublicScopeResource>, after: Partial<PublicScopeResource>): boolean {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const stillHeld = (was: unknown, now: unknown): boolean => was === undefined || (Array.isArray(was) && Array.isArray(now) ? was.every((one) => now.some((other) => same(one, other))) : same(was, now));
  if (HELD_TO.some((word) => !stillHeld(before[word], after[word]))) return true;
  if (DOORS.some((word) => after[word] !== undefined && !same(before[word], after[word]))) return true;
  if ((after.files ?? []).some((column) => !(before.files ?? []).includes(column))) return true;
  if (capsLoosened(before.limits, after.limits)) return true;
  // What the server itself writes on a create: gone, another, or newly there on a column the caller could not fill.
  const [was, now] = [before.defaults ?? {}, after.defaults ?? {}];
  return Object.keys(was).some((column) => !same(was[column], now[column])) || Object.keys(now).some((column) => !(column in was) && !(before.writable ?? []).includes(column));
}

/** Each limit on a write as one comparable string: `values|status|["cancelled"]`. */
function writeLimits(r: PublicScopeResource | undefined): Set<string> {
  const out = new Set<string>();
  for (const [column, values] of Object.entries(r?.writableValues ?? {})) out.add(`values|${column}|${JSON.stringify(values)}`);
  for (const [column, when] of Object.entries(r?.writableWhen ?? {})) out.add(`when|${column}|${JSON.stringify(when)}`);
  for (const [column, when] of Object.entries(r?.requiresWhen ?? {})) out.add(`asked|${column}|${JSON.stringify(when)}`);
  return out;
}

/**
 * Whether a save loosens the limits on a create nobody signed in for: a cap
 * dropped or raised, a column no longer counted or no longer held to plain
 * text. A tighter cap is not a widening.
 */
function capsLoosened(before: PublicScopeResource['anonymous'], after: PublicScopeResource['anonymous']): boolean {
  if (before === undefined) return false;
  if (after === undefined) return true;
  if (before.perKeyHour !== undefined && (after.perKeyHour === undefined || after.perKeyHour > before.perKeyHour)) return true;
  if (before.perIpHour !== undefined && (after.perIpHour === undefined || after.perIpHour > before.perIpHour)) return true;
  const was = before.perValue;
  const now = after.perValue;
  if (was !== undefined && (now === undefined || now.n > was.n || was.columns.some((column) => !now.columns.includes(column)))) return true;
  return plainTextLoosened(before.plainText, after.plainText);
}

/**
 * Whether a save lets a create carry more: a child table it did not, a child
 * writing or showing more columns, or more rows of one — or a read that was
 * for a session's holder alone no longer is, or "delete my details" now
 * empties more.
 */
function treeLoosened(before: PublicScopeResource, after: PublicScopeResource): boolean {
  type Child = NonNullable<PublicScopeResource['children']>[string];
  const grew = (was: Readonly<Record<string, Child>> | undefined, now: Readonly<Record<string, Child>> | undefined): boolean =>
    Object.entries(now ?? {}).some(([name, child]) => {
      const prior = was?.[name];
      if (prior === undefined) return true;
      const more = (a: readonly string[] | undefined, b: readonly string[] | undefined) => (b ?? []).some((c) => !(a ?? []).includes(c));
      return more(prior.writable, child.writable) || more(prior.select, child.select) || more(prior.uploads, child.uploads) || child.max > prior.max || grew(prior.children, child.children);
    });
  if (grew(before.children, after.children)) return true;
  if (before.sessionOnly === true && after.sessionOnly !== true) return true;
  // Held to another column, or to none: other people's rows.
  if (before.heldBy !== undefined && before.heldBy !== after.heldBy) return true;
  // Rows it may not see, named again.
  if (before.namesShown === true && after.namesShown !== true) return true;
  // A row that waited for its day shown sooner.
  if (before.heldFrom !== undefined && before.heldFrom !== after.heldFrom) return true;
  return (after.forget?.columns ?? []).some((c) => !(before.forget?.columns ?? []).includes(c));
}

export function wideningOf(before: unknown, after: PublicScopeDocument): Widening[] {
  const old = new Map<string, PublicScopeResource>();
  if (typeof before === 'object' && before !== null && Array.isArray((before as { resources?: unknown }).resources)) {
    for (const r of (before as { resources: PublicScopeResource[] }).resources) old.set(r.ref, r);
  }
  const out: Widening[] = [];
  for (const r of after.resources) {
    const prior = old.get(r.ref);
    const had = new Set(prior?.actions ?? []);
    const shown = new Set(prior?.expose ?? []);
    const oldWhere = new Set((prior?.where ?? []).map((w) => JSON.stringify(w)));
    const newWhere = new Set(r.where.map((w) => JSON.stringify(w)));
    const methods = r.actions.filter((a) => !had.has(a));
    const columns = r.expose.filter((c) => !shown.has(c));
    // Rows widen when a condition that held before no longer does — on reads, or on writes.
    const limits = writeLimits(r);
    // A parent it was visible with, dropped or changed, lets its rows out from under the parent's scope.
    const parentChanged = prior?.visibleWith !== undefined && JSON.stringify(prior.visibleWith) !== JSON.stringify(r.visibleWith);
    // A code's unlock dropped or changed lets rows out that a code kept; a picture, an asset or media newly shown lets its file out.
    const unlockChanged =
      prior !== undefined &&
      (JSON.stringify(prior.unlockBy) !== JSON.stringify(r.unlockBy) ||
        (r.pictures ?? []).some((c) => !(prior.pictures ?? []).includes(c)) ||
        (r.assets ?? []).some((c) => !(prior.assets ?? []).includes(c)) ||
        // A column newly played by a signed link lets its file out to whoever the entry opens to.
        (r.media ?? []).some((c) => !(prior.media ?? []).includes(c)));
    // A column a guest may now upload into takes files from strangers it did not take before.
    const uploadsGrew = prior !== undefined && (r.uploads ?? []).some((c) => !(prior.uploads ?? []).includes(c));
    // An entry newly answered by an add-on's stock words (or by other words) tells what it did not tell before.
    const wordsChanged = prior !== undefined && r.words !== undefined && JSON.stringify(prior.words) !== JSON.stringify(r.words);
    const rows =
      prior !== undefined &&
      ([...oldWhere].some((w) => !newWhere.has(w)) || [...writeLimits(prior)].some((l) => !limits.has(l)) || capsLoosened(prior.anonymous, r.anonymous) || personLoosened(prior.perPerson, r.perPerson) || parentChanged || unlockChanged || uploadsGrew || wordsChanged || treeLoosened(prior, r));
    const fills = (one: Partial<PublicScopeResource> | undefined): readonly string[] => one?.writable ?? [];
    const writes = prior === undefined ? [] : fills(r).filter((column) => !fills(prior).includes(column));
    const freer = prior !== undefined && freed(prior, r);
    if (methods.length > 0 || columns.length > 0 || rows || writes.length > 0 || freer) {
      out.push({ ref: r.ref, methods, columns, rows, ...(writes.length === 0 ? {} : { writes }), ...(freer ? { freer } : {}) });
    }
  }
  return out;
}

/** Does a stored document name `ref` anywhere — a resource, the claim, a `via` hop, or a parent? */
export function documentMentions(document: unknown, ref: string): boolean {
  if (typeof document !== 'object' || document === null) return false;
  const doc = document as { claim?: { ref?: unknown }; resources?: unknown };
  if (doc.claim?.ref === ref) return true;
  if (!Array.isArray(doc.resources)) return false;
  return (doc.resources as { ref?: unknown; claim?: { via?: { ref?: unknown } }; visibleWith?: { ref?: unknown } }[]).some(
    (r) => r.ref === ref || r.claim?.via?.ref === ref || r.visibleWith?.ref === ref,
  );
}

/** Stored endpoint rows → the map `deriveScopeDocument` reads. Unparseable rows are left out. */
export function endpointMap(rows: readonly Pick<PublicEndpoint, 'id' | 'ref' | 'definition'>[]): Map<string, DeriveEndpoint> {
  const out = new Map<string, DeriveEndpoint>();
  for (const row of rows) {
    const parsed = parseDefinition(row.definition);
    if (parsed.ok) out.set(row.id, { id: row.id, ref: row.ref, definition: parsed.definition });
  }
  return out;
}

/** Issues without repeats, by code + ref + column. */
export function dedupeIssues(issues: readonly ScopeIssue[]): ScopeIssue[] {
  const seen = new Set<string>();
  return issues.filter((i) => {
    const k = issueKey(i);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

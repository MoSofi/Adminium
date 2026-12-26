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
export { wideningOf, type Widening } from './widening.js';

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

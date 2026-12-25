// SPDX-License-Identifier: MIT
/**
 * Writing endpoints and the keys made from them.
 *
 * `derive.ts` says what a key's grants add up to; this file decides what may
 * be COMMITTED, and commits it all or not at all.
 *
 * ── AN ENDPOINT SAVE REWRITES EVERY LIVE KEY THAT GRANTS IT ────────────────
 * One endpoint is shared by many keys, so saving it regenerates each of their
 * documents. Three rules decide what a save may do:
 *
 * 1. **Refuse only what the save INTRODUCES.** Each affected key's
 *    stored document and its regenerated one are compiled against the schema
 *    as it is now, and the save is refused only when the new one raises an
 *    issue the old one did not. A key already broken by drift in another
 *    endpoint is then repaired one save at a time. Refusing every save that
 *    leaves it broken would make it unrepairable.
 * 2. **Derive outside the transaction, commit on a revision.**
 *    Compiling reads the meta store, and on SQLite the store has ONE
 *    connection, which a transaction holds. So everything is derived first;
 *    the commit is short and advances `adminium_public_api_state.revision`
 *    only if nobody else did in between. If somebody did, it derives again.
 * 3. **Only live keys regenerate.** A revoked or expired key keeps the
 *    document it had.
 *
 * ── A KEY IS WRITTEN SCOPE FIRST ────────────────────────────────────────────
 * The key's id is minted up front, its document is derived and compiled, and
 * then — in one transaction — the scope row (naming the key) and the key row
 * (naming the scope) are inserted. A virtual endpoint the key is granted is
 * stored first, outside that transaction, because two creates may race to
 * store it and the loser must read the winner's row.
 */

import { CHAT_KEY, FORMS_KEY, LOCAL_PUBLISHER_ID, SITE_KEY } from '@adminium/manifest';
import {
  manifestsRepo,
  newId,
  overridesRepo,
  publicApiStateRepo,
  publicEndpointsRepo,
  publicKeysRepo,
  publicScopesRepo,
  type KeyEnabledBy,
  type KeyStaffBinding,
  type MetaDb,
  type PublicEndpoint,
  type PublicKey,
} from '@adminium/meta';
import { hasVisitorReach, isPhoneAppKey, managedKeyKind, refusesBrowserHeaders } from './keys.js';
import { createHash } from 'node:crypto';

import type { SnapshotView } from '../crud/identifiers.js';
import {
  dedupeIssues,
  deriveScopeDocument,
  derivedDocumentIssues,
  documentMentions,
  endpointMap,
  introducedIssues,
  keyApp,
  parseAccess,
  type DeriveEndpoint,
  type PublicKeyKind,
} from './derive.js';
import { countsAsRows, eachOnce, elsewhere, wideningOf, withDefinition, type Widening, type WideningChange } from './widening.js';
import {
  canonicalMethods,
  effectiveEndpoints,
  ENDPOINT_REF_PATTERN,
  endpointIssues,
  parseDefinition,
  printDefinition,
  readsOf,
  longLinkRefsOf,
  shareCodesOf,
  type PublicEndpointDefinition,
  type PublicMethod,
} from './endpoint.js';
import { entryMoves, movedDocument, movedRows, type EntryMoves, type StoredEntry, type WantedEntry } from './entry-moves.js';
import { ruleDecidedColumns } from '../crud/decided-columns.js';
import { DECIDED_COLUMN_OPS, managedEditIssues, managedGrantIssues } from './managed-key.js';
import {
  compileScope,
  linkWrittenByAnotherKeyIssues,
  type InheritedTenantConfig,
  type NeighbourKey,
  type PublicScopeDocument,
  type ScopeIssue,
} from './scope.js';

/* ------------------------------------------------------------------ errors */

/** A live key, named in a refusal so the operator sees what would break. */
export interface KeyRef {
  id: string;
  name: string;
  prefix: string;
  scopeId: string;
}

/** A save refused: every issue, and the keys it would have broken. → 422 */
export class EndpointSaveRefused extends Error {
  override readonly name = 'EndpointSaveRefused';
  constructor(
    readonly issues: readonly ScopeIssue[],
    readonly keys: readonly KeyRef[],
  ) {
    super(`endpoint save refused: ${issues.map((i) => i.code).join(', ')}`);
  }
}

/** Another writer kept winning the revision. The request may simply be retried. → 409 */
export class PublicApiContended extends Error {
  override readonly name = 'PublicApiContended';
}

/** Live keys grant the endpoint, so it cannot be deleted or renamed. → 409 `PUBLIC_KEYS_LIVE` */
export class EndpointInUse extends Error {
  override readonly name = 'EndpointInUse';
  constructor(readonly keys: readonly KeyRef[]) {
    super(`${keys.length} live key(s) grant this endpoint`);
  }
}

/** No stored endpoint under that ref. → 404 */
export class EndpointNotFound extends Error {
  override readonly name = 'EndpointNotFound';
}

/** Another endpoint of the connection holds the ref. → 409 */
export class EndpointRefTaken extends Error {
  override readonly name = 'EndpointRefTaken';
}

/** A key create refused with every issue. → 422 */
export class KeyCreateRefused extends Error {
  override readonly name = 'KeyCreateRefused';
  constructor(readonly issues: readonly ScopeIssue[]) {
    super(`key create refused: ${issues.map((i) => i.code).join(', ')}`);
  }
}

/**
 * A generated endpoint the sheet showed is not what the server would store
 * now — the table was re-introspected, or somebody stored the ref meanwhile.
 * → 409 `PUBLIC_ENDPOINT_CHANGED`
 */
export class EndpointChanged extends Error {
  override readonly name = 'EndpointChanged';
  constructor(readonly refs: readonly string[]) {
    super(`these endpoints changed since they were shown: ${refs.join(', ')}`);
  }
}

/* ------------------------------------------------------------------ helpers */

/**
 * A short fingerprint of what a generated endpoint selects. The keys sheet
 * sends back the fingerprint it showed, and a create that would store a
 * different column set is refused rather than granting columns nobody saw.
 */
export function selectHash(definition: Pick<PublicEndpointDefinition, 'source' | 'select'>): string {
  return createHash('sha256').update(JSON.stringify([definition.source, definition.select])).digest('hex').slice(0, 16);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const hasOwn = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

/**
 * The derived-scope wording for a missing time zone. A derived document has
 * no `timezone` of its own, so the scope compiler's "or state one on this
 * scope" names a remedy that does not exist here.
 */
function forDerived(issues: readonly ScopeIssue[]): ScopeIssue[] {
  return issues.map((i) =>
    i.code === 'SCOPE_TIMEZONE_INVALID'
      ? { ...i, message: "no time zone is configured for this connection. Set the connection's time zone." }
      : i,
  );
}

/* ----------------------------------------------------------------- service */

export interface EndpointServiceDeps {
  meta: MetaDb;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  tenantConfigOf: (connectionId: string) => Promise<InheritedTenantConfig | undefined>;
  /** The resolver's per-key invalidation, run after each commit. */
  invalidate?: (keyId: string) => void;
  now?: () => number;
  /** Compare-and-set attempts before giving up. */
  maxAttempts?: number;
}

/** A live key a person may hold, with the document it serves. */
interface HeldKey extends NeighbourKey {
  id: string;
  scopeId: string;
}

/** The issues in `after` that `before` did not have, the key each names included. */
function newlyRaised(before: readonly ScopeIssue[], after: readonly ScopeIssue[]): ScopeIssue[] {
  return after.filter((a) => !before.some((b) => b.code === a.code && b.message === a.message));
}

interface AffectedKey {
  ref: KeyRef;
  kind: PublicKeyKind;
  appKey: string | null;
  /** The installed app that made the key: held to the safe list. */
  managedBy: string | null;
  /** The app whose customer key it is (`keyApp`): what an add-on's endpoint held to an app is held to. */
  app: string | null;
  access: Record<string, PublicMethod[]>;
  storedDocument: unknown;
}

export interface SaveEndpointInput {
  connectionId: string;
  ref: string;
  definition: PublicEndpointDefinition;
  /** Used only when the save creates the row. */
  origin?: 'generated' | 'custom';
  actorId?: string | null;
  /** The installed app the endpoint belongs to; set only when the save creates the row. */
  managedBy?: string | null;
  /** And its install, with `managedBy`. */
  installId?: string | null;
  /**
   * The endpoint belongs to an app in the operator's own project folder, and
   * they are editing its manifest there. An edit that shows its own key more,
   * or changes how guests reach it, is then theirs to make. What an app's own
   * key may never hold (`managedGrantIssues`) is checked all the same. An
   * update of a published app never sets this.
   */
  operatorAllowed?: boolean;
}

/**
 * What saving a definition over a stored endpoint would widen for an app's
 * own key that holds it: the edits a save refuses unless the operator
 * allows them (`operatorAllowed`). `columns` and `methods` are what the
 * endpoint itself would newly show and take; `writes` those a caller may newly
 * fill; `rows` says a filter or a limit on writes was loosened; `changes`,
 * every other thing that would be wider; `reasons` says each in words.
 */
export interface ManagedWidening {
  ref: string;
  columns: string[];
  methods: string[];
  writes?: string[];
  rows: boolean;
  changes?: WideningChange[];
  reasons: string[];
}

export interface SaveCheck {
  /** Everything that refuses the save: the definition's own issues, then what it would break. */
  issues: ScopeIssue[];
  /** Keys the save would break. */
  keys: KeyRef[];
  /** Keys whose regenerated document still fails — broken before this save, and not by it. */
  keysStillBroken: KeyRef[];
  /** Live BROWSER keys that would gain something, per key. */
  widened: (KeyRef & { gains: Widening[] })[];
}

export interface SaveEndpointResult extends Omit<SaveCheck, 'issues' | 'keys'> {
  endpoint: PublicEndpoint;
  /** Every key whose document was rewritten. */
  regenerated: KeyRef[];
}

export interface CreateKeyGrant {
  ref: string;
  methods: readonly PublicMethod[];
  /**
   * For a generated endpoint not yet stored: what the sheet showed. A
   * mismatch refuses the create.
   */
  source?: string;
  selectHash?: string;
}

export interface CreateKeyInput {
  connectionId: string;
  name: string;
  access: readonly CreateKeyGrant[];
  /** The secret, generated and sealed by the caller — this file never sees plaintext. */
  secret: { prefix: string; tokenHash: string; tokenEncrypted: string };
  appKey?: string | null;
  origins?: string[];
  expiresAt?: number | null;
  actorId?: string | null;
  /** `browser` (default) or `server`. The caller generated the matching secret. */
  kind?: PublicKeyKind;
  /** The installed app that made the key, which alone may take it back. */
  managedBy?: string | null;
  /** And its install, with `managedBy`: each install of the app has its own keys. */
  installId?: string | null;
  /** Which of the app's browser keys (default `customer`). */
  purpose?: string;
  /**
   * The app's manifest was written for an Adminium older than the release
   * that reserved `chat` (`chatKeyReserved` is false), so a key it names
   * `chat` is an ordinary key of its own. Said only by the install's settling.
   */
  chatOrdinary?: boolean;
  /** As `chatOrdinary`, for a key the app names `site` under a floor older than the release that reserved it. */
  siteOrdinary?: boolean;
  /** Bound to a signed-in staff member holding this app role. */
  requiresStaff?: KeyStaffBinding | null;
  /** Switched off by a yes/no in the app's settings row. */
  enabledBy?: KeyEnabledBy | null;
}

export function createEndpointService(deps: EndpointServiceDeps) {
  const { meta } = deps;
  const now = deps.now ?? Date.now;
  const endpoints = publicEndpointsRepo(meta);
  const keys = publicKeysRepo(meta);
  const scopes = publicScopesRepo(meta);
  const state = publicApiStateRepo(meta);
  const maxAttempts = deps.maxAttempts ?? 5;

  /** Whether a key's app is a file made on an Adminium, whose own key may hold the wider methods behind a sign-in. */
  async function widerFor(managedBy: string | null | undefined): Promise<boolean> {
    if (managedBy === null || managedBy === undefined) return false;
    // key-wide: one version of an app per server, so every install of it has the same publisher.
    const [found] = await manifestsRepo(meta, { encrypt: (value) => value, decrypt: (value) => value }).listByKey(managedBy);
    return (found?.document as { publisher?: { id?: unknown } } | null | undefined)?.publisher?.id === LOCAL_PUBLISHER_ID;
  }

  /** Live keys whose grant includes `endpointId`, or whose stored document names `ref`. */
  async function affectedKeys(connectionId: string, endpointId: string | null, ref: string, at: number): Promise<AffectedKey[]> {
    const out: AffectedKey[] = [];
    for (const row of await keys.listLiveDerived(connectionId, at)) {
      const access = parseAccess(row.access);
      const storedDocument = parseJson(row.scopeDocument);
      const grants = endpointId !== null && hasOwn(access, endpointId);
      if (!grants && !documentMentions(storedDocument, ref)) continue;
      out.push({
        ref: { id: row.id, name: row.name, prefix: row.prefix, scopeId: row.scopeId },
        kind: managedKeyKind(row.kind),
        appKey: row.appKey,
        managedBy: row.managedBy,
        app: keyApp(row),
        access,
        storedDocument,
      });
    }
    return out;
  }

  /**
   * The connection's live keys a person may hold, hand-written scopes' keys
   * included, each with the document it serves. A server key is left out:
   * it never reaches a browser, so what it writes the operator's own backend
   * writes, and nobody signs in on it beside another key.
   */
  async function heldKeys(connectionId: string, at: number): Promise<HeldKey[]> {
    const out: HeldKey[] = [];
    for (const scope of await scopes.listByConnection(connectionId)) {
      const document = parseJson(scope.document);
      for (const key of await keys.listByScope(scope.id)) {
        if (!hasVisitorReach(managedKeyKind(key.kind)) || key.revokedAt !== null || (key.expiresAt !== null && key.expiresAt <= at)) continue;
        out.push({ id: key.id, scopeId: scope.id, name: key.name, document });
      }
    }
    return out;
  }

  /**
   * Where a document and another key of the connection together let a person
   * re-point a row and read what it now points at (`linkWrittenByAnotherKeyIssues`).
   * The keys riding the same scope serve the same document, which its own
   * compile has already judged.
   */
  function linkIssuesAcross(document: unknown, self: { id: string | null; scopeId: string | null }, held: readonly HeldKey[]): ScopeIssue[] {
    return linkWrittenByAnotherKeyIssues(
      document,
      held.filter((k) => k.id !== self.id && k.scopeId !== self.scopeId),
    );
  }

  /**
   * What a hand-written scope's document would raise against the
   * connection's other keys, for a key made on it or a document saved over
   * it: only what `document` raises that `before` (the scope's document now)
   * did not. Pass no `before` for a new key.
   */
  async function scopeLinkIssues(input: { connectionId: string; scopeId: string; document: unknown; before?: unknown }): Promise<ScopeIssue[]> {
    const held = await heldKeys(input.connectionId, now());
    const self = { id: null, scopeId: input.scopeId };
    const after = linkIssuesAcross(input.document, self, held);
    return input.before === undefined ? after : newlyRaised(linkIssuesAcross(input.before, self, held), after);
  }

  /** The columns of `source` Adminium decides (copied, coded, numbered, totalled, stamped, a balance, a late flag). */
  async function decidedColumns(connectionId: string, source: string): Promise<Set<string>> {
    const rows = (await overridesRepo(meta).listForConnection(connectionId)).filter((o) => o.status === 'active' && o.tableName === source);
    const flag = rows.find((o) => o.op === 'table.booking')?.value['cancel'] as { flag?: unknown } | undefined;
    const balances = rows.flatMap((o) => {
      const balance = o.op === 'column.rollup' ? (o.value['balance'] as { column?: unknown } | undefined) : undefined;
      return typeof balance?.column === 'string' ? [balance.column] : [];
    });
    // What the table's postings, and its lines' postings, make Adminium's: read from the model, which knows the links.
    const view = await deps.viewFor(connectionId);
    const table = view?.model.tables.find((candidate) => candidate.id === source);
    const byRules = view === null || view === undefined || table === undefined ? [] : [...ruleDecidedColumns(table, view.model)];
    return new Set([
      ...rows.filter((o) => DECIDED_COLUMN_OPS.includes(o.op)).flatMap((o) => (o.columnName === null ? [] : [o.columnName])),
      ...(typeof flag?.flag === 'string' ? [flag.flag] : []),
      ...balances,
      ...byRules,
    ]);
  }

  /** A shared link this definition makes whose code another endpoint of its table already shows, filters or orders by. */
  function shownElsewhere(definition: PublicEndpointDefinition, others: readonly { ref: string; definition: PublicEndpointDefinition }[]): ScopeIssue[] {
    const codes = shareCodesOf([definition]).get(definition.source);
    if (codes === undefined) return [];
    const out: ScopeIssue[] = [];
    for (const other of others) {
      if (other.definition.source !== definition.source || other.definition.methods.length === 0) continue;
      const named = readsOf(other.definition).find((read) => codes.has(read.column));
      if (named === undefined) continue;
      out.push({
        code: 'ENDPOINT_SHARE_CODE_READ',
        message: `"${named.column}" is the code this shared link opens its row with, and the endpoint "${other.ref}" names it (${named.list}): no endpoint may show, filter or order by it`,
        ref: other.ref,
        column: named.column,
      });
    }
    return out;
  }

  /** Everything a save would do, computed without writing anything. */
  async function plan(input: SaveEndpointInput) {
    const { connectionId, ref, definition } = input;
    const at = now();
    const revision = await state.read();
    const view = await deps.viewFor(connectionId);
    const inherited = await deps.tenantConfigOf(connectionId);
    const stored = await endpoints.listByConnection(connectionId);
    const existing = stored.find((e) => e.ref === ref) ?? null;
    // A new endpoint is in no key's `access` yet, so its placeholder id only
    // has to be distinct while deriving.
    const endpointId = existing?.id ?? `new:${ref}`;

    const before = endpointMap(stored);
    const after = new Map(before);
    after.set(endpointId, { id: endpointId, ref, definition });

    const affected = await affectedKeys(connectionId, existing?.id ?? null, ref, at);
    const appBound = affected.some((k) => k.appKey !== null && hasOwn(k.access, endpointId));
    /*
     * The codes shared links open rows with, across every other endpoint of
     * the connection: this one may not name any of them — and when this one
     * is a shared link, no other may name its code.
     */
    const others = [...after.values()].filter((e) => e.id !== endpointId);
    const own = [
      ...endpointIssues(definition, { ref, view, grantedToAppBoundKey: appBound, shareCodes: shareCodesOf(others.map((e) => e.definition)), longLinks: longLinkRefsOf(others, view) }),
      ...shownElsewhere(definition, others),
    ];
    const managed = affected.filter((k) => k.managedBy !== null && hasOwn(k.access, endpointId));
    const priorDefinition = existing === null ? null : parseDefinition(existing.definition);
    const decided = managed.length === 0 ? new Set<string>() : await decidedColumns(connectionId, definition.source);

    const introduced: ScopeIssue[] = [];
    const breaking: KeyRef[] = [];
    const stillBroken: KeyRef[] = [];
    const widened: (KeyRef & { gains: Widening[] })[] = [];
    const writes: { key: AffectedKey; document: PublicScopeDocument }[] = [];

    // Edited by hand, and not by a new version of somebody's: what may be filled, and under which check, is the operator's own say.
    const byHand = input.managedBy === undefined || input.managedBy === null;
    const heldByHand = ({ writes: _, changes, ...gain }: Widening): Widening => ({ ...gain, ...(changes === undefined ? {} : { changes: changes.filter(countsAsRows) }) });

    for (const key of affected) {
      const old = deriveScopeDocument({ kind: key.kind, access: key.access, app: key.app }, before, view);
      const next = deriveScopeDocument({ kind: key.kind, access: key.access, app: key.app }, after, view);
      const oldIssues = [...derivedDocumentIssues(key.storedDocument, view, inherited), ...old.issues];
      const newIssues = [...derivedDocumentIssues(next.document, view, inherited), ...next.issues];
      const added = introducedIssues(oldIssues, newIssues);
      if (added.length > 0) {
        introduced.push(...forDerived(added));
        breaking.push(key.ref);
        continue;
      }
      if (newIssues.length > 0) stillBroken.push(key.ref);
      const gains = hasVisitorReach(key.kind) ? wideningOf(key.storedDocument, next.document, old.document) : [];
      if (gains.length > 0) widened.push({ ...key.ref, gains });
      if (managed.includes(key)) {
        const held = (key.access[endpointId] ?? []).filter((m) => definition.methods.includes(m));
        const unsafe = [
          ...managedGrantIssues(ref, definition, held, decided, { wider: await widerFor(key.managedBy) }),
          ...(input.operatorAllowed === true ? [] : managedEditIssues(ref, priorDefinition?.ok === true ? priorDefinition.definition : null, definition, byHand ? gains.map(heldByHand) : hasVisitorReach(key.kind) ? withDefinition(gains, ref, priorDefinition?.ok === true ? priorDefinition.definition : null, definition) : [])),
        ];
        if (unsafe.length > 0) {
          introduced.push(...unsafe);
          breaking.push(key.ref);
          continue;
        }
      }
      writes.push({ key, document: next.document });
    }

    /*
     * Each rewritten key against every other key a person may hold, as they
     * will all stand after the save — refused, like the rest, only for what
     * the save brings in.
     */
    if (writes.length > 0) {
      const held = await heldKeys(connectionId, at);
      const rewritten = new Map(writes.map((w) => [w.key.ref.id, w.document]));
      const afterSave = held.map((k) => (rewritten.has(k.id) ? { ...k, document: rewritten.get(k.id) } : k));
      for (const w of [...writes]) {
        if (!hasVisitorReach(w.key.kind)) continue;
        const self = { id: w.key.ref.id, scopeId: w.key.ref.scopeId };
        const added = newlyRaised(linkIssuesAcross(w.key.storedDocument, self, held), linkIssuesAcross(w.document, self, afterSave));
        if (added.length === 0) continue;
        introduced.push(...added);
        breaking.push(w.key.ref);
        writes.splice(writes.indexOf(w), 1);
      }
    }

    const check: SaveCheck = {
      issues: [...own, ...dedupeIssues(introduced)],
      keys: breaking,
      keysStillBroken: stillBroken,
      widened,
    };
    return { check, at, revision, existing, writes };
  }

  /**
   * What saving `definition` over the stored endpoint `ref` would widen for
   * an app's own key that holds it, or null when it widens nothing (or the
   * endpoint is not stored yet, or no app's key holds it). Worked out from
   * the definitions alone and never checked against the live tables, so an
   * update can ask before it adds the columns its endpoints will show.
   */
  async function managedWidening(input: {
    connectionId: string;
    ref: string;
    definition: PublicEndpointDefinition;
    /** The names the version gives the endpoints here first (`movesFor`): compared as they stand after that. */
    moves?: EntryMoves | undefined;
  }): Promise<ManagedWidening | null> {
    const moves: EntryMoves = input.moves ?? new Map<string, string>();
    const stored = movedRows(await endpoints.listByConnection(input.connectionId), moves);
    const existing = stored.find((e) => e.ref === input.ref);
    if (existing === undefined) return null;
    const view = await deps.viewFor(input.connectionId);
    const after = endpointMap(stored);
    after.set(existing.id, { id: existing.id, ref: input.ref, definition: input.definition });
    const prior = parseDefinition(existing.definition);
    const before = prior.ok ? prior.definition : null;
    const reasons: ScopeIssue[] = [];
    const columns = new Set<string>();
    const written = new Set<string>();
    const methods = new Set<string>(before === null ? [] : input.definition.methods.filter((m) => !before.methods.includes(m)));
    const changes: WideningChange[] = [];
    let rows = false;
    for (const key of await affectedKeys(input.connectionId, existing.id, input.ref, now())) {
      if (key.managedBy === null || !hasOwn(key.access, existing.id)) continue;
      const grant = { kind: key.kind, access: key.access, app: key.app };
      // Against the document the key serves now, as a save compares them.
      const gains = hasVisitorReach(key.kind) 
        ? withDefinition(wideningOf(movedDocument(key.storedDocument, moves), deriveScopeDocument(grant, after, view).document, deriveScopeDocument(grant, endpointMap(stored), view).document), input.ref, before, input.definition)
        : [];
      const issues = managedEditIssues(input.ref, before, input.definition, gains);
      if (issues.length === 0) continue;
      reasons.push(...issues);
      for (const gain of gains) {
        if (gain.ref !== input.ref) {
          changes.push(...elsewhere(gain));
          continue;
        }
        for (const column of gain.columns) columns.add(column);
        for (const method of gain.methods) methods.add(method);
        for (const column of gain.writes ?? []) written.add(column);
        changes.push(...(gain.changes ?? []));
        rows = rows || gain.rows;
      }
    }
    if (reasons.length === 0) return null;
    return {
      ref: input.ref,
      columns: [...columns],
      methods: [...methods].filter((m) => before === null || !before.methods.includes(m as PublicMethod)),
      ...(written.size === 0 ? {} : { writes: [...written] }),
      rows,
      ...(changes.length === 0 ? {} : { changes: eachOnce(changes) }),
      reasons: [...new Set(reasons.map((issue) => issue.message))],
    };
  }

  /** The builder's Apply and Save: what a save would refuse, break and widen (the `/check` route). */
  async function checkEndpoint(input: SaveEndpointInput): Promise<SaveCheck> {
    return (await plan(input)).check;
  }

  /**
   * Store an endpoint definition and regenerate every live key that grants it
   * — all of it, or none of it. Throws {@link EndpointSaveRefused}.
   */
  async function saveEndpoint(input: SaveEndpointInput): Promise<SaveEndpointResult> {
    const text = printDefinition(input.definition);
    await state.ensure(now());
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const { check, at, revision, existing, writes } = await plan(input);
      // An address is one endpoint whatever its case: another written in other letters is that endpoint's name, never a second one beside it.
      if (existing === null && (await endpoints.listByConnection(input.connectionId)).some((other) => other.ref.toLowerCase() === input.ref.toLowerCase())) {
        throw new EndpointRefTaken(`"${input.ref}" is another endpoint's ref, in other letters`);
      }
      if (check.issues.length > 0) throw new EndpointSaveRefused(check.issues, check.keys);

      const committed = await meta.db.transaction().execute(async (trx) => {
        if (!(await state.advanceFrom(revision, at, trx))) return null;
        let row: PublicEndpoint;
        if (existing === null) {
          row = await endpoints.create(
            {
              connectionId: input.connectionId,
              ref: input.ref,
              origin: input.origin ?? 'custom',
              definition: text,
              createdBy: input.actorId ?? null,
              managedBy: input.managedBy ?? null,
              ...(input.installId === undefined || input.installId === null ? {} : { installId: input.installId }),
            },
            at,
            trx,
          );
        } else {
          await endpoints.update(existing.id, { definition: text }, at, trx);
          row = { ...existing, definition: text, updatedAt: at };
        }
        for (const w of writes) {
          await scopes.update(w.key.ref.scopeId, { document: JSON.stringify(w.document) }, at, trx);
        }
        return row;
      });
      if (committed === null) continue;

      for (const w of writes) deps.invalidate?.(w.key.ref.id);
      return {
        endpoint: committed,
        keysStillBroken: check.keysStillBroken,
        widened: check.widened,
        regenerated: writes.map((w) => w.key.ref),
      };
    }
    throw new PublicApiContended('the public API changed under this save too many times; try again');
  }

  /**
   * Delete an endpoint. Refused with {@link EndpointInUse} while a live
   * key grants it (the scope-delete rule, kept).
   *
   * A GENERATED endpoint is not deleted but switched off — stored with no
   * methods — so its virtual default, full CRUD, does not quietly come back
   * the moment the row is gone. When its table no longer exists
   * there is no default to come back, and the row is deleted.
   */
  async function removeEndpoint(input: { connectionId: string; ref: string }): Promise<{ outcome: 'deleted' | 'switched-off'; before: PublicEndpoint }> {
    const existing = await endpoints.findByRef(input.connectionId, input.ref);
    if (existing === null) throw new EndpointNotFound(`no endpoint "${input.ref}"`);
    const live = await affectedKeys(input.connectionId, existing.id, input.ref, now());
    if (live.length > 0) throw new EndpointInUse(live.map((k) => k.ref));

    if (existing.origin === 'generated') {
      const parsed = parseDefinition(existing.definition);
      const view = await deps.viewFor(input.connectionId);
      if (parsed.ok) {
        const off = { ...parsed.definition, methods: [] };
        if (endpointIssues(off, { ref: input.ref, view }).length === 0) {
          await saveEndpoint({ connectionId: input.connectionId, ref: input.ref, definition: off });
          return { outcome: 'switched-off', before: existing };
        }
      }
    }
    const at = now();
    await state.ensure(at);
    await meta.db.transaction().execute(async (trx) => {
      await endpoints.remove(existing.id, trx);
      await state.bump(at, trx);
    });
    return { outcome: 'deleted', before: existing };
  }

  /**
   * Rename an endpoint. Refused while a live key grants it: a rename
   * breaks every deployed page that calls the old path, and nothing in the
   * derived document would notice.
   */
  async function renameEndpoint(input: { connectionId: string; ref: string; to: string }): Promise<PublicEndpoint> {
    if (!ENDPOINT_REF_PATTERN.test(input.to) || input.to.length > 64) {
      throw new EndpointSaveRefused(
        [{ code: 'ENDPOINT_REF_INVALID', message: `"${input.to}" is not a ref`, ref: input.to }],
        [],
      );
    }
    const existing = await endpoints.findByRef(input.connectionId, input.ref);
    if (existing === null) throw new EndpointNotFound(`no endpoint "${input.ref}"`);
    if (input.to === input.ref) return existing;
    if ((await endpoints.listByConnection(input.connectionId)).some((other) => other.id !== existing.id && other.ref.toLowerCase() === input.to.toLowerCase())) {
      throw new EndpointRefTaken(`"${input.to}" is another endpoint's ref`);
    }
    const live = await affectedKeys(input.connectionId, existing.id, input.ref, now());
    if (live.length > 0) throw new EndpointInUse(live.map((k) => k.ref));
    const parsed = parseDefinition(existing.definition);
    if (!parsed.ok) throw new EndpointSaveRefused(parsed.issues, []);
    const text = printDefinition({ ...parsed.definition, path: `/${input.to}` });
    const at = now();
    await state.ensure(at);
    await meta.db.transaction().execute(async (trx) => {
      await endpoints.update(existing.id, { ref: input.to, definition: text }, at, trx);
      await state.bump(at, trx);
    });
    return { ...existing, ref: input.to, definition: text, updatedAt: at };
  }

  /**
   * Create a key from endpoint grants. Throws {@link KeyCreateRefused}
   * with every issue, or {@link EndpointChanged} when a generated endpoint is
   * no longer what the sheet showed.
   */
  async function createKey(input: CreateKeyInput): Promise<{ key: PublicKey; document: PublicScopeDocument }> {
    // `forms` names the entries forms write through, which the public API never serves: no key is ever made under it.
    if (input.purpose === FORMS_KEY) throw new KeyCreateRefused([{ code: 'KEY_PURPOSE_RESERVED', message: `"${FORMS_KEY}" is the name of the entries forms write through, and no key is made under it` }]);
    // `chat` likewise: the entries a chat's left questions write through, read by the chat door alone. An app written
    // for an older Adminium may name its own key `chat` (`doorKeysOf`): only its install makes that key, saying so.
    if (input.purpose === CHAT_KEY && input.chatOrdinary !== true) throw new KeyCreateRefused([{ code: 'KEY_PURPOSE_RESERVED', message: `"${CHAT_KEY}" is the name of the entries a chat's left questions write through, and no key is made under it` }]);
    // `site` likewise: the entries an app's site shows rows through, read by the site door alone.
    if (input.purpose === SITE_KEY && input.siteOrdinary !== true) throw new KeyCreateRefused([{ code: 'KEY_PURPOSE_RESERVED', message: `"${SITE_KEY}" is the name of the entries an app's site shows rows through, and no key is made under it` }]);
    const { connectionId } = input;
    const kind: PublicKeyKind = input.kind ?? 'browser';
    await state.ensure(now());

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const revision = await state.read();
      const view = await deps.viewFor(connectionId);
      const inherited = await deps.tenantConfigOf(connectionId);
      const stored = await endpoints.listByConnection(connectionId);
      const effective = effectiveEndpoints(view, stored);
      const byRef = new Map(effective.endpoints.map((e) => [e.ref, e]));

      const issues: ScopeIssue[] = [];
      const changed: string[] = [];
      const seen = new Set<string>();
      let total = 0;
      for (const grant of input.access) {
        const methods = canonicalMethods(grant.methods);
        total += methods.length;
        if (seen.has(grant.ref)) {
          issues.push({ code: 'KEY_REF_DUPLICATE', message: `"${grant.ref}" is granted twice`, ref: grant.ref });
          continue;
        }
        seen.add(grant.ref);
        const endpoint = byRef.get(grant.ref);
        if (endpoint?.definition === null || endpoint?.definition === undefined) {
          issues.push({ code: 'KEY_REF_UNKNOWN', message: `there is no endpoint "${grant.ref}"`, ref: grant.ref });
          continue;
        }
        if (!endpoint.stored) {
          const shown = grant.source !== undefined && grant.source !== endpoint.definition.source;
          const hashed = grant.selectHash !== undefined && grant.selectHash !== selectHash(endpoint.definition);
          if (shown || hashed) changed.push(grant.ref);
        }
        // An app's own key: only what the safe list allows.
        if (input.managedBy !== undefined && input.managedBy !== null) {
          const decided = await decidedColumns(connectionId, endpoint.definition.source);
          issues.push(...managedGrantIssues(grant.ref, endpoint.definition, methods, decided, { wider: await widerFor(input.managedBy) }));
        }
        const offered = new Set(endpoint.definition.methods);
        for (const m of methods) {
          if (!offered.has(m)) {
            issues.push({
              code: 'KEY_METHOD_NOT_OFFERED',
              message: `"${grant.ref}" does not offer ${m}`,
              ref: grant.ref,
            });
          }
        }
      }
      if (total === 0) issues.push({ code: 'KEY_NO_METHOD', message: 'grant at least one method' });
      // A hosted surface is a browser, so its key is a browser key.
      if (!hasVisitorReach(kind) && input.appKey !== undefined && input.appKey !== null) {
        issues.push({ code: 'KEY_SERVER_APP_BOUND', message: 'a server key cannot be bound to a hosted app' });
      }
      if (refusesBrowserHeaders(kind) && input.origins !== undefined && input.origins.length > 0) {
        issues.push({ code: 'KEY_SERVER_ORIGINS', message: `${isPhoneAppKey(kind) ? 'an app' : 'a server'} key is refused from every browser; it takes no origins` });
      }
      if (changed.length > 0) throw new EndpointChanged(changed);

      // Derive against placeholder ids for the virtual ones: a document names
      // refs, never ids, so it is the same document once they are stored.
      const map = new Map<string, DeriveEndpoint>();
      const access: Record<string, PublicMethod[]> = {};
      for (const grant of input.access) {
        const endpoint = byRef.get(grant.ref);
        if (endpoint?.definition === null || endpoint?.definition === undefined) continue;
        const id = endpoint.id ?? `virtual:${endpoint.ref}`;
        map.set(id, { id, ref: endpoint.ref, definition: endpoint.definition });
        access[id] = canonicalMethods(grant.methods);
      }
      const derivation = deriveScopeDocument({ kind, access, app: keyApp({ managedBy: input.managedBy, purpose: input.purpose }) }, map, view);
      issues.push(...derivation.issues);
      if (issues.length === 0) {
        issues.push(...forDerived(derivedDocumentIssues(derivation.document, view, inherited)));
      }
      if (hasVisitorReach(kind)) {
        issues.push(...linkIssuesAcross(derivation.document, { id: null, scopeId: null }, await heldKeys(connectionId, now())));
      }
      if (issues.length > 0) throw new KeyCreateRefused(dedupeIssues(issues));

      // Store the generated endpoints the key is granted. Outside any
      // transaction: two creates may race on the same ref.
      const realAccess: Record<string, PublicMethod[]> = {};
      for (const [id, methods] of Object.entries(access)) {
        const endpoint = map.get(id) as DeriveEndpoint;
        if (!id.startsWith('virtual:')) {
          realAccess[id] = methods;
          continue;
        }
        const text = printDefinition(endpoint.definition);
        const row = await endpoints.createOrGet({
          connectionId,
          ref: endpoint.ref,
          origin: 'generated',
          definition: text,
          createdBy: input.actorId ?? null,
        });
        // Somebody stored something else under the ref meanwhile.
        if (row.definition !== text) throw new EndpointChanged([endpoint.ref]);
        realAccess[row.id] = methods;
      }

      const compiled = compileScope(derivation.document, undefined, inherited, { derived: true });
      const keyId = newId('pbk');
      const at = now();
      const key = await meta.db.transaction().execute(async (trx) => {
        if (!(await state.advanceFrom(revision, at, trx))) return null;
        const scope = await scopes.create(
          {
            connectionId,
            side: derivation.document.side,
            name: input.name,
            timezone: compiled.timezone,
            document: JSON.stringify(derivation.document),
            derivedForKey: keyId,
            createdBy: input.actorId ?? null,
          },
          at,
          trx,
        );
        return keys.create(
          {
            id: keyId,
            name: input.name,
            prefix: input.secret.prefix,
            tokenHash: input.secret.tokenHash,
            tokenEncrypted: input.secret.tokenEncrypted,
            scopeId: scope.id,
            side: derivation.document.side,
            access: realAccess,
            kind,
            ...(input.appKey === undefined || input.appKey === null ? {} : { appKey: input.appKey }),
            ...(input.origins === undefined ? {} : { origins: input.origins }),
            ...(input.managedBy === undefined || input.managedBy === null ? {} : { managedBy: input.managedBy }),
            ...(input.installId === undefined || input.installId === null ? {} : { installId: input.installId }),
            ...(input.purpose === undefined ? {} : { purpose: input.purpose }),
            ...(input.requiresStaff === undefined || input.requiresStaff === null ? {} : { requiresStaff: input.requiresStaff }),
            ...(input.enabledBy === undefined || input.enabledBy === null ? {} : { enabledBy: input.enabledBy }),
            createdBy: input.actorId ?? null,
            expiresAt: input.expiresAt ?? null,
          },
          at,
          trx,
        );
      });
      if (key === null) continue;
      return { key, document: derivation.document };
    }
    throw new PublicApiContended('the public API changed under this key create too many times; try again');
  }

  /**
   * Rewrite what an installed app's own key holds: exactly `access`, once the
   * operator allowed the app's new version. Each grant is clipped to the
   * methods its stored endpoint offers, and one with no stored endpoint is
   * left out. Held to the same list as a key made at install — the safe list,
   * the derived document, the link rules beside the connection's other keys —
   * and refused whole with {@link KeyCreateRefused}. Returns what the key
   * gained and lost, by ref; nothing is written when neither.
   */
  async function setManagedAccess(input: {
    connectionId: string;
    keyId: string;
    access: readonly CreateKeyGrant[];
  }): Promise<{ gained: string[]; lost: string[] }> {
    const { connectionId } = input;
    await state.ensure(now());
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const revision = await state.read();
      const at = now();
      const key = (await keys.listLiveDerived(connectionId, at)).find((k) => k.id === input.keyId);
      // Only a live key an app made; a hand-made key's access is its owner's.
      if (key === undefined || key.managedBy === null) {
        throw new KeyCreateRefused([{ code: 'KEY_REF_UNKNOWN', message: `"${input.keyId}" is not a live key an app made` }]);
      }
      const kind: PublicKeyKind = managedKeyKind(key.kind);
      const view = await deps.viewFor(connectionId);
      const inherited = await deps.tenantConfigOf(connectionId);
      const stored = await endpoints.listByConnection(connectionId);
      const map = endpointMap(stored);
      const byRef = new Map([...map.values()].map((e) => [e.ref, e]));
      const refOf = new Map([...map.values()].map((e) => [e.id, e.ref]));
      const before = parseAccess(key.access);

      const issues: ScopeIssue[] = [];
      const access: Record<string, PublicMethod[]> = {};
      for (const grant of input.access) {
        const endpoint = byRef.get(grant.ref);
        if (endpoint === undefined) continue;
        const methods = canonicalMethods(grant.methods).filter((m) => endpoint.definition.methods.includes(m));
        if (methods.length === 0) continue;
        const decided = await decidedColumns(connectionId, endpoint.definition.source);
        issues.push(...managedGrantIssues(grant.ref, endpoint.definition, methods, decided, { wider: await widerFor(key.managedBy) }));
        access[endpoint.id] = methods;
      }
      const gained = Object.keys(access).filter((id) => (access[id] ?? []).some((m) => !(before[id] ?? []).includes(m)));
      const lost = Object.keys(before).filter((id) => (before[id] ?? []).some((m) => !(access[id] ?? []).includes(m)));
      const said = { gained: gained.map((id) => refOf.get(id) ?? id), lost: lost.map((id) => refOf.get(id) ?? id) };
      if (gained.length === 0 && lost.length === 0) return said;

      // A key left holding nothing is allowed: it answers nothing until a version gives it something.
      const derivation = deriveScopeDocument({ kind, access, app: keyApp(key) }, map, view);
      issues.push(...derivation.issues);
      // Refused only for what the change brings in: a key broken by drift elsewhere can still be narrowed.
      if (issues.length === 0) {
        const stored = parseJson(key.scopeDocument);
        issues.push(...forDerived(introducedIssues(derivedDocumentIssues(stored, view, inherited), derivedDocumentIssues(derivation.document, view, inherited))));
      }
      if (hasVisitorReach(kind)) {
        const self = { id: key.id, scopeId: key.scopeId };
        const held = await heldKeys(connectionId, at);
        issues.push(
          ...newlyRaised(linkIssuesAcross(parseJson(key.scopeDocument), self, held), linkIssuesAcross(derivation.document, self, held)),
        );
      }
      if (issues.length > 0) throw new KeyCreateRefused(dedupeIssues(issues));

      const committed = await meta.db.transaction().execute(async (trx) => {
        if (!(await state.advanceFrom(revision, at, trx))) return false;
        await keys.setAccess(key.id, access, at, trx);
        await scopes.update(key.scopeId, { document: JSON.stringify(derivation.document) }, at, trx);
        return true;
      });
      if (!committed) continue;
      deps.invalidate?.(key.id);
      return said;
    }
    throw new PublicApiContended('the public API changed under this key change too many times; try again');
  }

  /**
   * Take from an installed app's own key every grant its new version no
   * longer declares: each method it holds stays only where `declared` still
   * lists it for that ref, and a grant on an endpoint that is gone goes too.
   *
   * It can only remove, so it checks nothing: a key that holds something
   * already unsafe (a column a guest writes that Adminium has since started
   * deciding) must still lose what the version dropped, and a check would
   * refuse the whole write over the part it keeps. Returns the refs it lost;
   * nothing is written when there are none.
   */
  async function narrowManagedAccess(input: {
    connectionId: string;
    keyId: string;
    declared: ReadonlyMap<string, readonly PublicMethod[]>;
  }): Promise<{ lost: string[] }> {
    const { connectionId } = input;
    await state.ensure(now());
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const revision = await state.read();
      const at = now();
      const key = (await keys.listLiveDerived(connectionId, at)).find((k) => k.id === input.keyId);
      // Only a live key an app made; a hand-made key's access is its owner's.
      if (key === undefined || key.managedBy === null) return { lost: [] };
      const kind: PublicKeyKind = managedKeyKind(key.kind);
      const map = endpointMap(await endpoints.listByConnection(connectionId));
      const refOf = new Map([...map.values()].map((e) => [e.id, e.ref]));
      const before = parseAccess(key.access);
      const access: Record<string, PublicMethod[]> = {};
      const lost: string[] = [];
      for (const [id, methods] of Object.entries(before)) {
        const ref = refOf.get(id);
        const kept = ref === undefined ? [] : canonicalMethods(methods.filter((m) => (input.declared.get(ref) ?? []).includes(m)));
        if (kept.length < methods.length) lost.push(ref ?? id);
        if (kept.length > 0) access[id] = kept;
      }
      if (lost.length === 0) return { lost };
      // The scope follows the grants it is derived from; whatever it says of the rest, it says already.
      const derivation = deriveScopeDocument({ kind, access, app: keyApp(key) }, map, await deps.viewFor(connectionId));
      const committed = await meta.db.transaction().execute(async (trx) => {
        if (!(await state.advanceFrom(revision, at, trx))) return false;
        await keys.setAccess(key.id, access, at, trx);
        await scopes.update(key.scopeId, { document: JSON.stringify(derivation.document) }, at, trx);
        return true;
      });
      if (!committed) continue;
      deps.invalidate?.(key.id);
      return { lost };
    }
    throw new PublicApiContended('the public API changed under this key change too many times; try again');
  }

  /**
   * The names a new version gives the endpoints that are here, each found by
   * what it says (`entry-moves.ts`): what is called now → what it is called
   * next. Nothing is written. A sign-in keeps its name, which the sessions
   * open now were made under, and so does an endpoint a key the owner made by
   * hand holds, whose page calls it by that name.
   */
  async function movesFor(input: { connectionId: string; planned: readonly { ref: string; owner: string; key: string; definition: PublicEndpointDefinition | null }[] }): Promise<EntryMoves> {
    return Object.assign(await namesFor(input), { again: () => namesFor(input) });
  }

  async function namesFor(input: Parameters<typeof movesFor>[0]): Promise<Map<string, string>> {
    const { connectionId } = input;
    const signsIn = (definition: PublicEndpointDefinition) => definition.identity !== undefined;
    // An add-on updated with its app is planned twice, as it is here and as it is brought: the last one counts, once.
    const last = new Map(input.planned.map((one) => [one.ref, one]));
    const wanted = [...last.values()].filter((one): one is WantedEntry => one.definition !== null && !signsIn(one.definition));
    const owners = new Set(wanted.map((one) => one.owner));
    const rows = await endpoints.listByConnection(connectionId);
    if (!rows.some((row) => row.managedBy !== null && owners.has(row.managedBy))) return new Map();
    const live = (await keys.listLiveDerived(connectionId, now())).map((key) => ({ managedBy: key.managedBy, purpose: key.purpose, access: parseAccess(key.access) }));
    const stored: StoredEntry[] = [];
    const [reserved, idle] = [new Set<string>(), new Set<string>()];
    const waiting: { owner: string; definition: PublicEndpointDefinition }[] = [];
    for (const row of rows) {
      const holding = live.filter((key) => hasOwn(key.access, row.id));
      const parsed = parseDefinition(row.definition);
      if (row.managedBy === null || !owners.has(row.managedBy) || !parsed.ok || signsIn(parsed.definition) || holding.some((key) => key.managedBy === null)) reserved.add(row.ref.toLowerCase());
      else if (holding.length === 0) {
        idle.add(row.ref);
        waiting.push({ owner: row.managedBy, definition: parsed.definition });
      } else stored.push({ ref: row.ref, owner: row.managedBy, definition: parsed.definition, purposes: new Set(holding.map((key) => key.purpose)) });
    }
    return entryMoves({
      stored,
      wanted,
      reserved,
      idle,
      waiting,
      narrower: async (one, moves) => (await managedWidening({ connectionId, ref: one.ref, definition: one.definition, moves })) === null,
    });
  }

  /**
   * Call the endpoints as `moves` says, at once: in every definition and in
   * every key's document that names one. Only names change, so no key gains
   * or loses anything by it. Names that were worked out before (`movesFor`)
   * are worked out again from the rows changed here, under the one revision
   * this commits by: two servers that start with one version change them once.
   */
  async function moveEndpoints(input: { connectionId: string; moves: EntryMoves }): Promise<void> {
    const { connectionId } = input;
    if (input.moves.size === 0) return;
    await state.ensure(now());
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const revision = await state.read();
      const at = now();
      const moves = input.moves.again === undefined ? input.moves : await input.moves.again();
      if (moves.size === 0) return;
      const rows = await endpoints.listByConnection(connectionId);
      const next = movedRows(rows, moves);
      const changed = next.filter((row, i) => row !== rows[i]);
      const documents = (await keys.listLiveDerived(connectionId, at)).flatMap((key) => {
        const before = parseJson(key.scopeDocument);
        const document = JSON.stringify(movedDocument(before, moves));
        return document === JSON.stringify(before) ? [] : [{ id: key.id, scopeId: key.scopeId, document }];
      });
      const committed = await meta.db.transaction().execute(async (trx) => {
        if (!(await state.advanceFrom(revision, at, trx))) return false;
        // Two of them may change places, and a name is held once at every moment: out of the way first.
        for (const [i, row] of changed.entries()) await endpoints.update(row.id, { ref: `moving-${String(i)}` }, at, trx);
        for (const row of changed) await endpoints.update(row.id, { ref: row.ref, definition: row.definition }, at, trx);
        for (const one of documents) await scopes.update(one.scopeId, { document: one.document }, at, trx);
        return true;
      });
      if (!committed) continue;
      for (const one of documents) deps.invalidate?.(one.id);
      return;
    }
    throw new PublicApiContended('the public API changed under this change of names too many times; try again');
  }

  /**
   * ENDPOINTS THAT ARE GOING WITH WHAT MADE THEM (an app or an add-on being
   * uninstalled): every live key that grants one loses that grant, and the
   * document it serves is derived again from what is left — a key the owner
   * made by hand included. Without it such a key would go on serving the
   * tables the uninstall kept, from a document nothing would ever derive
   * again. It can only remove, so it checks nothing. Called BEFORE the rows
   * go. Answers the keys it changed.
   */
  async function dropEndpointGrants(input: { connectionId: string; endpointIds: readonly string[] }): Promise<{ keys: string[] }> {
    const { connectionId } = input;
    const going = new Set(input.endpointIds);
    if (going.size === 0) return { keys: [] };
    await state.ensure(now());
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const revision = await state.read();
      const at = now();
      const map = endpointMap(await endpoints.listByConnection(connectionId));
      const view = await deps.viewFor(connectionId);
      const changed: { id: string; scopeId: string; access: Record<string, PublicMethod[]>; document: string }[] = [];
      for (const key of await keys.listLiveDerived(connectionId, at)) {
        const before = parseAccess(key.access);
        if (!Object.keys(before).some((id) => going.has(id))) continue;
        const access = Object.fromEntries(Object.entries(before).filter(([id]) => !going.has(id)));
        const kind: PublicKeyKind = managedKeyKind(key.kind);
        changed.push({ id: key.id, scopeId: key.scopeId, access, document: JSON.stringify(deriveScopeDocument({ kind, access, app: keyApp(key) }, map, view).document) });
      }
      if (changed.length === 0) return { keys: [] };
      const committed = await meta.db.transaction().execute(async (trx) => {
        if (!(await state.advanceFrom(revision, at, trx))) return false;
        for (const key of changed) {
          await keys.setAccess(key.id, key.access, at, trx);
          await scopes.update(key.scopeId, { document: key.document }, at, trx);
        }
        return true;
      });
      if (!committed) continue;
      for (const key of changed) deps.invalidate?.(key.id);
      return { keys: changed.map((key) => key.id) };
    }
    throw new PublicApiContended('the public API changed under this key change too many times; try again');
  }

  /** What a key holds, by endpoint ref: the methods it is granted on each (an endpoint gone is left out). */
  async function heldByKey(connectionId: string, keyId: string): Promise<Map<string, string[]>> {
    const key = await keys.findById(keyId);
    const refOf = new Map((await endpoints.listByConnection(connectionId)).map((e) => [e.id, e.ref]));
    const out = new Map<string, string[]>();
    for (const [id, methods] of Object.entries(parseAccess(key?.access ?? null))) {
      const ref = refOf.get(id);
      if (ref !== undefined) out.set(ref, methods);
    }
    return out;
  }

  return { checkEndpoint, managedWidening, movesFor, moveEndpoints, saveEndpoint, removeEndpoint, renameEndpoint, createKey, scopeLinkIssues, setManagedAccess, narrowManagedAccess, dropEndpointGrants, heldByKey };
}

export type EndpointService = ReturnType<typeof createEndpointService>;

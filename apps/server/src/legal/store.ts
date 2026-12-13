// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LEGAL TEXTS, AS STUDIO AND THE APPS READ AND WRITE THEM: what a publish
 * holds, what an install shows, and what it still needs.
 *
 * ─── SCOPES ────────────────────────────────────────────────────────────────
 * Each install of an app keeps its own texts (its scope is its install id),
 * and the server keeps a set of its own (`'server'`). An install may follow
 * the server's text for the legal notice and the privacy notice, kind by
 * kind; terms and the withdrawal information are always its own. A new
 * install starts own and empty: it never shows another business's texts
 * until its owner says "use this server's texts".
 *
 * ─── ONE NUMBER PER INSTALL ───────────────────────────────────────────────
 * A version is the whole set an install shows, so an order names one number.
 * "Publish as version N" is the install's next number whatever kind changed.
 * A text the install takes from the server is copied into the install's own
 * version and names the server's version it came from: Studio reads it as
 * "Server's, version N" with N the install's number, and the server's own
 * number beside it in the history.
 *
 * A server publish makes, in the same transaction, a new version for every
 * install that follows one of the kinds it changed: their other texts are
 * carried as they were. Switching "use this server's texts" on publishes the
 * install's next version at once with the server's text (when the server has
 * one); switching it off publishes nothing and starts the install's draft
 * from the text it shows, so the owner edits from there.
 *
 * ─── WHAT A PUBLISH HOLDS ──────────────────────────────────────────────────
 * For each kind the install uses (its `legal` block's kinds; every kind while
 * the app has no such block yet): the server's newest text when it follows
 * the server, else its draft, else what its newest version holds. An empty
 * text is left out. A set equal to the newest version is not published again,
 * and neither is an empty first one: no empty locked version.
 */
import { neededLegalKinds, legalSchema, type Legal } from '@adminium/manifest';
import {
  LEGAL_KINDS,
  LEGAL_LANGUAGE_WIDTH,
  LEGAL_SERVER_SCOPE,
  SERVER_LEGAL_KINDS,
  isServerLegalKind,
  legalTextsRepo,
  type InstalledManifest,
  type LegalActor,
  type LegalDraft,
  type LegalKind,
  type LegalPublishEntry,
  type LegalPublishReads,
  type LegalSource,
  type LegalText,
  type LegalTextInput,
  type LegalVersion,
  type LegalVersionWithTexts,
  type MetaDb,
} from '@adminium/meta';

import { AppError, ValidationFailedError } from '../errors.js';
import { grantKeyOf } from '../installs/resolve.js';

/** The most one text may hold: a long set of terms, many times over. */
export const LEGAL_TEXT_MAX = 200_000;

/** An install, as its legal texts know it. */
export interface LegalInstall {
  id: string;
  key: string;
  /** `''` for the bare install. */
  slug: string;
  /** Its grant key and address: `shop`, `shop~b`. */
  address: string;
  connectionId: string | null;
  /** The install's `legal` block; null while the app has none. */
  legal: Legal | null;
  /** The app's name, as its manifest says. */
  name: string;
  /**
   * Whether the column `legal.eu` names is one Adminium works out (a
   * `formula` rule of the app's own column): its empty value is then the
   * formula's "no", not an owner who has not said. Absent: not known, so not.
   */
  euWorkedOut?: boolean | undefined;
}

/** The install's `legal` block, read from its stored manifest; null when it has none (or one this server cannot read). */
export function legalWordOf(document: unknown): Legal | null {
  const block = (document as { legal?: unknown } | null | undefined)?.legal;
  if (block === undefined || block === null) return null;
  const parsed = legalSchema.safeParse(block);
  return parsed.success ? parsed.data : null;
}

/**
 * Whether the app's own manifest works the EU switch out itself: `legal.eu`
 * names a column of its tables with a `formula` rule (the legal kit's
 * `eu_on`, 1 or empty). False for a plain yes/no the owner fills in.
 */
export function euWorkedOutOf(document: unknown, legal: Legal | null): boolean {
  const eu = legal?.eu;
  if (eu === undefined) return false;
  const tables = (document as { requiredSchema?: { tables?: unknown } } | null | undefined)?.requiredSchema?.tables;
  if (!Array.isArray(tables)) return false;
  const table = (tables as { ref?: unknown; columns?: unknown }[]).find((one) => one.ref === eu.table);
  const columns = Array.isArray(table?.columns) ? (table.columns as { ref?: unknown; rules?: { formula?: unknown } }[]) : [];
  const column = columns.find((one) => one.ref === eu.column);
  return column?.rules?.formula !== undefined;
}

export function legalInstallOf(install: InstalledManifest): LegalInstall {
  const name = (install.document as { name?: unknown } | null)?.name;
  const legal = legalWordOf(install.document);
  return {
    id: install.row.id,
    key: install.row.manifestKey,
    slug: install.row.instanceSlug,
    address: grantKeyOf(install.row),
    connectionId: install.row.connectionId,
    legal,
    name: typeof name === 'string' ? name : install.row.manifestKey,
    euWorkedOut: euWorkedOutOf(install.document, legal),
  };
}

/** The kinds an install keeps: its block's, or every kind while the app has none yet (its texts may be written before the update that reads them). */
export function kindsOf(install: LegalInstall): LegalKind[] {
  return install.legal === null ? [...LEGAL_KINDS] : LEGAL_KINDS.filter((kind) => install.legal!.kinds.includes(kind));
}

/** The install's scope, made on first use. */
export function scopeOf(meta: MetaDb, install: LegalInstall, at: number) {
  return legalTextsRepo(meta).ensureInstall({ installId: install.id, appKey: install.key, address: install.address, connectionId: install.connectionId }, at);
}

/** A text as typed: blank is empty. */
const filled = (body: string | null | undefined): body is string => typeof body === 'string' && body.trim() !== '';

const textOf = (version: LegalVersionWithTexts | null, kind: LegalKind): LegalText | undefined => version?.texts.find((text) => text.kind === kind);

/** Whether two sets hold the same texts from the same places. */
function sameSet(a: readonly LegalTextInput[], b: readonly LegalText[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((one) => {
    const other = b.find((text) => text.kind === one.kind);
    return (
      other !== undefined &&
      other.body === one.body &&
      (other.language ?? null) === (one.language ?? null) &&
      (one.fromServerNumber === 'this' ? false : other.fromServerNumber === one.fromServerNumber)
    );
  });
}

/** What the server's set would hold if published now. */
function serverSet(drafts: readonly LegalDraft[], latest: LegalVersionWithTexts | null): LegalTextInput[] {
  return SERVER_LEGAL_KINDS.flatMap((kind): LegalTextInput[] => {
    const draft = drafts.find((one) => one.kind === kind);
    const shown = textOf(latest, kind);
    const body = draft !== undefined ? draft.body : (shown?.body ?? null);
    return filled(body) ? [{ kind, body, fromServerNumber: null, language: draft !== undefined ? draft.language : (shown?.language ?? null) }] : [];
  });
}

/** What an install's set would hold if published now. */
function installSet(kinds: readonly LegalKind[], drafts: readonly LegalDraft[], latest: LegalVersionWithTexts | null, server: LegalVersionWithTexts | null): LegalTextInput[] {
  return kinds.flatMap((kind): LegalTextInput[] => {
    const draft = drafts.find((one) => one.kind === kind);
    if (isServerLegalKind(kind) && draft?.followsServer === true) {
      const theirs = textOf(server, kind);
      return theirs === undefined || server === null ? [] : [{ kind, body: theirs.body, fromServerNumber: server.number, language: theirs.language }];
    }
    if (draft !== undefined) return filled(draft.body) ? [{ kind, body: draft.body, fromServerNumber: null, language: draft.language }] : [];
    // No draft: what the install shows now, as it is (a text the server gave it stays the server's).
    const shown = textOf(latest, kind);
    return shown === undefined ? [] : [{ kind, body: shown.body, fromServerNumber: shown.fromServerNumber, language: shown.language }];
  });
}

const nothingToPublish = () => new AppError(409, 'LEGAL_NOTHING_TO_PUBLISH', 'Nothing changed since the last version: there is nothing to publish.');
const versionMoved = (next: number) =>
  new AppError(409, 'LEGAL_VERSION_MOVED', `Someone published meanwhile: the next version is ${String(next)}. Read the texts again before you publish.`, { next });

/** Publish an install's drafts as its next version. `expect`: the number the owner was shown ("Publish as version N"). */
export async function publishInstall(meta: MetaDb, install: LegalInstall, by: LegalActor, opts: { expect?: number | undefined; at: number }): Promise<LegalVersion> {
  await scopeOf(meta, install, opts.at);
  const kinds = kindsOf(install);
  const made = await legalTextsRepo(meta).publish(async (reads) => {
    const latest = await reads.latest(install.id);
    if (opts.expect !== undefined && opts.expect !== (latest?.number ?? 0) + 1) throw versionMoved((latest?.number ?? 0) + 1);
    const set = installSet(kinds, await reads.drafts(install.id), latest, await reads.latest(LEGAL_SERVER_SCOPE));
    if (set.length === 0 && latest === null) throw nothingToPublish();
    if (latest !== null && sameSet(set, latest.texts)) throw nothingToPublish();
    return [{ scope: install.id, cause: 'publish', texts: set }];
  }, by, opts.at);
  return made[0]!;
}

/**
 * The follower copies a server set makes: for each install that follows a
 * kind whose text it changes, its newest set with the server's texts in.
 */
async function followerEntries(reads: LegalPublishReads, before: LegalVersionWithTexts | null, after: readonly LegalTextInput[]): Promise<LegalPublishEntry[]> {
  const changed = SERVER_LEGAL_KINDS.filter((kind) => {
    const was = textOf(before, kind);
    const now = after.find((text) => text.kind === kind);
    return was?.body !== now?.body || (was?.language ?? null) !== (now?.language ?? null);
  });
  const followers = new Map<string, Set<LegalKind>>();
  for (const kind of changed) {
    for (const source of await reads.followers(kind)) followers.set(source.scope, (followers.get(source.scope) ?? new Set()).add(kind));
  }
  const entries: LegalPublishEntry[] = [];
  for (const [scope, kinds] of followers) {
    const theirs = await reads.latest(scope);
    const kept = (theirs?.texts ?? []).filter((text) => !kinds.has(text.kind)).map((text): LegalTextInput => ({ ...text }));
    const taken = after.filter((text) => kinds.has(text.kind)).map((text): LegalTextInput => ({ kind: text.kind, body: text.body, fromServerNumber: 'this', language: text.language ?? null }));
    entries.push({ scope, cause: 'server', texts: [...kept, ...taken] });
  }
  return entries;
}

/** Publish the server's drafts, and copy what changed into every install that follows it, together. */
export async function publishServer(meta: MetaDb, by: LegalActor, opts: { expect?: number | undefined; at: number }): Promise<{ server: LegalVersion; copies: LegalVersion[] }> {
  await legalTextsRepo(meta).ensureServer(opts.at);
  const made = await legalTextsRepo(meta).publish(async (reads) => {
    const latest = await reads.latest(LEGAL_SERVER_SCOPE);
    if (opts.expect !== undefined && opts.expect !== (latest?.number ?? 0) + 1) throw versionMoved((latest?.number ?? 0) + 1);
    const set = serverSet(await reads.drafts(LEGAL_SERVER_SCOPE), latest);
    if (set.length === 0 && latest === null) throw nothingToPublish();
    if (latest !== null && sameSet(set, latest.texts)) throw nothingToPublish();
    return [{ scope: LEGAL_SERVER_SCOPE, cause: 'publish', texts: set }, ...(await followerEntries(reads, latest, set))];
  }, by, opts.at);
  return { server: made.find((one) => one.scope === LEGAL_SERVER_SCOPE)!, copies: made.filter((one) => one.scope !== LEGAL_SERVER_SCOPE) };
}

/**
 * A language a text may be written in: a well-formed BCP 47 tag, canonical
 * (`de-de` → `de-DE`); null for none. Any language, not only the server's
 * own: a business may write its notice in a language no screen is in.
 */
export function legalLanguageOf(value: string | null): string | null {
  if (value === null || value.trim() === '') return null;
  let tag: string | undefined;
  try {
    tag = Intl.getCanonicalLocales(value.trim().replaceAll('_', '-'))[0];
  } catch {
    tag = undefined;
  }
  if (tag === undefined || tag.length > LEGAL_LANGUAGE_WIDTH) throw new ValidationFailedError('Name the language as a language tag, such as de-DE.', { field: 'language' });
  return tag;
}

/**
 * Write a kind's draft: its text, and the language it is written in when
 * given (left out: kept as it was). The server's scope keeps the legal notice
 * and the privacy notice only.
 */
export async function saveDraft(
  meta: MetaDb,
  scope: { server: true } | { install: LegalInstall },
  kind: LegalKind,
  body: string,
  by: LegalActor,
  at: number,
  language?: string | null,
): Promise<LegalDraft> {
  if (body.length > LEGAL_TEXT_MAX) throw new ValidationFailedError(`A text holds at most ${String(LEGAL_TEXT_MAX)} characters.`, { field: 'body' });
  const change = { body, ...(language === undefined ? {} : { language: legalLanguageOf(language) }) };
  const repo = legalTextsRepo(meta);
  if ('server' in scope) {
    if (!isServerLegalKind(kind)) throw new ValidationFailedError('The server keeps the legal notice and the privacy notice; terms and the withdrawal information are each app\'s own.', { field: 'kind' });
    await repo.ensureServer(at);
    return repo.saveDraft(LEGAL_SERVER_SCOPE, kind, change, by, at);
  }
  if (!kindsOf(scope.install).includes(kind)) throw new ValidationFailedError(`${scope.install.name} does not show this text.`, { field: 'kind' });
  await scopeOf(meta, scope.install, at);
  return repo.saveDraft(scope.install.id, kind, change, by, at);
}

/**
 * Switch "use this server's text" for one kind. On: the install's next
 * version takes the server's text now (when the server has one). Off: the
 * draft starts from the text the install shows; nothing is published.
 */
export async function setFollows(meta: MetaDb, install: LegalInstall, kind: LegalKind, follows: boolean, by: LegalActor, at: number): Promise<LegalVersion | null> {
  if (!isServerLegalKind(kind)) throw new ValidationFailedError('Only the legal notice and the privacy notice can be the server\'s; terms and the withdrawal information are always this app\'s own.', { field: 'kind' });
  if (!kindsOf(install).includes(kind)) throw new ValidationFailedError(`${install.name} does not show this text.`, { field: 'kind' });
  const repo = legalTextsRepo(meta);
  await scopeOf(meta, install, at);
  const latest = await repo.latest(install.id);
  if (!follows) {
    const before = await repo.draft(install.id, kind);
    // The draft starts from what the install shows; a draft of its own already there is kept.
    await repo.saveDraft(
      install.id,
      kind,
      { followsServer: false, ...(before === null || before.followsServer ? { body: textOf(latest, kind)?.body ?? null, language: textOf(latest, kind)?.language ?? null } : {}) },
      by,
      at,
    );
    return null;
  }
  await repo.saveDraft(install.id, kind, { followsServer: true }, by, at);
  const kinds = kindsOf(install);
  const made = await repo.publish(async (reads) => {
    const theirs = await reads.latest(install.id);
    const set = installSet(kinds, await reads.drafts(install.id), theirs, await reads.latest(LEGAL_SERVER_SCOPE));
    // Nothing of the server's to take yet, or it is what the install shows: the server's next publish brings it.
    if ((set.length === 0 && theirs === null) || (theirs !== null && sameSet(set, theirs.texts))) return [];
    return [{ scope: install.id, cause: 'follow', texts: set }];
  }, by, at);
  return made[0] ?? null;
}

/** One kind of a scope, as the editor shows it. */
export interface KindState {
  kind: LegalKind;
  /** What the newest version shows; null when it has none. */
  published: string | null;
  /** Whose that text is: `own`, `server` (copied from the server's set), or null when empty. */
  source: 'own' | 'server' | null;
  /** The server version the shown text came from. */
  fromServerNumber: number | null;
  /** The language the shown text was published in; null when none was picked (or nothing is shown). */
  publishedLanguage: string | null;
  /** The language the draft is written in; with no draft, the shown text's. Null: none picked, the server's default stands in. */
  language: string | null;
  /** The text being written; null when there is no draft (the shown text is the draft). */
  draft: string | null;
  /** Whether the draft differs from what is shown. */
  changed: boolean;
  /** "Use this server's text": the legal notice and the privacy notice only. */
  followsServer: boolean;
  /** For a kind the install may take from the server: the server's newest text of it, and that version's number. */
  server: { number: number; body: string } | null;
}

export interface ScopeState {
  scope: string;
  /** The newest version's number; null before the first. */
  number: number | null;
  publishedAt: number | null;
  /** The number "Publish as version N" names. */
  next: number;
  kinds: KindState[];
}

/** A scope's kinds as the editor shows them: published, draft, whose. */
export async function scopeState(meta: MetaDb, scope: string, kinds: readonly LegalKind[]): Promise<ScopeState> {
  const repo = legalTextsRepo(meta);
  const [latest, drafts, server] = await Promise.all([repo.latest(scope), repo.drafts(scope), scope === LEGAL_SERVER_SCOPE ? Promise.resolve(null) : repo.latest(LEGAL_SERVER_SCOPE)]);
  return {
    scope,
    number: latest?.number ?? null,
    publishedAt: latest?.publishedAt ?? null,
    next: (latest?.number ?? 0) + 1,
    kinds: kinds.map((kind) => {
      const shown = textOf(latest, kind);
      const draft = drafts.find((one) => one.kind === kind);
      const follows = draft?.followsServer === true;
      const theirs = textOf(server, kind);
      return {
        kind,
        published: shown?.body ?? null,
        source: shown === undefined ? null : shown.fromServerNumber === null ? 'own' : 'server',
        fromServerNumber: shown?.fromServerNumber ?? null,
        publishedLanguage: shown?.language ?? null,
        language: follows ? (theirs?.language ?? null) : draft !== undefined ? draft.language : (shown?.language ?? null),
        draft: draft === undefined || follows ? null : (draft.body ?? ''),
        changed: follows
          ? theirs !== undefined && (theirs.body !== shown?.body || (theirs.language ?? null) !== (shown?.language ?? null))
          : draft !== undefined && ((draft.body ?? '') !== (shown?.body ?? '') || (draft.language ?? null) !== (shown?.language ?? null)),
        followsServer: follows,
        server: scope !== LEGAL_SERVER_SCOPE && isServerLegalKind(kind) && theirs !== undefined && server !== null ? { number: server.number, body: theirs.body } : null,
      };
    }),
  };
}

/**
 * What an install's customers are shown now: its newest version, its texts
 * by kind. Never another install's, never a draft; none for an install that
 * has published nothing.
 */
export async function shownSet(meta: MetaDb, installId: string): Promise<LegalVersionWithTexts | null> {
  const source = await legalTextsRepo(meta).sourceOfInstall(installId);
  return source === null ? null : legalTextsRepo(meta).latest(source.scope);
}

/** The kinds an install needs and has no text for, given whether it sells to consumers in the EU (null: unknown, so needed). */
export function missingKinds(install: LegalInstall, shown: LegalVersionWithTexts | null, eu: boolean | null): LegalKind[] {
  if (install.legal === null) return [];
  const needed = neededLegalKinds(install.legal, eu);
  return LEGAL_KINDS.filter((kind) => needed.includes(kind) && !filled(textOf(shown, kind)?.body));
}

export type { LegalSource };

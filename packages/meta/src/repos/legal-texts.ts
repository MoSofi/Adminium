// SPDX-License-Identifier: AGPL-3.0-only
/**
 * legalTextsRepo — adminium_legal_sources, _drafts, _versions and _texts
 * (0161): the legal texts an app's customers read, kept per install with a
 * set of the server's own an install may follow for the legal notice and the
 * privacy notice.
 *
 * Mechanics only: which texts a publish holds is the server's to work out
 * (`apps/server/src/legal/`). What this repo holds to:
 *
 *  - a version is numbered per scope, one more than the highest, gapless:
 *    taken in one transaction, and taken again when another publish got the
 *    number first (the unique index says so);
 *  - several scopes publish together or not at all (`publish` takes a list):
 *    the server's set and every install that follows it;
 *  - a version and its texts are written once: nothing here updates or
 *    deletes one;
 *  - an install's scope is found by its live link only, so an uninstalled
 *    install's texts are never found for it again.
 */
import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import { LEGAL_ADDRESS_WIDTH, LEGAL_APP_KEY_WIDTH, LEGAL_IMPORT_ERROR_WIDTH, LEGAL_PERSON_NAME_WIDTH } from '../migrations/0161_legal_texts.js';
import { LEGAL_LANGUAGE_WIDTH } from '../migrations/0184_legal_text_language.js';
import { isDuplicateKeyError, packJson, readBool, readJsonOrNull, writeBool } from './util.js';

export { LEGAL_ADDRESS_WIDTH, LEGAL_APP_KEY_WIDTH, LEGAL_LANGUAGE_WIDTH, LEGAL_PERSON_NAME_WIDTH };

/** The kinds of legal text, a closed list: each app names the ones it shows. */
export const LEGAL_KINDS = ['legal_notice', 'privacy', 'terms', 'withdrawal_info', 'accessibility'] as const;
export type LegalKind = (typeof LEGAL_KINDS)[number];

/** The kinds an install may take from the server's set: what one business says once for all its apps. */
export const SERVER_LEGAL_KINDS = ['legal_notice', 'privacy'] as const satisfies readonly LegalKind[];
export type ServerLegalKind = (typeof SERVER_LEGAL_KINDS)[number];

/** The server's own scope. An install's scope is its id. */
export const LEGAL_SERVER_SCOPE = 'server';

/** Why a version was made. */
export type LegalVersionCause = 'publish' | 'server' | 'follow' | 'import';

export const isLegalKind = (value: unknown): value is LegalKind => typeof value === 'string' && (LEGAL_KINDS as readonly string[]).includes(value);
export const isServerLegalKind = (value: unknown): value is ServerLegalKind => typeof value === 'string' && (SERVER_LEGAL_KINDS as readonly string[]).includes(value);

/** The business an install's customers read: who they deal with, and what a regulated trade adds. Every field optional. */
export interface LegalIdentity {
  name?: string | undefined;
  /** The postal address, as lines. */
  address?: string | undefined;
  email?: string | undefined;
  phone?: string | undefined;
  /** The person responsible (managing director, owner). */
  representative?: string | undefined;
  vatId?: string | undefined;
  /** Register and number (`Amtsgericht Berlin HRB 12345`). */
  register?: string | undefined;
  /** For a regulated trade: the title, the chamber, the state that awarded it, where its rules are read. */
  profession?: { title?: string | undefined; chamber?: string | undefined; state?: string | undefined; rulesUrl?: string | undefined } | undefined;
}

export interface LegalSource {
  scope: string;
  /** The install, while it is installed; null for the server's scope and for an uninstalled install's. */
  installId: string | null;
  appKey: string | null;
  address: string | null;
  connectionId: string | null;
  identity: LegalIdentity | null;
  identityUpdatedAt: number | null;
  identityUpdatedBy: string | null;
  createdAt: number;
}

export interface LegalDraft {
  scope: string;
  kind: LegalKind;
  body: string | null;
  followsServer: boolean;
  /** The language the text is written in (a BCP 47 tag); null when none was picked. */
  language: string | null;
  updatedAt: number;
  updatedBy: string | null;
  updatedByName: string | null;
}

export interface LegalText {
  kind: LegalKind;
  body: string;
  /** The server version this text was copied from; null for the scope's own. */
  fromServerNumber: number | null;
  /** The language it was published in (a BCP 47 tag); null on texts from before 0183 and where none was picked. */
  language: string | null;
}

export interface LegalVersion {
  id: string;
  scope: string;
  number: number;
  cause: LegalVersionCause;
  publishedAt: number;
  publishedBy: string | null;
  publishedByName: string | null;
}

export interface LegalVersionWithTexts extends LegalVersion {
  texts: LegalText[];
}

/** Who did it, as they were then. */
export interface LegalActor {
  id: string | null;
  name: string | null;
}

/**
 * A text in a publish. `fromServerNumber: 'this'` names the number the same
 * publish gives the server's scope: an install that follows the server takes
 * the server's new text with the number it is published as.
 */
export interface LegalTextInput {
  kind: LegalKind;
  body: string;
  fromServerNumber: number | null | 'this';
  /** The language it is written in; absent or null when none was picked. */
  language?: string | null;
}

/** One scope's new version in a publish. */
export interface LegalPublishEntry {
  scope: string;
  cause: LegalVersionCause;
  texts: readonly LegalTextInput[];
}

/** What a publish's plan reads, inside its transaction: what it decides from is what it writes on. */
export interface LegalPublishReads {
  latest(scope: string): Promise<LegalVersionWithTexts | null>;
  drafts(scope: string): Promise<LegalDraft[]>;
  followers(kind: ServerLegalKind): Promise<LegalSource[]>;
}

/**
 * The versions a publish makes, worked out inside its transaction from what
 * is there then. Run again when another publish got a number first, so a
 * version never builds on a set that was replaced meanwhile.
 */
export type LegalPublishPlan = (reads: LegalPublishReads) => Promise<readonly LegalPublishEntry[]>;

/** Whether an install's earlier texts were copied in, and how it went. */
export interface LegalImportMarker {
  installId: string;
  source: 'settings' | 'versions';
  state: 'done' | 'failed';
  /** `published`: versions made; `drafts`: the install had versions of its own, so the texts became drafts; `nothing`: no text to copy. */
  outcome: 'published' | 'drafts' | 'nothing' | null;
  versions: number;
  error: string | null;
  triedAt: number;
  doneAt: number | null;
}

/** One earlier version to copy as it was: its number, when and by whom it was published, its texts. */
export interface LegalImportVersion {
  number: number;
  publishedAt: number;
  publishedByName: string | null;
  texts: readonly { kind: LegalKind; body: string }[];
}

/** What an import's write did: versions made, or none because the scope has versions of its own (`theirs`). */
export type LegalImportWrite = { made: number } | { theirs: true };

/** How many times a publish takes its numbers again before it gives up. */
const PUBLISH_TRIES = 8;

/** MySQL's deadlock and lock-wait answers: two publishes crossed; the transaction is tried again. */
function isRetryable(error: unknown): boolean {
  if (isDuplicateKeyError(error)) return true;
  const e = error as { code?: unknown; errno?: unknown } | null;
  if (e === null || typeof e !== 'object') return false;
  // Postgres serialization failure and deadlock; MySQL deadlock and lock wait timeout.
  return e.code === '40001' || e.code === '40P01' || e.errno === 1213 || e.errno === 1205 || e.code === 'ER_LOCK_DEADLOCK' || e.code === 'ER_LOCK_WAIT_TIMEOUT';
}

const cut = (value: string | null | undefined, width: number): string | null => (value === null || value === undefined ? null : value.slice(0, width));

type Row = Record<string, unknown>;

function sourceOf(row: Row): LegalSource {
  return {
    scope: String(row['scope']),
    installId: (row['installId'] as string | null) ?? null,
    appKey: (row['appKey'] as string | null) ?? null,
    address: (row['address'] as string | null) ?? null,
    connectionId: (row['connectionId'] as string | null) ?? null,
    identity: readJsonOrNull<LegalIdentity>(row['identity']),
    identityUpdatedAt: row['identityUpdatedAt'] === null || row['identityUpdatedAt'] === undefined ? null : Number(row['identityUpdatedAt']),
    identityUpdatedBy: (row['identityUpdatedBy'] as string | null) ?? null,
    createdAt: Number(row['createdAt']),
  };
}

function draftOf(row: Row): LegalDraft {
  return {
    scope: String(row['scope']),
    kind: row['kind'] as LegalKind,
    body: (row['body'] as string | null) ?? null,
    followsServer: readBool(row['followsServer']),
    language: (row['language'] as string | null | undefined) ?? null,
    updatedAt: Number(row['updatedAt']),
    updatedBy: (row['updatedBy'] as string | null) ?? null,
    updatedByName: (row['updatedByName'] as string | null) ?? null,
  };
}

function versionOf(row: Row): LegalVersion {
  return {
    id: String(row['id']),
    scope: String(row['scope']),
    number: Number(row['number']),
    cause: row['cause'] as LegalVersionCause,
    publishedAt: Number(row['publishedAt']),
    publishedBy: (row['publishedBy'] as string | null) ?? null,
    publishedByName: (row['publishedByName'] as string | null) ?? null,
  };
}

const kindOrder = (a: { kind: string }, b: { kind: string }): number => LEGAL_KINDS.indexOf(a.kind as LegalKind) - LEGAL_KINDS.indexOf(b.kind as LegalKind);

export function legalTextsRepo(meta: MetaDb) {
  return legalTextsOn(meta, meta.db);
}

function legalTextsOn(meta: MetaDb, db: MetaDb['db']) {
  async function textsOf(versionIds: readonly string[]): Promise<Map<string, LegalText[]>> {
    const out = new Map<string, LegalText[]>();
    if (versionIds.length === 0) return out;
    const rows = await db.selectFrom('adminium_legal_texts').selectAll().where('versionId', 'in', [...versionIds]).execute();
    for (const row of rows) {
      const list = out.get(row.versionId) ?? [];
      list.push({ kind: row.kind as LegalKind, body: row.body, fromServerNumber: row.fromServerNumber === null ? null : Number(row.fromServerNumber), language: row.language ?? null });
      out.set(row.versionId, list);
    }
    for (const list of out.values()) list.sort(kindOrder);
    return out;
  }

  async function withTexts(version: LegalVersion | null): Promise<LegalVersionWithTexts | null> {
    if (version === null) return null;
    return { ...version, texts: (await textsOf([version.id])).get(version.id) ?? [] };
  }

  const repo = {
    /** A scope's row, the server's or an install's (an uninstalled install's too: its history stays readable). */
    async source(scope: string): Promise<LegalSource | null> {
      const row = await db.selectFrom('adminium_legal_sources').selectAll().where('scope', '=', scope).executeTakeFirst();
      return row === undefined ? null : sourceOf(row as Row);
    },

    /** The scope of an installed install, by its live link; null when it has none yet (or is gone). */
    async sourceOfInstall(installId: string): Promise<LegalSource | null> {
      const row = await db.selectFrom('adminium_legal_sources').selectAll().where('installId', '=', installId).executeTakeFirst();
      return row === undefined ? null : sourceOf(row as Row);
    },

    /** Every scope, the server's first, then installs by address; uninstalled ones too (their link is null). */
    async sources(): Promise<LegalSource[]> {
      const rows = await db.selectFrom('adminium_legal_sources').selectAll().execute();
      return rows.map((row) => sourceOf(row as Row)).sort((a, b) => (a.scope === LEGAL_SERVER_SCOPE ? -1 : b.scope === LEGAL_SERVER_SCOPE ? 1 : (a.address ?? '').localeCompare(b.address ?? '') || a.scope.localeCompare(b.scope)));
    },

    /** The server's scope, made on first use. */
    async ensureServer(at: number = Date.now()): Promise<LegalSource> {
      return repo.ensure({ scope: LEGAL_SERVER_SCOPE, installId: null, appKey: null, address: null, connectionId: null }, at);
    },

    /** An install's scope (its id), made on first use: a new install starts with no texts and no identity. */
    async ensureInstall(install: { installId: string; appKey: string; address: string; connectionId: string | null }, at: number = Date.now()): Promise<LegalSource> {
      return repo.ensure({ scope: install.installId, ...install }, at);
    },

    async ensure(input: Omit<LegalSource, 'identity' | 'identityUpdatedAt' | 'identityUpdatedBy' | 'createdAt'>, at: number): Promise<LegalSource> {
      const there = await repo.source(input.scope);
      if (there !== null) return there;
      try {
        await db
          .insertInto('adminium_legal_sources')
          .values({
            scope: input.scope,
            installId: input.installId,
            appKey: cut(input.appKey, LEGAL_APP_KEY_WIDTH),
            address: cut(input.address, LEGAL_ADDRESS_WIDTH),
            connectionId: input.connectionId,
            identity: null,
            identityUpdatedAt: null,
            identityUpdatedBy: null,
            createdAt: at,
          })
          .execute();
      } catch (error) {
        // Made at the same moment by another request: theirs stands.
        if (!isDuplicateKeyError(error)) throw error;
      }
      const made = await repo.source(input.scope);
      if (made === null) throw new Error(`legal scope ${input.scope} was not made`);
      return made;
    },

    /** Set (or clear, with null) a scope's business identity. */
    async setIdentity(scope: string, identity: LegalIdentity | null, by: string | null, at: number = Date.now()): Promise<void> {
      await db
        .updateTable('adminium_legal_sources')
        .set({ identity: identity === null ? null : packJson(identity), identityUpdatedAt: at, identityUpdatedBy: by })
        .where('scope', '=', scope)
        .execute();
    },

    /** A scope's drafts, in kind order. */
    async drafts(scope: string): Promise<LegalDraft[]> {
      const rows = await db.selectFrom('adminium_legal_drafts').selectAll().where('scope', '=', scope).execute();
      return rows.map((row) => draftOf(row as Row)).sort(kindOrder);
    },

    async draft(scope: string, kind: LegalKind): Promise<LegalDraft | null> {
      const row = await db.selectFrom('adminium_legal_drafts').selectAll().where('scope', '=', scope).where('kind', '=', kind).executeTakeFirst();
      return row === undefined ? null : draftOf(row as Row);
    },

    /**
     * Write a kind's draft. `body`, `followsServer` and `language` are each
     * kept as they were when left out. The scope must exist.
     */
    async saveDraft(scope: string, kind: LegalKind, change: { body?: string | null; followsServer?: boolean; language?: string | null }, by: LegalActor, at: number = Date.now()): Promise<LegalDraft> {
      const stamp = { updatedAt: at, updatedBy: by.id, updatedByName: cut(by.name, LEGAL_PERSON_NAME_WIDTH) };
      const write = async (): Promise<void> => {
        const there = await repo.draft(scope, kind);
        if (there === null) {
          await db
            .insertInto('adminium_legal_drafts')
            .values({ scope, kind, body: change.body ?? null, followsServer: writeBool(meta, change.followsServer ?? false), language: cut(change.language, LEGAL_LANGUAGE_WIDTH), ...stamp })
            .execute();
          return;
        }
        await db
          .updateTable('adminium_legal_drafts')
          .set({
            ...(change.body === undefined ? {} : { body: change.body }),
            ...(change.followsServer === undefined ? {} : { followsServer: writeBool(meta, change.followsServer) }),
            ...(change.language === undefined ? {} : { language: cut(change.language, LEGAL_LANGUAGE_WIDTH) }),
            ...stamp,
          })
          .where('scope', '=', scope)
          .where('kind', '=', kind)
          .execute();
      };
      try {
        await write();
      } catch (error) {
        // Two first saves at once: the row is there now, so this one updates it.
        if (!isDuplicateKeyError(error)) throw error;
        await write();
      }
      return (await repo.draft(scope, kind))!;
    },

    /** The installed scopes that follow the server's text of a kind. */
    async followers(kind: ServerLegalKind): Promise<LegalSource[]> {
      const rows = await db
        .selectFrom('adminium_legal_drafts as d')
        .innerJoin('adminium_legal_sources as s', 's.scope', 'd.scope')
        .selectAll('s')
        .where('d.kind', '=', kind)
        .where('d.followsServer', '=', writeBool(meta, true))
        .where('s.installId', 'is not', null)
        .execute();
      return rows.map((row) => sourceOf(row as Row));
    },

    /** A scope's newest version with its texts; null before its first. */
    async latest(scope: string): Promise<LegalVersionWithTexts | null> {
      const row = await db.selectFrom('adminium_legal_versions').selectAll().where('scope', '=', scope).orderBy('number', 'desc').limit(1).executeTakeFirst();
      return withTexts(row === undefined ? null : versionOf(row as Row));
    },

    /** One of a scope's versions by its number, with its texts. */
    async version(scope: string, number: number): Promise<LegalVersionWithTexts | null> {
      const row = await db.selectFrom('adminium_legal_versions').selectAll().where('scope', '=', scope).where('number', '=', number).executeTakeFirst();
      return withTexts(row === undefined ? null : versionOf(row as Row));
    },

    /** A version by its id, with its texts (an order holds the id). */
    async versionById(id: string): Promise<LegalVersionWithTexts | null> {
      const row = await db.selectFrom('adminium_legal_versions').selectAll().where('id', '=', id).executeTakeFirst();
      return withTexts(row === undefined ? null : versionOf(row as Row));
    },

    /** A scope's versions, newest first, each with the kinds it holds (no bodies). */
    async history(scope: string, limit = 200): Promise<(LegalVersion & { kinds: { kind: LegalKind; fromServerNumber: number | null }[] })[]> {
      const rows = await db.selectFrom('adminium_legal_versions').selectAll().where('scope', '=', scope).orderBy('number', 'desc').limit(limit).execute();
      const versions = rows.map((row) => versionOf(row as Row));
      if (versions.length === 0) return [];
      const kinds = await db.selectFrom('adminium_legal_texts').select(['versionId', 'kind', 'fromServerNumber']).where('versionId', 'in', versions.map((one) => one.id)).execute();
      return versions.map((version) => ({
        ...version,
        kinds: kinds
          .filter((one) => one.versionId === version.id)
          .map((one) => ({ kind: one.kind as LegalKind, fromServerNumber: one.fromServerNumber === null ? null : Number(one.fromServerNumber) }))
          .sort(kindOrder),
      }));
    },

    /** The newest version number of each scope asked for (none: absent). */
    async latestNumbers(scopes: readonly string[]): Promise<Map<string, number>> {
      const out = new Map<string, number>();
      if (scopes.length === 0) return out;
      const rows = await db
        .selectFrom('adminium_legal_versions')
        .select(['scope', (eb) => eb.fn.max('number').as('top')])
        .where('scope', 'in', [...scopes])
        .groupBy('scope')
        .execute();
      for (const row of rows) out.set(row.scope, Number(row.top));
      return out;
    },

    /** Whether an install's earlier texts were copied in; null before the first try. */
    async importMarker(installId: string): Promise<LegalImportMarker | null> {
      const row = await db.selectFrom('adminium_legal_imports').selectAll().where('installId', '=', installId).executeTakeFirst();
      if (row === undefined) return null;
      return {
        installId: row.installId,
        source: row.source as LegalImportMarker['source'],
        state: row.state as LegalImportMarker['state'],
        outcome: (row.outcome as LegalImportMarker['outcome']) ?? null,
        versions: Number(row.versions),
        error: row.error ?? null,
        triedAt: Number(row.triedAt),
        doneAt: row.doneAt === null || row.doneAt === undefined ? null : Number(row.doneAt),
      };
    },

    /** Write an install's marker: done (with what it did) or failed (with why). */
    async markImport(installId: string, mark: Pick<LegalImportMarker, 'source' | 'state' | 'outcome' | 'versions' | 'error'>, at: number = Date.now()): Promise<void> {
      const values = {
        source: mark.source,
        state: mark.state,
        outcome: mark.outcome,
        versions: mark.versions,
        error: cut(mark.error, LEGAL_IMPORT_ERROR_WIDTH),
        triedAt: at,
        doneAt: mark.state === 'done' ? at : null,
      };
      const updated = await db.updateTable('adminium_legal_imports').set(values).where('installId', '=', installId).executeTakeFirst();
      if (Number(updated.numUpdatedRows) > 0) return;
      try {
        await db.insertInto('adminium_legal_imports').values({ installId, ...values }).execute();
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
        await db.updateTable('adminium_legal_imports').set(values).where('installId', '=', installId).execute();
      }
    },

    /**
     * Copy an install's earlier versions in, each under its own number, date
     * and publisher, and mark the import done, in one transaction. A number
     * the scope already holds from an earlier, unfinished try is not written
     * twice. A scope with a version of its own (published in Studio before
     * the app was updated) takes none: the caller makes drafts instead. So
     * does one with a draft, when `besideDrafts` (a later try of an import
     * that found nothing, while the owner may be writing in Studio): nothing
     * is published that nobody pressed publish for.
     */
    async importVersions(
      scope: string,
      installId: string,
      source: LegalImportMarker['source'],
      versions: readonly LegalImportVersion[],
      at: number = Date.now(),
      options: { besideDrafts?: boolean } = {},
    ): Promise<LegalImportWrite> {
      return db.transaction().execute(async (trx): Promise<LegalImportWrite> => {
        const there = await trx.selectFrom('adminium_legal_versions').select(['number', 'cause']).where('scope', '=', scope).execute();
        if (there.some((row) => row.cause !== 'import')) return { theirs: true };
        if (options.besideDrafts === true && (await trx.selectFrom('adminium_legal_drafts').select('kind').where('scope', '=', scope).limit(1).executeTakeFirst()) !== undefined) {
          return { theirs: true };
        }
        const held = new Set(there.map((row) => Number(row.number)));
        let made = 0;
        for (const version of [...versions].sort((a, b) => a.number - b.number)) {
          if (held.has(version.number)) continue;
          const row: LegalVersion = { id: newId('lgv'), scope, number: version.number, cause: 'import', publishedAt: version.publishedAt, publishedBy: null, publishedByName: cut(version.publishedByName, LEGAL_PERSON_NAME_WIDTH) };
          await trx.insertInto('adminium_legal_versions').values(row).execute();
          const texts = [...version.texts].sort(kindOrder);
          if (texts.length > 0) await trx.insertInto('adminium_legal_texts').values(texts.map((text) => ({ versionId: row.id, kind: text.kind, body: text.body, fromServerNumber: null, language: null }))).execute();
          made += 1;
        }
        const marker = { source, state: 'done', outcome: 'published', versions: held.size + made, error: null, triedAt: at, doneAt: at };
        const updated = await trx.updateTable('adminium_legal_imports').set(marker).where('installId', '=', installId).executeTakeFirst();
        if (Number(updated.numUpdatedRows) === 0) await trx.insertInto('adminium_legal_imports').values({ installId, ...marker }).execute();
        return { made };
      });
    },

    /**
     * Publish: one new version for each entry the plan answers, numbered one
     * more than the scope's highest, all in one transaction. The plan is
     * worked out inside it (a list is a plan that reads nothing). Another
     * publish that took a number first makes this one read and plan again.
     * Each scope must exist, and appear once.
     */
    async publish(plan: LegalPublishPlan | readonly LegalPublishEntry[], by: LegalActor, at: number = Date.now()): Promise<LegalVersion[]> {
      const planned: LegalPublishPlan = typeof plan === 'function' ? plan : async () => plan;
      for (let attempt = 1; ; attempt += 1) {
        try {
          return await db.transaction().execute(async (trx) => {
            const inTx = legalTextsOn(meta, trx);
            const entries = await planned({ latest: inTx.latest, drafts: inTx.drafts, followers: inTx.followers });
            if (new Set(entries.map((entry) => entry.scope)).size !== entries.length) throw new Error('a scope is published once per publish');
            const made: LegalVersion[] = [];
            // The server's scope first, so a follower's copy can name the number it was given.
            const ordered = [...entries].sort((a, b) => Number(b.scope === LEGAL_SERVER_SCOPE) - Number(a.scope === LEGAL_SERVER_SCOPE));
            let serverNumber: number | null = null;
            for (const entry of ordered) {
              const top = await trx.selectFrom('adminium_legal_versions').select((eb) => eb.fn.max('number').as('top')).where('scope', '=', entry.scope).executeTakeFirst();
              const number = (top?.top === null || top?.top === undefined ? 0 : Number(top.top)) + 1;
              if (entry.scope === LEGAL_SERVER_SCOPE) serverNumber = number;
              const version: LegalVersion = { id: newId('lgv'), scope: entry.scope, number, cause: entry.cause, publishedAt: at, publishedBy: by.id, publishedByName: cut(by.name, LEGAL_PERSON_NAME_WIDTH) };
              await trx.insertInto('adminium_legal_versions').values(version).execute();
              const texts = [...entry.texts].sort(kindOrder);
              if (new Set(texts.map((text) => text.kind)).size !== texts.length) throw new Error('a kind is written once per version');
              if (texts.some((text) => text.fromServerNumber === 'this') && serverNumber === null) throw new Error('a text names the server version of a publish that makes none');
              if (texts.length > 0) {
                await trx
                  .insertInto('adminium_legal_texts')
                  .values(
                    texts.map((text) => ({
                      versionId: version.id,
                      kind: text.kind,
                      body: text.body,
                      fromServerNumber: text.fromServerNumber === 'this' ? serverNumber : text.fromServerNumber,
                      language: cut(text.language, LEGAL_LANGUAGE_WIDTH),
                    })),
                  )
                  .execute();
              }
              made.push(version);
            }
            return made.sort((a, b) => entries.findIndex((entry) => entry.scope === a.scope) - entries.findIndex((entry) => entry.scope === b.scope));
          });
        } catch (error) {
          if (attempt >= PUBLISH_TRIES || !isRetryable(error)) throw error;
          // Another publish took the number: wait a moment, then read and plan again.
          await new Promise((resolve) => setTimeout(resolve, Math.floor(Math.random() * 10 * attempt)));
        }
      }
    },
  };
  return repo;
}

export type LegalTextsRepo = ReturnType<typeof legalTextsRepo>;

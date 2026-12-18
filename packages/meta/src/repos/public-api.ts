// SPDX-License-Identifier: AGPL-3.0-only
/**
 * publicScopesRepo / publicKeysRepo — the public surface's meta rows
 * (migration `0014_public_surface`).
 *
 * Deliberately NOT part of `apiKeysRepo`. A publishable key differs from an
 * `adm_sk_` key in two ways that both reach the storage layer: its secret is
 * re-readable, and it must never be resolvable as an `RbacPrincipal`.
 * Sharing a repo would put both kinds one `where` clause apart, which is how a
 * later "unify the key lookup" change would quietly break the property the
 * whole off switch rests on.
 */

import type { Kysely, Selectable, Transaction } from 'kysely';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import { inIdOrder } from './util.js';
import type {
  AdminiumPublicKeysTable,
  AdminiumPublicScopesTable,
  AdminiumPublicSessionsTable,
  AdminiumPublicDevicesTable,
  MetaDB,
} from '../schema/tables.js';

/** Either the store itself or an open transaction on it. */
type Executor = Kysely<MetaDB> | Transaction<MetaDB>;

export type PublicScope = Selectable<AdminiumPublicScopesTable>;

/** The purpose of an app's public-side key; any other names a second key (wave 0042). */
export const CUSTOMER_KEY_PURPOSE = 'customer';

/** Who a staff-bound key's requests must also come from. */
export interface KeyStaffBinding {
  appKey: string;
  roleSlug: string;
}

/** A bool in the app's settings row that switches a key off. */
export interface KeyEnabledBy {
  table: string;
  column: string;
}

/** A key's staff binding, or null when it has none (or the stored text is not one). */
export function keyStaffBinding(key: Pick<PublicKey, 'requiresStaff'>): KeyStaffBinding | null {
  const value = parsedObject(key.requiresStaff);
  return typeof value?.['appKey'] === 'string' && typeof value['roleSlug'] === 'string'
    ? { appKey: value['appKey'], roleSlug: value['roleSlug'] }
    : null;
}

/** A key's settings switch, or null when it has none. */
export function keyEnabledBy(key: Pick<PublicKey, 'enabledBy'>): KeyEnabledBy | null {
  const value = parsedObject(key.enabledBy);
  return typeof value?.['table'] === 'string' && typeof value['column'] === 'string'
    ? { table: value['table'], column: value['column'] }
    : null;
}

function parsedObject(text: string | null): Record<string, unknown> | null {
  if (text === null) return null;
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
export type PublicKey = Selectable<AdminiumPublicKeysTable>;
export type PublicSession = Selectable<AdminiumPublicSessionsTable>;

export interface CreatePublicScopeInput {
  connectionId: string;
  side: string;
  name: string;
  /** Canonical IANA zone; the compiler refuses anything else. */
  timezone: string;
  /** The scope document, already serialized. */
  document: string;
  proposedFromManifest?: string | null;
  /** The key whose grants this document was compiled from; absent for a hand-written scope. */
  derivedForKey?: string | null;
  createdBy?: string | null;
}

/**
 * A `json` column does not come back the same shape on every store.
 *
 * postgres and mysql hand back a PARSED value; sqlite hands back the text it
 * stored. `PublicScope.document` is declared `string` and every caller treats
 * it as one — `resolve.ts` calls `JSON.parse` on it, and the admin route
 * returns it under a `z.string()` response schema — so on the two production
 * stores that parse threw and that response failed validation, while the whole
 * suite stayed green on sqlite. Found by CI, which runs all three; the local
 * run skipped 334 store-gated tests.
 *
 * Normalising here rather than at each caller is the point of a repo layer:
 * the driver difference is this file's business and nobody else's.
 */
function jsonText(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

/** One scope row, with its document normalised to text whatever the store did. */
function scopeRow(row: PublicScope): PublicScope {
  return { ...row, document: jsonText(row.document) };
}

/**
 * One key row, with its JSON columns normalised to text.
 *
 * The same driver difference as the scope document. `origins` reached
 * `resolve.ts` as a parsed array on Postgres and MySQL, so its `JSON.parse`
 * threw and the key was treated as having no narrowing. A key limited to one
 * origin answered every origin on the instance's list.
 */
function keyRow(row: PublicKey): PublicKey {
  return {
    ...row,
    origins: jsonText(row.origins),
    access: row.access === null ? null : jsonText(row.access),
    // Absent on a row read before wave 0216 ran: no classroom.
    classrooms: row.classrooms === null || row.classrooms === undefined ? null : jsonText(row.classrooms),
  };
}

/**
 * One session row, with `grants` normalised to text. On Postgres and MySQL it
 * reached `parseGrant` parsed, failed, and the claimed session was ignored, so
 * every claim-gated resource answered 404 there.
 */
function sessionRow(row: PublicSession): PublicSession {
  return { ...row, grants: jsonText(row.grants) };
}

/** What owns a set of publishable keys: one scope, or every scope of a connection. */
export type PublicKeyOwner = { connectionId: string } | { scopeId: string };

/** A publishable key that would stop working if what it hangs off went. */
export interface LivePublicKeyRef {
  id: string;
  name: string;
  prefix: string;
  scopeId: string;
}

/**
 * A scope or connection delete refused: publishable keys under it are still
 * live. Revoking them is the operator's call, not a side effect of deleting
 * something else (0014).
 */
export class LivePublicKeysError extends Error {
  override name = 'LivePublicKeysError';
  constructor(readonly keys: readonly LivePublicKeyRef[]) {
    super(`${keys.length} live publishable key(s) still depend on this`);
  }
}

/**
 * The step before deleting a scope, or a connection whose scopes cascade: a
 * key is `restrict` on its scope (0014), so every key row under it has to go
 * first or the delete dies on the constraint.
 *
 * A LIVE key (neither revoked nor expired) is a working public surface
 * somebody shipped, so it refuses the whole delete with
 * {@link LivePublicKeysError} and nothing is removed. A revoked or expired key
 * breaks nothing, and nothing else in the product can remove its row, so it is
 * deleted here. Its sessions and challenges cascade with it. Run it inside the
 * delete's own transaction, so a refusal leaves every row where it was.
 */
export async function clearInertPublicKeys(
  trx: Kysely<MetaDB> | Transaction<MetaDB>,
  owner: PublicKeyOwner,
  at: number,
): Promise<void> {
  const keys = await trx
    .selectFrom('adminium_public_keys')
    .innerJoin('adminium_public_scopes', 'adminium_public_scopes.id', 'adminium_public_keys.scopeId')
    .select([
      'adminium_public_keys.id',
      'adminium_public_keys.name',
      'adminium_public_keys.prefix',
      'adminium_public_keys.scopeId',
      'adminium_public_keys.revokedAt',
      'adminium_public_keys.expiresAt',
    ])
    .where((eb) =>
      'scopeId' in owner
        ? eb('adminium_public_scopes.id', '=', owner.scopeId)
        : eb('adminium_public_scopes.connectionId', '=', owner.connectionId),
    )
    .orderBy('adminium_public_keys.createdAt')
    .orderBy('adminium_public_keys.id')
    .execute();
  const live = keys.filter((k) => k.revokedAt === null && (k.expiresAt === null || k.expiresAt > at));
  if (live.length > 0) {
    throw new LivePublicKeysError(live.map(({ id, name, prefix, scopeId }) => ({ id, name, prefix, scopeId })));
  }
  if (keys.length === 0) return;
  const ids = keys.map((k) => k.id);
  await trx.deleteFrom('adminium_public_keys').where('id', 'in', ids).execute();
  // Request counts carry no foreign key (wave 0038), so they go by hand.
  await trx.deleteFrom('adminium_public_request_stats').where('keyId', 'in', ids).execute();
  // So do the places people stopped in a film (wave 0217): a person's rows go with their key.
  await trx.deleteFrom('adminium_media_positions').where('keyId', 'in', ids).execute();
}

export function publicScopesRepo(meta: MetaDb) {
  const { db } = meta;
  /** Scopes by ids a sorted read found, in its order: a scope's document is sorted by no read (`inIdOrder`). */
  const scopesByIds = async (found: readonly { id: string }[]): Promise<Selectable<AdminiumPublicScopesTable>[]> => {
    const ids = found.map((row) => row.id);
    if (ids.length === 0) return [];
    return inIdOrder(ids, await db.selectFrom('adminium_public_scopes').selectAll().where('id', 'in', ids).execute());
  };
  return {
    async create(input: CreatePublicScopeInput, at: number = Date.now(), on: Executor = db): Promise<PublicScope> {
      const row: PublicScope = {
        id: newId('psc'),
        connectionId: input.connectionId,
        side: input.side,
        name: input.name,
        timezone: input.timezone,
        document: input.document,
        proposedFromManifest: input.proposedFromManifest ?? null,
        derivedForKey: input.derivedForKey ?? null,
        createdBy: input.createdBy ?? null,
        createdAt: at,
        updatedAt: at,
      };
      await on.insertInto('adminium_public_scopes').values(row).execute();
      return row;
    },

    async findById(id: string): Promise<PublicScope | null> {
      const row = await db
        .selectFrom('adminium_public_scopes')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();
      return row === undefined ? null : scopeRow(row);
    },

    /** Every scope, or those of any of `connectionIds` (a workspace's databases; empty matches nothing). */
    async list(filter: { connectionIds?: readonly string[] | undefined } = {}): Promise<PublicScope[]> {
      let query = db.selectFrom('adminium_public_scopes').select('id');
      if (filter.connectionIds !== undefined) {
        if (filter.connectionIds.length === 0) return [];
        query = query.where('connectionId', 'in', [...filter.connectionIds]);
      }
      return (await scopesByIds(await query.orderBy('createdAt', 'desc').execute())).map(scopeRow);
    },

    async listByConnection(connectionId: string): Promise<PublicScope[]> {
      return (
        await scopesByIds(
          await db.selectFrom('adminium_public_scopes').select('id').where('connectionId', '=', connectionId).orderBy('createdAt', 'desc').execute(),
        )
      ).map(scopeRow);
    },

    async update(
      id: string,
      patch: { name?: string; timezone?: string; document?: string },
      at: number = Date.now(),
      on: Executor = db,
    ): Promise<boolean> {
      const res = await on
        .updateTable('adminium_public_scopes')
        .set({ ...patch, updatedAt: at })
        .where('id', '=', id)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /**
     * Deleting a scope is refused while a LIVE key points at it, with
     * {@link LivePublicKeysError}: revoking the key first is the intended
     * order, because it makes the operator see what they are about to break.
     * Revoked and expired keys go with the scope — otherwise a scope that
     * ever had a key could never be deleted, since nothing removes a key row.
     */
    async remove(id: string, at: number = Date.now()): Promise<boolean> {
      return db.transaction().execute(async (trx) => {
        await clearInertPublicKeys(trx, { scopeId: id }, at);
        const res = await trx.deleteFrom('adminium_public_scopes').where('id', '=', id).executeTakeFirst();
        return Number(res.numDeletedRows) === 1;
      });
    },
  };
}

export interface CreatePublicKeyInput {
  /**
   * A `pbk_` id minted by the caller. A derived scope names its key, and the key
   * names its scope, so the key's id has to exist before either row is written.
   * Absent, the repo mints one.
   */
  id?: string;
  name: string;
  /** Display/lookup fragment, e.g. `adm_pub_4f2a91cd`. */
  prefix: string;
  tokenHash: string;
  /** AES-GCM envelope of the full token — the re-readable copy. */
  tokenEncrypted: string;
  scopeId: string;
  side: string;
  /** Hosted app surface this key is bound to, or absent/null. */
  appKey?: string | null;
  /** JSON array narrowing the instance origin list; `[]` = no narrowing. */
  origins?: string[];
  /** `{ endpointId: Method[] }`; absent for a key bound to a hand-written scope. */
  access?: Record<string, readonly string[]> | null;
  /** `browser` (default) | `server`. */
  kind?: string;
  /** The app key that creates it at install; absent for an operator's key. */
  managedBy?: string | null;
  /** The install that creates it (wave 0076), with `managedBy`. */
  installId?: string | null;
  /** `customer` (default), or the name of an app's second browser key. */
  purpose?: string;
  /** A key only a signed-in staff member holding this role may use. */
  requiresStaff?: KeyStaffBinding | null;
  /** A bool in the app's settings row that switches the key off. */
  enabledBy?: KeyEnabledBy | null;
  /** The key's budget a minute at its app's peak; absent for Adminium's own. */
  peak?: KeyPeak | null;
  createdBy?: string | null;
  expiresAt?: number | null;
}

/** A key's budget a minute at its app's peak (`publicKeys.<key>.peak`). */
export interface KeyPeak {
  reads: number;
  writes: number;
}

export function publicKeysRepo(meta: MetaDb) {
  const { db } = meta;
  return {
    async create(input: CreatePublicKeyInput, at: number = Date.now(), on: Executor = db): Promise<PublicKey> {
      const row: PublicKey = {
        id: input.id ?? newId('pbk'),
        name: input.name,
        prefix: input.prefix,
        tokenHash: input.tokenHash,
        tokenEncrypted: input.tokenEncrypted,
        scopeId: input.scopeId,
        side: input.side,
        appKey: input.appKey ?? null,
        origins: JSON.stringify(input.origins ?? []),
        access: input.access === undefined || input.access === null ? null : JSON.stringify(input.access),
        kind: input.kind ?? 'browser',
        expiresAt: input.expiresAt ?? null,
        revokedAt: null,
        lastUsedAt: null,
        createdBy: input.createdBy ?? null,
        createdAt: at,
        updatedAt: at,
        managedBy: input.managedBy ?? null,
        installId: input.installId ?? null,
        purpose: input.purpose ?? CUSTOMER_KEY_PURPOSE,
        requiresStaff: input.requiresStaff === undefined || input.requiresStaff === null ? null : JSON.stringify(input.requiresStaff),
        enabledBy: input.enabledBy === undefined || input.enabledBy === null ? null : JSON.stringify(input.enabledBy),
        peakReads: input.peak?.reads ?? null,
        peakWrites: input.peak?.writes ?? null,
        classrooms: null,
      };
      // The peak's columns only when there is one: a key made against a store not yet migrated past 0048 writes none.
      // The install's id only when there is one: a store not yet past 0076 has no such column.
      // No classroom at birth: the column is not written, so a store not yet past 0216 takes the key too.
      const { peakReads, peakWrites, installId, classrooms: _classrooms, ...rest } = row;
      await on.insertInto('adminium_public_keys').values({ ...rest, ...(input.peak == null ? {} : { peakReads, peakWrites }), ...(installId === null ? {} : { installId }) }).execute();
      return row;
    },

    /**
     * The AUTH lookup, by prefix.
     *
     * Returns every candidate rather than filtering on the hash in SQL, because
     * the caller compares hashes in CONSTANT TIME. A `where tokenHash = ?`
     * makes the database do a byte comparison whose timing an attacker can
     * measure; the prefix is a public display fragment and leaks nothing.
     *
     * Revocation and expiry are NOT filtered here either — the caller decides,
     * so it can answer every failure identically on the wire instead of
     * letting "no row" and "revoked row" take different code paths.
     */
    async findByPrefix(prefix: string): Promise<PublicKey[]> {
      const rows = await db
        .selectFrom('adminium_public_keys')
        .selectAll()
        .where('prefix', '=', prefix)
        .execute();
      return rows.map(keyRow);
    },

    async findById(id: string): Promise<PublicKey | null> {
      const row = await db
        .selectFrom('adminium_public_keys')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();
      return row === undefined ? null : keyRow(row);
    },

    async listByScope(scopeId: string): Promise<PublicKey[]> {
      const rows = await db
        .selectFrom('adminium_public_keys')
        .selectAll()
        .where('scopeId', '=', scopeId)
        .orderBy('createdAt', 'desc')
        .execute();
      return rows.map(keyRow);
    },

    /**
     * Keys under one scope, or under every scope of one connection, that no
     * longer work — revoked, or past `expiresAt`. They are what a scope or
     * connection delete clears on its way out (see `clearInertPublicKeys`).
     */
    async listInert(owner: PublicKeyOwner, at: number = Date.now()): Promise<PublicKey[]> {
      const rows = await db
        .selectFrom('adminium_public_keys')
        .innerJoin('adminium_public_scopes', 'adminium_public_scopes.id', 'adminium_public_keys.scopeId')
        .selectAll('adminium_public_keys')
        .where((eb) =>
          'scopeId' in owner
            ? eb('adminium_public_scopes.id', '=', owner.scopeId)
            : eb('adminium_public_scopes.connectionId', '=', owner.connectionId),
        )
        .where((eb) =>
          eb.or([
            eb('adminium_public_keys.revokedAt', 'is not', null),
            eb('adminium_public_keys.expiresAt', '<=', at),
          ]),
        )
        .orderBy('adminium_public_keys.createdAt')
        .execute();
      return rows.map(keyRow);
    },

    /**
     * The `surface-config.json` lookup: the newest key for this app's side that
     * is neither revoked nor expired. Rotation keeps the row (and so the
     * binding); revoking the newest key falls back to the next live one, so an
     * operator can stage a replacement before killing the old key.
     */
    /**
     * The newest live key for an app whose SCOPE points at one connection.
     *
     * What `newestLiveByApp` answers once per app, this answers once per
     * database — the customer half of app instances. A customer surface has
     * never named its connection directly and does not start now: its key names
     * a scope and the scope names the connection, so selecting the right key IS
     * selecting the right database, and nothing new has to be kept in sync with
     * anything.
     *
     * A join, not two queries: the pair "newest, and belonging to this
     * connection" has to be decided together, or a scope moved between
     * connections could hand back a key that was newest but no longer relevant.
     */
    async newestLiveByAppAndConnection(
      appKey: string,
      side: string,
      connectionId: string,
      at: number = Date.now(),
      /** Which of the app's keys: the public side's unless another is named. */
      purpose: string = CUSTOMER_KEY_PURPOSE,
    ): Promise<PublicKey | null> {
      const row = await db
        .selectFrom('adminium_public_keys')
        .innerJoin(
          'adminium_public_scopes',
          'adminium_public_scopes.id',
          'adminium_public_keys.scopeId',
        )
        .selectAll('adminium_public_keys')
        .where('adminium_public_keys.appKey', '=', appKey)
        .where('adminium_public_keys.side', '=', side)
        // A hosted surface is a browser: a server key is never served to one.
        .where('adminium_public_keys.kind', '=', 'browser')
        .where('adminium_public_scopes.connectionId', '=', connectionId)
        .where('adminium_public_keys.purpose', '=', purpose)
        .where('adminium_public_keys.revokedAt', 'is', null)
        .where((eb) =>
          eb.or([
            eb('adminium_public_keys.expiresAt', 'is', null),
            eb('adminium_public_keys.expiresAt', '>', at),
          ]),
        )
        .orderBy('adminium_public_keys.createdAt', 'desc')
        .executeTakeFirst();
      return row === undefined ? null : keyRow(row);
    },

    async newestLiveByApp(
      appKey: string,
      side: string,
      at: number = Date.now(),
      /**
       * Which of the app's keys: the public side's unless another is named.
       * Without it, a second key made after the first (a kiosk's) would be
       * the newest, and published to every visitor.
       */
      purpose: string = CUSTOMER_KEY_PURPOSE,
    ): Promise<PublicKey | null> {
      const row = await db
        .selectFrom('adminium_public_keys')
        .selectAll()
        .where('appKey', '=', appKey)
        .where('side', '=', side)
        .where('kind', '=', 'browser')
        .where('purpose', '=', purpose)
        .where('revokedAt', 'is', null)
        .where((eb) => eb.or([eb('expiresAt', 'is', null), eb('expiresAt', '>', at)]))
        .orderBy('createdAt', 'desc')
        .executeTakeFirst();
      return row === undefined ? null : keyRow(row);
    },

    /** The purposes an app has a live browser key for (`customer`, `kiosk`). */
    async purposesByApp(appKey: string, at: number = Date.now()): Promise<string[]> {
      const rows = await db
        .selectFrom('adminium_public_keys')
        .select('purpose')
        .distinct()
        .where('appKey', '=', appKey)
        .where('kind', '=', 'browser')
        .where('revokedAt', 'is', null)
        .where((eb) => eb.or([eb('expiresAt', 'is', null), eb('expiresAt', '>', at)]))
        .execute();
      return rows.map((row) => row.purpose).sort();
    },

    /** Every key an app made, live or not, newest first: what an update compares its manifest with. */
    async listManagedBy(appKey: string, installId?: string): Promise<PublicKey[]> {
      // One install's keys only (wave 0076): an update or uninstall of Kiln's never touches Fernhill's.
      let query = db.selectFrom('adminium_public_keys').selectAll().where('managedBy', '=', appKey);
      if (installId !== undefined) query = query.where('installId', '=', installId);
      const rows = await query.orderBy('createdAt', 'desc').execute();
      return rows.map(keyRow);
    },

    /** Rewrite a staff-bound key's binding and switch, as the app's new version declares them. */
    async setBinding(id: string, input: { requiresStaff: KeyStaffBinding | null; enabledBy: KeyEnabledBy | null }): Promise<void> {
      await db
        .updateTable('adminium_public_keys')
        .set({
          requiresStaff: input.requiresStaff === null ? null : JSON.stringify(input.requiresStaff),
          enabledBy: input.enabledBy === null ? null : JSON.stringify(input.enabledBy),
        })
        .where('id', '=', id)
        .execute();
    },

    /** An app's key's budget at its peak, as its manifest says it now (an update may change it). */
    async setPeak(id: string, peak: KeyPeak | null): Promise<void> {
      await db
        .updateTable('adminium_public_keys')
        .set({ peakReads: peak?.reads ?? null, peakWrites: peak?.writes ?? null })
        .where('id', '=', id)
        .execute();
    },

    /** A browser key's classrooms (wave 0216): the addresses a class sits behind, or null for none. */
    async setClassrooms(id: string, classrooms: readonly { address: string; seats: number; label: string | null }[] | null, at: number = Date.now()): Promise<void> {
      await db
        .updateTable('adminium_public_keys')
        .set({ classrooms: classrooms === null || classrooms.length === 0 ? null : JSON.stringify(classrooms), updatedAt: at })
        .where('id', '=', id)
        .execute();
    },

    /** Every live browser key that names a classroom: what the limiter counts by before a key is read. */
    async listWithClassrooms(at: number = Date.now()): Promise<PublicKey[]> {
      const rows = await db
        .selectFrom('adminium_public_keys')
        .selectAll()
        .where('classrooms', 'is not', null)
        .where('revokedAt', 'is', null)
        .where((eb) => eb.or([eb('expiresAt', 'is', null), eb('expiresAt', '>', at)]))
        .execute();
      return rows.map(keyRow);
    },

    async list(): Promise<PublicKey[]> {
      const rows = await db.selectFrom('adminium_public_keys').selectAll().orderBy('createdAt', 'desc').execute();
      return rows.map(keyRow);
    },

    /**
     * Every LIVE key of one connection whose scope was derived from endpoint
     * grants, with that scope's id and document — the set an
     * endpoint save regenerates. A revoked or expired key keeps its document
     * frozen and is not returned.
     *
     * Which endpoints a key grants is decided by the caller parsing `access`,
     * never by a JSON operator in SQL: the three stores disagree about JSON.
     */
    async listLiveDerived(
      connectionId: string,
      at: number = Date.now(),
    ): Promise<(PublicKey & { scopeDocument: string })[]> {
      // The keys sorted alone, their scopes' documents fetched after (`inIdOrder`).
      const ids = (
        await db
          .selectFrom('adminium_public_keys')
          .innerJoin('adminium_public_scopes', 'adminium_public_scopes.id', 'adminium_public_keys.scopeId')
          .select('adminium_public_keys.id as id')
          .where('adminium_public_scopes.connectionId', '=', connectionId)
          .where('adminium_public_scopes.derivedForKey', 'is not', null)
          .where('adminium_public_keys.revokedAt', 'is', null)
          .where((eb) =>
            eb.or([eb('adminium_public_keys.expiresAt', 'is', null), eb('adminium_public_keys.expiresAt', '>', at)]),
          )
          .orderBy('adminium_public_keys.createdAt')
          .orderBy('adminium_public_keys.id')
          .execute()
      ).map((row) => row.id);
      if (ids.length === 0) return [];
      const rows = inIdOrder(
        ids,
        await db
          .selectFrom('adminium_public_keys')
          .innerJoin('adminium_public_scopes', 'adminium_public_scopes.id', 'adminium_public_keys.scopeId')
          .selectAll('adminium_public_keys')
          .select('adminium_public_scopes.document as scopeDocument')
          .where('adminium_public_keys.id', 'in', ids)
          .execute(),
      );
      return rows.map((row) => ({ ...keyRow(row), scopeDocument: jsonText(row.scopeDocument) }));
    },

    /** Rotation: a new secret against the same row, keeping scope and origins. */
    async rotate(
      id: string,
      next: { prefix: string; tokenHash: string; tokenEncrypted: string },
      at: number = Date.now(),
    ): Promise<boolean> {
      const res = await db
        .updateTable('adminium_public_keys')
        .set({ ...next, updatedAt: at })
        .where('id', '=', id)
        .where('revokedAt', 'is', null)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /**
     * A live key's grants, rewritten: what an app's own key holds once its
     * new version is allowed (the caller re-derives the key's scope in the
     * same transaction).
     */
    async setAccess(id: string, access: Record<string, readonly string[]>, at: number = Date.now(), on: Executor = db): Promise<boolean> {
      const res = await on
        .updateTable('adminium_public_keys')
        .set({ access: JSON.stringify(access), updatedAt: at })
        .where('id', '=', id)
        .where('revokedAt', 'is', null)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /**
     * End a key at `at` without revoking it: what Adminium does to a key it
     * made and takes back on its own (a phone app's key, when a version of the
     * app drops the phone side). A revoke is a person's no, and is never
     * undone by a later version; a key ended this way may be made again.
     */
    async expire(id: string, at: number = Date.now()): Promise<boolean> {
      const res = await db
        .updateTable('adminium_public_keys')
        .set({ expiresAt: at, updatedAt: at })
        .where('id', '=', id)
        .where('revokedAt', 'is', null)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    async revoke(id: string, at: number = Date.now()): Promise<boolean> {
      const res = await db
        .updateTable('adminium_public_keys')
        .set({ revokedAt: at, updatedAt: at })
        .where('id', '=', id)
        .where('revokedAt', 'is', null)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /**
     * Throttled by the caller (`public-api/runtime.ts`). Monotonic here: each
     * replica throttles on its own clock, so a write carrying an older time
     * than the stored one is dropped rather than moving the column backwards.
     */
    async touchLastUsed(id: string, at: number = Date.now()): Promise<void> {
      await db
        .updateTable('adminium_public_keys')
        .set({ lastUsedAt: at })
        .where('id', '=', id)
        .where((eb) => eb.or([eb('lastUsedAt', 'is', null), eb('lastUsedAt', '<', at)]))
        .execute();
    },
  };
}

export interface CreatePublicSessionInput {
  keyId: string;
  tokenHash: string;
  /** The RESOLVED claim — see the table comment on why it is not re-derived. */
  grants: string;
  expiresAt: number;
  /** `lookup` (default) | `verified`. */
  level?: string;
  /** `claim` (default) | `account` | `link` (opened by an emailed sign-in link). */
  kind?: string;
  /** What the session is about — for a claim, the claimed row. */
  subject?: string | null;
  /** The customer surface it is opened on; absent or null is surface one. */
  surface?: string | null | undefined;
  /** The remembered device that minted it (LA13). */
  deviceId?: string | null | undefined;
}

export function publicSessionsRepo(meta: MetaDb) {
  const { db } = meta;
  return {
    async create(input: CreatePublicSessionInput, at: number = Date.now()): Promise<PublicSession> {
      const row: PublicSession = {
        id: newId('pss'),
        keyId: input.keyId,
        tokenHash: input.tokenHash,
        grants: input.grants,
        expiresAt: input.expiresAt,
        createdAt: at,
        lastSeenAt: null,
        level: input.level ?? 'lookup',
        kind: input.kind ?? 'claim',
        subject: input.subject ?? null,
        endedAt: null,
        endedReason: null,
        surface: input.surface ?? null,
        deviceId: input.deviceId ?? null,
      };
      await db.insertInto('adminium_public_sessions').values(row).execute();
      return row;
    },

    async findById(id: string, at: number = Date.now()): Promise<PublicSession | null> {
      const row = await db
        .selectFrom('adminium_public_sessions')
        .selectAll()
        .where('id', '=', id)
        .where('expiresAt', '>', at)
        .where('endedAt', 'is', null)
        .executeTakeFirst();
      return row === undefined ? null : sessionRow(row);
    },

    /**
     * Raise a live session to `level`, and give it a fresh expiry. Only a
     * session that has not lapsed moves: a code confirmed a moment too late
     * does not bring one back. `grants`, when given, replaces what the
     * session carries (the address the code proved, kept to be asked again).
     */
    async raise(id: string, level: string, expiresAt: number, at: number = Date.now(), grants?: string): Promise<boolean> {
      const res = await db
        .updateTable('adminium_public_sessions')
        .set({ level, expiresAt, ...(grants === undefined ? {} : { grants }) })
        .where('id', '=', id)
        .where('expiresAt', '>', at)
        .where('endedAt', 'is', null)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /** Remove every session about one subject (an address the desk changed). */
    async removeBySubject(subject: string): Promise<number> {
      // Their remembered devices too (LA13): a device would mint a session again.
      await db.deleteFrom('adminium_public_devices').where('subject', '=', subject).execute();
      const res = await db.deleteFrom('adminium_public_sessions').where('subject', '=', subject).executeTakeFirst();
      return Number(res.numDeletedRows);
    },

    /**
     * End every live session about one subject, keeping each row until its
     * own expiry so a device that presents it can be told why
     * (`elsewhere`: signed out everywhere; `forgotten`: details deleted).
     * A session already ended keeps its first reason.
     */
    async endBySubject(subject: string, reason: 'elsewhere' | 'forgotten', at: number = Date.now()): Promise<number> {
      // Their remembered devices end with them (LA13), told the same reason when they next renew.
      await db.updateTable('adminium_public_devices').set({ endedAt: at, endedReason: reason }).where('subject', '=', subject).where('endedAt', 'is', null).execute();
      const res = await db
        .updateTable('adminium_public_sessions')
        .set({ endedAt: at, endedReason: reason })
        .where('subject', '=', subject)
        .where('endedAt', 'is', null)
        .where('expiresAt', '>', at)
        .executeTakeFirst();
      return Number(res.numUpdatedRows);
    },

    /**
     * End every live session a remembered device minted (LA13): the device
     * was ended in its person's list, or found copied. Kept, as
     * {@link endBySubject} keeps them, so the device is told why.
     */
    async endByDevice(deviceId: string, reason: 'elsewhere' | 'forgotten' | 'ended' | 'reused', at: number = Date.now()): Promise<number> {
      const res = await db
        .updateTable('adminium_public_sessions')
        .set({ endedAt: at, endedReason: reason })
        .where('deviceId', '=', deviceId)
        .where('endedAt', 'is', null)
        .where('expiresAt', '>', at)
        .executeTakeFirst();
      return Number(res.numUpdatedRows);
    },

    /**
     * An ended session's device told why, once: the row goes as it is told,
     * so the same token is unknown from then on. Whether this call took it —
     * of two requests at once, only one is told.
     */
    async takeEnded(id: string): Promise<boolean> {
      const res = await db.deleteFrom('adminium_public_sessions').where('id', '=', id).where('endedAt', 'is not', null).executeTakeFirst();
      return Number(res.numDeletedRows) === 1;
    },

    /**
     * Point a live session at another row: a page's own-link session carried
     * from the hold it replaced to the hold that replaced it, with a fresh
     * expiry. Whether it moved (an ended or lapsed session does not).
     */
    async rebind(id: string, input: { grants: string; subject: string | null; expiresAt: number }, at: number = Date.now()): Promise<boolean> {
      const res = await db
        .updateTable('adminium_public_sessions')
        .set({ grants: input.grants, subject: input.subject, expiresAt: input.expiresAt })
        .where('id', '=', id)
        .where('expiresAt', '>', at)
        .where('endedAt', 'is', null)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /**
     * {@link rebind}, only while the session is still about the row `from`
     * names (its subject): a write that moved a page's session and then failed
     * moves it back only if no other write has moved it on since.
     */
    async rebindFrom(id: string, from: string, input: { grants: string; subject: string | null; expiresAt: number }, at: number = Date.now()): Promise<boolean> {
      const res = await db
        .updateTable('adminium_public_sessions')
        .set({ grants: input.grants, subject: input.subject, expiresAt: input.expiresAt })
        .where('id', '=', id)
        .where('subject', '=', from)
        .where('expiresAt', '>', at)
        .where('endedAt', 'is', null)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /**
     * A session token's row as stored — live, lapsed or ended alike: the
     * gate tells an ended session (whose device is told why) from a lapsed
     * or unknown one (which is told nothing).
     */
    async findByTokenHash(tokenHash: string): Promise<PublicSession | null> {
      const row = await db.selectFrom('adminium_public_sessions').selectAll().where('tokenHash', '=', tokenHash).executeTakeFirst();
      return row === undefined ? null : sessionRow(row);
    },

    /**
     * Resolve a session token.
     *
     * Unlike `publicKeysRepo.findByPrefix`, matching on the hash in SQL is fine
     * here: a session token has no public display fragment to look up by, so
     * there is nothing to narrow on first. Expiry IS filtered, because an
     * expired session and an unknown one are the same thing to the caller and
     * there is no reason to carry the difference back up.
     */
    async findValid(tokenHash: string, at: number = Date.now()): Promise<PublicSession | null> {
      const row = await db
        .selectFrom('adminium_public_sessions')
        .selectAll()
        .where('tokenHash', '=', tokenHash)
        .where('expiresAt', '>', at)
        .where('endedAt', 'is', null)
        .executeTakeFirst();
      return row === undefined ? null : sessionRow(row);
    },

    async touch(id: string, at: number = Date.now()): Promise<void> {
      await db.updateTable('adminium_public_sessions').set({ lastSeenAt: at }).where('id', '=', id).execute();
    },

    /**
     * Seen now, and alive until `expiresAt`: a session that lasts while it
     * is used (a sign-in link's, idle for half an hour). Only a session that
     * has not already lapsed is moved — a late request never brings one back.
     */
    async slide(id: string, expiresAt: number, at: number = Date.now()): Promise<boolean> {
      const res = await db
        .updateTable('adminium_public_sessions')
        .set({ lastSeenAt: at, expiresAt })
        .where('id', '=', id)
        .where('expiresAt', '>', at)
        .where('endedAt', 'is', null)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    async remove(tokenHash: string): Promise<boolean> {
      const res = await db
        .deleteFrom('adminium_public_sessions')
        .where('tokenHash', '=', tokenHash)
        .executeTakeFirst();
      return Number(res.numDeletedRows) > 0;
    },

    /** Housekeeping: drop everything that has lapsed. */
    async purgeExpired(at: number = Date.now()): Promise<number> {
      const res = await db
        .deleteFrom('adminium_public_sessions')
        .where('expiresAt', '<=', at)
        .executeTakeFirst();
      return Number(res.numDeletedRows);
    },
  };
}

export type PublicSessionsRepo = ReturnType<typeof publicSessionsRepo>;

export type PublicDevice = Selectable<AdminiumPublicDevicesTable>;

/** Why a remembered device ended before it lapsed. */
export type DeviceEnded = 'elsewhere' | 'forgotten' | 'ended' | 'reused';

export interface CreatePublicDeviceInput {
  keyId: string;
  tokenHash: string;
  grants: string;
  subject: string;
  surface?: string | null | undefined;
  label?: string | null | undefined;
  idleMs: number;
  capAt: number;
}

/** What presenting a device token found (LA13). */
export type DeviceFound =
  | { found: 'live'; device: PublicDevice }
  /** The token it replaced, within the grace: another tab renewed a moment ago. */
  | { found: 'raced'; device: PublicDevice }
  /** The token it replaced, after the grace: a copy. The device is ended now. */
  | { found: 'reused'; device: PublicDevice }
  /** Ended (told why) or lapsed. */
  | { found: 'ended'; device: PublicDevice }
  | { found: 'none' };

/**
 * Remembered devices (wave 0225, plan 92 LA13): "keep me signed in on this
 * device". A device token mints short sessions and is replaced on every use.
 */
export function publicDevicesRepo(meta: MetaDb) {
  const { db } = meta;
  const row = (r: PublicDevice): PublicDevice => ({ ...r, grants: jsonText(r.grants), idleMs: Number(r.idleMs), capAt: Number(r.capAt), expiresAt: Number(r.expiresAt), createdAt: Number(r.createdAt), lastUsedAt: Number(r.lastUsedAt), rotatedAt: r.rotatedAt === null ? null : Number(r.rotatedAt), endedAt: r.endedAt === null ? null : Number(r.endedAt) });
  return {
    async create(input: CreatePublicDeviceInput, at: number = Date.now()): Promise<PublicDevice> {
      const made: PublicDevice = {
        id: newId('pdv'),
        keyId: input.keyId,
        tokenHash: input.tokenHash,
        previousHash: null,
        rotatedAt: null,
        grants: input.grants,
        subject: input.subject,
        surface: input.surface ?? null,
        label: input.label ?? null,
        idleMs: input.idleMs,
        capAt: input.capAt,
        expiresAt: Math.min(at + input.idleMs, input.capAt),
        createdAt: at,
        lastUsedAt: at,
        endedAt: null,
        endedReason: null,
      };
      await db.insertInto('adminium_public_devices').values(made).execute();
      return made;
    },

    async findById(id: string): Promise<PublicDevice | null> {
      const found = await db.selectFrom('adminium_public_devices').selectAll().where('id', '=', id).executeTakeFirst();
      return found === undefined ? null : row(found);
    },

    /**
     * What a presented token is: the device's token now, the one it replaced
     * (within `graceMs` of the replacing a race of two tabs, after it a copy,
     * and the device ends at once, `reused`), or nothing live.
     */
    async present(tokenHash: string, graceMs: number, at: number = Date.now()): Promise<DeviceFound> {
      const now = await db.selectFrom('adminium_public_devices').selectAll().where('tokenHash', '=', tokenHash).executeTakeFirst();
      if (now !== undefined) {
        const device = row(now);
        return device.endedAt === null && device.expiresAt > at ? { found: 'live', device } : { found: 'ended', device };
      }
      const before = await db.selectFrom('adminium_public_devices').selectAll().where('previousHash', '=', tokenHash).executeTakeFirst();
      if (before === undefined) return { found: 'none' };
      const device = row(before);
      if (device.endedAt !== null || device.expiresAt <= at) return { found: 'ended', device };
      if (device.rotatedAt !== null && at - device.rotatedAt <= graceMs) return { found: 'raced', device };
      await this.end(device.id, 'reused', at);
      return { found: 'reused', device: { ...device, endedAt: at, endedReason: 'reused' } };
    },

    /**
     * Replace a live device's token with `tokenHash`, and slide it: alive
     * `idleMs` from now (the limit read now: a school that lowered it is
     * obeyed from this use on), never past its cap. Only while `from` is
     * still its token: of two renewals at once, one wins. Whether it moved.
     */
    async rotate(id: string, from: string, tokenHash: string, idleMs: number, at: number = Date.now()): Promise<PublicDevice | null> {
      const current = await this.findById(id);
      if (current === null || current.endedAt !== null || current.expiresAt <= at || current.tokenHash !== from) return null;
      const capAt = current.capAt;
      const expiresAt = Math.min(at + idleMs, capAt);
      const res = await db
        .updateTable('adminium_public_devices')
        .set({ tokenHash, previousHash: from, rotatedAt: at, lastUsedAt: at, idleMs, expiresAt })
        .where('id', '=', id)
        .where('tokenHash', '=', from)
        .where('endedAt', 'is', null)
        .where('expiresAt', '>', at)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1 ? { ...current, tokenHash, previousHash: from, rotatedAt: at, lastUsedAt: at, idleMs, expiresAt } : null;
    },

    /** Bring a device's cap in (a school shortened its limit): never out. */
    async lowerCap(id: string, capAt: number): Promise<void> {
      await db.updateTable('adminium_public_devices').set({ capAt }).where('id', '=', id).where('capAt', '>', capAt).execute();
      await db.updateTable('adminium_public_devices').set({ expiresAt: capAt }).where('id', '=', id).where('expiresAt', '>', capAt).execute();
    },

    /** Used now: alive `idleMs` from now, never past its cap. Whether it was live. */
    async slide(id: string, idleMs: number, at: number = Date.now()): Promise<boolean> {
      const current = await this.findById(id);
      if (current === null || current.endedAt !== null || current.expiresAt <= at) return false;
      const res = await db
        .updateTable('adminium_public_devices')
        .set({ lastUsedAt: at, idleMs, expiresAt: Math.min(at + idleMs, current.capAt) })
        .where('id', '=', id)
        .where('endedAt', 'is', null)
        .where('expiresAt', '>', at)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /** End one device, keeping its row until it lapses so it can be told why. Whether it was live. */
    async end(id: string, reason: DeviceEnded, at: number = Date.now()): Promise<boolean> {
      const res = await db
        .updateTable('adminium_public_devices')
        .set({ endedAt: at, endedReason: reason })
        .where('id', '=', id)
        .where('endedAt', 'is', null)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /** End every live device of one person (sign out everywhere, delete my details). The ids ended. */
    async endBySubject(subject: string, reason: DeviceEnded, at: number = Date.now()): Promise<string[]> {
      const live = await db.selectFrom('adminium_public_devices').select('id').where('subject', '=', subject).where('endedAt', 'is', null).execute();
      if (live.length === 0) return [];
      await db
        .updateTable('adminium_public_devices')
        .set({ endedAt: at, endedReason: reason })
        .where('subject', '=', subject)
        .where('endedAt', 'is', null)
        .execute();
      return live.map((one) => one.id);
    },

    /** Remove every device of one person: their address changed, so nothing of theirs opens again. */
    async removeBySubject(subject: string): Promise<number> {
      const res = await db.deleteFrom('adminium_public_devices').where('subject', '=', subject).executeTakeFirst();
      return Number(res.numDeletedRows);
    },

    /** One person's live devices on one key, newest use first: their device list. */
    async listLive(keyId: string, subject: string, at: number = Date.now()): Promise<PublicDevice[]> {
      const rows = await db
        .selectFrom('adminium_public_devices')
        .selectAll()
        .where('keyId', '=', keyId)
        .where('subject', '=', subject)
        .where('endedAt', 'is', null)
        .where('expiresAt', '>', at)
        .orderBy('lastUsedAt', 'desc')
        .orderBy('id', 'desc')
        .limit(50)
        .execute();
      return rows.map(row);
    },

    /** Housekeeping: drop every device past its expiry, ended or not. */
    async purgeExpired(at: number = Date.now()): Promise<number> {
      const res = await db.deleteFrom('adminium_public_devices').where('expiresAt', '<=', at).executeTakeFirst();
      return Number(res.numDeletedRows);
    },
  };
}

export type PublicDevicesRepo = ReturnType<typeof publicDevicesRepo>;
export type PublicScopesRepo = ReturnType<typeof publicScopesRepo>;
export type PublicKeysRepo = ReturnType<typeof publicKeysRepo>;

// SPDX-License-Identifier: MIT
/**
 * connectionsRepo — adminium_connections.
 *
 * One row per configured source database. DSNs are stored encrypted; this
 * package stays crypto-agnostic — the caller (apps/server) provides
 * {@link DsnCrypto} closures built from its secret handling. Repos never
 * see key material.
 */

import type { Selectable } from 'kysely';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import { keptAnswer, keptRead } from '../kept-reads.js';
import {
  connectionEngineSchema,
  connectionSettingsSchema,
  connectionSourceKindSchema,
  connectionSslSchema,
  connectionStatusSchema,
  type ConnectionSettings,
} from '../schema/json-payloads.js';
import type { AdminiumConnectionsTable } from '../schema/tables.js';
import { clearInertPublicKeys } from './public-api.js';
import { MetaValidationError, packJson, readBool, readJson, readJsonOrNull, rowsInOrder, writeBool } from './util.js';

/** Caller-provided AES closures — meta never touches key material. */
export interface DsnCrypto {
  encrypt(plaintext: string): string;
  decrypt(token: string): string;
}

export interface ConnectionSsl {
  mode: 'require' | 'verify-full' | 'disable';
  caFileId?: string | null | undefined;
}

/** Decoded connection row. DSNs stay encrypted — use `getDsns()` to decrypt. */
export interface Connection {
  id: string;
  name: string;
  engine: string;
  sourceKind: string;
  introspectDsnEncrypted: string | null;
  dataDsnEncrypted: string | null;
  schemaFileId: string | null;
  readOnly: boolean;
  ssl: ConnectionSsl | null;
  settings: ConnectionSettings;
  status: string;
  lastTestedAt: number | null;
  lastLatencyMs: number | null;
  lastError: string | null;
  /** Remediation copy for {@link lastError}, from the adapter. */
  lastErrorHint: string | null;
  /** Tenant configuration. Null = not configured. */
  timezone: string | null;
  /**
   * Who chose {@link timezone} (0018). `null` is "no claim" — an unattributed
   * pre-0018 row, or no zone to attribute — and is NOT the same as `'host'`.
   */
  timezoneSource: TimezoneSource | null;
  currency: string | null;
  /**
   * When an operator paused this source (0019); `null` while it is serving.
   *
   * Separate from {@link status} on purpose: status is what a probe last
   * observed and every test overwrites it, while a pause is a decision that has
   * to outlive one. Read it through {@link Connection.disabled} rather than
   * comparing to null at each call site.
   */
  /**
   * What the last probe said about DDL on this role (wave 0023). `null` =
   * never probed. A UI hint, never a guard — the authority is the per-target
   * privilege preflight at plan time.
   */
  canDdl: boolean | null;
  /** ER-diagram node positions, per connection. */
  diagramLayout: unknown;
  disabledAt: number | null;
  /** Convenience mirror of `disabledAt !== null` — the question callers ask. */
  disabled: boolean;
  /** The key a project's config names this database by (0033); null outside a project. */
  projectKey: string | null;
  createdBy: string | null;
  createdAt: number;
  updatedAt: number;
}

/**
 * Where a stored `timezone` came from (0018).
 *
 * `'host'` is the zone of the machine running Adminium, seeded by {@link
 * connectionsRepo}'s `create` so a hosted surface has something to render. It
 * is a plausible value and an unverified one, which is the whole reason it is
 * labelled rather than left to pass as `'operator'`.
 */
export type TimezoneSource = 'host' | 'operator';

/**
 * Narrow a stored source, treating anything unrecognised as "no claim".
 *
 * The column is free text at the storage layer, and a value this code does not
 * know — a hand-edited row, or a source added by a newer version and rolled
 * back — must degrade to silence. Rendering an unknown provenance as `'host'`
 * would accuse an operator's own choice of being a guess.
 */
function readTimezoneSource(value: string | null): TimezoneSource | null {
  return value === 'host' || value === 'operator' ? value : null;
}

/** Decrypted per-role DSNs (privilege model). */
export interface ConnectionDsns {
  introspectDsn: string | null;
  /** Falls back to the introspect DSN in single-role setups. */
  dataDsn: string | null;
}

export interface CreateConnectionInput {
  name: string;
  engine: string;
  sourceKind?: string;
  /** Plaintext DSNs — encrypted before they reach the database. */
  introspectDsn?: string | null;
  dataDsn?: string | null;
  schemaFileId?: string | null;
  readOnly?: boolean;
  ssl?: ConnectionSsl | null;
  settings?: ConnectionSettings;
  status?: string;
  /**
   * The tenant's zone. Omitted ⇒ seeded from the SERVER's zone (see `create`);
   * pass `null` explicitly to create one with no zone at all.
   */
  timezone?: string | null;
  /** The project key this connection is created for (0033). */
  projectKey?: string | null;
  createdBy?: string | null;
}

export interface UpdateConnectionInput {
  name?: string;
  introspectDsn?: string | null;
  dataDsn?: string | null;
  readOnly?: boolean;
  ssl?: ConnectionSsl | null;
  settings?: ConnectionSettings;
  status?: string;
  lastError?: string | null;
  lastErrorHint?: string | null;
  timezone?: string | null;
  currency?: string | null;
}

export interface ConnectionTestOutcome {
  ok: boolean;
  latencyMs?: number | null;
  error?: string | null;
  /** The failure's remediation hint, when the adapter supplied one. */
  errorHint?: string | null;
  /** Probe result — a read-only data role flips the app read-only. */
  readOnly?: boolean;
  /** Probe result — whether this role can run DDL (wave 0023). */
  canDdl?: boolean;
}

function decode(row: Selectable<AdminiumConnectionsTable>): Connection {
  return {
    id: row.id,
    name: row.name,
    engine: row.engine,
    sourceKind: row.sourceKind,
    introspectDsnEncrypted: row.introspectDsnEncrypted,
    dataDsnEncrypted: row.dataDsnEncrypted,
    schemaFileId: row.schemaFileId,
    readOnly: readBool(row.readOnly),
    ssl: readJsonOrNull<ConnectionSsl>(row.ssl),
    settings: readJson<ConnectionSettings>(row.settings),
    status: row.status,
    lastTestedAt: row.lastTestedAt,
    lastLatencyMs: row.lastLatencyMs,
    lastError: row.lastError,
    lastErrorHint: row.lastErrorHint,
    timezone: row.timezone,
    timezoneSource: readTimezoneSource(row.timezoneSource),
    currency: row.currency,
    canDdl: row.canDdl === null || row.canDdl === undefined ? null : readBool(row.canDdl),
    diagramLayout: readJsonOrNull(row.diagramLayout),
    disabledAt: row.disabledAt,
    disabled: row.disabledAt !== null,
    projectKey: row.projectKey ?? null,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * The connection's tenant facts, with NO DSN crypto involved.
 *
 * `connectionsRepo` needs a `DsnCrypto` because it decrypts connection
 * strings. Reading a timezone does not, and the public-API route that wants
 * one has no business holding the key that opens every DSN on the instance.
 * Two columns, one query, no secrets in reach.
 */
export async function connectionTenantConfig(
  meta: MetaDb,
  connectionId: string,
): Promise<{ timezone: string | null; timezoneSource: string | null; currency: string | null } | null> {
  // A save has the connection's whole row from finding its database (`connection:`, the server's connection manager).
  const known = await keptAnswer<Connection | null>(meta, ['adminium_connections'], `connection:${connectionId}`);
  if (known !== undefined && known !== null) return { timezone: known.timezone, timezoneSource: known.timezoneSource ?? null, currency: known.currency };
  const row = await keptRead(meta, ['adminium_connections'], `tenant-config:${connectionId}`, () =>
    meta.db
      .selectFrom('adminium_connections')
      .select(['timezone', 'timezoneSource', 'currency'])
      .where('id', '=', connectionId)
      .executeTakeFirst(),
  );
  return row === undefined
    ? null
    : { timezone: row.timezone, timezoneSource: row.timezoneSource ?? null, currency: row.currency };
}

export function connectionsRepo(meta: MetaDb, crypto: DsnCrypto) {
  const { db } = meta;

  function encryptOrNull(dsn: string | null | undefined): string | null {
    if (dsn === null || dsn === undefined || dsn.length === 0) return null;
    return crypto.encrypt(dsn);
  }

  function validate(input: CreateConnectionInput): {
    engine: string;
    sourceKind: string;
    settings: ConnectionSettings;
    ssl: ConnectionSsl | null;
    status: string;
  } {
    const engine = connectionEngineSchema.safeParse(input.engine);
    if (!engine.success) {
      throw new MetaValidationError(`unknown connection engine ${JSON.stringify(input.engine)}`, engine.error.issues);
    }
    const sourceKind = connectionSourceKindSchema.safeParse(input.sourceKind ?? 'dsn');
    if (!sourceKind.success) {
      throw new MetaValidationError('invalid source_kind', sourceKind.error.issues);
    }
    if (sourceKind.data === 'dsn' && (input.introspectDsn === undefined || input.introspectDsn === null)) {
      throw new MetaValidationError('introspectDsn is required when source_kind = dsn');
    }
    if (sourceKind.data === 'schema-file' && (input.schemaFileId === undefined || input.schemaFileId === null)) {
      throw new MetaValidationError('schemaFileId is required when source_kind = schema-file');
    }
    const settings = connectionSettingsSchema.safeParse(input.settings ?? {});
    if (!settings.success) {
      throw new MetaValidationError('invalid connection settings payload', settings.error.issues);
    }
    const ssl = input.ssl === null || input.ssl === undefined ? null : connectionSslSchema.safeParse(input.ssl);
    if (ssl !== null && !ssl.success) {
      throw new MetaValidationError('invalid ssl payload', ssl.error.issues);
    }
    const status = connectionStatusSchema.safeParse(input.status ?? 'unconfigured');
    if (!status.success) {
      throw new MetaValidationError('invalid connection status', status.error.issues);
    }
    return {
      engine: engine.data,
      sourceKind: sourceKind.data,
      settings: settings.data,
      ssl: ssl === null ? null : (ssl.data as ConnectionSsl),
      status: status.data,
    };
  }

  return {
    async create(input: CreateConnectionInput, at: number = Date.now()): Promise<Connection> {
      const valid = validate(input);
      const row = {
        id: newId('conn'),
        name: input.name,
        engine: valid.engine,
        sourceKind: valid.sourceKind,
        introspectDsnEncrypted: encryptOrNull(input.introspectDsn),
        dataDsnEncrypted: encryptOrNull(input.dataDsn),
        schemaFileId: input.schemaFileId ?? null,
        readOnly: writeBool(meta, input.readOnly ?? false),
        ssl: valid.ssl === null ? null : packJson(valid.ssl),
        settings: packJson(valid.settings),
        status: valid.status,
        lastTestedAt: null,
        lastLatencyMs: null,
        lastError: null,
        lastErrorHint: null,
        /*
         * Seeded from the SERVER's zone, not left null.
         *
         * This was `null` on the reasoning that "a guessed zone is worse than an
         * absent one". That was wrong in practice, and an operator found out the
         * hard way: an absent zone made a hosted app surface refuse to render at
         * all, so the cost of the missing value landed as total unavailability
         * rather than as an hour's drift.
         *
         * The server's own zone is a real signal — it is the machine the
         * operator chose to deploy on — and unlike the BROWSER's zone it is one
         * value for the tenant rather than a different one per reader. It is
         * also written down and editable, so a wrong guess is visible in the UI
         * and fixable, which an invisible per-request default never is.
         *
         * `PATCH /connections/:id` may still set it to `null` deliberately.
         *
         * The seed is LABELLED (`timezoneSource`, wave 0018) so Studio can tell
         * an operator this zone came from the server rather than from them.
         * Storing the guess unlabelled is what would make it indistinguishable
         * from a decision — the failure this default was accused of causing.
         */
        timezone:
          input.timezone === undefined
            ? Intl.DateTimeFormat().resolvedOptions().timeZone
            : input.timezone,
        /*
         * An explicit `null` timezone gets a `null` source: there is no choice
         * to attribute, and `timezone` already records "none" by itself.
         */
        timezoneSource:
          input.timezone === undefined ? 'host' : input.timezone === null ? null : 'operator',
        currency: null,
        // New sources serve immediately — pausing is always a later decision.
        disabledAt: null,
        projectKey: input.projectKey ?? null,
        createdBy: input.createdBy ?? null,
        createdAt: at,
        updatedAt: at,
      };
      await db.insertInto('adminium_connections').values(row).execute();
      const created = await this.findById(row.id);
      if (created === null) throw new MetaValidationError('connection insert did not persist');
      return created;
    },

    async findById(id: string): Promise<Connection | null> {
      const row = await db
        .selectFrom('adminium_connections')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();
      return row === undefined ? null : decode(row);
    },

    async list(): Promise<Connection[]> {
      const rows = await rowsInOrder(db, 'adminium_connections', db.selectFrom('adminium_connections').select('id').orderBy('createdAt', 'asc'));
      return rows.map(decode);
    },

    /** The connection a project's config names `key` (0033), or null. */
    async findByProjectKey(key: string): Promise<Connection | null> {
      const row = await db
        .selectFrom('adminium_connections')
        .selectAll()
        .where('projectKey', '=', key)
        .executeTakeFirst();
      return row === undefined ? null : decode(row);
    },

    /**
     * Tie a connection to a project key, or untie it with `null` (0033). The
     * unique index refuses a key another connection already holds.
     */
    async setProjectKey(id: string, key: string | null, at: number = Date.now()): Promise<Connection | null> {
      await db
        .updateTable('adminium_connections')
        .set({ projectKey: key, updatedAt: at } as never)
        .where('id', '=', id)
        .execute();
      return this.findById(id);
    },

    /** Decrypt the stored DSNs; `dataDsn` falls back to the introspect DSN. */
    async getDsns(id: string): Promise<ConnectionDsns | null> {
      const row = await this.findById(id);
      if (row === null) return null;
      const introspectDsn =
        row.introspectDsnEncrypted === null ? null : crypto.decrypt(row.introspectDsnEncrypted);
      const dataDsn = row.dataDsnEncrypted === null ? introspectDsn : crypto.decrypt(row.dataDsnEncrypted);
      return { introspectDsn, dataDsn };
    },

    async update(id: string, patch: UpdateConnectionInput, at: number = Date.now()): Promise<Connection | null> {
      const set: Record<string, unknown> = { updatedAt: at };
      if (patch.name !== undefined) set.name = patch.name;
      if (patch.introspectDsn !== undefined) set.introspectDsnEncrypted = encryptOrNull(patch.introspectDsn);
      if (patch.dataDsn !== undefined) set.dataDsnEncrypted = encryptOrNull(patch.dataDsn);
      if (patch.readOnly !== undefined) set.readOnly = writeBool(meta, patch.readOnly);
      if (patch.lastError !== undefined) set.lastError = patch.lastError;
      if (patch.lastErrorHint !== undefined) set.lastErrorHint = patch.lastErrorHint;
      /*
       * A zone arriving through an update came from a person — the only caller
       * that patches this field is `PATCH /connections/:id`, and the probe and
       * health writers below never touch it. So the seed's label is replaced
       * rather than left to outlive the guess it described.
       */
      if (patch.timezone !== undefined) {
        set.timezone = patch.timezone;
        set.timezoneSource = patch.timezone === null ? null : 'operator';
      }
      if (patch.currency !== undefined) set.currency = patch.currency;
      if (patch.ssl !== undefined) {
        if (patch.ssl === null) {
          set.ssl = null;
        } else {
          const ssl = connectionSslSchema.safeParse(patch.ssl);
          if (!ssl.success) throw new MetaValidationError('invalid ssl payload', ssl.error.issues);
          set.ssl = packJson(ssl.data);
        }
      }
      if (patch.settings !== undefined) {
        const settings = connectionSettingsSchema.safeParse(patch.settings);
        if (!settings.success) {
          throw new MetaValidationError('invalid connection settings payload', settings.error.issues);
        }
        set.settings = packJson(settings.data);
      }
      if (patch.status !== undefined) {
        const status = connectionStatusSchema.safeParse(patch.status);
        if (!status.success) throw new MetaValidationError('invalid connection status', status.error.issues);
        set.status = status.data;
      }
      await db
        .updateTable('adminium_connections')
        .set(set as never)
        .where('id', '=', id)
        .execute();
      return this.findById(id);
    },

    /** Persist a test/probe outcome (health chip fields). */
    async recordTestResult(id: string, outcome: ConnectionTestOutcome, at: number = Date.now()): Promise<void> {
      const set: Record<string, unknown> = {
        lastTestedAt: at,
        lastLatencyMs: outcome.latencyMs ?? null,
        lastError: outcome.ok ? null : (outcome.error ?? 'connection test failed'),
        // Cleared on success alongside lastError — a stale hint next to a
        // healthy connection reads as an unresolved problem.
        lastErrorHint: outcome.ok ? null : (outcome.errorHint ?? null),
        status: outcome.ok ? 'connected' : 'error',
        updatedAt: at,
      };
      if (outcome.readOnly !== undefined) {
        // A connection the operator opened read-only stays read-only, whatever the role turns out to be allowed.
        const forced = outcome.readOnly ? false : (await this.findById(id))?.settings.readOnlyForced === true;
        set.readOnly = writeBool(meta, outcome.readOnly || forced);
      }
      // Wave 0023: the probe has computed `canDDL` since M3 and thrown it away
      // every time. Persisting it is what lets Studio hide schema authoring
      // without a round trip — it is not the guard.
      if (outcome.canDdl !== undefined) set.canDdl = writeBool(meta, outcome.canDdl);
      await db
        .updateTable('adminium_connections')
        .set(set as never)
        .where('id', '=', id)
        .execute();
    },

    /**
     * Persist the ER-diagram node positions (wave 0023).
     *
     * Its own writer rather than a field on {@link UpdateConnectionInput}
     * because `update` writes `settings` whole under `connections.manage`, and
     * a layout must be savable by anyone who can remap the schema without
     * risking somebody else's `includedTables` in the same statement.
     */
    async setDiagramLayout(
      id: string,
      positions: Record<string, { x: number; y: number }>,
      at: number = Date.now(),
    ): Promise<void> {
      await db
        .updateTable('adminium_connections')
        .set({ diagramLayout: packJson(positions), updatedAt: at } as never)
        .where('id', '=', id)
        .execute();
    },

    /**
     * Pause or resume the source (0019).
     *
     * Its own writer rather than a field on {@link UpdateConnectionInput}
     * because the column stores WHEN and the caller only ever knows WHETHER —
     * letting routes pass their own timestamp is how one of them ends up
     * writing a zero and rendering "paused 56 years ago". Idempotent: pausing
     * an already-paused connection leaves the original instant alone, so the
     * age on the card is the age of the pause and not of the last click.
     *
     * NOTHING here touches `status`. A connection that was failing when it was
     * paused is still failing, and saying so on resume is more useful than a
     * clean slate nobody earned.
     */
    async setDisabled(id: string, disabled: boolean, at: number = Date.now()): Promise<Connection | null> {
      const current = await this.findById(id);
      if (current === null) return null;
      if (current.disabled === disabled) return current;
      await db
        .updateTable('adminium_connections')
        .set({ disabledAt: disabled ? at : null, updatedAt: at } as never)
        .where('id', '=', id)
        .execute();
      return this.findById(id);
    },

    /**
     * FK CASCADE removes the connection's snapshots, overrides and public
     * scopes — but a publishable key is `restrict` on its scope (0014), so the
     * cascade dies on any key row still pointing at one.
     *
     * A LIVE key (neither revoked nor expired) refuses the whole delete with
     * {@link LivePublicKeysError}: it is a working public surface
     * somebody shipped, and 0014's rule is that the operator revokes it first
     * and sees what they are breaking. A revoked or expired key breaks
     * nothing, and nothing else in the product can remove its row, so it is
     * cleared here — in the same transaction, so a refusal purges nothing.
     */
    async delete(id: string, at: number = Date.now()): Promise<boolean> {
      return db.transaction().execute(async (trx) => {
        await clearInertPublicKeys(trx, { connectionId: id }, at);
        const res = await trx.deleteFrom('adminium_connections').where('id', '=', id).executeTakeFirst();
        return Number(res.numDeletedRows ?? 0n) === 1;
      });
    },
  };
}

export type ConnectionsRepo = ReturnType<typeof connectionsRepo>;

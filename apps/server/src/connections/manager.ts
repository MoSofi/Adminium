// SPDX-License-Identifier: MIT
/**
 * ConnectionManager — the three-connection privilege model at
 * runtime:
 *
 * - `introspect` — a short-lived adapter instance per introspection run,
 * - `data` — a pooled dynamic-Kysely handle per connection (the CRUD
 * query port), created lazily and disposed on connection delete,
 * - `meta`      — the existing MetaDb; never handed to adapters.
 *
 * Meta-placement enforcement: when the meta store lives in the same physical
 * database as a source's data DSN and the probed data role is read-only or
 * DDL-less, the manager refuses with `META_PLACEMENT_INVALID` — the rule lives
 * here, not only in the wizard UI. Its boot-time sibling
 * `assertMetaPrefixAvailable` refuses a meta store whose `adminium_*` namespace
 * is already occupied by somebody else (`META_PREFIX_COLLISION`).
 */

import { Kysely, type Dialect as KyselyDialect } from 'kysely';

import {
  AdapterError,
  adapterRegistry,
  type AdapterProvider,
  type AdapterRegistry,
  type CapabilityProbeResult,
  type DatabaseAdapter,
  type DatabaseEndpoint,
  type QueryEngine,
  type TablePrivilegeMap,
  type TestResult,
} from '@adminium/engine/adapter';
import type { Dialect } from '@adminium/engine';
import { connectionsRepo, keptRead, type Connection, type DsnCrypto, type MetaDb } from '@adminium/meta';

import { AppError, ConnectionDisabledError, NotFoundError, ValidationFailedError } from '../errors.js';
import type { HostLookup } from '../net/address-guard.js';
import type { NetworkPolicy, OutboundPolicy } from '../net/outbound-check.js';
import { ORDINARY_POLICY, TRIAL_SOURCE_CONNECTIONS, type TrialPolicy } from '../trial/policy.js';
import { OffByOperatorError } from '../trial/refuse.js';
import { assertTrialSourceAllowed, assertUserHostNotOperator, onUserHost, operatorLoginOf, sourcesHeld, type TrialSourceRules } from '../trial/sources.js';
import { dsnFor, type DemoRouting } from '../demo/routing.js';
import { canonicalHost, checkDsn, maskDsn, MetaPlacementError, MetaPrefixCollisionError, parseDsn, sameDatabase, type DatabaseHost, type ParsedDsn } from './dsn.js';
import { PRIVILEGES_PROBE_TIMEOUT_MS, PRIVILEGES_TTL_MS } from './privileges.js';
import { assertSqliteSourceAllowed, type SqliteSourcePolicy } from './sqlite-guard.js';
import type { DenyRange, UserHost } from './user-host.js';
import { committingDialect, registerCommitWatch, type CommitWatch } from './before-commit.js';
import { holdingDialect, registerWriteHold, type WriteWatch } from './write-hold.js';

/** Every meta table is `adminium_`-prefixed. */
export const META_TABLE_PREFIX = 'adminium_';

/**
 * The migration ledger (`migrator.ts` `LEDGER`). Its presence is Adminium's
 * proof of ownership over the other `adminium_*` tables in a database — see
 * {@link ConnectionManager.assertMetaPrefixAvailable}.
 */
export const META_LEDGER_TABLE = 'adminium_migrations';

/** Dynamic source-DB row shape — identifiers are snapshot-validated upstream. */
export type SourceDatabase = Record<string, Record<string, unknown>>;

export interface DataHandle {
  /** Dynamic Kysely over the pooled data connection. */
  db: Kysely<SourceDatabase>;
  engine: QueryEngine;
  /** Source dialect (from the connection row) — drives per-dialect SQL compilation. */
  dialect: Dialect;
}

export interface ConnectionTestSummary {
  ok: boolean;
  latencyMs: number;
  serverVersion: string | null;
  /** The probed data/introspect role cannot write — app runs read-only. */
  readOnly: boolean;
  capabilities: CapabilityProbeResult | null;
  error: { code: string; message: string; hint: string | null } | null;
}

/**
 * What a connection test records: the probe's verdicts, whether the role may write AND
 * whether it may run DDL.
 *
 * `canDdl` used to be dropped by every caller, so it stayed null — which Studio reads as "may
 * author the schema" — and a role with no CREATE anywhere was offered schema changes the
 * database then refused. One builder, so no caller can forget a verdict again.
 */
export function testOutcome(summary: ConnectionTestSummary): {
  ok: boolean;
  latencyMs: number;
  error: string | null;
  errorHint: string | null;
  readOnly: boolean;
  canDdl?: boolean;
} {
  return {
    ok: summary.ok,
    latencyMs: summary.latencyMs,
    error: summary.error?.message ?? null,
    errorHint: summary.error?.hint ?? null,
    readOnly: summary.readOnly,
    // Unknown when the probe did not run (a failed test): the stored verdict stays as it was.
    ...(summary.capabilities === null ? {} : { canDdl: summary.capabilities.privileges.canDDL }),
  };
}

export interface ConnectionManagerOptions {
  meta: MetaDb;
  crypto: DsnCrypto;
  registry?: AdapterRegistry<AdapterProvider> | undefined;
  /**
   * The meta store's own DSN (env `ADMINIUM_META_URL` / bootstrap file).
   * Compared against source data DSNs for the same-db placement check;
   * null/undefined (embedded SQLite meta) can never collide.
   */
  metaDsn?: string | null | undefined;
  /** SSRF guard tuning; default blocks loopback only in production. */
  blockLoopback?: boolean | undefined;
  /**
   * `ADMINIUM_DATABASE_HOSTS`: the source hosts and ports that pass the
   * loopback check although {@link blockLoopback} is on. Source connections
   * only: storage destinations read {@link ConnectionManager.blockLoopback} and
   * never this list.
   */
  databaseHosts?: readonly DatabaseHost[] | undefined;
  /**
   * `ADMINIUM_NETWORK_POLICY`: `strict` also refuses the server's own network
   * (private ranges) for source hosts not on {@link databaseHosts}. Webhooks
   * and storage endpoints read {@link ConnectionManager.networkPolicy} and
   * apply it without the list. Default `open`.
   */
  networkPolicy?: NetworkPolicy | undefined;
  /**
   * Where Adminium's own files are, and `ADMINIUM_SQLITE_DIRS`: a SQLite
   * source is refused on Adminium's own files, and outside those folders when
   * they are set (`sqlite-guard.ts`). Unset: no file is refused.
   */
  sqliteSources?: SqliteSourcePolicy | undefined;
  /**
   * The size of every pool opened against a source database (env
   * `ADMINIUM_SOURCE_POOL_MAX`); unset leaves each adapter's own default.
   */
  sourcePoolMax?: number | undefined;
  /** Test seam: how a source host is looked up before each new pool. */
  lookup?: HostLookup | undefined;
  /**
   * Trial mode and the hosted profile (`trial/policy.ts`): no SQLite source,
   * only listed hosts, and on an operator host only {@link operatorLogin}
   * (`trial/sources.ts`). Default: an ordinary server's, none of that.
   */
  policy?: Pick<TrialPolicy, 'allows'> | undefined;
  /** `ADMINIUM_SOURCE_URL`: the one login allowed on an operator host when the policy binds logins. */
  operatorSourceUrl?: string | undefined;
  /**
   * `ADMINIUM_DATABASE_USER_HOST`, passed only while `ADMINIUM_YOUR_DATABASE`
   * is set: the one host of the user's own the profile allows besides the list
   * (`trial/sources.ts`), held to public addresses (`connections/dsn.ts`).
   */
  userHost?: UserHost | null | undefined;
  /** `ADMINIUM_DATABASE_DENY_ADDRESSES`: addresses the user host may never resolve to. */
  denyAddresses?: readonly DenyRange[] | undefined;
  /**
   * `ADMINIUM_OPERATOR_PROJECT`: the connection keyed `yours` is the user's own database, which no app or add-on
   * changes (`connections/no-app-tables.ts`). Off, a project's own database named `yours` is an ordinary one.
   */
  operatorProject?: boolean | undefined;
  /** A public demo's routing (`demo/routing.ts`). */
  demo?: Pick<DemoRouting, 'dialect'> | undefined;
  /** Test seam: the clock the login lockout counts on. */
  now?: (() => number) | undefined;
}

/**
 * Login failures against one host, port and user that lock that login, in trial and hosted mode, for
 * {@link LOGIN_LOCKOUT_MS}. A successful login clears its count. The installation's own source
 * (`ADMINIUM_SOURCE_URL`, the operator's `main`) is never counted or locked: a person's bad tries against its
 * host must not stop the instance reading its own database.
 */
export const LOGIN_LOCKOUT_FAILURES = 5;
export const LOGIN_LOCKOUT_MS = 60 * 60 * 1000;

/** 429 `SOURCE_LOGIN_LOCKED`: too many failed logins with one user against one database host lately. */
export class SourceLoginLockedError extends AppError {
  override readonly name = 'SourceLoginLockedError';

  constructor(retryAfterSeconds: number) {
    super(
      429,
      'SOURCE_LOGIN_LOCKED',
      `The database refused this installation's login ${String(LOGIN_LOCKOUT_FAILURES)} times within an hour, so it is not tried again for now. Check the user name and password, then try again later.`,
      { retryAfterSeconds },
    );
  }
}

/** Whether an adapter error is a refused login: a wrong user or password, never a missing database. */
function isLoginRefusal(error: { code: string; detail?: string | null } | undefined): boolean {
  if (error === undefined || error.code !== 'AUTH') return false;
  const detail = error.detail ?? '';
  return !/^(3D000|ER_BAD_DB_ERROR)\b/.test(detail);
}

/** 502-ish mapping for adapter failures surfaced through API routes. */
export function adapterErrorToAppError(error: AdapterError): AppError {
  const status = error.code === 'AUTH' || error.code === 'PERMISSION' ? 502 : 502;
  return new AppError(status, 'SOURCE_DB_UNREACHABLE', error.message, {
    adapterCode: error.code,
    hint: error.hint,
  });
}

export class ConnectionManager {
  readonly #meta: MetaDb;
  readonly #registry: AdapterRegistry<AdapterProvider>;
  readonly #metaDsn: string | null;
  readonly #blockLoopback: boolean;
  readonly #databaseHosts: readonly DatabaseHost[];
  readonly #networkPolicy: NetworkPolicy;
  /** "Allow databases on this server", as its switch last said (`local-databases.ts`); off until then. */
  #localDatabases = false;
  readonly #sqliteSources: SqliteSourcePolicy | undefined;
  readonly #pool: { poolMax?: number };
  readonly #lookup: HostLookup | undefined;
  readonly #trialRules: TrialSourceRules;
  readonly #denyAddresses: readonly DenyRange[] | undefined;
  readonly #now: () => number;
  /** Refused logins per `host:port`, in trial and hosted mode: when each happened. */
  readonly #loginFailures = new Map<string, number[]>();
  readonly #ownLogin: string | null;
  readonly #operatorProject: boolean;
  /** The last source added in a trial, which the next waits for. */
  #roomTurn: Promise<unknown> = Promise.resolve();
  /** Trial mode's size cap (`trial/size-cap.ts`): what holds a source's growth, and hears of every write. */
  #watch: WriteWatch | null = null;
  #commits: ((connectionId: string) => CommitWatch) | null = null;
  readonly connections: ReturnType<typeof connectionsRepo>;
  /** A public demo: a data handle takes each request's connection from its visitor's database. */
  readonly #demo: Pick<DemoRouting, 'dialect'> | undefined;
  readonly #dataHandles = new Map<string, Promise<DataHandle>>();
  readonly #privileges = new Map<string, { at: number; rights: Promise<TablePrivilegeMap | null> }>();

  constructor(opts: ConnectionManagerOptions) {
    this.#demo = opts.demo;
    this.#meta = opts.meta;
    this.#registry = opts.registry ?? adapterRegistry;
    this.#metaDsn = opts.metaDsn ?? null;
    const policy = opts.policy ?? ORDINARY_POLICY;
    // Trial and hosted mode refuse this machine by the profile, whatever NODE_ENV or the caller says.
    this.#blockLoopback = sourcesHeld({ policy }) ? true : (opts.blockLoopback ?? process.env.NODE_ENV === 'production');
    this.#databaseHosts = opts.databaseHosts ?? [];
    this.#networkPolicy = opts.networkPolicy ?? 'open';
    this.#sqliteSources = opts.sqliteSources;
    this.#pool = opts.sourcePoolMax === undefined ? {} : { poolMax: opts.sourcePoolMax };
    this.#lookup = opts.lookup;
    this.#trialRules = { policy, hosts: this.#databaseHosts, operatorLogin: operatorLoginOf(opts.operatorSourceUrl), userHost: opts.userHost ?? null };
    this.#ownLogin = this.#ownLoginKey(opts.operatorSourceUrl);
    this.#operatorProject = opts.operatorProject === true;
    this.#denyAddresses = opts.denyAddresses;
    this.#now = opts.now ?? Date.now;
    this.connections = connectionsRepo(opts.meta, opts.crypto);
  }

  /**
   * Whether this server refuses addresses on this machine (production, but not the desktop app,
   * whose databases and storage are local). Storage destinations follow the same answer.
   */
  get blockLoopback(): boolean {
    return this.#blockLoopback;
  }

  /** `ADMINIUM_OPERATOR_PROJECT` is on: `yours` is the user's own database. */
  get operatorProject(): boolean {
    return this.#operatorProject;
  }

  /** `ADMINIUM_NETWORK_POLICY`: `strict` refuses the server's own network for sources, webhooks and storage. */
  get networkPolicy(): NetworkPolicy {
    return this.#networkPolicy;
  }

  /**
   * The rule every address this server calls on somebody's word is checked
   * against: a webhook, a storage endpoint. Loopback as {@link blockLoopback};
   * private ranges under `strict`. `ADMINIUM_DATABASE_HOSTS` is not part of
   * it: that list names databases, nothing else.
   */
  get outboundPolicy(): OutboundPolicy {
    return { blockLoopback: this.#blockLoopback, blockPrivate: this.#networkPolicy === 'strict', lookup: this.#lookup };
  }

  /** The operator's `ADMINIUM_DATABASE_HOSTS`, as parsed. */
  get databaseHosts(): readonly DatabaseHost[] {
    return this.#databaseHosts;
  }

  /** Whether "Allow databases on this server" lets any loopback source through. Set by its switch only. */
  get localDatabases(): boolean {
    return this.#localDatabases;
  }

  /**
   * Switched off, every open pool is closed: a pool opened while it was on may
   * hold connections to this machine, and its per-connection re-check keeps
   * the rule it opened under. All pools, not only those on loopback: whether
   * a pool reaches this machine is what its name answers, not how it is
   * written, and a remote pool reopens through the guard on its next request
   * for the price of one reconnect, on a switch that is rarely thrown.
   */
  set localDatabases(on: boolean) {
    const switchedOff = this.#localDatabases && !on;
    this.#localDatabases = on;
    if (switchedOff) void this.disposeAll();
  }

  get meta(): MetaDb {
    return this.#meta;
  }

  /**
   * Hold sources' growth by `watch` (`connections/write-hold.ts`): every data
   * handle opened from now on reads each statement before it leaves. Set once,
   * as the server is composed; any handle already open is closed, so none
   * escapes it.
   */
  watchWrites(watch: WriteWatch): void {
    this.#watch = watch;
    void this.disposeAll();
  }

  /**
   * Ask `watch` about the rows a save wrote before the save is kept
   * (`connections/before-commit.ts`), on every data handle, those open
   * already among them. Set once, as the server is composed.
   */
  watchCommits(watch: (connectionId: string) => CommitWatch): void {
    this.#commits = watch;
  }

  /** Whoever watches the commits when a save is made, which may be set after its handle was opened. */
  #commitsOn(connectionId: string): CommitWatch {
    let made: { by: (connectionId: string) => CommitWatch; watch: CommitWatch } | null = null;
    const now = (): CommitWatch | null => {
      if (this.#commits === null) return null;
      if (made?.by !== this.#commits) made = { by: this.#commits, watch: this.#commits(connectionId) };
      return made.watch;
    };
    return {
      columns: async (table) => (await now()?.columns(table)) ?? null,
      before: async (db, rows, as) => (await now()?.before(db, rows, as)) ?? null,
    };
  }

  /**
   * Before a source connection is added: a trial keeps at most
   * {@link TRIAL_SOURCE_CONNECTIONS} (each holds pools of its own on the
   * operator's database server). Throws 403 `OFF_BY_OPERATOR`; nothing on an
   * ordinary server or the hosted profile.
   */
  async assertRoomForSource(): Promise<void> {
    const answer = this.#trialRules.policy.allows('extraSourceConnections');
    if (answer.allowed) return;
    const sources = (await this.connections.list()).filter((connection) => connection.sourceKind === 'dsn');
    if (sources.length < TRIAL_SOURCE_CONNECTIONS) return;
    throw new OffByOperatorError(
      'extraSourceConnections',
      answer.reason ?? 'size-cap',
      `A trial connects at most ${String(TRIAL_SOURCE_CONNECTIONS)} databases. Remove one to connect another.`,
    );
  }

  /**
   * `create` run with room for one more source ({@link assertRoomForSource}),
   * the count and the create one after another in a trial: requests side by
   * side cannot all pass on the same room. One process serves an instance, so
   * a queue in it is enough. Anything else runs `create` straight away.
   */
  async withRoomForSource<T>(create: () => Promise<T>): Promise<T> {
    if (this.#trialRules.policy.allows('extraSourceConnections').allowed) return create();
    const turn = this.#roomTurn.catch(() => undefined).then(async () => {
      await this.assertRoomForSource();
      return create();
    });
    this.#roomTurn = turn;
    return turn;
  }

  /** Before an import writes to `connectionId`: its size measured now, and refused while it is held. Nothing without a watch. */
  async beforeImport(connectionId: string): Promise<void> {
    await this.#watch?.beforeImport(connectionId);
  }

  provider(engine: string): AdapterProvider {
    return this.#registry.get(engine as never);
  }

  hasAdapter(engine: string): boolean {
    return this.#registry.has(engine as never);
  }

  /** The whole guard, the host's lookup included, for a DSN stored now and dialled later by `engine`. Throws 422. */
  async checkDsnAllowed(dsn: string, engine: string): Promise<void> {
    await this.#dialConfig(dsn, engine);
  }

  /**
   * What an adapter is handed for one new pool: the guard and the host's
   * lookup run again (a name can answer differently since the connection was
   * saved), and a network database gets its fields with the checked
   * addresses, never the string. SQLite keeps its DSN: a path, not a host.
   */
  async #dialConfig(dsn: string, engine: string): Promise<{ dsn: string } | { endpoint: DatabaseEndpoint }> {
    // What the operator allows this installation, before any lookup: a refused host is never even looked up.
    const parsed = parseDsn(dsn);
    assertTrialSourceAllowed(parsed, this.#trialRules);
    this.#assertNotLocked(parsed);
    const user = onUserHost(parsed, this.#trialRules);
    const held = sourcesHeld(this.#trialRules);
    const checked = await checkDsn(dsn, {
      blockLoopback: this.#blockLoopback,
      engine,
      databaseHosts: this.#databaseHosts,
      localDatabases: this.#localDatabases,
      blockPrivate: this.#networkPolicy === 'strict',
      lookup: this.#lookup,
      ...(user ? { userHost: this.#trialRules.userHost, denyAddresses: this.#denyAddresses } : {}),
      hideAddresses: held,
    });
    // The user host found at an operator host's address is held to the operator's one login there.
    if (user) await assertUserHostNotOperator(checked.parsed, checked.endpoint?.addresses ?? [], this.#trialRules, this.#lookup);
    if (checked.parsed.scheme === 'sqlite' && this.#sqliteSources !== undefined) assertSqliteSourceAllowed(dsn, this.#sqliteSources);
    return checked.endpoint === null ? { dsn } : { endpoint: checked.endpoint };
  }

  /**
   * `host:port:user` as the lockout counts it; null for SQLite, no host, or the installation's own source
   * (`ADMINIUM_SOURCE_URL`), which is never locked.
   */
  #lockoutKey(parsed: Pick<ParsedDsn, 'scheme' | 'host' | 'port' | 'user'>): string | null {
    if (parsed.scheme === 'sqlite' || parsed.host === null) return null;
    const key = `${canonicalHost(parsed.host).replace(/\.$/, '')}:${String(parsed.port ?? '')}:${parsed.user ?? ''}`;
    return key === this.#ownLogin ? null : key;
  }

  /** The lockout key of `ADMINIUM_SOURCE_URL`, which is never counted. */
  #ownLoginKey(sourceUrl: string | undefined): string | null {
    if (sourceUrl === undefined || sourceUrl === '') return null;
    try {
      const parsed = parseDsn(sourceUrl);
      if (parsed.scheme === 'sqlite' || parsed.host === null) return null;
      return `${canonicalHost(parsed.host).replace(/\.$/, '')}:${String(parsed.port ?? '')}:${parsed.user ?? ''}`;
    } catch {
      return null;
    }
  }

  /** A login that worked: its count starts again. */
  #loginWorked(dsn: string): void {
    try {
      const key = this.#lockoutKey(parseDsn(dsn));
      if (key !== null) this.#loginFailures.delete(key);
    } catch {
      // Nothing was counted for a DSN that does not parse.
    }
  }

  /** The refused logins against one target still inside the hour, oldest first. */
  #recentFailures(key: string): number[] {
    const since = this.#now() - LOGIN_LOCKOUT_MS;
    const recent = (this.#loginFailures.get(key) ?? []).filter((at) => at > since);
    if (recent.length === 0) this.#loginFailures.delete(key);
    else this.#loginFailures.set(key, recent);
    return recent;
  }

  /** Trial and hosted mode: refuse a target that refused {@link LOGIN_LOCKOUT_FAILURES} logins within the hour. Throws 429. */
  #assertNotLocked(parsed: ParsedDsn): void {
    if (!sourcesHeld(this.#trialRules)) return;
    const key = this.#lockoutKey(parsed);
    if (key === null) return;
    const recent = this.#recentFailures(key);
    if (recent.length < LOGIN_LOCKOUT_FAILURES) return;
    const oldest = recent[recent.length - LOGIN_LOCKOUT_FAILURES] ?? this.#now();
    throw new SourceLoginLockedError(Math.max(1, Math.ceil((oldest + LOGIN_LOCKOUT_MS - this.#now()) / 1000)));
  }

  /** Count a refused login against the DSN's target (trial and hosted mode only). */
  #noteLogin(dsn: string, error: { code: string; detail?: string | null } | undefined): void {
    if (!sourcesHeld(this.#trialRules) || !isLoginRefusal(error)) return;
    let key: string | null;
    try {
      key = this.#lockoutKey(parseDsn(dsn));
    } catch {
      return;
    }
    if (key === null) return;
    this.#loginFailures.set(key, [...this.#recentFailures(key), this.#now()]);
  }

  /** `provider.create`, counting a refused login (the adapters that dial eagerly fail here). */
  async #create<Role extends 'introspect' | 'data'>(dsn: string, create: () => DatabaseAdapter<Role> | Promise<DatabaseAdapter<Role>>): Promise<DatabaseAdapter<Role>> {
    try {
      return await create();
    } catch (error) {
      if (error instanceof AdapterError) this.#noteLogin(dsn, error);
      throw error;
    }
  }

  /** Guard + dial + test + probe one DSN with a short-lived introspect-role instance. */
  async testDsn(engine: string, dsn: string): Promise<ConnectionTestSummary> {
    const target = await this.#dialConfig(dsn, engine);
    const provider = this.provider(engine);
    let adapter: DatabaseAdapter<'introspect'> | null = null;
    try {
      // AdapterProvider.create() receives the config and owns the dial.
      adapter = await provider.create({ role: 'introspect', ...target, ...this.#pool });
      const test: TestResult = await adapter.test();
      if (test.ok) this.#loginWorked(dsn);
      else this.#noteLogin(dsn, test.error);
      if (!test.ok) {
        return {
          ok: false,
          latencyMs: test.latencyMs,
          serverVersion: test.serverVersion,
          readOnly: !test.canWrite,
          capabilities: null,
          error:
            test.error === undefined
              ? { code: 'UNKNOWN', message: 'connection test failed', hint: null }
              : { code: test.error.code, message: test.error.message, hint: test.error.hint },
        };
      }
      const capabilities = await adapter.probeCapabilities();
      return {
        ok: true,
        latencyMs: test.latencyMs,
        serverVersion: test.serverVersion ?? capabilities.serverVersion,
        readOnly: capabilities.currentRole.readOnly || !capabilities.privileges.canWrite,
        capabilities,
        error: null,
      };
    } catch (error) {
      if (error instanceof AdapterError) {
        this.#noteLogin(dsn, error);
        return {
          ok: false,
          latencyMs: 0,
          serverVersion: null,
          readOnly: false,
          capabilities: null,
          error: { code: error.code, message: error.message, hint: error.hint },
        };
      }
      throw error;
    } finally {
      await adapter?.close().catch(() => undefined);
    }
  }

  /**
   * Does Adminium's own meta store live in THIS connection's database?
   *
   * The condition that makes the `adminium_` namespace reachable through a
   * source connection, and therefore the condition the schema-authoring
   * refusal turns on (`META_NAMESPACE`). Public because the DDL validator
   * needs the same answer `enforceMetaPlacement` derives below, and
   * re-deriving it from a second copy of the DSN parsing is how the two
   * would eventually disagree.
   */
  metaSharesDatabaseWith(dataDsn: string | null): boolean {
    if (this.#metaDsn === null || dataDsn === null) return false;
    return sameDatabase(this.#metaDsn, dataDsn);
  }

  /**
   * The placement rule, re-validated server-side: same-db meta
   * placement is impossible against a read-only or DDL-less data role.
   */
  enforceMetaPlacement(dataDsn: string, probe: ConnectionTestSummary): void {
    if (this.#metaDsn === null) return;
    if (!sameDatabase(this.#metaDsn, dataDsn)) return;
    const privileges = probe.capabilities?.privileges;
    const canWrite = privileges?.canWrite ?? !probe.readOnly;
    const canDDL = privileges?.canDDL ?? false;
    if (!canWrite || !canDDL) {
      throw new MetaPlacementError(
        canWrite
          ? 'This role cannot run DDL — Adminium migrations need CREATE TABLE. Choose a separate database for Adminium’s own tables.'
          : 'Your role is read-only — Adminium never writes to this database. Choose a separate database for Adminium’s own tables.',
        { placement: 'same-db', canWrite, canDDL },
      );
    }
  }

  /**
   * PRE-FLIGHT, run before the first migration touches the meta store: refuse a
   * database that already holds `adminium_*` tables Adminium did not create.
   *
   * WHY IT IS NOT THE MIGRATOR'S JOB. `applyMigrations` is up-only and
   * append-only. Pointed at a database that already has, say, an unrelated
   * `adminium_users`, it applies 0001…000N fine and then dies on one `CREATE
   * TABLE` with whatever the driver says — `relation "adminium_users" already
   * exists` — having already created a dozen tables in a database that was
   * never meant to hold them. There is no down migration to undo that, so the
   * operator's only exit is cleaning up by hand. The refusal has to happen
   * while the database is still untouched.
   *
   * THE DISCRIMINATOR IS THE LEDGER, AND ONLY THE LEDGER. "Some `adminium_*`
   * tables are here" cannot distinguish a foreign install from OUR install on
   * every upgrade after the first — which is the common case, and the one this
   * check must never fire on. `adminium_migrations` is created by nothing but
   * the migrator's own `ensureLedger`, so:
   *
   *  - no `adminium_*` tables at all  → a fresh database. Proceed.
   *  - `adminium_migrations` present  → OURS. Proceed, whatever else is there:
   *    an upgrade, a re-run, or a MySQL boot that crashed part-way through the
   *    first migration (no transactional DDL there, so tables can outlive a
   *    failed run and the retry must be allowed through).
   *  - tables but NO ledger           → somebody else's `adminium_*` namespace.
   *    Refuse, and name them.
   *
   * Cheap enough to run on every boot: one introspection round-trip, no rows.
   * Kysely's introspector is the portable spelling of "list the tables" across
   * all three meta dialects; on PostgreSQL it spans every non-system SCHEMA in
   * the database, so a foreign `adminium_*` table parked in a second schema
   * refuses too. Conservative in the right direction — the message names the
   * tables, so the answer is visible rather than guessed at.
   */
  async assertMetaPrefixAvailable(): Promise<void> {
    const tables = await this.#meta.db.introspection.getTables();
    const names = tables
      .map((table) => table.name)
      .filter((name) => name.toLowerCase().startsWith(META_TABLE_PREFIX))
      .sort();
    if (names.length === 0) return;
    if (names.some((name) => name.toLowerCase() === META_LEDGER_TABLE)) return;

    // The DSN is masked: this message reaches stderr, container logs and log
    // shippers, and the meta DSN carries a password (`maskDsn` drops it).
    const where = maskDsn(this.#metaDsn);
    throw new MetaPrefixCollisionError(
      `The meta store already contains ${String(names.length)} table(s) named "${META_TABLE_PREFIX}…" ` +
        `that Adminium did not create: ${names.join(', ')}. ` +
        'Adminium owns the entire "adminium_" table namespace in its own store, and its migrations ' +
        `would collide with these — no "${META_LEDGER_TABLE}" ledger is present, so they are not ours. ` +
        'Either point ADMINIUM_META_URL at a separate database, or drop/rename those tables.',
      { tables: names, metaDsn: where, ledger: META_LEDGER_TABLE },
    );
  }

  async mustFind(connectionId: string): Promise<Connection> {
    // Asked for every row a long save tells of: a pause made meanwhile is heard within a second (`keptRead`).
    const connection = await keptRead(this.#meta, ['adminium_connections'], `connection:${connectionId}`, () => this.connections.findById(connectionId));
    if (connection === null) {
      throw new NotFoundError('Connection not found.', { connectionId });
    }
    return connection;
  }

  /**
   * The paused-source refusal (meta wave 0019).
   *
   * Every path that would TOUCH the source database goes through it —
   * {@link data}, {@link dataAdapter}, {@link introspectAdapter} — because a
   * pause that only greys out buttons in Studio is not a pause: scheduled
   * reports, export/import jobs, quick search, widget refreshes and the public
   * API all reach the source without a person in the loop, and none of them
   * would ever see that UI.
   *
   * Callers holding the row already (route handlers that just did `mustFind`)
   * pass it in; the rest let the manager load it. `mustFind` itself does NOT
   * refuse — Studio has to be able to read, rename and RESUME a paused
   * connection, and a find that threw would lock the door from the inside.
   */
  assertEnabled(connection: Connection): void {
    if (connection.disabled) {
      throw new ConnectionDisabledError(connection.id, connection.name);
    }
  }

  /**
   * Short-lived introspect-role adapter for one run. The caller owns the
   * lifecycle and must `close()` it (runIntrospection does).
   */
  async introspectAdapter(connectionId: string): Promise<DatabaseAdapter<'introspect'>> {
    const connection = await this.mustFind(connectionId);
    this.assertEnabled(connection);
    if (connection.sourceKind !== 'dsn') {
      throw new ValidationFailedError('Schema-file connections have no live database to introspect.', {
        connectionId,
      });
    }
    const dsns = await this.connections.getDsns(connectionId);
    if (dsns?.introspectDsn == null) {
      throw new ValidationFailedError('Connection has no introspect DSN.', { connectionId });
    }
    const target = await this.#dialConfig(dsns.introspectDsn, connection.engine);
    const provider = this.provider(connection.engine);
    return this.#create(dsns.introspectDsn, () => provider.create({ role: 'introspect', ...target, ...this.#pool }));
  }

  /**
   * Short-lived DATA-role adapter for one run — the symmetric twin of
   * {@link introspectAdapter}, and the only way to reach the adapter methods
   * that need row access (`collectTableStats`). The caller owns the lifecycle
   * and must `close()` it. Deliberately NOT pooled alongside {@link data}:
   * that handle is a long-lived Kysely for CRUD serving, whereas this is
   * opened for one statistics pass and released.
   *
   * The DATA role, not introspect: the introspect role is schema-only by
   * design, so aggregates collected over it would fail on permissions.
   */
  async dataAdapter(connectionId: string): Promise<DatabaseAdapter<'data'>> {
    const connection = await this.mustFind(connectionId);
    this.assertEnabled(connection);
    if (connection.sourceKind !== 'dsn') {
      throw new ValidationFailedError('Schema-file connections have no live database to read.', {
        connectionId,
      });
    }
    const dsns = await this.connections.getDsns(connectionId);
    if (dsns?.dataDsn == null) {
      throw new ValidationFailedError('Connection has no data DSN.', { connectionId });
    }
    const target = await this.#dialConfig(dsns.dataDsn, connection.engine);
    const provider = this.provider(connection.engine);
    return this.#create(dsns.dataDsn, () => provider.create({ role: 'data', ...target, ...this.#pool }));
  }

  /** A one-connection data-role adapter for the grants probe: one more connection, briefly, once a minute. */
  async #privilegeAdapter(connectionId: string): Promise<DatabaseAdapter<'data'>> {
    const dsns = await this.connections.getDsns(connectionId);
    if (dsns?.dataDsn == null) throw new ValidationFailedError('Connection has no data DSN.', { connectionId });
    const connection = await this.mustFind(connectionId);
    this.assertEnabled(connection);
    const target = await this.#dialConfig(dsns.dataDsn, connection.engine);
    return this.provider(connection.engine).create({ role: 'data', ...target, poolMax: 1 });
  }

  /**
   * Pooled data handle (dynamic Kysely over the data DSN); lazy + cached.
   *
   * Accepts an already-loaded row so the request paths that just called
   * {@link mustFind} — `routes/data`, the CRUD hot path — do not read the same
   * primary key twice. Callers that only hold an id pass the id.
   *
   * The paused check runs on EVERY call, ahead of the cache, and that ordering
   * is the point. The pool is process-local; a pause is a row in the meta
   * store. Checking only on a cold open would leave a warm handle in a second
   * server process happily serving a source somebody switched off — and would
   * make the pause's meaning depend on which worker answered the request.
   */
  async data(connection: string | Connection): Promise<DataHandle> {
    const row = typeof connection === 'string' ? await this.mustFind(connection) : connection;
    this.assertEnabled(row);
    const cached = this.#dataHandles.get(row.id);
    if (cached !== undefined) return cached;
    const pending = this.#openDataHandle(row);
    this.#dataHandles.set(row.id, pending);
    try {
      return await pending;
    } catch (error) {
      this.#dataHandles.delete(row.id);
      throw error;
    }
  }

  async #openDataHandle(connection: Connection): Promise<DataHandle> {
    const connectionId = connection.id;
    const dsns = await this.connections.getDsns(connectionId);
    if (dsns?.dataDsn == null) {
      throw new ValidationFailedError('Connection has no data DSN.', { connectionId });
    }
    const target = await this.#dialConfig(dsns.dataDsn, connection.engine);
    const provider = this.provider(connection.engine);
    const engine = await provider.createQueryEngine({ role: 'data', ...target, ...this.#pool });
    // The engine package types the dialect opaquely; the server (which owns
    // the kysely dependency) casts at this composition boundary.
    const watch = this.#watch;
    const { dataDsn } = dsns;
    const demo = this.#demo;
    // A visitor's copy holds the store and the app's rows together, so a source elsewhere would be one all visitors share.
    if (demo !== undefined && !this.metaSharesDatabaseWith(dataDsn)) {
      throw new ValidationFailedError('A demo reads only the database it keeps its own data in.', { connectionId });
    }
    const dialect =
      demo === undefined
        ? (engine.dialect as KyselyDialect)
        : demo.dialect(engine.dialect as KyselyDialect, async (to) => {
            const own = await this.#dialConfig(dsnFor(dataDsn, to), connection.engine);
            return (await provider.createQueryEngine({ role: 'data', ...own, ...this.#pool })).dialect as KyselyDialect;
          });
    const held = watch === null ? dialect : holdingDialect(dialect, connectionId, watch);
    const commits = this.#commitsOn(connectionId);
    const db = new Kysely<SourceDatabase>({ dialect: committingDialect(held, commits) });
    registerCommitWatch(db, commits);
    if (watch !== null) {
      registerWriteHold(db, { held: () => watch.held(connectionId), settle: () => watch.settle(connectionId) });
      // A new handle (a restart, a resume, a changed connection string): measured again before anything is added.
      watch.opened(connectionId);
    }
    // `connection.engine` is validated against DIALECTS at connection create.
    return { db, engine, dialect: connection.engine as Dialect };
  }

  /**
   * What the DATA role may do to each table (`connections/privileges.ts`), read
   * through a short-lived data-role adapter and trusted for a minute — long
   * enough that a burst of writes asks once, short enough that a GRANT is seen
   * without a restart. Null when nobody can say: a schema-file connection, an
   * adapter without the probe, or a probe that failed.
   */
  async tablePrivileges(connection: Connection): Promise<TablePrivilegeMap | null> {
    const cached = this.#privileges.get(connection.id);
    if (cached !== undefined && Date.now() - cached.at < PRIVILEGES_TTL_MS) return cached.rights;
    const rights = this.#readPrivileges(connection);
    this.#privileges.set(connection.id, { at: Date.now(), rights });
    return rights;
  }

  /** {@link tablePrivileges} by id, answered from the cache without a meta read while it is fresh. */
  async tablePrivilegesById(connectionId: string): Promise<TablePrivilegeMap | null> {
    const cached = this.#privileges.get(connectionId);
    if (cached !== undefined && Date.now() - cached.at < PRIVILEGES_TTL_MS) return cached.rights;
    const row = await this.connections.findById(connectionId);
    return row === null ? null : this.tablePrivileges(row);
  }

  /**
   * What is already known, never waiting on the source database: the cached
   * rights (stale ones too), or null. A missing or stale entry is read in the
   * background for the next ask. For a page load, whose answer only decides
   * which buttons to draw — the write itself is checked on the way in.
   */
  knownTablePrivileges(connection: Connection): Promise<TablePrivilegeMap | null> {
    const cached = this.#privileges.get(connection.id);
    if (cached === undefined || Date.now() - cached.at >= PRIVILEGES_TTL_MS) {
      void this.tablePrivileges(connection);
    }
    if (cached === undefined) return Promise.resolve(null);
    // A read still in flight is not waited for either.
    return Promise.race([cached.rights, Promise.resolve(null)]);
  }

  async #readPrivileges(connection: Connection): Promise<TablePrivilegeMap | null> {
    if (connection.sourceKind !== 'dsn') return null;
    let adapter: DatabaseAdapter<'data'> | undefined;
    try {
      adapter = await this.#privilegeAdapter(connection.id);
      const probe = adapter.probeTablePrivileges;
      if (probe === undefined) return null;
      // A source that stops answering must not hold a write for the OS's
      // connect timeout: past the budget the rights are unknown.
      const timeout = new Promise<null>((resolve) => {
        setTimeout(() => {
          resolve(null);
        }, PRIVILEGES_PROBE_TIMEOUT_MS).unref();
      });
      return await Promise.race([probe.call(adapter), timeout]);
    } catch {
      // Unknown refuses nothing; the database still does.
      return null;
    } finally {
      try {
        await adapter?.close();
      } catch {
        // Already released; a failed close must not fail the write that asked.
      }
    }
  }

  /** Tear down a connection's pooled handles (connection delete / DSN change). */
  async dispose(connectionId: string): Promise<void> {
    this.#privileges.delete(connectionId);
    const pending = this.#dataHandles.get(connectionId);
    this.#dataHandles.delete(connectionId);
    if (pending === undefined) return;
    let handle: DataHandle;
    try {
      handle = await pending;
    } catch {
      return; // pool never opened — nothing to release
    }
    // Kysely.destroy() and QueryEngine.destroy() may share one pool — treat
    // a double-close as already-released.
    await handle.db.destroy().catch(() => undefined);
    await handle.engine.destroy().catch(() => undefined);
  }

  /** Graceful shutdown: release every pooled data handle. */
  async disposeAll(): Promise<void> {
    const ids = [...this.#dataHandles.keys()];
    await Promise.all(ids.map(async (id) => this.dispose(id)));
  }
}

// SPDX-License-Identifier: MIT
/**
 * `createQueryEngine()` — the Kysely dialect factory for the pooled data
 * connection (`QueryEngine`).
 *
 * `@adminium/engine` does not depend on `kysely`, so `QueryEngine.dialect`
 * is typed opaquely there; `@adminium/server` casts it to `kysely.Dialect`
 * at the composition boundary. This package owns the concrete dependency.
 */
import { PostgresDialect, type PostgresDialectConfig } from 'kysely';
import pg from 'pg';

import { type DataConnectionConfig, type QueryEngine } from '@adminium/engine/adapter';

import {
  PG_MAX_IDENTIFIER_LENGTH,
  postgresSerializers,
  quoteIdentifier,
} from './serialization.js';
import { endpointOf, pgEndpointConfig, type PgEndpointConfig } from './client-config.js';
import { buildSessionSettings, dataLockTimeoutMs, DATES_AS_TEXT, isOwnersLockWait, isPoolerStartupRejection, isTimeZoneRefusal, optionsNameLockTimeout, optionsNameTimeZone, processTimeZone } from './session.js';

const DEFAULT_DATA_POOL_MAX = 10;
const DEFAULT_STATEMENT_TIMEOUT_MS = 15_000;

/**
 * Build the CRUD query port for a data-role connection. Accepts a DSN string
 * or the role-branded config (its `endpoint`, or a `dsn`). The pool is lazy —
 * no connection is opened until the first query — and `destroy()` tears it
 * down idempotently.
 */
export function createQueryEngine(config: DataConnectionConfig | string): QueryEngine {
  const endpoint = pgEndpointConfig(endpointOf(typeof config === 'string' ? { dsn: config } : config, 'postgres query engine requires'));
  const poolMax = typeof config === 'string' ? undefined : config.poolMax;

  // The statement budget, on the pool that reads ROWS — the one place it was
  // missing. The adapter's pools have carried it since M3; this one was built
  // bare, so a runaway CRUD query had no server-side bound at all: no
  // `statement_timeout`, nothing to stop a bad filter from scanning until the
  // client gave up. `buildSessionSettings(_, false)` is the same call the
  // adapter's data role makes, so the two cannot drift apart.
  //
  // `SET LOCAL` is NOT available as the pooler fallback here. Kysely speaks the
  // extended query protocol, one statement per Parse, so there is no
  // multi-statement message to hide a prelude in — the trick `PostgresAdapter`
  // uses does not transfer. `query_timeout` is not a substitute either:
  // measured against a real server it abandons the client's wait and leaves the
  // backend running, which is the opposite of the guarantee wanted.
  //
  // So on a transaction pooler this pool keeps working, without a server-side
  // budget, exactly as it did before. Every mechanism that would impose one
  // there (a session-level `SET` on a checkout) leaks the setting onto whatever
  // backend the pooler hands the next tenant, which is precisely what
  // refuses to do. Direct endpoints — every non-pooled host, plus session
  // poolers — get the budget.
  const statementTimeoutMs = Math.floor(
    (typeof config === 'string' ? undefined : config.statementTimeoutMs) ??
      DEFAULT_STATEMENT_TIMEOUT_MS,
  );
  // Fields, never a connection string: every pool this engine builds (the
  // first, and each downgrade below) dials the same checked address.
  const base = { ...endpoint.config, max: poolMax ?? DEFAULT_DATA_POOL_MAX };
  const dsnOptions = endpoint.options;
  /** Ours last, so a `-c statement_timeout` in the DSN loses to the budget. */
  const compose = (ours: string): string =>
    [dsnOptions, ours === '' ? null : ours].filter((part) => part !== null).join(' ');

  // A wait for a lock ends before the statement's budget does, so it is told apart from a slow statement.
  // The DSN's own word on it stands; so does one the owner set on the role, the database or the server, which is
  // asked for once, before the first connection is handed out (`settleLockWait`).
  const lockWait = optionsNameLockTimeout(dsnOptions) ? null : dataLockTimeoutMs(statementTimeoutMs);
  let lockTimeoutMs: number | null = null;
  // The session keeps this process's clock (`processTimeZone`): what a column's own `now` default fills, and how a zone-less time is read.
  // A zone the DSN's own options name is the operator's word, and stands.
  let zone = optionsNameTimeZone(dsnOptions) ? null : processTimeZone();
  const settings = (): string => buildSessionSettings(statementTimeoutMs, false, zone, lockTimeoutMs).startupOptions;
  let ourOptions = settings();
  let pool = buildDataPool(base, compose(ourOptions));
  let ended = false;

  /** The pool built anew with other options of ours; the one before is ended once what it handed out is back. */
  let swapped: Promise<void> | null = null;
  const swap = async (options: string): Promise<void> => {
    const stale = pool;
    ourOptions = options;
    pool = buildDataPool(base, compose(ourOptions));
    swapped = stale.end().catch(() => undefined);
    await swapped;
  };

  /**
   * A connection, whatever of our options the other end takes. Each refusal
   * takes one thing away, so this ends: the zone a server too old does not
   * know; then, at a pooler, the wait for a lock (one set up to let
   * `statement_timeout` through refuses it), then all of ours.
   */
  const checkOut = async (): Promise<pg.PoolClient> => {
    // Which pool this attempt used, so a refusal can be attributed. Comparing
    // against `pool` afterwards is what separates "the pool I used still
    // carries our options, downgrade it" from "somebody already rebuilt while
    // I was connecting, just use theirs" — the second case is a concurrent
    // checkout, and treating it as unfixable failed those queries outright.
    const used = pool;
    try {
      return await used.connect();
    } catch (error) {
      const zoneRefused = zone !== null && ourOptions !== '' && isTimeZoneRefusal(error);
      if (!zoneRefused && !isPoolerStartupRejection(error)) throw error;
      if (used !== pool) {
        if (swapped !== null) await swapped;
        return checkOut();
      }
      // Only ours can be dropped; an `options=` the operator put in the DSN
      // stays, exactly as on the adapter's pool, so their setting is never
      // discarded behind their back. Nothing of ours left means the refusal is
      // not this layer's to fix.
      if (ourOptions === '') throw error;
      if (zoneRefused) {
        // The same pool without the zone, and the session keeps the server's own.
        zone = null;
        await swap(settings());
      } else if (lockTimeoutMs !== null) {
        lockTimeoutMs = null;
        await swap(settings());
      } else {
        await swap('');
      }
      return checkOut();
    }
  };

  /**
   * Whether a wait is ours to set. Ours goes with the start of a connection,
   * which beats what `ALTER ROLE … SET lock_timeout` says: an owner who keeps
   * Adminium from queueing behind their own work would wait longer, untold. So
   * a first connection goes without it and says where the setting comes from.
   */
  const settleLockWait = async (wait: number): Promise<void> => {
    const client = await checkOut();
    let owners = false;
    try {
      const { rows } = await client.query<{ setting: string; source: string }>("SELECT setting, source FROM pg_catalog.pg_settings WHERE name = 'lock_timeout'");
      owners = isOwnersLockWait(rows[0]);
    } catch {
      // Not answered: ours, as where nobody set one.
    } finally {
      client.release();
    }
    if (owners || ended || ourOptions === '') return;
    lockTimeoutMs = wait;
    await swap(settings());
  };

  /**
   * What kysely actually holds: a facade that can swap the pool underneath it.
   *
   * The dialect only ever calls `connect()` and `end()`, and the pooler refusal
   * lands inside `connect()` — so this is where the one-time downgrade belongs.
   * Handing kysely the raw pool instead would make the refusal a hard failure
   * and stop Adminium reading rows from a Neon database at all.
   */
  let settled: Promise<void> | null = null;
  const facade = {
    get Client(): unknown {
      return (pool as unknown as { Client?: unknown }).Client;
    },
    async connect(): Promise<unknown> {
      if (lockWait !== null) {
        settled ??= settleLockWait(lockWait).catch((error: unknown) => {
          // No connection was to be had: the next one asks again.
          settled = null;
          throw error;
        });
        await settled;
      }
      return checkOut();
    },
    async end(): Promise<void> {
      ended = true;
      await pool.end();
    },
  };

  // Structural cast: kysely's `PostgresPool` narrows `QueryResult.command`
  // to a command-name union while `pg` types it as `string`. The runtime
  // shapes are identical (kysely's own docs pass a `pg.Pool` here), and the
  // dialect crosses the `QueryEngine` boundary as `unknown` anyway.
  const kyselyPool = facade as unknown as PostgresDialectConfig['pool'];

  let destroyed = false;
  return {
    dialect: new PostgresDialect({ pool: kyselyPool }),
    identifiers: { quote: quoteIdentifier, maxLength: PG_MAX_IDENTIFIER_LENGTH },
    serializers: postgresSerializers,
    async destroy(): Promise<void> {
      if (destroyed) return;
      destroyed = true;
      await facade.end();
    },
  };
}

/**
 * One data pool, with the pool-level 'error' guard every long-lived pool needs.
 *
 * `pg` emits 'error' on the POOL when a client dies while idle in it (nobody is
 * awaiting a query, so there is no promise to reject). An EventEmitter 'error'
 * with no listener is rethrown as an uncaught exception, so a Postgres-side
 * termination of an idle connection — failover, a restart, an admin
 * `pg_terminate_backend`, `DROP DATABASE ... WITH (FORCE)`, or a server idle
 * timeout — would take the whole Node process down rather than being retried on
 * the next checkout. Every one of those is routine operational life for a data
 * pool, and the pool recovers on its own: the dead client is discarded and the
 * next `connect()` opens a fresh one.
 *
 * Found by the M7 Wave 4 verification pass: apps/server's crud.test.ts drops its
 * test database WITH (FORCE) in `afterAll`, which terminates any client still
 * closing (57P01). That surfaced as a *rare* unhandled error failing the whole
 * `pnpm test` run — the harness merely reproduced, under load, what a production
 * failover does on purpose.
 *
 * That guard alone covered only IDLE clients. A checked-out client reports its
 * death on itself: pg-pool detaches its listener for the checkout and kysely
 * never attaches one. So a network failure under a running statement, between
 * two statements of a transaction, or on a dead client handed out before the
 * pool noticed still crashed the process (query-engine.live.test.ts). Each
 * client therefore gets one listener of its own on its first connect. The
 * statement it was running rejects with the same error, which is where that
 * error is reported.
 */
function buildDataPool(
  base: PgEndpointConfig & { max: number },
  options: string,
): pg.Pool {
  const pool = new pg.Pool({ ...base, types: DATES_AS_TEXT, ...(options === '' ? {} : { options }) });
  pool.on('error', () => {
    /* mapped when the next query fails */
  });
  pool.on('connect', (client) => {
    client.on('error', () => {
      /* the statement it was running rejects with it */
    });
  });
  return pool;
}

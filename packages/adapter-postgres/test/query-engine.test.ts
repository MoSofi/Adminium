// SPDX-License-Identifier: MIT
/**
 * `createQueryEngine()` pool wiring — the guards that do not need a live server.
 *
 * The live CRUD behaviour is covered by `adapter.live.test.ts`; this suite pins
 * the pool's ERROR CONTRACT, which a live test cannot reach without terminating
 * backends out from under itself.
 */
import { EventEmitter } from 'node:events';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Every pool the module under test constructs, in construction order. */
const pools: FakePool[] = [];

/** The startup options a pooler refuses, and what the server says of its `lock_timeout` on a session we set none on. */
let refuse: RegExp | null = null;
let lockWait: { setting: string; source: string } | null = null;

class FakePool extends EventEmitter {
  ended = false;
  connects = 0;
  /** Thrown by the next `connect()` only, so a retry can succeed. */
  failNextConnect: Error | null = null;
  constructor(readonly options: { connectionString?: string; max?: number; options?: string }) {
    super();
    pools.push(this);
  }
  async connect(): Promise<unknown> {
    this.connects += 1;
    if (refuse?.test(this.options.options ?? '') === true) throw poolerRefusal();
    const failure = this.failNextConnect;
    if (failure !== null) {
      this.failNextConnect = null;
      throw failure;
    }
    return { query: async () => ({ rows: lockWait === null ? [] : [lockWait] }), release: () => undefined };
  }
  async end(): Promise<void> {
    this.ended = true;
  }
}

/** The pooler's refusal, in the wording Neon actually sends. */
function poolerRefusal(): Error {
  return Object.assign(
    new Error('unsupported startup parameter in options: statement_timeout'),
    { code: '08P01' },
  );
}

/**
 * Reach the facade `createQueryEngine` hands kysely.
 *
 * The downgrade lives in its `connect()`, and the dialect's driver is the only
 * caller — so driving the driver is what actually exercises it. Asserting on the
 * constructed pool options alone would miss the rebuild entirely.
 */
async function acquireVia(engine: { dialect: unknown }): Promise<unknown> {
  const driver = (
    engine.dialect as {
      createDriver(): { init(): Promise<void>; acquireConnection(): Promise<unknown> };
    }
  ).createDriver();
  await driver.init();
  return driver.acquireConnection();
}

vi.mock('pg', () => ({ default: { Pool: FakePool } }));

const { createQueryEngine } = await import('../src/query-engine.js');
const { dataLockTimeoutMs, processTimeZone } = await import('../src/session.js');

/** Our startup options as the pool gets them: each session in this process's zone, after the budget. */
const ZONE = processTimeZone();
const ours = (options: string): string => (ZONE === null ? options : `${options} -c TimeZone=${ZONE}`);

const DSN = 'postgres://user:pw@127.0.0.1:5432/db';

describe('createQueryEngine pool error contract', () => {
  beforeEach(() => {
    pools.length = 0;
    lockWait = { setting: '0', source: 'default' };
  });

  /**
   * THE REGRESSION THIS FILE EXISTS FOR.
   *
   * `pg` emits 'error' on the POOL when a client dies while idle — no query is
   * in flight, so there is no promise to reject. Node rethrows an 'error' event
   * with no listener as an uncaught exception, so without this handler a routine
   * Postgres-side termination (failover, restart, `pg_terminate_backend`, an
   * idle timeout, or `DROP DATABASE ... WITH (FORCE)`) takes the whole process
   * down instead of being retried on the next checkout.
   *
   * `createAdapter`'s pool in ../src/index.ts has always carried this guard;
   * this pool was missing it until the M7 Wave 4 verification pass, where it
   * showed up as a rare unhandled error failing the entire `pnpm test` run.
   */
  it('attaches an error listener so a dead idle client never crashes the process', () => {
    createQueryEngine(DSN);
    const pool = pools.at(0);
    expect(pool).toBeDefined();
    expect(pool!.listenerCount('error')).toBeGreaterThan(0);
  });

  it('swallows an idle-client error rather than rethrowing it', () => {
    createQueryEngine(DSN);
    const pool = pools.at(0)!;
    // An EventEmitter with a listener returns true and does NOT throw; the same
    // emit against an unguarded pool is what took the process down.
    const terminated = Object.assign(new Error('terminating connection due to administrator command'), {
      code: '57P01',
    });
    expect(() => pool.emit('error', terminated)).not.toThrow();
    expect(pool.emit('error', terminated)).toBe(true);
  });

  it('gives every client its own error listener, for a death while checked out', () => {
    // The pool guard above never hears a checked-out client: pg-pool detaches
    // its listener for the checkout, so the error fires on the client alone.
    // query-engine.live.test.ts shows the crash against a real server.
    createQueryEngine(DSN);
    const pool = pools.at(0)!;
    const client = new EventEmitter();
    pool.emit('connect', client);

    const reset = Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' });
    expect(() => client.emit('error', reset)).not.toThrow();
  });

  describe('the statement budget on the pool that reads rows', () => {
    // This pool was built bare while the adapter's carried rails since
    // M3, so a runaway CRUD query had no server-side bound at all.
    it('sends the data role’s session settings', async () => {
      await acquireVia(createQueryEngine({ role: 'data', dsn: DSN } as never));
      expect(pools.at(-1)!.options.options).toBe(ours('-c statement_timeout=15000 -c lock_timeout=10000'));
    });

    it('honours an explicit statementTimeoutMs, floored', async () => {
      await acquireVia(createQueryEngine({ role: 'data', dsn: DSN, statementTimeoutMs: 2500.9 } as never));
      expect(pools.at(-1)!.options.options).toBe(ours('-c statement_timeout=2500 -c lock_timeout=1666'));
    });

    it('carries no introspect-only limits — it is a data connection', async () => {
      await acquireVia(createQueryEngine(DSN));
      const options = String(pools.at(-1)!.options.options);
      expect(options).not.toContain('lock_timeout=2s');
      expect(options).not.toContain('idle_in_transaction_session_timeout');
    });

    it('appends ours after an `options=` in the DSN, and strips it from the string', async () => {
      const dsn = `${DSN}?options=${encodeURIComponent('-c search_path=reporting')}`;
      await acquireVia(createQueryEngine({ role: 'data', dsn } as never));
      expect(pools.at(-1)!.options.connectionString).toBeUndefined();
      expect(pools.at(-1)!.options).toMatchObject({ host: '127.0.0.1', database: 'db' });
      expect(pools.at(-1)!.options.options).toBe(
        ours('-c search_path=reporting -c statement_timeout=15000 -c lock_timeout=10000'),
      );
    });
  });

  describe('the wait for a lock', () => {
    it.each(['-c lock_timeout=3s', '--lock-timeout=500 -c search_path=reporting', '-clock_timeout=0'])("keeps a wait the DSN's own options name (%s), and adds none over it", async (own) => {
      await acquireVia(createQueryEngine(`${DSN}?options=${encodeURIComponent(own)}`));
      // Known from the DSN: the server is not asked.
      expect(pools).toHaveLength(1);
      const options = String(pools.at(0)!.options.options);
      expect(options.startsWith(own)).toBe(true);
      expect(options.match(/lock[_-]timeout/g)).toHaveLength(1);
      expect(options).toContain('-c statement_timeout=15000');
    });

    it.each([
      ['the role', { setting: '2000', source: 'user' }],
      ['the database', { setting: '2000', source: 'database' }],
      ['the role, to wait as long as it takes', { setting: '0', source: 'user' }],
      ['the server', { setting: '4000', source: 'configuration file' }],
    ])('keeps a wait the owner set on %s', async (_where, row) => {
      lockWait = row;
      await acquireVia(createQueryEngine(DSN));
      expect(pools).toHaveLength(1);
      expect(String(pools.at(0)!.options.options)).not.toContain('lock_timeout');
    });

    it.each([
      ['nobody set one', { setting: '0', source: 'default' }],
      ['the server only writes its default out', { setting: '0', source: 'configuration file' }],
      ['the server does not say', null],
    ])('sets its own where %s, asking once for all connections', async (_when, row) => {
      lockWait = row;
      const engine = createQueryEngine(DSN);
      await Promise.all([acquireVia(engine), acquireVia(engine)]);
      await acquireVia(engine);
      expect(pools).toHaveLength(2);
      expect(pools.at(0)!).toMatchObject({ connects: 1, ended: true });
      expect(pools.at(1)!.options.options).toBe(ours('-c statement_timeout=15000 -c lock_timeout=10000'));
    });

    it('asks again when the first connection could not be made', async () => {
      const engine = createQueryEngine(DSN);
      pools.at(0)!.failNextConnect = Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
      await expect(acquireVia(engine)).rejects.toThrow(/ECONNREFUSED/);
      await acquireVia(engine);
      expect(String(pools.at(-1)!.options.options)).toContain('lock_timeout=10000');
    });

    it('is the first to go where a pooler refuses it, and the budget and the zone stay', async () => {
      refuse = /lock_timeout/;
      await acquireVia(createQueryEngine(DSN));
      refuse = null;
      expect(pools.at(-1)!.options.options).toBe(ours('-c statement_timeout=15000'));
    });

    it('is always shorter than the statement budget', () => {
      for (const budget of [1, 2, 900, 5_000, 15_000, 300_000]) expect(dataLockTimeoutMs(budget)).toBeLessThanOrEqual(Math.max(1, budget - 1));
      expect(dataLockTimeoutMs(300_000)).toBe(10_000);
      // No budget at all: the wait still ends.
      expect(dataLockTimeoutMs(0)).toBe(10_000);
    });
  });

  describe("the session's zone", () => {
    it('puts every session in this process\'s zone, the clock a `timestamp` column keeps', () => {
      expect(ZONE).not.toBeNull();
      createQueryEngine(DSN);
      expect(String(pools.at(0)!.options.options)).toContain(`-c TimeZone=${ZONE!}`);
    });

    it.each(['-c TimeZone=UTC', '-c timezone=America/New_York -c search_path=reporting', '--TimeZone=UTC'])('keeps a zone the DSN\'s own options name (%s), and adds none over it', (own) => {
      createQueryEngine(`${DSN}?options=${encodeURIComponent(own)}`);
      const options = String(pools.at(0)!.options.options);
      expect(options.startsWith(own)).toBe(true);
      expect(options.match(/timezone/gi)).toHaveLength(1);
      expect(options).toContain('-c statement_timeout=15000');
    });

    it('still adds the process zone when the DSN\'s options name another setting only', () => {
      createQueryEngine(`${DSN}?options=${encodeURIComponent('-c search_path=reporting')}`);
      expect(String(pools.at(0)!.options.options)).toContain(`-c TimeZone=${ZONE!}`);
    });

    it('drops only the zone when the server does not know its name, and keeps the budget', async () => {
      const engine = createQueryEngine(DSN);
      pools.at(0)!.failNextConnect = Object.assign(new Error(`invalid value for parameter "TimeZone": "${ZONE!}"`), { code: '22023' });

      await expect(acquireVia(engine)).resolves.toBeDefined();

      expect(pools.at(0)!.ended).toBe(true);
      expect(pools.at(1)!.options.options).toBe('-c statement_timeout=15000');
      // Asked then, the wait for a lock joins it, and the zone stays away.
      expect(pools.at(-1)!.options.options).toBe('-c statement_timeout=15000 -c lock_timeout=10000');
    });
  });

  describe('the pooler downgrade', () => {
    it('rebuilds without our options and still hands back a connection', async () => {
      // Without this the refusal would be a hard failure and Adminium could not
      // read rows from a Neon database at all.
      const engine = createQueryEngine({ role: 'data', dsn: DSN } as never);
      pools.at(0)!.failNextConnect = poolerRefusal();

      await expect(acquireVia(engine)).resolves.toBeDefined();

      expect(pools).toHaveLength(2);
      expect(pools.at(0)!.ended).toBe(true);
      expect(pools.at(1)!.options.options).toBeUndefined();
    });

    it('keeps the operator’s own options while dropping only ours', async () => {
      const dsn = `${DSN}?options=${encodeURIComponent('-c search_path=reporting')}`;
      const engine = createQueryEngine({ role: 'data', dsn } as never);
      pools.at(0)!.failNextConnect = poolerRefusal();

      await acquireVia(engine);

      expect(pools.at(1)!.options.options).toBe('-c search_path=reporting');
    });

    it('does not downgrade on an unrelated connection failure', async () => {
      // A downgrade on the wrong error would silently drop the budget forever.
      const engine = createQueryEngine({ role: 'data', dsn: DSN } as never);
      pools.at(0)!.failNextConnect = Object.assign(new Error('password authentication failed'), {
        code: '28P01',
      });

      await expect(acquireVia(engine)).rejects.toThrow(/password authentication/);
      expect(pools).toHaveLength(1);
    });

    it('rebuilds once for concurrent checkouts, not once each', async () => {
      const engine = createQueryEngine({ role: 'data', dsn: DSN } as never);
      const first = pools.at(0)!;
      // Both waiters see a refusal before either rebuild completes.
      first.connect = async () => {
        first.connects += 1;
        throw poolerRefusal();
      };

      await Promise.all([acquireVia(engine), acquireVia(engine)]);

      expect(pools).toHaveLength(2);
    });

    it('destroy() ends the rebuilt pool, not the discarded one', async () => {
      const engine = createQueryEngine({ role: 'data', dsn: DSN } as never);
      pools.at(0)!.failNextConnect = poolerRefusal();
      await acquireVia(engine);

      await engine.destroy();

      expect(pools.at(1)!.ended).toBe(true);
    });
  });

  it('rejects a missing/empty DSN instead of building an unusable pool', () => {
    expect(() => createQueryEngine('')).toThrow(/requires a DSN/);
    expect(pools).toHaveLength(0);
  });

  it('destroy() ends the pool once and stays idempotent', async () => {
    const engine = createQueryEngine(DSN);
    await engine.destroy();
    await engine.destroy();
    expect(pools.at(0)!.ended).toBe(true);
  });
});

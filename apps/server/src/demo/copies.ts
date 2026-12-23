// SPDX-License-Identifier: MIT
/**
 * The visitors' copies: which cookie has which database, how many there may
 * be, and when each goes.
 *
 * A copy is `CREATE DATABASE … TEMPLATE …`, a few hundred milliseconds. The
 * control table (`demo_visitors`, in `ADMINIUM_DEMO_CONTROL_URL`) is the list
 * that outlives a restart; memory answers each request, so one server runs
 * one demo, and an advisory lock on the control database holds it to that.
 *
 *  - A cookie is 32 random bytes and never names a database; only its SHA-256
 *    is kept.
 *  - A copy goes {@link IDLE_MS} after its last request and {@link LIFE_MS}
 *    after it was made. From then on its cookie is nobody's.
 *  - A copy made by another version of Adminium, or from a template that has
 *    been built again since, does not fit this server: it goes at the start.
 *  - One address makes {@link COPIES_PER_HOUR} an hour. Addresses are kept in
 *    memory for that hour and written nowhere.
 */
import { createHash, randomBytes } from 'node:crypto';

import { AppError } from '../errors.js';
import { rateAddress } from '../public-api/limiter.js';
import type { DemoRouting, Visitor } from './routing.js';

/** A copy goes this long after its last request… */
export const IDLE_MS = 2 * 60 * 60_000;
/** …and this long after it was made, however busy it is. */
export const LIFE_MS = 24 * 60 * 60_000;
export const SWEEP_MS = 60_000;
export const COPIES_PER_HOUR = 5;
/** The largest file a visitor uploads, a picture. */
export const DEMO_UPLOAD_MAX_BYTES = 2 * 1024 * 1024;
/** What a copy may grow by, its files with it, before it takes no more. */
export const COPY_GROWTH_MAX_BYTES = 64 * 1024 * 1024;
const HOUR_MS = 60 * 60_000;
/** A server that is being replaced holds the demo a moment longer: how long a new one waits for it. */
const LOCK_WAIT_MS = 20_000;

/** Every place for a copy is taken. */
export class DemoFullError extends AppError {
  override readonly name = 'DemoFullError';
  constructor() {
    super(503, 'DEMO_FULL', 'This demo is full right now. Try again in a few minutes.');
  }
}

/** This address has made its copies for the hour. */
export class DemoLimitError extends AppError {
  override readonly name = 'DemoLimitError';
  constructor() {
    super(429, 'DEMO_LIMIT', 'Too many demos were started from this network. Try again in an hour.');
  }
}

/** The template is missing or in use: it is being built again. */
export class DemoNotReadyError extends AppError {
  override readonly name = 'DemoNotReadyError';
  constructor() {
    super(503, 'DEMO_NOT_READY', 'This demo is being updated. Try again in a few minutes.');
  }
}

/** This visitor filled their copy: it is read from then on. */
export class DemoSizeError extends AppError {
  override readonly name = 'DemoSizeError';
  constructor() {
    super(403, 'DEMO_SIZE', 'This demo has reached its size, so nothing more can be saved in it.');
  }
}

export interface ControlClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }>;
  release(destroy?: boolean): void;
}
/** The control database, as a `pg` pool is. */
export interface ControlPool {
  query: ControlClient['query'];
  connect(): Promise<ControlClient>;
  end(): Promise<void>;
}

export interface DemoCopiesOptions {
  pool: ControlPool;
  routing: Pick<DemoRouting, 'forget'>;
  template: string;
  version: string;
  maxCopies: number;
  now?: (() => number) | undefined;
  lockWaitMs?: number | undefined;
  maxGrowthBytes?: number | undefined;
  /** The visitors' files on the disk (`demo/files.ts`). */
  files?: { drop(id: string): Promise<void>; keepOnly(ids: ReadonlySet<string>): Promise<void>; bytes(id: string): Promise<number> } | undefined;
  /** Something went wrong in work nobody waits for. */
  onError?: ((error: unknown, what: string) => void) | undefined;
}

interface Copy extends Visitor {
  hash: string;
  madeAt: number;
  usedAt: number;
  /** Used since it was last written down. */
  touched: boolean;
  /** Grown as far as it may ({@link COPY_GROWTH_MAX_BYTES}), when last measured. */
  full: boolean;
}

export interface DemoCopies {
  /** The table made, the demo held, and the copies of an earlier start taken over or dropped. */
  open(): Promise<void>;
  /** Whose cookie this is, and that they are here; null: nobody's, or one that has expired. */
  visitor(cookie: string): Visitor | null;
  /** A new copy for somebody at `address`, with the cookie that opens it. */
  make(address: string): Promise<{ cookie: string; visitor: Visitor }>;
  /** Drop what has expired, and write down who was here. How many went. */
  sweep(): Promise<number>;
  count(): number;
  /** The visitors with a request in the last `ms`. */
  about(ms: number): Visitor[];
  /** Whether this visitor's copy takes no more. */
  isFull(who: Visitor): boolean;
  close(): Promise<void>;
}

const hashOf = (cookie: string): string => createHash('sha256').update(cookie).digest('hex');
/** The names this demo's copies have: nothing else on the server is ever dropped. */
const prefixOf = (template: string): string => `demo_${template}_`;
const copyName = (template: string): RegExp => new RegExp(`^${prefixOf(template)}[0-9a-f]{16}$`);
const codeOf = (error: unknown): unknown => (typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined);

export function createDemoCopies(opts: DemoCopiesOptions): DemoCopies {
  const { pool, routing, template } = opts;
  // Both reach SQL as identifiers, so they are held to the pattern the environment already asks for.
  if (!/^[a-z][a-z0-9_]{0,39}$/.test(template)) throw new Error('the demo template is not a database name');
  const now = opts.now ?? Date.now;
  const maxGrowth = opts.maxGrowthBytes ?? COPY_GROWTH_MAX_BYTES;
  const own = copyName(template);
  const copies = new Map<string, Copy>();
  const made = new Map<string, number[]>();
  /** Copies whose drop failed: tried again at each sweep. */
  const dropping = new Set<string>();
  let lock: ControlClient | null = null;

  const expired = (copy: Copy, at: number): boolean => at - copy.usedAt >= IDLE_MS || at - copy.madeAt >= LIFE_MS;

  async function templateOid(): Promise<string | null> {
    const { rows } = await pool.query('select oid::text as oid from pg_database where datname = $1', [template]);
    const oid = rows[0]?.['oid'];
    return typeof oid === 'string' ? oid : null;
  }

  async function drop(database: string): Promise<void> {
    if (!own.test(database)) throw new Error(`"${database}" is no copy of this demo`);
    dropping.add(database);
    await routing.forget(database);
    await pool.query(`drop database if exists "${database}" with (force)`);
    await opts.files?.drop(database.slice(prefixOf(template).length));
    await pool.query('delete from demo_visitors where database = $1', [database]);
    dropping.delete(database);
  }

  /** One after another: each drop makes PostgreSQL write a checkpoint's worth. */
  async function dropAll(databases: readonly string[]): Promise<number> {
    let gone = 0;
    for (const database of databases) {
      try {
        await drop(database);
        gone += 1;
      } catch (error) {
        opts.onError?.(error, 'a demo copy could not be dropped; it is tried again in a minute');
      }
    }
    return gone;
  }

  async function hold(): Promise<void> {
    const client = await pool.connect();
    const until = Date.now() + (opts.lockWaitMs ?? LOCK_WAIT_MS);
    for (;;) {
      const { rows } = await client.query('select pg_try_advisory_lock(hashtextextended($1, 0)) as held', [`adminium-demo:${template}`]);
      if (rows[0]?.['held'] === true) break;
      if (Date.now() >= until) {
        client.release();
        throw new Error(`Another server already runs the demo made from "${template}". One demo is served by one server.`);
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    lock = client;
  }

  /** Addresses past their hour are forgotten. */
  function recent(address: string, at: number): number[] {
    const kept = (made.get(address) ?? []).filter((time) => at - time < HOUR_MS);
    if (kept.length === 0) made.delete(address);
    else made.set(address, kept);
    return kept;
  }

  /** Measures the copies used since the last sweep: whoever is not here does not grow. */
  async function measure(here: readonly Copy[]): Promise<void> {
    const { rows } = await pool.query('select datname, pg_database_size(oid)::text as bytes from pg_database where datname = any($1::text[])', [[template, ...here.map((copy) => copy.database)]]);
    const sizes = new Map(rows.map((row) => [String(row['datname']), Number(row['bytes'])]));
    const start = sizes.get(template);
    if (start === undefined) return;
    for (const copy of here) {
      const files = (await opts.files?.bytes(copy.id)) ?? 0;
      copy.full = (sizes.get(copy.database) ?? start) - start + files >= maxGrowth;
    }
  }

  return {
    async open() {
      await hold();
      await pool.query(
        `create table if not exists demo_visitors (
           hash text primary key,
           template text not null,
           database text not null unique,
           build text not null,
           made_at bigint not null,
           used_at bigint not null
         )`,
      );
      const oid = await templateOid();
      if (oid === null) throw new Error(`ADMINIUM_DEMO_TEMPLATE names "${template}", and there is no such database.`);
      const build = `${opts.version}:${oid}`;
      const { rows } = await pool.query('select hash, database, build, made_at, used_at from demo_visitors where template = $1', [template]);
      const there = new Set((await pool.query('select datname from pg_database where starts_with(datname, $1)', [prefixOf(template)])).rows.map((row) => String(row['datname'])));
      const at = now();
      const kept = new Set<string>();
      for (const row of rows) {
        const database = String(row['database']);
        const copy: Copy = { id: database.slice(prefixOf(template).length), database, hash: String(row['hash']), madeAt: Number(row['made_at']), usedAt: Number(row['used_at']), touched: false, full: false };
        if (row['build'] !== build || !there.has(database) || expired(copy, at)) continue;
        copies.set(copy.hash, copy);
        kept.add(database);
      }
      const listed = rows.map((row) => String(row['database']));
      await dropAll([...new Set([...there, ...listed])].filter((database) => own.test(database) && !kept.has(database)));
      await opts.files?.keepOnly(new Set([...copies.values()].map((copy) => copy.id)));
    },

    visitor(cookie) {
      const copy = copies.get(hashOf(cookie));
      if (copy === undefined) return null;
      const at = now();
      if (expired(copy, at)) return null;
      copy.usedAt = at;
      copy.touched = true;
      return copy;
    },

    async make(address) {
      const at = now();
      const from = rateAddress(address);
      const before = recent(from, at);
      if (before.length >= COPIES_PER_HOUR) throw new DemoLimitError();
      made.set(from, [...before, at]);
      const cookie = randomBytes(32).toString('base64url');
      const id = randomBytes(8).toString('hex');
      const copy: Copy = { id, database: `${prefixOf(template)}${id}`, hash: hashOf(cookie), madeAt: at, usedAt: at, touched: false, full: false };
      let written = false;
      try {
        const oid = await templateOid();
        if (oid === null) throw new DemoNotReadyError();
        // Written first: a server that stops half way leaves a line that is cleared, never a database nobody knows of.
        const { rowCount } = await pool.query(
          `insert into demo_visitors (hash, template, database, build, made_at, used_at)
           select $1, $2, $3, $4, $5, $5 where (select count(*) from demo_visitors) < $6`,
          [copy.hash, template, copy.database, `${opts.version}:${oid}`, at, opts.maxCopies],
        );
        if (rowCount !== 1) throw new DemoFullError();
        written = true;
        await pool.query(`create database "${copy.database}" template "${template}" strategy file_copy`);
      } catch (error) {
        // A demo that could not start is not held against the address.
        const times = made.get(from);
        if (times !== undefined) times.splice(times.indexOf(at), 1);
        if (written) await dropAll([copy.database]);
        // 55006: the template is open somewhere; 3D000: it is gone.
        if (codeOf(error) === '55006' || codeOf(error) === '3D000') throw new DemoNotReadyError();
        throw error;
      }
      copies.set(copy.hash, copy);
      return { cookie, visitor: copy };
    },

    async sweep() {
      const at = now();
      for (const address of [...made.keys()]) recent(address, at);
      const gone: string[] = [];
      for (const [hash, copy] of copies) {
        if (!expired(copy, at)) continue;
        copies.delete(hash);
        gone.push(copy.database);
      }
      const here = [...copies.values()].filter((copy) => copy.touched);
      if (here.length > 0) {
        await pool.query('update demo_visitors as v set used_at = u.used_at from unnest($1::text[], $2::bigint[]) as u(hash, used_at) where v.hash = u.hash', [
          here.map((copy) => copy.hash),
          here.map((copy) => copy.usedAt),
        ]);
        for (const copy of here) copy.touched = false;
        await measure(here);
      }
      return dropAll([...new Set([...dropping, ...gone])]);
    },

    count: () => copies.size,

    about(ms) {
      const at = now();
      return [...copies.values()].filter((copy) => at - copy.usedAt < ms && !expired(copy, at));
    },

    isFull: (who) => (who as Copy).full,

    async close() {
      lock?.release(true);
      lock = null;
      await pool.end();
    },
  };
}

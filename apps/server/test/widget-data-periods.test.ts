// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The period grammar (plan 89 PC): the spans a page's period control names
 * ("7 days", "30 days", "this month" to today, "last month", a custom range)
 * and what a figure is held against ("the period before", "the same period
 * last year"), on the venue's calendar, on every engine. And `v: 2`: the
 * newer words are refused on a descriptor that does not say it uses them.
 */
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import BetterSqlite3 from 'better-sqlite3';
import { sql } from 'kysely';
import { afterEach, describe, expect, it } from 'vitest';
import { parseDatabaseModel } from '@adminium/engine';
import { AdapterRegistry, type AdapterProvider } from '@adminium/engine/adapter';
import { descriptorTooNew, DESCRIPTOR_VERSION, queryDescriptorSchema } from '@adminium/engine/config';
import { createSqliteMetaDb, firstRun, snapshotsRepo } from '@adminium/meta';

import { applyOverrides } from '../src/connections/effective-schema.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { runIntrospection } from '../src/connections/introspect.js';
import { ConnectionManager } from '../src/connections/manager.js';
import { registerAdapters } from '../src/connections/register-adapters.js';
import { SnapshotView } from '../src/crud/identifiers.js';
import { normalizeWriteValue } from '../src/crud/write-values.js';
import { calendarBounds, compareOf, periodSpan, shiftMonthsClamped, windowBounds } from '../src/widget-data/compiler.js';
import { compileWidgetQuery } from '../src/widget-data/compiler.js';
import { shapeRows } from '../src/widget-data/shapers.js';
import { TEST_SECRET } from './helpers.js';

type Dialect = 'sqlite' | 'postgres' | 'mysql';

const day = (d: Date) => d.toISOString().slice(0, 10);
const walls = (s: { startWall: Date; endWall: Date }) => [day(s.startWall), day(s.endWall)];

describe('the periods a page can name', () => {
  const now = new Date('2026-03-30T10:00:00Z');
  const span = (value: unknown) => walls(periodSpan(value, now, 'Europe/Berlin', true));

  it('reads each period as days of the venue’s calendar, the end left out', () => {
    expect(span('today')).toEqual(['2026-03-30', '2026-03-31']);
    expect(span('yesterday')).toEqual(['2026-03-29', '2026-03-30']);
    expect(span('week')).toEqual(['2026-03-30', '2026-04-06']);
    expect(span('2026-03-02')).toEqual(['2026-03-02', '2026-03-03']);
    expect(span('7d')).toEqual(['2026-03-24', '2026-03-31']);
    expect(span('30d')).toEqual(['2026-03-01', '2026-03-31']);
    expect(span('month')).toEqual(['2026-03-01', '2026-03-31']);
    expect(span('last-month')).toEqual(['2026-02-01', '2026-03-01']);
    expect(span('2026-02-01..2026-02-28')).toEqual(['2026-02-01', '2026-03-01']);
    expect(span('2026-03-30..2026-03-30')).toEqual(['2026-03-30', '2026-03-31']);
    expect(periodSpan('7d', now, 'Europe/Berlin', true).days).toBe(7);
    expect(periodSpan('last-month', now, 'Europe/Berlin', true).days).toBe(28);
  });

  it('takes the venue’s today, not UTC’s', () => {
    // 23:30 UTC on the 29th is already the 30th in Berlin.
    expect(walls(periodSpan('today', new Date('2026-03-29T23:30:00Z'), 'Europe/Berlin', true))).toEqual(['2026-03-30', '2026-03-31']);
    expect(walls(periodSpan('today', new Date('2026-03-29T23:30:00Z'), 'UTC', true))).toEqual(['2026-03-29', '2026-03-30']);
  });

  it('refuses a period it cannot read, never guessing one', () => {
    const refused = (value: unknown) => expect(() => periodSpan(value, now, 'Europe/Berlin', true)).toThrow('not one this page can show');
    refused('2026-03-31'); // a day to come
    refused('2026-02-31'); // no such day
    refused('2026-03-10..2026-03-01'); // backwards
    refused('2026-03-01..2026-03-31'); // ends on a day to come
    refused('2024-01-01..2026-03-30'); // more than 400 days
    refused('6d');
    refused(7);
    refused(null);
  });

  it('keeps the newer periods for a descriptor that says `v: 2`', () => {
    for (const value of ['7d', '30d', 'month', 'last-month', '2026-03-01..2026-03-02']) {
      expect(() => periodSpan(value, now, 'Europe/Berlin', false)).toThrow('`v: 2`');
    }
    expect(walls(periodSpan('today', now, 'Europe/Berlin', false))).toEqual(['2026-03-30', '2026-03-31']);
  });

  it('reads "compare with" as the period before, last year, or none', () => {
    expect(compareOf('prior')).toBe('prior');
    expect(compareOf('year')).toBe('year');
    expect(compareOf('none')).toBe('none');
    expect(() => compareOf('lastYear')).toThrow('Compare with');
  });
});

describe('what a figure is held against', () => {
  const iso = (b: { start: Date; end: Date; priorStart: Date; priorEnd: Date }) => [b.priorStart.toISOString(), b.priorEnd.toISOString()];

  it('moves by whole months, a day past a short month’s end kept on its last day', () => {
    expect(shiftMonthsClamped(new Date('2026-03-31T00:00:00Z'), -1).toISOString()).toBe('2026-02-28T00:00:00.000Z');
    expect(shiftMonthsClamped(new Date('2028-02-29T05:00:00Z'), -12).toISOString()).toBe('2027-02-28T05:00:00.000Z');
    expect(shiftMonthsClamped(new Date('2026-01-15T00:00:00Z'), -1).toISOString()).toBe('2025-12-15T00:00:00.000Z');
  });

  it('holds a calendar window against the same span a year back', () => {
    const now = new Date('2026-03-30T10:00:00Z');
    // This month, whole: March 2025.
    expect(iso(calendarBounds(1, 'month', 0, now, 'UTC', 'year'))).toEqual(['2025-03-01T00:00:00.000Z', '2025-04-01T00:00:00.000Z']);
    // Today: the same day last year, on the venue's clock (Berlin was on winter time then).
    expect(iso(calendarBounds(1, 'day', 0, now, 'Europe/Berlin', 'year'))).toEqual(['2025-03-29T23:00:00.000Z', '2025-03-30T22:00:00.000Z']);
    // The period before is unchanged.
    expect(iso(calendarBounds(1, 'month', 0, now, 'UTC'))).toEqual(['2026-02-01T00:00:00.000Z', '2026-03-01T00:00:00.000Z']);
  });

  it('holds a rolling window against the same span a year back', () => {
    const b = windowBounds(7, 'day', new Date('2026-03-30T10:00:00Z'), 'year');
    expect(iso(b)).toEqual(['2025-03-23T10:00:00.000Z', '2025-03-30T10:00:00.000Z']);
  });
});

describe('the descriptor’s version', () => {
  it('reads every descriptor up to its own version, and says which are newer', () => {
    expect(DESCRIPTOR_VERSION).toBe(2);
    expect(descriptorTooNew({ v: 2 })).toBe(false);
    expect(descriptorTooNew({})).toBe(false);
    expect(descriptorTooNew({ v: 3 })).toBe(true);
    expect(descriptorTooNew(null)).toBe(false);
    expect(descriptorTooNew({ v: '3' })).toBe(false);
  });

  it('parses `v`, `compare` and `compareParam`, and an older binding as before', () => {
    const base = { connectionId: 'c', source: { name: 't' }, shape: 'metric+delta' };
    const parsed = queryDescriptorSchema.parse({ ...base, v: 2, window: { column: 'at', last: 1, unit: 'day', compare: 'year', compareParam: 'compare', param: 'period' } });
    expect(parsed.v).toBe(2);
    expect(parsed.window?.compare).toBe('year');
    expect(parsed.window?.compareParam).toBe('compare');
    const old = queryDescriptorSchema.parse({ ...base, window: { column: 'at', last: 30, unit: 'day', compareToPrior: true } });
    expect(old.v).toBeUndefined();
    expect(old.window?.compare).toBeUndefined();
    expect(() => queryDescriptorSchema.parse({ ...base, window: { column: 'at', last: 1, unit: 'day', compare: 'decade' } })).toThrow();
  });
});

const POSTGRES_URL = process.env.TEST_POSTGRES_URL;
const MYSQL_URL = process.env.TEST_MYSQL_URL || undefined;
const ZONE = 'Europe/Berlin';
/** Monday 30 March 2026, noon in Berlin: the clocks went forward on Sunday. */
const NOW = new Date('2026-03-30T10:00:00Z');

/** Sales a figure for each period can tell apart: each amount is its own digit. */
const SALES = [
  { at: '2026-03-30T08:00:00Z', amount: 1 }, // today
  { at: '2026-03-24T08:00:00Z', amount: 10 }, // the 7th day back, in "7 days"
  { at: '2026-03-23T08:00:00Z', amount: 100 }, // in "30 days", not in "7 days"
  { at: '2026-02-28T08:00:00Z', amount: 1000 }, // last month's last day
  { at: '2026-02-01T08:00:00Z', amount: 10_000 }, // last month's first day
  { at: '2025-03-30T08:00:00Z', amount: 100_000 }, // a year back to the day
  { at: '2025-03-10T08:00:00Z', amount: 1_000_000 }, // this month to date, a year back
  { at: '2026-01-31T23:30:00Z', amount: 10_000_000 }, // 00:30 on 1 February in Berlin: February's, not January's
]

let close: (() => Promise<void>) | null = null;
afterEach(async () => {
  await close?.();
  close = null;
});

async function sales(dialect: Dialect) {
  const dataDir = await mkdtemp(join(tmpdir(), 'periods-'));
  const meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
  await firstRun(meta);
  const registry = new AdapterRegistry<AdapterProvider>();
  await registerAdapters(registry);
  const manager = new ConnectionManager({ meta, crypto: dsnCryptoFromSecret(TEST_SECRET), registry, metaDsn: null, blockLoopback: false });
  const name = `adminium_periods_${randomBytes(4).toString('hex')}`;
  let dsn: string;
  let drop: () => Promise<void> = async () => undefined;
  if (dialect === 'sqlite') {
    const file = join(dataDir, 'cafe.db');
    new BetterSqlite3(file).close();
    dsn = `sqlite:${file}`;
  } else if (dialect === 'postgres') {
    const { Client } = await import('pg');
    const admin = new Client({ connectionString: POSTGRES_URL });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${name}`);
    await admin.end();
    const url = new URL(POSTGRES_URL as string);
    url.pathname = `/${name}`;
    dsn = url.toString();
    drop = async () => {
      const again = new Client({ connectionString: POSTGRES_URL });
      await again.connect();
      await again.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await again.end();
    };
  } else {
    const mysql = await import('mysql2/promise');
    const admin = await mysql.createConnection(MYSQL_URL as string);
    await admin.query(`CREATE DATABASE \`${name}\``);
    await admin.end();
    const url = new URL(MYSQL_URL as string);
    url.pathname = `/${name}`;
    dsn = url.toString();
    drop = async () => {
      const again = await mysql.createConnection(MYSQL_URL as string);
      await again.query(`DROP DATABASE IF EXISTS \`${name}\``);
      await again.end();
    };
  }
  const connection = await manager.connections.create({ name: 'Cafe', engine: dialect, introspectDsn: dsn, dataDsn: dsn });
  const { db } = await manager.data(connection.id);
  const at = dialect === 'postgres' ? 'timestamptz' : dialect === 'mysql' ? 'datetime' : 'timestamp';
  await sql.raw(`create table sales (id integer primary key, sold_at ${at} not null, amount integer not null)`).execute(db);
  await runIntrospection({ manager, meta, connectionId: connection.id });
  const snapshot = (await snapshotsRepo(meta).latest(connection.id))!;
  const view = new SnapshotView(connection.id, applyOverrides(parseDatabaseModel(snapshot.schema), []), new Map());
  const table = view.table(view.model.tables.find((t) => t.name === 'sales')!.id);
  const column = table.columns.get('sold_at')!;
  // Written as the write path writes: an instant, or this server's wall clock.
  for (const [i, sale] of SALES.entries()) {
    const value = column.logicalType === 'timestamp' ? normalizeWriteValue(column, sale.at) : dialect === 'mysql' ? sale.at.slice(0, 19).replace('T', ' ') : sale.at;
    await db.insertInto(table.id as never).values({ id: i + 1, sold_at: value, amount: sale.amount } as never).execute();
  }
  close = async () => {
    await manager.disposeAll().catch(() => undefined);
    await drop();
    await meta.db.destroy();
    await rm(dataDir, { recursive: true, force: true });
  };
  const read = async (input: Record<string, unknown>, params: Record<string, unknown> = {}, timezone: string | undefined = ZONE) => {
    const descriptor = queryDescriptorSchema.parse({ connectionId: connection.id, source: { name: 'sales', ...(table.id.includes('.') ? { schema: table.id.split('.')[0] } : {}) }, ...input });
    const compiled = compileWidgetQuery({ db, view, descriptor, params, canReadPii: true, dialect, now: () => NOW, timezone });
    const rows = (await compiled.query.execute()) as Record<string, unknown>[];
    const priorRows = compiled.prior === null ? undefined : ((await compiled.prior.execute()) as Record<string, unknown>[]);
    return shapeRows({ compiled, rows, priorRows, canReadPii: true }) as unknown as Record<string, unknown>;
  };
  return { read };
}


const legs: [Dialect, boolean][] = [
  ['sqlite', true],
  ['postgres', POSTGRES_URL !== undefined],
  ['mysql', MYSQL_URL !== undefined],
];

for (const [dialect, available] of legs) {
  describe.skipIf(!available)(`periods and "compare with" on ${dialect}`, () => {
    it('reads each period and holds it against the one before or a year back', async () => {
      const cafe = await sales(dialect);
      const sold = { aggregations: [{ fn: 'sum', column: 'amount', alias: 'sold' }] };
      const figure = (period: string, extra: Record<string, unknown> = {}, params: Record<string, unknown> = {}) =>
        cafe.read(
          { v: 2, shape: 'metric+delta', ...sold, window: { column: 'sold_at', last: 1, unit: 'day', param: 'period', compareParam: 'compare', ...extra } },
          { period, ...params },
        );
      const pair = async (period: string, compare: string) => {
        const answer = await figure(period, {}, { compare });
        return [answer['value'], answer['prior']];
      };
      // This month to today, against February to its end (30 March has no 30 February), and against March 2025 to the 30th.
      expect(await pair('month', 'prior')).toEqual([111, 10_011_000]);
      expect(await pair('month', 'year')).toEqual([111, 1_100_000]);
      // Last month: February, 00:30 on the 1st in Berlin included; January had nothing, nor February 2025.
      expect(await pair('last-month', 'prior')).toEqual([10_011_000, 0]);
      expect(await pair('last-month', 'year')).toEqual([10_011_000, 0]);
      // Seven days ending today; the seven before hold the 23rd; a year back holds 30 March 2025.
      expect(await pair('7d', 'prior')).toEqual([11, 100]);
      expect(await pair('7d', 'year')).toEqual([11, 100_000]);
      expect(await pair('30d', 'prior')).toEqual([111, 10_011_000]);
      expect(await pair('2026-02-01..2026-02-28', 'prior')).toEqual([10_011_000, 0]);
      // 2 February to 23 March is 50 days; the 50 before end on 1 February, which holds two sales.
      expect(await pair('2026-02-02..2026-03-23', 'prior')).toEqual([1100, 10_010_000]);
      // "None": the figure alone.
      const alone = await figure('7d', {}, { compare: 'none' });
      expect(alone).toEqual({ shape: 'metric+delta', value: 11 });
      // A year back says so; the period before is what a delta always meant.
      expect((await figure('7d', {}, { compare: 'year' }))['compareWith']).toBe('year');
      expect((await figure('7d', {}, { compare: 'prior' }))['compareWith']).toBeUndefined();
      // With no "compare with" param, the descriptor's own word.
      expect(await figure('7d', { compareParam: undefined, compare: 'year' })).toMatchObject({ value: 11, prior: 100_000 });

      // A run of days drawn in days, not hours, and its twin a year back.
      const series = await cafe.read(
        { v: 2, shape: 'timeseries', ...sold, bucket: { column: 'sold_at', unit: 'hour' }, window: { column: 'sold_at', last: 1, unit: 'day', param: 'period', compare: 'year' } },
        { period: '7d' },
      );
      expect(series['points']).toEqual([
        { t: '2026-03-23T23:00:00.000Z', v: 10 },
        { t: '2026-03-29T22:00:00.000Z', v: 1 },
      ]);
      expect(series['compare']).toEqual([{ t: '2025-03-29T23:00:00.000Z', v: 100_000 }]);
      expect(series['compareWith']).toBe('year');

      // The newer words on a descriptor that does not say `v: 2` are refused, not read without them.
      const v1 = (window: Record<string, unknown>, params: Record<string, unknown>) =>
        cafe.read({ shape: 'metric+delta', ...sold, window: { column: 'sold_at', last: 1, unit: 'day', ...window } }, params);
      await expect(v1({ param: 'period' }, { period: '7d' })).rejects.toThrow('`v: 2`');
      await expect(v1({ compare: 'year' }, {})).rejects.toThrow('version 2');
      await expect(v1({ compareParam: 'compare' }, { compare: 'year' })).rejects.toThrow('version 2');
      // …while a v1 page's day control reads as it always did.
      expect(await v1({ param: 'period', compareToPrior: true }, { period: 'yesterday' })).toEqual({ shape: 'metric+delta', value: 0, prior: 0 });
      // A "compare with" that is none of the three is refused.
      await expect(figure('7d', {}, { compare: 'lastYear' })).rejects.toThrow('Compare with');
    }, 60_000);
  });
}

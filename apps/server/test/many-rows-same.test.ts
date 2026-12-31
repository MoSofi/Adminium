// SPDX-License-Identifier: MIT
/**
 * A save of many rows settles them together. What it leaves must be what the
 * same save leaves settling every row apart: the same figures in every table,
 * the same mails, the same log, the same jobs and rule runs, the same answer
 * to whoever saved, refusals and their places included.
 *
 * So the same day is lived twice, on two databases, once each way
 * (`MANY_ROWS`), and all that is stored afterwards is laid side by side. The
 * rows of the saves are drawn by chance from a seed, so shapes nobody thought
 * of come up too.
 */
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';

import { DefaultQueryExecutor } from 'kysely';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MANY_ROWS } from '../src/crud/one-save.js';
import { manyRowsManifest, manyRowsTables } from './many-rows.fixture.js';
import { META_ENGINES } from './meta-dialects.js';
import { LEGS, wholeServer, type Dialect, type Reply, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).PERCENT_BY_FLOOR }));

const SEEDS = [11, 77_003];

/** Numbers by chance, the same ones for the same seed. */
function chance(seed: number): (below: number) => number {
  let at = seed;
  return (below) => {
    at = (at * 48_271) % 2_147_483_647;
    return at % below;
  };
}

/** What a run of the day leaves: every answer, then every stored row. */
type Left = Record<string, unknown>;

/** How many statements of either database `work` took. */
async function statementsOf(work: () => Promise<unknown>): Promise<number> {
  const base = Object.getPrototypeOf(DefaultQueryExecutor.prototype) as { executeQuery: (...args: unknown[]) => unknown };
  const plainly = base.executeQuery;
  let taken = 0;
  base.executeQuery = function (this: unknown, ...args: unknown[]) {
    taken += 1;
    return plainly.apply(this, args);
  };
  try {
    await work();
  } finally {
    base.executeQuery = plainly;
  }
  return taken;
}

/** Ids and moments differ from run to run: each id is named by the order it is met in, each moment only by being one. */
function plain(): (value: unknown) => unknown {
  const met = new Map<string, string>();
  const words = (value: string): string =>
    value
      .replace(/\b([a-z]{2,8})_[0-9A-HJKMNP-TV-Z]{26}\b/g, (whole, kind: string) => {
        if (!met.has(whole)) met.set(whole, `${kind}#${String(met.size + 1)}`);
        return met.get(whole)!;
      })
      .replace(/\b[0-9A-HJKMNP-TV-Z]{26}\b/g, 'ULID')
      .replace(/\bwhole_[0-9a-f]{8}\b/g, 'main')
      .replace(/\b(undo|req)_[0-9a-f]{8,32}\b/g, '$1_TOKEN')
      .replace(/"(durationMs|startedAt|occurredAt|finishedAt)":\d+/g, '"$1":0')
      .replace(/\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d(:?\d\d)?)?/g, 'MOMENT');
  const of = (value: unknown): unknown => {
    if (typeof value === 'string') return words(value);
    if (typeof value === 'number') return value > 1_600_000_000_000 ? 'MOMENT' : value;
    if (value instanceof Date) return value.getUTCHours() + value.getUTCMinutes() + value.getUTCSeconds() === 0 ? value.toISOString().slice(0, 10) : 'MOMENT';
    if (Array.isArray(value)) return value.map(of);
    if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, key === 'durationMs' ? 0 : of(inner)]));
    return value;
  };
  return of;
}

/** The store's tables a save writes beside the app's own. */
const LOGS = ['adminium_audit_log', 'adminium_jobs', 'adminium_automation_runs', 'adminium_document_sequences', 'adminium_notifications', 'adminium_status_links', 'adminium_imports'] as const;

/** A job's own clock and its sealed letter are another each time. */
const NOT_COMPARED = new Set(['payload', 'durationMs', 'ip', 'checksum', 'dedupeKey', 'progress', 'requestId', 'userAgent']);

async function everything(s: WholeServer): Promise<Left> {
  const of = plain();
  const out: Left = {};
  /** Rows made by the worker's jobs, which it runs side by side: the same rows, in whatever order they came. */
  const anyOrder = (rows: unknown[]) => rows.map((row) => JSON.stringify(row, (key, value: unknown) => (key === 'id' ? undefined : value)).replace(/"(label|entityId)":"\d+"/g, '"$1":""').replace(/created \d+/g, 'created').replace(/\b([a-z]{2,8})#\d+/g, '$1#')).sort();
  for (const table of manyRowsTables()) {
    const ref = String(table['ref']);
    const name = s.t(ref);
    const rows = (await s.rows(`SELECT * FROM ${s.dialect === 'postgres' ? name : name.slice(name.lastIndexOf('.') + 1)} ORDER BY id`)).map(of);
    out[ref] = ref === 'notes' ? anyOrder(rows) : rows;
  }
  for (const table of LOGS) {
    const rows = (await s.meta.db.selectFrom(table as never).selectAll().execute()) as Record<string, unknown>[];
    const orderOf = (row: Record<string, unknown>) => String(row['id'] ?? row['key'] ?? '');
    const kept = rows.sort((a, b) => (orderOf(a) < orderOf(b) ? -1 : 1)).map((row) => of(Object.fromEntries(Object.entries(row).filter(([column]) => !NOT_COMPARED.has(column)))));
    if (table === 'adminium_audit_log') {
      const byRule = (row: unknown) => (row as { category: string }).category === 'automation';
      out[table] = kept.filter((row) => !byRule(row));
      out['log of the rules'] = anyOrder(kept.filter(byRule));
    } else out[table] = table === 'adminium_document_sequences' ? kept : anyOrder(kept);
  }
  return out;
}

async function liveTheDay(s: WholeServer, seed: number): Promise<Left> {
  const { dialect } = s;
  const any = chance(seed);
  const answers: unknown[] = [];
  const of = plain();
  const heard = (what: string, res: Reply): { data: { id: unknown; fileId: string } } => {
    let body: unknown;
    try {
      body = res.json();
    } catch {
      body = res.body;
    }
    answers.push([what, res.statusCode, of(body)]);
    return body as { data: { id: unknown; fileId: string } };
  };
  const save = async (what: string, ref: string, values: Record<string, unknown>, children?: Record<string, unknown>) =>
    heard(what, await s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t(ref)}`, { values, ...(children === undefined ? {} : { children }) }));
  const bulk = async (what: string, ref: string, ids: readonly unknown[], values: Record<string, unknown>, action = 'update') =>
    heard(what, await s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t(ref)}/bulk`, { action, ids: ids.map(String), ...(action === 'update' ? { values } : {}) }));
  const idsOf = async (ref: string): Promise<unknown[]> => (await s.rows(`SELECT id FROM ${s.dialect === 'postgres' ? s.t(ref) : s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1)} ORDER BY id`)).map((row) => row['id']);
  const file = async (what: string, ref: string, columns: string[], lines: string[], options: Record<string, unknown> = {}) => {
    const up = heard(`${what}: sent`, await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=a.csv', headers: { cookie: s.cookie['owner']!, 'content-type': 'text/csv' }, payload: `${columns.join(',')}\n${lines.join('\n')}\n` }));
    const made = await s.send('owner', 'POST', '/api/v1/imports', { fileId: up.data.fileId, connectionId: s.connectionId, table: s.t(ref), mapping: { columns: columns.map((column) => ({ from: column, to: column })) }, options: { mode: 'insert', ...options } });
    expect(made.statusCode, made.body).toBeLessThan(300);
    const importId = (made.json() as { data: { import: { id: string } } }).data.import.id;
    heard(`${what}: run`, await s.send('owner', 'POST', `/api/v1/imports/${importId}/run`));
    await s.jobs({ except: ['email.send'] });
    const after = (await s.get('owner', `/api/v1/imports/${importId}`)).json() as { data: { status: string; stats: unknown } };
    answers.push([what, after.data.status, of(after.data.stats)]);
    if ((after.data.stats as { skipped?: number } | null)?.skipped !== 0) heard(`${what}: refused`, await s.get('owner', `/api/v1/imports/${importId}/error-report`));
  };

  await save('settings', 'settings', { title: 'Club', currency: 'EUR' });
  const people: unknown[] = [];
  for (const [index, currency] of ['EUR', 'JPY', 'KWD', null, 'EUR', ''].entries()) people.push((await save('person', 'people', { name: `Person ${String(index)}`, email: index === 4 ? null : `p${String(index)}@fee-rounds.dev`, currency, from_on: index === 2 ? null : '2027-01-15', until_on: '2027-02-18' })).data.id);
  const year = (await save('year', 'years', { name: '2027' })).data.id;

  let once = 0;
  const day = () => `2027-0${String(1 + any(3))}-1${String(any(9))}`;
  const due = () => ({ values: { name: `Fee ${String(any(5))}`, once_as: `k${String((once += 1))}`, rate: ['19', '7', '0.333', null][once % 4], qty: ['1', '2', '0.333', '1.5', '12.125'][any(5)], price: ['10', '3.3333', '0.005', '19.99', '-2.5'][any(5)], on_day: any(4) === 0 ? null : day(), left_out: any(6) === 0 ? 'mistake' : null } });
  const paid = () => ({ values: { way: any(3) === 0 ? 'debit' : 'cash', amount: ['5', '0.015', '44.44', '100'][any(4)], paid_on: any(5) === 0 ? null : day() } });
  const several = <T>(most: number, one: () => T): T[] => Array.from({ length: any(most + 1) }, one);
  const bill = () => ({ values: { payer_id: people[any(people.length)], fee: any(2) === 0 ? null : '1.255' }, children: { dues: several(4, due), payments: several(2, paid) } });

  // One save, three rows high; then others below the same year, so what is outside the save is climbed into.
  const round = (await save('round of forty bills', 'rounds', { year_id: year, name: 'First' }, { bills: Array.from({ length: 40 }, bill) })).data.id;
  await save('round of nine bills', 'rounds', { year_id: year, name: 'Second' }, { bills: Array.from({ length: 9 }, bill) });
  await save('round of none', 'rounds', { year_id: year, name: 'None' }, { bills: [] });
  await save('a year with rounds and bills', 'years', { name: '2028' }, { rounds: several(4, () => ({ values: { name: 'Below' }, children: { bills: Array.from({ length: 5 }, () => ({ values: bill().values })) } })) });
  await save('one bill', 'bills', { round_id: round, payer_id: people[0], fee: '3' }, { dues: [due(), due()], payments: [paid()] });

  // Refused at one row of many: the same refusal, at the same place, and nothing of the save is left.
  const spoiled = (spoil: (rows: ReturnType<typeof bill>[]) => void) => {
    const rows = Array.from({ length: 12 }, bill);
    spoil(rows);
    return { bills: rows };
  };
  await save('a line without its name', 'rounds', { year_id: year, name: 'Refused' }, spoiled((rows) => rows[7]!.children.dues.push({ values: { ...due().values, name: null as never } })));
  await save('a key taken', 'rounds', { year_id: year, name: 'Refused' }, spoiled((rows) => rows[9]!.children.dues.push({ values: { ...due().values, once_as: 'k1' } })));
  await save('a payer who is not there', 'rounds', { year_id: year, name: 'Refused' }, spoiled((rows) => (rows[3]!.values.payer_id = 987_654)));
  // Each line is kept, and what the two come to is not. (SQLite keeps a number of any width.)
  const large = () => ({ values: { ...due().values, qty: '1', price: '900000000000000', left_out: null } });
  if (dialect !== 'sqlite') await save('two lines too large together', 'rounds', { year_id: year, name: 'Refused' }, spoiled((rows) => rows[5]!.children.dues.push(large(), large())));

  // A box that may not go below nothing, among many that may.
  const boxes: unknown[] = [];
  for (const amount of ['100', '20', '7.5']) boxes.push((await save('box', 'boxes', { put_in: amount })).data.id);
  const taking = (amount: string) => () => ({ values: { box_id: boxes[any(3)], amount } });
  await save('takings that fit', 'trips', { name: 'Out' }, { takings: Array.from({ length: 6 }, taking('1.25')) });
  await save('takings that do not', 'trips', { name: 'Out' }, { takings: [...Array.from({ length: 5 }, taking('1')), { values: { box_id: boxes[2], amount: '7.51' } }] });
  await save('a box filled and emptied in one save', 'boxes', { put_in: '3' }, { takings: [{ values: { amount: '1' } }, { values: { amount: '1.5' } }] });
  await save('a box emptied too far in one save', 'boxes', { put_in: '3' }, { takings: [{ values: { amount: '1' } }, { values: { amount: '2.5' } }] });

  // One row at a time, and many of a list.
  const lines = await idsOf('dues');
  const bills = await idsOf('bills');
  heard('a line changed', await s.change('owner', 'dues', lines[any(lines.length)], { price: '7.77' }));
  heard('a line moved to another bill', await s.change('owner', 'dues', lines[any(lines.length)], { bill_id: bills[any(bills.length)] }));
  heard('dates moved', await s.change('owner', 'people', people[0], { from_on: '2027-01-01', until_on: '2027-03-31' }));
  heard('a person with another address', await s.change('owner', 'people', people[1], { email: 'new@fee-rounds.dev' }));
  heard('a line taken out', await s.send('owner', 'DELETE', `/api/v1/data/${s.connectionId}/${s.t('dues')}/${String(lines[any(lines.length)])}`));
  await bulk('many lines changed', 'dues', (await idsOf('dues')).filter((_, index) => index % 3 !== 0), { qty: '2.5' });
  await bulk('many lines at another rate', 'dues', (await idsOf('dues')).filter((_, index) => index % 4 === 1), { rate: '7' });
  await bulk('many lines moved to one bill', 'dues', (await idsOf('dues')).slice(0, 15), { bill_id: bills[3] });
  await bulk('many bills announced', 'bills', bills.slice(0, 30), { state: 'announced' });
  await bulk('many payments taken out', 'payments', (await idsOf('payments')).filter((_, index) => index % 4 === 0), {}, 'delete');

  // A file, by the hundred, with lines that are refused among them; and one whose every row is told of.
  await file('a file of lines', 'dues', ['bill_id', 'name', 'once_as', 'qty', 'price', 'on_day'], Array.from({ length: 140 }, (_, index) => `${index === 77 ? '987654' : String(bills[any(bills.length)])},${index === 20 ? '' : 'From a file'},${index === 120 ? 'f5' : `f${String(index)}`},1.${String(any(999))},${String(any(40))}.25,${day()}`));
  await file('a file of payments', 'payments', ['bill_id', 'way', 'amount', 'paid_on'], Array.from({ length: 120 }, () => `${String(bills[any(bills.length)])},cash,${String(any(60))}.5,${day()}`));
  await file('a file of bills', 'bills', ['round_id', 'payer_id', 'fee'], Array.from({ length: 30 }, (_, index) => `${String(round)},${index === 4 ? '987654' : String(people[any(people.length)])},2.${String(any(99))}`));
  await s.jobs();
  return { answers, ...(await everything(s)) };
}

const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

describe.each(LEGS)('many rows saved at once leave what each saved apart does — %s', (dialect: Dialect, available) => {
  afterEach(() => {
    MANY_ROWS.atOnce = true;
  });

  it.runIf(available).each(SEEDS)('a day drawn from %i', async (seed) => {
    const day = async (atOnce: boolean): Promise<Left> => {
      MANY_ROWS.atOnce = atOnce;
      const store = await META_ENGINES.find((engine) => engine.name === dialect)!.make();
      const s = await wholeServer(dialect, manyRowsManifest(), { meta: store.meta, smtp: true });
      try {
        return await liveTheDay(s, seed);
      } finally {
        await s.close();
        await store.destroy();
      }
    };
    const apart = await day(false);
    const atOnce = await day(true);
    const out = process.env['MANY_ROWS_LEFT'];
    if (out !== undefined) writeFileSync(`${out}/${dialect}-${String(seed)}.json`, JSON.stringify(atOnce, null, 1));
    for (const part of Object.keys(apart)) expect(atOnce[part], part).toEqual(apart[part]);
    expect(digest(atOnce)).toBe(digest(apart));
    // …and it was a day with something in it.
    const answers = apart['answers'] as [string, unknown, unknown][];
    expect(answers.filter(([, status]) => typeof status === 'number' && status >= 400).map(([what]) => what)).toEqual(['a line without its name', 'a key taken', 'a payer who is not there', ...(dialect === 'sqlite' ? [] : ['two lines too large together']), 'takings that do not', 'a box emptied too far in one save']);
    for (const part of ['messages', 'notes', 'adminium_audit_log', 'adminium_jobs', 'adminium_automation_runs']) expect((apart[part] as unknown[]).length, part).toBeGreaterThan(0);
  }, 600_000);

  it.runIf(available)('in a few statements a row, not a hundred', async () => {
    const store = await META_ENGINES.find((engine) => engine.name === dialect)!.make();
    const s = await wholeServer(dialect, manyRowsManifest(), { meta: store.meta });
    try {
      const save = (rows: number) => async () => {
        const res = await s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('rounds')}`, {
          values: { name: 'Round' },
          children: { bills: Array.from({ length: rows / 2 }, () => ({ values: { fee: '1' }, children: { dues: [{ values: { name: 'Fee', qty: '2', price: '3' } }] } })) },
        });
        expect(res.statusCode, res.body).toBe(201);
      };
      await save(4)();
      MANY_ROWS.atOnce = false;
      const apart = await statementsOf(save(100));
      MANY_ROWS.atOnce = true;
      const few = await statementsOf(save(20));
      const many = await statementsOf(save(100));
      // About seven: the row, its number, its mail and what the mail names. Its totals are not among them.
      expect((many - few) / 80).toBeLessThan(10);
      expect(apart).toBeGreaterThan(many * 3);
    } finally {
      await s.close();
      await store.destroy();
    }
  }, 180_000);
});

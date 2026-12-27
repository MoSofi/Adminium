// SPDX-License-Identifier: MIT
/**
 * ROWS KEPT WITHOUT THE ADD-ON'S ANSWER ARE WORKED OUT BY ADMINIUM ITSELF.
 *
 * Once each, whoever asks and however many do; the oldest first, and a row's
 * own steps always in their order; again after a restart; and not for ever.
 */
import { jobsRepo, overridesRepo } from '@adminium/meta';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { loadDecider, type InstalledDecider } from '../src/add-ons/decide.js';
import type { RecordWriteService } from '../src/crud/write-service.js';
import { createJobRegistry } from '../src/jobs/registry.js';
import { CATCH_UP_JOB, HOLDS_MS, HOLDS_TRIES, MOST_TRIES, createCatchUpWatch, registerCatchUpHandler, runCatchUp, type CatchUpDeps, type Away, type Wait } from '../src/ledgers/catch-up.js';
import { createLedgerRuntime, type LedgerRuntime } from '../src/ledgers/registry.js';
import { LEDGER_KIT_SERVER } from './fixtures/ledger-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { DESK, ledgerWorld, type LedgerWorld } from './ledger.helpers.js';

const ASK = {
  id: 'ask',
  into: { addOn: 'ledger-kit', ledger: 'units', action: 'use' },
  map: { account: 'account_id', quantity: 'qty' },
  reserve: { on: { column: 'status', in: ['sent'] } },
  post: { on: { column: 'status', in: ['done'] } },
  reverse: { on: { column: 'status', in: ['cancelled'] } },
};
const TAKE = { id: 'take', into: ASK.into, map: ASK.map, post: { on: { column: 'status', in: ['counted'] } }, reverse: { on: { column: 'status', in: ['undone'] } } };
const MINUTE = 60_000;

/** The kit's own code, which cannot do one quantity: 7. */
const CANNOT_SEVEN = loadDecider({
  key: 'ledger-kit',
  version: '1.0.0',
  path: 'dist/server.js',
  bytes: Buffer.from(String(LEDGER_KIT_SERVER).replace("var wrong = input.settings.misbehave || null;", `var wrong = input.settings.misbehave || (/"7(\\.0+)?"/.test(JSON.stringify(input.lines)) ? 'throw' : null);`)),
});

/** Code that never ends: its bytes are its own, so the rest it is given is no other code's. */
const ENDLESS = loadDecider({ key: 'ledger-kit', version: '1.0.0', path: 'dist/server.js', bytes: Buffer.from('module.exports = { rows: function () { for (;;) {} } };') });

describe.each(LEGS)('what was kept without an answer — %s', (dialect, available) => {
  let w: LedgerWorld;
  let deaf: RecordWriteService;
  let left: { addOn: string; rows: number }[] = [];
  const balance = async () => Number((await w.h.rows('SELECT balance FROM ledger_kit_accounts WHERE id = 1'))[0]!['balance']);
  const take = async (qty: string, service = deaf) => Number((await w.create('tallies', { account_id: 1, qty, status: 'counted' }, DESK, service))['id']);
  const order = async () => (await w.h.rows(`SELECT p.source_row AS id FROM ledger_kit_entries e JOIN ledger_kit_postings p ON p.id = e.receipt_id ORDER BY e.id`)).map((row) => Number(row['id']));
  /** The catch-up of a server whose add-on code is this one. */
  const deps = (decider: InstalledDecider | null = w.decider, more: Partial<CatchUpDeps> = {}): CatchUpDeps => {
    const runtime: LedgerRuntime = createLedgerRuntime({ ...w.runtimeDeps, decider: (key) => (key === 'ledger-kit' ? decider : null) });
    return { meta: w.h.meta, manager: w.h.manager, viewFor: async () => w.target('tallies').view, ledgers: runtime, writes: w.service({ decider: (key) => (key === 'ledger-kit' ? decider : null) }), leftToThem: async (input) => void left.push({ addOn: input.addOn, rows: input.rows }), ...more };
  };
  const run = (decider?: InstalledDecider | null, before: readonly Wait[] = [], now?: number) => runCatchUp(deps(decider), w.h.connectionId, before, now === undefined ? {} : { now: () => now });

  const setRule = async (posting: Record<string, unknown>) => {
    const repo = overridesRepo(w.h.meta);
    const found = (await repo.listForConnection(w.h.connectionId, { status: 'active' })).find((one) => one.op === 'table.postings' && String(one.tableName) === w.target('asks').table.id)!;
    await w.h.meta.db.updateTable('adminium_schema_overrides' as never).set({ value: JSON.stringify({ postings: [posting] }) } as never).where('id' as never, '=', found.id as never).execute();
    await w.reload();
  };

  beforeAll(async () => {
    if (!available) return;
    const columns = 'account_id INT NULL, qty DECIMAL(12,3) NULL, status VARCHAR(20) NULL';
    w = await ledgerWorld(dialect, { asks: { columns, postings: [ASK] }, tallies: { columns, postings: [TAKE] } });
    deaf = w.service({ decider: () => null });
    await w.h.rows(`INSERT INTO ledger_kit_accounts (id, name, opening, taken, balance, allow_below, reorder_at) VALUES (1, 'Salt', 1000, 0, 1000, ${w.flag(true)}, 1)`);
  }, 180_000);
  afterEach(async () => {
    if (!available) return;
    left = [];
    await w.misbehave(null);
    for (const table of ['ledger_kit_entries', 'ledger_kit_holds', 'ledger_kit_postings', 'tallies', 'asks']) await w.h.rows(`DELETE FROM ${table}`);
    await w.h.rows('UPDATE ledger_kit_accounts SET balance = 1000, taken = 0 WHERE id = 1');
    await w.h.meta.db.deleteFrom('adminium_jobs').where('kind', '=', CATCH_UP_JOB).execute();
  });
  afterAll(async () => {
    if (available) await w.close();
  });

  it.skipIf(!available)('is worked out oldest first, once, and a second run finds nothing', async () => {
    const ids = [await take('1'), await take('2'), await take('3')];
    expect(await balance()).toBe(1000);
    expect(await run()).toMatchObject({ planned: 3, waits: [], more: false });
    expect(await order()).toEqual(ids);
    expect(await balance()).toBe(994);
    expect(await run()).toMatchObject({ planned: 0, waits: [] });
    expect(await balance()).toBe(994);
  });

  it.skipIf(!available)('code that never ends is stopped, the rows it may stand without are kept, and the server is not held up by the next ones', async () => {
    const endless = w.service({ decider: (key) => (key === 'ledger-kit' ? ENDLESS : null) });
    const ids: number[] = [];
    // Three calls in a row out of their time, and the code is not asked for a while.
    // (More where the computer was too busy to give it that time: such a call is not counted.)
    let why = '';
    while (!why.startsWith('not asked') && ids.length < 12) {
      ids.push(await take('1', endless));
      why = w.posted()[0]?.failed?.detail ?? '';
    }
    expect(why).toMatch(/^not asked/);
    expect(await w.count('ledger_kit_postings', `state = 'unplanned'`)).toBe(ids.length);
    expect(await balance()).toBe(1000);
    expect(await run()).toMatchObject({ planned: ids.length, waits: [] });
    expect(await order()).toEqual(ids);
    expect(await balance()).toBe(1000 - ids.length);
  }, 120_000);

  it.skipIf(!available)('asked for by four at once, each is written once and in order', async () => {
    const ids: number[] = [];
    for (let at = 0; at < 12; at += 1) ids.push(await take('1'));
    const runs = await Promise.all([run(), run(), run(), run()]);
    // Whoever lost a race for a row leaves it to the next minute.
    for (let again = 0; again < 5 && (await w.count('ledger_kit_postings', `state = 'unplanned'`)) > 0; again += 1) await run();
    expect(await order()).toEqual(ids);
    expect(await balance()).toBe(988);
    expect(runs.reduce((sum, one) => sum + one.planned, 0)).toBeLessThanOrEqual(12);
    expect(await w.count('ledger_kit_postings', `state = 'unplanned'`)).toBe(0);
  });

  it.skipIf(!available)('one without an answer holds the later ones back for a quarter of an hour, then no longer', async () => {
    const ids = [await take('1'), await take('7'), await take('2')];
    let now = Date.now();
    let waits: Wait[] = [];
    const saved = now;
    let tries = 1;
    for (; now - saved < HOLDS_MS - 1_000; tries += 1) {
      const out = await run(CANNOT_SEVEN, waits, now);
      waits = out.waits;
      expect(waits).toMatchObject([{ tries, reason: 'planner-failed' }]);
      // Not before its time, and nobody overtakes it meanwhile.
      expect(await run(CANNOT_SEVEN, waits, now + 1)).toMatchObject({ planned: 0, waits });
      expect(await order()).toEqual([ids[0]]);
      now = waits[0]!.next!;
    }
    // (MySQL keeps a moment to the second.)
    const out = await run(CANNOT_SEVEN, waits, now + 1_000);
    expect(tries).toBeLessThanOrEqual(HOLDS_TRIES);
    expect(out).toMatchObject({ planned: 1, waits: [{ tries }] });
    expect(await order()).toEqual([ids[0], ids[2]]);
    // Its code mended, it is written after all.
    expect(await run(w.decider, out.waits, out.waits[0]!.next!)).toMatchObject({ planned: 1, waits: [] });
    expect(await balance()).toBe(990);
  });

  it.skipIf(!available)("a row's own steps wait for each other, whatever the others do", async () => {
    const id = Number((await w.create('asks', { account_id: 1, qty: '7', status: 'draft' }))['id']);
    await w.update('asks', id, { status: 'sent' }, DESK, deaf);
    await w.update('asks', id, { status: 'done' }, DESK, deaf);
    const other = await take('2');
    const [first] = await w.h.rows(`SELECT id FROM ledger_kit_postings WHERE source_row = '${String(id)}' AND posting = 'ask' ORDER BY id`);
    const tired: Wait = { addOn: 'ledger-kit', ledger: 'units', receipt: String(first!['id']), tries: HOLDS_TRIES + 1, next: Date.now() + MINUTE, reason: 'planner-failed' };
    // Its first step waits still: the second is not taken before it, and another row is.
    expect(await run(w.decider, [tired])).toMatchObject({ planned: 1, waits: [tired] });
    expect(await order()).toEqual([other]);
    expect(await w.receiptsOf('ask', id)).toEqual(['reserve:1:unplanned:0', 'post:1:unplanned:0']);
    await run();
    expect((await w.receiptsOf('ask', id)).every((receipt) => receipt.includes(':planned:'))).toBe(true);
    expect(await balance()).toBe(991);
  });

  it.skipIf(!available)('an add-on that is away costs no try, and everything is written once it is back', async () => {
    const ids = [await take('1'), await take('2')];
    const now = Date.now();
    let waits: Wait[] = [];
    for (let at = 0; at < 30; at += 1) waits = (await run(null, waits, now + at * 10 * MINUTE)).waits;
    expect(waits).toMatchObject([{ tries: 0, reason: 'add-on-unavailable' }]);
    expect(await run(w.decider, waits, now + 400 * MINUTE)).toMatchObject({ planned: 2, waits: [] });
    expect(await order()).toEqual(ids);
    expect(left).toEqual([]);
  });

  it.skipIf(!available)('it ends: after enough tries, or when it is a week old, a row is left to an operator, who is told once', async () => {
    await take('7');
    let now = Date.now();
    let waits: Wait[] = [];
    for (let tries = 1; tries <= MOST_TRIES; tries += 1) {
      waits = (await run(CANNOT_SEVEN, waits, now)).waits;
      now = waits[0]!.next ?? now;
    }
    expect(waits).toMatchObject([{ tries: MOST_TRIES, next: null, reason: 'planner-failed' }]);
    expect(left).toEqual([{ addOn: 'ledger-kit', rows: 1 }]);
    expect((await run(CANNOT_SEVEN, waits, now + 60 * MINUTE)).waits).toEqual(waits);
    // One nobody asked for in a week (a server that was off, a receipt from long before).
    const later = Date.now() + 8 * 24 * 60 * MINUTE;
    await take('1');
    expect(await run(w.decider, [], later)).toMatchObject({ planned: 0, waits: [{ next: null, reason: 'too-old' }, { next: null, reason: 'too-old' }] });
    expect(left).toHaveLength(2);
    expect(await balance()).toBe(1000);
  });

  it.skipIf(!available)('the days an add-on is away are not counted: back after three weeks, it is asked for all of them', async () => {
    const ids = [await take('1'), await take('2')];
    const day = 24 * 60 * MINUTE;
    const go = async (decider: InstalledDecider | null, last: { waits: Wait[]; away: Away[] }, days: number) => runCatchUp(deps(decider), w.h.connectionId, last.waits, { away: last.away, now: () => Date.now() + days * day });
    let last = await go(null, { waits: [], away: [] }, 0);
    for (const days of [5, 10, 21]) last = await go(null, last, days);
    expect(last).toMatchObject({ waits: [{ tries: 0, reason: 'add-on-unavailable' }], away: [{ addOn: 'ledger-kit' }] });
    expect(left).toEqual([]);
    expect(await go(w.decider, last, 22)).toMatchObject({ planned: 2, waits: [], away: [] });
    expect(await order()).toEqual(ids);
    expect(await balance()).toBe(997);
  });

  it.skipIf(!available)('goes on after a restart where it stopped, and is asked for soon after a save', async () => {
    const jobs = jobsRepo(w.h.meta);
    const server = (decider: InstalledDecider) => {
      const registry = createJobRegistry();
      const mine = deps(decider);
      registerCatchUpHandler(registry, mine);
      const watch = createCatchUpWatch({ ...mine, enqueue: (input) => jobs.enqueue(input) });
      return {
        watch,
        work: async () => {
          const job = (await w.h.meta.db.selectFrom('adminium_jobs').select(['id', 'payload']).where('kind', '=', CATCH_UP_JOB).where('status', '=', 'pending').executeTakeFirst())!;
          await w.h.meta.db.updateTable('adminium_jobs').set({ status: 'running' }).where('id', '=', job.id).execute();
          const payload = typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload;
          const result = await registry.get(CATCH_UP_JOB)!.handler(payload as never, { jobId: job.id } as never);
          await w.h.meta.db.updateTable('adminium_jobs').set({ status: 'succeeded', finishedAt: Date.now(), dedupeKey: null }).where('id', '=', job.id).execute();
          return result;
        },
      };
    };
    const one = server(CANNOT_SEVEN);
    await take('7');
    await one.watch.kept(w.h.connectionId);
    const [asked] = await w.h.meta.db.selectFrom('adminium_jobs').select(['runAt']).where('kind', '=', CATCH_UP_JOB).execute();
    expect(Number(asked!.runAt) - Date.now()).toBeGreaterThan(5_000);
    expect(Number(asked!.runAt) - Date.now()).toBeLessThanOrEqual(15_000);
    expect(await one.work()).toEqual({ planned: 0, waiting: 1 });
    // Another server, started after the first one died: it looks at once, and keeps to the time the first one wrote down.
    const two = server(CANNOT_SEVEN);
    expect(await two.watch.tick()).toBe(1);
    // Two servers' ticks are one job.
    expect(await server(CANNOT_SEVEN).watch.tick()).toBe(1);
    expect(await w.h.meta.db.selectFrom('adminium_jobs').select(['id']).where('kind', '=', CATCH_UP_JOB).where('status', '=', 'pending').execute()).toHaveLength(1);
    expect(await two.work()).toEqual({ planned: 0, waiting: 1 });
    expect(await two.watch.tick()).toBe(0);
    expect(await two.watch.tick(Date.now() + 61 * MINUTE)).toBe(1);
    // Kept while a run is under way: that run may be past it, so the next minute asks again.
    await w.h.meta.db.updateTable('adminium_jobs').set({ status: 'running' }).where('kind', '=', CATCH_UP_JOB).where('status', '=', 'pending').execute();
    await two.watch.kept(w.h.connectionId);
    await w.h.meta.db.updateTable('adminium_jobs').set({ status: 'succeeded', finishedAt: Date.now(), dedupeKey: null }).where('kind', '=', CATCH_UP_JOB).where('status', '=', 'running').execute();
    expect(await two.watch.tick()).toBe(1);
    expect(await two.watch.tick()).toBe(0);
  });

  it.skipIf(!available)('is asked for at once when the add-on answers again', async () => {
    const enqueued: { runAt?: number | undefined; payload: unknown }[] = [];
    const watch = createCatchUpWatch({ ...deps(), enqueue: async (input) => (enqueued.push(input), { status: 'pending' }) });
    await watch.answers(w.h.connectionId);
    expect(enqueued.map((job) => [job.payload, job.runAt])).toEqual([[{ connectionId: w.h.connectionId }, undefined]]);
    // A queue that cannot take it fails nobody's switch.
    await expect(createCatchUpWatch({ ...deps(), enqueue: () => Promise.reject(new Error('no queue')) }).answers(w.h.connectionId)).resolves.toBeUndefined();
  });

  it.skipIf(!available)("one table's rule that cannot be asked stops nobody else's rows, is told at once, and costs its own no day", async () => {
    const id = Number((await w.create('asks', { account_id: 1, qty: '1', status: 'draft' }))['id']);
    await w.update('asks', id, { status: 'sent' }, DESK, deaf);
    for (let at = 0; at < 3; at += 1) await take('1');
    // The first table's rule names an input the add-on does not have (any more): 'rule-invalid'.
    await setRule({ ...ASK, map: { ...ASK.map, colour: 'status' } });
    let state: { waits: Wait[]; away: Away[] } = { waits: [], away: [] };
    const days = 30;
    let planned = 0;
    const told: { table: string; reason: string; rows: number }[] = [];
    const mine = () => deps(w.decider, { cannotAsk: async ({ table, reason, rows }) => void told.push({ table, reason, rows }) });
    for (let day = 0; day < days; day += 1) {
      const out = await runCatchUp(mine(), w.h.connectionId, state.waits, { away: state.away, now: () => Date.now() + day * 24 * 60 * MINUTE });
      planned += out.planned;
      state = out;
      if (day === 0) expect(told).toEqual([{ table: expect.stringMatching(/asks/i) as string, reason: 'rule-invalid', rows: 1 }]);
    }
    expect(planned).toBe(3);
    expect(told).toHaveLength(1);
    expect(left).toEqual([]);
    expect(state.waits).toMatchObject([{ tries: 0, reason: 'rule-invalid' }]);
    // Its rule mended, it is worked out after all.
    await setRule(ASK);
    expect(await runCatchUp(mine(), w.h.connectionId, state.waits, { away: state.away, now: () => Date.now() + 31 * 24 * 60 * MINUTE })).toMatchObject({ planned: 1, waits: [] });
  }, 120_000);

  it.skipIf(!available).each([[0], [1_001]])('%i old rows left to an operator: one that fails holds the others back for five tries, not longer', async (old) => {
    await take('1');
    const [like] = await w.h.rows('SELECT * FROM ledger_kit_postings');
    const names = Object.keys(like!).filter((name) => name !== 'id');
    const text = (name: string, n: number): string => {
      if (name === 'source_row') return `'9${String(100_000 + n)}'`;
      if (name === 'at') return `'2026-11-01 10:00:00'`;
      const value = like![name];
      return value === null || value === undefined ? 'NULL' : typeof value === 'number' ? String(value) : `'${String(value)}'`;
    };
    await w.h.rows('DELETE FROM ledger_kit_postings');
    for (let from = 0; from < old; from += 200) await w.h.rows(`INSERT INTO ledger_kit_postings (${names.map(w.q).join(', ')}) VALUES ${Array.from({ length: Math.min(200, old - from) }, (_, n) => `(${names.map((name) => text(name, from + n)).join(', ')})`).join(', ')}`);
    await take('7');
    const good = await take('2');
    const registry = createJobRegistry();
    registerCatchUpHandler(registry, deps(CANNOT_SEVEN));
    let runs = 0;
    for (; runs < 12 && !(await w.receiptsOf('take', good)).some((one) => one.includes(':planned')); runs += 1) {
      await jobsRepo(w.h.meta).enqueue({ kind: CATCH_UP_JOB, payload: { connectionId: w.h.connectionId }, dedupeKey: `${CATCH_UP_JOB}:${w.h.connectionId}`, maxAttempts: 1 });
      const job = (await w.h.meta.db.selectFrom('adminium_jobs').select(['id', 'payload']).where('kind', '=', CATCH_UP_JOB).where('status', '=', 'pending').executeTakeFirst())!;
      // Every wait of the run before is over.
      for (const one of await w.h.meta.db.selectFrom('adminium_jobs').select(['id', 'payload']).where('kind', '=', CATCH_UP_JOB).where('status', '=', 'succeeded').execute()) {
        const payload = (typeof one.payload === 'string' ? JSON.parse(one.payload) : one.payload) as { waits?: Wait[] };
        if (payload.waits !== undefined) await w.h.meta.db.updateTable('adminium_jobs').set({ payload: JSON.stringify({ ...payload, waits: payload.waits.map((wait) => (wait.next === null ? wait : { ...wait, next: 1 })) }) as never }).where('id', '=', one.id).execute();
      }
      await registry.get(CATCH_UP_JOB)!.handler((typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload) as never, { jobId: job.id } as never);
      await w.h.meta.db.updateTable('adminium_jobs').set({ status: 'succeeded', finishedAt: Date.now() + runs, dedupeKey: null }).where('id', '=', job.id).execute();
    }
    expect(runs).toBeLessThanOrEqual(6);
  }, 240_000);

  it.skipIf(!available)('a kept row undone, changed or deleted before it is worked out', async () => {
    const undone = await take('5');
    await w.update('tallies', undone, { status: 'undone' });
    const changed = await take('5');
    // Refused or not: what is worked out is what the row says in the end.
    await w.update('tallies', changed, { qty: '9' }).catch(() => undefined);
    await w.writes.delete({ target: w.target('tallies'), pk: { id: changed }, context: DESK, announce: async () => undefined } as never).catch(() => undefined);
    await runCatchUp(deps(), w.h.connectionId);
    const third = (await w.h.rows('SELECT qty FROM tallies WHERE id = ' + String(changed)))[0];
    expect(await balance()).toBe(1000 - (third === undefined ? 0 : Number(third['qty'])));
    expect(await w.count('ledger_kit_postings', `state = 'unplanned'`)).toBe(0);
  }, 60_000);
});

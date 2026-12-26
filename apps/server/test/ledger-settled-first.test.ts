// SPDX-License-Identifier: MIT
/**
 * WHAT WAITS FOR AN ADD-ON, AND WHAT CANNOT WAIT WITH IT — through a whole
 * server, by the doors people use.
 *
 * A sale is saved without the add-on's answer and waits to be worked out. A
 * count that reads the same books needs it first: it has it worked out at
 * once, or is refused with what is waiting. What can never be worked out does
 * not stop the counting for ever, and is not taken off after a count in
 * silence: a person says what becomes of it. And an app the add-on is
 * switched off for is said so at once, to those who can switch it on.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CATCH_UP_JOB, HOLDS_MS, HOLDS_TRIES } from '../src/ledgers/catch-up.js';
import { ledgerKitManifest } from './fixtures/ledger-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { ledgerApp, type LedgerApp } from './ledger-app.helpers.js';

type Doc = Record<string, unknown>;
const pk = { ref: 'id', type: 'int', role: 'pk' };
const en = (text: string) => ({ 'en-US': text });
const rows = (ref: string, label: string, action: string): Doc => ({
  ref,
  label: en(label),
  labelPlural: en(label),
  columns: [pk, { ref: 'account', type: 'int', nullable: true, rules: { addOnLink: { addOn: 'ledger-kit', table: 'accounts' } } }, { ref: 'qty', type: 'int' }],
  postings: [{ id: ref, into: { addOn: 'ledger-kit', ledger: 'units', action }, post: { on: { create: true } }, map: { account: 'account', quantity: 'qty' } }],
});
const app = (): Doc => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'stall',
  name: 'Stall',
  version: '0.1.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'd', fallback: 'd' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.4.1' },
  // Suggested, not required: an app that requires an add-on cannot have it switched off.
  addOns: { suggests: [{ key: 'ledger-kit', range: '>=1.0.0', reason: en('Keeps the stock.') }] },
  requiredSchema: { prefixed: true, tables: [rows('sales', 'Sales', 'use'), rows('counts', 'Counts', 'count')] },
  pages: [{ ref: 'sales', template: 'page-crud', title: { key: 't', fallback: 'Sales' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'sales' } }],
  frontends: [{ side: 'staff', kind: 'none' }],
});

/** The kit whose counts need every row before them worked out. */
function kit(): Doc {
  const doc = ledgerKitManifest() as Doc & { compatibility: Doc; addOn: { ledgers: [{ actions: Record<string, Doc> }] } };
  doc.addOn.ledgers[0].actions['count'] = { ...doc.addOn.ledgers[0].actions['count'], settledFirst: true };
  doc.compatibility = { ...doc.compatibility, minAdminiumVersion: '0.4.17' };
  return doc;
}

describe.each(LEGS)('rows that wait, and a count — %s', (dialect, available) => {
  let w: LedgerApp;
  let account: number;
  const misbehave = (how: string | null) => w.rows(`UPDATE {ledger_kit_settings} SET misbehave = ${how === null ? 'NULL' : `'${how}'`}`);
  const taken = async () => Number((await w.rows(`SELECT taken FROM {ledger_kit_accounts} WHERE id = ${String(account)}`))[0]!['taken']);
  const sell = (qty: number) => w.made(w.make('boss', 'stall_sales', { account, qty }));
  const count = (qty: number) => w.make('boss', 'stall_counts', { account, qty });
  const states = async () => (await w.rows('SELECT source_row, action, state, rows FROM {ledger_kit_postings} ORDER BY id'.replace(' rows ', ' {rows} '))).map((row) => `${String(row['action'])}:${String(row['state'])}:${String(row['rows'])}`);
  const waiting = async () => (await w.send('boss', 'GET', `/api/v1/ledgers/waiting?connectionId=${w.h.connectionId}`)).json() as { ledgers: { waiting: number; rows: Doc[] }[] };
  const ask = (what: string, payload: Doc = {}) => w.send('boss', 'POST', `/api/v1/ledgers/ledger-kit/units/${what}`, { connectionId: w.h.connectionId, ...payload });
  /** What each of the server's keepers was told, one of them for all: every one hears it, and hears it once. */
  const notices = async () => {
    const all = await w.h.meta.db.selectFrom('adminium_notifications').select(['userId', 'kind', 'title', 'body']).where('kind', 'like', 'ledgers.%').execute();
    const keepers = [...new Set(all.map((one) => one.userId))];
    const of = (keeper: unknown) => all.filter((one) => one.userId === keeper).map(({ userId: _who, ...told }) => told);
    for (const keeper of keepers) expect(of(keeper)).toEqual(of(keepers[0]));
    return of(keepers[0]);
  };
  /** The next look at what waits, now. */
  const work = async () => {
    await w.served.composed.jobs.enqueue({ kind: CATCH_UP_JOB, payload: { connectionId: w.h.connectionId }, dedupeKey: `${CATCH_UP_JOB}:${w.h.connectionId}` });
    await w.h.meta.db.updateTable('adminium_jobs').set({ runAt: Date.now() - 1 }).where('status', '=', 'pending').where('kind', '=', CATCH_UP_JOB).execute();
    while ((await w.served.composed.jobs.worker.runOnce()) > 0);
  };
  /** A moment as this engine keeps it: Postgres with its zone, the others on this server's clock. */
  const stored = (at: number): string => {
    if (dialect === 'postgres') return new Date(at).toISOString();
    const here = new Date(at - new Date(at).getTimezoneOffset() * 60_000).toISOString();
    return here.slice(0, 23).replace('T', ' ');
  };
  /** It has been tried more often than it may hold the others back. */
  const wornOut = async () => {
    await work();
    const jobs = await w.h.meta.db.selectFrom('adminium_jobs').select(['id', 'payload']).where('kind', '=', CATCH_UP_JOB).where('status', '=', 'succeeded').execute();
    for (const job of jobs) {
      const payload = (typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload) as { waits?: { tries: number }[] };
      await w.h.meta.db.updateTable('adminium_jobs').set({ payload: JSON.stringify({ ...payload, waits: (payload.waits ?? []).map((wait) => ({ ...wait, tries: HOLDS_TRIES + 1 })) }) as never }).where('id', '=', job.id).execute();
    }
  };

  beforeAll(async () => {
    if (!available) return;
    w = await ledgerApp(dialect, app(), { kit: kit(), attach: true });
    account = await w.made(w.make('boss', 'ledger_kit_accounts', { name: 'Salt', opening: '100', reorder_at: '2', allow_below: true }));
  }, 240_000);
  afterAll(async () => {
    await w?.close();
  });

  it.skipIf(!available)('a count is refused while a sale before it cannot be worked out, and has it worked out as soon as it can', async () => {
    await misbehave('throw');
    await sell(3);
    expect(await states()).toEqual(['use:unplanned:0']);
    const refused = await count(1);
    expect(refused.statusCode, refused.body).toBe(409);
    expect((refused.json() as { error: Doc }).error).toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'rows-waiting', waiting: 1 } });
    expect((refused.json() as { error: Doc }).error['message']).toMatch(/still being worked out.*Try again/);
    expect(await w.rows('SELECT id FROM {stall_counts}')).toEqual([]);

    await misbehave(null);
    expect((await count(1)).statusCode).toBe(201);
    expect(await states()).toEqual(['use:planned:1', 'count:planned:1']);
    expect(await taken()).toBe(4);
    expect(await waiting()).toEqual({ ledgers: [] });
  }, 120_000);

  it.skipIf(!available)('a sale that cannot be worked out for long lets the count past, and then only a person says what becomes of it', async () => {
    const before = await taken();
    await misbehave('throw');
    await sell(5);
    await sell(7);
    // Asked for in vain a while ago: Adminium goes on asking, and a person may settle it now.
    await work();
    const at = async (id: string, to: string) => w.rows(`UPDATE {ledger_kit_postings} SET at = '${to}' WHERE id = ${id}`);
    const first = (await waiting()).ledgers[0]!.rows[0]!;
    expect(first).toMatchObject({ left: false, closes: false, reason: 'planner-failed' });
    expect(first['next']).not.toBeNull();
    const since = String(first['since']);
    await at(String(first['receipt']), stored(Date.now() - HOLDS_MS - 60_000));
    expect((await waiting()).ledgers[0]!.rows[0]).toMatchObject({ left: false, closes: true, next: first['next'], reason: 'planner-failed' });
    await at(String(first['receipt']), stored(Date.parse(since)));
    // The first holds the second back until its first tries are over; then the second is tried as often.
    await wornOut();
    await wornOut();
    await misbehave(null);
    // The code is well again, and the count is saved: whether it has the sales in it nobody can tell.
    expect((await count(1)).statusCode).toBe(201);
    await work();
    await work();
    expect(await taken()).toBe(before + 1);
    const [still] = (await waiting()).ledgers;
    expect(still).toMatchObject({ waiting: 2, rows: [{ table: 'Sales', left: true, closes: true, next: null, reason: 'counted-since' }, { left: true, closes: true, reason: 'counted-since' }] });
    expect((await notices()).filter((notice) => notice.kind === 'ledgers.rows-left')).toHaveLength(1);

    // Asked for all together, they are left out: only by name.
    expect((await ask('catch-up')).json()).toMatchObject({ planned: 0, left: 2, refused: [{ reason: 'counted-since' }, { reason: 'counted-since' }] });
    const [five, seven] = still!.rows.map((row) => String(row['receipt']));
    expect((await ask('close', { receipts: [five] })).json()).toEqual({ closed: 1, left: 1 });
    expect(await taken()).toBe(before + 1);
    // Closed is closed: it is neither closed again nor worked out.
    expect((await ask('close', { receipts: [five] })).json()).toEqual({ closed: 0, left: 1 });
    expect((await ask('catch-up', { receipts: [five] })).json()).toMatchObject({ planned: 0, left: 1 });
    expect((await ask('catch-up', { receipts: [seven] })).json()).toMatchObject({ planned: 1, left: 0 });
    expect(await taken()).toBe(before + 8);
    expect(await waiting()).toEqual({ ledgers: [] });
    const log = await w.h.meta.db.selectFrom('adminium_audit_log').select(['changes']).where('action', '=', 'ledger.closed').execute();
    expect(log.map((entry) => (typeof entry.changes === 'string' ? entry.changes : JSON.stringify(entry.changes))).some((changes) => changes.includes(`"receipt":"${five!}"`))).toBe(true);
    // The next count has nothing in its way.
    expect((await count(1)).statusCode).toBe(201);
  }, 120_000);

  it.skipIf(!available)('an app the add-on is switched off for: its rows wait, those who can switch it on are told why at once, and one switch has them worked out', async () => {
    const before = await taken();
    const off = (enabled: boolean) => w.send('boss', 'PATCH', '/api/v1/add-ons/ledger-kit', { attachedTo: 'stall', enabled });
    await misbehave('throw');
    await sell(2);
    await misbehave(null);
    expect((await off(false)).statusCode).toBe(200);
    await work();
    const told = (await notices()).filter((notice) => notice.kind === 'ledgers.rule-stops');
    expect(told).toHaveLength(1);
    expect(told[0]!.title).toMatch(/Sales/);
    expect(told[0]!.body).toMatch(/switched off for the app.*Switch it on/);
    expect(await waiting()).toMatchObject({ ledgers: [{ waiting: 1, rows: [{ left: false, closes: true, reason: 'switched-off-for-app' }] }] });
    // Told once, however often it is looked at.
    await work();
    expect((await notices()).filter((notice) => notice.kind === 'ledgers.rule-stops')).toHaveLength(1);
    expect((await off(true)).statusCode).toBe(200);
    // Nothing is waited for: the next look has it.
    await work();
    expect(await taken()).toBe(before + 2);
    expect(await waiting()).toEqual({ ledgers: [] });
  }, 120_000);
});

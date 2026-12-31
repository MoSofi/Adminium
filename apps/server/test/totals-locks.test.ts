// SPDX-License-Identifier: MIT
/**
 * Two people save many rows at the same moment, and their saves share nothing.
 * Neither may be refused, also in a new shop, whose tables are so small that
 * a database left to choose reads (and on MySQL locks) all of their rows.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { manyRowsManifest } from './many-rows.fixture.js';
import { LEGS, said, wholeServer, type Dialect, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).PERCENT_BY_FLOOR }));

const PAIRS = 6;

describe.each(LEGS)('two saves that share nothing — %s', (dialect: Dialect, available) => {
  let s: WholeServer;
  const name = (ref: string) => (dialect === 'postgres' ? s.t(ref) : s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1));
  beforeAll(async () => {
    if (available) s = await wholeServer(dialect, manyRowsManifest());
  }, 300_000);
  afterAll(async () => s?.close());

  const bill = (n: number) => ({ values: { fee: '1' }, children: { dues: [{ values: { name: 'Fee', price: String(1 + (n % 7)) } }] } });
  const round = (words: string, bills: number) =>
    s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('rounds')}`, { values: { name: words }, children: { bills: Array.from({ length: bills }, (_, n) => bill(n)) } });

  it.runIf(available)('both go in, on tables emptied before each pair, and every total is right', async () => {
    const answers: string[] = [];
    for (let turn = 0; turn < PAIRS; turn += 1) {
      for (const ref of ['messages', 'payments', 'dues', 'bills', 'rounds']) await s.rows(`DELETE FROM ${name(ref)}`);
      const both = [() => round(`${String(turn)} a`, 150), () => round(`${String(turn)} b`, 150)];
      // SQLite has one writer: one after the other.
      if (dialect === 'sqlite') for (const one of both) answers.push(said(await one()));
      else answers.push(...(await Promise.all(both.map((one) => one()))).map(said));
      const totals = await s.rows(`SELECT r.payers, r.total, (SELECT SUM(b.total) FROM ${name('bills')} b WHERE b.round_id = r.id) AS bills FROM ${name('rounds')} r`);
      expect(totals.map((row) => [Number(row['payers']), Number(row['total'])])).toEqual(totals.map((row) => [150, Number(row['bills'])]));
    }
    expect(answers).toEqual(Array.from({ length: PAIRS * 2 }, () => 'ok'));
  }, 600_000);

  it.runIf(available && dialect !== 'sqlite')('a clerk changes an old bill while a large round is saved', async () => {
    const old = (await s.make('owner', 'bills', { fee: '1' })).json<{ data: { id: unknown } }>().data.id;
    const answers: string[] = [];
    let busy = true;
    const saving = round('Long', 300).then((reply) => {
      busy = false;
      return said(reply);
    });
    while (busy) {
      answers.push(said(await s.change('owner', 'bills', old, { fee: String(1 + (answers.length % 5)) })));
      await new Promise((done) => setTimeout(done, 100));
    }
    expect([await saving, ...answers.filter((one) => one !== 'ok')]).toEqual(['ok']);
  }, 600_000);
});

// SPDX-License-Identifier: MIT
/**
 * A POSTING THAT MAY NAME A ROW AND NEED NOT (`rowRef?`), on SQLite, Postgres
 * and MySQL: material taken for a job, or for none. With a job the add-on's
 * code is handed the job's table and key; without one it is handed nothing,
 * a read by it finds nothing, and the save goes through. And the word an
 * add-on has for what is set apart: `blocked`, as a refusal and as a note.
 */
import { LEDGER_READS_FLOOR } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { loadDecider } from '../src/add-ons/decide.js';
import type { PostedOutcome } from '../src/crud/ledger-write.js';
import { LEDGER_KIT_SERVER, ledgerKitManifest } from './fixtures/ledger-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { DESK, ledgerWorld, type LedgerWorld } from './ledger.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).LEDGER_READS_FLOOR }));

const TAKE = { id: 'take', into: { addOn: 'ledger-kit', ledger: 'units', action: 'count' }, map: { account: 'account_id', quantity: 'qty', job: 'job_id' }, post: { on: { create: true } } };
/** The same with no word of a job at all. */
const PLAIN = { ...TAKE, id: 'plain', map: { account: 'account_id', quantity: 'qty' } };

/** Says what it was handed, and how much its read by the job found; an account named B is blocked, C only said to be. */
const CODE = `${LEDGER_KIT_SERVER.toString('utf8')}
;var __was = module.exports.rows; module.exports = { rows: function (input) {
  var line = input.lines[0], name = input.reads.accounts.length === 0 ? '' : input.reads.accounts[0].name;
  if (name === 'B') return { rows: [], refusals: [{ line: line.line, reason: 'blocked', item: name }] };
  var out = __was(input), job = line.inputs.job;
  out.notes = [{ line: line.line, note: name === 'C' ? 'blocked' : 'to-check', item: JSON.stringify([job === null ? null : [job.table.split(/[.:]/).pop(), job.row], input.reads.held.length]) }];
  return out;
} };`;

describe.each(LEGS)('a row that may be handed over — %s', (dialect, available) => {
  let w: LedgerWorld;
  const take = async (table: string, values: Record<string, unknown>) => {
    const decider = loadDecider({ key: 'ledger-kit', version: '1.0.0', path: 'dist/server.js', bytes: Buffer.from(CODE) });
    const said: PostedOutcome[] = [];
    await w.service({ decider: (key) => (key === 'ledger-kit' ? decider : null) }).create({ target: w.target(table), values: { account_id: 1, qty: '1', ...values }, context: DESK, announce: async (_row, _values, outcomes) => void said.push(...(outcomes ?? [])) });
    return said.flatMap((one) => (one.notes ?? []).map((note) => [note.note, JSON.parse(note.item!) as unknown]));
  };

  beforeAll(async () => {
    if (!available) return;
    const manifest = ledgerKitManifest() as Record<string, unknown> & { compatibility: Record<string, unknown>; addOn: { ledgers: [{ actions: Record<string, { inputs: Record<string, string>; reads: unknown[] }> }] } };
    manifest.compatibility = { ...manifest.compatibility, minAdminiumVersion: LEDGER_READS_FLOOR };
    const count = manifest.addOn.ledgers[0].actions['count']!;
    count.inputs = { ...count.inputs, job: 'rowRef?' };
    // Any table with a whole-number key will do to see that a read by the job runs, and runs dry without one.
    count.reads = [...count.reads, { as: 'held', table: 'accounts', by: [{ column: 'id', from: 'input.job.row' }] }];
    const columns = 'account_id INT NULL, qty DECIMAL(12,3) NULL, job_id INT NULL, FOREIGN KEY (job_id) REFERENCES jobs(id)';
    w = await ledgerWorld(dialect, { jobs: { columns: 'name VARCHAR(40) NULL', postings: [] }, takes: { columns, postings: [TAKE] }, plain_takes: { columns, postings: [PLAIN] } }, manifest);
    await w.h.rows(`INSERT INTO ledger_kit_accounts (id, name, opening, taken, balance, allow_below, reorder_at) VALUES ${[1, 2, 3].map((id) => `(${String(id)}, '${'ABC'[id - 1]!}', 10, 0, 10, ${w.flag(true)}, 0)`).join(', ')}`);
    await w.h.rows("INSERT INTO jobs (id, name) VALUES (1, 'Roof')");
  }, 180_000);
  afterAll(async () => {
    await w?.close();
  });

  it.skipIf(!available)('hands over the job where there is one, and nothing where the link is empty or not mapped', async () => {
    expect(await take('takes', { job_id: 1 })).toEqual([['to-check', [['jobs', '1'], 1]]]);
    expect(await take('takes', {})).toEqual([['to-check', [null, 0]]]);
    expect(await take('plain_takes', { job_id: 1 })).toEqual([['to-check', [null, 0]]]);
    expect(await w.count('ledger_kit_entries')).toBe(3);
  });

  it.skipIf(!available)('takes "blocked" for a reason and for a note', async () => {
    await expect(take('takes', { account_id: 2 })).rejects.toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'blocked', item: 'B' } });
    expect(await take('takes', { account_id: 3 })).toEqual([['blocked', [null, 0]]]);
    expect(await w.count('ledger_kit_entries')).toBe(4);
  });
});

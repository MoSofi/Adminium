// SPDX-License-Identifier: MIT
/**
 * A TAX ADDED UP BY RATE (`rollup.percentBy`), through the whole server on
 * every engine: the lines of a paper are put together by their rate, each
 * rate's sum times it is rounded once, and the rates are added. Whatever moves
 * a line moves it, one row at a time or many, in the row's own currency.
 */
import { PERCENT_BY_FLOOR, validateManifest } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).PERCENT_BY_FLOOR }));

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };
const money = (ref: string, rules?: Doc) => ({ ref, type: 'decimal', scale: 'currency', nullable: true, ...(rules === undefined ? {} : { rules }) });
const TAX = { from: 'lines', via: 'paper_id', sum: 'amount', percentBy: 'rate', unlessSet: 'no_tax' };

function app({ rollup = TAX, floor = PERCENT_BY_FLOOR, tax = {} }: { rollup?: Doc; floor?: string; tax?: Doc } = {}): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'papers',
    name: 'Papers',
    version: '1.0.0',
    publisher: { id: 'local', name: 'Made here' },
    license: 'MIT',
    description: { key: 'd', fallback: 'Papers with tax.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: floor },
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'papers',
          columns: [
            id,
            { ref: 'currency', type: 'text', maxLength: 3, default: 'EUR' },
            money('net', { rollup: { from: 'lines', via: 'paper_id', sum: 'amount' } }),
            { ...money('tax'), rules: { rollup }, ...tax },
            money('total', { formula: { add: [{ coalesce: ['net', 0] }, { coalesce: ['tax', 0] }] } }),
          ],
        },
        {
          ref: 'lines',
          columns: [id, { ref: 'paper_id', type: 'fk', references: 'papers' }, { ref: 'name', type: 'text', maxLength: 40, nullable: true }, { ref: 'amount', type: 'decimal', scale: 3, nullable: true }, { ref: 'rate', type: 'decimal', scale: 3, nullable: true }, { ref: 'no_tax', type: 'text', maxLength: 40, nullable: true }],
        },
      ],
    },
    roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@papers:read', 'page:@all-papers:view'] }],
    pages: [{ ref: 'all-papers', template: 'page-crud', title: { key: 't', fallback: 'Papers' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'papers' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

describe('the word, as a manifest says it', () => {
  const issues = (over: Parameters<typeof app>[0] = {}): string => {
    const result = validateManifest({ ...app(over), publisher: { id: 'adminium', name: 'Adminium' } });
    return result.ok ? '' : result.issues.map((issue) => issue.message).join('\n');
  };
  it('is taken from its Adminium on, beside a sum and nothing that is judged row by row', () => {
    expect(issues()).toBe('');
    expect(issues({ floor: '0.4.32' })).toContain('"rollup.percentBy" is read by Adminium');
    const alone = 'a share by rate is of a `sum`, and takes no `times`, `balance` or `cap`';
    expect(issues({ rollup: { ...TAX, times: 'rate' } })).toContain(alone);
    expect(issues({ rollup: { from: 'lines', via: 'paper_id', count: true, percentBy: 'rate' } })).toContain(alone);
    expect(issues({ rollup: { ...TAX, percentBy: 'gone' } })).toContain('"lines" has no column "gone"');
    expect(issues({ rollup: { ...TAX, percentBy: 'name' } })).toContain('"lines.name" is not a number of percent');
    expect(issues({ tax: { type: 'int', scale: undefined } })).toContain('a share by rate is kept in a `money` or `decimal` column');
  });
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a tax added up by rate, on ${dialect}`, () => {
    let s: WholeServer;
    const table = (ref: string) => (dialect === 'postgres' ? s.t(ref) : s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1));
    const line = (amount: string | null, rate: string | null, more: Doc = {}) => ({ values: { amount, rate, ...more } });
    const paper = async (lines: { values: Doc }[], values: Doc = {}): Promise<number> => {
      const res = await s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('papers')}`, { values: { currency: 'EUR', ...values }, children: { lines } });
      expect(said(res), res.body).toBe('ok');
      return (res.json() as { data: { id: number } }).data.id;
    };
    const figures = async (key: number) => {
      const [row] = await s.rows(`SELECT net, tax, total FROM ${table('papers')} WHERE id = ${String(key)}`);
      return [row!['net'], row!['tax'], row!['total']].map(Number);
    };
    const linesOf = async (key: number) => (await s.rows(`SELECT id FROM ${table('lines')} WHERE paper_id = ${String(key)} ORDER BY id`)).map((row) => row['id']);
    const bulk = async (ids: readonly unknown[], values: Doc | null) => {
      const res = await s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('lines')}/bulk`, { action: values === null ? 'delete' : 'update', ids: ids.map(String), ...(values === null ? {} : { values }) });
      expect(said(res), res.body).toBe('ok');
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), {});
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('rounds each rate once, whichever way its lines came', async () => {
      const key = await paper([line('33.33', '19'), line('33.33', '19.000'), line('33.33', '19')]);
      expect(await figures(key)).toEqual([99.99, 19, 118.99]);
      const added = await s.make('owner', 'lines', { paper_id: key, amount: '0.50', rate: '7' });
      expect(said(added), added.body).toBe('ok');
      expect(await figures(key)).toEqual([100.49, 19.04, 119.53]);
    });

    it('follows a line that changes, moves, goes, or has a reason for no tax', async () => {
      const [from, to] = [await paper([line('10', '19'), line('10', '7'), line('10', null)]), await paper([line('1', '19')])];
      expect(await figures(from)).toEqual([30, 2.6, 32.6]);
      const [first, second, third] = await linesOf(from);
      expect(said(await s.change('owner', 'lines', third, { rate: '7' }))).toBe('ok');
      expect(await figures(from)).toEqual([30, 3.3, 33.3]);
      expect(said(await s.change('owner', 'lines', first, { no_tax: 'reverse-charge' }))).toBe('ok');
      expect(await figures(from)).toEqual([30, 1.4, 31.4]);
      expect(said(await s.change('owner', 'lines', second, { paper_id: to }))).toBe('ok');
      expect([await figures(from), await figures(to)]).toEqual([[20, 0.7, 20.7], [11, 0.89, 11.89]]);
      expect((await s.send('owner', 'DELETE', `/api/v1/data/${s.connectionId}/${s.t('lines')}/${String(third)}`)).statusCode).toBeLessThan(300);
      expect(await figures(from)).toEqual([10, 0, 10]);
    });

    it('follows many lines of many papers in one save', async () => {
      const keys = [await paper([line('33.33', '19'), line('33.33', '19'), line('33.33', '19')]), await paper([line('0.50', '19'), line('0.50', '7')]), await paper([line('5', '19')])];
      const all = (await Promise.all(keys.map(linesOf))).flat();
      await bulk(all, { rate: '7' });
      expect(await Promise.all(keys.map(figures))).toEqual([[99.99, 7, 106.99], [1, 0.07, 1.07], [5, 0.35, 5.35]]);
      await bulk((await linesOf(keys[1]!)), null);
      expect(await figures(keys[1]!)).toEqual([0, 0, 0]);
    });

    it('keeps the places of the row’s own currency', async () => {
      expect(await figures(await paper([line('1234', '10'), line('1', '10')], { currency: 'JPY' }))).toEqual([1235, 124, 1359]);
      expect(await figures(await paper([line('1.111', '5')], { currency: 'KWD' }))).toEqual([1.111, 0.056, 1.167]);
    });

    it('comes out right when two lines are saved at once', async () => {
      const key = await paper([]);
      const made = await Promise.all(Array.from({ length: 6 }, () => s.make('owner', 'lines', { paper_id: key, amount: '33.33', rate: '19' })));
      expect(made.map(said)).toEqual(made.map(() => 'ok'));
      expect(await figures(key)).toEqual([199.98, 38, 237.98]);
    });
  });
}

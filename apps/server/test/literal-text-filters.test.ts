// SPDX-License-Identifier: MIT
/**
 * A TEXT WITH `_`, `%`, `!` OR A BACKSLASH IS FOUND AS IT IS WRITTEN, by
 * everything that compares one, on SQLite, Postgres and MySQL:
 *
 *  - a rule on the clock whose condition says `is` or `contains`;
 *  - a list read with a caller's own `like` or `ilike`, in which a backslash
 *    takes the next letter as it is;
 *  - the activity log narrowed to one kind of action.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { auditRepo } from '@adminium/meta';

import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const en = (text: string) => ({ 'en-US': text });
const KINDS = ['in_house', 'inXhouse', '50% off', '50 off', 'a\\b', 'ab', 'new!', 'new'];

/** One rule on the clock for each kind asked with `is`, and one that asks `contains`. */
function shop(): Record<string, unknown> {
  const rule = (key: string, op: string, right: string) => ({
    key,
    name: en(key),
    enabled: true,
    trigger: { kind: 'schedule', schedule: { kind: 'interval', everyMinutes: '60' }, forEach: { table: 'jobs', once: false, where: [{ left: { field: 'kind' }, op, right }] } },
    graph: { version: 1, nodes: [{ id: 't', kind: 'trigger', title: 'When' }, { id: 'line', kind: 'action', title: 'Line', action: { kind: 'record.create', table: 'lines', values: { rule: key, job: '{{record.kind}}' } } }] },
  });
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.shop.desc', fallback: 'A shop.' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.3.28', engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'shop', label: en('Shop'), order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'jobs', columns: [id, { ref: 'kind', type: 'text', maxLength: 40 }] },
        { ref: 'lines', columns: [id, { ref: 'rule', type: 'text', maxLength: 40 }, { ref: 'job', type: 'text', maxLength: 40 }] },
      ],
    },
    roles: [{ key: 'manager', name: 'Manager', permissions: ['table:@jobs:read', 'page:@shop-jobs:view'] }],
    pages: [{ ref: 'shop-jobs', template: 'page-crud', title: { key: 't.jobs', fallback: 'Jobs' }, nav: { group: 'shop', icon: 'list', order: 1 }, bindings: { rows: 'jobs' } }],
    automations: [rule('is-line', 'is', 'IN_house'), rule('is-percent', 'is', '50% off'), rule('is-slash', 'is', 'a\\b'), rule('is-bang', 'is', 'new!'), rule('holds', 'contains', 'n_H')],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a text is found as it is written, on ${dialect}`, () => {
    let s: WholeServer;
    beforeAll(async () => {
      s = await wholeServer(dialect, shop(), { people: { mia: ['manager'] } });
      for (const kind of KINDS) expect((await s.make('owner', 'jobs', { kind })).statusCode).toBeLessThan(300);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('by a rule on the clock', async () => {
      await s.tick();
      await s.jobs();
      const lines = await s.rows('SELECT rule, job FROM shop_lines ORDER BY rule');
      expect(lines.map((line) => `${String(line['rule'])}: ${String(line['job'])}`)).toEqual(['holds: in_house', 'is-bang: new!', 'is-line: in_house', 'is-percent: 50% off', 'is-slash: a\\b']);
    });

    it('by a list read with a pattern of the caller’s own', async () => {
      const kinds = async (op: string, value: string): Promise<string[]> => {
        const res = await s.get('mia', `/api/v1/data/${s.connectionId}/${s.t('jobs')}?where=${encodeURIComponent(JSON.stringify({ column: 'kind', op, value }))}`);
        expect(res.statusCode, res.body).toBe(200);
        return (res.json() as { data: { kind: string }[] }).data.map((row) => row.kind).sort();
      };
      for (const op of ['like', 'ilike']) {
        expect(await kinds(op, '%n\\_h%'), op).toEqual(['in_house']);
        expect(await kinds(op, '50\\%%'), op).toEqual(['50% off']);
        expect(await kinds(op, 'a\\\\b'), op).toEqual(['a\\b']);
        expect(await kinds(op, 'new!'), op).toEqual(['new!']);
        // Not escaped, they stay what a pattern makes of them; an escaped plain letter is that letter.
        expect(await kinds(op, 'in_house'), op).toEqual(['inXhouse', 'in_house']);
        expect(await kinds(op, '\\new'), op).toEqual(['new']);
      }
      expect(await kinds('ilike', 'IN\\_HOUSE')).toEqual(['in_house']);
    });

    it('by the activity log, narrowed to one kind of action', async () => {
      for (const action of ['price_list.create', 'priceXlist.create']) await auditRepo(s.meta).append({ actorKind: 'system', actorId: null, actorLabel: 'system', category: 'data', action });
      const res = await s.get('owner', '/api/v1/audit?resource=price_list');
      expect((res.json() as { entries: { action: string }[] }).entries.map((entry) => entry.action)).toEqual(['price_list.create']);
    });
  });
}

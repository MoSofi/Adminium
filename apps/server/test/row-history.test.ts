// SPDX-License-Identifier: MIT
/**
 * WHO READS WHAT HAPPENED TO A ROW (`table.history: "named"`), against the
 * whole server on every engine (the firm of `row-limit-world.ts`).
 *
 * Deals and follow-ups keep their history to who names it; quotes say
 * nothing. Deal 1 was changed, deal 4 never was, and follow-up 2 (Omar's,
 * under deal 1) was removed.
 *
 *   dana   Viewer: reads every row, names no table
 *   omar   a role that names the history of deals and follow-ups
 *   lena   reads every row as a Viewer, and by a second role the history of
 *          her own deals (she leads South, and works beside everybody)
 *   sam    reads and names the history of his own deals, and no more
 *   kim    Admin: every action on every table, by a wildcard
 *
 * A rule set off by a change tells of it, so it stands on the right of whoever
 * wrote it, when it is saved, switched on, copied and tried, and at each run.
 */
import { auditRepo, automationRunsRepo, automationsRepo, overridesRepo, permissionsRepo, rolesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { applyOverrides } from '../src/connections/effective-schema.js';
import { automationHashOf } from '../src/apps/manifest-automations.js';
import { tableOpsFor } from '../src/apps/manifest-rules.js';
import { grantMatches, grantsFromMatrixRows, matrixRowsFromGrants } from '../src/rbac/permissions.js';
import { requestReadsHistory } from '../src/rbac/row-history.js';
import { holdsRows } from '../src/rbac/role-within.js';
import { ENGINES, world, type PersonName, type TableName, type World } from './row-limit-world.js';

const OWN = { reach: 'own' } as const;
type Who = PersonName | 'owner';

describe('the right to a table\'s history, as a rule', () => {
  it('is never what a wildcard action stands for', () => {
    expect(grantMatches('table:*:*:*', 'table:c1:public.shifts:history')).toBe(false);
    expect(grantMatches('table:*:*:history', 'table:c1:public.shifts:history')).toBe(true);
    const [row] = matrixRowsFromGrants(['table:c1:public.shifts:*']).rows;
    expect(row?.actions).not.toHaveProperty('history');
    const kept = matrixRowsFromGrants(['table:c1:public.shifts:read', 'table:c1:public.shifts:history']).rows;
    expect(grantsFromMatrixRows(kept.map((one) => ({ id: 'x', roleId: 'r', ...one })))).toEqual(['table:c1:public.shifts:read', 'table:c1:public.shifts:history']);
  });

  it('is one rule of the table, read back as written', () => {
    expect(tableOpsFor({ history: 'named' })).toEqual([{ op: 'table.history', value: { history: 'named' } }]);
    expect(tableOpsFor({})).toEqual([]);
    const model = { dialect: 'postgres', name: 'u', defaultSchema: 'public', schemas: ['public'], enums: [], relations: [], tables: [{ id: 'public.shifts', schema: 'public', name: 'shifts', kind: 'table', primaryKey: ['id'], columns: [{ name: 'id', logicalType: 'integer', nullable: false, isPrimaryKey: true, semantics: null }] }] };
    const rule = { id: 'o', connectionId: 'c1', op: 'table.history', tableName: 'public.shifts', columnName: null, value: { history: 'named' }, origin: 'app', llmRunId: null, status: 'active', createdBy: null, createdAt: 1, updatedAt: 1 };
    expect(applyOverrides(model as never, [rule] as never).tables[0]?.history).toBe('named');
    expect(applyOverrides(model as never, []).tables[0]?.history).toBeUndefined();
  });
});

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`who reads what happened to a row [${dialect}]`, () => {
    let w: World;
    const cookies = new Map<Who, string>();
    const ask = async (who: Who, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, payload?: Record<string, unknown>): Promise<{ status: number; body: Record<string, unknown> }> => {
      if (!cookies.has(who)) cookies.set(who, who === 'owner' ? w.owner.cookie : (await w.signIn(who)).cookie);
      const res = await w.app.inject({ method, url: `/api/v1/${path}`, headers: { cookie: cookies.get(who)! }, ...(payload === undefined ? {} : { payload }) });
      return { status: res.statusCode, body: JSON.parse(res.body === '' ? '{}' : res.body) as Record<string, unknown> };
    };
    const rows = (path: string): string => `data/${w.connectionId}/${path}`;
    const status = async (who: Who, path: string): Promise<number> => (await ask(who, 'GET', rows(path))).status;
    /** The tables a reader's activity log names among the entries about records. */
    const logged = async (who: Who, filter = ''): Promise<string[]> => {
      const res = await ask(who, 'GET', `audit?category=data&limit=100${filter}`);
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      return [...new Set((res.body['entries'] as { entity: { table: string } }[]).map((entry) => entry.entity.table.split('.').at(-1)!))].sort();
    };

    beforeAll(async () => {
      w = await world(dialect);
      const rule = (op: string, table: TableName, value: Record<string, unknown>) => overridesRepo(w.meta).create({ connectionId: w.connectionId, op, tableName: w.id(table), value, origin: 'user' } as never);
      await rule('table.history', 'deals', { history: 'named' });
      await rule('table.history', 'followups', { history: 'named' });
      await rule('table.removal', 'followups', { history: true });
      await rule('table.removal', 'quotes', { history: true });
      await w.system('auditor', ['audit.read']);
      await w.role('planner', { deals: { actions: ['read', 'history'] }, followups: { actions: ['read', 'history'] }, quotes: { actions: ['read'] } });
      await w.role('lead', { deals: { actions: ['read', 'history'], rows: { read: OWN } } });
      for (const person of ['dana', 'omar', 'lena', 'kim'] as const) await w.give(person, 'auditor');
      await w.give('dana', 'viewer');
      await w.give('omar', 'planner');
      await w.give('lena', 'viewer');
      await w.give('lena', 'lead');
      await w.give('sam', 'lead');
      await w.give('kim', 'admin');
      for (const [path, values] of [['deals/1', { title: 'Moved' }], ['deals/5', { title: 'Hers' }], ['quotes/1', { total: 111 }]] as const) {
        const res = await ask('owner', 'PATCH', rows(`${w.id(path.split('/')[0] as TableName)}/${path.split('/')[1]!}`), { values });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
      }
      for (const path of [`${w.id('followups')}/2`, `${w.id('followups')}/3`]) expect((await ask('owner', 'DELETE', rows(path))).status).toBeLessThan(300);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });

    it('is refused to who reads the row and names no table, an Admin too', async () => {
      for (const who of ['dana', 'kim'] as const) {
        expect(await status(who, `${w.id('deals')}/1`)).toBe(200);
        expect(await status(who, `${w.id('deals')}/1/history`)).toBe(403);
      }
    });

    it('answers a changed row and one that never was in the same words', async () => {
      const [changed, still] = [await ask('dana', 'GET', rows(`${w.id('deals')}/1/history`)), await ask('dana', 'GET', rows(`${w.id('deals')}/4/history`))];
      const said = (one: typeof changed): unknown => {
        const { requestId: _id, ...rest } = (one.body['error'] ?? one.body) as Record<string, unknown>;
        return rest;
      };
      expect([changed.status, said(changed)]).toEqual([403, said(still)]);
      expect(still.status).toBe(403);
      // …and so it is for somebody who reads the history of other rows.
      const hers = await ask('lena', 'GET', rows(`${w.id('deals')}/1/history`));
      expect([hers.status, said(hers)]).toEqual([403, said(still)]);
    });

    it('is read by who names it, and by the Super Admin', async () => {
      for (const who of ['omar', 'owner'] as const) {
        const res = await ask(who, 'GET', rows(`${w.id('deals')}/1/history`));
        expect(res.status).toBe(200);
        expect((res.body['entries'] as { actorLabel: string }[]).length).toBe(1);
      }
    });

    it('reaches the rows of the role that names it, not what another role reads', async () => {
      expect(await status('lena', `${w.id('deals')}/1`)).toBe(200);
      expect(await status('lena', `${w.id('deals')}/5/history`)).toBe(200);
      expect(await status('lena', `${w.id('deals')}/1/history`)).toBe(403);
      // A row that is not theirs to read stays one that is not there.
      expect(await status('sam', `${w.id('deals')}/6/history`)).toBe(200);
      expect(await status('sam', `${w.id('deals')}/1/history`)).toBe(404);
    });

    it('leaves a table that says nothing as it was', async () => {
      for (const who of ['dana', 'kim', 'omar'] as const) expect(await status(who, `${w.id('quotes')}/1/history`)).toBe(200);
    });

    it('holds the rows that were removed, and their history', async () => {
      const under = `${w.id('deals')}/1/removed/${w.id('followups')}`;
      for (const who of ['dana', 'kim', 'lena'] as const) {
        expect(await status(who, under)).toBe(403);
        expect(await status(who, `${under}/2/history`)).toBe(403);
      }
      const res = await ask('omar', 'GET', rows(under));
      expect((res.body['removed'] as { key: string }[]).map((one) => one.key)).toEqual(['2']);
      expect(await status('omar', `${under}/2/history`)).toBe(200);
      // A table that says nothing keeps answering its readers.
      expect(await status('dana', `${w.id('deals')}/1/removed/${w.id('quotes')}`)).toBe(200);
    });

    it('holds a removed row to the reach of the role that names the history', async () => {
      await w.role('own-notes', { followups: { actions: ['read', 'history'], rows: { read: OWN } } });
      await w.give('lena', 'own-notes');
      // Every follow-up is hers to read as a Viewer, and none of the removed ones was hers.
      const res = await ask('lena', 'GET', rows(`${w.id('deals')}/1/removed/${w.id('followups')}`));
      expect([res.status, res.body['removed']]).toEqual([200, []]);
      expect(await status('lena', `${w.id('deals')}/1/removed/${w.id('followups')}/2/history`)).toBe(404);
      await w.take('lena', 'own-notes');
    });

    it('holds the activity log: its list, its filter and one entry', async () => {
      expect(await logged('owner')).toEqual(['deals', 'followups', 'quotes']);
      expect(await logged('omar')).toEqual(['deals', 'followups', 'quotes']);
      // The log is not cut down to some rows: who reads the history of a part reads none of it there.
      for (const who of ['dana', 'kim', 'lena'] as const) {
        expect(await logged(who)).toEqual(['quotes']);
        expect(await logged(who, `&connectionId=${w.connectionId}&entityTable=${w.id('deals')}&entityId=1`)).toEqual([]);
      }
      const all = await auditRepo(w.meta).list({ category: 'data' });
      const entry = all.find((one) => (one.entity as { table?: string } | null)?.table === w.id('deals'))!;
      expect((await ask('dana', 'GET', `audit/${entry.id}`)).status).toBe(404);
      expect((await ask('omar', 'GET', `audit/${entry.id}`)).status).toBe(200);
    });

    it('is given for every table by its very name', async () => {
      const role = await rolesRepo(w.meta).create({ slug: 'historian', name: 'Historian' });
      for (const row of matrixRowsFromGrants(['table:*:*:history']).rows) await permissionsRepo(w.meta).grant(role.id, row.resourceKind, row.resourceRef, row.actions);
      await w.give('dana', 'historian');
      expect(await status('dana', `${w.id('deals')}/1/history`)).toBe(200);
      expect(await logged('dana')).toEqual(['deals', 'followups', 'quotes']);
      await w.take('dana', 'historian');
      expect(await status('dana', `${w.id('deals')}/1/history`)).toBe(403);
    });

    it('is not handed on by who does not hold it, nor wider than they do', async () => {
      const grant = (actions: string[], read?: object) => [{ resourceKind: 'table' as const, resourceRef: `${w.connectionId}/${w.id('deals')}`, actions: { read: false, create: false, update: false, delete: false, export: false, import: false, ...Object.fromEntries(actions.map((one) => [one, true])), ...(read === undefined ? {} : { rowLimit: { read } }) } as never }];
      const [admin, lead, planner] = [await w.setOf('kim'), await w.setOf('lena'), await w.setOf('omar')];
      expect(holdsRows(admin, grant(['read']))).toBe(true);
      expect(holdsRows(admin, grant(['read', 'history']))).toBe(false);
      expect(holdsRows(lead, grant(['read']))).toBe(true);
      expect(holdsRows(lead, grant(['read', 'history']))).toBe(false);
      expect(holdsRows(lead, grant(['read', 'history'], OWN))).toBe(true);
      expect(holdsRows(planner, grant(['read', 'history']))).toBe(true);
    });

    it('decides who is told the name of who changed a field', async () => {
      const told = async (who: PersonName, table: TableName): Promise<boolean> => {
        const set = await w.setOf(who);
        return requestReadsHistory(w.meta, { server: { rbac: { resolve: async () => set } } } as never, w.connectionId, w.id(table));
      };
      expect([await told('dana', 'deals'), await told('kim', 'deals'), await told('lena', 'deals'), await told('omar', 'deals')]).toEqual([false, false, false, true]);
      expect([await told('dana', 'quotes'), await told('sam', 'quotes')]).toEqual([true, true]);
    });

    it('holds the row that set a rule off, not that the rule ran', async () => {
      await w.system('auditor', ['automations.manage']);
      const rule = await automationsRepo(w.meta).create({ name: 'Moved', connectionId: w.connectionId, trigger: { kind: 'record', event: 'updated', connectionId: w.connectionId, table: w.id('deals'), watch: true }, graph: { version: 1, nodes: [{ id: 'n1', kind: 'trigger', title: 'When a deal changes' }] }, createdBy: w.owner.id } as never);
      const run = await automationRunsRepo(w.meta).begin(
        { automationId: rule.id, dedupeKey: `history-${dialect}`, origin: 'watch', triggerEvent: { event: 'record.updated', origin: 'watch', hops: 0, record: { connectionId: w.connectionId, table: w.id('deals'), pk: { id: 1 }, label: 'Deal 1' }, snapshot: { id: 1 }, occurredAt: Date.now() } } as never,
        Date.now(),
      );
      const seen = async (who: Who): Promise<unknown> => {
        const res = await ask(who, 'GET', `automation-runs/${run!.id}`);
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        return (res.body['run'] as { triggerEvent: { record: { label: string } | null } }).triggerEvent.record?.label ?? null;
      };
      expect([await seen('dana'), await seen('lena'), await seen('omar'), await seen('owner')]).toEqual([null, null, 'Deal 1', 'Deal 1']);
    });

    describe('a rule', () => {
      const trigger = (table: TableName) => ({ kind: 'record', connectionId: w.connectionId, table: w.id(table), event: 'updated', watch: false, when: [] });
      const telling = (who: PersonName, word: string, column = 'title') => ({ version: 1, nodes: [{ id: 'n1', kind: 'trigger', title: 'Trigger' }, { id: 'n2', kind: 'action', title: 'Tell', onError: false, action: { kind: 'notification', to: { users: [w.people[who]] }, title: `${word} {{was.${column}}} to {{record.${column}}}`, body: null } }] });
      const body = (who: PersonName, word: string, table: TableName = 'deals') => ({ name: word, connectionId: w.connectionId, enabled: true, trigger: trigger(table), graph: telling(who, word) });
      /** Everything due, as often as a run needs. */
      const ran = async (): Promise<void> => {
        for (let i = 0; i < 3; i += 1) {
          await w.meta.db.updateTable('adminium_jobs').set({ runAt: 0 } as never).where('status', '=', 'pending' as never).execute();
          await w.jobs();
        }
      };
      const move = async (title: string): Promise<void> => {
        expect((await ask('owner', 'PATCH', rows(`${w.id('deals')}/1`), { values: { title } })).status).toBe(200);
        await ran();
      };
      const told = async (who: PersonName): Promise<string> => JSON.stringify((await ask(who, 'GET', 'me/notifications?limit=50')).body);
      const reasonOf = (res: { status: number; body: Record<string, unknown> }) => [res.status, ((res.body['error'] as { details?: { reason?: string } } | undefined)?.details ?? {}).reason];

      it('that tells a change is saved, switched on, copied and tried by who reads the whole history alone', async () => {
        // An Admin reads every row; Lena the history of her own deals.
        for (const who of ['kim', 'lena'] as const) expect(reasonOf(await ask(who, 'POST', 'automations', body(who, 'ZQNO'))), who).toEqual([403, 'history']);
        // A table that says nothing asks for nothing more.
        expect((await ask('kim', 'POST', 'automations', { ...body('kim', 'ZQQUOTE', 'quotes'), graph: telling('kim', 'ZQQUOTE', 'total') })).status).toBe(201);
        const made = await ask('owner', 'POST', 'automations', { ...body('kim', 'ZQOWNER'), enabled: false });
        expect(made.status, JSON.stringify(made.body)).toBe(201);
        const id = made.body['id'] as string;
        for (const [method, path, payload] of [['PATCH', '', { enabled: true }], ['PATCH', '', { graph: telling('kim', 'ZQELSE') }], ['POST', '/duplicate', {}], ['POST', '/test', { trigger: trigger('deals'), graph: telling('kim', 'ZQTRY') }]] as const) expect(reasonOf(await ask('kim', method, `automations/${id}${path}`, payload)), `${method}${path}`).toEqual([403, 'history']);
        // Its name, and switching it off, tell nothing.
        expect((await ask('kim', 'PATCH', `automations/${id}`, { name: 'Renamed', enabled: false })).status).toBe(200);
        await move('Moved once');
        expect(await told('kim')).not.toContain('ZQ');
      });

      it('goes on while its writer reads the history, and stops when they have lost it', async () => {
        await w.role('rules', { deals: { actions: ['read', 'history'] } });
        await w.give('kim', 'rules');
        const made = await ask('kim', 'POST', 'automations', body('kim', 'ZQKIM'));
        expect(made.status, JSON.stringify(made.body)).toBe(201);
        await move('Moved twice');
        expect(await told('kim')).toContain('ZQKIM Moved once to Moved twice');
        await w.take('kim', 'rules');
        await move('Moved thrice');
        expect(await told('kim')).not.toContain('Moved thrice');
        const id = made.body['id'] as string;
        const last = (await automationRunsRepo(w.meta).findById(((await ask('owner', 'GET', `automation-runs?ruleId=${id}&limit=5`)).body['runs'] as { id: string }[])[0]!.id))!;
        expect([last.status, last.error, last.triggerEvent.before ?? null]).toEqual(['cancelled', 'whoever wrote this rule may not read the history of its table', null]);
        // Somebody who reads it takes the rule over: it stands on their right from then on.
        expect((await ask('owner', 'PATCH', `automations/${id}`, { graph: telling('kim', 'ZQTAKEN') })).status).toBe(200);
        expect((await automationsRepo(w.meta).findById(id))!.createdBy).toBe(w.owner.id);
        await move('Moved again');
        expect(await told('kim')).toContain('ZQTAKEN Moved thrice to Moved again');
      });

      it('that nobody answers for tells nothing, and one an app shipped goes on until somebody changes it', async () => {
        const rules = automationsRepo(w.meta);
        const write = (word: string, more: Record<string, unknown>) => rules.create({ ...body('dana', word), createdBy: null, ...more } as never);
        await write('ZQNOBODY', {});
        const shipped = await write('ZQAPP', { managedBy: 'firm', templateKey: 'moved' });
        await rules.setHash(shipped.id, automationHashOf((await rules.findById(shipped.id))!));
        const changed = await write('ZQCHANGED', { managedBy: 'firm', templateKey: 'moved-too' });
        await rules.setHash(changed.id, 'as it was shipped');
        // Written past the routes: a save has the server read its rules again.
        expect((await ask('owner', 'PATCH', `automations/${shipped.id}`, { timeSavedMinutes: 5 })).status).toBe(200);
        await move('Moved last');
        const all = await told('dana');
        expect([all.includes('ZQAPP Moved again to Moved last'), all.includes('ZQNOBODY'), all.includes('ZQCHANGED')]).toEqual([true, false, false]);
      });
    });

    it('holds every entry of the activity log about its rows, however the entry names the table', async () => {
      const audit = auditRepo(w.meta);
      const base = { actorKind: 'user' as const, actorId: w.owner.id, actorLabel: 'Olga Owner' };
      const entries = (table: string, mark: string): [string, Record<string, unknown>][] => [
        [`payments.${mark}`, { kind: 'record', connectionId: w.connectionId, tableName: table, rowKey: '1', amount: '1200.00' }],
        [`payable.${mark}`, { connectionId: w.connectionId, tableId: table, enabled: true }],
        [`account.${mark}`, { addOn: 'x', table, row: '1' }],
        [`texted.${mark}`, { connection: w.connectionId, table, row: '1' }],
      ];
      for (const [action, after] of [...entries(w.id('deals'), 'deal'), ...entries(w.id('quotes'), 'quote')]) await audit.append({ ...base, category: 'payments', action, changes: { after } } as never);
      const seen = async (who: Who): Promise<string[]> => ((await ask(who, 'GET', 'audit?category=payments&limit=100')).body['entries'] as { action: string }[]).map((entry) => entry.action).sort();
      const quotes = ['account.quote', 'payable.quote', 'payments.quote', 'texted.quote'];
      expect([await seen('kim'), await seen('lena')]).toEqual([quotes, quotes]);
      expect(await seen('omar')).toEqual([...quotes, 'account.deal', 'payable.deal', 'payments.deal', 'texted.deal'].sort());
    });
  });
}

// SPDX-License-Identifier: MIT
/**
 * A TEXT WITH `_`, `%` OR A BACKSLASH IN IT IS FOUND AS IT IS, ON EVERY ENGINE.
 *
 * A filter's pattern escapes with a backslash. PostgreSQL and MySQL read one by
 * themselves; SQLite's LIKE has no escape character unless the query names one,
 * so a scheduled rule that looked for `awaiting_transfer` started nothing there
 * and a count of related rows "whose status is no_show" was always 0, while the
 * same condition on a record's own change held. All of them build one
 * comparison (`crud/filters.ts`), which lists, saved views, exports, boards,
 * add-on pages and the public API go through as well.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { automationRunsRepo, automationsRepo, jobsRepo, type AutomationCondition, type AutomationGraph, type AutomationTrigger, type EnqueueJobInput, type Job } from '@adminium/meta';

import { evaluateCondition } from '../src/automations/conditions.js';
import { noteOldMatches } from '../src/automations/old-matches.js';
import { countRelatedRows } from '../src/automations/related-count.js';
import { scanDueSchedules } from '../src/automations/schedule.js';
import { compileFilter, escapeLike, spelledPattern, type RecordFilter } from '../src/crud/filters.js';
import type { ResolvedTable, SnapshotView } from '../src/crud/identifiers.js';
import type { Row } from '../src/crud/mask.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { LEGS, installInvoicing, invoicingManifest, type InvoicingHarness } from './invoicing-install.helpers.js';

const GRAPH: AutomationGraph = { version: 1, nodes: [{ id: 'n1', kind: 'trigger', title: 'Trigger' }] };
const STATES = ['awaiting_transfer', 'awaitingxtransfer', 'awaiting\\_transfer', 'Awaiting_Transfer', '100%', '100 and more', 'c:\\', 'c:', 'wow!', 'wow'];
const idsOf = (of: (state: string) => boolean): number[] => STATES.flatMap((state, at) => (of(state) ? [at + 1] : []));

describe('a pattern, spelled for all three engines', () => {
  it('keeps one with no backslash, and says the rest with `!`', () => {
    expect(spelledPattern('%a_b!%')).toEqual({ pattern: '%a_b!%', escaped: false });
    expect(spelledPattern('%a\\_b!%')).toEqual({ pattern: '%a!_b!!%', escaped: true });
    expect(spelledPattern('\\%\\\\\\!\\x')).toEqual({ pattern: '!%\\!!x', escaped: true });
    // A backslash with nothing after it is itself; Postgres refuses the query otherwise.
    expect(spelledPattern('c:\\')).toEqual({ pattern: 'c:\\', escaped: true });
  });
});

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a typed text in a filter on ${dialect}`, () => {
    let h: InvoicingHarness;
    let view: SnapshotView;
    let table: ResolvedTable;
    let rows: Row[];

    beforeAll(async () => {
      h = await installInvoicing(
        dialect,
        invoicingManifest([
          { ref: 'shops', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text', maxLength: 40, nullable: true }] },
          { ref: 'orders', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'state', type: 'text', maxLength: 40, nullable: true }, { ref: 'shop_id', type: 'fk', references: 'shops' }] },
        ]),
      );
      view = await loadSnapshotView(h.meta, h.connectionId);
      table = view.table(h.real('orders'));
      const { db } = await h.manager.data(h.connectionId);
      await db.insertInto(h.real('shops') as never).values({ id: 1, name: 'One' } as never).execute();
      await db.insertInto(h.real('orders') as never).values([...STATES.map((state, at) => ({ id: at + 1, state, shop_id: 1 })), { id: 99, state: null, shop_id: 1 }] as never).execute();
      rows = (await db.selectFrom(table.id as never).selectAll().execute()) as Row[];
    }, 120_000);
    afterAll(async () => h?.close());

    const matching = async (filter: RecordFilter): Promise<number[]> => {
      const { db } = await h.manager.data(h.connectionId);
      const found = (await db
        .selectFrom(table.id as never)
        .selectAll()
        .where((eb) => compileFilter(eb as never, { view, table, canReadPii: true, dynamic: db.dynamic as never, dialect }, filter))
        .execute()) as Row[];
      return found.map((row) => Number(row['id'])).sort((a, b) => a - b);
    };

    it('a scheduled rule, a count of related rows and a record\'s own change hold for the same rows', async () => {
      const enqueue = (input: EnqueueJobInput): Promise<Job> => jobsRepo(h.meta).enqueue({ ...input, kind: 'noop-progress' }, 1);
      // A server that has started: rules made from here on are new ones, and find what is there already.
      await noteOldMatches(h.meta);
      const { db } = await h.manager.data(h.connectionId);
      for (const [op, right] of [['is', 'awaiting_transfer'], ['contains', 'g_t'], ['is', '100%'], ['contains', '0%'], ['is', 'c:\\'], ['contains', '\\'], ['contains', '\\_'], ['is', 'wow!']] as const) {
        const label = `${op} ${right}`;
        const condition = { left: { field: 'state' }, op, right } as AutomationCondition;
        const expected = idsOf((state) => (op === 'is' ? state.toLowerCase() === right : state.toLowerCase().includes(right)));
        expect(expected.length, label).toBeGreaterThan(0);

        const byEvent: number[] = [];
        for (const row of rows) if (await evaluateCondition(condition, { row, table, now: 1 })) byEvent.push(Number(row['id']));
        expect(byEvent.sort((a, b) => a - b), `event: ${label}`).toEqual(expected);

        const rule = await automationsRepo(h.meta).create(
          { connectionId: h.connectionId, name: label, graph: GRAPH, enabled: true, nextRunAt: 1, trigger: { kind: 'schedule', connectionId: h.connectionId, schedule: { kind: 'interval', everyMinutes: '60' }, forEach: { table: table.id, once: true, where: [condition] } } as AutomationTrigger } as never,
          1,
        );
        await scanDueSchedules({ meta: h.meta, manager: h.manager, enqueue, now: () => 1 });
        const byScan = (await automationRunsRepo(h.meta).list({ since: 0, automationId: rule.id })).map((run) => Number(run.triggerEvent.record?.pk['id'])).sort((a, b) => a - b);
        expect(byScan, `scan: ${label}`).toEqual(expected);
        await automationsRepo(h.meta).update(rule.id, { enabled: false });

        expect(await countRelatedRows({ db: db as never, view, dialect, table: table.id, matchColumn: 'shop_id', matchValue: 1, where: condition, now: 1 }), `count: ${label}`).toBe(expected.length);
      }
    }, 120_000);

    it('a list\'s own filter reads its wildcards, and a backslash before one makes it plain', async () => {
      const text = (typed: string) => `%${escapeLike(typed)}%`;
      for (const op of ['ilike', 'like'] as const) {
        // Row 4 differs from row 1 by its capitals alone, which `like` folds or not as the engine's own collation has it.
        const found = async (value: string) => (await matching({ column: 'state', op, value })).filter((id) => id !== 4);
        expect(await found(text('g_transfer')), op).toEqual([1]);
        expect(await found('%g_transfer'), op).toEqual([1, 2]);
        expect(await found('100\\%'), op).toEqual([5]);
        expect(await found('100%'), op).toEqual([5, 6]);
        expect(await found('c:\\'), op).toEqual([7]);
        expect(await found(text('w!')), op).toEqual([9]);
        expect(await found(text('\\_')), op).toEqual([3]);
      }
      // `ilike` folds them everywhere.
      expect(await matching({ column: 'state', op: 'ilike', value: escapeLike('AWAITING_transfer') })).toEqual([1, 4]);
    });
  });
}

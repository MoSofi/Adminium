// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Milo's board tools, as the people who use them, with the
 * scripted model only (no live AI).
 *
 * - The history (`boardChangesRepo`) on the three meta engines: kept to 10 a
 *   board, the undo states, gone with its board.
 * - The tools on each source engine: offered only where they can change a
 *   board; a figure is read as the person asking, refused in words when they
 *   may not read it; each change is rev-checked and comes back with its id.
 * - Undo through the route: the newest change, then the one before it; never
 *   over a hand edit; a board Milo made goes with its undo.
 */
import { ASSISTANT_SCHEMA_VERSION } from '@adminium/llm';
import {
  assistantSessionsRepo,
  BOARD_HISTORY_MAX,
  BOARD_UNDO_MS,
  boardChangesRepo,
  pagesRepo,
  undoStateOf,
} from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { freeSlug, overPeriod } from '../src/assistant/tools/boards.js';
import { setUpTurn, type TurnSetup } from '../src/assistant/turn-setup.js';
import { executeAssistantTurn } from '../src/jobs/assistant-turn.js';
import { boardOf, saveBoardChange, type Board } from '../src/pages/board-edits.js';
import { permissionSetAllows, resolvePermissionSet } from '../src/rbac/resolver.js';
import { legs, person, stack, turnAs, turnInput, type Stack } from './assistant-lodge.helpers.js';
import { makeScriptedClient } from './llm-fixtures.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const HOUR = 3_600_000;

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a board's history in the meta store [${engine.name}]`, () => {
    let handle: MetaHandle;
    beforeAll(async () => {
      handle = await engine.make();
    }, 120_000);
    afterAll(async () => handle?.destroy());

    it('keeps the newest 10 a board, says which can be undone, and goes with its board', async () => {
      const pages = pagesRepo(handle.meta);
      const changes = boardChangesRepo(handle.meta);
      const page = await pages.create({ slug: 'kept', type: 'page-dashboard', title: 'Kept', config: {} });
      const other = await pages.create({ slug: 'other', type: 'page-dashboard', title: 'Other', config: {} });
      const t0 = 1_800_000_000_000;
      for (let n = 1; n <= BOARD_HISTORY_MAX + 2; n += 1) {
        await changes.record({ pageId: page.id, userId: 'usr_a', tool: 'add_figure', summary: { figures: [{ id: `f${String(n)}`, title: `F${String(n)}` }], fields: ['figure'] }, configBefore: { n }, revisionAfter: n, at: t0 + n });
      }
      await changes.record({ pageId: other.id, userId: 'usr_a', tool: 'make_board', summary: { figures: [], fields: ['board'] }, configBefore: null, revisionAfter: 0, at: t0 });
      const history = await changes.list(page.id);
      expect(history).toHaveLength(BOARD_HISTORY_MAX);
      expect(history.map((row) => row.revisionAfter)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
      expect(history[0]).toMatchObject({ tool: 'add_figure', configBefore: { n: 12 }, summary: { figures: [{ id: 'f12', title: 'F12' }], fields: ['figure'] }, undoneAt: 0 });
      expect((await changes.list(other.id))[0]?.configBefore).toBeNull();

      const [newest, before] = history;
      const now = t0 + HOUR;
      expect(undoStateOf(newest!, history, 12, now)).toBe('available');
      expect(undoStateOf(newest!, history, 13, now)).toBe('changed');
      expect(undoStateOf(before!, history, 12, now)).toBe('later');
      expect(undoStateOf(newest!, history, 12, t0 + 12 + BOARD_UNDO_MS + 1)).toBe('expired');
      // The newest undone (writing revision 13): the one before it stands as the board is at 13.
      expect(await changes.markUndone(newest!.id, 13, now)).toBe(true);
      expect(await changes.markUndone(newest!.id, 14, now)).toBe(false);
      const after = await changes.list(page.id);
      expect(undoStateOf(after[0]!, after, 13, now)).toBe('undone');
      expect(undoStateOf(after[1]!, after, 13, now)).toBe('available');
      expect(undoStateOf(after[1]!, after, 11, now)).toBe('changed');

      await pages.delete(page.id);
      expect(await changes.list(page.id)).toEqual([]);
      expect(await changes.list(other.id)).toHaveLength(1);
    });
  });
}

describe('a board period over a figure drawn over time', () => {
  // Seen on the live run (12-10): Milo's own "orders per month" (a bucket, no window) was left out of the period.
  const perMonth = { shape: 'timeseries', source: { name: 'orders' }, aggregations: [{ fn: 'count', alias: 'value' }], bucket: { column: 'order_date', unit: 'month' } } as never;
  const total = { shape: 'single-metric', source: { name: 'orders' }, aggregations: [{ fn: 'count', alias: 'value' }] } as never;

  it('dates a figure with a bucket and no window by its bucket column', () => {
    expect(overPeriod(perMonth, '30d', 'prior')).toMatchObject({ bucket: { column: 'order_date', unit: 'month' }, window: { column: 'order_date', last: 30, unit: 'day', calendar: true, compareToPrior: true, compare: 'prior' } });
    expect(overPeriod(perMonth, 'month', undefined)).toMatchObject({ window: { column: 'order_date', last: 1, unit: 'month', compareToPrior: false } });
  });

  it('still leaves a figure with neither a window nor a bucket as it is', () => {
    expect(overPeriod(total, '30d', 'prior')).toBeNull();
  });
});

describe('a board address from a title', () => {
  it('is kebab-case, at most 31, and made free with a number', () => {
    expect(freeSlug('Sales this week', new Set())).toBe('sales-this-week');
    expect(freeSlug('Sales this week', new Set(['sales-this-week']))).toBe('sales-this-week-2');
    expect(freeSlug('Übersicht: Umsätze & Gäste im Jahr 2026, alles', new Set())).toBe('ubersicht-umsatze-gaste-im');
    expect(freeSlug('2026 ★★', new Set())).toBe('board');
  });
});

for (const [dialect, available] of legs) {
  describe.skipIf(!available)(`Milo's board tools — ${dialect}`, () => {
    let s: Stack;
    let manager: { cookie: string; id: string };
    let editor: { cookie: string; id: string };
    let hk: { cookie: string; id: string };
    let viewer: { cookie: string; id: string };
    let night: { cookie: string; id: string };
    let boardId: string;
    let stayPageId: string;

    const on = (userId: string, page: string | null) => turnAs(s, userId, page === null ? 'general' : 'data', page === null ? {} : { pageId: page });
    const run = (setup: TurnSetup, tool: string, args: Record<string, unknown> = {}) => setup.execute({ id: 'c1', tool, args });
    const names = (setup: TurnSetup) => setup.specs.map((spec) => spec.name);
    const total = { shape: 'single-metric', source: { name: 'lodge_stays' }, aggregations: [{ fn: 'sum', column: 'total', alias: 'value' }] };
    const recent = {
      shape: 'metric+delta',
      source: { name: 'lodge_stays' },
      aggregations: [{ fn: 'count', alias: 'value' }],
      window: { column: 'arrive', last: 30, unit: 'day', compareToPrior: true },
    };
    const layoutOf = async () => {
      const page = (await pagesRepo(s.meta).findById(boardId))!;
      return { page, items: (page.config as { config: { layout: { items: { i: string; widget: string; x: number; y: number; w: number; h: number; config: Record<string, unknown> }[] } } }).config.layout.items };
    };
    const history = async (cookie: string) => {
      const reply = await s.app.inject({ method: 'GET', url: `/api/v1/pages/${boardId}/board-changes`, headers: { cookie } });
      expect(reply.statusCode, reply.body).toBe(200);
      return (reply.json() as { data: { revision: number; changes: { id: string; tool: string; undo: string; userName: string | null; summary: { figures: { id: string; title: string }[] } }[] } }).data;
    };
    const undo = (cookie: string, changeId: string, page = boardId) => s.app.inject({ method: 'POST', url: `/api/v1/pages/${page}/board-changes/${changeId}/undo`, headers: { cookie } });

    beforeAll(async () => {
      s = await stack(dialect);
      await s.run(`INSERT INTO lodge_rooms (number) VALUES ('101')`);
      for (const [arrive, guest, amount] of [
        ['2026-11-01', 'Ana', 100],
        ['2026-11-20', 'Ben', 200],
        ['2026-12-01', 'Cy', 300],
      ] as const) {
        await s.run(`INSERT INTO lodge_stays (room_id, arrive, depart, guest_name, total, status) VALUES (1, '${arrive}', '2026-12-20', '${guest}', ${String(amount)}, 'booked')`);
      }
      stayPageId = (await pagesRepo(s.meta).listAll()).find((row) => row.title === 'Stays')!.id;
      manager = await person(s, 'manager@lodge.dev', [], ['system:pages:manage', `table:${s.connectionId}:${s.table.stays}:read`]);
      night = await person(s, 'night@lodge.dev', ['night']);
    }, 180_000);
    afterAll(async () => s?.close());

    it('offers the board tools only where they can change a board', async () => {
      expect(names(await on(night.id, stayPageId))).not.toContain('add_figure');
      expect((await on(night.id, stayPageId)).system).toContain('You cannot change the page');
      expect(names(await on(night.id, null))).not.toContain('make_board');
      const general = await on(manager.id, null);
      expect(names(general)).toEqual(expect.arrayContaining(['make_board', 'read_board', 'add_figure', 'set_figure', 'move_figure', 'remove_figure', 'set_board_period', 'aggregate']));
      expect(general.system).toContain('make_board');
      expect(general.system).toContain('why did it move');
    });

    it('makes a board for a person who manages pages, and none for one who does not', async () => {
      const refused = await run(await on(night.id, null), 'make_board', { title: 'Mine' });
      expect(refused.error?.code).toBe('UNKNOWN_TOOL');
      const made = await run(await on(manager.id, null), 'make_board', { title: 'Lodge figures', connectionId: s.connectionId });
      expect(made.error, JSON.stringify(made.error)).toBeUndefined();
      const result = made.result as { board: { id: string; path: string }; change: { id: string; tool: string } };
      expect(result.board.path).toBe('/p/lodge-figures');
      expect(result.change.tool).toBe('make_board');
      // The answer's card: which board, and the change its Undo puts back.
      expect(made.boardChange).toEqual({ pageId: result.board.id, slug: 'lodge-figures', title: 'Lodge figures', changeId: result.change.id, tool: 'make_board', summary: { figures: [], fields: ['board'] } });
      boardId = result.board.id;
      const page = (await pagesRepo(s.meta).findById(boardId))!;
      expect(page).toMatchObject({ type: 'page-dashboard', origin: 'user', createdBy: manager.id, connectionId: s.connectionId });
      expect('refused' in boardOf(page)).toBe(false);

      // The people the rest of this reads as, now that the board is there.
      editor = await person(s, 'editor@lodge.dev', ['night'], [`page:${boardId}:view`, `page:${boardId}:edit`]);
      hk = await person(s, 'hk@lodge.dev', ['housekeeping'], [`page:${boardId}:view`, `page:${boardId}:edit`]);
      viewer = await person(s, 'viewer@lodge.dev', ['night'], [`page:${boardId}:view`]);
      const onBoard = await on(editor.id, boardId);
      expect(names(onBoard)).toEqual(expect.arrayContaining(['read_board', 'add_figure', 'set_board_period']));
      expect(names(onBoard)).not.toContain('make_board');
      expect(onBoard.system).toContain('read_board');
      expect(names(await on(viewer.id, boardId))).not.toContain('add_figure');
    });

    it('puts on a figure read as the person asking, and refuses in words one they may not read', async () => {
      // Open screens are told the board changed, as after a person's own edit.
      const told: (string | null)[] = [];
      const setup = await setUpTurn({ ...(await turnInput(s, editor.id, 'data', { pageId: boardId })), onBoardChanged: (connectionId) => told.push(connectionId) });
      const added = await run(setup, 'add_figure', { title: 'Takings', connectionId: s.connectionId, descriptor: total });
      expect(added.error, JSON.stringify(added.error)).toBeUndefined();
      expect(told).toEqual([s.connectionId]);
      expect(added.boardChange).toMatchObject({ pageId: boardId, tool: 'add_figure', summary: { figures: [{ title: 'Takings' }] } });
      const second = await run(setup, 'add_figure', { title: 'Arrivals', connectionId: s.connectionId, descriptor: recent, x: 3, y: 0 });
      expect(second.error, JSON.stringify(second.error)).toBeUndefined();
      const { items, page } = await layoutOf();
      expect(items.map((item) => [item.config.title, item.widget, item.w, item.h])).toEqual([
        ['Takings', 'kpi-stat-card', 3, 3],
        ['Arrivals', 'kpi-stat-card', 3, 3],
      ]);
      expect(items[1]).toMatchObject({ x: 3, y: 0 });
      expect((second.result as { change: { id: string }; board: { revision: number } }).board.revision).toBe(page.revision);

      // Housekeeping reads stays without their totals; Night reads no rooms. Nothing is put on in their place.
      const before = page.revision;
      const hidden = await run(await on(hk.id, boardId), 'add_figure', { title: 'Takings', connectionId: s.connectionId, descriptor: total });
      expect(hidden.error, JSON.stringify(hidden.result)).toBeDefined();
      const rooms = await run(setup, 'add_figure', { title: 'Rooms', connectionId: s.connectionId, descriptor: { shape: 'single-metric', source: { name: 'lodge_rooms' }, aggregations: [{ fn: 'count', alias: 'value' }] } });
      expect(rooms.error, JSON.stringify(rooms.result)).toBeDefined();
      const visitors = await run(setup, 'add_figure', { title: 'Visits', descriptor: { kind: 'visitor-figures', shape: 'single-metric', visitors: { figure: 'views' } } });
      expect(visitors.error?.code).toBe('VISITORS_FORBIDDEN');
      const viewerTry = await run(await on(viewer.id, boardId), 'remove_figure', { board: boardId, figure: items[0]!.i });
      expect(viewerTry.error?.code).toBe('UNKNOWN_TOOL');
      expect((await layoutOf()).page.revision).toBe(before);
    });

    it('moves, retitles and re-periods figures, each change rev-checked and kept', async () => {
      const setup = await on(editor.id, boardId);
      const read = await run(setup, 'read_board');
      const figures = (read.result as { figures: { id: string; title: string; period: string | null }[] }).figures;
      expect(figures.map((figure) => [figure.title, figure.period])).toEqual([
        ['Takings', null],
        ['Arrivals', 'last 30 day'],
      ]);
      const [takings, arrivals] = figures;
      expect((await run(setup, 'move_figure', { figure: takings!.id, x: 6, w: 6 })).error).toBeUndefined();
      expect((await run(setup, 'set_figure', { figure: takings!.id, title: 'Takings so far' })).error).toBeUndefined();
      const period = await run(setup, 'set_board_period', { period: 'month', compare: 'year' });
      expect(period.error, JSON.stringify(period.error)).toBeUndefined();
      expect((period.result as { leftAsTheyAre?: string[] }).leftAsTheyAre).toEqual(['Takings so far']);
      const { items } = await layoutOf();
      expect(items[0]).toMatchObject({ x: 6, w: 6, config: { title: 'Takings so far' } });
      expect(items[1]!.config.binding).toMatchObject({ v: 2, window: { last: 1, unit: 'month', calendar: true, compare: 'year', compareToPrior: true } });
      expect((await run(setup, 'move_figure', { figure: arrivals!.id, x: 3, y: 0 })).error?.code).toBe('NOTHING_TO_DO');

      // Someone saves the board between Milo's read and write: Milo's change is refused, theirs stands.
      const stale = boardOf((await layoutOf()).page) as Board;
      await pagesRepo(s.meta).setLayout(boardId, { version: 1, items: (await layoutOf()).items });
      const lost = await saveBoardChange(s.meta, { board: stale, layout: { ...stale.layout, items: [] }, userId: editor.id, tool: 'remove_figure', summary: { figures: [], fields: ['figure'] }, at: Date.now() });
      expect(lost).toMatchObject({ ok: false, code: 'BOARD_CHANGED' });
      expect((await layoutOf()).items).toHaveLength(2);
    });

    it('undoes the newest change, then the one before; never over a hand edit', async () => {
      const setup = await on(editor.id, boardId);
      const removed = await run(setup, 'remove_figure', { figure: (await layoutOf()).items[0]!.i });
      expect(removed.error).toBeUndefined();
      expect((await layoutOf()).items).toHaveLength(1);
      const retitled = await run(setup, 'set_figure', { figure: (await layoutOf()).items[0]!.i, title: 'Arrivals this month' });
      expect(retitled.error).toBeUndefined();

      let seen = await history(viewer.cookie);
      expect(seen.changes.map((row) => [row.tool, row.undo])).toEqual([
        ['set_figure', 'available'],
        ['remove_figure', 'later'],
        ['set_board_period', 'later'],
        ['set_figure', 'later'],
        ['move_figure', 'later'],
        ['add_figure', 'later'],
        ['add_figure', 'later'],
        ['make_board', 'later'],
      ]);
      expect(seen.changes[0]?.userName).toBe('editor');

      // Looking is not changing.
      expect((await undo(viewer.cookie, seen.changes[0]!.id)).statusCode).toBe(403);
      const first = await undo(editor.cookie, seen.changes[0]!.id);
      expect(first.statusCode, first.body).toBe(200);
      expect((await layoutOf()).items[0]!.config.title).toBe('Arrivals');
      const second = await undo(editor.cookie, seen.changes[1]!.id);
      expect(second.statusCode, second.body).toBe(200);
      expect((await layoutOf()).items.map((item) => item.config.title)).toEqual(['Takings so far', 'Arrivals']);
      seen = await history(editor.cookie);
      expect(seen.changes.slice(0, 3).map((row) => row.undo)).toEqual(['undone', 'undone', 'available']);

      // A hand edit after it: the undo would lose it, so it is refused, in words.
      await pagesRepo(s.meta).setLayout(boardId, { version: 1, items: (await layoutOf()).items.slice(0, 1) });
      const refused = await undo(editor.cookie, seen.changes[2]!.id);
      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toMatchObject({ error: { code: 'BOARD_UNDO_REFUSED', details: { state: 'changed' } } });
      expect((await history(editor.cookie)).changes[2]?.undo).toBe('changed');
    });

    it('takes a board Milo made away with its undo, for a person who manages pages only', async () => {
      const made = await run(await on(manager.id, null), 'make_board', { title: 'Lodge figures' });
      const result = made.result as { board: { id: string; path: string }; change: { id: string } };
      expect(result.board.path).toBe('/p/lodge-figures-2');
      // Removing a page is page management's: one who may only change the board may not undo it away.
      const editorTry = await undo(editor.cookie, result.change.id, result.board.id);
      expect(editorTry.statusCode).toBe(404);
      const gone = await undo(manager.cookie, result.change.id, result.board.id);
      expect(gone.statusCode, gone.body).toBe(200);
      expect(gone.json()).toMatchObject({ data: { removed: true, revision: null } });
      expect(await pagesRepo(s.meta).findById(result.board.id)).toBeNull();
      expect(await boardChangesRepo(s.meta).list(result.board.id)).toEqual([]);
    });

    it('runs a scripted turn that reads the board and adds a figure; what is stored is what happened', async () => {
      const repo = assistantSessionsRepo(s.meta);
      const session = await repo.create({ context: 'data', host: { connectionIds: [s.connectionId], pageId: boardId }, createdBy: editor.id });
      const turn = await repo.createTurn({ sessionId: session.id, askText: 'Add what the stays took.' });
      await repo.setTurnStatus(turn.id, 'queued', { jobId: 'job_test' });
      const call = (id: string, tool: string, args: Record<string, unknown>) => ({ id, tool, args, step: { icon: 'layout-dashboard', label: 'Board', detail: '' } });
      const scripted = makeScriptedClient([
        { text: JSON.stringify({ schema_version: ASSISTANT_SCHEMA_VERSION, say: '', calls: [call('c1', 'read_board', {})] }) },
        { text: JSON.stringify({ schema_version: ASSISTANT_SCHEMA_VERSION, say: '', calls: [call('c2', 'add_figure', { title: 'Stays taken', connectionId: s.connectionId, descriptor: total })] }) },
        { text: JSON.stringify({ schema_version: ASSISTANT_SCHEMA_VERSION, say: 'I added "Stays taken" at the bottom of the board.' }) },
      ]);
      await executeAssistantTurn(
        { turnId: turn.id, userId: editor.id },
        { jobId: 'job_test', kind: 'assistant.turn', attempt: 1, maxAttempts: 3, signal: new AbortController().signal, progress: () => undefined, log: () => undefined },
        {
          meta: s.meta,
          manager: s.manager,
          resolveClient: () => Promise.resolve({ client: scripted.client, provider: 'anthropic', model: 'm', baseUrl: null }),
          can: async (userId, permission) => (userId === null ? false : permissionSetAllows(await resolvePermissionSet(s.meta, { kind: 'user', id: userId, label: userId }), permission)),
        },
      );
      const stored = (await repo.findTurn(turn.id))!;
      expect(stored.status, JSON.stringify(stored.error)).toBe('done');
      expect((await layoutOf()).items.map((item) => item.config.title)).toContain('Stays taken');
      expect((await history(editor.cookie)).changes[0]).toMatchObject({ tool: 'add_figure', undo: 'available', summary: { figures: [{ title: 'Stays taken' }] } });
    });

    it('puts on a funnel and a cohort checked as their cards read them, and refuses one whose return table is not read', async () => {
      const made = await run(await on(manager.id, null), 'make_board', { title: 'How far stays get', connectionId: s.connectionId });
      const board = (made.result as { board: { id: string } }).board.id;
      const setup = await on(manager.id, board);
      const funnel = { kind: 'funnel', source: { name: 'lodge_stays' }, funnel: { stages: { column: 'status' }, on: 'arrive', period: '30d' } };
      const added = await run(setup, 'add_figure', { title: 'How far stays get', connectionId: s.connectionId, descriptor: funnel });
      expect(added.error, JSON.stringify(added.error)).toBeUndefined();
      const items = async () => ((await pagesRepo(s.meta).findById(board))!.config as { config: { layout: { items: { widget: string; w: number; h: number; config: Record<string, unknown> }[] } } }).config.layout.items;
      const [card] = await items();
      // Its own card, saved as the version that reads it, as categorical steps.
      expect(card).toMatchObject({ widget: 'chart-funnel', w: 4, h: 6, config: { title: 'How far stays get', binding: { v: 2, kind: 'funnel', shape: 'categorical', source: { name: 'lodge_stays' }, funnel: funnel.funnel } } });
      const read = await run(setup, 'read_board');
      expect((read.result as { figures: { title: string; kind: string; period: string | null }[] }).figures).toEqual([expect.objectContaining({ title: 'How far stays get', kind: 'funnel', period: '30d' })]);
      // A step its column does not have, and a run of one date: refused in words, nothing put on.
      const unknown = await run(setup, 'add_figure', { title: 'Lost', connectionId: s.connectionId, descriptor: { ...funnel, funnel: { stages: { column: 'status', steps: ['booked', 'lost'] } } } });
      expect(unknown.error?.message).toContain('"lost"');
      const oneDate = await run(setup, 'add_figure', { title: 'Arrived', connectionId: s.connectionId, descriptor: { kind: 'funnel', source: { name: 'lodge_stays' }, funnel: { dates: ['arrive'] } } });
      expect(oneDate.error?.message).toContain('funnel');
      // A cohort's parts are checked before anything is read: at most 12 periods.
      const cohort = { kind: 'cohort', source: { name: 'lodge_stays' }, cohort: { first: 'arrive', returns: { table: 'lodge_rooms', link: 'id', date: 'arrive' }, periods: 13 } };
      const tooLong = await run(setup, 'add_figure', { title: 'Back', connectionId: s.connectionId, descriptor: cohort });
      expect(tooLong.error?.message).toContain('periods');
      // Its return table is read-checked as the person asking: this one may read stays, not rooms.
      const rooms = await run(setup, 'add_figure', { title: 'Back', connectionId: s.connectionId, descriptor: { ...cohort, cohort: { ...cohort.cohort, periods: 6 } } });
      expect(rooms.error?.code).toBe('TABLE_FORBIDDEN');
      expect(rooms.error?.message).toContain('lodge_rooms');
      expect((await items()).map((item) => item.widget)).toEqual(['chart-funnel']);
    });
  });
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE WALL. A read-logged table reads as empty, for everybody and everything,
 * Super Admin and jobs included, unless the read comes through a door that
 * writes the log first and names this one table. Writes still work, and answer
 * with the key alone. On the whole server, on every engine.
 *
 * Follow-ups and quotes are read-logged here.
 */
import { overridesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { closedToOthers } from '../src/connections/closed-to-others.js';
import { withoutPrivateTables } from '../src/connections/effective-schema.js';
import { assertNotPrivate, mayBeRowLimited, rowLimitFor, type RowLimitContext } from '../src/crud/row-limit.js';
import { widgetDataChannel, type RealtimeEvent } from '../src/realtime/hub.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { publishPublicWrite } from '../src/public-api/publish.js';
import { orderedSink, readLimitedFrames } from '../src/realtime/read-frames.js';
import { publishWidgetDataStream, tableFrameReach } from '../src/widget-data/stream-publisher.js';
import { ENGINES, world, type World } from './row-limit-world.js';

describe('closed to others', () => {
  it('is a private table or a read-logged one', () => {
    expect(closedToOthers({ private: true })).toBe(true);
    expect(closedToOthers({ readLog: { subject: 'person_id' } })).toBe(true);
    expect(closedToOthers({})).toBe(false);
    expect(closedToOthers(undefined)).toBe(false);
  });

  it('refuses a logged table by its reason', () => {
    expect(() => assertNotPrivate({ id: 't', readLog: { subject: 'x' } }, 'no file holds it')).toThrowError(/read-logged/);
    expect(() => assertNotPrivate({ id: 't', table: { readLog: { subject: 'x' } } }, 'no file holds it')).toThrowError(/read-logged/);
    expect(() => assertNotPrivate({ id: 't' }, 'no file holds it')).not.toThrow();
  });
});

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`the wall [${dialect}]`, () => {
    let w: World;
    const ctxOf = async (over: Partial<RowLimitContext> = {}): Promise<RowLimitContext> => ({ set: { superAdmin: true }, connectionId: w.connectionId, model: await w.model(), today: '2026-08-15', ...over });
    const rowsThrough = async (ctx: RowLimitContext, table: 'followups' | 'quotes'): Promise<number> => {
      const test = rowLimitFor(ctx, w.id(table), 'read');
      const query = w.db.selectFrom(w.id(table) as never).select('id' as never);
      return (await (test === null ? query : query.where(test(w.db as never, table))).execute()).length;
    };

    beforeAll(async () => {
      w = await world(dialect);
      const overrides = overridesRepo(w.meta);
      for (const table of ['followups', 'quotes'] as const) {
        await overrides.create({ connectionId: w.connectionId, op: 'table.access', tableName: w.id(table), value: { access: 'named' }, origin: 'user' });
        await overrides.create({ connectionId: w.connectionId, op: 'table.readLog', tableName: w.id(table), value: { subject: 'deal_id' }, origin: 'user' });
      }
      await w.role('keeper', { followups: { actions: ['read', 'update', 'export'] } });
      await w.system('exporter', ['exports.manage']);
      await w.give('dana', 'keeper');
      await w.give('dana', 'exporter');
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });

    it('reads nothing for the Super Admin, a person, or a job', async () => {
      expect(await rowsThrough(await ctxOf(), 'followups')).toBe(0);
      expect(await rowsThrough(await ctxOf({ set: await w.setOf('dana') }), 'followups')).toBe(0);
      expect(await rowsThrough(await ctxOf({ set: { superAdmin: false }, nobody: true }), 'followups')).toBe(0);
    });

    it('opens only for the one table a logged door names', async () => {
      const opened = await ctxOf({ loggedTable: w.id('followups') });
      expect(await rowsThrough(opened, 'followups')).toBe(4);
      // A lookup from a logged row into another logged table stays walled.
      expect(await rowsThrough(opened, 'quotes')).toBe(0);
    });

    it('stands on read alone: an update still finds its rows', async () => {
      expect(rowLimitFor(await ctxOf(), w.id('followups'), 'update')).toBeNull();
    });

    it('makes the row test run for somebody nothing else limits', async () => {
      expect(mayBeRowLimited({}, await w.model())).toBe(true);
    });

    it('is gone from what reads for somebody else', async () => {
      const ids = withoutPrivateTables(await w.model()).tables.map((table) => table.id);
      expect(ids).not.toContain(w.id('followups'));
      expect(ids).toContain(w.id('deals'));
    });

    it('refuses a file of it, and does not offer one', async () => {
      const { cookie } = await w.signIn('dana');
      const res = await w.app.inject({ method: 'POST', url: '/api/v1/exports', headers: { cookie }, payload: { connectionId: w.connectionId, source: { kind: 'table', table: w.id('followups') }, format: 'csv' } });
      expect(res.statusCode, res.body).toBe(403);
      expect((JSON.parse(res.body) as { error: { details?: { reason?: string } } }).error.details?.reason).toBe('read-logged');
      const sources = await w.app.inject({ method: 'GET', url: `/api/v1/exports/sources?connectionId=${w.connectionId}`, headers: { cookie } });
      expect((JSON.parse(sources.body) as { data: { tables: { id: string }[] } }).data.tables.map((table) => table.id)).not.toContain(w.id('followups'));
    });

    it('answers a write with the key alone, and tells watchers only that something changed', async () => {
      const { cookie } = await w.signIn('dana');
      const channel = widgetDataChannel(w.connectionId, w.id('followups'));
      const frameFor = readLimitedFrames(w.meta);
      const got: Record<string, unknown>[] = [];
      const offs = [
        w.app.realtime.subscribe(channel, orderedSink(await frameFor({ id: w.people.dana }, channel), (event: RealtimeEvent) => got.push(event.data as Record<string, unknown>))),
        w.app.realtime.subscribe(channel, orderedSink(await frameFor({ id: w.owner.id }, channel), (event: RealtimeEvent) => got.push(event.data as Record<string, unknown>))),
      ];
      const res = await w.app.inject({ method: 'PATCH', url: `/api/v1/data/${w.connectionId}/${encodeURIComponent(w.id('followups'))}/1`, headers: { cookie }, payload: { values: { note: 'changed' } } });
      expect(res.statusCode, res.body).toBe(200);
      expect((JSON.parse(res.body) as { data: Record<string, unknown> }).data).toEqual({ id: 1, _handedOver: true });
      expect((await w.rows(`SELECT note FROM followups WHERE id = 1`))[0]?.['note']).toBe('changed');
      for (let turn = 0; turn < 20; turn += 1) await new Promise((resolve) => setTimeout(resolve, 5));
      for (const off of offs) off();
      expect(got.length).toBeGreaterThanOrEqual(2);
      for (const frame of got) expect(frame).toMatchObject({ pk: null, row: null, changed: true });
    });

    it('sends no row or key of it through the publisher, for any write', async () => {
      const view = await loadSnapshotView(w.meta, w.connectionId);
      const logged = view.table(w.id('followups'));
      const open = view.table(w.id('deals'));
      expect(tableFrameReach(logged).readLog).toBe(true);
      expect(tableFrameReach(open).readLog).toBe(false);
      const frameFor = readLimitedFrames(w.meta);
      const heard = async (channel: string, people: string[], publish: () => void, want: number): Promise<Record<string, unknown>[]> => {
        const got: Record<string, unknown>[] = [];
        const offs = await Promise.all(people.map(async (id) => w.app.realtime.subscribe(channel, orderedSink(await frameFor({ id }, channel), (event: RealtimeEvent) => got.push(event.data as Record<string, unknown>)))));
        publish();
        const deadline = Date.now() + 10_000;
        while (got.length < want && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 10));
        for (const off of offs) off();
        return got;
      };
      const row = { id: 1, note: 'words nobody may hear' };
      const frames = await heard(widgetDataChannel(w.connectionId, logged.id), [w.people.dana, w.owner.id], () => {
        for (const type of ['record.create', 'record.update', 'record.delete']) publishWidgetDataStream(w.app.realtime, { connectionId: w.connectionId, table: logged, type, pk: { id: 1 }, row });
        publishPublicWrite(w.app.realtime, { connectionId: w.connectionId, table: logged, action: 'update', pk: { id: 1 }, row });
      }, 8);
      expect(frames).toHaveLength(8);
      for (const frame of frames) expect(frame).toEqual({ type: expect.any(String), pk: null, row: null, changed: true });
      expect(JSON.stringify(frames)).not.toContain('words nobody');
      // The same publish on a table with no log does carry the key: the check above is not passing on an empty frame.
      const control = await heard(widgetDataChannel(w.connectionId, open.id), [w.owner.id], () => {
        publishWidgetDataStream(w.app.realtime, { connectionId: w.connectionId, table: open, type: 'record.update', pk: { id: 1 }, row: { id: 1 } });
      }, 1);
      expect(control[0]?.['pk']).toEqual({ id: 1 });
    });

    it('answers a delete with the key alone', async () => {
      await w.role('remover', { followups: { actions: ['read', 'delete'] } });
      await w.give('omar', 'remover');
      const { cookie } = await w.signIn('omar');
      const res = await w.app.inject({ method: 'DELETE', url: `/api/v1/data/${w.connectionId}/${encodeURIComponent(w.id('followups'))}/4`, headers: { cookie } });
      expect(res.statusCode, res.body).toBe(200);
      expect((JSON.parse(res.body) as { data: Record<string, unknown> }).data).toEqual({ id: 4, _handedOver: true });
      expect(res.body).not.toContain('note');
    });

    it('answers a new row with the key alone', async () => {
      await w.role('adder', { followups: { actions: ['read', 'create'] } });
      await w.give('sam', 'adder');
      const { cookie } = await w.signIn('sam');
      const res = await w.app.inject({ method: 'POST', url: `/api/v1/data/${w.connectionId}/${encodeURIComponent(w.id('followups'))}`, headers: { cookie }, payload: { values: { id: 90, deal_id: 6, note: 'written' } } });
      expect(res.statusCode, res.body).toBe(201);
      expect(res.body).not.toContain('written');
      expect((JSON.parse(res.body) as { data: Record<string, unknown> }).data).toEqual({ id: 90, _handedOver: true });
    });
  });
}

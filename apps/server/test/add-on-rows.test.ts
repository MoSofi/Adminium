// SPDX-License-Identifier: MIT
/**
 * WHOSE A ROW OF AN ADD-ON'S TABLE IS, held on every way to it.
 *
 * A driver reads their own stops and no other driver's: asked for as the
 * driver, signed in, by each door that would hand another's row over if the
 * limit were missing there. Dana holds the add-on's own role; Kim the shop's,
 * held to the person's rows of the add-on. Stop 3 is Omar's, and is what
 * neither may meet anywhere.
 */
import { rolesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/version.js', async (load) => ({ ...(await load<typeof import('../src/version.js')>()), APP_VERSION: '0.4.14' }));

import { widgetDataChannel, type RealtimeEvent } from '../src/realtime/hub.js';
import { orderedSink, readLimitedFrames } from '../src/realtime/read-frames.js';
import { heldOf, PEOPLE, rowsWorld, shop, type Person, type RowsWorld } from './add-on-rows.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

type Doc = Record<string, unknown>;
type Reply = { statusCode: number; body: string };

/** Who asks, and which stops are theirs. */
const ASKERS = [
  ['a driver, by the add-on\'s role', 'dana', [1, 2], 1, 11],
  ['a courier, by the app\'s role', 'kim', [5], 4, 10_000],
] as const;

describe.each(LEGS)('rows of an add-on that are somebody\'s — %s', (dialect, available) => {
  let w: RowsWorld;
  const json = <T = Doc>(res: Reply): T => JSON.parse(res.body) as T;
  const ids = (res: Reply): number[] => {
    expect(res.statusCode, res.body).toBe(200);
    return json<{ data: Doc[] }>(res).data.map((row) => Number(row['id'])).sort((a, b) => a - b);
  };
  const where = (filter: unknown): string => encodeURIComponent(JSON.stringify(filter));
  const stopNow = async (key: number): Promise<Doc | undefined> => (await w.h.rows(`SELECT * FROM deliveries_stops WHERE id = ${String(key)}`))[0];

  beforeAll(async () => {
    if (available) w = await rowsWorld(dialect);
  }, 240_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  describe.each(ASKERS)('%s', (_what, who, mine, run, worth) => {
    it.skipIf(!available)('a list holds their rows, and counts those: on the table, on one that hangs off it, two links away', async () => {
      const list = await w.data(who, 'GET', 'stops?order=id.asc');
      expect(ids(list)).toEqual(mine);
      expect(json<{ page: { total: number } }>(list).page.total).toBe(mine.length);
      expect(ids(await w.data(who, 'GET', 'runs'))).toEqual([run]);
      expect(ids(await w.data(who, 'GET', 'proofs'))).toEqual(mine);
      // The office reads them all: the limit is the role's, not the table's.
      expect(ids(await w.data('lena', 'GET', 'stops'))).toEqual([1, 2, 3, 4, 5, 6]);
    });

    it.skipIf(!available)('a row through a person\'s own row, and the ones nobody has', async () => {
      expect(ids(await w.data(who, 'GET', 'shifts'))).toEqual(who === 'dana' ? [1, 3] : [3, 4]);
    });

    it.skipIf(!available)('a filter, a search and a sort never bring another\'s', async () => {
      expect(ids(await w.data(who, 'GET', `stops?where=${where({ column: 'id', op: 'eq', value: 3 })}`))).toEqual([]);
      expect(ids(await w.data(who, 'GET', `stops?where=${where({ or: [{ column: 'id', op: 'eq', value: 3 }, { column: 'id', op: 'gte', value: 1 }] })}`))).toEqual(mine);
      expect(ids(await w.data(who, 'GET', 'stops?q=Stop%203'))).toEqual([]);
      const first = json<{ data: Doc[] }>(await w.data(who, 'GET', 'stops?order=margin.desc&limit=1')).data[0]!;
      expect(mine).toContain(Number(first['id']));
    });

    it.skipIf(!available)('one row, its history, what points at it: another\'s answers as one that is not there', async () => {
      for (const path of ['', '/history', '/references']) {
        const theirs = await w.data(who, 'GET', `stops/3${path}`);
        const missing = await w.data(who, 'GET', `stops/999${path}`);
        expect(theirs.statusCode, `${path}: ${theirs.body}`).toBe(404);
        expect(json<{ error: Doc }>(theirs).error['code']).toBe(json<{ error: Doc }>(missing).error['code']);
        expect((await w.data(who, 'GET', `stops/${String(mine[0])}${path}`)).statusCode).toBe(200);
      }
    });

    it.skipIf(!available)('a value looked up through a link is empty where the row is another\'s; a count over them counts their own', async () => {
      // Every tip is theirs to read; the stop it is of is not.
      const tips = json<{ data: Doc[] }>(await w.data(who, 'GET', `tips?order=id.asc&lookup=${encodeURIComponent('stop:stop_id.label')}`)).data;
      expect(tips).toHaveLength(6);
      for (const tip of tips) expect(tip['stop'], `tip ${String(tip['id'])}`).toBe((mine as readonly number[]).includes(Number(tip['id'])) ? `Stop ${String(tip['id'])}` : null);
      const people = json<{ data: Doc[] }>(await w.data(who, 'GET', `people?order=id.asc&agg=${encodeURIComponent('shifts:deliveries_shifts.person_id:count')}`)).data;
      expect(people.map((person) => Number(person['shifts']))).toEqual(who === 'dana' ? [1, 0, 0, 0] : [0, 0, 1, 0]);
    });

    it.skipIf(!available)('a figure on a dashboard card is over their rows', async () => {
      const source = { name: 'deliveries_stops', ...(dialect === 'postgres' ? { schema: 'public' } : {}) };
      const card = async (as: Person, descriptor: Doc) => w.call(as, 'POST', 'widget-data/query', { descriptor: { connectionId: w.h.connectionId, source, ...descriptor } });
      const sum = async (as: Person) => Number(json<{ result: { value: number } }>(await card(as, { shape: 'single-metric', aggregations: [{ fn: 'sum', column: 'margin', alias: 'total' }] })).result.value);
      expect(await sum(who)).toBe(worth);
      expect(await sum('lena')).toBe(111_111);
      expect(await sum(who)).toBe(worth);
      const listed = await card(who, { shape: 'record-list', select: ['id', 'label'] });
      expect(listed.body).not.toContain('Stop 3');
    });

    it.skipIf(!available)('the assistant reads, samples and adds up as the person', async () => {
      const { readRowsTool, sampleRecordTool } = await import('../src/assistant/tools/rows.js');
      const { aggregateTool } = await import('../src/assistant/tools/aggregate.js');
      const { permissionSetAllows, resolvePermissionSet } = await import('../src/rbac/resolver.js');
      const set = await resolvePermissionSet(w.h.meta, { kind: 'user', id: w.people[who], label: who });
      const deps = {
        meta: w.h.meta, manager: w.h.manager, userId: w.people[who], rowData: true, locale: 'en_US', t: (key: string) => key, context: 'general', host: 'dashboard',
        can: async (permission: string) => permissionSetAllows(set, permission),
        canReadTable: async (connectionId: string) => async (tableId: string) => permissionSetAllows(set, `table:${connectionId}:${tableId}:read`),
      } as never;
      const table = await w.id('stops');
      const read = await readRowsTool.run({ connectionId: w.h.connectionId, table, columns: ['id', 'label'] }, deps);
      expect(JSON.stringify(read)).toContain(`Stop ${String(mine[0])}`);
      expect(JSON.stringify(read)).not.toContain('Stop 3');
      const sample = await sampleRecordTool.run({ connectionId: w.h.connectionId, table, where: { column: 'id', op: 'eq', value: 3 } }, deps);
      expect(JSON.stringify(sample)).not.toContain('Stop 3');
      const source = { name: 'deliveries_stops', ...(dialect === 'postgres' ? { schema: 'public' } : {}) };
      const summed = await aggregateTool.run({ connectionId: w.h.connectionId, descriptor: { source, shape: 'single-metric', aggregations: [{ fn: 'sum', column: 'margin', alias: 'total' }] } }, deps);
      expect(JSON.stringify(summed)).toContain(String(worth));
      expect(JSON.stringify(summed)).not.toContain('111111');
    });

    it.skipIf(!available)('live updates bring their rows, and of another\'s nothing', async () => {
      const watch = async (ref: string) => {
        const channel = widgetDataChannel(w.h.connectionId, await w.id(ref));
        const got: Doc[] = [];
        const off = w.served.composed.app.realtime.subscribe(channel, orderedSink(await readLimitedFrames(w.h.meta)({ id: w.people[who] }, channel), (event: RealtimeEvent) => got.push(event.data as Doc)));
        return async () => {
          for (let turn = 0; turn < 20; turn += 1) await new Promise((resolve) => setTimeout(resolve, 5));
          off();
          return got;
        };
      };
      // A run names its driver on the row itself.
      const runs = await watch('runs');
      expect((await w.data('lena', 'PATCH', 'runs/2', { values: { day: '2026-12-01' } })).statusCode).toBe(200);
      expect((await w.data('lena', 'PATCH', `runs/${String(run)}`, { values: { day: '2026-12-01' } })).statusCode).toBe(200);
      const heard = await runs();
      expect(heard.map((frame) => Number((frame['pk'] as Doc)['id']))).toEqual([run]);
      // Whose a stop is, is not told from the stop: only that the table changed.
      const stops = await watch('stops');
      expect((await w.data('lena', 'PATCH', 'stops/3', { values: { state: 'out' } })).statusCode).toBe(200);
      expect(await stops()).toEqual([{ type: 'record.update', pk: null, row: null, changed: true }]);
      await w.h.rows("UPDATE deliveries_stops SET state = 'planned' WHERE id = 3");
    });

    it.skipIf(!available)('a file on another\'s row is not theirs to list or open', async () => {
      const upload = async (stop: number) => {
        const query = new URLSearchParams({ connectionId: w.h.connectionId, filename: `stop-${String(stop)}.pdf`, table: await w.id('stops'), recordId: String(stop) }).toString();
        const res = await w.call('lena', 'POST', `files?${query}`, Buffer.from('%PDF-1.4\n%%EOF\n'), { 'content-type': 'application/pdf' });
        expect(res.statusCode, res.body).toBe(201);
        return json<{ data: { id: string } }>(res).data.id;
      };
      const [theirs, own] = [await upload(3), await upload(mine[0])];
      expect((await w.call(who, 'GET', `files/${theirs}/content`)).statusCode).toBe(404);
      expect((await w.call(who, 'GET', `files/${own}/content`)).statusCode).toBe(200);
      const table = encodeURIComponent(await w.id('stops'));
      const listed = await w.call(who, 'GET', `files?connectionId=${w.h.connectionId}&table=${table}&recordId=3`);
      expect(listed.body).not.toContain(theirs);
    });

    it.skipIf(!available)('another\'s row is neither changed nor deleted: by its key, among many, or in a batch', async () => {
      expect((await w.data(who, 'PATCH', 'stops/3', { values: { state: 'done' } })).statusCode).toBe(404);
      expect((await w.data(who, 'DELETE', 'stops/3')).statusCode).toBe(404);
      const bulk = await w.data(who, 'POST', 'stops/bulk', { action: 'update', ids: [String(mine[0]), '3'], values: { state: 'out' } });
      expect(bulk.body).not.toContain('Stop 3');
      await w.data(who, 'POST', 'stops/bulk', { action: 'delete', ids: ['3'] });
      expect(await stopNow(3)).toMatchObject({ state: 'planned', label: 'Stop 3' });
      // Their own, as ever.
      expect((await w.data(who, 'PATCH', `stops/${String(mine[0])}`, { values: { state: 'done' } })).statusCode).toBe(200);
      expect(await stopNow(mine[0])).toMatchObject({ state: 'done' });
      await w.h.rows("UPDATE deliveries_stops SET state = 'planned'");
    });

    it.skipIf(!available)('no row is hung on another\'s, and none of theirs is moved there', async () => {
      const refused = async (path: string, method: 'POST' | 'PATCH', values: Doc) => {
        const res = await w.data(who, method, path, { values });
        expect(res.statusCode, `${path} ${res.body}`).toBeGreaterThanOrEqual(400);
        expect(res.body).not.toContain('Stop 3');
      };
      await refused('proofs', 'POST', { stop_id: 3, note: 'Mine now' });
      await refused('tips', 'POST', { stop_id: 3, cents: 1 });
      await refused('stops', 'POST', { run_id: 2, state: 'planned', label: 'Smuggled' });
      await refused(`stops/${String(mine[0])}`, 'PATCH', { run_id: 2 });
      expect(await w.h.rows("SELECT id FROM deliveries_stops WHERE label = 'Smuggled'")).toEqual([]);
      expect(Number((await stopNow(mine[0]))!['run_id'])).toBe(run);
      const added = await w.data(who, 'POST', 'proofs', { values: { stop_id: mine[0], note: 'At the door' } });
      expect(added.statusCode, added.body).toBe(201);
      await w.h.rows("DELETE FROM deliveries_proofs WHERE note = 'At the door'");
    });
  });

  it.skipIf(!available)('a file of the table holds the asker\'s rows, and the search box finds those', async () => {
    const asked = await w.call('dana', 'POST', 'exports', { connectionId: w.h.connectionId, source: { kind: 'table', table: await w.id('stops') }, format: 'csv' });
    expect(asked.statusCode, asked.body).toBe(202);
    await w.jobs();
    const file = await w.call('dana', 'GET', `exports/${json<{ data: { id: string } }>(asked).data.id}/download`);
    expect(file.statusCode, file.body).toBe(200);
    expect([...file.body.matchAll(/Stop \d/g)].map((match) => match[0])).toEqual(['Stop 1', 'Stop 2']);
    // The shop's courier holds no export of an add-on's table: there is none to ask for.
    expect((await w.call('kim', 'POST', 'exports', { connectionId: w.h.connectionId, source: { kind: 'table', table: await w.id('stops') }, format: 'csv' })).statusCode).toBe(403);
    const found = async (who: Person) => (await w.call(who, 'GET', 'search?q=Stop&types=record&limit=10')).body;
    expect(await found('lena')).toContain('Stop 3');
    expect(await found('dana')).toContain('Stop 1');
    expect(await found('dana')).not.toContain('Stop 3');
    expect(await found('kim')).not.toContain('Stop 3');
  });

  it.skipIf(!available)('a file brought in changes no row of another\'s', async () => {
    const csv = 'id,label\n1,Stop 1 b\n3,Taken over\n';
    const uploaded = await w.call('dana', 'POST', 'imports/upload?filename=stops.csv', csv, { 'content-type': 'text/csv' });
    expect(uploaded.statusCode, uploaded.body).toBe(201);
    const made = await w.call('dana', 'POST', 'imports', { fileId: json<{ data: { fileId: string } }>(uploaded).data.fileId, connectionId: w.h.connectionId, table: await w.id('stops'), mapping: { columns: ['id', 'label'].map((name) => ({ from: name, to: name })) }, options: { skipInvalid: true, mode: 'upsert', matchColumn: 'id' } });
    if (made.statusCode === 201) {
      await w.call('dana', 'POST', `imports/${json<{ data: { import: { id: string } } }>(made).data.import.id}/run`);
      await w.jobs();
    }
    expect(await stopNow(3)).toMatchObject({ label: 'Stop 3' });
    await w.h.rows("UPDATE deliveries_stops SET label = 'Stop 1' WHERE id = 1");
  });

  it.skipIf(!available)('a planner reaches the rows of the people they lead, and of nobody else', async () => {
    expect(ids(await w.data('mara', 'GET', 'runs'))).toEqual([1]);
    expect(ids(await w.data('mara', 'GET', 'stops'))).toEqual([1, 2]);
    expect((await w.data('mara', 'PATCH', 'stops/3', { values: { state: 'done' } })).statusCode).toBe(404);
  });

  it.skipIf(!available)('a run is not taken from another, nor given away by a driver; a planner gives it within the team', async () => {
    expect((await w.data('dana', 'PATCH', 'runs/2', { values: { driver_id: w.people.dana } })).statusCode).toBe(404);
    // Nobody's run is not Dana's to take: her role reaches no run nobody has.
    expect((await w.data('dana', 'PATCH', 'runs/3', { values: { driver_id: w.people.dana } })).statusCode).toBe(404);
    const given = await w.data('dana', 'PATCH', 'runs/1', { values: { driver_id: w.people.omar } });
    expect(given.statusCode, given.body).toBeGreaterThanOrEqual(400);
    const outside = await w.data('mara', 'PATCH', 'runs/1', { values: { driver_id: w.people.omar } });
    expect(outside.statusCode, outside.body).toBeGreaterThanOrEqual(400);
    expect((await w.h.rows('SELECT driver_id FROM deliveries_runs ORDER BY id')).map((row) => row['driver_id'])).toEqual([w.people.dana, w.people.omar, null, w.people.kim, w.people.lou]);
    // Handed over by the office, the row and all that hangs off it go with it, at the next request.
    expect((await w.data('lena', 'PATCH', 'runs/2', { values: { driver_id: w.people.dana } })).statusCode).toBe(200);
    expect(ids(await w.data('dana', 'GET', 'stops'))).toEqual([1, 2, 3]);
    expect(ids(await w.data('omar', 'GET', 'stops'))).toEqual([]);
    expect(ids(await w.data('omar', 'GET', 'proofs'))).toEqual([]);
    expect((await w.data('lena', 'PATCH', 'runs/2', { values: { driver_id: w.people.omar } })).statusCode).toBe(200);
  });

  it.skipIf(!available)('a shift of a colleague who has no account is theirs, not nobody\'s: not read, not taken, and none is handed to them', async () => {
    const personOf = async (shift: number) => (await w.h.rows(`SELECT person_id FROM deliveries_shifts WHERE id = ${String(shift)}`))[0]!['person_id'];
    for (const [who, own, person] of [['dana', 1, 1], ['kim', 4, 3]] as const) {
      expect((await w.data(who, 'GET', 'shifts/5')).statusCode, who).toBe(404);
      expect((await w.data(who, 'PATCH', 'shifts/5', { values: { person_id: person } })).statusCode, who).toBe(404);
      const given = await w.data(who, 'PATCH', `shifts/${String(own)}`, { values: { person_id: 4 } });
      expect(given.statusCode, `${who} ${given.body}`).toBe(403);
      expect(Number(await personOf(own))).toBe(person);
    }
    expect(Number(await personOf(5))).toBe(4);
  });

  it.skipIf(!available)('a shift is given back only where the role reaches the rows nobody has, as the row will stand', async () => {
    // The courier's role reaches nobody's shifts while they are open: a planned one is not theirs to drop.
    const dropped = await w.data('kim', 'PATCH', 'shifts/4', { values: { person_id: null } });
    expect(dropped.statusCode, dropped.body).toBe(403);
    expect((await w.data('kim', 'PATCH', 'shifts/3', { values: { person_id: 3 } })).statusCode).toBe(200);
    expect((await w.data('kim', 'PATCH', 'shifts/3', { values: { person_id: null } })).statusCode).toBe(200);
    // The driver's reaches them whatever they are.
    expect((await w.data('dana', 'PATCH', 'shifts/1', { values: { person_id: null } })).statusCode).toBe(200);
    expect((await w.data('dana', 'PATCH', 'shifts/1', { values: { person_id: 1 } })).statusCode).toBe(200);
  });

  it.skipIf(!available)('two apps on one add-on: each one\'s role is held to the person\'s rows, and neither app widens the other\'s', async () => {
    // A second app with a courier of its own, the same one but for its name and its pages' addresses.
    await w.h.stageApp({ ...(JSON.parse(JSON.stringify(shop()).replaceAll('"shop-', '"bakery-')) as Record<string, unknown>), key: 'bakery', name: 'Bakery' });
    const installed = await w.h.install('bakery', String(shop()['version']), { roleTables: true });
    expect(installed.statusCode, installed.body).toBe(200);
    const attached = await w.h.inject({ method: 'POST', url: '/add-ons/deliveries/attachments', payload: { app: 'bakery' } });
    expect(attached.statusCode, attached.body).toBe(200);
    const roles = rolesRepo(w.h.meta);
    const theirs = await roles.findBySlug('bakery-courier');
    expect(theirs).not.toBeNull();
    expect(await heldOf(w.h, 'bakery-courier', 'stops')).toEqual(await heldOf(w.h, 'shop-courier', 'stops'));
    // Omar drives for the add-on; with the bakery's role alone he reads his stops, and nothing of the shop's courier.
    const drives = (await roles.findBySlug(PEOPLE.omar))!.id;
    await roles.removeFromUser(w.people.omar, drives);
    await roles.assignToUser(w.people.omar, theirs!.id);
    try {
      expect(ids(await w.data('omar', 'GET', 'stops'))).toEqual([3]);
      expect((await w.data('omar', 'GET', 'stops/5')).statusCode).toBe(404);
      expect((await w.data('omar', 'PATCH', 'stops/5', { values: { state: 'done' } })).statusCode).toBe(404);
      expect(ids(await w.data('kim', 'GET', 'stops'))).toEqual([5]);
      expect((await w.data('kim', 'GET', 'stops/3')).statusCode).toBe(404);
      // Somebody who works for both reads their own, once, and no more than that.
      await roles.assignToUser(w.people.kim, theirs!.id);
      expect(ids(await w.data('kim', 'GET', 'stops'))).toEqual([5]);
      await roles.removeFromUser(w.people.kim, theirs!.id);
    } finally {
      await roles.removeFromUser(w.people.omar, theirs!.id);
      await roles.assignToUser(w.people.omar, drives);
    }
  });

  it.skipIf(!available)('a role taken away while its page is open: the next read and the next write are refused', async () => {
    const roles = rolesRepo(w.h.meta);
    const drives = (await roles.findBySlug(PEOPLE.dana))!.id;
    expect(ids(await w.data('dana', 'GET', 'stops'))).toEqual([1, 2]);
    await roles.removeFromUser(w.people.dana, drives);
    try {
      // The same session, as the open page holds it.
      expect((await w.data('dana', 'GET', 'stops')).statusCode).toBe(403);
      expect((await w.data('dana', 'GET', 'stops/1')).statusCode).toBe(403);
      expect((await w.data('dana', 'PATCH', 'stops/1', { values: { state: 'done' } })).statusCode).toBe(403);
      expect(await stopNow(1)).toMatchObject({ state: 'planned' });
    } finally {
      await roles.assignToUser(w.people.dana, drives);
    }
    expect(ids(await w.data('dana', 'GET', 'stops'))).toEqual([1, 2]);
  });

  it.skipIf(!available)('a copy of the courier\'s role is held alike', async () => {
    expect(ids(await w.data('lou', 'GET', 'stops'))).toEqual([6]);
    expect((await w.data('lou', 'GET', 'stops/5')).statusCode).toBe(404);
  });
});

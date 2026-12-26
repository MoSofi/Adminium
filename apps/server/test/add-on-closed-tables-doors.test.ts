// SPDX-License-Identifier: MIT
/**
 * THE OTHER DOORS TO AN ADD-ON'S TABLE ONLY NAMED ROLES REACH
 * (`access: 'named'`). Mara has every data right there is, on all tables, and
 * the rights to look after the rules, the scheduled reports and the public
 * API; no role of hers names a table Deliveries closed. Lena is the office,
 * whose role names them all.
 *
 *  - a rule she made earlier tells her nothing of a row, and its log says it
 *    ran and no more;
 *  - what counts, looks up or filters through a link says nothing of the rows
 *    behind it, not even how many;
 *  - no file goes in, no live change comes out, no report she scheduled runs;
 *  - she publishes no such table: no endpoint, no scope, no key.
 */
import { exportsRepo, overridesRepo, pagesRepo, permissionsRepo, rolesRepo, scheduledReportsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/version.js', async (load) => ({ ...(await load<typeof import('../src/version.js')>()), APP_VERSION: '0.4.17' }));

import { rowsWorld, type Person, type RowsWorld } from './add-on-rows.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { widgetDataChannel, type RealtimeEvent } from '../src/realtime/hub.js';
import { orderedSink, readLimitedFrames } from '../src/realtime/read-frames.js';

type Doc = Record<string, unknown>;
type Answer = { statusCode: number; body: string };
const where = (tree: unknown) => encodeURIComponent(JSON.stringify(tree));

describe.each(LEGS)('the other doors to a table only named roles reach — %s', (dialect, available) => {
  let w: RowsWorld;
  let close: () => Promise<void>;
  const json = <T = Doc>(res: Answer): T => JSON.parse(res.body) as T;
  const ok = (res: Answer): Answer => {
    expect(res.statusCode, res.body).toBeLessThan(300);
    return res;
  };
  const at = (name: string) => ({ name: `deliveries_${name}`, ...(dialect === 'postgres' ? { schema: 'public' } : {}) });
  const file = async (who: Person, ref: string, csv: string) => {
    const uploaded = json<{ data: { fileId: string } }>(ok(await w.call(who, 'POST', `imports/upload?filename=${ref}.csv`, csv, { 'content-type': 'text/csv' }))).data.fileId;
    return w.call(who, 'POST', 'imports', { fileId: uploaded, connectionId: w.h.connectionId, table: await w.id(ref), mapping: { columns: csv.split('\n')[0]!.split(',').map((name) => ({ from: name, to: name })) } });
  };
  let reportId: string;
  let importId: string;
  let heard: Doc[];
  let hangUp: () => void;

  beforeAll(async () => {
    if (!available) return;
    w = await rowsWorld(dialect);
    close = () => w.close();
    const roles = rolesRepo(w.h.meta);
    await roles.assignToUser(w.people.mara, (await roles.findBySlug('admin'))!.id);
    await roles.removeFromUser(w.people.mara, (await roles.findBySlug('deliveries-planner'))!.id);
    const keeper = await roles.create({ slug: 'keeper', name: 'Keeper' });
    for (const action of ['automations.manage', 'reports.manage', 'api-keys.manage']) await permissionsRepo(w.h.meta).grant(keeper.id, 'system', action, { allowed: true });
    await roles.assignToUser(w.people.mara, keeper.id);

    // While the tables are open to her: a rule, a report, a file waiting to be brought in, a screen left open.
    ok(
      await w.call('mara', 'POST', 'automations', {
        name: 'Tell me every stop', connectionId: w.h.connectionId, enabled: true,
        trigger: { kind: 'record', connectionId: w.h.connectionId, table: await w.id('stops'), event: 'updated', watch: false, when: [] },
        graph: { version: 1, nodes: [{ id: 'n1', kind: 'trigger', title: 'Trigger' }, { id: 'n2', kind: 'action', title: 'Tell', onError: false, action: { kind: 'notification', to: { users: [w.people.mara] }, title: 'Stop: {{record.label}}', body: null } }] },
      }),
    );
    const page = await pagesRepo(w.h.meta).create({ connectionId: w.h.connectionId, slug: 'all-stops', type: 'page-crud', title: 'All stops', config: { source: { connectionId: w.h.connectionId, table: await w.id('stops') } }, origin: 'generated' } as never);
    reportId = json<{ data: { id: string } }>(ok(await w.call('mara', 'POST', 'scheduled-reports', { pageId: page.id, name: 'Stops', schedule: { frequency: 'daily', time: '06:00', timezone: 'UTC' } }))).data.id;
    importId = json<{ data: { import: { id: string } } }>(ok(await file('mara', 'stops', 'run_id,label\n5,Brought in\n'))).data.import.id;
    heard = [];
    const channel = widgetDataChannel(w.h.connectionId, await w.id('stops'));
    hangUp = w.served.composed.app.realtime.subscribe(channel, orderedSink(await readLimitedFrames(w.h.meta)({ id: w.people.mara }, channel), (event: RealtimeEvent) => heard.push(event.data as Doc)));

    // Then the owner closes them.
    for (const ref of ['stops', 'people', 'shifts']) await overridesRepo(w.h.meta).create({ connectionId: w.h.connectionId, op: 'table.access', tableName: await w.id(ref), columnName: null, value: { access: 'named' }, origin: 'user' } as never);
    expect((await w.data('mara', 'GET', 'stops/6')).statusCode).toBe(403);
    expect((await w.data('mara', 'GET', 'runs/5')).statusCode).toBe(200);
  }, 240_000);
  afterAll(async () => {
    hangUp?.();
    if (available) await close?.();
  });

  it.skipIf(!available)('a live screen left open hears nothing more, and none is opened', async () => {
    expect((await w.data('owner', 'PATCH', 'stops/6', { values: { label: 'ZQTOLD' } })).statusCode).toBe(200);
    for (let turn = 0; turn < 20; turn += 1) await new Promise((resolve) => setTimeout(resolve, 5));
    expect(heard).toEqual([]);
    expect((await w.call('mara', 'GET', `events?channels=${encodeURIComponent(widgetDataChannel(w.h.connectionId, await w.id('stops')))}`)).statusCode).toBe(403);
  });

  it.skipIf(!available)('a rule\'s log says that it ran, and nothing of the row', async () => {
    // The run waits a moment for more changes: its time is now.
    for (let i = 0; i < 3; i += 1) {
      await w.h.meta.db.updateTable('adminium_jobs').set({ runAt: 0 } as never).where('status', '=', 'pending' as never).execute();
      await w.jobs();
    }
    expect((await w.call('mara', 'GET', 'me/notifications?limit=50')).body).not.toContain('ZQTOLD');
    const runs = ok(await w.call('mara', 'GET', 'automation-runs?limit=20'));
    const [run] = json<{ runs: { id: string; status: string }[] }>(runs).runs;
    expect(run, runs.body).toBeDefined();
    const hers = ok(await w.call('mara', 'GET', `automation-runs/${run!.id}`));
    expect(`${runs.body}${hers.body}`).not.toContain('ZQTOLD');
    expect(hers.body).toContain(run!.id);
    // The owner reads what the run was about.
    expect(ok(await w.call('owner', 'GET', `automation-runs/${run!.id}`)).body).toContain('ZQTOLD');
  });

  it.skipIf(!available)('a run is told by what it read, whatever its rule reads by now', async () => {
    const graph = (note: string) => ({ version: 1, nodes: [{ id: 'n1', kind: 'trigger', title: 'Trigger' }, { id: 'n2', kind: 'action', title: 'Write', onError: false, action: { kind: 'record.update', values: { note } } }] });
    const made = ok(
      await w.call('owner', 'POST', 'automations', {
        name: 'Carry the stop', connectionId: w.h.connectionId, enabled: true,
        trigger: { kind: 'record', connectionId: w.h.connectionId, table: await w.id('proofs'), event: 'updated', watch: false, when: [] }, graph: graph('{{stop_id.label}}'),
      }),
    );
    const ruleId = /"id":"([^"]+)"/.exec(made.body)![1]!;
    expect((await w.data('owner', 'PATCH', 'proofs/6', { values: { note: 'signed' } })).statusCode).toBe(200);
    for (let i = 0; i < 3; i += 1) {
      await w.h.meta.db.updateTable('adminium_jobs').set({ runAt: 0 } as never).where('status', '=', 'pending' as never).execute();
      await w.jobs();
    }
    const run = json<{ runs: { id: string; ruleId?: string }[] }>(ok(await w.call('owner', 'GET', `automation-runs?limit=20&ruleId=${ruleId}`))).runs[0]!;
    const read = async (who: Person | 'owner') => ok(await w.call(who, 'GET', `automation-runs/${run.id}`)).body;
    expect(await read('owner')).toContain('ZQTOLD');
    expect(await read('mara')).not.toContain('ZQTOLD');
    // She may change the rule: it reads the closed table no more, and the old run still did.
    ok(await w.call('mara', 'PATCH', `automations/${ruleId}`, { graph: graph('seen') }));
    expect(await read('mara')).not.toContain('ZQTOLD');
    expect(await read('owner')).toContain('ZQTOLD');
  });

  it.skipIf(!available)('nor does a count, a sum, a lookup or a filter through a link to one', async () => {
    const stops = await w.id('stops');
    const card = (descriptor: Doc) => (who: Person) => w.call(who, 'POST', 'widget-data/query', { descriptor: { connectionId: w.h.connectionId, ...descriptor } });
    const list = (path: string) => (who: Person) => w.data(who, 'GET', path);
    const measure = where({ measures: [{ id: 'm', table: stops, fkColumn: 'run_id', fn: 'count' }] });
    const doors: Record<string, (who: Person) => Promise<Answer>> = {
      'card lookup': card({ source: at('tips'), shape: 'record-list', select: ['id'], lookups: ['stop:stop_id.label'] }),
      'card filter': card({ source: at('tips'), shape: 'record-list', select: ['id'], filters: [{ column: 'stop_id.label', op: 'eq', value: 'ZQTOLD' }] }),
      'list lookup': list(`tips?order=id.asc&lookup=${encodeURIComponent('stop:stop_id.label')}`),
      'one lookup': list(`tips/6?lookup=${encodeURIComponent('stop:stop_id.label')}`),
      'list count': list(`runs?order=id.asc&agg=${encodeURIComponent('n:deliveries_stops.run_id:count')}`),
      'list sum': list(`runs?order=id.asc&agg=${encodeURIComponent('n:deliveries_stops.run_id:sum:margin')}`),
      'list measure': list(`runs?order=id.asc&compute=${measure}`),
      'list filter': list(`tips?where=${where({ column: 'stop_id.label', op: 'eq', value: 'ZQTOLD' })}`),
      'list order': list('tips?order=stop_id.label.desc'),
      'one with counts': list('runs/5?include=inboundCounts'),
      references: list('runs/5/references'),
    };
    for (const [door, ask] of Object.entries(doors)) expect((await ask('mara')).body, door).not.toMatch(/ZQTOLD|"n":"?[1-9]|"m":"?[1-9]|deliveries_stops"/);
    // The office is told, and so is the owner: by the same doors.
    expect((await w.data('lena', 'GET', 'runs/5/references')).body).toContain('deliveries_stops');
    expect((await w.data('owner', 'GET', 'runs/5?include=inboundCounts')).body).toContain('deliveries_stops');
  });

  it.skipIf(!available)('a delete says that rows hang there, and not which table\'s', async () => {
    const refused = await w.data('mara', 'DELETE', 'runs/5');
    expect(refused.statusCode, refused.body).toBe(409);
    expect(refused.body).not.toContain('deliveries_stops');
    expect((await w.data('owner', 'GET', 'runs/5')).statusCode).toBe(200);
  });

  it.skipIf(!available)('no file is brought into one: not a new one, not one made ready before', async () => {
    expect((await file('mara', 'stops', 'run_id,label\n5,Brought in\n')).statusCode).toBe(403);
    expect((await w.call('mara', 'POST', `imports/${importId}/run`)).statusCode).toBe(403);
    expect((await w.call('mara', 'GET', `imports/${importId}/preview`)).statusCode).toBe(403);
    await w.jobs();
    expect(await w.h.rows("SELECT id FROM deliveries_stops WHERE label = 'Brought in'")).toEqual([]);
    // Into a table left open, one goes in as before; a link in it to a closed table is checked against nothing she is told of.
    const tips = ok(await file('mara', 'tips', 'stop_id,cents\n6,700\n'));
    expect(tips.body).not.toContain('ZQTOLD');
  });

  it.skipIf(!available)('a report scheduled before sends no more, and none is scheduled', async () => {
    const report = (await scheduledReportsRepo(w.h.meta).findById(reportId))!;
    await scheduledReportsRepo(w.h.meta).recordRun(reportId, { lastRunAt: 1, nextRunAt: 1 });
    await w.served.composed.jobs.worker.runOnce();
    const { REPORT_RUN_KIND } = await import('../src/jobs/report-run.js');
    const { jobsRepo } = await import('@adminium/meta');
    await jobsRepo(w.h.meta).enqueue({ kind: REPORT_RUN_KIND, payload: { reportId } } as never);
    await w.jobs();
    expect(((await exportsRepo(w.h.meta).list({ limit: 50 } as never)) as unknown as Doc[]).filter((one) => one['requestedBy'] === w.people.mara)).toEqual([]);
    expect((await w.call('mara', 'GET', 'me/notifications?limit=50')).body).toMatch(/no longer have export access/);
    expect((await w.call('mara', 'POST', 'scheduled-reports', { pageId: report.pageId, name: 'Again', schedule: { frequency: 'daily', time: '06:00', timezone: 'UTC' } })).statusCode).toBe(403);
  });

  it.skipIf(!available)('and nobody publishes one who does not read it', async () => {
    const conn = w.h.connectionId;
    const stops = await w.id('stops');
    const endpoints = json<{ endpoints: { ref: string; source: string | null; definition: string; methods: string[] }[] }>(ok(await w.call('mara', 'GET', `public-endpoints?connectionId=${conn}`))).endpoints;
    const made = endpoints.find((one) => one.source === stops)!;
    const open = endpoints.find((one) => one.source?.endsWith('deliveries_runs') === true)!;
    const refused = async (res: Promise<Answer>) => {
      const answer = await res;
      expect(answer.statusCode, answer.body).toBe(403);
      expect(json<{ error: { code: string } }>(answer).error.code).toBe('TABLE_FORBIDDEN');
    };
    const put = (who: Person | 'owner', ref: string, definition: string) => w.served.composed.app.inject({ method: 'PUT', url: `/api/v1/public-endpoints/${conn}/${ref}`, headers: { cookie: w.cookies.get(who)! }, payload: { definition } });
    await refused(put('mara', made.ref, made.definition));
    await refused(put('mara', 'her_stops', made.definition));
    await refused(w.call('mara', 'POST', 'public-keys', { name: 'Hers', connectionId: conn, access: [{ ref: made.ref, methods: ['GET'] }], kind: 'server' }));
    const document = JSON.stringify({ version: 1, side: 'staff', timezone: 'UTC', resources: [{ ref: 'stops', table: stops, actions: ['read'], expose: ['id', 'label'] }] });
    await refused(w.call('mara', 'POST', 'public-scopes', { connectionId: conn, side: 'staff', name: 'Hers', document }));
    // A table left open is published as before; and the owner publishes any, whose key she neither turns over nor doubles.
    ok(await put('mara', open.ref, open.definition));
    ok(await w.data('owner', 'GET', 'stops/6'));
    ok(await put('owner', made.ref, made.definition));
    const key = json<{ key: { id: string } }>(ok(await w.call('owner', 'POST', 'public-keys', { name: 'Site', connectionId: conn, access: [{ ref: made.ref, methods: ['GET'] }], kind: 'server' }))).key.id;
    await refused(w.call('mara', 'POST', `public-keys/${key}/rotate`));
    ok(await w.call('owner', 'POST', `public-keys/${key}/rotate`));
  });
});

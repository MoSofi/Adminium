// SPDX-License-Identifier: MIT
/**
 * Record keeping's routes, on the whole server and every engine: who may open
 * what, a period changed and put back, a hold placed and lifted, the log read
 * (itself logged, one row a page, a title only for the table's very reader),
 * the sweep's three states and a retry that is safe to repeat.
 */
import { holdsRepo, manifestsRepo, permissionsRepo, readLogRepo, rolesRepo, sweepRunsRepo } from '@adminium/meta';
import { WORD_FLOORS, validateManifest } from '@adminium/manifest';
import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { roleIssues } from '../src/apps/manifest-roles.js';
import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS, said, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'staffapp',
  name: 'Staff',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'MIT',
  description: { key: 'd', fallback: 'Staff.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['app.recordClasses'] },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'people', keyField: 'name', columns: [id, { ref: 'name', type: 'text', maxLength: 80, nullable: true }] },
      {
        ref: 'letters',
        keyField: 'title',
        access: 'named',
        readLog: { subject: 'person_id' },
        columns: [id, { ref: 'person_id', type: 'fk', references: 'people', nullable: false }, { ref: 'title', type: 'text', maxLength: 80, nullable: true }, { ref: 'on_day', type: 'date', nullable: true }],
      },
    ],
  },
  recordClasses: [{ key: 'letters', label: { 'en-US': 'Letters' }, tables: ['letters'], person: { letters: 'person_id' }, keep: { n: 2, unit: 'years', from: ['on_day'] }, then: 'delete' }],
  roles: [
    { key: 'clerk', name: 'Clerk', permissions: ['table:@people:read', 'table:@letters:read', 'table:@letters:create', 'page:@staff-people:view'] },
    { key: 'other', name: 'Other', permissions: ['table:@people:read', 'page:@staff-people:view'] },
  ],
  pages: [{ ref: 'staff-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

const dataOf = <T>(res: Reply): T => (res.json() as { data: T }).data;

describe('the grant', () => {
  it('cannot come from an app', () => {
    const doc = app();
    (doc['roles'] as { permissions: string[] }[])[0]!.permissions.push('system:privacy:records');
    const parsed = validateManifest(doc, { allowLocalPublisher: true });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(JSON.stringify(roleIssues(parsed.manifest))).toContain('system:privacy:records');
  });
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`Record keeping [${dialect}]`, () => {
    let s: WholeServer;
    let person: string;
    let letter: string;

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), { people: { kim: [], rita: ['clerk'], olga: ['other'] } });
      const keeper = await rolesRepo(s.meta).findBySlug('record-keeper');
      expect(keeper).not.toBeNull();
      await rolesRepo(s.meta).assignToUser(s.ids['kim']!, keeper!.id);
      await rolesRepo(s.meta).assignToUser(s.ids['rita']!, keeper!.id);
      const madePerson = await s.make('owner', 'people', { name: 'Noa' });
      expect(said(madePerson), madePerson.body).toBe('ok');
      person = String(dataOf<{ id: unknown }>(madePerson).id);
      const madeLetter = await s.make('rita', 'letters', { person_id: Number(person), title: 'Medical letter', on_day: '2026-01-01' });
      expect(said(madeLetter), madeLetter.body).toBe('ok');
      letter = String(dataOf<{ id: unknown }>(madeLetter).id);
    }, 180_000);
    beforeEach(async () => {
      await s.meta.db.deleteFrom('adminium_read_log').execute();
    });
    afterAll(async () => {
      await s?.close();
    });

    it('seeds the role with this one key and no table', async () => {
      const keeper = await rolesRepo(s.meta).findBySlug('record-keeper');
      const rows = await permissionsRepo(s.meta).listForRole(keeper!.id);
      expect(rows.filter((row) => row.resourceKind === 'table')).toEqual([]);
      expect(rows.filter((row) => row.resourceKind === 'system').map((row) => row.resourceRef)).toEqual(['privacy.records']);
    });

    it('stays out of an app\'s role', async () => {
      const screens = await rolesRepo(s.meta).create({ slug: 'till', name: 'Till', appKey: 'staffapp', screensOnly: true } as never);
      const res = await s.send('owner', 'PUT', `/api/v1/roles/${screens.id}/permissions`, { grants: ['system:privacy:records'] });
      expect(res.statusCode, res.body).toBe(422);
      expect(res.body).toContain('Record keeper');
      const installed = await manifestsRepo(s.meta, addOnCredentialCryptoFromSecret(TEST_SECRET)).list('app');
      expect(installed.length).toBeGreaterThan(0);
    });

    it('answers a signed-out caller 401 on every read', async () => {
      for (const url of ['classes', 'holds', 'log', 'sweep']) {
        const res = await s.app.inject({ method: 'GET', url: `/api/v1/privacy/records/${url}` });
        expect(res.statusCode, url).toBe(401);
      }
    });

    it('opens to the key and to privacy.manage, and to nobody else', async () => {
      for (const url of ['classes', 'holds', 'log', 'sweep']) {
        expect(said(await s.get('olga', `/api/v1/privacy/records/${url}`)), url).toBe('403 FORBIDDEN');
        expect(said(await s.get('kim', `/api/v1/privacy/records/${url}`)), url).toBe('ok');
      }
      expect(said(await s.get('owner', '/api/v1/privacy/records/classes'))).toBe('ok');
    });

    it('shows this server, then the app, with its period', async () => {
      const data = dataOf<{ server: { key: string; days: number; floorDays: number | null }[]; apps: { app: string; classes: { key: string; then: string; keep: { n: number }; declared: { n: number } }[] }[] }>(await s.get('kim', '/api/v1/privacy/records/classes'));
      expect(data.server.map((one) => one.key)).toEqual(['read-log', 'sign-in-events', 'activity-log']);
      expect(data.server.find((one) => one.key === 'activity-log')?.floorDays).toBe(365);
      expect(data.server.find((one) => one.key === 'sign-in-events')?.days).toBe(30);
      expect(data.apps[0]?.classes[0]).toMatchObject({ key: 'letters', then: 'delete', keep: { n: 2 }, declared: { n: 2 } });
    });

    it('changes a period only under privacy.manage, never what happens then, and puts it back', async () => {
      const url = '/api/v1/privacy/records/classes/staffapp/letters';
      expect(said(await s.send('kim', 'PUT', url, { keep: { n: 5, unit: 'years' }, reason: 'A contract' }))).toBe('403 FORBIDDEN');
      expect(said(await s.send('owner', 'PUT', url, { keep: { n: 5, unit: 'years' }, then: 'empty', reason: 'A contract' }))).toBe('422 VALIDATION_FAILED');
      expect(said(await s.send('owner', 'PUT', url, { keep: { n: 5, unit: 'years' }, reason: 'A contract' }))).toBe('ok');
      const read = async () => dataOf<{ apps: { classes: { keep: { n: number }; then: string; changed: { reason: string } | null }[] }[] }>(await s.get('kim', '/api/v1/privacy/records/classes')).apps[0]!.classes[0]!;
      expect(await read()).toMatchObject({ keep: { n: 5 }, then: 'delete', changed: { reason: 'A contract' } });
      expect(said(await s.send('owner', 'PUT', url, { keep: null, reason: 'Back' }))).toBe('ok');
      expect(await read()).toMatchObject({ keep: { n: 2 }, changed: null });
      expect(said(await s.send('owner', 'PUT', '/api/v1/privacy/records/classes/staffapp/nope', { keep: null, reason: 'x' }))).toBe('404 NOT_FOUND');
    });

    it('says how many rows a class holds, when it first falls due, and when the sweep runs next', async () => {
      const data = dataOf<{ nextSweepAt: number | null; apps: { classes: { counts: { ref: string; rows: number | null }[]; firstDue: string | null; logged: boolean }[] }[] }>(await s.get('kim', '/api/v1/privacy/records/classes'));
      expect(data.nextSweepAt).toBeGreaterThan(Date.now());
      expect(new Date(data.nextSweepAt!).getHours()).toBe(3);
      const entry = data.apps[0]!.classes[0]!;
      expect(entry.counts).toEqual([expect.objectContaining({ ref: 'letters', rows: 1 })]);
      // Dated 1 January 2026, kept two years: the first night after.
      expect(entry.firstDue).toBe('2028-01-02');
      expect(entry.logged).toBe(true);
    });

    it('changes the server\'s logs only within their floors, and never the sign-in period', async () => {
      const url = (key: string) => `/api/v1/privacy/records/server/${key}`;
      expect(said(await s.send('kim', 'PUT', url('activity-log'), { days: 400, reason: 'Adviser' }))).toBe('403 FORBIDDEN');
      expect(said(await s.send('owner', 'PUT', url('activity-log'), { days: 100, reason: 'Adviser' }))).toBe('422 VALIDATION_FAILED');
      expect(said(await s.send('owner', 'PUT', url('read-log'), { days: 100, reason: 'Adviser' }))).toBe('422 VALIDATION_FAILED');
      expect(said(await s.send('owner', 'PUT', url('sign-in-events'), { days: 90, reason: 'Adviser' }))).toBe('422 VALIDATION_FAILED');
      expect(said(await s.send('owner', 'PUT', url('activity-log'), { days: 400, reason: 'Adviser' }))).toBe('ok');
      const server = dataOf<{ server: { key: string; days: number }[] }>(await s.get('kim', '/api/v1/privacy/records/classes')).server;
      expect(server.find((one) => one.key === 'activity-log')?.days).toBe(400);
    });

    it('places one hold per person and lifts it', async () => {
      const body = { person: { connectionId: s.connectionId, table: s.t('people'), key: person }, reason: 'A claim' };
      const placed = await s.send('kim', 'POST', '/api/v1/privacy/records/holds', body);
      expect(placed.statusCode, placed.body).toBe(201);
      const holdId = dataOf<{ id: string }>(placed).id;
      expect(said(await s.send('kim', 'POST', '/api/v1/privacy/records/holds', body))).toBe('409 CONFLICT');
      expect(said(await s.send('kim', 'POST', '/api/v1/privacy/records/holds', { ...body, person: { ...body.person, key: '999999' } }))).toBe('404 NOT_FOUND');
      expect(said(await s.send('olga', 'POST', `/api/v1/privacy/records/holds/${holdId}/lift`))).toBe('403 FORBIDDEN');
      expect(dataOf<{ id: string; active: boolean }[]>(await s.get('kim', '/api/v1/privacy/records/holds')).find((one) => one.id === holdId)?.active).toBe(true);
      expect(said(await s.send('kim', 'POST', `/api/v1/privacy/records/holds/${holdId}/lift`))).toBe('ok');
      expect(said(await s.send('kim', 'POST', `/api/v1/privacy/records/holds/${holdId}/lift`))).toBe('409 CONFLICT');
    });

    it('lists who asked to be deleted under a hold, waiting and then due, until they are gone', async () => {
      const mai = String((await s.make('owner', 'people', { name: 'Mai' }).then((reply) => dataOf<{ id: unknown }>(reply))).id);
      const holds = '/api/v1/privacy/records/holds';
      const place = async () => dataOf<{ id: string }>(await s.send('kim', 'POST', holds, { person: { connectionId: s.connectionId, table: s.t('people'), key: mai }, reason: 'A claim' })).id;
      const asked = async () => ((await s.get('kim', holds)).json() as { asked: unknown[] }).asked;
      const told = async () => (await s.meta.db.selectFrom('adminium_notifications').select(['title', 'body', 'actionUrl']).where('kind', '=', 'privacy.forgetAsked').where('userId', '=', s.ids['kim']!).execute()).map((one) => one);
      expect(await asked()).toEqual([]);
      const first = await place();
      // This table has no address: any column that empties with the person says when it is done.
      await holdsRepo(s.meta).askForget([first], { table: s.t('people'), key: mai, email: 'name', choice: 'keep', at: 5_000 });
      const line = { connectionId: s.connectionId, table: s.t('people'), person: mai, personName: 'Mai', appName: 'Staff', askedAt: 5_000, choice: 'keep' };
      expect(await asked()).toEqual([{ ...line, due: false }]);
      expect(said(await s.get('olga', holds))).toBe('403 FORBIDDEN');
      expect(await told()).toEqual([]);

      expect(said(await s.send('kim', 'POST', `${holds}/${first}/lift`))).toBe('ok');
      expect(await asked()).toEqual([{ ...line, due: true }]);
      expect(await told()).toEqual([{ title: 'A deletion somebody asked for is due', body: expect.stringContaining('Staff') as string, actionUrl: '/studio/privacy/records?tab=holds' }]);
      expect(JSON.stringify(await told())).not.toContain('Mai');

      // Held again: it waits again, and is one line however many holds refused it: the first day, the last answer.
      const second = await place();
      expect(await asked()).toEqual([{ ...line, due: false }]);
      await holdsRepo(s.meta).askForget([second], { table: s.t('people'), key: mai, email: 'name', choice: null, at: 9_000 });
      expect(await asked()).toEqual([{ ...line, choice: null, due: false }]);
      expect(said(await s.send('kim', 'POST', `${holds}/${second}/lift`))).toBe('ok');
      expect(await asked()).toEqual([{ ...line, choice: null, due: true }]);

      expect(said(await s.change('owner', 'people', mai, { name: null }))).toBe('ok');
      expect(await asked()).toEqual([]);
    });

    it('finds a person by name, says who is on hold, and gives no names from a logged table', async () => {
      const found = dataOf<{ key: string; name: string; onHold: boolean; table: string }[]>(await s.get('kim', '/api/v1/privacy/records/people?q=NO'));
      expect(found.map((one) => one.name)).toEqual(['Noa']);
      expect(found[0]!.table).toBe(s.t('people'));
      expect(dataOf<unknown[]>(await s.get('kim', '/api/v1/privacy/records/people?q=%25'))).toEqual([]);
      expect(said(await s.get('olga', '/api/v1/privacy/records/people?q=No'))).toBe('403 FORBIDDEN');
      const placed = await s.send('kim', 'POST', '/api/v1/privacy/records/holds', { person: { connectionId: s.connectionId, table: s.t('people'), key: person }, reason: 'A claim' });
      expect(dataOf<{ personName: string; placedByName: string }>(placed)).toMatchObject({ personName: 'Noa', placedByName: expect.any(String) });
      expect(dataOf<{ onHold: boolean }[]>(await s.get('kim', '/api/v1/privacy/records/people?q=No'))[0]?.onHold).toBe(true);
      await s.send('kim', 'POST', `/api/v1/privacy/records/holds/${dataOf<{ id: string }>(placed).id}/lift`);
    });

    it('names whose record it was, the app and the top administrator, with totals and filter options', async () => {
      await s.get('rita', `/api/v1/data/${s.connectionId}/${encodeURIComponent(s.t('letters'))}/${letter}`);
      await s.get('owner', `/api/v1/data/${s.connectionId}/${encodeURIComponent(s.t('letters'))}/${letter}`);
      const reply = (await s.get('kim', '/api/v1/privacy/records/log?kind=record')).json() as {
        data: { actorId: string; whose: string | null; app: string | null; top: boolean }[];
        total: number;
        all: number;
        options: { who: { id: string }[]; whose: { key: string; label: string }[] };
      };
      expect(reply.total).toBe(2);
      // Counted before this page is written to the log: the two opens, and nothing of the page itself.
      expect(reply.all).toBe(2);
      expect(reply.data.every((row) => row.whose === 'Noa' && row.app === 'Staff')).toBe(true);
      expect(reply.data.find((row) => row.actorId === s.ids['rita'])?.top).toBe(false);
      expect(reply.data.some((row) => row.top)).toBe(true);
      expect(reply.options.whose).toEqual([{ key: person, label: 'Noa' }]);
      expect(reply.options.who.map((one) => one.id)).toContain(s.ids['rita']);
    });

    it('shows a title only to the table\'s very reader, and logs one row for the page', async () => {
      expect(said(await s.get('rita', `/api/v1/data/${s.connectionId}/${encodeURIComponent(s.t('letters'))}/${letter}`))).toBe('ok');
      const titleFor = async (who: string) => dataOf<{ door: string; row: string; title: string | null }[]>(await s.get(who, '/api/v1/privacy/records/log')).find((row) => row.door === 'record' && row.row === letter)?.title;
      expect(await titleFor('kim')).toBe('A confidential document');
      expect(await titleFor('rita')).toBe('Medical letter');
      const pages = (await readLogRepo(s.meta).list()).filter((row) => row.door === 'read-log');
      // One per reader in the hour, however many rows each page showed.
      expect(pages).toHaveLength(2);
      expect(pages.every((row) => row.subjectKey === null)).toBe(true);
    });

    it('filters by who and whose, and writes its file with the log told', async () => {
      await s.get('rita', `/api/v1/data/${s.connectionId}/${encodeURIComponent(s.t('letters'))}/${letter}`);
      const byWhose = dataOf<{ subject: string | null }[]>(await s.get('kim', `/api/v1/privacy/records/log?whose=${person}`));
      expect(byWhose.length).toBeGreaterThan(0);
      expect(byWhose.every((row) => row.subject === person)).toBe(true);
      expect(dataOf<unknown[]>(await s.get('kim', '/api/v1/privacy/records/log?who=usr_nobody'))).toEqual([]);
      const file = await s.send('kim', 'POST', '/api/v1/privacy/records/log/export', { whose: person });
      expect(file.statusCode, file.body).toBe(200);
      expect(file.body).toContain('whose');
      expect(file.body).not.toContain('Medical letter');
      expect((await readLogRepo(s.meta).list({ door: 'read-log' })).some((row) => row.rowKey === 'export')).toBe(true);
    });

    it('sends nothing of the log when it cannot write that it was read', async () => {
      await s.get('rita', `/api/v1/data/${s.connectionId}/${encodeURIComponent(s.t('letters'))}/${letter}`);
      await sql`CREATE TRIGGER block_read_log BEFORE INSERT ON adminium_read_log BEGIN SELECT RAISE(ABORT, 'the log is full'); END`.execute(s.meta.db);
      try {
        const res = await s.get('kim', '/api/v1/privacy/records/log');
        expect(said(res)).toBe('503 READ_LOG_UNAVAILABLE');
        expect(res.body).not.toContain(s.t('letters'));
      } finally {
        await sql`DROP TRIGGER block_read_log`.execute(s.meta.db);
      }
    });

    it('says how the sweep went, and a retry repeats only what failed', async () => {
      await s.meta.db.deleteFrom('adminium_sweep_runs').execute();
      expect(dataOf<{ state: string }>(await s.get('kim', '/api/v1/privacy/records/sweep')).state).toBe('never-ran');
      await sweepRunsRepo(s.meta).record({ startedAt: 1, finishedAt: 2, state: 'did-not-run', reason: 'hold-keys' });
      expect(dataOf<{ state: string; reason: string }>(await s.get('kim', '/api/v1/privacy/records/sweep'))).toMatchObject({ state: 'did-not-run', reason: 'hold-keys' });
      expect(said(await s.send('kim', 'POST', '/api/v1/privacy/records/sweep/retry'))).toBe('403 FORBIDDEN');
      expect(dataOf<{ retried: number }>(await s.send('owner', 'POST', '/api/v1/privacy/records/sweep/retry')).retried).toBe(0);

      const name = `${s.connectionId}/staffapp/letters`;
      await sweepRunsRepo(s.meta).record({ startedAt: 3, finishedAt: 4, state: 'partial', classes: { [name]: { action: 'delete', count: 0, failed: true } } });
      const first = dataOf<{ retried: number; state: string }>(await s.send('owner', 'POST', '/api/v1/privacy/records/sweep/retry'));
      expect(first).toEqual({ retried: 1, state: 'ran' });
      expect(dataOf<{ retried: number }>(await s.send('owner', 'POST', '/api/v1/privacy/records/sweep/retry')).retried).toBe(0);
      expect((await s.rows(`SELECT COUNT(*) AS n FROM ${dialect === 'postgres' ? `"${s.t('letters').split('.')[0]!}"."${s.t('letters').split('.')[1]!}"` : s.t('letters').split('.').pop()!}`))[0]?.['n']).toBeDefined();
    });
  });
}

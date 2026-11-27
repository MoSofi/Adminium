// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE ACCOUNTANT'S REPORT, on SQLite, Postgres and MySQL: fixed columns, figures
 * from `leaveState`, one reader, 24 hours, and every download logged first.
 */
import { exportsRepo, readLogRepo, rolesRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { allowedForScreensOnly } from '../src/apps/screens-only.js';
import { amountText, LEAVE_REPORT_MS, LEAVE_REPORT_REF } from '../src/leave/report.js';
import { asking, leaveAppManifest, leaveWorld, PERSON, type LeaveWorld } from './leave-world.helpers.js';
import { LEGS, said, type Reply } from './whole-server.helpers.js';

const manifest = () => {
  const doc = leaveAppManifest();
  const roles = doc['roles'] as { key: string; permissions: string[] }[];
  roles.find((role) => role.key === 'hr')!.permissions.push('leave:@:report');
  return doc;
};

const HEADER = 'Name,Place,Date,Type of leave,Part of day,Amount,Unit';
let keys = 0;
const key = () => `leave-report-test-key-${String((keys += 1)).padStart(6, '0')}`;

describe('how an amount reads', () => {
  it('says days to the thousandth and hours to the minute, exactly', () => {
    expect(amountText(1000, 'days')).toBe('1');
    expect(amountText(10_000, 'days')).toBe('10');
    expect(amountText(500, 'days')).toBe('0.5');
    expect(amountText(375, 'days')).toBe('0.375');
    expect(amountText(450, 'minutes')).toBe('7.5');
    expect(amountText(480, 'minutes')).toBe('8');
  });
});

describe('the report on a screens-only account', () => {
  it('allows its three routes and no neighbour', () => {
    const at = { connectionId: 'c', id: 'x' };
    expect(allowedForScreensOnly('POST', '/api/v1/leave/:connectionId/accountant-report', at, new Set())).toBe(true);
    expect(allowedForScreensOnly('GET', '/api/v1/leave/:connectionId/accountant-report/:id', at, new Set())).toBe(true);
    expect(allowedForScreensOnly('GET', '/api/v1/leave/:connectionId/accountant-report/:id/download', at, new Set())).toBe(true);
    expect(allowedForScreensOnly('GET', '/api/v1/exports/:id/download', at, new Set())).toBe(false);
  });
});

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the accountant's report [${dialect}]`, () => {
    let w: LeaveWorld;
    const url = (rest = '') => `/api/v1/leave/${w.connectionId}/accountant-report${rest}`;
    const base = () => `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}`;
    const made = async (body: Record<string, unknown> = { from: '2026-11-01', to: '2026-12-31' }, who = 'hana'): Promise<string> => {
      const reply = await w.send(who, 'POST', url(), body);
      expect(reply.statusCode, reply.body).toBe(202);
      await w.jobs();
      return (reply.json() as { data: { id: string } }).data.id;
    };
    const lines = (reply: Reply): string[] => reply.body.replace(/^\uFEFF/, '').split('\r\n').filter((line) => line !== '');
    const approved = async (who: 'ann' | 'bob', first: string, last: string, over: Record<string, unknown> = {}) => {
      const reply = await w.ask(who, asking({ employee_id: PERSON[who], first_day: first, last_day: last, ...over }));
      expect(reply.statusCode, reply.body).toBe(201);
      const id = String((reply.json() as { data: { id: unknown } }).data.id);
      await w.rows(`UPDATE ${w.real('leave_requests')} SET status = 'approved' WHERE id = ${id}`);
      await w.rows(`UPDATE ${w.real('leave_days')} SET state = 'approved' WHERE request_id = '${id}'`);
      return id;
    };

    beforeAll(async () => {
      w = await leaveWorld(dialect, manifest());
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      for (const ref of ['leave_day_lots', 'leave_entries', 'notices', 'request_events', 'leave_days', 'leave_lots', 'leave_balances', 'leave_requests']) await w.rows(`DELETE FROM ${w.real(ref)}`);
      await w.meta.db.deleteFrom('adminium_read_log').execute();
    });

    it('writes the fixed columns, one line per person and day, and leaves out what is only asked for', async () => {
      await approved('ann', '2026-12-07', '2026-12-08');
      const waiting = await w.ask('bob', asking({ employee_id: PERSON.bob, first_day: '2026-12-14', last_day: '2026-12-14' }));
      expect(waiting.statusCode, waiting.body).toBe(201);
      const id = await made();
      const state = (await w.get('hana', url(`/${id}`))).json() as { data: { status: string; rowCount: number; expiresAt: number } };
      expect(state.data).toMatchObject({ status: 'ready', rowCount: 2 });
      const file = await w.get('hana', url(`/${id}/download`));
      expect(file.statusCode, file.body).toBe(200);
      expect(file.headers['cache-control']).toBe('no-store');
      expect(String(file.headers['content-disposition'])).toBe('attachment; filename="leave-report-2026-11-01-2026-12-31.csv"');
      const [header, ...rows] = lines(file);
      expect(header).toBe(HEADER);
      expect(rows).toHaveLength(2);
      expect(rows[0]).toContain('2026-12-07');
      expect(rows[0]).toMatch(/,Full day,1,days$/);
      expect(rows.join('\n')).not.toContain('2026-12-14');
    });

    it('takes what each day counts from the one read', async () => {
      await approved('ann', '2026-12-07', '2026-12-09');
      await approved('ann', '2026-12-10', '2026-12-10', { first_part: 'am', last_part: 'am' });
      const standing = (await w.get('ann', `${base()}/state`)).json() as { data: { types: { code: string; years: { year: number; taken: number; booked: number }[] }[] } };
      const year = standing.data.types.find((one) => one.code === 'annual')!.years.find((one) => one.year === 2026)!;
      const rows = lines(await w.get('hana', url(`/${await made()}/download`))).slice(1);
      const total = rows.reduce((sum, row) => sum + Math.round(Number(row.split(',')[5]) * 1000), 0);
      expect(total).toBe(year.taken + year.booked);
      expect(rows.find((row) => row.includes('2026-12-10'))).toMatch(/,Morning,0\.5,days$/);
    });

    it('gives a day displaced by sickness one line, as the sickness', async () => {
      await approved('ann', '2026-11-17', '2026-11-17');
      const sick = await w.send('ann', 'POST', `${base()}/sick`, { first_day: '2026-11-17', client_key: key() });
      expect(sick.statusCode, sick.body).toBe(201);
      const rows = lines(await w.get('hana', url(`/${await made()}/download`))).slice(1);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toContain('sick');
    });

    it('holds to the period and the places asked for', async () => {
      await approved('ann', '2026-12-07', '2026-12-07');
      await approved('ann', '2026-12-21', '2026-12-21');
      const narrow = lines(await w.get('hana', url(`/${await made({ from: '2026-12-01', to: '2026-12-10' })}/download`))).slice(1);
      expect(narrow).toHaveLength(1);
      expect(lines(await w.get('hana', url(`/${await made({ from: '2026-12-01', to: '2026-12-31', locationIds: ['999'] })}/download`))).slice(1)).toEqual([]);
      expect(lines(await w.get('hana', url(`/${await made({ from: '2026-12-01', to: '2026-12-31', locationIds: ['1'] })}/download`))).slice(1)).toHaveLength(2);
    });

    it('refuses a period that is back to front or over a year', async () => {
      expect(said(await w.send('hana', 'POST', url(), { from: '2026-12-10', to: '2026-12-01' }))).toBe('422 VALIDATION_FAILED');
      expect(said(await w.send('hana', 'POST', url(), { from: '2025-01-01', to: '2026-12-31' }))).toBe('422 VALIDATION_FAILED');
    });

    it('opens to the grant, and the file to the person who asked alone', async () => {
      await approved('ann', '2026-12-07', '2026-12-07');
      const id = await made();
      expect((await w.app.inject({ method: 'POST', url: url(), payload: { from: '2026-12-01', to: '2026-12-31' } })).statusCode).toBe(401);
      expect((await w.app.inject({ method: 'GET', url: url(`/${id}/download`) })).statusCode).toBe(401);
      expect(said(await w.send('ann', 'POST', url(), { from: '2026-12-01', to: '2026-12-31' }))).toBe('403 FORBIDDEN');
      expect(said(await w.get('ann', url(`/${id}/download`)))).toBe('403 FORBIDDEN');
      // The Super Admin may make their own, and may not open hers.
      expect(said(await w.get('owner', url(`/${id}`)))).toBe('404 NOT_FOUND');
      expect(said(await w.get('owner', url(`/${id}/download`)))).toBe('404 NOT_FOUND');
    });

    it('is neither listed nor opened nor asked for at the generic exports door', async () => {
      await approved('ann', '2026-12-07', '2026-12-07');
      const id = await made();
      const listed = (await w.get('hana', '/api/v1/exports')).json() as { data: { id: string }[] };
      expect(listed.data.map((one) => one.id)).not.toContain(id);
      const all = (await w.get('owner', '/api/v1/exports')).json() as { data: { id: string }[] };
      expect(all.data.map((one) => one.id)).not.toContain(id);
      expect(said(await w.get('hana', `/api/v1/exports/${id}`))).toBe('404 NOT_FOUND');
      expect(said(await w.get('hana', `/api/v1/exports/${id}/download`))).toBe('404 NOT_FOUND');
      const asked = await w.send('hana', 'POST', '/api/v1/exports', { connectionId: w.connectionId, source: { kind: 'leave-report', table: w.t('leave_requests') }, format: 'csv' });
      expect(asked.statusCode).toBeGreaterThanOrEqual(400);
      expect(asked.statusCode).toBeLessThan(500);
    });

    it('lasts 24 hours, whatever exports are kept for', async () => {
      await approved('ann', '2026-12-07', '2026-12-07');
      const before = Date.now();
      const id = await made();
      const row = (await exportsRepo(w.meta).findById(id))!;
      expect(row.expiresAt!).toBeGreaterThanOrEqual(before + LEAVE_REPORT_MS);
      expect(row.expiresAt!).toBeLessThanOrEqual(Date.now() + LEAVE_REPORT_MS);
      await w.meta.db.updateTable('adminium_exports').set({ expiresAt: Date.now() - 1 }).where('id', '=', id).execute();
      expect(said(await w.get('hana', url(`/${id}/download`)))).toBe('410 EXPORT_EXPIRED');
    });

    it('logs whose records are in the file, and every download, before a byte leaves', async () => {
      await approved('ann', '2026-12-07', '2026-12-07');
      const id = await made();
      const people = (await readLogRepo(w.meta).list({ tableRef: w.t('employees'), limit: 10 })).map((row) => [row.subjectKey, row.door, row.actorId]);
      expect(people).toEqual([[String(PERSON.ann), 'export', w.ids['hana']]]);
      expect((await w.get('hana', url(`/${id}/download`))).statusCode).toBe(200);
      await new Promise((resolve) => setTimeout(resolve, 2));
      expect((await w.get('hana', url(`/${id}/download`))).statusCode).toBe(200);
      expect(await readLogRepo(w.meta).list({ tableRef: LEAVE_REPORT_REF, limit: 10 })).toHaveLength(2);

      await w.meta.db.schema.alterTable('adminium_read_log').renameTo('adminium_read_log_away').execute();
      let refused: Reply;
      try {
        refused = await w.get('hana', url(`/${id}/download`));
      } finally {
        await w.meta.db.schema.alterTable('adminium_read_log_away' as never).renameTo('adminium_read_log').execute();
      }
      expect(said(refused)).toBe('503 READ_LOG_UNAVAILABLE');
      expect(refused.body).not.toContain('2026-12-07');
    });

    it('makes no file when the log cannot be written', async () => {
      await approved('ann', '2026-12-07', '2026-12-07');
      const reply = await w.send('hana', 'POST', url(), { from: '2026-12-01', to: '2026-12-31' });
      const id = (reply.json() as { data: { id: string } }).data.id;
      await w.meta.db.schema.alterTable('adminium_read_log').renameTo('adminium_read_log_away').execute();
      try {
        await w.jobs();
      } finally {
        await w.meta.db.schema.alterTable('adminium_read_log_away' as never).renameTo('adminium_read_log').execute();
      }
      expect(await exportsRepo(w.meta).findById(id)).toMatchObject({ status: 'failed', fileId: null, error: 'The report could not be made.' });
    });

    it('stops when the grant is taken away', async () => {
      await approved('ann', '2026-12-07', '2026-12-07');
      const id = await made();
      const queued = await w.send('hana', 'POST', url(), { from: '2026-12-01', to: '2026-12-31' });
      const waiting = (queued.json() as { data: { id: string } }).data.id;
      const hr = (await rolesRepo(w.meta).findBySlug('people-hr'))!;
      await rolesRepo(w.meta).removeFromUser(w.ids['hana']!, hr.id);
      try {
        await w.jobs();
        expect(await exportsRepo(w.meta).findById(waiting)).toMatchObject({ status: 'failed', fileId: null });
        expect(said(await w.get('hana', url(`/${id}/download`)))).toBe('403 FORBIDDEN');
      } finally {
        await rolesRepo(w.meta).assignToUser(w.ids['hana']!, hr.id);
      }
    });
  });
}

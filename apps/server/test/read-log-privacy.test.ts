// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The two doors that read a logged table as the privacy action or for the
 * whole server: a person's find and download write one row per logged row
 * they hold, first, and a whole-database file writes one row saying so. A log
 * that cannot be written stops each. On every engine.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { readLogRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { openTextAudience } from '../src/sms/marketing/index.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const ADDRESS = 'noa@example.test';
const PHONE = '+4915123456789';
const id = { ref: 'id', type: 'int', role: 'pk' };

const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'staffapp',
  name: 'Staff',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'Staff.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['table.readLog'] },
  requiredSchema: {
    prefixed: true,
    tables: [
      {
        ref: 'people',
        keyField: 'name',
        access: 'named',
        readLog: { subject: 'id' },
        columns: [id, { ref: 'name', type: 'text', maxLength: 80, nullable: true }, { ref: 'email', type: 'text', maxLength: 254, nullable: true, rules: { personal: true } }, { ref: 'phone', type: 'text', maxLength: 40, nullable: true, rules: { personal: true } }],
      },
    ],
  },
  people: [{ table: 'people', kind: 'people', email: 'email', name: 'name', phone: 'phone' }],
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@people:read', 'table:@people:create', 'page:@staff-people:view'] }],
  pages: [{ ref: 'staff-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`the read log and the privacy doors [${dialect}]`, () => {
    let s: WholeServer;
    let rowKey: string;
    const logged = () => readLogRepo(s.meta).list({ limit: 200 });
    const broken = async <T>(run: () => Promise<T>): Promise<T> => {
      await s.meta.db.schema.alterTable('adminium_read_log').renameTo('adminium_read_log_away').execute();
      try {
        return await run();
      } finally {
        await s.meta.db.schema.alterTable('adminium_read_log_away' as never).renameTo('adminium_read_log').execute();
      }
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), { people: { rita: ['clerk'] } });
      const made = await s.make('owner', 'people', { name: 'Noa Hughes', email: ADDRESS, phone: PHONE });
      expect(said(made), made.body).toBe('ok');
      rowKey = String((made.json() as { data: { id: unknown } }).data.id);
    }, 180_000);
    beforeEach(async () => {
      await s.meta.db.deleteFrom('adminium_read_log').execute();
    });
    afterAll(async () => {
      await s?.close();
    });

    it('logs what a find holds, before it answers', async () => {
      const res = await s.send('owner', 'POST', '/api/v1/privacy/find', { address: ADDRESS });
      expect(said(res), res.body).toBe('ok');
      expect((res.json() as { data: { found: boolean } }).data.found).toBe(true);
      expect((await logged()).map((row) => [row.door, row.tableRef, row.rowKey, row.subjectKey])).toEqual([['privacy', s.t('people'), rowKey, rowKey]]);
    });

    it('answers nothing of a find when the log cannot be written', async () => {
      const res = await broken(() => s.send('owner', 'POST', '/api/v1/privacy/find', { address: ADDRESS }));
      expect(said(res)).toBe('503 READ_LOG_UNAVAILABLE');
      expect(res.body).not.toContain('Noa');
    });

    it('logs a download when it is made, and again each time it is fetched', async () => {
      const asked = await s.send('owner', 'POST', '/api/v1/privacy/exports', { address: ADDRESS });
      expect(said(asked), asked.body).toBe('ok');
      const exportId = (asked.json() as { data: { id: string } }).data.id;
      await s.jobs();
      const made = await logged();
      expect(made.map((row) => [row.door, row.rowKey]).sort()).toEqual([['privacy', exportId], ['privacy', rowKey]].sort());

      await s.meta.db.deleteFrom('adminium_read_log').where('rowKey', '=', rowKey).execute();
      await s.meta.db.updateTable('adminium_read_log').set({ bucket: 1 }).execute();
      const fetched = await s.get('owner', `/api/v1/privacy/exports/${exportId}/download`);
      expect(fetched.statusCode).toBe(200);
      expect((await logged()).filter((row) => row.rowKey === exportId)).toHaveLength(2);

      const refused = await broken(() => s.get('owner', `/api/v1/privacy/exports/${exportId}/download`));
      expect(refused.statusCode).toBe(503);
    });

    it('logs a download asked for by phone number, as one asked for by address', async () => {
      const asked = await s.send('owner', 'POST', '/api/v1/privacy/phone/exports', { phone: PHONE });
      expect(said(asked), asked.body).toBe('ok');
      const exportId = (asked.json() as { data: { id: string } }).data.id;
      await s.jobs();
      expect((await logged()).map((row) => [row.door, row.rowKey]).sort()).toEqual([['privacy', exportId], ['privacy', rowKey]].sort());

      // And none is made by phone either when the log cannot be written.
      const again = await s.send('owner', 'POST', '/api/v1/privacy/phone/exports', { phone: PHONE });
      const secondId = (again.json() as { data: { id: string } }).data.id;
      await broken(() => s.jobs());
      const row = await s.get('owner', `/api/v1/privacy/exports/${secondId}`);
      expect((row.json() as { data: { status: string } }).data.status).toBe('failed');
    });

    it('makes no download when the log cannot be written', async () => {
      const asked = await s.send('owner', 'POST', '/api/v1/privacy/exports', { address: ADDRESS });
      const exportId = (asked.json() as { data: { id: string } }).data.id;
      await broken(() => s.jobs());
      const row = await s.get('owner', `/api/v1/privacy/exports/${exportId}`);
      expect((row.json() as { data: { status: string } }).data.status).toBe('failed');
    });

    it('is no audience for a marketing text, even to the Super Admin', async () => {
      const opened = await openTextAudience(
        { meta: s.meta, manager: s.manager, consent: { decide: () => Promise.reject(new Error('never asked')) }, country: () => Promise.resolve('DE') },
        s.ids['owner']!,
        { connectionId: s.connectionId, table: s.t('people') },
      );
      expect(opened).toMatchObject({ refuse: 'cannot-read' });
      expect(await logged()).toEqual([]);
    });

    it('says when the whole database leaves, and stops if it cannot', async () => {
      const refused = await broken(() => s.send('owner', 'POST', '/api/v1/export/zip'));
      expect(said(refused)).toBe('503 READ_LOG_UNAVAILABLE');
      const res = await s.send('owner', 'POST', '/api/v1/export/zip');
      expect(said(res), res.body).toBe('ok');
      expect((await logged()).map((row) => [row.door, row.connectionId, row.tableRef, row.rowKey])).toEqual([['zip', s.connectionId, '*', '*']]);
      // The file is made after the answer: wait for it, so closing the server meets no half-written folder.
      await expect.poll(async () => ((await s.get('owner', '/api/v1/export/zip')).json() as { export: { state: string } | null }).export?.state, { timeout: 60_000, interval: 100 }).not.toBe('preparing');
    });
  });
}

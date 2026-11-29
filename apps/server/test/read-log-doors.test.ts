// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The doors in the read log's wall, on the whole server and every engine: a
 * list, one row and a file's content open a read-logged table, and each writes
 * who opened whose record FIRST. A log that cannot be written sends no row and
 * no byte. A repeat in the bucket, and a viewer's range requests, add no row.
 *
 * Follow-ups are read-logged, by the deal they hang on.
 */
import { overridesRepo, readLogRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { ENGINES, world, type PersonName, type World } from './row-limit-world.js';

const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`the read log's doors [${dialect}]`, () => {
    let w: World;
    let cookie: string;
    const followups = (): string => encodeURIComponent(w.id('followups'));
    const get = (url: string, headers: Record<string, string> = {}, who = cookie) => w.app.inject({ method: 'GET', url: `/api/v1/${url}`, headers: { cookie: who, ...headers } });
    const logged = () => readLogRepo(w.meta).list({ limit: 500 });
    const broken = async <T>(run: () => Promise<T>): Promise<T> => {
      await w.meta.db.schema.alterTable('adminium_read_log').renameTo('adminium_read_log_away').execute();
      try {
        return await run();
      } finally {
        await w.meta.db.schema.alterTable('adminium_read_log_away' as never).renameTo('adminium_read_log').execute();
      }
    };

    beforeAll(async () => {
      w = await world(dialect);
      const overrides = overridesRepo(w.meta);
      await overrides.create({ connectionId: w.connectionId, op: 'table.access', tableName: w.id('followups'), value: { access: 'named' }, origin: 'user' });
      await overrides.create({ connectionId: w.connectionId, op: 'table.readLog', tableName: w.id('followups'), value: { subject: 'deal_id' }, origin: 'user' });
      await w.role('keeper', { followups: { actions: ['read', 'update'] } });
      await w.give('dana' as PersonName, 'keeper');
      cookie = (await w.signIn('dana')).cookie;
    }, 120_000);
    beforeEach(async () => {
      await w.meta.db.deleteFrom('adminium_read_log').execute();
    });
    afterAll(async () => {
      await w?.close();
    });

    it('logs a list, one row per row, by key and never by value', async () => {
      const res = await get(`data/${w.connectionId}/${followups()}?order=id.asc`);
      expect(res.statusCode, res.body).toBe(200);
      const ids = (JSON.parse(res.body) as { data: { id: number }[] }).data.map((row) => Number(row.id));
      expect(ids).toEqual([1, 2, 3, 4]);
      const rows = await logged();
      expect(rows.map((row) => row.rowKey).sort()).toEqual(['1', '2', '3', '4']);
      expect(rows.every((row) => row.door === 'list' && row.actorId === w.people.dana)).toBe(true);
      expect(rows.find((row) => row.rowKey === '1')?.subjectKey).toBe('1');
      expect(rows.find((row) => row.rowKey === '3')?.subjectKey).toBe('3');
      expect(JSON.stringify(rows)).not.toContain('note');
    });

    it('finds whose a row is when the page left that column out', async () => {
      const res = await get(`data/${w.connectionId}/${followups()}?select=note&order=id.asc`);
      expect(res.statusCode, res.body).toBe(200);
      expect((await logged()).find((row) => row.rowKey === '3')?.subjectKey).toBe('3');
    });

    it('adds no row for a repeat of the page', async () => {
      await get(`data/${w.connectionId}/${followups()}`);
      const first = (await logged()).length;
      await get(`data/${w.connectionId}/${followups()}`);
      expect((await logged()).length).toBe(first);
    });

    it('logs one row opened', async () => {
      const res = await get(`data/${w.connectionId}/${followups()}/2`);
      expect(res.statusCode, res.body).toBe(200);
      expect((JSON.parse(res.body) as { data: { id: number } }).data.id).toBe(2);
      expect((await logged()).map((row) => [row.door, row.rowKey, row.subjectKey])).toEqual([['record', '2', '1']]);
    });

    it('logs nothing for a row that is not there', async () => {
      expect((await get(`data/${w.connectionId}/${followups()}/99`)).statusCode).toBe(404);
      expect(await logged()).toEqual([]);
    });

    it('sends no row when the log cannot be written', async () => {
      for (const url of [`data/${w.connectionId}/${followups()}`, `data/${w.connectionId}/${followups()}/2`]) {
        const res = await broken(() => get(url));
        expect(res.statusCode, url).toBe(503);
        expect((JSON.parse(res.body) as { error: { code: string } }).error.code).toBe('READ_LOG_UNAVAILABLE');
        expect(res.body).not.toContain('"note"');
      }
    });

    describe('a file', () => {
      let fileId: string;
      let sha: string;
      beforeAll(async () => {
        const query = new URLSearchParams({ connectionId: w.connectionId, filename: 'letter.pdf', table: w.id('followups'), recordId: '3' }).toString();
        const res = await w.app.inject({ method: 'POST', url: `/api/v1/files?${query}`, headers: { cookie: w.owner.cookie, 'content-type': 'application/pdf' }, payload: PDF });
        expect(res.statusCode, res.body).toBeLessThan(300);
        const made = (JSON.parse(res.body) as { data: { id: string; sha256: string } }).data;
        fileId = made.id;
        sha = made.sha256;
      });

      it('is logged, kept by no cache, and never answered 304', async () => {
        const res = await get(`files/${fileId}/content`);
        expect(res.statusCode, res.body).toBe(200);
        expect(res.headers['cache-control']).toBe('no-store');
        expect(res.headers['etag']).toBeUndefined();
        expect((await logged()).map((row) => [row.door, row.rowKey, row.subjectKey])).toEqual([['file', '3', '3']]);
        const again = await get(`files/${fileId}/content`, { 'if-none-match': `"${sha}"` });
        expect(again.statusCode).toBe(200);
      });

      it('adds no row for a viewer\'s range requests', async () => {
        await get(`files/${fileId}/content`);
        const range = await get(`files/${fileId}/content`, { range: 'bytes=0-3' });
        expect(range.statusCode).toBe(206);
        expect((await logged()).filter((row) => row.door === 'file')).toHaveLength(1);
      });

      it('sends no byte when the log cannot be written', async () => {
        const res = await broken(() => get(`files/${fileId}/content`));
        expect(res.statusCode).toBe(503);
        expect(res.body).not.toContain('%PDF');
      });

      it('shows nothing of itself but through its content: its details answer as if it were not there', async () => {
        expect((await get(`files/${fileId}`)).statusCode).toBe(404);
        const resolved = await w.app.inject({ method: 'POST', url: '/api/v1/files/resolve', headers: { cookie }, payload: { refs: [fileId] } });
        expect(resolved.statusCode, resolved.body).toBe(200);
        expect((JSON.parse(resolved.body) as { data: Record<string, unknown> }).data[fileId]).toBeNull();
      });
    });
  });
}

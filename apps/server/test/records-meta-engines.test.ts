// SPDX-License-Identifier: MIT
/**
 * RECORD KEEPING ON EVERY META ENGINE. `wholeServer`'s usual legs change the
 * source and keep the meta store on SQLite, so this suite does the reverse:
 * a SQLite source, with the meta store on each engine, through the real routes.
 * The read log's write-first and fail-closed path at its list, one-row and file
 * doors, holds and their keys, record periods, the sweep's run record, the
 * documents sweep and the relay stamp all write meta tables.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { documentsRepo, filesRepo, holdsRepo, readLogRepo, rolesRepo, settingsRepo, sweepRunsRepo } from '@adminium/meta';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { RETENTION_GC_SCHEDULE_NAME } from '../src/compose.js';
import { bindWriteValue } from '../src/crud/write-values.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import type { EmailSendReport } from '../src/email/send.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { weekIsOver } from './record-classes.helpers.js';
import { said, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const SENT = Date.parse('2026-03-04T05:06:07.000Z');
const DAY = 86_400_000;
const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');

const manifest = (): Record<string, unknown> => ({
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
      { ref: 'people', keyField: 'name', columns: [id, { ref: 'name', type: 'text', maxLength: 80, nullable: true }, { ref: 'email', type: 'text', maxLength: 254, nullable: true }] },
      {
        ref: 'letters',
        keyField: 'title',
        access: 'named',
        readLog: { subject: 'person_id' },
        columns: [id, { ref: 'person_id', type: 'fk', references: 'people', nullable: false }, { ref: 'title', type: 'text', maxLength: 80, nullable: true }, { ref: 'on_day', type: 'date', nullable: true }],
      },
      {
        ref: 'messages',
        columns: [
          id,
          { ref: 'kind', type: 'enum', enum: ['notice'] },
          { ref: 'status', type: 'enum', enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' },
          { ref: 'to_address', type: 'text', maxLength: 254 },
          { ref: 'error', type: 'text', maxLength: 500, nullable: true },
          { ref: 'person_id', type: 'fk', references: 'people', nullable: true },
          { ref: 'sent_at', type: 'timestamptz', nullable: true },
          { ref: 'accepted_at', type: 'timestamptz', nullable: true },
        ],
      },
    ],
  },
  outbox: {
    table: 'messages',
    columns: { kind: 'kind', status: 'status', to: 'to_address', error: 'error', sentAt: 'sent_at', relayAcceptedAt: 'accepted_at' },
    recipient: { via: 'person_id', table: 'people', email: 'email' },
    kinds: { notice: 'staffapp-notice' },
    classes: { notice: 'service' },
  },
  emailTemplates: [{ key: 'staffapp-notice', name: 'Notice', locales: { 'en-US': { subject: 'A notice', blocks: [{ block: 'email.text', data: { text: 'Hello.' } }] } } }],
  recordClasses: [{ key: 'letters', label: { 'en-US': 'Letters' }, tables: ['letters'], person: { letters: 'person_id' }, keep: { n: 2, unit: 'years', from: ['on_day'] }, then: 'delete' }],
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@people:read', 'table:@letters:read', 'table:@letters:create', 'page:@staff-people:view'] }],
  pages: [{ ref: 'staff-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

const dataOf = <T>(res: Reply): T => (res.json() as { data: T }).data;

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`Record keeping, meta store on ${engine.name}`, () => {
    let handle: MetaHandle;
    let s: WholeServer;
    let heldPerson: string;
    let heldLetter: number;
    let freeLetter: number;
    const bare = (ref: string): string => s.t(ref).split('.').pop()!;
    const made = async (who: string, ref: string, values: Record<string, unknown>): Promise<number> => {
      const res = await s.make(who, ref, values);
      expect(said(res), res.body).toBe('ok');
      return Number(dataOf<{ id: unknown }>(res).id);
    };
    const letters = async (): Promise<number[]> => (await s.rows(`SELECT id FROM ${bare('letters')} ORDER BY id`)).map((row) => Number(row['id']));
    const sweepName = (): string => `${s.connectionId}/staffapp/letters`;
    const broken = async <T>(run: () => Promise<T>): Promise<T> => {
      await s.meta.db.schema.alterTable('adminium_read_log').renameTo('adminium_read_log_away').execute();
      try {
        return await run();
      } finally {
        await s.meta.db.schema.alterTable('adminium_read_log_away' as never).renameTo('adminium_read_log').execute();
      }
    };
    /** A file uploaded by the owner, on a row of `table` when given one. */
    const uploaded = async (on?: { table: string; record: number }): Promise<string> => {
      const query = new URLSearchParams({ connectionId: s.connectionId, filename: 'letter.pdf', ...(on === undefined ? {} : { table: s.t(on.table), recordId: String(on.record) }) }).toString();
      const res = await s.app.inject({ method: 'POST', url: `/api/v1/files?${query}`, headers: { cookie: s.cookie['owner']!, 'content-type': 'application/pdf' }, payload: PDF });
      expect(res.statusCode, res.body).toBeLessThan(300);
      return dataOf<{ id: string }>(res).id;
    };

    beforeAll(async () => {
      handle = await engine.make();
      s = await wholeServer('sqlite', manifest(), { meta: handle.meta, people: { kim: [], rita: ['clerk'] } });
      const keeper = await rolesRepo(s.meta).findBySlug('record-keeper');
      await rolesRepo(s.meta).assignToUser(s.ids['kim']!, keeper!.id);
      heldPerson = String(await made('owner', 'people', { name: 'Noa' }));
      const free = await made('owner', 'people', { name: 'Omar' });
      heldLetter = await made('rita', 'letters', { person_id: Number(heldPerson), title: 'Medical letter', on_day: '2020-01-01' });
      freeLetter = await made('rita', 'letters', { person_id: free, title: 'Old letter', on_day: '2020-01-01' });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
    });

    it('writes the read log first, and sends no row when it cannot', async () => {
      await s.meta.db.deleteFrom('adminium_read_log').execute();
      const url = `/api/v1/data/${s.connectionId}/${encodeURIComponent(s.t('letters'))}`;
      await s.meta.db.schema.alterTable('adminium_read_log').renameTo('adminium_read_log_away').execute();
      let refused: Reply;
      try {
        refused = await s.get('rita', url);
      } finally {
        await s.meta.db.schema.alterTable('adminium_read_log_away' as never).renameTo('adminium_read_log').execute();
      }
      expect(said(refused)).toBe('503 READ_LOG_UNAVAILABLE');
      expect(refused.body).not.toContain('Medical letter');
      const opened = await s.get('rita', url);
      expect(said(opened), opened.body).toBe('ok');
      expect(opened.body).toContain('Medical letter');
      const logged = await readLogRepo(s.meta).list({ limit: 50 });
      expect(logged.map((row) => row.rowKey).sort()).toEqual([String(heldLetter), String(freeLetter)].sort());
      expect(logged.every((row) => row.actorId === s.ids['rita'] && row.door === 'list')).toBe(true);
    });

    it('keeps a changed period, and clears it', async () => {
      const url = '/api/v1/privacy/records/classes/staffapp/letters';
      const read = async () => dataOf<{ apps: { classes: { keep: { n: number }; changed: { reason: string } | null }[] }[] }>(await s.get('kim', '/api/v1/privacy/records/classes')).apps[0]!.classes[0]!;
      expect(said(await s.send('owner', 'PUT', url, { keep: { n: 5, unit: 'years' }, reason: 'A contract' }))).toBe('ok');
      expect(await read()).toMatchObject({ keep: { n: 5 }, changed: { reason: 'A contract' } });
      expect(said(await s.send('owner', 'PUT', url, { keep: null, reason: 'Back' }))).toBe('ok');
      expect(await read()).toMatchObject({ keep: { n: 2 }, changed: null });
    });

    it('holds a person through the sweep, records the run, and lets go when lifted', async () => {
      const placed = await s.send('kim', 'POST', '/api/v1/privacy/records/holds', { person: { connectionId: s.connectionId, table: s.t('people'), key: heldPerson }, reason: 'A claim' });
      expect(said(placed), placed.body).toBe('ok');
      const holdId = dataOf<{ id: string }>(placed).id;
      expect(dataOf<{ id: string; active: boolean }[]>(await s.get('kim', '/api/v1/privacy/records/holds')).find((one) => one.id === holdId)?.active).toBe(true);

      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      await weekIsOver(s.meta);
      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      // The key refresh found the held person's letter: it stays, and the other one goes.
      expect((await holdsRepo(s.meta).heldKeys()).rows.size).toBeGreaterThan(0);
      expect(await letters()).toEqual([heldLetter]);
      expect((await sweepRunsRepo(s.meta).latest())?.classes[sweepName()]).toEqual({ action: 'delete', count: 1, failed: false });
      const shown = dataOf<{ state: string; classes: Record<string, { count: number }> }>(await s.get('kim', '/api/v1/privacy/records/sweep'));
      expect(shown.state).toBe('ran');
      expect(shown.classes[sweepName()]?.count).toBe(1);

      expect(said(await s.send('kim', 'POST', `/api/v1/privacy/records/holds/${holdId}/lift`))).toBe('ok');
      expect(said(await s.send('kim', 'POST', `/api/v1/privacy/records/holds/${holdId}/lift`))).toBe('409 CONFLICT');
      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      await weekIsOver(s.meta);
      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      expect(await letters()).toEqual([]);
    });

    it('logs one row opened first, and sends no row when it cannot', async () => {
      const letter = await made('rita', 'letters', { person_id: Number(heldPerson), title: 'Clinic letter', on_day: '2026-06-01' });
      await s.meta.db.deleteFrom('adminium_read_log').execute();
      const url = `/api/v1/data/${s.connectionId}/${encodeURIComponent(s.t('letters'))}/${String(letter)}`;
      const refused = await broken(() => s.get('rita', url));
      expect(said(refused)).toBe('503 READ_LOG_UNAVAILABLE');
      expect(refused.body).not.toContain('Clinic letter');
      expect(await readLogRepo(s.meta).list({ limit: 50 })).toEqual([]);
      const opened = await s.get('rita', url);
      expect(said(opened), opened.body).toBe('ok');
      expect(opened.body).toContain('Clinic letter');
      const logged = await readLogRepo(s.meta).list({ limit: 50 });
      expect(logged.map((row) => [row.door, row.rowKey, row.subjectKey, row.actorId])).toEqual([['record', String(letter), heldPerson, s.ids['rita']]]);
    });

    it('logs a file of a logged row first, and sends no byte when it cannot', async () => {
      const letter = await made('rita', 'letters', { person_id: Number(heldPerson), title: 'Scan', on_day: '2026-06-02' });
      const fileId = await uploaded({ table: 'letters', record: letter });
      await s.meta.db.deleteFrom('adminium_read_log').execute();
      const url = `/api/v1/files/${fileId}/content`;
      const refused = await broken(() => s.get('rita', url));
      expect(refused.statusCode).toBe(503);
      expect(refused.body).not.toContain('%PDF');
      expect(await readLogRepo(s.meta).list({ limit: 50 })).toEqual([]);
      const opened = await s.get('rita', url);
      expect(opened.statusCode, opened.body).toBe(200);
      expect(opened.headers['cache-control']).toBe('no-store');
      expect(opened.body).toContain('%PDF');
      const logged = await readLogRepo(s.meta).list({ limit: 50 });
      expect(logged.map((row) => [row.door, row.rowKey, row.subjectKey, row.actorId])).toEqual([['file', String(letter), heldPerson, s.ids['rita']]]);
    });

    it('takes an old document’s file on the sweep and keeps its number, past a held person’s until the hold is lifted', async () => {
      const held = await made('owner', 'people', { name: 'Lea' });
      const free = await made('owner', 'people', { name: 'Max' });
      const documents = documentsRepo(s.meta);
      const issue = async (person: number) => {
        const at = Date.now() - 40 * DAY;
        const doc = await documents.create({ profileId: null, addOnKey: 'invoices', kind: 'invoice', connectionId: s.connectionId, entity: { connectionId: s.connectionId, table: s.t('people'), pk: { id: person }, label: 'Person' }, subject: {}, locale: 'en-US', format: 'pdf' }, at);
        await documents.markRendered(doc.id, { number: `DOC-${doc.id}`, fileId: await uploaded(), htmlFileId: await uploaded(), format: 'pdf' }, at);
        return (await documents.findById(doc.id))!;
      };
      const heldDoc = await issue(held);
      const freeDoc = await issue(free);
      const placed = await s.send('kim', 'POST', '/api/v1/privacy/records/holds', { person: { connectionId: s.connectionId, table: s.t('people'), key: String(held) }, reason: 'A claim' });
      expect(said(placed), placed.body).toBe('ok');
      await settingsRepo(s.meta).set('retention.documentsDays', 30, { updatedBy: null });
      try {
        await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
        const swept = await documents.findById(freeDoc.id);
        expect([swept?.fileId, swept?.htmlFileId, swept?.number]).toEqual([null, null, freeDoc.number]);
        expect(await filesRepo(s.meta).findById(freeDoc.fileId!)).toBeNull();
        expect((await documents.findById(heldDoc.id))?.fileId).toBe(heldDoc.fileId);

        expect(said(await s.send('kim', 'POST', `/api/v1/privacy/records/holds/${dataOf<{ id: string }>(placed).id}/lift`))).toBe('ok');
        await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
        const after = await documents.findById(heldDoc.id);
        expect([after?.fileId, after?.number]).toEqual([null, heldDoc.number]);
      } finally {
        await settingsRepo(s.meta).set('retention.documentsDays', null, { updatedBy: null });
      }
    });

    it('stamps the relay on the row, reading the outbox from this store, and a bounce takes it back', async () => {
      const res = await s.make('owner', 'messages', { kind: 'notice', to_address: 'ava@hill.dev' });
      expect(said(res), res.body).toBe('ok');
      const key = Number(dataOf<{ id: unknown }>(res).id);
      const handle = await s.manager.data(s.connectionId);
      const column = (await loadSnapshotView(s.meta, s.connectionId)).table(s.t('messages')).columns.get('sent_at')!;
      await (handle.db as unknown as Kysely<Record<string, Record<string, unknown>>>)
        .updateTable(s.t('messages'))
        .set({ status: 'sent', sent_at: bindWriteValue(column, new Date(SENT).toISOString(), handle.dialect) })
        .where('id', '=', key)
        .execute();
      const report: EmailSendReport = { app: 'staffapp', connectionId: s.connectionId, table: s.t('messages'), pk: { id: key }, sentAt: SENT };
      const row = async () => (await s.rows(`SELECT status, accepted_at FROM ${bare('messages')} WHERE id = ${String(key)}`))[0]!;
      await s.app.outboxSender.markRelayAccepted(report, SENT + 1_000);
      expect((await row())['accepted_at']).not.toBeNull();
      await s.app.outboxSender.markUndelivered(report, new Error('550 5.1.1 mailbox unavailable'));
      expect(await row()).toMatchObject({ status: 'failed', accepted_at: null });
    });
  });
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHOSE WORDS A DESK KEEPS, on SQLite, Postgres and MySQL: a mail let in on
 * somebody else's ticket (as a message or a note) and a chat added to it are
 * the sender's. Their export holds them, and the ticket owner's never does;
 * their erase takes them, with the files on them, and leaves the ticket
 * owner's own words. A file goes or is read only when it is bound to the
 * desk's own row. The audited images of the tickets the desk finds lose their
 * words too, and the second erase run asks again whether the asker may.
 */
import { auditRepo, filesRepo, jobsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { strFromU8, unzipSync } from 'fflate';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deskManifest, STAFF_ROLE } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import { DESK_EXPORT_ROWS_MAX } from '../src/desk/export.js';
import { customersWithPhone, DESK_PEOPLE } from './desk-customers.helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const MIN = 60_000;
const MARKER = "[Removed at the customer's request]";
const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
const READS = ['table:@customers:read', 'table:@customers:read_pii', 'table:@customer_emails:read', 'table:@ticket_notes:read'];
const DESK_ADMIN = { ...STAFF_ROLE, key: 'desk-admin', name: 'Desk admin', screensOnly: true, permissions: ['app:@:staff', ...STAFF_ROLE.permissions, ...READS, 'privacy:@:people'] };

/** The desk's tables, its messages and notes keeping the sender of a mail let in. */
const withSenders = () =>
  customersWithPhone().map((table) =>
    table['ref'] === 'ticket_messages' || table['ref'] === 'ticket_notes'
      ? { ...table, columns: [...(table['columns'] as unknown[]), { ref: 'address', type: 'text', nullable: true }, { ref: 'address_key', type: 'text', nullable: true }] }
      : table,
  );

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`whose words a desk keeps, exported and erased [${dialect}]`, () => {
    let s: WholeServer;
    let db: Kysely<SourceDatabase>;
    const ids: Record<string, number> = {};
    const files: Record<string, string> = {};
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const one = async (ref: string, id: number): Promise<Record<string, unknown> | undefined> => (await db.selectFrom(real(ref) as never).selectAll().where('id' as never, '=', id as never).execute())[0] as Record<string, unknown> | undefined;
    const insert = async (ref: string, values: Record<string, unknown>): Promise<number> => {
      if (dialect === 'mysql') return Number((await db.insertInto(real(ref) as never).values(values as never).executeTakeFirstOrThrow()).insertId);
      return Number(((await db.insertInto(real(ref) as never).values(values as never).returning('id' as never).executeTakeFirstOrThrow()) as { id: unknown }).id);
    };
    const time = (ms: number): string => (dialect === 'mysql' ? new Date(ms).toISOString().slice(0, 19).replace('T', ' ') : new Date(ms).toISOString());
    const ago = (minutes: number): string => time(Date.now() - minutes * MIN);
    const data = <T = Record<string, unknown>>(reply: { body: string }): T => (JSON.parse(reply.body) as { data: T }).data;
    /** A file uploaded by the owner, its bytes stored. */
    const upload = async (filename: string): Promise<string> => {
      const reply = await s.app.inject({ method: 'POST', url: `/api/v1/files?${new URLSearchParams({ filename, connectionId: s.connectionId, table: s.t('ticket_files') }).toString()}`, headers: { cookie: s.cookie['owner']!, 'content-type': 'application/octet-stream' }, payload: PDF });
      expect(reply.statusCode, reply.body).toBe(201);
      return (JSON.parse(reply.body) as { data: { id: string } }).data.id;
    };
    /** A desk file row, its stored file bound to it as the desk binds one. */
    const bound = async (ref: 'ticket_files' | 'ticket_note_files', values: Record<string, unknown>, file: string): Promise<number> => {
      const id = await insert(ref, { ...values, file_id: file });
      await filesRepo(s.meta).attach(file, { connectionId: s.connectionId, table: s.t(ref), pk: { id }, label: String(id) });
      return id;
    };
    /** The download of an address's data, as the desk admin asks for it. */
    async function download(address: string): Promise<Record<string, Uint8Array>> {
      const asked = await s.send('nia', 'POST', '/api/v1/privacy/exports', { address });
      expect(asked.statusCode, asked.body).toBe(202);
      await s.jobs({ except: ['privacy.erase.again'] });
      const got = await s.app.inject({ method: 'GET', url: `/api/v1/privacy/exports/${data<{ id: string }>(asked).id}/download`, headers: { cookie: s.cookie['nia']! } });
      expect(got.statusCode, got.body).toBe(200);
      return unzipSync(new Uint8Array(got.rawPayload));
    }
    const rowsOf = (zip: Record<string, Uint8Array>, name: string): Record<string, unknown>[] => (zip[`${name}.json`] === undefined ? [] : (JSON.parse(strFromU8(zip[`${name}.json`]!)) as Record<string, unknown>[]));

    beforeAll(async () => {
      s = await wholeServer(dialect, deskManifest({ tables: withSenders(), roles: [DESK_ADMIN], extra: { people: DESK_PEOPLE } }), { people: { nia: ['desk-admin'] } });
      db = (await s.manager.data(s.connectionId)).db as Kysely<SourceDatabase>;
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('is set up: two customers, each with words on the other’s ticket', async () => {
      const team = await insert('teams', { name: 'Kettles' });
      await insert('team_members', { team_id: String(team), agent_id: String(await insert('agents', { user_id: s.ids['nia'], name: 'Nia', active: 1 })) });
      const bram = await insert('customers', { name: 'Bram de Vries', email: 'bram@example.net', created_at: ago(90) });
      const pia = await insert('customers', { name: 'Pia Holm', email: 'pia@north.example', created_at: ago(90) });
      await insert('customer_emails', { customer_id: String(bram), address: 'bram@example.net', state: 'confirmed' });
      await insert('customer_emails', { customer_id: String(bram), address: 'bram.work@example.org', state: 'confirmed' });
      await insert('customer_emails', { customer_id: String(pia), address: 'pia@north.example', state: 'confirmed' });
      const ticket = (values: Record<string, unknown>) => insert('tickets', { team_id: String(team), created_at: ago(60), state: 'open', ...values });
      ids.bramT = await ticket({ code: 'T-2001', subject: 'Bram’s kettle', name: 'Bram de Vries', email: 'bram@example.net', customer_id: bram, source: 'email' });
      ids.piaT = await ticket({ code: 'T-2002', subject: 'Pia’s kettle', name: 'Pia Holm', email: 'pia@north.example', customer_id: pia, source: 'email' });
      // A request from Bram's second address alone: the desk finds it, the search by his main address does not.
      ids.workT = await ticket({ code: 'T-2003', subject: 'Order 77 for Bram', body: 'Where is order 77?', name: 'Bram', email: 'bram.work@example.org', source: 'web' });
      ids.bramOwn = await insert('ticket_messages', { ticket_id: String(ids.bramT), side: 'customer', body: 'Bram here, my kettle leaks.', source: 'email', address: 'bram@example.net', created_at: ago(59) });
      // Pia's mail let in on Bram's ticket, and Pia's chat added to it.
      ids.piaOnBram = await insert('ticket_messages', { ticket_id: String(ids.bramT), side: 'customer', body: 'Pia here, mine leaks too.', source: 'email', address: 'pia@north.example', created_at: ago(58) });
      files.piaFile = await upload('pia-photo.pdf');
      ids.piaFileRow = await bound('ticket_files', { ticket_id: String(ids.bramT), message_id: String(ids.piaOnBram), name: 'pia-photo.pdf' }, files.piaFile);
      ids.piaChat = await insert('ticket_chat_lines', { ticket_id: String(ids.bramT), chat_message_id: 'live-chat:9:1', side: 'visitor', body: 'Pia chats here', address: 'pia@north.example', at: ago(57) });
      // Bram's mail let in on Pia's ticket as a message, with a file bound to it and one whose stored file is somebody else's.
      ids.bramOnPia = await insert('ticket_messages', { ticket_id: String(ids.piaT), side: 'customer', body: 'Bram writes on Pia’s ticket.', source: 'email', address: 'bram@example.net', created_at: ago(56) });
      files.bramFile = await upload('bram-receipt.pdf');
      ids.bramFileRow = await bound('ticket_files', { ticket_id: String(ids.piaT), message_id: String(ids.bramOnPia), name: 'bram-receipt.pdf' }, files.bramFile);
      files.stranger = await upload('stranger.pdf');
      await filesRepo(s.meta).attach(files.stranger, { connectionId: s.connectionId, table: s.t('customers'), pk: { id: pia }, label: String(pia) });
      ids.strangerRow = await insert('ticket_files', { ticket_id: String(ids.piaT), message_id: String(ids.bramOnPia), name: 'not-the-desks.pdf', file_id: files.stranger });
      // …and as a note, with a file of its own; a chat of his added to Pia's ticket.
      ids.bramNote = await insert('ticket_notes', { ticket_id: String(ids.piaT), body: 'Mail from bram@example.net: please add me.', address: 'bram@example.net', created_at: ago(55) });
      files.noteFile = await upload('bram-note.pdf');
      ids.noteFileRow = await bound('ticket_note_files', { ticket_id: String(ids.piaT), note_id: String(ids.bramNote), name: 'bram-note.pdf' }, files.noteFile);
      ids.bramChat = await insert('ticket_chat_lines', { ticket_id: String(ids.piaT), chat_message_id: 'live-chat:8:1', side: 'visitor', body: 'Bram chats here', address: 'bram@example.net', at: ago(54) });
      // A held mail let in as a note before notes kept their sender: it names him only in its words.
      ids.quoting = await insert('ticket_notes', { ticket_id: String(ids.piaT), body: 'Released held mail from Bram.Work@example.org about order 77.', created_at: ago(53) });
      // Where the files came from keeps their names: a received mail's part, a guest's upload.
      await s.meta.db.insertInto('adminium_mail_files').values({ id: `mf_${dialect}`, eventId: 'ine_1', part: 1, fileId: files.bramFile, name: 'bram-receipt.pdf', size: PDF.length, typeKey: 'pdf', state: 'attached', refused: null, scan: 'clean', scanName: null, preview: s.meta.dialect === 'postgres' ? false : 0, related: s.meta.dialect === 'postgres' ? false : 0, ownerConnectionId: null, ownerTable: null, ownerKey: null, ownerColumn: null, heldAt: null, attachedAt: null, expiresAt: null, createdAt: Date.now() } as never).execute();
      await s.meta.db.insertInto('adminium_public_uploads').values({ id: `pu_${dialect}`, bindingKind: 'desk', bindingKey: 'k', addressKey: 'a', name: 'bram-note.pdf', size: PDF.length, kind: 'upload', fileId: files.noteFile, createdAt: Date.now(), expiresAt: null, attachedAt: null, ownerConnectionId: null, ownerTable: null, ownerKey: null, removedAt: null } as never).execute();
      // The audited image of the second address's ticket, as a change of it writes one.
      await auditRepo(s.meta).append({ actorKind: 'user', actorId: s.ids['owner']!, actorLabel: 'Owner', category: 'data', action: 'record.update', connectionId: s.connectionId, entity: { connectionId: s.connectionId, table: s.t('tickets'), pk: { id: ids.workT }, label: String(ids.workT) }, changes: { after: { subject: 'Order 77 for Bram', body: 'Where is order 77?', name: 'Bram', state: 'open' } } });
    });

    it('exports a sender’s words wherever they were let in, and never another sender’s on their ticket', async () => {
      const bram = await download('bram@example.net');
      expect(rowsOf(bram, 'desk-messages').map((row) => row['body'])).toEqual(expect.arrayContaining(['Bram here, my kettle leaks.', 'Bram writes on Pia’s ticket.']));
      expect(JSON.stringify(rowsOf(bram, 'desk-messages'))).not.toContain('Pia here');
      expect(rowsOf(bram, 'desk-notes').map((row) => row['body'])).toContain('Mail from bram@example.net: please add me.');
      expect(rowsOf(bram, 'desk-chat-lines').map((row) => row['body'])).toEqual(['Bram chats here']);
      // The code of Pia's ticket is not his to read.
      expect(JSON.stringify(rowsOf(bram, 'desk-messages'))).not.toContain('T-2002');
      // His file's bytes are in it; a file row naming a stored file bound elsewhere is named, never read.
      const filesOf = rowsOf(bram, 'desk-files');
      const receipt = filesOf.find((row) => row['name'] === 'bram-receipt.pdf')!;
      expect(receipt['file']).not.toBeNull();
      expect(Buffer.from(bram[String(receipt['file'])]!).equals(PDF)).toBe(true);
      expect(filesOf.find((row) => row['name'] === 'not-the-desks.pdf')!['file']).toBeNull();
      expect(filesOf.map((row) => row['name'])).not.toContain('pia-photo.pdf');
      const noteFile = rowsOf(bram, 'desk-note-files').find((row) => row['name'] === 'bram-note.pdf')!;
      expect(Buffer.from(bram[String(noteFile['file'])]!).equals(PDF)).toBe(true);

      const pia = await download('pia@north.example');
      expect(rowsOf(pia, 'desk-messages').map((row) => row['body'])).toEqual(['Pia here, mine leaks too.']);
      expect(rowsOf(pia, 'desk-chat-lines').map((row) => row['body'])).toEqual(['Pia chats here']);
      expect(JSON.stringify(pia)).not.toContain('Bram writes');
      expect(rowsOf(pia, 'desk-notes').map((row) => row['body'])).not.toContain('Mail from bram@example.net: please add me.');
      expect(rowsOf(pia, 'desk-files').map((row) => row['name'])).toEqual(['pia-photo.pdf']);
    });

    it('erases a sender’s words where they were let in, with the files bound to them, and leaves the other sender’s', async () => {
      const reply = await s.send('nia', 'POST', '/api/v1/privacy/erase', { address: 'bram@example.net', confirm: 'bram@example.net' });
      expect(reply.statusCode, reply.body).toBe(200);
      expect(data<{ counts: Record<string, number> }>(reply).counts).toMatchObject({ 'desk-note-files': 1 });
      // His mail on Pia's ticket: the marker, and the sender's address gone with it.
      expect(await one('ticket_messages', ids.bramOnPia!)).toMatchObject({ body: MARKER, address: null });
      expect(await one('ticket_messages', ids.bramOwn!)).toMatchObject({ body: MARKER });
      // Pia's mail on his ticket stays hers: her words and her address.
      const hers = await one('ticket_messages', ids.piaOnBram!);
      expect(hers?.['body']).toContain('Pia here');
      expect(hers?.['address']).toBe('pia@north.example');
      expect(await one('ticket_files', ids.piaFileRow!)).toBeDefined();
      expect(await filesRepo(s.meta).findById(files.piaFile!)).not.toBeNull();
      expect(await one('ticket_chat_lines', ids.piaChat!)).toMatchObject({ body: 'Pia chats here', address: 'pia@north.example' });
      // His chat on her ticket, his note there and its file.
      expect(await one('ticket_chat_lines', ids.bramChat!)).toMatchObject({ body: MARKER, address: null });
      const note = await one('ticket_notes', ids.bramNote!);
      expect(note?.['body']).not.toContain('bram@example.net');
      expect(note?.['address']).toBeNull();
      expect(await one('ticket_note_files', ids.noteFileRow!)).toBeUndefined();
      expect(await filesRepo(s.meta).findById(files.noteFile!)).toBeNull();
      // A note that names his second address in its words loses it.
      expect(String((await one('ticket_notes', ids.quoting!))?.['body']).toLowerCase()).not.toContain('bram.work@example.org');
      // His file bound to the desk's row goes; the stored file a row only named, bound to another record, stays.
      expect(await one('ticket_files', ids.bramFileRow!)).toBeUndefined();
      expect(await filesRepo(s.meta).findById(files.bramFile!)).toBeNull();
      expect(await filesRepo(s.meta).findById(files.stranger!)).not.toBeNull();
      // Where the purged files came from keeps no name of them.
      expect(await s.meta.db.selectFrom('adminium_mail_files').select(['name', 'fileId', 'state']).where('id', '=', `mf_${dialect}`).executeTakeFirst()).toEqual({ name: '', fileId: null, state: 'removed' });
      expect(await s.meta.db.selectFrom('adminium_public_uploads').select(['name', 'fileId']).where('id', '=', `pu_${dialect}`).executeTakeFirst()).toEqual({ name: null, fileId: null });
      // The audited image of the ticket only the desk found loses its words.
      const image = JSON.stringify((await s.meta.db.selectFrom('adminium_audit_log').select(['changes']).where('action', '=', 'record.update').executeTakeFirstOrThrow()).changes);
      expect(image).toContain('open');
      expect(image).not.toContain('Bram');
      expect(image).not.toContain('order 77');
    });

    it('gives at most a page of rows of a table in one download, and says what it left out', async () => {
      const dora = await insert('customers', { name: 'Dora Fisk', email: 'dora@east.example', created_at: ago(30) });
      const ticket = await insert('tickets', { code: 'T-2020', subject: 'Many words', name: 'Dora Fisk', email: 'dora@east.example', customer_id: dora, source: 'email', state: 'open', created_at: ago(29) });
      const values = Array.from({ length: DESK_EXPORT_ROWS_MAX + 1 }, (_, n) => ({ ticket_id: String(ticket), side: 'customer', body: `Line ${String(n)}`, source: 'email', created_at: ago(28) }));
      for (let at = 0; at < values.length; at += 500) await db.insertInto(real('ticket_messages') as never).values(values.slice(at, at + 500) as never).execute();
      const zip = await download('dora@east.example');
      expect(rowsOf(zip, 'desk-messages')).toHaveLength(DESK_EXPORT_ROWS_MAX);
      expect(rowsOf(zip, 'desk-left-out')).toEqual([{ table: 'messages', most: DESK_EXPORT_ROWS_MAX }]);
    }, 240_000);

    it('runs the second erase only while the asker may still, and never for a staff address', async () => {
      const again = async (): Promise<string[]> => {
        await s.jobs({ all: true });
        return (await auditRepo(s.meta).list({ action: 'privacy.erase.again' })).map((entry) => String((entry.changes as { after?: { refused?: string } } | null)?.after?.refused ?? 'ran'));
      };
      expect(await again()).toEqual(['ran']);
      // A staff account holds Pia's address by the time her second run comes.
      expect(said(await s.send('nia', 'POST', '/api/v1/privacy/erase', { address: 'pia@north.example', confirm: 'pia@north.example' }))).toBe('ok');
      await usersRepo(s.meta).create({ email: 'pia@north.example', name: 'Pia', passwordHash: 'x' });
      const late = await insert('tickets', { code: 'T-2009', subject: 'Pia again', name: 'Pia Holm', email: 'pia@north.example', source: 'email', state: 'new', created_at: time(Date.now()) });
      expect((await again()).sort()).toEqual(['ran', 'staff-address']);
      expect((await one('tickets', late))?.['subject']).toBe('Pia again');
      // The asker no longer holds the privacy action by the time Cato's comes.
      const cato = await insert('customers', { name: 'Cato Lind', email: 'cato@west.example', created_at: ago(10) });
      await insert('tickets', { code: 'T-2011', subject: 'Cato asks', name: 'Cato Lind', email: 'cato@west.example', customer_id: cato, source: 'email', state: 'open', created_at: ago(9) });
      expect(said(await s.send('nia', 'POST', '/api/v1/privacy/erase', { address: 'cato@west.example', confirm: 'cato@west.example' }))).toBe('ok');
      await rolesRepo(s.meta).removeFromUser(s.ids['nia']!, (await rolesRepo(s.meta).findBySlug('helpdesk-desk-admin'))!.id);
      const lateCato = await insert('tickets', { code: 'T-2012', subject: 'Cato again', name: 'Cato Lind', email: 'cato@west.example', source: 'email', state: 'new', created_at: time(Date.now()) });
      expect((await again()).sort()).toEqual(['no-right', 'ran', 'staff-address']);
      expect((await one('tickets', lateCato))?.['subject']).toBe('Cato again');
      expect((await jobsRepo(s.meta).ofKindSince('privacy.erase.again', 0)).map((job) => job.status)).toEqual(['succeeded', 'succeeded', 'succeeded']);
    });
  });
}

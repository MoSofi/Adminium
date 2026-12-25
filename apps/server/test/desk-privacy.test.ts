// SPDX-License-Identifier: MIT
/**
 * A DESK'S CUSTOMER, FOUND, EXPORTED AND ERASED FROM ITS OWN SCREENS, on
 * SQLite, Postgres and MySQL. A screens-only desk admin whose role carries
 * `privacy:@:people` is told so by the desk's `me` and reaches the privacy
 * routes the screens ask; an agent is told no and never reaches them.
 */
import { auditRepo, jobsRepo, overridesRepo, readLogRepo } from '@adminium/meta';
import { strFromU8, unzipSync } from 'fflate';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deskManifest, STAFF_ROLE } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import { readInstant } from '../src/crud/moments.js';
import { monthAfter } from '../src/desk/export.js';
import { customersWithPhone, DESK_PEOPLE } from './desk-customers.helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const MIN = 60_000;
const READS = ['table:@customers:read', 'table:@customers:read_pii', 'table:@customer_emails:read', 'table:@ticket_notes:read'];
const AGENT = { ...STAFF_ROLE, screensOnly: true, permissions: ['app:@:staff', ...STAFF_ROLE.permissions, ...READS] };
const DESK_ADMIN = { ...STAFF_ROLE, key: 'desk-admin', name: 'Desk admin', screensOnly: true, permissions: ['app:@:staff', ...STAFF_ROLE.permissions, ...READS, 'privacy:@:people'] };
/** A ticket's words are personal data, and its subject is never empty, as the app says it. */
const ticketsWithOwnWords = () =>
  customersWithPhone().map((table) =>
    table['ref'] !== 'tickets' ? table : { ...table, columns: (table['columns'] as { ref: string }[]).map((column) => (column.ref === 'subject' ? { ref: 'subject', type: 'text', maxLength: 200, rules: { personal: true } } : column.ref === 'body' ? { ref: 'body', type: 'text', nullable: true, rules: { personal: true } } : column)) },
  );

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a desk's customer and the privacy routes [${dialect}]`, () => {
    let s: WholeServer;
    let db: Kysely<SourceDatabase>;
    const ids: Record<string, number> = {};
    const one = async (ref: string, id: number): Promise<Record<string, unknown> | undefined> => (await db.selectFrom(real(ref) as never).selectAll().where('id' as never, '=', id as never).execute())[0] as Record<string, unknown> | undefined;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const insert = async (ref: string, values: Record<string, unknown>): Promise<number> => {
      if (dialect === 'mysql') return Number((await db.insertInto(real(ref) as never).values(values as never).executeTakeFirstOrThrow()).insertId);
      return Number(((await db.insertInto(real(ref) as never).values(values as never).returning('id' as never).executeTakeFirstOrThrow()) as { id: unknown }).id);
    };
    const time = (ms: number): string => (dialect === 'mysql' ? new Date(ms).toISOString().slice(0, 19).replace('T', ' ') : new Date(ms).toISOString());
    const url = (path: string): string => `/api/v1/desk/${s.connectionId}/${encodeURIComponent(s.t('tickets'))}/${path}`;
    const data = <T = Record<string, unknown>>(reply: { body: string }): T => (JSON.parse(reply.body) as { data: T }).data;

    beforeAll(async () => {
      s = await wholeServer(dialect, deskManifest({ tables: ticketsWithOwnWords(), roles: [AGENT, DESK_ADMIN], extra: { people: DESK_PEOPLE } }), { people: { ana: ['agent'], nia: ['desk-admin'] } });
      db = (await s.manager.data(s.connectionId)).db as Kysely<SourceDatabase>;
      const team = await insert('teams', { name: 'Kettles' });
      for (const name of ['ana', 'nia']) {
        const agent = await insert('agents', { user_id: s.ids[name], name, active: 1 });
        ids[name] = agent;
        await insert('team_members', { team_id: String(team), agent_id: String(agent) });
      }
      const privacyTopic = await insert('topics', { kind: 'privacy' });
      const ago = (minutes: number): string => time(Date.now() - minutes * MIN);
      const bram = (ids.bram = await insert('customers', { name: 'Bram de Vries', email: 'bram@example.net', created_at: ago(90) }));
      const olly = await insert('customers', { name: 'Olly Fen', email: 'olly@example.net', created_at: ago(80) });
      await insert('customer_emails', { customer_id: String(bram), address: 'bram@example.net', state: 'confirmed' });
      await insert('customer_emails', { customer_id: String(bram), address: 'Bram.Work@example.org', state: 'confirmed' });
      const inbox = await insert('inboxes', { name: 'Support', address: 'help@hearth.test' });
      const ticket = (values: Record<string, unknown>) => insert('tickets', { team_id: String(team), inbox_id: String(inbox), created_at: ago(60), ...values });
      ids.mail = await ticket({ code: 'T-1001', subject: 'Kettle broke', body: 'My kettle broke, Bram', name: 'Bram de Vries', email: 'bram@example.net', customer_id: bram, source: 'email', state: 'open', topic_id: String(privacyTopic) });
      ids.staff = await ticket({ code: 'T-1002', subject: 'Call Bram back', name: 'Bram de Vries', email: 'bram@example.net', customer_id: bram, source: 'staff', state: 'solved' });
      // A guest's request from a second address of theirs: theirs by the address alone.
      ids.guest = await ticket({ code: 'T-1003', subject: 'Order 55', body: 'Where is it?', name: 'Bram', email: 'bram.work@example.org', source: 'web', state: 'waiting' });
      ids.olly = await ticket({ code: 'T-1004', subject: 'Lid squeaks', name: 'Olly Fen', email: 'olly@example.net', customer_id: olly, source: 'email', state: 'open' });
      ids.theirs = await insert('ticket_messages', { ticket_id: String(ids.mail), side: 'customer', body: 'Hi, Bram here: my kettle broke.', full_text: 'Hi, Bram here.\n> quoted', source: 'email', created_at: ago(59) });
      ids.reply = await insert('ticket_messages', { ticket_id: String(ids.mail), side: 'agent', body: 'Hello Bram de Vries, we wrote to bram@example.net. Brambles aside, Bram, all is well.', source: 'staff', created_at: ago(58) });
      ids.ollyReply = await insert('ticket_messages', { ticket_id: String(ids.olly), side: 'agent', body: 'Hello Olly, Bram is not you.', source: 'staff', created_at: ago(58) });
      ids.file = await insert('ticket_files', { ticket_id: String(ids.mail), message_id: String(ids.theirs), file_id: 'no-such-file', name: 'kettle.jpg' });
      ids.note = await insert('ticket_notes', { ticket_id: String(ids.mail), author_id: String(ids['nia']), body: 'Bram called; he is upset.', created_at: ago(57) });
      ids.ollyNote = await insert('ticket_notes', { ticket_id: String(ids.olly), body: 'Olly is lovely.', created_at: ago(57) });
      ids.visitor = await insert('ticket_chat_lines', { ticket_id: String(ids.guest), chat_message_id: 'c1', side: 'visitor', body: 'I am Bram', at: ago(56) });
      ids.agentLine = await insert('ticket_chat_lines', { ticket_id: String(ids.guest), chat_message_id: 'c2', side: 'agent', body: 'Hi Bram!', at: ago(56) });
      ids.rating = await insert('ticket_ratings', { ticket_id: String(ids.staff), score: 'good', comment: 'Bram says thanks', answered_at: ago(30) });
      // Their address as a Cc on someone else's ticket, and the mail held from it: spam, an always-allow, and an unproven one.
      ids.cc = await insert('ticket_people', { ticket_id: String(ids.olly), address: 'BRAM@example.net', state: 'active' });
      ids.ollyCc = await insert('ticket_people', { ticket_id: String(ids.olly), address: 'ann@example.net', state: 'active' });
      ids.spam = await insert('held_mail', { inbox_id: String(inbox), reason: 'spam', address: 'bram@example.net', subject: 'Win', state: 'held', received_at: ago(20) });
      ids.allowed = await insert('held_mail', { inbox_id: String(inbox), reason: 'spam', address: 'bram@example.net', state: 'allowed', received_at: ago(21) });
      ids.unproven = await insert('held_mail', { inbox_id: String(inbox), reason: 'unproven', address: 'bram.work@example.org', state: 'held', received_at: ago(22) });
      ids.otherHeld = await insert('held_mail', { inbox_id: String(inbox), reason: 'spam', address: 'olly@example.net', state: 'held', received_at: ago(23) });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it("tells the desk's screens who holds the privacy action here", async () => {
      expect(data<{ rights: Record<string, boolean> }>(await s.get('nia', url('me'))).rights.privacy).toBe(true);
      expect(data<{ rights: Record<string, boolean> }>(await s.get('ana', url('me'))).rights.privacy).toBe(false);
    });

    it('opens the privacy routes the screens ask to that person alone, and no other privacy route', async () => {
      const preview = await s.send('nia', 'POST', '/api/v1/privacy/erase/preview', { address: 'bram@example.net' });
      expect(preview.statusCode, preview.body).toBe(200);
      expect(said(await s.get('nia', '/api/v1/privacy/exports'))).toBe('ok');
      expect(said(await s.send('ana', 'POST', '/api/v1/privacy/erase/preview', { address: 'bram@example.net' }))).toBe('403 APP_SCREENS_ONLY');
      // Looking an address up across the workspace stays the dashboard's.
      expect(said(await s.send('nia', 'POST', '/api/v1/privacy/find', { address: 'bram@example.net' }))).toBe('403 APP_SCREENS_ONLY');
      // A staff account's address is never theirs to look up.
      expect(said(await s.send('nia', 'POST', '/api/v1/privacy/erase/preview', { address: 'ana@helpdesk.test' }))).toBe('403 STAFF_ADDRESS');
    });

    it("previews what the desk loses of them, as the desk's screens show it", async () => {
      const reply = await s.send('nia', 'POST', '/api/v1/privacy/erase/preview', { address: 'bram@example.net' });
      expect(reply.statusCode, reply.body).toBe(200);
      const preview = data<{ desk: Record<string, unknown> | null; goes: { kind: string; label?: string; count: number }[] }>(reply);
      expect(preview.desk).toEqual({
        tickets: 3,
        agentReplies: 1,
        notesToCheck: 1,
        openTickets: ['T-1001', 'T-1003'],
        items: { addresses: 2, files: 1, subjects: 2, customerMessages: 1, chatLines: 1, cc: 1, held: 3, ratingComments: 1, noteFiles: 0 },
        mailboxCopies: [],
      });
      expect(preview.goes.filter((item) => item.kind === 'desk').map((item) => [item.label, item.count])).toEqual(
        expect.arrayContaining([
          ['held', 3],
          ['cc', 1],
          ['subjects', 2],
        ]),
      );
      // Nothing was written.
      expect((await one('held_mail', ids.spam!))?.['address']).toBe('bram@example.net');
    });

    it('counts what their download will hold, and when the answer to their request is due', async () => {
      const facts = data<Record<string, unknown>>(await s.send('nia', 'POST', url(`customers/${String(ids.bram)}/export-facts`), {}));
      // On a privacy topic: when it came in, as the desk reads the stored time, and due a calendar month on.
      const receivedAt = readInstant((await one('tickets', ids.mail!))?.['created_at'])!.toISOString();
      expect(facts).toEqual({ addresses: 2, requests: 3, messages: 2, files: 1, ratings: 1, asked: { code: 'T-1001', receivedAt, dueAt: monthAfter(receivedAt) } });
      // An agent's role gives no privacy action: the desk's screens never ask for them.
      expect(said(await s.send('ana', 'POST', url(`customers/${String(ids.bram)}/export-facts`), {}))).toBe('403 FORBIDDEN');
    });

    it('shows the notes on their tickets for review, and holds back only notes of theirs', async () => {
      const notes = data<Record<string, unknown>[]>(await s.send('nia', 'POST', url(`customers/${String(ids.bram)}/export-notes`), {}));
      expect(notes).toEqual([{ id: String(ids.note), code: 'T-1001', createdAt: expect.any(String), author: 'nia', text: 'Bram called; he is upset.' }]);
      expect(said(await s.send('ana', 'POST', url(`customers/${String(ids.bram)}/export-notes`), {}))).toBe('403 FORBIDDEN');
      const notesTable = s.t('ticket_notes');
      // A note on someone else's ticket is never theirs to hold back: asking would tell what is there.
      const stranger = await s.send('nia', 'POST', '/api/v1/privacy/exports', { address: 'bram@example.net', withhold: [{ connectionId: s.connectionId, table: notesTable, key: String(ids.ollyNote) }] });
      expect(said(stranger)).toBe('422 VALIDATION_FAILED');
      const asked = await s.send('nia', 'POST', '/api/v1/privacy/exports', { address: 'bram@example.net', withhold: [{ connectionId: s.connectionId, table: notesTable, key: String(ids.note) }] });
      expect(asked.statusCode, asked.body).toBe(202);
      const exportId = data<{ id: string }>(asked).id;
      await s.jobs();
      const download = await s.app.inject({ method: 'GET', url: `/api/v1/privacy/exports/${exportId}/download`, headers: { cookie: s.cookie['nia']! } });
      expect(download.statusCode, download.body).toBe(200);
      const zip = unzipSync(new Uint8Array(download.rawPayload));
      const json = (name: string): Record<string, unknown>[] => JSON.parse(strFromU8(zip[`${name}.json`]!)) as Record<string, unknown>[];
      expect(json('desk-tickets').map((row) => row['code']).sort()).toEqual(['T-1001', 'T-1002', 'T-1003']);
      expect(json('desk-messages').map((row) => [row['side'], row['body']])).toEqual(
        expect.arrayContaining([
          ['customer', 'Hi, Bram here: my kettle broke.'],
          ['agent', 'Hello Bram de Vries, we wrote to bram@example.net. Brambles aside, Bram, all is well.'],
        ]),
      );
      // Held back after review, so not in the download.
      expect(zip['desk-notes.json']).toBeUndefined();
      expect(json('desk-files')).toEqual([expect.objectContaining({ ticket: 'T-1001', name: 'kettle.jpg', file: null })]);
      expect(json('desk-ratings')).toEqual([expect.objectContaining({ ticket: 'T-1002', score: 'good', comment: 'Bram says thanks' })]);
      expect(json('desk-chat-lines').map((row) => row['body'])).toEqual(['I am Bram', 'Hi Bram!']);
      expect(json('desk-addresses').map((row) => String(row['address']).toLowerCase()).sort()).toEqual(['bram.work@example.org', 'bram@example.net']);
      // Nothing of another customer's.
      expect(JSON.stringify(json('desk-messages'))).not.toContain('Olly');
    });

    it('erases their words, their name from staff\'s, their addresses, and every mail held from them, spam and always-allow too', async () => {
      const reply = await s.send('nia', 'POST', '/api/v1/privacy/erase', { address: 'bram@example.net', confirm: 'Bram@Example.net' });
      expect(reply.statusCode, reply.body).toBe(200);
      const counts = data<{ counts: Record<string, number> }>(reply).counts;
      expect(counts).toMatchObject({ 'desk-tickets': 3, 'desk-subjects': 2, 'desk-customer-messages': 1, 'desk-agent-replies': 1, 'desk-notes': 1, 'desk-chat-lines': 1, 'desk-cc': 1, 'desk-held': 3, 'desk-rating-comments': 1, 'desk-addresses': 2, 'desk-files': 1 });
      const marker = "[Removed at the customer's request]";
      const mail = await one('tickets', ids.mail!);
      // The name and the address emptied as the copies are: NULL where the column takes it.
      expect([mail?.['subject'], mail?.['body'], mail?.['name'], mail?.['code'], mail?.['state']]).toEqual([marker, marker, null, 'T-1001', 'open']);
      expect(mail?.['email'] ?? '').not.toContain('bram');
      expect((await one('customers', ids.bram!))?.['erased_at'] ?? null).not.toBeNull();
      // Staff wrote this subject: it keeps its words, without the name.
      expect((await one('tickets', ids.staff!))?.['subject']).toBe('Call Erased person back');
      const guest = await one('tickets', ids.guest!);
      expect([guest?.['subject'], guest?.['name']]).toEqual([marker, null]);
      expect(guest?.['email'] ?? '').not.toContain('bram');
      // A choice that may not be empty stays as it is: the database takes no blank for it.
      expect(guest?.['address_state']).toBe('unverified');
      const theirs = await one('ticket_messages', ids.theirs!);
      expect([theirs?.['body'], theirs?.['full_text']]).toEqual([marker, null]);
      expect((await one('ticket_messages', ids.reply!))?.['body']).toBe('Hello Erased person, we wrote to Erased person. Brambles aside, Erased person, all is well.');
      expect((await one('ticket_messages', ids.ollyReply!))?.['body']).toBe('Hello Olly, Bram is not you.');
      expect(await one('ticket_files', ids.file!)).toBeUndefined();
      expect((await one('ticket_notes', ids.note!))?.['body']).toBe('Erased person called; he is upset.');
      expect((await one('ticket_chat_lines', ids.visitor!))?.['body']).toBe(marker);
      expect((await one('ticket_chat_lines', ids.agentLine!))?.['body']).toBe('Hi Erased person!');
      const rating = await one('ticket_ratings', ids.rating!);
      expect([rating?.['score'], rating?.['comment']]).toEqual(['good', null]);
      expect(await one('ticket_people', ids.cc!)).toBeUndefined();
      expect(await one('ticket_people', ids.ollyCc!)).toBeDefined();
      // Every mail held from their addresses goes, the always-allow with it; another sender's stays.
      for (const id of [ids.spam!, ids.allowed!, ids.unproven!]) expect(await one('held_mail', id)).toBeUndefined();
      expect(await one('held_mail', ids.otherHeld!)).toBeDefined();
      // The second address goes; the main one stays, emptied.
      const emails = (await db.selectFrom(real('customer_emails') as never).selectAll().execute()) as Record<string, unknown>[];
      expect(emails).toHaveLength(1);
      expect(String(emails[0]!['address'] ?? '')).not.toContain('bram');
      // The other customer's ticket is as it was.
      expect((await one('tickets', ids.olly!))?.['subject']).toBe('Lid squeaks');
      // Each ticket of theirs says in its history that it was erased, the one from their second address too.
      const events = (await db.selectFrom(real('ticket_events') as never).selectAll().where('kind' as never, '=', 'erased' as never).execute()) as Record<string, unknown>[];
      expect(events.map((row) => String(row['ticket_id'])).sort()).toEqual([String(ids.mail), String(ids.staff), String(ids.guest)].sort());
      // The queue's lines say so too: an erased ticket's name is empty, and its stopped link tells it from a nameless chat.
      const lines = data<{ lines: { row: Record<string, unknown> }[] }>(await s.get('nia', url('queue?view=all'))).lines;
      const stopped = (id: number | undefined): boolean => [1, true, '1', 'true'].includes(lines.find((line) => String(line.row['id']) === String(id))?.row['link_stopped'] as never);
      expect([stopped(ids.mail), stopped(ids.guest), stopped(ids.olly)]).toEqual([true, true, false]);
    });

    it('erases again a quarter of an hour on, taking what a write in flight left, silently and audited', async () => {
      const queued = await jobsRepo(s.meta).activeOfKind('privacy.erase.again');
      expect(queued).toHaveLength(1);
      // The address is sealed: the payload never shows it.
      expect(JSON.stringify(queued[0]!.payload)).not.toContain('bram');
      expect(queued[0]!.runAt).toBeGreaterThan(Date.now() + 14 * MIN);
      // A mail taken in while the first run ran.
      const late = await insert('tickets', { code: 'T-1005', subject: 'One more thing', name: 'Bram de Vries', email: 'bram@example.net', source: 'email', state: 'new', created_at: time(Date.now()) });
      const lateHold = await insert('held_mail', { reason: 'spam', address: 'bram@example.net', state: 'held', received_at: time(Date.now()) });
      // Not due before its quarter of an hour; then run as the worker would.
      await s.jobs();
      expect((await one('tickets', late))?.['subject']).toBe('One more thing');
      await s.jobs({ all: true });
      const ran = await jobsRepo(s.meta).ofKindSince('privacy.erase.again', 0);
      expect(ran.map((job) => [job.status, job.lastError])).toEqual([['succeeded', null]]);
      expect((await one('tickets', late))?.['subject']).toBe("[Removed at the customer's request]");
      expect(await one('held_mail', lateHold)).toBeUndefined();
      const audit = await auditRepo(s.meta).list({ action: 'privacy.erase.again' });
      expect(audit).toHaveLength(1);
      expect(audit[0]!.actorKind).toBe('system');
      expect(JSON.stringify(audit[0]!.changes)).not.toContain('bram');
    });

    it('writes each note shown for review, and its ticket, to the read log first where the desk keeps one', async () => {
      const gus = await insert('customers', { name: 'Gus Arndt', email: 'gus@example.net', created_at: time(Date.now() - 20 * MIN) });
      const ticket = await insert('tickets', { code: 'T-1009', subject: 'Gus asks', name: 'Gus Arndt', email: 'gus@example.net', customer_id: gus, source: 'email', state: 'open', created_at: time(Date.now() - 19 * MIN) });
      const notes = [await insert('ticket_notes', { ticket_id: String(ticket), body: 'Gus rang.', created_at: time(Date.now() - 18 * MIN) }), await insert('ticket_notes', { ticket_id: String(ticket), body: 'Gus rang again.', created_at: time(Date.now() - 17 * MIN) })];
      const overrides = overridesRepo(s.meta);
      // Not logged: nothing written.
      expect(data<unknown[]>(await s.send('nia', 'POST', url(`customers/${String(gus)}/export-notes`), {}))).toHaveLength(2);
      expect(await readLogRepo(s.meta).list({ connectionId: s.connectionId, limit: 50 })).toEqual([]);
      const marks = [
        await overrides.create({ connectionId: s.connectionId, op: 'table.readLog', tableName: s.t('ticket_notes'), value: { subject: 'ticket_id' }, origin: 'user' } as never),
        await overrides.create({ connectionId: s.connectionId, op: 'table.readLog', tableName: s.t('tickets'), value: { subject: 'customer_id' }, origin: 'user' } as never),
      ];
      try {
        const shown = await s.send('nia', 'POST', url(`customers/${String(gus)}/export-notes`), {});
        expect(shown.statusCode, shown.body).toBe(200);
        expect(data<unknown[]>(shown)).toHaveLength(2);
        const logged = await readLogRepo(s.meta).list({ connectionId: s.connectionId, limit: 50 });
        const of = (table: string) => logged.filter((row) => row.tableRef === table).map((row) => [row.rowKey, row.subjectKey, row.door, row.actorId]);
        expect(of(s.t('ticket_notes')).sort()).toEqual(notes.map((id) => [String(id), String(ticket), 'privacy', s.ids['nia']]).sort());
        expect(of(s.t('tickets'))).toEqual([[String(ticket), String(gus), 'privacy', s.ids['nia']]]);
      } finally {
        for (const mark of marks) await overrides.delete(mark.id);
      }
    });
  });
}

describe('when a request for their data is due', () => {
  it('is one calendar month on, the day held to the end of a shorter month', () => {
    expect(monthAfter('2026-01-31T10:00:00.000Z')).toBe('2026-02-28T10:00:00.000Z');
    expect(monthAfter('2028-01-31T10:00:00.000Z')).toBe('2028-02-29T10:00:00.000Z');
    expect(monthAfter('2026-03-15T08:30:00.000Z')).toBe('2026-04-15T08:30:00.000Z');
    expect(monthAfter('2026-12-31T23:00:00.000Z')).toBe('2027-01-31T23:00:00.000Z');
  });
});

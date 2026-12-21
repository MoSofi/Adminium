// SPDX-License-Identifier: MIT
/**
 * THE DESK'S STAFF VERBS, on SQLite, Postgres and MySQL, through the server's
 * own routes: a reply checked before a row is written, mailed with its own
 * Message-ID, its clocks and its later state following its mail; notes with
 * their files; the state, priority, assignment, team and tags; saved replies
 * and bulk actions; held mail released or blocked; the desk's sweeps.
 *
 * A reply's fate is told here as the mail queue tells it (`delivery.moved`),
 * through a delivery joined to the same verbs the server runs.
 */
import { filesRepo, overridesRepo, permissionsRepo, rolesRepo, settingsRepo } from '@adminium/meta';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { deskManifest, deskTables, STAFF_ROLE } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import { instantOf } from '../src/crud/states.js';
import { deskDoorRows } from '../src/desk/door-rows.js';
import { DESK_LINK_TTL_MS } from '../src/desk/mail/links.js';
import { createDeskHeld } from '../src/desk/held.js';
import { createDeskIntake } from '../src/desk/intake.js';
import { createDeskMailSend } from '../src/desk/mail/send.js';
import { createDeskMailWiring, type DeskMailWiring } from '../src/desk/mail/wiring.js';
import type { DeskTarget } from '../src/desk/mail/rows.js';
import { createDeskStaff, type DeskStaff } from '../src/desk/staff.js';
import { startRounds } from '../src/desk/state.js';
import { createMailReader, MAIL_WORKER_LIMITS, parseHere, type MailEventRef } from '../src/email/inbound/index.js';
import { addressKey } from '../src/public-api/claim-code.js';
import { matrixRowsFromGrants } from '../src/rbac/permissions.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const BOX = 'help@hearth.example';
/** An agent who may not give a ticket to somebody else. */
const HELPER = { key: 'helper', name: 'Helper', permissions: ['table:@tickets:read', 'page:@desk-tickets:view'] };
/** A lead: assigns anyone, and releases held mail. */
const LEAD = { ...STAFF_ROLE, key: 'lead', name: 'Lead', permissions: [...STAFF_ROLE.permissions, 'desk:@:release'] };
/** A lead who reads the urgent tickets alone: their inboxes' mail held on no ticket is theirs, no other inbox's. */
const URGENT_LEAD = { ...LEAD, key: 'urgent-lead', name: 'Urgent lead', limits: { tickets: { rows: { read: { reach: 'all', while: { column: 'priority', in: ['urgent'] } } } } } };

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the desk's staff verbs [${dialect}]`, () => {
    let s: WholeServer;
    let db: Kysely<SourceDatabase>;
    let mail: DeskMailWiring;
    let staff: DeskStaff;
    let desk: DeskTarget & { key: string };
    const agents: Record<string, number> = {};
    let team = 0;
    let otherTeam = 0;
    let tag = 0;
    let serial = 0;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const rows = (ref: string, where = '1 = 1'): Promise<Record<string, unknown>[]> => s.rows(`SELECT * FROM ${real(ref)} WHERE ${where} ORDER BY id`);
    const one = async (ref: string, id: unknown): Promise<Record<string, unknown>> => (await rows(ref, `id = ${String(id)}`))[0]!;
    const insert = async (ref: string, values: Record<string, unknown>): Promise<number> => {
      if (dialect === 'mysql') return Number((await db.insertInto(real(ref) as never).values(values as never).executeTakeFirstOrThrow()).insertId);
      return Number(((await db.insertInto(real(ref) as never).values(values as never).returning('id' as never).executeTakeFirstOrThrow()) as { id: unknown }).id);
    };
    const time = (ms: number): string => (dialect === 'mysql' ? new Date(ms).toISOString().slice(0, 19).replace('T', ' ') : new Date(ms).toISOString());
    const url = (path: string): string => `/api/v1/desk/${s.connectionId}/${encodeURIComponent(s.t('tickets'))}/${path}`;
    const post = (who: string, path: string, body: unknown = {}) => s.send(who, 'POST', url(path), body);
    const data = <T = Record<string, unknown>>(reply: { body: string }): T => (JSON.parse(reply.body) as { data: T }).data;

    /** A ticket from a customer, worked by the team, with its first-reply and resolution clocks running from `since`. */
    async function ticket(over: Record<string, unknown> = {}, since = Date.now() - 30 * MIN): Promise<number> {
      serial += 1;
      const id = await insert('tickets', {
        code: `T-${String(9000 + serial)}`,
        subject: 'The kettle arrived cracked',
        body: 'It is cracked.',
        name: 'Marta Kovac',
        email: `marta${String(serial)}@lumen.example`,
        state: 'new',
        customer_state: 'new',
        priority: 'normal',
        priority_rank: 2,
        team_id: String(team),
        thread_version: 1,
        epoch: 0,
        address_state: 'confirmed',
        created_at: time(since),
        ...over,
      });
      await insert('ticket_messages', { ticket_id: String(id), side: 'customer', body: 'It is cracked.', source: 'email', created_at: time(since) });
      const row = await one('tickets', id);
      await startRounds({ connectionId: desk.connectionId, view: desk.view, tickets: desk.tickets, rule: desk.rule, db, dialect: desk.dialect }, row, ['first', 'resolution'], since);
      return id;
    }
    const clocks = async (id: number) => (await rows('ticket_clocks', `ticket_id = '${String(id)}'`)).map((row) => ({ name: row['name'], round: Number(row['round']), outcome: row['outcome'] }));
    const reply = (who: string, id: number, body: Record<string, unknown>) => post(who, `tickets/${String(id)}/reply`, { version: 1, ...body });
    const accepted = (message: string) => mail.delivery.moved(desk, { message: { id: message }, event: 'accepted', source: 'relay', reason: 'relay', at: Date.now() });

    beforeAll(async () => {
      s = await wholeServer(dialect, deskManifest({ tables: deskTables(), roles: [STAFF_ROLE, HELPER, LEAD, URGENT_LEAD] }), { people: { ana: ['agent'], ben: ['helper'], lou: ['lead'], sam: ['agent'], kim: ['agent'], uma: ['urgent-lead'] }, smtp: true });
      // Kim reads every ticket as an agent, and a workspace role of hers changes only the Kettles team's (the first team made, so its key is 1).
      const kettles = await rolesRepo(s.meta).create({ slug: 'kettles-writer', name: 'Kettles writer' });
      await permissionsRepo(s.meta).grant(kettles.id, 'table', `${s.connectionId}/${s.t('tickets')}`, { read: true, create: false, update: true, delete: false, export: false, import: false, rowLimit: { update: { reach: 'all', while: { column: 'team_id', in: ['1'] } } } } as never);
      for (const row of matrixRowsFromGrants(['desk:helpdesk:merge']).rows) await permissionsRepo(s.meta).grant(kettles.id, row.resourceKind, row.resourceRef, row.actions as never);
      await rolesRepo(s.meta).assignToUser(s.ids['kim']!, kettles.id);
      db = (await s.manager.data(s.connectionId)).db as Kysely<SourceDatabase>;
      const reader = `desk:${s.connectionId}:${s.t('tickets')}`;
      // The same wiring the server joins, so a reply's fate runs the verbs' own clocks and later state.
      let joined: DeskStaff | null = null;
      mail = createDeskMailWiring({
        meta: s.meta,
        secret: TEST_SECRET,
        manager: s.manager,
        viewFor: (connectionId) => factsViewFor(s.meta, connectionId),
        mailboxes: { byAccount: async (account) => (account === 'acct-1' ? ({ reader, address: BOX, plusAddressing: 'yes' } as never) : null), list: async () => [{ reader, address: BOX, accountKey: 'acct-1' } as never] },
        addressSecret: addressKey(TEST_SECRET),
        ownAddresses: async () => [BOX],
        changed: () => joined?.changed ?? null,
      });
      const send = createDeskMailSend({ meta: s.meta, secret: TEST_SECRET, keys: mail.keys, delivery: () => mail.delivery, mailboxOf: (key) => mail.mailboxOf(key) });
      staff = createDeskStaff({ meta: s.meta, keys: mail.keys, mail: send, ownAddress: (address) => mail.ownAddress(address) });
      joined = staff;
      desk = { ...(await mail.target(reader))!, key: reader };

      team = await insert('teams', { name: 'Kettles' });
      otherTeam = await insert('teams', { name: 'Billing' });
      for (const name of ['ana', 'ben', 'lou', 'sam', 'uma', 'kim']) {
        agents[name] = await insert('agents', { user_id: s.ids[name], name: name[0]!.toUpperCase() + name.slice(1), active: 1 });
        if (name !== 'sam') await insert('team_members', { team_id: String(team), agent_id: String(agents[name]) });
      }
      await insert('team_members', { team_id: String(otherTeam), agent_id: String(agents['sam']) });
      tag = await insert('tags', { name: 'Refund' });
      await insert('desk_settings', { per_person: 1, web_form_on: 1, reopen_days: 7, unconfirmed_days: 14, close_after_days: 7, business_name: 'Hearth' });
      await insert('sla_targets', { priority: 'normal', first_min: 60, next_min: 120, resolution_min: 480 });
      await insert('sla_targets', { priority: 'urgent', first_min: 15, next_min: 30, resolution_min: 120 });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });
    beforeEach(async () => {
      await s.emails();
    });

    it('a reply is checked before a row is written: mail off, a version behind, an address waiting, a placeholder left', async () => {
      const id = await ticket();
      const off = await s.mailOff(() => reply('ana', id, { body: 'Hello' }));
      expect(said(off)).toBe('409 DESK_SENDING_OFF');
      // A note still goes in with mail off.
      expect(said(await s.mailOff(() => post('ana', `tickets/${String(id)}/notes`, { body: 'Called the warehouse.' })))).toBe('ok');
      const behind = await reply('ana', id, { body: 'Hello', version: 0 });
      expect(said(behind)).toBe('409 DESK_NEW_MESSAGE');
      expect((JSON.parse(behind.body) as { error: { details: { since: number } } }).error.details.since).toBe(1);
      const nameless = await ticket({ name: null });
      expect(said(await reply('ana', nameless, { body: 'Hello {{customer.first_name}}' }))).toBe('422 DESK_PLACEHOLDER_UNFILLED');
      // Words in braces that are no placeholder of the desk's go as they were typed.
      expect(said(await reply('ben', id, { body: 'Hello {{agent.name}}, about {{ticket.nonsense}}', version: 1 }))).toBe('ok');
      const pending = await ticket({ address_state: 'pending' });
      expect(said(await reply('ana', pending, { body: 'Hello' }))).toBe('409 DESK_ADDRESS_PENDING');
      // An address of the desk's own (the server's are its mailboxes'): a reply would come back in.
      const ours = await ticket({ email: BOX });
      await expect(staff.reply(desk, { userId: s.ids['ana']!, canAssign: true }, String(ours), { body: 'Hello', version: 1, then: null, retryKey: null, files: [] }, Date.now())).rejects.toMatchObject({ code: 'DESK_OWN_ADDRESS' });
      expect((await rows('ticket_messages', `ticket_id = '${String(pending)}' AND side = 'agent'`)).length).toBe(0);
    });

    it('a chat ticket whose typed address nobody confirmed is answered by no mail, while a note still goes in', async () => {
      const chat = await ticket({ source: 'chat', address_state: 'unverified', email: 'typed@guest.example' });
      expect(said(await reply('ana', chat, { body: 'Hello' }))).toBe('409 DESK_ADDRESS_UNCONFIRMED');
      expect(said(await post('ana', `tickets/${String(chat)}/notes`, { body: 'They asked about the lid.' }))).toBe('ok');
      expect((await rows('ticket_messages', `ticket_id = '${String(chat)}' AND side = 'agent'`)).length).toBe(0);
      // A reply that got in before the check (an older server, a sweep) is not mailed either.
      const stuck = await insert('ticket_messages', { ticket_id: String(chat), side: 'agent', body: 'Hello', source: 'staff', message_id: '<edm.bbbbbbbbbbbbbbbbbbbbbbbbbb@hearth.example>', delivery: 'queued', created_at: time(Date.now() - 10 * MIN) });
      await staff.sweepQueued(desk, Date.now());
      expect((await one('ticket_messages', stuck))['delivery']).toBe('failed');
      expect(await s.emails()).toEqual([]);
      // A mail's own From, not yet confirmed, is answered: the mail came from it.
      const mailed = await ticket({ source: 'email', address_state: 'unverified' });
      expect(said(await reply('ana', mailed, { body: 'Hello' }))).toBe('ok');
      // Once the chat's address is confirmed, it is answered too.
      await db.updateTable(real('tickets') as never).set({ address_state: 'confirmed' } as never).where('id' as never, '=', chat as never).execute();
      expect(said(await reply('ana', chat, { body: 'Hello', version: 1 }))).toBe('ok');
    });

    it('a reply goes with its own Message-ID and the line to answer above; New becomes Open now, Solved waits for the mail', async () => {
      const id = await ticket();
      const sent = await reply('ana', id, { body: 'Hi {{customer.first_name}}, a new kettle is on its way. {{agent.name}}', then: 'solved', retryKey: 'reply-key-0001' });
      expect(said(sent)).toBe('ok');
      const answer = data<{ message: string; delivery: string; again: boolean }>(sent);
      expect(answer).toMatchObject({ delivery: 'sent', again: false });
      const message = await one('ticket_messages', answer.message);
      expect(message).toMatchObject({ side: 'agent', delivery: 'sent', then_state: 'solved', source: 'staff', author_id: String(agents['ana']) });
      expect(String(message['body'])).toBe('Hi Marta, a new kettle is on its way. Ana');
      expect(String(message['message_id'])).toMatch(/^<edm\.[a-z2-7]{26}@desk\.test>$/);
      const after = await one('tickets', id);
      expect(after).toMatchObject({ state: 'open' });
      expect(Number(after['thread_version'])).toBe(2);
      const [email] = await s.emails();
      expect(email).toMatchObject({ templateKey: 'desk-reply', to: `marta${String(serial)}@lumen.example` });
      expect(email!.text).toContain('Hi Marta, a new kettle is on its way.');
      expect(email!.text).toContain('##-');
      expect(email!.subject).toContain('[T-');
      // The same press again is the first one.
      const again = await reply('ana', id, { body: 'Hi again', version: 2, retryKey: 'reply-key-0001' });
      expect(data<{ again: boolean; message: string }>(again)).toMatchObject({ again: true, message: answer.message });
      expect((await rows('ticket_messages', `ticket_id = '${String(id)}' AND side = 'agent'`)).length).toBe(1);
      // A retry key longer than a message keeps is refused before anything is written, on every engine alike.
      expect(said(await reply('ana', id, { body: 'Too long a key', version: 2, retryKey: 'r'.repeat(65) }))).toBe('422 VALIDATION_FAILED');
      expect((await rows('ticket_messages', `ticket_id = '${String(id)}' AND side = 'agent'`)).length).toBe(1);
      // Taken by the relay: its round stops as of the reply, and the kept Solved is taken.
      await accepted(answer.message);
      expect((await one('tickets', id))['state']).toBe('solved');
      expect(await clocks(id)).toEqual(expect.arrayContaining([{ name: 'first', round: 1, outcome: 'met' }, { name: 'resolution', round: 1, outcome: 'met' }]));
    });

    it('a mail to a proved address carries the personal link, made on the first one; a Cc copy and an address not proved carry none', async () => {
      await settingsRepo(s.meta).set('system.publicOrigin', 'https://desk.hearth.example');
      try {
        const id = await ticket();
        await insert('ticket_people', { ticket_id: String(id), address: 'partner@lumen.example', state: 'kept' });
        expect((await one('tickets', id))['link_code']).toBeNull();
        const before = Date.now();
        expect(said(await reply('ana', id, { body: 'On its way.' }))).toBe('ok');
        const made = await one('tickets', id);
        const code = String(made['link_code']);
        expect(code.length).toBeGreaterThanOrEqual(16);
        expect(instantOf(made['link_expires_at'])).toBeGreaterThanOrEqual(before + DESK_LINK_TTL_MS - 2000);
        const emails = await s.emails();
        const main = emails.find((one) => one.to === made['email'])!;
        const copy = emails.find((one) => one.to === 'partner@lumen.example')!;
        expect(main.text).toContain(`/request#${code}`);
        expect(copy.text).not.toContain('/request#');
        // The next mail keeps the code and opens it for 30 days more.
        expect(said(await reply('ana', id, { body: 'Tracking to follow.', version: 2 }))).toBe('ok');
        expect((await one('tickets', id))['link_code']).toBe(code);
        expect((await s.emails()).find((one) => one.to === made['email'])!.text).toContain(`/request#${code}`);
        const unproved = await ticket({ address_state: 'unverified' });
        expect(said(await reply('ana', unproved, { body: 'Hello' }))).toBe('ok');
        expect((await one('tickets', unproved))['link_code']).toBeNull();
        expect((await s.emails())[0]!.text).not.toContain('/request#');
      } finally {
        await settingsRepo(s.meta).unset('system.publicOrigin');
      }
    });

    it('a customer who writes before the mail goes keeps the ticket where they put it, and waits for the next answer', async () => {
      const id = await ticket({ state: 'open', customer_state: 'open' });
      const sent = data<{ message: string }>(await reply('ana', id, { body: 'Could you send a photo?', then: 'waiting' }));
      // Written as the door writes an instant: each engine keeps one in its own way.
      const door = deskDoorRows({ connectionId: desk.connectionId, view: desk.view, tickets: desk.tickets, rule: desk.rule, db, dialect: desk.dialect });
      await door.insert('messages', { ticket_id: String(id), side: 'customer', body: 'Here it is.', source: 'email', created_at: door.instant('messages', 'created_at', Date.now() + MIN) });
      await accepted(sent.message);
      expect((await one('tickets', id))['state']).toBe('open');
      expect(await clocks(id)).toEqual(expect.arrayContaining([{ name: 'first', round: 1, outcome: 'met' }, { name: 'next', round: 1, outcome: 'running' }]));
    });

    it('a reply that never went: its round is void and runs again, the ticket stays open, and Retry sends the same mail', async () => {
      const id = await ticket({ state: 'open', customer_state: 'open' });
      const sent = data<{ message: string }>(await reply('ana', id, { body: 'On its way.', then: 'waiting' }));
      const messageId = String((await one('ticket_messages', sent.message))['message_id']);
      await mail.delivery.moved(desk, { message: { id: sent.message }, event: 'failed', source: 'send', reason: 'gave-up', at: Date.now() });
      expect((await one('ticket_messages', sent.message))['delivery']).toBe('failed');
      expect((await one('tickets', id))['state']).toBe('open');
      expect(await clocks(id)).toEqual(expect.arrayContaining([{ name: 'first', round: 1, outcome: 'void' }, { name: 'first', round: 2, outcome: 'running' }]));
      await s.emails();
      // The test's own shelving of the queued mail leaves its key held, as a finished job would not.
      await s.meta.db.updateTable('adminium_jobs').set({ dedupeKey: null } as never).where('status', '=', 'cancelled' as never).execute();
      const again = await post('ana', `tickets/${String(id)}/messages/${sent.message}/resend`);
      expect(said(again)).toBe('ok');
      expect((await one('ticket_messages', sent.message))['message_id']).toBe(messageId);
      expect((await s.emails()).map((one) => one.templateKey)).toEqual(['desk-reply']);
      expect(said(await post('ana', `tickets/${String(id)}/messages/${sent.message}/resend`))).toBe('409 DESK_NOT_UNDELIVERED');
    });

    it('a reply and a note carry the person’s own uploads, and only theirs', async () => {
      const id = await ticket();
      const files = filesRepo(s.meta);
      const upload = (by: string) => files.create({ filename: 'photo.png', mime: 'image/png', sizeBytes: 10, sha256: 'a'.repeat(64), kind: 'upload', uploadedBy: s.ids[by]! });
      const mine = await upload('ana');
      const theirs = await upload('lou');
      expect(said(await post('ana', `tickets/${String(id)}/notes`, { body: 'See the photo.', files: [theirs.id] }))).toBe('422 VALIDATION_FAILED');
      const noted = await post('ana', `tickets/${String(id)}/notes`, { body: 'See the photo.', files: [mine.id] });
      expect(said(noted)).toBe('ok');
      const [kept] = await rows('ticket_note_files', `ticket_id = '${String(id)}'`);
      expect(kept).toMatchObject({ file_id: mine.id, name: 'photo.png', type: 'image/png' });
      expect((await files.findById(mine.id))?.entityTable).not.toBeNull();
      const out = await upload('ana');
      const sent = data<{ message: string }>(await reply('ana', id, { body: 'Here is the label.', files: [out.id] }));
      const [attached] = await rows('ticket_files', `message_id = '${sent.message}'`);
      expect(attached).toMatchObject({ file_id: out.id });
    });

    it('state, priority, assignment, team and tags', async () => {
      const id = await ticket();
      expect(said(await post('ana', `tickets/${String(id)}/state`, { state: 'closed' }))).toBe('422 VALIDATION_FAILED');
      expect(said(await post('ana', `tickets/${String(id)}/state`, { state: 'on_hold' }))).toBe('ok');
      expect((await one('tickets', id))['state']).toBe('on_hold');
      expect(said(await post('ana', `tickets/${String(id)}/priority`, { priority: 'urgent' }))).toBe('ok');
      const urgent = await one('tickets', id);
      expect(urgent).toMatchObject({ priority: 'urgent' });
      expect(Number(urgent['priority_rank'])).toBe(0);
      expect(Number((await rows('ticket_clocks', `ticket_id = '${String(id)}' AND name = 'first'`))[0]!['target_min'])).toBe(15);
      // A helper takes a ticket, and gives it to nobody else.
      expect(said(await post('ben', `tickets/${String(id)}/assign`, { assignee: String(agents['ana']) }))).toBe('409 DESK_ASSIGN_RIGHT');
      expect(said(await post('ben', `tickets/${String(id)}/take`))).toBe('ok');
      expect(String((await one('tickets', id))['assignee_id'])).toBe(String(agents['ben']));
      expect(said(await post('ana', `tickets/${String(id)}/assign`, { assignee: String(agents['sam']) }))).toBe('422 DESK_NOT_IN_TEAM');
      expect(said(await post('ana', `tickets/${String(id)}/assign`, { assignee: String(agents['lou']) }))).toBe('ok');
      // To another team: its person goes with it only when they are in it.
      expect(said(await post('ana', `tickets/${String(id)}/team`, { team: String(otherTeam) }))).toBe('ok');
      expect(await one('tickets', id)).toMatchObject({ team_id: String(otherTeam), assignee_id: null });
      expect(said(await post('ana', `tickets/${String(id)}/tags`, { add: [String(tag)] }))).toBe('ok');
      expect((await rows('ticket_tags', `ticket_id = '${String(id)}'`)).length).toBe(1);
      expect(said(await post('ana', `tickets/${String(id)}/tags`, { remove: [String(tag)] }))).toBe('ok');
      expect((await rows('ticket_tags', `ticket_id = '${String(id)}'`)).length).toBe(0);
      const kinds = (await rows('ticket_events', `ticket_id = '${String(id)}'`)).map((row) => row['kind']);
      expect(kinds).toEqual(expect.arrayContaining(['state', 'priority', 'assigned', 'team', 'tagged']));
    });

    it('saved replies: the shared ones and one’s own, filled from the ticket, used with a reply or as actions', async () => {
      const shared = await insert('macros', { name: 'Shipping', body: 'Hi {{customer.first_name}}, it ships today. {{business}}', scope: 'shared', set_state: 'waiting', add_tag_id: String(tag), set_priority: 'urgent', active: 1 });
      const own = await insert('macros', { name: 'Mine', body: 'Thanks!', scope: 'personal', owner_user_id: s.ids['ana'], set_state: 'new', active: 1 });
      await insert('macros', { name: 'Lou’s', body: 'Not yours', scope: 'personal', owner_user_id: s.ids['lou'], active: 1 });
      const listed = data<{ id: string }[]>(await s.get('ana', url('macros')));
      expect(listed.map((one) => one.id).sort()).toEqual([String(own), String(shared)].sort());
      const id = await ticket();
      const preview = data<{ text: string; missing: string[] }>(await s.get('ana', url(`tickets/${String(id)}/macros/${String(shared)}`)));
      expect(preview).toMatchObject({ text: 'Hi Marta, it ships today. Hearth', missing: [] });
      const used = data<{ steps: { step: string; outcome: string }[]; reply: { delivery: string } }>(await post('ana', `tickets/${String(id)}/macros/${String(shared)}`, { reply: { version: 1 } }));
      expect(used.steps.map((one) => `${one.step}:${one.outcome}`)).toEqual(['priority:done', 'tags:done', 'reply:done']);
      expect(used.reply.delivery).toBe('sent');
      const [message] = await rows('ticket_messages', `ticket_id = '${String(id)}' AND side = 'agent'`);
      expect(message).toMatchObject({ then_state: 'waiting' });
      // The person's own "send and set" wins over the saved reply's state; null sets none.
      for (const [then, kept] of [['solved', 'solved'], [null, null]] as const) {
        const other = await ticket();
        expect(said(await post('ana', `tickets/${String(other)}/macros/${String(shared)}`, { reply: { version: 1, then } }))).toBe('ok');
        const [sent] = await rows('ticket_messages', `ticket_id = '${String(other)}' AND side = 'agent'`);
        expect(sent?.['then_state'] ?? null).toBe(kept);
      }
      expect(said(await post('ana', `tickets/${String(id)}/macros/${String(shared)}`, { reply: { version: 2, then: 'closed' } }))).toBe('422 VALIDATION_FAILED');
      // A state no person sets is not taken.
      const steps = data<{ steps: { step: string; outcome: string }[] }>(await post('ana', `tickets/${String(id)}/macros/${String(own)}`, {})).steps;
      expect(steps).toEqual([{ step: 'state', outcome: 'skipped' }]);
      expect(said(await s.get('ana', url(`tickets/${String(id)}/macros/${String(own + 1)}`)))).toBe('404 NOT_FOUND');
    });

    it('a bulk action runs ticket by ticket and says what became of each', async () => {
      const a = await ticket();
      const b = await ticket({ merged_into: '1' });
      const lines = data<{ ticket: string; outcome: string; code?: string }[]>(await post('ana', 'bulk', { tickets: [String(a), String(b), '999999'], action: { kind: 'state', state: 'solved' } }));
      expect(lines).toEqual([
        { ticket: String(a), outcome: 'done' },
        { ticket: String(b), outcome: 'refused', code: 'DESK_TICKET_MERGED' },
        { ticket: '999999', outcome: 'refused', code: 'NOT_FOUND' },
      ]);
      expect((await one('tickets', a))['state']).toBe('solved');
    });

    it('held mail: for the release right; another sender’s words become a note unless confirmed; a block lets it go', async () => {
      const id = await ticket({ state: 'open', customer_state: 'open' });
      const held = (reason: string) =>
        insert('held_mail', { ticket_id: String(id), inbound_event: `ine_${String((serial += 1))}`, reason, address: 'stranger@else.example', subject: 'Re: kettle', body: 'It is my kettle too.', sender_trust: 'pass', received_at: time(Date.now()), state: 'held' });
      const other = await held('different-sender');
      const plain = await held('not-verified');
      const gone = await held('sender-check');
      const address = String((await one('tickets', id))['email']);
      const own = await insert('held_mail', { ticket_id: String(id), inbound_event: `ine_${String((serial += 1))}`, reason: 'not-verified', address, subject: 'Re: kettle', body: 'Mine, from my own address.', sender_trust: 'unknown', received_at: time(Date.now()), state: 'held' });
      expect(said(await s.get('ana', url('held')))).toBe('403 FORBIDDEN');
      const listed = data<{ lines: { id: string; reason: string }[]; count: number }>(await s.get('lou', url('held')));
      expect(listed.count).toBeGreaterThanOrEqual(3);
      expect(said(await post('lou', `held/${String(other)}/release`, { as: 'message' }))).toBe('409 DESK_HELD_CONFIRM');
      const noted = data<{ as: string; noteId: string }>(await post('lou', `held/${String(other)}/release`, {}));
      expect(noted.as).toBe('note');
      expect(String((await one('ticket_notes', noted.noteId))['body'])).toContain('stranger@else.example');
      expect(said(await post('lou', `held/${String(other)}/release`, {}))).toBe('409 DESK_HELD_DECIDED');
      // Held only for its unproved sender, a stranger's mail is still a stranger's: the customer's message only when a person says so.
      expect(said(await post('lou', `held/${String(plain)}/release`, { as: 'message' }))).toBe('409 DESK_HELD_CONFIRM');
      const joined = data<{ as: string; messageId: string }>(await post('lou', `held/${String(plain)}/release`, { as: 'message', confirm: true }));
      expect(joined.as).toBe('message');
      // Its sender stays with its words, and it is no customer's but theirs.
      expect(await one('ticket_messages', joined.messageId)).toMatchObject({ side: 'customer', body: 'It is my kettle too.', address: 'stranger@else.example', address_key: await mail.keys.addressKey('stranger@else.example'), customer_id: null });
      expect(Number((await one('tickets', id))['thread_version'])).toBe(2);
      // From the ticket's own address it is the customer's message, with no question asked.
      const theirs = data<{ as: string; messageId: string }>(await post('lou', `held/${String(own)}/release`, {}));
      expect(theirs.as).toBe('message');
      expect(await one('ticket_messages', theirs.messageId)).toMatchObject({ address, customer_id: (await one('tickets', id))['customer_id'] });
      const note = await one('ticket_notes', noted.noteId);
      expect(note).toMatchObject({ address: 'stranger@else.example', address_key: await mail.keys.addressKey('stranger@else.example') });
      // Onto another ticket, the question is that ticket's: the customer's own mail is a stranger's on somebody else's thread.
      const elsewhere = await ticket({ state: 'open', customer_state: 'open' });
      const mine = await insert('held_mail', { ticket_id: String(id), inbound_event: `ine_${String((serial += 1))}`, reason: 'not-verified', address, subject: 'Re: kettle', body: 'Mine.', sender_trust: 'unknown', received_at: time(Date.now()), state: 'held' });
      expect(said(await post('lou', `held/${String(mine)}/release`, { as: 'message', ticket: String(elsewhere) }))).toBe('409 DESK_HELD_CONFIRM');
      expect(data<{ as: string }>(await post('lou', `held/${String(mine)}/release`, { ticket: String(elsewhere) })).as).toBe('note');
      // A held mail on a ticket out of the person's reach is not there for them, to release or to block.
      const blind = createDeskHeld({ meta: s.meta, intake: () => ({ release: () => Promise.reject(new Error('never reached')) }) });
      const away = async (): Promise<boolean> => false;
      await expect(blind.release(desk, { userId: s.ids['lou']!, canAssign: true, authorId: null }, String(gone), { as: null, ticketId: null, confirm: false }, away, Date.now())).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(blind.block(desk, { userId: s.ids['lou']!, canAssign: true }, String(gone), away, Date.now())).rejects.toMatchObject({ code: 'NOT_FOUND' });
      expect(said(await post('lou', `held/${String(gone)}/block`))).toBe('ok');
      expect(await one('held_mail', gone)).toMatchObject({ state: 'blocked', decided_by: s.ids['lou'] });
      const fresh = await insert('held_mail', { inbound_event: `ine_${String((serial += 1))}`, reason: 'unconfirmed', address: 'new@person.example', address_key: 'k'.repeat(64), subject: 'A question', body: 'Do you ship abroad?', received_at: time(Date.now()), state: 'held' });
      const made = data<{ as: string; created: boolean; ticketId: string }>(await post('lou', `held/${String(fresh)}/release`, {}));
      expect(made).toMatchObject({ as: 'new', created: true });
      expect(await one('tickets', made.ticketId)).toMatchObject({ subject: 'A question', email: 'new@person.example', address_state: 'unverified' });
    });

    it('held mail on no ticket is listed and released only for the inboxes a person reaches', async () => {
      const urgent = await insert('inboxes', { name: 'Urgent', address: 'urgent@hearth.example', team_id: String(team), priority: 'urgent' });
      const general = await insert('inboxes', { name: 'General', address: 'general@hearth.example', team_id: String(team), priority: 'normal' });
      await ticket({ inbox_id: String(urgent), priority: 'urgent', priority_rank: 4 });
      await ticket({ inbox_id: String(general) });
      const waiting = (inbox: number | null, subject: string) =>
        insert('held_mail', { inbox_id: inbox === null ? null : String(inbox), inbound_event: `ine_${String((serial += 1))}`, reason: 'sender-check', address: 'someone@else.example', subject, body: 'Hello?', received_at: time(Date.now()), state: 'held' });
      const toUrgent = await waiting(urgent, 'For the urgent inbox');
      const toGeneral = await waiting(general, 'For the general inbox');
      const nowhere = await waiting(null, 'For no inbox');
      const seen = async (who: string) => data<{ lines: { id: string }[] }>(await s.get(who, url('held?limit=200'))).lines.map((line) => line.id);
      const uma = await seen('uma');
      expect(uma).toContain(String(toUrgent));
      expect(uma).not.toContain(String(toGeneral));
      expect(uma).not.toContain(String(nowhere));
      expect(said(await post('uma', `held/${String(toGeneral)}/release`, { as: 'new' }))).toBe('404 NOT_FOUND');
      expect(said(await post('uma', `held/${String(nowhere)}/block`))).toBe('404 NOT_FOUND');
      expect(data<{ created: boolean }>(await post('uma', `held/${String(toUrgent)}/release`, { as: 'new' })).created).toBe(true);
      // Somebody who reads every ticket reaches every inbox.
      const lou = await seen('lou');
      expect(lou).toEqual(expect.arrayContaining([String(toGeneral), String(nowhere)]));
    });

    it('solved requests close after the desk’s days, and a reply left queued is handed over again', async () => {
      const old = await ticket({ state: 'solved', customer_state: 'solved', solved_at: time(Date.now() - 8 * DAY) });
      const recent = await ticket({ state: 'solved', customer_state: 'solved', solved_at: time(Date.now() - 2 * DAY) });
      expect(await staff.closeSolved(desk, Date.now())).toBeGreaterThanOrEqual(1);
      expect((await one('tickets', old))['state']).toBe('closed');
      expect((await one('tickets', recent))['state']).toBe('solved');
      const id = await ticket({ state: 'open', customer_state: 'open' });
      const stuck = await insert('ticket_messages', { ticket_id: String(id), side: 'agent', body: 'Stuck.', source: 'staff', message_id: '<edm.aaaaaaaaaaaaaaaaaaaaaaaaaa@hearth.example>', delivery: 'queued', created_at: time(Date.now() - 10 * MIN) });
      await s.emails();
      expect(await staff.sweepQueued(desk, Date.now())).toBe(1);
      expect((await one('ticket_messages', stuck))['delivery']).toBe('sent');
      expect((await s.emails()).length).toBe(1);
    });

    it('a new request is acknowledged with a message of the desk’s own, once', async () => {
      const intake = createDeskIntake({ meta: s.meta, addressKey: (address) => mail.keys.addressKey(address), acknowledge: () => (input) => staff.acknowledge(input) });
      mail.joinIntake(intake);
      const raw = Buffer.from(
        [
          'Authentication-Results: mx.google.com; dkim=pass header.d=lumen.example; spf=pass smtp.mailfrom=pia@lumen.example; dmarc=pass (p=REJECT) header.from=lumen.example',
          'From: Pia <pia@lumen.example>',
          `To: ${BOX}`,
          'Cc: Somebody <somebody@else.example>',
          'Subject: Do you repair kettles?',
          `Message-ID: <ack.${String(Date.now())}@mail.lumen.example>`,
          'Date: Tue, 15 Dec 2026 10:02:11 +0100',
          'MIME-Version: 1.0',
          'Content-Type: text/plain; charset="UTF-8"',
          '',
          'Mine is broken.',
        ].join('\r\n'),
      );
      const answer = await parseHere(new Uint8Array(raw).buffer, MAIL_WORKER_LIMITS, false);
      if (!answer.ok) throw new Error(answer.reason);
      const reader = createMailReader({ trustRule: async () => ({ kind: 'authentication-results', authservIds: ['mx.google.com'] }), scrubScope: async () => ({ addresses: [BOX], hosts: [] }), parse: async () => answer });
      const at = Date.now();
      const reading = await reader.reading({ raw, source: 'imap', account: 'acct-1', occurredAt: at, storedAt: at });
      const event: MailEventRef = { id: `ine_ack_${String(at)}`, source: 'imap', account: 'acct-1', kind: 'message' };
      expect(await mail.handler(reading, event)).toEqual({ outcome: 'processed' });
      const [made] = await rows('tickets', `subject = 'Do you repair kettles?'`);
      const system = await rows('ticket_messages', `ticket_id = '${String(made!['id'])}' AND side = 'system'`);
      expect(system).toHaveLength(1);
      expect(system[0]).toMatchObject({ delivery: 'sent' });
      const emails = await s.emails();
      // To the sender alone: a Cc a stranger put on the mail gets no copy before a person keeps it.
      expect(emails.map((one) => one.templateKey)).toEqual(['desk-received']);
      expect(emails[0]!.to).toBe('pia@lumen.example');
      expect(emails.some((one) => one.to.includes('somebody@else.example'))).toBe(false);
      await staff.acknowledge({ target: desk, ticketId: String(made!['id']), at });
      expect(await rows('ticket_messages', `ticket_id = '${String(made!['id'])}' AND side = 'system'`)).toHaveLength(1);
    });

    it('a ticket read but not changed is refused every writing verb, alone and in a bulk action; it is still read', async () => {
      const theirs = await ticket({ team_id: String(otherTeam) });
      const ours = await ticket();
      const reason = (reply: { body: string }): unknown => (JSON.parse(reply.body) as { error?: { details?: { reason?: unknown } } }).error?.details?.reason;
      for (const [path, body] of [
        ['reply', { body: 'Hello', version: 1 }],
        ['notes', { body: 'A note.' }],
        ['state', { state: 'open' }],
        ['priority', { priority: 'urgent' }],
        ['team', { team: String(team) }],
        ['tags', { add: [String(tag)] }],
        ['take', {}],
        ['assign', { assignee: String(agents['kim']) }],
      ] as const) {
        const refused = await post('kim', `tickets/${String(theirs)}/${path}`, body);
        expect(said(refused), path).toBe('403 FORBIDDEN');
        expect(reason(refused), path).toBe('DESK_NO_UPDATE_REACH');
      }
      expect(await one('tickets', theirs)).toMatchObject({ state: 'new', priority: 'normal', team_id: String(otherTeam), assignee_id: null });
      expect(await rows('ticket_notes', `ticket_id = '${String(theirs)}'`)).toEqual([]);
      expect(said(await post('kim', `tickets/${String(ours)}/state`, { state: 'open' }))).toBe('ok');
      const lines = data<{ ticket: string; outcome: string; code?: string }[]>(await post('kim', 'bulk', { tickets: [String(ours), String(theirs)], action: { kind: 'priority', priority: 'high' } }));
      expect(lines).toEqual([
        { ticket: String(ours), outcome: 'done' },
        { ticket: String(theirs), outcome: 'refused', code: 'DESK_NO_UPDATE_REACH' },
      ]);
      // A merge changes both tickets: into one they may not change, and back out of one, neither.
      const merged = await post('kim', `tickets/${String(ours)}/merge`, { into: String(theirs) });
      expect([said(merged), reason(merged)]).toEqual(['403 FORBIDDEN', 'DESK_NO_UPDATE_REACH']);
      const away = await ticket({ email: (await one('tickets', theirs))['email'] });
      expect(said(await post('owner', `tickets/${String(away)}/merge`, { into: String(theirs) }))).toBe('ok');
      const undo = await post('kim', `tickets/${String(away)}/unmerge`);
      expect([said(undo), reason(undo)]).toEqual(['403 FORBIDDEN', 'DESK_NO_UPDATE_REACH']);
      expect(String((await one('tickets', away))['merged_into'])).toBe(String(theirs));
      // Reading stays a read: the ticket is theirs to see, and a saved reply previewed on it.
      const macro = await insert('macros', { name: 'Hello', body: 'Hello {{ticket.code}}', scope: 'shared', active: 1 });
      const preview = await s.get('kim', url(`tickets/${String(theirs)}/macros/${String(macro)}`));
      expect(said(preview), preview.body).toBe('ok');
    });

    it('taking a colleague’s ticket and moving one to another team are the assign right’s', async () => {
      const id = await ticket();
      expect(said(await post('ana', `tickets/${String(id)}/take`))).toBe('ok');
      expect(said(await post('ben', `tickets/${String(id)}/take`))).toBe('409 DESK_ASSIGN_RIGHT');
      expect(String((await one('tickets', id))['assignee_id'])).toBe(String(agents['ana']));
      expect(said(await post('ben', `tickets/${String(id)}/team`, { team: String(otherTeam) }))).toBe('409 DESK_ASSIGN_RIGHT');
      expect((await one('tickets', id))['team_id']).toBe(String(team));
      // A free ticket, or one already theirs, is still theirs to take.
      const free = await ticket();
      expect(said(await post('ben', `tickets/${String(free)}/take`))).toBe('ok');
      expect(said(await post('ben', `tickets/${String(free)}/take`))).toBe('ok');
    });

    it('a saved reply’s preview fills nothing from a column the person sees masked', async () => {
      const id = await ticket();
      const macro = await insert('macros', { name: 'Named', body: 'Hi {{customer.first_name}}, about {{ticket.code}}', scope: 'shared', active: 1 });
      const mark = await overridesRepo(s.meta).create({ connectionId: s.connectionId, op: 'column.pii', tableName: s.t('tickets'), columnName: 'name', value: { masked: true, kind: 'name' }, origin: 'user' } as never);
      try {
        const preview = data<{ text: string; missing: string[] }>(await s.get('ana', url(`tickets/${String(id)}/macros/${String(macro)}`)));
        expect(preview.text).not.toContain('Marta');
        expect(preview.missing).toContain('customer.first_name');
        // The owner reads the column whole.
        expect(data<{ text: string }>(await s.get('owner', url(`tickets/${String(id)}/macros/${String(macro)}`))).text).toContain('Hi Marta');
      } finally {
        await overridesRepo(s.meta).delete(mark.id);
      }
    });

    it('an edit to the hours puts their version up', async () => {
      const hours = await insert('hours', { time_zone: 'UTC', version: 1 });
      expect(said(await s.change('owner', 'hours', hours, { time_zone: 'Europe/Berlin' }))).toBe('ok');
      await s.jobs({ except: ['email.send'] });
      expect(Number((await one('hours', hours))['version'])).toBe(2);
    });
  });
}

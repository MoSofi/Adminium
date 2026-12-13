// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DESK'S MERGE, ITS UNDO, A SPLIT AND A FOLLOW-UP, on SQLite, Postgres and
 * MySQL, through the server's own routes: each move refused where it must be,
 * every moved row written down and played back, the clocks stopped by a merge
 * running on after its undo from the minutes they had, a customer's mail
 * landing where the ticket it answers now is, and each ticket's links made
 * again. And who writes a desk's saved replies.
 */
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deskManifest, deskTables, STAFF_ROLE } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import { publicKeysRepo, publicScopesRepo, settingsRepo } from '@adminium/meta';

import { createDeskEraseLinks } from '../src/desk/erase-links.js';
import { createDeskIntake } from '../src/desk/intake.js';
import { appKeyOfTable } from '../src/leave/runtime.js';
import { createDeskMailWiring, type DeskMailWiring } from '../src/desk/mail/wiring.js';
import type { DeskTarget } from '../src/desk/mail/rows.js';
import { startRounds } from '../src/desk/state.js';
import { createMailReader, MAIL_WORKER_LIMITS, parseHere, type MailEventRef } from '../src/email/inbound/index.js';
import { addressKey } from '../src/public-api/claim-code.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const MIN = 60_000;
const BOX = 'help@hearth.example';
const MACROS = ['table:@macros:read', 'table:@macros:create', 'table:@macros:update', 'table:@macros:delete'];
/** An agent: replies, assigns, and edits saved replies under their table grants. */
const AGENT = { ...STAFF_ROLE, permissions: [...STAFF_ROLE.permissions, ...MACROS] };
/** A lead: merges, and manages the shared saved replies. */
const LEAD = { ...STAFF_ROLE, key: 'lead', name: 'Lead', permissions: [...STAFF_ROLE.permissions, ...MACROS, 'desk:@:merge', 'desk:@:macros'] };

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a desk's merge, undo, split and follow-up [${dialect}]`, () => {
    let s: WholeServer;
    let db: Kysely<SourceDatabase>;
    let mail: DeskMailWiring;
    let desk: DeskTarget & { key: string };
    let team = 0;
    let tag = 0;
    let other = 0;
    let serial = 0;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const rows = (ref: string, where = '1 = 1'): Promise<Record<string, unknown>[]> => s.rows(`SELECT * FROM ${real(ref)} WHERE ${where} ORDER BY id`);
    const one = async (ref: string, id: unknown): Promise<Record<string, unknown>> => (await rows(ref, `id = ${String(id)}`))[0]!;
    const on = (ref: string, id: unknown, more = '') => rows(ref, `ticket_id = '${String(id)}'${more === '' ? '' : ` AND ${more}`}`);
    const insert = async (ref: string, values: Record<string, unknown>): Promise<number> => {
      if (dialect === 'mysql') return Number((await db.insertInto(real(ref) as never).values(values as never).executeTakeFirstOrThrow()).insertId);
      return Number(((await db.insertInto(real(ref) as never).values(values as never).returning('id' as never).executeTakeFirstOrThrow()) as { id: unknown }).id);
    };
    const time = (ms: number): string => (dialect === 'mysql' ? new Date(ms).toISOString().slice(0, 19).replace('T', ' ') : new Date(ms).toISOString());
    const url = (path: string): string => `/api/v1/desk/${s.connectionId}/${encodeURIComponent(s.t('tickets'))}/${path}`;
    const post = (who: string, path: string, body: unknown = {}) => s.send(who, 'POST', url(path), body);
    const data = <T = Record<string, unknown>>(reply: { body: string }): T => (JSON.parse(reply.body) as { data: T }).data;
    const reason = (reply: { body: string }): unknown => (JSON.parse(reply.body) as { error?: { details?: { reason?: unknown } } }).error?.details?.reason;
    const clocks = async (id: number) => (await on('ticket_clocks', id)).map((row) => ({ name: row['name'], round: Number(row['round']), outcome: row['outcome'], used: Number(row['used_min']) }));
    const place = () => ({ connectionId: desk.connectionId, view: desk.view, tickets: desk.tickets, rule: desk.rule, db, dialect: desk.dialect });

    /** A ticket of a customer, with its first message, and its clocks running from `since`. */
    async function ticket(over: Record<string, unknown> = {}, since = Date.now() - 30 * MIN, clocksOf: readonly ('first' | 'next' | 'resolution')[] = ['first', 'resolution']): Promise<number> {
      serial += 1;
      const id = await insert('tickets', {
        code: `M-${String(5000 + serial)}`,
        subject: 'The kettle arrived cracked',
        body: 'It is cracked.',
        name: 'Marta Kovac',
        email: 'marta@lumen.example',
        customer_id: 'c-marta',
        state: 'open',
        customer_state: 'open',
        priority: 'normal',
        priority_rank: 2,
        team_id: String(team),
        thread_version: 1,
        epoch: 0,
        portal_open: 1,
        address_state: 'confirmed',
        created_at: time(since),
        ...over,
      });
      await insert('ticket_messages', { ticket_id: String(id), side: 'customer', body: 'It is cracked.', source: 'email', created_at: time(since) });
      await startRounds(place(), await one('tickets', id), clocksOf, since);
      return id;
    }

    /** A customer's mail from Marta, passing the sender check, to `to`, answering `inReplyTo` when given. */
    async function deliver(to: string, body: string, inReplyTo: string | null = null): Promise<Record<string, unknown>> {
      serial += 1;
      const raw = Buffer.from(
        [
          'Authentication-Results: mx.google.com; dkim=pass header.d=lumen.example; spf=pass smtp.mailfrom=marta@lumen.example; dmarc=pass (p=REJECT) header.from=lumen.example',
          'From: Marta <marta@lumen.example>',
          `To: ${to}`,
          'Subject: Re: The kettle arrived cracked',
          `Message-ID: <token.${String(serial)}@mail.lumen.example>`,
          ...(inReplyTo === null ? [] : [`In-Reply-To: ${inReplyTo}`]),
          'Date: Tue, 15 Dec 2026 10:02:11 +0100',
          'MIME-Version: 1.0',
          'Content-Type: text/plain; charset="UTF-8"',
          '',
          body,
        ].join('\r\n'),
      );
      const parsed = await parseHere(new Uint8Array(raw).buffer, MAIL_WORKER_LIMITS, false);
      if (!parsed.ok) throw new Error(parsed.reason);
      const reader = createMailReader({ trustRule: async () => ({ kind: 'authentication-results', authservIds: ['mx.google.com'] }), scrubScope: async () => ({ addresses: [BOX], hosts: [] }), parse: async () => parsed });
      const at = Date.now();
      const reading = await reader.reading({ raw, source: 'imap', account: 'acct-1', occurredAt: at, storedAt: at });
      const event: MailEventRef = { id: `ine_token_${String(serial)}`, source: 'imap', account: 'acct-1', kind: 'message' };
      expect(await mail.handler(reading, event)).toEqual({ outcome: 'processed' });
      const [landed] = await rows('ticket_messages', `inbound_event = '${event.id}'`);
      return landed!;
    }

    beforeAll(async () => {
      s = await wholeServer(dialect, deskManifest({ tables: deskTables(), roles: [AGENT, LEAD] }), { people: { ana: ['agent'], lou: ['lead'] }, smtp: true });
      db = (await s.manager.data(s.connectionId)).db as Kysely<SourceDatabase>;
      const reader = `desk:${s.connectionId}:${s.t('tickets')}`;
      mail = createDeskMailWiring({
        meta: s.meta,
        secret: TEST_SECRET,
        manager: s.manager,
        viewFor: (connectionId) => factsViewFor(s.meta, connectionId),
        mailboxes: { byAccount: async (account) => (account === 'acct-1' ? ({ reader, address: BOX, plusAddressing: 'yes' } as never) : null), list: async () => [{ reader, address: BOX, accountKey: 'acct-1' } as never] },
        addressSecret: addressKey(TEST_SECRET),
        ownAddresses: async () => [BOX],
      });
      desk = { ...(await mail.target(reader))!, key: reader };
      mail.joinIntake(createDeskIntake({ meta: s.meta, addressKey: (address) => mail.keys.addressKey(address) }));
      team = await insert('teams', { name: 'Kettles' });
      for (const name of ['ana', 'lou']) {
        const agent = await insert('agents', { user_id: s.ids[name], name: name[0]!.toUpperCase() + name.slice(1), active: 1 });
        await insert('team_members', { team_id: String(team), agent_id: String(agent) });
      }
      tag = await insert('tags', { name: 'Refund' });
      other = await insert('tags', { name: 'Damaged' });
      await insert('desk_settings', { per_person: 1, web_form_on: 1, reopen_days: 7, unconfirmed_days: 14, close_after_days: 7, business_name: 'Hearth' });
      await insert('sla_targets', { priority: 'normal', first_min: 60, next_min: 120, resolution_min: 480 });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('a merge is refused without the right, across two customers, into a closed request, into itself and while an address waits', async () => {
      const a = await ticket();
      const b = await ticket();
      expect(said(await post('ana', `tickets/${String(a)}/merge`, { into: String(b) }))).toBe('403 FORBIDDEN');
      expect(said(await post('lou', `tickets/${String(a)}/merge`, { into: String(a) }))).toBe('422 DESK_MERGE_SELF');
      const stranger = await ticket({ customer_id: 'c-pia', email: 'pia@lumen.example' });
      expect(said(await post('lou', `tickets/${String(a)}/merge`, { into: String(stranger) }))).toBe('409 DESK_TWO_CUSTOMERS');
      // With no customer on one, the address decides: another address is another person.
      const chat = await ticket({ customer_id: null, email: 'someone@else.example' });
      expect(said(await post('lou', `tickets/${String(chat)}/merge`, { into: String(a) }))).toBe('409 DESK_TWO_CUSTOMERS');
      const closed = await ticket({ state: 'closed', customer_state: 'closed' });
      expect(said(await post('lou', `tickets/${String(a)}/merge`, { into: String(closed) }))).toBe('409 DESK_TICKET_CLOSED');
      const pending = await ticket({ address_state: 'pending' });
      expect(said(await post('lou', `tickets/${String(pending)}/merge`, { into: String(a) }))).toBe('409 DESK_ADDRESS_PENDING');
      expect(said(await post('lou', `tickets/${String(a)}/merge`, { into: '999999' }))).toBe('404 NOT_FOUND');
      expect((await one('tickets', a))['merged_into']).toBeNull();
    });

    it('a merge moves the thread and writes down every row; a Cc stays; the merged clocks stop void, and the wait runs on where it went; the links are made again', async () => {
      const source = await ticket({ link_code: 'old-link-code-0001' });
      // The other ticket was answered: no reply round runs there.
      const into = await ticket({ state: 'waiting', customer_state: 'waiting' }, Date.now() - 90 * MIN, ['resolution']);
      const note = await insert('ticket_notes', { ticket_id: String(source), body: 'Called the courier.' });
      const [message] = await on('ticket_messages', source);
      await insert('ticket_files', { ticket_id: String(source), message_id: String(message!['id']), file_id: 'f-1', name: 'crack.jpg', type: 'image/jpeg', size: 100, scanned: 'clean' });
      await insert('ticket_tags', { ticket_id: String(source), tag_id: String(tag) });
      await insert('ticket_tags', { ticket_id: String(source), tag_id: String(other) });
      await insert('ticket_tags', { ticket_id: String(into), tag_id: String(other) });
      await insert('ticket_people', { ticket_id: String(source), address: 'partner@lumen.example', address_key: 'k-partner', state: 'kept' });
      const held = await insert('held_mail', { ticket_id: String(source), inbound_event: `ine_h_${String(serial)}`, reason: 'from-cc', address: 'partner@lumen.example', body: 'Me too.', state: 'held' });

      const merged = await post('lou', `tickets/${String(source)}/merge`, { into: String(into) });
      expect(said(merged), merged.body).toBe('ok');
      expect(data<{ moved: Record<string, number> }>(merged).moved).toEqual({ messages: 1, notes: 1, files: 1, ticketTags: 1, held: 1 });

      const gone = await one('tickets', source);
      expect(String(gone['merged_into'])).toBe(String(into));
      expect(Number(gone['portal_open'])).toBe(0);
      expect(Number(gone['thread_version'])).toBe(2);
      // Its personal link was made again; its reply tokens stay good, and follow the merge.
      expect(gone['link_code']).not.toBe('old-link-code-0001');
      expect(Number(gone['epoch'])).toBe(0);
      const there = await one('tickets', into);
      // Waiting on the customer, it takes their open question: it is theirs to answer again.
      expect(there['state']).toBe('open');
      expect(Number(there['thread_version'])).toBe(2);
      expect(Number(there['epoch'])).toBe(0);

      const moved = await on('ticket_messages', into);
      expect(moved.map((row) => row['merged_from'] ?? null).sort()).toEqual([String(source), null]);
      expect((await one('ticket_notes', note))['ticket_id']).toBe(String(into));
      expect((await on('ticket_files', into)).length).toBe(1);
      // The tag the other ticket had already stays where it was; the Cc is never carried across.
      expect((await on('ticket_tags', into)).map((row) => String(row['tag_id'])).sort()).toEqual([String(other), String(tag)].sort());
      expect((await on('ticket_tags', source)).map((row) => String(row['tag_id']))).toEqual([String(other)]);
      expect((await on('ticket_people', source)).length).toBe(1);
      expect((await on('ticket_people', into)).length).toBe(0);
      expect((await one('held_mail', held))['ticket_id']).toBe(String(into));
      expect((await rows('ticket_merge_moves', `from_ticket = '${String(source)}'`)).length).toBe(1 + 1 + 1 + 1 + 1 + 2);

      expect((await clocks(source)).map((row) => [row.name, row.outcome])).toEqual([
        ['first', 'void'],
        ['resolution', 'void'],
      ]);
      // The customer waited for an answer on the merged ticket: they wait for one here.
      expect((await clocks(into)).map((row) => [row.name, row.outcome])).toEqual([
        ['resolution', 'running'],
        ['next', 'running'],
      ]);
      expect((await on('ticket_events', source, `kind = 'merged'`)).length).toBe(1);
      expect((await on('ticket_events', into, `kind = 'merged'`)).length).toBe(1);
      // Nothing more is done on the merged ticket: its work is on the other.
      expect(said(await post('ana', `tickets/${String(source)}/notes`, { body: 'Late note.' }))).toBe('409 DESK_TICKET_MERGED');
    });

    it('a customer’s reply to the merged ticket threads to where it went, and goes home with the undo; what was written there since stays', async () => {
      const source = await ticket();
      const into = await ticket();
      const ours = `<edm.merge${String(serial)}@desk.test>`;
      await insert('ticket_messages', { ticket_id: String(source), side: 'agent', body: 'Is it the lid?', source: 'staff', message_id: ours, message_id_key: await mail.keys.messageKey(ours), delivery: 'sent', created_at: time(Date.now() - 20 * MIN) });
      expect(said(await post('lou', `tickets/${String(source)}/merge`, { into: String(into) }))).toBe('ok');

      const raw = Buffer.from(
        [
          'Authentication-Results: mx.google.com; dkim=pass header.d=lumen.example; spf=pass smtp.mailfrom=marta@lumen.example; dmarc=pass (p=REJECT) header.from=lumen.example',
          'From: Marta <marta@lumen.example>',
          `To: ${BOX}`,
          'Subject: Re: The kettle arrived cracked',
          `Message-ID: <answer.${String(serial)}@mail.lumen.example>`,
          `In-Reply-To: ${ours}`,
          'Date: Tue, 15 Dec 2026 10:02:11 +0100',
          'MIME-Version: 1.0',
          'Content-Type: text/plain; charset="UTF-8"',
          '',
          'Yes, the lid.',
        ].join('\r\n'),
      );
      const answer = await parseHere(new Uint8Array(raw).buffer, MAIL_WORKER_LIMITS, false);
      if (!answer.ok) throw new Error(answer.reason);
      const reader = createMailReader({ trustRule: async () => ({ kind: 'authentication-results', authservIds: ['mx.google.com'] }), scrubScope: async () => ({ addresses: [BOX], hosts: [] }), parse: async () => answer });
      const at = Date.now();
      const reading = await reader.reading({ raw, source: 'imap', account: 'acct-1', occurredAt: at, storedAt: at });
      const event: MailEventRef = { id: `ine_merge_${String(at)}`, source: 'imap', account: 'acct-1', kind: 'message' };
      expect(await mail.handler(reading, event)).toEqual({ outcome: 'processed' });
      const [landed] = await rows('ticket_messages', `inbound_event = '${event.id}'`);
      expect(landed).toMatchObject({ ticket_id: String(into), merged_from: String(source) });
      // Written on the other ticket itself since: it stays there.
      await insert('ticket_notes', { ticket_id: String(into), body: 'Ordered a lid.' });
      await insert('ticket_messages', { ticket_id: String(into), side: 'agent', body: 'A lid is on its way.', source: 'staff', created_at: time(Date.now() + MIN) });

      const undone = await post('lou', `tickets/${String(source)}/unmerge`);
      expect(said(undone), undone.body).toBe('ok');
      expect(data<{ stayed: number }>(undone).stayed).toBe(1);
      expect((await one('tickets', source))['merged_into']).toBeNull();
      expect(Number((await one('tickets', source))['portal_open'])).toBe(1);
      expect((await one('ticket_messages', landed!['id']))).toMatchObject({ ticket_id: String(source), merged_from: null });
      expect((await on('ticket_messages', source)).length).toBe(3);
      expect((await on('ticket_messages', into)).length).toBe(2);
      expect((await on('ticket_notes', into)).length).toBe(1);
      expect((await rows('ticket_merge_moves', `from_ticket = '${String(source)}'`)).length).toBe(0);
      expect(Number((await one('tickets', source))['epoch'])).toBe(0);
      expect((await on('ticket_events', source, `kind = 'unmerged'`)).length).toBe(1);
      expect(said(await post('lou', `tickets/${String(source)}/unmerge`))).toBe('409 DESK_NOT_MERGED');
    });

    it('a reply carrying only the old token follows the merge to where the ticket went, and comes home with the undo', async () => {
      const source = await ticket();
      const into = await ticket();
      const token = await mail.keys.replyAddress({ desk: desk.key, ticket: String(source), epoch: 0, mailbox: BOX });
      expect(token).not.toBeNull();
      expect(await deliver(token!, 'Before the merge.')).toMatchObject({ ticket_id: String(source), merged_from: null });

      expect(said(await post('lou', `tickets/${String(source)}/merge`, { into: String(into) }))).toBe('ok');
      expect(Number((await one('tickets', source))['epoch'])).toBe(0);
      const merged = await deliver(token!, 'While merged.');
      expect(merged).toMatchObject({ ticket_id: String(into), merged_from: String(source) });
      // No stray ticket was opened for it.
      expect(await rows('tickets', `subject = 'Re: The kettle arrived cracked'`)).toEqual([]);

      expect(said(await post('lou', `tickets/${String(source)}/unmerge`))).toBe('ok');
      expect((await one('ticket_messages', merged['id']))).toMatchObject({ ticket_id: String(source), merged_from: null });
      expect(await deliver(token!, 'After the undo.')).toMatchObject({ ticket_id: String(source), merged_from: null });
      // The other ticket's own token was never touched either.
      const theirs = await mail.keys.replyAddress({ desk: desk.key, ticket: String(into), epoch: 0, mailbox: BOX });
      expect(await deliver(theirs!, 'To the other one.')).toMatchObject({ ticket_id: String(into) });
    });

    it('an erase writes the history line, and a merge of an erased ticket is never undone, whatever its link says', async () => {
      const source = await ticket();
      const into = await ticket();
      expect(said(await post('lou', `tickets/${String(source)}/merge`, { into: String(into) }))).toBe('ok');
      const erase = createDeskEraseLinks({ viewFor: (connectionId) => factsViewFor(s.meta, connectionId), target: (key) => mail.target(key), links: mail.links });
      expect(await erase.onErased([{ connectionId: s.connectionId, table: desk.tickets.id, key: String(source) }], Date.now())).toBe(1);
      expect((await on('ticket_events', source, `kind = 'erased'`)).length).toBe(1);
      expect(Number((await one('tickets', source))['link_stopped'])).toBe(1);
      // The line alone refuses it.
      await db.updateTable(real('tickets') as never).set({ link_stopped: 0 } as never).where('id' as never, '=', source as never).execute();
      const refused = await post('lou', `tickets/${String(source)}/unmerge`);
      expect(said(refused)).toBe('409 DESK_UNDO_REFUSED');
      expect(reason(refused)).toBe('erased');
    });

    it('ask them to confirm: the confirm mail to an address nothing proved, once in ten minutes; the press joins the customer and starts a chat ticket’s clocks', async () => {
      const chat = await ticket({ customer_id: null, address_state: 'unverified', source: 'chat', portal_open: 0, email: 'jamie@guest.example', name: 'Jamie' }, Date.now() - 5 * MIN, []);
      const proved = await ticket();
      // Nothing to send it with yet: no customer side.
      expect(said(await post('ana', `tickets/${String(chat)}/confirm-ask`))).toBe('409 DESK_MAIL_UNAVAILABLE');
      const scope = await publicScopesRepo(s.meta).create({ connectionId: s.connectionId, side: 'customer', name: 'portal', timezone: 'Europe/Berlin', document: '{}' });
      const app = (await appKeyOfTable(s.meta, s.connectionId, desk.tickets.id))!;
      const key = await publicKeysRepo(s.meta).create({ name: 'portal', prefix: 'adm_pub_deskask', tokenHash: 'adm_pub_deskask'.padEnd(64, 'p'), tokenEncrypted: 'sealed', scopeId: scope.id, side: 'customer', appKey: app });
      await settingsRepo(s.meta).set('system.publicOrigin', 'https://help.hearth.example', { updatedBy: null });

      expect(said(await post('ana', `tickets/${String(proved)}/confirm-ask`))).toBe('409 DESK_ADDRESS_CONFIRMED');
      const asked = await post('ana', `tickets/${String(chat)}/confirm-ask`);
      expect(said(asked), asked.body).toBe('ok');
      expect(data<{ againAt: number }>(asked).againAt).toBeGreaterThan(Date.now());
      const sent = await s.meta.db.selectFrom('adminium_jobs').select(['id']).where('dedupeKey', '=', `desk-confirm:${s.connectionId}:${desk.tickets.id}:${String(chat)}`).execute();
      expect(sent).toHaveLength(1);
      const history = await on('ticket_events', chat, `kind = 'link'`);
      expect(history).toHaveLength(1);
      expect(String(history[0]!['by_user_id'])).toBe(s.ids['ana']);
      // A second press within ten minutes sends nothing more.
      expect(said(await post('ana', `tickets/${String(chat)}/confirm-ask`))).toBe('409 DESK_ASKED_JUST_NOW');
      // Pressed twice at once on another: one mail, one line, the other press told it went just now.
      const twice = await ticket({ customer_id: null, address_state: 'unverified', source: 'chat', portal_open: 0, email: 'robin@guest.example', name: 'Robin' }, Date.now() - 5 * MIN, []);
      const presses = await Promise.all([post('ana', `tickets/${String(twice)}/confirm-ask`), post('lou', `tickets/${String(twice)}/confirm-ask`)]);
      expect(presses.map((one) => said(one)).sort()).toEqual(['409 DESK_ASKED_JUST_NOW', 'ok']);
      expect(await on('ticket_events', twice, `kind = 'link'`)).toHaveLength(1);
      expect(await s.meta.db.selectFrom('adminium_jobs').select(['id']).where('dedupeKey', '=', `desk-confirm:${s.connectionId}:${desk.tickets.id}:${String(twice)}`).execute()).toHaveLength(1);

      // The press: the address is proved, the ticket joins its customer and their portal, and its clocks start.
      const token = (await mail.links.startConfirm(desk, { keyId: key.id, ticketId: String(chat), at: Date.now() }))!;
      expect(await mail.links.takeConfirm((one) => mail.target(one), { keyId: key.id, token, at: Date.now() })).toBe('confirmed');
      const now = await one('tickets', chat);
      expect(now['address_state']).toBe('confirmed');
      expect(now['customer_id']).not.toBeNull();
      expect(Number(now['portal_open'])).toBe(1);
      expect((await clocks(chat)).map((row) => [row.name, row.outcome]).sort()).toEqual([
        ['first', 'running'],
        ['resolution', 'running'],
      ]);
      expect(said(await post('ana', `tickets/${String(chat)}/confirm-ask`))).toBe('409 DESK_ADDRESS_CONFIRMED');
    });

    it('a merge of more than one page of moves is undone whole', async () => {
      const source = await ticket();
      const into = await ticket();
      // 5,200 moves in all, though no one table holds more than a merge moves.
      const many = (ref: string, count: number, row: (n: number) => Record<string, unknown>) => {
        const values = Array.from({ length: count }, (_, n) => row(n));
        return (async () => {
          for (let at = 0; at < values.length; at += 400) await db.insertInto(real(ref) as never).values(values.slice(at, at + 400) as never).execute();
        })();
      };
      await many('ticket_messages', 2600, (n) => ({ ticket_id: String(source), side: 'customer', body: `Line ${String(n)}`, source: 'email', created_at: time(Date.now() - 20 * MIN) }));
      await many('ticket_notes', 2600, (n) => ({ ticket_id: String(source), body: `Note ${String(n)}` }));
      const merged = await post('lou', `tickets/${String(source)}/merge`, { into: String(into) });
      expect(said(merged), merged.body).toBe('ok');
      expect((await rows('ticket_merge_moves', `from_ticket = '${String(source)}'`)).length).toBeGreaterThan(5000);
      const undone = await post('lou', `tickets/${String(source)}/unmerge`);
      expect(said(undone), undone.body).toBe('ok');
      expect((await on('ticket_messages', source)).length).toBe(2601);
      expect((await on('ticket_notes', source)).length).toBe(2600);
      expect((await on('ticket_messages', into)).length).toBe(1);
      expect(await rows('ticket_merge_moves', `from_ticket = '${String(source)}'`)).toEqual([]);
    }, 240_000);

    it('a ticket marked as spam is merged, split, followed up, asked or undone by nobody', async () => {
      const spam = await ticket({ spam_at: time(Date.now()) });
      const open = await ticket();
      const closed = await ticket({ state: 'closed', spam_at: time(Date.now()) });
      const [first] = await on('ticket_messages', spam);
      for (const [path, body] of [
        [`tickets/${String(spam)}/merge`, { into: String(open) }],
        [`tickets/${String(open)}/merge`, { into: String(spam) }],
        [`tickets/${String(spam)}/split`, { messages: [String(first!['id'])] }],
        [`tickets/${String(closed)}/follow-up`, {}],
        [`tickets/${String(spam)}/confirm-ask`, {}],
      ] as const) {
        expect(said(await post('lou', path, body)), path).toBe('409 DESK_TICKET_SPAM');
      }
      // Merged first, then marked: the undo waits until it is let back in.
      const source = await ticket();
      expect(said(await post('lou', `tickets/${String(source)}/merge`, { into: String(open) }))).toBe('ok');
      await db.updateTable(real('tickets') as never).set({ spam_at: time(Date.now()) } as never).where('id' as never, '=', open as never).execute();
      expect(said(await post('lou', `tickets/${String(source)}/unmerge`))).toBe('409 DESK_TICKET_SPAM');
      await db.updateTable(real('tickets') as never).set({ spam_at: null } as never).where('id' as never, '=', open as never).execute();
      expect(said(await post('lou', `tickets/${String(source)}/unmerge`))).toBe('ok');
    });

    it('an undo runs each stopped round on in a new one, from the minutes it had; a stopped round keeps its result', async () => {
      const source = await ticket({}, Date.now() - 45 * MIN);
      const into = await ticket();
      expect(said(await post('lou', `tickets/${String(source)}/merge`, { into: String(into) }))).toBe('ok');
      const stopped = await clocks(source);
      expect(stopped.every((row) => row.outcome === 'void')).toBe(true);
      expect(said(await post('lou', `tickets/${String(source)}/unmerge`))).toBe('ok');
      const after = await clocks(source);
      expect(after.filter((row) => row.outcome === 'void').map((row) => [row.name, row.round, row.used])).toEqual(stopped.map((row) => [row.name, row.round, row.used]));
      const runs = after.filter((row) => row.outcome === 'running');
      expect(runs.map((row) => [row.name, row.round]).sort()).toEqual([
        ['first', 2],
        ['resolution', 2],
      ]);
      for (const row of runs) expect(row.used).toBe(stopped.find((was) => was.name === row.name)!.used);
    });

    it('an undo is refused once the ticket it went into was split or merged again', async () => {
      const source = await ticket();
      const into = await ticket();
      const third = await ticket();
      expect(said(await post('lou', `tickets/${String(source)}/merge`, { into: String(into) }))).toBe('ok');
      expect(said(await post('lou', `tickets/${String(into)}/merge`, { into: String(third) }))).toBe('ok');
      const refused = await post('lou', `tickets/${String(source)}/unmerge`);
      expect(said(refused)).toBe('409 DESK_UNDO_REFUSED');
      expect(reason(refused)).toBe('merged-again');
      expect(said(await post('lou', `tickets/${String(into)}/unmerge`))).toBe('ok');
      const [first] = await on('ticket_messages', into);
      expect(said(await post('lou', `tickets/${String(into)}/split`, { messages: [String(first!['id'])] }))).toBe('ok');
      const split = await post('lou', `tickets/${String(source)}/unmerge`);
      expect(said(split)).toBe('409 DESK_UNDO_REFUSED');
      expect(reason(split)).toBe('split');
    });

    it('a split moves messages and their files to a new ticket of the same customer, with its own clocks; at least one stays', async () => {
      const id = await ticket({}, Date.now() - 60 * MIN);
      const answer = await insert('ticket_messages', { ticket_id: String(id), side: 'agent', body: 'Sending a new one.', source: 'staff', created_at: time(Date.now() - 50 * MIN) });
      const later = await insert('ticket_messages', { ticket_id: String(id), side: 'customer', body: 'Also, my toaster.', source: 'email', created_at: time(Date.now() - 10 * MIN) });
      await insert('ticket_files', { ticket_id: String(id), message_id: String(later), file_id: 'f-2', name: 'toaster.jpg', type: 'image/jpeg', size: 100, scanned: 'clean' });
      const [first] = await on('ticket_messages', id);
      expect(said(await post('ana', `tickets/${String(id)}/split`, { messages: [String(later)] }))).toBe('403 FORBIDDEN');
      expect(said(await post('lou', `tickets/${String(id)}/split`, { messages: [String(first!['id']), String(answer), String(later)] }))).toBe('422 DESK_SPLIT_ALL');
      const stranger = await ticket();
      const [theirs] = await on('ticket_messages', stranger);
      expect(said(await post('lou', `tickets/${String(id)}/split`, { messages: [String(theirs!['id'])] }))).toBe('422 VALIDATION_FAILED');

      const split = await post('lou', `tickets/${String(id)}/split`, { messages: [String(later)], subject: 'The toaster' });
      expect(said(split), split.body).toBe('ok');
      const made = data<{ ticket: string; code: string | null; created: boolean }>(split);
      expect(made.code).toMatch(/^T-\d+$/);
      const fresh = await one('tickets', made.ticket);
      expect(fresh).toMatchObject({ subject: 'The toaster', email: 'marta@lumen.example', customer_id: 'c-marta', team_id: String(team), state: 'new', address_state: 'confirmed' });
      expect((await on('ticket_messages', made.ticket)).map((row) => String(row['id']))).toEqual([String(later)]);
      expect((await on('ticket_files', made.ticket)).length).toBe(1);
      expect((await on('ticket_messages', id)).length).toBe(2);
      expect((await clocks(Number(made.ticket))).map((row) => [row.name, row.outcome]).sort()).toEqual([
        ['first', 'running'],
        ['resolution', 'running'],
      ]);
      const left = await one('tickets', id);
      expect(Number(left['thread_version'])).toBe(2);
      expect(Number(left['epoch'])).toBe(1);
      expect((await on('ticket_events', id, `kind = 'split'`)).length).toBe(1);
    });

    it('a closed request is followed up once, by a person, as their open ticket with no clock; one still open is answered instead', async () => {
      const open = await ticket();
      expect(said(await post('ana', `tickets/${String(open)}/follow-up`))).toBe('409 DESK_NOT_CLOSED');
      const closed = await ticket({ state: 'closed', customer_state: 'closed' });
      const followed = await post('ana', `tickets/${String(closed)}/follow-up`, { subject: 'About your kettle' });
      expect(said(followed), followed.body).toBe('ok');
      const made = data<{ ticket: string; code: string | null; created: boolean }>(followed);
      expect(made.created).toBe(true);
      const fresh = await one('tickets', made.ticket);
      expect(fresh).toMatchObject({ follow_up_of: String(closed), state: 'open', subject: 'About your kettle', source: 'staff', email: 'marta@lumen.example' });
      expect(Number(fresh['thread_version'])).toBe(0);
      expect((await clocks(Number(made.ticket))).length).toBe(0);
      expect((await on('ticket_events', closed, `kind = 'follow_up'`)).length).toBe(1);
      const again = await post('ana', `tickets/${String(closed)}/follow-up`);
      expect(data<{ ticket: string; created: boolean }>(again)).toEqual({ ticket: made.ticket, code: made.code, created: false });
      // Its first message is the person's own.
      expect(said(await post('ana', `tickets/${made.ticket}/reply`, { body: 'Is the new one working?', version: 0 }))).toBe('ok');
    });

    it('a shared saved reply is the macros right’s; a personal one is its owner’s', async () => {
      const shared = await s.make('ana', 'macros', { name: 'Thanks', body: 'Thanks!', scope: 'shared' });
      expect(said(shared)).toBe('403 FORBIDDEN');
      expect(reason(shared)).toBe('NO_DESK_MACROS_ACCESS');
      const mine = await s.make('ana', 'macros', { name: 'Mine', body: 'Hello', scope: 'personal' });
      expect(mine.statusCode, mine.body).toBe(201);
      const minePk = (mine.json() as { data: { id: unknown } }).data.id;
      expect((await one('macros', minePk))['owner_user_id']).toBe(s.ids['ana']);
      expect(said(await s.change('ana', 'macros', minePk, { body: 'Hello there' }))).toBe('ok');
      expect(said(await s.change('ana', 'macros', minePk, { scope: 'shared' }))).toBe('403 FORBIDDEN');
      const lead = await s.make('lou', 'macros', { name: 'Refund', body: 'Refunded.', scope: 'shared' });
      expect(lead.statusCode, lead.body).toBe(201);
      const leadPk = (lead.json() as { data: { id: unknown } }).data.id;
      expect(said(await s.change('ana', 'macros', leadPk, { body: 'Changed' }))).toBe('403 FORBIDDEN');
      expect(said(await s.send('ana', 'DELETE', `/api/v1/data/${s.connectionId}/${s.t('macros')}/${String(leadPk)}?confirm=true`))).toBe('403 FORBIDDEN');
      expect(said(await s.change('lou', 'macros', minePk, { body: 'Tidied' }))).toBe('ok');
      expect(said(await s.change('owner', 'macros', leadPk, { body: 'By the owner' }))).toBe('ok');
      expect(said(await s.send('lou', 'DELETE', `/api/v1/data/${s.connectionId}/${s.t('macros')}/${String(leadPk)}?confirm=true`))).toBe('ok');
      expect((await rows('macros', `id = ${String(leadPk)}`)).length).toBe(0);
    });
  });
}

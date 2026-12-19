// SPDX-License-Identifier: MIT
/**
 * THE DESK'S INTAKE, on SQLite, Postgres and MySQL: a received mail opens a
 * ticket (its customer, its code, its route, its next person, its clocks),
 * joins one (Waiting and Solved come back to Open, the address is confirmed,
 * Cc's join), follows up a closed one, or is held; a web form's guest waits on
 * its press; a person who leaves hands their tickets back; Super Admin holds
 * every desk right.
 *
 * Every mail here is written for the test, in the shapes real mail comes in.
 */
import { publicKeysRepo, publicScopesRepo, usersRepo } from '@adminium/meta';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { DESK_RIGHTS } from '@adminium/manifest';
import { deskManifest } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import { createDeskIntake, type DeskIntakeVerb, type DeskTicketChange } from '../src/desk/intake.js';
import { createDeskMailWiring, type DeskMailWiring } from '../src/desk/mail/wiring.js';
import { mintMessageId } from '../src/desk/mail/keys.js';
import type { DeskTarget } from '../src/desk/mail/rows.js';
import { moveTicketState } from '../src/desk/state.js';
import { createMailReader, MAIL_WORKER_LIMITS, parseHere, type MailEventRef, type MailReading, type MailTrustRule } from '../src/email/inbound/index.js';
import { addressKey } from '../src/public-api/claim-code.js';
import { appDeskPermission } from '../src/rbac/permissions.js';
import { emptyPermissionSet, permissionSetAllows } from '../src/rbac/resolver.js';
import { stopAccount } from '../src/rbac/stop-account.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

const T0 = Date.parse('2026-12-15T09:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const BOX = 'help@hearth.example';
const GMAIL: MailTrustRule = { kind: 'authentication-results', authservIds: ['mx.google.com'] };
const crlf = (lines: readonly string[]): Buffer => Buffer.from(lines.join('\r\n'), 'utf8');

async function read(raw: Buffer, rule: MailTrustRule = GMAIL, receivedAt = T0): Promise<MailReading> {
  const answer = await parseHere(new Uint8Array(raw).buffer, MAIL_WORKER_LIMITS, false);
  if (!answer.ok) throw new Error(answer.reason);
  const reader = createMailReader({ trustRule: async () => rule, scrubScope: async () => ({ addresses: [BOX], hosts: ['help.hearth.example'] }), parse: async () => answer });
  return reader.reading({ raw, source: 'imap', account: 'acct-1', occurredAt: receivedAt, storedAt: receivedAt + 60_000 });
}

/** A customer's mail, as Gmail would hand it on. */
function customerMail(opts: { from?: string; cc?: string[]; id: string; subject?: string; inReplyTo?: string; body?: string; pass?: boolean }): Buffer {
  const from = opts.from ?? 'marta.kovac@lumen.example';
  const domain = from.slice(from.indexOf('@') + 1);
  return crlf([
    ...(opts.pass === false ? [] : [`Authentication-Results: mx.google.com; dkim=pass header.d=${domain}; spf=pass smtp.mailfrom=${from}; dmarc=pass (p=REJECT) header.from=${domain}`]),
    `Return-Path: <${from}>`,
    `From: Marta Kovac <${from}>`,
    `To: ${BOX}`,
    ...(opts.cc === undefined ? [] : [`Cc: ${opts.cc.join(', ')}`]),
    `Subject: ${opts.subject ?? 'The kettle arrived cracked'}`,
    `Message-ID: ${opts.id}`,
    ...(opts.inReplyTo === undefined ? [] : [`In-Reply-To: ${opts.inReplyTo}`, `References: ${opts.inReplyTo}`]),
    'Date: Tue, 15 Dec 2026 10:02:11 +0100',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    opts.body ?? 'Hi, the kettle came with a crack down the side. Can you send a new one?',
    '',
    'Marta',
    '',
    '> On Mon, Hearth Support wrote:',
    '> We are sorry to hear that.',
  ]);
}

let serial = 0;
const event = (): MailEventRef => ({ id: `ine_${(serial += 1).toString(36)}_${Math.random().toString(36).slice(2, 8)}`, source: 'imap', account: 'acct-1', kind: 'message' });
const mid = (): string => `<${(serial += 1).toString(36)}.${Math.random().toString(36).slice(2)}@mail.lumen.example>`;

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the desk's intake [${dialect}]`, () => {
    let s: WholeServer;
    let db: Kysely<SourceDatabase>;
    let mail: DeskMailWiring;
    let intake: DeskIntakeVerb;
    let desk: DeskTarget & { key: string };
    let clock = T0;
    const announced: DeskTicketChange[] = [];
    const acknowledged: string[] = [];
    const logged: { level: string; fields: Record<string, unknown>; message: string }[] = [];
    const agents: Record<string, number> = {};
    let team = 0;
    let urgentTag = 0;
    let keyId = '';
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const time = (ms: number): string => (dialect === 'mysql' ? new Date(ms).toISOString().slice(0, 19).replace('T', ' ') : new Date(ms).toISOString());
    const rows = (ref: string, where = '1 = 1'): Promise<Record<string, unknown>[]> => s.rows(`SELECT * FROM ${real(ref)} WHERE ${where} ORDER BY id`);
    const one = async (ref: string, id: unknown): Promise<Record<string, unknown>> => (await rows(ref, `id = ${String(id)}`))[0]!;
    // A row the test writes takes the key its database gives it: the door's own rows are made between them.
    const insert = async (ref: string, values: Record<string, unknown>): Promise<number> => {
      if (dialect === 'mysql') return Number((await db.insertInto(real(ref) as never).values(values as never).executeTakeFirstOrThrow()).insertId);
      return Number(((await db.insertInto(real(ref) as never).values(values as never).returning('id' as never).executeTakeFirstOrThrow()) as { id: unknown }).id);
    };
    const handle = async (raw: Buffer, at = clock) => {
      const reading = await read(raw, GMAIL, at);
      return mail.handler(reading, event());
    };
    const newest = async (): Promise<Record<string, unknown>> => (await rows('tickets')).at(-1)!;
    const kinds = async (ticket: unknown): Promise<string[]> => (await rows('ticket_events', `ticket_id = '${String(ticket)}'`)).map((row) => String(row['kind']));

    beforeAll(async () => {
      s = await wholeServer(dialect, deskManifest(), { people: { ana: ['agent'], ben: ['agent'], cleo: ['agent'] } });
      db = (await s.manager.data(s.connectionId)).db as Kysely<SourceDatabase>;
      const reader = `desk:${s.connectionId}:${s.t('tickets')}`;
      mail = createDeskMailWiring({
        meta: s.meta,
        secret: 'a-test-secret-of-some-length-0123456789',
        manager: s.manager,
        viewFor: (connectionId) => factsViewFor(s.meta, connectionId),
        mailboxes: {
          byAccount: async (account) => (account === 'acct-1' ? ({ reader, address: BOX, plusAddressing: 'yes' } as never) : null),
          list: async () => [{ reader, address: BOX } as never],
        },
        addressSecret: addressKey('a-test-secret-of-some-length-0123456789'),
        ownAddresses: async () => [BOX],
        now: () => clock,
      });
      intake = createDeskIntake({
        meta: s.meta,
        addressKey: (address) => mail.keys.addressKey(address),
        announce: async (change) => void announced.push(change),
        acknowledge: () => async ({ ticketId }) => void acknowledged.push(ticketId),
        log: { warn: (fields, message) => void logged.push({ level: 'warn', fields, message }), error: (fields, message) => void logged.push({ level: 'error', fields, message }) },
        now: () => clock,
      });
      mail.joinIntake(intake);
      desk = { ...(await mail.target(reader))!, key: reader };
      const scope = await publicScopesRepo(s.meta).create({ connectionId: s.connectionId, side: 'customer', name: 'help', timezone: 'Europe/Berlin', document: '{}' });
      keyId = (await publicKeysRepo(s.meta).create({ name: 'help', prefix: 'adm_pub_deskintake', tokenHash: 'adm_pub_deskintake'.padEnd(64, 'h'), tokenEncrypted: 'sealed', scopeId: scope.id, side: 'customer' })).id;

      // The desk's own rows: one team of three, an inbox at the support address, targets, and two rules.
      team = await insert('teams', { name: 'Kettles' });
      for (const [order, name] of ['ana', 'ben', 'cleo'].entries()) {
        agents[name] = await insert('agents', { user_id: s.ids[name], name, active: 1 });
        await insert('team_members', { team_id: String(team), agent_id: String(agents[name]) });
        void order;
      }
      const inbox = await insert('inboxes', { name: 'Help', address: BOX, team_id: String(team), priority: 'normal' });
      urgentTag = await insert('tags', { name: 'Refund' });
      await insert('desk_settings', { per_person: 1, web_form_on: 1, reopen_days: 7, unconfirmed_days: 14 });
      for (const priority of ['normal', 'urgent']) await insert('sla_targets', { priority, first_min: 60, next_min: 120, resolution_min: 480 });
      await insert('routing_rules', { position: 1, active: 1, when_match: JSON.stringify([{ field: 'inbox', op: 'is', value: String(inbox) }]), then_spread: 1 });
      await insert('routing_rules', { position: 2, active: 1, when_match: JSON.stringify([{ field: 'subject', op: 'contains', value: 'refund' }]), then_priority: 'urgent', then_tag_id: String(urgentTag) });
      // A rule nobody can read is skipped, and says so on the ticket.
      await insert('routing_rules', { position: 3, active: 1, when_match: JSON.stringify([{ field: 'subject', op: 'sounds_like', value: 'kettle' }]), then_priority: 'low' });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });
    beforeEach(() => {
      announced.length = 0;
      acknowledged.length = 0;
      clock += 60_000;
    });

    it('a new mail opens a ticket: its customer, its code, its route, its next person and its clocks', async () => {
      expect(await handle(customerMail({ id: mid(), subject: 'A refund for the cracked kettle' }))).toEqual({ outcome: 'processed' });
      const ticket = await newest();
      expect(String(ticket['code'])).toMatch(/^T-\d+$/);
      expect(ticket).toMatchObject({ state: 'new', customer_state: 'new', priority: 'urgent', source: 'email', address_state: 'confirmed' });
      expect(Number(ticket['priority_rank'])).toBe(0);
      expect(String(ticket['team_id'])).toBe(String(team));
      expect(ticket['assignee_id']).not.toBeNull();
      expect(ticket['assigned_at']).not.toBeNull();
      expect(ticket['customer_id']).not.toBeNull();
      // The customer is found by their address's digest, never its text.
      const [email] = await rows('customer_emails', `customer_id = '${String(ticket['customer_id'])}'`);
      expect(email).toMatchObject({ state: 'confirmed', address: 'marta.kovac@lumen.example' });
      const [message] = await rows('ticket_messages', `ticket_id = '${String(ticket['id'])}'`);
      expect(message!['side']).toBe('customer');
      expect(String(message!['body'])).not.toContain('We are sorry');
      // The whole text, before its quoted history was cut, for "Full original".
      expect(String(message!['full_text'])).toContain('We are sorry');
      expect(await kinds(ticket['id'])).toEqual(['created', 'tagged', 'assigned']);
      const created = (await rows('ticket_events', `ticket_id = '${String(ticket['id'])}' AND kind = 'created'`))[0]!;
      expect(JSON.stringify(created['data'])).toContain('skipped');
      expect((await rows('ticket_tags', `ticket_id = '${String(ticket['id'])}'`)).map((row) => String(row['tag_id']))).toEqual([String(urgentTag)]);
      const clocks = await rows('ticket_clocks', `ticket_id = '${String(ticket['id'])}'`);
      expect(clocks.map((row) => row['name']).sort()).toEqual(['first', 'resolution']);
      expect(announced.map((change) => change.action)).toEqual(['create']);
      expect(acknowledged).toEqual([String(ticket['id'])]);
    });

    it('the same mail read twice writes nothing more', async () => {
      const raw = customerMail({ id: mid(), subject: 'Twice' });
      const reading = await read(raw);
      const same = event();
      await mail.handler(reading, same);
      const before = (await rows('tickets')).length;
      // Read again under the same event (a worker that stopped after its commit).
      await intake.take({ desk, inbox: { reader: desk.key, address: BOX, replyAddressing: 'plain' }, event: same, reading, decision: { act: 'new', acknowledge: false, addressState: 'confirmed', staleToken: false, cc: { keep: [], pending: [], dropped: 0 } }, keys: { from: null, messageId: null, dedupe: 'x' } });
      expect((await rows('tickets')).length).toBe(before);
    });

    it('the next person is the one with fewest open tickets, then the one who waited longest', async () => {
      // Every ticket so far is open with somebody; three more go to three different people.
      for (const ticket of await rows('tickets')) await db.updateTable(real('tickets') as never).set({ state: 'solved', customer_state: 'solved', solved_at: time(clock - DAY) } as never).where('id' as never, '=', ticket['id'] as never).execute();
      const given: string[] = [];
      for (let n = 0; n < 3; n += 1) {
        clock += 1000;
        await handle(customerMail({ from: `person${String(n)}@pick.example`, id: mid(), subject: `Pick ${String(n)}` }));
        given.push(String((await newest())['assignee_id']));
      }
      expect(new Set(given).size).toBe(3);
      // A fourth goes to whoever has had theirs longest: the first of the three.
      clock += 1000;
      await handle(customerMail({ from: 'person9@pick.example', id: mid(), subject: 'Pick 9' }));
      expect(String((await newest())['assignee_id'])).toBe(given[0]);
    });

    it('two tickets at once go to two people, holding the team', async () => {
      for (const ticket of await rows('tickets')) await db.updateTable(real('tickets') as never).set({ state: 'closed', customer_state: 'closed' } as never).where('id' as never, '=', ticket['id'] as never).execute();
      clock += 1000;
      await Promise.all([handle(customerMail({ from: 'a@twice.example', id: mid(), subject: 'At once A' })), handle(customerMail({ from: 'b@twice.example', id: mid(), subject: 'At once B' }))]);
      const both = (await rows('tickets')).slice(-2);
      expect(both[0]!['assignee_id']).not.toBe(both[1]!['assignee_id']);
    });

    it('a reply joins its ticket: Waiting comes back to Open, its clocks run on, the Cc joins', async () => {
      const first = mid();
      await handle(customerMail({ from: 'lena@reply.example', id: first, subject: 'Lid will not close' }));
      const ticket = await newest();
      const id = String(ticket['id']);
      // An agent answers and waits on the customer: the first reply's clock stops, and the rest pause.
      const agentMessageId = mintMessageId('hearth.example');
      await insert('ticket_messages', { ticket_id: id, side: 'agent', body: 'Could you send a photo?', message_id: agentMessageId, message_id_key: await mail.keys.messageKey(agentMessageId), delivery: 'sent', created_at: time(clock) });
      await db.transaction().execute(async (trx) => moveTicketState({ ...desk, db: trx as never }, id, 'open', { by: null, why: 'test', at: clock }));
      await db.transaction().execute(async (trx) => moveTicketState({ ...desk, db: trx as never }, id, 'waiting', { by: null, why: 'test', at: clock }));
      const paused = await rows('ticket_clocks', `ticket_id = '${id}' AND stopped_at IS NULL`);
      expect(paused.every((row) => row['running_since'] === null)).toBe(true);

      clock += 60_000;
      announced.length = 0;
      await handle(customerMail({ from: 'lena@reply.example', id: mid(), inReplyTo: agentMessageId, cc: ['partner@reply.example'], body: 'Here it is.' }));
      const after = await one('tickets', id);
      expect([after['state'], after['customer_state']]).toEqual(['open', 'open']);
      expect(Number(after['thread_version'])).toBe(Number(ticket['thread_version']) + 1);
      const live = await rows('ticket_clocks', `ticket_id = '${id}' AND stopped_at IS NULL`);
      expect(live.some((row) => row['name'] === 'next' || row['running_since'] !== null)).toBe(true);
      const people = await rows('ticket_people', `ticket_id = '${id}'`);
      expect(people.map((row) => [row['address'], row['state']])).toEqual([['partner@reply.example', 'kept']]);
      expect(await kinds(id)).toEqual(expect.arrayContaining(['state', 'cc']));
      expect(announced.map((change) => change.action)).toEqual(['update']);
    });

    it('a reply to a ticket solved within the reopen window opens it again; one later, or to a closed one, follows it up', async () => {
      const first = mid();
      await handle(customerMail({ from: 'olu@reopen.example', id: first, subject: 'Reopen me' }));
      const id = String((await newest())['id']);
      const sent = mintMessageId('hearth.example');
      await insert('ticket_messages', { ticket_id: id, side: 'agent', body: 'Fixed.', message_id: sent, message_id_key: await mail.keys.messageKey(sent), delivery: 'sent', created_at: time(clock) });
      await db.transaction().execute(async (trx) => moveTicketState({ ...desk, db: trx as never }, id, 'solved', { by: null, why: 'test', at: clock }));
      expect((await one('tickets', id))['solved_at']).not.toBeNull();

      clock += DAY;
      await handle(customerMail({ from: 'olu@reopen.example', id: mid(), inReplyTo: sent, body: 'Still broken.' }));
      const reopened = await one('tickets', id);
      expect([reopened['state'], reopened['solved_at']]).toEqual(['open', null]);
      // Reopened: a new round of its resolution runs.
      expect((await rows('ticket_clocks', `ticket_id = '${id}' AND name = 'resolution'`)).length).toBe(2);

      await db.transaction().execute(async (trx) => moveTicketState({ ...desk, db: trx as never }, id, 'solved', { by: null, why: 'test', at: clock }));
      clock += 8 * DAY;
      const count = (await rows('tickets')).length;
      await handle(customerMail({ from: 'olu@reopen.example', id: mid(), inReplyTo: sent, body: 'It broke again a week later.' }));
      expect((await rows('tickets')).length).toBe(count + 1);
      const followUp = await newest();
      expect(String(followUp['follow_up_of'])).toBe(id);
      expect((await one('tickets', id))['state']).toBe('solved');
      expect(await kinds(id)).toContain('follow_up');
    });

    it('a mail the desk cannot trust waits for a person, in full, and names nobody on its ticket', async () => {
      const first = mid();
      await handle(customerMail({ from: 'kim@held.example', id: first, subject: 'Hold me' }));
      const id = String((await newest())['id']);
      const sent = mintMessageId('hearth.example');
      await insert('ticket_messages', { ticket_id: id, side: 'agent', body: 'Hello.', message_id: sent, message_id_key: await mail.keys.messageKey(sent), delivery: 'sent', created_at: time(clock) });
      // Matched by Message-ID alone, from a sender not proved: held.
      const reading = await read(customerMail({ from: 'kim@held.example', id: mid(), inReplyTo: sent, pass: false, body: 'Unproved words.' }), { kind: 'none' });
      expect(await mail.handler(reading, event())).toEqual({ outcome: 'processed' });
      const [held] = await rows('held_mail', `ticket_id = '${id}'`);
      expect(held).toMatchObject({ state: 'held', reason: 'not-verified', address: 'kim@held.example' });
      expect(String(held!['body'])).toContain('Unproved words.');
      const line = (await rows('ticket_events', `ticket_id = '${id}' AND kind = 'held'`))[0]!;
      expect(JSON.stringify(line['data'])).not.toContain('kim@');
      expect((await rows('ticket_messages', `ticket_id = '${id}'`)).length).toBe(2);
    });

    it("a web form's guest opens a ticket that is nobody's work until the address is confirmed", async () => {
      const done = await intake.form(desk, { subject: 'Where is my order?', body: 'It has been two weeks.', name: 'Pia', email: 'Pia@Guest.example', retryKey: 'form-1' });
      expect(done.created).toBe(true);
      const ticket = await one('tickets', done.ticketId);
      expect(ticket).toMatchObject({ state: 'new', source: 'web', address_state: 'pending', assignee_id: null, customer_id: null, email: 'pia@guest.example' });
      expect(ticket['unconfirmed_until']).not.toBeNull();
      expect(await rows('ticket_clocks', `ticket_id = '${done.ticketId}'`)).toEqual([]);
      // The same press again: the same ticket.
      expect(await intake.form(desk, { subject: 'Where is my order?', body: 'It has been two weeks.', name: 'Pia', email: 'pia@guest.example', retryKey: 'form-1' })).toEqual({ ...done, created: false });

      await intake.confirmed(desk, done.ticketId, clock);
      const confirmed = await one('tickets', done.ticketId);
      expect(confirmed).toMatchObject({ address_state: 'confirmed', unconfirmed_until: null });
      expect(confirmed['customer_id']).not.toBeNull();
      expect(confirmed['assignee_id']).not.toBeNull();
      expect((await rows('ticket_clocks', `ticket_id = '${done.ticketId}'`)).map((row) => row['name']).sort()).toEqual(['first', 'resolution']);
    });

    it('two presses with one retry key from two addresses at once make one ticket, and both answer it', async () => {
      const press = (email: string) => intake.form(desk, { subject: 'Twice at once', body: 'Same key, two addresses.', name: null, email, retryKey: 'form-twice-at-once' });
      const [first, second] = await Promise.all([press('one@guest.example'), press('two@guest.example')]);
      expect(first!.ticketId).toBe(second!.ticketId);
      expect([first!.created, second!.created].sort()).toEqual([false, true]);
      expect(await rows('ticket_messages', `retry_key = 'form-twice-at-once'`)).toHaveLength(1);
    });

    it('a chat a website proved signed in opens a confirmed ticket under the sender lock: at once with a signed-in request for the same new address, one customer and one address', async () => {
      const address = `race.${dialect}@chat.example`;
      const chat = (n: number) =>
        intake.chat(
          desk,
          { subject: `From the chat ${String(n)}`, body: 'Asked in the chat', name: 'Rae', email: address, topicId: null, language: null, byUserId: null, chat: { addOn: 'live-chat', conversationId: `race-${String(n)}` }, proven: { site: 'https://app.lumen.example' }, receipt: async () => true },
          async () => undefined,
        );
      const form = intake.form(desk, {
        subject: 'From the trusted door',
        body: 'Asked on the account page',
        name: 'Rae',
        email: address,
        retryKey: `race-form-${dialect}`,
        trusted: { proven: true, apiKeyId: 'key_race', label: 'adminium.app', proof: 'signed-in', digest: 'd'.repeat(43), facts: null },
      });
      const [a, b, c] = await Promise.all([chat(1), chat(2), form]);
      const addresses = await rows('customer_emails', `address = '${address}'`);
      expect(addresses).toHaveLength(1);
      expect(addresses[0]).toMatchObject({ state: 'confirmed' });
      for (const id of [a.ticketId, b.ticketId, c.ticketId]) {
        expect(await one('tickets', id)).toMatchObject({ address_state: 'confirmed', customer_id: addresses[0]!['customer_id'] });
        expect((await rows('ticket_clocks', `ticket_id = '${id}'`)).length).toBeGreaterThan(0);
      }
      // A question left by a proven visitor is told it was received; the trusted door tells its own.
      expect(acknowledged).toEqual(expect.arrayContaining([a.ticketId, b.ticketId, c.ticketId]));
    });

    it('a proven chat ticket made by a person, or with its receipt refused, sends no receipt; an unproven one stays nobody’s, unconfirmed and clockless', async () => {
      const ask = (over: Record<string, unknown>) =>
        intake.chat(desk, { subject: 'A chat', body: 'Asked in the chat', name: 'Uma', email: 'uma@chat.example', topicId: null, language: null, byUserId: null, chat: { addOn: 'live-chat', conversationId: `one-${String(clock)}-${JSON.stringify(over).length}` }, ...over }, async () => undefined);
      const byPerson = await ask({ proven: { site: 'https://app.lumen.example' }, receipt: async () => true, byUserId: s.ids['ana'] });
      const capped = await ask({ proven: { site: 'https://app.lumen.example' }, receipt: async () => false });
      expect(acknowledged).not.toContain(byPerson.ticketId);
      expect(acknowledged).not.toContain(capped.ticketId);
      expect(await one('tickets', capped.ticketId)).toMatchObject({ address_state: 'confirmed' });
      const plain = await ask({});
      expect(await one('tickets', plain.ticketId)).toMatchObject({ address_state: 'unverified', customer_id: null });
      expect(await rows('ticket_clocks', `ticket_id = '${plain.ticketId}'`)).toEqual([]);
      expect(acknowledged).not.toContain(plain.ticketId);
    });

    it("a press of the guest's confirm link makes their request somebody's work", async () => {
      const done = await intake.form(desk, { subject: 'Pressed', body: 'Please look.', name: 'Rui', email: 'rui@guest.example', retryKey: 'form-press' });
      const token = await mail.links.startConfirm(desk, { keyId, ticketId: done.ticketId, at: clock });
      expect(await mail.links.takeConfirm(mail.target, { keyId, token: token!, at: clock + 1 })).toBe('confirmed');
      const ticket = await one('tickets', done.ticketId);
      expect(ticket).toMatchObject({ address_state: 'confirmed', unconfirmed_until: null });
      expect(ticket['assignee_id']).not.toBeNull();
      expect((await rows('ticket_clocks', `ticket_id = '${done.ticketId}'`)).length).toBe(2);
    });

    it('a confirmed request that cannot become work keeps its confirm, and says so in the log at error', async () => {
      const done = await intake.form(desk, { subject: 'Clocks away', body: 'Please look.', name: 'Ines', email: 'ines@guest.example', retryKey: 'form-clocks-away' });
      const token = await mail.links.startConfirm(desk, { keyId, ticketId: done.ticketId, at: clock });
      // Its clocks cannot be written: every round it would start fails.
      const clocks = real('ticket_clocks');
      await s.rows(`ALTER TABLE ${clocks} RENAME TO ${clocks}_away`);
      logged.length = 0;
      try {
        expect(await mail.links.takeConfirm(mail.target, { keyId, token: token!, at: clock + 1 })).toBe('confirmed');
        // The reply that proves an address sets it going the same way, and is posted once whatever this does.
        await expect(intake.confirmed(desk, done.ticketId, clock + 2)).resolves.toBeUndefined();
      } finally {
        await s.rows(`ALTER TABLE ${clocks}_away RENAME TO ${clocks}`);
      }
      const ticket = await one('tickets', done.ticketId);
      expect(ticket).toMatchObject({ address_state: 'confirmed', assignee_id: null });
      expect(ticket['unconfirmed_until']).not.toBeNull();
      expect(await rows('ticket_clocks', `ticket_id = '${done.ticketId}'`)).toEqual([]);
      const errors = logged.filter((line) => line.level === 'error');
      expect(errors).toHaveLength(2);
      for (const line of errors) {
        expect(line.fields).toMatchObject({ connectionId: s.connectionId, desk: desk.key, ticketId: done.ticketId });
        expect(line.fields['err']).toBeInstanceOf(Error);
        expect(line.message).toContain('did not become work');
      }
      // Once the cause is gone, the same call sets it going.
      await intake.confirmed(desk, done.ticketId, clock + 3);
      expect(await one('tickets', done.ticketId)).toMatchObject({ address_state: 'confirmed', unconfirmed_until: null });
      expect((await rows('ticket_clocks', `ticket_id = '${done.ticketId}'`)).length).toBe(2);
    });

    it('the sweep closes a guest request nobody confirmed in time, and leaves a confirmed one', async () => {
      const waiting = await intake.form(desk, { subject: 'Never pressed', body: 'Hello?', name: null, email: 'nobody@guest.example', retryKey: 'form-never' });
      const pressed = await intake.form(desk, { subject: 'Pressed in time', body: 'Hello!', name: null, email: 'somebody@guest.example', retryKey: 'form-in-time' });
      await intake.confirmed(desk, pressed.ticketId, clock);
      expect(await intake.closeUnconfirmed(desk, clock + DAY)).toBe(0);
      expect(await intake.closeUnconfirmed(desk, clock + 15 * DAY)).toBeGreaterThanOrEqual(1);
      const closed = await one('tickets', waiting.ticketId);
      expect(closed['state']).toBe('closed');
      // Still marked as never confirmed: left out of the desk's figures.
      expect(closed['unconfirmed_until']).not.toBeNull();
      expect((await one('tickets', pressed.ticketId))['state']).toBe('new');
      const line = (await rows('ticket_events', `ticket_id = '${waiting.ticketId}' AND kind = 'state'`)).at(-1)!;
      expect(JSON.stringify(line['data'])).toContain('unconfirmed');
      expect(await intake.closeUnconfirmed(desk, clock + 16 * DAY)).toBe(0);
    });

    it('a form the desk has switched off takes nothing', async () => {
      await db.updateTable(real('desk_settings') as never).set({ web_form_on: 0 } as never).execute();
      await expect(intake.form(desk, { subject: 'Off', body: 'Off', name: null, email: 'off@guest.example', retryKey: 'form-off' })).rejects.toMatchObject({ statusCode: 422 });
      await db.updateTable(real('desk_settings') as never).set({ web_form_on: 1 } as never).execute();
    });

    it('a person who leaves hands their open tickets back to their team', async () => {
      clock += 1000;
      await handle(customerMail({ from: 'zed@leaver.example', id: mid(), subject: 'Leaver' }));
      const ticket = await newest();
      const agentId = String(ticket['assignee_id']);
      const name = Object.entries(agents).find(([, id]) => String(id) === agentId)![0];
      const user = (await usersRepo(s.meta).findById(s.ids[name]!))!;
      let handed = 0;
      await stopAccount({ meta: s.meta, closeConnections: () => undefined, audit: async () => undefined, afterStop: async (userId, at) => void (handed = await intake.handBack(desk, userId, at)) }, user, 'suspend', clock);
      expect(handed).toBeGreaterThan(0);
      const after = await one('tickets', ticket['id']);
      expect(after['assignee_id']).toBeNull();
      const line = (await rows('ticket_events', `ticket_id = '${String(ticket['id'])}' AND kind = 'assigned'`)).at(-1)!;
      expect(JSON.stringify(line['data'])).toContain('left');
      // Nothing is given to somebody who has left.
      clock += 1000;
      await handle(customerMail({ from: 'zed2@leaver.example', id: mid(), subject: 'After the leaver' }));
      expect(String((await newest())['assignee_id'])).not.toBe(agentId);
      await usersRepo(s.meta).updateStatus(user.id, 'active', clock);
    });

    it('Super Admin holds every desk right, by the one bypass', () => {
      const set = { ...emptyPermissionSet(), superAdmin: true };
      for (const right of DESK_RIGHTS) expect(permissionSetAllows(set, appDeskPermission('hd', right))).toBe(true);
      expect(permissionSetAllows(emptyPermissionSet(), appDeskPermission('hd', 'assign'))).toBe(false);
    });
  });
}

// SPDX-License-Identifier: MIT
/**
 * SPAM, "ALWAYS ALLOW" AND A TICKET'S CC'S, on SQLite, Postgres and MySQL,
 * through the server's own routes: a ticket marked as spam leaves the queue
 * and waits under held mail with its clocks void; "Not spam" (the release
 * right) puts it back with its clocks running on; its sender's later mail is
 * held as spam and tells nobody, until a person lets them always through,
 * which lifts the spam hold and no other; and staff add, keep and take off
 * Cc's, never one of the desk's own addresses or the ticket's own.
 */
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { deskManifest, deskTables, STAFF_ROLE } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import { createDeskCc } from '../src/desk/cc.js';
import { createDeskIntake } from '../src/desk/intake.js';
import { createDeskSpam } from '../src/desk/spam.js';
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
/** A lead: assigns anyone, and releases held mail. */
const LEAD = { ...STAFF_ROLE, key: 'lead', name: 'Lead', permissions: [...STAFF_ROLE.permissions, 'desk:@:release'] };

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`spam, always allow and Cc's [${dialect}]`, () => {
    let s: WholeServer;
    let db: Kysely<SourceDatabase>;
    let mail: DeskMailWiring;
    let desk: DeskTarget & { key: string };
    let team = 0;
    let serial = 0;
    const told: string[] = [];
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

    /** A ticket from `email`, worked by the team, with its first-reply and resolution clocks running from `since`. */
    async function ticket(email: string, over: Record<string, unknown> = {}, since = Date.now() - 30 * MIN): Promise<number> {
      serial += 1;
      const id = await insert('tickets', {
        code: `S-${String(7000 + serial)}`,
        subject: 'Cheap watches',
        body: 'Buy now.',
        name: 'Somebody',
        email,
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
      await insert('ticket_messages', { ticket_id: String(id), side: 'customer', body: 'Buy now.', source: 'email', created_at: time(since) });
      const row = await one('tickets', id);
      await startRounds({ connectionId: desk.connectionId, view: desk.view, tickets: desk.tickets, rule: desk.rule, db, dialect: desk.dialect }, row, ['first', 'resolution'], since);
      return id;
    }
    const clocks = async (id: number) => (await rows('ticket_clocks', `ticket_id = '${String(id)}'`)).map((row) => ({ name: row['name'], round: Number(row['round']), outcome: row['outcome'] === 'running' ? null : (row['outcome'] ?? null), used: Number(row['used_min'] ?? 0) }));
    const queued = async (who: string): Promise<string[]> => data<{ lines: { row: { id: unknown } }[] }>(await s.get(who, url('queue?view=all&limit=100'))).lines.map((line) => String(line.row.id));

    /** A mail from `from`, its sender check passed, through the desk's own mail handler. */
    async function receive(from: string, subject: string): Promise<void> {
      serial += 1;
      const domain = from.slice(from.indexOf('@') + 1);
      const raw = Buffer.from(
        [
          `Authentication-Results: mx.google.com; dkim=pass header.d=${domain}; spf=pass smtp.mailfrom=${from}; dmarc=pass (p=REJECT) header.from=${domain}`,
          `From: Somebody <${from}>`,
          `To: ${BOX}`,
          `Subject: ${subject}`,
          `Message-ID: <spam.${String(serial)}.${String(Date.now())}@mail.${domain}>`,
          'Date: Tue, 15 Dec 2026 10:02:11 +0100',
          'MIME-Version: 1.0',
          'Content-Type: text/plain; charset="UTF-8"',
          '',
          'Buy now.',
        ].join('\r\n'),
      );
      const answer = await parseHere(new Uint8Array(raw).buffer, MAIL_WORKER_LIMITS, false);
      if (!answer.ok) throw new Error(answer.reason);
      const reader = createMailReader({ trustRule: async () => ({ kind: 'authentication-results', authservIds: ['mx.google.com'] }), scrubScope: async () => ({ addresses: [BOX], hosts: [] }), parse: async () => answer });
      const at = Date.now();
      const reading = await reader.reading({ raw, source: 'imap', account: 'acct-1', occurredAt: at, storedAt: at });
      const event: MailEventRef = { id: `ine_spam_${String(serial)}_${String(at)}`, source: 'imap', account: 'acct-1', kind: 'message' };
      expect(await mail.handler(reading, event)).toEqual({ outcome: 'processed' });
    }

    beforeAll(async () => {
      s = await wholeServer(dialect, deskManifest({ tables: deskTables(), roles: [STAFF_ROLE, LEAD] }), { people: { ana: ['agent'], lou: ['lead'] }, smtp: true });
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
      // The intake the server joins, with a notice that only writes down whom it would tell about.
      mail.joinIntake(createDeskIntake({ meta: s.meta, addressKey: (address) => mail.keys.addressKey(address), held: () => async ({ reason }) => void told.push(reason) }));

      // Working all day, every day, so a clock counts the minutes a test lets pass.
      const hours = await insert('hours', { time_zone: 'UTC', version: 1 });
      for (const weekday of ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) await insert('hour_spans', { hours_id: String(hours), weekday, starts: '00:00', ends: '00:00' });
      team = await insert('teams', { name: 'Kettles', hours_id: String(hours) });
      for (const name of ['ana', 'lou']) {
        const agent = await insert('agents', { user_id: s.ids[name], name, active: 1 });
        await insert('team_members', { team_id: String(team), agent_id: String(agent) });
      }
      await insert('desk_settings', { per_person: 1, web_form_on: 1, reopen_days: 7, unconfirmed_days: 14, close_after_days: 7, business_name: 'Hearth' });
      await insert('sla_targets', { priority: 'normal', first_min: 60, next_min: 120, resolution_min: 480 });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });
    beforeEach(async () => {
      await s.emails();
      told.length = 0;
    });

    it('a ticket marked as spam leaves the queue for held mail, its clocks void, and Not spam puts it back with them running on', async () => {
      const id = await ticket('seller@watches.example');
      expect(await queued('lou')).toContain(String(id));
      expect(said(await post('ana', `tickets/${String(id)}/spam`))).toBe('ok');
      const marked = await one('tickets', id);
      expect(marked['spam_at']).not.toBeNull();
      expect(await queued('lou')).not.toContain(String(id));
      expect((await clocks(id)).map((row) => row.outcome)).toEqual(['void', 'void']);
      // Nothing is told and nothing is mailed, the sender least.
      expect(await s.emails()).toEqual([]);
      expect(said(await post('ana', `tickets/${String(id)}/spam`))).toBe('409 DESK_TICKET_SPAM');
      expect(said(await post('ana', `tickets/${String(id)}/reply`, { version: 1, body: 'Hello' }))).toBe('409 DESK_TICKET_SPAM');
      expect(said(await post('ana', `tickets/${String(id)}/state`, { state: 'solved' }))).toBe('409 DESK_TICKET_SPAM');

      // Listed under held mail with its reason, as a ticket that was marked.
      const held = data<{ lines: { id: string; reason: string; ticket: string | null; marked: boolean; body: string }[] }>(await s.get('lou', url('held?limit=200'))).lines.find((line) => line.ticket === String(id));
      expect(held).toMatchObject({ reason: 'spam', marked: true, body: 'Buy now.' });

      // "Not spam" is the release right's.
      expect(said(await post('ana', `tickets/${String(id)}/not-spam`))).toBe('403 FORBIDDEN');
      expect(said(await post('lou', `tickets/${String(id)}/not-spam`))).toBe('ok');
      expect((await one('tickets', id))['spam_at']).toBeNull();
      expect(await queued('lou')).toContain(String(id));
      const after = await clocks(id);
      expect(after.filter((row) => row.outcome === null).map((row) => [row.name, row.round])).toEqual([
        ['first', 2],
        ['resolution', 2],
      ]);
      // The wait before the mark still counts: the new rounds carry the minutes the void ones had.
      expect(after.find((row) => row.name === 'first' && row.round === 2)!.used).toBeGreaterThanOrEqual(29);
      expect(await one('held_mail', held!.id)).toMatchObject({ state: 'released', decided_by: s.ids['lou'] });
      expect(said(await post('lou', `tickets/${String(id)}/not-spam`))).toBe('409 DESK_TICKET_NOT_SPAM');
      // Released from the held list, a marked ticket is "Not spam" too.
      expect(said(await post('ana', `tickets/${String(id)}/spam`))).toBe('ok');
      const again = data<{ lines: { id: string; ticket: string | null; marked: boolean }[] }>(await s.get('lou', url('held?limit=200'))).lines.find((line) => line.ticket === String(id) && line.marked)!;
      expect(data<{ as: string; allowed: boolean }>(await post('lou', `held/${again.id}/release`, {}))).toMatchObject({ as: 'ticket', allowed: false });
      expect((await one('tickets', id))['spam_at']).toBeNull();
    });

    it('a ticket marked in the last half second of a minute gets its clocks back too', async () => {
      const spam = createDeskSpam({ keys: mail.keys });
      const actor = { userId: s.ids['lou']!, canAssign: true };
      const minute = Math.floor(Date.now() / MIN) * MIN;
      // MySQL keeps 59.6 as the next minute's 00; the clocks were stopped in the minute before.
      for (const at of [minute - 400, minute - 1000, minute]) {
        const id = await ticket(`late.${String(at)}@watches.example`, {}, minute - 30 * MIN);
        await spam.mark(desk, actor, String(id), at);
        expect((await clocks(id)).map((row) => row.outcome)).toEqual(['void', 'void']);
        await spam.unmark(desk, actor, String(id), { always: false }, at + 2 * MIN);
        expect((await clocks(id)).filter((row) => row.outcome === null).map((row) => [row.name, row.round])).toEqual([
          ['first', 2],
          ['resolution', 2],
        ]);
      }
    });

    it('a marked sender’s later mail is held as spam and tells nobody, until they are always allowed; taking that off holds them again', async () => {
      const from = 'flood@pills.example';
      // Marked by somebody without the release right, only that ticket is spam: their next mail goes in.
      const once = await ticket(from);
      expect(said(await post('ana', `tickets/${String(once)}/spam`))).toBe('ok');
      expect((await rows('held_mail', `ticket_id = '${String(once)}' AND reason = 'spam'`))[0]!['address_key']).toBeNull();
      await receive(from, 'Fewer pills');
      expect(await rows('held_mail', `subject = 'Fewer pills'`)).toEqual([]);
      expect(await rows('tickets', `subject = 'Fewer pills'`)).toHaveLength(1);
      // Marked by the release right, the sender is: in any `+tag` spelling of their mailbox.
      const marked = await ticket('Flood+promo@pills.example');
      expect(said(await post('lou', `tickets/${String(marked)}/spam`))).toBe('ok');
      expect((await rows('held_mail', `ticket_id = '${String(marked)}' AND reason = 'spam'`))[0]!['address_key']).not.toBeNull();
      told.length = 0;
      await receive(from, 'More pills');
      const [held] = await rows('held_mail', `subject = 'More pills'`);
      expect(held).toMatchObject({ reason: 'spam', state: 'held' });
      expect(told).toEqual([]);
      expect(await rows('tickets', `subject = 'More pills'`)).toEqual([]);

      // Always allowed: this mail becomes a ticket, and the next one goes straight in.
      const released = data<{ as: string; allowed: boolean; created: boolean }>(await post('lou', `held/${String(held!['id'])}/release`, { always: true }));
      expect(released).toMatchObject({ as: 'new', allowed: true, created: true });
      expect((await one('held_mail', held!['id']))['state']).toBe('allowed');
      await receive(from, 'Even more pills');
      expect(await rows('tickets', `subject = 'Even more pills'`)).toHaveLength(1);
      const allowed = data<{ lines: { id: string; address: string | null }[]; count: number }>(await s.get('lou', url('allowed')));
      expect(allowed.lines.map((line) => line.id)).toContain(String(held!['id']));
      expect(said(await s.get('ana', url('allowed')))).toBe('403 FORBIDDEN');

      // Off the list: while the mark stands, their mail is held as spam again.
      expect(said(await s.send('ana', 'DELETE', url(`allowed/${String(held!['id'])}`)))).toBe('403 FORBIDDEN');
      expect(said(await s.send('lou', 'DELETE', url(`allowed/${String(held!['id'])}`)))).toBe('ok');
      expect(said(await s.send('lou', 'DELETE', url(`allowed/${String(held!['id'])}`)))).toBe('404 NOT_FOUND');
      await receive(from, 'Last pills');
      expect(await rows('held_mail', `subject = 'Last pills' AND reason = 'spam'`)).toHaveLength(1);
    });

    it('always allow lifts a spam hold and no other: an address proves nothing of who wrote', async () => {
      const id = await ticket('owner@lumen.example', { state: 'open', customer_state: 'open' });
      const held = await insert('held_mail', { ticket_id: String(id), inbound_event: `ine_other_${String((serial += 1))}`, reason: 'different-sender', address: 'stranger@else.example', subject: 'Re: kettle', body: 'Mine.', sender_trust: 'pass', received_at: time(Date.now()), state: 'held' });
      expect(said(await post('lou', `held/${String(held)}/release`, { always: true }))).toBe('422 DESK_ALLOW_SPAM_ONLY');
      expect((await one('held_mail', held))['state']).toBe('held');
    });

    it('bulk marks spam for anyone who reaches the tickets, and lets them back in for the release right', async () => {
      const a = await ticket('a@bulk.example');
      const b = await ticket('b@bulk.example');
      const lines = data<{ ticket: string; outcome: string; code?: string }[]>(await post('ana', 'bulk', { tickets: [String(a), String(b)], action: { kind: 'spam' } }));
      expect(lines).toEqual([
        { ticket: String(a), outcome: 'done' },
        { ticket: String(b), outcome: 'done' },
      ]);
      expect(said(await post('ana', 'bulk', { tickets: [String(a)], action: { kind: 'not_spam' } }))).toBe('403 FORBIDDEN');
      const back = data<{ ticket: string; outcome: string; code?: string }[]>(await post('lou', 'bulk', { tickets: [String(a), String(b)], action: { kind: 'not_spam' } }));
      expect(back.map((line) => line.outcome)).toEqual(['done', 'done']);
      expect(data<{ ticket: string; outcome: string; code?: string }[]>(await post('lou', 'bulk', { tickets: [String(a)], action: { kind: 'not_spam' } }))).toEqual([{ ticket: String(a), outcome: 'refused', code: 'DESK_TICKET_NOT_SPAM' }]);
    });

    it('staff add, keep and take off Cc’s: never the desk’s own address, nor the ticket’s, nor past its room', async () => {
      const id = await ticket('marta@lumen.example', { state: 'open', customer_state: 'open' });
      const cc = (body: unknown) => post('ana', `tickets/${String(id)}/cc`, body);
      expect(said(await cc({ add: [{ address: 'not an address' }] }))).toBe('422 VALIDATION_FAILED');
      // The desk's own address, in any +tag spelling, is nobody's Cc (the verb as the server makes it, with this desk's addresses).
      const own = createDeskCc({ keys: mail.keys, ownAddress: (address) => mail.ownAddress(address) });
      await expect(own.cc(desk, { userId: s.ids['ana']!, canAssign: false }, String(id), { add: [{ address: 'Help+r12345@Hearth.example', name: null }], keep: [], remove: [] }, Date.now())).rejects.toMatchObject({ code: 'DESK_CC_OWN_ADDRESS' });
      expect(said(await cc({ add: [{ address: 'MARTA@lumen.example' }] }))).toBe('422 DESK_CC_TICKET_ADDRESS');
      const pending = await insert('ticket_people', { ticket_id: String(id), address: 'waiting@lumen.example', address_key: await mail.keys.addressKey('waiting@lumen.example'), state: 'pending', added_at: time(Date.now()) });
      const added = data<{ people: { id: string; address: string; state: string }[] }>(await cc({ add: [{ address: 'Boss@Lumen.example', name: 'The boss' }], keep: [String(pending)] }));
      expect(added.people.map((one) => [one.address, one.state]).sort()).toEqual([
        ['boss@lumen.example', 'kept'],
        ['waiting@lumen.example', 'kept'],
      ]);
      const [history] = await rows('ticket_events', `ticket_id = '${String(id)}' AND kind = 'cc'`);
      expect(history).toBeDefined();

      // A reply goes to the customer with the link, and to each Cc alone, without it.
      expect(said(await post('ana', `tickets/${String(id)}/reply`, { version: 1, body: 'We are on it.' }))).toBe('ok');
      const sent = await s.emails();
      expect(sent.map((one) => one.to).sort()).toEqual(['boss@lumen.example', 'marta@lumen.example', 'waiting@lumen.example']);
      for (const copy of sent.filter((one) => one.to !== 'marta@lumen.example')) expect(copy.text).not.toContain('/request#');

      const boss = added.people.find((one) => one.address === 'boss@lumen.example')!;
      expect(data<{ people: { address: string }[] }>(await cc({ remove: [boss.id] })).people.map((one) => one.address)).toEqual(['waiting@lumen.example']);
      expect(said(await cc({ remove: [boss.id] }))).toBe('404 NOT_FOUND');
      const many = Array.from({ length: 10 }, (_, index) => ({ address: `person${String(index)}@lumen.example` }));
      expect(said(await cc({ add: many }))).toBe('422 DESK_CC_FULL');
      expect(await rows('ticket_people', `ticket_id = '${String(id)}'`)).toHaveLength(1);
    });
  });
}

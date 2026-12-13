// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT A DESK WRITES BY ITSELF, on SQLite, Postgres and MySQL: the receipt
 * with the desk's hours, a reply under its agent's first name and the copy
 * each Cc gets, the solved mail, the one question after it, the follow-up
 * mail; and what it tells its staff: a ticket assigned, a target at risk,
 * the team's week. Each mail in light and dark, and in the ticket's language.
 */
import { notificationPrefsRepo, settingsRepo } from '@adminium/meta';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { deskManifest, deskTables, STAFF_ROLE, type Doc } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import { deskDoorRows, type DeskTableName } from '../src/desk/door-rows.js';
import { createDeskMailSend } from '../src/desk/mail/send.js';
import { createDeskMailWiring, type DeskMailWiring } from '../src/desk/mail/wiring.js';
import type { DeskTarget } from '../src/desk/mail/rows.js';
import { deskHoursLine } from '../src/desk/mail/words.js';
import { createDeskNotices, weekStartOf, type DeskNotices } from '../src/desk/notices.js';
import { createDeskStaff, DESK_SURVEY_AFTER_MS, type DeskStaff } from '../src/desk/staff.js';
import { startRounds } from '../src/desk/state.js';
import { addressKey } from '../src/public-api/claim-code.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const BOX = 'help@hearth.example';
const ORIGIN = 'https://desk.hearth.example';
const LEAD = { ...STAFF_ROLE, key: 'lead', name: 'Lead', permissions: [...STAFF_ROLE.permissions, 'desk:@:release'] };

/** The desk's tables, with the two switches an app may add: ratings asked for, and a team's leads. */
function tables(): Doc[] {
  return deskTables().map((table) => {
    if (table['ref'] === 'desk_settings') return { ...table, columns: [...(table['columns'] as Doc[]), { ref: 'ratings_on', type: 'int', nullable: true }] };
    if (table['ref'] === 'team_members') return { ...table, columns: [...(table['columns'] as Doc[]), { ref: 'lead', type: 'int', nullable: true }] };
    return table;
  });
}

const t = (key: string, options: Record<string, unknown>): string => {
  const text = String(options['defaultValue']);
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(options[name] ?? ''));
};

describe('the hours a desk answers in, as one line', () => {
  it('puts days with the same hours together, in the language and the zone', () => {
    const week = { mon: [['08:30', '17:30']], tue: [['08:30', '17:30']], wed: [['08:30', '17:30']], thu: [['08:30', '17:30']], fri: [['08:30', '17:30']], sat: [['09:00', '13:00']] } as const;
    const line = deskHoursLine(t, 'en_GB', { zone: 'Europe/London', week, closed: [] });
    expect(line).toBe('We answer Monday to Friday 08:30–17:30 and Saturday 09:00–13:00, United Kingdom Time.');
    // Two days in a row are named both; a day apart stands alone.
    expect(deskHoursLine(t, 'en_GB', { zone: 'UTC', week: { mon: [['09:00', '12:00']], tue: [['09:00', '12:00']], thu: [['09:00', '12:00']] }, closed: [] })).toMatch(/^We answer Monday and Tuesday 09:00–12:00 and Thursday 09:00–12:00, /);
    // Latin digits in every language.
    expect(deskHoursLine(t, 'ar_EG', { zone: 'Europe/London', week, closed: [] })).toMatch(/08:30/);
    expect(deskHoursLine(t, 'en_GB', { zone: 'UTC', week: {}, closed: [] })).toBe('');
    // A day open round the clock says so.
    expect(deskHoursLine(t, 'en_GB', { zone: 'UTC', week: { mon: [['00:00', '24:00']], tue: [['00:00', '24:00']], wed: [['00:00', '24:00']] }, closed: [] })).toMatch(/^We answer Monday to Wednesday all day, \S/);
  });

  it('starts the week at the first hour of business, in the desk zone', () => {
    const at = Date.UTC(2026, 10, 18, 12); // Wednesday 18 Nov 2026
    expect(new Date(weekStartOf({ zone: 'Europe/London', week: { mon: [['08:30', '17:30']] }, closed: [] }, at)).toISOString()).toBe('2026-11-16T08:30:00.000Z');
    expect(new Date(weekStartOf({ zone: 'Europe/Berlin', week: { tue: [['09:00', '17:00']] }, closed: [] }, at)).toISOString()).toBe('2026-11-17T08:00:00.000Z');
    expect(new Date(weekStartOf({ zone: 'UTC', week: {}, closed: [] }, at)).toISOString()).toBe('2026-11-16T09:00:00.000Z');
  });
});

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a desk's own mail and notices [${dialect}]`, () => {
    let s: WholeServer;
    let db: Kysely<SourceDatabase>;
    let mail: DeskMailWiring;
    let staff: DeskStaff;
    let notices: DeskNotices;
    let desk: DeskTarget & { key: string };
    const agents: Record<string, number> = {};
    let team = 0;
    let office = 0;
    let serial = 0;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const rows = (ref: string, where = '1 = 1'): Promise<Record<string, unknown>[]> => s.rows(`SELECT * FROM ${real(ref)} WHERE ${where} ORDER BY id`);
    const one = async (ref: string, id: unknown): Promise<Record<string, unknown>> => (await rows(ref, `id = ${String(id)}`))[0]!;
    const insert = async (ref: string, values: Record<string, unknown>): Promise<number> => {
      if (dialect === 'mysql') return Number((await db.insertInto(real(ref) as never).values(values as never).executeTakeFirstOrThrow()).insertId);
      return Number(((await db.insertInto(real(ref) as never).values(values as never).returning('id' as never).executeTakeFirstOrThrow()) as { id: unknown }).id);
    };
    const update = (ref: string, id: number, values: Record<string, unknown>) => db.updateTable(real(ref) as never).set(values as never).where('id' as never, '=', id as never).execute();
    /** An instant as the desk itself writes one to that column: each engine keeps it in its own spelling. */
    const stamp = (name: DeskTableName, column: string, ms: number): unknown => deskDoorRows({ connectionId: desk.connectionId, view: desk.view, tickets: desk.tickets, rule: desk.rule, db, dialect: desk.dialect }).instant(name, column, ms);
    const url = (path: string): string => `/api/v1/desk/${s.connectionId}/${encodeURIComponent(s.t('tickets'))}/${path}`;
    const post = (who: string, path: string, body: unknown = {}) => s.send(who, 'POST', url(path), body);
    const told = async (who: string, kind: string) => s.meta.db.selectFrom('adminium_notifications').selectAll().where('userId', '=', s.ids[who]!).where('kind', '=', kind).execute();

    async function ticket(over: Record<string, unknown> = {}, since = Date.now() - 30 * MIN): Promise<number> {
      serial += 1;
      const id = await insert('tickets', {
        code: `T-${String(7000 + serial)}`,
        subject: 'The kettle arrived cracked',
        body: 'It is cracked.',
        name: 'Marta Kovac',
        email: `marta${String(serial)}@lumen.example`,
        state: 'open',
        customer_state: 'open',
        priority: 'normal',
        priority_rank: 2,
        team_id: String(team),
        thread_version: 1,
        epoch: 0,
        address_state: 'confirmed',
        created_at: stamp('tickets', 'created_at', since),
        ...over,
      });
      await insert('ticket_messages', { ticket_id: String(id), side: 'customer', body: 'It is cracked.', source: 'email', created_at: stamp('messages', 'created_at', since) });
      const row = await one('tickets', id);
      await startRounds({ connectionId: desk.connectionId, view: desk.view, tickets: desk.tickets, rule: desk.rule, db, dialect: desk.dialect }, row, ['first', 'resolution'], since);
      return id;
    }

    beforeAll(async () => {
      s = await wholeServer(dialect, deskManifest({ tables: tables(), roles: [STAFF_ROLE, LEAD] }), { people: { ana: ['agent'], ben: ['agent'], lou: ['lead'], sam: ['agent'] }, smtp: true });
      db = (await s.manager.data(s.connectionId)).db as Kysely<SourceDatabase>;
      const reader = `desk:${s.connectionId}:${s.t('tickets')}`;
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
      notices = createDeskNotices({ meta: s.meta });
      staff.joinAssigned((input) => notices.assigned(input));
      desk = { ...(await mail.target(reader))!, key: reader };
      await settingsRepo(s.meta).set('system.publicOrigin', ORIGIN);

      // The desk's first hours run all week (what a team with none counts on); the office's, the working week.
      const always = await insert('hours', { time_zone: 'UTC', version: 1 });
      for (const weekday of ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) await insert('hour_spans', { hours_id: String(always), weekday, starts: '00:00', ends: '24:00' });
      const london = await insert('hours', { time_zone: 'Europe/London', version: 1 });
      for (const weekday of ['mon', 'tue', 'wed', 'thu', 'fri']) await insert('hour_spans', { hours_id: String(london), weekday, starts: '08:30', ends: '17:30' });
      await insert('hour_spans', { hours_id: String(london), weekday: 'sat', starts: '09:00', ends: '13:00' });
      team = await insert('teams', { name: 'Kettles' });
      office = await insert('teams', { name: 'Billing', hours_id: String(london) });
      for (const name of ['ana', 'ben', 'lou', 'sam']) {
        agents[name] = await insert('agents', { user_id: s.ids[name], name: `${name[0]!.toUpperCase()}${name.slice(1)} Example`, active: 1 });
        if (name !== 'sam') await insert('team_members', { team_id: String(team), agent_id: String(agents[name]), lead: name === 'lou' ? 1 : 0 });
      }
      await insert('team_members', { team_id: String(office), agent_id: String(agents['sam']), lead: 0 });
      await insert('desk_settings', { per_person: 1, web_form_on: 1, reopen_days: 5, unconfirmed_days: 14, close_after_days: 7, business_name: 'Hearth', ratings_on: 1 });
      await insert('sla_targets', { priority: 'normal', first_min: 60, next_min: 120, resolution_min: 480 });
    }, 180_000);
    afterAll(async () => {
      await settingsRepo(s.meta).unset('system.publicOrigin').catch(() => undefined);
      await s?.close();
    });
    beforeEach(async () => {
      await s.emails();
    });

    it('the receipt names the request, the hours its team answers in and the personal link, once, in light and dark', async () => {
      const id = await ticket({ team_id: String(office) });
      expect(await staff.acknowledge({ target: desk, ticketId: String(id), at: Date.now() })).toBe(true);
      const [receipt] = await s.emails();
      expect(receipt).toMatchObject({ templateKey: 'desk-received', subject: `Hearth: we got your request T-${String(7000 + serial)}` });
      expect(receipt!.text).toContain(`Your request is T-${String(7000 + serial)}.`);
      expect(receipt!.text).toMatch(/We answer Monday to Friday .+ and Saturday .+, United Kingdom Time\./);
      expect(receipt!.text).toContain(`${ORIGIN}/apps/helpdesk/customer/request#`);
      expect(receipt!.text).toContain('Why you got this: You sent a request to Hearth.');
      // The words the customer wrote are not in it.
      expect(receipt!.text).not.toContain('cracked');
      // A dark mail client reads it in the dark palette.
      expect(receipt!.html).toContain('<meta name="color-scheme" content="light dark">');
      expect(receipt!.html).toContain('@media (prefers-color-scheme: dark)');
      // Once a ticket.
      expect(await staff.acknowledge({ target: desk, ticketId: String(id), at: Date.now() })).toBe(false);
      expect(await s.emails()).toEqual([]);
    });

    it('a request in Arabic gets its receipt right to left, in Arabic, with Latin digits', async () => {
      const id = await ticket({ language: 'ar-EG', team_id: String(office) });
      expect(await staff.acknowledge({ target: desk, ticketId: String(id), at: Date.now() })).toBe(true);
      const [receipt] = await s.emails();
      expect(receipt!.html).toContain('dir="rtl"');
      expect(receipt!.subject).toBe(`Hearth: وصلنا طلبك T-${String(7000 + serial)}`);
      expect(receipt!.text).toContain('08:30');
    });

    it('a reply goes under its agent’s first name; each Cc gets a copy that says how they came on it, with no link', async () => {
      const id = await ticket();
      const at = Date.now() - HOUR;
      // One the staff added (the history line written in the same moment), one who came on the customer's own mail.
      await insert('ticket_people', { ticket_id: String(id), address: 'partner@lumen.example', state: 'kept', added_at: stamp('people', 'added_at', at) });
      await insert('ticket_events', { ticket_id: String(id), kind: 'cc', by_user_id: s.ids['ana'], data: JSON.stringify({ by: 'agent' }), at: stamp('events', 'at', at) });
      await insert('ticket_people', { ticket_id: String(id), address: 'boss@lumen.example', state: 'kept', added_at: stamp('people', 'added_at', at - HOUR) });
      expect(said(await post('ana', `tickets/${String(id)}/reply`, { version: 1, body: 'A new kettle is on its way.' }))).toBe('ok');
      const emails = await s.emails();
      const main = emails.find((one) => one.templateKey === 'desk-reply')!;
      expect(main.text).toContain('Ana, Hearth');
      expect(main.text).not.toContain('Ana Example');
      const added = emails.find((one) => one.to === 'partner@lumen.example')!;
      const came = emails.find((one) => one.to === 'boss@lumen.example')!;
      expect(added.templateKey).toBe('desk-cc');
      expect(added.text).toContain('Hearth copied you in on this request.');
      expect(came.text).toContain('You were copied on this request.');
      for (const copy of [added, came]) {
        expect(copy.text).toContain('A new kettle is on its way.');
        expect(copy.text).not.toContain('/request#');
      }
    });

    it('a request solved is told so, with how long a reply opens it again; solved again, told again', async () => {
      const id = await ticket();
      expect(said(await post('ana', `tickets/${String(id)}/state`, { state: 'solved' }))).toBe('ok');
      const [solved] = (await s.emails()).filter((one) => one.templateKey === 'desk-solved');
      expect(solved!.subject).toBe(`Hearth: your request T-${String(7000 + serial)} is solved`);
      // The shorter of the reopen window (5) and the close (7).
      expect(solved!.text).toContain('If you write to us after 5 days');
      expect(said(await post('ana', `tickets/${String(id)}/state`, { state: 'open' }))).toBe('ok');
      await new Promise((resolve) => setTimeout(resolve, 1100));
      expect(said(await post('ana', `tickets/${String(id)}/state`, { state: 'solved' }))).toBe('ok');
      expect((await s.emails()).filter((one) => one.templateKey === 'desk-solved')).toHaveLength(1);
    });

    it('asks “Did we help?” once a day after the solve, with both answers; not once rated, nor with ratings off', async () => {
      const at = Date.now();
      const due = await ticket({ state: 'solved', solved_at: stamp('tickets', 'solved_at', at - DESK_SURVEY_AFTER_MS - HOUR) });
      const rated = await ticket({ state: 'solved', solved_at: stamp('tickets', 'solved_at', at - DESK_SURVEY_AFTER_MS - HOUR) });
      await insert('ticket_ratings', { ticket_id: String(rated), score: 'good', answered_at: stamp('ratings', 'answered_at', at - HOUR) });
      const early = await ticket({ state: 'solved', solved_at: stamp('tickets', 'solved_at', at - HOUR) });
      // The link is made by the first mail that carries one.
      await update('tickets', due, { link_code: 'K7Q2X9WD4M8T3VNC5RZD', link_expires_at: stamp('tickets', 'link_expires_at', at + 10 * DAY) });
      expect(await staff.askSurveys(desk, at)).toBe(1);
      const [survey] = await s.emails();
      expect(survey).toMatchObject({ templateKey: 'desk-survey', to: String((await one('tickets', due))['email']) });
      expect(survey!.text).toContain(`${ORIGIN}/apps/helpdesk/customer/request#K7Q2X9WD4M8T3VNC5RZD&answer=yes`);
      expect(survey!.text).toContain(`${ORIGIN}/apps/helpdesk/customer/request#K7Q2X9WD4M8T3VNC5RZD&answer=no`);
      expect(await staff.askSurveys(desk, at)).toBe(0);
      expect((await rows('ticket_messages', `ticket_id = '${String(early)}' AND side = 'system'`)).length).toBe(0);
      await db.updateTable(real('desk_settings') as never).set({ ratings_on: 0 } as never).execute();
      try {
        await ticket({ state: 'solved', solved_at: stamp('tickets', 'solved_at', at - DESK_SURVEY_AFTER_MS - HOUR) });
        expect(await staff.askSurveys(desk, at)).toBe(0);
      } finally {
        await db.updateTable(real('desk_settings') as never).set({ ratings_on: 1 } as never).execute();
      }
    });

    it('a follow-up opened for a closed request names the earlier one', async () => {
      const earlier = await ticket({ state: 'closed' });
      const id = await ticket({ follow_up_of: String(earlier) });
      expect(await staff.acknowledge({ target: desk, ticketId: String(id), at: Date.now(), kind: 'follow-up' })).toBe(true);
      const [followUp] = await s.emails();
      expect(followUp!.templateKey).toBe('desk-follow-up');
      expect(followUp!.text).toContain(`Your earlier request T-${String(7000 + serial - 1)} was already closed`);
    });

    it('a person given a ticket is told, with none of the customer’s words; taking one oneself tells nobody', async () => {
      const id = await ticket();
      expect(said(await post('lou', `tickets/${String(id)}/assign`, { assignee: String(agents['ben']) }))).toBe('ok');
      const [notice] = await told('ben', 'desk.assigned');
      expect(notice).toMatchObject({ title: `T-${String(7000 + serial)} is assigned to you` });
      expect(notice!.body).toContain('Priority: Normal');
      expect(notice!.body).toContain('Team: Kettles');
      expect(notice!.body).not.toContain('cracked');
      const mine = await ticket();
      expect(said(await post('ana', `tickets/${String(mine)}/assign`, { assignee: String(agents['ana']) }))).toBe('ok');
      expect(await told('ana', 'desk.assigned')).toEqual([]);
    });

    it('a target in its last quarter is told once: to the assignee, else to the team’s leads', async () => {
      const at = Date.now();
      // Fifty of sixty minutes gone, on hours that run all week.
      const mine = await ticket({ assignee_id: String(agents['sam']) }, at - 50 * MIN);
      const nobody = await ticket({}, at - 50 * MIN);
      const before = (await told('sam', 'desk.at-risk')).length;
      expect(await notices.atRisk(desk, at)).toBeGreaterThanOrEqual(2);
      const [risk] = (await told('sam', 'desk.at-risk')).slice(before);
      expect(risk!.title).toMatch(new RegExp(`^Target at risk: T-${String(7000 + serial - 1)}, first reply due `));
      expect(risk!.body).toContain('left of a 1 hr target.');
      // No assignee: the team's lead alone.
      expect((await told('lou', 'desk.at-risk')).some((row) => row.title.includes(`T-${String(7000 + serial)}`))).toBe(true);
      expect((await told('ben', 'desk.at-risk')).some((row) => row.title.includes(`T-${String(7000 + serial)}`))).toBe(false);
      // Told once a round.
      const count = (await s.meta.db.selectFrom('adminium_notifications').select('id').where('kind', '=', 'desk.at-risk').execute()).length;
      await notices.atRisk(desk, at + MIN);
      expect((await s.meta.db.selectFrom('adminium_notifications').select('id').where('kind', '=', 'desk.at-risk').execute()).length).toBe(count);
      expect((await rows('ticket_events', `ticket_id = '${String(mine)}' AND kind = 'clock'`)).length).toBeGreaterThanOrEqual(1);
      expect(nobody).toBeGreaterThan(mine);
    });

    it('the week’s note goes in the hour of Monday’s start of business, to everyone on a team who wants it, with no one’s own figures', async () => {
      const monday = weekStartOf({ zone: 'UTC', week: { mon: [['00:00', '24:00']] }, closed: [] }, Date.now());
      await ticket({}, monday - 3 * DAY);
      await notificationPrefsRepo(s.meta).upsert(s.ids['ben']!, 'desk.week', { inApp: true, email: false, push: false });
      expect(await notices.week(desk, monday + 2 * HOUR)).toBe(0);
      expect(await notices.week(desk, monday + 10 * MIN)).toBe(3);
      const notes = await s.emails();
      expect(notes.map((one) => one.templateKey)).toEqual(['desk-week', 'desk-week', 'desk-week']);
      const [note] = notes;
      expect(note!.subject).toMatch(/^Hearth: your team’s week, /);
      expect(note!.text).toContain('This note is the same for everyone on the team.');
      expect(note!.text).not.toContain('Ana');
    });
  });
}

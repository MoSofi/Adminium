// SPDX-License-Identifier: MIT
/**
 * A HELP DESK'S SAMPLE LEFT IN FOR AN HOUR AND FOR A WEEK, on SQLite, Postgres
 * and MySQL. The desk went on by itself: a target told at risk, a queued reply
 * handed over, a mail that came back, a solved request asked about and closed,
 * one never confirmed closed, one handed back by somebody who left. Nobody did
 * any of that, so "Remove sample data" takes it with the rest. What a person
 * did keeps its ticket, and the answer names it.
 */
import { settingsRepo } from '@adminium/meta';
import type { Kysely } from 'kysely';
import { afterEach, describe, expect, it } from 'vitest';

import { deskManifest, deskTables, type Doc } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import { deskDoorRows, type DeskTableName } from '../src/desk/door-rows.js';
import { createDeskIntake, type DeskIntakeVerb } from '../src/desk/intake.js';
import type { DeskTarget } from '../src/desk/mail/rows.js';
import { createDeskMailSend } from '../src/desk/mail/send.js';
import { createDeskMailWiring, type DeskMailWiring } from '../src/desk/mail/wiring.js';
import { createDeskNotices, type DeskNotices } from '../src/desk/notices.js';
import { createDeskStaff, type DeskStaff } from '../src/desk/staff.js';
import { addressKey } from '../src/public-api/claim-code.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const BOX = 'help@hearth.example';
const PARTS = ['ticket_messages', 'ticket_notes', 'ticket_events', 'ticket_people', 'ticket_files', 'ticket_note_files', 'ticket_chat_lines', 'ticket_tags', 'ticket_clocks'];

/** The desk's tables, each part tied to its ticket as an app ties it, and ratings asked for. */
const tables = (): Doc[] =>
  deskTables().map((table) => {
    const columns = table['columns'] as Doc[];
    if (table['ref'] === 'desk_settings') return { ...table, columns: [...columns, { ref: 'ratings_on', type: 'int', nullable: true }] };
    if (!PARTS.includes(String(table['ref']))) return table;
    return { ...table, columns: columns.map((column) => (column['ref'] === 'ticket_id' ? { ref: 'ticket_id', type: 'fk', references: 'tickets', nullable: true } : column)) };
  });

const manifest = (): Doc => ({ ...deskManifest({ tables: tables() }), sampleData: { file: 'seeds/desk.sample.json' } });

/** Six requests, each about to have something done to it by the desk alone, and one nothing happens to. */
function bundle(now: number): string {
  const iso = (ms: number): string => new Date(ms).toISOString();
  const ticket = (label: string, over: Doc = {}): Doc => ({ '@label': label, code: `S-${label}`, subject: `About ${label}`, body: 'It is cracked.', name: 'Marta Kovac', email: `${label}@lumen.example`, team_id: { '@ref': 'team' }, state: 'open', customer_state: 'open', priority: 'normal', priority_rank: 2, thread_version: 1, epoch: 0, address_state: 'confirmed', created_at: iso(now - 50 * MIN), ...over });
  const wrote = (label: string, over: Doc = {}): Doc => ({ ticket_id: { '@ref': label }, side: 'customer', body: 'It is cracked.', source: 'email', created_at: iso(now - 50 * MIN), ...over });
  const week = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  return JSON.stringify({
    format: 'adminium.sample/1',
    app: 'helpdesk',
    tables: [
      { ref: 'hours', rows: [{ '@label': 'hours', time_zone: 'UTC', version: 1 }] },
      { ref: 'hour_spans', rows: week.map((weekday) => ({ hours_id: { '@ref': 'hours' }, weekday, starts: '00:00', ends: '24:00' })) },
      { ref: 'teams', rows: [{ '@label': 'team', name: 'Kettles', hours_id: { '@ref': 'hours' } }] },
      { ref: 'agents', rows: [{ '@label': 'agent', name: 'Ben Example', active: 1 }] },
      { ref: 'desk_settings', rows: [{ reopen_days: 5, unconfirmed_days: 14, close_after_days: 7, business_name: 'Hearth', ratings_on: 1 }] },
      { ref: 'sla_targets', rows: [{ priority: 'normal', first_min: 60, next_min: 120, resolution_min: 480 }] },
      {
        ref: 'tickets',
        rows: [
          ticket('risk', { sla_risk_at: iso(now - 5 * MIN), sla_miss_at: iso(now + 10 * MIN), sla_due_at: iso(now + 10 * MIN), sla_running: 1 }),
          ticket('queued'),
          ticket('bounced', { state: 'waiting', customer_state: 'waiting' }),
          ticket('due', { state: 'solved', customer_state: 'solved', solved_at: iso(now - 8 * DAY), created_at: iso(now - 9 * DAY) }),
          ticket('asked', { state: 'solved', customer_state: 'solved', solved_at: iso(now - 25 * HOUR), created_at: iso(now - 2 * DAY) }),
          ticket('silent', { state: 'new', customer_state: 'open', address_state: 'pending', unconfirmed_until: iso(now - HOUR), created_at: iso(now - 14 * DAY) }),
          ticket('given', { assignee_id: { '@ref': 'agent' } }),
          ticket('quiet'),
        ],
      },
      {
        ref: 'ticket_messages',
        rows: [
          ...['risk', 'queued', 'bounced', 'due', 'asked', 'silent', 'given', 'quiet'].map((label) => wrote(label)),
          wrote('queued', { side: 'agent', body: 'A new one is on its way.', source: 'staff', delivery: 'queued', message_id: 'queued@hearth.example', created_at: iso(now - 40 * MIN) }),
          wrote('bounced', { side: 'agent', body: 'Which colour?', source: 'staff', delivery: 'sent', message_id: 'bounced@hearth.example', created_at: iso(now - 40 * MIN) }),
        ],
      },
      { ref: 'ticket_clocks', rows: [{ ticket_id: { '@ref': 'risk' }, team_id: { '@ref': 'team' }, name: 'first', round: 1, basis: 'business', target_min: 60, used_min: 0, started_at: iso(now - 50 * MIN), running_since: iso(now - 50 * MIN), miss_at: iso(now + 10 * MIN), outcome: 'running', calendar_version: 1 }] },
    ],
  });
}

describe.each(LEGS)("a desk's sample, after the desk went on by itself — %s", (dialect, available) => {
  let s: WholeServer;
  let db: Kysely<SourceDatabase>;
  let mail: DeskMailWiring;
  let staff: DeskStaff;
  let intake: DeskIntakeVerb;
  let notices: DeskNotices;
  let desk: DeskTarget & { key: string };
  let now = 0;
  let total = 0;
  afterEach(async () => s?.close());

  const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
  const rows = (ref: string, where = '1 = 1') => s.rows(`SELECT * FROM ${real(ref)} WHERE ${where} ORDER BY id`);
  const idOf = async (label: string): Promise<string> => String((await rows('tickets', `code = 'S-${label}'`))[0]!['id']);
  const events = async (label: string) => (await rows('ticket_events', `ticket_id = ${await idOf(label)}`)).map((row) => String(row['kind']));
  const doors = () => deskDoorRows({ connectionId: desk.connectionId, view: desk.view, tickets: desk.tickets, rule: desk.rule, db, dialect: desk.dialect });
  const stamp = (name: DeskTableName, column: string, ms: number): unknown => doors().instant(name, column, ms);
  const post = (who: string, path: string, body: unknown) => s.send(who, 'POST', `/api/v1/desk/${s.connectionId}/${encodeURIComponent(s.t('tickets'))}/${path}`, body);

  async function start(): Promise<void> {
    now = Date.now();
    s = await wholeServer(dialect, manifest(), { people: { ana: ['agent'], ben: ['agent'] }, smtp: true, files: { 'seeds/desk.sample.json': bundle(now) } });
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
    intake = createDeskIntake({ meta: s.meta, addressKey: (address) => mail.keys.addressKey(address) });
    notices = createDeskNotices({ meta: s.meta });
    desk = { ...(await mail.target(reader))!, key: reader };
    await settingsRepo(s.meta).set('system.publicOrigin', 'https://desk.hearth.example');
    const added = await s.send('owner', 'POST', '/api/v1/apps/helpdesk/sample-data');
    expect(added.statusCode, added.body).toBeLessThan(300);
    await s.jobs();
    total = (await plan()).total;
    expect(await plan()).toEqual({ kept: [], changed: [], total });
  }

  const plan = async () => {
    const body = (await s.send('owner', 'POST', '/api/v1/apps/helpdesk/sample-data/remove-plan')).json() as { kept: { ref: string; title: string }[]; changed: { ref: string; title: string; columns: string[] }[]; total: number };
    return { kept: body.kept.map((row) => `${row.ref}:${row.title}`).sort(), changed: body.changed.map((row) => `${row.ref}:${row.title}:${row.columns.join(',')}`).sort(), total: body.total };
  };
  const remove = async (keepChanged = true) => {
    const reply = await s.send('owner', 'POST', '/api/v1/apps/helpdesk/sample-data/remove', { keepChanged });
    expect(reply.statusCode, reply.body).toBe(200);
    return reply.json() as { removed: number; kept: number; stayed: { ref: string; title: string | null; why: string; columns?: string[] }[] };
  };

  it.runIf(available)('goes whole after an hour and after a week: nobody did any of it', async () => {
    await start();
    await notices.atRisk(desk, now);
    expect(await events('risk')).toEqual(['clock']);
    expect(await staff.sweepQueued(desk, now)).toBe(1);
    const reply = (await rows('ticket_messages', `message_id = 'bounced@hearth.example'`))[0]!;
    expect(await mail.delivery.moved(desk, { message: { id: String(reply['id']) }, event: 'bounced', source: 'notice', reason: '5.1.1', at: now })).toBe('moved');
    expect(await events('bounced')).toContain('bounced');
    expect(await staff.closeSolved(desk, now)).toBe(1);
    expect(await intake.closeUnconfirmed(desk, now)).toBe(1);
    expect(await staff.askSurveys(desk, now)).toBe(1);
    for (const [label, state] of [['bounced', 'open'], ['due', 'closed'], ['silent', 'closed']] as const) expect((await rows('tickets', `code = 'S-${label}'`))[0]!['state'], label).toBe(state);
    expect(await rows('ticket_messages', `side = 'system'`)).not.toHaveLength(0);

    const planned = await plan();
    expect(planned).toMatchObject({ kept: [], changed: [] });
    expect(planned.total).toBeGreaterThan(total);
    expect(await remove()).toMatchObject({ removed: planned.total, kept: 0, stayed: [] });
    for (const ref of ['tickets', 'ticket_messages', 'ticket_events', 'ticket_clocks', 'agents', 'teams', 'hours']) expect(await rows(ref), ref).toEqual([]);
  }, 180_000);

  it.runIf(available)('hands back the tickets of somebody who left, and keeps only the agent whose account a person set', async () => {
    await start();
    await db.updateTable(real('agents') as never).set({ user_id: s.ids['ben'] } as never).execute();
    expect(await intake.handBack(desk, s.ids['ben']!, now)).toBe(1);
    expect(await events('given')).toEqual(['assigned']);
    expect(await plan()).toMatchObject({ kept: [], changed: ['agents:Ben Example:user_id'] });
    expect(await remove()).toMatchObject({ kept: 1, stayed: [{ ref: 'agents', title: 'Ben Example', why: 'changed', columns: ['user_id'] }] });
    expect(await rows('tickets')).toEqual([]);
  }, 180_000);

  it.runIf(available)("keeps the ticket a person answered, the desk's own lines on it or not, and says so", async () => {
    await start();
    await notices.atRisk(desk, now);
    const answered = await idOf('risk');
    expect(said(await post('ana', `tickets/${answered}/reply`, { version: 1, body: 'We will replace it.' }))).toBe('ok');
    const planned = await plan();
    expect(planned.kept.some((row) => row.startsWith('tickets:'))).toBe(true);
    const done = await remove();
    expect((await rows('tickets')).map((row) => row['code'])).toEqual(['S-risk']);
    expect(done.stayed.filter((row) => row.ref === 'tickets')).toHaveLength(1);
    expect(done.stayed.length).toBe(done.kept);
    // Its team and hours stay for it: nothing was done to them.
    expect(done.stayed.find((row) => row.ref === 'tickets')!.why).toBe('used');
  }, 180_000);

  it.runIf(available)('takes the lines an earlier server left on no list, and keeps a line that may be somebody’s', async () => {
    await start();
    const line = async (label: string, kind: string, data: Doc) => doors().insert('events', { ticket_id: await idOf(label), kind, data, at: stamp('events', 'at', now) });
    await line('risk', 'clock', { told: 'at-risk', name: 'first', round: 1 });
    await line('quiet', 'state', { why: 'closed-after', days: 7 });
    await doors().insert('messages', { ticket_id: await idOf('asked'), side: 'system', body: 'Did we help?', source: 'staff', retry_key: `survey:${await idOf('asked')}`, delivery: 'sent', created_at: stamp('messages', 'created_at', now) });
    expect(await plan()).toMatchObject({ kept: [], changed: [], total: total + 3 });
    // A customer's own confirmation carries nobody's name either.
    await line('queued', 'state', { why: 'reply' });
    expect((await plan()).kept).toHaveLength(1);
    await remove();
    expect((await rows('tickets')).map((row) => row['code'])).toEqual(['S-queued']);
  }, 180_000);
});

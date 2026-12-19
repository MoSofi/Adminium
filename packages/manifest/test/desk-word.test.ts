// SPDX-License-Identifier: MIT
/**
 * The `desk` word: a valid app, then each test breaks one thing and reads the
 * sentence that names it. And the rule that keeps the validator's sync alive:
 * the word imports only zod and its shape, and the pure core imports nothing.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { DESK_DECIDED, DESK_INTAKE_FLOOR, DESK_MIN, DESK_NEVER_PUBLIC, WORD_FLOORS, installFloorWords, validateManifest } from '../src/index.js';
import { deskManifest, deskTables, helpDeskTables, refOf, STAFF_ROLE, ticketTable, type Doc } from './ticket-desk-fixture.js';

const messages = (document: Doc): string[] => {
  const result = validateManifest(document);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};
const withTable = (ref: string, change: (table: Doc) => Doc): Doc[] => deskTables().map((table) => (table['ref'] === ref ? change(table) : table));
const withTicket = (change: (table: Doc) => Doc): Doc[] => withTable('tickets', change);
const columnsOf = (table: Doc) => table['columns'] as Doc[];
const changed = (table: Doc, ref: string, change: (column: Doc) => Doc): Doc => ({ ...table, columns: columnsOf(table).map((column) => (column['ref'] === ref ? change(column) : column)) });
const said = (document: Doc, part: string) => expect(messages(document).join('\n')).toContain(part);

describe('the desk word', () => {
  it('validates, and is a word of its own release', () => {
    expect(messages(deskManifest())).toEqual([]);
    expect(installFloorWords(deskManifest())).toContainEqual({ word: 'table.desk', path: 'requiredSchema.tables.0.desk' });
    expect(installFloorWords(deskManifest())).toContainEqual({ word: 'roles.desk', path: 'roles.0.permissions.5' });
    expect(WORD_FLOORS['table.desk']).toBe(DESK_MIN);
    expect(WORD_FLOORS['roles.desk']).toBe(DESK_MIN);
    expect(messages(deskManifest({ floor: '0.3.99' })).some((message) => message.includes(DESK_MIN))).toBe(true);
  });

  it("takes a key's intake right on an app's role, from the release that has the trusted door", () => {
    const intake = { key: 'intake', name: 'Intake', permissions: ['desk:@:intake'] };
    expect(messages(deskManifest({ roles: [STAFF_ROLE, intake], floor: DESK_INTAKE_FLOOR }))).toEqual([]);
    expect(installFloorWords(deskManifest({ roles: [STAFF_ROLE, intake], floor: DESK_INTAKE_FLOOR }))).toContainEqual({ word: 'roles.deskIntake', path: 'roles.1.permissions.0' });
    expect(WORD_FLOORS['roles.deskIntake']).toBe(DESK_INTAKE_FLOOR);
    expect(messages(deskManifest({ roles: [STAFF_ROLE, intake] })).some((message) => message.includes(DESK_INTAKE_FLOOR))).toBe(true);
  });

  it('names every table, each once, and refuses one it does not know', () => {
    const desk = ticketTable()['desk'] as { tables: Doc };
    const { held: _held, ...short } = desk.tables;
    expect(messages(deskManifest({ tables: withTicket((table) => ({ ...table, desk: { version: 1, tables: short } })) }))).not.toEqual([]);
    said(deskManifest({ tables: withTicket((table) => ({ ...table, desk: { version: 1, tables: { ...desk.tables, held: 'nowhere' } } })) }), '"nowhere" is not a table of this app');
    said(deskManifest({ tables: withTicket((table) => ({ ...table, desk: { version: 1, tables: { ...desk.tables, held: 'ticket_notes' } } })) }), '"ticket_notes" is named twice');
    said(deskManifest({ tables: withTicket((table) => ({ ...table, desk: { version: 1, tables: { ...desk.tables, held: 'tickets' } } })) }), 'the ticket table is not one of the tables it names');
    expect(messages(deskManifest({ tables: withTicket((table) => ({ ...table, desk: { version: 2, tables: desk.tables } })) }))).not.toEqual([]);
    expect(messages(deskManifest({ tables: withTicket((table) => ({ ...table, desk: { ...desk, extra: true } })) }))).not.toEqual([]);
  });

  it('refuses a missing column, a wrong type and an unmarked staff column', () => {
    said(deskManifest({ tables: withTicket((table) => ({ ...table, columns: columnsOf(table).filter((column) => column['ref'] !== 'sla_miss_at') })) }), '"tickets" has no column "sla_miss_at", which the desk reads');
    said(deskManifest({ tables: withTable('ticket_clocks', (table) => changed(table, 'used_min', (column) => ({ ...column, type: 'text', maxLength: 10 }))) }), '"ticket_clocks.used_min" must be int or bigint');
    said(deskManifest({ tables: withTable('closed_days', (table) => changed(table, 'day', (column) => ({ ...column, type: 'text', maxLength: 10 }))) }), '"closed_days.day" must be date');
    said(deskManifest({ tables: withTable('agents', (table) => changed(table, 'user_id', ({ rules: _rules, ...column }) => column)) }), '"agents.user_id" holds a staff member');
  });

  it('holds the words the engine writes, where a column is an enum of them', () => {
    const enumOf = (values: string[]) => ({ maxLength: _maxLength, ...column }: Doc): Doc => ({ ...column, type: 'enum', enum: values, nullable: false });
    expect(messages(deskManifest({ tables: withTable('ticket_clocks', (table) => changed(table, 'basis', enumOf(['business', 'calendar']))) }))).toEqual([]);
    said(deskManifest({ tables: withTable('ticket_clocks', (table) => changed(table, 'basis', enumOf(['working', 'calendar']))) }), '"ticket_clocks.basis" holds "business", "calendar"');
    said(deskManifest({ tables: withTable('ticket_clocks', (table) => changed(table, 'outcome', enumOf(['met', 'missed']))) }), '"ticket_clocks.outcome" holds "running", "met", "missed", "void"');
    said(deskManifest({ tables: withTable('ticket_ratings', (table) => changed(table, 'score', enumOf(['1', '2', '3']))) }), '"ticket_ratings.score" holds "good", "bad"');
    // What the door writes on a ticket and its history, by meaning.
    said(deskManifest({ tables: withTicket((table) => changed(table, 'priority', enumOf(['p1', 'p2']))) }), '"tickets.priority" holds "urgent", "high", "normal", "low"');
    said(deskManifest({ tables: withTable('ticket_events', (table) => changed(table, 'kind', enumOf(['created', 'reply-undelivered']))) }), '"ticket_events.kind" holds "created", "state"');
    said(deskManifest({ tables: withTable('held_mail', (table) => changed(table, 'reason', enumOf(['cc_reply']))) }), '"held_mail.reason" holds "sender-check"');
  });

  it("names the app's own person columns: a staff member or an agent, once, beside the desk's", () => {
    const desk = ticketTable()['desk'] as Doc;
    const withWorkload = (workload: Doc[], tables = deskTables()): Doc[] => tables.map((table) => (table['ref'] === 'tickets' ? { ...table, desk: { ...desk, workload } } : table));
    const macros = (table: Doc): Doc => ({ ...table, columns: [...columnsOf(table), { ref: 'set_agent_id', type: 'fk', references: 'agents', nullable: true }] });
    const tables = deskTables().map((table) => (table['ref'] === 'macros' ? macros(table) : table));
    expect(messages(deskManifest({ tables: withWorkload([{ table: 'macros', column: 'owner_user_id' }, { table: 'macros', column: 'set_agent_id' }], tables) }))).toEqual([]);
    said(deskManifest({ tables: withWorkload([{ table: 'nowhere', column: 'x' }], tables) }), '"nowhere" is not a table of this app');
    said(deskManifest({ tables: withWorkload([{ table: 'macros', column: 'gone' }], tables) }), '"macros" has no column "gone"');
    said(deskManifest({ tables: withWorkload([{ table: 'macros', column: 'name' }], tables) }), '"macros.name" is a person column only if it holds a staff member (rules.staff) or links to "agents"');
    said(deskManifest({ tables: withWorkload([{ table: 'tickets', column: 'assignee_id' }], tables) }), '"tickets.assignee_id" is a person column already');
    said(deskManifest({ tables: withWorkload([{ table: 'ticket_messages', column: 'author_id' }], tables) }), '"ticket_messages.author_id" is a person column already');
    said(deskManifest({ tables: withWorkload([{ table: 'macros', column: 'owner_user_id' }, { table: 'macros', column: 'owner_user_id' }], tables) }), '"macros.owner_user_id" is named twice');
  });

  it('holds what posts a row once, and the ticket code, unique', () => {
    said(deskManifest({ tables: withTable('ticket_messages', (table) => changed(table, 'inbound_event', ({ unique: _unique, ...column }) => column)) }), '"ticket_messages.inbound_event" is what posts a row once');
    said(deskManifest({ tables: withTable('held_mail', (table) => changed(table, 'inbound_event', ({ unique: _unique, ...column }) => column)) }), '"held_mail.inbound_event" is what posts a row once');
    said(deskManifest({ tables: withTable('ticket_chat_lines', ({ unique: _unique, ...table }) => table) }), '"ticket_chat_lines" holds (ticket_id, chat_message_id) unique');
    said(deskManifest({ tables: withTable('ticket_clocks', ({ unique: _unique, ...table }) => table) }), '"ticket_clocks" holds (ticket_id, name, round) unique');
    said(deskManifest({ tables: withTicket((table) => changed(table, 'code', ({ unique: _unique, ...column }) => column)) }), '"tickets.code" names one ticket');
    // The desk opens tickets itself: Adminium makes each one's code.
    said(deskManifest({ tables: withTicket((table) => changed(table, 'code', ({ rules: _rules, ...column }) => column)) }), '"tickets.code" is made by Adminium for each ticket the desk opens');
    expect(messages(deskManifest({ tables: withTicket((table) => changed(table, 'code', (column) => ({ ...column, rules: { code: { prefix: 'T-', length: 6 } } }))) }))).toEqual([]);
  });

  it('stands alone beside capacity, booking, occupies and leave, and is one to an app', () => {
    said(deskManifest({ tables: withTicket((table) => ({ ...table, occupies: { resource: 'assignee_id', start: 'created_at', minutes: 'priority_rank' } })) }), 'a ticket table places its own rows');
    const second = { ...ticketTable(), ref: 'tickets_two' };
    said(deskManifest({ tables: [...deskTables(), second] }), 'an app has one desk, and "tickets" already is it');
  });

  it('holds the states to the desk\'s six', () => {
    const states = (over: Doc) => deskManifest({ tables: withTicket((table) => ({ ...table, states: { ...(table['states'] as Doc), ...over } })) });
    const moves = (ticketTable()['states'] as { moves: Record<string, string[]> }).moves;
    said(states({ moves: { ...moves, closed: ['open'] } }), 'a ticket moves exactly as the desk does');
    said(states({ moves: { ...moves, open: [{ to: 'solved', roles: ['agent'] }, 'waiting', 'on_hold'] } }), 'a ticket moves exactly');
    said(states({ initial: 'open' }), 'a ticket starts in "new"');
    said(states({ column: 'priority' }), 'a ticket keeps its state in "state"');
    said(states({ starts: ['open'] }), 'a ticket starts where the desk decides');
    said(states({ actions: [{ id: 'solve', label: 'Solve', move: { to: 'solved' } }] }), 'moved through the desk door, not a record button');
    said(states({ timed: [{ from: 'solved', to: 'closed', at: { column: 'solved_at', plus: { days: 7 } } }] }), 'closed by the desk itself after its set time');
    said(states({ children: { ticket_messages: { via: 'ticket_id', moveOnCreate: 'open' } } }), 'the door moves it, not a new "ticket_messages" row');
    said(deskManifest({ tables: withTicket(({ states: _states, ...table }) => table) }), 'a ticket table keeps the ticket states');
  });

  it('refuses a formula or stamp on what the desk decides, on a kept row, and one that reads it', () => {
    for (const ref of DESK_DECIDED.filter((column) => column === 'thread_version' || column === 'priority_rank')) {
      said(deskManifest({ tables: withTicket((table) => changed(table, ref, (column) => ({ ...column, rules: { formula: { add: [1, 1] } } }))) }), `"tickets.${ref}" is written by the desk door`);
    }
    said(deskManifest({ tables: withTable('ticket_clocks', (table) => changed(table, 'used_min', (column) => ({ ...column, rules: { formula: { add: [1, 1] } } }))) }), '"ticket_clocks.used_min" is written by the desk door');
    const reader = (table: Doc): Doc => ({ ...table, columns: [...columnsOf(table), { ref: 'twice', type: 'int', nullable: true, rules: { formula: { mul: ['thread_version', 2] } } }] });
    said(deskManifest({ tables: withTicket(reader) }), 'reads a column the desk decides');
    const stamped = (table: Doc): Doc => ({ ...table, columns: [...columnsOf(table), { ref: 'moved_at', type: 'timestamptz', nullable: true, rules: { stamp: { set: 'now', on: { columns: ['state'] } } } }] });
    said(deskManifest({ tables: withTicket(stamped) }), 'watches a column the desk decides');
  });

  it('gives no role, rule or staff-only public door a way to write them', () => {
    said(deskManifest({ roles: [{ ...STAFF_ROLE, permissions: [...STAFF_ROLE.permissions, 'table:@tickets:update'] }] }), 'holds table:@tickets:update');
    said(deskManifest({ roles: [{ ...STAFF_ROLE, permissions: [...STAFF_ROLE.permissions, 'table:@ticket_messages:create'] }] }), 'holds table:@ticket_messages:create');
    said(deskManifest({ roles: [{ ...STAFF_ROLE, permissions: [...STAFF_ROLE.permissions, 'table:@customers:*'] }] }), 'holds table:@customers:*');
    // A setup table is the desk's settings: staff edit it under their grants.
    expect(messages(deskManifest({ roles: [{ ...STAFF_ROLE, permissions: [...STAFF_ROLE.permissions, 'table:@sla_targets:update', 'table:@closed_days:create'] }] }))).toEqual([]);
    const rule = { key: 'x', name: { 'en-US': 'X' }, enabled: true, trigger: { kind: 'record', event: 'updated', table: 'tickets' }, graph: { version: 1, nodes: [{ id: 't', kind: 'trigger', title: 'When' }, { id: 'w', kind: 'action', title: 'write', action: { kind: 'record.update', values: { priority: 'high' } } }] } };
    said(deskManifest({ extra: { automations: [rule] } }), 'a rule writes "tickets", a desk table');
    for (const key of DESK_NEVER_PUBLIC) {
      const entry = { table: refOf(key), methods: ['GET'], select: ['id'] };
      expect(messages(deskManifest({ extra: { publicAccess: [entry] } })).join('\n')).toContain(`"${refOf(key)}" is for staff alone`);
    }
  });

  it('keeps the desk rights to an app\'s roles', () => {
    const addOn: Doc = {
      kind: 'add-on',
      manifestVersion: 1,
      key: 'desk-tools',
      name: 'Desk tools',
      version: '1.0.0',
      publisher: { id: 'adminium', name: 'Adminium' },
      license: 'MIT',
      description: { key: 'kit.description', fallback: 'Tools.' },
      categories: ['data'],
      compatibility: { minAdminiumVersion: DESK_MIN },
      addOn: { attaches: [{ app: '*', range: '*' }], connect: { kind: 'none' }, hostApi: 1 },
      requiredSchema: { prefixed: true, tables: [{ ref: 'packs', columns: [{ ref: 'id', type: 'int', role: 'pk' }] }] },
      roles: [{ key: 'lead', name: 'Lead', permissions: ['desk:@:merge'] }],
    };
    expect(messages(addOn).join('\n')).toContain('"desk:@:merge" is given by an app\'s role, never an add-on\'s');
  });

  it('keeps its files apart: the word imports zod and its shape, the shape and the core import nothing else', () => {
    const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
    const importsOf = (file: string) => [...readFileSync(file, 'utf8').matchAll(/^import[^'"]*['"]([^'"]+)['"]/gm)].map((match) => match[1]!);
    expect(importsOf(join(src, 'desk-word.ts')).sort()).toEqual(['./desk-shape.js', 'zod']);
    expect(importsOf(join(src, 'desk-shape.ts'))).toEqual([]);
    for (const file of readdirSync(join(src, 'desk'))) {
      for (const from of importsOf(join(src, 'desk', file))) expect(from.startsWith('./'), `${file} imports ${from}`).toBe(true);
    }
    // Nothing the validator reaches imports the pure core.
    for (const file of ['schema.ts', 'words.ts', 'desk-word.ts']) expect(importsOf(join(src, file)).some((from) => from.includes('/desk/'))).toBe(false);
  });
});

describe("a ticket's own link", () => {
  const linked = (expires: Doc | null, claim: Doc = { by: 'token', column: 'link_code', own: true, address: 'email', expires: 'link_expires_at' }): Doc =>
    deskManifest({
      tables: withTicket((table) => {
        let next = changed(table, 'link_code', (column) => ({ ...column, maxLength: 40, rules: { code: { length: 20, hiddenFromStaff: true } } }));
        if (expires !== null) next = changed(next, 'link_expires_at', (column) => ({ ...column, ...expires }));
        return next;
      }),
      extra: { publicKeys: { 'ticket-link': {} }, publicAccess: [{ key: 'ticket-link', table: 'tickets', methods: ['GET'], select: ['id', 'code', 'subject'], claim }] },
    });
  const aboutExpiry = (document: Doc): string[] => messages(document).filter((line) => line.includes("ticket's link"));

  it('ends on a date that is never empty', () => {
    expect(aboutExpiry(linked({ nullable: false, default: '1970-01-01T00:00:00Z' }))).toEqual([]);
    expect(aboutExpiry(linked({ nullable: true })).join('\n')).toContain('may not be empty, or the link never ends');
  });

  it('names where its end is kept', () => {
    expect(aboutExpiry(linked(null, { by: 'token', column: 'link_code', own: true, address: 'email' })).join('\n')).toContain('names the column its end is kept in');
  });
});

describe("the desk's help centre", () => {
  const help = (tables: Doc[], extra?: Doc): Doc => deskManifest({ tables, ...(extra === undefined ? {} : { extra }) });
  const helpTable = (ref: string, change: (table: Doc) => Doc): Doc[] => helpDeskTables().map((table) => (table['ref'] === ref ? change(table) : table));

  it('names its articles and its missed searches, and needs neither', () => {
    expect(messages(help(helpDeskTables()))).toEqual([]);
    expect(messages(deskManifest())).toEqual([]);
  });

  it('refuses a table it does not know, one the desk names already, and one table for both', () => {
    said(help(helpDeskTables({ articles: 'nowhere', misses: 'kb_misses' })), '"nowhere" is not a table of this app');
    said(help(helpDeskTables({ articles: refOf('topics'), misses: 'kb_misses' })), 'is a table the desk names already');
    said(help(helpDeskTables({ articles: 'kb_articles', misses: 'kb_articles' })), 'the articles and the missed searches are two tables');
  });

  it("holds the columns its search reads and its count writes, and an article's visibility", () => {
    const noBody = helpTable('kb_articles', (table) => ({ ...table, columns: columnsOf(table).filter((column) => column['ref'] !== 'body') }));
    expect(messages(help(noBody)).join('\n')).toContain('body');
    const wrongWord = helpTable('kb_articles', (table) => changed(table, 'visibility', (column) => ({ ...column, enum: ['draft', 'shown'] })));
    expect(messages(help(wrongWord))).not.toEqual([]);
  });

  it('counts a miss once per query and language: the pair is unique', () => {
    said(help(helpTable('kb_misses', ({ unique: _unique, ...table }) => table)), '"kb_misses" holds (query, language) unique');
  });

  it('keeps the missed searches from every public door, and lets the articles have one', () => {
    const door = (table: string) => ({ publicAccess: [{ table, methods: ['GET'], select: ['id', 'title'] }] });
    said(help(helpDeskTables(), door('kb_misses')), '"kb_misses" is for staff alone: it has no public door');
    expect(messages(help(helpDeskTables(), door('kb_articles'))).join('\n')).not.toContain('for staff alone');
  });
});

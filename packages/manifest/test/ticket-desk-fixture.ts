// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The smallest app with a valid `desk` word, built from the fixed shape so it
 * can never drift from it: each test breaks one thing.
 */
import {
  DESK_COLUMNS,
  DESK_HELP_COLUMNS,
  DESK_HELP_UNIQUE_SETS,
  DESK_INITIAL,
  DESK_KEPT_KEYS,
  DESK_MIN,
  DESK_MOVES,
  DESK_SETUP_COLUMNS,
  DESK_SETUP_KEYS,
  DESK_STATES,
  DESK_TICKET_COLUMNS,
  DESK_UNIQUE_COLUMNS,
  DESK_UNIQUE_SETS,
  type DeskColumnKind,
  type DeskKeptKey,
  type DeskSetupKey,
  type DeskTableKey,
} from '../src/desk-shape.js';

export type Doc = Record<string, unknown>;

const SNAKE: Record<DeskTableKey, string> = {
  agents: 'agents',
  teams: 'teams',
  teamMembers: 'team_members',
  inboxes: 'inboxes',
  topics: 'topics',
  tags: 'tags',
  macros: 'macros',
  rules: 'routing_rules',
  targets: 'sla_targets',
  hours: 'hours',
  spans: 'hour_spans',
  closures: 'closed_days',
  settings: 'desk_settings',
  ratings: 'ticket_ratings',
  messages: 'ticket_messages',
  notes: 'ticket_notes',
  events: 'ticket_events',
  people: 'ticket_people',
  files: 'ticket_files',
  noteFiles: 'ticket_note_files',
  chatLines: 'ticket_chat_lines',
  ticketTags: 'ticket_tags',
  clocks: 'ticket_clocks',
  mergeMoves: 'ticket_merge_moves',
  held: 'held_mail',
  customers: 'customers',
  emails: 'customer_emails',
};
export const refOf = (key: DeskTableKey): string => SNAKE[key];

function column(ref: string, kind: DeskColumnKind): Doc {
  if (ref === 'id') return { ref, type: 'int', role: 'pk' };
  switch (kind) {
    case 'key':
      return { ref, type: 'text', maxLength: 36, nullable: true };
    case 'staff':
      return { ref, type: 'text', maxLength: 36, nullable: true, rules: { staff: true } };
    case 'day':
      return { ref, type: 'date', nullable: true };
    case 'int':
    case 'flag':
      return { ref, type: 'int', nullable: true };
    case 'word':
      return { ref, type: 'text', maxLength: 40, nullable: true };
    case 'text':
      // A message's text runs long, and its whole original longer: unbounded text columns.
      return ref === 'body' || ref === 'full_text' ? { ref, type: 'text', nullable: true } : { ref, type: 'text', maxLength: 191, nullable: true };
    case 'time':
      return { ref, type: 'timestamptz', nullable: true };
    case 'json':
      return { ref, type: 'json', nullable: true };
  }
}

function kept(key: DeskKeptKey): Doc {
  const single = new Set(DESK_UNIQUE_COLUMNS[key] ?? []);
  const columns = Object.entries(DESK_COLUMNS[key]).map(([ref, kind]) => {
    const made = column(ref, kind as DeskColumnKind);
    return single.has(ref) ? { ...made, unique: true } : made;
  });
  const unique = DESK_UNIQUE_SETS[key];
  return { ref: refOf(key), columns, ...(unique === undefined ? {} : { unique }) };
}

function setup(key: DeskSetupKey): Doc {
  const wanted: Record<string, DeskColumnKind> = { ...(key === 'teamMembers' ? { id: 'key' } : {}), ...DESK_SETUP_COLUMNS[key] };
  return { ref: refOf(key), columns: Object.entries(wanted).map(([ref, kind]) => column(ref, kind)) };
}

export const ticketTable = (): Doc => ({
  ref: 'tickets',
  columns: [
    // The running number a ticket's code is made from, when the desk opens one.
    { ref: 'code_seq', type: 'int', nullable: true, rules: { sequence: { start: 1001 } } },
    ...Object.entries(DESK_TICKET_COLUMNS).map(([ref, kind]) => {
      if (ref === 'state') return { ref, type: 'enum', enum: [...DESK_STATES], default: DESK_INITIAL };
      if (ref === 'code') return { ref, type: 'text', maxLength: 20, nullable: true, unique: true, rules: { format: { from: 'code_seq', prefix: 'T-' } } };
      return column(ref, kind as DeskColumnKind);
    }),
  ],
  states: { column: 'state', initial: DESK_INITIAL, moves: Object.fromEntries(DESK_STATES.map((state) => [state, [...DESK_MOVES[state]]])) },
  desk: { version: 1, tables: Object.fromEntries([...DESK_SETUP_KEYS, ...DESK_KEPT_KEYS].map((key) => [key, refOf(key)])) },
});

export const deskTables = (): Doc[] => [ticketTable(), ...DESK_SETUP_KEYS.map(setup), ...DESK_KEPT_KEYS.map(kept)];

/** The help centre's two tables, as the desk word's `help` names them. */
export const helpTables = (): Doc[] => [
  { ref: 'kb_articles', columns: [...Object.entries(DESK_HELP_COLUMNS.articles).map(([ref, kind]) => (ref === 'visibility' ? { ref, type: 'enum', enum: ['draft', 'public', 'internal'], default: 'draft' } : column(ref, kind))), { ref: 'slug', type: 'text', maxLength: 120, nullable: true }] },
  { ref: 'kb_misses', columns: Object.entries(DESK_HELP_COLUMNS.misses).map(([ref, kind]) => column(ref, kind)), unique: (DESK_HELP_UNIQUE_SETS.misses ?? []).map((set) => [...set]) },
];

/** The desk with a help centre: the ticket table's word names its two tables. */
export const helpDeskTables = (help: Doc = { articles: 'kb_articles', misses: 'kb_misses' }): Doc[] => [
  ...deskTables().map((table) => (table['ref'] === 'tickets' ? { ...table, desk: { ...(table['desk'] as Doc), help } } : table)),
  ...helpTables(),
];

export const STAFF_ROLE = { key: 'agent', name: 'Agent', permissions: ['table:@tickets:read', 'table:@ticket_messages:read', 'table:@tags:create', 'table:@tags:update', 'page:@desk-tickets:view', 'desk:@:assign'] };

export function deskManifest(over: { tables?: Doc[]; roles?: unknown[]; extra?: Doc; floor?: string } = {}): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'helpdesk',
    name: 'Help desk',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'AGPL-3.0-only',
    description: { key: 'mft.helpdesk.desc', fallback: 'Tickets.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: over.floor ?? DESK_MIN, engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'desk', label: { 'en-US': 'Desk' }, order: 1 }],
    requiredSchema: { prefixed: true, tables: over.tables ?? deskTables() },
    roles: over.roles ?? [STAFF_ROLE],
    pages: [{ ref: 'desk-tickets', template: 'page-crud', title: { key: 't.tickets', fallback: 'Tickets' }, nav: { group: 'desk', icon: 'list', order: 1 }, bindings: { rows: 'tickets' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
    ...(over.extra ?? {}),
  };
}

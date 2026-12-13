// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The fixed shape of an app's help desk: the short names its tables go by in
 * the `desk` word, the columns the engine reads and writes, the states of a
 * ticket, and the columns only the engine decides.
 *
 * IMPORTS NOTHING. The validator's sync copies this file flat into every app,
 * and the pure core under `./desk/` reads it from there too.
 *
 * Two kinds of table. A KEPT table is written by the desk door alone: its rows
 * are a ticket's thread, history and clocks, and a person reaches them only
 * through the door's verbs. A SETUP table is the desk's settings and lists:
 * staff edit it as any table, under their role's grants, and the door reads it.
 * The ticket table, which carries the word, is kept.
 *
 * A first cut, for the door's later verbs to fill in: each column below is one
 * the plan already names. A verb that needs another adds it here, before the
 * release, and the app follows this file.
 */

/** The first Adminium that reads the desk word. The release round sets the real version here, in this one edit. */
export const DESK_MIN = '0.4.0-rc.3';

/**
 * The desk's own settings and lists, which staff edit and the door reads, and
 * the ratings its customers give, which the public door writes. None of them
 * is held to the door: each is written under its writer's own grants.
 */
export const DESK_SETUP_KEYS = ['agents', 'teams', 'teamMembers', 'inboxes', 'topics', 'tags', 'macros', 'rules', 'targets', 'hours', 'spans', 'closures', 'settings', 'ratings'] as const;

/** The tables only the desk door writes, beside the ticket table itself. */
export const DESK_KEPT_KEYS = ['messages', 'notes', 'events', 'people', 'files', 'noteFiles', 'chatLines', 'ticketTags', 'clocks', 'mergeMoves', 'held', 'customers', 'emails'] as const;

/** Every table the `desk` word names. */
export const DESK_TABLE_KEYS = [...DESK_SETUP_KEYS, ...DESK_KEPT_KEYS] as const;

export type DeskSetupKey = (typeof DESK_SETUP_KEYS)[number];
export type DeskKeptKey = (typeof DESK_KEPT_KEYS)[number];
export type DeskTableKey = (typeof DESK_TABLE_KEYS)[number];

/** What kind of value a fixed column holds. */
export type DeskColumnKind = 'key' | 'staff' | 'day' | 'int' | 'flag' | 'word' | 'text' | 'time' | 'json';

/** The manifest column types each kind may be declared as. */
export const DESK_KIND_TYPES: Readonly<Record<DeskColumnKind, readonly string[]>> = {
  key: ['id', 'int', 'bigint', 'uuid', 'text', 'fk'],
  staff: ['text'],
  day: ['date'],
  int: ['int', 'bigint'],
  flag: ['int', 'bool'],
  word: ['text', 'enum'],
  text: ['text'],
  time: ['timestamptz'],
  json: ['json', 'text'],
};

/**
 * The columns of the ticket table, which carries the word. `body`, `name` and
 * `email` are what a chat or a web form hands in. `thread_version` only goes
 * up: each public message, merge, undo and split adds one. The `sla_*`
 * instants and `priority_rank` let the queue filter and sort in SQL with the
 * server's own now.
 */
export const DESK_TICKET_COLUMNS = {
  id: 'key',
  code: 'text',
  subject: 'text',
  body: 'text',
  name: 'text',
  email: 'text',
  customer_id: 'key',
  inbox_id: 'key',
  team_id: 'key',
  assignee_id: 'key',
  topic_id: 'key',
  state: 'word',
  customer_state: 'word',
  portal_open: 'flag',
  priority: 'word',
  priority_rank: 'int',
  source: 'word',
  language: 'word',
  thread_version: 'int',
  merged_into: 'key',
  follow_up_of: 'key',
  /** When a person marked it as spam: out of every queue and figure, listed under held mail, until it is let back in. */
  spam_at: 'time',
  sla_risk_at: 'time',
  sla_miss_at: 'time',
  sla_due_at: 'time',
  sla_running: 'flag',
  unconfirmed_until: 'time',
  link_code: 'text',
  link_expires_at: 'time',
  link_stopped: 'flag',
  epoch: 'int',
  /** How far the address is proven: `unverified`, `pending` or `confirmed` (`desk/mail.ts`). */
  address_state: 'word',
  /** When it was last given to a person: the "next person" pick asks who has waited longest. */
  assigned_at: 'time',
  created_at: 'time',
  solved_at: 'time',
  closed_at: 'time',
  updated_at: 'time',
} as const satisfies Readonly<Record<string, DeskColumnKind>>;

/** The columns of each kept table. Every row a merge can move keeps `merged_from`, so an undo can move it back. */
export const DESK_COLUMNS = {
  messages: {
    id: 'key',
    ticket_id: 'key',
    side: 'word',
    author_id: 'key',
    customer_id: 'key',
    body: 'text',
    /** The whole text as it came, before the quoted history was cut: "Full original". */
    full_text: 'text',
    source: 'word',
    message_id: 'text',
    message_id_key: 'text',
    inbound_event: 'text',
    dedupe_key: 'text',
    retry_key: 'text',
    delivery: 'word',
    /** An agent's reply: the state the ticket takes once the mail has gone (Waiting, On hold, Solved), never before. */
    then_state: 'word',
    sender_trust: 'word',
    /**
     * Who the words are from, when a mail brought them: the mail's own `From`
     * (and its keyed digest), whoever's ticket it was put on. Empty for words
     * typed on the customer side or by staff, which are the ticket's own. An
     * erase and an export follow this address, never the ticket.
     */
    address: 'text',
    address_key: 'text',
    received_at: 'time',
    created_at: 'time',
    merged_from: 'key',
  },
  /** `address`: as a message's, for a held mail let in as a note; empty for a note a person wrote. */
  notes: { id: 'key', ticket_id: 'key', author_id: 'key', body: 'text', address: 'text', address_key: 'text', created_at: 'time', merged_from: 'key' },
  events: { id: 'key', ticket_id: 'key', kind: 'word', by_user_id: 'text', from_state: 'word', to_state: 'word', data: 'json', at: 'time' },
  /** A Cc on a ticket: the people on the mail, going forward. It grants no history and no portal. `state`: `kept`, or `pending` an agent's click. */
  people: { id: 'key', ticket_id: 'key', address: 'text', address_key: 'text', name: 'text', state: 'word', added_at: 'time', merged_from: 'key' },
  files: { id: 'key', ticket_id: 'key', message_id: 'key', file_id: 'text', name: 'text', type: 'text', size: 'int', scanned: 'word', created_at: 'time', merged_from: 'key' },
  noteFiles: { id: 'key', ticket_id: 'key', note_id: 'key', file_id: 'text', name: 'text', type: 'text', size: 'int', scanned: 'word', created_at: 'time', merged_from: 'key' },
  /**
   * A chat's lines, copied for staff alone. Live chat's sweep never reaches them. `address`: the one the
   * visitor typed, on every line of their chat, so an erase or a download follows their words to whichever
   * ticket the chat was added to, never to that ticket's own customer.
   */
  chatLines: { id: 'key', ticket_id: 'key', chat_message_id: 'text', side: 'word', body: 'text', address: 'text', at: 'time', merged_from: 'key' },
  ticketTags: { id: 'key', ticket_id: 'key', tag_id: 'key', merged_from: 'key' },
  /**
   * One row per round of a clock. `used_min` is counted up to the last
   * checkpoint, and a running round counts on from `running_since`. `miss_at`
   * is the instant the round went past its target, kept once reached. A
   * stopped round never changes again.
   */
  clocks: {
    id: 'key',
    ticket_id: 'key',
    team_id: 'key',
    topic_id: 'key',
    name: 'word',
    round: 'int',
    basis: 'word',
    target_min: 'int',
    used_min: 'int',
    started_at: 'time',
    running_since: 'time',
    miss_at: 'time',
    stopped_at: 'time',
    outcome: 'word',
    calendar_version: 'int',
  },
  /** Every row a merge moved, and the ticket it came from: an undo plays these back. */
  mergeMoves: { id: 'key', merge_id: 'text', table_key: 'word', row_id: 'text', from_ticket: 'key', at: 'time' },
  /** Mail waiting for a person, in full plain text, and why. */
  held: {
    id: 'key',
    inbox_id: 'key',
    ticket_id: 'key',
    inbound_event: 'text',
    reason: 'word',
    address: 'text',
    address_key: 'text',
    subject: 'text',
    body: 'text',
    sender_trust: 'word',
    received_at: 'time',
    state: 'word',
    decided_by: 'text',
    decided_at: 'time',
  },
  /** `email` is the one address that signs in. A typed address grants nothing. */
  customers: { id: 'key', name: 'text', email: 'text', language: 'word', created_at: 'time' },
  emails: { id: 'key', customer_id: 'key', address: 'text', address_key: 'text', state: 'word', confirmed_at: 'time' },
} as const satisfies Readonly<Record<DeskKeptKey, Readonly<Record<string, DeskColumnKind>>>>;

/**
 * The columns the engine reads of the desk's own settings and lists. An app may
 * add more; these it must have, under these names. A key is whatever the app's
 * key is. Saved replies and routing rules are filled in by their verbs.
 */
export const DESK_SETUP_COLUMNS = {
  agents: { id: 'key', user_id: 'staff', name: 'text', active: 'flag' },
  teams: { id: 'key', name: 'text', hours_id: 'key' },
  teamMembers: { team_id: 'key', agent_id: 'key' },
  /** A support address: mail to it opens tickets of this inbox, for its team, at its priority. */
  inboxes: { id: 'key', name: 'text', address: 'text', team_id: 'key', priority: 'word' },
  /** `kind`: `privacy` for a data-protection request, whose clock runs on the calendar. */
  topics: { id: 'key', kind: 'word' },
  tags: { id: 'key', name: 'text' },
  /**
   * A saved reply: its words, with placeholders the server fills, and what it
   * does with them. `scope` `shared` is everyone's, `personal` its owner's
   * alone. The `set_*` and `add_tag_id` columns are its actions; a state other
   * than one a person sets (Open, Waiting, On hold, Solved) is not taken.
   */
  macros: {
    id: 'key',
    name: 'text',
    body: 'text',
    scope: 'word',
    owner_user_id: 'staff',
    set_state: 'word',
    set_priority: 'word',
    set_assignee_id: 'key',
    set_team_id: 'key',
    add_tag_id: 'key',
    active: 'flag',
  },
  /**
   * A routing rule: WHEN every condition of `when_match` holds (`desk/route.ts`),
   * THEN a team, a person or the team's next person, a priority, a tag. Every
   * rule that matches runs, in `position` order; a later value replaces an
   * earlier one.
   */
  rules: {
    id: 'key',
    position: 'int',
    active: 'flag',
    when_match: 'json',
    then_team_id: 'key',
    then_assignee_id: 'key',
    then_spread: 'flag',
    then_priority: 'word',
    then_tag_id: 'key',
  },
  /** Minutes per priority: the first reply, each next reply, and the resolution. */
  targets: { id: 'key', priority: 'word', first_min: 'int', next_min: 'int', resolution_min: 'int' },
  /** A calendar: its zone, and a version that goes up with each edit, so a clock knows which it was counted on. */
  hours: { id: 'key', time_zone: 'text', version: 'int' },
  /** A weekly span, written in the calendar's own time: `HH:MM` to `HH:MM`; an end not after the start runs past midnight. */
  spans: { id: 'key', hours_id: 'key', weekday: 'word', starts: 'text', ends: 'text' },
  /** A closed day, copied in: a holiday calendar's days are written here, never read live. */
  closures: { id: 'key', hours_id: 'key', day: 'day', source: 'word' },
  /**
   * One row. `per_person` is the switch that lets the desk's own figures show
   * one person's workload; `web_form_on` takes requests from the web form;
   * `reopen_days` is how long after a solve a reply reopens a request rather
   * than opening a follow-up; `unconfirmed_days` how long a request nobody
   * confirms waits before it closes; `close_after_days` how long a solved
   * request waits before the desk closes it; `business_name` the name its
   * mail is signed with.
   */
  settings: { id: 'key', per_person: 'flag', web_form_on: 'flag', reopen_days: 'int', unconfirmed_days: 'int', close_after_days: 'int', business_name: 'text' },
  /** A customer's answer to "Did we help?": one a ticket, `good` or `bad`. */
  ratings: { id: 'key', ticket_id: 'key', score: 'word', answered_at: 'time' },
} as const satisfies Readonly<Record<DeskSetupKey, Readonly<Record<string, DeskColumnKind>>>>;

/**
 * The help centre's tables, named in the word's optional `help`: the articles,
 * which staff write and the customer side reads, and the searches that found
 * nothing, which the desk counts on the server (a browser never decides that
 * figure). Neither is held to the door: staff edit and clear them under their
 * grants. The desk's own search reads only an article that is `public` and
 * published, in the reader's language.
 */
export const DESK_HELP_KEYS = ['articles', 'misses'] as const;
export type DeskHelpKey = (typeof DESK_HELP_KEYS)[number];

export const DESK_HELP_COLUMNS = {
  articles: { id: 'key', title: 'text', summary: 'text', body: 'text', visibility: 'word', language: 'word', published_at: 'time' },
  /** One row a query and a language: how often it found nothing, and when last. */
  misses: { id: 'key', query: 'text', language: 'word', count: 'int', last_at: 'time' },
} as const satisfies Readonly<Record<DeskHelpKey, Readonly<Record<string, DeskColumnKind>>>>;

/** The words the desk reads an article's columns by. */
export const DESK_HELP_WORDS = {
  articles: { visibility: ['draft', 'public', 'internal'] },
} as const satisfies Readonly<Partial<Record<DeskHelpKey, Readonly<Record<string, readonly string[]>>>>>;

/** A missed search is counted on one row a query and a language, so two at once never make two rows. */
export const DESK_HELP_UNIQUE_SETS: Readonly<Partial<Record<DeskHelpKey, readonly (readonly string[])[]>>> = {
  misses: [['query', 'language']],
};

/** The sets of columns a kept table holds unique, beside the single unique columns below. */
export const DESK_UNIQUE_SETS: Readonly<Partial<Record<DeskKeptKey, readonly (readonly string[])[]>>> = {
  people: [['ticket_id', 'address_key']],
  chatLines: [['ticket_id', 'chat_message_id']],
  ticketTags: [['ticket_id', 'tag_id']],
  clocks: [['ticket_id', 'name', 'round']],
};

/** The columns that post a row once: a retry, or a second door, finds the first and writes nothing. */
export const DESK_UNIQUE_COLUMNS: Readonly<Partial<Record<DeskKeptKey, readonly string[]>>> = {
  messages: ['inbound_event', 'dedupe_key', 'retry_key'],
  held: ['inbound_event'],
  emails: ['address_key'],
};

/**
 * The kept tables a merge moves and an undo moves back: each holds
 * `merged_from`. A ticket's Cc's never move: who may read one ticket is never
 * carried onto another (its `people.merged_from` is kept, unused).
 */
export const DESK_MOVED_KEYS: readonly DeskKeptKey[] = ['messages', 'notes', 'files', 'noteFiles', 'chatLines', 'ticketTags'];

/** The kept tables with no public door at all: staff-only, so no filter mistake can show one to a customer. */
export const DESK_NEVER_PUBLIC: readonly DeskKeptKey[] = ['notes', 'noteFiles', 'chatLines', 'events', 'clocks', 'mergeMoves', 'held', 'people'];

/** The six states of a ticket. Their labels may be renamed; their meaning is fixed. */
export const DESK_STATES = ['new', 'open', 'waiting', 'on_hold', 'solved', 'closed'] as const;
export type DeskState = (typeof DESK_STATES)[number];

/** The state a ticket starts in. */
export const DESK_INITIAL: DeskState = 'new';

/**
 * The moves between them. A customer's reply moves Waiting or Solved back to
 * Open and leaves On hold alone; Closed is set by the desk after a set time, and
 * a reply to it makes a linked follow-up rather than a move.
 */
export const DESK_MOVES: Readonly<Record<DeskState, readonly DeskState[]>> = {
  new: ['open', 'waiting', 'on_hold', 'solved', 'closed'],
  open: ['waiting', 'on_hold', 'solved'],
  waiting: ['open', 'on_hold', 'solved'],
  on_hold: ['open', 'waiting', 'solved'],
  solved: ['open', 'closed'],
  closed: [],
};

/** What a customer sees a ticket's state as: On hold reads as Open. */
export const DESK_CUSTOMER_STATES = ['new', 'open', 'waiting', 'solved', 'closed'] as const;

/** The clocks of a ticket. */
export const DESK_CLOCKS = ['first', 'next', 'resolution'] as const;
export type DeskClockName = (typeof DESK_CLOCKS)[number];

/**
 * The values of the word columns the engine writes or reads by meaning. A
 * column declared as an enum holds exactly these; one declared as text holds
 * them as written.
 */
export const DESK_WORDS = {
  messages: {
    side: ['customer', 'agent', 'system'],
    source: ['email', 'web', 'portal', 'chat', 'staff'],
    then_state: ['open', 'waiting', 'on_hold', 'solved'],
  },
  /** What happened to a ticket, as its history says it. */
  events: {
    kind: [
      'created',
      'state',
      'assigned',
      'team',
      'priority',
      'tagged',
      'cc',
      'merged',
      'unmerged',
      'split',
      'follow_up',
      'held',
      'released',
      'bounced',
      'confirmed',
      'clock',
      'link',
      'erased',
      'chat',
      'transcript',
      'rating',
    ],
  },
  people: { state: ['kept', 'pending'] },
  /** Who wrote a chat line: the visitor, a person on the staff, or the chat's automatic answers. */
  chatLines: { side: ['visitor', 'agent', 'system'] },
  held: {
    reason: ['sender-check', 'not-verified', 'different-sender', 'from-cc', 'unconfirmed', 'closed-unverified', 'same-id-different-text', 'too-large', 'spam'],
    state: ['held', 'released', 'blocked', 'allowed'],
  },
  emails: { state: ['unverified', 'confirmed'] },
  /** Whether a file was scanned, and what was found: a file not scanned is a download only. */
  files: { scanned: ['not_scanned', 'clean', 'infected', 'failed'] },
  noteFiles: { scanned: ['not_scanned', 'clean', 'infected', 'failed'] },
  clocks: {
    name: ['first', 'next', 'resolution'],
    /** `business` counts the desk's working minutes; `calendar` every minute (a data-protection request). */
    basis: ['business', 'calendar'],
    /** `running` until the round stops; `void` does not count (a reply that never reached the customer). */
    outcome: ['running', 'met', 'missed', 'void'],
  },
  ratings: { score: ['good', 'bad'] },
  macros: { scope: ['shared', 'personal'] },
  /** Which table a merge's moved row is of, by its short name; `clocks` a round the merge stopped (`name:round`), `chat` a chat linked to the ticket (`addOn:conversation`). */
  mergeMoves: { table_key: ['messages', 'notes', 'files', 'noteFiles', 'chatLines', 'ticketTags', 'held', 'clocks', 'chat'] },
} as const satisfies Readonly<Partial<Record<DeskTableKey, Readonly<Record<string, readonly string[]>>>>>;

/**
 * The PERSON COLUMNS of the fixed shape: each says whose work a row is. No
 * generic figure (a card, a board, an alert, Milo) groups, filters or counts
 * by one while the desk's per-person switch is off; an app names its other
 * person columns in the word's `workload`. The ticket's own is
 * {@link DESK_TICKET_WORKLOAD}.
 */
export const DESK_WORKLOAD: Readonly<Partial<Record<DeskTableKey, readonly string[]>>> = {
  messages: ['author_id'],
  notes: ['author_id'],
  events: ['by_user_id'],
  held: ['decided_by'],
};
/** The ticket table's person column: who works it. */
export const DESK_TICKET_WORKLOAD: readonly string[] = ['assignee_id'];

/** The ticket's own word columns, held to these values as {@link DESK_WORDS} holds the kept tables'. */
export const DESK_TICKET_WORDS = {
  priority: ['urgent', 'high', 'normal', 'low'],
  source: ['web', 'email', 'chat', 'staff'],
  address_state: ['unverified', 'pending', 'confirmed'],
} as const satisfies Readonly<Record<string, readonly string[]>>;

/** Where each priority sorts in the queue: the most urgent first. */
export const DESK_PRIORITY_RANK: Readonly<Record<(typeof DESK_TICKET_WORDS.priority)[number], number>> = { urgent: 0, high: 1, normal: 2, low: 3 };

/** The ticket states a ticket is still being worked in: it counts as someone's open work. */
export const DESK_OPEN_STATES: readonly DeskState[] = ['new', 'open', 'waiting', 'on_hold'];

/** The columns of a ticket only the engine decides: no formula, stamp or grant writes them. */
export const DESK_DECIDED = [
  'state',
  'customer_state',
  'portal_open',
  'assignee_id',
  'team_id',
  'customer_id',
  'priority_rank',
  'thread_version',
  'merged_into',
  'follow_up_of',
  'sla_risk_at',
  'sla_miss_at',
  'sla_due_at',
  'sla_running',
  'unconfirmed_until',
  'link_code',
  'link_expires_at',
  'link_stopped',
  'epoch',
  'address_state',
  'assigned_at',
  'solved_at',
  'closed_at',
] as const;

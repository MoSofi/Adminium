// SPDX-License-Identifier: MIT
/**
 * THE DESK'S INTAKE: the one verb a request comes in by, from a mail, the web
 * form or a chat. What a mail may do was decided before it gets here
 * (`mail/inbound.ts`, `deskCore.threadDecision`); this writes it, in one
 * transaction per request, safe to run twice:
 *
 *   hold        the mail waits for a person, in full plain text, with why
 *               (its files wait with it, as long as it is held)
 *   attach      the customer's message joins its ticket: Waiting and Solved
 *               come back to Open (`deskCore.customerMessageMove`), a reply
 *               that proves the address confirms it, the people on the mail
 *               join as Cc's (or wait for a click), and the next reply's clock
 *               starts
 *   follow-up   a reply to a closed request (or one solved longer ago than the
 *               reopen window) opens a new ticket that names the old one
 *   new         a ticket is opened: its customer found by their address, or
 *               made; its code made by the app's own rule; the routing rules
 *               run (`routing.ts`) and, when they ask, the team's next person
 *               is picked holding the team's name; its first-reply and
 *               resolution clocks start
 *
 * A chat's ticket ({@link DeskIntakeVerb.chat}) is made by a person from a
 * website chat, or by a question left outside hours. Its name and address are
 * only what a stranger typed: it is nobody's customer, out of every portal,
 * and its clocks wait for the address to be confirmed. The chat's lines are
 * never a public message: the caller copies them, staff-only, beside it.
 *
 * A request whose address waits on a confirm press (a web form's guest) opens
 * a ticket that is no one's work yet: no clock runs and no person is
 * picked until the address is confirmed ({@link DeskIntakeVerb.confirmed}),
 * and it closes on its own after the desk's `unconfirmed_days`
 * ({@link DeskIntakeVerb.closeUnconfirmed}, the desk's own sweep: a timed
 * move is refused on a desk table).
 *
 * A request another service sends through the trusted door (`customer.ts`
 * `trusted`, a key's) is the web form's, with three differences: the desk's
 * own form being off does not refuse it; a person the caller signed in is
 * worked at once, their customer found or made and confirmed, and told by
 * the desk's "received" mail; and its history line names the key, what
 * proved the address and the request's digest, beside a note of the
 * requester's own facts.
 *
 * Each request holds its names before its transaction (MySQL takes a named
 * lock outside one): the ticket it joins, the sender (two mails from one
 * person never open two tickets), and the team whose next person is picked.
 * The event id is unique on the rows it writes, so a request read twice finds
 * its first rows and writes nothing more.
 *
 * Once the transaction has committed: the mail's files become their rows'
 * own, the ticket is announced (live screens, the desk's rules, the audit),
 * and an acknowledgement goes out when the decision allows one.
 */
import { DESK_OPEN_STATES, DESK_PRIORITY_RANK, deskCore } from '@adminium/manifest';
import { documentSequencesRepo, type MetaDb } from '@adminium/meta';

import { withNamedLocks, type NamedLock } from '../crud/capacity/locks.js';
import { tableRulesFor } from '../crud/column-rules.js';
import { claimSequences, madeCode, type SequenceStore } from '../crud/decided-columns.js';
import type { Row } from '../crud/mask.js';
import type { HeldMailFiles, MailFile, MailFiles } from '../email/inbound/attachments/index.js';
import type { MailEventRef, MailReading } from '../email/inbound/reader/index.js';
import type { MailPartBytes } from '../email/inbound/reader/reader.js';
import { AppError, NotFoundError, ValidationFailedError } from '../errors.js';
import { instantOf } from '../crud/states.js';
import { mimesForKeys } from '../files/sniff.js';
import type { InboundHandled } from '../inbound/types.js';
import { normaliseAddress } from '../public-api/claim-code.js';
import { deskDoorRows, flagOf, textOf, wholeOf, type DeskDoorPlace, type DeskDoorRows } from './door-rows.js';
import { retryLock, senderLock, ticketLock } from './locks.js';
import { byItself } from './own-hand.js';
import type { DeskIntake, DeskIntakeInput } from './mail/inbound.js';
import { markMailboxOf } from './mail/keys.js';
import type { DeskTarget } from './mail/rows.js';
import { nextPersonOf, routeOf, teamLock } from './routing.js';
import { customerStateOf, moveTicketState, solvedAtOf, startRounds } from './state.js';
import type { DeskTrustedProof } from './trusted.js';
import type { DeskHeldWebFiles, DeskWebFiles } from './web-files.js';

const DAY_MS = 24 * 60 * 60 * 1000;
/**
 * The longest retry key a caller may send: what a desk's message keeps (Support Desk's `retry_key` holds 64). A
 * longer one would fail its write on Postgres and MySQL, and be kept whole on SQLite.
 */
export const DESK_RETRY_KEY_MOST = 64;
/** A message that names no file holds none. */
const NO_WEB_FILES: DeskHeldWebFiles = { files: [], adopt: async () => undefined, release: async () => undefined };
/** The sweep that closes the guests' requests nobody confirmed in time. */
export const DESK_UNCONFIRMED_JOB = 'desk.unconfirmed-close';
/** The reopen window and the unconfirmed close, when the desk's settings row says none. */
const REOPEN_DAYS = 7;
const UNCONFIRMED_DAYS = 14;

/** A ticket made or changed by the intake, for the announcement once it has committed. */
export interface DeskTicketChange {
  target: DeskTarget;
  action: 'create' | 'update';
  before: Row | null;
  after: Row;
  /** The verb that made the change: `intake`, `confirmed`, `hand-back`, `delivery`. */
  verb: string;
}

/** An acknowledgement of a new request, or of a follow-up opened: its words and its sending are the desk's mail (joined later). */
export type DeskAcknowledge = (input: { target: DeskTarget & { key: string }; ticketId: string; at: number; kind?: 'received' | 'follow-up' | undefined }) => Promise<unknown>;

/** A mail was held: who may release it is told, with its reason and never its words or its sender. */
export type DeskHeldNotice = (input: { target: DeskTarget & { key: string }; heldId: string; ticketId: string | null; reason: string; at: number }) => Promise<void>;

/** What a held mail becomes: the customer's message on a ticket, an internal note on one, or a new ticket. */
export type DeskReleaseAs = 'message' | 'note' | 'new';

export interface DeskReleaseInput {
  heldId: string;
  as: DeskReleaseAs;
  /** The ticket it joins (a message or a note); the one it was held on, when not named. */
  ticketId?: string | null | undefined;
  /** Who released it: a person's id. */
  by: string;
  /** Their agents row, as a note's author. */
  authorId: string | null;
  at: number;
  /** Mail from this sender is always let through on this desk from now (a spam hold only): the row is kept `allowed`, as the rule. */
  allow?: boolean | undefined;
}

export interface DeskReleased {
  ticketId: string;
  messageId: string | null;
  noteId: string | null;
  created: boolean;
}

/** A held mail decided already: released or blocked by someone else first. */
export class DeskHeldDecidedError extends AppError {
  constructor(state: string) {
    super(409, 'DESK_HELD_DECIDED', 'This mail was released or blocked already.', { state });
  }
}

export interface DeskIntakeDeps {
  meta: MetaDb;
  /** The digest an address is stored under (`mail/keys.ts`). */
  addressKey(address: string): Promise<string>;
  /** The files that came with a mail (`email/inbound/attachments`); without it a mail's files stay where they are. */
  files?: Pick<MailFiles, 'take' | 'hold' | 'keepWhileHeld'> | undefined;
  /** The files a customer sends with the web form or a portal reply (`web-files.ts`); without it a message that names one is refused. */
  webFiles?: DeskWebFiles | undefined;
  /** Running numbers for the ticket code; the meta store's by default. */
  sequences?: SequenceStore | undefined;
  /** What hears each ticket made or changed, once it has committed. Never what fails the intake. */
  announce?: ((change: DeskTicketChange) => Promise<void>) | undefined;
  /** The acknowledgement mail, once the desk's mail joins. */
  acknowledge?: (() => DeskAcknowledge | null) | undefined;
  /** Who is told a mail is held, once the staff verbs join (the assignee, whoever may release it). Never what fails the intake. */
  held?: (() => DeskHeldNotice | null) | undefined;
  log?: { warn(fields: Record<string, unknown>, message: string): void; info?(fields: Record<string, unknown>, message: string): void; error?(fields: Record<string, unknown>, message: string): void } | undefined;
  now?: (() => number) | undefined;
}

/** A request typed into the web form. */
export interface DeskFormRequest {
  subject: string;
  body: string;
  name: string | null;
  email: string;
  topicId?: string | null | undefined;
  /** The ticket's other columns the form asks (a product, an order, a serial), by name. */
  columns?: Readonly<Record<string, unknown>> | undefined;
  language?: string | null | undefined;
  /** A signed-in customer's own request: their address is proved, and the ticket is theirs at once. */
  customerId?: string | null | undefined;
  /** What makes a repeat of the same press one request (the form's own retry key). */
  retryKey: string;
  /** The files sent with it: the ids `POST /public/desk/files` answered. */
  files?: readonly string[] | undefined;
  /** Sent through the trusted door by a key (`routes/desk/intake.ts`), not typed into the desk's web form. */
  trusted?: DeskTrustedRequest | undefined;
}

/**
 * A request another service sent through the trusted door. The desk's own web
 * form being off does not close this door: revoking the key does.
 */
export interface DeskTrustedRequest {
  /** The caller signed the person in to this address: their customer is found or made, confirmed, and the request is worked at once. */
  proven: boolean;
  /** The key that sent it and its label, as the history line names them. */
  apiKeyId: string;
  label: string;
  proof: DeskTrustedProof;
  /** The request as it was sent (`trusted.ts`): what a repeat of the same event must match. */
  digest: string;
  /** The facts, as the engine wrote them, for a note of the requester's own; null for none. */
  facts: string | null;
  /**
   * The day's counts, under the retry key's name and after a repeat was looked
   * for: a request is counted once, and only one that is about to be written.
   * What it throws writes nothing.
   */
  count?: (() => Promise<void>) | undefined;
}

/** A customer's reply typed on their request's page: signed in, or by its personal link. */
export interface DeskPortalReply {
  ticketId: string;
  body: string;
  /** What makes a repeat of the same press one reply (the page's own retry key). */
  retryKey: string;
  /** The files sent with it: the ids `POST /public/desk/files` answered. */
  files?: readonly string[] | undefined;
}

/** Where a portal reply landed: on its request, or on a follow-up it opened. */
export interface DeskPortalReplied {
  ticketId: string;
  code: string | null;
  /** The request it follows up, when it opened one (a reply to a closed request, or one solved past the reopen window). */
  followUpOf: string | null;
  created: boolean;
}

/** A ticket made from a website chat: by a person in it, or by a question left outside hours. */
export interface DeskChatRequest {
  subject: string;
  /** The chat's first words from the visitor: the ticket's own `body`, never a public message. */
  body: string | null;
  /** What the visitor typed: never matched to a customer, never mailed until confirmed. */
  name: string | null;
  email: string | null;
  topicId: string | null;
  language: string | null;
  /** Who made it: the ticket is theirs while they work at the desk. Null: a question left outside hours. */
  byUserId: string | null;
  /** The chat it came from, as the ticket's history names it. */
  chat: { addOn: string; conversationId: string };
  /**
   * The website that proved the visitor signed in to `email`, a moment ago
   * (`chat/identity.ts`): their customer is found or made, confirmed, and the
   * ticket is worked at once. Absent: what they typed, unconfirmed.
   */
  proven?: { site: string } | undefined;
  /**
   * A question left outside hours by a proven visitor is acknowledged by the
   * desk's "received" mail, once, and only while this counts it under the
   * address's day (`desk/trusted.ts`): false, or absent, sends none.
   */
  receipt?: (() => Promise<boolean>) | undefined;
}

export interface DeskIntakeVerb extends DeskIntake {
  /**
   * A ticket made from a website chat (see the header). `beside` runs in the
   * same transaction once the ticket stands (the chat's link and its copied
   * lines): whatever it throws keeps neither. Answers the ticket as stored.
   */
  chat(target: DeskTarget & { key: string }, request: DeskChatRequest, beside: (place: DeskDoorPlace, ticket: Row) => Promise<void>): Promise<{ ticketId: string; code: string | null; ticket: Row }>;
  /** A web form's request: a guest's waits for its confirm press, a signed-in customer's is worked at once. Answers the ticket's key. */
  form(target: DeskTarget & { key: string }, request: DeskFormRequest): Promise<{ ticketId: string; code: string | null; created: boolean }>;
  /**
   * A customer's reply from the portal, on a request of theirs whose address is
   * proved: Waiting and Solved come back to Open, On hold stays, the next
   * reply's clock runs; a reply to a closed request, or one solved past the
   * reopen window, opens a follow-up that names it. Safe to send twice.
   */
  reply(target: DeskTarget & { key: string }, input: DeskPortalReply): Promise<DeskPortalReplied>;
  /**
   * A ticket's address was confirmed: it becomes work now (its customer, its
   * clocks, its person, its portal). Its own transaction, after the confirm's:
   * a failure leaves the confirm in, says so in the log at `error`, and never
   * throws (a press, or a mail, is already done).
   */
  confirmed(target: DeskTarget & { key: string }, ticketId: string, at: number): Promise<void>;
  /**
   * A person left (suspended, or removed): the tickets they were working go
   * back to their team's queue, each with a line of history, so none sits
   * with somebody who will never answer it. Answers how many.
   */
  handBack(target: DeskTarget, userId: string, at: number): Promise<number>;
  /**
   * A held mail released by a person, as its row keeps it: on its ticket as
   * the customer's message (Waiting and Solved come back to Open, the reply
   * clock runs), as an internal note, or as a new ticket. Its files go with
   * it. Refused when it was decided already.
   */
  release(target: DeskTarget & { key: string }, input: DeskReleaseInput): Promise<DeskReleased>;
  /**
   * The guests' requests nobody confirmed in time closed: each one whose
   * `unconfirmed_until` has come, with a line of history. It stays findable
   * under "Waiting to confirm" and is left out of the desk's figures. Answers how many.
   */
  closeUnconfirmed(target: DeskTarget, at: number): Promise<number>;
}

const placeOf = (target: DeskTarget, db = target.db): DeskDoorPlace => ({ connectionId: target.connectionId, view: target.view, tickets: target.tickets, rule: target.rule, db, dialect: target.dialect });

/** At most `max` characters, for a column that holds no more. */
function capped(rows: DeskDoorRows, table: Parameters<DeskDoorRows['table']>[0], column: string, value: string | null): string | null {
  if (value === null) return null;
  const max = rows.table(table).table.columns.find((one) => one.name === column)?.maxLength ?? null;
  return max !== null && value.length > max ? value.slice(0, max) : value;
}

/**
 * Whether an address is a ticket's own: its address, or a confirmed address
 * of its customer. Anybody else's words on it are theirs, not the customer's.
 */
export async function isTicketSender(rows: DeskDoorRows, ticket: Row, address: string | null, addressKey: (address: string) => Promise<string>): Promise<boolean> {
  if (address === null || address.trim() === '') return false;
  const own = textOf(ticket['email']);
  if (own !== null && normaliseAddress(own) === normaliseAddress(address)) return true;
  const customer = textOf(ticket['customer_id']);
  if (customer === null) return false;
  return (await rows.where('emails', { customer_id: customer, address_key: await addressKey(address), state: 'confirmed' }, 1)).length > 0;
}

/** The desk's settings row, or nothing. */
async function settingsOf(rows: DeskDoorRows): Promise<Row | null> {
  return (await rows.where('settings', {}, 1))[0] ?? null;
}

/** The inbox a mail came in at: the one whose address is the mailbox's, else the desk's first. */
async function inboxRowOf(rows: DeskDoorRows, address: string | null): Promise<Row | null> {
  const all = await rows.where('inboxes', {}, 200);
  const wanted = address === null ? null : normaliseAddress(address);
  return all.find((row) => typeof row['address'] === 'string' && wanted !== null && normaliseAddress(row['address']) === wanted) ?? all[0] ?? null;
}

/** A priority the desk knows, else `normal`. */
const priorityOf = (value: string | null): keyof typeof DESK_PRIORITY_RANK => (value !== null && value in DESK_PRIORITY_RANK ? (value as keyof typeof DESK_PRIORITY_RANK) : 'normal');

/** The file's type as its row keeps it: a MIME type. */
const mimeOf = (file: MailFile): string => (file.type === null ? 'application/octet-stream' : (mimesForKeys([file.type])[0] ?? 'application/octet-stream'));
/** A scan's result in the desk's words. */
const scannedOf = (file: MailFile): string => (file.scan === 'clean' ? 'clean' : file.scan === 'found' ? 'infected' : 'not_scanned');

/** The values of a new ticket's code: the app's own running number and format, or its code rule. In the caller's transaction. */
export async function deskTicketCodeValues(place: DeskDoorPlace, given: Row, sequences: SequenceStore): Promise<Row> {
  const rules = tableRulesFor({ view: place.view, table: place.tickets });
  let out = await claimSequences(rules, 'create', { db: place.db, table: place.tickets, connectionId: place.connectionId }, given, sequences);
  for (const code of rules?.codes ?? []) if (out[code.column] === undefined || out[code.column] === null) out = { ...out, ...madeCode(code) };
  return out;
}

export function createDeskIntake(deps: DeskIntakeDeps): DeskIntakeVerb {
  const now = deps.now ?? Date.now;
  const sequences = deps.sequences ?? documentSequencesRepo(deps.meta);

  /** Once committed: never what fails a request that is already in. */
  async function announce(changes: readonly DeskTicketChange[]): Promise<void> {
    if (deps.announce === undefined) return;
    for (const change of changes) {
      try {
        await deps.announce(change);
      } catch (error) {
        deps.log?.warn({ err: error, ticket: change.after['id'] }, 'a desk ticket could not be announced');
      }
    }
  }

  const codeValues = (place: DeskDoorPlace, given: Row): Promise<Row> => deskTicketCodeValues(place, given, sequences);

  /** The customer an address belongs to, or one made for it: by its digest, never its text. */
  async function customerFor(rows: DeskDoorRows, input: { address: string; addressKey: string; name: string | null; confirmed: boolean; at: number }): Promise<string> {
    const [known] = await rows.where('emails', { address_key: input.addressKey }, 1);
    if (known !== undefined) {
      if (input.confirmed && known['state'] !== 'confirmed') await rows.update('emails', String(known['id']), { state: 'confirmed', confirmed_at: rows.instant('emails', 'confirmed_at', input.at) });
      return String(known['customer_id']);
    }
    const customer = await rows.insert('customers', { name: capped(rows, 'customers', 'name', input.name ?? input.address), email: capped(rows, 'customers', 'email', input.address), created_at: rows.instant('customers', 'created_at', input.at) });
    await rows.insert('emails', {
      customer_id: String(customer['id']),
      address: capped(rows, 'emails', 'address', input.address),
      address_key: input.addressKey,
      state: input.confirmed ? 'confirmed' : 'unverified',
      confirmed_at: input.confirmed ? rows.instant('emails', 'confirmed_at', input.at) : null,
    });
    return String(customer['id']);
  }

  /** The people on a mail added as Cc's, kept or waiting for a click; one already on the ticket is left as it is. */
  async function addPeople(rows: DeskDoorRows, ticketId: string, cc: deskCore.DeskCcPlan, at: number): Promise<{ kept: number; pending: number }> {
    let kept = 0;
    let pending = 0;
    for (const [state, list] of [['kept', cc.keep], ['pending', cc.pending]] as const) {
      for (const address of list) {
        const key = await deps.addressKey(address);
        if ((await rows.where('people', { ticket_id: ticketId, address_key: key }, 1)).length > 0) continue;
        await rows.insert('people', { ticket_id: ticketId, address: capped(rows, 'people', 'address', address), address_key: key, name: null, state, added_at: rows.instant('people', 'added_at', at) });
        if (state === 'kept') kept += 1;
        else pending += 1;
      }
    }
    return { kept, pending };
  }

  /** A line of a ticket's history. */
  const history = (rows: DeskDoorRows, ticketId: string, kind: string, data: Row, at: number, by: string | null = null) =>
    rows.insert('events', { ticket_id: ticketId, kind, by_user_id: by, data, at: rows.instant('events', 'at', at) });

  /** The ticket given to the team's next person, holding the team's name: its `assigned_at` says when. */
  async function pick(place: DeskDoorPlace, rows: DeskDoorRows, ticket: Row, at: number): Promise<Row> {
    const team = textOf(ticket['team_id']);
    if (team === null || textOf(ticket['assignee_id']) !== null) return ticket;
    const agent = await nextPersonOf(place, deps.meta, team);
    if (agent === null) return ticket;
    await rows.update('tickets', String(ticket['id']), { assignee_id: agent, assigned_at: rows.instant('tickets', 'assigned_at', at) });
    await history(rows, String(ticket['id']), 'assigned', { to: agent, by: 'next-person', team }, at);
    return { ...ticket, assignee_id: agent };
  }

  interface Opening {
    subject: string | null;
    body: string;
    fullText: string | null;
    name: string | null;
    email: string | null;
    customerId: string | null;
    addressState: deskCore.DeskAddressState;
    source: 'email' | 'web' | 'chat';
    inbox: Row | null;
    topicId: string | null;
    columns: Readonly<Record<string, unknown>>;
    language: string | null;
    route: deskCore.DeskRouted;
    followUpOf: string | null;
    at: number;
    /** Its first public message; null for a chat's, whose lines are staff-only. */
    message: Row | null;
    cc: deskCore.DeskCcPlan;
    unconfirmedUntil: number | null;
    files: readonly MailFile[];
    /** Nobody's work until its address is confirmed: no person is picked and no clock runs (a chat's). */
    waits?: boolean | undefined;
    /** Sent through the trusted door: its history line names the key, and its facts are a note of the requester's own. */
    trusted?: { request: DeskTrustedRequest; address: string; addressKey: string } | undefined;
    /** Made from a chat a website proved signed in: its created line says so (the "received" mail then carries none of the caller's words). */
    provenChat?: { site: string } | undefined;
  }

  /** A new ticket, its first message and what the rules gave it. Answers the ticket as stored. */
  async function open(place: DeskDoorPlace, rows: DeskDoorRows, opening: Opening): Promise<{ ticket: Row; message: Row | null; files: { fileId: string; row: Row }[] }> {
    const { route, at } = opening;
    const priority = priorityOf(route.priority ?? textOf(opening.inbox?.['priority']));
    const team = route.team ?? textOf(opening.inbox?.['team_id']);
    const assigned = route.assignee;
    const given: Row = {
      subject: capped(rows, 'tickets', 'subject', opening.subject ?? '') ?? '',
      body: opening.body,
      name: capped(rows, 'tickets', 'name', opening.name),
      email: capped(rows, 'tickets', 'email', opening.email),
      customer_id: opening.customerId,
      inbox_id: textOf(opening.inbox?.['id']),
      team_id: team,
      assignee_id: assigned,
      assigned_at: assigned === null ? null : rows.instant('tickets', 'assigned_at', at),
      topic_id: opening.topicId,
      state: 'new',
      customer_state: customerStateOf('new'),
      portal_open: opening.addressState === 'confirmed',
      priority,
      priority_rank: DESK_PRIORITY_RANK[priority],
      source: opening.source,
      thread_version: 1,
      epoch: 0,
      follow_up_of: opening.followUpOf,
      address_state: opening.addressState,
      unconfirmed_until: opening.unconfirmedUntil === null ? null : rows.instant('tickets', 'unconfirmed_until', opening.unconfirmedUntil),
      // The personal link starts closed: the first mail that carries it opens it for 30 days.
      link_expires_at: rows.instant('tickets', 'link_expires_at', at),
      created_at: rows.instant('tickets', 'created_at', at),
      updated_at: rows.instant('tickets', 'updated_at', at),
    };
    if (opening.language !== null) given['language'] = opening.language;
    // The columns the form asks (a product, an order, a serial): only those the desk does not decide.
    for (const [column, value] of Object.entries(opening.columns)) if (!(column in given) && rows.has('tickets', column)) given[column] = value;
    const ticket = await rows.insert('tickets', await codeValues(place, given));
    const id = String(ticket['id']);
    const message = opening.message === null ? null : await rows.insert('messages', { ...opening.message, ticket_id: id, customer_id: opening.customerId });
    const files = message === null ? [] : await fileRows(rows, id, String(message['id']), opening.files, at);
    const trusted = opening.trusted;
    // The facts a trusted caller sent are the requester's own, as their words are: an erase of them takes the note whole.
    const factsNote =
      trusted === undefined || trusted.request.facts === null
        ? null
        : await rows.insert('notes', { ticket_id: id, author_id: null, body: trusted.request.facts, address: capped(rows, 'notes', 'address', trusted.address), address_key: trusted.addressKey, created_at: rows.instant('notes', 'created_at', at) });
    const through =
      trusted === undefined
        ? {}
        : { via: 'intake', key: trusted.request.apiKeyId, label: trusted.request.label, proof: trusted.request.proof, digest: trusted.request.digest, ...(factsNote === null ? {} : { facts: String(factsNote['id']) }) };
    const provenThrough = opening.provenChat === undefined ? {} : { via: 'chat', proof: 'signed-in', site: opening.provenChat.site };
    await history(rows, id, 'created', { source: opening.source, ...(opening.followUpOf === null ? {} : { follow_up_of: opening.followUpOf }), rules: route.matched, ...(route.skipped.length === 0 ? {} : { skipped: route.skipped }), ...through, ...provenThrough }, at);
    if (assigned !== null) await history(rows, id, 'assigned', { to: assigned, by: 'rule' }, at);
    for (const tag of route.tags) await rows.insert('ticketTags', { ticket_id: id, tag_id: tag });
    if (route.tags.length > 0) await history(rows, id, 'tagged', { added: route.tags, by: 'rule' }, at);
    const people = await addPeople(rows, id, opening.cc, at);
    if (people.kept + people.pending > 0) await history(rows, id, 'cc', { ...people, dropped: opening.cc.dropped }, at);
    let stored = (await rows.byId('tickets', id)) ?? ticket;
    // Work for somebody only once its address is proven, or never needed proving: a guest's waits for the press.
    if (opening.addressState !== 'pending' && opening.waits !== true) {
      if (route.spread) stored = await pick(place, rows, stored, at);
      await startRounds(place, stored, ['first', 'resolution'], at);
    }
    return { ticket: (await rows.byId('tickets', id)) ?? stored, message, files };
  }

  /** A row for each file of the message, naming the stored file the mail brought. */
  async function fileRows(rows: DeskDoorRows, ticketId: string, messageId: string, files: readonly MailFile[], at: number): Promise<{ fileId: string; row: Row }[]> {
    const out: { fileId: string; row: Row }[] = [];
    for (const file of files) {
      if (file.fileId === null) continue;
      const row = await rows.insert('files', {
        ticket_id: ticketId,
        message_id: messageId,
        file_id: file.fileId,
        name: capped(rows, 'files', 'name', file.name),
        type: capped(rows, 'files', 'type', mimeOf(file)),
        size: file.size,
        scanned: scannedOf(file),
        created_at: rows.instant('files', 'created_at', at),
      });
      out.push({ fileId: file.fileId, row });
    }
    return out;
  }

  /** The customer's message as its row holds it, from a mail. */
  const mailMessage = (input: DeskIntakeInput, rows: DeskDoorRows): Row => ({
    side: 'customer',
    body: input.reading.text.reply,
    // The whole text, before its quoted history was cut, for "Full original".
    full_text: input.reading.text.stored,
    source: 'email',
    // Who it is from, kept with the words: an erase and an export follow the sender, wherever the words were put.
    address: capped(rows, 'messages', 'address', input.reading.from),
    address_key: input.keys.from,
    message_id: capped(rows, 'messages', 'message_id', input.reading.messageId),
    message_id_key: input.keys.messageId,
    inbound_event: input.event.id,
    dedupe_key: input.keys.dedupe,
    sender_trust: input.reading.trust.trust,
    received_at: rows.instant('messages', 'received_at', input.reading.receivedAt),
    created_at: rows.instant('messages', 'created_at', input.reading.receivedAt),
  });

  /** The rows a mail with this event id already made: a request read twice writes nothing more. */
  async function posted(rows: DeskDoorRows, eventId: string): Promise<boolean> {
    return (await rows.where('messages', { inbound_event: eventId }, 1)).length > 0 || (await rows.where('held', { inbound_event: eventId }, 1)).length > 0;
  }

  /** The waiting files of a mail, held for the rows this request writes; null when there are none. */
  async function holdFiles(target: DeskTarget, event: MailEventRef, reading: MailReading, parts: MailPartBytes | undefined): Promise<{ held: HeldMailFiles | null; files: MailFile[] }> {
    if (deps.files === undefined || parts === undefined) return { held: null, files: [] };
    const taken = await deps.files.take({ event, reading, parts });
    if (!taken.files.some((file) => file.fileId !== null && file.state === 'waiting')) return { held: null, files: [] };
    const table = target.view.table(target.rule.tables.files);
    const held = await deps.files.hold({ eventId: event.id, owner: { connectionId: target.connectionId, table: table.id, column: 'file_id' } });
    return { held, files: held?.files ?? [] };
  }

  async function takeMail(input: DeskIntakeInput): Promise<InboundHandled> {
    const { desk, decision, reading, event } = input;
    const at = reading.receivedAt;
    const outside = deskDoorRows(placeOf(desk));
    const settings = await settingsOf(outside);
    const reopenDays = wholeOf(settings?.['reopen_days'], REOPEN_DAYS);
    const sender = senderLock(desk.connectionId, input.keys.from ?? input.keys.dedupe);

    // A reply to a request solved longer ago than the reopen window is a follow-up, by when the mail was received.
    let act: DeskIntakeInput['decision'] = decision;
    if (decision.act === 'attach') {
      const ticket = await outside.byId('tickets', decision.ticket);
      if (ticket !== null && deskCore.customerMessageMove({ state: String(ticket['state']), solvedAt: solvedAtOf(ticket), receivedAt: at, reopenDays }) === 'follow-up') {
        // It is told so, as a follow-up of a closed one is, when the mail may be answered at all.
        act = { act: 'follow-up', of: decision.ticket, acknowledge: input.noAutoReply !== true, addressState: decision.confirms ? 'confirmed' : String(ticket['address_state']) === 'confirmed' ? 'confirmed' : 'unverified', cc: decision.cc };
      }
    }

    // Where a new ticket goes, before its transaction: the team named is the one whose next person is picked.
    let route: deskCore.DeskRouted | null = null;
    let inbox: Row | null = null;
    if (act.act === 'new' || act.act === 'follow-up') {
      inbox = await inboxRowOf(outside, input.inbox.address);
      route = await routeOf(placeOf(desk), {
        inbox: textOf(inbox?.['id']),
        topic: null,
        team: textOf(inbox?.['team_id']),
        assignee: null,
        priority: priorityOf(textOf(inbox?.['priority'])),
        source: 'email',
        subject: reading.subject,
        from: reading.from,
        columns: {},
      });
    }
    const locks: NamedLock[] =
      act.act === 'attach'
        ? [ticketLock(desk.connectionId, act.ticket)]
        : act.act === 'hold'
          ? [act.ticket === null ? sender : ticketLock(desk.connectionId, act.ticket)]
          : [sender, ...(act.act === 'follow-up' ? [ticketLock(desk.connectionId, act.of)] : []), ...(route?.spread === true && route.team !== null ? [teamLock(desk.connectionId, route.team)] : [])];

    // A held mail's files are kept as they came, waiting with it, for the person who releases it.
    if (act.act === 'hold' && deps.files !== undefined && input.parts !== undefined) await deps.files.take({ event, reading, parts: input.parts });
    const { held, files } = act.act === 'hold' ? { held: null, files: [] } : await holdFiles(desk, event, reading, input.parts);
    const changes: DeskTicketChange[] = [];
    let written: { fileId: string; row: Row }[] = [];
    let acknowledged: { id: string; kind: 'received' | 'follow-up' } | null = null;
    let becameWork: string | null = null;
    let heldRow: string | null = null;
    try {
      const outcome = await withNamedLocks(desk, locks, async (db): Promise<'already' | 'held' | 'done'> => {
        const place = placeOf(desk, db);
        const rows = deskDoorRows(place);
        if (await posted(rows, event.id)) return 'already';

        if (act.act === 'hold') {
          const row = await rows.insert('held', {
            inbox_id: textOf((await inboxRowOf(rows, input.inbox.address))?.['id']),
            ticket_id: act.ticket,
            inbound_event: event.id,
            reason: act.reason,
            address: capped(rows, 'held', 'address', reading.from ?? ''),
            // A spam hold is the sender's mark: kept by their mailbox, so a `+tag` or Gmail's dots lift none of it.
            address_key: act.reason === 'spam' && reading.from !== null ? await deps.addressKey(markMailboxOf(reading.from)) : input.keys.from,
            subject: capped(rows, 'held', 'subject', reading.subject),
            body: reading.text.stored,
            sender_trust: reading.trust.trust,
            received_at: rows.instant('held', 'received_at', at),
            state: 'held',
          });
          // On its ticket: that a mail waits, and why. Never its words or its sender.
          if (act.ticket !== null) await history(rows, act.ticket, 'held', { held: String(row['id']), reason: act.reason }, at);
          heldRow = String(row['id']);
          return 'held';
        }

        if (act.act === 'attach') {
          const before = await rows.byId('tickets', act.ticket);
          if (before === null) throw new ValidationFailedError('The ticket this mail belongs to is gone.');
          const message = await rows.insert('messages', { ...mailMessage(input, rows), ticket_id: act.ticket, customer_id: textOf(before['customer_id']), ...(act.mergedFrom === null ? {} : { merged_from: act.mergedFrom }) });
          written = await fileRows(rows, act.ticket, String(message['id']), files, at);
          const values: Row = { thread_version: wholeOf(before['thread_version'], 0) + 1, updated_at: rows.instant('tickets', 'updated_at', at) };
          if (act.confirms) {
            values['address_state'] = 'confirmed';
            values['portal_open'] = textOf(before['merged_into']) === null;
          }
          await rows.update('tickets', act.ticket, values);
          if (act.confirms) {
            if (textOf(before['unconfirmed_until']) !== null) becameWork = act.ticket;
            await history(rows, act.ticket, 'confirmed', { by: 'reply' }, at);
            if (reading.from !== null && input.keys.from !== null) await customerFor(rows, { address: reading.from, addressKey: input.keys.from, name: reading.fromName, confirmed: true, at });
          }
          const people = await addPeople(rows, act.ticket, act.cc, at);
          if (people.kept + people.pending > 0) await history(rows, act.ticket, 'cc', { ...people, dropped: act.cc.dropped }, at);
          const move = deskCore.customerMessageMove({ state: String(before['state']), solvedAt: solvedAtOf(before), receivedAt: at, reopenDays });
          if (move === 'open') await moveTicketState(place, act.ticket, 'open', { by: null, why: 'customer-reply', at, data: { message: String(message['id']) } });
          // The customer is waiting for an answer again: the next reply's clock runs, once the first has been answered.
          const current = (await rows.byId('tickets', act.ticket)) ?? before;
          if (String(current['address_state']) !== 'pending') await startRounds(place, current, (await answered(place, act.ticket)) ? ['next', 'resolution'] : ['first', 'resolution'], at);
          changes.push({ target: desk, action: 'update', before, after: (await rows.byId('tickets', act.ticket)) ?? current, verb: 'intake' });
          return 'done';
        }

        // A new ticket, or a follow-up of a closed one.
        const confirmed = act.addressState === 'confirmed';
        const customerId = reading.from === null || input.keys.from === null ? null : await customerFor(rows, { address: reading.from, addressKey: input.keys.from, name: reading.fromName, confirmed, at });
        const opened = await open(place, rows, {
          subject: reading.subject,
          body: reading.text.reply,
          fullText: reading.text.stored,
          name: reading.fromName,
          email: reading.from,
          customerId,
          addressState: act.addressState,
          source: 'email',
          inbox,
          topicId: null,
          columns: {},
          language: null,
          route: route!,
          followUpOf: act.act === 'follow-up' ? act.of : null,
          at,
          message: mailMessage(input, rows),
          cc: act.cc,
          unconfirmedUntil: null,
          files,
        });
        written = opened.files;
        if (act.act === 'follow-up') await history(rows, act.of, 'follow_up', { ticket: String(opened.ticket['id']) }, at);
        changes.push({ target: desk, action: 'create', before: null, after: opened.ticket, verb: 'intake' });
        if (act.acknowledge) acknowledged = { id: String(opened.ticket['id']), kind: act.act === 'follow-up' ? 'follow-up' : 'received' };
        return 'done';
      });
      if (outcome === 'already') await held?.release();
      else if (held !== null) await held.adopt(written.map(({ fileId, row }) => ({ fileId, record: { connectionId: desk.connectionId, table: desk.view.table(desk.rule.tables.files).id, pk: { id: row['id'] as string | number }, label: String(row['id']) } })));
      // A held mail's files wait with it, past the mail's own keep, until a person releases or blocks it.
      if (outcome === 'held') await deps.files?.keepWhileHeld(event.id);
    } catch (error) {
      await held?.release();
      throw error;
    }
    await announce(changes);
    // Mail from a sender a person marked as spam tells nobody: it is listed under held mail, and a spammer's flood is no one's notice.
    if (heldRow !== null && act.act === 'hold' && act.reason !== 'spam') await tellHeld(desk, heldRow, act.ticket, act.reason, at);
    // Set inside the transaction's callback, which the compiler cannot follow.
    const toAcknowledge = acknowledged as { id: string; kind: 'received' | 'follow-up' } | null;
    if (toAcknowledge !== null) await sendAcknowledgement(desk, toAcknowledge.id, at, toAcknowledge.kind);
    // A guest's reply proved the address: their request is somebody's work from now, as a press of the link makes it.
    if (becameWork !== null) await confirmed(desk, becameWork, at);
    return { outcome: 'processed' };
  }

  /** Whether an agent has answered the ticket: a public reply of theirs follows the first message. */
  async function answered(place: DeskDoorPlace, ticketId: string): Promise<boolean> {
    return (await deskDoorRows(place).where('messages', { ticket_id: ticketId, side: 'agent' }, 1)).length > 0;
  }

  async function tellHeld(target: DeskTarget & { key: string }, heldId: string, ticketId: string | null, reason: string, at: number): Promise<void> {
    const tell = deps.held?.() ?? null;
    if (tell === null) return;
    try {
      await tell({ target, heldId, ticketId, reason, at });
    } catch (error) {
      deps.log?.warn({ err: error, held: heldId }, 'a held mail could not be told');
    }
  }

  async function release(target: DeskTarget & { key: string }, input: DeskReleaseInput): Promise<DeskReleased> {
    const outside = deskDoorRows(placeOf(target));
    const kept = await outside.byId('held', input.heldId);
    if (kept === null) throw new NotFoundError('That held mail is not there.');
    if (kept['state'] !== 'held') throw new DeskHeldDecidedError(String(kept['state']));
    const eventId = String(kept['inbound_event']);
    const ticketId = input.as === 'new' ? null : (input.ticketId ?? textOf(kept['ticket_id']));
    if (input.as !== 'new' && ticketId === null) throw new ValidationFailedError('Name the ticket this mail goes on, or make it a new ticket.', { reason: 'DESK_HELD_NO_TICKET' });
    const address = textOf(kept['address']);
    // The address's own digest, as a customer and a message keep it: a spam hold's is its mailbox's (`spam.ts`).
    const addressKey = address === null ? textOf(kept['address_key']) : await deps.addressKey(address);
    const receivedAt = instantOf(kept['received_at']) ?? input.at;
    const body = String(kept['body'] ?? '');
    const subject = textOf(kept['subject']);
    const at = input.at;

    let route: deskCore.DeskRouted | null = null;
    let inbox: Row | null = null;
    if (input.as === 'new') {
      inbox = (await outside.byId('inboxes', textOf(kept['inbox_id']) ?? '')) ?? (await inboxRowOf(outside, null));
      route = await routeOf(placeOf(target), { inbox: textOf(inbox?.['id']), topic: null, team: textOf(inbox?.['team_id']), assignee: null, priority: priorityOf(textOf(inbox?.['priority'])), source: 'email', subject, from: address, columns: {} });
    }
    const locks: NamedLock[] =
      ticketId !== null
        ? [ticketLock(target.connectionId, ticketId)]
        : [senderLock(target.connectionId, addressKey ?? eventId), ...(route?.spread === true && route.team !== null ? [teamLock(target.connectionId, route.team)] : [])];
    const filesKey = input.as === 'note' ? 'noteFiles' : 'files';
    const filesTable = target.view.table(target.rule.tables[filesKey]).id;
    const held = deps.files === undefined ? null : await deps.files.hold({ eventId, owner: { connectionId: target.connectionId, table: filesTable, column: 'file_id' } });
    const changes: DeskTicketChange[] = [];
    let written: { fileId: string; row: Row }[] = [];
    try {
      const done = await withNamedLocks(target, locks, async (db): Promise<DeskReleased> => {
        const place = placeOf(target, db);
        const rows = deskDoorRows(place);
        const again = await rows.byId('held', input.heldId);
        if (again === null || again['state'] !== 'held') throw new DeskHeldDecidedError(String(again?.['state'] ?? 'gone'));
        const files = held?.files ?? [];
        let out: DeskReleased;
        if (input.as === 'note') {
          const ticket = await rows.byId('tickets', ticketId!);
          if (ticket === null) throw new NotFoundError('Ticket not found.');
          // Who it came from and what it was called, above its words: a note keeps them, since no one may answer it.
          const words = [address, subject].filter((one): one is string => one !== null).join('\n');
          const note = await rows.insert('notes', {
            ticket_id: ticketId,
            author_id: input.authorId,
            body: words === '' ? body : `${words}\n\n${body}`,
            // Whose words they are, as a message from mail keeps it: an erase of the sender finds them here.
            address: capped(rows, 'notes', 'address', address),
            address_key: addressKey,
            created_at: rows.instant('notes', 'created_at', at),
          });
          written = await noteFileRows(rows, ticketId!, String(note['id']), files, at);
          out = { ticketId: ticketId!, messageId: null, noteId: String(note['id']), created: false };
        } else if (input.as === 'message') {
          const before = await rows.byId('tickets', ticketId!);
          if (before === null) throw new NotFoundError('Ticket not found.');
          // The ticket's customer's words only when they are from the ticket's own address: anybody else's stay theirs.
          const theirs = await isTicketSender(rows, before, address, (one) => deps.addressKey(one));
          const message = await rows.insert('messages', {
            ticket_id: ticketId,
            customer_id: theirs ? textOf(before['customer_id']) : null,
            side: 'customer',
            body,
            full_text: body,
            source: 'email',
            address: capped(rows, 'messages', 'address', address),
            address_key: addressKey,
            inbound_event: eventId,
            sender_trust: textOf(kept['sender_trust']),
            received_at: rows.instant('messages', 'received_at', receivedAt),
            created_at: rows.instant('messages', 'created_at', at),
          });
          written = await fileRows(rows, ticketId!, String(message['id']), files, at);
          await rows.update('tickets', ticketId!, { thread_version: wholeOf(before['thread_version'], 0) + 1, updated_at: rows.instant('tickets', 'updated_at', at) });
          const settings = await settingsOf(rows);
          const move = deskCore.customerMessageMove({ state: String(before['state']), solvedAt: solvedAtOf(before), receivedAt: at, reopenDays: wholeOf(settings?.['reopen_days'], REOPEN_DAYS) });
          if (move === 'open') await moveTicketState(place, ticketId!, 'open', { by: input.by, why: 'released', at, data: { message: String(message['id']) } });
          const current = (await rows.byId('tickets', ticketId!)) ?? before;
          // The customer waits for an answer from when the mail is let in: it was not ours to answer before.
          if (String(current['state']) !== 'closed' && String(current['address_state']) !== 'pending') await startRounds(place, current, (await answered(place, ticketId!)) ? ['next', 'resolution'] : ['first', 'resolution'], at);
          changes.push({ target, action: 'update', before, after: (await rows.byId('tickets', ticketId!)) ?? current, verb: 'release' });
          out = { ticketId: ticketId!, messageId: String(message['id']), noteId: null, created: false };
        } else {
          const customerId = address === null || addressKey === null ? null : await customerFor(rows, { address, addressKey, name: null, confirmed: false, at });
          const opened = await open(place, rows, {
            subject,
            body,
            fullText: body,
            name: null,
            email: address,
            customerId,
            addressState: 'unverified',
            source: 'email',
            inbox,
            topicId: null,
            columns: {},
            language: null,
            route: route!,
            followUpOf: null,
            at,
            message: { side: 'customer', body, full_text: body, source: 'email', address: capped(rows, 'messages', 'address', address), address_key: addressKey, inbound_event: eventId, sender_trust: textOf(kept['sender_trust']), received_at: rows.instant('messages', 'received_at', receivedAt), created_at: rows.instant('messages', 'created_at', at) },
            cc: deskCore.noCc(),
            unconfirmedUntil: null,
            files,
          });
          written = opened.files;
          changes.push({ target, action: 'create', before: null, after: opened.ticket, verb: 'release' });
          out = { ticketId: String(opened.ticket['id']), messageId: opened.message === null ? null : String(opened.message['id']), noteId: null, created: true };
        }
        await rows.update('held', input.heldId, { state: input.allow === true ? 'allowed' : 'released', decided_by: input.by, decided_at: rows.instant('held', 'decided_at', at), ...(textOf(kept['ticket_id']) === null ? { ticket_id: out.ticketId } : {}) });
        await history(rows, out.ticketId, 'released', { held: input.heldId, as: input.as, reason: textOf(kept['reason']), ...(input.allow === true ? { allowed: true } : {}) }, at, input.by);
        return out;
      });
      if (held !== null) await held.adopt(written.map(({ fileId, row }) => ({ fileId, record: { connectionId: target.connectionId, table: filesTable, pk: { id: row['id'] as string | number }, label: String(row['id']) } })));
      await announce(changes);
      return done;
    } catch (error) {
      await held?.release();
      throw error;
    }
  }

  /** A row for each file of a note, naming the stored file the mail brought. */
  async function noteFileRows(rows: DeskDoorRows, ticketId: string, noteId: string, files: readonly MailFile[], at: number): Promise<{ fileId: string; row: Row }[]> {
    const out: { fileId: string; row: Row }[] = [];
    for (const file of files) {
      if (file.fileId === null) continue;
      const row = await rows.insert('noteFiles', {
        ticket_id: ticketId,
        note_id: noteId,
        file_id: file.fileId,
        name: capped(rows, 'noteFiles', 'name', file.name),
        type: capped(rows, 'noteFiles', 'type', mimeOf(file)),
        size: file.size,
        scanned: scannedOf(file),
        created_at: rows.instant('noteFiles', 'created_at', at),
      });
      out.push({ fileId: file.fileId, row });
    }
    return out;
  }

  async function sendAcknowledgement(target: DeskTarget & { key: string }, ticketId: string, at: number, kind: 'received' | 'follow-up' = 'received'): Promise<void> {
    const send = deps.acknowledge?.() ?? null;
    if (send === null) {
      deps.log?.info?.({ ticket: ticketId, connectionId: target.connectionId }, 'a new request could be acknowledged, and no desk mail is joined to send it');
      return;
    }
    try {
      await send({ target, ticketId, at, kind });
    } catch (error) {
      deps.log?.warn({ err: error, ticket: ticketId }, 'a new request could not be acknowledged');
    }
  }

  async function form(target: DeskTarget & { key: string }, request: DeskFormRequest): Promise<{ ticketId: string; code: string | null; created: boolean }> {
    const outside = deskDoorRows(placeOf(target));
    const settings = await settingsOf(outside);
    const trusted = request.trusted;
    // The desk's own form switched off closes the form alone: a trusted door is closed by revoking its key.
    if (trusted === undefined && settings !== null && settings['web_form_on'] !== undefined && settings['web_form_on'] !== null && !flagOf(settings['web_form_on'])) {
      throw new ValidationFailedError('This desk takes no requests from its web form now.', { reason: 'DESK_FORM_OFF' });
    }
    const address = normaliseAddress(request.email);
    const addressKey = await deps.addressKey(address);
    const at = now();
    const signedIn = (request.customerId !== null && request.customerId !== undefined) || trusted?.proven === true;
    const inbox = (await outside.where('inboxes', {}, 1))[0] ?? null;
    const route = await routeOf(placeOf(target), {
      inbox: textOf(inbox?.['id']),
      topic: request.topicId ?? null,
      team: textOf(inbox?.['team_id']),
      assignee: null,
      priority: priorityOf(textOf(inbox?.['priority'])),
      source: 'web',
      subject: request.subject,
      from: address,
      columns: request.columns ?? {},
    });
    const locks = [senderLock(target.connectionId, addressKey), retryLock(target.connectionId, request.retryKey), ...(signedIn && route.spread && route.team !== null ? [teamLock(target.connectionId, route.team)] : [])];
    const changes: DeskTicketChange[] = [];
    // The same press twice: the first press's ticket, its files already its own.
    const pressed = await pressedBefore(outside, request.retryKey);
    if (pressed !== null) return { ticketId: pressed.ticketId, code: pressed.code, created: false };
    const held = await holdWebFiles(target, request.files);
    let written: { fileId: string; row: Row }[] = [];
    let done: { ticketId: string; code: string | null; created: boolean };
    try {
      done = await withNamedLocks(target, locks, async (db) => {
        const place = placeOf(target, db);
        const rows = deskDoorRows(place);
        const again = await pressedBefore(rows, request.retryKey);
        if (again !== null) return { ...again, created: false };
        await trusted?.count?.();
        const unconfirmedDays = wholeOf(settings?.['unconfirmed_days'], UNCONFIRMED_DAYS);
        // A person the trusted caller signed in: their customer, found by the address's digest or made, confirmed now.
        const customerId =
          request.customerId !== null && request.customerId !== undefined
            ? String(request.customerId)
            : trusted?.proven === true
              ? await customerFor(rows, { address, addressKey, name: request.name, confirmed: true, at })
              : null;
        const opened = await open(place, rows, {
          subject: request.subject,
          body: request.body,
          fullText: null,
          name: request.name,
          email: address,
          customerId,
          // A guest's typed address proves nothing until its confirm press; a signed-in customer's is theirs.
          addressState: signedIn ? 'confirmed' : 'pending',
          source: 'web',
          inbox,
          topicId: request.topicId ?? null,
          columns: request.columns ?? {},
          language: request.language ?? null,
          route,
          followUpOf: null,
          at,
          message: { side: 'customer', body: request.body, source: 'web', retry_key: request.retryKey, created_at: rows.instant('messages', 'created_at', at), received_at: rows.instant('messages', 'received_at', at) },
          cc: deskCore.noCc(),
          unconfirmedUntil: signedIn ? null : at + unconfirmedDays * DAY_MS,
          files: held.files,
          ...(trusted === undefined ? {} : { trusted: { request: trusted, address, addressKey } }),
        });
        written = opened.files;
        changes.push({ target, action: 'create', before: null, after: opened.ticket, verb: 'intake' });
        return { ticketId: String(opened.ticket['id']), code: textOf(opened.ticket['code']), created: true };
      });
    } catch (error) {
      await held.release();
      throw error;
    }
    await settleWebFiles(target, held, done.created, written);
    await announce(changes);
    // A person another service signed in has no portal session to see it in: the desk's "received" mail tells them, once.
    if (done.created && trusted?.proven === true) await sendAcknowledgement(target, done.ticketId, at, 'received');
    return done;
  }

  /** Where a press with this retry key landed already, or null. */
  async function pressedBefore(rows: DeskDoorRows, retryKey: string): Promise<{ ticketId: string; code: string | null } | null> {
    const [again] = await rows.where('messages', { retry_key: retryKey }, 1);
    if (again === undefined) return null;
    const ticket = await rows.byId('tickets', String(again['ticket_id']));
    return { ticketId: String(again['ticket_id']), code: textOf(ticket?.['code']) };
  }

  /** The files a message names, held for its write; a refusal when any is not one sent for it. */
  async function holdWebFiles(target: DeskTarget, ids: readonly string[] | undefined): Promise<DeskHeldWebFiles> {
    if (ids === undefined || ids.length === 0) return NO_WEB_FILES;
    const held = deps.webFiles === undefined ? null : await deps.webFiles.hold({ connectionId: target.connectionId, filesTableId: target.view.table(target.rule.tables.files).id, ids });
    if (held === null) throw new ValidationFailedError('A file named with this message is not one sent for it, or is no longer waiting.', { reason: 'DESK_FILES' });
    return held;
  }

  /** The write committed: its files rows' files become theirs. One that wrote nothing (a press repeated) lets them go. */
  async function settleWebFiles(target: DeskTarget, held: DeskHeldWebFiles, wrote: boolean, written: readonly { fileId: string; row: Row }[]): Promise<void> {
    if (!wrote) {
      await held.release();
      return;
    }
    const table = target.view.table(target.rule.tables.files).id;
    await held.adopt(written.map(({ fileId, row }) => ({ fileId, record: { connectionId: target.connectionId, table, pk: { id: row['id'] as string | number }, label: String(row['id']) } })));
  }

  async function reply(target: DeskTarget & { key: string }, input: DeskPortalReply): Promise<DeskPortalReplied> {
    const outside = deskDoorRows(placeOf(target));
    const settings = await settingsOf(outside);
    const reopenDays = wholeOf(settings?.['reopen_days'], REOPEN_DAYS);
    const at = now();
    const first = await outside.byId('tickets', input.ticketId);
    if (first === null) throw new ValidationFailedError('There is no such request.');
    const followsUp = deskCore.customerMessageMove({ state: String(first['state']), solvedAt: solvedAtOf(first), receivedAt: at, reopenDays }) === 'follow-up';
    // A follow-up's route, asked before its transaction: the team named is the one whose next person is picked.
    const route = followsUp
      ? await routeOf(placeOf(target), {
          inbox: textOf(first['inbox_id']),
          topic: textOf(first['topic_id']),
          team: null,
          assignee: null,
          priority: priorityOf(textOf(first['priority'])),
          source: 'web',
          subject: textOf(first['subject']),
          from: textOf(first['email']),
          columns: {},
        })
      : null;
    const address = textOf(first['email']);
    const locks: NamedLock[] = [
      ticketLock(target.connectionId, input.ticketId),
      ...(followsUp && address !== null ? [senderLock(target.connectionId, await deps.addressKey(normaliseAddress(address)))] : []),
      ...(route?.spread === true && route.team !== null ? [teamLock(target.connectionId, route.team)] : []),
    ];
    const changes: DeskTicketChange[] = [];
    // The same press twice: where the first one landed, its files already its own.
    const [pressed] = await outside.where('messages', { retry_key: input.retryKey }, 1);
    if (pressed !== undefined) {
      const landed = await outside.byId('tickets', String(pressed['ticket_id']));
      return { ticketId: String(pressed['ticket_id']), code: textOf(landed?.['code']), followUpOf: textOf(landed?.['follow_up_of']), created: false };
    }
    const held = await holdWebFiles(target, input.files);
    let written: { fileId: string; row: Row }[] = [];
    let done: DeskPortalReplied;
    try {
      done = await withNamedLocks(target, locks, async (db): Promise<DeskPortalReplied> => {
        const place = placeOf(target, db);
        const rows = deskDoorRows(place);
        // The same press twice: where the first one landed.
        const [again] = await rows.where('messages', { retry_key: input.retryKey }, 1);
        if (again !== undefined) {
          const landed = await rows.byId('tickets', String(again['ticket_id']));
          return { ticketId: String(again['ticket_id']), code: textOf(landed?.['code']), followUpOf: textOf(landed?.['follow_up_of']), created: false };
        }
        const before = await rows.byId('tickets', input.ticketId);
        if (before === null) throw new ValidationFailedError('There is no such request.');
        const message: Row = { side: 'customer', body: input.body, source: 'portal', retry_key: input.retryKey, created_at: rows.instant('messages', 'created_at', at), received_at: rows.instant('messages', 'received_at', at) };
        // Read again under the lock: a request closed since the check opens a follow-up all the same.
        const move = deskCore.customerMessageMove({ state: String(before['state']), solvedAt: solvedAtOf(before), receivedAt: at, reopenDays });
        if (move === 'follow-up') {
          const followRoute =
            route ??
            (await routeOf(place, { inbox: textOf(before['inbox_id']), topic: textOf(before['topic_id']), team: null, assignee: null, priority: priorityOf(textOf(before['priority'])), source: 'web', subject: textOf(before['subject']), from: textOf(before['email']), columns: {} }));
          const inbox = textOf(before['inbox_id']) === null ? null : await rows.byId('inboxes', String(before['inbox_id']));
          const carried: Record<string, unknown> = {};
          // What the customer told us about the thing itself goes on with them: the product, an order, a serial.
          for (const column of ['product_id', 'order_ref', 'serial']) if (rows.has('tickets', column) && before[column] !== undefined) carried[column] = before[column];
          const opened = await open(place, rows, {
            subject: textOf(before['subject']),
            body: input.body,
            fullText: null,
            name: textOf(before['name']),
            email: textOf(before['email']),
            customerId: textOf(before['customer_id']),
            // The address was proved on the request it follows: the portal is reached only by a proved one.
            addressState: 'confirmed',
            source: 'web',
            inbox,
            topicId: textOf(before['topic_id']),
            columns: carried,
            language: textOf(before['language']),
            route: followRoute,
            followUpOf: input.ticketId,
            at,
            message,
            cc: deskCore.noCc(),
            unconfirmedUntil: null,
            files: held.files,
          });
          written = opened.files;
          await history(rows, input.ticketId, 'follow_up', { ticket: String(opened.ticket['id']) }, at);
          changes.push({ target, action: 'create', before: null, after: opened.ticket, verb: 'portal' });
          return { ticketId: String(opened.ticket['id']), code: textOf(opened.ticket['code']), followUpOf: input.ticketId, created: true };
        }
        const posted = await rows.insert('messages', { ...message, ticket_id: input.ticketId, customer_id: textOf(before['customer_id']) });
        written = await fileRows(rows, input.ticketId, String(posted['id']), held.files, at);
        await rows.update('tickets', input.ticketId, { thread_version: wholeOf(before['thread_version'], 0) + 1, updated_at: rows.instant('tickets', 'updated_at', at) });
        if (move === 'open') await moveTicketState(place, input.ticketId, 'open', { by: null, why: 'customer-reply', at, data: { message: String(posted['id']) } });
        const current = (await rows.byId('tickets', input.ticketId)) ?? before;
        await startRounds(place, current, (await answered(place, input.ticketId)) ? ['next', 'resolution'] : ['first', 'resolution'], at);
        changes.push({ target, action: 'update', before, after: (await rows.byId('tickets', input.ticketId)) ?? current, verb: 'portal' });
        return { ticketId: input.ticketId, code: textOf(before['code']), followUpOf: null, created: true };
      });
    } catch (error) {
      await held.release();
      throw error;
    }
    await settleWebFiles(target, held, done.created, written);
    await announce(changes);
    return done;
  }

  async function confirmed(target: DeskTarget & { key: string }, ticketId: string, at: number): Promise<void> {
    try {
      await becomeWork(target, ticketId, at);
    } catch (error) {
      // The confirm is in (it is the press's, or the mail's, and a retried mail is posted once): only a person can
      // set the request going now, so it must be seen.
      const fields = { connectionId: target.connectionId, desk: target.key, ticketId, err: error };
      const message = 'a confirmed request did not become work: its clocks, its person and its portal are not set';
      if (deps.log?.error !== undefined) deps.log.error(fields, message);
      else deps.log?.warn(fields, message);
    }
  }

  async function becomeWork(target: DeskTarget & { key: string }, ticketId: string, at: number): Promise<void> {
    const outside = deskDoorRows(placeOf(target));
    const ticket = await outside.byId('tickets', ticketId);
    if (ticket === null) return;
    const address = textOf(ticket['email']);
    const team = textOf(ticket['team_id']);
    // The rules are asked again as the ticket now stands: its spread is what picks its person.
    const route = await routeOf(placeOf(target), {
      inbox: textOf(ticket['inbox_id']),
      topic: textOf(ticket['topic_id']),
      team,
      assignee: textOf(ticket['assignee_id']),
      priority: textOf(ticket['priority']),
      source: textOf(ticket['source']),
      subject: textOf(ticket['subject']),
      from: address,
      columns: ticket,
    });
    const addressKey = address === null ? null : await deps.addressKey(normaliseAddress(address));
    const locks = [ticketLock(target.connectionId, ticketId), ...(route.spread && team !== null ? [teamLock(target.connectionId, team)] : [])];
    const changes: DeskTicketChange[] = [];
    await withNamedLocks(target, locks, async (db) => {
      const place = placeOf(target, db);
      const rows = deskDoorRows(place);
      const before = await rows.byId('tickets', ticketId);
      if (before === null) return;
      // A ticket that never waited on the press (a chat's typed address, a mail's From) was proved by one staff asked for.
      if (textOf(before['unconfirmed_until']) === null) {
        await provedLater(place, rows, before, address, addressKey, at, changes, target);
        return;
      }
      // Only a ticket that was waiting on the press becomes work by it; one confirmed in another way already is.
      const values: Row = { address_state: 'confirmed', unconfirmed_until: null, portal_open: textOf(before['merged_into']) === null, updated_at: rows.instant('tickets', 'updated_at', at) };
      if (address !== null && addressKey !== null && textOf(before['customer_id']) === null) {
        values['customer_id'] = await customerFor(rows, { address: normaliseAddress(address), addressKey, name: textOf(before['name']), confirmed: true, at });
        for (const message of await rows.where('messages', { ticket_id: ticketId, side: 'customer' }, 50)) await rows.update('messages', String(message['id']), { customer_id: values['customer_id'] });
      }
      await rows.update('tickets', ticketId, values);
      let current = (await rows.byId('tickets', ticketId)) ?? before;
      if (route.spread) current = await pick(place, rows, current, at);
      // Its clocks start now: the customer has only been waiting on us since they proved the address.
      await startRounds(place, current, ['first', 'resolution'], at);
      changes.push({ target, action: 'update', before, after: (await rows.byId('tickets', ticketId)) ?? current, verb: 'confirmed' });
    });
    await announce(changes);
  }

  /**
   * A ticket whose address a press proved after staff asked (`confirm-ask`):
   * it joins its customer and their portal now, as a mail from a proved
   * address would have, and a ticket that had no clock (a chat's) starts its
   * clocks from the press. Clocks already counting are left as they are.
   */
  async function provedLater(place: DeskDoorPlace, rows: DeskDoorRows, before: Row, address: string | null, addressKey: string | null, at: number, changes: DeskTicketChange[], target: DeskTarget & { key: string }): Promise<void> {
    const ticketId = String(before['id']);
    if (textOf(before['merged_into']) !== null) return;
    const values: Row = {};
    if (address !== null && addressKey !== null && textOf(before['customer_id']) === null) {
      values['customer_id'] = await customerFor(rows, { address: normaliseAddress(address), addressKey, name: textOf(before['name']), confirmed: true, at });
      for (const message of await rows.where('messages', { ticket_id: ticketId, side: 'customer' }, 50)) await rows.update('messages', String(message['id']), { customer_id: values['customer_id'] });
    }
    if (!flagOf(before['portal_open']) && !flagOf(before['link_stopped'])) values['portal_open'] = true;
    const clockless = (await rows.where('clocks', { ticket_id: ticketId }, 1)).length === 0 && (DESK_OPEN_STATES as readonly string[]).includes(String(before['state']));
    if (Object.keys(values).length === 0 && !clockless) return;
    await rows.update('tickets', ticketId, { ...values, updated_at: rows.instant('tickets', 'updated_at', at) });
    const current = (await rows.byId('tickets', ticketId)) ?? before;
    if (clockless) await startRounds(place, current, ['first', 'resolution'], at);
    changes.push({ target, action: 'update', before, after: (await rows.byId('tickets', ticketId)) ?? current, verb: 'confirmed' });
  }

  async function chat(target: DeskTarget & { key: string }, request: DeskChatRequest, beside: (place: DeskDoorPlace, ticket: Row) => Promise<void>): Promise<{ ticketId: string; code: string | null; ticket: Row }> {
    const outside = deskDoorRows(placeOf(target));
    const at = now();
    const inbox = (await outside.where('inboxes', {}, 1))[0] ?? null;
    const address = request.email === null ? null : normaliseAddress(request.email);
    const route = await routeOf(placeOf(target), {
      inbox: textOf(inbox?.['id']),
      topic: request.topicId,
      team: textOf(inbox?.['team_id']),
      assignee: null,
      priority: priorityOf(textOf(inbox?.['priority'])),
      source: 'chat',
      subject: request.subject,
      from: address,
      columns: {},
    });
    // The person who made it is answering the visitor: it is theirs, while they work at the desk.
    const maker = request.byUserId === null ? undefined : (await outside.where('agents', { user_id: request.byUserId }, 5)).find((agent) => flagOf(agent['active'] ?? true));
    const assignee = maker === undefined ? route.assignee : String(maker['id']);
    // No rule named a team: the topic's own, which is why the person chose it.
    const topic = request.topicId === null ? null : await outside.byId('topics', request.topicId);
    const team = route.team ?? textOf(topic?.['team_id']);
    // A proven visitor's address is their customer's, found or made under the sender's lock as every other door does, taken with the chat's (in name order).
    const proven = request.proven !== undefined && address !== null ? { site: request.proven.site, addressKey: await deps.addressKey(address) } : null;
    const locks: NamedLock[] = [
      { name: `desk|${target.connectionId}|chat|${request.chat.addOn}|${request.chat.conversationId}`.slice(0, 190), busy: 'WRITE_CONFLICT' },
      ...(proven === null ? [] : [senderLock(target.connectionId, proven.addressKey)]),
    ];
    const changes: DeskTicketChange[] = [];
    const done = await withNamedLocks(target, locks, async (db) => {
      const place = placeOf(target, db);
      const rows = deskDoorRows(place);
      const customerId = proven === null || address === null ? null : await customerFor(rows, { address, addressKey: proven.addressKey, name: request.name, confirmed: true, at });
      const opened = await open(place, rows, {
        subject: request.subject,
        body: request.body ?? '',
        fullText: null,
        name: request.name,
        email: address,
        // A typed address: nobody's customer until it is confirmed, and out of every portal. A proven one: theirs, confirmed.
        customerId,
        addressState: proven === null ? 'unverified' : 'confirmed',
        source: 'chat',
        inbox,
        topicId: request.topicId,
        columns: {},
        language: request.language,
        route: { ...route, team, assignee, spread: false },
        followUpOf: null,
        at,
        message: null,
        cc: deskCore.noCc(),
        unconfirmedUntil: null,
        files: [],
        // A proven visitor's request is worked at once: a person is picked and its clocks run.
        waits: proven === null,
        ...(proven === null ? {} : { provenChat: { site: proven.site } }),
      });
      const id = String(opened.ticket['id']);
      await history(rows, id, 'chat', { addOn: request.chat.addOn, conversation: request.chat.conversationId, made: true, ...(proven === null ? {} : { proof: 'signed-in', site: proven.site }) }, at, request.byUserId);
      await beside(place, opened.ticket);
      const ticket = (await rows.byId('tickets', id)) ?? opened.ticket;
      changes.push({ target, action: 'create', before: null, after: ticket, verb: 'chat' });
      return { ticketId: id, code: textOf(ticket['code']), ticket };
    });
    await announce(changes);
    // A proven visitor who left a question has no page open to see it on: the desk's "received" mail tells them, once, under the address's day.
    if (proven !== null && request.byUserId === null && request.receipt !== undefined) {
      const counted = await request.receipt().catch((error: unknown) => {
        deps.log?.warn({ err: error, ticket: done.ticketId }, 'a proven chat question could not be counted for its receipt; none is sent');
        return false;
      });
      if (counted) await sendAcknowledgement(target, done.ticketId, at, 'received');
    }
    return done;
  }

  async function handBack(target: DeskTarget, userId: string, at: number): Promise<number> {
    const outside = deskDoorRows(placeOf(target));
    let handed = 0;
    for (const agent of await outside.where('agents', { user_id: userId }, 50)) {
      const agentId = String(agent['id']);
      for (;;) {
        const open = (await outside.where('tickets', { assignee_id: agentId }, 200)).filter((ticket) => (DESK_OPEN_STATES as readonly string[]).includes(String(ticket['state'])));
        if (open.length === 0) break;
        const handedBefore = handed;
        for (const ticket of open) {
          const id = String(ticket['id']);
          const changes: DeskTicketChange[] = [];
          await byItself(deps.meta, placeOf(target), id, async (db) => {
            const rows = deskDoorRows(placeOf(target, db));
            const before = await rows.byId('tickets', id);
            // Given to somebody else meanwhile: theirs now.
            if (before === null || textOf(before['assignee_id']) !== agentId) return;
            await rows.update('tickets', id, { assignee_id: null, updated_at: rows.instant('tickets', 'updated_at', at) });
            await history(rows, id, 'assigned', { from: agentId, to: null, why: 'left' }, at);
            changes.push({ target, action: 'update', before, after: (await rows.byId('tickets', id)) ?? before, verb: 'hand-back' });
          });
          handed += changes.length;
          await announce(changes);
        }
        // A page that handed nothing on will not hand anything on read again.
        if (handed === handedBefore) break;
      }
    }
    return handed;
  }

  async function closeUnconfirmed(target: DeskTarget, at: number): Promise<number> {
    const { db } = target;
    const ref = (column: string) => db.dynamic.ref(column);
    const outside = deskDoorRows(placeOf(target));
    const due = outside.instant('tickets', 'unconfirmed_until', at);
    let closed = 0;
    for (;;) {
      const page = (await db
        .selectFrom(target.tickets.id as never)
        .select(ref('id') as never)
        .where(ref('address_state'), '=', 'pending' as never)
        .where(ref('unconfirmed_until'), '<=', due as never)
        .where(ref('state'), 'in', ['new', 'solved'] as never)
        .orderBy(ref('id'))
        .limit(200)
        .execute()) as Row[];
      if (page.length === 0) break;
      const before = closed;
      for (const found of page) {
        const id = String(found['id']);
        const changes: DeskTicketChange[] = [];
        await byItself(deps.meta, placeOf(target), id, async (trx) => {
          const place = placeOf(target, trx);
          const ticket = await deskDoorRows(place).byId('tickets', id);
          // Confirmed, or moved, meanwhile: theirs to keep.
          if (ticket === null || ticket['address_state'] !== 'pending' || !['new', 'solved'].includes(String(ticket['state']))) return;
          const moved = await moveTicketState(place, id, 'closed', { by: null, why: 'unconfirmed', at });
          if (moved.moved) changes.push({ target, action: 'update', before: moved.before, after: moved.after, verb: 'unconfirmed' });
        });
        closed += changes.length;
        await announce(changes);
      }
      // A page that closed nothing will close nothing read again.
      if (closed === before) break;
    }
    return closed;
  }

  return {
    take: takeMail,
    handBack,
    closeUnconfirmed,
    form,
    reply,
    confirmed,
    release,
    chat,
  };
}

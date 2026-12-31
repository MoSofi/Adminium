// SPDX-License-Identifier: MIT
/**
 * WHO a write is, and where it came from — a leaf.
 *
 * These three types belong with `write-service.ts`, which owns the write, and
 * they lived there until `column-rules.ts` needed them: the fill step has to
 * know whether this is a create or an update, and who is signed in, to answer
 * "the current date and time, on update" and "the signed-in user". A type-only
 * import was enough for TypeScript and not enough for the dependency graph —
 * rules → service → rules is a cycle whether or not any value crosses it.
 *
 * Splitting them out rather than duplicating them keeps ONE vocabulary: an
 * origin the hooks understand and the rules do not would be two answers to the
 * same question.
 *
 * `write-service.ts` re-exports them all, so every existing importer is
 * unaffected. `WriteContext` followed for the same reason: the outbox tells its
 * own writes apart by their context, and the service asks it. `WriteTarget`
 * followed too: the capacity guard, the moments and a write with child rows
 * name the table a write goes to, and the service reads all three.
 */
import type { FastifyRequest } from 'fastify';
import type { Kysely } from 'kysely';
import type { Dialect } from '@adminium/engine';
import type { Moment } from '@adminium/manifest';
import type { TablePrivileges } from '@adminium/engine/adapter';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from './identifiers.js';
import type { Row } from './mask.js';

/** The three things a write does to a row. */
export type WriteAction = 'create' | 'update' | 'delete';

/** Where a write came from, as project hooks see it. */
export type WriteOrigin =
  | 'dashboard'
  | 'bulk'
  | 'undo'
  | 'public'
  | 'automation'
  | 'import'
  | 'hook'
  | 'action'
  /** A row an add-on's plan asked for, written by Adminium inside the save that posted it. */
  | 'ledger'
  /** A payment a customer made online, recorded by Adminium once the provider confirmed it. */
  | 'payment'
  /** The leave door and its daily jobs: the only writers of a leave table's decided columns and kept rows. */
  | 'leave'
  /** The desk door and its jobs: the only writers of a ticket and every table its desk word keeps. */
  | 'desk'
  /** A bought label's tracking number, written onto its order by Adminium. */
  | 'shipping'
  /** The membership door and its jobs: the only writers of a membership's mirrored columns, its member row and its periods. */
  | 'membership'
  /** The quiz door (plan 92, LA4/LA5): the only writer of an attempt, its score, and a quiz's answer row in the forms add-on. */
  | 'quiz'
  /** What an add-on's row says, written back onto the row that posted it (`answers/`): the only writer of the columns a posting hears. */
  | 'answer';

/** Whether a person of the business makes this write by hand: not a customer, a payment, a rule or somebody else's website. */
export const madeByHand = (context: { origin: WriteOrigin; actor: { kind: string } | null }): boolean =>
  context.actor?.kind === 'user' && ['dashboard', 'bulk', 'action', 'undo'].includes(context.origin);

/** Whether somebody of the business makes this write now, and can put right what it is refused for: by hand, or with the business's own key. Money that moved already is only written down. */
export const atTheDesk = (context: { origin: WriteOrigin; actor: { kind: string } | null; moneyMoved?: unknown }): boolean =>
  context.moneyMoved === undefined && (madeByHand(context) || (context.actor?.kind === 'api-key' && ['dashboard', 'bulk', 'action'].includes(context.origin)));

/** Who a write is attributed to. */
export interface WriteActor {
  kind: 'user' | 'api-key' | 'public' | 'automation' | 'system';
  /** The user, API key or rule id; null for the public API and the system. */
  id: string | null;
  /** What the audit trail shows: a name, a key label, a rule's name. */
  label: string;
  /** An API key's maker: a "not by this person" guard holds their key too (`crud/change-guards.ts`). */
  madeBy?: string | null | undefined;
}

/**
 * What the leave door is doing, on a write of `origin: 'leave'`: the verb, who
 * does it, and what they saw. Set only by `routes/leave` and the leave jobs.
 */
export interface LeaveAct {
  verb: string;
  /** The signed-in person, or null for a job. */
  by: string | null;
  note?: string | null | undefined;
  /** The state and stamp the person saw the row in. */
  seen?: { status: string; updated_at?: unknown } | undefined;
  data?: Readonly<Record<string, unknown>> | undefined;
}

/**
 * What the desk door is doing, on a write of `origin: 'desk'`: the verb, and
 * who does it. Set only by the desk's verbs and jobs.
 */
export interface DeskAct {
  verb: string;
  /** The signed-in person, or null for a job or a mail coming in. */
  by: string | null;
}

/** A capped balance that the record of money already moved leaves below zero: the row, and the balance of it. */
export interface BalancePassed {
  table: string;
  key: unknown;
  column: string;
  /** What the balance held before the write (null: not known) and after it. */
  was: number | null;
  now: number;
  /** Whether the cap would have refused a write of anybody else: it was not that far below zero already. */
  refuses: boolean;
}

export interface WriteContext {
  origin: WriteOrigin;
  /**
   * How many hook and automation writes deep this one is: 0 for a person's
   * write. The same counter automations keep (`crud/after-record-write.ts`).
   */
  hops: number;
  actor: WriteActor | null;
  /** The HTTP request behind the write, when there is one. */
  request: FastifyRequest | null;
  /**
   * The signed-in person's own row, on a public write made in a session: a
   * stamp of `claim` reads their email or name from it. Absent, such a stamp
   * writes nothing.
   */
  claimed?: Row | null | undefined;
  /** On a public write: the person rehearsing the app's checkout who made it (`payments/rehearsal.ts`). Never set from anything a writer sent. */
  rehearsedBy?: string | undefined;
  /**
   * A file a person brings in (`data-io/import-judge.ts`): each line is their
   * create or their change, so a stamp is written into a column the line
   * leaves out or empty, and what the line carries is kept. Absent, a write
   * that brings history (an app's sample data, its seed rows, an undo) stamps
   * nothing.
   */
  stamps?: 'left-out' | undefined;
  /**
   * This write records money the payment service has moved already (`payments/refunds.ts`), and nothing else. What was
   * done is not refused: no lock (the row's, its parent's, a linking row's) and no rule of the app on a value keeps its
   * columns, and a capped balance it leaves below zero is told in `passed`, for the caller to put before a person. It reaches no other row: a move this
   * write sets off is judged as any move is, and is not made where it is refused: `left` is told by whose rule and why, for the log. Only a `payment` write is heard. Never set from anything a writer sent.
   */
  moneyMoved?: { passed: BalancePassed[]; left?: Set<string> } | undefined;
  /**
   * This write puts right what the row should have said long ago: the app's emails and the rules hear nothing of it,
   * nor of a figure it moves. Set by Adminium alone, never from anything a writer sent.
   */
  quiet?: true | undefined;
  /** The leave door's act (`origin: 'leave'`). */
  leave?: LeaveAct | undefined;
  /**
   * Adminium's guardian doors (`routes/public` `/public/guardians/…`): the only writers of a guardian link's
   * guardian and student proofs (`crud/guardian-links.ts`).
   */
  guardianDoor?: true | undefined;
  /** The answer door of a status page (`status/answer.ts`): the one writer of an answer's record, and of the move it makes. */
  answersDoor?: true | undefined;
  /**
   * The booking door (`book/`): the only writer that puts somebody in a place
   * of a table with a booking rule (`book/gate.ts`). `job`: Adminium's own
   * keeping of the bookings. Never set from anything a writer sent.
   */
  book?: { by: 'door' | 'desk' | 'list' | 'job' } | undefined;
  /** Adminium's pick of a matched link (`link-fill/watch.ts`): the one writer whose value for such a link is kept. */
  linkFill?: true | undefined;
  /** The timetable's own write of its rows (`timetable/run.ts`): it marks nothing as changed by hand, and reads the copies of the links it names again. */
  timetable?: true | undefined;
  /** The desk door's act (`origin: 'desk'`). */
  desk?: DeskAct | undefined;
  /**
   * When the thing the write records really happened, as the writer's device
   * says: a door scan made offline and sent later. Absent, the write happened
   * now. Only a staff or API-key write may carry one, and only a little in the
   * past; the write's clock (`write-clock.ts`) puts it in place of now for the
   * row's own rules, never for counting a shared limit.
   */
  occurredAt?: Date | undefined;
  /**
   * A move the app declared that Adminium makes itself — a timed move once its
   * moment has passed, a linked row moved by an effect. The roles a listed
   * move is kept for do not stop it, for this move only (`from` absent: from
   * any state); everything else it waits for is judged as for anyone. A
   * timed move names its moment too (`at`): it is made only while the row, as
   * held, is still due by it.
   */
  declared?: { from?: string | undefined; to: string; at?: Moment | undefined; sets?: readonly string[] | undefined } | undefined;
  /**
   * A server action's new code for a row's own link ("make a new link", a
   * forgotten person's links stopped): the code columns it renews. A write
   * that changes nothing else is Adminium's, not content a lock keeps — no
   * lock of the row, its parent or a row linking to it refuses it. Only an
   * `action` write's code columns are heard.
   */
  renewing?: readonly string[] | undefined;
  /**
   * What a door knows that an order's price turns on. `proved`: the customer
   * row the door itself proved for THIS save — a verified session whose grant
   * is the entry's own claim — by the table written, the column that names
   * the customer, and the row named. The booking door sets it too, for the
   * person whose pack or membership it judged the booking may spend: a teen's
   * booking on a pack their guardian bought, a place the waiting list gives.
   * Never set from anything the writer sent.
   */
  adjust?: { proved?: { table: string; column: string; link: unknown } | undefined; locale?: string | undefined } | undefined;
  /**
   * The vouchers and packs the booking door judged this write may name by
   * their row (`book/place.ts`): beside the ones the session's own proved
   * address holds. The add-on still holds each to the order's customer. Set by
   * that door alone, together with `adjust.proved` for whoever holds them.
   */
  heldVouchers?: ReadonlySet<string> | undefined;
  /**
   * The files this very write made for its rows: an app's sample pictures,
   * added from its bundle in the same pass. An import may name them in a
   * column that holds files, and no other file. Never set from anything a
   * writer sent.
   */
  minted?: ReadonlySet<string> | undefined;
  /**
   * The guests' uploads this very public write holds for its rows, by the
   * file each became, with the table (by id) and the column it was uploaded
   * for (`public-uploads/columns.ts`). A public write may name these, there
   * and nowhere else. Set by the public routes from the holds they made;
   * never from anything a writer sent. On a desk write, the same for the
   * files that came with a received mail (`email/inbound/attachments`,
   * `HeldMailFiles.named`).
   */
  held?: ReadonlyMap<string, { table: string; column: string }> | undefined;
  /**
   * A signed-in staff member's save from a screen that showed the line "you
   * can say no to our mail" where it took the address (`routes/data`, from
   * the save's `optOut`): `shown`, and the mark of the row the person is made
   * from (`carried`, a moment; null when that row has none). Set by the data
   * routes from a staff session only; nothing else sets it, so an import, a
   * rule, an add-on, an API key and the sample loader never mark a row.
   */
  optOut?: { shown: boolean; carried: unknown } | undefined;
  /** A public entry's consent tick, on a write through that entry (`public-api/consent-tick.ts`). */
  consentTick?: PublicConsentTick | undefined;
  /**
   * A public entry's separate boxes for texts (one per class at most), on a
   * write through that entry (`public-api/consent-tick.ts`), or a form's
   * through the forms door (`forms/answer.ts`).
   */
  textConsentTicks?: readonly PublicTextConsentTick[] | undefined;
  /**
   * The public API key a stranger's write came through (`routes/public`):
   * set there, and only there. Such a write is a stranger's, never
   * Adminium's own, whatever its origin says.
   */
  publicKey?: string | undefined;
  /**
   * The address a public write's session proved it reads mail at (trimmed,
   * lower case): the signed-in person's own address, for a session at the
   * `verified` level or opened by an emailed sign-in link. Set by the public
   * routes from the session alone; null or absent when nothing was proved. A
   * yes the write gives (a tick, or the consent column itself) overrules a
   * "no" already standing for that person or address only when the address
   * written is this one (`people/consent-writes.ts`): a stranger can type
   * anybody's address, and a customer who proved their own mailbox has
   * proved nothing about anybody else's.
   */
  provedAddress?: string | null | undefined;
}

/**
 * A public entry's consent tick ("Email me about new shows"), as the write
 * through that entry carries it: what the box is, whose it is, and what the
 * consent log keeps of the request it came in.
 */
export interface PublicConsentTick {
  /** The table the entry writes (its id in the snapshot), and the yes/no that carries the tick. */
  table: string;
  column: string;
  /** What a ticked box says: a yes to the purpose, or the person's no ("Don't send me a review request"). */
  means: 'yes' | 'no';
  purpose: 'newsletter' | 'surveys';
  /**
   * The entry asks the yes confirmed by a click in a mail (double opt-in):
   * always, or where the business's country expects it. A tick it holds
   * leaves its column off and logs nothing until the click
   * (`consent/confirm-tick.ts`).
   */
  confirm?: true | 'by-country' | undefined;
  /** The sentence shown beside the box, in each language the app wrote it in, and its version. */
  wording: { version: number; text: Readonly<Record<string, string>> };
  /**
   * Whose tick it is: the people table (its id in the snapshot), and this
   * table's link to it (null: the row is the person). The public routes make
   * that link the identity's person and no other: a signed-in guest's create
   * is their own, a change reaches only their rows.
   */
  person: { table: string; link: string | null };
  /** The form, as the log names it: the app and the entry's table. */
  form: string;
  ip: string | null;
  userAgent: string | null;
  /** The request's `Accept-Language`: the wording's language when the person table keeps none. */
  acceptLanguage: string | null;
}

/**
 * A public entry's box for texts, as the write through that entry carries it.
 * Its own answer in its own log: never read as, or written from, the e-mail
 * tick beside it. `phone` is the column of the written row holding the number.
 */
export interface PublicTextConsentTick extends Omit<PublicConsentTick, 'purpose'> {
  phone: string;
  purpose: 'text-service' | 'text-marketing';
  /**
   * The write came in a session that proved the person (signed in by a
   * mailed link, or raised to `verified` by a mailed code), on an entry
   * whose rows are theirs alone: their own fresh yes may replace their own
   * earlier "no" for this app (`people/consent-writes.ts`). Never set from
   * anything a browser sent.
   */
  verified?: boolean | undefined;
}

/** What the write path reads of a table an app declares as people (`people/declared.ts`). */
export interface PeopleOfTable {
  email: string | null;
  language: string | null;
  consent: { column: string; purpose: 'newsletter' | 'surveys' } | null;
  optOutMark: string | null;
}

/** A row written, as the consent log hears of it (`people/consent-writes.ts`). */
export interface PeopleWrite {
  action: 'create' | 'update';
  target: WriteTarget;
  context: WriteContext;
  record: Row;
  /** The row before an update; null for a create. */
  before: Row | null;
  /**
   * The public tick this write carried was held for its confirmation: the
   * write kept its column off, and the consent log hears of it only once the
   * person presses Confirm in the mail. Set by the write service alone.
   */
  tickHeld?: boolean | undefined;
}

/** The table a write goes to, and the connection it goes through. */
export interface WriteTarget {
  connectionId: string;
  view: SnapshotView;
  table: ResolvedTable;
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
  /**
   * The venue's time zone (IANA), where a rule reads a wall clock: a booking
   * limit's hours and window, a venue-local column. The public API passes its
   * key's; otherwise the connection's is looked up when a rule needs it, and
   * UTC stands in when the connection names none.
   */
  timezone?: string | undefined;
  /**
   * What the connection's data role may write in this table, when known
   * (`ConnectionManager.tablePrivileges`): a column it may not write is refused
   * when sent and never filled. Absent ⇒ unknown ⇒ everything, and the
   * database decides.
   */
  rights?: TablePrivileges | null | undefined;
  /**
   * MySQL only: the save's transaction reads what is committed at each
   * statement, not as of its first read. Set for a table whose rows post into
   * a ledger: such a save reads its row, WAITS for the row it hangs under,
   * and then reads the receipts another save may have written while it
   * waited — which MySQL's default (a snapshot taken at the first read) would
   * hide from it. Postgres already reads so; SQLite has one writer.
   */
  committedReads?: true | undefined;
}

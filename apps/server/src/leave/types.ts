// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The seam between the write service and the leave rules. Types only: nothing
 * under `leave/` imports the write service as a value, so the service hands
 * `settle` to the step as a function.
 */
import type { Kysely } from 'kysely';

import type { TableLeaveRule } from '../connections/effective-schema.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { NamedLock } from '../crud/capacity/locks.js';
import type { ClimbStart } from '../crud/climb.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import type { WriteContext, WriteTarget } from '../crud/write-context.js';
import type { LeaveDoor } from './door-types.js';
import type { LeaveFigureSet, LeaveSetupFigures, LeaveTeamReport } from './figure-types.js';
import type { Periods } from './periods/api.js';
import type { WeeklyWords } from './weekly-words.js';

export type LeaveDb = Kysely<SourceDatabase>;

/** One message of the app's outbox about a kept row. Spelled here so the seam the write service imports reaches no outbox module. */
export interface LeaveMail {
  connectionId: string;
  appKey: string;
  kind: string;
  table: ResolvedTable;
  row: Row;
  repeatBy: string;
  person?: unknown;
  again?: true | undefined;
  override?: { subject?: string | undefined; body?: string | undefined } | undefined;
}

export interface LeaveStep {
  target: WriteTarget;
  context: WriteContext;
  action: 'create' | 'update';
  values: Row;
  rule: TableLeaveRule;
}

/** Add the totals up again from these rows, capped: the service's own settle, on this transaction. */
export type LeaveSettle = (starts: readonly ClimbStart[]) => Promise<void>;

/** What a form shows while a person picks days. A refusal is data, with its reason. */
export interface LeaveQuote {
  days: string;
  skipped: { day: string; why: string; name?: string | undefined; inAllowance?: true }[];
  balanceBefore: string | null;
  balanceAfter: string | null;
  shortBy: string | null;
  year: number | null;
  /** Each leave year the request touches, first day's first: `year`, `balanceBefore` and `balanceAfter` are the first line's. */
  years: { year: number; days: string; before: string | null; after: string | null }[];
  /** Who would decide, by account and name alone: never why it is them. */
  deciders: ({ step: number; userId: string; name: string } | { step: number; role: 'hr' })[];
  /** The state a save would start it in; `undecidable` is waiting with nobody who can decide. Null when refused. */
  startsAs: 'pending' | 'approved' | 'recorded' | 'reported' | 'undecidable' | null;
  refusal: { code: string; message: string; details?: Record<string, unknown> | undefined } | null;
}

/** What a person's Home and "Why is my balance this?" read. */
export interface LeaveStandingReply {
  asOf: string;
  types: {
    typeId: string;
    code: string;
    years: { year: number; opened: boolean; granted: number; carried: number; restored: number; taken: number; booked: number; pending: number; lapsed: number; overdraft: number; left: number }[];
    lots: { tier: string | null; from: string; until: string | null; state: string; amount: number; used: number; left: number; virtual: boolean }[];
  }[];
}

export interface LeaveRuntime {
  /** The locks a write takes, named before they are held. */
  names(step: LeaveStep, stored: Row | null): Promise<NamedLock[]>;
  /** Under the locks, before the INSERT: the count, the start state, or a refusal. */
  decide(db: LeaveDb, step: LeaveStep): Promise<Row>;
  /** Under the locks, after the INSERT or UPDATE: days, charges, entries, events, notices, replay, settle. Answers what to run after commit. */
  write(db: LeaveDb, step: LeaveStep, row: Row, before: Row | null, settle: LeaveSettle): Promise<() => void>;
  /** The save's answer with nothing written and no lock taken. */
  quote(target: WriteTarget, context: WriteContext, rule: TableLeaveRule, values: Row, opts?: { changing?: string | undefined }): Promise<LeaveQuote>;
  /** Whose sick report this is (the asker's own when none is named), its type, and that person's today. */
  sickFor(target: WriteTarget, rule: TableLeaveRule, userId: string, employeeId: string | undefined): Promise<{ employeeId: string; typeId: string; today: string }>;
  /** A person marks their own notice read. Answers when. */
  noticeRead(target: WriteTarget, rule: TableLeaveRule, id: string, userId: string): Promise<{ id: string; read_at: string }>;
  /** A person says they saw their own expiry notice, once it has been sent. */
  expirySeen(target: WriteTarget, rule: TableLeaveRule, id: string, userId: string): Promise<{ id: string; seen_at: string }>;
  /** HR sends an expiry notice's stored words again. */
  expirySend(target: WriteTarget, rule: TableLeaveRule, id: string, userId: string): Promise<{ id: string; sent_at: string }>;
  /** The moment a write is stamped with: a test's fixed day. */
  clock(): number;
  /** Whether this person's row came from the app's sample data. */
  isSample(target: WriteTarget, rule: TableLeaveRule, employeeId: string): Promise<boolean>;
  /** The door's fixed answers: who decides, the card, the queue, the team, who is away, contested days and covers. */
  door?: LeaveDoor | undefined;
  /** Leave runs: year close, recount, change of terms, a leaver, a closure, opening balances. HR's. */
  periods?: Periods | undefined;
  /** The Overview's figures and Get started's checks, for whoever the caller has let read them; and whether somebody is HR. */
  figures?: LeaveFiguresRuntime | undefined;
  /** A person's own figures, from the one read. Null when they are nobody in this app. */
  standing(target: WriteTarget, rule: TableLeaveRule, userId: string): Promise<LeaveStandingReply | null>;
}

/** Who can sign in now, and who holds the app's HR role. */
export interface LeaveAccounts {
  active: ReadonlySet<string>;
  hr: ReadonlySet<string>;
}

export interface LeaveDeps {
  accounts: (connectionId: string, tableId: string) => Promise<LeaveAccounts>;
  /** Whether this person's row came from the app's sample data. */
  isSamplePerson: (db: LeaveDb, connectionId: string, people: ResolvedTable, employeeId: string) => Promise<boolean>;
  /** The same for everyone, from one read: what a list of many people asks. Left out, each person is asked alone. */
  samplePeople?: ((db: LeaveDb, connectionId: string, people: ResolvedTable) => Promise<(employeeId: string) => boolean>) | undefined;
  /** A notice's mail, queued inside the caller's transaction. */
  queueIn?: ((db: LeaveDb, input: LeaveMail) => Promise<{ id: unknown; settle: () => void } | null>) | undefined;
  /** The app that holds a table, for its outbox. */
  appKeyOf?: ((connectionId: string, tableId: string) => Promise<string | null>) | undefined;
  now?: (() => number) | undefined;
  /** The weekly team note's words in this account's language; US English when left out or for nobody's account. */
  weeklyWordsFor?: ((userId: string | null) => Promise<WeeklyWords>) | undefined;
  /** The desk's address of the approvals queue for the app that holds a table (`…/staff/approvals`); null when it has none. */
  queueAddressOf?: ((connectionId: string, tableId: string) => Promise<string | null>) | undefined;
  /** Kept rows announce nothing, so what is cached of a table they changed is dropped after the commit. */
  invalidate?: ((connectionId: string, tableId: string) => void) | undefined;
}

export interface LeaveFiguresRuntime {
  figureSet(target: WriteTarget, rule: TableLeaveRule, input: { today: string; year: number }): Promise<LeaveFigureSet>;
  /**
   * Get started's checks. The address an invitation goes to is the app's people
   * door's, when it keeps one. Words are in the language of `reader`: US English
   * when left out.
   */
  setup(target: WriteTarget, rule: TableLeaveRule, input: { today: string; reader?: string | null | undefined }): Promise<LeaveSetupFigures>;
  /** The one definition of HR the door uses (`leaveAccounts`). */
  isHr(target: WriteTarget, userId: string): Promise<boolean>;
  /** Whether the install has the absence-by-team report switched on (`absenceByTeamOn`). */
  absenceByTeamOn(target: WriteTarget, rule: TableLeaveRule): Promise<boolean>;
  /** The absence-by-team report over a period; a team in none is named in `reader`'s language. */
  absenceByTeam(target: WriteTarget, rule: TableLeaveRule, input: { today: string; from: string; to: string; reader: string }): Promise<LeaveTeamReport>;
}

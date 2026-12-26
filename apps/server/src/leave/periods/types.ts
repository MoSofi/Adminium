// SPDX-License-Identifier: MIT
/** The one shape of a leave run: preview to lines, apply per person, undo newest first. Types only. */
import type { leaveCore as core } from '@adminium/manifest';

import type { TableLeaveRule } from '../../connections/effective-schema.js';
import type { WriteTarget } from '../../crud/write-context.js';
import type { LeavePerson, LeaveSetup } from '../facts.js';
import type { KeptRows } from '../rows.js';
import type { ExpiryWords } from '../expiry-words.js';
import type { LeaveHandOver } from '../hand-over.js';
import type { LeaveDb, LeaveDeps, LeaveSettle } from '../types.js';
import type { RunRequest } from './api.js';

export type { ExpiryView, LeaveClosing, LineView, Periods, RunRequest, RunView } from './api.js';

/** One person's facts, read on the connection the step runs on. */
export interface RunPerson {
  db: LeaveDb;
  target: WriteTarget;
  rule: TableLeaveRule;
  deps: PeriodDeps;
  setup: LeaveSetup;
  kept: KeptRows;
  person: LeavePerson;
  today: string;
  at: string;
  request: RunRequest;
  /** Who is running it. */
  by: string;
}

export interface PlannedLine {
  personId: string;
  typeId: string | null;
  hash: core.RunLineHash;
  /** What the screen shows and what `post` and `undo` read back. JSON. */
  figures: Record<string, unknown>;
  /** Nothing to do for this person: listed, and never posted. */
  empty?: boolean | undefined;
}

export interface RunKind {
  /** Refuses what cannot be run at all, before anything is read per person. */
  check?(request: RunRequest, setup: LeaveSetup): void;
  /**
   * The year the run is about, worked out from what it was asked (a leaver's
   * last day, a go-live day), when it is not the year HR names: written on the
   * run, never taken from the caller.
   */
  runYear?(request: RunRequest): number;
  /** Refuses applying now, though the preview stands (a year not over everywhere). */
  checkApply?(request: RunRequest, setup: LeaveSetup): void;
  /** Whose lines to work out. All the company's real people when left out. */
  people?(request: RunRequest, setup: LeaveSetup): string[];
  plan(ctx: RunPerson): Promise<PlannedLine[]>;
  /** Posts one line, under the person's lock and in their transaction. Answers what to run after the commit. */
  post(ctx: RunPerson, line: PlannedLine, lineId: string): Promise<(() => void)[]>;
  /** Takes one applied line back, or throws why it cannot be. */
  undo(ctx: RunPerson, line: StoredLine): Promise<(() => void)[]>;
}

export interface StoredLine {
  id: string;
  runId: string;
  personId: string;
  typeId: string | null;
  hash: string;
  outcome: string;
  figures: Record<string, unknown>;
  appliedAt: string | null;
  undoneAt: string | null;
  error: string | null;
}

/** What the mail proof is asked about one notice. */
export interface ProofInput {
  outboxId: string | null;
  seenAt: number | null;
  graceEndsAt: number;
  now: number;
  employeeId: string;
  /** Their account, whose last sign-in link handed to somebody else makes a "seen" soon after it prove nothing. */
  userId: string | null;
}

export type PeriodDeps = LeaveDeps & {
  /** One person's step on one transaction, with what its requests hand to an add-on (`hand-over.ts`): the write service's own. */
  handOver: LeaveHandOver;
  /** The write service's own settle, on this transaction. */
  settleOn: (db: LeaveDb, dialect: WriteTarget['dialect']) => LeaveSettle;
  /** A notice's words in the language of the person it is for. Left out, US English. */
  wordsFor?: ((userId: string | null) => Promise<ExpiryWords>) | undefined;
  /**
   * Sets, or with no day clears, when a leaver's access ends, through the app's
   * people door, reading their row on `db`. Null: the app keeps no staff accounts.
   */
  leaverAccess?: ((db: LeaveDb, input: { connectionId: string; peopleTable: string; employeeId: string; lastDay: string | null; actorId: string; at: number }) => Promise<{ userId: string | null; accessEndsAt: number | null } | null>) | undefined;
  /**
   * Whether a notice reached the person. Left out, only their having seen it
   * proves it. `bounced`: not proved, and its mail failed or its address is
   * on the stop list, whether or not a mail service reports here.
   */
  proveNotice?: ((target: WriteTarget, db: LeaveDb, input: ProofInput) => Promise<{ proved: boolean; missing: string | null; bounced?: boolean | undefined }>) | undefined;
};

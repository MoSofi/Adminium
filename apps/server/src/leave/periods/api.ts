// SPDX-License-Identifier: AGPL-3.0-only
/** What a leave run answers, as types and nothing else: the runtime names them. */
import type { TableLeaveRule } from '../../connections/effective-schema.js';
import type { WriteTarget } from '../../crud/write-context.js';

/** What HR asks for. */
export interface RunRequest {
  kind: string;
  year?: number | undefined;
  /** One person, for a run about one person. */
  scope?: { employee_id?: string | undefined } | undefined;
  input?: Record<string, unknown> | undefined;
}

export interface RunView {
  id: string;
  kind: string;
  year: number | null;
  state: string;
  made_by: string | null;
  at: string | null;
  counts: Record<string, number>;
}

export interface LineView {
  id: string;
  employee_id: string;
  name: string;
  leave_type_id: string | null;
  outcome: string;
  figures: Record<string, unknown>;
  applied_at: string | null;
  undone_at: string | null;
  error: string | null;
}

export interface Periods {
  /** `sampleSkipped`: the sample people the run left out, whose figures stay as the sample wrote them. */
  preview(target: WriteTarget, rule: TableLeaveRule, userId: string, request: RunRequest): Promise<{ run: RunView; lines: LineView[]; nextCursor: string | null; sampleSkipped: number }>;
  read(target: WriteTarget, rule: TableLeaveRule, userId: string, id: string, page: { cursor?: string | undefined; limit?: number | undefined }): Promise<{ run: RunView; lines: LineView[]; nextCursor: string | null }>;
  apply(target: WriteTarget, rule: TableLeaveRule, userId: string, id: string, only?: readonly string[]): Promise<{ run: RunView; applied: string[]; changed: string[]; failed: { id: string; code: string; message: string }[]; skipped: string[] }>;
  undo(target: WriteTarget, rule: TableLeaveRule, userId: string, id: string, lines: readonly string[]): Promise<{ run: RunView; undone: string[]; refused: { id: string; code: string; message: string; details?: unknown }[] }>;
  /** A person's yearly notices for a year, one per type with days left, each with its mail. Nobody's door: the daily job's. */
  yearlyNotices(target: WriteTarget, rule: TableLeaveRule, employeeId: string, year: number): Promise<ExpiryView[]>;
  /**
   * The daily job's part for one person, under their lock: this year's yearly
   * notice once its time has come, and on a leaver's last day (or within a week
   * after it) one `days-owed` notice for the leaving that set it, unless it was
   * quiet. A sample person gets nothing. Answers how many notices it wrote.
   */
  daily(target: WriteTarget, rule: TableLeaveRule, employeeId: string): Promise<number>;
  /**
   * The year close as it would fall today, in its four groups, with nothing
   * written: no run, no line. Each group counts people, and the notices still
   * owed are counted beside them. Nobody's door: the figures' own, which
   * decide who may read it.
   */
  closing(target: WriteTarget, rule: TableLeaveRule, year: number): Promise<LeaveClosing>;
  /** HR sends a fresh notice for a held lot's days. */
  freshNotice(target: WriteTarget, rule: TableLeaveRule, userId: string, lotId: string): Promise<ExpiryView & { take_by: string }>;
}

/** A written expiry notice. */
export interface ExpiryView {
  id: string;
  employee_id: string;
  leave_type_id: string;
  year: number;
  kind: string;
  generation: number;
  at_risk: number;
  carry_units: number;
  carry_until: string | null;
  sent_at: string | null;
}

/** The year close as it would fall today: how many people each group holds. A person with two types in two groups is in both. */
export interface LeaveClosing {
  year: number;
  carries: number;
  wouldLapse: number;
  noNotice: number;
  away: number;
  /** Notices still owed: a lapse no notice has gone for, and the last day one still could. */
  noticesDue: number;
  noticesDueBy: string | null;
  /** Notices not proved whose mail failed, or whose address is on the stop list. */
  bounced: number;
  /** People who could not be worked out, and are in no group. */
  failed: number;
}

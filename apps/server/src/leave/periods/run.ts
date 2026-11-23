// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A LEAVE RUN. Six kinds share this one shape. A preview writes the run and its
 * lines and touches nobody's leave. Each line is applied alone, under its
 * person's lock: the line is worked out again, a hash that differs marks it
 * `changed`, and one person's failure is written on their line and stops nobody.
 */
import { createHash } from 'node:crypto';

import { leaveCore as core } from '@adminium/manifest';

import type { TableLeaveRule } from '../../connections/effective-schema.js';
import { withNamedLocks } from '../../crud/capacity/locks.js';
import type { Row } from '../../crud/mask.js';
import { instantOf } from '../../crud/states.js';
import type { WriteTarget } from '../../crud/write-context.js';
import { NotFoundError, ValidationFailedError } from '../../errors.js';
import { readSetup, todayOf, type LeaveSetup } from '../facts.js';
import { keptRows, type KeptRows } from '../rows.js';
import type { LeaveDb } from '../types.js';
import type { LineView, PeriodDeps, Periods, PlannedLine, RunKind, RunPerson, RunRequest, RunView, StoredLine } from './types.js';

/** A line with nothing to do stays listed, and is never posted. */
const EMPTY = 'nothing';
export const LINES_PAGE = 200;

export const hashLine = (line: core.RunLineHash): string => createHash('sha256').update(core.lineHashText(line)).digest('hex');

const parsedJson = (value: unknown): Record<string, unknown> => {
  if (value !== null && typeof value === 'object') return value as Record<string, unknown>;
  if (typeof value !== 'string') return {};
  try {
    const out = JSON.parse(value) as unknown;
    return out !== null && typeof out === 'object' ? (out as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};
const iso = (value: unknown): string | null => {
  const at = instantOf(value);
  return at === null ? null : new Date(at).toISOString();
};
const text = (value: unknown): string | null => (value === null || value === undefined ? null : String(value));

export function storedLine(row: Row): StoredLine {
  return { id: String(row['id']), runId: String(row['run_id']), personId: String(row['employee_id']), typeId: text(row['leave_type_id']), hash: String(row['hash'] ?? ''), outcome: String(row['outcome'] ?? ''), figures: parsedJson(row['figures']), appliedAt: iso(row['applied_at']), undoneAt: iso(row['undone_at']), error: text(row['error']) };
}

export function createPeriods(deps: PeriodDeps, kinds: Readonly<Record<string, RunKind>>): Periods {
  const clock = (): number => deps.now?.() ?? Date.now();
  const kindOf = (key: string): RunKind => {
    const found = kinds[key];
    if (found === undefined) throw new ValidationFailedError('There is no run of that kind.', { fields: { kind: { code: 'unknown' } } });
    return found;
  };
  /** Runs are HR's: to anyone else there is nothing here. */
  const assertHr = async (target: WriteTarget, userId: string): Promise<void> => {
    if (!(await deps.accounts(target.connectionId, target.table.id)).hr.has(userId)) throw new NotFoundError('Record not found.');
  };
  const personCtx = (db: LeaveDb, target: WriteTarget, rule: TableLeaveRule, setup: LeaveSetup, kept: KeptRows, personId: string, request: RunRequest, by: string): RunPerson | null => {
    const person = setup.people.get(personId);
    if (person === undefined) return null;
    return { db, target: { ...target, db }, rule, deps, setup, kept, person, today: todayOf(setup, personId), at: new Date(setup.now).toISOString(), request, by };
  };
  const isSample = (db: LeaveDb, target: WriteTarget, rule: TableLeaveRule, personId: string): Promise<boolean> => deps.isSamplePerson(db, target.connectionId, target.view.table(rule.tables.people), personId);

  const runView = async (kept: KeptRows, row: Row): Promise<RunView> => {
    const counts: Record<string, number> = {};
    for (const outcome of await kept.runOutcomes(String(row['id']))) counts[outcome] = (counts[outcome] ?? 0) + 1;
    return { id: String(row['id']), kind: String(row['kind']), year: row['year'] === null || row['year'] === undefined ? null : Number(row['year']), state: String(row['state']), made_by: text(row['made_by']), at: iso(row['at']), counts };
  };
  const lineView = (setup: LeaveSetup, line: StoredLine): LineView => {
    // What the run was asked for stays on the line for `apply`, and is not the screen's.
    const { request: _request, ...figures } = line.figures;
    return { id: line.id, employee_id: line.personId, name: setup.people.get(line.personId)?.name ?? '', leave_type_id: line.typeId, outcome: line.outcome, figures, applied_at: line.appliedAt, undone_at: line.undoneAt, error: line.error };
  };
  const pageOf = async (kept: KeptRows, setup: LeaveSetup, runId: string, cursor: string | undefined, limit: number): Promise<{ lines: LineView[]; nextCursor: string | null }> => {
    if (cursor !== undefined && !/^\d+$|^[\w-]{1,64}$/.test(cursor)) throw new ValidationFailedError('That is not a place in this list.', { fields: { cursor: { code: 'invalid' } } });
    const rows = await kept.runLines(runId, cursor ?? null, limit + 1);
    const shown = rows.slice(0, limit).map(storedLine);
    return { lines: shown.map((line) => lineView(setup, line)), nextCursor: rows.length > limit ? shown.at(-1)!.id : null };
  };
  const runRow = async (kept: KeptRows, id: string): Promise<Row> => {
    const row = await kept.byId('runs', id);
    if (row === null) throw new NotFoundError('Record not found.');
    return row;
  };
  return {
    async preview(target, rule, userId, request) {
      await assertHr(target, userId);
      const kind = kindOf(request.kind);
      const setup = await readSetup(target.db, rule, clock());
      kind.check?.(request, setup);
      const kept = keptRows(target.db, target.view, rule, target.dialect);
      const wanted = kind.people?.(request, setup) ?? [...setup.people.keys()];
      const planned: { personId: string; line: PlannedLine | null; error: string | null }[] = [];
      for (const personId of wanted) {
        // A sample person's figures are as the sample wrote them, for ever.
        if (await isSample(target.db, target, rule, personId)) continue;
        const ctx = personCtx(target.db, target, rule, setup, kept, personId, request, userId);
        if (ctx === null) continue;
        try {
          for (const line of await kind.plan(ctx)) planned.push({ personId, line, error: null });
        } catch (error) {
          planned.push({ personId, line: null, error: error instanceof Error ? error.message.slice(0, 200) : 'This person could not be worked out.' });
        }
      }
      const at = new Date(setup.now).toISOString();
      const asked = { ...(request.scope === undefined ? {} : { scope: request.scope }), ...(request.input === undefined ? {} : { input: request.input }) };
      const runId = await withNamedLocks(target, [], async (db: LeaveDb) => {
        const held = keptRows(db, target.view, rule, target.dialect);
        const run = await held.insert('runs', { kind: request.kind, year: request.year ?? null, state: 'previewed', policy_version: null, made_by: userId, at });
        const id = String(run['id']);
        for (const { personId, line, error } of planned) {
          await held.insert('runLines', { run_id: id, employee_id: personId, leave_type_id: line?.typeId ?? null, hash: line === null ? '' : hashLine(line.hash), outcome: error !== null ? 'error' : line?.empty === true ? EMPTY : 'previewed', figures: { ...(line?.figures ?? {}), request: asked }, error });
        }
        return id;
      });
      deps.invalidate?.(target.connectionId, rule.tables.runs);
      deps.invalidate?.(target.connectionId, rule.tables.runLines);
      const row = await runRow(kept, runId);
      return { run: await runView(kept, row), ...(await pageOf(kept, setup, runId, undefined, LINES_PAGE)) };
    },

    async read(target, rule, userId, id, page) {
      await assertHr(target, userId);
      const kept = keptRows(target.db, target.view, rule, target.dialect);
      const row = await runRow(kept, id);
      const setup = await readSetup(target.db, rule, clock());
      return { run: await runView(kept, row), ...(await pageOf(kept, setup, id, page.cursor, Math.min(page.limit ?? LINES_PAGE, LINES_PAGE))) };
    },

  };
}

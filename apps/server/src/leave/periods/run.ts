// SPDX-License-Identifier: MIT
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
import { dayOf, instantOf } from '../../crud/states.js';
import type { WriteTarget } from '../../crud/write-context.js';
import { AppError, NotFoundError, ValidationFailedError } from '../../errors.js';
import { readSetup, todayOf, type LeaveSetup } from '../facts.js';
import { telling } from '../hand-over.js';
import { personLock } from '../locks.js';
import { keptRows, type KeptRows } from '../rows.js';
import type { LeaveDb } from '../types.js';
import { tellPeopleCounted } from '../notices.js';
import { closeYearOf, freshNotice, yearlyNotice, yearlyNoticeDue } from './expiry.js';
import type { ExpiryView, LineView, PeriodDeps, Periods, PlannedLine, RunKind, RunPerson, RunRequest, RunView, StoredLine } from './types.js';

/** Whether a line can still be applied. */
const OPEN_OUTCOMES: ReadonlySet<string> = new Set(['previewed', 'changed', 'error']);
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

/** The request a run was made from, as each line keeps it. */
const requestOf = (run: Row, figures: Record<string, unknown>): RunRequest => {
  const asked = parsedJson(figures['request']);
  return { kind: String(run['kind']), ...(run['year'] === null || run['year'] === undefined ? {} : { year: Number(run['year']) }), ...(asked['scope'] === undefined ? {} : { scope: asked['scope'] as RunRequest['scope'] }), ...(asked['input'] === undefined ? {} : { input: asked['input'] as Record<string, unknown> }) };
};

/** How many days after a leaver's last day the daily job still sends what they are owed, if it could not on the day. */
export const DAYS_OWED_CATCH_UP_DAYS = 6;

/** On a leaver's last day: one notice of what they are owed, for the leaving run that set it. A quiet leaving tells nobody. */
async function tellDaysOwed(ctx: RunPerson): Promise<{ after: (() => void)[]; written: number }> {
  const none = { after: [], written: 0 };
  const left = ctx.person.leftOn;
  if (left === null || ctx.today < left || ctx.today > core.addDays(left, DAYS_OWED_CATCH_UP_DAYS)) return none;
  const lines = (await ctx.kept.doneLinesOf(ctx.person.id)).map(storedLine).reverse();
  for (const line of lines) {
    if (String((await ctx.kept.byId('runs', line.runId))?.['kind'] ?? '') !== 'leaver' || line.figures['lastDay'] !== left) continue;
    if (line.figures['quiet'] === true) return none;
    return tellPeopleCounted(ctx.db, { target: ctx.target, kept: ctx.kept, setup: ctx.setup, at: ctx.at }, ctx.deps, { kind: 'days-owed', requestId: null, step: null, key: `leaving-${line.id}` }, [{ personId: ctx.person.id, reason: 'yours' }]);
  }
  return none;
}

export function expiryView(row: Row): ExpiryView {
  return { id: String(row['id']), employee_id: String(row['employee_id']), leave_type_id: String(row['leave_type_id']), year: Number(row['source_year']), kind: String(row['kind']), generation: Number(row['generation'] ?? 0), at_risk: Number(row['at_risk'] ?? 0), carry_units: Number(row['carry_units'] ?? 0), carry_until: dayOf(row['carry_until']), sent_at: iso(row['sent_at']) };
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
  /** The run's state, from its lines. */
  const settleRun = async (kept: KeptRows, id: string): Promise<void> => {
    const outcomes = await kept.runOutcomes(id);
    const live = outcomes.filter((one) => one !== EMPTY);
    const state = live.length === 0 ? 'previewed' : live.every((one) => one === 'undone') ? 'undone' : live.every((one) => one === 'done') ? 'applied' : live.some((one) => one === 'done' || one === 'undone') ? 'partial' : 'previewed';
    await kept.update('runs', id, { state });
  };

  return {
    async preview(target, rule, userId, request) {
      await assertHr(target, userId);
      const kind = kindOf(request.kind);
      const setup = await readSetup(target.db, rule, clock());
      kind.check?.(request, setup);
      // The run's year is the engine's to write: a leaver's, the year of their last day; an opening's, of its go-live day.
      const year = kind.runYear?.(request) ?? request.year ?? null;
      if (request.year !== undefined && year !== request.year) throw new ValidationFailedError(`This run is about ${String(year)}, the year of the day it was asked for.`, { fields: { year: { code: 'mismatch' } } });
      const kept = keptRows(target.db, target.view, rule, target.dialect);
      const scoped = request.scope?.employee_id;
      if (scoped !== undefined && !setup.people.has(scoped)) throw new NotFoundError('That person is not here.');
      // A run about one person touches that person alone, whatever its kind would look at.
      const wanted = (kind.people?.(request, setup) ?? [...setup.people.keys()]).filter((id) => scoped === undefined || id === scoped);
      const planned: { personId: string; line: PlannedLine | null; error: string | null }[] = [];
      let sampleSkipped = 0;
      for (const personId of wanted) {
        // A sample person's figures are as the sample wrote them, for ever. HR is told how many were left out.
        if (await isSample(target.db, target, rule, personId)) {
          sampleSkipped += 1;
          continue;
        }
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
        const run = await held.insert('runs', { kind: request.kind, year, state: 'previewed', policy_version: null, made_by: userId, at });
        const id = String(run['id']);
        for (const { personId, line, error } of planned) {
          await held.insert('runLines', { run_id: id, employee_id: personId, leave_type_id: line?.typeId ?? null, hash: line === null ? '' : hashLine(line.hash), outcome: error !== null ? 'error' : line?.empty === true ? EMPTY : 'previewed', figures: { ...(line?.figures ?? {}), request: asked }, error });
        }
        return id;
      });
      deps.invalidate?.(target.connectionId, rule.tables.runs);
      deps.invalidate?.(target.connectionId, rule.tables.runLines);
      const row = await runRow(kept, runId);
      return { run: await runView(kept, row), ...(await pageOf(kept, setup, runId, undefined, LINES_PAGE)), sampleSkipped };
    },

    async closing(target, rule, year) {
      const close = kindOf('close');
      const setup = await readSetup(target.db, rule, clock());
      const kept = keptRows(target.db, target.view, rule, target.dialect);
      const request: RunRequest = { kind: 'close', year };
      const groups = { carries: new Set<string>(), wouldLapse: new Set<string>(), noNotice: new Set<string>(), away: new Set<string>() };
      let [noticesDue, bounced, failed] = [0, 0, 0];
      let noticesDueBy: string | null = null;
      // Sample people are in it: these are figures, and the sample's figures are the demo's.
      for (const personId of close.people?.(request, setup) ?? [...setup.people.keys()]) {
        const ctx = personCtx(target.db, target, rule, setup, kept, personId, request, '');
        if (ctx === null) continue;
        try {
          for (const line of await close.plan(ctx)) {
            const figures = line.figures as unknown as core.CloseLine & { noticeMissing: string | null; noticeBounced?: boolean };
            if (figures.group !== 'nothing') groups[figures.group].add(personId);
            if (figures.why === 'no-notice' && figures.held > 0) {
              noticesDue += 1;
              if (figures.noticeDueBy !== null && (noticesDueBy === null || figures.noticeDueBy < noticesDueBy)) noticesDueBy = figures.noticeDueBy;
            }
            if (figures.noticeBounced === true || figures.noticeMissing === 'stopped') bounced += 1;
          }
        } catch {
          failed += 1;
        }
      }
      return { year, carries: groups.carries.size, wouldLapse: groups.wouldLapse.size, noNotice: groups.noNotice.size, away: groups.away.size, noticesDue, noticesDueBy, bounced, failed };
    },

    async read(target, rule, userId, id, page) {
      await assertHr(target, userId);
      const kept = keptRows(target.db, target.view, rule, target.dialect);
      const row = await runRow(kept, id);
      const setup = await readSetup(target.db, rule, clock());
      return { run: await runView(kept, row), ...(await pageOf(kept, setup, id, page.cursor, Math.min(page.limit ?? LINES_PAGE, LINES_PAGE))) };
    },

    async apply(target, rule, userId, id, only) {
      await assertHr(target, userId);
      const kept = keptRows(target.db, target.view, rule, target.dialect);
      const run = await runRow(kept, id);
      const kind = kindOf(String(run['kind']));
      const lines = (await kept.runLinesAll(id)).map(storedLine);
      const wanted = only === undefined ? lines : lines.filter((line) => only.includes(line.id));
      if (only !== undefined && wanted.length !== new Set(only).size) throw new ValidationFailedError('One of those lines is not in this run.', { fields: { lines: { code: 'unknown' } } });
      const first = lines[0];
      kind.checkApply?.(first === undefined ? { kind: String(run['kind']), ...(run['year'] === null ? {} : { year: Number(run['year']) }) } : requestOf(run, first.figures), await readSetup(target.db, rule, clock()));
      const out = { applied: [] as string[], changed: [] as string[], failed: [] as { id: string; code: string; message: string }[], skipped: [] as string[] };
      const applyOne = async (line: StoredLine): Promise<'done' | 'changed' | 'skipped'> => {
        let after: (() => void)[] = [];
        const result = await deps.handOver({ target, by: userId, locks: [personLock(target.connectionId, line.personId)], run: async (db, touched) => {
          // A step that is run again starts from nothing: what an undone try would have told is undone with it.
          after = [];
          const held = telling(keptRows(db, target.view, rule, target.dialect), touched);
          const now = await held.byId('runLines', line.id);
          // Read first, under the lock: a line already posted is never posted again.
          if (now === null || !OPEN_OUTCOMES.has(String(now['outcome']))) return 'skipped' as const;
          if (await isSample(db, target, rule, line.personId)) throw new AppError(409, 'LEAVE_SAMPLE_PERSON', 'This is a sample person. Add your own people to try this.');
          const setup = await readSetup(db, rule, clock());
          const ctx = personCtx(db, target, rule, setup, held, line.personId, requestOf(run, line.figures), userId);
          if (ctx === null) throw new NotFoundError('That person is not here.');
          const fresh = (await kind.plan(ctx)).find((one) => one.typeId === line.typeId);
          if (fresh === undefined || hashLine(fresh.hash) !== line.hash) {
            await held.update('runLines', line.id, { outcome: 'changed', error: null });
            return 'changed' as const;
          }
          after = await kind.post(ctx, fresh, line.id);
          await held.update('runLines', line.id, { outcome: 'done', applied_at: ctx.at, error: null });
          return 'done' as const;
        } });
        for (const one of after) one();
        return result;
      };
      for (const line of wanted) {
        if (!OPEN_OUTCOMES.has(line.outcome)) {
          out.skipped.push(line.id);
          continue;
        }
        try {
          let result: Awaited<ReturnType<typeof applyOne>>;
          try {
            result = await applyOne(line);
          } catch (error) {
            // The unique key is the backstop: that person rolled back, and the line is worked out once more.
            if (!isUniqueViolation(error)) throw error;
            result = await applyOne(line);
          }
          if (result === 'done') out.applied.push(line.id);
          else if (result === 'changed') out.changed.push(line.id);
          else out.skipped.push(line.id);
        } catch (error) {
          const code = error instanceof AppError ? error.code : 'LEAVE_RUN_LINE_FAILED';
          const message = error instanceof Error ? error.message.slice(0, 200) : 'This line could not be applied.';
          await kept.update('runLines', line.id, { outcome: 'error', error: message });
          out.failed.push({ id: line.id, code, message });
        }
      }
      await settleRun(kept, id);
      for (const key of ['runs', 'runLines', 'lots', 'entries', 'charges', 'balances', 'leaveDays', 'notices', 'expiry'] as const) deps.invalidate?.(target.connectionId, rule.tables[key]);
      return { run: await runView(kept, await runRow(kept, id)), ...out };
    },

    async undo(target, rule, userId, id, ids) {
      await assertHr(target, userId);
      const kept = keptRows(target.db, target.view, rule, target.dialect);
      const run = await runRow(kept, id);
      const kind = kindOf(String(run['kind']));
      const lines = (await kept.runLinesAll(id)).map(storedLine);
      const wanted = lines.filter((line) => ids.includes(line.id));
      if (wanted.length !== new Set(ids).size) throw new ValidationFailedError('One of those lines is not in this run.', { fields: { lines: { code: 'unknown' } } });
      const out = { undone: [] as string[], refused: [] as { id: string; code: string; message: string; details?: unknown }[] };
      // Newest first, in the run too.
      for (const line of [...wanted].sort((a, b) => core.compareIds(b.id, a.id))) {
        try {
          let after: (() => void)[] = [];
          await deps.handOver({ target, by: userId, locks: [personLock(target.connectionId, line.personId)], run: async (db, touched) => {
            after = [];
            const held = telling(keptRows(db, target.view, rule, target.dialect), touched);
            const now = await held.byId('runLines', line.id);
            if (now === null || String(now['outcome']) !== 'done') throw new AppError(409, 'LEAVE_RUN_NOT_APPLIED', 'This line is not applied.');
            if (await isSample(db, target, rule, line.personId)) throw new AppError(409, 'LEAVE_SAMPLE_PERSON', 'This is a sample person. Add your own people to try this.');
            const later = await held.laterLine(line.personId, line.typeId, line.runId);
            if (later !== null) throw new AppError(409, 'LEAVE_RUN_NOT_NEWEST', 'A later run has used this one. Undo that first.', { run: later });
            const setup = await readSetup(db, rule, clock());
            const ctx = personCtx(db, target, rule, setup, held, line.personId, requestOf(run, line.figures), userId);
            if (ctx === null) throw new NotFoundError('That person is not here.');
            after = await kind.undo(ctx, storedLine(now));
            await held.update('runLines', line.id, { outcome: 'undone', undone_at: ctx.at });
          } });
          for (const one of after) one();
          out.undone.push(line.id);
        } catch (error) {
          if (!(error instanceof AppError)) throw error;
          out.refused.push({ id: line.id, code: error.code, message: error.message, ...(error.details === undefined ? {} : { details: error.details }) });
        }
      }
      await settleRun(kept, id);
      for (const key of ['runs', 'runLines', 'lots', 'entries', 'charges', 'balances', 'leaveDays', 'notices', 'expiry'] as const) deps.invalidate?.(target.connectionId, rule.tables[key]);
      return { run: await runView(kept, await runRow(kept, id)), ...out };
    },

    async yearlyNotices(target, rule, employeeId, year) {
      if (await isSample(target.db, target, rule, employeeId)) return [];
      let after: (() => void)[] = [];
      const written = await withNamedLocks(target, [personLock(target.connectionId, employeeId)], async (db: LeaveDb) => {
        const held = keptRows(db, target.view, rule, target.dialect);
        const setup = await readSetup(db, rule, clock());
        const ctx = personCtx(db, target, rule, setup, held, employeeId, { kind: 'notice', year }, 'adminium');
        if (ctx === null) return [];
        const out: Row[] = [];
        for (const type of setup.types.values()) {
          if (!type.isBalance) continue;
          const one = await yearlyNotice(ctx, type, year);
          if (one === null || !one.made) continue;
          after = [...after, ...one.after];
          out.push(one.row);
        }
        return out;
      });
      for (const one of after) one();
      if (written.length > 0) deps.invalidate?.(target.connectionId, rule.tables.expiry);
      return written.map(expiryView);
    },

    async daily(target, rule, employeeId) {
      if (await isSample(target.db, target, rule, employeeId)) return 0;
      const done = await withNamedLocks(target, [personLock(target.connectionId, employeeId)], async (db: LeaveDb) => {
        const held = keptRows(db, target.view, rule, target.dialect);
        const setup = await readSetup(db, rule, clock());
        const out = { after: [] as (() => void)[], expiry: 0, owed: 0 };
        const ctx = personCtx(db, target, rule, setup, held, employeeId, { kind: 'notice' }, 'adminium');
        if (ctx === null) return out;
        const year = core.yearOf(ctx.today);
        // Somebody whose last day has gone by is sent no yearly notice: their year was cut when they left.
        if ((ctx.person.leftOn === null || ctx.person.leftOn >= ctx.today) && yearlyNoticeDue(ctx, year)) {
          for (const type of setup.types.values()) {
            if (!type.isBalance) continue;
            const one = await yearlyNotice(ctx, type, year);
            if (one === null || !one.made) continue;
            out.after.push(...one.after);
            out.expiry += 1;
          }
        }
        const owed = await tellDaysOwed(ctx);
        out.after.push(...owed.after);
        out.owed = owed.written;
        return out;
      });
      for (const one of done.after) one();
      if (done.expiry > 0) deps.invalidate?.(target.connectionId, rule.tables.expiry);
      if (done.owed > 0) deps.invalidate?.(target.connectionId, rule.tables.notices);
      return done.expiry + done.owed;
    },

    async freshNotice(target, rule, userId, lotId) {
      await assertHr(target, userId);
      const kept = keptRows(target.db, target.view, rule, target.dialect);
      const lot = await kept.byId('lots', lotId);
      if (lot === null) throw new NotFoundError('Record not found.');
      const employeeId = String(lot['employee_id']);
      if (await isSample(target.db, target, rule, employeeId)) throw new AppError(409, 'LEAVE_SAMPLE_PERSON', 'This is a sample person. Add your own people to try this.');
      let after: (() => void)[] = [];
      const out = await withNamedLocks(target, [personLock(target.connectionId, employeeId)], async (db: LeaveDb) => {
        const held = keptRows(db, target.view, rule, target.dialect);
        const now = await held.byId('lots', lotId);
        // Only days the gate held get a fresh notice: an open lot has its yearly one, and a sealed one is over.
        if (now === null || now['state'] !== 'held') throw new AppError(409, 'LEAVE_NOT_HELD', 'Only days held at a close get a fresh notice.');
        const setup = await readSetup(db, rule, clock());
        const type = setup.types.get(String(now['leave_type_id']));
        const ctx = personCtx(db, target, rule, setup, held, employeeId, { kind: 'notice' }, userId);
        if (ctx === null || type === undefined) throw new NotFoundError('Record not found.');
        const fresh = await freshNotice(ctx, type, closeYearOf({ kind: String(now['post_key'] ?? '').split(':')[0] ?? '', sourceYear: Number(now['source_year']), date: dayOf(now['expires_on']) }));
        if (fresh === null) throw new AppError(409, 'LEAVE_NOT_HELD', 'These days have all been taken.');
        after = fresh.notice.after;
        return { ...expiryView(fresh.notice.row), take_by: fresh.takeBy };
      });
      for (const one of after) one();
      deps.invalidate?.(target.connectionId, rule.tables.expiry);
      return out;
    },
  };
}

/** A duplicate on a unique key, in any of the three engines' words. */
function isUniqueViolation(error: unknown): boolean {
  const { code, errno } = (error ?? {}) as { code?: unknown; errno?: unknown };
  return code === '23505' || code === 'ER_DUP_ENTRY' || errno === 1062 || (typeof code === 'string' && code.startsWith('SQLITE_CONSTRAINT'));
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE SAVE OF A LEAVE REQUEST. `decide` runs under the person's lock before the
 * row is written: it counts the days, refuses what cannot be, and says which
 * state the request starts in. Nothing a client sent for those reaches the row.
 */
import { leaveCore as core } from '@adminium/manifest';

import { AppError, ForbiddenError, NotFoundError, ValidationFailedError } from '../errors.js';
import { RuleNotBuiltError } from '../crud/unbuilt-rules.js';
import { withNamedLocks, type NamedLock } from '../crud/capacity/locks.js';
import { dayOf, instantOf } from '../crud/states.js';
import { bindWriteValue } from '../crud/write-values.js';
import type { Row } from '../crud/mask.js';
import { fetchByPk, parseRecordId } from '../crud/records.js';
import { applyReplay, holidayInAllowance, openYears, type ApplyContext } from './apply.js';
import { countFactsOf, deciderFacts, policyOn, readSetup, todayOf, windowsTouching, type LeavePerson, type LeavePolicy, type LeaveSetup, type LeaveTypeFacts, virtualYear } from './facts.js';
import { assertLimitsHeld, limitLock, personLock } from './locks.js';
import { replayDays, replayLots } from './replay-input.js';
import { tellPeople, toldOf } from './notices.js';
import { keptRows, type DayRow, type KeptRows } from './rows.js';
import { offerOf } from './card.js';
import { assertSeen, LEAVE_VERBS, LeaveRetried, moveOfVerb, notOffered, sampleRefusal, type VerbCall } from './verbs/index.js';
import type { LeaveAccounts, LeaveDb, LeaveDeps, LeaveQuote, LeaveRuntime, LeaveSettle, LeaveStandingReply, LeaveStep } from './types.js';

/** A request that cannot be: answered as an error by a save, and as data by a quote. */
export interface LeaveRefusal {
  status: number;
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export const refusalError = (refusal: LeaveRefusal): AppError => new AppError(refusal.status, refusal.code, refusal.message, refusal.details);

export interface LeaveJudged {
  setup: LeaveSetup;
  kept: KeptRows;
  person: LeavePerson;
  type: LeaveTypeFacts;
  policy: LeavePolicy | null;
  today: string;
  count: core.DayCount;
  stored: DayRow[];
  /** The figures with these days asked for: only a type with a balance. */
  state: core.LeaveStanding | null;
  /** The figures as they stand. */
  before: core.LeaveStanding | null;
  deciders: core.Deciders;
  facts: core.DeciderFacts;
  twoSteps: boolean;
  status: core.LeaveState;
  step: number | null;
}

const text = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));
const partOf = (value: unknown): core.PartChoice => (value === 'am' || value === 'pm' ? value : 'full');

/** Everything a request is judged by, or the reason it cannot be. Reads only. */
/** Who would decide, on what is true now: the people, today's covers and who is away. */
export async function deciderFactsFor(kept: KeptRows, setup: LeaveSetup, target: LeaveStep['target'], deps: LeaveDeps, today: string, waitDays: number | undefined): Promise<{ facts: core.DeciderFacts; accounts: LeaveAccounts }> {
  const live = await kept.liveBetween(core.addDays(today, -1), core.addDays(today, 1));
  const away = new Set(live.filter((row) => row.state !== 'pending').map((row) => `${row.employeeId}\u0000${row.day}`));
  const byUser = new Map([...setup.people.values()].flatMap((one) => (one.userId === null ? [] : [[one.userId, one.id] as const])));
  const covers = (await kept.covers(today)).flatMap((row) => {
    const [forId, coverId] = [byUser.get(row.forUserId), byUser.get(row.coverUserId)];
    return forId === undefined || coverId === undefined ? [] : [{ forId, coverId, from: row.from, to: row.to }];
  });
  const accounts = await deps.accounts(target.connectionId, target.table.id);
  return { facts: deciderFacts(setup, accounts, covers, (id, day) => away.has(`${id}\u0000${day}`), waitDays), accounts };
}

/** What is known by the time of a refusal: a quote still shows the days it counted, and who would have decided. */
export interface LeaveRefusalSeen {
  count?: core.DayCount;
  before?: core.LeaveStanding | null;
  /** The figures with these days, where a refusal came after they were worked out. */
  state?: core.LeaveStanding | null;
  whose?: { setup: LeaveSetup; person: LeavePerson; type: LeaveTypeFacts };
  judged?: Pick<LeaveJudged, 'setup' | 'deciders' | 'status' | 'twoSteps'>;
}

export async function judgeRequest(db: LeaveDb, step: LeaveStep, deps: LeaveDeps, opts: { quote?: boolean; replaces?: string; asStatus?: core.LeaveState; keepsDisplaced?: boolean } = {}): Promise<{ judged: LeaveJudged } | ({ refusal: LeaveRefusal } & LeaveRefusalSeen)> {
  const { target, context, rule, values } = step;
  let seen: LeaveRefusalSeen = {};
  const refuse = (status: number, code: string, message: string, details?: Record<string, unknown>) => ({ refusal: { status, code, message, ...(details === undefined ? {} : { details }) }, ...seen });
  const setup = await readSetup(db, rule, deps.now?.() ?? Date.now());
  const employeeId = text(values['employee_id']);
  const person = employeeId === null ? undefined : setup.people.get(employeeId);
  if (person === undefined) throw new ValidationFailedError('Say whose leave this is.', { fields: { employee_id: { code: 'unknown' } } });
  const type = setup.types.get(text(values['leave_type_id']) ?? '');
  if (type === undefined) throw new ValidationFailedError('Choose a kind of leave.', { fields: { leave_type_id: { code: 'unknown' } } });
  const [from, to] = [dayOf(values['first_day']), dayOf(values['last_day'])];
  if (from === null || !core.isCivilDay(from)) throw new ValidationFailedError('Choose the first day.', { fields: { first_day: { code: 'required' } } });
  if (to === null || !core.isCivilDay(to)) throw new ValidationFailedError('Choose the last day.', { fields: { last_day: { code: 'required' } } });
  if (to < from) throw new ValidationFailedError('The last day is before the first.', { fields: { last_day: { code: 'before-first' } } });

  // A sample person is read-only to everybody, and a person asks for their own leave alone.
  if (await deps.isSamplePerson(db, target.connectionId, target.view.table(rule.tables.people), person.id)) return refuse(409, 'LEAVE_SAMPLE_PERSON', 'This person is part of the sample data, so their leave cannot change.');
  if (context.origin !== 'leave' && (context.actor?.id === null || context.actor?.id === undefined || context.actor.id !== person.userId)) throw new ForbiddenError('You can ask for your own leave only.', 'FORBIDDEN', { reason: 'not-your-own' });

  // A sick report made by the door: by the person, their manager or HR, for a day that has come. It always goes in.
  const reporting = context.origin === 'leave' && context.leave?.verb === 'sick';
  if (reporting) {
    const by = context.leave?.by ?? null;
    const accounts = await deps.accounts(target.connectionId, target.table.id);
    const managerUser = person.managerId === null ? null : (setup.people.get(person.managerId)?.userId ?? null);
    if (by === null || !(by === person.userId || by === managerUser || accounts.hr.has(by))) throw new NotFoundError('Record not found.');
    if (type.code !== 'sick') throw new ValidationFailedError('A sick report is of the sick leave type.', { fields: { leave_type_id: { code: 'not-sick' } } });
    if (from > todayOf(setup, person.id)) throw new ValidationFailedError('A sick report is for a day that has come.', { fields: { first_day: { code: 'ahead' } } });
    const key = text(values['client_key']);
    if (key !== null) {
      const twin = await keptRows(db, target.view, rule, target.dialect).requestByKey(target.table, key);
      if (twin !== null) throw new LeaveRetried(twin);
    }
  }
  // A past absence recorded by the person's manager or HR: never refused for being short, and it needs a reason.
  const recording = context.origin === 'leave' && context.leave?.verb === 'record-past';
  if (recording) {
    const by = context.leave?.by ?? null;
    const accounts = await deps.accounts(target.connectionId, target.table.id);
    const managerUser = person.managerId === null ? null : (setup.people.get(person.managerId)?.userId ?? null);
    if (by !== null && by === person.userId) throw new AppError(403, 'LEAVE_NOT_DECIDER', 'Somebody else records your absence.');
    if (by === null || !(by === managerUser || accounts.hr.has(by))) throw new NotFoundError('Record not found.');
    if ((context.leave?.note?.trim() ?? '') === '') throw new ValidationFailedError('Say why.', { fields: { reason: { code: 'required' } } });
    if (to > todayOf(setup, person.id)) throw new ValidationFailedError('Only a day that has passed can be recorded.', { fields: { last_day: { code: 'ahead' } } });
  }
  const counting = countFactsOf(setup, person.id);
  // A report never waits for a calendar somebody has yet to confirm.
  const countFacts = reporting ? { ...counting, confirmedYears: new Set([...counting.confirmedYears, core.yearOf(from), core.yearOf(to)]) } : counting;
  const count = core.countDays(countFacts, from, to, partOf(values['first_part']), partOf(values['last_part']));
  seen = { count, whose: { setup, person, type } };
  if (count.unconfirmed !== undefined) return refuse(422, 'LEAVE_CALENDAR_UNCONFIRMED', `The ${String(count.unconfirmed)} calendar for this location has not been confirmed yet.`, { year: count.unconfirmed });
  if (count.days.length === 0 && !reporting) return refuse(422, 'LEAVE_NOTHING_TO_BOOK', "There's nothing to book on those days.", { skipped: count.skipped });

  const kept = keptRows(db, target.view, rule, target.dialect);
  const stored = await kept.days(person.id);
  const asked = count.days.flatMap((one) => one.parts.map((part) => ({ day: one.day, part: part.part, units: part.units })));
  // A change of dates judges the new days as if this request's own were already gone.
  const others = opts.replaces === undefined ? stored : stored.filter((row) => row.requestId !== opts.replaces);
  // Sickness overrides leave, which the write displaces. It does not stack on another sick day.
  // A day sickness took from this very request stays the sickness's: deciding the request does not take it back.
  const taken = new Set(opts.keepsDisplaced === true ? stored.filter((row) => row.requestId === opts.replaces && row.state === 'displaced').map((row) => `${row.day}\u0000${row.part}`) : []);
  const clash = asked.find((one) => !taken.has(`${one.day}\u0000${one.part}`) && others.some((row) => row.live && row.day === one.day && row.part === one.part && (!reporting || row.typeId === type.id)));
  if (clash !== undefined) return refuse(409, 'LEAVE_OVERLAP', 'You already have time off on one of those days.', { day: clash.day, part: clash.part });

  const days = count.days.map((one) => one.day);
  if (type.limited && !recording) {
    const blocked = windowsTouching(setup.blocked, person.departmentId, days)[0];
    if (blocked !== undefined) return refuse(422, 'LEAVE_BLOCKED', blocked.reason ?? 'Those days are blocked.', { first: blocked.first, last: blocked.last, ...(blocked.reason === null || blocked.reason === undefined ? {} : { reason: blocked.reason }) });
  }

  const today = todayOf(setup, person.id);
  const policy = policyOn(setup, person.id, from);
  // Who would decide it, on what is true now: a quote refused for being short still says who.
  const { facts } = await deciderFactsFor(kept, setup, target, deps, today, policy?.waitDays);
  const twoSteps = policy?.thresholdDays !== null && policy?.thresholdDays !== undefined && count.units > policy.thresholdDays * core.UNITS_PER_DAY;
  const deciders = core.decidersOf({ personId: person.id, status: 'pending', step: 1, discreet: type.discreet, twoSteps, waitFrom: today }, facts);
  const status: core.LeaveState = opts.asStatus !== undefined ? opts.asStatus : recording ? 'recorded' : type.code === 'sick' ? 'reported' : deciders.recordable === true ? 'recorded' : !type.needsApproval ? 'approved' : 'pending';
  let state: core.LeaveStanding | null = null;
  let before: core.LeaveStanding | null = null;
  if (type.isBalance) {
    const lots = await kept.lots(person.id, type.id);
    const entries = await kept.entries(lots.map((lot) => lot.id));
    const input = { lots: replayLots(lots, entries), days: replayDays(stored.filter((row) => row.typeId === type.id)), today, openYear: virtualYear(setup, person.id, type), alsoYears: [...new Set(days.map((one) => core.yearOf(one)))] };
    before = core.leaveState(input);
    seen = { count, before, whose: { setup, person, type }, judged: { setup, deciders, status, twoSteps } };
    state = core.leaveState({ ...input, draft: { days: asked, replaces: stored.filter((row) => row.requestId === opts.replaces).map((row) => row.id) } });
    seen = { ...seen, state };
    if (!state.fits && !recording) return refuse(422, 'LEAVE_SHORT', 'You do not have enough days left for this.', { shortBy: state.shortBy });
  }


  // A limit is on approved leave: a request waits for a place until requests close, and past that needs one.
  if (type.limited && !recording) {
    // Named from a look before the lock: a group the days fall in that is not held starts the write over. A quote holds none.
    if (opts.quote !== true) assertLimitsHeld(db, target.connectionId, windowsTouching(setup.limits, person.departmentId, days).map((one) => one.id));
    for (const limit of windowsTouching(setup.limits, person.departmentId, days)) {
      if (status === 'pending' && (limit.closesOn === null || limit.closesOn === undefined || today <= limit.closesOn)) continue;
      const taken = await kept.liveBetween(limit.first, limit.last);
      for (const day of days.filter((one) => limit.first <= one && one <= limit.last)) {
        const others = new Set(
          taken
            .filter((row) => row.day === day && row.state !== 'pending' && row.employeeId !== person.id && setup.types.get(row.typeId)?.limited === true && (limit.departmentId === null || setup.people.get(row.employeeId)?.departmentId === limit.departmentId))
            .map((row) => row.employeeId),
        );
        if (others.size >= (limit.places ?? 0)) return refuse(409, 'LEAVE_LIMIT', 'There are no places left on one of those days.', { day });
      }
    }
  }
  return { judged: { setup, kept, person, type, policy, today, count, stored, state, before, deciders, facts, twoSteps, status, step: status === 'pending' ? 1 : null } };
}

/** Units as a form shows them: 4500 is "4.5". */
const inDays = (units: number): string => String(units / core.UNITS_PER_DAY);

/** A year's balance in a read, or null where the type keeps none. */
const leftIn = (state: core.LeaveStanding | null | undefined, year: number): string | null => {
  const found = state?.years.find((one) => one.year === year);
  return found === undefined ? null : inDays(found.left);
};

/** The save's answer as data: it opens no transaction, takes no lock and writes nothing. */
export async function quoteRequest(deps: LeaveDeps, step: LeaveStep, opts: { replaces?: string; asStatus?: core.LeaveState; change?: true } = {}): Promise<LeaveQuote> {
  const { change, ...judging } = opts;
  const firstDay = dayOf(step.values['first_day']);
  const year = firstDay === null ? null : core.yearOf(firstDay);
  const blank: LeaveQuote = { days: '0', skipped: [], balanceBefore: null, balanceAfter: null, shortBy: null, year, years: [], deciders: [], startsAs: null, refusal: null };
  let answer: Awaited<ReturnType<typeof judgeRequest>>;
  try {
    answer = await judgeRequest(step.target.db, step, deps, { quote: true, ...judging });
  } catch (error) {
    // A form half filled in is told what is missing, as any other refusal.
    if (error instanceof ValidationFailedError) return { ...blank, refusal: { code: error.code, message: error.message, details: error.details as Record<string, unknown> | undefined } };
    throw error;
  }
  const shown = (count: core.DayCount | undefined, whose: LeaveRefusalSeen['whose'], before: core.LeaveStanding | null | undefined, after: core.LeaveStanding | null | undefined) => ({
    days: inDays(count?.units ?? 0),
    skipped: (count?.skipped ?? []).map((one) => ({
      day: one.day,
      why: one.why,
      ...(one.name === undefined ? {} : { name: one.name }),
      // A public holiday a part-timer's allowance already holds: not counted here because it is counted there.
      ...(one.why === 'holiday' && whose !== undefined && holidayInAllowance(whose.setup, whose.person.id, whose.type, one.day) ? { inAllowance: true as const } : {}),
    })),
    years: yearsOf(count, firstDay, before, after),
  });
  if ('refusal' in answer) {
    const { refusal } = answer;
    const short = refusal.code === 'LEAVE_SHORT' ? Number(refusal.details?.['shortBy'] ?? 0) : null;
    // Short of days, it still says who would decide, had it fitted.
    const deciders = refusal.code === 'LEAVE_SHORT' && answer.judged !== undefined ? decidersShown(change === true ? { ...answer.judged, status: 'pending', twoSteps: false } : answer.judged) : [];
    return { ...blank, ...shown(answer.count, answer.whose, answer.before, null), balanceBefore: year === null ? null : leftIn(answer.before, year), shortBy: short === null ? null : inDays(short), deciders, refusal: { code: refusal.code, message: refusal.message, ...(refusal.details === undefined ? {} : { details: refusal.details }) } };
  }
  const { judged } = answer;
  // A change waits for whoever decides the request now, once: never a second step.
  const waits = change === true ? { ...judged, status: 'pending' as const, twoSteps: false } : judged;
  const deciders = decidersShown(waits);
  // Waiting for somebody nobody can be is said as it is.
  const startsAs: LeaveQuote['startsAs'] = waits.status === 'pending' && waits.deciders.who.length === 0 ? 'undecidable' : STARTS.has(waits.status) ? (waits.status as LeaveQuote['startsAs']) : null;
  return { ...blank, ...shown(judged.count, { setup: judged.setup, person: judged.person, type: judged.type }, judged.before, judged.state), balanceBefore: year === null ? null : leftIn(judged.before, year), balanceAfter: year === null ? null : leftIn(judged.state, year), deciders, startsAs };
}

/** One line per leave year the request touches, from its first day's: the days in it and that year's balance either side. */
function yearsOf(count: core.DayCount | undefined, firstDay: string | null, before: core.LeaveStanding | null | undefined, after: core.LeaveStanding | null | undefined): LeaveQuote['years'] {
  const years = [...new Set([...(firstDay === null || !core.isCivilDay(firstDay) ? [] : [core.yearOf(firstDay)]), ...(count?.days ?? []).map((one) => core.yearOf(one.day))])].sort((a, b) => a - b);
  return years.map((year) => ({
    year,
    days: inDays((count?.days ?? []).filter((one) => core.yearOf(one.day) === year).reduce((sum, one) => sum + one.units, 0)),
    before: leftIn(before, year),
    after: leftIn(after, year),
  }));
}

const STARTS: ReadonlySet<string> = new Set(['pending', 'approved', 'recorded', 'reported']);

/** Who would decide, by account and by the name a colleague calls them: never why it is them. */
function decidersShown(judged: Pick<LeaveJudged, 'setup' | 'deciders' | 'status' | 'twoSteps'>): LeaveQuote['deciders'] {
  if (judged.status !== 'pending') return [];
  const first = judged.deciders.who.flatMap((id) => {
    const one = judged.setup.people.get(id);
    return one?.userId === null || one?.userId === undefined ? [] : [{ step: 1, userId: one.userId, name: one.name }];
  });
  const second = judged.twoSteps && judged.deciders.asBoth !== true ? [{ step: 2, role: 'hr' as const }] : [];
  return [...first, ...second];
}

/**
 * New days for approved leave, judged as a change of it is: the request's own
 * days released, the new ones approved. Only the person's own request, and only
 * one a change can still be asked of; anybody else's is not there.
 */
export async function quoteChange(deps: LeaveDeps, step: LeaveStep, changing: string): Promise<LeaveQuote> {
  const { target, context } = step;
  let pk: Row;
  try {
    pk = parseRecordId(target.table, changing);
  } catch {
    throw new NotFoundError('Record not found.');
  }
  const stored = await fetchByPk(target.db, target.table, pk);
  if (stored === undefined) throw new NotFoundError('Record not found.');
  const setup = await readSetup(target.db, step.rule, deps.now?.() ?? Date.now());
  const person = setup.people.get(text(stored['employee_id']) ?? '');
  if (person === undefined || person.userId === null || context.actor?.id !== person.userId) throw new NotFoundError('Record not found.');
  const id = String(stored['id']);
  const values: Row = { ...step.values, employee_id: stored['employee_id'], leave_type_id: stored['leave_type_id'] };
  const firstDay = dayOf(values['first_day']);
  const blank: LeaveQuote = { days: '0', skipped: [], balanceBefore: null, balanceAfter: null, shortBy: null, year: firstDay === null ? null : core.yearOf(firstDay), years: [], deciders: [], startsAs: null, refusal: null };
  // What `change/ask` refuses, refused here as data.
  if (stored['status'] !== 'approved' || dayOf(stored['proposal_first_day']) !== null) return { ...blank, refusal: { code: 'LEAVE_MOVED', message: 'This request can no longer be changed. Look again.' } };
  const same = firstDay === dayOf(stored['first_day']) && dayOf(values['last_day']) === dayOf(stored['last_day']) && partOf(values['first_part']) === partOf(stored['first_part']) && partOf(values['last_part']) === partOf(stored['last_part']);
  if (same) return { ...blank, refusal: { code: 'VALIDATION_FAILED', message: 'Those are the dates you already have.', details: { fields: { first_day: { code: 'unchanged' } } } } };
  return quoteRequest(deps, { ...step, values }, { replaces: id, asStatus: 'approved', change: true });
}

/** The leave save: what the write service calls, inside its own steps. */
export function createLeaveSave(deps: LeaveDeps): LeaveRuntime {
  /** What `decide` found, for the `write` of the same step. */
  const judgedFor = new WeakMap<LeaveStep, LeaveJudged>();

  /** After the INSERT: the year opened if it has to be, a row per half day, what they charge, and the event. */
  const writeCreated = async (db: LeaveDb, step: LeaveStep, row: Record<string, unknown>, settle: LeaveSettle): Promise<() => void> => {
    let judged = judgedFor.get(step);
    if (judged === undefined) {
      const answer = await judgeRequest(db, step, deps);
      if ('refusal' in answer) throw refusalError(answer.refusal);
      judged = answer.judged;
    }
    const { kept, setup, person, type, policy, today, count, status } = judged;
    const at = new Date(setup.now).toISOString();
    const ctx: ApplyContext = { target: { ...step.target, db }, rule: step.rule, kept, setup, personId: person.id, userId: person.userId, type, policy, today, at, settle };
    await openYears(ctx, [...new Set(count.days.map((one) => core.yearOf(one.day)))].sort((a, b) => a - b));

    const requestId = String(row['id']);
    const live = kept.table('leaveDays').columns.get('live')?.logicalType === 'boolean' ? true : 1;
    const dayState = status === 'pending' ? 'pending' : status === 'reported' ? 'reported' : 'approved';
    // A sick report first takes the slot from whatever holds it. The row keeps charging until HR hands the day back, and goes before the sick row is written, because Postgres checks the key per statement.
    const reporting = step.context.origin === 'leave' && step.context.leave?.verb === 'sick';
    const displaced = new Set<string>();
    if (reporting) {
      for (const one of count.days) {
        for (const part of one.parts) {
          for (const held of judged.stored.filter((stored) => stored.live && stored.day === one.day && stored.part === part.part)) {
            await kept.update('leaveDays', held.id, { live: null, state: 'displaced' });
            displaced.add(held.typeId);
          }
        }
      }
    }
    const fresh = new Set<string>();
    for (const one of count.days) {
      for (const part of one.parts) {
        const made = await kept.insert('leaveDays', { request_id: requestId, employee_id: person.id, person_user_id: person.userId, leave_type_id: type.id, day: one.day, part: part.part, units: part.units, live, state: dayState, returned_at: null, kind: 'leave' });
        fresh.add(String(made['id']));
      }
    }
    const recording = step.context.origin === 'leave' && step.context.leave?.verb === 'record-past';
    // What nobody may refuse goes on an overdraft lot, for HR to see.
    if (type.isBalance) await applyReplay(ctx, recording ? { mode: 'absorb' } : { mode: 'judge', fresh });
    // The displaced days still charge, and no longer wait: the figures say so.
    for (const typeId of displaced) {
      const held = setup.types.get(typeId);
      if (held?.isBalance === true) await applyReplay({ ...ctx, type: held }, { mode: 'absorb' });
    }
    // What is said of a sickness stays in its own record, which HR alone reads. Events are read by the person and the door.
    const sickNote = recording && type.code === 'sick' ? (step.context.leave?.note ?? undefined) : undefined;
    if (type.code === 'sick') await kept.saveSickRecord(requestId, person.id, sickNote === undefined ? {} : { note: sickNote });
    const reporter = step.context.leave?.by ?? null;
    const byDoor = reporting || recording;
    const asRole = !byDoor || reporter === person.userId ? 'person' : person.managerId !== null && setup.people.get(person.managerId)?.userId === reporter ? 'manager' : 'hr';
    // Who is told, each one notice, in this transaction. A request that needs nobody's decision tells nobody.
    const noticeKind: core.LeaveNoticeKind | null = recording ? 'recorded' : status === 'pending' ? 'asked' : status === 'reported' ? 'sick-reported' : null;
    const told = noticeKind === null ? [] : toldOf(noticeKind, { personId: person.id, status, step: judged.step, discreet: type.discreet, twoSteps: judged.twoSteps, waitFrom: today }, judged.facts, { person, type, row });
    const event = reporting ? 'sick-reported' : recording ? 'recorded' : 'asked';
    // The person learns from a report's event why each one told was (their manager, or HR), never who.
    await kept.insert('events', { request_id: requestId, person_user_id: person.userId, kind: event, by_user_id: byDoor ? reporter : (step.context.actor?.id ?? null), as_role: asRole, from_state: null, to_state: status, data: { units: count.units, ...(recording && type.code !== 'sick' ? { reason: step.context.leave?.note ?? null } : {}), ...(event === 'sick-reported' ? { told: told.map((one) => one.reason) } : {}) }, at });
    const settled = noticeKind === null ? [] : await tellPeople(db, ctx, deps, { kind: noticeKind, requestId, step: judged.step }, told);
    const connectionId = step.target.connectionId;
    return () => {
      for (const one of settled) one();
      for (const key of ['leaveDays', 'charges', 'lots', 'entries', 'balances', 'events', 'notices'] as const) deps.invalidate?.(connectionId, step.rule.tables[key]);
    };
  };

  /**
   * After a move's UPDATE, whose state guard that statement judged: the verb's
   * work on the days, the event and who is told, in the same transaction, so a
   * refusal takes the move back.
   */
  const writeMoved = async (db: LeaveDb, step: LeaveStep, row: Record<string, unknown>, before: Record<string, unknown> | null, settle: LeaveSettle): Promise<() => void> => {
    const act = step.context.leave;
    if (act === undefined) throw new ForbiddenError('Leave is changed through its own actions.', 'LEAVE_DOOR_ONLY', { table: step.target.table.id });
    const handler = LEAVE_VERBS[act.verb];
    if (handler === undefined) throw new RuleNotBuiltError(step.target.table.id, `leave verb ${act.verb}`);
    if (before === null) throw new AppError(409, 'LEAVE_MOVED', 'This request has changed. Look again.');
    const setup = await readSetup(db, step.rule, deps.now?.() ?? Date.now());
    const person = setup.people.get(text(row['employee_id']) ?? '');
    const type = setup.types.get(text(row['leave_type_id']) ?? '');
    if (person === undefined || type === undefined) throw new ValidationFailedError('This request names nobody the company knows.', { fields: { employee_id: { code: 'unknown' } } });
    if (await deps.isSamplePerson(db, step.target.connectionId, step.target.view.table(step.rule.tables.people), person.id)) throw sampleRefusal();
    const kept = keptRows(db, step.target.view, step.rule, step.target.dialect);
    const first = dayOf(row['first_day']);
    const today = todayOf(setup, person.id);
    const policy = first === null ? null : policyOn(setup, person.id, first);
    const at = new Date(setup.now).toISOString();
    const apply: ApplyContext = { target: { ...step.target, db }, rule: step.rule, kept, setup, personId: person.id, userId: person.userId, type, policy, today, at, settle };
    const { facts, accounts } = await deciderFactsFor(kept, setup, step.target, deps, today, policy?.waitDays);
    const by = act.by === null ? undefined : [...setup.people.values()].find((one) => one.userId === act.by);
    const call: VerbCall = { db, step, row, before, act, setup, kept, person, type, policy, today, at, apply, facts, byId: by?.id ?? null, byHr: act.by !== null && accounts.hr.has(act.by), judge: async (values, opts) => {
      const answer = await judgeRequest(db, { ...step, action: 'create', values }, deps, opts);
      return 'refusal' in answer ? { refusal: refusalError(answer.refusal) } : { count: answer.judged.count };
    } };
    // A look that is out of date hears so, if it is theirs to know; then the move has to be one the card offers them now.
    assertSeen(call);
    const requestId = String(row['id']);
    const offer = offerOf({ setup, facts, me: by ?? null, isHr: call.byHr, userId: act.by ?? '' }, before, await kept.deciderMarks([requestId]), await kept.approvers([requestId]));
    const wanted = moveOfVerb(act.verb, act.data);
    if (offer === null || wanted === null || !offer.may.includes(wanted)) throw notOffered(offer !== null);
    const done = await handler(call);
    const stepNow = done.moved !== undefined ? done.moved.step : row['step'] === null || row['step'] === undefined ? null : Number(row['step']);
    const told = done.tell === undefined ? [] : (done.told ?? toldOf(done.tell, { personId: person.id, status: done.moved?.status ?? String(row['status']), step: stepNow, discreet: type.discreet, waitFrom: today, hasProposal: done.tell === 'change-asked', firstSignerId: done.moved?.firstSignerId }, facts, { person, type, row }));
    const data = done.saysTold === true ? { ...(done.data ?? {}), told: told.map((one) => one.reason) } : (done.data ?? null);
    await kept.insert('events', { request_id: requestId, person_user_id: person.userId, kind: done.event, by_user_id: act.by, as_role: done.asRole, from_state: before['status'] ?? null, to_state: done.moved?.status ?? row['status'] ?? null, data, at });
    const settled = done.tell === undefined ? [] : await tellPeople(db, apply, deps, { kind: done.tell, requestId, step: stepNow }, told);
    const connectionId = step.target.connectionId;
    return () => {
      for (const one of settled) one();
      for (const key of ['leaveDays', 'charges', 'lots', 'entries', 'balances', 'events', 'notices'] as const) deps.invalidate?.(connectionId, step.rule.tables[key]);
    };
  };

  /** A kept row of a sample person changes for nobody. */
  const refuseSampleRow = async (target: LeaveStep['target'], rule: LeaveStep['rule'], row: Record<string, unknown>): Promise<void> => {
    const employee = text(row['employee_id']);
    if (employee !== null && (await deps.isSamplePerson(target.db, target.connectionId, target.view.table(rule.tables.people), employee))) throw sampleRefusal();
  };

  return {
    async names(step, stored) {
      const merged = { ...(stored ?? {}), ...step.values };
      const connectionId = step.target.connectionId;
      const out: NamedLock[] = [personLock(connectionId, merged['employee_id'])];
      const setup = await readSetup(step.target.db, step.rule, deps.now?.() ?? Date.now());
      const person = setup.people.get(text(merged['employee_id']) ?? '');
      const type = setup.types.get(text(merged['leave_type_id']) ?? '');
      // The days it holds now, and the days a change of dates would move it to.
      for (const [from, to] of [[dayOf(merged['first_day']), dayOf(merged['last_day'])], [dayOf(merged['proposal_first_day']), dayOf(merged['proposal_last_day'])]] as const) {
        if (person === undefined || type?.limited !== true || from === null || to === null || from > to) continue;
        for (const limit of windowsTouching(setup.limits, person.departmentId, core.daysFrom(from, to))) out.push(limitLock(connectionId, limit.id));
      }
      return out;
    },
    async decide(db, step) {
      const answer = await judgeRequest(db, step, deps);
      if ('refusal' in answer) throw refusalError(answer.refusal);
      const { judged } = answer;
      judgedFor.set(step, judged);
      return { status: judged.status, step: judged.step, units: judged.count.units, units_frozen: judged.status === 'pending' ? null : judged.count.units, asked_at: bindWriteValue(step.target.table.columns.get('asked_at')!, new Date(judged.setup.now).toISOString(), step.target.dialect), updated_at: bindWriteValue(step.target.table.columns.get('updated_at')!, new Date(judged.setup.now).toISOString(), step.target.dialect) };
    },
    write(db, step, row, before, settle) {
      return step.action === 'create' ? writeCreated(db, step, row, settle) : writeMoved(db, step, row, before, settle);
    },
    async sickFor(target, rule, userId, employeeId) {
      const setup = await readSetup(target.db, rule, deps.now?.() ?? Date.now());
      const person = employeeId === undefined ? [...setup.people.values()].find((one) => one.userId === userId) : setup.people.get(employeeId);
      if (person === undefined) throw new NotFoundError('Record not found.');
      const type = [...setup.types.values()].find((one) => one.code === 'sick');
      if (type === undefined) throw new ValidationFailedError('This app has no sick leave type.', { fields: { leave_type_id: { code: 'unknown' } } });
      return { employeeId: person.id, typeId: type.id, today: todayOf(setup, person.id) };
    },
    async noticeRead(target, rule, id, userId) {
      const kept = keptRows(target.db, target.view, rule, target.dialect);
      const row = await kept.byId('notices', id);
      if (row === null) throw new NotFoundError('Record not found.');
      await refuseSampleRow(target, rule, row);
      if (String(row['person_user_id']) !== userId) throw new NotFoundError('Record not found.');
      const was = instantOf(row['read_at']);
      if (was !== null) return { id, read_at: new Date(was).toISOString() };
      const at = new Date(deps.now?.() ?? Date.now()).toISOString();
      await kept.update('notices', id, { read_at: at });
      deps.invalidate?.(target.connectionId, rule.tables.notices);
      return { id, read_at: at };
    },
    async expirySeen(target, rule, id, userId) {
      const kept = keptRows(target.db, target.view, rule, target.dialect);
      const row = await kept.byId('expiry', id);
      if (row === null) throw new NotFoundError('Record not found.');
      await refuseSampleRow(target, rule, row);
      if (String(row['person_user_id']) !== userId) throw new NotFoundError('Record not found.');
      // A notice nobody sent proves nothing, whoever says they saw it.
      if (instantOf(row['sent_at']) === null) throw new AppError(409, 'LEAVE_NOT_SENT', 'This notice has not been sent yet.');
      const was = instantOf(row['seen_at']);
      if (was !== null) return { id, seen_at: new Date(was).toISOString() };
      const at = new Date(deps.now?.() ?? Date.now()).toISOString();
      await kept.update('expiry', id, { seen_at: at });
      deps.invalidate?.(target.connectionId, rule.tables.expiry);
      return { id, seen_at: at };
    },
    async expirySend(target, rule, id, userId) {
      const kept = keptRows(target.db, target.view, rule, target.dialect);
      const found = await kept.byId('expiry', id);
      if (found === null) throw new NotFoundError('Record not found.');
      await refuseSampleRow(target, rule, found);
      const accounts = await deps.accounts(target.connectionId, target.table.id);
      if (!accounts.hr.has(userId)) {
        if (String(found['person_user_id']) === userId) throw new AppError(403, 'LEAVE_NOT_DECIDER', 'HR sends these notices.');
        throw new NotFoundError('Record not found.');
      }
      const words = text(found['text']);
      const appKey = (await deps.appKeyOf?.(target.connectionId, target.table.id)) ?? null;
      const unsent = () => new AppError(409, 'LEAVE_NOT_QUEUED', 'This notice could not be queued. Check the mail settings and that the person has an address.');
      if (words === null || appKey === null || deps.queueIn === undefined) throw unsent();
      const queueIn = deps.queueIn;
      const employee = String(found['employee_id']);
      const at = new Date(deps.now?.() ?? Date.now()).toISOString();
      const { settle, sentAt } = await withNamedLocks(target, [personLock(target.connectionId, employee)], async (db: LeaveDb) => {
        const held = keptRows(db, target.view, rule, target.dialect);
        const row = await held.byId('expiry', id);
        if (row === null) throw new NotFoundError('Record not found.');
        const queued = await queueIn(db, { connectionId: target.connectionId, appKey, kind: 'leave-expiry', table: held.table('expiry'), row, repeatBy: 'id', again: true, person: /^\d+$/.test(employee) ? Number(employee) : employee, override: { body: words } });
        if (queued === null) throw unsent();
        // The first send stays the date on record: sending again never makes a notice look later than it was.
        const first = instantOf(row['sent_at']);
        await held.update('expiry', id, { outbox_id: queued.id, ...(first === null ? { sent_at: at } : {}) });
        return { settle: queued.settle, sentAt: first === null ? at : new Date(first).toISOString() };
      });
      settle();
      deps.invalidate?.(target.connectionId, rule.tables.expiry);
      return { id, sent_at: sentAt };
    },
    clock: () => deps.now?.() ?? Date.now(),
    async isSample(target, rule, employeeId) {
      return deps.isSamplePerson(target.db, target.connectionId, target.view.table(rule.tables.people), employeeId);
    },
    async quote(target, context, rule, values, opts) {
      if (opts?.changing === undefined) return quoteRequest(deps, { target, context, action: 'create', values, rule });
      return quoteChange(deps, { target, context, action: 'create', values, rule }, opts.changing);
    },
    async standing(target, rule, userId) {
      const db = target.db;
      const setup = await readSetup(db, rule, deps.now?.() ?? Date.now());
      const person = [...setup.people.values()].find((one) => one.userId === userId);
      if (person === undefined) return null;
      // A sample person's figures are as the sample was written, for ever.
      const sampleAsOf = rule.sampleAsOf !== undefined && (await deps.isSamplePerson(db, target.connectionId, target.view.table(rule.tables.people), person.id)) ? rule.sampleAsOf : null;
      const today = todayOf(setup, person.id);
      const kept = keptRows(db, target.view, rule, target.dialect);
      const stored = await kept.days(person.id);
      const types: LeaveStandingReply['types'] = [];
      for (const type of setup.types.values()) {
        if (!type.isBalance) continue;
        const lots = await kept.lots(person.id, type.id);
        const entries = await kept.entries(lots.map((lot) => lot.id));
        const state = core.leaveState({ lots: replayLots(lots, entries), days: replayDays(stored.filter((row) => row.typeId === type.id)), today, sampleAsOf, openYear: virtualYear(setup, person.id, type) });
        types.push({
          typeId: type.id,
          code: type.code,
          years: state.years,
          lots: state.lots.map((lot) => ({ tier: lot.tier ?? null, from: lot.from, until: lot.date, state: lot.state, amount: lot.amount, used: lot.used, left: lot.left, virtual: lot.virtual === true })),
        });
      }
      return { asOf: sampleAsOf ?? today, types };
    },
  };
}


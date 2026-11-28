// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LEAVE DOOR'S FIXED ANSWERS. A manager, a cover and the next person up
 * hold no row of anybody's leave: they read what this file works out for them,
 * in shapes that are fixed by who is asking. A field somebody may not have is
 * absent, never empty with a reason.
 */
import { leaveCore as core } from '@adminium/manifest';

import { withNamedLocks } from '../crud/capacity/locks.js';
import type { WriteTarget } from '../crud/write-context.js';
import { dayOf } from '../crud/states.js';
import { AppError, NotFoundError, ValidationFailedError } from '../errors.js';
import { cardFor, offerOf } from './card.js';
import { awayFactsFor, deciderRequestOf, loadDoor, type DoorFacts } from './door-facts.js';
import type { DoorRole, LeaveDoor } from './door-types.js';
import { feedFor } from './feed-lines.js';
import { isWorking, todayOf, type LeavePerson } from './facts.js';
import { personLock } from './locks.js';
import { tellPeopleCounted } from './notices.js';
import { contestedPreview } from './contested.js';
import { queueFor } from './queue.js';
import { keptRows, noMarks } from './rows.js';
import { teamFor } from './team.js';
import { awayNextWeek, managesAnybody, nextWeekOf, waitingFor } from './weekly-note.js';
import { weeklyWordsFor } from './weekly-words.js';
import { sampleRefusal } from './verbs/shared.js';
import type { LeaveDb, LeaveDeps } from './types.js';

/** Whose account a user id is, or a refusal naming the field. */
function personByUser(door: DoorFacts, userId: string, field: string): LeavePerson {
  const found = [...door.setup.people.values()].find((one) => one.userId === userId);
  if (found === undefined) throw new ValidationFailedError('That is nobody in this company.', { fields: { [field]: { code: 'unknown' } } });
  return found;
}

/** A row of the company named as a cover, with the account they sign in with; an unlinked person is refused. */
function personByRow(door: DoorFacts, employeeId: string): LeavePerson {
  const found = door.setup.people.get(employeeId);
  if (found === undefined) throw new ValidationFailedError('That is nobody in this company.', { fields: { cover: { code: 'unknown' } } });
  if (found.userId === null) throw new ValidationFailedError(`${found.name} has no account here yet, so they cannot cover. Invite them first.`, { fields: { cover: { code: 'not-linked' } } });
  return found;
}

/** Who may name a cover for somebody: that person, or HR. */
function mayCoverFor(door: DoorFacts, forUserId: string): boolean {
  return door.isHr || door.userId === forUserId;
}

export function createLeaveDoor(deps: LeaveDeps): LeaveDoor {
  const refuseSample = async (door: DoorFacts, ...people: readonly LeavePerson[]): Promise<void> => {
    for (const one of people) {
      if (await deps.isSamplePerson(door.db, door.target.connectionId, door.target.view.table(door.rule.tables.people), one.id)) throw sampleRefusal();
    }
  };
  /** Notices written on a held transaction, with what to run once it commits. */
  const teller = (db: LeaveDb, target: WriteTarget, door: DoorFacts) => {
    const ctx = { target: { ...target, db }, kept: door.kept, setup: door.setup, at: new Date(door.setup.now).toISOString() };
    const out = { settled: [] as (() => void)[], written: 0 };
    const tell = async (event: Parameters<typeof tellPeopleCounted>[3], told: readonly core.Told[]): Promise<void> => {
      if (told.length === 0) return;
      const done = await tellPeopleCounted(db, ctx, deps, event, told);
      out.settled.push(...done.after);
      out.written += done.written;
    };
    return { out, tell };
  };
  /**
   * Whoever decides one person's waiting requests now, told once each. Once the
   * manager's wait has run out, whoever may decide it too beside them is told
   * it `waited`, unless they were already told of it as one who decides.
   */
  const tellDeciders = async (door: DoorFacts, employee: string, tell: ReturnType<typeof teller>['tell']): Promise<void> => {
    const rows = await door.kept.openRequestsOf(door.target.table, employee);
    const signers = await door.kept.deciderMarks(rows.map((row) => String(row['id'])));
    for (const row of rows) {
      const held = deciderRequestOf(door, row, signers);
      if (held === null) continue;
      const kind: core.LeaveNoticeKind = held.request.hasProposal === true ? 'change-asked' : held.request.step === 2 ? 'step' : 'asked';
      const told = core.whoIsTold(kind, held.request, held.facts);
      const event = { kind, requestId: String(row['id']), step: held.request.step ?? null };
      if (core.decidersOf(held.request, held.facts).why !== 'waited') {
        await tell(event, told);
        continue;
      }
      const already = new Set((await door.kept.noticesOf(String(row['id']), kind)).map((one) => one.personId));
      await tell(event, told.filter((one) => one.reason === 'manager'));
      await tell({ ...event, kind: 'waited' }, told.filter((one) => one.reason !== 'manager' && !already.has(one.personId)));
    }
  };
  /** Whoever covers for this person today, told once for each cover. */
  const tellCovering = async (door: DoorFacts, covered: LeavePerson, tell: ReturnType<typeof teller>['tell']): Promise<void> => {
    if (covered.userId === null) return;
    const today = todayOf(door.setup, covered.id);
    const people = [...door.setup.people.values()];
    for (const row of await door.kept.coversBetween(today, today)) {
      if (row.forUserId !== covered.userId) continue;
      const cover = people.find((one) => one.userId === row.coverUserId);
      if (cover === undefined || door.facts.people.get(cover.id)?.active !== true) continue;
      await tell({ kind: 'covering', requestId: null, step: null, key: `cover-${row.id}` }, [{ personId: cover.id, reason: 'cover' }]);
    }
  };
  /** A sick report whose last day has gone by asks its person, on a day they work, whether they are still off: once for each last day. */
  const tellStillOff = async (door: DoorFacts, person: LeavePerson, tell: ReturnType<typeof teller>['tell']): Promise<void> => {
    const today = todayOf(door.setup, person.id);
    if (!isWorking(door.setup, person.id, today)) return;
    for (const row of await door.kept.requestsIn(door.target.table, person.id, ['reported'])) {
      const last = dayOf(row['last_day']);
      if (last === null || last >= today) continue;
      const id = String(row['id']);
      await tell({ kind: 'still-off', requestId: id, step: null, key: `${id}@${last}` }, [{ personId: person.id, reason: 'yours' }]);
    }
  };
  const retell: LeaveDoor['retell'] = async (target, rule, employeeIds) => {
    const settled: (() => void)[] = [];
    for (const employee of employeeIds) {
      // Each person under their own lock, so a decision in flight is told of by one or the other, not both.
      await withNamedLocks(target, [personLock(target.connectionId, employee)], async (db: LeaveDb) => {
        const door = await loadDoor(db, target, rule, '', deps);
        const { out, tell } = teller(db, target, door);
        await tellDeciders(door, employee, tell);
        settled.push(...out.settled);
      });
    }
    for (const one of settled) one();
    deps.invalidate?.(target.connectionId, rule.tables.notices);
  };
  return {
    async coverSet(target, rule, userId, input) {
      const look = await loadDoor(target.db, target, rule, userId, deps);
      if (!mayCoverFor(look, input.for_user_id)) throw new AppError(403, 'LEAVE_NOT_DECIDER', 'Only the person or HR can name their cover.');
      const covered = personByUser(look, input.for_user_id, 'for_user_id');
      // Named by their row, a refusal is about that field.
      const field = input.cover === undefined ? 'cover_user_id' : 'cover';
      const cover = input.cover === undefined ? personByUser(look, input.cover_user_id ?? '', field) : personByRow(look, input.cover.employee);
      await refuseSample(look, covered, cover);
      if (input.to_day < input.from_day) throw new ValidationFailedError('The last day is before the first.', { fields: { to_day: { code: 'before-first' } } });
      const coverUserId = cover.userId!;
      const kept = { for_user_id: input.for_user_id, cover_user_id: coverUserId, from_day: input.from_day, to_day: input.to_day };
      // The two people's locks, in the one order: a second cover for the same days waits, then finds this one.
      return withNamedLocks(target, [personLock(target.connectionId, covered.id), personLock(target.connectionId, cover.id)], async (db: LeaveDb) => {
        const door = await loadDoor(db, target, rule, userId, deps);
        const held = door.facts.people.get(cover.id);
        const refuse = (code: string, message: string) => new ValidationFailedError(message, { fields: { [field]: { code } } });
        if (cover.id === covered.id) throw refuse('self', 'Somebody else has to cover for you.');
        if (held?.active !== true) throw refuse('no-account', 'That person cannot sign in.');
        if (cover.managerId === covered.id) throw refuse('own-report', 'Somebody who reports to this person cannot cover for them.');
        const leads = [...door.setup.people.values()].some((one) => one.managerId === cover.id);
        if (!held.isHr && !leads) throw refuse('cannot-decide', 'A cover is somebody with people of their own, or in HR.');
        const clash = (await door.kept.coversBetween(input.from_day, input.to_day)).find((row) => row.forUserId === input.for_user_id);
        if (clash !== undefined) throw new AppError(409, 'LEAVE_OVERLAP', 'This person already has a cover on some of those days.', { from_day: clash.from, to_day: clash.to });
        const made = await door.kept.insert('covers', kept);
        deps.invalidate?.(target.connectionId, rule.tables.covers);
        return { id: String(made['id']), ...kept, cover_employee_id: cover.id, cover_name: cover.name };
      });
    },
    async coversList(target, rule, userId) {
      const door = await loadDoor(target.db, target, rule, userId, deps);
      if (!door.isHr && door.me === null) return [];
      // HR with no row of their own reads from the earliest today anywhere the company is.
      const today = door.me !== null ? todayOf(door.setup, door.me.id) : ([...door.setup.people.keys()].map((id) => todayOf(door.setup, id)).sort()[0] ?? core.dayInZone(door.setup.now, 'UTC'));
      const people = [...door.setup.people.values()];
      const byUser = (id: string): LeavePerson | undefined => people.find((one) => one.userId === id);
      return (await door.kept.coversBetween(today, '9999-12-31')).flatMap((row) => {
        if (!door.isHr && row.forUserId !== userId && row.coverUserId !== userId) return [];
        const [covered, cover] = [byUser(row.forUserId), byUser(row.coverUserId)];
        if (covered === undefined || cover === undefined) return [];
        return [{ id: row.id, for_employee_id: covered.id, for_name: covered.name, cover_employee_id: cover.id, cover_name: cover.name, from_day: row.from, to_day: row.to, ...(door.isHr ? { for_user_id: row.forUserId, cover_user_id: row.coverUserId } : {}) }];
      }).sort((a, b) => (a.from_day === b.from_day ? (a.id < b.id ? -1 : 1) : a.from_day < b.from_day ? -1 : 1));
    },
    async coverDelete(target, rule, userId, id) {
      const look = await loadDoor(target.db, target, rule, userId, deps);
      const row = await look.kept.byId('covers', id);
      if (row === null) throw new NotFoundError('Record not found.');
      const forUser = String(row['for_user_id']);
      const coverUser = String(row['cover_user_id']);
      // A cover who may not end it is told it is there only if it names them.
      if (!mayCoverFor(look, forUser)) {
        if (coverUser === userId) throw new AppError(403, 'LEAVE_NOT_DECIDER', 'Only the person or HR can end their cover.');
        throw new NotFoundError('Record not found.');
      }
      const covered = personByUser(look, forUser, 'for_user_id');
      await refuseSample(look, covered);
      await withNamedLocks(target, [personLock(target.connectionId, covered.id)], async (db: LeaveDb) => {
        await keptRows(db, target.view, rule, target.dialect).remove('covers', [id]);
      });
      deps.invalidate?.(target.connectionId, rule.tables.covers);
      return { for_user_id: forUser };
    },
    retell,
    async retellReports(target, rule, forUserId) {
      const look = await loadDoor(target.db, target, rule, forUserId, deps);
      if (look.me === null) return;
      const covered = look.me;
      await retell(target, rule, [...look.setup.people.values()].filter((one) => one.managerId === covered.id).map((one) => one.id));
      const settled = await withNamedLocks(target, [personLock(target.connectionId, covered.id)], async (db: LeaveDb) => {
        const door = await loadDoor(db, target, rule, forUserId, deps);
        const { out, tell } = teller(db, target, door);
        await tellCovering(door, covered, tell);
        return out.settled;
      });
      for (const one of settled) one();
      deps.invalidate?.(target.connectionId, rule.tables.notices);
    },
    async daily(target, rule, employeeId) {
      const done = await withNamedLocks(target, [personLock(target.connectionId, employeeId)], async (db: LeaveDb) => {
        const door = await loadDoor(db, target, rule, '', deps);
        const { out, tell } = teller(db, target, door);
        const person = door.setup.people.get(employeeId);
        // Somebody who has left is told nothing more by the door.
        if (person === undefined || (person.leftOn !== null && person.leftOn < todayOf(door.setup, person.id))) return out;
        await tellDeciders(door, person.id, tell);
        await tellCovering(door, person, tell);
        await tellStillOff(door, person, tell);
        return out;
      });
      for (const one of done.settled) one();
      if (done.written > 0) deps.invalidate?.(target.connectionId, rule.tables.notices);
      return done.written;
    },
    async weekly(target, rule, managerId) {
      const done = await withNamedLocks(target, [personLock(target.connectionId, managerId)], async (db: LeaveDb) => {
        const door = await loadDoor(db, target, rule, '', deps);
        const { out, tell } = teller(db, target, door);
        const manager = door.setup.people.get(managerId);
        const today = manager === undefined ? null : todayOf(door.setup, manager.id);
        // Somebody who has left, or leads nobody, is told nothing.
        if (manager === undefined || today === null || (manager.leftOn !== null && manager.leftOn < today) || !managesAnybody(door, manager)) return out;
        const week = nextWeekOf(today);
        const lines = await awayNextWeek(door, manager, week);
        const waiting = await waitingFor(door, manager);
        // Told unless both halves are empty: nothing waits and nobody is away.
        if (lines.length === 0 && waiting.lines.length === 0) return out;
        const address = waiting.lines.length === 0 ? null : ((await deps.queueAddressOf?.(target.connectionId, target.table.id)) ?? null);
        const words = await (deps.weeklyWordsFor ?? (() => weeklyWordsFor('en_US')))(manager.userId);
        await tell({ kind: 'weekly', requestId: null, step: null, key: `week-${week.from}`, body: words.note({ ...week, lines, queue: { ...waiting, address } }) }, [{ personId: manager.id, reason: 'manager' }]);
        return out;
      });
      for (const one of done.settled) one();
      if (done.written > 0) deps.invalidate?.(target.connectionId, rule.tables.notices);
      return done.written;
    },
    async queue(target, rule, userId, page) {
      return queueFor(await loadDoor(target.db, target, rule, userId, deps), page);
    },
    async team(target, rule, userId, query) {
      return teamFor(await loadDoor(target.db, target, rule, userId, deps), query);
    },
    async feed(target, rule, userId) {
      return feedFor(await loadDoor(target.db, target, rule, userId, deps));
    },
    async away(target, rule, userId, { from, to }) {
      const door = await loadDoor(target.db, target, rule, userId, deps);
      if (door.me === null) throw new NotFoundError('You have no leave here.');
      const answer = core.awayFor(door.me.id, from, to, await awayFactsFor(door, from, to));
      if (answer.refused === true) throw new ValidationFailedError('That window is further out or longer than this shows.', { fields: { to: { code: 'window' } } });
      // The sample's people show like anyone, marked as sample.
      const isSample = await door.samples();
      return { ...answer, rows: answer.rows.map((one) => (isSample(one.person) ? { ...one, sample: true as const } : one)) };
    },
    async contested(target, rule, userId, query) {
      return contestedPreview(await loadDoor(target.db, target, rule, userId, deps), query);
    },
    async mayKnow(target, rule, userId, row) {
      const door = await loadDoor(target.db, target, rule, userId, deps);
      const held = deciderRequestOf(door, row, await door.kept.deciderMarks([String(row['id'])]));
      if (held === null) return false;
      if (door.isHr) return true;
      if (door.me === null) return false;
      if (door.me.id === held.person.id || door.me.id === held.person.managerId) return true;
      // Whoever signed the approval keeps it, to take it back, until it starts.
      if (offerOf(door, row, noMarks(), await door.kept.approvers([String(row['id'])])) !== null) return true;
      // Whoever would decide it had it still been waiting: the second of two deciders hears that it moved.
      return core.decidersOf({ ...held.request, status: 'pending', step: held.request.step ?? 1 }, held.facts).who.includes(door.me.id);
    },
    async offer(target, rule, userId, row) {
      const door = await loadDoor(target.db, target, rule, userId, deps);
      const id = String(row['id']);
      return offerOf(door, row, await door.kept.deciderMarks([id]), await door.kept.approvers([id]));
    },
    async card(target, rule, userId, row) {
      return cardFor(await loadDoor(target.db, target, rule, userId, deps), row);
    },
    async deciders(target, rule, userId, row) {
      const door = await loadDoor(target.db, target, rule, userId, deps);
      const signers = await door.kept.deciderMarks([String(row['id'])]);
      const held = deciderRequestOf(door, row, signers);
      if (held === null) return null;
      const answer = core.decidersOf(held.request, held.facts);
      const who = answer.who.flatMap((id) => {
        const one = door.setup.people.get(id);
        if (one?.userId === null || one?.userId === undefined) return [];
        const as: DoorRole = id === held.person.managerId ? 'manager' : answer.why === 'cover' ? 'cover' : door.accounts.hr.has(one.userId) ? 'hr' : 'next-up';
        return [{ userId: one.userId, as }];
      });
      return { step: answer.step, who, recordable: answer.recordable === true };
    },
  };
}

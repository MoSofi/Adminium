// SPDX-License-Identifier: AGPL-3.0-only
/**
 * EVERYONE TOLD IS ONE KEPT ROW, written with the change. A key built from the
 * event and the person makes a repeat write nothing; the row is read first,
 * because a failed statement aborts a Postgres transaction. The mail is queued
 * in the same transaction, so a rollback leaves no notice and no mail. Neither
 * ever holds a leave type.
 */
import { leaveCore as core } from '@adminium/manifest';

import type { Row } from '../crud/mask.js';
import type { ApplyContext } from './apply.js';
import { showsType } from './card.js';
import type { LeavePerson, LeaveTypeFacts } from './facts.js';
import type { LeaveDb, LeaveDeps } from './types.js';

/** The outbox kind a notice is sent as: the app's manifest declares it, or the notice is kept with no mail. */
export const noticeOutboxKind = (kind: string): string => `leave-${kind}`;

/**
 * Who is told of an event, as `whoIsTold` says, except that a sickness never
 * reaches a manager its type is hidden from (its days began before they were
 * this person's manager): it is told as if they were not here, to HR.
 */
export function toldOf(kind: core.LeaveNoticeKind, request: core.DeciderRequest, facts: core.DeciderFacts, whose: { person: LeavePerson; type: LeaveTypeFacts; row: Row }): core.Told[] {
  const managerId = whose.person.managerId;
  const sickness = kind === 'sick-reported' || kind === 'sick-ended';
  if (!sickness || managerId === null || facts.people.get(managerId)?.isHr === true || showsType('manager', whose.type, whose.person, whose.row)) return core.whoIsTold(kind, request, facts);
  return core.whoIsTold(kind, request, { ...facts, isAway: (id, day) => id === managerId || facts.isAway(id, day) });
}

/** `body`: the words its mail is sent in, in place of the template's own (the weekly note's names and days). */
type NoticeEvent = { kind: core.LeaveNoticeKind; requestId: string | null; step: number | null; key?: string | undefined; body?: string | undefined };
type NoticeCtx = Pick<ApplyContext, 'target' | 'kept' | 'setup' | 'at'>;

/** Write a notice for each person told. Answers what to run once the transaction commits. */
export async function tellPeople(db: LeaveDb, ctx: NoticeCtx, deps: LeaveDeps, event: NoticeEvent, told: readonly core.Told[]): Promise<(() => void)[]> {
  return (await tellPeopleCounted(db, ctx, deps, event, told)).after;
}

/** The same, saying how many notices it wrote: one already there is not written again. */
export async function tellPeopleCounted(db: LeaveDb, ctx: NoticeCtx, deps: LeaveDeps, event: NoticeEvent, told: readonly core.Told[]): Promise<{ after: (() => void)[]; written: number }> {
  const after: (() => void)[] = [];
  let written = 0;
  const connectionId = ctx.target.connectionId;
  const notices = ctx.kept.table('notices');
  const appKey = deps.queueIn === undefined ? null : ((await deps.appKeyOf?.(connectionId, ctx.target.table.id)) ?? null);
  for (const one of told) {
    // A notice about no one request (a run's line) names what it is about in its key instead.
    const postKey = core.noticePostKey({ kind: event.kind, requestId: event.key ?? event.requestId, step: event.step, personId: one.personId, reason: one.reason });
    if ((await ctx.kept.byPostKey('notices', postKey)) !== null) continue;
    const row = await ctx.kept.insert('notices', {
      employee_id: one.personId,
      person_user_id: ctx.setup.people.get(one.personId)?.userId ?? null,
      kind: event.kind,
      request_id: event.requestId,
      step: event.step,
      reason: one.reason,
      post_key: postKey,
      at: ctx.at,
    });
    written += 1;
    if (appKey === null || deps.queueIn === undefined) continue;
    const queued = await deps.queueIn(db, { connectionId, appKey, kind: noticeOutboxKind(event.kind), table: notices, row, repeatBy: 'id', person: /^\d+$/.test(one.personId) ? Number(one.personId) : one.personId, ...(event.body === undefined ? {} : { override: { body: event.body } }) });
    if (queued === null) continue;
    await ctx.kept.update('notices', String(row['id']), { outbox_id: queued.id });
    after.push(queued.settle);
  }
  return { after, written };
}

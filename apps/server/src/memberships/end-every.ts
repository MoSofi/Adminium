// SPDX-License-Identifier: MIT
/**
 * "END EVERY MEMBERSHIP AT THE END OF ITS PERIOD": before the app is
 * removed, memberships are switched off or the provider add-on goes, every
 * live membership of a member table is cancelled at its period's end, each
 * member told by the app's own mail (the status the mirror writes). Nobody
 * loses a paid day. It runs as a job, a page at a time, because each provider
 * member is a call to the service; one the service could not take is tried
 * again on the job's next attempt.
 *
 * Whoever a run begins on is on its list before anybody is cancelled, so one
 * that stops halfway leaves nobody behind: the next run finishes those, and an
 * undo finds every one.
 *
 * It can be taken back until the day the admin chose, at least three days
 * ahead: each membership it cancelled, whose paid time has not run out, is
 * undone.
 */
import { membershipsRepo, paymentSettingsRepo, type MemberTableName } from '@adminium/meta';
import { z } from 'zod';

import type { JobRegistry } from '../jobs/registry.js';
import { again } from '../privacy/again.js';
import { canTakeBack, cancelAtEnd, CANCELLABLE_STATUSES, finishCancel, undoCancel, type ActionDeps } from './actions.js';
import { mirrorMember } from './mirror.js';
import { entryOf } from './settle.js';

export const MEMBERSHIPS_END_EVERY_JOB = 'memberships.end-every';
const PAGE = 200;

const keptSchema = z
  .object({ at: z.number().int(), by: z.string().max(64).nullable(), ended: z.array(z.string().max(64)).max(100_000), undone: z.boolean(), undoUntil: z.number().int().nullable().default(null), undoneAt: z.number().int().nullable().default(null), atOnce: z.array(z.string().max(64)).max(100_000).default([]) })
  .strict();

/** The least time ending every membership can still be taken back: the members are told, and may answer. */
export const END_EVERY_UNDO_MS = 3 * 86_400_000;
const keptName = (name: MemberTableName) => `membership-end-every:${name.connectionId}:${name.appKey}:${name.membersTable}`;

const payloadSchema = z
  .object({ connectionId: z.string().min(1).max(64), appKey: z.string().min(1).max(128), membersTable: z.string().min(1).max(128), undo: z.boolean(), by: z.string().max(64).nullable(), undoUntil: z.number().int().nullable().default(null), at: z.number().int().nullable().default(null) })
  .strict();

/** The job for one ask, with the moment it was asked: a try again after a later ask the other way does nothing. */
export function endEveryJob(name: MemberTableName, undo: boolean, by: string | null, at: number, undoUntil: number | null = null): { kind: string; payload: Record<string, unknown>; dedupeKey: string; maxAttempts: number } {
  return { kind: MEMBERSHIPS_END_EVERY_JOB, payload: { connectionId: name.connectionId, appKey: name.appKey, membersTable: name.membersTable, undo, by, undoUntil, at }, dedupeKey: `memberships-end-every:${keptName(name)}:${undo ? 'undo' : 'end'}:${String(Math.floor(at / 60_000))}`, maxAttempts: 8 };
}

/** What ending every membership did so far; null when it never ran. */
export async function endEveryState(deps: Pick<ActionDeps, 'meta'>, name: MemberTableName): Promise<z.infer<typeof keptSchema> | null> {
  return paymentSettingsRepo(deps.meta).get(keptName(name), keptSchema);
}

/**
 * One run of an ask. `askedAt` is when staff asked: a run of an end asked
 * before the last undo, or of an undo asked before the last end, is a try
 * again that came too late, and touches nobody.
 */
export async function runEndEvery(deps: ActionDeps, name: MemberTableName, undo: boolean, by: string | null, undoUntil: number | null = null, askedAt: number | null = null): Promise<{ done: number; away: number }> {
  const at = (deps.now ?? Date.now)();
  const repo = membershipsRepo(deps.meta);
  const settings = await repo.settingsFor(name);
  const entry = await entryOf(settings);
  if (settings === null || entry === null) return { done: 0, away: 0 };
  const docs = paymentSettingsRepo(deps.meta);
  const found = await docs.get(keptName(name), keptSchema);
  const asked = askedAt ?? at;
  if (found !== null && (undo ? asked < found.at : found.undoneAt !== null && asked < found.undoneAt)) return { done: 0, away: 0 };
  const kept = found ?? { at: asked, by, ended: [], undone: false, undoUntil, undoneAt: null, atOnce: [] };
  let done = 0;
  let away = 0;
  /** What stopped one membership: the others are not kept waiting for it, and the job tries again. */
  const failed: unknown[] = [];
  const each = async (run: () => Promise<void>): Promise<void> => {
    try {
      await run();
    } catch (error) {
      failed.push(error);
    }
  };
  if (undo) {
    for (const id of kept.ended) {
      await each(async () => {
        const one = await repo.get(id);
        if (one === null || one.status === 'ended' || (one.paidThrough !== null && one.paidThrough <= at)) return;
        // Taken back already: a run that stopped halfway may have left the app's own row behind.
        if (!one.cancelAtPeriodEnd && one.status !== 'cancelling') return void (await again(() => mirrorMember(deps, entry, one)));
        const answer = await undoCancel(deps, entry, one);
        if (answer.ok) done += 1;
        else if (answer.code === 'SERVICE_AWAY') away += 1;
      });
    }
    await docs.set(keptName(name), keptSchema, { ...kept, undone: true, undoneAt: kept.undone ? (kept.undoneAt ?? asked) : asked }, at);
  } else {
    const ended = new Set(kept.ended);
    // A paused membership paid by card, and any paid through a wallet, ends at once at its service (`cancelAtEnd`): no undo brings it back, so it is kept apart.
    const atOnce = new Set(kept.atOnce);
    const save = () => docs.set(keptName(name), keptSchema, { at: kept.undone ? asked : kept.at, by, ended: [...ended], undone: false, undoUntil: kept.undone ? undoUntil : (kept.undoUntil ?? undoUntil), undoneAt: kept.undoneAt, atOnce: [...atOnce] }, at);
    /** Ended at its service already, its paid days still running: nothing takes that back. */
    const apart = async (id: string): Promise<void> => {
      const after = await repo.get(id);
      if (after !== null && !canTakeBack(after)) atOnce.add(id);
    };
    // Begun by a run that stopped halfway: what its cancels left is finished first.
    for (const id of kept.ended) {
      await each(async () => {
        await finishCancel(deps, entry, { id });
        const one = await repo.get(id);
        if (one !== null && !CANCELLABLE_STATUSES.includes(one.status)) await apart(id);
      });
    }
    let before: string | null = null;
    for (;;) {
      const page = await repo.ofTable(name, { statuses: CANCELLABLE_STATUSES, before, limit: PAGE });
      if (page.length === 0) break;
      before = page[page.length - 1]!.id;
      const open = page.filter((one) => !one.cancelAtPeriodEnd);
      // On the list before the first of them is cancelled: a server stopped in between leaves nobody that the next run or an undo cannot find.
      const listed = open.filter((one) => !ended.has(one.id));
      for (const one of open) ended.add(one.id);
      if (listed.length > 0) await save();
      for (const one of open) {
        await each(async () => {
          const answer = await cancelAtEnd(deps, entry, one, null);
          if (answer.ok) {
            await apart(one.id);
            done += 1;
            return;
          }
          if (answer.code === 'SERVICE_AWAY') away += 1;
          // Not cancelled by this: an undo leaves it alone.
          if (listed.includes(one)) ended.delete(one.id);
        });
      }
      await save();
      if (page.length < PAGE) break;
    }
    await save();
  }
  // A service that could not be reached: the job tries again, and finds the rest done.
  if (failed.length > 0) throw failed[0];
  if (away > 0) throw new Error(`${String(away)} memberships could not be reached at their service`);
  return { done, away };
}

export function registerEndEveryJob(registry: JobRegistry, deps: ActionDeps): void {
  registry.registerJobHandler(MEMBERSHIPS_END_EVERY_JOB, payloadSchema, async (payload) => runEndEvery(deps, payload, payload.undo, payload.by, payload.undoUntil, payload.at), { internal: true });
}

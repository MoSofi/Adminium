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
 * It can be taken back until the day the admin chose, at least three days
 * ahead: each membership it cancelled, whose paid time has not run out, is
 * undone.
 */
import { membershipsRepo, paymentSettingsRepo, type MemberTableName } from '@adminium/meta';
import { z } from 'zod';

import type { JobRegistry } from '../jobs/registry.js';
import { cancelAtEnd, CANCELLABLE_STATUSES, undoCancel, type ActionDeps } from './actions.js';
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
  if (undo) {
    for (const id of kept.ended) {
      const one = await repo.get(id);
      if (one === null || (!one.cancelAtPeriodEnd && one.status !== 'cancelling') || (one.paidThrough !== null && one.paidThrough <= at)) continue;
      const answer = await undoCancel(deps, entry, one);
      if (answer.ok) done += 1;
      else if (answer.code === 'SERVICE_AWAY') away += 1;
    }
    await docs.set(keptName(name), keptSchema, { ...kept, undone: true, undoneAt: kept.undone ? (kept.undoneAt ?? asked) : asked }, at);
  } else {
    const ended = new Set(kept.ended);
    // A paused membership paid by card, and any at a wallet, ends at once at its service (`cancelAtEnd`): no undo brings it back, so it is kept apart.
    const atOnce = new Set(kept.atOnce);
    let before: string | null = null;
    for (;;) {
      const page = await repo.ofTable(name, { statuses: CANCELLABLE_STATUSES, before, limit: PAGE });
      if (page.length === 0) break;
      before = page[page.length - 1]!.id;
      for (const one of page) {
        if (one.cancelAtPeriodEnd) continue;
        const answer = await cancelAtEnd(deps, entry, one, null);
        if (answer.ok) {
          ended.add(one.id);
          // Ended at its service already, its paid days still running: only there can it be undone, and it cannot.
          const after = one.way === 'provider' ? await repo.get(one.id) : null;
          if (after !== null && !after.cancelAtPeriodEnd && after.endsOn === null) atOnce.add(one.id);
          done += 1;
        } else if (answer.code === 'SERVICE_AWAY') away += 1;
      }
      if (page.length < PAGE) break;
    }
    await docs.set(keptName(name), keptSchema, { at: kept.undone ? asked : kept.at, by, ended: [...ended], undone: false, undoUntil: kept.undone ? undoUntil : (kept.undoUntil ?? undoUntil), undoneAt: kept.undoneAt, atOnce: [...atOnce] }, at);
  }
  // A service that could not be reached: the job tries again, and finds the rest done.
  if (away > 0) throw new Error(`${String(away)} memberships could not be reached at their service`);
  return { done, away };
}

export function registerEndEveryJob(registry: JobRegistry, deps: ActionDeps): void {
  registry.registerJobHandler(MEMBERSHIPS_END_EVERY_JOB, payloadSchema, async (payload) => runEndEvery(deps, payload, payload.undo, payload.by, payload.undoUntil, payload.at), { internal: true });
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * ENDING NO-CARD TRIALS EARLY: a staff action over every no-card trial of a
 * member table. Each trial that would run past the date ends on it instead;
 * the member's row takes the new end, and the app's own emails (a change of
 * the trial's end) tell each member the date, with the way to stay. The date
 * is at least three days away, so nobody is told less.
 *
 * It can be undone until that date: each trial gets back the end it had, as
 * long as nothing else moved it meanwhile. What was moved is kept by member
 * table, the last such action only.
 */
import type { MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, paymentSettingsRepo, type MemberTableName } from '@adminium/meta';
import { z } from 'zod';

import { mirrorMember, type MirrorDeps } from './mirror.js';
import { DAY_MS } from './states.js';

/** The least notice a member gets of their trial's earlier end. */
export const TRIAL_END_NOTICE_MS = 3 * DAY_MS;
const PAGE = 200;

export type TrialsDeps = MirrorDeps & { now?: () => number };

const keptSchema = z
  .object({
    endsAt: z.number().int(),
    at: z.number().int(),
    by: z.string().max(64).nullable(),
    moved: z.array(z.object({ id: z.string().max(64), was: z.number().int() }).strict()).max(100_000),
  })
  .strict();

/** Trials ended early that can still be taken back (until they end), or null. */
export async function trialsEarlyState(deps: Pick<TrialsDeps, 'meta'>, name: MemberTableName): Promise<{ endsAt: number; count: number } | null> {
  const kept = await paymentSettingsRepo(deps.meta).get(keptName(name), keptSchema);
  return kept === null ? null : { endsAt: kept.endsAt, count: kept.moved.length };
}

function keptName(name: MemberTableName): string {
  return `membership-trials-early:${name.connectionId}:${name.appKey}:${name.membersTable}`;
}

export type EndTrialsAnswer = { ok: true; moved: number } | { ok: false; code: 'TOO_SOON' | 'NOTHING_TO_UNDO' | 'TOO_LATE' };

/** Every no-card trial of a member table running past `endsAt` ends on it. */
export async function endTrialsEarly(deps: TrialsDeps, entry: MembershipEntry, name: MemberTableName, endsAt: number, by: string | null): Promise<EndTrialsAnswer> {
  const at = (deps.now ?? Date.now)();
  if (endsAt < at + TRIAL_END_NOTICE_MS) return { ok: false, code: 'TOO_SOON' };
  const repo = membershipsRepo(deps.meta);
  const moved: { id: string; was: number }[] = [];
  let after: string | null = null;
  for (;;) {
    const page = await repo.livePage(after, PAGE, name.connectionId);
    if (page.length === 0) break;
    after = page[page.length - 1]!.id;
    for (const one of page) {
      if (one.appKey !== name.appKey || one.membersTable !== name.membersTable) continue;
      if (one.way !== 'trial' || one.status !== 'trialing' || one.trialEndsAt === null || one.trialEndsAt <= endsAt) continue;
      const shorter = await repo.move(one.id, one.version, { trialEndsAt: endsAt }, at);
      if (shorter === null) continue;
      moved.push({ id: one.id, was: one.trialEndsAt });
      await mirrorMember(deps, entry, shorter);
    }
    if (page.length < PAGE) break;
  }
  await paymentSettingsRepo(deps.meta).set(keptName(name), keptSchema, { endsAt, at, by, moved }, at);
  return { ok: true, moved: moved.length };
}

/** Takes the last early end back, until its date: each trial it moved, still on that date, gets its own end again. */
export async function undoEndTrialsEarly(deps: TrialsDeps, entry: MembershipEntry, name: MemberTableName): Promise<EndTrialsAnswer> {
  const at = (deps.now ?? Date.now)();
  const docs = paymentSettingsRepo(deps.meta);
  const kept = await docs.get(keptName(name), keptSchema);
  if (kept === null) return { ok: false, code: 'NOTHING_TO_UNDO' };
  if (at >= kept.endsAt) return { ok: false, code: 'TOO_LATE' };
  const repo = membershipsRepo(deps.meta);
  let moved = 0;
  for (const { id, was } of kept.moved) {
    const one = await repo.get(id);
    if (one === null || one.status !== 'trialing' || one.way !== 'trial' || one.trialEndsAt !== kept.endsAt) continue;
    const back = await repo.move(one.id, one.version, { trialEndsAt: was }, at);
    if (back === null) continue;
    moved += 1;
    await mirrorMember(deps, entry, back);
  }
  await docs.remove(keptName(name));
  return { ok: true, moved };
}

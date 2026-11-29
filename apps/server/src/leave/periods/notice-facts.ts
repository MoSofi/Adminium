// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A stored expiry notice in the gate's words. Whether it reached the person is
 * asked of the mail proof each time and never kept: the outbox's `sent` proves
 * nothing, and a bounce after it must take the proof away.
 */
import { leaveCore as core } from '@adminium/manifest';

import type { Row } from '../../crud/mask.js';
import { dayOf, instantOf } from '../../crud/states.js';
import type { RunPerson } from './types.js';

const DAY_MS = 86_400_000;

/** A notice in the gate's words, and whether it bounced: never part of a line's hash. */
export type HeldNotice = core.GateNotice & { bounced: boolean };

export async function gateNoticeOf(ctx: RunPerson, row: Row, graceDays: number): Promise<HeldNotice> {
  const sent = instantOf(row['sent_at']);
  const seen = instantOf(row['seen_at']);
  const zone = (ctx.person.locationId === null ? undefined : ctx.setup.zones.get(ctx.person.locationId)) ?? 'UTC';
  const proof: { proved: boolean; missing: string | null; bounced?: boolean | undefined } =
    sent === null
      ? { proved: false, missing: 'not-sent' }
      : ctx.deps.proveNotice === undefined
        ? { proved: seen !== null, missing: seen === null ? 'no-provider' : null }
        : await ctx.deps.proveNotice(ctx.target, ctx.db, { outboxId: row['outbox_id'] === null || row['outbox_id'] === undefined ? null : String(row['outbox_id']), seenAt: seen, graceEndsAt: sent + graceDays * DAY_MS, now: ctx.setup.now, employeeId: ctx.person.id, userId: ctx.person.userId });
  return { id: String(row['id']), sentOn: sent === null ? null : core.dayInZone(sent, zone), atRisk: Number(row['at_risk'] ?? 0), carryUnits: Number(row['carry_units'] ?? 0), carryUntil: dayOf(row['carry_until']), proved: proof.proved, missing: proof.missing, bounced: proof.bounced === true };
}

/** The year's notice for each stage: the yearly one, and for a held lot its newest fresh one. */
export async function noticesFor(ctx: RunPerson, typeId: string, year: number, graceDays: number): Promise<(stage: core.GateStage) => HeldNotice | null> {
  const rows = await ctx.kept.expiryOf(ctx.person.id, typeId, year);
  const yearly = rows.filter((row) => row['kind'] === 'yearly').at(-1);
  const fresh = rows.filter((row) => row['kind'] === 'fresh').at(-1);
  const [ofYear, ofHeld] = [yearly === undefined ? null : await gateNoticeOf(ctx, yearly, graceDays), fresh === undefined ? null : await gateNoticeOf(ctx, fresh, graceDays)];
  return (stage) => (stage === 'held' ? ofHeld : ofYear);
}

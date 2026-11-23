// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE GATE: days lapse only on all four of these. A notice proved to have
 * reached the person, sent in good time, with no sickness or protected leave
 * since, and for no more than it said. Whatever the gate does not let lapse is
 * held: it stays the person's, and is spent first.
 */
import { addDays, type CivilDay } from './civil.js';

/** A notice as the gate reads it. `proved` is the mail proof's answer, never the outbox's `sent`. */
export interface GateNotice {
  id: string;
  /** The day it went, in the person's location; empty until it has. */
  sentOn: CivilDay | null;
  /** What it said may lapse at year end. */
  atRisk: number;
  /** What it said carries over, and may lapse at `carryUntil`. */
  carryUnits: number;
  carryUntil: CivilDay | null;
  proved: boolean;
  /** Why it is not proved, for the screen. */
  missing?: string | null | undefined;
}

export type GateStage = 'year-end' | 'carry' | 'held';
export type GateWhy = 'ok' | 'no-notice' | 'not-proved' | 'late' | 'away';

export interface GateInput {
  stage: GateStage;
  notice: GateNotice | null;
  /** The day these units expire. For a held lot, the day its fresh notice takes effect. */
  expires: CivilDay;
  atRiskNow: number;
  minNoticeDays: number;
  /** Sickness or protected leave since the notice. */
  away: boolean;
}

export interface GateAnswer {
  lapse: number;
  held: number;
  why: GateWhy;
}

/** How much of what is at risk lapses, and why the rest does not. */
export function lapseGate(input: GateInput): GateAnswer {
  const { notice, atRiskNow } = input;
  const keep = (why: GateWhy): GateAnswer => ({ lapse: 0, held: atRiskNow, why });
  if (atRiskNow <= 0) return { lapse: 0, held: 0, why: 'ok' };
  if (input.away) return keep('away');
  if (notice === null || notice.sentOn === null) return keep('no-notice');
  if (!notice.proved) return keep('not-proved');
  if (notice.sentOn > addDays(input.expires, -input.minNoticeDays)) return keep('late');
  const said = input.stage === 'carry' ? notice.carryUnits : notice.atRisk;
  const lapse = Math.min(atRiskNow, Math.max(said, 0));
  return { lapse, held: atRiskNow - lapse, why: 'ok' };
}

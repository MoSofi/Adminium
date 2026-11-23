// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LINES OF A LEAVE RUN, worked out with nothing written. A line's hash is
 * of its result and the rules behind it, and of nothing else: somebody booking
 * March while HR reads a close preview changes no line.
 */
import { addDays, yearEnd, yearOf, type CivilDay } from './civil.js';
import { lapseGate, type GateAnswer, type GateNotice, type GateStage, type GateWhy } from './notice-gate.js';
import { compareLots, type LotState } from './replay.js';
import type { LotKind } from './state.js';

/** What a line's hash is taken over. */
export interface RunLineHash {
  kind: string;
  person: string;
  type: string | null;
  year: number | null;
  policyVersion: string | number | null;
  termVersion: string | null;
  noticeId: string | null;
  carry: number;
  lapse: number;
  held: number;
  /** Each source lot and what it had left. */
  sources: readonly { id: string; left: number }[];
  /** What else this kind of run decides by, in a fixed order. */
  extra?: readonly (string | number | null)[] | undefined;
}

/** One spelling of a line, whatever order its sources were read in. The server hashes it. */
export function lineHashText(line: RunLineHash): string {
  const sources = [...line.sources].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map((one) => [one.id, one.left]);
  return JSON.stringify([line.kind, line.person, line.type, line.year, line.policyVersion === null ? null : String(line.policyVersion), line.termVersion, line.noticeId, line.carry, line.lapse, line.held, sources, line.extra ?? []]);
}

/** One of a person's lots, with what it has left today. */
export interface CloseLot {
  id: string;
  kind: LotKind;
  tier?: string | null | undefined;
  from: CivilDay;
  date: CivilDay | null;
  state: LotState;
  sourceYear: number;
  amount: number;
  left: number;
}

export interface CloseFacts {
  year: number;
  today: CivilDay;
  lots: readonly CloseLot[];
  /** What carries without a reason, as the preset says. */
  carry: { units: number | null; until: string } | null;
  /** A recorded reason this person's days all carry, to this day. */
  reason?: { until: CivilDay } | null | undefined;
  /** The year's notice, or for a held lot its newest fresh one. */
  notice: (stage: GateStage) => GateNotice | null;
  minNoticeDays: number;
  /** Sickness or protected leave between two days. */
  awayBetween: (from: CivilDay, to: CivilDay) => boolean;
  /** The day a held lot of this year reaches its limit; empty for a policy with none. */
  holdLimit?: CivilDay | null | undefined;
}

export type CloseGroup = 'carries' | 'wouldLapse' | 'noNotice' | 'away' | 'nothing';

export interface CloseSource {
  id: string;
  left: number;
  carry: number;
  lapse: number;
  held: number;
}

export interface CloseLine {
  stage: GateStage | 'none';
  group: CloseGroup;
  left: number;
  carry: number;
  until: CivilDay | null;
  lapse: number;
  held: number;
  why: GateWhy;
  noticeId: string | null;
  /** The last day a notice could still go for these days. */
  noticeDueBy: CivilDay | null;
  /** A held lot at its limit: HR's to look at. Nothing lapses by itself. */
  atHoldLimit: boolean;
  sources: CloseSource[];
}

const carryDay = (year: number, until: string): CivilDay => `${String(year + 1)}-${until}`;

/** What is being closed now: the year's own lots, then what it carried once that date has passed, then what is held. */
function sourcesOf(facts: CloseFacts): { stage: GateStage | 'none'; lots: CloseLot[] } {
  const own = facts.lots.filter((lot) => lot.state === 'open' && lot.kind !== 'carry' && lot.kind !== 'overdraft' && lot.date !== null && yearOf(lot.date) === facts.year);
  if (own.length > 0) return { stage: 'year-end', lots: own };
  const carried = facts.lots.filter((lot) => lot.state === 'open' && lot.kind === 'carry' && lot.sourceYear === facts.year && lot.date !== null && lot.date < facts.today);
  if (carried.length > 0) return { stage: 'carry', lots: carried };
  const held = facts.lots.filter((lot) => lot.state === 'held' && lot.left > 0 && lot.date !== null && yearOf(lot.date) <= facts.year + 1 && (lot.kind === 'carry' ? lot.sourceYear === facts.year : yearOf(lot.date) === facts.year));
  return held.length > 0 ? { stage: 'held', lots: held } : { stage: 'none', lots: [] };
}

function groupOf(gate: GateAnswer, carry: number, left: number): CloseGroup {
  if (left <= 0) return 'nothing';
  if (gate.lapse > 0) return 'wouldLapse';
  if (gate.held > 0) return gate.why === 'away' ? 'away' : 'noNotice';
  return carry > 0 ? 'carries' : 'nothing';
}

/** One person's close of one type for one year, with nothing written. */
export function closeLine(facts: CloseFacts): CloseLine {
  const { stage, lots } = sourcesOf(facts);
  const none: CloseLine = { stage: 'none', group: 'nothing', left: 0, carry: 0, until: null, lapse: 0, held: 0, why: 'ok', noticeId: null, noticeDueBy: null, atHoldLimit: false, sources: [] };
  if (stage === 'none') return none;
  const ordered = [...lots].sort((a, b) => compareLots({ ...a, amount: a.amount }, { ...b, amount: b.amount }));
  const left = ordered.reduce((sum, lot) => sum + Math.max(lot.left, 0), 0);

  // Only the year's own lots carry, and only once.
  let carry = 0;
  let until: CivilDay | null = null;
  if (stage === 'year-end') {
    if (facts.reason !== null && facts.reason !== undefined) {
      carry = left;
      until = facts.reason.until;
    } else if (facts.carry !== null) {
      carry = facts.carry.units === null ? left : Math.min(left, facts.carry.units);
      until = carry > 0 ? carryDay(facts.year, facts.carry.until) : null;
    }
  }
  const notice = facts.notice(stage);
  const dated = ordered.find((lot) => lot.date !== null)?.date ?? yearEnd(facts.year);
  // A held lot's date stays where it was. What it can lapse on is the day its fresh notice takes effect.
  const expires = stage === 'held' ? (notice?.sentOn === null || notice === null ? facts.today : addDays(notice.sentOn, facts.minNoticeDays)) : dated;
  const since = notice?.sentOn ?? addDays(expires, -facts.minNoticeDays);
  const atRiskNow = left - carry;
  const notYet = stage === 'held' && expires >= facts.today && notice !== null;
  const gate = notYet ? { lapse: 0, held: atRiskNow, why: 'late' as const } : lapseGate({ stage, notice, expires, atRiskNow, minNoticeDays: facts.minNoticeDays, away: atRiskNow > 0 && since <= expires && facts.awayBetween(since, expires) });

  // Carry first, in the order the days would be spent; then what lapses; the rest stays.
  let [carrying, lapsing] = [carry, gate.lapse];
  const sources = ordered.map((lot) => {
    const room = Math.max(lot.left, 0);
    const out = Math.min(room, carrying);
    carrying -= out;
    const lost = Math.min(room - out, lapsing);
    lapsing -= lost;
    return { id: lot.id, left: lot.left, carry: out, lapse: lost, held: room - out - lost };
  });
  return {
    stage,
    group: groupOf(gate, carry, left),
    left,
    carry,
    until,
    lapse: gate.lapse,
    held: gate.held,
    why: gate.why,
    noticeId: notice?.id ?? null,
    noticeDueBy: gate.held > 0 && gate.why !== 'away' ? addDays(expires, -facts.minNoticeDays) : null,
    atHoldLimit: gate.held > 0 && facts.holdLimit !== null && facts.holdLimit !== undefined && facts.today >= facts.holdLimit,
    sources,
  };
}

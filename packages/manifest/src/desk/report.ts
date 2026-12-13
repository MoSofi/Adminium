// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DESK'S FIGURES, worked out once, the same way for the Overview's cards
 * and for Reports: from the rounds its clocks have run (`ticket_clocks`), the
 * tickets it took in, and the ratings its customers gave.
 *
 * A round that has stopped never changes, so a figure about a past week is
 * the one it was: an edit to the targets or the hours changes the rounds
 * still running, from that moment, and nothing before. A round is counted in
 * the window it stopped in, and a ticket in the window it came in.
 *
 * A window runs from just after `from` up to and including `to`: windows laid
 * end to end count each instant once, and "up to now" includes now.
 *
 * Team figures only. A team of fewer than {@link SMALL_TEAM} active people
 * gets no row of its own wherever figures are split by team, because its
 * figure would be one person's; the desk's own total keeps them. A desk that
 * small says its figures describe individuals ({@link describesIndividuals}).
 * Nothing here names a person or ranks one.
 *
 * Pure: no I/O, and every instant is handed in.
 */

/** A clock's round, as the report reads it. */
export interface DeskReportRound {
  ticket: string;
  /** The team the ticket was with when the round stopped. */
  team: string | null;
  name: 'first' | 'next' | 'resolution';
  basis: 'business' | 'calendar';
  /** Minutes. */
  target: number;
  used: number;
  /** Null while it runs. */
  stoppedAt: number | null;
  outcome: 'running' | 'met' | 'missed' | 'void';
}

/** A ticket, as the report reads it. */
export interface DeskReportTicket {
  id: string;
  team: string | null;
  topic: string | null;
  createdAt: number;
}

/** A customer's answer to "Did we help?". */
export interface DeskReportRating {
  ticket: string;
  score: 'good' | 'bad';
  at: number;
}

export interface DeskWindow {
  /** Exclusive. */
  from: number;
  /** Inclusive. */
  to: number;
}

/** How many answers a satisfaction figure needs before it is shown. */
export const RATING_FLOOR = 10;
/** A team of fewer active people than this gets no row of its own in a split by team. */
export const SMALL_TEAM = 3;

const DAY = 86_400_000;

export interface DeskStat {
  count: number;
  met: number;
  /** Null when there is nothing to count. */
  metPct: number | null;
  /** The lower median of the minutes used; null when there is nothing to count. */
  medianMinutes: number | null;
}

export interface DeskRatingFigure {
  answers: number;
  /** False below {@link RATING_FLOOR} answers: the share is then not given. */
  shown: boolean;
  pct: number | null;
}

export interface DeskReportPart {
  created: number;
  solved: number;
  firstReply: DeskStat;
  nextReply: DeskStat;
  resolution: DeskStat;
  /** Data-protection requests answered, and how many within their month. */
  dataProtection: { answered: number; met: number };
  /** Every round stopped in the window, counted together. */
  targetsMet: { met: number; of: number; pct: number | null };
  rating: DeskRatingFigure;
}

/** A share in whole percent, half up; null of nothing. */
export const pctOf = (part: number, whole: number): number | null => (whole === 0 ? null : Math.floor((200 * part + whole) / (2 * whole)));

/** The lower median: of an even count, the smaller of the two in the middle. */
export function lowerMedian(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)]!;
}

export const inWindow = (at: number, window: DeskWindow): boolean => window.from < at && at <= window.to;

const statOf = (rounds: readonly DeskReportRound[]): DeskStat => {
  const met = rounds.filter((round) => round.used <= round.target).length;
  return { count: rounds.length, met, metPct: pctOf(met, rounds.length), medianMinutes: lowerMedian(rounds.map((round) => round.used)) };
};

/** The satisfaction figure of the answers given in a window. */
export function ratingOf(ratings: readonly DeskReportRating[], window: DeskWindow, floor: number = RATING_FLOOR): DeskRatingFigure {
  const answered = ratings.filter((rating) => inWindow(rating.at, window));
  const good = answered.filter((rating) => rating.score === 'good').length;
  const shown = answered.length >= floor;
  return { answers: answered.length, shown, pct: shown ? pctOf(good, answered.length) : null };
}

/**
 * The figures of one window. A round that did not count (`void`: a reply
 * that never reached the customer) is left out; so is one still running.
 */
export function reportPart(input: { tickets: readonly DeskReportTicket[]; rounds: readonly DeskReportRound[]; ratings: readonly DeskReportRating[] }, window: DeskWindow): DeskReportPart {
  const stopped = input.rounds.filter((round) => round.stoppedAt !== null && round.outcome !== 'void' && round.outcome !== 'running' && inWindow(round.stoppedAt, window));
  const first = stopped.filter((round) => round.name === 'first');
  const next = stopped.filter((round) => round.name === 'next');
  const resolution = stopped.filter((round) => round.name === 'resolution' && round.basis === 'business');
  const privacy = stopped.filter((round) => round.name === 'resolution' && round.basis === 'calendar');
  const f = statOf(first);
  const n = statOf(next);
  const z = statOf(resolution);
  const dpMet = privacy.filter((round) => round.used <= round.target).length;
  const met = f.met + n.met + z.met + dpMet;
  const of = f.count + n.count + z.count + privacy.length;
  return {
    created: input.tickets.filter((ticket) => inWindow(ticket.createdAt, window)).length,
    solved: resolution.length + privacy.length,
    firstReply: f,
    nextReply: n,
    resolution: z,
    dataProtection: { answered: privacy.length, met: dpMet },
    targetsMet: { met, of, pct: pctOf(met, of) },
    rating: ratingOf(input.ratings, window),
  };
}

/** The `count` windows of `days` days each, laid end to end and ending at `now`, oldest first. */
export function windowsBack(now: number, count: number, days: number): DeskWindow[] {
  return Array.from({ length: count }, (_, i) => {
    const to = now - (count - 1 - i) * days * DAY;
    return { from: to - days * DAY, to };
  });
}

/** Tickets taken in and solved, window by window. Each window is a whole span of days up to its end, never a calendar week. */
export function createdAndSolved(input: { tickets: readonly DeskReportTicket[]; rounds: readonly DeskReportRound[] }, windows: readonly DeskWindow[]): { from: number; to: number; created: number; solved: number }[] {
  return windows.map((window) => {
    const part = reportPart({ ...input, ratings: [] }, window);
    return { from: window.from, to: window.to, created: part.created, solved: part.solved };
  });
}

/**
 * Tickets taken in a window, by topic, every topic that had one: most first,
 * then by the topic's name, so a tie never hangs on the order rows came in.
 */
export function byTopic(tickets: readonly DeskReportTicket[], window: DeskWindow, nameOf: (topic: string) => string): { topic: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const ticket of tickets) if (ticket.topic !== null && inWindow(ticket.createdAt, window)) counts.set(ticket.topic, (counts.get(ticket.topic) ?? 0) + 1);
  return [...counts]
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => b.count - a.count || nameOf(a.topic).localeCompare(nameOf(b.topic)) || (a.topic < b.topic ? -1 : a.topic > b.topic ? 1 : 0));
}

/** A team, as a split by team reads it: its active people are counted, never named. */
export interface DeskReportTeam {
  id: string;
  name: string;
  active: number;
}

/**
 * The figures of each team big enough to have its own, in the order given:
 * the rounds it stopped, the tickets it holds, the ratings of those tickets.
 * A team under {@link SMALL_TEAM} active people gets no row.
 */
export function byTeam(
  input: { tickets: readonly DeskReportTicket[]; rounds: readonly DeskReportRound[]; ratings: readonly DeskReportRating[] },
  teams: readonly DeskReportTeam[],
  window: DeskWindow,
): ({ team: string; name: string } & DeskReportPart)[] {
  const teamOf = new Map(input.tickets.map((ticket) => [ticket.id, ticket.team]));
  return teams
    .filter((team) => team.active >= SMALL_TEAM)
    .map((team) => ({
      team: team.id,
      name: team.name,
      ...reportPart(
        {
          tickets: input.tickets.filter((ticket) => ticket.team === team.id),
          rounds: input.rounds.filter((round) => round.team === team.id),
          ratings: input.ratings.filter((rating) => teamOf.get(rating.ticket) === team.id),
        },
        window,
      ),
    }));
}

/** Whether a desk is small enough that its figures describe individuals. */
export const describesIndividuals = (activePeople: number): boolean => activePeople < SMALL_TEAM;

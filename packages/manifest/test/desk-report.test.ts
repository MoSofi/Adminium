// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A desk's figures, worked by hand from a dozen rounds: what a window counts,
 * where its edges fall, what a void or running round leaves out, how a
 * median and a share round, and where a small team has no row.
 */
import { describe, expect, it } from 'vitest';

import { deskCore } from '../src/index.js';

const { byTeam, byTopic, createdAndSolved, describesIndividuals, lowerMedian, pctOf, ratingOf, reportPart, windowsBack, RATING_FLOOR } = deskCore;
type Round = deskCore.DeskReportRound;

const H = 3_600_000;
const DAY = 24 * H;
const NOW = Date.UTC(2026, 10, 17, 10, 40);
const week = { from: NOW - 7 * DAY, to: NOW };
const round = (over: Partial<Round>): Round => ({ ticket: 't1', team: 'care', name: 'first', basis: 'business', target: 60, used: 30, stoppedAt: NOW - H, outcome: 'met', ...over });

const tickets: deskCore.DeskReportTicket[] = [
  { id: 't1', team: 'care', topic: 'setup', createdAt: NOW - 2 * DAY },
  { id: 't2', team: 'care', topic: 'order', createdAt: NOW - 3 * DAY },
  { id: 't3', team: 'tech', topic: 'setup', createdAt: NOW - 8 * DAY },
  { id: 't4', team: 'tech', topic: 'device', createdAt: NOW },
  { id: 't5', team: 'tech', topic: 'device', createdAt: NOW - 7 * DAY },
];
const rounds: Round[] = [
  round({ ticket: 't1', used: 30 }),
  round({ ticket: 't2', used: 90, outcome: 'missed' }),
  round({ ticket: 't4', team: 'tech', used: 10, stoppedAt: NOW }),
  // Just outside: stopped at the window's own start.
  round({ ticket: 't3', team: 'tech', used: 5, stoppedAt: NOW - 7 * DAY }),
  round({ ticket: 't1', name: 'next', target: 120, used: 100 }),
  round({ ticket: 't2', name: 'next', target: 120, used: 130, outcome: 'missed' }),
  // A reply that never reached the customer, and one still waiting: neither counts.
  round({ ticket: 't2', name: 'next', target: 120, used: 5, outcome: 'void' }),
  round({ ticket: 't4', name: 'next', target: 120, used: 50, stoppedAt: null, outcome: 'running' }),
  round({ ticket: 't1', name: 'resolution', target: 540, used: 400 }),
  round({ ticket: 't3', team: 'tech', name: 'resolution', target: 540, used: 600, outcome: 'missed', stoppedAt: NOW - 2 * DAY }),
  // A data-protection request, answered inside its month.
  round({ ticket: 't5', team: 'tech', name: 'resolution', basis: 'calendar', target: 43_200, used: 20_000, stoppedAt: NOW - DAY }),
];
const ratings: deskCore.DeskReportRating[] = Array.from({ length: 10 }, (_, i) => ({ ticket: i < 6 ? 't1' : 't3', score: i < 7 ? 'good' : 'bad', at: NOW - i * H }));

describe("a desk's figures", () => {
  it('rounds a share half up and takes the lower median', () => {
    expect(pctOf(1, 8)).toBe(13);
    expect(pctOf(7, 8)).toBe(88);
    expect(pctOf(0, 0)).toBeNull();
    expect(lowerMedian([40, 10, 30, 20])).toBe(20);
    expect(lowerMedian([5])).toBe(5);
    expect(lowerMedian([])).toBeNull();
  });

  it('counts a window from just after its start up to and including its end', () => {
    const part = reportPart({ tickets, rounds, ratings }, week);
    // t4 came in at now, t5 exactly at the start (left out).
    expect(part.created).toBe(3);
    expect(part.firstReply).toEqual({ count: 3, met: 2, metPct: 67, medianMinutes: 30 });
    expect(part.nextReply).toEqual({ count: 2, met: 1, metPct: 50, medianMinutes: 100 });
    expect(part.resolution).toEqual({ count: 2, met: 1, metPct: 50, medianMinutes: 400 });
    expect(part.dataProtection).toEqual({ answered: 1, met: 1 });
    expect(part.solved).toBe(3);
    expect(part.targetsMet).toEqual({ met: 5, of: 8, pct: 63 });
    expect(part.rating).toEqual({ answers: 10, shown: true, pct: 70 });
  });

  it('gives no satisfaction share below its floor of answers', () => {
    expect(RATING_FLOOR).toBe(10);
    expect(ratingOf(ratings.slice(0, 9), week)).toEqual({ answers: 9, shown: false, pct: null });
  });

  it('lays its windows end to end, so each round is counted once', () => {
    const windows = windowsBack(NOW, 8, 7);
    expect(windows).toHaveLength(8);
    expect(windows[7]).toEqual(week);
    for (let i = 1; i < 8; i++) expect(windows[i]!.from).toBe(windows[i - 1]!.to);
    const pairs = createdAndSolved({ tickets, rounds }, windows);
    expect(pairs.reduce((sum, pair) => sum + pair.created, 0)).toBe(tickets.length);
    expect(pairs.slice(6)).toEqual([
      { ...windows[6]!, created: 2, solved: 0 },
      { ...windows[7]!, created: 3, solved: 3 },
    ]);
  });

  it('lists every topic of a window, most first, a tie by name', () => {
    const names: Record<string, string> = { setup: 'Setup', order: 'Order', device: 'Device trouble' };
    expect(byTopic(tickets, week, (topic) => names[topic]!)).toEqual([
      { topic: 'device', count: 1 },
      { topic: 'order', count: 1 },
      { topic: 'setup', count: 1 },
    ]);
  });

  it("splits by team, where the team is big enough that its figure is nobody's alone", () => {
    const teams = [
      { id: 'care', name: 'Customer care', active: 4 },
      { id: 'tech', name: 'Technical', active: 2 },
    ];
    const split = byTeam({ tickets, rounds, ratings }, teams, week);
    expect(split.map((row) => row.team)).toEqual(['care']);
    expect(split[0]).toMatchObject({ created: 2, solved: 1, firstReply: { count: 2, met: 1 }, rating: { answers: 6, shown: false } });
    expect(describesIndividuals(2)).toBe(true);
    expect(describesIndividuals(3)).toBe(false);
  });
});

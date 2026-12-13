// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The desk's working-time clock: counts of real instants across a change of
 * the clocks, a calendar with no working time that answers at once, closed
 * days that are only what was handed in, and a ticket's rounds and stamps.
 */
import { describe, expect, it } from 'vitest';

import { deskCore } from '../src/index.js';

const {
  addWorkingMinutes,
  bandOf,
  checkpoint,
  HORIZON_DAYS,
  monthAfter,
  pauseRound,
  PRIVACY_RISK_MINUTES,
  readRound,
  resumeRound,
  riskMinutes,
  startRound,
  stopRound,
  ticketStamps,
  voidRound,
  weekFromSpans,
  workingCalendar,
  workingMinutesBetween,
} = deskCore;

const at = (iso: string): number => Date.parse(iso);
const iso = (ms: number | null): string | null => (ms === null ? null : new Date(ms).toISOString());

const OFFICE = { mon: [['09:00', '17:00']], tue: [['09:00', '17:00']], wed: [['09:00', '17:00']], thu: [['09:00', '17:00']], fri: [['09:00', '17:00']] } as const;
const ALL_DAY = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((day) => [day, [['00:00', '24:00']]])) as Record<string, [string, string][]>;

describe('working minutes', () => {
  const london = workingCalendar({ zone: 'Europe/London', week: OFFICE, closed: [] });

  it('counts the open time between two instants, and skips a weekend', () => {
    // Mon 2 Nov 2026, London on GMT.
    expect(workingMinutesBetween(london, at('2026-11-02T08:00:00Z'), at('2026-11-02T10:00:00Z'))).toBe(60);
    expect(workingMinutesBetween(london, at('2026-11-06T16:00:00Z'), at('2026-11-09T10:00:00Z'))).toBe(120);
    expect(workingMinutesBetween(london, at('2026-11-02T10:00:00Z'), at('2026-11-02T10:00:00Z'))).toBe(0);
    expect(workingMinutesBetween(london, at('2026-11-02T12:00:00Z'), at('2026-11-02T10:00:00Z'))).toBe(0);
  });

  it('adds working minutes, and is the inverse of the count', () => {
    expect(iso(addWorkingMinutes(london, at('2026-11-06T16:30:00Z'), 60))).toBe('2026-11-09T09:30:00.000Z');
    expect(iso(addWorkingMinutes(london, at('2026-11-07T12:00:00Z'), 1))).toBe('2026-11-09T09:01:00.000Z');
    expect(iso(addWorkingMinutes(london, at('2026-11-02T10:00:20Z'), 0))).toBe('2026-11-02T10:00:00.000Z');
    // Lands on the close: the last minute of the day, not the next morning.
    expect(iso(addWorkingMinutes(london, at('2026-11-02T16:00:00Z'), 60))).toBe('2026-11-02T17:00:00.000Z');
    let from = at('2026-10-20T07:13:00Z');
    for (const minutes of [1, 47, 480, 481, 2400, 9999]) {
      const reached = addWorkingMinutes(london, from, minutes)!;
      expect(workingMinutesBetween(london, from, reached)).toBe(minutes);
      expect(workingMinutesBetween(london, from, reached - 60_000)).toBe(minutes - 1);
      from = reached;
    }
  });

  it('adds up exactly: a to b and on to c is a to c', () => {
    const points = [at('2026-10-23T08:59:30Z'), at('2026-10-24T03:00:00Z'), at('2026-10-26T09:12:00Z'), at('2026-10-26T16:59:59Z'), at('2026-11-03T11:00:00Z')];
    for (let i = 0; i + 2 < points.length; i += 1) {
      const [a, b, c] = [points[i]!, points[i + 1]!, points[i + 2]!];
      expect(workingMinutesBetween(london, a, b) + workingMinutesBetween(london, b, c)).toBe(workingMinutesBetween(london, a, c));
    }
  });

  it('counts the real hours of a day the clocks change, on a desk open all day', () => {
    const allDay = workingCalendar({ zone: 'Europe/London', week: ALL_DAY, closed: [] });
    // London: 29 Mar 2026 springs forward at 01:00 GMT, 25 Oct 2026 falls back at 01:00 GMT.
    expect(workingMinutesBetween(allDay, at('2026-03-29T00:00:00Z'), at('2026-03-29T23:00:00Z'))).toBe(1380);
    expect(workingMinutesBetween(allDay, at('2026-10-24T23:00:00Z'), at('2026-10-26T00:00:00Z'))).toBe(1500);
    expect(workingMinutesBetween(allDay, at('2026-03-28T00:00:00Z'), at('2026-03-29T00:00:00Z'))).toBe(1440);
    // Africa/Cairo: Friday 24 Apr 2026 starts at 01:00, Thursday 29 Oct 2026 has 24:00 twice.
    const cairo = workingCalendar({ zone: 'Africa/Cairo', week: ALL_DAY, closed: [] });
    expect(workingMinutesBetween(cairo, at('2026-04-23T22:00:00Z'), at('2026-04-24T21:00:00Z'))).toBe(1380);
    expect(workingMinutesBetween(cairo, at('2026-10-28T21:00:00Z'), at('2026-10-29T22:00:00Z'))).toBe(1500);
    // A desk open all week counts real time: a week of instants is a week of minutes, whatever the wall did.
    expect(workingMinutesBetween(cairo, at('2026-04-20T00:00:00Z'), at('2026-04-27T00:00:00Z'))).toBe(7 * 1440);
    // The wall's own day, from its midnight to the next, is what shrank.
    const fridayStarts = cairo.spansOn(deskCore.dayNumberOf(2026, 4, 24))[0]!;
    expect((fridayStarts[1] - fridayStarts[0]) / 60_000).toBe(1380);
  });

  it('counts a night span across each change of the clocks', () => {
    const nights = workingCalendar({ zone: 'Europe/London', week: { sat: [['22:00', '02:00']] }, closed: [] });
    // Sat 28 Mar 22:00 GMT to Sun 02:00 BST is three real hours; Sat 24 Oct 22:00 BST to Sun 02:00 GMT is five.
    expect(workingMinutesBetween(nights, at('2026-03-28T12:00:00Z'), at('2026-03-29T12:00:00Z'))).toBe(180);
    expect(workingMinutesBetween(nights, at('2026-10-24T12:00:00Z'), at('2026-10-25T12:00:00Z'))).toBe(300);
    expect(iso(addWorkingMinutes(nights, at('2026-03-28T12:00:00Z'), 180))).toBe('2026-03-29T01:00:00.000Z');
  });

  it('counts overlapping spans once', () => {
    const twice = workingCalendar({ zone: 'UTC', week: { mon: [['09:00', '12:00'], ['11:00', '13:00']], sun: [['23:00', '10:00']] }, closed: [] });
    // Sun 23:00 to Mon 10:00, then Mon 09:00 to 13:00: open from 23:00 to 13:00 in one stretch.
    expect(workingMinutesBetween(twice, at('2026-11-01T00:00:00Z'), at('2026-11-03T00:00:00Z'))).toBe(14 * 60);
  });

  it('takes the closed days it is handed, and nothing else', () => {
    const closed = ['2026-11-09'];
    const calendar = workingCalendar({ zone: 'Europe/London', week: OFFICE, closed });
    expect(iso(addWorkingMinutes(calendar, at('2026-11-06T16:30:00Z'), 60))).toBe('2026-11-10T09:30:00.000Z');
    // A copy: what the caller does to its list afterwards changes no count.
    closed.push('2026-11-10');
    expect(iso(addWorkingMinutes(calendar, at('2026-11-06T16:30:00Z'), 60))).toBe('2026-11-10T09:30:00.000Z');
    // A closed day closes the spans that start on it; a night span begun the evening before still runs into it.
    const nights = workingCalendar({ zone: 'UTC', week: { sun: [['22:00', '02:00']], mon: [['22:00', '02:00']] }, closed: ['2026-11-02'] });
    expect(workingMinutesBetween(nights, at('2026-11-01T00:00:00Z'), at('2026-11-04T00:00:00Z'))).toBe(240);
  });

  it('reads "no working hours" at once, and never hangs', () => {
    const none = workingCalendar({ zone: 'Europe/London', week: {}, closed: [] });
    expect(none.noHours).toBe(true);
    expect(workingMinutesBetween(none, at('2026-01-01T00:00:00Z'), at('2030-01-01T00:00:00Z'))).toBe(0);
    expect(addWorkingMinutes(none, at('2026-01-01T00:00:00Z'), 60)).toBeNull();
    // Spans that are not times, or have no length, are no working time either.
    expect(workingCalendar({ zone: 'UTC', week: { mon: [['9am', '5pm']], tue: [['24:00', '24:00']] }, closed: [] }).noHours).toBe(true);
    // Hours, but every day for longer than the horizon closed: null, after a bounded look.
    const closed = Array.from({ length: HORIZON_DAYS + 10 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10));
    const shut = workingCalendar({ zone: 'UTC', week: OFFICE, closed });
    const started = Date.now();
    expect(addWorkingMinutes(shut, at('2026-01-01T00:00:00Z'), 60)).toBeNull();
    expect(Date.now() - started).toBeLessThan(2000);
    const round = startRound('business', 240, at('2026-11-02T09:00:00Z'));
    expect(readRound(none, round, at('2026-11-02T12:00:00Z'))).toMatchObject({ noHours: true, used: 0, dueAt: null, riskAt: null, missAt: null, band: 'ok' });
  });

  it('reads an unknown zone as UTC, and the rows of a span table', () => {
    expect(workingCalendar({ zone: 'Mars/Olympus', week: OFFICE, closed: [] }).zone).toBe('UTC');
    expect(weekFromSpans([{ weekday: 'mon', starts: '09:00', ends: '17:00' }, { weekday: 'Monday', starts: '18:00:00', ends: '19:00:00' }, { weekday: 'someday', starts: '09:00', ends: '10:00' }, { weekday: 'tue', starts: 9, ends: 10 }])).toEqual({ mon: [['09:00', '17:00'], ['18:00', '19:00']] });
  });
});

describe('a ticket\'s clocks', () => {
  // A desk open 08:30 to 17:30 on weekdays, in London.
  const desk = workingCalendar({ zone: 'Europe/London', week: Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri'].map((day) => [day, [['08:30', '17:30']]])), closed: [] });

  it('is at risk in the last quarter, and missed only once it has used more than its target', () => {
    expect(riskMinutes(240)).toBe(180);
    expect(riskMinutes(60)).toBe(45);
    expect(riskMinutes(7)).toBe(6);
    // Started Mon 2 Nov 16:30 with an hour to go: due at the 17:30 close.
    const round = startRound('business', 60, at('2026-11-02T16:30:00Z'));
    const evening = readRound(desk, round, at('2026-11-02T20:00:00Z'));
    expect(evening).toMatchObject({ band: 'at_risk', used: 60, left: 0 });
    expect(iso(evening.dueAt)).toBe('2026-11-02T17:30:00.000Z');
    expect(iso(evening.riskAt)).toBe('2026-11-02T17:15:00.000Z');
    // Missed is used > target: the first minute of the next morning, not the evening's close.
    expect(iso(evening.missAt)).toBe('2026-11-03T08:31:00.000Z');
    expect(readRound(desk, round, at('2026-11-03T08:30:59Z')).band).toBe('at_risk');
    expect(readRound(desk, round, at('2026-11-03T08:31:00Z'))).toMatchObject({ band: 'missed', used: 61, left: -1 });
  });

  it('pauses, keeps its count, and runs on from where it stopped', () => {
    let round = startRound('business', 240, at('2026-11-02T09:00:00Z'));
    round = pauseRound(desk, round, at('2026-11-02T10:00:00Z'));
    expect(round).toMatchObject({ used: 60, runningSince: null });
    expect(readRound(desk, round, at('2026-11-05T10:00:00Z'))).toMatchObject({ band: 'paused', used: 60, dueAt: null, riskAt: null, missAt: null });
    round = resumeRound(round, at('2026-11-03T09:00:00Z'));
    expect(iso(readRound(desk, round, at('2026-11-03T09:00:00Z')).dueAt)).toBe('2026-11-03T12:00:00.000Z');
    // A pause of a paused round, or a resume of a running one, changes nothing.
    expect(resumeRound(round, at('2026-11-04T09:00:00Z'))).toBe(round);
    const paused = pauseRound(desk, round, at('2026-11-03T10:00:00Z'));
    expect(pauseRound(desk, paused, at('2026-11-03T11:00:00Z'))).toBe(paused);
  });

  it('stays missed while paused, keeping the instant it went past', () => {
    let round = startRound('business', 60, at('2026-11-02T09:00:00Z'));
    round = pauseRound(desk, round, at('2026-11-02T11:00:00Z'));
    expect(round.used).toBe(120);
    expect(iso(round.missAt)).toBe('2026-11-02T10:01:00.000Z');
    expect(readRound(desk, round, at('2026-11-09T09:00:00Z'))).toMatchObject({ band: 'missed', left: -60 });
    expect(iso(ticketStamps(desk, [round]).missAt)).toBe('2026-11-02T10:01:00.000Z');
  });

  it('checkpoints before an edit, so a new target applies from that moment', () => {
    let round = startRound('business', 480, at('2026-11-02T08:30:00Z'));
    round = checkpoint(desk, round, at('2026-11-02T12:30:00Z'));
    expect(round).toMatchObject({ used: 240 });
    expect(iso(round.runningSince)).toBe('2026-11-02T12:30:00.000Z');
    const halved = { ...round, target: 240 };
    expect(readRound(desk, halved, at('2026-11-02T12:30:00Z'))).toMatchObject({ band: 'at_risk', left: 0 });
    expect(iso(readRound(desk, halved, at('2026-11-02T12:30:00Z')).missAt)).toBe('2026-11-02T12:31:00.000Z');
  });

  it('stops met or missed, and a stopped round never changes again', () => {
    const met = stopRound(desk, startRound('business', 240, at('2026-11-02T09:00:00Z')), at('2026-11-02T10:00:00Z'));
    expect(met).toMatchObject({ outcome: 'met', used: 60 });
    expect(readRound(desk, met, at('2026-12-01T09:00:00Z'))).toMatchObject({ band: 'met', used: 60 });
    expect(stopRound(desk, met, at('2026-12-01T09:00:00Z'))).toBe(met);
    expect(checkpoint(desk, met, at('2026-12-01T09:00:00Z'))).toBe(met);
    expect(resumeRound(met, at('2026-12-01T09:00:00Z'))).toBe(met);
    const missed = stopRound(desk, startRound('business', 30, at('2026-11-02T09:00:00Z')), at('2026-11-02T10:00:00Z'));
    expect(missed).toMatchObject({ outcome: 'missed', used: 60 });
    expect(iso(missed.missAt)).toBe('2026-11-02T09:31:00.000Z');
    const gone = voidRound(desk, startRound('business', 30, at('2026-11-02T09:00:00Z')), at('2026-11-02T10:00:00Z'));
    expect(readRound(desk, gone, at('2026-11-03T09:00:00Z')).band).toBe('void');
  });

  it('gives the ticket its soonest instants, and the queue its band from them', () => {
    const first = startRound('business', 240, at('2026-11-02T09:00:00Z'));
    const resolution = startRound('business', 960, at('2026-11-02T09:00:00Z'));
    const waiting = pauseRound(desk, startRound('business', 60, at('2026-11-02T09:00:00Z')), at('2026-11-02T09:10:00Z'));
    const done = stopRound(desk, startRound('business', 10, at('2026-11-02T09:00:00Z')), at('2026-11-02T12:00:00Z'));
    const stamps = ticketStamps(desk, [first, resolution, waiting, done]);
    expect(stamps.running).toBe(true);
    expect(iso(stamps.riskAt)).toBe('2026-11-02T12:00:00.000Z');
    expect(iso(stamps.dueAt)).toBe('2026-11-02T13:00:00.000Z');
    expect(iso(stamps.missAt)).toBe('2026-11-02T13:01:00.000Z');
    expect(bandOf(stamps, at('2026-11-02T11:59:00Z'))).toBe('ok');
    expect(bandOf(stamps, at('2026-11-02T12:00:00Z'))).toBe('at_risk');
    expect(bandOf(stamps, at('2026-11-02T13:01:00Z'))).toBe('missed');
    const paused = ticketStamps(desk, [waiting, done]);
    expect(paused).toEqual({ riskAt: null, missAt: null, dueAt: null, running: false });
    expect(bandOf(paused, at('2026-11-02T13:01:00Z'))).toBe('paused');
    // The stored stamps and the round's own reading agree, minute by minute across a night and a weekend.
    const round = startRound('business', 300, at('2026-11-05T15:00:00Z'));
    const one = ticketStamps(desk, [round]);
    for (let now = at('2026-11-05T15:00:00Z'); now <= at('2026-11-10T12:00:00Z'); now += 7 * 60_000) {
      const reading = readRound(desk, round, now).band;
      expect(bandOf(one, now), new Date(now).toISOString()).toBe(reading);
    }
  });

  it('counts a data-protection request on the calendar, a month on, across a change of the clocks', () => {
    const start = at('2026-10-02T08:30:00Z');
    const due = monthAfter(start, 'Europe/London');
    // 09:30 BST on 2 Oct is 09:30 GMT on 2 Nov: a calendar month on the wall.
    expect(iso(due)).toBe('2026-11-02T09:30:00.000Z');
    const target = (due - start) / 60_000;
    const round = startRound('calendar', target, start);
    expect(readRound(desk, round, at('2026-10-03T08:30:00Z')).used).toBe(1440);
    expect(iso(readRound(desk, round, start).dueAt)).toBe('2026-11-02T09:30:00.000Z');
    // The month's last day when the next month is shorter.
    expect(iso(monthAfter(at('2027-01-31T10:00:00Z'), 'UTC'))).toBe('2027-02-28T10:00:00.000Z');
    expect(iso(monthAfter(at('2026-12-15T10:00:00Z'), 'UTC'))).toBe('2027-01-15T10:00:00.000Z');
    // A calendar round runs on a desk with no working time too.
    const none = workingCalendar({ zone: 'UTC', week: {}, closed: [] });
    expect(readRound(none, round, at('2026-10-03T08:30:00Z'))).toMatchObject({ used: 1440, noHours: false });
  });

  it('puts a data-protection request at risk in its last seven days, whatever its month', () => {
    // 31 days: a quarter would be 7 days 18 hours; the request is at risk from 7 days before it is due.
    const start = at('2026-10-23T10:00:00Z');
    const due = monthAfter(start, 'UTC');
    const round = startRound('calendar', (due - start) / 60_000, start);
    const riskFrom = due - 7 * 86_400_000;
    expect(iso(readRound(desk, round, start).riskAt)).toBe(iso(riskFrom));
    expect(readRound(desk, round, riskFrom - 60_000).band).toBe('ok');
    expect(readRound(desk, round, riskFrom).band).toBe('at_risk');
    expect(iso(ticketStamps(desk, [round]).riskAt)).toBe(iso(riskFrom));
    // A 28-day month too: a quarter would be 7 days exactly, a shorter month's would be less.
    const february = startRound('calendar', 28 * 1440, at('2027-01-31T10:00:00Z'));
    expect(iso(readRound(desk, february, at('2027-01-31T10:00:00Z')).riskAt)).toBe('2027-02-21T10:00:00.000Z');
    // A working target keeps its last quarter.
    const reply = startRound('business', 240, at('2026-11-02T09:00:00Z'));
    expect(iso(readRound(workingCalendar({ zone: 'UTC', week: OFFICE, closed: [] }), reply, at('2026-11-02T09:00:00Z')).riskAt)).toBe('2026-11-02T12:00:00.000Z');
    expect(PRIVACY_RISK_MINUTES).toBe(10_080);
  });
});

// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { leaveCore as core } from '../src/index.js';

const line: core.RunLineHash = { kind: 'close', person: '2', type: '1', year: 2026, policyVersion: 3, termVersion: 't1', noticeId: 'n1', carry: 5000, lapse: 1000, held: 0, sources: [{ id: '10', left: 4000 }, { id: '9', left: 2000 }] };

describe('a run line\'s hash text', () => {
  it('does not depend on the order its sources were read in', () => {
    expect(core.lineHashText({ ...line, sources: [...line.sources].reverse() })).toBe(core.lineHashText(line));
  });

  it('reads a policy version the same as a number or a word', () => {
    expect(core.lineHashText({ ...line, policyVersion: '3' })).toBe(core.lineHashText(line));
  });

  it.each([
    ['kind', { kind: 'recount' }],
    ['person', { person: '3' }],
    ['type', { type: '4' }],
    ['year', { year: 2027 }],
    ['policy version', { policyVersion: 4 }],
    ['term version', { termVersion: 't2' }],
    ['notice', { noticeId: 'n2' }],
    ['carry', { carry: 4000 }],
    ['lapse', { lapse: 2000 }],
    ['held', { held: 1000 }],
    ['a source\'s left', { sources: [{ id: '10', left: 3000 }, { id: '9', left: 2000 }] }],
    ['what the kind adds', { extra: ['x'] }],
  ])('changes with %s', (_name, change) => {
    expect(core.lineHashText({ ...line, ...change })).not.toBe(core.lineHashText(line));
  });
});

const notice = (over: Partial<core.GateNotice> = {}): core.GateNotice => ({ id: 'n1', sentOn: '2026-09-01', atRisk: 2000, carryUnits: 5000, carryUntil: '2027-03-31', proved: true, ...over });
const gate = (over: Partial<core.GateInput> = {}): core.GateInput => ({ stage: 'year-end', notice: notice(), expires: '2026-12-31', atRiskNow: 2000, minNoticeDays: 90, away: false, ...over });

describe('the four-part gate', () => {
  it('lets through what a timely, proved notice said', () => {
    expect(core.lapseGate(gate())).toEqual({ lapse: 2000, held: 0, why: 'ok' });
  });

  it('never lapses more than the notice said, and holds the rest', () => {
    expect(core.lapseGate(gate({ atRiskNow: 3500 }))).toEqual({ lapse: 2000, held: 1500, why: 'ok' });
  });

  it('lapses only what is at risk now, when less than it said', () => {
    expect(core.lapseGate(gate({ atRiskNow: 500 }))).toEqual({ lapse: 500, held: 0, why: 'ok' });
  });

  it.each([
    ['no notice', { notice: null }, 'no-notice'],
    ['a notice not sent', { notice: notice({ sentOn: null }) }, 'no-notice'],
    ['a notice not proved', { notice: notice({ proved: false, missing: 'grace' }) }, 'not-proved'],
    ['a notice a day too late', { notice: notice({ sentOn: '2026-10-03' }) }, 'late'],
    ['sickness since', { away: true }, 'away'],
  ] as const)('holds everything on %s', (_name, change, why) => {
    expect(core.lapseGate(gate(change))).toEqual({ lapse: 0, held: 2000, why });
  });

  it('counts good time to the very day', () => {
    expect(core.lapseGate(gate({ notice: notice({ sentOn: '2026-10-02' }) })).why).toBe('ok');
  });

  it('reads the carried figure for a carried lot, against its own date', () => {
    expect(core.lapseGate(gate({ stage: 'carry', expires: '2027-03-31', atRiskNow: 6000 }))).toEqual({ lapse: 5000, held: 1000, why: 'ok' });
    expect(core.lapseGate(gate({ stage: 'carry', expires: '2027-03-31', notice: notice({ sentOn: '2027-01-01' }) })).why).toBe('late');
  });

  it('has nothing to do with nothing at risk', () => {
    expect(core.lapseGate(gate({ atRiskNow: 0, notice: null }))).toEqual({ lapse: 0, held: 0, why: 'ok' });
  });
});

const lot = (over: Partial<core.CloseLot> = {}): core.CloseLot => ({ id: '1', kind: 'grant', tier: null, from: '2026-01-01', date: '2026-12-31', state: 'open', sourceYear: 2026, amount: 25_000, left: 7000, ...over });
const facts = (over: Partial<core.CloseFacts> = {}): core.CloseFacts => ({ year: 2026, today: '2027-01-05', lots: [lot()], carry: { units: 5000, until: '03-31' }, notice: () => notice(), minNoticeDays: 90, awayBetween: () => false, ...over });

describe('a close line', () => {
  it('carries up to the limit and lapses what the notice said', () => {
    expect(core.closeLine(facts())).toMatchObject({ stage: 'year-end', group: 'wouldLapse', left: 7000, carry: 5000, until: '2027-03-31', lapse: 2000, held: 0, sources: [{ id: '1', left: 7000, carry: 5000, lapse: 2000, held: 0 }] });
  });

  it('shows a line with both a lapse and what stays', () => {
    expect(core.closeLine(facts({ lots: [lot({ left: 8000 })] }))).toMatchObject({ group: 'wouldLapse', carry: 5000, lapse: 2000, held: 1000 });
  });

  it('puts somebody within the limit under carries', () => {
    expect(core.closeLine(facts({ lots: [lot({ left: 3000 })] }))).toMatchObject({ group: 'carries', carry: 3000, lapse: 0, held: 0 });
  });

  it('holds days with no notice, and says by when one could go', () => {
    expect(core.closeLine(facts({ notice: () => null }))).toMatchObject({ group: 'noNotice', carry: 5000, lapse: 0, held: 2000, why: 'no-notice', noticeDueBy: '2026-10-02' });
  });

  it('holds days for somebody away since the notice', () => {
    expect(core.closeLine(facts({ awayBetween: () => true }))).toMatchObject({ group: 'away', lapse: 0, held: 2000, noticeDueBy: null });
  });

  it('carries nothing without a reason on a preset with no carry', () => {
    expect(core.closeLine(facts({ carry: null, notice: () => notice({ atRisk: 7000 }) }))).toMatchObject({ carry: 0, until: null, lapse: 7000 });
  });

  it('carries everything for a recorded reason', () => {
    expect(core.closeLine(facts({ carry: null, reason: { until: '2027-06-30' } }))).toMatchObject({ group: 'carries', carry: 7000, until: '2027-06-30', lapse: 0, held: 0 });
  });

  it('spends the statutory lot first when it carries', () => {
    const line = core.closeLine(facts({ carry: { units: 5000, until: '03-31' }, lots: [lot({ id: '2', tier: 'extra', left: 4000 }), lot({ id: '1', tier: 'statutory', left: 3000 })], notice: () => notice({ atRisk: 2000 }) }));
    expect(line.sources).toEqual([{ id: '1', left: 3000, carry: 3000, lapse: 0, held: 0 }, { id: '2', left: 4000, carry: 2000, lapse: 2000, held: 0 }]);
  });

  it('has nothing to do for a year with no lots of its own', () => {
    expect(core.closeLine(facts({ lots: [lot({ date: '2027-12-31', sourceYear: 2027 })] })).stage).toBe('none');
  });

  it('seals a lot with nothing left', () => {
    expect(core.closeLine(facts({ lots: [lot({ left: 0 })] }))).toMatchObject({ stage: 'year-end', group: 'nothing', carry: 0, lapse: 0, held: 0 });
  });

  it('leaves a never-expiring lot alone', () => {
    expect(core.closeLine(facts({ lots: [lot({ date: null })], carry: { units: null, until: '12-31' } })).stage).toBe('none');
  });

  describe('once the year is closed', () => {
    const sealed = lot({ state: 'sealed', left: 0 });
    const carried = lot({ id: '9', kind: 'carry', date: '2027-03-31', left: 4000 });

    it('waits for a carried lot\'s date', () => {
      expect(core.closeLine(facts({ today: '2027-03-31', lots: [sealed, carried] })).stage).toBe('none');
    });

    it('then lapses it on the carried figure of the year\'s notice', () => {
      expect(core.closeLine(facts({ today: '2027-04-01', lots: [sealed, carried] }))).toMatchObject({ stage: 'carry', carry: 0, lapse: 4000, held: 0, group: 'wouldLapse' });
    });

    it('holds a carried lot whose notice was too late for its date', () => {
      expect(core.closeLine(facts({ today: '2027-04-01', lots: [sealed, carried], notice: () => notice({ sentOn: '2027-01-02' }) }))).toMatchObject({ stage: 'carry', held: 4000, why: 'late' });
    });
  });

  describe('a held lot', () => {
    const held = lot({ state: 'held', left: 3000 });
    const fresh = notice({ id: 'f1', sentOn: '2027-02-01', atRisk: 3000 });

    it('stays without a fresh notice', () => {
      expect(core.closeLine(facts({ today: '2027-06-01', lots: [held], notice: (stage) => (stage === 'held' ? null : notice()) }))).toMatchObject({ stage: 'held', lapse: 0, held: 3000, why: 'no-notice' });
    });

    it('waits until its fresh notice has run', () => {
      expect(core.closeLine(facts({ today: '2027-05-02', lots: [held], notice: () => fresh }))).toMatchObject({ stage: 'held', lapse: 0, held: 3000 });
    });

    it('lapses after it, for no more than it said', () => {
      expect(core.closeLine(facts({ today: '2027-05-03', lots: [held], notice: () => notice({ ...fresh, atRisk: 2000 }) }))).toMatchObject({ lapse: 2000, held: 1000, group: 'wouldLapse' });
    });

    it('goes on HR\'s list at its limit, and lapses nothing by that', () => {
      expect(core.closeLine(facts({ today: '2028-03-31', holdLimit: core.holdLimitDay(2026, 15), lots: [held], notice: () => null }))).toMatchObject({ atHoldLimit: true, lapse: 0, held: 3000 });
    });
  });
});

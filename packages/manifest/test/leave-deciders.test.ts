// SPDX-License-Identifier: AGPL-3.0-only
/** `decidersOf`: who decides a request, step by step up the ladder, with the rules for a cover and for a ladder with a gap in it. */
import { describe, expect, it } from 'vitest';

import { leaveCore as core } from '../src/index.js';

const TODAY = '2026-11-18';
type Row = Partial<core.DeciderPerson> & { id: string };
const P = (id: string, managerId: string | null, over: Partial<core.DeciderPerson> = {}): Row => ({ id, managerId, active: true, isHr: false, ...over });

/** Ann reports to Max, Max to Dee, Dee to the owner Oli. Hana and Hugo are HR. */
const company = (): Row[] => [P('oli', null), P('dee', 'oli'), P('max', 'dee'), P('ann', 'max'), P('bob', 'max'), P('hana', 'oli', { isHr: true }), P('hugo', 'oli', { isHr: true })];

function facts(rows: readonly Row[], over: { away?: readonly string[]; covers?: core.DeciderCover[]; working?: (id: string, day: string) => boolean; todays?: Record<string, string>; waitDays?: number } = {}): core.DeciderFacts {
  const away = new Set(over.away ?? []);
  return {
    people: new Map(rows.map((row) => [row.id, row as core.DeciderPerson])),
    covers: over.covers ?? [],
    isAway: (id) => away.has(id),
    isWorking: over.working ?? (() => true),
    todayOf: (id) => over.todays?.[id] ?? TODAY,
    waitDays: over.waitDays,
  };
}
const ask = (over: Partial<core.DeciderRequest> = {}): core.DeciderRequest => ({ personId: 'ann', status: 'pending', step: 1, discreet: false, waitFrom: TODAY, ...over });
const cover = (forId: string, coverId: string, from = '2026-11-16', to = '2026-11-27'): core.DeciderCover => ({ forId, coverId, from, to });

describe('the ladder', () => {
  it('goes to the direct manager', () => {
    expect(core.decidersOf(ask(), facts(company()))).toEqual({ open: true, decision: true, step: 1, who: ['max'], why: 'manager' });
  });

  it('goes to a qualifying cover while the manager is away', () => {
    expect(core.decidersOf(ask(), facts(company(), { away: ['max'], covers: [cover('max', 'dee')] }))).toMatchObject({ who: ['dee'], why: 'cover' });
  });

  it('goes to the next person up with no cover, then to HR', () => {
    expect(core.decidersOf(ask(), facts(company(), { away: ['max'] }))).toMatchObject({ who: ['dee'], why: 'manager-away' });
    expect(core.decidersOf(ask(), facts(company(), { away: ['max', 'dee'] }))).toMatchObject({ who: ['oli'], why: 'manager-away' });
    expect(core.decidersOf(ask(), facts(company(), { away: ['max', 'dee', 'oli'] }))).toMatchObject({ who: ['hana', 'hugo'], why: 'manager-away-hr' });
  });

  it('treats a manager with no account as away, and climbs by the manager, not past them', () => {
    const rows = company().map((row) => (row.id === 'max' ? { ...row, active: false } : row));
    expect(core.decidersOf(ask(), facts(rows))).toMatchObject({ who: ['dee'], why: 'manager-away' });
  });

  it('goes to HR for somebody at the top', () => {
    expect(core.decidersOf(ask({ personId: 'oli' }), facts(company()))).toMatchObject({ who: ['hana', 'hugo'], why: 'top' });
  });

  it('never names the person, HR asking for themselves included', () => {
    const rows = [P('hana', null, { isHr: true }), P('hugo', null, { isHr: true })];
    expect(core.decidersOf(ask({ personId: 'hana' }), facts(rows)).who).toEqual(['hugo']);
    // A manager who covers for themselves, or a loop, can never hand it back to the asker.
    expect(core.decidersOf(ask(), facts(company(), { away: ['max'], covers: [cover('max', 'ann')] })).who).not.toContain('ann');
  });

  it('adds the next person up after the manager\'s own working days', () => {
    expect(core.decidersOf(ask({ waitFrom: '2026-11-16' }), facts(company()))).toMatchObject({ who: ['max', 'dee'], why: 'waited' });
    expect(core.decidersOf(ask({ waitFrom: '2026-11-17' }), facts(company()))).toMatchObject({ who: ['max'], why: 'manager' });
    // A Monday-only manager has not been overtaken on days they do not work.
    const monday = (id: string, day: string) => id !== 'max' || core.weekdayOf(day) === 'mon';
    expect(core.decidersOf(ask({ waitFrom: '2026-11-13' }), facts(company(), { working: monday }))).toMatchObject({ who: ['max'], why: 'manager' });
  });

  it('stops at a loop of managers, and at 8 steps', () => {
    const loop = [P('ann', 'a1'), P('a1', 'a2'), P('a2', 'a1'), P('hana', null, { isHr: true })];
    expect(core.decidersOf(ask(), facts(loop, { away: ['a1', 'a2'] }))).toMatchObject({ who: ['hana'], why: 'manager-away-hr' });
    const tall = [P('ann', 'm0'), ...Array.from({ length: 12 }, (_, i) => P(`m${String(i)}`, i === 11 ? null : `m${String(i + 1)}`)), P('hana', null, { isHr: true })];
    const allAway = Array.from({ length: 12 }, (_, i) => `m${String(i)}`);
    expect(core.decidersOf(ask(), facts(tall, { away: allAway }))).toMatchObject({ who: ['hana'], why: 'manager-away-hr' });
    expect(core.decidersOf(ask(), facts(tall, { away: allAway.slice(0, 9) })).who).toEqual(['hana']);
    expect(core.decidersOf(ask(), facts(tall, { away: allAway.slice(0, 8) })).who).toEqual(['m8']);
  });
});

describe('a cover\'s rules (DC-5)', () => {
  const on = (covers: core.DeciderCover[], extra: { away?: string[]; rows?: Row[]; todays?: Record<string, string> } = {}) => core.decidersOf(ask(), facts(extra.rows ?? company(), { away: ['max', ...(extra.away ?? [])], covers, todays: extra.todays })).who;

  it('counts only inside its dates, on the covered person\'s day', () => {
    expect(on([cover('max', 'hana', '2026-11-19', '2026-11-20')])).toEqual(['dee']);
    expect(on([cover('max', 'hana', '2026-11-19', '2026-11-20')], { todays: { max: '2026-11-19' } })).toEqual(['hana']);
  });

  it('must hold HR or have somebody reporting to them', () => {
    expect(on([cover('max', 'bob')])).toEqual(['dee']);
    expect(on([cover('max', 'hana')])).toEqual(['hana']);
  });

  it('is never the covered person\'s own report', () => {
    const rows = [...company(), P('kofi', 'max'), P('kid', 'kofi')];
    expect(on([cover('max', 'kofi')], { rows })).toEqual(['dee']);
  });

  it('does not count while away, and is never followed to their own cover', () => {
    expect(on([cover('max', 'hana'), cover('hana', 'hugo')], { away: ['hana'] })).toEqual(['dee']);
  });

  it('does not count with no account', () => {
    const rows = company().map((row) => (row.id === 'hana' ? { ...row, active: false } : row));
    expect(on([cover('max', 'hana')], { rows })).toEqual(['dee']);
  });

  it('ends in the next person up when two cover each other and both are away', () => {
    expect(on([cover('max', 'dee'), cover('dee', 'max')], { away: ['dee'] })).toEqual(['oli']);
  });
});

describe('a discreet type', () => {
  const discreet = (over: Partial<core.DeciderRequest> = {}) => ask({ discreet: true, ...over });

  it('goes to the direct manager when they are here', () => {
    expect(core.decidersOf(discreet(), facts(company())).who).toEqual(['max']);
  });

  it('goes to HR when they are away: never a cover, never the next person up', () => {
    expect(core.decidersOf(discreet(), facts(company(), { away: ['max'], covers: [cover('max', 'dee')] }))).toMatchObject({ who: ['hana', 'hugo'], why: 'discreet-hr' });
  });

  it('adds HR, not the next person up, after waiting', () => {
    expect(core.decidersOf(discreet({ waitFrom: '2026-11-10' }), facts(company()))).toMatchObject({ who: ['max', 'hana', 'hugo'], why: 'waited' });
  });

  it('with no HR, stays with the direct manager even while they are away', () => {
    const rows = company().filter((row) => row.isHr !== true);
    expect(core.decidersOf(discreet(), facts(rows, { away: ['max'] }))).toMatchObject({ who: ['max'], why: 'discreet-manager' });
  });

  it('is told, on a sick report, to the manager if here, otherwise HR, and is no decision', () => {
    expect(core.decidersOf(discreet({ status: 'reported' }), facts(company()))).toEqual({ open: true, decision: false, step: null, who: ['max'], why: 'reported' });
    expect(core.decidersOf(discreet({ status: 'reported' }), facts(company(), { away: ['max'], covers: [cover('max', 'dee')] })).who).toEqual(['hana', 'hugo']);
  });
});

describe('the second step', () => {
  it('goes to HR, never the first signer', () => {
    expect(core.decidersOf(ask({ step: 2, firstSignerId: 'hana' }), facts(company()))).toMatchObject({ step: 2, who: ['hugo'], why: 'hr-step' });
  });

  it('runs the ladder again if the only other HR has gone', () => {
    const rows = company().filter((row) => row.id !== 'hugo');
    const out = core.decidersOf(ask({ step: 2, firstSignerId: 'hana' }), facts(rows));
    expect(out.who).toEqual(['max']);
    expect(out.who).not.toContain('hana');
  });

  it('is settled when step 1 is signed: the manager who is HR signs as both', () => {
    const rows = [P('ann', 'hana'), P('hana', null, { isHr: true }), P('hugo', null, { isHr: true })];
    expect(core.decidersOf(ask({ twoSteps: true }), facts(rows))).toMatchObject({ who: ['hana'], asBoth: true });
    expect(core.afterFirstStep(ask(), 'hana', 'manager', facts(rows))).toEqual({ steps: 1, reason: 'as-both' });
  });

  it('a manager who is not HR passes it to HR', () => {
    expect(core.afterFirstStep(ask(), 'max', 'manager', facts(company()))).toEqual({ steps: 2, who: ['hana', 'hugo'] });
  });

  it('a cover who is HR signs step 1 only', () => {
    expect(core.afterFirstStep(ask(), 'hana', 'cover', facts(company()))).toEqual({ steps: 2, who: ['hugo'] });
  });

  it('with no second signer, goes to the next person up, or is one step with the reason', () => {
    const noHr = company().filter((row) => row.isHr !== true);
    expect(core.afterFirstStep(ask(), 'max', 'manager', facts(noHr))).toEqual({ steps: 2, who: ['dee'] });
    expect(core.afterFirstStep(ask({ personId: 'dee' }), 'oli', 'manager', facts(noHr))).toEqual({ steps: 1, reason: 'no-second-signer' });
    const soleHr = [P('ann', 'hana'), P('hana', null, { isHr: true })];
    expect(core.afterFirstStep(ask(), 'hana', 'hr', facts(soleHr))).toEqual({ steps: 1, reason: 'as-both' });
  });
});

describe('when nobody else is there', () => {
  it('records a sole owner\'s own absence', () => {
    expect(core.decidersOf(ask({ personId: 'oli' }), facts([P('oli', null)]))).toMatchObject({ who: [], why: 'sole', recordable: true });
  });

  it('is not recordable while anyone else could decide, and names them', () => {
    const rows = [P('oli', null), P('dee', null), P('ann', 'dee')];
    const out = core.decidersOf(ask({ personId: 'oli' }), facts(rows));
    expect(out.recordable).toBeUndefined();
    expect(out).toMatchObject({ who: ['dee'], why: 'eligible' });
  });

  it('is not recordable for somebody who has a manager', () => {
    const rows = [P('ann', 'gone'), P('gone', null, { active: false })];
    expect(core.decidersOf(ask(), facts(rows)).recordable).toBeUndefined();
  });

  it('is closed for a request already decided', () => {
    for (const status of ['approved', 'declined', 'cancelled', 'withdrawn', 'recorded', 'closed']) expect(core.decidersOf(ask({ status }), facts(company()))).toMatchObject({ open: false, who: [] });
  });

  it('opens an approved request again only for a change waiting', () => {
    expect(core.decidersOf(ask({ status: 'approved', hasProposal: true }), facts(company()))).toMatchObject({ open: true, step: 1, who: ['max'] });
  });
});

describe('every company, every asker (random)', () => {
  it('never names the person, never a cover on a discreet type, and leaves nobody stranded', () => {
    let state = 7;
    const pick = (below: number): number => (state = (state * 48271) % 2147483647) % below;
    for (let round = 0; round < 2000; round += 1) {
      const size = 2 + pick(9);
      const rows: Row[] = Array.from({ length: size }, (_, i) => P(`p${String(i)}`, pick(4) === 0 ? null : `p${String(pick(size))}`, { isHr: pick(5) === 0, active: pick(6) !== 0 })).map((row) => (row.managerId === row.id ? { ...row, managerId: null } : row));
      const away = rows.filter(() => pick(3) === 0).map((row) => row.id);
      const covers = rows.filter(() => pick(4) === 0).map((row) => cover(row.id, `p${String(pick(size))}`));
      const f = facts(rows, { away, covers });
      for (const row of rows) {
        for (const discreet of [false, true]) {
          const out = core.decidersOf(ask({ personId: row.id, discreet, waitFrom: pick(2) === 0 ? TODAY : '2026-11-01' }), f);
          expect(out.who, `round ${String(round)}`).not.toContain(row.id);
          if (discreet) {
            const manager = row.managerId;
            for (const who of out.who) expect(who === manager || rows.find((one) => one.id === who)!.isHr === true, `round ${String(round)}`).toBe(true);
          }
          const hasHr = rows.some((one) => one.id !== row.id && one.active && one.isHr === true);
          if (!discreet && hasHr) expect(out.who.length, `round ${String(round)}`).toBeGreaterThan(0);
          if (discreet && hasHr) expect(out.who.length, `round ${String(round)}`).toBeGreaterThan(0);
        }
      }
    }
  });
});

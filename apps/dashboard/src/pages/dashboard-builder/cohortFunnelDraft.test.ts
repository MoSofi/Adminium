// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The cohort and funnel forms' pure half: which widgets are offered them, the
 * descriptor each writes (the one the server's `cohortOf` / `funnelOf`
 * read), what is still missing, and a stored one read back.
 */
import { describe, expect, it } from 'vitest';

import {
  descriptorFromCohort,
  descriptorFromFunnel,
  emptyCohort,
  emptyFunnel,
  cohortFromDescriptor,
  funnelFromDescriptor,
  readKindOf,
  readKindsFor,
  specialIsLossy,
} from './cohortFunnelDraft.js';

const source = { connectionId: 'conn_1', schema: 'public', table: 'customers', sourceType: 'table' as const };
const STAGES = ['lead', 'qualified', 'proposal', 'won'];

describe('what a widget may read', () => {
  it('offers a cohort to a grid of rows by columns and a funnel to a value per category', () => {
    expect(readKindsFor(['matrix'])).toEqual(['table-query', 'cohort']);
    expect(readKindsFor(['categorical', 'timeseries'])).toEqual(['table-query', 'funnel']);
    expect(readKindsFor(['single-metric'])).toEqual(['table-query']);
    expect(readKindsFor([])).toEqual([]);
    expect(readKindOf(undefined)).toBe('table-query');
    expect(readKindOf({ kind: 'cohort' } as never)).toBe('cohort');
    expect(readKindOf({ kind: 'visitor-figures' } as never)).toBe('table-query');
  });
});

describe('a cohort', () => {
  it('says what is missing, then writes the binding the server reads', () => {
    const missing = descriptorFromCohort({ ...source, table: '' }, emptyCohort());
    expect(missing).toEqual({ ok: false, issues: ['table', 'first', 'returnsTable', 'link', 'returnsDate'] });
    const built = descriptorFromCohort(source, { ...emptyCohort(), first: 'created_at', returnsTable: 'public.orders', link: 'customer_id', returnsDate: 'ordered_at', unit: 'week', periods: 30, value: 'count' });
    expect(built).toEqual({
      ok: true,
      descriptor: {
        v: 2,
        kind: 'cohort',
        connectionId: 'conn_1',
        source: { name: 'customers', type: 'table', schema: 'public' },
        shape: 'matrix',
        cohort: { first: 'created_at', returns: { table: 'public.orders', link: 'customer_id', date: 'ordered_at' }, unit: 'week', periods: 12, value: 'count' },
      },
    });
  });

  it('reads a stored one back, the server\'s defaults for what it leaves out', () => {
    const stored = { kind: 'cohort', cohort: { first: 'created_at', returns: { table: 'orders', link: 'customer_id', date: 'ordered_at' } } } as never;
    expect(cohortFromDescriptor(stored)).toEqual({ first: 'created_at', returnsTable: 'orders', link: 'customer_id', returnsDate: 'ordered_at', unit: 'month', periods: 12, value: 'percent' });
    expect(cohortFromDescriptor({ kind: 'cohort', cohort: { periods: 1 } } as never).periods).toBe(2);
    expect(specialIsLossy(stored)).toBe(false);
  });
});

describe('a funnel', () => {
  it('keeps the column\'s own order when every stage is a step, and lists them when some are not', () => {
    const all = descriptorFromFunnel(source, { ...emptyFunnel(), stageColumn: 'stage', steps: ['won', 'lead', 'qualified', 'proposal'] }, STAGES);
    expect(all).toMatchObject({ ok: true, descriptor: { v: 2, kind: 'funnel', shape: 'categorical', funnel: { stages: { column: 'stage' } } } });
    expect(all.ok && (all.descriptor.funnel as { stages: Record<string, unknown> }).stages['steps']).toBeUndefined();
    // Ticked out of order: written in the column's order.
    const some = descriptorFromFunnel(source, { ...emptyFunnel(), stageColumn: 'stage', steps: ['won', 'lead'] }, STAGES);
    expect(some.ok && some.descriptor.funnel).toEqual({ stages: { column: 'stage', steps: ['lead', 'won'] } });
    expect(descriptorFromFunnel(source, { ...emptyFunnel(), stageColumn: 'stage', steps: ['won'] }, STAGES)).toEqual({ ok: false, issues: ['steps'] });
    expect(descriptorFromFunnel(source, emptyFunnel(), STAGES)).toEqual({ ok: false, issues: ['stageColumn'] });
  });

  it('takes 2 to 6 different date columns, none left empty, and the board\'s period read on a date', () => {
    const dated = { ...emptyFunnel(), by: 'dates' as const, dates: ['signed_up_at', 'activated_at', 'paid_at'] };
    expect(descriptorFromFunnel(source, dated, []).ok).toBe(true);
    expect(descriptorFromFunnel(source, { ...dated, dates: ['signed_up_at', ''] }, [])).toEqual({ ok: false, issues: ['dates'] });
    expect(descriptorFromFunnel(source, { ...dated, dates: ['paid_at', 'paid_at'] }, [])).toEqual({ ok: false, issues: ['dates'] });
    // Over the board's period: in dates mode the first step's date when none is named.
    const follows = descriptorFromFunnel(source, { ...dated, follows: true }, []);
    expect(follows.ok && follows.descriptor.funnel).toEqual({ dates: ['signed_up_at', 'activated_at', 'paid_at'], param: 'period' });
    // In stages mode it needs one.
    const staged = { ...emptyFunnel(), stageColumn: 'stage', steps: STAGES, follows: true };
    expect(descriptorFromFunnel(source, staged, STAGES)).toEqual({ ok: false, issues: ['on'] });
    const on = descriptorFromFunnel(source, { ...staged, on: 'created_at' }, STAGES);
    expect(on.ok && on.descriptor.funnel).toEqual({ stages: { column: 'stage' }, param: 'period', on: 'created_at' });
  });

  it('reads a stored one back, and warns before a fixed period is dropped', () => {
    const stored = { kind: 'funnel', funnel: { stages: { column: 'stage', steps: ['lead', 'won'] }, on: 'created_at', param: 'period' } } as never;
    expect(funnelFromDescriptor(stored)).toEqual({ by: 'stages', stageColumn: 'stage', steps: ['lead', 'won'], dates: ['', ''], follows: true, on: 'created_at' });
    expect(funnelFromDescriptor({ kind: 'funnel', funnel: { dates: ['a', 'b', 'c'] } } as never)).toMatchObject({ by: 'dates', dates: ['a', 'b', 'c'], follows: false });
    expect(specialIsLossy(stored)).toBe(false);
    expect(specialIsLossy({ kind: 'funnel', funnel: { stages: { column: 'stage' }, period: '30d' } } as never)).toBe(true);
  });
});

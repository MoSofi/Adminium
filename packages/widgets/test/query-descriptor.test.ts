// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { dataShapeSchema, queryDescriptorSchema } from '../src/page-config/index.js';

const minimal = {
  connectionId: 'conn_01HZX0000000000000000000',
  source: { name: 'orders' },
  shape: 'timeseries',
};

describe('queryDescriptorSchema', () => {
  it('accepts a minimal descriptor and applies defaults', () => {
    const parsed = queryDescriptorSchema.parse(minimal);
    expect(parsed.kind).toBe('table-query');
    expect(parsed.source.type).toBe('table');
    expect(parsed.shape).toBe('timeseries');
  });

  it('accepts a fully-populated descriptor', () => {
    const parsed = queryDescriptorSchema.parse({
      ...minimal,
      source: { schema: 'public', name: 'orders', type: 'view' },
      shape: 'metric+delta',
      select: ['amount', 'status'],
      aggregations: [
        { fn: 'sum', column: 'amount', alias: 'total' },
        { fn: 'count', alias: 'orders' },
        { fn: 'percentile', column: 'amount', p: 0.95, alias: 'p95' },
      ],
      groupBy: ['status', 'region'],
      bucket: { column: 'created_at', unit: 'day' },
      filters: [
        { column: 'status', op: 'eq', value: 'paid' },
        { column: 'created_at', op: 'gte', param: 'dateRange.start' },
        { column: 'deleted_at', op: 'is_null' },
      ],
      window: { column: 'created_at', last: 30, unit: 'day', compareToPrior: true },
      orderBy: [{ column: 'created_at', dir: 'desc' }],
      limit: 50,
      cursor: 'abc',
    });
    expect(parsed.aggregations).toHaveLength(3);
    expect(parsed.window?.compareToPrior).toBe(true);
  });

  it('accepts a limit\'s counts, following the page\'s day unless told otherwise', () => {
    const parsed = queryDescriptorSchema.parse({ ...minimal, kind: 'capacity-counts', shape: 'categorical', capacity: { under: 'event_id', value: '1' } });
    expect(parsed.kind).toBe('capacity-counts');
    expect(parsed.capacity).toEqual({ rule: 0, param: 'day', under: 'event_id', value: '1' });
  });

  it('accepts the hours of the day as a bucket, and a filter one link away', () => {
    const parsed = queryDescriptorSchema.parse({
      ...minimal,
      bucket: { column: 'pickup_at', unit: 'hour-of-day' },
      filters: [{ column: 'order_id.status', op: 'neq', value: 'cancelled' }],
    });
    expect(parsed.bucket?.unit).toBe('hour-of-day');
    expect(parsed.filters?.[0]).toMatchObject({ column: 'order_id.status' });
  });

  it('accepts filters joined by or / and, two groups deep', () => {
    const filters = [
      { column: 'active', op: 'eq', value: true },
      { or: [{ column: 'to_date', op: 'gte', param: 'day' }, { column: 'to_date', op: 'is_null' }] },
      { and: [{ column: 'room', op: 'neq', value: '101' }, { or: [{ column: 'reason', op: 'like', value: '%leak%' }, { column: 'reason', op: 'is_null' }] }] },
    ];
    const parsed = queryDescriptorSchema.parse({ ...minimal, shape: 'record-list', filters });
    // Stored and read back as written.
    expect(queryDescriptorSchema.parse(JSON.parse(JSON.stringify(parsed))).filters).toEqual(filters);
  });

  it.each([
    ['a third group deep', [{ or: [{ and: [{ or: [{ column: 'a', op: 'eq', value: 1 }] }] }] }]],
    ['an empty group', [{ or: [] }]],
    ['a group that is both', [{ or: [{ column: 'a', op: 'eq', value: 1 }], and: [{ column: 'b', op: 'eq', value: 1 }] }]],
    ['a group with a stray key', [{ or: [{ column: 'a', op: 'eq', value: 1 }], column: 'b' }]],
    ['a group member that is not a filter', [{ or: [{ column: 'a' }] }]],
  ])('rejects %s', (_label, filters) => {
    expect(queryDescriptorSchema.safeParse({ ...minimal, shape: 'record-list', filters }).success).toBe(false);
  });

  it('defaults window.compareToPrior to false', () => {
    const parsed = queryDescriptorSchema.parse({
      ...minimal,
      window: { column: 'created_at', last: 7, unit: 'day' },
    });
    expect(parsed.window?.compareToPrior).toBe(false);
  });

  it('accepts a leave figure, with its count of a confidential table', () => {
    const parsed = queryDescriptorSchema.parse({ ...minimal, kind: 'leave-figures', source: { name: 'leave_requests' }, shape: 'record-list', leave: { figure: 'needs-you', confidential: { table: 'confidential_documents', column: 'expires_on' } } });
    expect(parsed.leave).toEqual({ figure: 'needs-you', confidential: { table: 'confidential_documents', column: 'expires_on', days: 90 } });
    expect(queryDescriptorSchema.parse({ ...minimal, kind: 'leave-figures', shape: 'single-metric', leave: { figure: 'tiles', metric: 'awayToday', year: 2026 } }).leave?.metric).toBe('awayToday');
  });

  it('accepts a desk figure, over a period it knows', () => {
    expect(queryDescriptorSchema.parse({ ...minimal, kind: 'desk-figures', source: { name: 'tickets' }, shape: 'single-metric', desk: { figure: 'tiles', metric: 'atRisk', days: 30 } }).desk).toEqual({ figure: 'tiles', metric: 'atRisk', days: 30 });
  });

  it.each([
    ['a desk figure by person', { kind: 'desk-figures', desk: { figure: 'tiles', by: 'person' } }],
    ['a desk period it does not keep', { kind: 'desk-figures', desk: { figure: 'tiles', days: 14 } }],
    ['a leave figure there is not', { kind: 'leave-figures', leave: { figure: 'sickest' } }],
    ['a leave figure with a word it does not take', { kind: 'leave-figures', leave: { figure: 'tiles', by: 'person' } }],
    ['a tile there is not', { kind: 'leave-figures', leave: { figure: 'tiles', metric: 'sickDays' } }],
    ['a confidential count over a year ahead', { kind: 'leave-figures', leave: { figure: 'needs-you', confidential: { table: 't', column: 'c', days: 400 } } }],
    ['unknown shape', { shape: 'pie' }],
    ['missing connectionId', { connectionId: undefined }],
    ['missing source name', { source: {} }],
    ['bad source type', { source: { name: 'orders', type: 'materialized' } }],
    ['kind other than table-query or capacity-counts', { kind: 'raw-sql' }],
    ['a counts rule past the third', { kind: 'capacity-counts', capacity: { rule: 3 } }],
    ['a counts date that is not a day', { kind: 'capacity-counts', capacity: { date: '28/07/2026' } }],
    ['no counts ids at all', { kind: 'capacity-counts', capacity: { ids: [] } }],
    ['more than 8 aggregations', {
      aggregations: Array.from({ length: 9 }, (_, n) => ({ fn: 'count', alias: `a${n}` })),
    }],
    ['unknown aggregation fn', { aggregations: [{ fn: 'mode', alias: 'm' }] }],
    ['aggregation missing alias', { aggregations: [{ fn: 'count' }] }],
    ['percentile p above 1', { aggregations: [{ fn: 'percentile', column: 'x', p: 1.5, alias: 'p' }] }],
    ['more than 2 groupBy columns', { groupBy: ['a', 'b', 'c'] }],
    ['bad bucket unit', { bucket: { column: 'created_at', unit: 'minute' } }],
    ['more than 16 filters', {
      filters: Array.from({ length: 17 }, () => ({ column: 'x', op: 'eq', value: 1 })),
    }],
    ['unknown filter op', { filters: [{ column: 'x', op: 'regex', value: '.*' }] }],
    ['window.last below 1', { window: { column: 't', last: 0, unit: 'day' } }],
    ['more than 3 orderBy entries', {
      orderBy: [
        { column: 'a', dir: 'asc' },
        { column: 'b', dir: 'asc' },
        { column: 'c', dir: 'asc' },
        { column: 'd', dir: 'asc' },
      ],
    }],
    ['orderBy with bad dir', { orderBy: [{ column: 'a', dir: 'up' }] }],
    ['limit of 0', { limit: 0 }],
    ['limit above 1000', { limit: 1001 }],
    ['non-integer limit', { limit: 10.5 }],
  ])('rejects %s', (_label, overrides) => {
    expect(queryDescriptorSchema.safeParse({ ...minimal, ...overrides }).success).toBe(false);
  });
});

describe('dataShapeSchema', () => {
  it('accepts all 18 canonical shapes', () => {
    expect(dataShapeSchema.options).toHaveLength(18);
    for (const shape of dataShapeSchema.options) {
      expect(dataShapeSchema.safeParse(shape).success).toBe(true);
    }
  });

  it('rejects unknown shapes', () => {
    expect(dataShapeSchema.safeParse('bar-chart').success).toBe(false);
  });
});

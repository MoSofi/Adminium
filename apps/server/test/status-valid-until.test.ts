// SPDX-License-Identifier: MIT
/** The last day an answer is taken on: the whole of it, on the business's clock. */
import { describe, expect, it } from 'vitest';

import { stillValid } from '../src/status/cards.js';
import type { LiveAnswers } from '../src/status/pages.js';

const answers = (logicalType: string) => ({ word: { validUntil: 'until' }, table: { columns: new Map([['until', { logicalType }]]) } }) as unknown as LiveAnswers;
const at = (iso: string): number => Date.parse(iso);

describe('until when an answer is taken', () => {
  it.each([
    // Berlin is an hour ahead in winter: its day ends at 23:00 UTC.
    ['Europe/Berlin', '2026-12-31T22:59:59.999Z', true],
    ['Europe/Berlin', '2026-12-31T23:00:00.000Z', false],
    // Los Angeles still has eight hours of the day left at midnight UTC.
    ['America/Los_Angeles', '2027-01-01T07:59:59.999Z', true],
    ['America/Los_Angeles', '2027-01-01T08:00:00.000Z', false],
    ['Pacific/Auckland', '2026-12-31T10:59:59.999Z', true],
    ['Pacific/Auckland', '2026-12-31T11:00:00.000Z', false],
  ])('takes one until midnight in %s (%s: %s)', (zone, now, taken) => {
    expect(stillValid(answers('date'), { until: '2026-12-31' }, at(now), zone)).toBe(taken);
  });

  it('takes one to the moment itself, always while none is set, and never when it cannot be read', () => {
    expect(stillValid(answers('timestamptz'), { until: '2026-12-31T12:00:00.000Z' }, at('2026-12-31T12:00:00.000Z'), 'UTC')).toBe(true);
    expect(stillValid(answers('timestamptz'), { until: '2026-12-31T12:00:00.000Z' }, at('2026-12-31T12:00:00.001Z'), 'UTC')).toBe(false);
    expect(stillValid(answers('date'), { until: null }, at('2099-01-01T00:00:00.000Z'), 'UTC')).toBe(true);
    expect(stillValid(answers('date'), { until: 'soon' }, at('2026-01-01T00:00:00.000Z'), 'UTC')).toBe(false);
  });
});

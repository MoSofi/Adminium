// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import { todayIn } from './SettingsPanelFill.js';

describe('today, as an add-on’s own settings control is told it', () => {
  it('is the day where the business is, not where the browser is', () => {
    const late = new Date('2026-12-31T23:30:00Z');
    expect(todayIn('Europe/Berlin', late)).toBe('2027-01-01');
    expect(todayIn('America/New_York', late)).toBe('2026-12-31');
    expect(todayIn(undefined, late)).toBe('2026-12-31');
  });
});

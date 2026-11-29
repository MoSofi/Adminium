// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { aaFailures, applyTokens, contrast, deriveTheme, mix, resolveTokens, tokenValueProblem, untilItReads } from '../src/tokens.js';
import { FERNLIGHT } from './fixtures/fernlight.js';

describe('tokens', () => {
  it('measures contrast as WCAG does', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });
  it('mixes as color-mix in srgb does', () => {
    expect(mix('#000000', '#ffffff', 50)).toBe('#808080');
  });
  it('derives the chips and the focus ring', () => {
    const d = deriveTheme({ '--pos': '#1c6a43', '--surface': '#fbf8f1', '--accent': '#1f4b36' });
    expect(d['--pos-soft']).toBe(mix('#1c6a43', '#fbf8f1', 12));
    expect(d['--focus-ring']).toBe('#1f4b36');
  });
  it('holds Fernlight at AA in both themes', () => {
    expect(aaFailures(resolveTokens(FERNLIGHT.tokens))).toEqual([]);
  });
  it('reads shadows with unitless 0 and caps them', () => {
    expect(tokenValueProblem('--shadow', '0 1px 2px var(--shadow-color)')).toBeNull();
    expect(tokenValueProblem('--shadow', 'inset 0 0 4px 1px var(--shadow-color)')).toBeNull();
    expect(tokenValueProblem('--shadow', '0 40px 2px var(--shadow-color)')).toContain('at most 32px');
    expect(tokenValueProblem('--shadow', '0 1px 99px var(--shadow-color)')).toContain('blur at most');
    expect(tokenValueProblem('--shadow', '0 1px 2px red')).not.toBeNull();
    expect(tokenValueProblem('--shadow', 'none')).toBeNull();
  });
  it('moves an owner colour until it reads, and says so', () => {
    expect(contrast(untilItReads('#bbbbbb', '#ffffff', 4.5), '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(untilItReads('#000000', '#ffffff', 4.5)).toBe('#000000');
    const base = resolveTokens(FERNLIGHT.tokens);
    const { tokens, moved } = applyTokens({ base, owner: { light: { '--fg-muted': '#cccccc' }, dark: {} } });
    expect(moved).toHaveLength(1);
    expect(moved[0]).toMatchObject({ theme: 'light', token: '--fg-muted', from: '#cccccc' });
    expect(contrast(tokens.light['--fg-muted'] ?? '', tokens.light['--surface-3'] ?? '')).toBeGreaterThanOrEqual(4.5);
  });
});

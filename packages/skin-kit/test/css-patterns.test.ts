// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { patternProblem, valueProblem } from '../src/css.js';

const ctx = { container: 'shop', appColors: ['--accent-soft'] };
const value = (property: string, v: string) => valueProblem(property, v, ctx, '.a');

describe('kit 1.2 patterns', () => {
  it('keeps token-only gradients', () => {
    for (const v of [
      'linear-gradient(90deg, var(--surface) 0 50%, var(--surface-2) 50% 100%)',
      'repeating-linear-gradient(45deg, var(--border) 0 2px, transparent 2px 12px)',
      'radial-gradient(circle at center, var(--accent-soft) 0 3px, transparent 4px)',
      'linear-gradient(to bottom, color-mix(in srgb, var(--accent) 20%, var(--bg)), var(--bg)), radial-gradient(var(--fg) 1px, transparent 1px)',
      'none',
    ]) expect(patternProblem(v, ctx), v).toBeNull();
    expect(value('background-image', 'linear-gradient(var(--bg), var(--surface))')).toBeNull();
    expect(value('background-size', '12px 12px')).toBeNull();
    expect(value('background-repeat', 'repeat-x')).toBeNull();
  });

  it('refuses literal colours, pictures, too many layers or stops', () => {
    expect(patternProblem('linear-gradient(red, blue)', ctx)).toContain('not a value a pattern may hold');
    expect(patternProblem('linear-gradient(#ff0000, var(--bg))', ctx)).not.toBeNull();
    expect(value('background-image', 'url(https://x.example/a.png)')).toContain('may not load');
    expect(value('background-image', 'image-set("a.png" 1x)')).toContain('may not load');
    expect(patternProblem('conic-gradient(var(--bg), var(--fg))', ctx)).toContain('a pattern is made of');
    expect(patternProblem('linear-gradient(var(--bg))', ctx)).toBe('a gradient needs two colour stops');
    expect(patternProblem('linear-gradient(var(--app-secret), var(--bg))', ctx)).toContain('is not a colour token');
    expect(patternProblem('linear-gradient(color-mix(in hsl, var(--bg), var(--fg)), var(--bg))', ctx)).toContain('color-mix()');
    const five = Array.from({ length: 5 }, () => 'linear-gradient(var(--bg), var(--fg))').join(', ');
    expect(patternProblem(five, ctx)).toContain('at most 4 layers');
    const stops = Array.from({ length: 13 }, () => 'var(--bg)').join(', ');
    expect(patternProblem(`linear-gradient(${stops})`, ctx)).toContain('at most 12 colour stops');
    expect(patternProblem('linear-gradient(var(--bg) 0 99999px, var(--fg))', ctx)).toContain('at most 4000px');
  });

  it('softens with opacity, never hides', () => {
    expect(value('opacity', '0.6')).toBeNull();
    expect(value('opacity', '80%')).toBeNull();
    expect(value('opacity', '1')).toBeNull();
    expect(value('opacity', '0.5')).toBe('opacity is 0.6 to 1');
    expect(value('opacity', '0')).toBe('opacity is 0.6 to 1');
  });

  it('caps repeats and lengths, the layout bombs', () => {
    expect(value('grid-template-columns', 'repeat(99999, 1px)')).toBe('repeat() repeats at most 24 times');
    expect(value('grid-template-columns', 'repeat(4, 1fr)')).toBeNull();
    expect(value('min-height', '1e7px')).toBe('a length is at most 4000px');
    expect(value('min-height', '500vh')).toBe('a length is at most 400vh');
    expect(value('min-height', '100vh')).toBeNull();
    expect(value('padding', '4001px')).toBe('a length is at most 4000px');
  });
});

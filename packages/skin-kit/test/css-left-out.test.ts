// SPDX-License-Identifier: MIT
// @vitest-environment happy-dom
/**
 * What the CSS filter leaves out of a skin is said, never lost: the page that
 * wears the skin keeps the list on its document, and the look check run in
 * that page (the Designer's preview) lists each rule as a must-fix. A width
 * in rem or em is read at 16px; a selector or property the kit never keeps
 * says what to write instead.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { conditionInPixels, selectorHint } from '../src/css.js';
import { SKIN_LEFT_OUT } from '../src/loader.js';
import { renderedProblems } from '../src/rendered.js';

afterEach(() => {
  delete (document as unknown as Record<symbol, unknown>)[SKIN_LEFT_OUT];
});

describe('CSS left out of a skin', () => {
  it('is listed by the look check as a must-fix, with the filter\'s reason', () => {
    (document as unknown as Record<symbol, unknown>)[SKIN_LEFT_OUT] = [{ slot: 'header', where: '@container shop (max-width: 40vw)', reason: 'a container query asks shop for its width only' }, { slot: 'footer', where: '.f', property: 'clip-path', reason: 'clip-path is not kept' }];
    const found = renderedProblems(document, 'private').filter((f) => f.code === 'css-left-out');
    expect(found.map((f) => [f.level, f.where])).toEqual([
      ['must-fix', 'css › slot header › @container shop (max-width: 40vw)'],
      ['must-fix', 'css › slot footer › .f › clip-path'],
    ]);
    expect(found[1]?.words).toContain('clip-path is not kept');
  });

  it('says nothing when the page wears no skin, or the filter kept everything', () => {
    expect(renderedProblems(document, 'private').some((f) => f.code === 'css-left-out')).toBe(false);
    (document as unknown as Record<symbol, unknown>)[SKIN_LEFT_OUT] = [];
    expect(renderedProblems(document, 'private').some((f) => f.code === 'css-left-out')).toBe(false);
  });

  it('reads a width in rem or em at 16px', () => {
    expect(conditionInPixels('(max-width: 40rem)')).toBe('(max-width: 640px)');
    expect(conditionInPixels('(min-width: 64em) and (max-width: 90.5rem)')).toBe('(min-width: 1024px) and (max-width: 1448px)');
    expect(conditionInPixels('(max-width: 899px)')).toBe('(max-width: 899px)');
  });

  it('says what to write instead of a selector the kit never keeps', () => {
    expect(selectorHint('.a:visited')).toContain('never kept');
    expect(selectorHint('.a:lang(ar)')).toContain('logical properties');
    expect(selectorHint('body .a')).toBe('a selector reaches outside the skin\'s own classes');
  });
});

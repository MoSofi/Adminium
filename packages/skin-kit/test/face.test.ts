// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { faceList, sameFace } from '../src/face.js';
import * as dom from '../src/testing-dom.js';

describe('sameFace', () => {
  it('reads a computed face as the token that set it, however the browser spells it', () => {
    expect(sameFace('Inter, system-ui, sans-serif', '"Inter", system-ui, sans-serif')).toBe(true);
    expect(sameFace('"Source Serif 4", Georgia, serif', "'Source  Serif 4',georgia,SERIF")).toBe(true);
    expect(faceList(`"A, B", c`)).toEqual(['a, b', 'c']);
  });
  it('tells another face, or the same in another order, apart', () => {
    expect(sameFace('Inter, sans-serif', 'Roboto, sans-serif')).toBe(false);
    expect(sameFace('Inter, sans-serif', 'sans-serif, Inter')).toBe(false);
    expect(sameFace('Inter', 'Inter, sans-serif')).toBe(false);
  });
  it('is in the DOM entry with the page checks', () => {
    expect(Object.keys(dom).sort()).toEqual(['LARGE_TEXT_PX', 'MIN_TEXT_PX', 'contractButtonProblems', 'coveredWords', 'faceList', 'hiddenWhy', 'inlineTokenProblems', 'ownContrast', 'paints', 'readBuiltInSkin', 'renderedProblems', 'rulesScreenProblems', 'sameFace']);
  });
});

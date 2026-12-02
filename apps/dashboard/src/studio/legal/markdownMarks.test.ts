// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The editor toolbar's marks, and that each one is read back by the apps' own
 * reader as the block it stands for (so the toolbar never offers a mark the
 * pages would show as typed).
 */
import { parse } from '@adminium/legal-kit';
import { describe, expect, it } from 'vitest';

import { MARKS, applyMark } from './markdownMarks.js';

describe('applyMark', () => {
  it('offers the small Markdown’s marks only', () => {
    expect(MARKS).toEqual(['heading', 'bullet', 'numbered', 'link']);
  });

  it('makes the line the cursor is on a heading, and takes it off again', () => {
    const text = 'Intro\nPrices\nMore';
    const on = applyMark(text, 8, 8, 'heading', 'Link text');
    expect(on.text).toBe('Intro\n## Prices\nMore');
    expect(parse(on.text)[1]).toEqual({ kind: 'heading', level: 2, text: 'Prices' });
    const off = applyMark(on.text, on.start, on.end, 'heading', 'Link text');
    expect(off.text).toBe(text);
  });

  it('makes every selected line a list item, numbered in order', () => {
    const text = 'one\ntwo\nthree';
    const bullets = applyMark(text, 0, text.length, 'bullet', 'Link text');
    expect(bullets.text).toBe('- one\n- two\n- three');
    expect(parse(bullets.text)).toEqual([{ kind: 'list', ordered: false, items: [[{ kind: 'text', text: 'one' }], [{ kind: 'text', text: 'two' }], [{ kind: 'text', text: 'three' }]] }]);
    const numbered = applyMark(bullets.text, 0, bullets.text.length, 'numbered', 'Link text');
    expect(numbered.text).toBe('1. one\n2. two\n3. three');
    expect(parse(numbered.text)[0]).toMatchObject({ kind: 'list', ordered: true });
  });

  it('wraps the selected words in a link and selects its address', () => {
    const text = 'Write to us today';
    const edit = applyMark(text, 9, 11, 'link', 'Link text');
    expect(edit.text).toBe('Write to [us](https://) today');
    expect(edit.text.slice(edit.start, edit.end)).toBe('https://');
    const empty = applyMark('', 0, 0, 'link', 'Link text');
    expect(empty.text).toBe('[Link text](https://)');
  });

  it('keeps an empty line between list items as it was', () => {
    const edit = applyMark('a\n\nb', 0, 4, 'bullet', 'Link text');
    expect(edit.text).toBe('- a\n\n- b');
  });
});

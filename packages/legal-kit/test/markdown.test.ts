// SPDX-License-Identifier: MIT
/**
 * THE LEGAL TEXTS' SMALL MARKDOWN. Headings, paragraphs, lists and links,
 * read into blocks a page draws as text (a `<` typed is a `<` drawn); a link
 * goes out only to a web, e-mail or phone address; a text cut into numbered
 * parts at its headings. The cases Maker Shop's own copy was proved with,
 * and the edges around them.
 */
import { describe, expect, it } from 'vitest';

import { inline, parse, sectionsOf, TOC_FROM, written } from '../src/index.js';

describe('the small Markdown', () => {
  it('reads headings, paragraphs with their line breaks, and lists of both kinds', () => {
    expect(parse('# Making\nEvery piece\nis made to order.\n\n## Delivery\n- Tracked\n- Within two days\n\n1. Ask\n2. Wait')).toEqual([
      { kind: 'heading', level: 1, text: 'Making' },
      { kind: 'para', text: [{ kind: 'text', text: 'Every piece\nis made to order.' }] },
      { kind: 'heading', level: 2, text: 'Delivery' },
      { kind: 'list', ordered: false, items: [[{ kind: 'text', text: 'Tracked' }], [{ kind: 'text', text: 'Within two days' }]] },
      { kind: 'list', ordered: true, items: [[{ kind: 'text', text: 'Ask' }], [{ kind: 'text', text: 'Wait' }]] },
    ]);
  });

  it('keeps what is typed as text: no HTML is ever read from it', () => {
    expect(parse('<b>bold</b> & <script>')).toEqual([{ kind: 'para', text: [{ kind: 'text', text: '<b>bold</b> & <script>' }] }]);
  });

  it('links only to web, e-mail and phone addresses; any other is written out', () => {
    expect(inline('See [the form](https://example.com/f) or [mail](mailto:a@b.c).')).toEqual([
      { kind: 'text', text: 'See ' },
      { kind: 'link', text: 'the form', href: 'https://example.com/f' },
      { kind: 'text', text: ' or ' },
      { kind: 'link', text: 'mail', href: 'mailto:a@b.c' },
      { kind: 'text', text: '.' },
    ]);
    expect(inline('[click](javascript:alert)')).toEqual([{ kind: 'text', text: 'click (javascript:alert)' }]);
    // An address never holds a bracket, so this one is no link shape at all and stays as typed.
    expect(inline('[click](javascript:alert(1))')).toEqual([{ kind: 'text', text: '[click](javascript:alert(1))' }]);
  });

  it('cuts a text into numbered parts at its first two levels of heading, what comes first unnumbered', () => {
    const parts = sectionsOf(parse('Intro.\n\n# One\nA.\n\n### Inside\nB.\n\n## Two\nC.'), 't');
    expect(parts.map((p) => [p.id, p.n, p.heading, p.blocks.length])).toEqual([
      ['t-0', null, null, 1],
      ['t-1', 1, 'One', 3],
      ['t-2', 2, 'Two', 1],
    ]);
    expect(TOC_FROM).toBe(5);
    expect([written('  \n'), written(null), written('x')]).toEqual([false, false, true]);
  });
});

describe('the small Markdown, at its edges', () => {
  it('reads Windows line endings, closing hashes and nothing at all', () => {
    expect(parse('## Delivery ##\r\nFast.\r\n')).toEqual([
      { kind: 'heading', level: 2, text: 'Delivery' },
      { kind: 'para', text: [{ kind: 'text', text: 'Fast.' }] },
    ]);
    expect(parse(null)).toEqual([]);
    expect(parse(undefined)).toEqual([]);
    expect(parse('#### Not a heading')).toEqual([{ kind: 'para', text: [{ kind: 'text', text: '#### Not a heading' }] }]);
  });

  it('carries an indented line on with its list item, and ends a list at a plain line', () => {
    expect(parse('- One\n  more\n- Two\nAfter')).toEqual([
      { kind: 'list', ordered: false, items: [[{ kind: 'text', text: 'One more' }], [{ kind: 'text', text: 'Two' }]] },
      { kind: 'para', text: [{ kind: 'text', text: 'After' }] },
    ]);
  });

  it('starts a new list when bullets turn to numbers, and after a paragraph', () => {
    expect(parse('Lead\n- a\n1) b').map((b) => b.kind)).toEqual(['para', 'list', 'list']);
  });

  it('links to phone numbers, and keeps text around a link as one run', () => {
    expect(inline('Call [us](tel:+49301234) now')).toEqual([
      { kind: 'text', text: 'Call ' },
      { kind: 'link', text: 'us', href: 'tel:+49301234' },
      { kind: 'text', text: ' now' },
    ]);
    expect(inline('[a](ftp://x) and [b](data:x)')).toEqual([{ kind: 'text', text: 'a (ftp://x) and b (data:x)' }]);
    expect(inline('')).toEqual([]);
  });
});

describe('hostile lines stay fast', () => {
  it('reads 50,000 opening brackets, and broken link shapes, in well under a second', () => {
    for (const line of ['['.repeat(50_000), '[\\]('.repeat(20_000), '[!](!'.repeat(20_000)]) {
      const started = performance.now();
      inline(line);
      expect(performance.now() - started).toBeLessThan(500);
    }
  });

  it('takes the inner link when words hold a bracket', () => {
    expect(inline('[a [b](https://x.example)')).toEqual([
      { kind: 'text', text: '[a ' },
      { kind: 'link', text: 'b', href: 'https://x.example' },
    ]);
  });
});

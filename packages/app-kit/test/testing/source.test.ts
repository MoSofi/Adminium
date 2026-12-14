// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import { lexSource, lineAt, withoutComments } from '../../src/testing/index.js';

describe('lexSource', () => {
  it('drops line and block comments, and keeps the length and the line breaks', () => {
    const source = 'const a = 1; // fetch(x)\n/* Date.now()\n */ const b = 2;';
    const out = withoutComments(source);
    expect(out.length).toBe(source.length);
    expect(out.split('\n').length).toBe(3);
    expect(out).not.toContain('fetch');
    expect(out).not.toContain('Date');
    expect(out).toContain('const b = 2;');
    expect(withoutComments('x(); /* never closed')).toBe('x();                ');
    expect(withoutComments('x(); // to the end')).toBe('x();              ');
  });

  it('reads a comment opener inside a string as text, so nothing after it goes blind', () => {
    const source = `const open = "/*"; import("https://tracker.example.net/x"); const close = '*/';`;
    expect(withoutComments(source)).toBe(source);
    expect(withoutComments("const u = 'https://a.example/b'; // gone")).toBe("const u = 'https://a.example/b';        ");
  });

  it('keeps an address after a scheme, which is not a line comment', () => {
    expect(withoutComments('<a href=https://x.example/y>')).toBe('<a href=https://x.example/y>');
  });

  it('reads template literals and their expressions, nested', () => {
    const source = 'const t = `a ${b ? `c ${d} /* e */` : "//"} f`; // g';
    expect(withoutComments(source)).toBe('const t = `a ${b ? `c ${d} /* e */` : "//"} f`;     ');
    const blank = lexSource('const t = `a ${ { k: 1 }.k } b`;', { strings: true });
    expect(blank).toBe('const t = `  ${ { k: 1 }.k }  `;');
    expect(withoutComments('const t = `open ${x')).toBe('const t = `open ${x');
    expect(withoutComments('const t = `never closed \\` still')).toBe('const t = `never closed \\` still');
  });

  it('reads regex literals as literals, and a division as code', () => {
    expect(withoutComments('const r = /\\/\\/ not a comment [/*]/g; x();')).toBe('const r = /\\/\\/ not a comment [/*]/g; x();');
    expect(withoutComments('const half = total / 2; // half')).toBe('const half = total / 2;        ');
    expect(withoutComments('if (ok) return /a/.test(s);')).toBe('if (ok) return /a/.test(s);');
    expect(withoutComments('const n = (a) / b / c;')).toBe('const n = (a) / b / c;');
    expect(withoutComments('x = y\n/ 2')).toBe('x = y\n/ 2');
    expect(lexSource('const r = /secret/;', { strings: true })).toBe('const r = /      /;');
    expect(withoutComments('const r = [/a/]; const s = /unclosed\n;')).toBe('const r = [/a/]; const s = /unclosed\n;');
  });

  it('blanks the inside of strings when asked, and keeps an unclosed one to its line end', () => {
    expect(lexSource(`const a = "it's"; const b = 'say "hi"';`, { strings: true })).toBe(
      `const a = "    "; const b = '        ';`,
    );
    expect(lexSource(`const a = "esc \\" quote"; b();`, { strings: true })).toBe(`const a = "            "; b();`);
    expect(lexSource("<p>Don't</p>\nfetch();", { strings: true })).toBe("<p>Don'     \nfetch();");
  });

  it('counts lines from one', () => {
    expect(lineAt('a\nb\nc', 0)).toBe(1);
    expect(lineAt('a\nb\nc', 4)).toBe(3);
  });
});

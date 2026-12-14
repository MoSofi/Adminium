// SPDX-License-Identifier: MIT
/**
 * A source's code with its comments gone, read by a small lexer.
 *
 * The source checks in this kit grep code, and the comments that explain each
 * rule quote the very thing it forbids. Two regexes (`/* … *\/` and `// …`)
 * are not enough: a comment opener inside a string would swallow the code up
 * to the next closer, real imports included, and every check after it would
 * go blind. So strings, template literals and regex literals are read as what
 * they are. Line breaks are kept, so a finding's line number is the file's.
 */

const REGEX_AFTER_WORD = new Set([
  'return',
  'typeof',
  'case',
  'do',
  'else',
  'in',
  'of',
  'new',
  'delete',
  'void',
  'throw',
  'instanceof',
  'yield',
  'await',
]);

/** Every character but a line break, as a space. */
const spaces = (text: string): string => text.replace(/[^\n]/g, ' ');

export interface LexOptions {
  /** Blank the contents of strings, template text and regex literals too (their quotes stay). */
  strings?: boolean;
}

/**
 * The source with comments replaced by spaces, and with `strings: true` the
 * insides of every literal as well. Its length and line breaks are the source's.
 */
export function lexSource(source: string, options: LexOptions = {}): string {
  const blankLiterals = options.strings === true;
  const literal = (text: string): string => (blankLiterals ? spaces(text) : text);
  const n = source.length;
  let out = '';
  let i = 0;
  // Last significant character and word of code, to tell a regex from a division.
  let last = '';
  let word = '';
  // One entry per open `${`: the depth of `{` inside that expression.
  const frames: number[] = [];

  /** Reads template text from `i` (just past a backtick or a `}`), up to the closing backtick or a `${`. */
  const template = (): void => {
    let j = i;
    while (j < n) {
      const c = source[j];
      if (c === '\\') {
        j += 2;
        continue;
      }
      if (c === '`') {
        out += literal(source.slice(i, j)) + '`';
        i = j + 1;
        last = '`';
        word = '';
        return;
      }
      if (c === '$' && source[j + 1] === '{') {
        out += literal(source.slice(i, j)) + '${';
        i = j + 2;
        frames.push(0);
        last = '{';
        word = '';
        return;
      }
      j += 1;
    }
    out += literal(source.slice(i));
    i = n;
  };

  while (i < n) {
    const c = source[i] ?? '';
    const d = source[i + 1];
    if (c === '/' && d === '/' && source[i - 1] !== ':') {
      const end = source.indexOf('\n', i);
      const stop = end === -1 ? n : end;
      out += spaces(source.slice(i, stop));
      i = stop;
      continue;
    }
    if (c === '/' && d === '*') {
      const end = source.indexOf('*/', i + 2);
      const stop = end === -1 ? n : end + 2;
      out += spaces(source.slice(i, stop));
      i = stop;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && source[j] !== c && source[j] !== '\n') j += source[j] === '\\' ? 2 : 1;
      const closed = source[j] === c;
      out += c + literal(source.slice(i + 1, Math.min(j, n))) + (closed ? c : '');
      i = closed ? j + 1 : Math.min(j, n);
      last = c;
      word = '';
      continue;
    }
    if (c === '`') {
      out += '`';
      i += 1;
      template();
      continue;
    }
    if (c === '/' && (last === '' || /[(,=:[!&|?{};+\-*%<>~^]/.test(last) || REGEX_AFTER_WORD.has(word))) {
      let j = i + 1;
      let inClass = false;
      while (j < n && source[j] !== '\n') {
        const r = source[j];
        if (r === '\\') {
          j += 2;
          continue;
        }
        if (r === '[') inClass = true;
        else if (r === ']') inClass = false;
        else if (r === '/' && !inClass) break;
        j += 1;
      }
      if (source[j] === '/') {
        out += '/' + literal(source.slice(i + 1, j)) + '/';
        i = j + 1;
        last = '/';
        word = 'regex';
        continue;
      }
    }
    if (frames.length > 0) {
      const top = frames.length - 1;
      if (c === '{') frames[top] = (frames[top] ?? 0) + 1;
      if (c === '}') {
        if (frames[top] === 0) {
          frames.pop();
          out += '}';
          i += 1;
          template();
          continue;
        }
        frames[top] = (frames[top] ?? 1) - 1;
      }
    }
    out += c;
    i += 1;
    if (/[A-Za-z0-9_$]/.test(c)) {
      word = /[A-Za-z0-9_$]/.test(source[i - 2] ?? '') ? word + c : c;
      last = c;
    } else if (!/\s/.test(c)) {
      last = c;
      word = '';
    }
  }
  return out;
}

/** The source with its comments gone; strings, templates and regexes kept. */
export const withoutComments = (source: string): string => lexSource(source);

/** The line (1-based) an offset of a source is on. */
export const lineAt = (source: string, offset: number): number => source.slice(0, offset).split('\n').length;

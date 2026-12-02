// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The editor toolbar's marks: only what the legal texts' small Markdown
 * reads (`@adminium/legal-kit`'s `parse`): a heading, a bulleted list, a
 * numbered list and a link. Bold is not among them, because the reader
 * would show its stars as typed.
 *
 * Each mark acts on the lines (or the words) the cursor is on, as a word
 * processor's buttons do, and hands back where the selection goes next.
 */

export type Mark = 'heading' | 'bullet' | 'numbered' | 'link';
export const MARKS: readonly Mark[] = ['heading', 'bullet', 'numbered', 'link'];

export interface Edit {
  text: string;
  start: number;
  end: number;
}

const HEADING = /^#{1,3}\s+/;
const BULLET = /^\s*[-*]\s+/;
const NUMBERED = /^\s*\d{1,3}[.)]\s+/;

/** The whole lines the selection touches: where they start and end. */
function linesOf(text: string, start: number, end: number): { from: number; to: number } {
  const from = text.lastIndexOf('\n', start - 1) + 1;
  const after = text.indexOf('\n', end > start && text[end - 1] === '\n' ? end - 1 : end);
  return { from, to: after < 0 ? text.length : after };
}

/** Put `prefix(i)` before each selected line, or take the mark off when every line has it already. */
function prefixLines(text: string, start: number, end: number, has: RegExp, prefix: (index: number) => string): Edit {
  const { from, to } = linesOf(text, start, end);
  const lines = text.slice(from, to).split('\n');
  const off = lines.every((line) => line.trim() === '' || has.test(line));
  const marked = lines.map((line, index) => {
    const bare = line.replace(HEADING, '').replace(BULLET, '').replace(NUMBERED, '');
    if (off) return bare;
    return line.trim() === '' && lines.length > 1 ? line : `${prefix(index)}${bare}`;
  });
  const middle = marked.join('\n');
  return { text: text.slice(0, from) + middle + text.slice(to), start: from, end: from + middle.length };
}

/**
 * Apply one mark to `text` with the selection `start…end`. A link wraps the
 * selected words (or `words` when nothing is selected) and selects its
 * address, so the next keystroke types it.
 */
export function applyMark(text: string, start: number, end: number, mark: Mark, words: string): Edit {
  const lo = Math.max(0, Math.min(start, end, text.length));
  const hi = Math.max(lo, Math.min(Math.max(start, end), text.length));
  switch (mark) {
    case 'heading':
      return prefixLines(text, lo, hi, HEADING, () => '## ');
    case 'bullet':
      return prefixLines(text, lo, hi, BULLET, () => '- ');
    case 'numbered':
      return prefixLines(text, lo, hi, NUMBERED, (index) => `${String(index + 1)}. `);
    case 'link': {
      const label = text.slice(lo, hi).replace(/\s+/g, ' ').trim() || words;
      const address = 'https://';
      const inserted = `[${label}](${address})`;
      const at = lo + label.length + 3;
      return { text: text.slice(0, lo) + inserted + text.slice(hi), start: at, end: at + address.length };
    }
  }
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE NEW WORDS OF A REPLY: the text above what it quotes.
 *
 * Mail clients quote the mail they answer below the answer, under a line that
 * says whose mail it was, in the writer's own language. That line is found,
 * in this order:
 *   1. OUR OWN MARKER, a line holding `##- … -##` that our mail carries above
 *      its text ({@link REPLY_MARKER_OPEN}). A reply's quote of it is cut at
 *      the quote's start, its attribution line included;
 *   2. an attribution line ("On … wrote:") in any of the eight languages,
 *      as Gmail, Outlook, Apple Mail and Thunderbird write it, also when a
 *      client wraps it over two or three lines. It counts only when the next
 *      line with words is quoted (`> `), so a sentence of the customer's own
 *      ("On Monday my husband wrote:") is never taken for one;
 *   3. a separator ("-----Original Message-----") in any of them;
 *   4. an Outlook header block: a `From:` line and at least two more of
 *      `Sent:`, `To:`, `Cc:`, `Subject:` right under it, in any of them.
 * Otherwise only a block of quoted lines at the very end is cut: quoted lines
 * between the customer's own (an answer typed into the quote) are kept.
 *
 * Nothing is ever lost. The whole text is stored beside the reply, and a
 * reply that would be empty (an answer typed below the quote) is the whole
 * text. A forwarded mail ("---------- Forwarded message ---------") is not a
 * quote: what it carries is what the customer is asking about, so it stays.
 */

/** Our marker's ends. Outbound mail writes a line `##- <words in the mail's language> -##` above its text. */
export const REPLY_MARKER_OPEN = '##-';
export const REPLY_MARKER_CLOSE = '-##';

/** What the cut was made at. */
export type TrimCut = 'marker' | 'attribution' | 'separator' | 'header-block' | 'quote';

export interface Trimmed {
  /** The new words, or the whole text when nothing could be cut. */
  reply: string;
  cut: TrimCut | null;
}

/** A line as the customer's client quoted it: `> `, `>> `, `> > `. */
const QUOTED = /^\s*>/u;
/** Quote marks and the space after them taken off. */
const unquote = (line: string): string => line.replace(/^(\s*>)+\s?/u, '');

/** A digit in any of our scripts, or an address: what a real attribution line always has (a date, a time, a sender). */
const DATED = /[0-9٠-٩۰-۹@<]/u;

/**
 * Attribution lines, by language. Each is matched against one line, or two or
 * three joined by a space, with quote marks, direction marks and spare spaces
 * taken off.
 */
const ATTRIBUTION: readonly RegExp[] = [
  // Czech, Thunderbird's own start.
  /^Dne\s.{4,400}\snapsal(?:a|\(a\))?:$/iu,
  // English: Gmail, Apple Mail, Thunderbird ("On 12 Dec 2026, at 10:02, Hearth <…> wrote:").
  /^On\s.{4,400}\swrote:$/iu,
  /^.{1,300}\swrote:$/iu,
  // German: "Am 12.12.2026 um 10:02 schrieb Hearth <…>:".
  /^Am\s.{4,400}\sschrieb\s.{1,300}:$/iu,
  /^.{1,300}\sschrieb:$/iu,
  // French: "Le 12 déc. 2026 à 10:02, Hearth <…> a écrit :".
  /^Le\s.{4,400}\sa\sécrit\s?:$/iu,
  /^.{1,300}\sa\sécrit\s?:$/iu,
  // Czech: "Dne 12. 12. 2026 v 10:02 Hearth napsal(a):", Gmail's "… odesílatel Hearth <…> napsal:".
  /^.{4,400}\snapsal(?:a|\(a\))?:$/iu,
  // Danish: "Den 12. dec. 2026 kl. 10.02 skrev Hearth <…>:".
  /^.{4,400}\sskrev\s.{1,300}:$/iu,
  /^.{1,300}\sskrev:$/iu,
  // Arabic: "في ١٢ ديسمبر ٢٠٢٦ في ١٠:٠٢ ص، كتب Hearth <…>:".
  /^.{0,400}كتب.{0,300}:$/u,
  // Chinese, simplified and traditional: "… 于2026年12月12日 10:02写道：", "… 於 2026年12月12日 寫道：".
  /^.{1,400}(?:写道|寫道)\s?[:：]$/u,
];

const SEPARATOR =
  /^-{2,}\s*(?:original message|ursprüngliche nachricht|message d'origine|původní zpráva|oprindelig meddelelse|الرسالة الأصلية|原始邮件|原始郵件|原始邮件信息)\s*-{2,}$/iu;

/** The labels of an Outlook header block, by language. */
const FROM_LABEL = /^\*?(?:from|von|de|od|fra|من|发件人|寄件者|寄件人)\s?[:：]/iu;
const BLOCK_LABEL =
  /^\*?(?:sent|date|to|cc|subject|gesendet|datum|an|betreff|envoyé|date|à|objet|odesláno|komu|kopie|předmět|sendt|dato|til|emne|تم الإرسال|التاريخ|إلى|نسخة|الموضوع|发送时间|日期|收件人|抄送|主题|寄件日期|收件者|副本|主旨)\s?[:：]/iu;

/** The attributions that open with a word of their own ("On", "Am", "Le", "Dne", "Den", "في"): a wrapped one is joined back to its first line. */
const ANCHORED = /^(?:On|Am|Le|Dne|Den)\s|^في\s/iu;

/** Direction marks and no-break spaces that clients put around a date or a name. */
const tidy = (line: string): string => line.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, '').replace(/[\u00a0\u202f]/gu, ' ').replace(/\s+/gu, ' ').trim();

function isAttribution(text: string): boolean {
  // Every one ends in a colon: a cheap test first, so a long text costs one look per line.
  if (text.length > 700 || !(text.endsWith(':') || text.endsWith('：')) || !DATED.test(text)) return false;
  return ATTRIBUTION.some((pattern) => pattern.test(text));
}

function nextWordsQuoted(lines: readonly string[], after: number): boolean {
  for (let at = after; at < lines.length; at += 1) {
    if (lines[at]!.trim() === '') continue;
    return QUOTED.test(lines[at]!);
  }
  return false;
}

/** Lines `from`..`to` as one attribution candidate, or null when one of them is empty. */
function windowOf(lines: readonly string[], from: number, to: number): string | null {
  const parts: string[] = [];
  for (let at = from; at <= to; at += 1) {
    const line = tidy(unquote(lines[at]!));
    if (line === '') return null;
    parts.push(line);
  }
  return parts.join(' ');
}

/**
 * Where an attribution that ends on line `end` starts, or -1. The smallest
 * window that reads as one wins, so a line of the customer's own above it is
 * never swallowed; it grows to two or three lines only into a line that opens
 * an attribution ("On …"), which is how a client wraps a long one.
 */
function attributionEndingAt(lines: readonly string[], end: number): number {
  if (!nextWordsQuoted(lines, end + 1)) return -1;
  let start = -1;
  for (let span = 0; span < 3 && end - span >= 0; span += 1) {
    const text = windowOf(lines, end - span, end);
    if (text === null) break;
    if (start < 0 ? isAttribution(text) : ANCHORED.test(text) && isAttribution(text)) start = end - span;
  }
  return start;
}

function headerBlockAt(lines: readonly string[], at: number): boolean {
  if (!FROM_LABEL.test(tidy(lines[at]!))) return false;
  let labels = 0;
  for (let next = at + 1; next < lines.length && next <= at + 6; next += 1) {
    const line = tidy(lines[next]!);
    if (line === '') break;
    if (BLOCK_LABEL.test(line)) labels += 1;
  }
  return labels >= 2;
}

const hasWords = (lines: readonly string[], end: number): boolean => lines.slice(0, end).some((line) => line.trim() !== '');

/** The line where the reply ends: above the quote that holds our marker, attribution included. */
function markerCut(lines: readonly string[]): number {
  const marker = lines.findIndex((line) => {
    const open = line.indexOf(REPLY_MARKER_OPEN);
    return open >= 0 && line.indexOf(REPLY_MARKER_CLOSE, open + REPLY_MARKER_OPEN.length) > open;
  });
  if (marker < 0) return -1;
  let start = marker;
  // Up through the quote it sits in…
  while (start > 0 && (QUOTED.test(lines[start - 1]!) || lines[start - 1]!.trim() === '')) start -= 1;
  // …and the attribution right above it, if there is one…
  let above = start - 1;
  while (above >= 0 && lines[above]!.trim() === '') above -= 1;
  if (above >= 0) {
    const attribution = attributionEndingAt(lines, above);
    if (attribution >= 0) return attribution;
  }
  // …or, where the client quotes without marks (Outlook), the header block or separator above our mail.
  for (let back = 1; back <= 8 && start - back >= 0; back += 1) {
    const at = start - back;
    if (headerBlockAt(lines, at) || SEPARATOR.test(tidy(lines[at]!))) return at;
  }
  return start;
}

/** The reply's new words (see the header). */
export function trimReply(text: string): Trimmed {
  const lines = text.split('\n');
  const keep = (end: number, cut: TrimCut): Trimmed | null => {
    if (!hasWords(lines, end)) return null;
    // The separator line Outlook draws above its block goes with it.
    let stop = end;
    while (stop > 0 && (lines[stop - 1]!.trim() === '' || /^[_\-=]{8,}$/u.test(lines[stop - 1]!.trim()))) stop -= 1;
    return { reply: lines.slice(0, stop).join('\n').replace(/\s+$/u, ''), cut };
  };

  const marker = markerCut(lines);
  if (marker >= 0) return keep(marker, 'marker') ?? { reply: text, cut: null };

  for (let at = 0; at < lines.length; at += 1) {
    const line = lines[at]!;
    if (QUOTED.test(line)) continue;
    const attribution = attributionEndingAt(lines, at);
    if (attribution >= 0) return keep(attribution, 'attribution') ?? { reply: text, cut: null };
    const tidied = tidy(line);
    if (SEPARATOR.test(tidied)) return keep(at, 'separator') ?? { reply: text, cut: null };
    if (headerBlockAt(lines, at)) return keep(at, 'header-block') ?? { reply: text, cut: null };
  }

  // A quote at the very end, and nothing of the customer's after it.
  let end = lines.length;
  while (end > 0 && lines[end - 1]!.trim() === '') end -= 1;
  let start = end;
  while (start > 0 && (QUOTED.test(lines[start - 1]!) || lines[start - 1]!.trim() === '')) start -= 1;
  if (start < end && start > 0) return keep(start, 'quote') ?? { reply: text, cut: null };
  return { reply: text, cut: null };
}

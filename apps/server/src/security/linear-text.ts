// SPDX-License-Identifier: MIT
/**
 * Small readings of a text a stranger may have sent, each in one pass over it.
 *
 * As patterns, `/0+$/` and `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` try every place a
 * run could start or split, which takes time by the square of the length: a
 * value of a million characters, well under the size of a request, held the
 * whole server for minutes.
 */

/** The text without the run of `char` it ends in. */
export function withoutTail(text: string, char: string): string {
  let end = text.length;
  while (end > 0 && text[end - 1] === char) end -= 1;
  return end === text.length ? text : text.slice(0, end);
}

/** Whether a text has the form of an e-mail address: one `@` with something before it, and after it a dot with something on either side; no space. */
export function hasAddressForm(text: string): boolean {
  if (/\s/.test(text)) return false;
  const at = text.indexOf('@');
  if (at <= 0 || text.indexOf('@', at + 1) !== -1) return false;
  const dot = text.indexOf('.', at + 2);
  return dot !== -1 && dot < text.length - 1;
}

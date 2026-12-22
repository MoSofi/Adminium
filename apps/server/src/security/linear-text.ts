// SPDX-License-Identifier: MIT
/** Small readings of a text, each in one pass over it, however long it is. */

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

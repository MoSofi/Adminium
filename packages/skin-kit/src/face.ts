// SPDX-License-Identifier: MIT
/**
 * TWO FONT FACES COMPARED AS A BROWSER MEANS THEM.
 *
 * A computed `font-family` is a list, and browsers spell it their own way:
 * Chrome drops the quotes of a one-word family (`"Inter"` reads `Inter`) and
 * keeps them on a family with a space, so a test comparing a computed face
 * with the token it came from (`--app-font-text`) must not compare strings.
 */

/** A `font-family` value as its families: unquoted, spaces collapsed, lower case (names are case-insensitive). */
export function faceList(value: string): string[] {
  const out: string[] = [];
  let current = '';
  let quote: string | null = null;
  for (const char of value) {
    if (quote !== null) {
      if (char === quote) quote = null;
      else current += char;
    } else if (char === '"' || char === "'") quote = char;
    else if (char === ',') {
      out.push(current);
      current = '';
    } else current += char;
  }
  out.push(current);
  return out.map((family) => family.trim().replace(/\s+/g, ' ').toLowerCase()).filter((family) => family !== '');
}

/** Whether two `font-family` values name the same families in the same order, however each is spelled. */
export function sameFace(a: string, b: string): boolean {
  const left = faceList(a);
  const right = faceList(b);
  return left.length === right.length && left.every((family, i) => family === right[i]);
}

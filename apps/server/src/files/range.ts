// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The one `Range` header this server answers: `bytes=<start>-<end>`, one
 * range, a suffix (`bytes=-500`, the last 500 bytes) included. A player asks
 * for a film piece by piece; a download resumes where it stopped.
 *
 * Several ranges at once (`bytes=0-1,5-6`) and any other unit read as no
 * range at all: the whole file is sent, which every client takes. A range
 * that starts at or past the file's end is `unsatisfiable`: the media routes
 * answer 416 with the file's size, as RFC 9110 says for a range not satisfiable, so a player
 * that guessed a length learns the real one instead of a whole film.
 */

export type RangeAsk = { kind: 'whole' } | { kind: 'part'; start: number; end: number } | { kind: 'unsatisfiable' };

/** What a `Range` header asks of a file of `size` bytes. */
export function readRange(header: string | undefined, size: number): RangeAsk {
  if (header === undefined) return { kind: 'whole' };
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (match === null) return { kind: 'whole' };
  const [, rawStart, rawEnd] = match;
  if (rawStart === '' && rawEnd === '') return { kind: 'whole' };
  if (rawStart === '') {
    // A suffix range: the LAST n bytes. Zero of them is no part of any file.
    const suffix = Number(rawEnd);
    if (!Number.isSafeInteger(suffix)) return { kind: 'whole' };
    if (suffix <= 0 || size === 0) return { kind: 'unsatisfiable' };
    return { kind: 'part', start: Math.max(size - suffix, 0), end: size - 1 };
  }
  const start = Number(rawStart);
  const end = rawEnd === '' ? size - 1 : Number(rawEnd);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return { kind: 'whole' };
  // Past the end before anything else: `bytes=<size>-` asks from the end on, and its open end is no reason to send it all.
  if (start >= size) return { kind: 'unsatisfiable' };
  if (start > end) return { kind: 'whole' };
  return { kind: 'part', start, end: Math.min(end, size - 1) };
}

/** A range to open, or null for the whole file (an unsatisfiable one included: the staff route sends it whole). */
export function parseRange(header: string | undefined, size: number): { start: number; end: number } | null {
  const ask = readRange(header, size);
  return ask.kind === 'part' ? { start: ask.start, end: ask.end } : null;
}

/** The `Content-Range` of a 416: the file's whole size, and no part of it. */
export function unsatisfiedRange(size: number): string {
  return `bytes */${String(size)}`;
}

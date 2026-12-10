// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DAY'S DIFFERENT VISITORS AS A SKETCH (plan 89 V4, N13): a HyperLogLog of {@link SKETCH_REGISTERS} registers.
 *
 * A visitor is never stored, nor their hash: each counted view adds a hash of their network and browser under the
 * install's salt of the day (`adminium_view_salts`, deleted when the day ends) to a register, and a register keeps only
 * the longest run of leading zeros it has seen. Two sketches merge by the larger of each register, so processes, a
 * restart and the things of one day add up to the union of their visitors, never a sum: a visitor who saw two pages
 * is one. The estimate is about 3 % off at this size (1.04 / √1024); the screen says "about".
 *
 * Stored as base64 text, one byte a register (a rank is at most 55): 1,368 characters.
 */

/** The registers: 2^10. */
export const SKETCH_BITS = 10;
export const SKETCH_REGISTERS = 1 << SKETCH_BITS;
/** The stored text's length. */
export const SKETCH_TEXT_LENGTH = Math.ceil(SKETCH_REGISTERS / 3) * 4;

/** A sketch: one rank a register. */
export type Sketch = Uint8Array;

export function emptySketch(): Sketch {
  return new Uint8Array(SKETCH_REGISTERS);
}

/** Adds a 64-bit hash (as 8 bytes, or more: the first 8 are read) to a sketch. */
export function addHash(sketch: Sketch, hash: Uint8Array): void {
  if (hash.length < 8) throw new Error('A sketch adds a hash of at least 8 bytes.');
  const index = ((hash[0]! << 2) | (hash[1]! >> 6)) & (SKETCH_REGISTERS - 1);
  // The rest: the 54 bits after the index; the rank is the place of the first 1 among them.
  let rank = 1;
  let found = false;
  for (let bit = SKETCH_BITS; bit < 64 && !found; bit += 1) {
    if ((hash[bit >> 3]! >> (7 - (bit & 7))) & 1) found = true;
    else rank += 1;
  }
  if (rank > sketch[index]!) sketch[index] = rank;
}

/** The larger of each register, into `into`. Answers whether `into` changed. */
export function mergeSketch(into: Sketch, from: Sketch): boolean {
  let changed = false;
  for (let i = 0; i < SKETCH_REGISTERS; i += 1) {
    if (from[i]! > into[i]!) {
      into[i] = from[i]!;
      changed = true;
    }
  }
  return changed;
}

/** About how many different hashes a sketch has seen. */
export function estimateSketch(sketch: Sketch): number {
  const m = SKETCH_REGISTERS;
  let sum = 0;
  let zeros = 0;
  for (let i = 0; i < m; i += 1) {
    sum += 2 ** -sketch[i]!;
    if (sketch[i] === 0) zeros += 1;
  }
  const alpha = 0.7213 / (1 + 1.079 / m);
  const raw = (alpha * m * m) / sum;
  // Few visitors: count the empty registers instead (linear counting).
  if (raw <= 2.5 * m && zeros > 0) return Math.round(m * Math.log(m / zeros));
  return Math.round(raw);
}

/** A sketch as stored. */
export function sketchText(sketch: Sketch): string {
  return Buffer.from(sketch).toString('base64');
}

/** A stored sketch, or null for text that is no sketch (an empty one is read as none). */
export function readSketch(text: string | null | undefined): Sketch | null {
  if (typeof text !== 'string' || text.length !== SKETCH_TEXT_LENGTH) return null;
  const bytes = Buffer.from(text, 'base64');
  if (bytes.length !== SKETCH_REGISTERS || bytes.some((rank) => rank > 64 - SKETCH_BITS + 1)) return null;
  return new Uint8Array(bytes);
}

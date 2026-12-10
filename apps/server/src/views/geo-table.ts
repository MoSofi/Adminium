// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The country table's file (plan 89 S1, N3): address ranges to countries,
 * built from DB-IP's "IP to Country Lite" (CC BY 4.0) by
 * `scripts/geo/build-country-table.mjs`, read by `geo.ts`.
 *
 * ONE FORMAT, CHECKED WHOLE. A header says what the file is, which month the
 * data is from, how much follows, and the CRC32 of all of it. A file that is
 * short, long, of another format or version, or whose CRC is wrong, is no
 * table at all: `decodeCountryTable` returns why, never a table that would
 * place visitors by what is left of it. No table means every visitor's
 * country is unknown, and unknown is decided as the strictest region (N3).
 *
 * Layout, big-endian:
 *
 *     0  8  magic "ADMCTRY1"
 *     8  2  format version (1)
 *    10  7  build month, ASCII "YYYY-MM"
 *    17  1  zero
 *    18  2  countries C
 *    20  4  IPv4 range starts N4
 *    24  4  IPv6 range starts N6
 *    28  4  CRC32 of everything from byte 32 on
 *    32     C × 2 bytes: country codes, ASCII
 *           N4 × 4: IPv4 starts, ascending
 *           N4 × 2: their country, an index into the codes; 0xFFFF none
 *           N6 × 8: IPv6 starts, the address's first 64 bits, ascending
 *           N6 × 2: their country, as above
 *
 * A range runs from its start to the next one's. Gaps between the source's
 * ranges are written as starts with no country, and neighbours of one
 * country are folded into one. IPv6 is kept to its first 64 bits: no
 * registry places a country finer than a /64.
 */
import { crc32 } from 'node:zlib';

export const COUNTRY_TABLE_MAGIC = 'ADMCTRY1';
export const COUNTRY_TABLE_VERSION = 1;
const HEADER = 32;
const NONE = 0xffff;

/** One range of the source: its first and last address, both in, and its country. */
export interface CountryRange {
  first: string;
  last: string;
  country: string;
}

/** A table read whole: its build month, and the country of an address. */
export interface CountryTable {
  month: string;
  /** Ranges kept, for the About screen and tests. */
  ranges: { v4: number; v6: number };
  /** The country of a public address, or null for one the table does not place. */
  lookup: (address: ParsedAddress) => string | null;
}

/** An address as numbers: IPv4 as one 32-bit number, IPv6 as a 128-bit one. */
export type ParsedAddress = { v: 4; n: number } | { v: 6; n: bigint };

/** An address in text, as a number; an IPv4-mapped IPv6 address is its IPv4 one. Null for anything else. */
export function parseAddress(text: string): ParsedAddress | null {
  const trimmed = text.trim();
  const v4 = parseV4(trimmed);
  if (v4 !== null) return { v: 4, n: v4 };
  const v6 = parseV6(trimmed);
  if (v6 === null) return null;
  // ::ffff:a.b.c.d — an IPv4 address written for an IPv6 socket.
  if (v6 >> 32n === 0xffffn) return { v: 4, n: Number(v6 & 0xffffffffn) };
  return { v: 6, n: v6 };
}

function parseV4(text: string): number | null {
  const parts = text.split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const part of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    n = n * 256 + octet;
  }
  return n;
}

function parseV6(text: string): bigint | null {
  // A zone (`fe80::1%en0`) names a link, never a public address.
  if (text.includes('%') || text.length > 45 || !/^[0-9a-fA-F:.]+$/.test(text)) return null;
  let head = text;
  let tail32: number | null = null;
  const lastColon = text.lastIndexOf(':');
  if (text.includes('.')) {
    tail32 = parseV4(text.slice(lastColon + 1));
    if (tail32 === null) return null;
    head = `${text.slice(0, lastColon + 1)}0:0`;
  }
  const halves = head.split('::');
  if (halves.length > 2) return null;
  const groups = (part: string) => (part === '' ? [] : part.split(':'));
  const left = groups(halves[0]!);
  const right = halves.length === 2 ? groups(halves[1]!) : [];
  const missing = 8 - left.length - right.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) return null;
  const all = [...left, ...Array.from({ length: halves.length === 2 ? missing : 0 }, () => '0'), ...right];
  let n = 0n;
  for (const group of all) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(group)) return null;
    n = (n << 16n) | BigInt(Number.parseInt(group, 16));
  }
  if (tail32 !== null) n = (n & ~0xffffffffn) | BigInt(tail32);
  return n;
}

/** IPv6's first 64 bits, the part the table keeps. */
const high64 = (n: bigint): bigint => n >> 64n;

/**
 * Build a table's bytes from the source's ranges. Ranges may come in any
 * order; ones that overlap are refused (a source that says two things of one
 * address is not one to place visitors by). Codes are two capital letters.
 */
export function encodeCountryTable(ranges: Iterable<CountryRange>, month: string): Uint8Array {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error(`The build month is "YYYY-MM", not "${month}".`);
  const v4: { start: bigint; end: bigint; country: string }[] = [];
  const v6: { start: bigint; end: bigint; country: string }[] = [];
  for (const range of ranges) {
    if (!/^[A-Z]{2}$/.test(range.country)) throw new Error(`"${range.country}" is not a country code (${range.first}–${range.last}).`);
    const first = parseAddress(range.first);
    const last = parseAddress(range.last);
    if (first === null || last === null || first.v !== last.v) throw new Error(`"${range.first}–${range.last}" is not a range of addresses.`);
    const [start, end] = [BigInt(first.n), BigInt(last.n)];
    if (end < start) throw new Error(`"${range.first}–${range.last}" ends before it starts.`);
    if (first.v === 4) v4.push({ start, end, country: range.country });
    // Kept to /64: a range ending inside a /64 ends with it.
    else v6.push({ start: high64(start), end: high64(end), country: range.country });
  }
  const codes = [...new Set([...v4, ...v6].map((range) => range.country))].sort();
  const index = new Map(codes.map((code, i) => [code, i]));
  const startsOf = (list: typeof v4, family: string) => {
    list.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
    const starts: { start: bigint; country: number }[] = [];
    let next = 0n; // the first address no range has reached yet
    for (const range of list) {
      const country = index.get(range.country)!;
      if (range.start < next) {
        // Kept to /64, two IPv6 ranges can meet inside one /64: anything else is an overlap.
        if (family !== 'IPv6' || range.start !== next - 1n) throw new Error(`Two ${family} ranges overlap at ${String(range.start)}.`);
        const held = starts[starts.length - 1]!; // the entry that covers that /64
        if (held.country !== country) {
          // Two countries in one /64: it is nobody's, and nobody's is decided as the strictest region.
          if (held.start === range.start) {
            held.country = NONE;
            if (starts[starts.length - 2]?.country === NONE) starts.pop();
          } else starts.push({ start: range.start, country: NONE });
          if (range.end > range.start) starts.push({ start: range.start + 1n, country });
        }
        if (range.end + 1n > next) next = range.end + 1n;
        continue;
      }
      if (range.start > next && starts.length > 0) starts.push({ start: next, country: NONE });
      const last = starts[starts.length - 1];
      if (last === undefined || last.country !== country) starts.push({ start: range.start, country });
      next = range.end + 1n;
    }
    // Past the last range: nobody's.
    const width = family === 'IPv4' ? 1n << 32n : 1n << 64n;
    if (starts.length > 0 && next < width) starts.push({ start: next, country: NONE });
    return starts;
  };
  const s4 = startsOf(v4, 'IPv4');
  const s6 = startsOf(v6, 'IPv6');
  const length = HEADER + codes.length * 2 + s4.length * 6 + s6.length * 10;
  const bytes = new Uint8Array(length);
  const view = new DataView(bytes.buffer);
  bytes.set(Buffer.from(COUNTRY_TABLE_MAGIC, 'ascii'), 0);
  view.setUint16(8, COUNTRY_TABLE_VERSION);
  bytes.set(Buffer.from(month, 'ascii'), 10);
  view.setUint16(18, codes.length);
  view.setUint32(20, s4.length);
  view.setUint32(24, s6.length);
  let at = HEADER;
  for (const code of codes) {
    bytes.set(Buffer.from(code, 'ascii'), at);
    at += 2;
  }
  for (const { start } of s4) {
    view.setUint32(at, Number(start));
    at += 4;
  }
  for (const { country } of s4) {
    view.setUint16(at, country);
    at += 2;
  }
  for (const { start } of s6) {
    view.setBigUint64(at, start);
    at += 8;
  }
  for (const { country } of s6) {
    view.setUint16(at, country);
    at += 2;
  }
  view.setUint32(28, crc32(bytes.subarray(HEADER)));
  return bytes;
}

/** Why a file is no table. */
export type CountryTableFault = 'empty' | 'not-a-table' | 'newer-format' | 'wrong-length' | 'damaged' | 'not-in-order';

/** A file's bytes as a table, or why it is none. Never throws. */
export function decodeCountryTable(bytes: Uint8Array): { table: CountryTable } | { fault: CountryTableFault } {
  if (bytes.length === 0) return { fault: 'empty' };
  if (bytes.length < HEADER || Buffer.from(bytes.subarray(0, 8)).toString('ascii') !== COUNTRY_TABLE_MAGIC) return { fault: 'not-a-table' };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint16(8) !== COUNTRY_TABLE_VERSION) return { fault: 'newer-format' };
  const month = Buffer.from(bytes.subarray(10, 17)).toString('ascii');
  const c = view.getUint16(18);
  const n4 = view.getUint32(20);
  const n6 = view.getUint32(24);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { fault: 'not-a-table' };
  if (bytes.length !== HEADER + c * 2 + n4 * 6 + n6 * 10) return { fault: 'wrong-length' };
  if (crc32(bytes.subarray(HEADER)) !== view.getUint32(28)) return { fault: 'damaged' };
  const codes: string[] = [];
  let at = HEADER;
  for (let i = 0; i < c; i += 1, at += 2) codes.push(Buffer.from(bytes.subarray(at, at + 2)).toString('ascii'));
  const starts4 = new Uint32Array(n4);
  for (let i = 0; i < n4; i += 1, at += 4) starts4[i] = view.getUint32(at);
  const country4 = new Uint16Array(n4);
  for (let i = 0; i < n4; i += 1, at += 2) country4[i] = view.getUint16(at);
  const starts6 = new BigUint64Array(n6);
  for (let i = 0; i < n6; i += 1, at += 8) starts6[i] = view.getBigUint64(at);
  const country6 = new Uint16Array(n6);
  for (let i = 0; i < n6; i += 1, at += 2) country6[i] = view.getUint16(at);
  // A CRC proves the bytes are the ones written, not that the writer sorted them: a search needs both.
  for (let i = 1; i < n4; i += 1) if (starts4[i]! <= starts4[i - 1]!) return { fault: 'not-in-order' };
  for (let i = 1; i < n6; i += 1) if (starts6[i]! <= starts6[i - 1]!) return { fault: 'not-in-order' };
  for (const list of [country4, country6]) for (const value of list) if (value !== NONE && value >= c) return { fault: 'not-a-table' };
  const find = <T extends number | bigint>(starts: ArrayLike<T>, countries: Uint16Array, key: T): string | null => {
    // The last start at or below the address.
    let lo = 0;
    let hi = starts.length - 1;
    let found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      if (starts[mid]! <= key) {
        found = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    if (found < 0) return null;
    const country = countries[found]!;
    return country === NONE ? null : (codes[country] ?? null);
  };
  return {
    table: {
      month,
      ranges: { v4: n4, v6: n6 },
      lookup: (address) => (address.v === 4 ? find(starts4, country4, address.n) : find(starts6, country6, high64(address.n))),
    },
  };
}

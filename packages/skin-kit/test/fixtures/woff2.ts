// SPDX-License-Identifier: MIT
/**
 * A woff2 made in the test: a `name` table, a `cmap` with the encodings asked
 * for, and any extra (empty) tables, in one Brotli stream. Enough for the
 * reader to judge, never a font a browser would draw.
 */
import { brotliCompressSync } from 'node:zlib';

export interface FakeFont {
  family?: string;
  /** Name ID 16, the typographic family. */
  typographic?: string;
  license?: string;
  licenseUrl?: string;
  encodings?: [number, number][];
  extraTables?: string[];
}

const OFL = 'This Font Software is licensed under the SIL Open Font License, Version 1.1.';

function utf16be(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    out.push(code >> 8, code & 0xff);
  }
  return out;
}

function u16(n: number): number[] {
  return [(n >> 8) & 0xff, n & 0xff];
}

function u32(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function nameTable(records: [number, string][]): Uint8Array {
  const storage: number[] = [];
  const recs: number[] = [];
  for (const [id, text] of records) {
    const bytes = utf16be(text);
    recs.push(...u16(3), ...u16(1), ...u16(0x0409), ...u16(id), ...u16(bytes.length), ...u16(storage.length));
    storage.push(...bytes);
  }
  return Uint8Array.from([...u16(0), ...u16(records.length), ...u16(6 + recs.length), ...recs, ...storage]);
}

function cmapTable(encodings: [number, number][]): Uint8Array {
  const header = [...u16(0), ...u16(encodings.length)];
  const subtableAt = 4 + encodings.length * 8;
  const recs = encodings.flatMap(([p, e]) => [...u16(p), ...u16(e), ...u32(subtableAt)]);
  // One format-0 subtable, shared: 262 bytes.
  const sub = [...u16(0), ...u16(262), ...u16(0), ...new Array<number>(256).fill(0)];
  return Uint8Array.from([...header, ...recs, ...sub]);
}

function base128(n: number): number[] {
  const out = [n & 0x7f];
  let rest = n >>> 7;
  while (rest > 0) {
    out.unshift((rest & 0x7f) | 0x80);
    rest >>>= 7;
  }
  return out;
}

const KNOWN: Readonly<Record<string, number>> = { cmap: 0, name: 5, 'OS/2': 6, CBDT: 32, CBLC: 33, COLR: 34, 'SVG ': 36, sbix: 37 };

/** A woff2 file holding the tables asked for. */
export function fakeWoff2(font: FakeFont = {}): Uint8Array {
  const records: [number, string][] = [];
  if (font.family !== undefined) records.push([1, font.family]);
  if (font.typographic !== undefined) records.push([16, font.typographic]);
  records.push([13, font.license ?? OFL]);
  if (font.licenseUrl !== undefined) records.push([14, font.licenseUrl]);
  const tables: [string, Uint8Array][] = [
    ['cmap', cmapTable(font.encodings ?? [[3, 1]])],
    ['name', nameTable(records)],
    ...(font.extraTables ?? []).map((tag): [string, Uint8Array] => [tag, Uint8Array.from([0, 1, 0, 0])]),
  ];
  const dir: number[] = [];
  for (const [tag, data] of tables) {
    const known = KNOWN[tag];
    if (known !== undefined) dir.push(known);
    else dir.push(0x3f, ...[...tag].map((c) => c.charCodeAt(0)));
    dir.push(...base128(data.length));
  }
  const stream = Buffer.concat(tables.map(([, d]) => Buffer.from(d)));
  const compressed = brotliCompressSync(stream);
  const header = [
    ...u32(0x774f4632), ...u32(0x00010000), ...u32(0), ...u16(tables.length), ...u16(0), ...u32(0), ...u32(compressed.length),
    ...u16(1), ...u16(0), ...u32(0), ...u32(0), ...u32(0), ...u32(0), ...u32(0),
  ];
  const out = Uint8Array.from([...header, ...dir, ...compressed]);
  return out;
}

export const OFL_TEXT = 'Copyright 2020 The Authors\n\nThis Font Software is licensed under the SIL Open Font License, Version 1.1.\n';

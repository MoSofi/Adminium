// SPDX-License-Identifier: MIT
/**
 * WHAT IS INSIDE A SKIN'S FONT FILE, read in Node.
 *
 * A face is checked by family name in `skin.json`, but the file is what a
 * shopper's browser draws with. This reads a woff2 the way a font tool does:
 * the header, the table directory and the one Brotli stream, then
 *
 *  - the `name` table: the family (IDs 16, else 1) and the licence
 *    description and address (IDs 13, 14);
 *  - the `cmap` encodings: a font mapped only as Symbol (3, 0) is an icon or
 *    symbol font;
 *  - colour and bitmap tables (`sbix`, `CBDT`, `CBLC`, `SVG `, `COLR`): a
 *    picture brought in as a font.
 *
 * Node only (it uses `node:zlib`); never part of the browser bundle.
 */
import { brotliDecompressSync } from 'node:zlib';

/** The tables a colour, bitmap or SVG font carries. */
export const PICTURE_TABLES = ['sbix', 'CBDT', 'CBLC', 'SVG ', 'COLR'] as const;

/** The 63 known table tags a woff2 directory names by index (WOFF2 § 4.1). */
const KNOWN_TAGS = [
  'cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT',
  'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH',
  'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar',
  'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill',
] as const;

export interface FontFileReport {
  /** The tags of every table, in the file's order. */
  tables: string[];
  /** Name ID 16 when present, else name ID 1. */
  family: string | null;
  /** Every family name the file states (IDs 1 and 16, all platforms), de-duplicated. */
  families: string[];
  /**
   * The family a face of the file belongs to: name ID 16 when present, else name ID 1 with a trailing weight or
   * style word taken off ("Archivo SemiBold" → "Archivo"), as a static cut of a variable font often names itself.
   */
  typographic: string | null;
  /** Name ID 13. */
  licenseText: string | null;
  /** Name ID 14. */
  licenseUrl: string | null;
  /** The licence the name table states is the SIL Open Font License. */
  ofl: boolean;
  /** The tables that make it a colour, bitmap or SVG font. */
  pictureTables: string[];
  /** Mapped only as Symbol (cmap 3,0), with no Unicode map: an icon or symbol font. */
  symbolOnly: boolean;
}

export class FontFileError extends Error {}

function readBase128(bytes: Uint8Array, at: number): [number, number] {
  let value = 0;
  for (let i = 0; i < 5; i++) {
    const byte = bytes[at + i];
    if (byte === undefined) throw new FontFileError('the table directory ends early');
    if (i === 0 && byte === 0x80) throw new FontFileError('the table directory has a padded number');
    if ((value & 0xfe000000) !== 0) throw new FontFileError('the table directory has a number too large');
    value = (value << 7) | (byte & 0x7f);
    if ((byte & 0x80) === 0) return [value >>> 0, at + i + 1];
  }
  throw new FontFileError('the table directory has a number too long');
}

interface Entry {
  tag: string;
  /** Bytes this table takes in the decompressed stream. */
  length: number;
}

/** The tables of a woff2, each as its bytes in the decompressed stream (transformed tables as they are). */
export function woff2Tables(file: Uint8Array): Map<string, Uint8Array> {
  if (file.length < 48) throw new FontFileError('it is too short to be a woff2 file');
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  if (view.getUint32(0) !== 0x774f4632) throw new FontFileError('it is not a woff2 file (the signature is wrong)');
  if (view.getUint32(4) === 0x74746366) throw new FontFileError('it is a font collection: a skin carries one face per file');
  const numTables = view.getUint16(12);
  const compressedLength = view.getUint32(20);
  if (numTables === 0 || numTables > 128) throw new FontFileError('its table count is out of range');
  let at = 48;
  const entries: Entry[] = [];
  for (let i = 0; i < numTables; i++) {
    const flags = file[at];
    if (flags === undefined) throw new FontFileError('the table directory ends early');
    at++;
    let tag: string;
    if ((flags & 0x3f) === 0x3f) {
      if (at + 4 > file.length) throw new FontFileError('the table directory ends early');
      tag = String.fromCharCode(file[at]!, file[at + 1]!, file[at + 2]!, file[at + 3]!);
      at += 4;
    } else {
      tag = KNOWN_TAGS[flags & 0x3f] ?? '????';
    }
    const version = (flags >> 6) & 0x03;
    const [origLength, next] = readBase128(file, at);
    at = next;
    // glyf and loca are transformed unless version 3; every other table only when its version is non-zero.
    const transformed = tag === 'glyf' || tag === 'loca' ? version !== 3 : version !== 0;
    let length = origLength;
    if (transformed) {
      const [transformLength, after] = readBase128(file, at);
      at = after;
      length = transformLength;
    }
    entries.push({ tag, length });
  }
  if (at + compressedLength > file.length) throw new FontFileError('its compressed data runs past the end of the file');
  let stream: Buffer;
  try {
    stream = brotliDecompressSync(file.subarray(at, at + compressedLength), { maxOutputLength: 64 * 1024 * 1024 });
  } catch {
    throw new FontFileError('its compressed data does not decompress');
  }
  const tables = new Map<string, Uint8Array>();
  let offset = 0;
  for (const entry of entries) {
    if (offset + entry.length > stream.length) throw new FontFileError(`its ${entry.tag.trim()} table runs past the data`);
    tables.set(entry.tag, stream.subarray(offset, offset + entry.length));
    offset += entry.length;
  }
  return tables;
}

const MAC_ROMAN_HIGH =
  'ÄÅÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü†°¢£§•¶ß®©™´¨≠ÆØ∞±≤≥¥µ∂∑∏π∫ªºΩæø¿¡¬√ƒ≈∆«»… ÀÃÕŒœ–—“”‘’÷◊ÿŸ⁄€‹›ﬁﬂ‡·‚„‰ÂÊÁËÈÍÎÏÌÓÔÒÚÛÙıˆ˜¯˘˙˚¸˝˛ˇ';

function decodeName(platform: number, bytes: Uint8Array): string {
  if (platform === 0 || platform === 3) {
    let out = '';
    for (let i = 0; i + 1 < bytes.length; i += 2) out += String.fromCharCode((bytes[i]! << 8) | bytes[i + 1]!);
    return out;
  }
  let out = '';
  for (const byte of bytes) out += byte < 0x80 ? String.fromCharCode(byte) : (MAC_ROMAN_HIGH[byte - 0x80] ?? '?');
  return out;
}

/** Every record of a `name` table, as `{ id, platform, text }`. */
export function nameRecords(table: Uint8Array): { id: number; platform: number; language: number; text: string }[] {
  if (table.length < 6) throw new FontFileError('its name table is too short');
  const view = new DataView(table.buffer, table.byteOffset, table.byteLength);
  const count = view.getUint16(2);
  const storage = view.getUint16(4);
  const out: { id: number; platform: number; language: number; text: string }[] = [];
  for (let i = 0; i < count; i++) {
    const at = 6 + i * 12;
    if (at + 12 > table.length) throw new FontFileError('its name table ends early');
    const platform = view.getUint16(at);
    const language = view.getUint16(at + 4);
    const id = view.getUint16(at + 6);
    const length = view.getUint16(at + 8);
    const offset = view.getUint16(at + 10);
    const start = storage + offset;
    if (start + length > table.length) throw new FontFileError('a name runs past its table');
    out.push({ id, platform, language, text: decodeName(platform, table.subarray(start, start + length)) });
  }
  return out;
}

/** The `(platform, encoding)` pairs a `cmap` table maps. */
export function cmapEncodings(table: Uint8Array): [number, number][] {
  if (table.length < 4) throw new FontFileError('its cmap table is too short');
  const view = new DataView(table.buffer, table.byteOffset, table.byteLength);
  const count = view.getUint16(2);
  const out: [number, number][] = [];
  for (let i = 0; i < count; i++) {
    const at = 4 + i * 8;
    if (at + 8 > table.length) throw new FontFileError('its cmap table ends early');
    out.push([view.getUint16(at), view.getUint16(at + 2)]);
  }
  return out;
}

const OFL_RE = /open font licen[cs]e|scripts\.sil\.org\/ofl|openfontlicense\.org/i;

/** A weight or style word at the end of a name ID 1: "Bold", "SemiBold Italic", "Extra Light"… */
const STYLE_TAIL_RE = /(?:\s+(?:thin|hairline|(?:extra|ultra)[\s-]?light|light|regular|normal|book|medium|(?:semi|demi)[\s-]?bold|(?:extra|ultra)[\s-]?bold|bold|(?:extra|ultra)[\s-]?black|black|heavy|italic|oblique))+$/i;

/** An optical size at the end of a name, as a static cut of an `opsz` font names itself: "DM Sans 9pt", "… 96pt". */
const OPTICAL_TAIL_RE = /\s+\d+(?:\.\d+)?\s?pt$/i;

/** A family name without the weight, style and optical-size words a name ID 1 may end with; the name itself when nothing is left. */
export function familyWithoutStyle(name: string): string {
  let bare = name.trim();
  for (let before = ''; before !== bare; ) {
    before = bare;
    bare = bare.replace(STYLE_TAIL_RE, '').replace(OPTICAL_TAIL_RE, '').trim();
  }
  return bare === '' ? name.trim() : bare;
}

/** Whether a text is (or names) the SIL Open Font License. */
export function isOflText(text: string): boolean {
  return OFL_RE.test(text);
}

/** Read a woff2's names, licence and kind. Throws `FontFileError` saying what is wrong with a file that isn't one. */
export function readFontFile(file: Uint8Array): FontFileReport {
  const tables = woff2Tables(file);
  const name = tables.get('name');
  if (name === undefined) throw new FontFileError('it has no name table');
  const records = nameRecords(name);
  const pick = (id: number): string | null => {
    const english = records.find((r) => r.id === id && r.platform === 3 && r.language === 0x0409) ?? records.find((r) => r.id === id && r.platform === 3) ?? records.find((r) => r.id === id);
    return english === undefined ? null : english.text;
  };
  const families = [...new Set(records.filter((r) => (r.id === 1 || r.id === 16) && r.text.trim() !== '').map((r) => r.text.trim()))];
  const typographicName = pick(16)?.trim() ?? '';
  const plainName = pick(1);
  const typographic = typographicName !== '' ? typographicName : plainName === null || plainName.trim() === '' ? null : familyWithoutStyle(plainName);
  const licenseText = pick(13);
  const licenseUrl = pick(14);
  const cmap = tables.get('cmap');
  const encodings = cmap === undefined ? [] : cmapEncodings(cmap);
  const symbolOnly = encodings.length > 0 && encodings.every(([p, e]) => p === 3 && e === 0);
  return {
    tables: [...tables.keys()],
    family: (pick(16) ?? pick(1))?.trim() ?? null,
    families,
    typographic,
    licenseText,
    licenseUrl,
    ofl: isOflText(`${licenseText ?? ''} ${licenseUrl ?? ''}`),
    pictureTables: PICTURE_TABLES.filter((tag) => tables.has(tag)),
    symbolOnly,
  };
}

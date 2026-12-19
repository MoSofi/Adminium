// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE "MADE WITH AI" MARK — written into a picture AI made, as it is served.
 *
 * A picture Adminium Studio made is kept as every other picture is: cleaned
 * of what was written beside it, under the hash of those bytes. A file
 * column checks a kept picture by that hash (`column-judge.ts` compares the
 * picture cleaned again with `sha256`), so a mark baked into the stored bytes
 * would fail it. The mark is therefore written as the picture leaves: the
 * staff's file route, the portal's file route and the public pictures all
 * hand out the stored picture with ONE XMP packet Adminium wrote, and nothing
 * else changed.
 *
 * The packet says what the EU AI Act (Art. 50) asks a machine to be able to
 * read: IPTC's digital source type `trainedAlgorithmicMedia`, and in plain
 * words "Made with AI" with the service and the model that made it.
 *
 *  - JPEG: an APP1 block (`http://ns.adobe.com/xap/1.0/`), after the JFIF
 *    and Exif blocks that must come first.
 *  - PNG: an `iTXt` chunk (`XML:com.adobe.xmp`) right after the header.
 *  - WebP: an `XMP ` chunk at the end, with the extended header's XMP flag
 *    set; a simple WebP is given an extended header first.
 *  - GIF: left as it is. XMP in a GIF rides a "magic trailer" few readers
 *    take, and the Studio makes no GIF.
 *
 * A packet the picture already carried goes, so the one there is Adminium's.
 * Cleaning a marked picture (`cleanPicture`) takes the mark out again: none
 * of the three containers is one the cleaner keeps.
 */
import { crc32 } from 'node:zlib';

import type { FileMade, StoredFile } from '@adminium/meta';

import type { OpenedBytes } from './drivers/driver.js';

/** Bumped when the packet changes: part of the entity tag of a marked file. */
export const MADE_MARK_VERSION = 'ai1';

/** IPTC's word for a picture a trained model made from a prompt. */
export const TRAINED_ALGORITHMIC_MEDIA = 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia';

/**
 * The pictures that carry the mark. Spelt out here rather than taken from
 * `public-api/picture.ts`, which marks the public pictures with this module:
 * the two importing each other would be a cycle.
 */
export type MarkedMime = 'image/png' | 'image/jpeg' | 'image/webp';
const MARKED: ReadonlySet<string> = new Set<MarkedMime>(['image/png', 'image/jpeg', 'image/webp']);

/** A picture that is not what its type says, so no mark could be written into it. */
export class MadeMarkRefused extends Error {
  override readonly name = 'MadeMarkRefused';
}

const refuse = (why: string): never => {
  throw new MadeMarkRefused(why);
};

/** Whether a file is served with the mark: AI made it, and it is a PNG, JPEG or WebP. */
export function carriesMadeMark(file: Pick<StoredFile, 'made' | 'mime'>): file is Pick<StoredFile, 'mime'> & { made: FileMade } {
  return file.made !== null && MARKED.has(file.mime.toLowerCase().split(';')[0]!.trim());
}

// ─── the packet ───────────────────────────────────────────────────────────

/** Text as XML takes it: the five escapes, and no character XML 1.0 forbids. */
function xmlText(text: string): string {
  return (
    text
      // eslint-disable-next-line no-control-regex -- the control characters are what this removes
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;')
  );
}

/**
 * The XMP packet: the digital source type, "Made with AI" as the credit and
 * the description, the service and model as the tool that made it (and as
 * IPTC 2025.1's "AI system used"), and when.
 */
export function madeXmp(made: FileMade): string {
  const service = xmlText(made.service);
  const model = xmlText(made.model);
  return [
    '<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?>',
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
    ' <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '  <rdf:Description rdf:about=""',
    '    xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/"',
    '    xmlns:dc="http://purl.org/dc/elements/1.1/"',
    '    xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/"',
    '    xmlns:xmp="http://ns.adobe.com/xap/1.0/"',
    `    Iptc4xmpExt:DigitalSourceType="${TRAINED_ALGORITHMIC_MEDIA}"`,
    `    Iptc4xmpExt:AISystemUsed="${service} ${model}"`,
    '    photoshop:Credit="Made with AI"',
    `    xmp:CreatorTool="${service} ${model}"`,
    `    xmp:CreateDate="${xmlText(made.at)}">`,
    '   <dc:description>',
    '    <rdf:Alt>',
    `     <rdf:li xml:lang="x-default">Made with AI (${service}, ${model})</rdf:li>`,
    '    </rdf:Alt>',
    '   </dc:description>',
    '  </rdf:Description>',
    ' </rdf:RDF>',
    '</x:xmpmeta>',
    '<?xpacket end="r"?>',
  ].join('\n');
}

// ─── the formats ──────────────────────────────────────────────────────────

const XMP_NAMESPACE = 'http://ns.adobe.com/xap/1.0/\0';
const XMP_EXTENSION = 'http://ns.adobe.com/xmp/extension/\0';

/** A JPEG block: its marker and its body. */
function jpegSegment(marker: number, body: Buffer): Buffer {
  if (body.length + 2 > 0xffff) refuse('an XMP packet too long for one JPEG block');
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
}

/**
 * The blocks before the first scan, walked: the packet goes after the JFIF
 * and Exif blocks at the head (each must come first of its kind), any XMP
 * block there was goes, and everything from the first block that is not an
 * application block on is kept as it is.
 */
function markJpeg(bytes: Buffer, packet: Buffer): Buffer {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) refuse('not a JPEG');
  const head: Buffer[] = [];
  const after: Buffer[] = [];
  let at = 2;
  let leading = true;
  for (;;) {
    if (at + 4 > bytes.length) refuse('a JPEG block runs past the end');
    if (bytes[at] !== 0xff) refuse('a JPEG block out of place');
    const marker = bytes[at + 1]!;
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    // The first scan, or a block with no length: the rest is the picture's, kept whole.
    if (marker === 0xda || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) break;
    const end = at + 2 + bytes.readUInt16BE(at + 2);
    if (end > bytes.length || end < at + 4) refuse('a JPEG block runs past the end');
    const block = bytes.subarray(at, end);
    const says = (text: string) => bytes.toString('latin1', at + 4, at + 4 + text.length) === text;
    if (marker === 0xe1 && (says(XMP_NAMESPACE) || says(XMP_EXTENSION))) {
      at = end;
      continue;
    }
    if (leading && ((marker === 0xe0 && (says('JFIF\0') || says('JFXX\0'))) || (marker === 0xe1 && says('Exif\0')))) head.push(block);
    else {
      leading = false;
      after.push(block);
    }
    at = end;
  }
  const xmp = jpegSegment(0xe1, Buffer.concat([Buffer.from(XMP_NAMESPACE, 'latin1'), packet]));
  return Buffer.concat([bytes.subarray(0, 2), ...head, xmp, ...after, bytes.subarray(at)]);
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_XMP_KEYWORD = 'XML:com.adobe.xmp';

function pngChunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0);
  return Buffer.concat([head, data, tail]);
}

/** The PNG with the packet in an `iTXt` chunk right after its header, and no other XMP chunk. */
function markPng(bytes: Buffer, packet: Buffer): Buffer {
  if (bytes.length < 8 + 25 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) refuse('not a PNG');
  if (bytes.toString('latin1', 12, 16) !== 'IHDR' || bytes.readUInt32BE(8) !== 13) refuse('a PNG without its header first');
  // Keyword, NUL, uncompressed (0, 0), no language, NUL, no translated keyword, NUL, then the packet.
  const itxt = pngChunk('iTXt', Buffer.concat([Buffer.from(`${PNG_XMP_KEYWORD}\0\0\0\0\0`, 'latin1'), packet]));
  const out: Buffer[] = [bytes.subarray(0, 8 + 25), itxt];
  let at = 8 + 25;
  for (;;) {
    if (at + 12 > bytes.length) refuse('a PNG without its end');
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString('latin1', at + 4, at + 8);
    const end = at + 12 + length;
    if (end > bytes.length) refuse('a PNG chunk runs past the end');
    const isXmp = type === 'iTXt' && bytes.toString('latin1', at + 8, at + 8 + PNG_XMP_KEYWORD.length + 1) === `${PNG_XMP_KEYWORD}\0`;
    if (!isXmp) out.push(bytes.subarray(at, end));
    at = end;
    if (type === 'IEND') break;
  }
  return Buffer.concat(out);
}

function riffChunk(fourcc: string, body: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.write(fourcc, 0, 'latin1');
  head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body, body.length % 2 === 1 ? Buffer.alloc(1) : Buffer.alloc(0)]);
}

const VP8X_ALPHA = 0x10;
const VP8X_XMP = 0x04;

/**
 * The WebP with an `XMP ` chunk at its end (where the format puts metadata)
 * and its extended header saying so. A simple WebP (one `VP8 ` or `VP8L`
 * chunk) gets the extended header first, its canvas the picture's own size
 * and its alpha flag what a lossless picture says of itself; the file's size
 * is counted again.
 */
function markWebp(bytes: Buffer, packet: Buffer): Buffer {
  if (bytes.length < 20 || bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP') refuse('not a WebP');
  const riffEnd = Math.min(bytes.length, 8 + bytes.readUInt32LE(4));
  const chunks: { fourcc: string; whole: Buffer; body: Buffer }[] = [];
  for (let at = 12; at + 8 <= riffEnd; ) {
    const fourcc = bytes.toString('latin1', at, at + 4);
    const size = bytes.readUInt32LE(at + 4);
    if (at + 8 + size > riffEnd) refuse('a WebP chunk runs past the end');
    const end = Math.min(at + 8 + size + (size % 2), riffEnd);
    chunks.push({ fourcc, whole: bytes.subarray(at, end), body: bytes.subarray(at + 8, at + 8 + size) });
    at = end;
  }
  if (chunks.length === 0) refuse('a WebP without a picture');
  const kept = chunks.filter((chunk) => chunk.fourcc !== 'XMP ');
  let header: Buffer;
  if (kept[0]!.fourcc === 'VP8X') {
    if (kept[0]!.body.length < 10) refuse('a WebP header too short');
    header = Buffer.from(kept.shift()!.whole);
    header[8] = header[8]! | VP8X_XMP;
  } else {
    const image = kept[0]!;
    let width: number;
    let height: number;
    let alpha = false;
    if (image.fourcc === 'VP8 ') {
      const data = image.body;
      if (data.length < 10 || data[3] !== 0x9d || data[4] !== 0x01 || data[5] !== 0x2a) refuse('a WebP frame out of shape');
      width = data.readUInt16LE(6) & 0x3fff;
      height = data.readUInt16LE(8) & 0x3fff;
    } else if (image.fourcc === 'VP8L') {
      const data = image.body;
      if (data.length < 5 || data[0] !== 0x2f) refuse('a WebP frame out of shape');
      const bits = data.readUInt32LE(1);
      width = (bits & 0x3fff) + 1;
      height = ((bits >>> 14) & 0x3fff) + 1;
      alpha = ((bits >>> 28) & 1) === 1;
    } else {
      return refuse('a WebP that starts with neither a header nor a picture');
    }
    if (width < 1 || height < 1) refuse('a WebP without its size');
    const vp8x = Buffer.alloc(10);
    vp8x[0] = VP8X_XMP | (alpha ? VP8X_ALPHA : 0);
    vp8x.writeUIntLE(width - 1, 4, 3);
    vp8x.writeUIntLE(height - 1, 7, 3);
    header = riffChunk('VP8X', vp8x);
  }
  const body = Buffer.concat([header, ...kept.map((chunk) => chunk.whole), riffChunk('XMP ', packet)]);
  const head = Buffer.alloc(12);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(4 + body.length, 4);
  head.write('WEBP', 8, 'latin1');
  return Buffer.concat([head, body]);
}

/**
 * A picture with the mark written in: one XMP packet of Adminium's, any it
 * carried before gone, every other byte as it was. A GIF is given back as
 * it is. Throws `MadeMarkRefused` for a picture that is not what its type
 * says.
 */
export function markMade(bytes: Buffer, mime: MarkedMime | 'image/gif', made: FileMade): Buffer {
  const packet = Buffer.from(madeXmp(made), 'utf8');
  switch (mime) {
    case 'image/jpeg':
      return markJpeg(bytes, packet);
    case 'image/png':
      return markPng(bytes, packet);
    case 'image/webp':
      return markWebp(bytes, packet);
    default:
      return bytes;
  }
}

/** The entity tag of a marked file: its stored hash and the packet's version, so it is the same for every reader and every time. */
export function madeMarkTag(sha256: string): string {
  return `"${sha256}-${MADE_MARK_VERSION}"`;
}

/** The largest picture read whole to be marked: one larger is served as stored. */
export const MADE_MARK_MAX_BYTES = 64 * 1024 * 1024;

/**
 * A file's bytes as they are served with the mark: read whole and marked.
 * Null for a file that carries no mark, one larger than is read whole, and
 * one whose bytes are not the picture its type says (each served as stored,
 * the last two said in the log). A file whose bytes are gone throws as
 * `open` does.
 */
export async function readMarked(
  storage: { open(file: Pick<StoredFile, 'destinationId' | 'storageKey'>): Promise<OpenedBytes> },
  file: StoredFile,
  log: { warn: (details: object, message: string) => void },
): Promise<Buffer | null> {
  if (!carriesMadeMark(file)) return null;
  if (file.sizeBytes > MADE_MARK_MAX_BYTES) {
    log.warn({ fileId: file.id, sizeBytes: file.sizeBytes }, 'a picture AI made is too large to mark, and was served as stored');
    return null;
  }
  const opened = await storage.open(file);
  const parts: Buffer[] = [];
  for await (const chunk of opened.stream) parts.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array));
  try {
    return markMade(Buffer.concat(parts), file.mime.toLowerCase().split(';')[0]!.trim() as MarkedMime, file.made);
  } catch (error) {
    if (!(error instanceof MadeMarkRefused)) throw error;
    log.warn({ fileId: file.id, reason: error.message }, 'a picture AI made could not be marked, and was served as stored');
    return null;
  }
}

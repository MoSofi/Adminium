// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The "made with AI" mark (`files/made-mark.ts`): a picture AI made leaves
 * with ONE XMP packet of Adminium's written in — IPTC's digital source type,
 * "Made with AI", the service and the model — and every other byte as it
 * was. The marked picture still reads as its type, cleaning it takes the
 * mark out again, and a picture AI did not make is served byte for byte as
 * it is. Real pictures (made by an encoder, not by hand) and the cleaning
 * tests' hand-built ones both.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { crc32 } from 'node:zlib';

import type { FileMade, StoredFile } from '@adminium/meta';
import { describe, expect, it } from 'vitest';

import { carriesMadeMark, madeMarkTag, madeXmp, markMade, MadeMarkRefused, readMarked, TRAINED_ALGORITHMIC_MEDIA } from '../src/files/made-mark.js';
import { cleanPicture, createPictureCache, markedPicture, PICTURE_PIPELINE, type PictureMime } from '../src/public-api/picture.js';
import { gif, jpeg, jpegSegment, png, pngChunk, riffChunk, webp } from './picture-images.js';

const MADE: FileMade = { by: 'ai', service: 'openai', model: 'gpt-image-1', at: '2026-12-19T10:00:00.000Z', preset: 'product-photo' };
const FIXTURES = join(import.meta.dirname, 'fixtures', 'made-mark');
const fixture = (name: string) => readFileSync(join(FIXTURES, name));

/** Pictures an encoder made (`pear.*`: 6 × 4, Pillow), as a Studio picture would come. */
const REAL: readonly [string, PictureMime, Buffer][] = [
  ['jpeg', 'image/jpeg', fixture('pear.jpg')],
  ['png', 'image/png', fixture('pear.png')],
  ['webp (lossy, simple)', 'image/webp', fixture('pear.webp')],
  ['webp (lossless, simple)', 'image/webp', fixture('pear-lossless.webp')],
  ['webp (lossless with alpha, simple)', 'image/webp', fixture('pear-alpha-lossless.webp')],
  ['webp (alpha, extended)', 'image/webp', fixture('pear-alpha.webp')],
];
/** The cleaning tests' pictures, built block by block. */
const BUILT: readonly [string, PictureMime, Buffer][] = [
  ['built jpeg', 'image/jpeg', jpeg().bytes],
  ['built png', 'image/png', png({ text: 'GPS 51.5074 N' }).bytes],
  ['built webp', 'image/webp', webp().bytes],
];

const count = (haystack: Buffer, needle: string) => haystack.toString('latin1').split(needle).length - 1;

/** The packet as it sits in the bytes: from its opening processing instruction to its closing one. */
function packetIn(bytes: Buffer): string {
  const text = bytes.toString('utf8');
  const start = text.indexOf('<?xpacket begin=');
  const end = text.indexOf('<?xpacket end="r"?>');
  expect(start, 'a packet').toBeGreaterThanOrEqual(0);
  return text.slice(start, end + '<?xpacket end="r"?>'.length);
}

/**
 * Well formed, as far as a packet goes: every element closed in order, every
 * attribute quoted, and no `&` or `<` that is not markup.
 */
function wellFormed(xml: string): boolean {
  const stack: string[] = [];
  const body = xml.replace(/<\?xpacket[^?]*\?>/g, '');
  const tags = /<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[\w.:-]+="[^"<&]*(?:&(?:amp|lt|gt|quot|apos);[^"<&]*)*")*)\s*(\/?)>/g;
  let at = 0;
  for (let match = tags.exec(body); match !== null; match = tags.exec(body)) {
    const between = body.slice(at, match.index);
    if (/[<]|&(?!(?:amp|lt|gt|quot|apos);)/.test(between)) return false;
    at = tags.lastIndex;
    const [, closing, name, , selfClosing] = match;
    if (closing === '/') {
      if (stack.pop() !== name) return false;
    } else if (selfClosing !== '/') stack.push(name!);
  }
  return stack.length === 0 && !/[<]/.test(body.slice(at));
}

describe('the "made with AI" packet', () => {
  it("says IPTC's trained algorithmic media, Made with AI, the service and the model, when — and is well formed", () => {
    const xml = madeXmp(MADE);
    expect(xml).toContain(`Iptc4xmpExt:DigitalSourceType="${TRAINED_ALGORITHMIC_MEDIA}"`);
    expect(xml).toContain('photoshop:Credit="Made with AI"');
    expect(xml).toContain('Made with AI (openai, gpt-image-1)');
    expect(xml).toContain('xmp:CreateDate="2026-12-19T10:00:00.000Z"');
    expect(xml.startsWith('<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?>')).toBe(true);
    expect(wellFormed(xml)).toBe(true);
  });

  it('writes a service or model name as plain text, never as markup', () => {
    const xml = madeXmp({ ...MADE, service: 'a "b" <c> & d\u0001', model: "it's </rdf:li>" });
    expect(xml).toContain('a &quot;b&quot; &lt;c&gt; &amp; d');
    expect(xml).toContain('it&apos;s &lt;/rdf:li&gt;');
    expect(xml).not.toContain('\u0001');
    expect(wellFormed(xml)).toBe(true);
  });
});

describe('a picture AI made, marked', () => {
  for (const [name, mime, bytes] of [...REAL, ...BUILT]) {
    it(`${name}: carries one packet, still reads as itself, and is cleaned back to the same picture`, () => {
      const marked = markMade(bytes, mime, MADE);
      expect(count(marked, '<x:xmpmeta'), 'one packet').toBe(1);
      expect(count(marked, 'trainedAlgorithmicMedia')).toBe(1);
      expect(wellFormed(packetIn(marked))).toBe(true);
      // Still a picture of its type and size, and the cleaning takes the mark out again.
      const before = cleanPicture(bytes, mime);
      const after = cleanPicture(marked, mime);
      if (mime === 'image/webp' && before.bytes.toString('latin1', 12, 16) !== 'VP8X') {
        // A simple WebP keeps the extended header it was given (saying no XMP now), then its own chunks unchanged.
        expect(after.bytes.toString('latin1', 12, 16)).toBe('VP8X');
        expect(after.bytes[20]! & 0x04).toBe(0);
        expect(after.bytes.subarray(12 + 18).equals(before.bytes.subarray(12))).toBe(true);
      } else {
        expect(after.bytes.equals(before.bytes)).toBe(true);
      }
      expect([after.width, after.height]).toEqual([before.width, before.height]);
      expect(after.bytes.toString('latin1')).not.toContain('xmpmeta');
      // Marked again: the packet there is replaced, not added to.
      expect(markMade(marked, mime, MADE).equals(marked)).toBe(true);
      // The same picture and mark give the same bytes every time.
      expect(markMade(bytes, mime, MADE).equals(marked)).toBe(true);
    });
  }

  it('JPEG: the packet is an XMP APP1 block right after the JFIF block, and the rest follows unchanged', () => {
    const bytes = fixture('pear.jpg');
    const marked = markMade(bytes, 'image/jpeg', MADE);
    expect(marked.subarray(0, 4).equals(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe(true);
    const app0End = 4 + marked.readUInt16BE(4);
    expect(marked.subarray(app0End, app0End + 2).equals(Buffer.from([0xff, 0xe1]))).toBe(true);
    const app1Length = marked.readUInt16BE(app0End + 2);
    expect(marked.toString('latin1', app0End + 4, app0End + 4 + 29)).toBe('http://ns.adobe.com/xap/1.0/\0');
    expect(marked.subarray(app0End + 2 + app1Length).equals(bytes.subarray(app0End))).toBe(true);
  });

  it('JPEG: an XMP block it carried goes, and Exif keeps its place first', () => {
    const photo = jpeg().bytes;
    const theirs = jpegSegment(0xe1, Buffer.concat([Buffer.from('http://ns.adobe.com/xap/1.0/\0', 'latin1'), Buffer.from('<x:xmpmeta>theirs</x:xmpmeta>')]));
    const withTheirs = Buffer.concat([photo.subarray(0, 2), theirs, photo.subarray(2)]);
    const marked = markMade(withTheirs, 'image/jpeg', MADE);
    expect(marked.toString('latin1')).not.toContain('theirs');
    expect(count(marked, '<x:xmpmeta')).toBe(1);
    // JFIF, then the camera's Exif, then ours.
    const exifAt = marked.indexOf('Exif\0');
    const ours = marked.indexOf('http://ns.adobe.com/xap/1.0/');
    expect(marked.indexOf('JFIF\0')).toBeLessThan(exifAt);
    expect(exifAt).toBeLessThan(ours);
  });

  it('PNG: the packet is an iTXt chunk right after the header, every chunk with its right CRC', () => {
    const marked = markMade(fixture('pear.png'), 'image/png', MADE);
    const types: string[] = [];
    for (let at = 8; at < marked.length; ) {
      const length = marked.readUInt32BE(at);
      const typeAndData = marked.subarray(at + 4, at + 8 + length);
      expect(marked.readUInt32BE(at + 8 + length)).toBe(crc32(typeAndData) >>> 0);
      types.push(typeAndData.toString('latin1', 0, 4));
      if (types.at(-1) === 'iTXt') expect(typeAndData.toString('latin1', 4, 4 + 22)).toBe('XML:com.adobe.xmp\0\0\0\0\0');
      at += 12 + length;
    }
    expect(types[0]).toBe('IHDR');
    expect(types[1]).toBe('iTXt');
    expect(types.at(-1)).toBe('IEND');
    // Theirs goes.
    const theirs = pngChunk('iTXt', Buffer.from('XML:com.adobe.xmp\0\0\0\0\0<x:xmpmeta>theirs</x:xmpmeta>', 'latin1'));
    const plain = png().bytes;
    const withTheirs = Buffer.concat([plain.subarray(0, 33), theirs, plain.subarray(33)]);
    const again = markMade(withTheirs, 'image/png', MADE);
    expect(again.toString('latin1')).not.toContain('theirs');
    expect(count(again, '<x:xmpmeta')).toBe(1);
  });

  it('WebP: an extended header that says XMP, the XMP chunk last, the file size counted again', () => {
    for (const [name, alpha] of [['pear.webp', false], ['pear-lossless.webp', false], ['pear-alpha-lossless.webp', true], ['pear-alpha.webp', true]] as const) {
      const bytes = fixture(name);
      const marked = markMade(bytes, 'image/webp', MADE);
      expect(marked.readUInt32LE(4), name).toBe(marked.length - 8);
      expect(marked.toString('latin1', 12, 16), name).toBe('VP8X');
      const flags = marked[20]!;
      expect(flags & 0x04, name).toBe(0x04);
      expect((flags & 0x10) !== 0, name).toBe(alpha);
      // The canvas is the picture's own size.
      expect([marked.readUIntLE(24, 3) + 1, marked.readUIntLE(27, 3) + 1], name).toEqual([6, 4]);
      // The last chunk is ours, whole.
      const xmpAt = marked.lastIndexOf('XMP ');
      const size = marked.readUInt32LE(xmpAt + 4);
      expect(xmpAt + 8 + size + (size % 2), name).toBe(marked.length);
    }
    // An XMP chunk it carried goes.
    const theirs = riffChunk('XMP ', Buffer.from('<x:xmpmeta>theirs</x:xmpmeta>'));
    const extended = fixture('pear-alpha.webp');
    const body = Buffer.concat([extended.subarray(12), theirs]);
    const head = Buffer.from(extended.subarray(0, 12));
    head.writeUInt32LE(4 + body.length, 4);
    const again = markMade(Buffer.concat([head, body]), 'image/webp', MADE);
    expect(again.toString('latin1')).not.toContain('theirs');
    expect(count(again, '<x:xmpmeta')).toBe(1);
  });

  it('GIF is left as it is, and only a PNG, JPEG or WebP AI made carries the mark', () => {
    const animation = gif().bytes;
    expect(markMade(animation, 'image/gif', MADE)).toBe(animation);
    expect(carriesMadeMark({ made: MADE, mime: 'image/gif' })).toBe(false);
    expect(carriesMadeMark({ made: MADE, mime: 'application/pdf' })).toBe(false);
    expect(carriesMadeMark({ made: null, mime: 'image/png' })).toBe(false);
    for (const mime of ['image/png', 'image/jpeg', 'image/webp']) expect(carriesMadeMark({ made: MADE, mime })).toBe(true);
  });

  it('is refused for bytes that are not the picture their type says', () => {
    expect(() => markMade(fixture('pear.png'), 'image/jpeg', MADE)).toThrow(MadeMarkRefused);
    expect(() => markMade(fixture('pear.jpg'), 'image/webp', MADE)).toThrow(MadeMarkRefused);
    const cut = fixture('pear.png');
    expect(() => markMade(cut.subarray(0, cut.length - 12), 'image/png', MADE)).toThrow(MadeMarkRefused);
  });
});

describe('a picture as served', () => {
  it('a public picture AI made is marked after the cleaning, and tagged by the marked bytes; any other is as it was', () => {
    const cleaned = cleanPicture(fixture('pear.png'), 'image/png');
    expect(markedPicture(cleaned, null)).toBe(cleaned);
    const marked = markedPicture(cleaned, MADE);
    expect(count(marked.bytes, 'trainedAlgorithmicMedia')).toBe(1);
    expect(marked.etag).toBe(`"${PICTURE_PIPELINE}-${createHash('sha256').update(marked.bytes).digest('hex')}"`);
    expect(marked.etag).not.toBe(cleaned.etag);
    expect(markedPicture(cleaned, MADE).etag).toBe(marked.etag);
    const animation = cleanPicture(gif().bytes, 'image/gif');
    expect(markedPicture(animation, MADE)).toBe(animation);
  });

  it("the public pictures' cleaning marks a picture its file says AI made, and no other", async () => {
    const cache = createPictureCache();
    const bytes = fixture('pear.webp');
    const plain = await cache.clean('file_plain', '203.0.113.1', async () => ({ bytes, mime: 'image/webp', made: null }));
    expect(plain!.bytes.equals(cleanPicture(bytes, 'image/webp').bytes)).toBe(true);
    const made = await cache.clean('file_made', '203.0.113.2', async () => ({ bytes, mime: 'image/webp', made: MADE }));
    expect(count(made!.bytes, 'trainedAlgorithmicMedia')).toBe(1);
    expect(cache.tagOf('file_made')).toBe(made!.etag);
  });

  it('a stored file AI made is read whole and marked; any other is not read here', async () => {
    const bytes = fixture('pear.jpg');
    const file = { id: 'file_1', mime: 'image/jpeg', sizeBytes: bytes.length, sha256: 'a'.repeat(64), made: MADE } as unknown as StoredFile;
    const storage = { open: async () => ({ stream: Readable.from([bytes.subarray(0, 100), bytes.subarray(100)]), sizeBytes: bytes.length }) };
    const warned: string[] = [];
    const log = { warn: (_: object, message: string) => warned.push(message) };
    const marked = await readMarked(storage, file, log);
    expect(marked!.equals(markMade(bytes, 'image/jpeg', MADE))).toBe(true);
    expect(await readMarked(storage, { ...file, made: null }, log)).toBeNull();
    // Bytes that are not its type: served as stored, and said in the log.
    expect(await readMarked(storage, { ...file, mime: 'image/png' }, log)).toBeNull();
    expect(warned).toEqual(['a picture AI made could not be marked, and was served as stored']);
    expect(madeMarkTag('a'.repeat(64))).toBe(`"${'a'.repeat(64)}-ai1"`);
  });
});

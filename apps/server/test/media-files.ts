// SPDX-License-Identifier: AGPL-3.0-only
/** Films and captions small enough for a test, with the index a player and the server read. */

const u32 = (n: number): Buffer => {
  const out = Buffer.alloc(4);
  out.writeUInt32BE(n);
  return out;
};
const box = (type: string, body: Buffer): Buffer => Buffer.concat([u32(8 + body.length), Buffer.from(type, 'latin1'), body]);

/** An MP4 of `seconds`, its index first, as a web encoder writes it. */
export function mp4(seconds: number, fill = 7): Buffer {
  const ftyp = box('ftyp', Buffer.concat([Buffer.from('isom', 'latin1'), u32(512), Buffer.from('isomiso2avc1mp41', 'latin1')]));
  const mvhd = Buffer.alloc(100);
  mvhd.writeUInt32BE(1000, 12);
  mvhd.writeUInt32BE(seconds * 1000, 16);
  return Buffer.concat([ftyp, box('moov', box('mvhd', mvhd)), box('mdat', Buffer.alloc(4096, fill))]);
}

export const VTT = Buffer.from('WEBVTT\n\n00:00.000 --> 00:01.000\nHello\n');

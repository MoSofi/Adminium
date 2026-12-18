// SPDX-License-Identifier: AGPL-3.0-only
/**
 * How long a film is, read from its own index: the `mvhd` box of an MP4 (and
 * a QuickTime or M4A file, which share the format). A signed media link lasts
 * the film's length and half an hour (`public-api/media-token.ts`), so the
 * length is read once per file and kept here, in memory: a file's bytes never
 * change under its id.
 *
 * Only the head and the tail are read ({@link DURATION_WINDOW_BYTES} each):
 * an MP4 written for the web keeps its index first, a camera's keeps it last.
 * Anything else (WebM, MP3, Ogg, WAV, a box that does not read) has no length
 * here, and its link lasts the unknown length's time.
 */
import type { ByteRange, OpenedBytes } from './drivers/driver.js';

/** How much of each end is read for the index. */
export const DURATION_WINDOW_BYTES = 1024 * 1024;

/** The kinds whose length is read: the MP4 family. */
const MP4_FAMILY: ReadonlySet<string> = new Set(['video/mp4', 'video/quicktime', 'audio/mp4']);

/** The length in ms an `mvhd` box in these bytes says, or null when none reads. */
export function mvhdDurationMs(bytes: Buffer): number | null {
  let from = 0;
  for (;;) {
    const at = bytes.indexOf('mvhd', from, 'latin1');
    if (at < 4) {
      if (at === -1) return null;
      from = at + 4;
      continue;
    }
    const box = at - 4;
    const size = bytes.readUInt32BE(box);
    const body = at + 4;
    const version = bytes[body];
    const need = version === 1 ? 4 + 8 + 8 + 4 + 8 : 4 + 4 + 4 + 4 + 4;
    if ((version === 0 || version === 1) && size >= 8 + need && body + need <= bytes.length) {
      const timescale = bytes.readUInt32BE(body + (version === 1 ? 20 : 12));
      const duration = version === 1 ? Number(bytes.readBigUInt64BE(body + 24)) : bytes.readUInt32BE(body + 16);
      if (timescale > 0 && Number.isFinite(duration) && duration > 0 && duration !== 0xffffffff) return Math.round((duration / timescale) * 1000);
    }
    from = at + 4;
  }
}

async function readAll(opened: OpenedBytes): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of opened.stream as AsyncIterable<Uint8Array>) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

export interface DurationCache {
  /** The film's length in ms, or null when its kind or its bytes say none. */
  of: (file: { id: string; mime: string; sizeBytes: number }, open: (range: ByteRange) => Promise<OpenedBytes>) => Promise<number | null>;
}

/** Lengths read, by file id, the oldest dropped past `max`. */
export function createDurationCache(max = 2000): DurationCache {
  const known = new Map<string, number | null>();
  return {
    async of(file, open) {
      if (!MP4_FAMILY.has(file.mime.toLowerCase())) return null;
      if (known.has(file.id)) return known.get(file.id) ?? null;
      let found: number | null = null;
      try {
        const headEnd = Math.min(file.sizeBytes, DURATION_WINDOW_BYTES) - 1;
        if (headEnd >= 0) found = mvhdDurationMs(await readAll(await open({ start: 0, end: headEnd })));
        if (found === null && file.sizeBytes > DURATION_WINDOW_BYTES) {
          found = mvhdDurationMs(await readAll(await open({ start: Math.max(0, file.sizeBytes - DURATION_WINDOW_BYTES), end: file.sizeBytes - 1 })));
        }
      } catch {
        // Bytes that cannot be read now say nothing of the length; asked again next time.
        return null;
      }
      if (known.size >= max) known.delete(known.keys().next().value as string);
      known.set(file.id, found);
      return found;
    },
  };
}

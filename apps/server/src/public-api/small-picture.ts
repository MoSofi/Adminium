// SPDX-License-Identifier: MIT
/**
 * A PICTURE MADE SMALL, for a list: at most {@link SMALL_PICTURE_SIDE} pixels
 * on its longer side, as a WebP. Made on this server from the picture as it is
 * served, never taken from a browser: a page that could send both could show
 * one picture in the list and another behind it.
 *
 * This file is both sides of a worker thread, as the mail reader's is:
 *  - on the server's thread, {@link makeSmall} starts a thread on this same
 *    file, hands it the bytes and waits, at most {@link LIMITS.timeoutMs};
 *  - in the thread, the code at the bottom unpacks the picture, averages it
 *    down and packs it again. Unpacking is WebAssembly: it reaches no file, no
 *    network and no memory but its own, and the thread's end gives all of it
 *    back.
 *
 * The thread loads this file itself (the TypeScript source, types stripped by
 * Node, in the test suite), so nothing here imports a file of ours.
 *
 * One picture is made at a time on a server: a phone's photo unpacks to fifty
 * megabytes, and takes the codecs about three times that. What is not worth
 * it, or cannot be done, answers null and the picture is shown as it is: a GIF
 * (it may move), one already small, one of more than {@link LIMITS.pixels}
 * pixels, a JPEG of more than {@link LIMITS.scans} scans, one that does not
 * unpack. All but the last are read from its bytes before a thread is started:
 * what it unpacks to and how often its pixels are gone over is known by then,
 * however small the file.
 */
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

/** The most pixels on a small picture's longer side. */
export const SMALL_PICTURE_SIDE = 640;
/** Bumped when the making changes: the kept copies of before are none. */
export const SMALL_PICTURE_VERSION = 's1';

const LIMITS = { pixels: 12_500_000, scans: 50, timeoutMs: 4_000, waiting: 40, waitMs: 4_000, heapMb: 128 } as const;
const QUALITY = 78;
const WORKER_KIND = 'adminium-small-picture';

interface WorkerInput {
  kind: typeof WORKER_KIND;
  bytes: Uint8Array;
  mime: string;
  side: number;
}

/** `none`: this picture has no small one. `busy`: ask again another time. `slow`: it took too long, for itself or for a server with much to do. */
export type SmallPicture = { kind: 'made'; bytes: Buffer } | { kind: 'none' } | { kind: 'busy' } | { kind: 'slow' };

/** Whether a JPEG goes over its pixels more than `most` times: a camera's does once, a progressive one about ten times. */
function moreScansThan(bytes: Uint8Array, most: number): boolean {
  const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let scans = 0;
  // A scan starts with FF DA; inside one, an FF is always followed by something else.
  for (let at = view.indexOf(SCAN); at !== -1; at = view.indexOf(SCAN, at + 2)) if ((scans += 1) > most) return true;
  return false;
}
const SCAN = Buffer.from([0xff, 0xda]);

/** Whether a picture is worth making small, and can be without holding the server's one turn for long. */
export function worthSmall(picture: { mime: string; width: number; height: number; bytes: Uint8Array }): boolean {
  if (picture.mime === 'image/gif' || Math.max(picture.width, picture.height) <= SMALL_PICTURE_SIDE || picture.width * picture.height > LIMITS.pixels) return false;
  return picture.mime !== 'image/jpeg' || !moreScansThan(picture.bytes, LIMITS.scans);
}

function inThread(bytes: Buffer, mime: string): Promise<Buffer | null | 'slow'> {
  // A copy the thread owns: a Buffer may be a window on a pool shared with other data.
  const own = new Uint8Array(bytes.byteLength);
  own.set(bytes);
  const input: WorkerInput = { kind: WORKER_KIND, bytes: own, mime, side: SMALL_PICTURE_SIDE };
  return new Promise((resolve) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL(import.meta.url), {
        workerData: input,
        transferList: [own.buffer],
        resourceLimits: { maxOldGenerationSizeMb: LIMITS.heapMb },
        // Nothing of the server's reaches it: no secret, no flags, no console.
        env: {},
        execArgv: [],
        stdout: true,
        stderr: true,
      });
    } catch {
      resolve(null);
      return;
    }
    let settled = false;
    const settle = (made: Uint8Array | null): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(made === null ? null : Buffer.from(made.buffer, made.byteOffset, made.byteLength));
      void worker.terminate().catch(() => undefined);
    };
    const timer = setTimeout(() => {
      if (!settled) resolve('slow');
      settle(null);
    }, LIMITS.timeoutMs);
    worker.stdout.resume();
    worker.stderr.resume();
    worker.once('message', (made: Uint8Array | null) => settle(made));
    worker.once('error', () => settle(null));
    worker.once('exit', () => settle(null));
  });
}

let running = false;
let waiting = 0;

/** Make one picture small, in its turn; a line too long, or a wait too long, is `busy`. */
export async function makeSmall(bytes: Buffer, mime: string): Promise<SmallPicture> {
  if (running) {
    if (waiting >= LIMITS.waiting) return { kind: 'busy' };
    waiting += 1;
    try {
      for (const until = Date.now() + LIMITS.waitMs; running; ) {
        if (Date.now() >= until) return { kind: 'busy' };
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    } finally {
      waiting -= 1;
    }
  }
  running = true;
  try {
    const made = await inThread(bytes, mime);
    if (made === 'slow') return { kind: 'slow' };
    // One that came out larger than what it was made from is not worth keeping.
    return made === null || made.length >= bytes.length ? { kind: 'none' } : { kind: 'made', bytes: made };
  } finally {
    running = false;
  }
}

// ─── in the thread ────────────────────────────────────────────────────────

interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Each pixel of the small picture is the average of those it stands for, the see-through ones counting for less. */
export function averaged(from: Pixels, side: number): Pixels {
  const scale = Math.min(1, side / Math.max(from.width, from.height));
  const width = Math.max(1, Math.round(from.width * scale));
  const height = Math.max(1, Math.round(from.height * scale));
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const top = Math.floor((y * from.height) / height);
    const bottom = Math.max(top + 1, Math.floor(((y + 1) * from.height) / height));
    for (let x = 0; x < width; x += 1) {
      const left = Math.floor((x * from.width) / width);
      const right = Math.max(left + 1, Math.floor(((x + 1) * from.width) / width));
      let red = 0;
      let green = 0;
      let blue = 0;
      let alpha = 0;
      for (let row = top; row < bottom; row += 1) {
        for (let p = (row * from.width + left) * 4, end = (row * from.width + right) * 4; p < end; p += 4) {
          const a = from.data[p + 3]!;
          red += from.data[p]! * a;
          green += from.data[p + 1]! * a;
          blue += from.data[p + 2]! * a;
          alpha += a;
        }
      }
      const q = (y * width + x) * 4;
      if (alpha > 0) {
        data[q] = red / alpha;
        data[q + 1] = green / alpha;
        data[q + 2] = blue / alpha;
      }
      data[q + 3] = alpha / ((bottom - top) * (right - left));
    }
  }
  return { data, width, height };
}

interface Codec {
  init(module: WebAssembly.Module): Promise<unknown>;
  default(input: unknown, options?: unknown): Promise<unknown>;
}

const DECODERS: Record<string, { code: string; wasm: string }> = {
  'image/jpeg': { code: '@jsquash/jpeg/decode.js', wasm: '@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm' },
  'image/png': { code: '@jsquash/png/decode.js', wasm: '@jsquash/png/codec/pkg/squoosh_png_bg.wasm' },
  'image/webp': { code: '@jsquash/webp/decode.js', wasm: '@jsquash/webp/codec/dec/webp_dec.wasm' },
};
const ENCODER = { code: '@jsquash/webp/encode.js', wasm: '@jsquash/webp/codec/enc/webp_enc.wasm' };

/** Unpack, average, pack: in whatever thread runs it. */
export async function smallHere(bytes: Uint8Array, mime: string, side: number): Promise<Uint8Array | null> {
  // The codecs hand their pixels over as a browser's ImageData, which Node has not.
  const scope = globalThis as { ImageData?: unknown };
  scope.ImageData ??= class {
    data: Uint8ClampedArray;
    width: number;
    height: number;
    constructor(data: Uint8ClampedArray, width: number, height: number) {
      this.data = data;
      this.width = width;
      this.height = height;
    }
  };
  const find = createRequire(import.meta.url);
  const load = async (from: { code: string; wasm: string }): Promise<Codec> => {
    const codec = (await import(from.code)) as Codec;
    await codec.init(new WebAssembly.Module(await readFile(find.resolve(from.wasm))));
    return codec;
  };
  const decoder = DECODERS[mime];
  if (decoder === undefined) return null;
  const pixels = (await (await load(decoder)).default(bytes.slice().buffer)) as Pixels;
  return new Uint8Array((await (await load(ENCODER)).default(averaged(pixels, side), { quality: QUALITY })) as ArrayBuffer);
}

if (!isMainThread && parentPort !== null && (workerData as Partial<WorkerInput> | null)?.kind === WORKER_KIND) {
  const input = workerData as WorkerInput;
  const port = parentPort;
  void smallHere(input.bytes, input.mime, input.side).then(
    (made) => port.postMessage(made),
    () => port.postMessage(null),
  );
}

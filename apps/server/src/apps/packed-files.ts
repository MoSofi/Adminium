// SPDX-License-Identifier: MIT
/**
 * AN APP'S OWN FILES, PACKED FOR THE WAY.
 *
 * A side's scripts, styles and words leave this server as often as somebody
 * opens the app, and are three to five times smaller packed. A proxy in front
 * may do that; a small install has none. So each such file is packed once,
 * with Brotli and with gzip, when its app is installed or updated (and at the
 * start of a server that finds one not packed yet), and whoever says they
 * take it gets the packed one.
 *
 *  - ONLY FILES OF A PACKAGE, as they lie on the disk: the same bytes for
 *    everybody. Nothing this server writes for one person or one request is
 *    ever packed (the page itself, its configuration, an API's answer): what
 *    holds a secret beside something a stranger chose must not have a size
 *    that tells how alike they are.
 *  - BESIDE THE PACKAGES, never in one: a package's folder holds what was
 *    installed and nothing else. A packed file is named by the hash of what
 *    it was packed from, so it can only ever stand for exactly those bytes.
 *  - NEVER WAITED FOR. Until a file is packed, or when it cannot be, or would
 *    hardly be smaller, it is sent as it is. One is packed at a time, off the
 *    thread that answers requests.
 *    A disk that takes none is left alone for a while ({@link REST_MS}).
 *  - A file both kinds of reader ask for says so (`Vary`), packed or not, so
 *    no cache on the way hands one's answer to the other.
 */
import { createHash, randomBytes } from 'node:crypto';
import { statSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, brotliDecompress, constants, gunzip, gzip } from 'node:zlib';

import type { FastifyReply, FastifyRequest } from 'fastify';

export const PACKED_DIR = 'packed';

/** What is packed, with the type it is sent as. Pictures, fonts and films are packed by their own format already. */
const TYPES: Readonly<Record<string, string>> = {
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};
/** Under this a packed file saves less than a packet; over the other it is no file of a page. */
const SMALLEST = 1_024;
const LARGEST = 16 * 1_048_576;
/** The slowest, smallest Brotli up to here; past it, one that takes a tenth of the time. */
const BEST_UP_TO = 2 * 1_048_576;
/** How long nothing is packed after a packed file could not be written: a full disk is not asked at every request. */
export const REST_MS = 10 * 60_000;
/** Kept only when it saves this much. */
const WORTH = 0.9;

type Encoding = 'br' | 'gzip';
const ENCODINGS: readonly Encoding[] = ['br', 'gzip'];
const NAMED = /^[0-9a-f]{64}\.(?:br|gzip)$/;

interface Packed {
  /** The file as it was when it was packed: another size or time, and it is packed anew. `ctimeMs`: a build that gives its files a fixed time cannot set this one. */
  size: number;
  mtimeMs: number;
  ctimeMs: number;
  /** The packed files' names; one not worth it is not there. */
  names: Partial<Record<Encoding, string>>;
}

type FileMark = Pick<Packed, 'size' | 'mtimeMs' | 'ctimeMs'>;
const same = (one: FileMark, other: FileMark): boolean => one.size === other.size && one.mtimeMs === other.mtimeMs && one.ctimeMs === other.ctimeMs;

export interface PackedFiles {
  /** Packs what these folders hold, and forgets what no folder holds any more. Done when all of them are. */
  prepare(roots: readonly string[]): Promise<void>;
  /** Sends the packed file for this request, or says no: the caller sends the file itself. Sets `Vary` in either case. */
  send(request: FastifyRequest, reply: FastifyReply, root: string, file: string): boolean;
  /** Finishes the file in hand and starts no other. */
  close(): Promise<void>;
}

const brotli = promisify(brotliCompress);
const unbrotli = promisify(brotliDecompress);
const gz = promisify(gzip);
const ungz = promisify(gunzip);

const PACK: Readonly<Record<Encoding, (bytes: Buffer) => Promise<Buffer>>> = {
  br: (bytes) => brotli(bytes, { params: { [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT, [constants.BROTLI_PARAM_QUALITY]: bytes.length <= BEST_UP_TO ? 11 : 9, [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length } }),
  gzip: (bytes) => gz(bytes, { level: 9 }),
};
const UNPACK: Readonly<Record<Encoding, (bytes: Buffer) => Promise<Buffer>>> = {
  br: (bytes) => unbrotli(bytes, { maxOutputLength: LARGEST }),
  gzip: (bytes) => ungz(bytes, { maxOutputLength: LARGEST }),
};

/** The first of ours an `Accept-Encoding` takes; null for none. */
export function encodingFor(accepts: string | undefined, there: Partial<Record<Encoding, unknown>>): Encoding | null {
  const taken = new Map<string, number>();
  for (const part of (accepts ?? '').toLowerCase().split(',')) {
    const [name = '', ...rest] = part.split(';').map((one) => one.trim());
    const q = rest.find((one) => one.startsWith('q='));
    const weight = q === undefined ? 1 : Number(q.slice(2));
    if (name !== '') taken.set(name, Number.isFinite(weight) ? weight : 0);
  }
  let best: Encoding | null = null;
  for (const one of ENCODINGS) {
    const weight = taken.get(one) ?? 0;
    if (there[one] !== undefined && weight > 0 && (best === null || weight > (taken.get(best) ?? 0))) best = one;
  }
  return best;
}

const packable = (file: string): boolean => TYPES[extname(file).toLowerCase()] !== undefined && !file.split(/[\\/]/).some((part) => part === '' || part.startsWith('.'));

export function createPackedFiles(deps: { dataDir: string; now?: () => number; warn?: (fields: Record<string, unknown>, message: string) => void }): PackedFiles {
  const dir = resolve(deps.dataDir, PACKED_DIR);
  /** By the file's whole path. */
  const known = new Map<string, Packed>();
  const waiting = new Set<string>();
  let line: Promise<void> = Promise.resolve();
  let closed = false;
  let walks = 0;
  /** One warning a server: a folder that cannot be written is said once, not once a file. */
  let warned = false;
  const now = deps.now ?? Date.now;
  let restsUntil = 0;

  const inLine = (work: () => Promise<void>): Promise<void> => {
    line = line.then(async () => {
      if (closed) return;
      await work().catch((error: unknown) => {
        if (!warned) deps.warn?.({ err: error }, 'an app\'s files could not be packed: they are sent as they are');
        warned = true;
      });
    });
    return line;
  };

  async function pack(path: string): Promise<void> {
    const is = await stat(path);
    const before = known.get(path);
    if (before !== undefined && same(before, is)) return;
    const names: Packed['names'] = {};
    if (is.isFile() && is.size >= SMALLEST && is.size <= LARGEST) {
      const bytes = await readFile(path);
      const hash = createHash('sha256').update(bytes).digest('hex');
      for (const encoding of ENCODINGS) {
        const name = `${hash}.${encoding}`;
        // One from before this start: taken as it is once it is seen to unpack to these very bytes.
        const kept = await readFile(join(dir, name)).then(async (there) => (await UNPACK[encoding](there)).equals(bytes)).catch(() => false);
        if (!kept) {
          const packed = await PACK[encoding](bytes);
          if (packed.length > bytes.length * WORTH) continue;
          const made = join(dir, `.${name}.${randomBytes(6).toString('hex')}`);
          try {
            await mkdir(dir, { recursive: true });
            await writeFile(made, packed);
            await rename(made, join(dir, name));
          } catch (error) {
            restsUntil = now() + REST_MS;
            await rm(made, { force: true }).catch(() => undefined);
            throw error;
          }
        }
        names[encoding] = name;
      }
    }
    known.set(path, { size: is.size, mtimeMs: is.mtimeMs, ctimeMs: is.ctimeMs, names });
  }

  const ask = (path: string): void => {
    if (closed || waiting.has(path) || now() < restsUntil) return;
    waiting.add(path);
    void inLine(async () => {
      waiting.delete(path);
      if (now() < restsUntil) return;
      // Gone meanwhile: the app was taken out.
      await pack(path).catch((error: unknown) => {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      });
    });
  };

  /** What no folder holds any more: out of memory, and its packed files off the disk. */
  async function forget(held: ReadonlySet<string>): Promise<void> {
    for (const path of [...known.keys()]) if (!held.has(path)) known.delete(path);
    const used = new Set([...known.values()].flatMap((one) => Object.values(one.names)));
    for (const name of await readdir(dir).catch(() => [])) {
      if (NAMED.test(name) ? !used.has(name) : name.startsWith('.')) await rm(join(dir, name), { force: true }).catch(() => undefined);
    }
  }

  return {
    async prepare(roots) {
      const mine = ++walks;
      const held = new Set<string>();
      for (const folder of new Set(roots.map((root) => resolve(root)))) {
        for (const file of await readdir(folder, { recursive: true }).catch(() => [])) if (packable(file)) held.add(join(folder, file));
      }
      for (const path of held) ask(path);
      // A later walk knows better what is held.
      await inLine(async () => {
        if (mine === walks) await forget(held);
      });
    },

    send(request, reply, root, file) {
      if (!packable(file)) return false;
      const vary = reply.getHeader('vary');
      const said = (Array.isArray(vary) ? vary : [vary]).flatMap((one) => String(one ?? '').split(',')).map((one) => one.trim()).filter((one) => one !== '');
      if (!said.some((one) => one === '*' || one.toLowerCase() === 'accept-encoding')) void reply.header('vary', [...said, 'Accept-Encoding'].join(', '));
      const path = resolve(root, file);
      const packed = known.get(path);
      let is: FileMark;
      try {
        is = statSync(path);
      } catch {
        return false;
      }
      if (packed === undefined || !same(packed, is)) {
        ask(path);
        return false;
      }
      // A part of a file is a part of the file itself.
      if (request.headers.range !== undefined) return false;
      const encoding = encodingFor(request.headers['accept-encoding'] as string | undefined, packed.names);
      if (encoding === null) return false;
      const name = packed.names[encoding]!;
      try {
        statSync(join(dir, name));
      } catch {
        // Cleared away by somebody: made again, and sent as it is until then.
        known.delete(path);
        ask(path);
        return false;
      }
      void reply.header('content-encoding', encoding).header('content-type', TYPES[extname(file).toLowerCase()]!);
      void reply.sendFile(name, dir, { contentType: false });
      return true;
    },

    async close() {
      closed = true;
      await line;
    },
  };
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A CLIENT FOR CLAMAV'S DAEMON (clamd), as its own manual describes the
 * protocol: one command per connection, each sent as `z<COMMAND>\0` and
 * answered with one line ending in `\0`.
 *
 *   PING      → `PONG`
 *   VERSION   → `ClamAV 1.4.1/27500/Fri Dec 11 09:21:03 2026`
 *   INSTREAM  → the file as chunks, each a four-byte big-endian length and
 *               that many bytes, ended by a zero length; answered
 *               `stream: OK`, `stream: <signature> FOUND`, or an `… ERROR`
 *               (`INSTREAM size limit exceeded. ERROR` past the daemon's
 *               `StreamMaxLength`, when it also closes the connection).
 *
 * Reached at a socket on this machine (`path`), or a host and port. Every
 * call has a deadline, and an answer longer than {@link CLAMD_REPLY_MAX} is
 * cut off: the daemon's own words are short. Nothing here throws for a
 * daemon that is down, slow or refusing: the answer says why, in one of a
 * few stable words ({@link ClamdFailure}).
 */
import { connect, type Socket } from 'node:net';

/** Where clamd listens: a socket on this machine, or a host and port (the address to dial, the name kept for logs). */
export type ClamdTarget = { path: string } | { host: string; port: number };

/** Why clamd gave no answer: a stable word, safe to show and to log. */
export type ClamdFailure = 'refused' | 'no-socket' | 'timeout' | 'too-big' | 'closed' | 'error' | 'not-clamd';

export type ClamdReply = { ok: true; line: string } | { ok: false; failure: ClamdFailure; detail?: string | undefined };

/** The longest answer kept from the daemon. */
export const CLAMD_REPLY_MAX = 4096;

/** The size of one INSTREAM chunk. */
const CHUNK = 64 * 1024;

/** A test's way in: the socket to talk through. Default `net.connect`. */
export type ClamdConnect = (target: ClamdTarget) => Socket;

const defaultConnect: ClamdConnect = (target) => ('path' in target ? connect({ path: target.path }) : connect({ host: target.host, port: target.port }));

function failureOf(error: unknown): ClamdFailure {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'ECONNREFUSED') return 'refused';
  if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'EACCES') return 'no-socket';
  if (code === 'ETIMEDOUT') return 'timeout';
  if (code === 'ECONNRESET' || code === 'EPIPE') return 'closed';
  return 'error';
}

/**
 * One conversation: the command, then whatever `body` writes, then the
 * daemon's one line. Settles once, on the line, an error, the deadline, or
 * the connection closing first.
 */
function converse(target: ClamdTarget, command: string, timeoutMs: number, body: ((socket: Socket) => Promise<void>) | null, open: ClamdConnect): Promise<ClamdReply> {
  return new Promise<ClamdReply>((resolve) => {
    let settled = false;
    let received = Buffer.alloc(0);
    const socket = open(target);
    const done = (reply: ClamdReply): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(reply);
    };
    const timer = setTimeout(() => done({ ok: false, failure: 'timeout' }), timeoutMs);
    const line = (): string => received.toString('utf8').replace(/\0[\s\S]*$/, '').trim();
    socket.on('data', (chunk: Buffer) => {
      received = Buffer.concat([received, chunk]).subarray(0, CLAMD_REPLY_MAX);
      if (received.includes(0) || received.length >= CLAMD_REPLY_MAX) done({ ok: true, line: line() });
    });
    socket.on('end', () => done(received.length > 0 ? { ok: true, line: line() } : { ok: false, failure: 'closed' }));
    socket.on('close', () => done(received.length > 0 ? { ok: true, line: line() } : { ok: false, failure: 'closed' }));
    socket.on('error', (error) => done(received.length > 0 ? { ok: true, line: line() } : { ok: false, failure: failureOf(error), detail: (error as { code?: string }).code }));
    socket.once('connect', () => {
      socket.write(`z${command}\0`);
      if (body === null) return;
      body(socket).catch((error: unknown) => {
        // The daemon may close mid-stream (past its size limit) and still say why: wait for its line, then settle.
        if (received.length === 0) setTimeout(() => done({ ok: false, failure: failureOf(error) }), 200);
      });
    });
  });
}

function write(socket: Socket, bytes: Uint8Array): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (socket.destroyed) {
      reject(Object.assign(new Error('closed'), { code: 'EPIPE' }));
      return;
    }
    socket.write(bytes, (error) => (error ? reject(error) : resolve()));
  });
}

function lengthOf(size: number): Buffer {
  const out = Buffer.alloc(4);
  out.writeUInt32BE(size, 0);
  return out;
}

/** `PING`: whether clamd is there and answering. */
export async function clamdPing(target: ClamdTarget, timeoutMs: number, open: ClamdConnect = defaultConnect): Promise<ClamdReply> {
  const reply = await converse(target, 'PING', timeoutMs, null, open);
  if (reply.ok && reply.line !== 'PONG') return { ok: false, failure: 'not-clamd' };
  return reply;
}

/** `VERSION`: the engine's version and its signatures' (`ClamAV 1.4.1/27500/…`). */
export async function clamdVersion(target: ClamdTarget, timeoutMs: number, open: ClamdConnect = defaultConnect): Promise<ClamdReply> {
  const reply = await converse(target, 'VERSION', timeoutMs, null, open);
  if (reply.ok && !/^ClamAV\s/i.test(reply.line)) return { ok: false, failure: 'not-clamd' };
  return reply;
}

/** What clamd said of one file. */
export type ClamdVerdict = { verdict: 'clean' } | { verdict: 'found'; name: string } | { verdict: 'unavailable'; reason: ClamdFailure };

/** Reads an INSTREAM answer: `stream: OK`, `stream: <name> FOUND`, or anything else, which is no answer. */
export function readInstreamReply(line: string): ClamdVerdict {
  const body = line.replace(/^stream:\s*/i, '');
  if (/^OK$/i.test(body)) return { verdict: 'clean' };
  const found = /^(.+?)\s+FOUND$/i.exec(body);
  if (found !== null) return { verdict: 'found', name: found[1]!.trim() };
  if (/size limit exceeded/i.test(line)) return { verdict: 'unavailable', reason: 'too-big' };
  return { verdict: 'unavailable', reason: /ERROR$/i.test(line) ? 'error' : 'not-clamd' };
}

/** `INSTREAM`: one file's bytes, whole or as they are read, and clamd's verdict on them. */
export async function clamdScan(target: ClamdTarget, source: Uint8Array | AsyncIterable<Uint8Array>, timeoutMs: number, open: ClamdConnect = defaultConnect): Promise<ClamdVerdict> {
  const reply = await converse(
    target,
    'INSTREAM',
    timeoutMs,
    async (socket) => {
      const pieces: AsyncIterable<Uint8Array> | Iterable<Uint8Array> = source instanceof Uint8Array ? [source] : source;
      for await (const piece of pieces) {
        for (let at = 0; at < piece.byteLength; at += CHUNK) {
          const part = piece.subarray(at, Math.min(piece.byteLength, at + CHUNK));
          await write(socket, lengthOf(part.byteLength));
          await write(socket, part);
        }
      }
      await write(socket, lengthOf(0));
    },
    open,
  );
  if (!reply.ok) return { verdict: 'unavailable', reason: reply.failure };
  return readInstreamReply(reply.line);
}

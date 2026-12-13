// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A stand-in for ClamAV's daemon, speaking its protocol (`src/files/clamd.ts`)
 * on a socket of its own in a temporary folder: `zPING\0`, `zVERSION\0` and
 * `zINSTREAM\0` with its length-prefixed chunks.
 *
 * It "finds" the standard anti-virus test file, and anything holding the
 * {@link FAKE_MALWARE} marker, and nothing else. `mode` makes it misbehave as
 * a real daemon can: `down` (closes at once), `slow` (never answers),
 * `confused` (answers as something that is not clamd). Past `maxBytes` of a
 * stream it says its size limit was exceeded and closes, as clamd does past
 * `StreamMaxLength`.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const FAKE_MALWARE = 'THIS-FILE-IS-PRETEND-MALWARE';
export const FAKE_CLAMD_VERSION = 'ClamAV 1.4.1/27500/Fri Dec 11 09:21:03 2026';

export interface FakeClamd {
  path: string;
  mode: 'ok' | 'down' | 'slow' | 'confused';
  maxBytes: number;
  /** Every command received, in order. */
  commands: string[];
  /** The bytes of every stream scanned, in order. */
  streams: Buffer[];
  close(): Promise<void>;
}

const TEST_FILE_MARK = ['EICAR-STANDARD', 'ANTIVIRUS-TEST-FILE'].join('-');

export async function startFakeClamd(): Promise<FakeClamd> {
  const dir = mkdtempSync(join(tmpdir(), 'clamd-'));
  const path = join(dir, 'clamd.sock');
  const sockets = new Set<Socket>();
  const fake: FakeClamd = {
    path,
    mode: 'ok',
    maxBytes: 25 * 1024 * 1024,
    commands: [],
    streams: [],
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      rmSync(dir, { recursive: true, force: true });
    },
  };

  const server: Server = createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => undefined);
    if (fake.mode === 'down') {
      socket.destroy();
      return;
    }
    let buffer = Buffer.alloc(0);
    let command: string | null = null;
    const chunks: Buffer[] = [];
    let total = 0;
    let finished = false;
    const answer = (line: string): void => {
      if (fake.mode === 'slow') return;
      socket.end(`${fake.mode === 'confused' ? 'HTTP/1.1 400 Bad Request' : line}\0`);
    };
    socket.on('data', (data: Buffer) => {
      if (finished) return;
      buffer = Buffer.concat([buffer, data]);
      if (command === null) {
        const end = buffer.indexOf(0);
        if (end < 0) return;
        command = buffer.subarray(1, end).toString('utf8');
        fake.commands.push(command);
        buffer = buffer.subarray(end + 1);
        if (command === 'PING') return answer('PONG');
        if (command === 'VERSION') return answer(FAKE_CLAMD_VERSION);
        if (command !== 'INSTREAM') return answer('UNKNOWN COMMAND');
      }
      while (buffer.length >= 4) {
        const size = buffer.readUInt32BE(0);
        if (size === 0) {
          const whole = Buffer.concat(chunks);
          fake.streams.push(whole);
          const text = whole.toString('latin1');
          return answer(text.includes(TEST_FILE_MARK) ? 'stream: Eicar-Test-Signature FOUND' : text.includes(FAKE_MALWARE) ? 'stream: Pretend.Malware-1 FOUND' : 'stream: OK');
        }
        if (buffer.length < 4 + size) return;
        chunks.push(buffer.subarray(4, 4 + size));
        total += size;
        buffer = buffer.subarray(4 + size);
        if (total > fake.maxBytes) {
          finished = true;
          answer('INSTREAM size limit exceeded. ERROR');
          return;
        }
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(path, () => resolve()));
  return fake;
}

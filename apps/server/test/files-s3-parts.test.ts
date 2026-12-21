// SPDX-License-Identifier: MIT
/**
 * The s3 driver with large files and a target that is briefly busy, against
 * the in-process protocol stub: a file past the threshold goes in parts,
 * each with its own length and hash, and arrives whole; a part refused for
 * good takes the upload back; a 503, a 500 or a dropped connection is asked
 * again, and a 403 is not; a 200 that says an error is an error.
 */
import { createHash, randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createS3Driver } from '../src/files/drivers/s3.js';
import { startS3Stub, type S3Stub } from './helpers/s3-stub.js';

const MIB = 1024 * 1024;

describe('the s3 driver, in parts and asked again', () => {
  let stub: S3Stub;
  let dir: string;
  beforeEach(async () => {
    stub = await startS3Stub();
    dir = await mkdtemp(join(tmpdir(), 'adminium-s3-parts-'));
  });
  afterEach(async () => {
    await stub.close();
    await rm(dir, { recursive: true, force: true });
  });

  const driver = (fetchImpl?: typeof fetch) =>
    createS3Driver({
      config: { endpoint: stub.endpoint, region: 'us-east-1', bucket: stub.bucket, prefix: 'p', forcePathStyle: true },
      credentials: { accessKeyId: 'AK', secretAccessKey: 'SK' },
      multipart: { thresholdBytes: 6 * MIB, partBytes: 5 * MIB },
      retryDelaysMs: [0, 0, 0],
      ...(fetchImpl === undefined ? {} : { fetchImpl }),
    });
  const spool = async (bytes: Buffer) => {
    const path = join(dir, `spool-${String(bytes.byteLength)}`);
    await writeFile(path, bytes);
    return { path, sizeBytes: bytes.byteLength, mime: 'video/mp4', sha256: createHash('sha256').update(bytes).digest('hex') };
  };

  it('sends a large file in parts, each signed over its own bytes, and it arrives whole', async () => {
    const bytes = randomBytes(12 * MIB + 123);
    await driver().put('p/film.mp4', await spool(bytes));
    expect(stub.objects.get('p/film.mp4')?.body.equals(bytes)).toBe(true);
    expect(stub.objects.get('p/film.mp4')?.contentType).toBe('video/mp4');
    const parts = stub.log.filter((entry) => entry.method === 'PUT');
    expect(parts).toHaveLength(3);
    expect(parts.every((entry) => entry.payloadHashMatched === true && entry.unchunked === true)).toBe(true);
    expect(stub.uploads.size).toBe(0);
    // A file under the threshold is one PUT.
    await driver().put('p/small.mp4', await spool(randomBytes(MIB)));
    expect(stub.log.filter((entry) => entry.method === 'PUT')).toHaveLength(4);
    expect(stub.log.filter((entry) => entry.method === 'POST')).toHaveLength(2);
  });

  it('asks a busy target again, a part too, and the file still arrives whole', async () => {
    const bytes = randomBytes(11 * MIB);
    // The begin, then the first part: each refused once.
    stub.failNext.push(503);
    const s = driver();
    const source = await spool(bytes);
    const put = s.put('p/busy.mp4', source);
    await new Promise((done) => setTimeout(done, 20));
    stub.failNext.push(500);
    await put;
    expect(stub.objects.get('p/busy.mp4')?.body.equals(bytes)).toBe(true);
    expect(stub.log.filter((entry) => entry.status >= 500)).toHaveLength(2);
  });

  it('asks again when the connection drops, and not when the answer is no', async () => {
    let calls = 0;
    const flaky: typeof fetch = async (input, init) => {
      calls += 1;
      if (calls <= 2) throw new TypeError('fetch failed');
      return fetch(input, init);
    };
    await driver(flaky).put('p/a.txt', await spool(Buffer.from('hello')));
    expect(stub.objects.get('p/a.txt')?.body.toString()).toBe('hello');
    expect(calls).toBe(3);

    let refused = 0;
    const no: typeof fetch = async () => {
      refused += 1;
      return new Response('<Error><Code>AccessDenied</Code><Message>No</Message></Error>', { status: 403 });
    };
    await expect(driver(no).open('p/a.txt')).rejects.toThrow('AccessDenied: No');
    expect(refused).toBe(1);

    // Still busy after every try: the last answer is the error.
    stub.failNext.push(503, 503, 503, 503);
    await expect(driver().open('p/a.txt')).rejects.toThrow('SlowDown');
  });

  it('takes the upload back when a part is refused for good', async () => {
    const bytes = randomBytes(11 * MIB);
    let n = 0;
    const breaksPartTwo: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.includes('partNumber=2')) {
        n += 1;
        return new Response('<Error><Code>EntityTooSmall</Code><Message>Too small</Message></Error>', { status: 400 });
      }
      return fetch(input, init);
    };
    await expect(driver(breaksPartTwo).put('p/broken.mp4', await spool(bytes))).rejects.toThrow('EntityTooSmall');
    expect(n).toBe(1);
    expect(stub.uploads.size).toBe(0);
    expect(stub.objects.has('p/broken.mp4')).toBe(false);
    expect(stub.log.some((entry) => entry.method === 'DELETE')).toBe(true);
  });

  it('reads an error in a completion answered 200', async () => {
    const bytes = randomBytes(7 * MIB);
    const lies: typeof fetch = async (input, init) => {
      if (String(input).includes('uploadId=') && init?.method === 'POST') return new Response('<Error><Code>InternalError</Code><Message>Completion failed</Message></Error>', { status: 200 });
      return fetch(input, init);
    };
    await expect(driver(lies).put('p/lie.mp4', await spool(bytes))).rejects.toThrow('InternalError: Completion failed');
    expect(stub.uploads.size).toBe(0);
  });

  it('refuses an answer to the begin that names no upload, and a part with no ETag', async () => {
    const source = await spool(randomBytes(7 * MIB));
    const noId: typeof fetch = async (input, init) => (init?.method === 'POST' ? new Response('<x/>', { status: 200 }) : fetch(input, init));
    await expect(driver(noId).put('p/x.mp4', source)).rejects.toThrow('named no upload');
    const noEtag: typeof fetch = async (input, init) => {
      const res = await fetch(input, init);
      return String(input).includes('partNumber=') ? new Response(null, { status: 200 }) : res;
    };
    await expect(driver(noEtag).put('p/y.mp4', source)).rejects.toThrow('no ETag');
    expect(stub.uploads.size).toBe(0);
  });
});

// ── against a real S3 server (CI's): the parts' signatures, which the stub cannot check ─────

const s3Url = process.env['TEST_S3_URL'];
describe.skipIf(s3Url === undefined)('the s3 driver in parts, against TEST_S3_URL', () => {
  it('sends a file in parts a real server takes, and reads it back whole', async () => {
    const url = new URL(s3Url!);
    const bucket = url.pathname.replace(/^\/+|\/+$/g, '');
    const credentials = { accessKeyId: decodeURIComponent(url.username), secretAccessKey: decodeURIComponent(url.password) };
    url.username = '';
    url.password = '';
    url.pathname = '';
    const real = createS3Driver({
      config: { endpoint: url.toString().replace(/\/+$/, ''), region: process.env['TEST_S3_REGION'] ?? 'us-east-1', bucket, prefix: 'adminium-test', forcePathStyle: true },
      credentials,
      multipart: { thresholdBytes: 6 * MIB, partBytes: 5 * MIB },
    });
    const dir = await mkdtemp(join(tmpdir(), 'adminium-s3-real-'));
    const bytes = randomBytes(11 * MIB + 7);
    const path = join(dir, 'spool');
    await writeFile(path, bytes);
    const key = `adminium-test/parts-${String(Date.now())}.bin`;
    try {
      await real.put(key, { path, sizeBytes: bytes.byteLength, mime: 'application/octet-stream', sha256: createHash('sha256').update(bytes).digest('hex') });
      expect((await real.head(key))?.sizeBytes).toBe(bytes.byteLength);
      const chunks: Buffer[] = [];
      for await (const chunk of (await real.open(key)).stream) chunks.push(chunk as Buffer);
      expect(Buffer.concat(chunks).equals(bytes)).toBe(true);
    } finally {
      await real.remove(key);
      await rm(dir, { recursive: true, force: true });
    }
  }, 60_000);
});

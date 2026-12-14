// SPDX-License-Identifier: MIT
/**
 * The release leg against a stand-in bucket and download host: what a ledger row
 * may conclude, and from what. Every address is loopback and answered in memory.
 */
import { describe, expect, it } from 'vitest';

import {
  DOWNLOAD_HOST,
  R2Error,
  assertMinimumReleased,
  compareVersions,
  createR2,
  download,
  newestAdminium,
  objectKeyFor,
  publicBaseFromEnv,
  publishObject,
  r2ConfigFromEnv,
  readBack,
  registryFromEnv,
  sign,
  sriOf,
} from '../../src/cli/r2.js';
import { PUBLIC, REGISTRY, S3, fakeNetwork, releaseEnv } from './fake-network.js';

const bytes = new TextEncoder().encode('a released file');
const config = r2ConfigFromEnv(releaseEnv());

describe('the bucket path', () => {
  it('is the server catalog layout, an rc tail included', () => {
    expect(objectKeyFor({ kind: 'app', key: 'hotel-reservations', version: '0.1.4' })).toBe('apps/hotel-reservations/hotel-reservations-0.1.4.tgz');
    expect(objectKeyFor({ kind: 'add-on', key: 'invoices', version: '1.0.0-rc.1+b.2' })).toBe('add-ons/invoices/invoices-1.0.0-rc.1+b.2.tgz');
  });

  it('refuses a key, a version or a kind outside the grammar', () => {
    expect(() => objectKeyFor({ kind: 'app', key: 'Hotel', version: '0.1.0' })).toThrow('not a key');
    expect(() => objectKeyFor({ kind: 'app', key: 'hotel', version: '1.0' })).toThrow('not an exact version');
    expect(() => objectKeyFor({ kind: 'skin', key: 'hotel', version: '1.0.0' })).toThrow('unknown kind');
  });
});

describe('the configuration', () => {
  it('names what is missing and never a value', () => {
    let caught: unknown;
    try {
      r2ConfigFromEnv({ R2_ACCOUNT_ID: '0123456789abcdef0123456789abcdef', R2_SECRET_ACCESS_KEY: 'test-secret-value' });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(R2Error);
    expect((caught as R2Error).stage).toBe('config');
    expect((caught as Error).message).toContain('needs R2_BUCKET, R2_ACCESS_KEY_ID.');
    expect((caught as Error).message).not.toContain('test-secret-value');
  });

  it('refuses an account, a bucket or a jurisdiction that cannot be one', () => {
    expect(() => r2ConfigFromEnv(releaseEnv({ R2_ACCOUNT_ID: 'abc' }))).toThrow('32-character');
    expect(() => r2ConfigFromEnv(releaseEnv({ R2_BUCKET: 'B' }))).toThrow('not an R2 bucket name');
    expect(() => r2ConfigFromEnv(releaseEnv({ R2_JURISDICTION: 'us' }))).toThrow('eu or fedramp');
  });

  it('builds the real endpoint, with a jurisdiction, and marks a loopback stand-in as a test', () => {
    const real = r2ConfigFromEnv({ ...releaseEnv(), ADMINIUM_DOWNLOADS_TEST_S3_ENDPOINT: '', ADMINIUM_DOWNLOADS_TEST_PUBLIC_BASE: '', R2_JURISDICTION: 'eu' });
    expect(real.endpoint).toBe('https://0123456789abcdef0123456789abcdef.eu.r2.cloudflarestorage.com');
    expect(real.publicBase).toBe(`https://${DOWNLOAD_HOST}`);
    expect(real.test).toBe(false);
    expect(config.test).toBe(true);
    expect(publicBaseFromEnv({})).toBe(`https://${DOWNLOAD_HOST}`);
    expect(registryFromEnv({})).toBe('https://registry.npmjs.org');
    expect(registryFromEnv({ ADMINIUM_RELEASE_TEST_REGISTRY: `${REGISTRY}/` })).toBe(REGISTRY);
  });

  it('honours a stand-in only on loopback', () => {
    expect(() => publicBaseFromEnv({ ADMINIUM_DOWNLOADS_TEST_PUBLIC_BASE: 'https://downloads.example.com' })).toThrow('only at a loopback test server');
    expect(() => publicBaseFromEnv({ ADMINIUM_DOWNLOADS_TEST_PUBLIC_BASE: 'not a url' })).toThrow('is not a URL');
  });
});

describe('the signer', () => {
  it('signs every header but host, with the scope R2 reads', () => {
    const headers = sign({ method: 'GET', url: `${S3}/b/k?x=1&a=2`, headers: { 'X-Extra': '  a   b ' }, payloadSha256: 'e3b0' }, { accessKeyId: 'AKID', secretAccessKey: 'test' }, new Date('2026-12-14T10:00:00.000Z'));
    expect(headers['x-amz-date']).toBe('20261214T100000Z');
    expect(headers['host']).toBeUndefined();
    expect(headers['authorization']).toMatch(/^AWS4-HMAC-SHA256 Credential=AKID\/20261214\/auto\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date;x-extra, Signature=[0-9a-f]{64}$/);
  });
});

describe('versions', () => {
  it('orders by semver precedence, a pre-release below its release', () => {
    expect(compareVersions('0.4.0-rc.5', '0.3.99')).toBe(1);
    expect(compareVersions('0.4.0-rc.5', '0.4.0')).toBe(-1);
    expect(compareVersions('0.4.0', '0.4.0-rc.5')).toBe(1);
    expect(compareVersions('0.4.0-rc.10', '0.4.0-rc.9')).toBe(1);
    expect(compareVersions('1.0.0-alpha', '1.0.0-alpha.1')).toBe(-1);
    expect(compareVersions('1.0.0-alpha.1', '1.0.0-alpha')).toBe(1);
    expect(compareVersions('1.0.0-1', '1.0.0-alpha')).toBe(-1);
    expect(compareVersions('1.0.0-beta', '1.0.0-alpha')).toBe(1);
    expect(compareVersions('1.0.0-alpha', '1.0.0-beta')).toBe(-1);
    expect(compareVersions('1.0.0+a', '1.0.0+b')).toBe(0);
    expect(compareVersions('1.0.0-rc.1', '1.0.0-rc.1')).toBe(0);
    expect(() => compareVersions('one', '1.0.0')).toThrow('not comparable');
  });

  it('reads the newest Adminium as the greater of latest and next', async () => {
    const net = fakeNetwork();
    expect(await newestAdminium({ registry: REGISTRY, fetchImpl: net.fetch })).toBe('0.4.0-rc.5');
    net.tags = { latest: '0.4.0', next: '0.4.0-rc.5' };
    expect(await newestAdminium({ registry: REGISTRY, fetchImpl: net.fetch })).toBe('0.4.0');
    net.tags = { latest: 'nonsense' };
    await expect(newestAdminium({ registry: REGISTRY, fetchImpl: net.fetch })).rejects.toThrow('names no latest or next version');
    expect(net.calls[0]).toBe(`GET ${REGISTRY}/@adminiumjs%2fadminium`);
  });

  it('says why the registry could not be read', async () => {
    await expect(newestAdminium({ registry: REGISTRY, fetchImpl: () => Promise.resolve(new Response('', { status: 503 })) })).rejects.toThrow('answered HTTP 503');
    await expect(newestAdminium({ registry: REGISTRY, fetchImpl: () => Promise.reject(new Error('offline', { cause: new Error('ECONNREFUSED') })) })).rejects.toThrow('ECONNREFUSED');
    await expect(newestAdminium({ registry: REGISTRY, fetchImpl: () => Promise.resolve(new Response('not json')) })).rejects.toThrow('names no latest');
  });

  it('takes an rc floor once that rc is published, compared as the server does (an rc below its release)', () => {
    const manifest = (min: unknown): unknown => ({ key: 'hotel', version: '0.1.4', compatibility: { minAdminiumVersion: min } });
    expect(assertMinimumReleased(manifest('0.4.0-rc.5'), '0.4.0-rc.5')).toBe('0.4.0-rc.5');
    expect(assertMinimumReleased(manifest('0.4.0-rc.5'), '0.4.0')).toBe('0.4.0-rc.5');
    expect(assertMinimumReleased(manifest('0.4.0-rc.9'), '0.4.0-rc.10')).toBe('0.4.0-rc.9');
    expect(() => assertMinimumReleased(manifest('0.4.0'), '0.4.0-rc.5')).toThrow('claims it needs Adminium 0.4.0,');
    expect(() => assertMinimumReleased(manifest('0.4.0-rc.6'), '0.4.0-rc.5')).toThrow('claims it needs Adminium 0.4.0-rc.6');
    expect(() => assertMinimumReleased(manifest('0.4.0-rc.10'), '0.4.0-rc.9')).toThrow('claims it needs Adminium 0.4.0-rc.10');
    expect(assertMinimumReleased(manifest('0.3.99'), '0.4.0-rc.5')).toBe('0.3.99');
    expect(() => assertMinimumReleased(manifest('0.4.1'), '0.4.0-rc.5')).toThrow('hotel@0.1.4 claims it needs Adminium 0.4.1');
    expect(() => assertMinimumReleased(manifest(undefined), '0.4.0')).toThrow('no compatibility.minAdminiumVersion');
    expect(() => assertMinimumReleased(null, '0.4.0')).toThrow('undefined@undefined');
  });
});

describe('the public read-back', () => {
  const url = `${PUBLIC}/apps/a/a-1.0.0.tgz`;

  it('waits out a miss, then hashes what is served', async () => {
    const net = fakeNetwork();
    net.bucket.set('apps/a/a-1.0.0.tgz', bytes);
    net.publicMisses.push(404, 503);
    const waited: string[] = [];
    const got = await readBack({ url, integrity: sriOf(bytes), waitMs: 1000, pollMs: 1, fetchImpl: net.fetch, onWait: (why) => waited.push(why) });
    expect(waited).toEqual(['HTTP 404', 'HTTP 503']);
    expect(got).toMatchObject({ lastModified: 'Mon, 14 Dec 2026 10:00:00 GMT', cache: 'MISS' });
  });

  it('stops at once on other bytes or another status, and gives up when the wait runs out', async () => {
    const net = fakeNetwork();
    net.publicBytes = new TextEncoder().encode('<html>challenge</html>');
    await expect(readBack({ url, integrity: sriOf(bytes), fetchImpl: net.fetch })).rejects.toThrow('bytes of application/octet-stream hashing to');
    await expect(readBack({ url, integrity: sriOf(bytes), fetchImpl: () => Promise.resolve(new Response('no', { status: 403 })) })).rejects.toThrow('answered HTTP 403');
    await expect(readBack({ url, integrity: sriOf(bytes), waitMs: 0, pollMs: 1, fetchImpl: () => Promise.resolve(new Response('no', { status: 404 })) })).rejects.toThrow('is still not served (HTTP 404)');
    await expect(readBack({ url, integrity: sriOf(bytes), waitMs: 0, pollMs: 1, fetchImpl: () => Promise.reject(new Error('reset')) })).rejects.toThrow('is still not served (GET');
  });

  it('refuses a body past the size cap and a body cut short', async () => {
    const big = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new Uint8Array(8 * 1024 * 1024));
      },
    });
    await expect(download(url, { fetchImpl: () => Promise.resolve(new Response(big)) })).rejects.toThrow('exceeded');
    const cut = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(4));
        controller.error(new Error('socket hang up'));
      },
    });
    await expect(download(url, { fetchImpl: () => Promise.resolve(new Response(cut)) })).rejects.toThrow('reading');
    expect(await download(url, { fetchImpl: () => Promise.resolve(new Response(null, { status: 204 })) })).toMatchObject({ status: 204, bytes: null });
  });
});

describe('the publish leg', () => {
  const release = { config, kind: 'app' as const, key: 'hotel', version: '0.1.4', bytes, waitMs: 10, pollMs: 1 };

  it('uploads what is absent, refusing to replace, and returns once the public host serves it', async () => {
    const net = fakeNetwork();
    const log: string[] = [];
    const done = await publishObject({ ...release, fetchImpl: net.fetch, log: (line) => log.push(line) });
    expect(done).toMatchObject({ status: 'uploaded', objectKey: 'apps/hotel/hotel-0.1.4.tgz', url: `${PUBLIC}/apps/hotel/hotel-0.1.4.tgz`, integrity: sriOf(bytes) });
    expect(net.calls.map((c) => c.split(' ')[0])).toEqual(['HEAD', 'PUT', 'GET']);
    expect(net.sent[1]).toMatchObject({ 'if-none-match': '*', 'cache-control': 'public, max-age=31536000, immutable' });
    expect(log).toEqual(['uploaded: apps/hotel/hotel-0.1.4.tgz', `served with this build's sha512: ${PUBLIC}/apps/hotel/hotel-0.1.4.tgz`]);
  });

  it('finishes a rerun with the same bytes, and stops a rerun with other bytes', async () => {
    const net = fakeNetwork();
    net.bucket.set('apps/hotel/hotel-0.1.4.tgz', bytes);
    expect((await publishObject({ ...release, fetchImpl: net.fetch })).status).toBe('present');
    net.bucket.set('apps/hotel/hotel-0.1.4.tgz', new TextEncoder().encode('other'));
    await expect(publishObject({ ...release, fetchImpl: net.fetch })).rejects.toThrow('Version 0.1.4 is burned');
  });

  it('reads a file written meanwhile (412) as present when its bytes are the same', async () => {
    const net = fakeNetwork();
    net.headStatus = 404;
    net.bucket.set('apps/hotel/hotel-0.1.4.tgz', bytes);
    expect((await publishObject({ ...release, fetchImpl: net.fetch })).status).toBe('present');
  });

  it("stops on a bucket answer it cannot read", async () => {
    const net = fakeNetwork();
    net.headStatus = 403;
    await expect(publishObject({ ...release, fetchImpl: net.fetch })).rejects.toThrow('HEAD apps/hotel/hotel-0.1.4.tgz answered HTTP 403');
    net.headStatus = 404;
    net.putStatus = 500;
    await expect(publishObject({ ...release, fetchImpl: net.fetch })).rejects.toThrow('PUT apps/hotel/hotel-0.1.4.tgz answered HTTP 500: refused');
    net.headStatus = 200;
    await expect(publishObject({ ...release, fetchImpl: net.fetch })).rejects.toThrow('exists, but GET answered HTTP 404: gone');
    await expect(createR2(config, { fetchImpl: () => Promise.reject(new Error('offline')) }).head('k')).rejects.toThrow('HEAD k failed: offline');
  });
});

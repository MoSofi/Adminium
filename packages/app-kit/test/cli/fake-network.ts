// SPDX-License-Identifier: MIT
/**
 * A stand-in for the network a release talks to: the npm registry, the bucket's
 * S3 API and the public download host, all on loopback addresses that are
 * never dialled. Each request is answered from memory and recorded.
 */
export const REGISTRY = 'http://127.0.0.1:9/registry';
export const S3 = 'http://127.0.0.1:9/s3';
export const PUBLIC = 'http://127.0.0.1:9/public';

export interface FakeNetwork {
  fetch: typeof fetch;
  /** Object key → bytes, what the bucket holds. */
  bucket: Map<string, Uint8Array>;
  /** `METHOD url` per request, in order. */
  calls: string[];
  /** The headers each bucket request was sent with. */
  sent: Record<string, string>[];
  tags: Record<string, unknown>;
  /** Answers the public host gives before it serves the object (404s, 503s), one per request. */
  publicMisses: number[];
  /** Replaces the bucket's answer to a PUT. */
  putStatus?: number;
  /** Replaces the bucket's answer to a HEAD. */
  headStatus?: number;
  /** Serves these bytes publicly instead of the bucket's. */
  publicBytes?: Uint8Array;
  lastModified: string | null;
}

export function fakeNetwork({ bucketName = 'downloads' }: { bucketName?: string } = {}): FakeNetwork {
  const net: FakeNetwork = {
    bucket: new Map(),
    calls: [],
    sent: [],
    tags: { latest: '0.3.99', next: '0.4.0-rc.5' },
    publicMisses: [],
    lastModified: 'Mon, 14 Dec 2026 10:00:00 GMT',
    fetch: (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      net.calls.push(`${method} ${url}`);
      if (url.startsWith(`${REGISTRY}/`)) {
        return Promise.resolve(new Response(JSON.stringify({ 'dist-tags': net.tags }), { status: 200 }));
      }
      if (url.startsWith(`${S3}/${bucketName}/`)) {
        net.sent.push({ ...(init?.headers as Record<string, string>) });
        const key = decodeURIComponent(url.slice(`${S3}/${bucketName}/`.length));
        const held = net.bucket.get(key);
        if (method === 'HEAD') return Promise.resolve(new Response(null, { status: net.headStatus ?? (held === undefined ? 404 : 200) }));
        if (method === 'GET') return Promise.resolve(held === undefined ? new Response('gone', { status: 404 }) : new Response(held, { status: 200 }));
        if (method === 'PUT') {
          if (net.putStatus !== undefined) return Promise.resolve(new Response('refused', { status: net.putStatus }));
          if (held !== undefined) return Promise.resolve(new Response('exists', { status: 412 }));
          net.bucket.set(key, new Uint8Array(init?.body as Uint8Array));
          return Promise.resolve(new Response('', { status: 200 }));
        }
      }
      if (url.startsWith(`${PUBLIC}/`)) {
        const miss = net.publicMisses.shift();
        if (miss !== undefined) return Promise.resolve(new Response('not yet', { status: miss }));
        const bytes = net.publicBytes ?? net.bucket.get(url.slice(`${PUBLIC}/`.length));
        if (bytes === undefined) return Promise.resolve(new Response('missing', { status: 404 }));
        const headers: Record<string, string> = { 'content-type': 'application/octet-stream', 'cf-cache-status': 'MISS' };
        if (net.lastModified !== null) headers['last-modified'] = net.lastModified;
        return Promise.resolve(new Response(bytes, { status: 200, headers }));
      }
      return Promise.reject(new Error(`the test network has no ${url}`));
    },
  };
  return net;
}

/** The environment a release runs with against the stand-in. Test values only. */
export function releaseEnv(extra: Record<string, string> = {}): Record<string, string> {
  return {
    R2_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
    R2_BUCKET: 'downloads',
    R2_ACCESS_KEY_ID: 'test-access-key',
    R2_SECRET_ACCESS_KEY: 'test-secret-value',
    ADMINIUM_DOWNLOADS_TEST_S3_ENDPOINT: S3,
    ADMINIUM_DOWNLOADS_TEST_PUBLIC_BASE: PUBLIC,
    ADMINIUM_RELEASE_TEST_REGISTRY: REGISTRY,
    ...extra,
  };
}

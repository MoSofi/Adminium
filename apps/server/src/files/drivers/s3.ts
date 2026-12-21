// SPDX-License-Identifier: MIT
/**
 * The `s3` driver.
 *
 * ONE driver for every S3-compatible target: AWS, DigitalOcean Spaces,
 * Cloudflare R2, Backblaze B2, Wasabi, Tigris, MinIO, Garage, SeaweedFS,
 * Supabase Storage, and Google Cloud Storage through its HMAC interop layer.
 * What differs between them is three config fields — endpoint, region and
 * path-style — not code.
 *
 * FOUR VERBS, `fetch`, AND NOTHING ELSE. Node ≥ 22 has global `fetch`
 * (undici), `ReadableStream` and `crypto.subtle`, so there is no HTTP client
 * to add and no SDK to carry.
 *
 * THE PUT BODY IS A FILE STREAM WITH AN EXACT `Content-Length`. undici accepts
 * a `Readable` as a body, but only sends it unchunked when the length is
 * declared — and a chunked PUT against a signature computed over the real
 * payload hash is a 403 on some targets and a 501 on others. The spool
 * knows the length, which is the whole reason it exists. `duplex: 'half'` is
 * required by the fetch spec for any streaming request body.
 *
 * A LARGE FILE GOES IN PARTS. Past {@link S3_MULTIPART_THRESHOLD} (a film,
 * an archive) the PUT is a multipart upload: parts of
 * {@link S3_PART_BYTES} or more, each read from the spool with its own
 * length and hash, and the upload taken back when a part cannot be sent. A
 * single PUT stops at 5 GiB on S3 and less on some targets; parts also mean
 * a dropped connection costs one part, not the whole file.
 *
 * A BUSY OR BRIEFLY GONE TARGET IS ASKED AGAIN. A connection that fails, a
 * 500, 502, 503 or 504, and a 429 (`SlowDown`) are tried again, at most
 * {@link S3_RETRY_DELAYS_MS}`.length` times, after those waits. Every verb
 * the driver sends is safe to send twice: a PUT writes the same bytes under
 * the same key, a part the same part. Anything else (a 403, a 404, a wrong
 * signature) is the answer and is not asked again.
 *
 * ERRORS SURFACE THE PROVIDER'S OWN WORDS. S3 answers failures as an XML
 * document with a `<Code>` and a `<Message>`; those are what an operator
 * searches for, so they are extracted and passed through rather than replaced
 * with a status number.
 */

import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { Readable } from 'node:stream';

import type { S3DestinationConfig } from '@adminium/meta';
import { newId } from '@adminium/meta';

import {
  fetchWithoutRedirects,
  FileDriverError,
  FileNotFoundError,
  type ByteRange,
  type FileDriver,
  type KeyRequest,
  type OpenedBytes,
  type ProbeResult,
  type PutSource,
  type PresignedGet,
  type PresignInput,
} from './driver.js';
import { datedKey, isSafeRemoteKey } from './keys.js';
import { EMPTY_SHA256, presignGet, signRequest, uriEncode, type SigV4Credentials } from './sigv4.js';

/** From this size a PUT goes in parts. */
export const S3_MULTIPART_THRESHOLD = 64 * 1024 * 1024;
/** The size of each part (S3's floor is 5 MiB for every part but the last; its ceiling 10,000 parts). */
export const S3_PART_BYTES = 16 * 1024 * 1024;
/** The waits before each try again of a request a busy or briefly gone target refused. */
export const S3_RETRY_DELAYS_MS: readonly number[] = [250, 1_000, 3_000];
/** The statuses that mean "not now" rather than "no". */
const RETRIED_STATUSES: ReadonlySet<number> = new Set([429, 500, 502, 503, 504]);

export interface S3DriverOptions {
  config: S3DestinationConfig;
  credentials: SigV4Credentials;
  /** Injectable for tests; defaults to global fetch. */
  fetchImpl?: typeof fetch;
  /** Tests set smaller parts, and waits of nothing. */
  multipart?: { thresholdBytes: number; partBytes: number };
  retryDelaysMs?: readonly number[];
}

/** `<Code>NoSuchKey</Code><Message>…</Message>` → `NoSuchKey: …`. */
function describeS3Error(status: number, body: string): string {
  const code = /<Code>([^<]+)<\/Code>/.exec(body)?.[1];
  const message = /<Message>([^<]+)<\/Message>/.exec(body)?.[1];
  if (code === undefined) return `HTTP ${String(status)}${body === '' ? '' : `: ${body.slice(0, 300)}`}`;
  return message === undefined ? `${code} (HTTP ${String(status)})` : `${code}: ${message}`;
}

/**
 * Where every request for this bucket goes, without the key. AWS's own
 * endpoints are derived from the region; everything else is configured.
 * `endpoint` is stored WITHOUT the bucket in it, so switching between
 * path-style and virtual-host style is a boolean, not a re-typed URL. The
 * address guard reads this too, so it checks the host the requests use.
 */
export function s3BucketUrl(config: S3DestinationConfig): string {
  const origin = (config.endpoint ?? `https://s3.${config.region}.amazonaws.com`).replace(/\/+$/, '');
  if (config.forcePathStyle) return `${origin}/${config.bucket}`;
  const url = new URL(origin);
  url.host = `${config.bucket}.${url.host}`;
  return url.origin;
}

export function createS3Driver(opts: S3DriverOptions): FileDriver {
  const { config, credentials } = opts;
  // Every request, the probe's included, refuses redirects.
  const doFetch = fetchWithoutRedirects(opts.fetchImpl ?? fetch);

  function urlFor(key: string): string {
    if (!isSafeRemoteKey(key)) {
      throw new FileDriverError(`unsafe storage key: ${JSON.stringify(key)}`);
    }
    // Each segment encoded once, separators preserved — the signer canonicalises
    // the same way, and a mismatch here is a 403 with no explanation.
    return `${s3BucketUrl(config)}/${uriEncode(key, false)}`;
  }

  const retryDelays = opts.retryDelaysMs ?? S3_RETRY_DELAYS_MS;
  const multipart = opts.multipart ?? { thresholdBytes: S3_MULTIPART_THRESHOLD, partBytes: S3_PART_BYTES };

  /**
   * One request, asked again while the target says "not now" or cannot be
   * reached. `body` is made again for each try: a stream is read once.
   */
  async function send(
    method: string,
    key: string,
    init: { headers?: Record<string, string>; body?: () => BodyInit; payloadSha256: string; query?: Record<string, string> },
  ): Promise<Response> {
    for (let attempt = 0; ; attempt += 1) {
      let response: Response;
      try {
        response = await sendOnce(method, key, init);
      } catch (error) {
        // Only a connection that failed (fetch's TypeError) is a hiccup. A redirect refused, an unsafe key, an
        // address the guard refused: the answer, and asking again could reach somewhere the first ask was kept from.
        if (!(error instanceof TypeError) || attempt >= retryDelays.length) throw error;
        await wait(retryDelays[attempt]!);
        continue;
      }
      if (!RETRIED_STATUSES.has(response.status) || attempt >= retryDelays.length) return response;
      await response.arrayBuffer().catch(() => undefined);
      await wait(retryDelays[attempt]!);
    }
  }

  async function sendOnce(
    method: string,
    key: string,
    init: { headers?: Record<string, string>; body?: () => BodyInit; payloadSha256: string; query?: Record<string, string> },
  ): Promise<Response> {
    const target = new URL(urlFor(key));
    for (const [name, value] of Object.entries(init.query ?? {})) target.searchParams.set(name, value);
    const url = target.toString();
    const headers = signRequest(
      {
        method,
        url,
        headers: init.headers ?? {},
        payloadSha256: init.payloadSha256,
        region: config.region,
      },
      credentials,
    );
    // `host` is signed but may not be set on a fetch Request — undici derives
    // it from the URL and forbids overriding it. Removing it after signing is
    // correct: the value sent is byte-identical to the value signed.
    const { host: _host, ...sendable } = headers;
    return doFetch(url, {
      method,
      headers: sendable,
      ...(init.body === undefined ? {} : { body: init.body(), duplex: 'half' }),
    } as RequestInit);
  }

  async function fail(response: Response, what: string): Promise<never> {
    const body = await response.text().catch(() => '');
    throw new FileDriverError(`${what}: ${describeS3Error(response.status, body)}`);
  }

  /** The sha256 of a part of the spool, read from disk (a part is megabytes; the spool is local). */
  async function partHash(path: string, start: number, end: number): Promise<string> {
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(path, { start, end })) hash.update(chunk as Buffer);
    return hash.digest('hex');
  }

  /** A multipart upload: begun, each part sent with its own length and hash, then completed, or taken back. */
  async function putInParts(key: string, source: PutSource): Promise<void> {
    // Never more than 10,000 parts, whatever the file's size.
    const partBytes = Math.max(multipart.partBytes, Math.ceil(source.sizeBytes / 10_000));
    const begun = await send('POST', key, { headers: { 'content-type': source.mime }, query: { uploads: '' }, payloadSha256: EMPTY_SHA256 });
    if (!begun.ok) await fail(begun, `POST ${key}?uploads`);
    const uploadId = /<UploadId>([^<]+)<\/UploadId>/.exec(await begun.text())?.[1];
    if (uploadId === undefined) throw new FileDriverError(`POST ${key}?uploads: the answer named no upload`);
    try {
      const parts: { n: number; etag: string }[] = [];
      for (let start = 0, n = 1; start < source.sizeBytes; start += partBytes, n += 1) {
        const end = Math.min(start + partBytes, source.sizeBytes) - 1;
        const response = await send('PUT', key, {
          headers: { 'content-length': String(end - start + 1) },
          query: { partNumber: String(n), uploadId },
          body: () => Readable.toWeb(createReadStream(source.path, { start, end })) as unknown as BodyInit,
          payloadSha256: await partHash(source.path, start, end),
        });
        if (!response.ok) await fail(response, `PUT ${key} part ${String(n)}`);
        const etag = response.headers.get('etag');
        await response.arrayBuffer().catch(() => undefined);
        if (etag === null) throw new FileDriverError(`PUT ${key} part ${String(n)}: the answer carried no ETag`);
        parts.push({ n, etag });
      }
      const xml = Buffer.from(
        `<CompleteMultipartUpload>${parts.map((part) => `<Part><PartNumber>${String(part.n)}</PartNumber><ETag>${part.etag.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</ETag></Part>`).join('')}</CompleteMultipartUpload>`,
      );
      const done = await send('POST', key, {
        headers: { 'content-type': 'application/xml', 'content-length': String(xml.byteLength) },
        query: { uploadId },
        body: () => xml,
        payloadSha256: createHash('sha256').update(xml).digest('hex'),
      });
      if (!done.ok) await fail(done, `POST ${key}?uploadId`);
      // S3 can answer 200 and say in the body that the completion failed.
      const said = await done.text().catch(() => '');
      if (said.includes('<Error>')) throw new FileDriverError(`POST ${key}?uploadId: ${describeS3Error(500, said)}`);
    } catch (error) {
      // Taken back, so the target keeps no parts nobody will finish.
      await send('DELETE', key, { query: { uploadId }, payloadSha256: EMPTY_SHA256 })
        .then((response) => response.arrayBuffer().catch(() => undefined))
        .catch(() => undefined);
      throw error;
    }
  }

  return {
    kind: 's3',

    // A lesson's film fetched by the browser itself, minutes at a time (`routes/public/media.ts`): the type and the
    // disposition are signed into the address, so the store serves it as this server would have.
    presignGet(key: string, input: PresignInput): PresignedGet {
      const url = new URL(urlFor(key));
      url.searchParams.set('response-content-type', input.contentType);
      url.searchParams.set('response-content-disposition', input.contentDisposition);
      return { url: presignGet({ url: url.toString(), region: config.region, expiresInSeconds: input.expiresInSeconds }, credentials), origin: url.origin };
    },

    keyFor(file: KeyRequest): string {
      return datedKey({ prefix: config.prefix, id: file.id, kind: file.kind, filename: file.filename, createdAt: file.createdAt });
    },

    async put(key: string, source: PutSource): Promise<void> {
      if (source.sizeBytes >= multipart.thresholdBytes) {
        await putInParts(key, source);
        return;
      }
      const response = await send('PUT', key, {
        headers: {
          'content-type': source.mime,
          'content-length': String(source.sizeBytes),
        },
        // An exact length + the real payload hash: see the header on why
        // neither may be omitted.
        body: () => Readable.toWeb(createReadStream(source.path)) as unknown as BodyInit,
        payloadSha256: source.sha256,
      });
      if (!response.ok) await fail(response, `PUT ${key}`);
      // Drain: undici keeps the connection out of the pool until the body is
      // consumed, and a PUT's response body is a few bytes of nothing.
      await response.arrayBuffer().catch(() => undefined);
    },

    async open(key: string, range?: ByteRange): Promise<OpenedBytes> {
      const headers: Record<string, string> =
        range === undefined
          ? {}
          : { range: `bytes=${String(range.start)}-${range.end === undefined ? '' : String(range.end)}` };
      const response = await send('GET', key, { headers, payloadSha256: EMPTY_SHA256 });
      if (response.status === 404) throw new FileNotFoundError(`no object stored under ${JSON.stringify(key)}`);
      if (!response.ok) await fail(response, `GET ${key}`);
      if (response.body === null) throw new FileDriverError(`GET ${key}: the response carried no body`);

      const contentRange = response.headers.get('content-range');
      const length = Number(response.headers.get('content-length') ?? '0');
      return {
        stream: Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]),
        sizeBytes: length,
        ...(contentRange === null ? {} : { contentRange }),
      };
    },

    async head(key: string): Promise<{ sizeBytes: number } | null> {
      const response = await send('HEAD', key, { payloadSha256: EMPTY_SHA256 });
      if (response.status === 404 || response.status === 403) {
        // 403 on HEAD is what a bucket without `s3:ListBucket` answers for a
        // missing key — indistinguishable from absent, and treating it as
        // "gone" is the only reading that lets a probe or a GC finish.
        return null;
      }
      if (!response.ok) await fail(response, `HEAD ${key}`);
      return { sizeBytes: Number(response.headers.get('content-length') ?? '0') };
    },

    async remove(key: string): Promise<void> {
      const response = await send('DELETE', key, { payloadSha256: EMPTY_SHA256 });
      // S3 answers 204 for a delete of a key that was never there. Idempotent
      // by the protocol, which is what the GC discipline already assumes.
      if (!response.ok && response.status !== 404) await fail(response, `DELETE ${key}`);
      await response.arrayBuffer().catch(() => undefined);
    },

    async probe(): Promise<ProbeResult> {
      const started = Date.now();
      const key = datedKey({
        prefix: config.prefix,
        id: newId('file'),
        kind: 'probe',
        filename: '.adminium-probe',
        createdAt: Date.now(),
      });
      const payload = Buffer.alloc(1024, 0x2e);
      try {
        const put = await send('PUT', key, {
          headers: { 'content-type': 'application/octet-stream', 'content-length': String(payload.byteLength) },
          body: () => payload,
          payloadSha256: createHash('sha256').update(payload).digest('hex'),
        });
        if (!put.ok) return { ok: false, error: describeS3Error(put.status, await put.text().catch(() => '')) };
        await put.arrayBuffer().catch(() => undefined);

        const get = await send('GET', key, { payloadSha256: EMPTY_SHA256 });
        if (!get.ok) return { ok: false, error: describeS3Error(get.status, await get.text().catch(() => '')) };
        const read = Buffer.from(await get.arrayBuffer());
        if (read.byteLength !== payload.byteLength) {
          return { ok: false, error: `probe wrote ${String(payload.byteLength)} bytes and read back ${String(read.byteLength)}` };
        }
        return { ok: true, latencyMs: Date.now() - started };
      } catch (error) {
        // A DNS failure, a refused connection or an expired TLS certificate all
        // arrive here; the operator needs the message, not a boolean.
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      } finally {
        await send('DELETE', key, { payloadSha256: EMPTY_SHA256 })
          .then((r) => r.arrayBuffer().catch(() => undefined))
          .catch(() => undefined);
      }
    },
  };
}

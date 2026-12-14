// SPDX-License-Identifier: MIT
/**
 * Writes one released file into the downloads bucket, then proves the public
 * address serves exactly those bytes.
 *
 * A ledger row says "this version's file is served with this fingerprint". An
 * upload answering 200 does not establish that; the public address does. So
 * `publishObject` returns only after https://downloads.adminium.dev has served
 * bytes whose sha512 equals the build's, and callers write their ledger row
 * after it returns, never before.
 *
 *   HEAD ── 404 ──▶ PUT, If-None-Match: * ── 200 ──────────────────▶ read back
 *     │                        └── 412 (written meanwhile) ──┐
 *     └── 200 ──▶ GET: same sha512 ─────────────────────────┴──────▶ read back
 *                      different sha512 ──▶ STOP
 *
 * Different bytes are final: the bucket lock keeps whatever is there, so that
 * version number is burned and the release needs the next patch. Same bytes are
 * the recovery: a release that uploaded and then failed its read-back is run
 * again with the same version and completes here.
 *
 * No dependencies, and a signer that checks itself on load: it re-derives AWS's
 * published `get-vanilla` signature when the module loads and throws, before
 * anything is signed, if its answer differs.
 */
import { createHash, createHmac } from 'node:crypto';

import type { Env } from './io.js';

/** The only public host a release is read back from. */
export const DOWNLOAD_HOST = 'downloads.adminium.dev';
/** An edge can serve a miss cached from before the upload; poll past it. */
export const READ_BACK_WAIT_MS = 5 * 60 * 1000;
const READ_BACK_POLL_MS = 10_000;
/** The server's largest installable package: nothing larger ships. */
const MAX_BYTES = 32 * 1024 * 1024;
const USER_AGENT = 'Adminium-release/48';

/** The server catalog's grammars. */
const KEY_RE = /^[a-z][a-z0-9-]{1,79}$/;
const VERSION_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:[-+][0-9A-Za-z.-]+)*$/;

export type R2Stage = 'signer' | 'config' | 'key' | 'compat' | 'bucket' | 'live';

/**
 * `stage` says which leg refused: signer, config, key, compat (the minimum
 * Adminium a manifest claims), bucket (the S3 API) or live (the public read-back).
 */
export class R2Error extends Error {
  override name = 'R2Error';
  readonly stage: R2Stage;
  constructor(message: string, stage: R2Stage) {
    super(message);
    this.stage = stage;
  }
}

export type ReleaseKind = 'add-on' | 'app';

export const sriOf = (bytes: Uint8Array): string => `sha512-${createHash('sha512').update(bytes).digest('base64')}`;

/**
 * The bucket's folder layout, and the same check the server makes: a URL built
 * from the key must carry exactly this path (a version's pre-release tail may
 * hold `.` or `+`).
 */
export function objectKeyFor({ kind, key, version }: { kind: string; key: unknown; version: unknown }): string {
  if (typeof key !== 'string' || !KEY_RE.test(key)) throw new R2Error(`not a key: ${JSON.stringify(key)}`, 'key');
  if (typeof version !== 'string' || !VERSION_RE.test(version)) throw new R2Error(`not an exact version: ${JSON.stringify(version)}`, 'key');
  const folder = ({ 'add-on': 'add-ons', app: 'apps' } as Record<string, string>)[kind];
  if (folder === undefined) throw new R2Error(`unknown kind ${JSON.stringify(kind)}`, 'key');
  const objectKey = `${folder}/${key}/${key}-${version}.tgz`;
  const { pathname } = new URL(`https://${DOWNLOAD_HOST}/${objectKey}`);
  if (pathname !== `/${objectKey}`) throw new R2Error(`${objectKey}: a URL built from it carries ${pathname} instead`, 'key');
  return objectKey;
}

// ─── SigV4 ───────────────────────────────────────────────────────────────────

const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const sha256Hex = (value: string | Uint8Array): string => createHash('sha256').update(value).digest('hex');
const hmac = (key: string | Buffer, value: string): Buffer => createHmac('sha256', key).update(value, 'utf8').digest();

/** RFC 3986 unreserved only: `encodeURIComponent` leaves `!'()*` alone and escapes `~`. */
function uriEncode(value: string, encodeSlash = true): string {
  let out = '';
  for (const char of value) {
    if (/[A-Za-z0-9\-._~]/.test(char) || (char === '/' && !encodeSlash)) out += char;
    else for (const byte of Buffer.from(char, 'utf8')) out += `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;
  }
  return out;
}

interface Canonical {
  method: string;
  url: string;
  headers: Record<string, string>;
  payloadSha256: string;
  region: string;
  service: string;
  amzDate: string;
}

function canonicalize({ method, url, headers, payloadSha256, region, service, amzDate }: Canonical, secretAccessKey: string) {
  const parsed = new URL(url);
  const lowered = Object.entries(headers)
    .map(([k, v]): [string, string] => [k.toLowerCase(), String(v).trim().replace(/\s+/g, ' ')])
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const query = [...parsed.searchParams]
    .map(([k, v]) => [uriEncode(k), uriEncode(v)] as const)
    .sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
  const signedHeaders = lowered.map(([k]) => k).join(';');
  const canonicalRequest = [
    method,
    // S3 encodes the path exactly once, keeping `/`.
    uriEncode(decodeURIComponent(parsed.pathname), false),
    query,
    lowered.map(([k, v]) => `${k}:${v}\n`).join(''),
    signedHeaders,
    payloadSha256,
  ].join('\n');
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${secretAccessKey}`, dateStamp), region), service), 'aws4_request');
  return { signedHeaders, scope, signature: createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex') };
}

// AWS's `get-vanilla` vector: the documented example credentials, GET / on
// example.amazonaws.com at 20150830T123600Z, us-east-1, service `service`.
const vanilla = canonicalize(
  {
    method: 'GET',
    url: 'https://example.amazonaws.com/',
    headers: { host: 'example.amazonaws.com', 'x-amz-date': '20150830T123600Z' },
    payloadSha256: EMPTY_SHA256,
    region: 'us-east-1',
    service: 'service',
    amzDate: '20150830T123600Z',
  },
  'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY',
);
if (vanilla.signature !== '5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31') {
  throw new R2Error('the SigV4 signer no longer reproduces AWS get-vanilla; refusing to sign anything', 'signer');
}

export interface Credentials {
  accessKeyId: string;
  secretAccessKey: string;
}

/** The complete header set to send: every header is under the signature except `host`, which fetch derives from the URL. */
export function sign(
  { method, url, headers, payloadSha256 }: { method: string; url: string; headers: Record<string, string>; payloadSha256: string },
  { accessKeyId, secretAccessKey }: Credentials,
  now: Date = new Date(),
): Record<string, string> {
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const all: Record<string, string> = { ...headers, host: new URL(url).host, 'x-amz-date': amzDate, 'x-amz-content-sha256': payloadSha256 };
  // R2 signs with region `auto`.
  const { signedHeaders, scope, signature } = canonicalize({ method, url, headers: all, payloadSha256, region: 'auto', service: 's3', amzDate }, secretAccessKey);
  // undici refuses a `host` override; the value it sends is the one signed.
  const { host: _host, ...sendable } = all;
  return {
    ...sendable,
    authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

// ─── Configuration ───────────────────────────────────────────────────────────

/**
 * Test stand-ins are honoured only on loopback. A variable that could point the
 * read-back at a real host could have a fake host "confirm" bytes the real one
 * never served, and a ledger row would follow.
 */
function loopbackOverride(name: string, value: string | undefined): string | undefined {
  if (value === undefined || value === '') return undefined;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new R2Error(`${name} is not a URL`, 'config');
  }
  if (parsed.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)) {
    throw new R2Error(`${name} may point only at a loopback test server, not ${value}`, 'config');
  }
  return value.replace(/\/+$/, '');
}

/** Where read-backs go. Needs no credentials. */
export function publicBaseFromEnv(env: Env): string {
  return loopbackOverride('ADMINIUM_DOWNLOADS_TEST_PUBLIC_BASE', env['ADMINIUM_DOWNLOADS_TEST_PUBLIC_BASE']) ?? `https://${DOWNLOAD_HOST}`;
}

export interface R2Config {
  endpoint: string;
  bucket: string;
  credentials: Credentials;
  publicBase: string;
  /** True when a loopback stand-in replaces the bucket or the public host. */
  test: boolean;
}

/**
 * The bucket, from the environment. Refuses before any network call, and never
 * echoes a value: only the names of what is missing.
 */
export function r2ConfigFromEnv(env: Env): R2Config {
  const names = ['R2_ACCOUNT_ID', 'R2_BUCKET', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'] as const;
  const missing = names.filter((name) => !env[name]);
  if (missing.length > 0) {
    throw new R2Error(
      `the downloads bucket needs ${missing.join(', ')}. In a release workflow they come from the ` +
        "Adminiumjs organization's variables (R2_ACCOUNT_ID, R2_BUCKET) and secrets (R2_ACCESS_KEY_ID, " +
        'R2_SECRET_ACCESS_KEY), and this repository must be granted access to them.',
      'config',
    );
  }
  const account = env['R2_ACCOUNT_ID'] as string;
  const bucket = env['R2_BUCKET'] as string;
  if (!/^[0-9a-f]{32}$/.test(account)) throw new R2Error('R2_ACCOUNT_ID is not a 32-character Cloudflare account id', 'config');
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)) throw new R2Error('R2_BUCKET is not an R2 bucket name', 'config');
  const jurisdiction = env['R2_JURISDICTION'] ?? '';
  if (!['', 'eu', 'fedramp'].includes(jurisdiction)) throw new R2Error('R2_JURISDICTION must be eu or fedramp when it is set', 'config');
  const real = `https://${account}${jurisdiction === '' ? '' : `.${jurisdiction}`}.r2.cloudflarestorage.com`;
  const endpoint = loopbackOverride('ADMINIUM_DOWNLOADS_TEST_S3_ENDPOINT', env['ADMINIUM_DOWNLOADS_TEST_S3_ENDPOINT']) ?? real;
  const publicBase = publicBaseFromEnv(env);
  return {
    endpoint,
    bucket,
    credentials: { accessKeyId: env['R2_ACCESS_KEY_ID'] as string, secretAccessKey: env['R2_SECRET_ACCESS_KEY'] as string },
    publicBase,
    test: endpoint !== real || publicBase !== `https://${DOWNLOAD_HOST}`,
  };
}

// ─── Transport ───────────────────────────────────────────────────────────────

const describe = (err: unknown): string => {
  if (!(err instanceof Error)) return String(err);
  const cause = err.cause;
  return cause instanceof Error ? cause.message : err.message;
};

export interface Downloaded {
  status: number;
  headers: Headers;
  bytes: Buffer | null;
}

/**
 * GET under the size cap, redirects refused. The status and headers come back
 * even without a body, so a caller can tell a 404 from a challenge page.
 */
export async function download(
  url: string,
  { headers = {}, fetchImpl = fetch }: { headers?: Record<string, string>; fetchImpl?: typeof fetch } = {},
): Promise<Downloaded> {
  let res: Response;
  try {
    res = await fetchImpl(url, { redirect: 'error', headers: { 'user-agent': USER_AGENT, ...headers }, signal: AbortSignal.timeout(60_000) });
  } catch (err) {
    throw new R2Error(`GET ${url} failed: ${describe(err)}`, 'live');
  }
  if (!res.ok || res.body === null) {
    await res.body?.cancel();
    return { status: res.status, headers: res.headers, bytes: null };
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = res.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel();
        throw new R2Error(`GET ${url} exceeded ${String(MAX_BYTES)} bytes`, 'live');
      }
      chunks.push(value);
    }
  } catch (err) {
    if (err instanceof R2Error) throw err;
    // A connection dropped mid-body is a failed request, not a short file.
    throw new R2Error(`reading ${url} failed: ${describe(err)}`, 'live');
  }
  return { status: res.status, headers: res.headers, bytes: Buffer.concat(chunks) };
}

export interface R2Client {
  head: (objectKey: string) => Promise<Response>;
  get: (objectKey: string) => Promise<Response>;
  /** Refuses rather than replaces; the lock refuses too, this makes it explicit. */
  putIfAbsent: (objectKey: string, bytes: Uint8Array) => Promise<Response>;
}

/** Signed S3 calls against the bucket. */
export function createR2(config: R2Config, { fetchImpl = fetch }: { fetchImpl?: typeof fetch } = {}): R2Client {
  async function send(method: string, objectKey: string, { body, headers = {} }: { body?: Uint8Array; headers?: Record<string, string> } = {}) {
    const url = `${config.endpoint}/${config.bucket}/${uriEncode(objectKey, false)}`;
    const signed = sign({ method, url, headers, payloadSha256: body === undefined ? EMPTY_SHA256 : sha256Hex(body) }, config.credentials);
    try {
      return await fetchImpl(url, { method, headers: signed, ...(body === undefined ? {} : { body: body as Uint8Array<ArrayBuffer> }), redirect: 'error', signal: AbortSignal.timeout(120_000) });
    } catch (err) {
      throw new R2Error(`${method} ${objectKey} failed: ${describe(err)}`, 'bucket');
    }
  }
  return {
    head: (objectKey) => send('HEAD', objectKey),
    get: (objectKey) => send('GET', objectKey),
    putIfAbsent: (objectKey, bytes) =>
      send('PUT', objectKey, {
        body: bytes,
        headers: {
          'content-type': 'application/octet-stream',
          // Immutable by construction (the bucket lock), so any cache may keep it for good.
          'cache-control': 'public, max-age=31536000, immutable',
          'content-disposition': `attachment; filename="${objectKey.split('/').pop() ?? objectKey}"`,
          'if-none-match': '*',
        },
      }),
  };
}

export interface ReadBack {
  bytes: Buffer;
  lastModified: string | null;
  cache: string | null;
}

/**
 * Hashes what the public address serves. 404s, 429s, 5xx and network failures
 * are retried until `waitMs` runs out; a wrong hash or any other status fails at
 * once.
 */
export async function readBack({
  url,
  integrity,
  waitMs = READ_BACK_WAIT_MS,
  pollMs = READ_BACK_POLL_MS,
  fetchImpl = fetch,
  onWait,
}: {
  url: string;
  integrity: string;
  waitMs?: number | undefined;
  pollMs?: number | undefined;
  fetchImpl?: typeof fetch;
  onWait?: (why: string) => void;
}): Promise<ReadBack> {
  const deadline = Date.now() + waitMs;
  for (;;) {
    let got: Downloaded | undefined;
    let transient: string | undefined;
    try {
      got = await download(url, { headers: { accept: 'application/octet-stream' }, fetchImpl });
    } catch (err) {
      if (!(err instanceof R2Error) || /exceeded/.test(err.message)) throw err;
      transient = err.message;
    }
    if (got?.bytes != null) {
      const sri = sriOf(got.bytes);
      if (sri !== integrity) {
        // A bot challenge arrives as a 200 with an HTML body, so name the type.
        throw new R2Error(
          `${url} served ${String(got.bytes.length)} bytes of ${String(got.headers.get('content-type'))} hashing to ${sri}, not ${integrity}`,
          'live',
        );
      }
      return { bytes: got.bytes, lastModified: got.headers.get('last-modified'), cache: got.headers.get('cf-cache-status') };
    }
    if (got !== undefined && !(got.status === 404 || got.status === 429 || got.status >= 500)) {
      throw new R2Error(`${url} answered HTTP ${String(got.status)}`, 'live');
    }
    const why = transient ?? `HTTP ${String(got?.status)}`;
    if (Date.now() + pollMs > deadline) throw new R2Error(`${url} is still not served (${why})`, 'live');
    onWait?.(why);
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
}

export interface Published {
  objectKey: string;
  url: string;
  integrity: string;
  status: 'uploaded' | 'present';
  lastModified: string | null;
  cache: string | null;
}

/**
 * The whole publish leg for one file: into the bucket if absent, the same bytes
 * if present, and served publicly, in that order, or a thrown R2Error.
 */
export async function publishObject({
  config,
  kind,
  key,
  version,
  bytes,
  waitMs,
  pollMs,
  fetchImpl = fetch,
  log = () => {},
}: {
  config: R2Config;
  kind: ReleaseKind;
  key: string;
  version: string;
  bytes: Uint8Array;
  waitMs?: number;
  pollMs?: number;
  fetchImpl?: typeof fetch;
  log?: (line: string) => void;
}): Promise<Published> {
  const objectKey = objectKeyFor({ kind, key, version });
  const integrity = sriOf(bytes);
  const r2 = createR2(config, { fetchImpl });

  const sameBytes = async (): Promise<'present'> => {
    const res = await r2.get(objectKey);
    if (res.status !== 200) {
      throw new R2Error(`${objectKey} exists, but GET answered HTTP ${String(res.status)}: ${(await res.text()).slice(0, 300)}`, 'bucket');
    }
    const sri = sriOf(Buffer.from(await res.arrayBuffer()));
    if (sri !== integrity) {
      throw new R2Error(
        `${objectKey} ALREADY EXISTS holding different bytes (${sri}), and the bucket lock keeps them. ` +
          `Version ${version} is burned: release the next patch instead.`,
        'bucket',
      );
    }
    return 'present';
  };

  let status: 'uploaded' | 'present';
  const head = await r2.head(objectKey);
  if (head.status === 200) {
    status = await sameBytes();
  } else if (head.status === 404) {
    const put = await r2.putIfAbsent(objectKey, bytes);
    if (put.status === 200) {
      await put.body?.cancel();
      status = 'uploaded';
    } else {
      const text = await put.text();
      if (put.status !== 412) throw new R2Error(`PUT ${objectKey} answered HTTP ${String(put.status)}: ${text.slice(0, 300)}`, 'bucket');
      status = await sameBytes();
    }
  } else {
    throw new R2Error(`HEAD ${objectKey} answered HTTP ${String(head.status)}`, 'bucket');
  }
  log(`${status === 'uploaded' ? 'uploaded' : 'already in the bucket with the same bytes'}: ${objectKey}`);

  const url = `${config.publicBase}/${objectKey}`;
  const served = await readBack({ url, integrity, waitMs, pollMs, fetchImpl, onWait: (why) => log(`waiting for ${url} (${why})`) });
  log(`served with this build's sha512: ${url}`);
  return { objectKey, url, integrity, status, lastModified: served.lastModified, cache: served.cache };
}

// ─── The minimum Adminium a release may claim ───────────────────────────────
//
// A claim inside a released file is permanent: the day a server enforces it, a
// file that claims a minimum no Adminium meets becomes uninstallable. So a
// release refuses a minimum above the newest published Adminium, before anything
// is packed and in a dry run too. The newest release is read from npm, once per
// run.

export const ADMINIUM_PACKAGE = '@adminiumjs/adminium';
const REGISTRY = 'https://registry.npmjs.org';
const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/** Where the newest published Adminium is read from. */
export function registryFromEnv(env: Env): string {
  return loopbackOverride('ADMINIUM_RELEASE_TEST_REGISTRY', env['ADMINIUM_RELEASE_TEST_REGISTRY']) ?? REGISTRY;
}

/** Semver precedence: numbers first, a pre-release below its release, build metadata ignored. */
export function compareVersions(a: string, b: string): number {
  const pa = SEMVER_RE.exec(a);
  const pb = SEMVER_RE.exec(b);
  if (pa === null || pb === null) throw new R2Error(`not comparable versions: ${JSON.stringify(a)}, ${JSON.stringify(b)}`, 'compat');
  for (let i = 1; i <= 3; i += 1) {
    const d = Number(pa[i]) - Number(pb[i]);
    if (d !== 0) return Math.sign(d);
  }
  const [ra, rb] = [pa[4], pb[4]];
  if (ra === undefined || rb === undefined) return ra === rb ? 0 : ra === undefined ? 1 : -1;
  const [xa, xb] = [ra.split('.'), rb.split('.')];
  for (let i = 0; i < Math.max(xa.length, xb.length); i += 1) {
    const [ia, ib] = [xa[i], xb[i]];
    if (ia === undefined) return -1;
    if (ib === undefined) return 1;
    const [na, nb] = [/^\d+$/.test(ia), /^\d+$/.test(ib)];
    if (na && nb && Number(ia) !== Number(ib)) return Math.sign(Number(ia) - Number(ib));
    if (na !== nb) return na ? -1 : 1;
    if (!na && ia !== ib) return ia < ib ? -1 : 1;
  }
  return 0;
}

/**
 * The newest published Adminium: the greater of the `latest` and `next`
 * dist-tags. `next` counts on purpose: a release candidate is published, so a
 * package that needs it can be installed, and reading `latest` alone refused
 * every floor above the stable line while a new major sat on `next`.
 */
export async function newestAdminium({ registry = REGISTRY, fetchImpl = fetch }: { registry?: string; fetchImpl?: typeof fetch } = {}): Promise<string> {
  const url = `${registry}/${ADMINIUM_PACKAGE.replace('/', '%2f')}`;
  let res: Response;
  try {
    res = await fetchImpl(url, {
      redirect: 'error',
      headers: { 'user-agent': USER_AGENT, accept: 'application/vnd.npm.install-v1+json' },
      signal: AbortSignal.timeout(30_000),
    });
  } catch (err) {
    throw new R2Error(`cannot read the newest ${ADMINIUM_PACKAGE} from ${registry}: ${describe(err)}`, 'compat');
  }
  if (!res.ok) {
    await res.body?.cancel();
    throw new R2Error(`${url} answered HTTP ${String(res.status)}`, 'compat');
  }
  const body = (await res.json().catch(() => null)) as { 'dist-tags'?: Record<string, unknown> } | null;
  const tags = body?.['dist-tags'] ?? {};
  const usable = ['latest', 'next'].map((name) => tags[name]).filter((v): v is string => typeof v === 'string' && SEMVER_RE.test(v));
  if (usable.length === 0) throw new R2Error(`${url} names no latest or next version`, 'compat');
  return usable.reduce((a, b) => (compareVersions(a, b) >= 0 ? a : b));
}

/** Refuses a manifest whose minimum no published Adminium meets. Returns the minimum. */
export function assertMinimumReleased(manifest: unknown, newest: string): string {
  const m = (manifest ?? {}) as { key?: unknown; version?: unknown; compatibility?: { minAdminiumVersion?: unknown } };
  const label = `${String(m.key)}@${String(m.version)}`;
  const minimum = m.compatibility?.minAdminiumVersion;
  if (typeof minimum !== 'string' || !SEMVER_RE.test(minimum)) {
    throw new R2Error(`${label}: manifest.json has no compatibility.minAdminiumVersion that is a version`, 'compat');
  }
  // Compared on the release triple, the way the server does it: the server reads
  // an 0.3.0-rc.0 instance as 0.3.0 and installs a package whose floor is 0.3.0.
  // Strict semver here would refuse to publish what every running server accepts.
  const triple = (v: string): string => (v.split('+')[0] as string).split('-')[0] as string;
  if (compareVersions(triple(minimum), triple(newest)) > 0) {
    throw new R2Error(
      `${label} claims it needs Adminium ${minimum}, but the newest published release is ${newest}. ` +
        'No server can meet that claim, and a released file keeps it forever. Set ' +
        'compatibility.minAdminiumVersion to the first release that can install it.',
      'compat',
    );
  }
  return minimum;
}

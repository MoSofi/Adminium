// SPDX-License-Identifier: MIT
/**
 * The first-boot storage-destination seed.
 *
 * WHY A SEED EXISTS AT ALL. On DigitalOcean App Platform there is no
 * persistent local disk — `deploy/do-app.yaml` says so in its own header — so
 * an operator there needs a durable destination BEFORE the first file of any
 * kind is written, not after they notice their logo vanished on a redeploy.
 * The same is true of any ephemeral runtime. Studio can configure one, but the
 * window between "the container came up" and "somebody opened Studio" is
 * exactly when the first export runs.
 *
 * TWO SOURCES, ONE FUNCTION.
 *
 *  1. `ADMINIUM_STORAGE_URL` — explicit, and the grammar carries everything:
 *       s3://<bucket>[/<prefix>]?endpoint=&region=&accessKey=&secretKey=&pathStyle=1&publicBaseUrl=
 *       webdav://<user>:<pass>@<host>[/<path>]?publicBaseUrl=
 *       file:///abs/path
 *  2. The `AWS_*` quartet — implicit, and it exists for one reason: `fly
 *     storage create` writes `AWS_ENDPOINT_URL_S3`, `AWS_REGION`,
 *     `BUCKET_NAME`, `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` into the
 *     app's secrets and tells the user they are done. Reading them makes Fly +
 *     Tigris genuinely zero-config. This is the ONLY place in the server that
 *     reads an `AWS_*` variable, deliberately: an ambient credential picked up
 *     somewhere else would be a surprise, not a feature.
 *
 * THE `ADMINIUM_SOURCE_URL` DISCIPLINE, VERBATIM: it runs once, on a boot where
 * NO destination row exists; it never overrides; it never re-creates; and it
 * logs exactly what it did. An instance where somebody has already configured
 * storage ignores the variable and says so.
 *
 * ONE EXCEPTION: A NEW KEY FOR THE SAME BUCKET. A host that hands its
 * installations a bucket (adminium.app) rotates the bucket's key now and then,
 * and the new key comes as a new `ADMINIUM_STORAGE_URL` on the next boot. When
 * the variable names the very bucket a destination already holds (the same
 * endpoint, bucket and prefix) with another key, that destination takes the
 * new key and says so. Nothing else of it changes, and no other destination
 * is touched: a different bucket is still "already configured". There is no second key here (unlike
 * the source seed's retry) because a destination that fails to probe is still a
 * usable row an operator can FIX in Studio — a wrong bucket name is editable,
 * where a wrong DSN was not.
 */

import { destinationsRepo, type MetaDb, type DsnCrypto, type StorageDestination } from '@adminium/meta';

import { AppError, HostLookupFailedError } from '../errors.js';
import type { HostLookup } from '../net/address-guard.js';
import { checkDestinationAddress } from '../files/destinations.js';
import { assertStorageRootAllowed, type StorageRootPolicy } from '../files/root-guard.js';

export interface StorageSeedEnv {
  ADMINIUM_STORAGE_URL?: string | undefined;
  AWS_ENDPOINT_URL_S3?: string | undefined;
  AWS_REGION?: string | undefined;
  BUCKET_NAME?: string | undefined;
  AWS_ACCESS_KEY_ID?: string | undefined;
  AWS_SECRET_ACCESS_KEY?: string | undefined;
}

export interface SeedStorageDestinationOptions {
  meta: MetaDb;
  crypto: DsnCrypto;
  env: StorageSeedEnv;
  log: (message: string) => void;
  warn: (message: string) => void;
  now?: number | undefined;
  /** Refuse an address on this machine, as the destinations do (default: in production). */
  blockLoopback?: boolean | undefined;
  /** `ADMINIUM_NETWORK_POLICY=strict`: refuse an endpoint on the server's own network, as the destinations do. */
  blockPrivate?: boolean | undefined;
  /** Test seam: how an endpoint's host is looked up. */
  lookup?: HostLookup | undefined;
  /** A `local` root's rules, as the destinations have them (`files/root-guard.ts`). Unset: not checked. */
  roots?: StorageRootPolicy | undefined;
}

/** What the seed's plan is checked against: the same rules a destination saved in Studio is. */
export type StorageSeedGuard = Pick<SeedStorageDestinationOptions, 'blockLoopback' | 'blockPrivate' | 'lookup' | 'roots'>;

export type SeedStorageDestinationResult =
  | { kind: 'skipped'; reason: 'nothing-configured' | 'already-configured' }
  | { kind: 'refused'; message: string }
  | { kind: 'seeded'; destination: StorageDestination; source: 'url' | 'aws-env' }
  | { kind: 'updated'; destination: StorageDestination };

/** What a parsed source amounts to, before it becomes a row. */
interface SeedPlan {
  name: string;
  driver: StorageDestination['driver'];
  config: Record<string, unknown>;
  secret?: Record<string, string> | undefined;
  /** For the log line — never the credential. */
  describe: string;
}

class SeedRefusal extends Error {}

function requireParam(params: URLSearchParams, key: string, what: string): string {
  const value = params.get(key);
  if (value === null || value === '') throw new SeedRefusal(`${what} is required (${key}=…)`);
  return value;
}

/**
 * `s3://<bucket>[/<prefix>]?…`
 *
 * The bucket is the HOST, not the first path segment, so a prefix is expressed
 * the way a path is and a bucket name cannot be confused with one. `endpoint`
 * is optional — absent means AWS, whose endpoint the driver derives from the
 * region.
 */
function planS3(url: URL): SeedPlan {
  const bucket = url.hostname;
  if (bucket === '') throw new SeedRefusal('the bucket name is missing (s3://<bucket>)');
  const prefix = url.pathname.replace(/^\/+|\/+$/g, '');
  const endpoint = url.searchParams.get('endpoint');
  const publicBaseUrl = url.searchParams.get('publicBaseUrl');
  const pathStyle = url.searchParams.get('pathStyle');

  return {
    name: bucket,
    driver: 's3',
    config: {
      ...(endpoint === null || endpoint === '' ? {} : { endpoint }),
      // `auto` is what R2 and Tigris want, and it is the safer default for a
      // custom endpoint than guessing an AWS region name.
      region: url.searchParams.get('region') ?? (endpoint === null ? 'us-east-1' : 'auto'),
      bucket,
      ...(prefix === '' ? {} : { prefix }),
      // A custom endpoint means a self-hosted or single-host target far more
      // often than not, so path-style is the default there; AWS gets
      // virtual-host. Either can be forced.
      forcePathStyle: pathStyle === null ? endpoint !== null : pathStyle === '1' || pathStyle === 'true',
      ...(publicBaseUrl === null || publicBaseUrl === '' ? {} : { publicBaseUrl }),
    },
    secret: {
      accessKeyId: requireParam(url.searchParams, 'accessKey', 'the access key'),
      secretAccessKey: requireParam(url.searchParams, 'secretKey', 'the secret key'),
    },
    describe: `s3 bucket ${bucket}${endpoint === null ? '' : ` at ${endpoint}`}`,
  };
}

/** `webdav://<user>:<pass>@<host>[/<path>]?publicBaseUrl=` */
function planWebdav(url: URL): SeedPlan {
  if (url.hostname === '') throw new SeedRefusal('the host is missing (webdav://<host>/<path>)');
  const username = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);
  const publicBaseUrl = url.searchParams.get('publicBaseUrl');
  // `webdav://` and `webdavs://` decide the transport; the stored config is an
  // http(s) URL because that is what the driver dials.
  const scheme = url.protocol === 'webdavs:' ? 'https' : 'http';
  const path = url.pathname.replace(/\/+$/, '');

  return {
    name: url.hostname,
    driver: 'webdav',
    config: {
      url: `${scheme}://${url.host}${path}`,
      ...(publicBaseUrl === null || publicBaseUrl === '' ? {} : { publicBaseUrl }),
    },
    ...(username === '' ? {} : { secret: { username, password } }),
    describe: `webdav ${scheme}://${url.host}${path}`,
  };
}

/** `file:///abs/path` — a directory on this box that is not the default one. */
function planLocal(url: URL): SeedPlan {
  // THREE SLASHES, and the third is load-bearing. WHATWG parses
  // `file://relative/path` as host `relative` + pathname `/path`, so a missing
  // slash would silently seed the root `/path` — a real directory, on the wrong
  // machine's idea of the filesystem, that the operator never named. A host is
  // never part of this grammar, so its presence is the typo.
  if (url.hostname !== '') {
    throw new SeedRefusal(
      `an absolute path is required (file:///abs/path — note the three slashes; "${url.hostname}" was read as a host name)`,
    );
  }
  const root = decodeURIComponent(url.pathname);
  if (root === '' || !root.startsWith('/')) throw new SeedRefusal('an absolute path is required (file:///abs/path)');
  return {
    name: root.split('/').filter(Boolean).at(-1) ?? 'files',
    driver: 'local',
    config: { root },
    describe: `local directory ${root}`,
  };
}

export function parseStorageUrl(raw: string): SeedPlan {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SeedRefusal('it is not a URL');
  }
  switch (url.protocol) {
    case 's3:':
      return planS3(url);
    case 'webdav:':
    case 'webdavs:':
      return planWebdav(url);
    case 'file:':
      return planLocal(url);
    default:
      throw new SeedRefusal(
        `the scheme ${url.protocol.replace(':', '')} is not one Adminium stores files with (use s3://, webdav:// or file://)`,
      );
  }
}

/**
 * The rules a destination saved in Studio is held to, applied to the seed's
 * plan: an endpoint looked up and every address checked (cloud metadata
 * always, this machine in production, the server's own network under
 * `strict`), a `local` root off Adminium's own folders and inside
 * `ADMINIUM_STORAGE_DIRS`. Throws the destination's own 422, or 502 for a
 * name that could not be looked up.
 */
async function checkPlan(plan: SeedPlan, guard: StorageSeedGuard): Promise<void> {
  const config = plan.config as StorageDestination['config'];
  if (plan.driver === 'local' && guard.roots !== undefined && 'root' in config) assertStorageRootAllowed(config.root, guard.roots);
  await checkDestinationAddress(plan.driver, config, {
    blockLoopback: guard.blockLoopback ?? process.env.NODE_ENV === 'production',
    blockPrivate: guard.blockPrivate === true,
    lookup: guard.lookup,
  });
}

/**
 * Why the storage the environment names can never be used on this server, or
 * null. For the boot to stop on, as a refused `ADMINIUM_SOURCE_URL` does: a
 * metadata address, a root in Adminium's own folders or outside
 * `ADMINIUM_STORAGE_DIRS` is the operator's to fix and stays wrong however
 * often the container restarts. A value that does not parse is not reported
 * here (the seed warns about it and the boot goes on, as it always has).
 *
 * A name that cannot be looked up stops the boot too, but only where the seed
 * would run (no destination yet; `meta` unset or its table not there counts as
 * none): skipped with a warning, it left the instance writing every file to
 * this server's own disk, which on a host without one is lost on the next
 * deploy, and nobody would notice until then. Once a destination exists the
 * seed does nothing, so a lookup that fails then is no reason to stop.
 */
export async function storageSeedRefusal(
  env: StorageSeedEnv,
  guard: StorageSeedGuard,
  opts: { meta?: MetaDb | undefined } = {},
): Promise<{ variable: string; message: string } | null> {
  const raw = env.ADMINIUM_STORAGE_URL;
  let plan: SeedPlan | null;
  let variable: string;
  if (raw !== undefined && raw !== '') {
    variable = 'ADMINIUM_STORAGE_URL';
    try {
      plan = parseStorageUrl(raw);
    } catch {
      return null;
    }
  } else {
    variable = 'AWS_ENDPOINT_URL_S3';
    plan = planFromAwsEnv(env);
  }
  if (plan === null) return null;
  try {
    await checkPlan(plan, guard);
    return null;
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 422) return { variable, message: error.message };
    if (error instanceof HostLookupFailedError && (await noDestinationYet(opts.meta))) {
      return {
        variable,
        message: `${error.message} Adminium does not start without the storage this variable names, so that no file is written to this server's own disk instead.`,
      };
    }
    return null;
  }
}

/** The seed's precondition, read before migrations may have run: a store without the table has no destination. */
async function noDestinationYet(meta: MetaDb | undefined): Promise<boolean> {
  if (meta === undefined) return true;
  try {
    const row = await meta.db.selectFrom('adminium_storage_destinations').select('id').limit(1).executeTakeFirst();
    return row === undefined;
  } catch {
    return true;
  }
}

/** The Fly/Tigris quartet, which `fly storage create` writes for you. */
function planFromAwsEnv(env: StorageSeedEnv): SeedPlan | null {
  const endpoint = env.AWS_ENDPOINT_URL_S3;
  const bucket = env.BUCKET_NAME;
  const accessKeyId = env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = env.AWS_SECRET_ACCESS_KEY;
  // All four or none: three of them is a half-configured environment, and
  // guessing the fourth is how a seed writes a destination nobody meant.
  if (
    endpoint === undefined ||
    endpoint === '' ||
    bucket === undefined ||
    bucket === '' ||
    accessKeyId === undefined ||
    accessKeyId === '' ||
    secretAccessKey === undefined ||
    secretAccessKey === ''
  ) {
    return null;
  }
  return {
    name: bucket,
    driver: 's3',
    config: {
      endpoint,
      region: env.AWS_REGION ?? 'auto',
      bucket,
      // Tigris and R2 both issue per-bucket hostnames.
      forcePathStyle: false,
    },
    secret: { accessKeyId, secretAccessKey },
    describe: `s3 bucket ${bucket} at ${endpoint}`,
  };
}

/**
 * Run the seed. Safe to call on every boot, and from every boot path: it
 * decides for itself whether there is anything to do, and it never throws.
 *
 * THE CATCH-ALL IS THE SIBLING'S, FOR THE SIBLING'S REASON
 * (`connections/seed.ts`). This runs inside `adminium start`, which is a
 * container's PID 1, and the once-only gate below reads
 * `adminium_storage_destinations` — a table that arrives with migration 0024.
 * `adminium start --skip-migrate` against a store older than that, or any meta
 * store that will not answer, would otherwise throw straight out of `run()`
 * and crash-loop the container over a variable whose entire job is to save an
 * operator a trip to Studio. An unmigrated store is not a reason for the
 * dashboard not to come up; it is a boot-log line.
 */
/** The s3 destination that holds the bucket a plan names: the same endpoint, bucket and prefix. */
async function sameBucket(repo: ReturnType<typeof destinationsRepo>, plan: SeedPlan): Promise<StorageDestination | null> {
  const want = plan.config as { endpoint?: string; bucket: string; prefix?: string };
  const norm = (value: string | undefined) => (value ?? '').replace(/\/+$/, '');
  for (const row of await repo.list()) {
    if (row.driver !== 's3') continue;
    const have = row.config as { endpoint?: string; bucket?: string; prefix?: string };
    if (have.bucket === want.bucket && norm(have.endpoint) === norm(want.endpoint) && norm(have.prefix) === norm(want.prefix)) return row;
  }
  return null;
}

export async function seedStorageDestination(
  opts: SeedStorageDestinationOptions,
): Promise<SeedStorageDestinationResult> {
  try {
    return await runSeed(opts);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    opts.warn(`Could not seed the storage destination: ${message}`);
    return { kind: 'refused', message };
  }
}

async function runSeed(opts: SeedStorageDestinationOptions): Promise<SeedStorageDestinationResult> {
  const { meta, crypto, env, log, warn } = opts;
  const repo = destinationsRepo(meta, crypto);

  const raw = env.ADMINIUM_STORAGE_URL;
  let plan: SeedPlan | null;
  let source: 'url' | 'aws-env';
  if (raw !== undefined && raw !== '') {
    source = 'url';
    try {
      plan = parseStorageUrl(raw);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      // A bad value does not stop the boot, for the source seed's reason: the
      // Studio is the only place to see and fix it, and a crash loop hides it.
      warn(`ADMINIUM_STORAGE_URL was not usable: ${message}`);
      return { kind: 'refused', message };
    }
  } else {
    source = 'aws-env';
    plan = planFromAwsEnv(env);
  }
  if (plan === null) return { kind: 'skipped', reason: 'nothing-configured' };

  // ONCE. Not "no default" — ANY destination row means somebody has configured
  // storage, and a seed that added a second one would be exactly the surprise
  // the source seed's fourth answer rules out.
  if (!(await repo.isEmpty())) {
    // The same bucket with a new key: the host rotated it.
    const same = plan.driver === 's3' && plan.secret !== undefined ? await sameBucket(repo, plan) : null;
    if (same !== null) {
      const kept = await repo.getSecret(same.id).catch(() => null);
      if (kept !== JSON.stringify(plan.secret)) {
        const destination = await repo.update(same.id, { secret: plan.secret }, opts.now);
        log(`storage destination ${same.name}: its key was changed from ADMINIUM_STORAGE_URL (${plan.describe})`);
        if (destination !== null) return { kind: 'updated', destination };
      }
    }
    // WARN, not `log`. "I set the variable and nothing happened" is the one
    // outcome here an operator has to act on, and `composeServer` routes `log`
    // to debug — which on desktop and every embedder is the ONLY call site, at
    // a default level of `info`. At `log` this line would be invisible exactly
    // where it is the only explanation.
    warn(
      source === 'url'
        ? 'ADMINIUM_STORAGE_URL ignored — this instance already has a storage destination.'
        : 'AWS storage variables ignored — this instance already has a storage destination.',
    );
    return { kind: 'skipped', reason: 'already-configured' };
  }

  // The address or folder a destination saved in Studio may not have (the cloud metadata service,
  // this machine in production, Adminium's own folders) is refused here too: seeded, it would only
  // fail every file call later. `adminium start` has already stopped the boot on it
  // (`storageSeedRefusal`); on any other path the refusal is warned and the boot goes on.
  // The plan is built by the parsers above, in the shape of its driver's config.
  await checkPlan(plan, opts);

  const destination = await repo.create(
    {
      name: plan.name,
      driver: plan.driver,
      config: plan.config,
      ...(plan.secret === undefined ? {} : { secret: plan.secret }),
      makeDefault: true,
    },
    opts.now,
  );
  log(
    source === 'url'
      ? `storage destination seeded from ADMINIUM_STORAGE_URL: ${plan.name} (${plan.describe})`
      : `storage destination seeded from the AWS storage variables: ${plan.name} (${plan.describe})`,
  );
  return { kind: 'seeded', destination, source };
}

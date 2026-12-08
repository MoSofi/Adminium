// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The two acquisition job kinds.
 *
 * WHY JOBS AND NOT REQUEST HANDLERS. A download is a multi-second, multi-step
 * network operation (catalog row → download → verify → hardened unpack), and
 * the jobs substrate already carries every property that
 * needs: retries with attempt counts, cooperative cancellation, and — the one
 * that decides it — progress published on the `jobs:<jobId>` WS topic, which
 * the Studio page consumes for free (argument, applied to acquisition).
 * Running it on the request thread would mean either a held connection or a
 * bespoke progress channel.
 *
 * `add-on-download` IS INTERNAL-ONLY. Its payload names a `(key, version)` that
 * the route resolves against the CACHED CATALOG — that is where the integrity
 * value comes from, and it is the whole trust chain. A `jobs.manage` holder who
 * could hand-craft this payload through the generic `POST /jobs` would be
 * choosing their own integrity value, which is the same as having none. The
 * registry's `internal` flag exists for exactly this class of payload (see
 * `registry.ts`'s note on `export-run`'s `unmasked`).
 *
 * IDEMPOTENCY IS THE REPO'S `dedupeKey`, not a bespoke check: an existing
 * pending/running job with the same key is returned rather than a second one
 * inserted, with a unique index underneath it. Two operators clicking Download
 * on the same version get one download.
 */

import type { AppCatalog, AppCatalogClient } from '../apps/catalog.js';
import { bothListsOn, fetchBothLists } from '../marketplace/both-lists.js';
import { auditRepo, jobsRepo, usersRepo, type Job, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import {
  AddOnCatalogError,
  catalogSchema,
  isCurrentCatalogFormat,
  meetsMinimum,
  unavailableRefusal,
  type CatalogClient,
  type CatalogEntry,
} from '../add-ons/catalog.js';
import { LOCAL_KEY_PREFIX, LOCAL_PUBLISHER_ID } from '@adminium/manifest';
import { recordDeciderTrust } from '../add-ons/decider-trust.js';
import { isSkinKey, SkinCatalogMiss, skinEntryFromCache } from '../skins/catalog.js';
import { isTemplateKey, templateKeyMessage } from '../templates/keys.js';
import type { AddOnStore } from '../add-ons/store.js';
import { APP_VERSION } from '../version.js';
import { JobCancelledError, type JobHandlerContext, type JobRegistry } from './registry.js';

export const ADD_ON_DOWNLOAD_KIND = 'add-on-download';
export const CATALOG_REFRESH_KIND = 'catalog-refresh';

export const addOnDownloadPayloadSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9-]{1,79}$/),
  version: z.string().min(1).max(64),
  /** Owner convention (routes/jobs): the requesting user. */
  userId: z.string().optional(),
});
export type AddOnDownloadPayload = z.infer<typeof addOnDownloadPayloadSchema>;

export const catalogRefreshPayloadSchema = z.object({
  /** Absent for the scheduled tick; set when an operator pressed the button. */
  userId: z.string().optional(),
});
export type CatalogRefreshPayload = z.infer<typeof catalogRefreshPayloadSchema>;

/** The dedupe key one `(key, version)` download owns. */
export function downloadDedupeKey(key: string, version: string): string {
  return `${ADD_ON_DOWNLOAD_KIND}:${key}@${version}`;
}

export interface AddOnAcquireDeps {
  meta: MetaDb;
  store: AddOnStore;
  catalog: CatalogClient;
  now?: (() => number) | undefined;
  /** Tests only; production checks minimums against the running version. */
  serverVersion?: string | undefined;
  /** Who the audit log names when no person asked (`userId` absent): `system` unless set (the operator's reinstall sets its own). */
  actorLabel?: string | undefined;
  /**
   * The app list beside this one. With it, a refresh nobody asked for by hand
   * (the server starting, the daily tick) asks adminium.dev for BOTH lists in
   * one request when both are on, and fills both caches. A person's "Check for
   * newer" on the Add-ons page asks for the add-ons alone.
   */
  both?:
    | {
        apps: Pick<AppCatalogClient, 'isEnabled'>;
        appStore: { writeCatalogCache(document: unknown, at: number): Promise<void> };
        endpoint?: string | undefined;
        fetchImpl?: typeof globalThis.fetch | undefined;
      }
    | undefined;
}

/**
 * Records an acquisition event under the `add-on` audit category (every
 * refresh, download, verify-refusal, unpack-refusal, upload, staged, deleted
 * and upgraded lands there).
 *
 * This is the `worker` write path in `audit/coverage.ts`'s taxonomy — a bare
 * `auditRepo().append()` with no request in scope, because the route only
 * enqueues and the row is written when the job runs.
 *
 * `entity` stays NULL on purpose. A `RecordRef` addresses a row in a connected
 * source database (`connectionId` + `table` + `pk`); an add-on package is
 * neither, and inventing a synthetic ref would put a non-existent table name
 * into the indexed `entity_table` column that 0016's activity feed filters on.
 * The add-on key travels in `changes.after` instead, where the rest of the
 * acquisition facts already are.
 */
async function audit(
  deps: AddOnAcquireDeps,
  action: string,
  key: string | null,
  data: Record<string, unknown>,
  userId?: string,
): Promise<void> {
  // The person by their e-mail, as a request's own audit names them; their id when they are gone.
  const person = userId === undefined ? null : await usersRepo(deps.meta).findById(userId);
  await auditRepo(deps.meta).append(
    {
      actorKind: userId === undefined ? 'system' : 'user',
      actorId: userId ?? null,
      actorLabel: userId === undefined ? (deps.actorLabel ?? 'system') : (person?.email ?? userId),
      category: 'add-on',
      action,
      changes: { after: { ...(key === null ? {} : { key }), ...data } },
    },
    (deps.now ?? Date.now)(),
  );
}

/**
 * Pulls the entry for `(key, version)` out of the last cached catalog.
 *
 * Exported so the download ROUTE resolves the row the same way: it checks the
 * declared minimum before a job exists, and the job checks it again because
 * the cache may be refreshed in between. One reader, one set of refusals.
 */
export async function addOnEntryFromCache(
  store: AddOnStore,
  key: string,
  version: string,
): Promise<CatalogEntry> {
  // A template is resolved from the templates list only, whatever a kept add-on catalogue says.
  if (isTemplateKey(key)) throw new AddOnCatalogError('UNKNOWN_ADD_ON', templateKeyMessage(key));
  const cached = await store.readCatalogCache();
  if (cached === null) {
    throw new AddOnCatalogError(
      'UNKNOWN_ADD_ON',
      'no catalog has been fetched yet; refresh the catalog before downloading',
    );
  }
  // A server upgraded from 0.2.12 or earlier still holds the v1 or v2 feed it
  // last fetched. That is not a malformed catalog, it is an old one — and the
  // fix is the operator's one click, so say that rather than "not readable".
  // It is also the only honest answer for a v2 row, which carries no declared
  // minimum at all: there is no floor to check it against.
  if (!isCurrentCatalogFormat(cached.document)) {
    throw new AddOnCatalogError(
      'UNKNOWN_ADD_ON',
      'the cached catalog is from an earlier version of Adminium; refresh the catalog before downloading',
    );
  }
  const parsed = catalogSchema.safeParse(cached.document);
  if (!parsed.success) {
    throw new AddOnCatalogError('CATALOG_MALFORMED', 'the cached catalog is not readable');
  }
  const entry = parsed.data.addOns.find((a) => a.key === key && a.version === version);
  if (entry === undefined) {
    throw unavailableRefusal(parsed.data.unavailable.find((a) => a.key === key)) ??
      new AddOnCatalogError('UNKNOWN_ADD_ON', `the catalog does not offer ${key}@${version}`);
  }
  return entry;
}

/**
 * The release a download is checked by: a catalog skin's from the skins list
 * (`skins/catalog.ts`), anything else's from the add-on catalogue. A skin key
 * never resolves from the add-on catalogue, and no other key from the skins
 * list. Exported so the download route resolves it the same way.
 */
export async function downloadableFromCache(deps: Pick<AddOnAcquireDeps, 'meta' | 'store'>, key: string, version: string): Promise<Pick<CatalogEntry, 'key' | 'version' | 'integrity' | 'minAdminiumVersion'>> {
  if (!isSkinKey(key)) return addOnEntryFromCache(deps.store, key, version);
  try {
    return await skinEntryFromCache(deps.store, key, version);
  } catch (error) {
    if (error instanceof SkinCatalogMiss) throw new AddOnCatalogError('UNKNOWN_ADD_ON', error.message);
    throw error;
  }
}

/**
 * One download of `(key, version)` into the store, checked against the cached
 * catalog's integrity: the `add-on-download` job's whole work, and what the
 * operator's reinstall (`operator/reinstall.ts`) runs for each package that is missing.
 */
export async function downloadAddOnRelease(deps: AddOnAcquireDeps, payload: AddOnDownloadPayload, ctx: Pick<JobHandlerContext, 'jobId' | 'signal' | 'progress'>): Promise<{ key: string; version: string; integrity: string; dir: string }> {
  const serverVersion = deps.serverVersion ?? APP_VERSION;
  const { key, version } = payload;
  const label = `${key}@${version}`;

  ctx.progress(5, { step: 'catalog', message: `Looking up ${label}` });
  const entry = await downloadableFromCache(deps, key, version);
  /*
   * THE MINIMUM, BEFORE A BYTE IS FETCHED. The route checks it too, so the
   * page can say so at once; this checks again because the cache it reads
   * may have been refreshed between the click and the run.
   *
   * Refusing here rather than at install is what makes the refusal
   * truthful: an add-on's host support lives in the engine, so a package
   * that installs cleanly against a server too old for it fails later, at
   * runtime, in a place that says nothing about the version.
   */
  if (!meetsMinimum(entry.minAdminiumVersion, serverVersion)) {
    await audit(
      deps,
      'add-on.download-failed',
      key,
      {
        version,
        reason: 'REQUIRES_NEWER_ADMINIUM',
        minAdminiumVersion: entry.minAdminiumVersion,
        serverVersion,
      },
      payload.userId,
    );
    throw new AddOnCatalogError(
      'REQUIRES_NEWER_ADMINIUM',
      `${label} needs Adminium ${entry.minAdminiumVersion} or later; this server is ${serverVersion}`,
    );
  }
  if (ctx.signal.aborted) throw new JobCancelledError(ctx.jobId);

  // The client builds the address from the row's key and exact version.
  // The row's `integrity` goes to the store below, untouched: the download
  // host never supplies the value its own bytes are checked by.
  ctx.progress(20, { step: 'download', message: `Downloading ${label}` });
  let tarball;
  try {
    tarball = await deps.catalog.fetchTarball(entry, ctx.signal);
  } catch (err) {
    // Audited like the verify and unpack legs. A download that dies at the
    // transport — a redirect off the download host, a 404, an over-cap
    // body, a timeout — is exactly the kind of event wants on the
    // record, and leaving it as the one silent leg would have made the
    // audit trail's completeness a matter of which failure happened to occur.
    await audit(
      deps,
      'add-on.download-failed',
      key,
      { version, reason: err instanceof AddOnCatalogError ? err.reason : 'UNKNOWN' },
      payload.userId,
    );
    throw err;
  }
  if (ctx.signal.aborted) throw new JobCancelledError(ctx.jobId);

  // Verify + hardened unpack + atomic stage, all inside the store. A hash
  // mismatch or a hostile archive is refused there and audited here, under
  // the same two actions the upload route uses for the same two refusals.
  ctx.progress(70, { step: 'verify', message: 'Verifying and unpacking' });
  let staged;
  try {
    staged = await deps.store.stage({
      key,
      version,
      tarball,
      expectedIntegrity: entry.integrity,
    });
  } catch (err) {
    const reason = (err as { reason?: string }).reason ?? 'UNKNOWN';
    await audit(
      deps,
      reason === 'INTEGRITY_MISMATCH' ? 'add-on.verify-refused' : 'add-on.unpack-refused',
      key,
      { version, reason, bytes: tarball.byteLength },
      payload.userId,
    );
    throw err;
  }

  /*
   * A CATALOGUE NEVER DELIVERS A PACKAGE MADE HERE. The publisher `local` and
   * a `local-` key are for an add-on put on this install from a file; a
   * download that claims either is passing for one, and is taken back out of
   * the store before anything records trust in it.
   */
  if (await claimsLocal(deps.store, key, version)) {
    await deps.store.removeVersion(key, version);
    await audit(deps, 'add-on.verify-refused', key, { version, reason: 'LOCAL_FROM_CATALOG' }, payload.userId);
    throw new AddOnCatalogError('LOCAL_FROM_CATALOG', `${label} says it was made locally, which a catalogue download never is`);
  }

  // The store has just checked these bytes against the catalogue's own hash: its deciding code may run.
  await recordDeciderTrust(deps.meta, { key, version, integrity: staged.tree.integrity });
  ctx.progress(100, { step: 'staged', message: `${label} is ready to install` });
  await audit(
    deps,
    'add-on.staged',
    key,
    { version, integrity: staged.tree.integrity, source: 'download', files: Object.keys(staged.tree.files).length },
    payload.userId,
  );

  return { key, version, integrity: staged.tree.integrity, dir: staged.dir };
}

/** Fetch the catalog and cache it: the `catalog-refresh` job's whole work. */
export async function refreshAddOnCatalog(deps: AddOnAcquireDeps, payload: CatalogRefreshPayload, ctx: Pick<JobHandlerContext, 'jobId' | 'signal' | 'progress'>): Promise<{ refreshed: boolean; reason?: string; count?: number }> {
  const now = deps.now ?? Date.now;
  // The gate is inside the client and runs before any URL is built, so a
  // scheduled tick on an air-gapped instance is a typed refusal, not a
  // blocked socket. Reported as a no-op rather than a failure: the operator
  // did not do anything wrong by leaving the switch off.
  if (!(await deps.catalog.isEnabled())) {
    ctx.progress(100, { step: 'skipped', message: 'The online catalog is off' });
    return { refreshed: false, reason: 'disabled' };
  }

  ctx.progress(20, { step: 'fetch', message: 'Fetching the catalog' });
  let catalog;
  // Both lists in one request, when both are on and no person asked for this one alone.
  let apps: AppCatalog | null = null;
  try {
    const together = payload.userId === undefined && deps.both !== undefined && (await bothListsOn({ addOns: deps.catalog, apps: deps.both.apps }));
    if (together && deps.both !== undefined) {
      const lists = await fetchBothLists({ addOns: deps.catalog, apps: deps.both.apps, endpoint: deps.both.endpoint, fetchImpl: deps.both.fetchImpl }, ctx.signal);
      catalog = lists.addOns;
      apps = lists.apps;
    } else {
      catalog = await deps.catalog.fetchCatalog(ctx.signal);
    }
  } catch (err) {
    await audit(
      deps,
      'add-on.catalog-refresh-failed',
      null,
      { reason: err instanceof AddOnCatalogError ? err.reason : 'UNKNOWN' },
      payload.userId,
    );
    throw err;
  }
  if (ctx.signal.aborted) throw new JobCancelledError(ctx.jobId);

  await deps.store.writeCatalogCache(catalog, now());
  if (apps !== null && deps.both !== undefined) {
    await deps.both.appStore.writeCatalogCache(apps, now());
    await auditRepo(deps.meta).append(
      {
        actorKind: 'system',
        actorId: null,
        actorLabel: deps.actorLabel ?? 'system',
        category: 'app',
        action: 'app.catalog-refreshed',
        changes: { after: { count: apps.apps.length, generatedAt: apps.generatedAt, skipped: apps.skipped, with: 'add-ons' } },
      },
      now(),
    );
  }
  ctx.progress(100, { step: 'cached', message: `${catalog.addOns.length} add-ons listed` });
  await audit(
    deps,
    'add-on.catalog-refreshed',
    null,
    // An item this server could not read is named here: the page lists
    // only what it could.
    { count: catalog.addOns.length, generatedAt: catalog.generatedAt, skipped: catalog.skipped },
    payload.userId,
  );

  return { refreshed: true, count: catalog.addOns.length };
}

export function registerAddOnAcquireHandlers(registry: JobRegistry, deps: AddOnAcquireDeps): void {
  registry.registerJobHandler(ADD_ON_DOWNLOAD_KIND, addOnDownloadPayloadSchema, (payload: AddOnDownloadPayload, ctx: JobHandlerContext) => downloadAddOnRelease(deps, payload, ctx), { internal: true });
  registry.registerJobHandler(CATALOG_REFRESH_KIND, catalogRefreshPayloadSchema, (payload: CatalogRefreshPayload, ctx: JobHandlerContext) => refreshAddOnCatalog(deps, payload, ctx));
}

/**
 * One attempt per download: a refused download is final (48 A16).
 *
 * A released file never changes, so a download refused for its fingerprint, a
 * hostile archive, a 404 or a mismatched address is refused identically on
 * every retry. With the worker's default of 3 attempts, one click cost three
 * downloads, three audit rows and about 90 seconds of backoff before the page
 * could say "failed". A transient network failure now costs the operator one
 * more click instead.
 */
export const ADD_ON_DOWNLOAD_MAX_ATTEMPTS = 1;

/**
 * Enqueue one download, idempotent per `(key, version)`.
 *
 * The route calls this rather than `POST /jobs` — see the internal-only note in
 * this file's header for why that distinction is a security boundary and not a
 * convenience.
 */
export async function enqueueAddOnDownload(
  meta: MetaDb,
  input: { key: string; version: string; userId?: string | undefined },
): Promise<Job> {
  return jobsRepo(meta).enqueue({
    kind: ADD_ON_DOWNLOAD_KIND,
    payload: {
      key: input.key,
      version: input.version,
      ...(input.userId === undefined ? {} : { userId: input.userId }),
    },
    dedupeKey: downloadDedupeKey(input.key, input.version),
    maxAttempts: ADD_ON_DOWNLOAD_MAX_ATTEMPTS,
  });
}

/** Enqueue a catalog refresh (the scheduled tick and the operator button). */
export async function enqueueCatalogRefresh(
  meta: MetaDb,
  input: { userId?: string | undefined } = {},
): Promise<Job> {
  return jobsRepo(meta).enqueue({
    kind: CATALOG_REFRESH_KIND,
    payload: input.userId === undefined ? {} : { userId: input.userId },
    // One refresh in flight at a time; the scheduler's own no-overlap guard
    // covers the periodic tick, this covers the button racing the tick.
    dedupeKey: CATALOG_REFRESH_KIND,
  });
}

/** Does the staged package claim the publisher `local` or a `local-` key? Unreadable counts as no: install refuses that itself. */
async function claimsLocal(store: AddOnStore, key: string, version: string): Promise<boolean> {
  if (key.startsWith(LOCAL_KEY_PREFIX)) return true;
  try {
    const document = JSON.parse((await store.readFile(key, version, 'manifest.json')).toString('utf8')) as { key?: unknown; publisher?: { id?: unknown } };
    return document.publisher?.id === LOCAL_PUBLISHER_ID || (typeof document.key === 'string' && document.key.startsWith(LOCAL_KEY_PREFIX));
  } catch {
    return false;
  }
}

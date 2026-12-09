// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE TEMPLATES CATALOG, as this server reads it.
 *
 * Templates have an address of their own on adminium.dev,
 * `/api/v1/marketplace/templates` (format `adminium-templates/1`): the main
 * app and add-on feeds never carry one, and this list carries nothing else. A
 * key that starts `template-` is resolved ONLY here: the two main feeds skip
 * one, their downloads refuse one, and both upload routes refuse one. Any
 * other key is never taken from this list.
 *
 * The app catalog client's twin, for the same reasons: the switches are
 * checked FIRST, before a URL exists (the sites switch, the environment's
 * `ADMINIUM_NETWORK_FEATURES`, then `templates.catalogEnabled`); both addresses
 * are constants; and the transport is the one the other catalogs use
 * (`boundedRequest`: exact hosts, no redirects, size caps, a timeout).
 *
 * EVERY REMIX READS THE LIVE LIST. {@link TemplateCatalog.resolveCatalogTemplate}
 * fetches the list each time it is asked, never the kept copy: a listing that
 * was hidden or withdrawn after the copy was kept must stop new remixes at
 * once. The kept copy (`.templates-catalog.json`, beside the add-on catalogue)
 * is for showing the list, and it is read only while it is young
 * ({@link TEMPLATES_CACHE_MAX_AGE_MS}).
 *
 * THE TRUST CHAIN is the skins one: a release's `integrity` is the release
 * ledger's value, which the site checked against the file before offering it;
 * the downloaded bytes are checked against it here, in constant time, before
 * they are handed on. The author's name is the website account's, which the
 * site verified when the template was submitted, never words from the package;
 * a name that could pass for Adminium's own, or that hides marks a reader
 * cannot see, is not offered.
 *
 * Items are read one by one and leniently (a field this server does not know
 * is dropped, never a reason to refuse), so the site may add to an item
 * without breaking older servers; the envelope's format string is exact.
 */
import { timingSafeEqual } from 'node:crypto';

import { TEMPLATE_KEY_PREFIX } from '@adminium/manifest';
import { settingsRepo, type MetaDb } from '@adminium/meta';
import { namesAdminium } from '@adminium/skin-kit/testing';
import { z } from 'zod';

import {
  AddOnCatalogError,
  DOWNLOAD_HOST,
  MAX_CATALOG_BYTES,
  MAX_TARBALL_BYTES,
  boundedRequest,
  downloadUrlFor,
  meetsMinimum,
} from '../add-ons/catalog.js';
import { AddOnStoreError, sha512Integrity } from '../add-ons/store.js';
import { sitesEnabled } from '../sites/document.js';
import { isTemplateKey, templateKeyMessage } from './keys.js';
import { APP_VERSION } from '../version.js';

export { isTemplateKey, templateKeyMessage };

export const TEMPLATES_FORMAT = 'adminium-templates/1';
export const TEMPLATES_ENDPOINT = 'https://adminium.dev/api/v1/marketplace/templates';
/** The settings-registry key behind the templates list's switch (on by default, as the app list's). */
export const TEMPLATES_CATALOG_ENABLED_SETTING = 'templates.catalogEnabled';
/** How long the kept list is shown before it counts as none. A remix never reads it at all. */
export const TEMPLATES_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** A catalog template's key: `template-<slug>`, the manifest's key grammar. */
const TEMPLATE_KEY_RE = new RegExp(`^${TEMPLATE_KEY_PREFIX}[a-z0-9][a-z0-9-]{0,69}$`);
/** A release's version: exact, three numbers (the link and the remix name no other). */
const VERSION_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const ANY_VERSION_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:[-+][0-9A-Za-z.+-]+)?$/;
const INTEGRITY_RE = /^sha512-[A-Za-z0-9+/]+={0,2}$/;

/** Marks a reader cannot see: controls, format characters (zero-width, bidi), and the line and paragraph separators. */
const HIDDEN_MARKS_RE = /[\p{Cc}\p{Cf}\u2028\u2029]/u;

/**
 * Why an author's name is not shown, or null when it may be. Adminium's own
 * templates are credited to "Adminium", exactly; any other name that reads
 * as Adminium's (by lookalike letters, case or spacing) is refused, and so is
 * a name with marks a reader cannot see.
 */
export function authorNameProblem(name: string): string | null {
  if (name.trim() === '' || name !== name.trim()) return 'an empty name, or one with spaces around it';
  if (HIDDEN_MARKS_RE.test(name)) return 'a name with marks a reader cannot see';
  if (name !== 'Adminium' && namesAdminium(name)) return 'a name that reads as Adminium';
  return null;
}

const localized = z.record(z.string(), z.string());

/** One template as the site sends it; unknown fields are dropped. */
const templateWireSchema = z.object({
  key: z.string().regex(TEMPLATE_KEY_RE),
  status: z.string(),
  name: localized.refine((m) => typeof m['en'] === 'string' && m['en'].trim() !== '', 'an English name'),
  tagline: localized.default({}),
  /** The website account the template was submitted from: its verified name, and where its page is. */
  author: z.object({ name: z.string().min(1).max(120), url: z.string().max(300).optional(), page: z.string().max(300).optional() }),
  publisher: z.literal('adminium'),
  license: z.string().default('MIT'),
  /** The languages that hold every word of the site. */
  languages: z.array(z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/)).max(16).optional(),
  art: z.object({ shots: z.array(z.object({ src: z.string(), thumb: z.string().optional(), label: localized.optional() })).catch([]) }).catch({ shots: [] }),
  links: z.object({ page: z.string(), demo: z.string().optional() }).catch({ page: '' }),
  release: z.object({ version: z.string().regex(VERSION_RE), integrity: z.string().regex(INTEGRITY_RE), minAdminiumVersion: z.string().regex(ANY_VERSION_RE) }).nullable(),
  file: z.object({ size: z.number().int().nonnegative() }).nullable().catch(null),
  newerRelease: z.object({ version: z.string().regex(VERSION_RE), minAdminiumVersion: z.string().regex(ANY_VERSION_RE) }).optional().catch(undefined),
});

const withdrawnSchema = z.object({ key: z.string().regex(TEMPLATE_KEY_RE), at: z.string(), reason: z.string().max(500) });

const envelopeSchema = z.object({ format: z.literal(TEMPLATES_FORMAT), generatedAt: z.string().min(1), templates: z.array(z.unknown()), withdrawn: z.array(z.unknown()).default([]) });

/** A catalog template as this server keeps it. */
export const templateEntrySchema = z
  .object({
    key: z.string().regex(TEMPLATE_KEY_RE),
    version: z.string(),
    name: localized,
    tagline: localized,
    author: z.object({ name: z.string(), url: z.string().optional(), page: z.string().optional() }).strict(),
    license: z.string(),
    languages: z.array(z.string()),
    shots: z.array(z.object({ src: z.string(), thumb: z.string().optional(), label: localized.optional() }).strict()),
    page: z.string(),
    demo: z.string().optional(),
    integrity: z.string(),
    minAdminiumVersion: z.string(),
    size: z.number().int().nullable(),
    newerRelease: z.object({ version: z.string(), minAdminiumVersion: z.string() }).strict().optional(),
  })
  .strict();
export type TemplateEntry = z.infer<typeof templateEntrySchema>;

export const templatesCatalogSchema = z
  .object({
    format: z.literal(TEMPLATES_FORMAT),
    generatedAt: z.string(),
    fetchedAt: z.number().int(),
    templates: z.array(templateEntrySchema),
    withdrawn: z.array(withdrawnSchema.strict()),
    /** Items this server would not offer, with why. */
    skipped: z.array(z.object({ key: z.string().nullable(), reason: z.string() }).strict()),
  })
  .strict();
export type TemplatesCatalog = z.infer<typeof templatesCatalogSchema>;

/** The site's document, read item by item; null when it is not this format at all. */
export function parseTemplatesDocument(document: unknown, fetchedAt: number): TemplatesCatalog | null {
  const envelope = envelopeSchema.safeParse(document);
  if (!envelope.success) return null;
  const templates: TemplateEntry[] = [];
  const skipped: TemplatesCatalog['skipped'] = [];
  for (const raw of envelope.data.templates) {
    const key = typeof (raw as { key?: unknown } | null)?.key === 'string' ? String((raw as { key: string }).key) : null;
    const parsed = templateWireSchema.safeParse(raw);
    if (!parsed.success) {
      skipped.push({ key, reason: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') || 'unreadable' });
      continue;
    }
    const t = parsed.data;
    // A listing the site does not show (hidden, or not out yet) is offered to nobody.
    if (t.status !== 'published' || t.release === null) continue;
    const author = authorNameProblem(t.author.name);
    if (author !== null) {
      skipped.push({ key, reason: `author: ${author}` });
      continue;
    }
    templates.push({
      key: t.key,
      version: t.release.version,
      name: t.name,
      tagline: t.tagline,
      author: { name: t.author.name, ...(t.author.url === undefined ? {} : { url: t.author.url }), ...(t.author.page === undefined ? {} : { page: t.author.page }) },
      license: t.license,
      languages: t.languages ?? [],
      shots: t.art.shots.map((shot) => ({ src: shot.src, ...(shot.thumb === undefined ? {} : { thumb: shot.thumb }), ...(shot.label === undefined ? {} : { label: shot.label }) })),
      page: t.links.page,
      ...(t.links.demo === undefined ? {} : { demo: t.links.demo }),
      integrity: t.release.integrity,
      minAdminiumVersion: t.release.minAdminiumVersion,
      size: t.file?.size ?? null,
      ...(t.newerRelease === undefined ? {} : { newerRelease: t.newerRelease }),
    });
  }
  const withdrawn = envelope.data.withdrawn.flatMap((raw) => {
    const parsed = withdrawnSchema.safeParse(raw);
    return parsed.success ? [parsed.data] : [];
  });
  return { format: TEMPLATES_FORMAT, generatedAt: envelope.data.generatedAt, fetchedAt, templates, withdrawn, skipped };
}

/** The address the list is asked at: this server's version, so the site offers the releases it can remix. */
export function templatesUrl(serverVersion: string, endpoint = TEMPLATES_ENDPOINT): string {
  const url = new URL(endpoint);
  url.searchParams.set('adminium', serverVersion);
  return url.toString();
}

/** Where the last list is kept: the add-on store, beside the catalogue (`.templates-catalog.json`). */
export interface TemplatesCacheStore {
  readTemplatesCache?(): Promise<unknown>;
  writeTemplatesCache?(document: unknown): Promise<void>;
}

/** The last list kept, or null: never fetched, kept by a server that read another shape, or older than `maxAgeMs`. */
export async function readTemplatesCache(store: TemplatesCacheStore, now: number = Date.now(), maxAgeMs: number = TEMPLATES_CACHE_MAX_AGE_MS): Promise<TemplatesCatalog | null> {
  const parsed = templatesCatalogSchema.safeParse((await store.readTemplatesCache?.()) ?? null);
  if (!parsed.success) return null;
  return now - parsed.data.fetchedAt > maxAgeMs ? null : parsed.data;
}

/** One template's release out of a list, or null when the list does not offer it (unknown, withdrawn, another version). */
export function findTemplate(catalog: TemplatesCatalog, key: string, version: string): TemplateEntry | null {
  if (!TEMPLATE_KEY_RE.test(key) || !VERSION_RE.test(version)) return null;
  if (catalog.withdrawn.some((w) => w.key === key)) return null;
  return catalog.templates.find((t) => t.key === key && t.version === version) ?? null;
}

/** A catalog template, downloaded and checked against the list's fingerprint. */
export type ResolvedCatalogTemplate = TemplateEntry & {
  /** The release's `.tgz`, its sha512 equal to `integrity`. Read it with `readTemplateTarball` (`./pack.ts`). */
  tarball: Uint8Array;
  /** Listed by adminium.dev, which reviews what it lists; false for a list the operator moved elsewhere. */
  reviewed: boolean;
};

/**
 * The one way a remix gets a catalog template: the LIVE list, then the file.
 *
 * - `null`: the live list does not offer `key@version` (not a `template-`
 *   key, not an exact version, unknown, hidden, withdrawn, another version,
 *   or an author name it would not show). Say "not offered", nothing more.
 * - throws {@link AddOnCatalogError}: the list cannot be asked (`CATALOG_DISABLED`
 *   for the sites switch or `templates.catalogEnabled`, `NETWORK_FEATURES_OFF`),
 *   did not answer (`CATALOG_UNREACHABLE`, `CATALOG_MALFORMED`, `REDIRECTED`,
 *   `RESPONSE_TOO_LARGE`), the release needs a newer Adminium
 *   (`REQUIRES_NEWER_ADMINIUM`), or the file did not come (`TARBALL_NOT_FOUND`,
 *   `TARBALL_UNREACHABLE`).
 * - throws {@link AddOnStoreError} `INTEGRITY_MISMATCH`: the file is not the
 *   one the list names.
 */
export type ResolveCatalogTemplate = (key: string, version: string, signal?: AbortSignal) => Promise<ResolvedCatalogTemplate | null>;

/**
 * Where `templates.catalogEnabled` is read: a server's meta store, or (where there is none, as in the CLI) a function
 * that says it in its place.
 */
export type TemplateCatalogSwitch = { meta: MetaDb; catalogEnabled?: undefined } | { meta?: undefined; catalogEnabled: () => Promise<boolean> };

export type TemplateCatalogDeps = TemplateCatalogSwitch & {
  /** Whether this process has sites: the server's switch ({@link sitesEnabled}) when omitted. */
  sitesOn?: (() => boolean) | undefined;
  /** `ADMINIUM_NETWORK_FEATURES`. When off, the client refuses before any URL is built. */
  networkFeatures: boolean;
  /** Where the last list is kept; without one nothing is kept. */
  store?: TemplatesCacheStore | undefined;
  /** Where the list is read: {@link TEMPLATES_ENDPOINT} unless the operator moved it (`ADMINIUM_TEMPLATES_CATALOG_URL`). */
  endpoint?: string | undefined;
  /** Where the packages are downloaded: {@link DOWNLOAD_HOST} unless moved (`ADMINIUM_TEMPLATES_DOWNLOAD_URL`). */
  downloadBase?: string | undefined;
  /**
   * Whether the list is adminium.dev's, which reviews what it lists: a remix from it is credited as reviewed. False
   * for a list the operator moved (a staging or a local catalog). Default true.
   */
  reviewedList?: boolean | undefined;
  fetchImpl?: typeof globalThis.fetch | undefined;
  /** Tests only. */
  serverVersion?: string | undefined;
  now?: (() => number) | undefined;
};

export interface TemplateCatalog {
  /** The gate: the sites switch, network features AND the templates switch. No network. */
  isEnabled(): Promise<boolean>;
  /** Whether the environment permits the list at all, ignoring the stored setting. */
  networkFeaturesAllowed(): boolean;
  /** Fetch the live list, keep it, and return it. Refuses without touching the network when off. */
  fetchTemplates(signal?: AbortSignal): Promise<TemplatesCatalog>;
  /** The kept list while it is young, or null. No network. For showing the list, never for a remix. */
  cachedTemplates(): Promise<TemplatesCatalog | null>;
  /** One template's entry from the LIVE list, or null when it does not offer it. No download. */
  lookupCatalogTemplate(key: string, version: string, signal?: AbortSignal): Promise<TemplateEntry | null>;
  /** See {@link ResolveCatalogTemplate}. */
  resolveCatalogTemplate: ResolveCatalogTemplate;
}

function sameIntegrity(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  return left.length === right.length && timingSafeEqual(left, right);
}

export function createTemplateCatalog(deps: TemplateCatalogDeps): TemplateCatalog {
  const endpoint = deps.endpoint ?? TEMPLATES_ENDPOINT;
  const downloadBase = deps.downloadBase ?? `https://${DOWNLOAD_HOST}`;
  const serverVersion = deps.serverVersion ?? APP_VERSION;
  const now = deps.now ?? Date.now;
  const settings = deps.meta === undefined ? null : settingsRepo(deps.meta);
  const catalogOn = async (): Promise<boolean> => (settings === null ? (deps.catalogEnabled?.() ?? false) : (await settings.get(TEMPLATES_CATALOG_ENABLED_SETTING)) === true);
  const sitesOn = deps.sitesOn ?? sitesEnabled;
  const doFetch = (): typeof globalThis.fetch => deps.fetchImpl ?? globalThis.fetch;

  async function isEnabled(): Promise<boolean> {
    if (!sitesOn() || !deps.networkFeatures) return false;
    return catalogOn();
  }

  /** Refuse BEFORE any URL exists. */
  async function assertEnabled(): Promise<void> {
    if (!sitesOn()) throw new AddOnCatalogError('CATALOG_DISABLED', 'this server has no sites, so it reads no templates list');
    if (!deps.networkFeatures) throw new AddOnCatalogError('NETWORK_FEATURES_OFF', 'ADMINIUM_NETWORK_FEATURES is off; the templates list makes no outbound calls');
    if (!(await catalogOn())) {
      throw new AddOnCatalogError('CATALOG_DISABLED', 'the online templates list is off (Settings, templates.catalogEnabled)');
    }
  }

  async function fetchTemplates(signal?: AbortSignal): Promise<TemplatesCatalog> {
    await assertEnabled();
    const { bytes } = await boundedRequest(doFetch(), templatesUrl(serverVersion, endpoint), 'application/json', MAX_CATALOG_BYTES, 'CATALOG_UNREACHABLE', signal);
    let body: unknown;
    try {
      body = JSON.parse(Buffer.from(bytes).toString('utf8'));
    } catch (err) {
      throw new AddOnCatalogError('CATALOG_UNREACHABLE', `the templates list did not return JSON: ${String(err)}`);
    }
    const parsed = parseTemplatesDocument(body, now());
    if (parsed === null) throw new AddOnCatalogError('CATALOG_MALFORMED', `the templates list did not answer in ${TEMPLATES_FORMAT}`);
    // Keeping it is a convenience for the list's page: a failure to write it never fails the read.
    await deps.store?.writeTemplatesCache?.(parsed).catch(() => undefined);
    return parsed;
  }

  async function lookupCatalogTemplate(key: string, version: string, signal?: AbortSignal): Promise<TemplateEntry | null> {
    // A key or version no list could offer asks nothing of the network.
    if (!TEMPLATE_KEY_RE.test(key) || !VERSION_RE.test(version)) return null;
    const entry = findTemplate(await fetchTemplates(signal), key, version);
    if (entry !== null && !meetsMinimum(entry.minAdminiumVersion, serverVersion)) {
      throw new AddOnCatalogError('REQUIRES_NEWER_ADMINIUM', `${key} ${version} needs Adminium ${entry.minAdminiumVersion} or later; this server is ${serverVersion}`);
    }
    return entry;
  }

  return {
    isEnabled,
    networkFeaturesAllowed: () => deps.networkFeatures,
    fetchTemplates,
    cachedTemplates: async () => (deps.store === undefined ? null : readTemplatesCache(deps.store, now())),
    lookupCatalogTemplate,
    async resolveCatalogTemplate(key, version, signal) {
      const entry = await lookupCatalogTemplate(key, version, signal);
      if (entry === null) return null;
      const url = downloadUrlFor(entry.key, entry.version, downloadBase);
      const { bytes } = await boundedRequest(doFetch(), url, 'application/octet-stream', MAX_TARBALL_BYTES, 'TARBALL_UNREACHABLE', signal, 'TARBALL_NOT_FOUND');
      const actual = sha512Integrity(bytes);
      if (!sameIntegrity(actual, entry.integrity)) {
        throw new AddOnStoreError('INTEGRITY_MISMATCH', `the file for ${entry.key}@${entry.version} is not the one the templates list names`);
      }
      return { ...entry, tarball: bytes, reviewed: deps.reviewedList !== false };
    },
  };
}

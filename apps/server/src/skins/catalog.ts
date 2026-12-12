// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE SKINS CATALOG, as this server reads and keeps it.
 *
 * Skins have an address of their own on adminium.dev,
 * `/api/v1/marketplace/skins` (format `adminium-skins/1`): the main add-on
 * feed never carries one, and this list never carries anything but skins.
 * Studio fetches it when someone opens Skins; the add-on catalog client
 * fetches it (`fetchSkins`), behind the same two switches and through the
 * same transport (exact host, no redirects, a size cap).
 *
 * THE TRUST CHAIN is the add-on one: a skin's `release.integrity` is the
 * release ledger's value, which the site checked against the file in an
 * `Adminiumjs` repository; the acquire job takes the integrity from THIS
 * cache, and the store checks the downloaded bytes against it before
 * unpacking. A skin key (`skin-<app>-<slug>`) is resolved only here and never
 * from the main catalogue, and any other key never here.
 *
 * Items are read one by one and leniently (fields this server doesn't know
 * are kept out, never a reason to refuse), so the site may add to an item
 * without breaking older servers; the envelope's format string is exact.
 */
import { z } from 'zod';

export const SKINS_FORMAT = 'adminium-skins/1';
export const SKINS_ENDPOINT = 'https://adminium.dev/api/v1/marketplace/skins';
/** Where the last skins list is kept: the add-on store, beside the catalogue (`.skins-catalog.json`). */
export interface SkinsCacheStore {
  readSkinsCache?(): Promise<unknown>;
  writeSkinsCache?(document: unknown): Promise<void>;
}

const SKIN_KEY_RE = /^skin-[a-z0-9][a-z0-9-]{1,74}$/;
const KEY_RE = /^[a-z][a-z0-9-]{1,79}$/;
const VERSION_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:[-+][0-9A-Za-z.+-]+)?$/;
const INTEGRITY_RE = /^sha512-[A-Za-z0-9+/]+={0,2}$/;

/** Whether a key is a catalog skin's: resolved from the skins list only. */
export function isSkinKey(key: string): boolean {
  return SKIN_KEY_RE.test(key);
}

const localized = z.record(z.string(), z.string());

/** One skin as the site sends it; unknown fields are dropped. */
const skinWireSchema = z.object({
  key: z.string().regex(SKIN_KEY_RE),
  status: z.string(),
  name: localized.refine((m) => typeof m['en'] === 'string' && m['en'] !== '', 'an English name'),
  tagline: localized.default({}),
  app: z.object({ key: z.string().regex(KEY_RE), contract: z.string().regex(/^\d{1,4}\.\d{1,4}$/), range: z.string().optional() }),
  appearance: z.enum(['light', 'dark']).optional(),
  author: z.object({ name: z.string().min(1).max(120), url: z.string().optional(), page: z.string().optional() }),
  publisher: z.literal('adminium'),
  license: z.string().default('MIT'),
  fonts: z.array(z.object({ family: z.string(), license: z.string() })).default([]),
  /** The languages that hold every word (from the site's accept step); absent from older lists. */
  languages: z.array(z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/)).max(16).optional(),
  art: z.object({ shots: z.array(z.object({ src: z.string(), thumb: z.string().optional(), label: localized.optional() })).catch([]) }).catch({ shots: [] }),
  links: z.object({ page: z.string() }).catch({ page: '' }),
  lastUpdatedAt: z.string().optional(),
  release: z
    .object({ version: z.string().regex(VERSION_RE), integrity: z.string().regex(INTEGRITY_RE), minAdminiumVersion: z.string().regex(VERSION_RE) })
    .nullable(),
  file: z.object({ size: z.number().int().nonnegative() }).nullable().catch(null),
  newerRelease: z.object({ version: z.string().regex(VERSION_RE), minAdminiumVersion: z.string().regex(VERSION_RE) }).optional(),
  /** What each version changed, newest first (from the site's update notes); absent from older lists. */
  changes: z.array(z.object({ version: z.string().regex(VERSION_RE), line: localized })).max(200).optional().catch(undefined),
});

const withdrawnSchema = z.object({ key: z.string().regex(SKIN_KEY_RE), app: z.string().regex(KEY_RE), at: z.string(), reason: z.string().max(500) });

const envelopeSchema = z.object({ format: z.literal(SKINS_FORMAT), generatedAt: z.string().min(1), skins: z.array(z.unknown()), withdrawn: z.array(z.unknown()).default([]) });

/** A catalog skin as this server keeps it. */
export const skinEntrySchema = z
  .object({
    key: z.string().regex(SKIN_KEY_RE),
    name: localized,
    tagline: localized,
    app: z.object({ key: z.string(), contract: z.string(), range: z.string().optional() }).strict(),
    author: z.object({ name: z.string(), url: z.string().optional(), page: z.string().optional() }).strict(),
    license: z.string(),
    fonts: z.array(z.object({ family: z.string(), license: z.string() }).strict()),
    languages: z.array(z.string()),
    shots: z.array(z.object({ src: z.string(), thumb: z.string().optional(), label: localized.optional() }).strict()),
    page: z.string(),
    version: z.string(),
    integrity: z.string(),
    minAdminiumVersion: z.string(),
    size: z.number().int().nullable(),
    newerRelease: z.object({ version: z.string(), minAdminiumVersion: z.string() }).strict().optional(),
    changes: z.array(z.object({ version: z.string(), line: localized }).strict()).optional(),
  })
  .strict();
export type SkinEntry = z.infer<typeof skinEntrySchema>;

export const skinsCatalogSchema = z
  .object({
    format: z.literal(SKINS_FORMAT),
    generatedAt: z.string(),
    fetchedAt: z.number().int(),
    skins: z.array(skinEntrySchema),
    withdrawn: z.array(withdrawnSchema.strict()),
    /** Items this server could not read, with why. */
    skipped: z.array(z.object({ key: z.string().nullable(), reason: z.string() }).strict()),
  })
  .strict();
export type SkinsCatalog = z.infer<typeof skinsCatalogSchema>;

/** The site's document, read item by item; null when it is not this format at all. */
export function parseSkinsDocument(document: unknown, fetchedAt: number): SkinsCatalog | null {
  const envelope = envelopeSchema.safeParse(document);
  if (!envelope.success) return null;
  const skins: SkinEntry[] = [];
  const skipped: SkinsCatalog['skipped'] = [];
  for (const raw of envelope.data.skins) {
    const parsed = skinWireSchema.safeParse(raw);
    const key = typeof (raw as { key?: unknown } | null)?.key === 'string' ? String((raw as { key: string }).key) : null;
    if (!parsed.success) {
      skipped.push({ key, reason: parsed.error.issues[0]?.message ?? 'unreadable' });
      continue;
    }
    const s = parsed.data;
    if (s.release === null) continue;
    skins.push({
      key: s.key,
      name: s.name,
      tagline: s.tagline,
      app: { key: s.app.key, contract: s.app.contract, ...(s.app.range === undefined ? {} : { range: s.app.range }) },
      author: { name: s.author.name, ...(s.author.url === undefined ? {} : { url: s.author.url }), ...(s.author.page === undefined ? {} : { page: s.author.page }) },
      license: s.license,
      fonts: s.fonts,
      languages: s.languages ?? [],
      shots: s.art.shots.map((shot) => ({ src: shot.src, ...(shot.thumb === undefined ? {} : { thumb: shot.thumb }), ...(shot.label === undefined ? {} : { label: shot.label }) })),
      page: s.links.page,
      version: s.release.version,
      integrity: s.release.integrity,
      minAdminiumVersion: s.release.minAdminiumVersion,
      size: s.file?.size ?? null,
      ...(s.newerRelease === undefined ? {} : { newerRelease: s.newerRelease }),
      ...(s.changes === undefined ? {} : { changes: s.changes }),
    });
  }
  const withdrawn = envelope.data.withdrawn.flatMap((raw) => {
    const parsed = withdrawnSchema.safeParse(raw);
    return parsed.success ? [parsed.data] : [];
  });
  return { format: SKINS_FORMAT, generatedAt: envelope.data.generatedAt, fetchedAt, skins, withdrawn, skipped };
}

/** The address one list is asked at: the apps it is for and this server's version. */
export function skinsUrl(apps: readonly string[], serverVersion: string, endpoint = SKINS_ENDPOINT): string {
  const url = new URL(endpoint);
  if (apps.length > 0) url.searchParams.set('app', [...new Set(apps)].filter((a) => KEY_RE.test(a)).sort().join(','));
  url.searchParams.set('adminium', serverVersion);
  return url.toString();
}

/** Keep the last list. */
export async function writeSkinsCache(store: SkinsCacheStore, catalog: SkinsCatalog): Promise<void> {
  await store.writeSkinsCache?.(catalog);
}

/** The last list kept, or null (never fetched, or kept by a server that read another shape). */
export async function readSkinsCache(store: SkinsCacheStore): Promise<SkinsCatalog | null> {
  const parsed = skinsCatalogSchema.safeParse((await store.readSkinsCache?.()) ?? null);
  return parsed.success ? parsed.data : null;
}

export class SkinCatalogMiss extends Error {
  constructor(
    readonly reason: 'NOT_A_SKIN' | 'NO_SKINS_LIST' | 'UNKNOWN_SKIN' | 'WITHDRAWN',
    message: string,
  ) {
    super(message);
  }
}

/** A catalog skin's release out of the kept list: the integrity a download is checked by. */
export async function skinEntryFromCache(store: SkinsCacheStore, key: string, version: string): Promise<SkinEntry> {
  if (!isSkinKey(key)) throw new SkinCatalogMiss('NOT_A_SKIN', `${key} is not a catalog skin's key`);
  const cached = await readSkinsCache(store);
  if (cached === null) throw new SkinCatalogMiss('NO_SKINS_LIST', 'no skins list has been fetched yet; open Skins to fetch it');
  const gone = cached.withdrawn.find((w) => w.key === key);
  if (gone !== undefined) throw new SkinCatalogMiss('WITHDRAWN', `${key} was withdrawn from the catalog${gone.reason === '' ? '' : `: ${gone.reason}`}`);
  const entry = cached.skins.find((s) => s.key === key && s.version === version);
  if (entry === undefined) throw new SkinCatalogMiss('UNKNOWN_SKIN', `the skins list does not offer ${key}@${version}`);
  return entry;
}

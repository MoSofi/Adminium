// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The templates a site can start from, as the doors that list them say them:
 * a line each (key, version, name, author, what it is), out of the templates
 * list (`catalog.ts`).
 *
 * Showing the list is not a remix: it reads the kept copy while it is young,
 * and the live list only when there is none. A remix always reads the live
 * list itself (`resolveCatalogTemplate`). A list that cannot be read is no
 * list: the next ask a while later tries again, and meanwhile the templates
 * that came with this build are offered in its place (`withBundled`), each
 * marked `bundled`.
 */
import { pickLocalized } from '../add-ons/catalog.js';
import { bundleStandsIn, type ListedTemplateEntry, type TemplateCatalog, type TemplatesCatalog } from './catalog.js';

/** A template as it is listed: its name in the language asked for (else English), its author, and its tagline. */
export interface TemplateListing {
  key: string;
  version: string;
  name: string;
  author: string;
  line: string;
  /** It came with this build: the list could not be read. */
  bundled?: true;
}

/** One entry of the list as a listing, in `locale` (`de_DE`, `de-DE` or `de`), else English. */
export function templateListing(entry: ListedTemplateEntry, locale: string): TemplateListing {
  return {
    key: entry.key,
    version: entry.version,
    name: pickLocalized(entry.name, locale) ?? entry.key,
    author: entry.author.name,
    line: pickLocalized(entry.tagline, locale) ?? '',
    ...(entry.bundled === true ? { bundled: true as const } : {}),
  };
}

/** How long a list that did not answer is left alone before it is asked again. */
export const LISTING_RETRY_MS = 5 * 60 * 1000;
/** How long a listing waits on the live list. */
export const LISTING_TIMEOUT_MS = 10_000;

export interface TemplateListingDeps {
  catalog: Pick<TemplateCatalog, 'isEnabled' | 'cachedTemplates' | 'fetchTemplates' | 'withBundled'>;
  /** The server's language (`locale.default`); English when it says none. */
  locale: () => Promise<string | null>;
  /** Tests only. */
  now?: (() => number) | undefined;
}

/**
 * The templates this server could start a site from now, in its own language: the list's, else (the list off or out
 * of reach) the ones that came with this build; none withdrawn and none that needs a newer Adminium than this one.
 */
export function createTemplateListing(deps: TemplateListingDeps): () => Promise<TemplateListing[]> {
  const now = deps.now ?? Date.now;
  let failedAt: number | null = null;
  /** Whether the last failure was no answer at all, for which the templates that came with this build stand in. */
  let unanswered = false;
  let inFlight: Promise<TemplatesCatalog | null> | null = null;

  /**
   * The kept list while young, else the live one: asked once at a time, and not again soon after it failed. Null when
   * it failed; `unanswered` then says whether it was out of reach.
   */
  async function read(): Promise<TemplatesCatalog | null> {
    const kept = await deps.catalog.cachedTemplates().catch(() => null);
    if (kept !== null) return kept;
    if (failedAt !== null && now() - failedAt < LISTING_RETRY_MS) return null;
    inFlight ??= deps.catalog
      .fetchTemplates(AbortSignal.timeout(LISTING_TIMEOUT_MS))
      .then((list) => {
        failedAt = null;
        return list;
      })
      .catch((error: unknown) => {
        failedAt = now();
        unanswered = bundleStandsIn(error);
        return null;
      })
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  }

  return async () => {
    const online = await deps.catalog.isEnabled().catch(() => false);
    const list = online ? await read() : null;
    // A list that answered with something unreadable is no list, and nothing stands in for it.
    if (online && list === null && !unanswered) return [];
    const entries = await deps.catalog.withBundled(list).catch(() => []);
    if (entries.length === 0) return [];
    const locale = (await deps.locale().catch(() => null)) ?? 'en';
    return entries.map((entry) => templateListing(entry, locale));
  };
}

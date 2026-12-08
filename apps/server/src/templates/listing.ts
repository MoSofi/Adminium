// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The templates a site can start from, as the doors that list them say them:
 * a line each (key, version, name, author, what it is), out of the templates
 * list (`catalog.ts`).
 *
 * Showing the list is not a remix: it reads the kept copy while it is young,
 * and the live list only when there is none. A remix always reads the live
 * list itself (`resolveCatalogTemplate`). A list that cannot be read is no
 * list: none is offered, and the next ask a while later tries again.
 */
import { meetsMinimum, pickLocalized } from '../add-ons/catalog.js';
import { APP_VERSION } from '../version.js';
import type { TemplateCatalog, TemplateEntry, TemplatesCatalog } from './catalog.js';

/** A template as it is listed: its name in the language asked for (else English), its author, and its tagline. */
export interface TemplateListing {
  key: string;
  version: string;
  name: string;
  author: string;
  line: string;
}

/** One entry of the list as a listing, in `locale` (`de_DE`, `de-DE` or `de`), else English. */
export function templateListing(entry: TemplateEntry, locale: string): TemplateListing {
  return {
    key: entry.key,
    version: entry.version,
    name: pickLocalized(entry.name, locale) ?? entry.key,
    author: entry.author.name,
    line: pickLocalized(entry.tagline, locale) ?? '',
  };
}

/** How long a list that did not answer is left alone before it is asked again. */
export const LISTING_RETRY_MS = 5 * 60 * 1000;
/** How long a listing waits on the live list. */
export const LISTING_TIMEOUT_MS = 10_000;

export interface TemplateListingDeps {
  catalog: Pick<TemplateCatalog, 'isEnabled' | 'cachedTemplates' | 'fetchTemplates'>;
  /** The server's language (`locale.default`); English when it says none. */
  locale: () => Promise<string | null>;
  /** Tests only. */
  serverVersion?: string | undefined;
  now?: (() => number) | undefined;
}

/**
 * The templates this server could start a site from now, in its own language: nothing while the list is off or out of
 * reach, and none withdrawn or that needs a newer Adminium than this one.
 */
export function createTemplateListing(deps: TemplateListingDeps): () => Promise<TemplateListing[]> {
  const now = deps.now ?? Date.now;
  const serverVersion = deps.serverVersion ?? APP_VERSION;
  let failedAt: number | null = null;
  let inFlight: Promise<TemplatesCatalog | null> | null = null;

  /** The kept list while young, else the live one: asked once at a time, and not again soon after it failed. */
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
      .catch(() => {
        failedAt = now();
        return null;
      })
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  }

  return async () => {
    if (!(await deps.catalog.isEnabled().catch(() => false))) return [];
    const list = await read();
    if (list === null) return [];
    const locale = (await deps.locale().catch(() => null)) ?? 'en';
    const withdrawn = new Set(list.withdrawn.map((one) => one.key));
    return list.templates.filter((entry) => !withdrawn.has(entry.key) && meetsMinimum(entry.minAdminiumVersion, serverVersion)).map((entry) => templateListing(entry, locale));
  };
}

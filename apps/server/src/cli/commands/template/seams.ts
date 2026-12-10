// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What the template commands take from elsewhere in the server: the remix
 * (`template new --from`) and the templates catalog (`template list`). Each is
 * a function a test hands in through `CliDeps`; these are what the CLI uses
 * when none is handed in.
 *
 * `defaultCliDeps()` hands in the real ones (`cliTemplateSeams`): the
 * remix (`templates/remix.ts`) and the live templates list
 * (`templates/catalog.ts`), behind the sites switch and
 * `ADMINIUM_NETWORK_FEATURES` of the command's environment. Without them the
 * remix says plainly that it is not here and writes nothing, and the catalog
 * is listed as not open.
 *
 * Where the list can't be read (network features off, or adminium.dev out of
 * reach), the templates that came with this build (`ADMINIUM_BUNDLED_TEMPLATES`,
 * `templates/bundled.ts`) are listed and remixed in its place, as the server
 * does.
 */

import { envSchema, templatesAddressProblems } from '../../../config/env.js';
import { bundledTemplatesDir, createBundledTemplates, type BundledTemplates } from '../../../templates/bundled.js';
import { bundleStandsIn, createTemplateCatalog, type TemplateCatalog } from '../../../templates/catalog.js';
import { templateListing } from '../../../templates/listing.js';
import { readRemix, writeRemix, type RemixDeps, type ResolveCatalogTemplate } from '../../../templates/remix.js';
import { CliError } from '../../exit.js';
import { sitesOnIn } from '../new-from-template.js';

/** What a remix is made from: a template the catalog lists, or a file a person has. */
export type TemplateSource = { kind: 'catalog'; key: string; version: string } | { kind: 'file'; bytes: Uint8Array; label: string };

/** A table as the Remix card names it: by its name in the app, and its columns. */
export interface RemixCardTable {
  table: string;
  columns: string[];
}

/** What a person is shown before a remix writes anything, in the server's words. */
export interface RemixCard {
  template: { key: string; version: string; name: string; author: string; reviewed: boolean; file?: string | undefined };
  /** The remix's suggested name and key. */
  name: string;
  appKey: string;
  /** What anyone may see. */
  shows: RemixCardTable[];
  /** What anyone may send in. */
  takes: RemixCardTable[];
  /** Mail its rules send, always to staff. */
  sends: { rule: string; table: string | null }[];
  /** Add-ons it needs. */
  addOns: { key: string; name: string; publisher: string | null }[];
  /** How many made-up sample rows it brings. */
  sampleRows: number;
}

/** A template read and reviewed, not yet written: its card, and the write the person's yes runs. */
export interface PreparedTemplateRemix {
  card: RemixCard;
  /** Write the remix as `apps/<appKey>/` of the project; the paths written under it. */
  write: (input: { appKey: string; name: string; addOns: readonly string[] }) => Promise<string[]>;
}

/** Read, review and card a template for the project at `root`. Throws an error whose message says why it can't be remixed. */
export type RemixTemplate = (source: TemplateSource, root: string) => Promise<PreparedTemplateRemix>;

/** The remix, until it is on this server: refused plainly, nothing written. */
export const remixNotHere: RemixTemplate = () => Promise.reject(new CliError('Starting from a template needs the remix, which is not on this server yet. Nothing was written.'));

/** A template the catalog lists. */
export interface CatalogTemplateListing {
  key: string;
  version: string;
  /** Its name and its author, the catalog's words. */
  name: string;
  author: string;
  /** It came with this build: the catalog could not be read. */
  bundled?: true;
}

/**
 * The catalog's templates now; `open: false` where this server reads no templates catalog, or it is off. `unread`:
 * why the catalog could not be read, when the templates that came with this build are listed in its place.
 */
export type FetchTemplates = () => Promise<{ open: boolean; templates: readonly CatalogTemplateListing[]; unread?: string }>;

/** The templates catalog, until its client is on this server: not open. */
export const catalogNotHere: FetchTemplates = () => Promise.resolve({ open: false, templates: [] });

/**
 * The remix, over `templates/remix.ts`: read and reviewed now, written on the yes. A catalog template is read from
 * `resolveCatalogTemplate` (the live list); without one, only a file is remixed.
 */
export function remixWith(resolveCatalogTemplate: ResolveCatalogTemplate | undefined): RemixTemplate {
  return async (source, root) => {
    // The command reads no app list: a template's key starts `template-` and is refused anyway, and the project's own
    // folders are checked by the remix itself.
    const deps: RemixDeps = { root, listedKeys: async () => Promise.resolve([]), ...(resolveCatalogTemplate === undefined ? {} : { resolveCatalogTemplate }) };
    const prepared = await readRemix(source, deps);
    return { card: prepared.card, write: (input) => writeRemix(prepared, input, deps) };
  };
}

/**
 * The templates list's listing, over its client, in English: not open while the list is off; while it can't be read,
 * the templates that came with this build when there are any.
 */
export function fetchTemplatesFrom(catalog: Pick<TemplateCatalog, 'isEnabled' | 'fetchTemplates' | 'withBundled'>): FetchTemplates {
  const lines = (entries: Awaited<ReturnType<TemplateCatalog['withBundled']>>): CatalogTemplateListing[] =>
    entries.map((entry) => {
      const { key, version, name, author, bundled } = templateListing(entry, 'en');
      return { key, version, name, author, ...(bundled === true ? { bundled } : {}) };
    });
  return async () => {
    if (!(await catalog.isEnabled())) {
      const bundled = lines(await catalog.withBundled(null));
      return bundled.length === 0 ? { open: false, templates: [] } : { open: true, templates: bundled, unread: 'this server makes no calls to the internet' };
    }
    let list: Awaited<ReturnType<TemplateCatalog['fetchTemplates']>>;
    try {
      list = await catalog.fetchTemplates();
    } catch (error) {
      if (error instanceof CliError) throw error;
      const why = `adminium.dev did not answer: ${error instanceof Error ? error.message : String(error)}`;
      const bundled = bundleStandsIn(error) ? lines(await catalog.withBundled(null)) : [];
      if (bundled.length === 0) throw new CliError(why);
      return { open: true, templates: bundled, unread: why };
    }
    return { open: true, templates: lines(await catalog.withBundled(list)) };
  };
}

/**
 * The templates list as a command reads it: no meta store and no kept copy, so it is on wherever the environment has
 * sites (`ADMINIUM_EXPERIMENTAL_SITES`) and network features (`ADMINIUM_NETWORK_FEATURES`), both on unless said off.
 */
export function cliTemplateCatalog(env: Record<string, string | undefined>, over: { fetchImpl?: typeof globalThis.fetch; bundled?: BundledTemplates } = {}): TemplateCatalog {
  const network = envSchema.shape.ADMINIUM_NETWORK_FEATURES.safeParse(env['ADMINIUM_NETWORK_FEATURES']);
  // A list moved elsewhere (a staging or a local catalog), as the server reads it. One that doesn't hold is said when
  // the list is asked for, never at the CLI's start: a command that reads no templates runs as ever.
  let problem: string | null = null;
  const address = (name: 'ADMINIUM_TEMPLATES_CATALOG_URL' | 'ADMINIUM_TEMPLATES_DOWNLOAD_URL'): string | undefined => {
    const parsed = envSchema.shape[name].safeParse(env[name]);
    if (parsed.success) return parsed.data;
    problem ??= `${name} ${parsed.error.issues[0]?.message ?? 'is not an address'}.`;
    return undefined;
  };
  const endpoint = address('ADMINIUM_TEMPLATES_CATALOG_URL');
  const downloads = address('ADMINIUM_TEMPLATES_DOWNLOAD_URL');
  const moved = templatesAddressProblems(env)[0];
  if (moved !== undefined) problem ??= `${moved.variable} ${moved.problem}`;
  const catalog = createTemplateCatalog({
    endpoint,
    downloadBase: downloads?.replace(/\/$/, ''),
    reviewedList: (env['ADMINIUM_TEMPLATES_CATALOG_URL'] ?? '').trim() === '',
    networkFeatures: network.success && network.data,
    sitesOn: () => sitesOnIn(env),
    catalogEnabled: async () => Promise.resolve(true),
    // The templates that came with this build (`ADMINIUM_BUNDLED_TEMPLATES`), held to the compiled pins; a test's own.
    bundled: over.bundled ?? createBundledTemplates({ dir: bundledTemplatesDir(env) }),
    ...(over.fetchImpl === undefined ? {} : { fetchImpl: over.fetchImpl }),
  });
  if (problem === null) return catalog;
  const refuse = (): Promise<never> => Promise.reject(new CliError(problem!));
  return { ...catalog, fetchTemplates: refuse, lookupCatalogTemplate: refuse, resolveCatalogTemplate: refuse };
}

/** The three template seams of `CliDeps`, real, over one templates list. */
export function cliTemplateSeams(catalog: TemplateCatalog): { remixTemplate: RemixTemplate; fetchTemplates: FetchTemplates; resolveCatalogTemplate: ResolveCatalogTemplate } {
  return { remixTemplate: remixWith(catalog.resolveCatalogTemplate), fetchTemplates: fetchTemplatesFrom(catalog), resolveCatalogTemplate: catalog.resolveCatalogTemplate };
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What the Visitors tab calls the things it lists: a landing page by its
 * title, a form by the name staff gave it, a site's page by its title in the
 * site's own language, a counted row by what the row is called, an app's
 * screen by its name; and each install by its app's or add-on's name, with
 * the name its counted rows are shown under (`publicAccess.counted`).
 *
 * Each name is looked up once per answer, and a lookup that fails names
 * nothing: the tab then shows the counted key itself, never an error. A row
 * is named only for a reader the count was shown to (the answer already left
 * out a table they may not read whole), through the columns they read: a
 * column hidden from them never names a row.
 */
import { manifestsRepo, type MetaDb } from '@adminium/meta';
import { pageHead, wordText, type SiteDocument } from '@adminium/site';
import { dirname } from 'node:path';

import type { FastifyRequest } from 'fastify';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import { labelColumnFor } from '../crud/labels.js';
import { readViewFor } from '../crud/read-view.js';
import { fetchByPk } from '../crud/records.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { factsOf, type ServedLanding } from '../landing/format.js';
import { publishedSite } from '../sites/document.js';
import type { ViewKind } from './counter.js';

/** A thing as the analytics read lists it. */
export interface ThingRef {
  kind: ViewKind;
  installId: string;
  thing: string;
  place: string;
}

/** The longest name given back; a longer one is cut. */
export const THING_NAME_MAX = 120;

export interface NamedInstall {
  installId: string;
  /** The app's or add-on's own name, as its manifest gives it. */
  name: string | null;
  /** An app's site's name, while it has a published site. */
  site: string | null;
  /** The name each table of its counted rows is shown under, by the table's id (the count's place). */
  counted: { place: string; label: string }[];
}

/** How each kind of thing is found; an absent one names nothing. */
export interface ThingNameDeps {
  meta: MetaDb;
  /** A live landing page's title, by its install and row key. */
  pageTitle?: ((installId: string, key: string) => Promise<string | null>) | undefined;
  /** Every live form, with the name staff gave it. */
  forms?: (() => Promise<readonly { installId: string; id: string; name: string }[]>) | undefined;
  /** An app's published site, by its key. */
  siteOf?: ((appKey: string) => Promise<SiteDocument | null>) | undefined;
  /** A connection's data handle, for a counted row's own name. */
  data?: ((connectionId: string) => Promise<{ db: Kysely<SourceDatabase> }>) | undefined;
}

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('naming counted things never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('naming counted things never reads a credential');
  },
};

function cut(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : [...trimmed].slice(0, THING_NAME_MAX).join('');
}

/** A manifest's `name`, and its counted entries' labels by table ref. */
function manifestFacts(document: unknown): { name: string | null; counted: { table: string; label: string }[] } {
  const doc = document as { name?: unknown; publicAccess?: unknown } | null;
  const name = typeof doc?.name === 'string' ? cut(doc.name) : null;
  const counted: { table: string; label: string }[] = [];
  if (Array.isArray(doc?.publicAccess)) {
    for (const entry of doc.publicAccess as unknown[]) {
      const one = entry as { table?: unknown; counted?: unknown } | null;
      if (typeof one?.table === 'string' && typeof one.counted === 'string' && one.counted.trim() !== '') counted.push({ table: one.table, label: one.counted.trim() });
    }
  }
  return { name, counted };
}

/** Whether a table id is the table a manifest names by `ref` (as installed: the ref itself, or under a schema). */
function sameTable(place: string, ref: string): boolean {
  return place === ref || place.endsWith(`.${ref}`);
}

/**
 * Names for the things an answer lists and for their installs. Each lookup
 * runs once; a failed one names nothing.
 */
export async function nameThings(deps: ThingNameDeps, request: FastifyRequest, things: readonly ThingRef[]): Promise<{ things: (ThingRef & { name: string | null })[]; installs: NamedInstall[] }> {
  const manifests = manifestsRepo(deps.meta, NO_SECRETS);
  const installIds = [...new Set(things.map((one) => one.installId))];
  const found = new Map<string, { key: string | null; connectionId: string | null; name: string | null; counted: { table: string; label: string }[] }>();
  for (const installId of installIds) {
    const row = await manifests.findById(installId).catch(() => null);
    const facts = manifestFacts(row?.document);
    found.set(installId, { key: row?.row.manifestKey ?? null, connectionId: row?.row.connectionId ?? null, ...facts });
  }

  // Sites by app key, read once.
  const sites = new Map<string, Promise<SiteDocument | null>>();
  const siteOf = (appKey: string): Promise<SiteDocument | null> => {
    if (deps.siteOf === undefined) return Promise.resolve(null);
    let held = sites.get(appKey);
    if (held === undefined) {
      held = deps.siteOf(appKey).catch(() => null);
      sites.set(appKey, held);
    }
    return held;
  };
  let formsHeld: Promise<readonly { installId: string; id: string; name: string }[]> | null = null;
  const formsList = (): Promise<readonly { installId: string; id: string; name: string }[]> => {
    formsHeld ??= deps.forms === undefined ? Promise.resolve([]) : deps.forms().catch(() => []);
    return formsHeld;
  };

  const rowName = rowNamer(deps, request);
  const out: (ThingRef & { name: string | null })[] = [];
  for (const one of things) {
    const install = found.get(one.installId);
    let name: string | null = null;
    try {
      switch (one.kind) {
        case 'page':
          name = deps.pageTitle === undefined ? null : cut(await deps.pageTitle(one.installId, one.thing));
          break;
        case 'form-page':
        case 'form-opened':
        case 'form-sent':
          name = cut((await formsList()).find((form) => form.installId === one.installId && form.id === one.thing)?.name);
          break;
        case 'site-page': {
          const document = install?.key === null || install?.key === undefined ? null : await siteOf(install.key);
          const page = document?.pages.find((candidate) => candidate.id === one.thing);
          name = document === null || document === undefined || page === undefined ? null : cut(pageHead(document, page, document.defaultLanguage).title);
          break;
        }
        case 'row-view':
          name = install?.connectionId === null || install?.connectionId === undefined ? null : await rowName(install.connectionId, one.place, one.thing);
          break;
        case 'app-screen':
          name = cut(one.thing);
          break;
      }
    } catch {
      name = null;
    }
    out.push({ kind: one.kind, installId: one.installId, thing: one.thing, place: one.place, name });
  }

  const installs: NamedInstall[] = [];
  for (const installId of installIds) {
    const install = found.get(installId)!;
    const document = install.key === null ? null : await siteOf(install.key);
    const places = [...new Set(things.filter((one) => one.installId === installId && one.kind === 'row-view').map((one) => one.place))];
    const counted: { place: string; label: string }[] = [];
    for (const place of places) {
      const exact = install.counted.find((entry) => sameTable(place, entry.table));
      // An install that names one label for every counted entry shows it whichever table was counted.
      const labels = [...new Set(install.counted.map((entry) => entry.label))];
      const label = exact?.label ?? (labels.length === 1 ? labels[0]! : null);
      if (label !== null) counted.push({ place, label: cut(label)! });
    }
    installs.push({ installId, name: install.name, site: document === null ? null : cut(wordText(document, document.name, document.defaultLanguage)), counted });
  }
  return { things: out, installs };
}

/** A counted row's name as the reader reads its table: its label column, else nothing. */
function rowNamer(deps: ThingNameDeps, request: FastifyRequest): (connectionId: string, place: string, key: string) => Promise<string | null> {
  const views = new Map<string, Promise<{ table: ResolvedTable; column: string } | null>>();
  return async (connectionId, place, key) => {
    if (deps.data === undefined) return null;
    const id = JSON.stringify([connectionId, place]);
    let held = views.get(id);
    if (held === undefined) {
      held = (async () => {
        const whole = await loadSnapshotView(deps.meta, connectionId, { forOthers: true });
        const view = await readViewFor(request, whole);
        const table = view.table(place);
        if (table.primaryKey.length !== 1) return null;
        const column = labelColumnFor(view, table);
        return column === null ? null : { table, column };
      })().catch(() => null);
      views.set(id, held);
    }
    const found = await held;
    if (found === null) return null;
    const { db } = await deps.data(connectionId);
    const row = await fetchByPk(db, found.table, { [found.table.primaryKey[0]!]: key });
    const value = row?.[found.column];
    return typeof value === 'string' || typeof value === 'number' ? cut(String(value)) : null;
  };
}

/**
 * The server's own ways of naming, from what it already serves strangers:
 * the pages door's live pages, the forms door's live forms, each app's
 * published site, and the source's rows.
 */
export function thingNameSources(sources: {
  landing: { liveByKey: (key: string) => Promise<readonly { installId: string; language: string; page: ServedLanding }[]> };
  forms: { liveForms: () => Promise<readonly { installId: string; id: string; name: string }[]> };
  surfaces: () => readonly { appKey: string; side: string; site?: boolean | undefined; root: string }[];
  data: (connectionId: string) => Promise<{ db: Kysely<SourceDatabase> }>;
}): Omit<ThingNameDeps, 'meta'> {
  return {
    pageTitle: async (installId, key) => {
      const live = (await sources.landing.liveByKey(key)).find((one) => one.installId === installId);
      return live === undefined ? null : factsOf(live.page, live.language).title;
    },
    forms: () => sources.forms.liveForms(),
    siteOf: async (appKey) => {
      const surface = sources.surfaces().find((one) => one.site === true && one.side === 'customer' && one.appKey === appKey);
      return surface === undefined ? null : publishedSite(dirname(surface.root));
    },
    data: sources.data,
  };
}

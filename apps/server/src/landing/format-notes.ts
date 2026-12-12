// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT STILL READS OR WRITES LANDING PAGES IN VERSION 1, on a server with
 * sites: what Studio and the canvas's landing mode name, so a person knows
 * what to update.
 *
 *  - **Landing pages add-ons** whose installed version writes version 1
 *    (`landing.format` is not 2): their pages are served in the site format
 *    all the same, but their editor and Milo stay on version 1 until the
 *    add-on is updated.
 *  - **Apps whose customer side shows pages the old way**: its skin contract
 *    names `pages` without `format: 2`, or it asked `_pages/` without `?v=2`
 *    since this server started (`createOldPageReaders`). Such a side shows no
 *    Landing pages until it is updated. An app of this server's own (a copy
 *    made with "Make it yours", or one installed from a project folder,
 *    publisher `local`) never updates: it is rebuilt with the new page
 *    format instead, so it is named as a copy.
 */
import { landingOf, LOCAL_PUBLISHER_ID, type AddOnManifest } from '@adminium/manifest';
import { manifestsRepo, SERVER_SCOPE, type MetaDb } from '@adminium/meta';

/** An app install's customer side that read `_pages/` without asking for the site format. */
export interface OldPageReaders {
  saw(install: { appKey: string; installId: string }): void;
  /** Install ids, each with the last time it read the old way. */
  seen(): ReadonlyMap<string, number>;
}

/** Remembered in memory, at most `cap` installs (the oldest let go first): a restart forgets, the next read tells again. */
export function createOldPageReaders(now: () => number = Date.now, cap = 500): OldPageReaders {
  const seen = new Map<string, number>();
  return {
    saw({ installId }) {
      seen.delete(installId);
      seen.set(installId, now());
      if (seen.size > cap) seen.delete(seen.keys().next().value as string);
    },
    seen: () => seen,
  };
}

/** Reading what is installed never touches a credential. */
const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('reading what is installed never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('reading what is installed never reads a credential');
  },
};

export interface PageFormatNotes {
  addOns: { key: string; name: string; installId: string; version: string; connectionId: string | null }[];
  apps: {
    key: string;
    name: string;
    installId: string;
    /** `<key>` or `<key>~<slug>`. */
    address: string;
    /** An app of this server's own: rebuilt with the new page format, never updated. */
    copy: boolean;
    /** Why it is named: its skin contract, or a read in the old way. */
    why: 'contract' | 'asked';
  }[];
}

function nameOf(document: unknown, fallback: string): string {
  const name = (document as { name?: unknown } | null)?.name;
  return typeof name === 'string' && name !== '' ? name : fallback;
}

export async function pageFormatNotes(deps: {
  meta: MetaDb;
  /** The `pages` of an app's customer skin contract, as the server serves it; null when it has none. */
  pagesOf: (appKey: string) => Promise<{ format?: number | undefined } | null>;
  readers: OldPageReaders;
}): Promise<PageFormatNotes> {
  const repo = manifestsRepo(deps.meta, NO_SECRETS);
  const addOns: PageFormatNotes['addOns'] = [];
  for (const one of await repo.list('add-on')) {
    const manifest = one.document as AddOnManifest;
    if (landingOf(manifest) === null) continue;
    if (manifest.addOn.landing?.format === 2) continue;
    addOns.push({ key: one.row.manifestKey, name: nameOf(one.document, one.row.manifestKey), installId: one.row.id, version: one.row.version, connectionId: one.row.scopeKey === SERVER_SCOPE ? null : one.row.scopeKey });
  }
  const seen = deps.readers.seen();
  const apps: PageFormatNotes['apps'] = [];
  const contracts = new Map<string, Promise<{ format?: number | undefined } | null>>();
  for (const one of await repo.list('app')) {
    const key = one.row.manifestKey;
    if (!contracts.has(key)) contracts.set(key, deps.pagesOf(key).catch(() => null));
    const pages = await contracts.get(key)!;
    const why = pages !== null && pages.format !== 2 ? 'contract' : seen.has(one.row.id) ? 'asked' : null;
    if (why === null) continue;
    const publisher = (one.document as { publisher?: { id?: unknown } } | null)?.publisher?.id;
    const slug = one.row.instanceSlug ?? '';
    apps.push({ key, name: nameOf(one.document, key), installId: one.row.id, address: slug === '' ? key : `${key}~${slug}`, copy: publisher === LOCAL_PUBLISHER_ID, why });
  }
  const byName = <T extends { name: string; installId: string }>(a: T, b: T) => a.name.localeCompare(b.name) || a.installId.localeCompare(b.installId);
  return { addOns: addOns.sort(byName), apps: apps.sort(byName) };
}

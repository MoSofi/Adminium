// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHERE A SITE LIVES, AND ITS PUBLISHED COPY.
 *
 * A site app is an app whose folder holds `site/`: the working copy
 * (`site/site.json`, which the canvas and the Designer write) and the
 * published copy (`site/.published/site.json`, written only by Publish).
 * Visitors, the site door and the site's pictures read the published copy
 * alone; a site no one has published is not on line.
 *
 * No manifest field says an app is a site: older engines refuse a frontend
 * kind they don't know, so the folder is the mark.
 *
 * Sites exist unless the host turned them off (`ADMINIUM_EXPERIMENTAL_SITES`,
 * on by default): `useSites` is called once at boot with that switch; until
 * then, and while it is off, no folder makes a site.
 */
import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

import { parseSite, type SiteDocument } from '@adminium/site';

/** The folder of an app that holds its site. */
export const SITE_FOLDER = 'site';
/** The published copy, under the site folder. */
export const PUBLISHED_FOLDER = '.published';
/** The document's file name, in both copies. */
export const SITE_FILE = 'site.json';

let sitesOn = false;

/** Whether this server has sites at all: the host's switch, set once at boot. */
export function useSites(on: boolean): void {
  sitesOn = on;
}

export function sitesEnabled(): boolean {
  return sitesOn;
}

/** Whether an app folder is a site's, on a server that has sites. */
export function isSiteApp(appDir: string): boolean {
  return sitesOn && (existsSync(join(appDir, SITE_FOLDER, SITE_FILE)) || existsSync(join(appDir, SITE_FOLDER, PUBLISHED_FOLDER, SITE_FILE)));
}

/** The published copy's file. */
export function publishedFile(appDir: string): string {
  return join(appDir, SITE_FOLDER, PUBLISHED_FOLDER, SITE_FILE);
}

/** The working copy's file: what the canvas and the Designer write. */
export function workingFile(appDir: string): string {
  return join(appDir, SITE_FOLDER, SITE_FILE);
}

const cache = new Map<string, { stamp: string; document: SiteDocument | null }>();

/**
 * The published document, read leniently (what a newer engine wrote is kept,
 * and the renderer skips what it doesn't know), or null: no site, not
 * published, or a file that doesn't read. Cached by the file's size and time.
 */
export async function publishedSite(appDir: string): Promise<SiteDocument | null> {
  return siteAt(publishedFile(appDir));
}

/**
 * The working document, read as the published one is: only ever for a
 * preview by someone who may edit the site, never for a visitor.
 */
export async function workingSite(appDir: string): Promise<SiteDocument | null> {
  return siteAt(workingFile(appDir));
}

async function siteAt(file: string): Promise<SiteDocument | null> {
  if (!sitesOn) return null;
  let stamp: string;
  try {
    const info = await stat(file);
    if (!info.isFile()) return null;
    stamp = `${String(info.size)}:${String(info.mtimeMs)}`;
  } catch {
    return null;
  }
  const held = cache.get(file);
  if (held?.stamp === stamp) return held.document;
  let document: SiteDocument | null = null;
  try {
    const read = parseSite(await readFile(file, 'utf8'), { profile: 'site', mode: 'read' });
    document = read.ok ? read.document : null;
  } catch {
    document = null;
  }
  cache.set(file, { stamp, document });
  return document;
}

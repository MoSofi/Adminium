// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The files of an app's site that go where the app is served from
 * (`build-apps.ts`, into `.adminium/build/apps/<key>/`) and into its package
 * (`pack-app.ts`), beside its built sides:
 *
 *   site/.published/site.json   the published copy: what visitors get
 *   site/site.json              the working copy: a build only, for a preview
 *                               by who may edit it; a package never carries it
 *   site/fonts/                 the faces its theme lists, with their licences
 *   assets/pictures/            its picture spots, their credits and files
 *
 * Plain files only, read by their own name: a link, a hidden file (but the
 * published copy's own folder) or anything else is left out, never followed.
 * An app with no site has none of these.
 */
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { PICTURES_DIR } from '../../designer/spots.js';
import { PUBLISHED_FOLDER, SITE_FILE, SITE_FOLDER } from '../../sites/document.js';
import { SITE_FONTS_FOLDER } from '../../sites/pictures.js';

/** Every plain file under `dir`, by its path under it; links and hidden files left out. */
function plainFiles(dir: string, under = ''): string[] {
  if (!existsSync(dir) || !lstatSync(dir).isDirectory()) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const path = under === '' ? entry.name : `${under}/${entry.name}`;
    const stat = lstatSync(join(dir, entry.name));
    if (stat.isSymbolicLink()) continue;
    if (stat.isDirectory()) out.push(...plainFiles(join(dir, entry.name), path));
    else if (stat.isFile()) out.push(path);
  }
  return out.sort();
}

const isPlainFile = (path: string): boolean => existsSync(path) && lstatSync(path).isFile();

/** The site files of the app folder `appFolder`, by their path in it; the working copy only when `working`. */
export function siteFilesOf(appFolder: string, opts: { working: boolean }): string[] {
  const site = join(appFolder, SITE_FOLDER);
  if (!existsSync(site) || !lstatSync(site).isDirectory()) return [];
  const out: string[] = [];
  const published = `${SITE_FOLDER}/${PUBLISHED_FOLDER}/${SITE_FILE}`;
  if (isPlainFile(join(appFolder, ...published.split('/')))) out.push(published);
  if (opts.working && isPlainFile(join(site, SITE_FILE))) out.push(`${SITE_FOLDER}/${SITE_FILE}`);
  for (const file of plainFiles(join(site, SITE_FONTS_FOLDER))) out.push(`${SITE_FOLDER}/${SITE_FONTS_FOLDER}/${file}`);
  for (const file of plainFiles(join(appFolder, ...PICTURES_DIR.split('/')))) out.push(`${PICTURES_DIR}/${file}`);
  return out;
}

/**
 * Make `target`'s site files those of `appFolder`: what was there is removed
 * first, so a picture taken out or a site unpublished is gone from it too.
 */
export function copySiteFiles(appFolder: string, target: string, opts: { working: boolean }): string[] {
  rmSync(join(target, SITE_FOLDER), { recursive: true, force: true });
  rmSync(join(target, ...PICTURES_DIR.split('/')), { recursive: true, force: true });
  const files = siteFilesOf(appFolder, opts);
  for (const path of files) {
    const to = join(target, ...path.split('/'));
    mkdirSync(dirname(to), { recursive: true });
    cpSync(join(appFolder, ...path.split('/')), to);
  }
  return files;
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What this instance serves to anybody: the files of every app's customer
 * side, the fields of every live form, every live landing page (its
 * published words, the pictures it shows and the links it carries), and
 * every published site (its words in each language, its links, pictures and
 * forms, where it is served), read from the source rather than from a crawl
 * a page could cloak. A site's working copy is never read: strangers are
 * served its published copy alone.
 *
 * The operator endpoint answers it (`GET /api/v1/operator/public-content`);
 * an event that says a public page changed carries the same document, so it
 * is built here, by one function. Whoever reads it treats its text as data:
 * it is the instance owner's words, never instructions.
 */
import { createHash } from 'node:crypto';
import { lstat, readdir, readFile } from 'node:fs/promises';
import { dirname, extname, join, relative, sep } from 'node:path';

import { pageLinks, pagePictures, type LandingPage } from '@adminium/add-on-contracts/landing';
import { linksOf, nodesOf, picturesOf, type SiteLink } from '@adminium/site';

import type { HostedSurface } from '../cli/surfaces-root.js';
import { publishedSite } from '../sites/document.js';
import { sitePictureHashes } from '../sites/pictures.js';

/** File types whose text is sent along; every other file is listed with its size and hash. */
const TEXT_EXTENSIONS: ReadonlySet<string> = new Set(['.html', '.htm', '.js', '.mjs', '.cjs', '.css', '.json', '.txt', '.svg', '.md', '.xml', '.webmanifest', '.map']);

/** The text of one file sent along, at most. */
export const PUBLIC_CONTENT_FILE_TEXT_MAX = 512 * 1024;
/** The text of every file together, at most. */
export const PUBLIC_CONTENT_TEXT_MAX = 16 * 1024 * 1024;
/** Files listed per side, at most. */
export const PUBLIC_CONTENT_FILES_MAX = 5_000;

export interface PublicFile {
  /** Relative to the side's root, with `/`. */
  path: string;
  bytes: number;
  sha256: string;
  /** The file's text, for a text file within the limits. */
  text?: string;
  /** A text file whose text stops short of the file, or is left out because the budget was spent. */
  truncated?: boolean;
}

export interface PublicSide {
  appKey: string;
  /** Where it is served: `/apps/<key>/customer/`. */
  path: string;
  files: PublicFile[];
  /** True when the side holds more than is sent: more files than are listed, or a file's text cut short or left out. */
  truncated: boolean;
}

export interface PublicForm {
  slug: string;
  /** The add-on that holds the form. */
  addOn: string;
  /** Its published definition: the fields and words a stranger sees. */
  form: unknown;
}

/** A picture a landing page shows: its own copy's file id, hash, type and size. */
export interface PublicPagePicture {
  file: string;
  sha256: string;
  mime: string;
  bytes: number;
}

export interface PublicPage {
  /** The landing pages add-on that holds it, and its row's key. */
  addOn: string;
  key: string;
  /** Where it is served: `/x/pages/<slug>`. */
  slug: string;
  /** Its published document: every word a stranger reads. */
  page: unknown;
  /** The pictures it shows. A picture whose file is gone is left out. */
  pictures: PublicPagePicture[];
  /** Where its buttons lead: an `https:` address, `page:<key>` (another of its add-on's pages) or `form` (its own form block). */
  links: string[];
}

/**
 * A package a customer side draws: a shop's own skin, attached to an app's
 * customer side. Its files are what a stranger's browser is handed.
 */
export interface PublicPackage {
  kind: 'add-on' | 'app';
  key: string;
  version: string;
  /** `sha512-<base64>` of its tarball, as the store's pin records it; null when the pin cannot be read. */
  sha512: string | null;
  /** The apps whose customer side it is attached to. */
  attachedTo: string[];
  /** Whether it is held until the server's operator passes these bytes (`add-ons/package-review.ts`). */
  held: boolean;
  files: PublicFile[];
  truncated: boolean;
}

/** A form a site draws: the table it writes through, and its fields. */
export interface PublicSiteForm {
  element: string;
  /** The app's `forms` entry it writes through: its table's name. */
  entry: string;
  fields: { column: string; kind: string; required: boolean }[];
}

/** A published site, as strangers get it (a site app's customer side). */
export interface PublicSite {
  appKey: string;
  /** Where it is served on any host: `/apps/<key>/customer/`. */
  mount: string;
  /** The hosts mapped to its customer side. */
  hosts: string[];
  /** Its published copy's revision. */
  rev: number;
  /** Every word a stranger reads, by language. */
  words: Record<string, Record<string, unknown>>;
  /** Its pages' addresses. */
  pages: { id: string; address: string }[];
  /** Where its buttons and links lead: an address, `page:<id>`, `row:<page>`, `form[:<element>]`, `route:<name>`, `mail:<setting>`, `tel:<setting>`. */
  links: string[];
  /** The pictures it names; a hash only for a picture served from the site's own files (null while none is). */
  pictures: { src: string; sha256: string | null }[];
  forms: PublicSiteForm[];
}

/** A site link as the scan lists it. */
function linkWord(link: SiteLink): string {
  switch (link.kind) {
    case 'url':
      return link.href;
    case 'page':
      return `page:${link.page}`;
    case 'row':
      return `row:${link.page}`;
    case 'form':
      return link.form === undefined ? 'form' : `form:${link.form}`;
    case 'route':
      return `route:${link.route}`;
    case 'mail':
      return `mail:${link.setting}`;
    case 'tel':
      return `tel:${link.setting}`;
  }
}

/** A site app's published site as strangers get it now, or null while it has none. */
export async function publicSiteOf(surface: Pick<HostedSurface, 'appKey' | 'root' | 'prefix'>, hosts: readonly string[]): Promise<PublicSite | null> {
  const document = await publishedSite(dirname(surface.root));
  if (document === null) return null;
  // What each picture's file is, as visitors get it from this server (`sites/pictures.ts`); null for one it does not serve.
  const hashes = sitePictureHashes(dirname(surface.root), document);
  const forms: PublicSiteForm[] = [];
  for (const { node } of nodesOf(document)) {
    if (node.kind === 'form' && 'entry' in node) forms.push({ element: node.id, entry: node.entry, fields: node.fields.map((field) => ({ column: field.column, kind: field.kind, required: field.required === true })) });
  }
  return {
    appKey: surface.appKey,
    mount: `${surface.prefix}/`,
    hosts: [...hosts].sort(),
    rev: document.rev,
    words: document.words as Record<string, Record<string, unknown>>,
    pages: document.pages.map((page) => ({ id: page.id, address: page.address })),
    links: [...new Set(linksOf(document).map(({ link }) => linkWord(link)))],
    pictures: picturesOf(document).map((picture) => ({ src: picture.src, sha256: hashes.get(picture.src) ?? null })),
    forms,
  };
}

export interface PublicContent {
  at: number;
  sides: PublicSide[];
  /** The published sites; a site app's folder is never listed as a side. */
  sites: PublicSite[];
  forms: PublicForm[];
  pages: PublicPage[];
  /** The packages the customer sides draw; absent where nothing tells of them. */
  packages?: PublicPackage[];
}

/** The skin packages attached to customer sides, as the content reads them. */
export interface PublicPackagesSource {
  list(): Promise<Omit<PublicPackage, 'files' | 'truncated'>[]>;
  /** A package's file paths, from its store pin. */
  paths(kind: 'add-on' | 'app', key: string, version: string): Promise<string[]>;
  read(kind: 'add-on' | 'app', key: string, version: string, path: string): Promise<Buffer>;
}

/**
 * A package's files, each with its size and hash, and the text of text files
 * within `budget` (shared by the caller across everything it sends).
 */
export async function packageFiles(paths: readonly string[], read: (path: string) => Promise<Buffer>, budget: { left: number }): Promise<{ files: PublicFile[]; truncated: boolean }> {
  const files: PublicFile[] = [];
  let truncated = paths.length > PUBLIC_CONTENT_FILES_MAX;
  for (const path of [...paths].sort().slice(0, PUBLIC_CONTENT_FILES_MAX)) {
    let bytes: Buffer;
    try {
      bytes = await read(path);
    } catch {
      continue;
    }
    const file: PublicFile = { path, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
    if (TEXT_EXTENSIONS.has(extname(path).toLowerCase())) {
      const take = Math.min(bytes.length, PUBLIC_CONTENT_FILE_TEXT_MAX, budget.left);
      if (take > 0 || bytes.length === 0) file.text = bytes.subarray(0, take).toString('utf8');
      budget.left -= take;
      if (take < bytes.length) {
        file.truncated = true;
        truncated = true;
      }
    }
    files.push(file);
  }
  return { files, truncated };
}

/** The live landing pages, as the pages door serves them (`landing/catalog.ts`). */
export interface PublicPagesSource {
  liveSlugs(): Promise<{ addOn: string; slug: string; key: string }[]>;
  find(slug: string): Promise<{ state: string; live?: { addOn: string; key: string; slug: string; connectionId: string; pagesTable: string; page: LandingPage } }>;
  /** A picture's own copy, while the page owns it (`landing/pictures.ts` `pagePictureOf`). */
  picture(owner: { connectionId: string; pagesTable: string; page: string }, file: string): Promise<{ sha256: string; mime: string; sizeBytes: number } | null>;
  /** Drop what is kept of a page (all, without a slug), so it is read as it is now. */
  forget?(slug?: string): void;
}

export interface PublicContentDeps {
  /** Every app side this server serves now. */
  surfaces: () => readonly HostedSurface[];
  /** The forms strangers can open now. */
  forms: {
    liveSlugs(): Promise<{ addOn: string; slug: string }[]>;
    find(slug: string): Promise<{ state: string; live?: { addOn: string; form: unknown } }>;
  } | null;
  /** The landing pages strangers can open now; absent or null, none. */
  pages?: PublicPagesSource | null | undefined;
  /** The skin packages attached to customer sides; absent or null, none listed. */
  packages?: PublicPackagesSource | null | undefined;
  /** The hosts mapped to an app's customer side; absent, none. */
  siteHosts?: ((appKey: string) => Promise<readonly string[]>) | undefined;
  now?: () => number;
}

/** One live page as strangers get it now, or null when its slug serves no page. */
export async function publicPageOf(source: PublicPagesSource, slug: string): Promise<PublicPage | null> {
  const found = await source.find(slug);
  const live = found.state === 'live' ? found.live : undefined;
  if (live === undefined) return null;
  const pictures: PublicPagePicture[] = [];
  for (const file of pagePictures(live.page)) {
    const stored = await source.picture({ connectionId: live.connectionId, pagesTable: live.pagesTable, page: live.key }, file).catch(() => null);
    if (stored !== null) pictures.push({ file, sha256: stored.sha256, mime: stored.mime, bytes: stored.sizeBytes });
  }
  const links = [...new Set(pageLinks(live.page).map(({ link }) => (link.kind === 'url' ? link.href : link.kind === 'page' ? `page:${link.key}` : 'form')))];
  return { addOn: live.addOn, key: live.key, slug: live.slug, page: live.page, pictures, links };
}

/** An HTML page: its text is read before any other file's. */
function isPage(path: string): boolean {
  const ext = extname(path).toLowerCase();
  return ext === '.html' || ext === '.htm';
}

async function filesOf(root: string): Promise<{ paths: string[]; truncated: boolean }> {
  const paths: string[] = [];
  const pending = [root];
  while (pending.length > 0) {
    const dir = pending.pop()!;
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) pending.push(path);
      else if (entry.isFile()) {
        if (paths.length >= PUBLIC_CONTENT_FILES_MAX) return { paths, truncated: true };
        paths.push(path);
      }
    }
  }
  return { paths: paths.sort(), truncated: false };
}

/** What this instance serves to anybody, now. */
export async function buildPublicContent(deps: PublicContentDeps): Promise<PublicContent> {
  const at = (deps.now ?? Date.now)();
  let textLeft = PUBLIC_CONTENT_TEXT_MAX;
  const sides: PublicSide[] = [];
  const customer = deps.surfaces().filter((surface) => surface.side === 'customer');
  // A site app's side is its site: its published copy, never its folder (which holds the working copy too).
  const sites: PublicSite[] = [];
  for (const surface of customer.filter((one) => one.site === true).sort((a, b) => a.appKey.localeCompare(b.appKey))) {
    const site = await publicSiteOf(surface, (await deps.siteHosts?.(surface.appKey).catch(() => [])) ?? []);
    if (site !== null) sites.push(site);
  }
  for (const surface of customer.filter((one) => one.site !== true).sort((a, b) => a.appKey.localeCompare(b.appKey))) {
    const listed = await filesOf(surface.root);
    let truncated = listed.truncated;
    const files: PublicFile[] = [];
    // The pages first: the budget is spent on what a stranger is shown before the files it loads.
    for (const path of [...listed.paths].sort((a, b) => Number(!isPage(a)) - Number(!isPage(b)))) {
      let bytes: Buffer;
      try {
        if (!(await lstat(path)).isFile()) continue;
        bytes = await readFile(path);
      } catch {
        continue;
      }
      const file: PublicFile = { path: relative(surface.root, path).split(sep).join('/'), bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
      if (TEXT_EXTENSIONS.has(extname(path).toLowerCase())) {
        const take = Math.min(bytes.length, PUBLIC_CONTENT_FILE_TEXT_MAX, textLeft);
        if (take > 0 || bytes.length === 0) file.text = bytes.subarray(0, take).toString('utf8');
        textLeft -= take;
        // Cut short, or left out once the budget is spent: said, never silent.
        if (take < bytes.length) {
          file.truncated = true;
          truncated = true;
        }
      }
      files.push(file);
    }
    files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    sides.push({ appKey: surface.appKey, path: `${surface.prefix}/`, files, truncated });
  }
  const forms: PublicForm[] = [];
  for (const { slug } of deps.forms === null ? [] : await deps.forms.liveSlugs()) {
    const found = await deps.forms!.find(slug);
    if (found.state === 'live' && found.live !== undefined) forms.push({ slug, addOn: found.live.addOn, form: found.live.form });
  }
  // Each slug once: the page it serves (one slug always serves the same page).
  const pages: PublicPage[] = [];
  const slugs = deps.pages == null ? [] : [...new Set((await deps.pages.liveSlugs()).map((one) => one.slug))].sort();
  for (const slug of slugs) {
    const page = await publicPageOf(deps.pages!, slug);
    if (page !== null) pages.push(page);
  }
  if (deps.packages == null) return { at, sides, sites, forms, pages };
  const budget = { left: textLeft };
  const packages: PublicPackage[] = [];
  for (const pkg of await deps.packages.list()) {
    const source = deps.packages;
    const read = await packageFiles(await source.paths(pkg.kind, pkg.key, pkg.version).catch(() => []), (path) => source.read(pkg.kind, pkg.key, pkg.version, path), budget);
    packages.push({ ...pkg, ...read });
  }
  return { at, sides, sites, forms, pages, packages };
}

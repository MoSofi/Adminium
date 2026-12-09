// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A REMIX: A SITE TEMPLATE MADE A PERSON'S OWN APP.
 *
 * A remix is a copy. It is written once, as a new local app of the project
 * under a key of its own, and it never takes an update: the template's later
 * versions are other templates to remix. What it keeps of where it came from
 * is one credit, `remix.from` in its manifest (the template's MIT notice,
 * travelling with the copy).
 *
 * Every door (the Designer's start step and its offer card, Studio, the
 * desktop's link, `adminium new --from`) goes through the same two steps:
 *
 *   readRemix   the package, read only through the add-on archive reader, and
 *               the template review run on it here in the `private` profile,
 *               catalog packages too: a listing is never trusted for what the
 *               package holds. A catalog template is asked of the catalog at
 *               this moment (`resolveCatalogTemplate`): one hidden or
 *               withdrawn since is not there, and is refused. Then the Remix
 *               card: what the site will show to anyone, take in and send,
 *               and the add-ons it needs, in the server's words from the
 *               compiled entries and the catalogue, never the template's own.
 *   writeRemix  only after the person's yes to that card: the app under its
 *               new key, publisher `local`, no `updatesFrom`, `remix.from`;
 *               every node and word of the site marked as the template's
 *               (`origin: "template"`, `templateWords`), so the Designer reads
 *               them as a stranger's words until the person edits them; the
 *               author's own pictures credited to the author (`remixed`),
 *               never to the person; unpublished (no `site/.published/`).
 *
 * A key either catalog lists, or one starting `template-`, is never a
 * remix's: a catalog app or template published under it would otherwise be
 * offered as its update. Nothing here builds or runs code: a template is data,
 * so a remix works with own code off.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { LOCAL_PUBLISHER_ID, FORMS_KEY, SITE_KEY, WORD_FLOORS, compareSemver, plainCreditWords, splitManifest, type Remix } from '@adminium/manifest';
import { nodesOf, parseSite, type SiteDocument } from '@adminium/site';

import { AddOnArchiveError } from '../add-ons/archive.js';
import { AddOnCatalogError, pickLocalized } from '../add-ons/catalog.js';
import { AddOnStoreError, sha512Integrity } from '../add-ons/store.js';
import { creditsFromJson } from '../designer/spots.js';
import type { PictureCredit } from '../designer/pictures.js';
import { plainWords } from '../designer/untrusted.js';
import { renameManifest, sampleFileFor } from '../project/apps/copy-app.js';
import { appDir, APPS_DIR, MANIFEST_PARTS_DIR } from '../project/apps/read-app.js';
import { appKeyProblem } from '../project/apps/scaffold-app.js';
import { PUBLISHED_FOLDER, SITE_FILE, SITE_FOLDER } from '../sites/document.js';
import { readTemplateTarball } from './pack.js';
import { reviewTemplate, TEMPLATE_APP, TEMPLATE_PICTURES, TEMPLATE_SEEDS, TEMPLATE_SITE, type TemplateFiles, type TemplateFinding } from './review.js';

/**
 * A template the catalog lists, as the templates client gives it (its feed entry and the package): read from the live
 * feed, at remix time. Only what a remix reads is named here; the entry's other fields pass by.
 */
export interface CatalogTemplate {
  key: string;
  version: string;
  /** Its name, by language (`{en: …}`), and its author: the catalogue's words. A plain string is taken too. */
  name: string | Readonly<Record<string, string>>;
  author: string | { readonly name: string };
  /** The package, as downloaded. */
  tarball: Uint8Array;
  /** `sha512-<base64>`, as the catalogue lists it: the package must be this one. */
  integrity?: string | undefined;
  /** False when the list is not adminium.dev's (the operator moved it): the remix's credit then says not reviewed. */
  reviewed?: boolean | undefined;
}

/**
 * A catalog template by key and version, or null when the catalog does not list it now: never listed, hidden, or
 * withdrawn. It reads the live feed (a cached copy only while it is young), so a withdrawal stops new remixes at once.
 */
export type ResolveCatalogTemplate = (key: string, version: string, signal?: AbortSignal) => Promise<CatalogTemplate | null>;

/** What a remix is made from: a template the catalog lists, or a file a person has. */
export type RemixSource = { kind: 'catalog'; key: string; version: string } | { kind: 'file'; bytes: Uint8Array; label: string };

export interface RemixDeps {
  /** The project folder. */
  root: string;
  /** The catalog's templates; absent where this server reads no templates catalog. */
  resolveCatalogTemplate?: ResolveCatalogTemplate | undefined;
  /** Every key the app catalog or the templates catalog lists: none of them is a remix's. */
  listedKeys: () => Promise<Iterable<string>>;
  /** The keys of the apps installed on this server: a remix's key is free of them too. */
  installedKeys?: (() => Promise<Iterable<string>>) | undefined;
  /** An add-on of the catalogue by key: its name and publisher, or null for one it doesn't list. */
  addOnInfo?: ((key: string) => Promise<{ name: string; publisher: string } | null>) | undefined;
}

export type RemixRefusalReason =
  | 'NO_CATALOG'
  /** The templates list is off on this server (its switch, or network features). */
  | 'CATALOG_OFF'
  /** adminium.dev could not be reached, or answered with something that does not read: try again later. */
  | 'UNREACHABLE'
  /** The template needs a newer Adminium than this server. */
  | 'NEWER'
  | 'NOT_LISTED'
  | 'INTEGRITY'
  | 'NOT_A_TEMPLATE'
  | 'MISMATCH'
  | 'REVIEW'
  | 'KEY'
  | 'NAME'
  | 'WRITE';

/** Why a remix was not made. Nothing was written. */
export class RemixRefused extends Error {
  override readonly name = 'RemixRefused';
  constructor(
    readonly reason: RemixRefusalReason,
    message: string,
    /** For `REVIEW`: what must be fixed first. */
    readonly findings: readonly TemplateFinding[] = [],
  ) {
    super(message);
  }
}

/** A table as the card names it: by the names the app gives it and its columns, never a sentence of the template's. */
export interface CardTable {
  table: string;
  columns: string[];
}

/** What the person is shown before anything is written (the Remix card). */
export interface RemixCard {
  template: {
    key: string;
    version: string;
    name: string;
    author: string;
    /** Listed by the catalog: Adminium reviewed it. False for a file. */
    reviewed: boolean;
    /** A file's name, when the template came from one. */
    file?: string;
  };
  /** The remix's suggested name and key. */
  name: string;
  appKey: string;
  /** What anyone may see: each table the site shows, and the columns. */
  shows: CardTable[];
  /** What anyone may send in: each table a form writes, and the columns it takes. */
  takes: CardTable[];
  /** Mail its rules send, always to staff: each rule by its key, and the table it watches. */
  sends: { rule: string; table: string | null }[];
  /** Add-ons it needs: installed only on the person's yes. */
  addOns: { key: string; name: string; publisher: string | null }[];
  /** How many made-up sample rows it brings. */
  sampleRows: number;
}

/** A template read, reviewed and asked about: what `writeRemix` writes once the person says yes. */
export interface PreparedRemix {
  from: Remix['from'];
  /** The file's name, for a template from a file. */
  file?: string;
  pkg: TemplateFiles;
  /** The template's app, composed and reviewed. */
  app: Record<string, unknown>;
  site: SiteDocument;
  card: RemixCard;
}

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => value !== null && typeof value === 'object' && !Array.isArray(value);
const decode = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);
const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

/** The longest key a remix is given: room for a suffix under the app key's own cap. */
const KEY_MAX = 40;
/** The most a remix's name may be. */
export const REMIX_NAME_MAX = 80;

/** Plain words of the catalogue's or a file's, for the card and the credit: cut, and an empty or unreadable one said plainly. */
function creditWords(value: unknown, fallback: string): string {
  const plain = typeof value === 'string' ? plainWords(value, REMIX_NAME_MAX) : '';
  // A credit is plain words: an address or markup is left out, as the manifest's own rule leaves it out.
  return plain !== '' && plainCreditWords(plain) ? plain : fallback;
}

function integrityMatches(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Why `key` cannot be a remix's, in a sentence, or null when it can. */
export async function remixKeyProblem(key: string, deps: Pick<RemixDeps, 'root' | 'listedKeys' | 'installedKeys'>, taken: ReadonlySet<string> = new Set()): Promise<string | null> {
  const shape = appKeyProblem(key);
  if (shape !== null) return `A key is ${shape}.`;
  if (key.length > KEY_MAX) return `A key is at most ${String(KEY_MAX)} characters.`;
  if (key.startsWith('template-')) return 'A key that starts with "template-" is kept for templates: choose another.';
  if (existsSync(join(deps.root, APPS_DIR, key)) || taken.has(key)) return `There is already an app "${key}" in this project.`;
  if (new Set(await deps.listedKeys()).has(key)) return `"${key}" is the key of an app or a template adminium.dev lists: a remix under it would be offered that one's updates. Choose another.`;
  if (deps.installedKeys !== undefined && new Set(await deps.installedKeys()).has(key)) return `An app with the key "${key}" is installed here already.`;
  return null;
}

/** A remix's key made from its name: `Pepperwell Pizza` → `pepperwell-pizza`, then `-2`, `-3` while that is taken. */
export async function remixKey(name: string, deps: Pick<RemixDeps, 'root' | 'listedKeys' | 'installedKeys'>, taken: ReadonlySet<string> = new Set()): Promise<string> {
  const base =
    name
      .normalize('NFKD')
      // The marks NFKD takes off a letter (é → e and ´) go, not into the key.
      .replace(/\p{M}+/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .replace(/^[^a-z]+/, '')
      .replace(/^template-/, '')
      .slice(0, KEY_MAX - 4)
      .replace(/-+$/, '') || 'my-site';
  const first = appKeyProblem(base) === null ? base : `site-${base}`.slice(0, KEY_MAX - 4);
  if ((await remixKeyProblem(first, deps, taken)) === null) return first;
  for (let n = 2; n < 1000; n += 1) {
    const next = `${first}-${String(n)}`;
    if ((await remixKeyProblem(next, deps, taken)) === null) return next;
  }
  throw new RemixRefused('KEY', 'No free key could be made for that name: give the remix another.');
}

/** The package of a source, and who made it: the catalog's words for a listed template, the file's own (cleaned) for a file. */
async function readSource(source: RemixSource, deps: RemixDeps): Promise<{ from: Remix['from']; file?: string; pkg: TemplateFiles }> {
  if (source.kind === 'catalog') {
    if (deps.resolveCatalogTemplate === undefined) throw new RemixRefused('NO_CATALOG', 'This server reads no templates catalog, so a template can only be remixed from a file here.');
    const listed = await deps.resolveCatalogTemplate(source.key, source.version).catch((error: unknown) => {
      throw catalogRefusal(error, source);
    });
    if (listed === null) throw new RemixRefused('NOT_LISTED', `adminium.dev doesn't list the template "${source.key}" at version ${source.version} now: it may have been withdrawn. It can't be remixed. Remixes already made keep working.`);
    if (listed.key !== source.key || listed.version !== source.version) throw new RemixRefused('MISMATCH', `The catalog gave another template than "${source.key}" ${source.version}: nothing was remixed.`);
    if (listed.integrity !== undefined && !integrityMatches(sha512Integrity(listed.tarball), listed.integrity)) {
      throw new RemixRefused('INTEGRITY', 'The template that was downloaded is not the one the catalog lists: nothing was remixed. Try again later.');
    }
    const pkg = readPackage(listed.tarball);
    const manifest = isRecord(pkg.manifest) ? pkg.manifest : {};
    if (manifest['key'] !== source.key || manifest['version'] !== source.version) {
      throw new RemixRefused('MISMATCH', `The package says it is "${String(manifest['key'])}" ${String(manifest['version'])}, not "${source.key}" ${source.version}: nothing was remixed.`);
    }
    const name = typeof listed.name === 'string' ? listed.name : (pickLocalized({ ...listed.name }, 'en-US') ?? undefined);
    const author = typeof listed.author === 'string' ? listed.author : listed.author.name;
    return { from: { key: source.key, version: source.version, name: creditWords(name, source.key), author: creditWords(author, 'its author'), reviewed: listed.reviewed !== false }, pkg };
  }
  const pkg = readPackage(source.bytes);
  const manifest = isRecord(pkg.manifest) ? pkg.manifest : {};
  const key = typeof manifest['key'] === 'string' && /^[a-z][a-z0-9-]{1,79}$/.test(manifest['key']) ? manifest['key'] : null;
  const version = typeof manifest['version'] === 'string' && /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(manifest['version']) ? manifest['version'] : null;
  // Said by the review, which reads the manifest whole: here only what the credit needs.
  if (key === null || version === null) throw new RemixRefused('NOT_A_TEMPLATE', `${plainWords(source.label, 80) || 'The file'} is not a template package: its manifest names no key or version.`);
  const publisher = isRecord(manifest['publisher']) ? manifest['publisher']['name'] : undefined;
  return {
    from: { key, version, name: creditWords(manifest['name'], key), author: creditWords(publisher, 'its author'), reviewed: false },
    file: plainWords(source.label, 120) || 'template.tgz',
    pkg,
  };
}

/** What the templates list threw, in plain words: off, out of reach, too new, or gone. */
function catalogRefusal(error: unknown, source: { key: string; version: string }): unknown {
  const reason = error instanceof AddOnCatalogError || error instanceof AddOnStoreError ? error.reason : null;
  switch (reason) {
    case 'CATALOG_DISABLED':
    case 'NETWORK_FEATURES_OFF':
      return new RemixRefused('CATALOG_OFF', 'The templates list is off on this server, so a template from it can’t be remixed here.');
    case 'REQUIRES_NEWER_ADMINIUM':
      return new RemixRefused('NEWER', `"${source.key}" ${source.version} needs a newer Adminium than this server. Update Adminium to remix it.`);
    case 'TARBALL_NOT_FOUND':
    case 'UNKNOWN_ADD_ON':
    case 'NOT_RELEASED':
      return new RemixRefused('NOT_LISTED', `adminium.dev doesn't offer the template "${source.key}" at version ${source.version} now: it may have been withdrawn. It can't be remixed. Remixes already made keep working.`);
    case 'INTEGRITY_MISMATCH':
      return new RemixRefused('INTEGRITY', 'The template that was downloaded is not the one the catalog lists: nothing was remixed. Try again later.');
    case null:
      return error;
    default:
      return new RemixRefused('UNREACHABLE', 'adminium.dev could not be reached, or did not answer as it should: nothing was remixed. Try again in a moment.');
  }
}

function readPackage(tarball: Uint8Array): TemplateFiles {
  try {
    return readTemplateTarball(tarball);
  } catch (error) {
    if (error instanceof AddOnArchiveError) throw new RemixRefused('NOT_A_TEMPLATE', `The file is not a template package Adminium can read: ${error.message}`);
    throw error;
  }
}

/** Each string-valued list a table names, as plain names: a template's words never reach the card. */
const names = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && /^[a-z][a-z0-9_]{0,62}$/.test(item)) : []);

/** The card's tables and mail, from the compiled entries: the refs the app gives them, nothing the template wrote in words. */
export function remixCardParts(app: Json): Pick<RemixCard, 'shows' | 'takes' | 'sends'> {
  const entries = Array.isArray(app['publicAccess']) ? app['publicAccess'].filter(isRecord) : [];
  const tableOf = (ref: unknown): Json | undefined => {
    const tables = isRecord(app['requiredSchema']) && Array.isArray(app['requiredSchema']['tables']) ? app['requiredSchema']['tables'].filter(isRecord) : [];
    return tables.find((table) => table['ref'] === ref);
  };
  const columnsOf = (table: unknown): string[] => names((tableOf(table)?.['columns'] as unknown[] | undefined)?.map((column) => (isRecord(column) ? column['ref'] : undefined)));
  const shows = entries
    .filter((entry) => entry['key'] === SITE_KEY && typeof entry['table'] === 'string')
    .map((entry) => ({ table: String(entry['table']), columns: Array.isArray(entry['select']) ? names(entry['select']) : columnsOf(entry['table']) }));
  const takes = entries.filter((entry) => entry['key'] === FORMS_KEY && typeof entry['table'] === 'string').map((entry) => ({ table: String(entry['table']), columns: names(entry['writable']) }));
  const sends: RemixCard['sends'] = [];
  for (const rule of Array.isArray(app['automations']) ? app['automations'].filter(isRecord) : []) {
    const graph = isRecord(rule['graph']) ? rule['graph'] : {};
    const mails = (nodes: unknown): boolean =>
      Array.isArray(nodes) &&
      nodes.filter(isRecord).some((node) => (isRecord(node['action']) && node['action']['kind'] === 'email') || (Array.isArray(node['branches']) && node['branches'].filter(isRecord).some((branch) => mails(branch['nodes']))));
    if (!mails(graph['nodes'])) continue;
    const trigger = isRecord(rule['trigger']) ? rule['trigger'] : {};
    sends.push({ rule: typeof rule['key'] === 'string' ? rule['key'] : 'rule', table: typeof trigger['table'] === 'string' ? trigger['table'] : null });
  }
  return { shows, takes, sends };
}

/** How many sample rows the package's sample files bring. */
function sampleRowCount(pkg: TemplateFiles): number {
  let count = 0;
  for (const [path, bytes] of pkg.files) {
    if (!path.startsWith(`${TEMPLATE_SEEDS}/`) || !path.endsWith('.json')) continue;
    try {
      const parsed = JSON.parse(decode(bytes)) as unknown;
      for (const table of isRecord(parsed) && Array.isArray(parsed['tables']) ? parsed['tables'].filter(isRecord) : []) count += Array.isArray(table['rows']) ? table['rows'].length : 0;
    } catch {
      // The review said so.
    }
  }
  return count;
}

/**
 * Read a template, review it here and make its card: nothing is written. Throws {@link RemixRefused} for a template
 * that isn't listed now, a package that doesn't read or isn't the one listed, and one the review doesn't pass.
 * `taken`: keys other remixes waiting for their answer hold.
 */
export async function readRemix(source: RemixSource, deps: RemixDeps, taken: ReadonlySet<string> = new Set()): Promise<PreparedRemix> {
  const { from, file, pkg } = await readSource(source, deps);
  // Every package, catalog ones too: what was listed is not trusted for what the package holds.
  const review = await reviewTemplate(pkg, { profile: 'private' });
  const mustFix = review.findings.filter((finding) => finding.level === 'must-fix');
  if (review.verdict !== 'pass' || review.app === null || review.site === null) {
    throw new RemixRefused('REVIEW', `${from.name} can't be remixed as it is: ${String(mustFix.length)} ${mustFix.length === 1 ? 'thing' : 'things'} in it must be fixed by its author first.`, mustFix.slice(0, 20));
  }
  const required = (isRecord(review.app['addOns']) && Array.isArray(review.app['addOns']['requires']) ? review.app['addOns']['requires'].filter(isRecord) : []).map((need) => String(need['key']));
  const addOns = await Promise.all(
    required.map(async (key) => {
      const info = (await deps.addOnInfo?.(key).catch(() => null)) ?? null;
      return { key, name: info === null ? key : plainWords(info.name, 80) || key, publisher: info === null ? null : plainWords(info.publisher, 80) || null };
    }),
  );
  const name = from.name;
  const card: RemixCard = {
    template: { key: from.key, version: from.version, name: from.name, author: from.author, reviewed: from.reviewed === true, ...(file === undefined ? {} : { file }) },
    name,
    appKey: await remixKey(name, deps, taken),
    ...remixCardParts(review.app),
    addOns,
    sampleRows: sampleRowCount(pkg),
  };
  return { from, ...(file === undefined ? {} : { file }), pkg, app: review.app, site: review.site, card };
}

/** The site's document as the remix's: every node and every word the template's, until the person edits it. */
export function markedAsTemplate(site: SiteDocument): SiteDocument {
  const copy = structuredClone(site);
  // Not the author's assistant's work to look at: the template's, as a whole.
  for (const { node } of nodesOf(copy)) {
    const mutable = node as { origin?: 'template'; ai?: boolean };
    mutable.origin = 'template';
    delete mutable.ai;
  }
  const words = new Set<string>();
  for (const language of Object.values(copy.words)) for (const key of Object.keys(language)) words.add(key);
  copy.templateWords = [...words].sort();
  return copy;
}

/** The pictures' credits as the remix's: the author's own pictures are the author's, credited to the template. */
export function remixedCredits(raw: unknown, from: Remix['from']): PictureCredit[] {
  return creditsFromJson(raw).map((line) =>
    line.licenceCode === 'own'
      ? { ...line, creator: from.author, creatorUrl: '', licence: `From ${from.name} by ${from.author}`, licenceUrl: '', source: from.name, page: '', licenceCode: 'remixed' as const }
      : line,
  );
}

export interface WriteRemixInput {
  appKey: string;
  name: string;
  /** The add-ons of the card the person ticked: the rest the app suggests rather than requires, and nothing installs them. */
  addOns: readonly string[];
}

/**
 * Write the remix into `apps/<appKey>/`, whole or not at all: its files are made beside it and moved in last. The
 * paths written, under the app folder. Throws {@link RemixRefused} (`KEY`, `NAME`, `WRITE`).
 */
export async function writeRemix(prepared: PreparedRemix, input: WriteRemixInput, deps: Pick<RemixDeps, 'root' | 'listedKeys' | 'installedKeys'>): Promise<string[]> {
  const name = input.name.trim();
  if (name === '' || name.length > REMIX_NAME_MAX) throw new RemixRefused('NAME', `Give the remix a name of 1 to ${String(REMIX_NAME_MAX)} characters.`);
  const problem = await remixKeyProblem(input.appKey, deps);
  if (problem !== null) throw new RemixRefused('KEY', problem);
  const from = String(prepared.app['key']);
  const files = remixFiles(prepared, { ...input, name }, from);
  const target = appDir(deps.root, input.appKey);
  const staging = join(deps.root, APPS_DIR, `.remix-${input.appKey}-${randomBytes(6).toString('hex')}`);
  try {
    for (const [path, bytes] of files) {
      const file = join(staging, ...path.split('/'));
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, bytes);
    }
    // The folder must still be free: one made since the key was checked is someone else's app.
    if (existsSync(target)) throw new RemixRefused('KEY', `There is already an app "${input.appKey}" in this project.`);
    renameSync(staging, target);
  } catch (error) {
    rmSync(staging, { recursive: true, force: true });
    if (error instanceof RemixRefused) throw error;
    throw new RemixRefused('WRITE', `The remix could not be written: ${error instanceof Error ? error.message : String(error)}`);
  }
  return [...files.keys()].sort();
}

/** The remix's files, by their path under its app folder. Pure. */
export function remixFiles(prepared: PreparedRemix, input: WriteRemixInput, from: string): Map<string, Uint8Array> {
  const enc = (text: string): Uint8Array => new TextEncoder().encode(text);
  const out = new Map<string, Uint8Array>();

  // The app: under the new key, the person's own (`local`), never updated, with the template's credit.
  const renamed = renameManifest(prepared.app, input.appKey, input.name).manifest;
  const compatibility = isRecord(renamed['compatibility']) ? { ...renamed['compatibility'] } : {};
  delete compatibility['updatesFrom'];
  const floor = WORD_FLOORS['app.remix'] ?? '0.0.0';
  const min = typeof compatibility['minAdminiumVersion'] === 'string' ? compatibility['minAdminiumVersion'] : floor;
  compatibility['minAdminiumVersion'] = compareSemver(min, floor) >= 0 ? min : floor;
  renamed['compatibility'] = compatibility;
  renamed['publisher'] = { id: LOCAL_PUBLISHER_ID, name: 'Local' };
  renamed['remix'] = { from: prepared.from };
  delete renamed['provenance'];
  // What the person left unticked is suggested, not required: nothing installs it.
  if (isRecord(renamed['addOns'])) {
    const needs = { ...renamed['addOns'] };
    const requires = (Array.isArray(needs['requires']) ? needs['requires'] : []).filter(isRecord);
    const kept = requires.filter((need) => input.addOns.includes(String(need['key'])));
    const left = requires.filter((need) => !input.addOns.includes(String(need['key'])));
    if (kept.length > 0) needs['requires'] = kept;
    else delete needs['requires'];
    if (left.length > 0) needs['suggests'] = [...(Array.isArray(needs['suggests']) ? needs['suggests'] : []), ...left];
    renamed['addOns'] = needs;
  }
  for (const part of splitManifest(renamed)) out.set(`${MANIFEST_PARTS_DIR}/${part.path}`, enc(part.text));

  for (const [path, bytes] of prepared.pkg.files) {
    if (path.startsWith(`${TEMPLATE_APP}/`)) continue;
    if (path.startsWith(`${TEMPLATE_SITE}/`)) {
      // The working copy is written below; its faces are taken as they are; a published copy never (the review refused one).
      if (path !== `${TEMPLATE_SITE}/${SITE_FILE}` && !path.split('/').includes(PUBLISHED_FOLDER)) out.set(`${SITE_FOLDER}${path.slice(TEMPLATE_SITE.length)}`, bytes);
      continue;
    }
    if (path.startsWith(`${TEMPLATE_SEEDS}/`)) {
      const at = sampleFileFor(path, from, input.appKey) ?? path;
      if (path.endsWith('.json')) {
        // A sample file is the app's by its key: it says the new one.
        try {
          const parsed = JSON.parse(decode(bytes)) as unknown;
          if (isRecord(parsed) && parsed['app'] === from) {
            out.set(at, enc(json({ ...parsed, app: input.appKey })));
            continue;
          }
        } catch {
          // Taken as it is: the review read it.
        }
      }
      out.set(at, bytes);
      continue;
    }
    if (path === `${TEMPLATE_PICTURES}/CREDITS.json`) {
      let raw: unknown = [];
      try {
        raw = JSON.parse(decode(bytes)) as unknown;
      } catch {
        // The review read it.
      }
      out.set(path, enc(json(remixedCredits(raw, prepared.from))));
      continue;
    }
    if (path.startsWith(`${TEMPLATE_PICTURES}/`)) out.set(path, bytes);
  }

  // The working copy: every part of it the template's, and nothing published.
  const parsed = parseSite(markedAsTemplate(prepared.site), { profile: 'site', mode: 'write' });
  if (!parsed.ok) throw new RemixRefused('REVIEW', `The template's site does not read as a remix: ${parsed.problems.slice(0, 3).map((problem) => `${problem.path} ${problem.message}`).join('; ')}`);
  out.set(`${SITE_FOLDER}/${SITE_FILE}`, enc(json(parsed.document)));
  return out;
}

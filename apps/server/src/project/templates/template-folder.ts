// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A TEMPLATE AS A FOLDER: the package, unpacked.
 *
 * `adminium template new <app>` writes one from a site app of the project
 * (`templates/<app>/` by default): the template's own `manifest.json` (an
 * add-on with a `template` block, publisher `local`, MIT) beside the four
 * folders a template package carries, `app/`, `site/`, `seeds/` and
 * `assets/pictures/`, read from the app's folder as files only
 * (`readTemplateFolder`). `check`, `preview` and `pack` read it back as the
 * package it will be: every plain file of it, hidden files and links left out
 * and said, so the review sees what the file would hold.
 *
 * The folder is a copy: the app goes on being edited in the Designer, and a
 * new template folder takes what it is then.
 */
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { plainFiles } from '../../templates/pack.js';
import { TEMPLATE_APP, TEMPLATE_PICTURES, TEMPLATE_SEEDS, TEMPLATE_SITE, templatePublisherFor, type TemplateFiles } from '../../templates/review.js';

/** Where a project keeps its template folders. */
export const TEMPLATES_DIR = 'templates';
/** The template's own manifest, at the top of its folder. */
export const TEMPLATE_MANIFEST = 'manifest.json';
/** What the Designer's "Publish as template" remembers: `{appKey → {template, version}}`. */
export const DESIGNER_TEMPLATES_FILE = join('.adminium', 'designer', 'templates.json');
/** A template's first version. */
export const FIRST_VERSION = '1.0.0';

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => value !== null && typeof value === 'object' && !Array.isArray(value);

/** A folder that holds a template's manifest: an add-on's, or one that doesn't read (the review says why); an app's is not. */
export function isTemplateFolder(folder: string): boolean {
  const file = join(folder, TEMPLATE_MANIFEST);
  if (!existsSync(file) || !lstatSync(file).isFile()) return false;
  const doc = readJson(file);
  return !isRecord(doc) || doc['kind'] === 'add-on' || doc['addOn'] !== undefined;
}

/**
 * A template folder as a package's files: its manifest (parsed; the raw text when it doesn't parse, so the review
 * says so) and every other plain file by its path. Hidden files and links are left out, and said.
 */
export function readTemplateDir(folder: string): { pkg: TemplateFiles; left: string[] } {
  const left: string[] = [];
  const files = new Map<string, Uint8Array>();
  let manifest: unknown;
  for (const entry of readdirSync(folder).sort()) {
    const stat = lstatSync(join(folder, entry));
    if (entry.startsWith('.') || stat.isSymbolicLink()) left.push(entry);
    else if (stat.isDirectory()) for (const path of plainFiles(join(folder, entry), entry, left)) files.set(path, readFileSync(join(folder, ...path.split('/'))));
    else if (!stat.isFile()) left.push(entry);
    else if (entry === TEMPLATE_MANIFEST) {
      const raw = readFileSync(join(folder, entry), 'utf8');
      try {
        manifest = JSON.parse(raw) as unknown;
      } catch {
        manifest = raw;
      }
    } else files.set(entry, readFileSync(join(folder, entry)));
  }
  return { pkg: { manifest, files }, left: left.sort() };
}

/** Write a package's files as a template folder. */
export function writeTemplateDir(folder: string, pkg: TemplateFiles): void {
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, TEMPLATE_MANIFEST), `${JSON.stringify(pkg.manifest, null, 2)}\n`);
  for (const [path, bytes] of pkg.files) {
    const target = join(folder, ...path.split('/'));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
  }
}

export interface TemplateManifestInput {
  key: string;
  name: string;
  version: string;
  author: string;
  /** What the template is, in a line. */
  description: string;
  /** The oldest Adminium its app runs on. */
  minAdminiumVersion: string;
  /** The package carries `seeds/`, `assets/pictures/`: its block names each it carries, and no other. */
  seeds: boolean;
  pictures: boolean;
}

/**
 * A template's own manifest: an add-on in the `template` category, MIT, the author's own (`local`), or Adminium's
 * when the author is Adminium (`templatePublisherFor`, which throws for a name that only looks like Adminium's).
 */
export function templateManifest(input: TemplateManifestInput): Json {
  return {
    kind: 'add-on',
    manifestVersion: 1,
    key: input.key,
    name: input.name,
    version: input.version,
    publisher: templatePublisherFor(input.author),
    license: 'MIT',
    description: { key: 'description', fallback: input.description },
    categories: ['template'],
    compatibility: { minAdminiumVersion: input.minAdminiumVersion },
    addOn: {
      attaches: [{ app: '*' }],
      connect: { kind: 'none' },
      template: { app: TEMPLATE_APP, site: TEMPLATE_SITE, ...(input.seeds ? { seeds: TEMPLATE_SEEDS } : {}), ...(input.pictures ? { pictures: TEMPLATE_PICTURES } : {}) },
    },
  };
}

/** Whether a package carries anything under `folder/`. */
export function carries(pkg: TemplateFiles, folder: string): boolean {
  return [...pkg.files.keys()].some((path) => path.startsWith(`${folder}/`));
}

/** A template folder of the project, as `list` shows it. */
export interface ProjectTemplate {
  /** Its folder, under the project. */
  folder: string;
  key: string | null;
  version: string | null;
  name: string | null;
  /** The key of the app it carries (`app/app.json`), when it reads. */
  app: string | null;
}

const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);

function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as unknown;
  } catch {
    return null;
  }
}

/** The template folders under the project's `templates/`, by name. */
export function projectTemplates(root: string): ProjectTemplate[] {
  const dir = join(root, TEMPLATES_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && isTemplateFolder(join(dir, entry.name)))
    .map((entry) => entry.name)
    .sort()
    .map((name) => {
      const folder = join(dir, name);
      const manifest = readJson(join(folder, TEMPLATE_MANIFEST));
      const app = readJson(join(folder, TEMPLATE_APP, 'app.json'));
      return {
        folder: `${TEMPLATES_DIR}/${name}`,
        key: isRecord(manifest) ? text(manifest['key']) : null,
        version: isRecord(manifest) ? text(manifest['version']) : null,
        name: isRecord(manifest) ? text(manifest['name']) : null,
        app: isRecord(app) ? text(app['key']) : null,
      };
    });
}

/** What the Designer remembers it published as a template, by app; what doesn't read is passed over. */
export function designerTemplates(root: string): { app: string; template: string; version: string }[] {
  const doc = readJson(join(root, DESIGNER_TEMPLATES_FILE));
  if (!isRecord(doc)) return [];
  return Object.entries(doc)
    .flatMap(([app, one]) => (isRecord(one) && text(one['template']) !== null && text(one['version']) !== null ? [{ app, template: one['template'] as string, version: one['version'] as string }] : []))
    .sort((a, b) => (a.app < b.app ? -1 : 1));
}

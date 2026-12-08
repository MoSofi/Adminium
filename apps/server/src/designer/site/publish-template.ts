// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "PUBLISH AS TEMPLATE" IN A SITE SESSION (plan 88 T2(a)).
 *
 * A site app's folder becomes a template package: check, describe, pack.
 *
 *  - **Which copy**: the working copy, as the canvas last saved it
 *    (`readTemplateFolder`, which never takes `.published`). A template is the
 *    source a remixer edits, not what this site's visitors see, so a site
 *    never published can still be one.
 *  - **The check** is the template review (`templates/review.ts`), private or
 *    catalog, over the package as it would be packed, its manifest made from
 *    what the person described.
 *  - **The pack** cleans the pictures and packs only a package the review
 *    passes (`templates/pack.ts`). It reads files, never the database.
 *  - **`.adminium/designer/templates.json`** maps each app to the template it
 *    was last packed as, `{appKey → {template, version, …}}`, so the next
 *    "Publish as template" says "New version of" and proposes the next
 *    version.
 *
 * **Pictures marked "Your own"** (`own` in the credits) are the person's word
 * that they may share them. The catalog check asks them to say so once
 * ("I confirm", a should-fix until then); what they confirmed is kept per app in
 * `.adminium/designer/template-confirmed.json`, `{appKey → [picture file]}`.
 *
 * The categories the person picks (Food, Beauty, …) are not the manifest's: a
 * template is filed under `template` alone. They are kept in `templates.json`
 * and handed to the catalog's submit page, which asks for them.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { appDir, MANIFEST_PARTS_DIR } from '../../project/apps/read-app.js';
import { packTemplate, readTemplateFolder } from '../../templates/pack.js';
import { reviewTemplate, TEMPLATE_PICTURES, TEMPLATE_SEEDS, type TemplateFinding, type TemplateProfile } from '../../templates/review.js';

/** Where the project keeps which template each app was packed as. */
export const TEMPLATES_FILE = join('.adminium', 'designer', 'templates.json');

/** The categories the Describe step offers, as the catalog files templates. */
export const TEMPLATE_CATEGORIES = ['food', 'beauty', 'shops', 'services'] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

/** What an app was last packed as. */
export interface TemplateMark {
  template: string;
  version: string;
  name?: string;
  description?: string;
  categories?: TemplateCategory[];
}

/** What the person says of the template: the Describe step. */
export interface TemplateDescription {
  name: string;
  description: string;
  version: string;
  categories: TemplateCategory[];
}

const VERSION_RE = /^(\d+)\.(\d+)\.(\d+)$/;

export function readTemplateMarks(root: string): Record<string, TemplateMark> {
  const file = join(root, TEMPLATES_FILE);
  if (!existsSync(file)) return {};
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const out: Record<string, TemplateMark> = {};
    for (const [appKey, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value !== 'object' || value === null) continue;
      const { template, version } = value as { template?: unknown; version?: unknown };
      if (typeof template === 'string' && typeof version === 'string') out[appKey] = value as TemplateMark;
    }
    return out;
  } catch {
    return {};
  }
}

/** Writes one app's mark, whole (a file beside it, then renamed). */
export function writeTemplateMark(root: string, appKey: string, mark: TemplateMark): void {
  const file = join(root, TEMPLATES_FILE);
  const marks = { ...readTemplateMarks(root), [appKey]: mark };
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, `${JSON.stringify(marks, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
}

/** Where the project keeps the pictures marked "Your own" the person confirmed they may share. */
export const CONFIRMED_FILE = join('.adminium', 'designer', 'template-confirmed.json');

export function readConfirmed(root: string, appKey: string): string[] {
  const file = join(root, CONFIRMED_FILE);
  if (!existsSync(file)) return [];
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
    const list = typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>)[appKey] : undefined;
    return Array.isArray(list) ? list.filter((one): one is string => typeof one === 'string') : [];
  } catch {
    return [];
  }
}

/** A picture's file as the package names it: one file straight under the pictures folder. */
export function isPictureFile(file: string): boolean {
  return file.startsWith(`${TEMPLATE_PICTURES}/`) && !file.slice(TEMPLATE_PICTURES.length + 1).includes('/') && !file.includes('..') && file.length > TEMPLATE_PICTURES.length + 1;
}

/** Keeps the person's word that they may share a picture of the app's (one that is there). */
export function confirmPicture(root: string, appKey: string, file: string): boolean {
  if (!isPictureFile(file) || !existsSync(join(appDir(root, appKey), ...file.split('/')))) return false;
  const path = join(root, CONFIRMED_FILE);
  let all: Record<string, unknown> = {};
  try {
    const parsed: unknown = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) all = parsed as Record<string, unknown>;
  } catch {
    all = {};
  }
  const mine = readConfirmed(root, appKey);
  if (!mine.includes(file)) mine.push(file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(`${path}.tmp`, `${JSON.stringify({ ...all, [appKey]: mine.sort() }, null, 2)}\n`);
  renameSync(`${path}.tmp`, path);
  return true;
}

/** `1.0.3` → `1.0.4`; anything else → `1.0.0`. */
export function nextVersion(version: string): string {
  const parts = VERSION_RE.exec(version);
  return parts === null ? '1.0.0' : `${parts[1] ?? '1'}.${parts[2] ?? '0'}.${String(Number(parts[3] ?? '0') + 1)}`;
}

/** A template's key: `template-` and the app's key, as the catalog names them. */
export function templateKeyOf(appKey: string): string {
  return appKey.startsWith('template-') ? appKey : `template-${appKey}`;
}

function appName(root: string, appKey: string): string {
  try {
    const app: unknown = JSON.parse(readFileSync(join(appDir(root, appKey), MANIFEST_PARTS_DIR, 'app.json'), 'utf8'));
    const name = typeof app === 'object' && app !== null ? (app as { name?: unknown }).name : undefined;
    if (typeof name === 'string' && name.trim() !== '') return name.trim();
    // A name in words: its en-US, or its fallback.
    if (typeof name === 'object' && name !== null) {
      const text = (name as Record<string, unknown>)['en-US'] ?? (name as { fallback?: unknown }).fallback;
      if (typeof text === 'string' && text.trim() !== '') return text.trim();
    }
  } catch {
    // An app without a readable app.json is named by its key.
  }
  return appKey;
}

/** What Describe starts from: the last pack's words and the next version, or the app's name and 1.0.0. */
export function templateDraft(root: string, appKey: string): { again: TemplateMark | null; description: TemplateDescription } {
  const again = readTemplateMarks(root)[appKey] ?? null;
  return {
    again,
    description: {
      name: again?.name ?? appName(root, appKey),
      description: again?.description ?? '',
      version: again === null ? '1.0.0' : nextVersion(again.version),
      categories: again?.categories ?? [],
    },
  };
}

/** The template's own manifest, from what the person described. */
export function templateManifest(appKey: string, described: TemplateDescription, engineVersion: string, has: { seeds: boolean; pictures: boolean }): Record<string, unknown> {
  return {
    kind: 'add-on',
    manifestVersion: 1,
    key: templateKeyOf(appKey),
    name: described.name,
    version: described.version,
    publisher: { id: 'local', name: described.name },
    license: 'MIT',
    description: { key: 'description', fallback: described.description.trim() === '' ? described.name : described.description.trim() },
    categories: ['template'],
    compatibility: { minAdminiumVersion: engineVersion.replace(/[-+].*$/, '') },
    addOn: {
      attaches: [{ app: '*' }],
      connect: { kind: 'none' },
      template: { app: 'app', site: 'site', ...(has.seeds ? { seeds: TEMPLATE_SEEDS } : {}), ...(has.pictures ? { pictures: TEMPLATE_PICTURES } : {}) },
    },
  };
}

function packageOf(root: string, appKey: string, described: TemplateDescription, engineVersion: string) {
  const folder = appDir(root, appKey);
  const has = { seeds: existsSync(join(folder, TEMPLATE_SEEDS)), pictures: existsSync(join(folder, ...TEMPLATE_PICTURES.split('/'))) };
  return readTemplateFolder(folder, templateManifest(appKey, described, engineVersion, has));
}

/** What the check says: the review's findings, and what of the folder a template never takes. */
export interface TemplateCheck {
  verdict: 'pass' | 'changes';
  findings: TemplateFinding[];
  left: string[];
}

export async function checkAppTemplate(root: string, appKey: string, described: TemplateDescription, profile: TemplateProfile, engineVersion: string): Promise<TemplateCheck> {
  const { pkg, left } = packageOf(root, appKey, described, engineVersion);
  const review = await reviewTemplate(pkg, { profile });
  const findings = [...review.findings];
  // The catalog's: a picture marked Your own waits on the person's word.
  if (profile === 'catalog') {
    const confirmed = readConfirmed(root, appKey);
    for (const picture of review.pictures) {
      if (picture.licence === 'own' && !confirmed.includes(picture.file)) {
        findings.push({ level: 'should-fix', code: 'picture-own', where: picture.file, words: 'is marked Your own: confirm you may share it under the template\'s licence' });
      }
    }
  }
  return { verdict: review.verdict, findings, left };
}

export interface PackedAppTemplate {
  key: string;
  version: string;
  fileName: string;
  integrity: string;
  bytes: number;
  /** The archive, base64. */
  tarball: string;
}

/** Packs the template (refused, `TemplateRefused`, when the review does not pass), and marks the app with it. */
export async function packAppTemplate(root: string, appKey: string, described: TemplateDescription, profile: TemplateProfile, engineVersion: string): Promise<PackedAppTemplate> {
  const { pkg } = packageOf(root, appKey, described, engineVersion);
  const packed = await packTemplate(pkg, { profile });
  writeTemplateMark(root, appKey, { template: packed.key, version: packed.version, name: described.name, description: described.description, categories: described.categories });
  return { key: packed.key, version: packed.version, fileName: packed.fileName, integrity: packed.integrity, bytes: packed.tarball.byteLength, tarball: Buffer.from(packed.tarball).toString('base64') };
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT A SITE OR A TEMPLATE MAY HOLD: an allow-list, not a deny-list.
 *
 * A site app (an app whose customer side is a site document the engine draws)
 * is shared as a template, remixed by strangers and edited on a canvas by
 * people who never read its files. So what its manifest may say is a short
 * list, checked in one place, by every door that writes or ships one: every
 * apply of a site, the review of a template, its pack and its remix.
 *
 * Allowed: who the app is (`kind`, `key`, `name`, `version`, `publisher`,
 * `license`, `description`, `categories`, `compatibility`, `icon`, `remix`),
 * its sidebar groups, its tables, its staff pages, settings, option lists,
 * sample rows and seeds, the add-ons it needs, its legal texts' words, the
 * mail templates its rules send staff, and:
 *
 *   - `frontends`: only "no screens of its own" (`{side: 'staff', kind: 'none'}`):
 *     its customer side is the site, drawn by the engine;
 *   - `publicAccess`: only entries under the `site` and `forms` keys (what the
 *     site shows, and what its forms add), and no browser keys; a form never
 *     asks for a box for texts;
 *   - `automations`: only steps that tell staff (`notification`), make or change
 *     a row (`record.create`, `record.update`) or mail staff (`email` to a staff
 *     column or a listed person).
 *
 * Everything else is refused, whole: code and screens (`capabilities`,
 * `modules`, `maps`, `widgets`, `navLinks`, other `frontends`), other apps
 * (`apps`), the deployment's own parts (`instance`, `staffAccounts`, `people`,
 * `personImport`, `shipping`, `recordClasses`, `documents`, `roles`, saved
 * reports and payments), and every way to reach someone who is not staff:
 * an outbox, text messages, mail to a row's own address, webhooks, add-on
 * steps, documents, digests, and browser keys of its own.
 *
 * Only the manifest's shape is judged here. What a template's words, sample
 * rows, pictures and fonts may be is its review's (that they carry no key or
 * secret, no real address): a person's own site may hold their own.
 *
 * Pure: no I/O.
 */
import { MANIFEST_PART_FIELDS } from './compose.js';
import { FORMS_KEY, SITE_KEY } from './public-access.js';

/** What kind of rule a template issue breaks: for a review's report. */
export type TemplateIssueCode = 'part' | 'frontends' | 'access' | 'automation';

export interface TemplateIssue {
  code: TemplateIssueCode;
  /** Where in the composed manifest, as the validator's paths are. */
  path: (string | number)[];
  message: string;
}

/** The manifest's fields a site or a template may hold (the rest of its rules are below). */
export const TEMPLATE_MANIFEST_FIELDS: readonly string[] = [
  'kind',
  'manifestVersion',
  'key',
  'name',
  'version',
  'publisher',
  'license',
  'description',
  'categories',
  'compatibility',
  'icon',
  'remix',
  'navGroups',
  'frontends',
  'requiredSchema',
  'pages',
  'settings',
  'optionLists',
  'sampleData',
  'seeds',
  'publicAccess',
  'addOns',
  'legal',
  'automations',
  'emailTemplates',
];

/** The keys a site's or a template's public entries may be under. */
export const TEMPLATE_ACCESS_KEYS: readonly string[] = [SITE_KEY, FORMS_KEY];

/** The steps a site's or a template's rules may take: they tell staff, or make and change rows. */
export const TEMPLATE_AUTOMATION_STEPS: readonly string[] = ['notification', 'record.create', 'record.update', 'email'];

/** Who an `email` step may write to: a staff column of the row, or the people a table lists against it. */
const STAFF_RECIPIENTS: readonly string[] = ['staff', 'listed'];

type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose => value !== null && typeof value === 'object' && !Array.isArray(value);
const objects = (value: unknown): Loose[] => (Array.isArray(value) ? value.filter(isObject) : []);

/** The part file a field is written in, for a sentence that says where to take it out. */
function partOf(field: string): string {
  for (const [file, fields] of Object.entries(MANIFEST_PART_FIELDS)) if (fields.includes(field)) return file;
  return 'app.json';
}

/** Every action of a rule's steps, with its path, a branch's own steps included. */
function actionsOf(nodes: unknown, path: (string | number)[], out: { action: Loose; path: (string | number)[] }[]): void {
  objects(nodes).forEach((node, n) => {
    const at = [...path, n];
    if (node['kind'] === 'action' && isObject(node['action'])) out.push({ action: node['action'], path: [...at, 'action'] });
    objects(node['branches']).forEach((branch, b) => {
      actionsOf(branch['nodes'], [...at, 'branches', b, 'nodes'], out);
    });
  });
}

/**
 * Why a composed manifest may not be a site's or a template's: one issue for each field, entry or step outside the
 * allow-list. Empty when it may. Read loosely: a manifest that does not validate yet is judged on what it holds, and
 * its shape is the validator's to say.
 */
export function templateManifestIssues(manifest: unknown): TemplateIssue[] {
  if (!isObject(manifest)) return [{ code: 'part', path: [], message: 'is not a manifest' }];
  const out: TemplateIssue[] = [];
  const allowed = new Set(TEMPLATE_MANIFEST_FIELDS);
  for (const field of Object.keys(manifest)) {
    if (allowed.has(field)) continue;
    out.push({ code: 'part', path: [field], message: `"${field}" (${partOf(field)}) is not part of a site: take it out` });
  }
  if (manifest['kind'] !== undefined && manifest['kind'] !== 'app') out.push({ code: 'part', path: ['kind'], message: 'a site is an app' });

  objects(manifest['frontends']).forEach((side, i) => {
    if (side['side'] === 'staff' && side['kind'] === 'none') return;
    out.push({ code: 'frontends', path: ['frontends', i], message: 'a site has no screens of its own: its customer side is the site, so its frontends are only {"side": "staff", "kind": "none"}' });
  });

  objects(manifest['publicAccess']).forEach((entry, i) => {
    const key = typeof entry['key'] === 'string' ? entry['key'] : null;
    if (key === null || !TEMPLATE_ACCESS_KEYS.includes(key)) {
      out.push({ code: 'access', path: ['publicAccess', i, 'key'], message: `a site opens a table only to what it shows ("${SITE_KEY}") and to its forms ("${FORMS_KEY}"): ${key === null ? 'this entry names no key' : `"${key}" is neither`}` });
      return;
    }
    if (entry['textConsent'] !== undefined) out.push({ code: 'access', path: ['publicAccess', i, 'textConsent'], message: 'a site sends no text messages: its forms ask for no box for texts' });
  });

  objects(manifest['automations']).forEach((rule, r) => {
    const graph = isObject(rule['graph']) ? rule['graph'] : {};
    const actions: { action: Loose; path: (string | number)[] }[] = [];
    actionsOf(graph['nodes'], ['automations', r, 'graph', 'nodes'], actions);
    for (const { action, path } of actions) {
      const kind = typeof action['kind'] === 'string' ? action['kind'] : '';
      if (!TEMPLATE_AUTOMATION_STEPS.includes(kind)) {
        out.push({ code: 'automation', path: [...path, 'kind'], message: `a site's rules tell staff and make or change rows: a "${kind}" step reaches outside it` });
        continue;
      }
      const to = isObject(action['to']) ? action['to']['kind'] : undefined;
      if (kind === 'email' && !(typeof to === 'string' && STAFF_RECIPIENTS.includes(to))) {
        out.push({ code: 'automation', path: [...path, 'to'], message: "a site's rules mail only staff: a staff column of the row, or the people a table lists against it" });
      }
    }
  });
  return out;
}

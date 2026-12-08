// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE SITE'S VERDICT: what `check_site` says, and what Publish holds to.
 *
 * Read from the site's files as they are now (the working copy and the app's
 * manifest), never from the browser:
 *
 *   blocks   the document is not one the format takes (`@adminium/site`'s
 *            problems); a word missing in a language the site lists; a data
 *            element, a form, a part or a link that names an entry, a column
 *            or a setting the app does not have for it (a row's link needs
 *            its entry to select `id`); the app itself not checking, so its
 *            data can't be read against the document; data or a form on an
 *            app that asks for a release before the one that reads a site's
 *            entries (`release`: said once, in place of each element)
 *   advice   pictures whose words describe nothing (a file's name); colour
 *            pairs of the theme that read under 4.5:1; sections with nothing
 *            in them
 *
 * A Publish is refused while anything blocks; advice never stops it. The
 * canvas's own report (`rendered.ts`) is said beside the verdict, never in it.
 */
import { readFileSync } from 'node:fs';

import { formsEntriesOf, siteKeyReserved, SITE_KEY, SITE_KEY_FLOOR, type AppManifest, type FormsEntry } from '@adminium/manifest';
import { childrenOf, missingWords, PART_SPECS, siteProblems, themeContrastMisses, wordText, type SiteDocument, type SiteElement, type SiteLink, type SiteNode } from '@adminium/site';

import { checkApp } from '../../project/apps/check-app.js';
import { appDir } from '../../project/apps/read-app.js';
import { workingFile } from '../../sites/document.js';
import { siteFormColumnsOf, siteFormUnfit } from '../../sites/scope.js';
import { plainWords } from '../untrusted.js';
import { readWorkingSite } from './save.js';

export type SiteCheckCode = 'document' | 'words' | 'data' | 'app' | 'release' | 'alt' | 'contrast' | 'empty-section';

export interface SiteCheckFinding {
  code: SiteCheckCode;
  /** Where: a node's id, a page's, a language, or the theme. */
  where: string;
  words: string;
}

export interface SiteVerdict {
  /** The working copy's revision the verdict is of; null when it does not read. */
  rev: number | null;
  /** What stops a Publish. */
  blocking: SiteCheckFinding[];
  /** What is worth fixing, and stops nothing. */
  advice: SiteCheckFinding[];
}

/** The most findings of one kind a verdict names; the rest are counted. */
const NAMED = 40;
/** Words that are a picture file's name, not what it shows. */
const FILE_NAME = /(\.(jpe?g|png|webp|gif|avif|svg)$)|^(img|dsc|image|photo|pic|screenshot)[-_ ]?\d+/i;

/** The site entries of an app (its tables opened to the site), by table: what each selects. */
function siteEntriesOf(manifest: AppManifest): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  if (!siteKeyReserved(manifest)) return out;
  for (const entry of manifest.publicAccess ?? []) {
    if (entry.key !== SITE_KEY) continue;
    out.set(entry.table, new Set((entry as { select?: readonly string[] }).select ?? []));
  }
  return out;
}

/** The forms entries a site may write through, by table; the reason one may not, when it may not. */
function siteFormsOf(manifest: AppManifest): Map<string, { entry: FormsEntry; unfit: string | null }> {
  const out = new Map<string, { entry: FormsEntry; unfit: string | null }>();
  if (!siteKeyReserved(manifest)) return out;
  for (const entry of formsEntriesOf(manifest)) {
    const columns = manifest.requiredSchema?.tables.find((table) => table.ref === entry.table)?.columns ?? [];
    out.set(entry.table, { entry, unfit: siteFormUnfit(entry, siteFormColumnsOf(columns)) });
  }
  return out;
}

/** The verdict on a site app's working copy, as its files are now. */
export function checkSite(root: string, appKey: string, opts: { version: string }): SiteVerdict {
  const blocking: SiteCheckFinding[] = [];
  const advice: SiteCheckFinding[] = [];
  const block = (code: SiteCheckCode, where: string, words: string): void => void blocking.push({ code, where, words });
  const advise = (code: SiteCheckCode, where: string, words: string): void => void advice.push({ code, where, words });

  // The format's own word on the file, as a write would take it.
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(workingFile(appDir(root, appKey)), 'utf8')) as unknown;
  } catch {
    block('document', 'site.json', 'The site’s document is missing or is not JSON. Make it again with the site tools; never write the file by hand.');
    return { rev: null, blocking, advice };
  }
  for (const problem of siteProblems(raw, { profile: 'site', mode: 'write' })) block('document', problem.path || 'site.json', problem.message);
  const read = readWorkingSite(root, appKey);
  if (!read.ok) return { rev: null, blocking, advice };
  const document = read.document;

  // Every word in every language the site lists: a visitor in that language reads them all.
  for (const language of document.languages) {
    const missing = missingWords(document, language);
    if (missing.length === 0) continue;
    const named = missing.slice(0, NAMED).join(', ');
    block('words', language, `${String(missing.length)} word${missing.length === 1 ? '' : 's'} missing in ${language}: ${named}${missing.length > NAMED ? ', …' : ''}. Give them with set_words in that language, or take the language off the site.`);
  }

  // The data the document names, against the app's manifest.
  const manifest = checkApp(root, appKey, { version: opts.version }).manifest;
  if (manifest === null || manifest.kind !== 'app') {
    block('app', 'manifest', 'The app has errors (check_app lists them), so the site’s data can’t be checked against it. Fix those first.');
  } else {
    dataProblems(document, manifest, block);
  }

  // Pictures: what they show, in words a person who can't see them reads.
  const seen = new Set<string>();
  const pictureWords = (where: string, picture: { alt?: string; decorative?: true } | undefined): void => {
    if (picture === undefined || picture.alt === undefined || seen.has(`${where}:${picture.alt}`)) return;
    seen.add(`${where}:${picture.alt}`);
    for (const language of document.languages) {
      const text = wordText(document, picture.alt, language).trim();
      if (text !== '' && FILE_NAME.test(text)) {
        advise('alt', where, `The picture’s words in ${language} are a file’s name ("${plainWords(text, 60)}"): say what it shows, or mark it decorative.`);
        break;
      }
    }
  };
  pictureWords('icon', document.icon);
  pictureWords('logo', document.logo);
  for (const page of document.pages) pictureWords(page.id, page.picture);
  walk(document, (node) => {
    if (node.kind === 'picture') pictureWords(node.id, node.picture);
  });

  // The theme's colour pairs, as a visitor reads them.
  if (document.theme !== undefined) {
    for (const miss of themeContrastMisses(document.theme)) {
      advise('contrast', `theme ${miss.scheme}`, `${miss.fg} on ${miss.bg} reads at ${miss.ratio.toFixed(2)}:1 in the ${miss.scheme} colours; it needs ${String(miss.need)}:1. Change one of the two with set_theme.`);
    }
  }

  // A section with nothing in it draws a gap.
  for (const page of document.pages) {
    for (const section of page.sections) {
      if ((childrenOf(section) ?? []).length === 0) advise('empty-section', section.id, `The section "${section.id}" on the page "${page.id}" has nothing in it: fill it or take it away.`);
    }
  }

  return { rev: document.rev, blocking: capped(blocking), advice: capped(advice) };
}

/** At most {@link NAMED} findings of each code, the rest counted in one line. */
function capped(findings: SiteCheckFinding[]): SiteCheckFinding[] {
  const out: SiteCheckFinding[] = [];
  const counts = new Map<SiteCheckCode, number>();
  for (const finding of findings) {
    const n = (counts.get(finding.code) ?? 0) + 1;
    counts.set(finding.code, n);
    if (n <= NAMED) out.push(finding);
  }
  for (const [code, n] of counts) if (n > NAMED) out.push({ code, where: 'more', words: `… and ${String(n - NAMED)} more like these.` });
  return out;
}

/** Every element of the document with the site entry it sits in (the nearest data element's), header to footer. */
function walk(document: SiteDocument, visit: (node: SiteNode, entry: { id: string; entry: string } | null) => void): void {
  const tree = (node: SiteNode, entry: { id: string; entry: string } | null): void => {
    visit(node, entry);
    const inner = node.kind === 'rows' || node.kind === 'row' || node.kind === 'groups' || node.kind === 'board' ? { id: node.id, entry: node.entry } : entry;
    for (const child of childrenOf(node) ?? []) tree(child, inner);
  };
  if (document.header !== undefined) tree(document.header, null);
  for (const page of document.pages) for (const section of page.sections) tree(section, null);
  if (document.footer !== undefined) tree(document.footer, null);
}

/** What the document's data names that the app does not have for it. */
function dataProblems(document: SiteDocument, manifest: AppManifest, block: (code: SiteCheckCode, where: string, words: string) => void): void {
  const entries = siteEntriesOf(manifest);
  const forms = siteFormsOf(manifest);
  const settings = new Set((manifest.settings ?? []).map((setting) => setting.key));
  const opened = entries.size === 0 ? 'The app opens no table to the site yet' : `The tables the site may read: ${[...entries.keys()].join(', ')}`;
  const settingNamed = (where: string, key: string, what: string): void => {
    if (!settings.has(key)) block('data', where, `${what} reads the setting "${key}", which the app does not have: add it with add_setting.`);
  };
  const formOf = (where: string, table: string, what: string): FormsEntry | null => {
    const found = forms.get(table);
    if (found === undefined) {
      block('data', where, `${what} writes through "${table}", which is not one of the app’s forms entries.`);
      return null;
    }
    if (found.unfit !== null) {
      block('data', where, `${what} writes through "${table}", but that entry is not fit for a site: ${found.unfit}.`);
      return null;
    }
    return found.entry;
  };
  const linkNamed = (where: string, link: SiteLink, entry: { id: string; entry: string } | null): void => {
    if (link.kind === 'mail' || link.kind === 'tel') settingNamed(where, link.setting, `The link "${where}"`);
    if (link.kind === 'row' && entry !== null && !(entries.get(entry.entry)?.has('id') ?? false)) {
      block('data', where, `The link "${where}" opens the row it sits in, but "${entry.entry}" does not select id: add id to what the entry selects (set_access_entry), or the link is not drawn.`);
    }
  };

  // Under an older floor no site entry or site form is read: one finding says so, in place of one per element.
  if (!siteKeyReserved(manifest)) {
    let names = false;
    walk(document, (node) => {
      if (['rows', 'row', 'groups', 'board', 'form'].includes(node.kind) || (node.kind === 'part' && typeof node.settings['entry'] === 'string')) names = true;
    });
    if (names) block('release', 'app.json', `The site shows rows or takes a form, but the app asks for Adminium ${manifest.compatibility?.minAdminiumVersion ?? 'of any release'}: a site's rows and forms are served from ${SITE_KEY_FLOOR} on. Nothing on the site can change that; it holds until the app is made for ${SITE_KEY_FLOOR} or later.`);
  }
  walk(document, (node, entry) => {
    const element = node as SiteElement;
    if (!siteKeyReserved(manifest) && element.kind !== 'button' && element.kind !== 'link' && element.kind !== 'part') return;
    switch (element.kind) {
      case 'rows':
      case 'row':
      case 'groups':
      case 'board': {
        const select = entries.get(element.entry);
        if (select === undefined) {
          block('data', element.id, `"${element.id}" reads "${element.entry}", which the app does not open to the site. ${opened}; open it with set_access_entry, or read another.`);
          return;
        }
        if ((element.kind === 'groups' || element.kind === 'board') && !select.has(element.by)) block('data', element.id, `"${element.id}" groups by "${element.by}", which "${element.entry}" does not select.`);
        return;
      }
      case 'field': {
        if (entry === null) return;
        const select = entries.get(entry.entry);
        if (select !== undefined && !select.has(element.column)) block('data', element.id, `"${element.id}" shows the column "${element.column}", which "${entry.entry}" does not select (it selects ${[...select].join(', ') || 'nothing'}).`);
        return;
      }
      case 'form': {
        if (!('entry' in element)) return;
        const form = formOf(element.id, element.entry, `The form "${element.id}"`);
        if (form === null) return;
        for (const field of element.fields) {
          if (!form.writable.includes(field.column)) block('data', element.id, `The form "${element.id}" asks for "${field.column}", which "${element.entry}" may not write (it writes ${form.writable.join(', ') || 'nothing'}).`);
        }
        return;
      }
      case 'part': {
        const spec = PART_SPECS[element.part] as { settings: Record<string, { kind: string }> } | undefined;
        if (spec === undefined) return;
        // Under an older floor its entry is said once, above; its settings are still the app's.
        const table = typeof element.settings['entry'] === 'string' && siteKeyReserved(manifest) ? element.settings['entry'] : null;
        // A booking request writes a row; a price list reads them.
        const writes = element.part === 'booking-request';
        const form = table === null || !writes ? null : formOf(element.id, table, `The part "${element.id}"`);
        const select = table === null || writes ? undefined : entries.get(table);
        if (table !== null && !writes && select === undefined) block('data', element.id, `The part "${element.id}" reads "${table}", which the app does not open to the site. ${opened}.`);
        for (const [key, setting] of Object.entries(spec.settings)) {
          const value = element.settings[key];
          if (typeof value !== 'string') continue;
          if (setting.kind === 'setting') settingNamed(element.id, value, `The part "${element.id}"`);
          if (setting.kind === 'column' && form !== null && !form.writable.includes(value)) block('data', element.id, `The part "${element.id}" asks for "${value}", which "${table ?? ''}" may not write.`);
          if (setting.kind === 'column' && select !== undefined && !select.has(value)) block('data', element.id, `The part "${element.id}" shows "${value}", which "${table ?? ''}" does not select.`);
        }
        return;
      }
      case 'button':
      case 'link':
        linkNamed(element.id, element.link, entry);
        return;
      default:
        return;
    }
  });
}

/** The verdict as the model reads it; `rendered` is the canvas's report in words ('' for none). */
export function verdictInWords(verdict: SiteVerdict, rendered = ''): string {
  const line = (finding: SiteCheckFinding): string => `- ${finding.where}: ${finding.words}`;
  const out: string[] = [];
  if (verdict.blocking.length === 0) out.push(`Nothing stops a Publish${verdict.rev === null ? '' : ` of revision ${String(verdict.rev)}`}.`);
  else out.push(`${String(verdict.blocking.length)} thing${verdict.blocking.length === 1 ? '' : 's'} must be fixed before the site can be published:`, ...verdict.blocking.map(line));
  if (verdict.advice.length > 0) out.push('Worth fixing (these stop nothing):', ...verdict.advice.map(line));
  if (rendered !== '') out.push(rendered);
  return out.join('\n');
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SITE SESSION'S OWN TOOLS: typed, never a free file.
 *
 * The site's document is changed only through its operations (`@adminium/site`),
 * saved through the one save path (`site/save.ts`) as the Designer's: what they
 * add or change carries the AI mark, which no tool can take away, and each
 * save reaches the canvas as a `site-ops` event marked `ai`.
 *
 *   add_page, add_section, set_element, move_element, remove_element,
 *   set_words, bind_rows, place_part, set_theme      the document
 *   use_font                                          a face into site/fonts/
 *   add_table, set_columns, add_setting, add_board,
 *   set_access_entry, set_form_entry                  the manifest
 *   set_sample_rows                                   a table's sample rows (seeds/sample.json)
 *   check_site                                        the verdict (`site/check.ts`)
 *
 * The manifest's tools write one part file each, and only what the check then
 * takes: a change that leaves the app with a new error is put back and said.
 * They are applied with the rest at the end of the turn (or `apply_app`); a
 * turn that changed only the document applies nothing.
 *
 * `set_access_entry` is the only way a site's rows reach anyone: an entry that
 * opens a table to the site, or widens what it shows, waits for the person's
 * yes on a card in the server's own words, whatever the model was told.
 *
 * Every tool here is a row of `SITE_TOOL_REACH` (`declarative.ts`) and goes
 * through `gateTools`, like the app's.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { compareSemver, SITE_KEY, SITE_KEY_FLOOR } from '@adminium/manifest';
import { bookingLabelKeys, findNode, PART_SPECS, partSettingsInWords, plainText, SITE_BUTTON_LOOKS, SITE_CAPS, SITE_PART_NAMES, type SiteDocument, type SiteOp, type SitePartName, type SiteTheme, type Word } from '@adminium/site';

import { checkApp } from '../../project/apps/check-app.js';
import { appDir } from '../../project/apps/read-app.js';
import { fontFileOf, SITE_FONT_MAX_BYTES, SITE_FONTS_FOLDER } from '../../sites/pictures.js';
import { SITE_FOLDER } from '../../sites/document.js';
import { isWoff2, type Attachments } from '../attachments.js';
import { gateTools } from '../declarative.js';
import type { DesignerTool, ToolContext, ToolOutcome } from '../tool-types.js';
import { keepSamplePictures } from '../tools.js';
import { checkSite, verdictInWords } from './check.js';
import { siteFormEntry, withFormEntry } from './form-entry.js';
import { siteRenderedInWords, siteRenderedReports, type SiteRenderedReports } from './rendered.js';
import { readWorkingSite, saveSite, siteOpsEvent } from './save.js';

export interface SiteToolsDeps {
  root: string;
  version: string;
  /** What the person attached to the session's messages: a face comes from there. */
  attachments?: Attachments;
  /** The canvas's render reports; this server's own when left out. */
  rendered?: SiteRenderedReports;
  /** Sample rows written again: the installed ones nobody changed are taken out and added again once the app is applied. */
  reseed?: (appKey: string) => void;
}

/** What a part's setting holds, in brief. */
const PART_SETTING_BRIEF: Record<'setting' | 'entry' | 'column' | 'word' | 'currency' | 'switch', string> = { setting: "site setting's key", entry: "entry's name", column: 'column', word: 'word key', currency: 'currency code', switch: 'true|false' };

/** The release that reads a `page-board`. */
const BOARD_FLOOR = '0.3.28';
/** The most problems a refused change is told with. */
const PROBLEMS_SAID = 12;

type Input = Record<string, unknown>;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const str = (input: Input, key: string): string | null => (typeof input[key] === 'string' ? (input[key] as string) : null);
const int = (input: Input, key: string): number | null => (Number.isInteger(input[key]) ? (input[key] as number) : null);
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((one): one is string => typeof one === 'string') : []);
const refused = (content: string, label: string): ToolOutcome => ({ content, label, isError: true, facts: { outcome: 'refused' } });
const done = (content: string, label: string, extra: Partial<ToolOutcome> = {}): ToolOutcome => ({ content, label, ...extra });
const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

/** A word as a tool is given it: plain text, runs, or null to take it away. */
function wordValue(value: unknown): Word | null | undefined {
  if (value === null) return null;
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && value.every((run) => isRecord(run) && typeof run['text'] === 'string')) return value as Word;
  return undefined;
}

/** The most sample rows one table is given at once: enough to show a layout, never a data load. */
const SAMPLE_ROWS_MOST = 60;

export function createSiteTools(deps: SiteToolsDeps, appKey: string): DesignerTool[] {
  const dir = appDir(deps.root, appKey);
  const manifestDir = join(dir, 'manifest');
  const read = (): SiteDocument | ToolOutcome => {
    const working = readWorkingSite(deps.root, appKey);
    return working.ok ? working.document : refused(`The site's document can't be read (${working.message}). Tell the person; do not write it another way.`, 'The site was not changed');
  };

  /** The word operations for `words`, in the document's language or the one given; a problem as words for the model. */
  function wordOps(document: SiteDocument, words: unknown, language: unknown): { ops: SiteOp[] } | { problem: string } {
    const lang = typeof language === 'string' ? language : document.defaultLanguage;
    if (!document.languages.includes(lang)) return { problem: `"${lang.slice(0, 20)}" is not one of the site's languages (${document.languages.join(', ')}).` };
    if (words === undefined) return { ops: [] };
    if (!isRecord(words)) return { problem: '"words" maps a word key to its text: {"hero.title": "Fresh bread every morning"}.' };
    const ops: SiteOp[] = [];
    for (const [key, raw] of Object.entries(words)) {
      const value = wordValue(raw);
      if (value === undefined) return { problem: `The word "${key.slice(0, 80)}" is text, a list of runs ({"text": …, "strong"?: true}), or null to take it away.` };
      ops.push({ op: 'word', language: lang, key, value });
    }
    return { ops };
  }

  /** Save the Designer's operations, tell the canvas, and answer the model. */
  function change(ctx: ToolContext, document: SiteDocument, ops: SiteOp[], label: string, said: string): ToolOutcome {
    if (ops.length === 0) return refused('Nothing to change: give what to add or change.', 'The site was not changed');
    const saved = saveSite(deps.root, appKey, { baseRev: document.rev, ops }, { writer: 'ai' });
    if (!saved.ok) {
      const problems = (saved.problems ?? []).slice(0, PROBLEMS_SAID).map((problem) => `- ${problem.path}: ${problem.message}`);
      return refused([`Not changed: ${saved.message}${saved.op === undefined ? '' : ` (operation ${String(saved.op + 1)})`}.`, ...problems, 'Nothing of this call was written. Fix it and call again.'].join('\n'), 'The site was not changed');
    }
    ctx.handle.events.emit(ctx.turn, siteOpsEvent(saved, { ai: true }));
    return done(`${said} The site's document is at revision ${String(saved.rev)}. What you add carries the AI mark until the person looks at it.`, label, { facts: { count: saved.applied.length } });
  }

  /** Where an item goes in a list: the index given, or the end. */
  const indexIn = (input: Input, length: number): number => {
    const at = int(input, 'at');
    return at === null || at < 0 || at > length ? length : at;
  };

  /** A list of children of a node, or null. */
  const childrenCount = (document: SiteDocument, id: string): number | null => {
    const found = findNode(document, id);
    if (found === null) return null;
    const children = (found.node as { children?: unknown }).children;
    return Array.isArray(children) ? children.length : null;
  };

  // ── the manifest ───────────────────────────────────────────────────────────

  const partFile = (file: string): string => join(manifestDir, file);
  const readPart = (file: string): unknown => {
    try {
      return JSON.parse(readFileSync(partFile(file), 'utf8')) as unknown;
    } catch {
      return null;
    }
  };
  const errorsNow = (): Set<string> =>
    new Set(
      checkApp(deps.root, appKey, { version: deps.version })
        .findings.filter((finding) => finding.level === 'error')
        .map((finding) => `${finding.file} · ${finding.path === '' ? '' : `${finding.path} · `}${finding.message}`),
    );
  /**
   * Write part files, then check the app: a write that leaves an error the app did not have before is put back,
   * byte for byte, and the errors are the answer. Null when it was kept.
   */
  function writeChecked(files: Record<string, unknown>): string[] | null {
    const before = errorsNow();
    const kept = new Map<string, Buffer | null>();
    for (const [file, value] of Object.entries(files)) {
      const path = partFile(file);
      kept.set(path, existsSync(path) ? readFileSync(path) : null);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, json(value));
    }
    const added = [...errorsNow()].filter((error) => !before.has(error));
    if (added.length === 0) return null;
    for (const [path, bytes] of kept) {
      if (bytes === null) rmSync(path, { force: true });
      else writeFileSync(path, bytes);
    }
    return added.slice(0, PROBLEMS_SAID);
  }
  const notKept = (errors: string[], label: string): ToolOutcome => refused(`Not written: the app would not check.\n${errors.map((error) => `- ${error}`).join('\n')}\nNothing of this call was kept. Fix it and call again.`, label);
  const MANIFEST_SAID = 'It is applied with the rest when the turn ends, or now with apply_app.';

  /** app.json with its floor raised to `floor` where it is lower: what a part of a newer release needs. */
  function withFloor(floor: string): Record<string, unknown> | null {
    const app = readPart('app.json');
    if (!isRecord(app)) return null;
    const compatibility = isRecord(app['compatibility']) ? app['compatibility'] : {};
    const now = typeof compatibility['minAdminiumVersion'] === 'string' ? compatibility['minAdminiumVersion'] : null;
    if (now !== null && compareSemver(now, floor) >= 0) return null;
    return { ...app, compatibility: { ...compatibility, minAdminiumVersion: floor } };
  }

  const TABLE_REF = /^[a-z][a-z0-9_]{0,62}$/;
  const tableFile = (ref: string): string => `tables/${ref}.json`;
  const label = (value: unknown): unknown => (typeof value === 'string' ? { 'en-US': value } : value);
  /** A table's file, or null. */
  const tableOf = (ref: string): Record<string, unknown> | null => {
    if (!TABLE_REF.test(ref)) return null;
    const table = readPart(tableFile(ref));
    return isRecord(table) ? table : null;
  };
  const columnsOf = (table: Record<string, unknown>): Record<string, unknown>[] => (Array.isArray(table['columns']) ? table['columns'].filter(isRecord) : []);
  /** What a person reads for a label: its English, else the ref. */
  const wordsOf = (value: unknown, ref: string): string => (isRecord(value) && typeof value['en-US'] === 'string' ? value['en-US'] : typeof value === 'string' ? value : ref);

  /** The app's public entries, as access.json holds them. */
  const accessOf = (): { file: Record<string, unknown>; entries: Record<string, unknown>[] } => {
    const file = readPart('access.json');
    const holder = isRecord(file) ? file : {};
    return { file: holder, entries: Array.isArray(holder['publicAccess']) ? holder['publicAccess'].filter(isRecord) : [] };
  };
  /** The site entry of a table: what a data element names by the table's ref. */
  const siteEntryOf = (table: string): Record<string, unknown> | null => accessOf().entries.find((entry) => entry['key'] === SITE_KEY && entry['table'] === table) ?? null;

  // ── the tools ──────────────────────────────────────────────────────────────

  const NODE = 'An element as the format writes it: an "id" of your own, its "kind" and its keys; its words as word keys, given in "words".';
  /** Each part with its settings in brief, for place_part: what each holds, a needed one marked "*". */
  const PARTS = SITE_PART_NAMES.map((part) => {
    const spec = PART_SPECS[part];
    const groups = new Map<string, string[]>();
    for (const [key, setting] of Object.entries(spec.settings)) {
      const what = setting.kind === 'choice' ? setting.values.join('|') : PART_SETTING_BRIEF[setting.kind];
      groups.set(what, [...(groups.get(what) ?? []), `${key}${spec.required.includes(key) ? '*' : ''}`]);
    }
    return `${part}: ${[...groups].map(([what, keys]) => `${keys.join(', ')} (${what})`).join('; ')}`;
  }).join('. ');
  const WORDS = { type: 'object', description: 'Word key → text in the site\'s language (or "language"); null takes it away.', additionalProperties: true };

  const tools: DesignerTool[] = [
    {
      name: 'add_page',
      description:
        'Add a page to the site: "id" (small letters), "address" (after the site\'s root: "menu"), "title" and "description" in words (they become the page\'s word keys), "sections" (sections as the format writes them, optional) and their "words". "at": its place among the pages.',
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string' }, address: { type: 'string' }, title: { type: 'string' }, description: { type: 'string' }, at: { type: 'integer', minimum: 0 }, sections: { type: 'array', items: { type: 'object' } }, words: WORDS, language: { type: 'string' } },
        required: ['id', 'address', 'title', 'description'],
        additionalProperties: false,
      },
      running: () => 'Adding a page',
      subject: (input) => str(input, 'id') ?? undefined,
      run: async (input, ctx) => {
        const document = read();
        if (!('pages' in document)) return document;
        const id = str(input, 'id') ?? '';
        const words = wordOps(document, { ...(isRecord(input['words']) ? input['words'] : {}), [`page.${id}.title`]: str(input, 'title') ?? '', [`page.${id}.description`]: str(input, 'description') ?? '' }, input['language']);
        if ('problem' in words) return refused(words.problem, 'No page added');
        const sections = Array.isArray(input['sections']) ? input['sections'] : [];
        const page = { id, address: str(input, 'address') ?? '', title: `page.${id}.title`, description: `page.${id}.description`, sections };
        return change(ctx, document, [...words.ops, { op: 'insert', into: { pages: true }, index: indexIn(input, document.pages.length), item: page as never }], `Added the page ${id}`, `Added the page "${id}".`);
      },
    },
    {
      name: 'add_section',
      description: `Add a section to a page ("page": its id; "at": its place, else the end), or make it the site's "place": "header" or "footer" (it replaces the one there). "section": ${NODE} Its kind is "section", with "children". A part in it is {"id", "kind": "part", "part", "settings"}, settings as place_part lists; a button's look: ${SITE_BUTTON_LOOKS.join(', ')}.`,
      inputSchema: {
        type: 'object',
        properties: { page: { type: 'string' }, place: { type: 'string', enum: ['header', 'footer'] }, at: { type: 'integer', minimum: 0 }, section: { type: 'object' }, words: WORDS, language: { type: 'string' } },
        required: ['section'],
        additionalProperties: false,
      },
      running: () => 'Adding a section',
      run: async (input, ctx) => {
        const document = read();
        if (!('pages' in document)) return document;
        const section = input['section'];
        if (!isRecord(section) || section['kind'] !== 'section' || typeof section['id'] !== 'string') return refused('Give "section": an object with "id", "kind": "section" and "children".', 'No section added');
        const words = wordOps(document, input['words'], input['language']);
        if ('problem' in words) return refused(words.problem, 'No section added');
        const place = str(input, 'place');
        if (place === 'header' || place === 'footer') return change(ctx, document, [...words.ops, { op: 'set', target: { site: true }, key: place, value: section }], `Set the site's ${place}`, `The site's ${place} is the section "${section['id']}".`);
        const pageId = str(input, 'page') ?? '';
        const page = document.pages.find((one) => one.id === pageId);
        if (page === undefined) return refused(`There is no page "${pageId.slice(0, 40)}". The pages: ${document.pages.map((one) => one.id).join(', ')}.`, 'No section added');
        return change(ctx, document, [...words.ops, { op: 'insert', into: { page: page.id }, index: indexIn(input, page.sections.length), item: section as never }], `Added a section to ${page.id}`, `Added the section "${section['id']}" to "${page.id}".`);
      },
    },
    {
      name: 'set_element',
      description: `Change an element's keys, or add an element inside a section or container (a section itself: add_section). To change: "id" (an element's id; or "page" for a page's own keys) and "set": key → value, null takes the key away (style, look, level, link, picture…; never "id", "kind" or "children"). To add: "element" (${NODE}) and "into" (its section or container's id), at "at"; no "id". "words" for its words.`,
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string' }, page: { type: 'string' }, set: { type: 'object' }, element: { type: 'object' }, into: { type: 'string' }, at: { type: 'integer', minimum: 0 }, words: WORDS, language: { type: 'string' } },
        additionalProperties: false,
      },
      running: () => 'Changing the site',
      subject: (input) => str(input, 'id') ?? str(input, 'into') ?? undefined,
      run: async (input, ctx) => {
        const document = read();
        if (!('pages' in document)) return document;
        const words = wordOps(document, input['words'], input['language']);
        if ('problem' in words) return refused(words.problem, 'The site was not changed');
        const element = input['element'];
        if (isRecord(element)) {
          if (typeof element['id'] !== 'string' || typeof element['kind'] !== 'string') return refused('Give the "element" an "id" and a "kind".', 'Nothing added');
          if (element['kind'] === 'section') return refused(`"${element['id'].slice(0, 40)}" is a section: add_section puts a section on a page (or makes it the header or footer). set_element adds only elements inside a section or another container.`, 'Nothing added');
          const into = str(input, 'into');
          if (into === null) {
            const id = str(input, 'id');
            return refused(
              id === null
                ? 'Give "into": the id of the section or container the element goes in.'
                : `"id" ("${id.slice(0, 40)}") names an element to change with "set", and "element" ("${element['id'].slice(0, 40)}") is one to add: give one of them. To add it, give "into" (the id of the section or container it goes in) and no "id"; to change "${id.slice(0, 40)}", give "set" and no "element".`,
              'Nothing added',
            );
          }
          const found = findNode(document, into);
          if (found === null) return refused(`There is no "${into.slice(0, 40)}" on the site: give "into" as the id of a section or container it has.`, 'Nothing added');
          const count = childrenCount(document, into);
          if (count === null) return refused(`"${into.slice(0, 40)}" is a ${found.node.kind}, which holds no elements: give "into" as the id of a section or another container.`, 'Nothing added');
          return change(ctx, document, [...words.ops, { op: 'insert', into: { node: into }, index: indexIn(input, count), item: element as never }], `Added ${element['id']}`, `Added the ${element['kind']} "${element['id']}" to "${into}".`);
        }
        const set = isRecord(input['set']) ? input['set'] : {};
        const page = str(input, 'page');
        const id = str(input, 'id');
        const target = page !== null ? { page } : id !== null ? { node: id } : null;
        if (target === null) return words.ops.length > 0 ? change(ctx, document, words.ops, 'Changed words', 'Changed the words.') : refused('Give "id" and "set" to change an element, or "element" and "into" to add one.', 'The site was not changed');
        const ops: SiteOp[] = Object.entries(set).map(([key, value]) => (value === null ? { op: 'set', target, key } : { op: 'set', target, key, value }));
        return change(ctx, document, [...words.ops, ...ops], `Changed ${page ?? id ?? ''}`, `Changed ${Object.keys(set).length} key(s) of "${page ?? id ?? ''}".`);
      },
    },
    {
      name: 'move_element',
      description: 'Move an element ("id") into a container ("into": its id), or a section to a page ("page"), at "at" (counted after it is taken out). A page itself moves with "page" alone and "at".',
      inputSchema: { type: 'object', properties: { id: { type: 'string' }, into: { type: 'string' }, page: { type: 'string' }, at: { type: 'integer', minimum: 0 } }, required: ['at'], additionalProperties: false },
      running: () => 'Moving a part of the site',
      subject: (input) => str(input, 'id') ?? str(input, 'page') ?? undefined,
      run: async (input, ctx) => {
        const document = read();
        if (!('pages' in document)) return document;
        const id = str(input, 'id');
        const into = str(input, 'into');
        const page = str(input, 'page');
        const at = int(input, 'at') ?? 0;
        if (id === null && page !== null) return change(ctx, document, [{ op: 'move', target: { page }, into: { pages: true }, index: at }], `Moved the page ${page}`, `Moved the page "${page}".`);
        if (id === null || (into === null) === (page === null)) return refused('Give "id" and either "into" (a container) or "page" (for a section).', 'Nothing moved');
        return change(ctx, document, [{ op: 'move', target: { node: id }, into: into !== null ? { node: into } : { page: page as string }, index: at }], `Moved ${id}`, `Moved "${id}".`);
      },
    },
    {
      name: 'remove_element',
      description: 'Take an element or a section away ("id"), with all it holds; or a page ("page"). The site\'s header and footer are changed, never removed.',
      inputSchema: { type: 'object', properties: { id: { type: 'string' }, page: { type: 'string' } }, additionalProperties: false },
      running: () => 'Taking a part of the site away',
      subject: (input) => str(input, 'id') ?? str(input, 'page') ?? undefined,
      run: async (input, ctx) => {
        const document = read();
        if (!('pages' in document)) return document;
        const id = str(input, 'id');
        const page = str(input, 'page');
        if ((id === null) === (page === null)) return refused('Give "id" (an element or section) or "page".', 'Nothing taken away');
        return change(ctx, document, [{ op: 'remove', target: id !== null ? { node: id } : { page: page as string } }], `Took away ${id ?? page ?? ''}`, `Took away "${id ?? page ?? ''}".`);
      },
    },
    {
      name: 'set_words',
      description: 'Write the site\'s words, all in ONE call: "words" maps a word key to its text (or runs of text, or null to take it away), in the site\'s language or the one "language" names.',
      inputSchema: { type: 'object', properties: { words: WORDS, language: { type: 'string' } }, required: ['words'], additionalProperties: false },
      running: () => 'Writing the site’s words',
      run: async (input, ctx) => {
        const document = read();
        if (!('pages' in document)) return document;
        const words = wordOps(document, input['words'], input['language']);
        if ('problem' in words) return refused(words.problem, 'No words written');
        return change(ctx, document, words.ops, `Wrote ${String(words.ops.length)} words`, `Wrote ${String(words.ops.length)} word(s).`);
      },
    },
    {
      name: 'bind_rows',
      description:
        'Show a table\'s rows through its site entry ("entry": the table\'s ref; set_access_entry makes one). "kind": rows (a list), row (the one whose id ends the page\'s address), groups or board (by the column "by"). "children" draw each row: {"kind": "field", "column"} shows a column the entry selects. To change one, give its "id" and what changes. "empty": the words when there are none.',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          kind: { type: 'string', enum: ['rows', 'row', 'groups', 'board'] },
          entry: { type: 'string' },
          by: { type: 'string' },
          limit: { type: 'integer', minimum: 1 },
          empty: { type: 'string' },
          children: { type: 'array', items: { type: 'object' } },
          into: { type: 'string' },
          at: { type: 'integer', minimum: 0 },
          words: WORDS,
          language: { type: 'string' },
        },
        required: ['id', 'entry'],
        additionalProperties: false,
      },
      running: () => 'Showing rows on the site',
      subject: (input) => str(input, 'entry') ?? undefined,
      run: async (input, ctx) => {
        const document = read();
        if (!('pages' in document)) return document;
        const id = str(input, 'id') ?? '';
        const table = str(input, 'entry') ?? '';
        const entry = siteEntryOf(table);
        if (entry === null) return refused(`"${table.slice(0, 40)}" has no site entry, so the site can show none of its rows. Call set_access_entry for it first: the person is asked.`, 'No rows shown');
        const select = new Set(strings(entry['select']));
        const by = str(input, 'by');
        const children = Array.isArray(input['children']) ? input['children'] : null;
        // Every column it draws is one the entry shows: a field of another column would stay empty for every visitor.
        const drawn: string[] = [];
        const walk = (value: unknown): void => {
          if (Array.isArray(value)) value.forEach(walk);
          else if (isRecord(value)) {
            if (value['kind'] === 'field' && typeof value['column'] === 'string') drawn.push(value['column']);
            walk(value['children']);
          }
        };
        walk(children);
        const unseen = [...new Set([...drawn, ...(by === null ? [] : [by])])].filter((column) => !select.has(column));
        if (unseen.length > 0) return refused(`The site entry of ${table} does not show ${unseen.join(', ')}. It shows: ${[...select].join(', ')}. Draw only those, or widen the entry with set_access_entry (the person is asked).`, 'No rows shown');
        const words = wordOps(document, { ...(isRecord(input['words']) ? input['words'] : {}), ...(str(input, 'empty') === null ? {} : { [`${id}.empty`]: str(input, 'empty') }) }, input['language']);
        if ('problem' in words) return refused(words.problem, 'No rows shown');
        const found = findNode(document, id);
        const kind = str(input, 'kind');
        const keys: Record<string, unknown> = { entry: table, ...(by === null ? {} : { by }), ...(int(input, 'limit') === null ? {} : { limit: int(input, 'limit') }), ...(str(input, 'empty') === null ? {} : { empty: `${id}.empty` }) };
        if (found !== null) {
          if (!['rows', 'row', 'groups', 'board'].includes(found.node.kind)) return refused(`"${id}" is a ${found.node.kind}, not rows: give a new id to add rows.`, 'No rows shown');
          const ops: SiteOp[] = [...words.ops, ...Object.entries(keys).map(([key, value]): SiteOp => ({ op: 'set', target: { node: id }, key, value }))];
          if (children !== null) ops.push(...(found.node as { children: { id: string }[] }).children.map((child): SiteOp => ({ op: 'remove', target: { node: child.id } })), ...children.map((child, index): SiteOp => ({ op: 'insert', into: { node: id }, index, item: child as never })));
          return change(ctx, document, ops, `Changed the rows ${id}`, `"${id}" shows ${table} through its site entry.`);
        }
        const into = str(input, 'into') ?? '';
        const count = childrenCount(document, into);
        if (count === null) return refused(`Give "into": the id of the section or container the rows go in.`, 'No rows shown');
        if (kind === null) return refused('Give "kind": rows, row, groups or board.', 'No rows shown');
        const item = { id, kind, ...keys, children: children ?? [] };
        return change(ctx, document, [...words.ops, { op: 'insert', into: { node: into }, index: indexIn(input, count), item: item as never }], `Showed ${table} on the site`, `"${id}" shows ${table} through its site entry.`);
      },
    },
    {
      name: 'place_part',
      description: `Place one of Adminium's own parts ("part") with its "settings", as an element "id" into "into" (a section or container) at "at"; or change the settings of one already there ("id"). Word keys given in "words" (a booking request's labels: booking.<setting>). The parts and their settings (* needed): ${PARTS}.`,
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string' }, part: { type: 'string', enum: [...SITE_PART_NAMES] }, settings: { type: 'object' }, into: { type: 'string' }, at: { type: 'integer', minimum: 0 }, words: WORDS, language: { type: 'string' } },
        required: ['id', 'settings'],
        additionalProperties: false,
      },
      running: () => 'Placing a part',
      subject: (input) => str(input, 'part') ?? undefined,
      run: async (input, ctx) => {
        const document = read();
        if (!('pages' in document)) return document;
        const id = str(input, 'id') ?? '';
        const settings = isRecord(input['settings']) ? input['settings'] : {};
        const words = wordOps(document, input['words'], input['language']);
        if ('problem' in words) return refused(words.problem, 'No part placed');
        const found = findNode(document, id);
        const part = found !== null && found.node.kind === 'part' ? found.node.part : (str(input, 'part') ?? '');
        // A booking request's fields say what they ask: each one drawn has its label, given now when the site has none yet.
        if (part === 'booking-request') {
          const given = new Set(words.ops.flatMap((op) => (op.op === 'word' && op.value !== null ? [op.key] : [])));
          const lang = typeof input['language'] === 'string' ? input['language'] : document.defaultLanguage;
          const own = document.words[lang] ?? {};
          const bare = bookingLabelKeys(settings).filter((key) => !given.has(key) && (own[key] === undefined || plainText(own[key]).trim() === ''));
          if (bare.length > 0) return refused(`A booking request's fields each need a label a visitor reads (and a screen reader says): give ${bare.join(', ')} in "words", e.g. {"booking.name": "Your name"}. Nothing was placed.`, 'No part placed');
        }
        if (found !== null) {
          if (found.node.kind !== 'part') return refused(`"${id}" is a ${found.node.kind}, not a part: give a new id.`, 'No part placed');
          return change(ctx, document, [...words.ops, { op: 'set', target: { node: id }, key: 'settings', value: settings }], `Changed the part ${id}`, `Changed the settings of "${id}".`);
        }
        if (!(SITE_PART_NAMES as readonly string[]).includes(part)) return refused(`Give "part": one of ${SITE_PART_NAMES.join(', ')}.`, 'No part placed');
        const into = str(input, 'into') ?? '';
        const count = childrenCount(document, into);
        if (count === null) return refused('Give "into": the id of the section or container the part goes in.', 'No part placed');
        const missing = PART_SPECS[part as SitePartName].required.filter((key) => settings[key] === undefined);
        if (missing.length > 0) return refused(`${part} needs the settings ${missing.join(', ')}. It takes ${partSettingsInWords(part as SitePartName)}.`, 'No part placed');
        return change(ctx, document, [...words.ops, { op: 'insert', into: { node: into }, index: indexIn(input, count), item: { id, kind: 'part', part, settings } as never }], `Placed ${part}`, `Placed ${part} as "${id}".`);
      },
    },
    {
      name: 'set_theme',
      description:
        'Change the site\'s look, only what is given: "colors" ({"light": {token: "#rrggbb"}, "dark": {…}} by the theme\'s colour names), "fonts" ({"heading", "body"}: a face the theme carries, see use_font, or system-sans, system-serif, system-mono), "radius" (none, s, m, l, full), "shadow" (none, soft, lifted), "density" and "scale" (s, m, l).',
      inputSchema: {
        type: 'object',
        properties: { colors: { type: 'object' }, fonts: { type: 'object' }, radius: { type: 'string' }, shadow: { type: 'string' }, density: { type: 'string' }, scale: { type: 'string' } },
        additionalProperties: false,
      },
      running: () => 'Changing the site’s look',
      run: async (input, ctx) => {
        const document = read();
        if (!('pages' in document)) return document;
        const now = document.theme;
        if (now === undefined) return refused('The site has no theme to change.', 'The look was not changed');
        const colors = isRecord(input['colors']) ? input['colors'] : {};
        const light = isRecord(colors['light']) ? colors['light'] : {};
        const dark = isRecord(colors['dark']) ? colors['dark'] : null;
        const fonts = isRecord(input['fonts']) ? input['fonts'] : {};
        // A dark scheme the site has not had yet starts from the light one as this call leaves it.
        const lightNext = { ...now.colors.light, ...(light as Partial<SiteTheme['colors']['light']>) };
        const theme: SiteTheme = {
          ...now,
          colors: {
            light: lightNext,
            ...(dark === null ? (now.colors.dark === undefined ? {} : { dark: now.colors.dark }) : { dark: { ...(now.colors.dark ?? lightNext), ...(dark as Partial<SiteTheme['colors']['light']>) } }),
          },
          fonts: { ...now.fonts, ...(typeof fonts['heading'] === 'string' ? { heading: fonts['heading'] } : {}), ...(typeof fonts['body'] === 'string' ? { body: fonts['body'] } : {}) },
          ...(['radius', 'shadow', 'density', 'scale'] as const).reduce((out, key) => (typeof input[key] === 'string' ? { ...out, [key]: input[key] } : out), {}),
        };
        return change(ctx, document, [{ op: 'set', target: { site: true }, key: 'theme', value: theme }], 'Changed the site’s look', 'Changed the theme.');
      },
    },
    {
      name: 'use_font',
      description:
        'Carry a .woff2 the person attached (its id is in their message) with the site: "family" (its name), "weight" (400 left out), "italic", and "use" (heading or body) to use it now. Only a font under the SIL Open Font Licence, or their own.',
      inputSchema: {
        type: 'object',
        properties: {
          attachment: { type: 'string', description: 'The attachment id, e.g. att_…' },
          family: { type: 'string' },
          weight: { type: 'integer', enum: [100, 200, 300, 400, 500, 600, 700, 800, 900] },
          italic: { type: 'boolean' },
          use: { type: 'string', enum: ['heading', 'body'] },
        },
        required: ['attachment', 'family'],
        additionalProperties: false,
      },
      running: () => 'Adding the font',
      run: async (input, ctx) => {
        const none = (content: string): ToolOutcome => refused(content, 'Font not added');
        const document = read();
        if (!('pages' in document)) return document;
        const theme = document.theme;
        if (theme === undefined) return none('The site has no theme to add a font to.');
        const id = str(input, 'attachment') ?? '';
        const entry = deps.attachments?.find(ctx.session.id, id) ?? null;
        if (entry === null) return { ...none('There is no such attachment in this session. Its id is in the message it came with.'), miss: true };
        const bytes = entry.kind === 'font' ? (deps.attachments?.read(ctx.session.id, id) ?? null) : null;
        // By its bytes, whatever the list calls it: only a font is ever written under site/fonts/.
        if (bytes === null || !isWoff2(bytes)) return none('That attachment is not a font file (.woff2).');
        if (bytes.length > SITE_FONT_MAX_BYTES) return none(`A site's font file is at most ${String(SITE_FONT_MAX_BYTES / 1024 / 1024)} MB.`);
        const family = (str(input, 'family') ?? '').replace(/\s+/g, ' ').trim();
        if (!/^[A-Za-z0-9]+(?: [A-Za-z0-9]+)*$/.test(family) || family.length > 40) return none('Give "family" as the font’s name in plain words: letters, digits and single spaces, 40 at most.');
        const weight = int(input, 'weight') ?? 400;
        if (weight < 100 || weight > 900 || weight % 100 !== 0) return none('Give "weight" as one of 100, 200, … 900, or leave it out.');
        const italic = input['italic'] === true;
        const faces = theme.fonts.faces.map((face) => ({ ...face, weights: [...face.weights] }));
        const face = faces.find((one) => one.family.toLowerCase() === family.toLowerCase());
        if (face === undefined) {
          if (faces.length >= SITE_CAPS.faces) return none(`The site carries ${String(SITE_CAPS.faces)} faces, which is the most it may.`);
          faces.push({ family, weights: [weight], ...(italic ? { italic: true as const } : {}) });
        } else {
          if (!face.weights.includes(weight)) face.weights = [...face.weights, weight].sort((a, b) => a - b);
          if (italic) face.italic = true;
        }
        const named = face?.family ?? family;
        // The name the site door serves a face by, of the server's making: the person's file name is a label, never a path.
        const file = fontFileOf(named, weight, italic);
        const folder = join(dir, SITE_FOLDER, SITE_FONTS_FOLDER);
        mkdirSync(folder, { recursive: true });
        const target = join(folder, file);
        const before = existsSync(target) ? readFileSync(target) : null;
        writeFileSync(target, bytes);
        const use = str(input, 'use');
        const fonts = { faces, heading: use === 'heading' ? named : theme.fonts.heading, body: use === 'body' ? named : theme.fonts.body };
        const said = change(ctx, document, [{ op: 'set', target: { site: true }, key: 'theme', value: { ...theme, fonts } }], `Added the font ${named}`, `"${named}" (${String(weight)}${italic ? ' italic' : ''}) is carried with the site in site/fonts/${file}${use === null ? '' : ` and used for its ${use}`}.`);
        if (said.isError === true) {
          if (before === null) rmSync(target, { force: true });
          else writeFileSync(target, before);
        }
        return said;
      },
    },
    {
      name: 'add_table',
      description:
        'Add a table to the site\'s app: "ref" (small letters and _), "label" and "labelPlural" (the person\'s words), "keyField" (the column naming a row), "columns" as tables/*.json writes them ({"ref", "type", …}); an "id" key is added. The site shows it only through set_access_entry.',
      inputSchema: {
        type: 'object',
        properties: { ref: { type: 'string' }, label: { type: 'string' }, labelPlural: { type: 'string' }, keyField: { type: 'string' }, columns: { type: 'array', minItems: 1, items: { type: 'object' } } },
        required: ['ref', 'label', 'columns'],
        additionalProperties: false,
      },
      running: () => 'Adding a table',
      subject: (input) => str(input, 'ref') ?? undefined,
      run: async (input) => {
        const ref = str(input, 'ref') ?? '';
        if (!TABLE_REF.test(ref)) return refused('Give "ref": small letters, digits and _, starting with a letter.', 'No table added');
        if (existsSync(partFile(tableFile(ref)))) return refused(`The table ${ref} is there already: change it with set_columns.`, 'No table added');
        const columns = (input['columns'] as unknown[]).filter(isRecord);
        const withKey = columns.some((column) => column['role'] === 'pk') ? columns : [{ ref: 'id', type: 'int', role: 'pk' }, ...columns];
        const table = {
          ref,
          label: label(input['label']),
          ...(str(input, 'labelPlural') === null ? {} : { labelPlural: label(input['labelPlural']) }),
          ...(str(input, 'keyField') === null ? {} : { keyField: str(input, 'keyField') }),
          columns: withKey,
        };
        const errors = writeChecked({ [tableFile(ref)]: table });
        if (errors !== null) return notKept(errors, 'No table added');
        return done(`Added the table ${ref} (manifest/${tableFile(ref)}). ${MANIFEST_SAID}`, `Added the table ${ref}`);
      },
    },
    {
      name: 'set_columns',
      description: 'Change a table\'s columns: "table" (its ref), "columns" (each added, or put in place of the one with its "ref") and "remove" (refs of columns to take away; one that holds data is asked about when it is applied).',
      inputSchema: {
        type: 'object',
        properties: { table: { type: 'string' }, columns: { type: 'array', items: { type: 'object' } }, remove: { type: 'array', items: { type: 'string' } } },
        required: ['table'],
        additionalProperties: false,
      },
      running: () => 'Changing a table',
      subject: (input) => str(input, 'table') ?? undefined,
      run: async (input) => {
        const ref = str(input, 'table') ?? '';
        const table = tableOf(ref);
        if (table === null) return refused(`There is no table "${ref.slice(0, 40)}" in this site's app.`, 'No columns changed');
        const given = Array.isArray(input['columns']) ? input['columns'].filter(isRecord) : [];
        const remove = new Set(strings(input['remove']));
        const columns = columnsOf(table)
          .filter((column) => !remove.has(String(column['ref'])))
          .map((column) => given.find((one) => one['ref'] === column['ref']) ?? column);
        for (const column of given) if (!columns.some((one) => one['ref'] === column['ref'])) columns.push(column);
        const errors = writeChecked({ [tableFile(ref)]: { ...table, columns } });
        if (errors !== null) return notKept(errors, 'No columns changed');
        return done(`Changed the columns of ${ref}. ${MANIFEST_SAID}`, `Changed the table ${ref}`);
      },
    },
    {
      name: 'add_setting',
      description:
        'Add a setting the person fills in Studio, or change the one with its "key" (snake_case): "type", "label" and "help" in their words, "default", "enum" for a choice. Parts and links read it by key (an address, opening hours, a phone number).',
      inputSchema: {
        type: 'object',
        properties: {
          key: { type: 'string' },
          type: { type: 'string', enum: ['string', 'number', 'boolean', 'enum'] },
          label: { type: 'string' },
          help: { type: 'string' },
          default: {},
          enum: { type: 'array', items: { type: 'string' } },
          required: { type: 'boolean' },
        },
        required: ['key', 'type'],
        additionalProperties: false,
      },
      running: () => 'Adding a setting',
      subject: (input) => str(input, 'key') ?? undefined,
      run: async (input) => {
        const key = str(input, 'key') ?? '';
        const setting = {
          key,
          type: input['type'],
          // A setting's words are a message with a key, as the manifest has them; Studio shows the fallback.
          ...(str(input, 'label') === null ? {} : { label: { key: `settings.${key}.label`, fallback: str(input, 'label') } }),
          ...(str(input, 'help') === null ? {} : { help: { key: `settings.${key}.help`, fallback: str(input, 'help') } }),
          ...(input['default'] === undefined ? {} : { default: input['default'] }),
          ...(input['type'] === 'enum' ? { enum: strings(input['enum']) } : {}),
          ...(input['required'] === true ? { required: true } : {}),
        };
        const now = readPart('settings.json');
        const list = Array.isArray(now) ? now.filter(isRecord) : [];
        const at = list.findIndex((one) => one['key'] === key);
        const next = at < 0 ? [...list, setting] : list.map((one, i) => (i === at ? setting : one));
        const errors = writeChecked({ 'settings.json': next });
        if (errors !== null) return notKept(errors, 'No setting added');
        return done(`${at < 0 ? 'Added' : 'Changed'} the setting ${key}. ${MANIFEST_SAID}`, `${at < 0 ? 'Added' : 'Changed'} the setting ${key}`);
      },
    },
    {
      name: 'add_board',
      description: 'Add a staff page showing a table\'s rows as a board, in columns by "column" (an enum of two to six steps, or a link to a table of stages): "table", "column", "title" (the page\'s name). Staff only: the site\'s board is bind_rows.',
      inputSchema: {
        type: 'object',
        properties: { table: { type: 'string' }, column: { type: 'string' }, title: { type: 'string' }, cardTitle: { type: 'string', description: 'The column a card is named by' } },
        required: ['table', 'column', 'title'],
        additionalProperties: false,
      },
      running: () => 'Adding a board',
      subject: (input) => str(input, 'table') ?? undefined,
      run: async (input) => {
        const table = str(input, 'table') ?? '';
        if (tableOf(table) === null) return refused(`There is no table "${table.slice(0, 40)}" in this site's app.`, 'No board added');
        const ref = `${appKey}-${table.replace(/_/g, '-')}-board`;
        const page = {
          ref,
          template: 'page-board',
          title: { key: `${appKey}.${table}-board`, fallback: str(input, 'title') ?? table },
          nav: { group: 'main', icon: 'square-kanban', order: 2 },
          bindings: { rows: table },
          config: { board: { column: str(input, 'column') ?? '', ...(str(input, 'cardTitle') === null ? {} : { title: str(input, 'cardTitle') }) } },
        };
        const app = withFloor(BOARD_FLOOR);
        const errors = writeChecked({ [`pages/${ref}.json`]: page, ...(app === null ? {} : { 'app.json': app }) });
        if (errors !== null) return notKept(errors, 'No board added');
        return done(`Added the staff board ${ref} on ${table}. ${MANIFEST_SAID}`, `Added a board for ${table}`);
      },
    },
    {
      name: 'set_access_entry',
      description:
        'Open a table to the site, or change what it shows: the table\'s site entry, the only way a site shows rows. "table"; "select": the columns anyone may see (never a personal one); "filters": which rows ([{"column", "op", "value"}]); "orderable", "filterable", "searchable" (one column at most): what a visitor may sort, filter and search by; "pagination": {"defaultLimit", "maxLimit"} (50 at most); "pictures": picture columns it serves. "remove": true takes the entry away. Opening a table or showing more always asks the person first, on a card of the server\'s own words.',
      inputSchema: {
        type: 'object',
        properties: {
          table: { type: 'string' },
          select: { type: 'array', items: { type: 'string' } },
          filters: { type: 'array', items: { type: 'object' } },
          orderable: { type: 'array', items: { type: 'string' } },
          filterable: { type: 'array', items: { type: 'string' } },
          searchable: { type: 'array', items: { type: 'string' } },
          pagination: { type: 'object' },
          pictures: { type: 'array', items: { type: 'string' } },
          requireSetting: { type: 'string' },
          remove: { type: 'boolean' },
        },
        required: ['table'],
        additionalProperties: false,
      },
      running: () => 'Choosing what the site shows',
      subject: (input) => str(input, 'table') ?? undefined,
      run: async (input, ctx) => {
        const ref = str(input, 'table') ?? '';
        const table = tableOf(ref);
        if (table === null) return refused(`There is no table "${ref.slice(0, 40)}" in this site's app.`, 'The site’s entry was not changed');
        const access = accessOf();
        const before = access.entries.find((entry) => entry['key'] === SITE_KEY && entry['table'] === ref) ?? null;
        const others = access.entries.filter((entry) => entry !== before);
        if (input['remove'] === true) {
          if (before === null) return done(`${ref} has no site entry: nothing to take away.`, 'Nothing to take away');
          const errors = writeChecked({ 'access.json': { ...access.file, publicAccess: others } });
          if (errors !== null) return notKept(errors, 'The site’s entry was not changed');
          return done(`The site shows nothing of ${ref} any more. Take away what drew its rows. ${MANIFEST_SAID}`, `The site no longer shows ${ref}`);
        }
        const select = strings(input['select']);
        if (select.length === 0) return refused('Give "select": the columns the site shows.', 'The site’s entry was not changed');
        const entry: Record<string, unknown> = {
          table: ref,
          key: SITE_KEY,
          methods: ['GET'],
          select,
          ...(['filters', 'orderable', 'filterable', 'searchable', 'pictures'] as const).reduce((out, key) => (Array.isArray(input[key]) ? { ...out, [key]: input[key] } : out), {}),
          ...(isRecord(input['pagination']) ? { pagination: input['pagination'] } : {}),
          ...(str(input, 'requireSetting') === null ? {} : { requireSetting: str(input, 'requireSetting') }),
        };
        // What more anyone would see: a table opened, columns added, or rows no longer kept back by the same filters.
        const shown = new Set(before === null ? [] : strings(before['select']));
        const added = select.filter((column) => !shown.has(column));
        const keptBack = (value: unknown): string[] => (Array.isArray(value) ? value.map((filter) => JSON.stringify(filter)) : []);
        const filtersBefore = keptBack(before?.['filters']);
        const filtersNow = new Set(keptBack(entry['filters']));
        const rows = before !== null && filtersBefore.some((filter) => !filtersNow.has(filter));
        if (before === null || added.length > 0 || rows) {
          const named = new Map(columnsOf(table).map((column) => [String(column['ref']), wordsOf(column['label'], String(column['ref']))]));
          const answer = await ctx.ask({
            type: 'site-reach',
            table: { ref, label: wordsOf(table['labelPlural'] ?? table['label'], ref) },
            columns: (before === null ? select : added).map((column) => ({ ref: column, label: named.get(column) ?? column })),
            opens: before === null,
            rows,
          });
          if (answer.type !== 'site-reach' || !answer.accept) {
            return { ...refused(`The person said no: the site does not show ${before === null ? ref : `more of ${ref}`}. Build without it, and do not ask again in this turn.`, 'The person kept it from the site'), facts: { outcome: 'declined' } };
          }
        }
        const at = access.entries.indexOf(before as Record<string, unknown>);
        const entries = at < 0 ? [...access.entries, entry] : access.entries.map((one, i) => (i === at ? entry : one));
        // `site` is a reserved key from its release on; under an older floor it would be an ordinary key's name.
        const app = withFloor(SITE_KEY_FLOOR);
        const errors = writeChecked({ 'access.json': { ...access.file, publicAccess: entries }, ...(app === null ? {} : { 'app.json': app }) });
        if (errors !== null) return notKept(errors, 'The site’s entry was not changed');
        return done(`The site may show ${select.join(', ')} of ${ref}: draw them with bind_rows ("entry": "${ref}"). ${MANIFEST_SAID}`, `The site shows ${ref}`, { facts: { outcome: 'added' } });
      },
    },
    {
      name: 'set_form_entry',
      description:
        'Let the site\'s forms add rows to "table": "writable" (what a visitor fills), "requires". Text stays plain (few digits, no links), but an e-mail or phone column (validation.format) takes one, so many a day.',
      inputSchema: {
        type: 'object',
        properties: { table: { type: 'string' }, writable: { type: 'array', items: { type: 'string' } }, requires: { type: 'array', items: { type: 'string' } } },
        required: ['table', 'writable'],
        additionalProperties: false,
      },
      running: () => 'Letting the site’s form write',
      subject: (input) => str(input, 'table') ?? undefined,
      run: async (input) => {
        const ref = str(input, 'table') ?? '';
        const table = tableOf(ref);
        if (table === null) return refused(`There is no table "${ref.slice(0, 40)}" in this site's app: add_table first.`, 'No form entry written');
        const made = siteFormEntry({ ref, columns: columnsOf(table) }, strings(input['writable']), strings(input['requires']));
        if (!made.ok) return refused(made.problem, 'No form entry written');
        const app = withFloor(SITE_KEY_FLOOR);
        const errors = writeChecked({ 'access.json': withFormEntry(readPart('access.json'), made.entry), ...(app === null ? {} : { 'app.json': app }) });
        if (errors !== null) return notKept(errors, 'No form entry written');
        return done(`The site's forms may add rows to ${ref}, filling ${strings(made.entry['writable']).join(', ')}: name "${ref}" as a form's or booking request's entry. ${MANIFEST_SAID}`, `The site’s forms write into ${ref}`);
      },
    },
    {
      name: 'set_sample_rows',
      description:
        '"rows" ([{column: value}]) become "table"\'s sample rows, shown until the business adds its own. Plain examples: nothing real made up.',
      inputSchema: {
        type: 'object',
        properties: { table: { type: 'string' }, rows: { type: 'array', items: { type: 'object' } } },
        required: ['table', 'rows'],
        additionalProperties: false,
      },
      running: () => 'Writing sample rows',
      subject: (input) => str(input, 'table') ?? undefined,
      run: async (input) => {
        const ref = str(input, 'table') ?? '';
        const table = tableOf(ref);
        if (table === null) return refused(`There is no table "${ref.slice(0, 40)}" in this site's app: add_table first.`, 'No sample rows written');
        const known = new Set(columnsOf(table).map((column) => String(column['ref'])));
        const rows = (Array.isArray(input['rows']) ? input['rows'] : []).filter(isRecord);
        if (rows.length > SAMPLE_ROWS_MOST) return refused(`At most ${String(SAMPLE_ROWS_MOST)} sample rows a table: give fewer.`, 'No sample rows written');
        const stray = [...new Set(rows.flatMap((row) => Object.keys(row)))].filter((column) => !known.has(column) && !column.startsWith('@'));
        if (stray.length > 0) return refused(`"${ref}" has no column ${stray.slice(0, 6).join(', ')}. Its columns: ${[...known].join(', ')}.`, 'No sample rows written');
        const file = join(dir, 'seeds', 'sample.json');
        const beforeText = existsSync(file) ? readFileSync(file, 'utf8') : null;
        let bundle: Record<string, unknown> = { format: 'adminium.sample/1', app: appKey, tables: [] };
        if (beforeText !== null) {
          try {
            const read = JSON.parse(beforeText) as unknown;
            if (isRecord(read) && Array.isArray(read['tables'])) bundle = read;
          } catch {
            return refused('seeds/sample.json does not read as JSON: tell the person; it is not written another way.', 'No sample rows written');
          }
        }
        const tables = (bundle['tables'] as unknown[]).filter(isRecord);
        const at = tables.findIndex((one) => one['ref'] === ref);
        const next = { ...bundle, tables: at < 0 ? [...tables, { ref, rows }] : tables.map((one, i) => (i === at ? { ...one, rows } : one)) };
        const text = json(next);
        const kept = beforeText === null ? null : keepSamplePictures(beforeText, text);
        const pointer = readPart('sample.json');
        const points = isRecord(pointer) && isRecord(pointer['sampleData']) && pointer['sampleData']['file'] === 'seeds/sample.json';
        // The app's own check reads the rows too: rows it does not take are put back, and the file that points at them.
        const before = errorsNow();
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, kept?.text ?? text);
        if (!points) writeFileSync(partFile('sample.json'), json({ sampleData: { file: 'seeds/sample.json' } }));
        const added = [...errorsNow()].filter((error) => !before.has(error));
        if (added.length === 0) {
          deps.reseed?.(appKey);
          return done(`${ref} has ${String(rows.length)} sample row(s) now.${kept === null ? '' : ` ${kept.said}`} The installed sample rows nobody changed are added again when the app is applied. ${MANIFEST_SAID}`, `Wrote ${String(rows.length)} sample rows of ${ref}`);
        }
        if (beforeText === null) rmSync(file, { force: true });
        else writeFileSync(file, beforeText);
        if (!points) {
          if (pointer === null) rmSync(partFile('sample.json'), { force: true });
          else writeFileSync(partFile('sample.json'), json(pointer));
        }
        return notKept(added.slice(0, PROBLEMS_SAID), 'No sample rows written');
      },
    },
    {
      name: 'check_site',
      description:
        'The site\'s verdict from its files now: what must be fixed before it can be published (missing words or labels, data the app lacks) and what is worth fixing (pictures, faint colours, empty sections), with what the canvas last saw. Call it before you say the site is done.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      running: () => 'Checking the site',
      run: async (_input, ctx) => {
        const verdict = checkSite(deps.root, appKey, { version: deps.version });
        const rendered = siteRenderedInWords((deps.rendered ?? siteRenderedReports).get(ctx.session.id), verdict.rev ?? -1);
        const n = verdict.blocking.length;
        return done(verdictInWords(verdict, rendered), n === 0 ? 'The site checks' : `${String(n)} thing${n === 1 ? '' : 's'} to fix on the site`, { facts: { count: n } });
      },
    },
  ];
  return gateTools(tools);
}

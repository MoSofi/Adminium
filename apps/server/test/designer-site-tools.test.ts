// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A site session's typed tools, one by one: each does what it says, and
 * refuses what it can't take with words the model can act on, writing
 * nothing then.
 *
 *  - the document: add_page, set_element, move_element, place_part,
 *    set_theme, and use_font (a face the person attached, into site/fonts/);
 *  - the manifest: add_setting, set_columns, add_board, each a part file
 *    kept only when the app still checks, and the three applied together on
 *    every engine.
 *
 * Saving, the AI mark, the consent card and bind_rows are in
 * `designer-site-save.test.ts`.
 */
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { SITE_KEY_FLOOR } from '@adminium/manifest';
import { appTablesRepo } from '@adminium/meta';
import { findNode, SITE_CAPS, type SiteDocument } from '@adminium/site';
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest';

import { createAttachments, type Attachments } from '../src/designer/attachments.js';
import { createEventLog, type DesignerEvent } from '../src/designer/events.js';
import type { DesignerSession } from '../src/designer/session-store.js';
import { MESSAGES_TABLE, writeBlankSite } from '../src/designer/site/blank.js';
import { readWorkingSite } from '../src/designer/site/save.js';
import { createSiteTools } from '../src/designer/site/tools.js';
import type { DesignerTool, ToolContext } from '../src/designer/tool-types.js';
import { useSites } from '../src/sites/document.js';
import { APP_VERSION } from '../src/version.js';
import { tempProject } from './app-project-helpers.js';
import { META_ENGINES } from './meta-dialects.js';
import { applyProject, projectOn } from './site-apply.helpers.js';

const KEY = 'rosa-flowers';
const SESSION = 'ds_000000000000000000000001';
const WOFF2 = Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(60, 1)]);

function sitesOn(): void {
  useSites(true);
  onTestFinished(() => {
    useSites(false);
  });
}

/** The tools of a site session on the project at `root`, and what they told the canvas. */
function harness(root: string, opts: { attachments?: Attachments; version?: string } = {}) {
  const events: DesignerEvent[] = [];
  const signal = new AbortController().signal;
  const ask = async () => ({ type: 'site-reach' as const, accept: false });
  const session = { id: SESSION, kind: 'site', appKey: KEY } as DesignerSession;
  const ctx: ToolContext = { session, turn: 1, signal, ask, handle: { turn: 1, by: { id: null, label: 'x' }, signal, ask, events: createEventLog({ lastSeq: 0, append: (event) => events.push(event), publish: () => undefined }) } as never };
  // As the release that reserves the site's key, as the save test does: an app may not ask for a release ahead of the one checking it.
  const tools = createSiteTools({ root, version: opts.version ?? SITE_KEY_FLOOR, ...(opts.attachments === undefined ? {} : { attachments: opts.attachments }) }, KEY);
  const call = (name: string, input: Record<string, unknown>) => (tools.find((tool) => tool.name === name) as DesignerTool).run(input, ctx);
  const told = () => events.filter((event) => event.kind === 'site-ops');
  return { call, told };
}

let root: string;
beforeEach(() => {
  root = tempProject('adminium-site-tools-');
  writeBlankSite(root, { key: KEY, name: 'Rosa', version: APP_VERSION });
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const working = (): SiteDocument => {
  const read = readWorkingSite(root, KEY);
  if (!read.ok) throw new Error(read.message);
  return read.document;
};
const siteBytes = () => readFileSync(join(root, 'apps', KEY, 'site', 'site.json'), 'utf8');
const node = (id: string) => findNode(working(), id)?.node as (Record<string, unknown> & { id: string; children?: { id: string }[] }) | undefined;
const part = (file: string) => join(root, 'apps', KEY, 'manifest', file);
const json = (file: string): unknown => JSON.parse(readFileSync(part(file), 'utf8'));

/** A call that must be refused with words like `said`, leaving the site's document as it was. */
async function refuses(call: Promise<{ isError?: boolean; content: string }>, said: RegExp | string, before: string): Promise<void> {
  const outcome = await call;
  expect(outcome.isError, outcome.content).toBe(true);
  if (typeof said === 'string') expect(outcome.content).toContain(said);
  else expect(outcome.content).toMatch(said);
  expect(siteBytes()).toBe(before);
}

// ── the document ─────────────────────────────────────────────────────────────

describe('add_page', () => {
  it('adds a page at its place, its title and description as its words, told to the canvas', async () => {
    sitesOn();
    const { call, told } = harness(root);
    const added = await call('add_page', { id: 'menu', address: 'menu', title: 'Menu', description: 'What we cook this week.', at: 0 });
    expect(added.isError, added.content).toBeUndefined();
    const document = working();
    expect(document.pages.map((page) => page.id)).toEqual(['menu', 'home']);
    expect(document.pages[0]).toMatchObject({ address: 'menu', title: 'page.menu.title', description: 'page.menu.description', sections: [] });
    expect(document.words['en']).toMatchObject({ 'page.menu.title': 'Menu', 'page.menu.description': 'What we cook this week.' });
    expect(told()).toHaveLength(1);
  });

  it('refuses a language the site does not speak, a page that is there, and an address that is not one', async () => {
    sitesOn();
    const { call, told } = harness(root);
    const before = siteBytes();
    await refuses(call('add_page', { id: 'menu', address: 'menu', title: 'Speisen', description: 'x', language: 'de' }), '"de" is not one of the site\'s languages (en)', before);
    await refuses(call('add_page', { id: 'home', address: 'again', title: 'Again', description: 'x' }), 'Not changed', before);
    await refuses(call('add_page', { id: 'menu', address: 'https://elsewhere.example/menu', title: 'Menu', description: 'x' }), 'Not changed', before);
    expect(told()).toEqual([]);
  });
});

describe('set_element', () => {
  it('changes an element’s keys, takes one away with null, changes a page’s own, and adds an element with its words', async () => {
    sitesOn();
    const { call } = harness(root);
    expect((await call('set_element', { id: 'hero-title', set: { level: 2 } })).isError).toBeUndefined();
    expect(node('hero-title')).toMatchObject({ level: 2, ai: true });
    expect((await call('set_element', { id: 'hero-lead', set: { style: null } })).isError).toBeUndefined();
    expect(node('hero-lead')).not.toHaveProperty('style');
    expect((await call('set_element', { page: 'home', set: { hideFooter: true } })).isError).toBeUndefined();
    expect(working().pages[0]).toMatchObject({ hideFooter: true });
    const added = await call('set_element', { element: { id: 'note', kind: 'text', as: 'paragraph', text: 'note.text' }, into: 'contact', at: 1, words: { 'note.text': 'Open every day but Monday.' } });
    expect(added.isError, added.content).toBeUndefined();
    expect(node('contact')?.children?.map((child) => child.id)).toEqual(['contact-title', 'note', 'contact-lead', 'contact-form']);
    expect(working().words['en']?.['note.text']).toBe('Open every day but Monday.');
    // Words alone, with nothing named to change.
    expect((await call('set_element', { words: { 'hero.title': 'Rosa’s' } })).content).toContain('Changed the words');
    expect(working().words['en']?.['hero.title']).toBe('Rosa’s');
  });

  it('refuses no container, an element with no kind, a call that names nothing, and a key no element takes', async () => {
    sitesOn();
    const { call } = harness(root);
    const before = siteBytes();
    await refuses(call('set_element', { element: { id: 'x', kind: 'divider' }, into: 'nowhere' }), 'There is no "nowhere" on the site: give "into" as the id of a section or container it has.', before);
    await refuses(call('set_element', { element: { id: 'x', kind: 'divider' }, into: 'hero-title' }), '"hero-title" is a text, which holds no elements: give "into" as the id of a section or another container.', before);
    await refuses(call('set_element', { element: { id: 'x', kind: 'divider' } }), 'Give "into": the id of the section or container the element goes in.', before);
    // An element to add with an element to change, as a model once called it: both named, and which to give.
    await refuses(
      call('set_element', { page: 'home', id: 'hero', element: { id: 'about', kind: 'text', as: 'paragraph', text: 'about.lead' }, at: 1 }),
      '"id" ("hero") names an element to change with "set", and "element" ("about") is one to add: give one of them. To add it, give "into" (the id of the section or container it goes in) and no "id"; to change "hero", give "set" and no "element".',
      before,
    );
    // A section is add_section's.
    await refuses(call('set_element', { element: { id: 'about', kind: 'section', children: [] }, into: 'hero' }), '"about" is a section: add_section puts a section on a page (or makes it the header or footer).', before);
    await refuses(call('set_element', { element: { id: 'x' }, into: 'contact' }), 'Give the "element" an "id" and a "kind"', before);
    await refuses(call('set_element', {}), 'Give "id" and "set" to change an element', before);
    await refuses(call('set_element', { id: 'hero-title', set: { level: 9 } }), 'Not changed', before);
    await refuses(call('set_element', { id: 'gone', set: { level: 2 } }), 'Not changed', before);
    await refuses(call('set_element', { words: { 'hero.title': 'Hallo' }, language: 'de' }), 'not one of the site\'s languages', before);
  });
});

describe('add_section', () => {
  it('names what the site does not know, a part short of its settings, and a look that is not one', async () => {
    sitesOn();
    const { call } = harness(root);
    const before = siteBytes();
    // A menu with "links", as a model once wrote it: the key is named, with the menu's own.
    await refuses(
      call('add_section', { place: 'header', section: { id: 'site-header', kind: 'section', children: [{ id: 'main-nav', kind: 'nav', links: [{ label: 'nav.home', link: { kind: 'page', page: 'home' } }] }] } }),
      '- header.children.0.links: a nav has no "links"; its own keys are pages, beside id, kind, name, ai, origin, motion, style, tablet, phone',
      before,
    );
    await refuses(
      call('add_section', { page: 'home', section: { id: 'visit', kind: 'section', children: [{ id: 'visit-hours', kind: 'part', part: 'opening-hours' }] } }),
      '- pages.0.sections.2.children.0.settings: a part needs "settings": { key: value }. opening-hours takes hours (a site setting\'s key, needed)',
      before,
    );
    await refuses(
      call('add_section', { place: 'header', section: { id: 'site-header', kind: 'section', children: [{ id: 'nav-home', kind: 'button', label: 'hero.action', link: { kind: 'page', page: 'home' }, look: 'quiet' }] } }),
      'look is one of primary, secondary, plain',
      before,
    );
    // With what it was told, each lands.
    expect((await call('add_section', { place: 'header', section: { id: 'site-header', kind: 'section', children: [{ id: 'main-nav', kind: 'nav', pages: ['home'] }] } })).isError).toBeUndefined();
    const placed = await call('add_section', { page: 'home', section: { id: 'visit', kind: 'section', children: [{ id: 'visit-hours', kind: 'part', part: 'opening-hours', settings: { hours: 'opening_hours' } }] } });
    expect(placed.isError, placed.content).toBeUndefined();
  });

  it('tells in its description, and place_part in its, what a part takes and what a button looks like', () => {
    const tools = createSiteTools({ root, version: SITE_KEY_FLOOR }, KEY);
    const described = (name: string) => tools.find((tool) => tool.name === name)!.description;
    expect(described('add_section')).toContain('a button\'s look: primary, secondary, plain');
    expect(described('add_section')).toContain('A part in it is {"id", "kind": "part", "part", "settings"}, settings as place_part lists');
    expect(described('place_part')).toContain(
      "The parts and their settings (* needed): opening-hours: hours* (site setting's key); title, note (word key); layout (list|table). price-list: entry* (entry's name); name*, price*, group, description, order (column); currency (currency code); title, note (word key). where-we-are: address* (site setting's key); title, note (word key); mapLink (true|false). booking-request: entry* (entry's name); date*, time*, name*, contact*, people, note (column); contactAs (email|tel); title, submit*, done* (word key).",
    );
    expect(described('set_element')).toContain('(a section itself: add_section)');
  });
});

describe('move_element', () => {
  it('moves an element into another container, a section on its page, and a page among the pages', async () => {
    sitesOn();
    const { call } = harness(root);
    expect((await call('move_element', { id: 'hero-action', into: 'contact', at: 0 })).isError).toBeUndefined();
    expect(node('contact')?.children?.[0]?.id).toBe('hero-action');
    expect(node('hero')?.children?.map((child) => child.id)).toEqual(['hero-title', 'hero-lead']);
    expect((await call('move_element', { id: 'contact', page: 'home', at: 0 })).isError).toBeUndefined();
    expect(working().pages[0]?.sections.map((section) => section.id)).toEqual(['contact', 'hero']);
    await call('add_page', { id: 'menu', address: 'menu', title: 'Menu', description: 'x' });
    expect((await call('move_element', { page: 'menu', at: 0 })).isError).toBeUndefined();
    expect(working().pages.map((page) => page.id)).toEqual(['menu', 'home']);
  });

  it('refuses a call that names no place, one that names two, and a node or place that is not there', async () => {
    sitesOn();
    const { call } = harness(root);
    const before = siteBytes();
    await refuses(call('move_element', { at: 0 }), 'Give "id" and either "into"', before);
    await refuses(call('move_element', { id: 'hero-action', into: 'contact', page: 'home', at: 0 }), 'Give "id" and either "into"', before);
    await refuses(call('move_element', { id: 'nowhere', into: 'contact', at: 0 }), 'Not changed', before);
    await refuses(call('move_element', { id: 'hero-action', into: 'nowhere', at: 0 }), 'Not changed', before);
  });
});

describe('place_part', () => {
  it('places one of Adminium’s parts with its settings and words, then changes its settings', async () => {
    sitesOn();
    const { call } = harness(root);
    const placed = await call('place_part', { id: 'hours', part: 'opening-hours', settings: { hours: 'opening_hours', title: 'hours.title' }, into: 'contact', at: 2, words: { 'hours.title': 'When we are open' } });
    expect(placed.isError, placed.content).toBeUndefined();
    expect(node('hours')).toMatchObject({ kind: 'part', part: 'opening-hours', settings: { hours: 'opening_hours', title: 'hours.title' }, ai: true });
    expect(node('contact')?.children?.[2]?.id).toBe('hours');
    expect(working().words['en']?.['hours.title']).toBe('When we are open');
    const changed = await call('place_part', { id: 'hours', settings: { hours: 'opening_hours', layout: 'table' } });
    expect(changed.isError, changed.content).toBeUndefined();
    expect(node('hours')?.['settings']).toEqual({ hours: 'opening_hours', layout: 'table' });
  });

  it('refuses a part it does not have, one short of its settings, no container, and an element that is not a part', async () => {
    sitesOn();
    const { call } = harness(root);
    const before = siteBytes();
    await refuses(call('place_part', { id: 'map', part: 'map', settings: {}, into: 'contact' }), 'Give "part": one of opening-hours', before);
    await refuses(call('place_part', { id: 'hours', part: 'opening-hours', settings: {}, into: 'contact' }), "opening-hours needs the settings hours. It takes hours (a site setting's key, needed), title (a word key), note (a word key), layout (list or table).", before);
    await refuses(call('place_part', { id: 'hours', part: 'opening-hours', settings: { hours: 'opening_hours' }, into: 'nowhere' }), 'Give "into"', before);
    await refuses(call('place_part', { id: 'hero-title', settings: { hours: 'opening_hours' } }), '"hero-title" is a text, not a part', before);
    await refuses(call('place_part', { id: 'hours', part: 'opening-hours', settings: { hours: 'opening_hours', layout: 'grid' }, into: 'contact' }), 'Not changed', before);
  });
});

describe('set_theme', () => {
  it('changes only what it is given, and makes a dark scheme from the light one', async () => {
    sitesOn();
    const { call } = harness(root);
    const was = working().theme;
    const changed = await call('set_theme', { colors: { light: { accent: '#7a1f3d' }, dark: { bg: '#121212', fg: '#f4f4f4' } }, radius: 'l', scale: 'l' });
    expect(changed.isError, changed.content).toBeUndefined();
    const theme = working().theme;
    expect(theme?.colors.light).toEqual({ ...was?.colors.light, accent: '#7a1f3d' });
    expect(theme?.colors.dark).toEqual({ ...was?.colors.light, accent: '#7a1f3d', bg: '#121212', fg: '#f4f4f4' });
    expect(theme).toMatchObject({ radius: 'l', scale: 'l', shadow: was?.shadow, density: was?.density, fonts: was?.fonts });
    // A face the theme carries, or a system one.
    expect((await call('set_theme', { fonts: { heading: 'system-serif' } })).isError).toBeUndefined();
    expect(working().theme?.fonts).toMatchObject({ heading: 'system-serif', body: 'system-sans' });
  });

  it('refuses a colour that is not #rrggbb, a value it has no such step for, and a face the theme does not carry', async () => {
    sitesOn();
    const { call } = harness(root);
    const before = siteBytes();
    await refuses(call('set_theme', { colors: { light: { accent: 'red' } } }), 'Not changed', before);
    await refuses(call('set_theme', { colors: { light: { accent: '#fff;}body{' } } }), 'Not changed', before);
    await refuses(call('set_theme', { radius: 'huge' }), 'Not changed', before);
    await refuses(call('set_theme', { fonts: { body: 'Comic Neue' } }), 'Not changed', before);
  });
});

describe('use_font', () => {
  it('carries an attached face with the site, by a file name of the server’s, and uses it where asked', async () => {
    sitesOn();
    const files = createAttachments(root);
    const font = files.add(SESSION, { filename: 'my font!.woff2', bytes: WOFF2 });
    const { call } = harness(root, { attachments: files });
    const used = await call('use_font', { attachment: font.id, family: 'Brand  Sans', weight: 700, use: 'heading' });
    expect(used.isError, used.content).toBeUndefined();
    expect(readFileSync(join(root, 'apps', KEY, 'site', 'fonts', 'brand-sans-700.woff2'))).toEqual(WOFF2);
    expect(working().theme?.fonts).toMatchObject({ faces: [{ family: 'Brand Sans', weights: [700] }], heading: 'Brand Sans', body: 'system-sans' });
    // The same family again, another weight and its italic: one face, its weights in order.
    const italic = await call('use_font', { attachment: font.id, family: 'brand sans', weight: 400, italic: true });
    expect(italic.isError, italic.content).toBeUndefined();
    expect(existsSync(join(root, 'apps', KEY, 'site', 'fonts', 'brand-sans-400-italic.woff2'))).toBe(true);
    expect(working().theme?.fonts.faces).toEqual([{ family: 'Brand Sans', weights: [400, 700], italic: true }]);
  });

  it('refuses an attachment that is not there or not a font, a name that is no name, a weight off the scale, and a ninth face', async () => {
    sitesOn();
    const files = createAttachments(root);
    const font = files.add(SESSION, { filename: 'a.woff2', bytes: WOFF2 });
    const list = files.add(SESSION, { filename: 'list.csv', bytes: Buffer.from('name,price\nRose,4\n') });
    const { call } = harness(root, { attachments: files });
    const before = siteBytes();
    const missing = await call('use_font', { attachment: 'att_00000000000000000000', family: 'Brand' });
    expect(missing).toMatchObject({ isError: true, miss: true });
    await refuses(call('use_font', { attachment: list.id, family: 'Brand' }), 'not a font file', before);
    await refuses(call('use_font', { attachment: font.id, family: '../Brand' }), 'letters, digits and single spaces', before);
    await refuses(call('use_font', { attachment: font.id, family: 'Brand', weight: 450 }), 'Give "weight"', before);
    expect(existsSync(join(root, 'apps', KEY, 'site', 'fonts'))).toBe(false);
    for (let n = 0; n < SITE_CAPS.faces; n += 1) expect((await call('use_font', { attachment: font.id, family: `Face ${String.fromCharCode(65 + n)}` })).isError).toBeUndefined();
    await refuses(call('use_font', { attachment: font.id, family: 'One Too Many' }), `carries ${String(SITE_CAPS.faces)} faces`, siteBytes());
  });
});

// ── the manifest ─────────────────────────────────────────────────────────────

const STAGE = { ref: 'stage', type: 'enum', enum: ['new', 'answered', 'closed'], default: 'new', label: { 'en-US': 'Stage' } };

describe('add_setting', () => {
  it('adds a setting the person fills in Studio, and changes the one with its key', async () => {
    sitesOn();
    const { call } = harness(root);
    const added = await call('add_setting', { key: 'opening_hours', type: 'string', label: 'Opening hours', help: 'As visitors read them.' });
    expect(added.isError, added.content).toBeUndefined();
    expect(json('settings.json')).toEqual([{ key: 'opening_hours', type: 'string', label: { key: 'settings.opening_hours.label', fallback: 'Opening hours' }, help: { key: 'settings.opening_hours.help', fallback: 'As visitors read them.' } }]);
    const changed = await call('add_setting', { key: 'opening_hours', type: 'enum', label: 'Opening hours', enum: ['summer', 'winter'], default: 'summer' });
    expect(changed.content).toContain('Changed the setting opening_hours');
    expect(json('settings.json')).toEqual([{ key: 'opening_hours', type: 'enum', label: { key: 'settings.opening_hours.label', fallback: 'Opening hours' }, default: 'summer', enum: ['summer', 'winter'] }]);
  });

  it('refuses a setting the app would not check with, and keeps nothing of it', async () => {
    sitesOn();
    const { call } = harness(root);
    const refused = await call('add_setting', { key: 'Opening Hours', type: 'string' });
    expect(refused.isError, refused.content).toBe(true);
    expect(refused.content).toContain('Not written: the app would not check');
    expect(existsSync(part('settings.json'))).toBe(false);
    await call('add_setting', { key: 'phone', type: 'string' });
    const kept = readFileSync(part('settings.json'), 'utf8');
    expect((await call('add_setting', { key: 'season', type: 'enum', enum: [], default: 'winter' })).isError).toBe(true);
    expect(readFileSync(part('settings.json'), 'utf8')).toBe(kept);
  });
});

describe('set_columns', () => {
  it('adds a column, puts one in place of its ref, and takes one away', async () => {
    sitesOn();
    const { call } = harness(root);
    const changed = await call('set_columns', { table: MESSAGES_TABLE, columns: [STAGE, { ref: 'message', type: 'text', maxLength: 500, default: '', label: { 'en-US': 'Message' } }], remove: ['handled'] });
    expect(changed.isError, changed.content).toBeUndefined();
    const columns = (json(`tables/${MESSAGES_TABLE}.json`) as { columns: { ref: string; maxLength?: number }[] }).columns;
    expect(columns.map((column) => column.ref)).toEqual(['id', 'name', 'email', 'message', 'created_at', 'stage']);
    expect(columns.find((column) => column.ref === 'message')?.maxLength).toBe(500);
  });

  it('refuses a table that is not there, a column of no type, and taking away what the contact form writes', async () => {
    sitesOn();
    const { call } = harness(root);
    const before = readFileSync(part(`tables/${MESSAGES_TABLE}.json`), 'utf8');
    expect((await call('set_columns', { table: 'orders', columns: [STAGE] })).content).toContain('There is no table "orders"');
    expect((await call('set_columns', { table: '../app', columns: [STAGE] })).isError).toBe(true);
    for (const input of [{ columns: [{ ref: 'stage', type: 'banana' }] }, { remove: ['email'] }]) {
      const refused = await call('set_columns', { table: MESSAGES_TABLE, ...input });
      expect(refused.isError, JSON.stringify(input)).toBe(true);
      expect(refused.content).toContain('Not written: the app would not check');
      expect(readFileSync(part(`tables/${MESSAGES_TABLE}.json`), 'utf8')).toBe(before);
    }
  });
});

describe('add_board', () => {
  it('adds a staff page of a table’s rows in columns by a choice column', async () => {
    sitesOn();
    const { call } = harness(root);
    await call('set_columns', { table: MESSAGES_TABLE, columns: [STAGE] });
    const added = await call('add_board', { table: MESSAGES_TABLE, column: 'stage', title: 'Messages by stage', cardTitle: 'name' });
    expect(added.isError, added.content).toBeUndefined();
    expect(json(`pages/${KEY}-messages-board.json`)).toEqual({
      ref: `${KEY}-messages-board`,
      template: 'page-board',
      title: { key: `${KEY}.messages-board`, fallback: 'Messages by stage' },
      nav: { group: 'main', icon: 'square-kanban', order: 2 },
      bindings: { rows: MESSAGES_TABLE },
      config: { board: { column: 'stage', title: 'name' } },
    });
  });

  it('refuses a table that is not there, and a column that is no choice, keeping no page', async () => {
    sitesOn();
    const { call } = harness(root);
    expect((await call('add_board', { table: 'orders', column: 'stage', title: 'Orders' })).content).toContain('There is no table "orders"');
    const refused = await call('add_board', { table: MESSAGES_TABLE, column: 'name', title: 'Messages by name' });
    expect(refused.isError, refused.content).toBe(true);
    expect(refused.content).toContain('Not written: the app would not check');
    expect(existsSync(part(`pages/${KEY}-messages-board.json`))).toBe(false);
  });
});

const BOOKINGS = {
  ref: 'bookings',
  label: 'Booking',
  columns: [
    { ref: 'name', type: 'text', maxLength: 80, label: { 'en-US': 'Name' } },
    { ref: 'phone', type: 'text', maxLength: 32, label: { 'en-US': 'Phone' }, rules: { validation: { format: 'phone' } } },
    { ref: 'day', type: 'date', label: { 'en-US': 'Day' } },
    { ref: 'note', type: 'text', maxLength: 400, nullable: true, label: { 'en-US': 'Note' } },
  ],
};

describe('set_form_entry', () => {
  it('lets the site’s forms write into a new table: a create, its own limits, plain text but for the phone number', async () => {
    sitesOn();
    const { call } = harness(root);
    expect((await call('add_table', BOOKINGS)).isError).toBeUndefined();
    const made = await call('set_form_entry', { table: 'bookings', writable: ['name', 'phone', 'day', 'note'], requires: ['name', 'phone', 'day', 'elsewhere'] });
    expect(made.isError, made.content).toBeUndefined();
    const entries = (json('access.json') as { publicAccess: Record<string, unknown>[] }).publicAccess;
    expect(entries.find((entry) => entry['table'] === 'bookings')).toEqual({
      table: 'bookings',
      key: 'forms',
      methods: ['POST'],
      writable: ['name', 'phone', 'day', 'note'],
      requires: ['name', 'phone', 'day'],
      anonymous: { perIpHour: 20, perValue: { columns: ['name', 'phone'], n: 3 }, plainText: ['name', { column: 'note', max: 200 }] },
    });
    // The contact form's entry is left as it was; a second call puts the entry in place of its own.
    expect(entries.filter((entry) => entry['key'] === 'forms').map((entry) => entry['table'])).toEqual([MESSAGES_TABLE, 'bookings']);
    expect((await call('set_form_entry', { table: 'bookings', writable: ['name', 'phone', 'day'] })).isError).toBeUndefined();
    expect((json('access.json') as { publicAccess: Record<string, unknown>[] }).publicAccess.filter((entry) => entry['table'] === 'bookings')).toHaveLength(1);
  });

  it('refuses a table or a column that is not there, and the key', async () => {
    sitesOn();
    const { call } = harness(root);
    await call('add_table', BOOKINGS);
    const before = readFileSync(part('access.json'), 'utf8');
    expect((await call('set_form_entry', { table: 'orders', writable: ['name'] })).content).toContain('There is no table "orders"');
    expect((await call('set_form_entry', { table: 'bookings', writable: ['name', 'email'] })).content).toBe('"bookings" has no column "email".');
    expect((await call('set_form_entry', { table: 'bookings', writable: ['id', 'name'] })).content).toContain('"id" is the table\'s key');
    expect(readFileSync(part('access.json'), 'utf8')).toBe(before);
  });
});

describe('set_sample_rows', () => {
  it('writes a table’s sample rows in place of its own, and the file that points at them', async () => {
    sitesOn();
    const reseeded: string[] = [];
    const tools = createSiteTools({ root, version: SITE_KEY_FLOOR, reseed: (key) => reseeded.push(key) }, KEY);
    const { call: _call } = harness(root);
    const call = (name: string, input: Record<string, unknown>) => (tools.find((tool) => tool.name === name) as DesignerTool).run(input, { session: { id: SESSION, kind: 'site', appKey: KEY } } as never);
    await _call('add_table', BOOKINGS);
    const first = await call('set_sample_rows', { table: 'bookings', rows: [{ name: 'Ada', phone: '+39 06 555 0100', day: '2026-12-24' }] });
    expect(first.isError, first.content).toBeUndefined();
    expect(json('sample.json')).toEqual({ sampleData: { file: 'seeds/sample.json' } });
    const file = () => JSON.parse(readFileSync(join(root, 'apps', KEY, 'seeds', 'sample.json'), 'utf8')) as { format: string; app: string; tables: { ref: string; rows: unknown[] }[] };
    expect(file()).toEqual({ format: 'adminium.sample/1', app: KEY, tables: [{ ref: 'bookings', rows: [{ name: 'Ada', phone: '+39 06 555 0100', day: '2026-12-24' }] }] });
    await call('set_sample_rows', { table: MESSAGES_TABLE, rows: [{ name: 'Bea', email: 'bea@example.com', message: 'Hello' }] });
    await call('set_sample_rows', { table: 'bookings', rows: [{ name: 'Cy', phone: '+39 06 555 0101', day: '2026-12-25' }, { name: 'Dee', phone: '+39 06 555 0102', day: '2026-12-26' }] });
    expect(file().tables.map((table) => [table.ref, table.rows.length])).toEqual([['bookings', 2], [MESSAGES_TABLE, 1]]);
    expect(reseeded).toEqual([KEY, KEY, KEY]);
  });

  it('refuses a column the table does not have, and rows the app would not check with, keeping what was there', async () => {
    sitesOn();
    const { call } = harness(root);
    await call('add_table', BOOKINGS);
    await call('set_sample_rows', { table: 'bookings', rows: [{ name: 'Ada', phone: '+39 06 555 0100', day: '2026-12-24' }] });
    const before = readFileSync(join(root, 'apps', KEY, 'seeds', 'sample.json'), 'utf8');
    expect((await call('set_sample_rows', { table: 'bookings', rows: [{ name: 'Ada', table: 4 }] })).content).toContain('"bookings" has no column table.');
    expect((await call('set_sample_rows', { table: 'bookings', rows: Array.from({ length: 61 }, (_, n) => ({ name: `Guest ${String(n)}` })) })).content).toContain('At most 60 sample rows a table');
    const refused = await call('set_sample_rows', { table: 'bookings', rows: [{ '@label': 'not a label!', name: 'Bea' }] });
    expect(refused.isError, refused.content).toBe(true);
    expect(refused.content).toContain('Not written: the app would not check');
    expect(readFileSync(join(root, 'apps', KEY, 'seeds', 'sample.json'), 'utf8')).toBe(before);
  });
});

describe('a booking request placed by the Designer', () => {
  it('needs a label for each field it draws, given in the same call or there already', async () => {
    sitesOn();
    const { call } = harness(root);
    const before = siteBytes();
    const settings = { entry: MESSAGES_TABLE, name: 'name', contact: 'email', contactAs: 'email', date: 'message', time: 'message', submit: 'contact.send', done: 'contact.done' };
    await refuses(call('place_part', { id: 'book', part: 'booking-request', settings, into: 'contact' }), 'give booking.name, booking.contact, booking.date, booking.time in "words"', before);
    const placed = await call('place_part', { id: 'book', part: 'booking-request', settings, into: 'contact', words: { 'booking.name': 'Your name', 'booking.contact': 'Your e-mail', 'booking.date': 'Day', 'booking.time': 'Time' } });
    expect(placed.isError, placed.content).toBeUndefined();
    // A field added later needs its own.
    await refuses(call('place_part', { id: 'book', settings: { ...settings, people: 'name' } }), 'give booking.people in "words"', siteBytes());
  });
});

describe.each(META_ENGINES)('a setting, a column and a board applied, on $name', (engine) => {
  it.skipIf(!engine.available)('install with the site’s app: the column made, the board and the setting in its manifest', { timeout: 120_000 }, async () => {
    const project = await projectOn(engine);
    onTestFinished(() => project.close());
    writeBlankSite(project.root, { key: KEY, name: 'Rosa’s Flowers', version: APP_VERSION });
    sitesOn();
    // As this engine checks it: nothing here asks for a later release.
    const { call } = harness(project.root, { version: APP_VERSION });
    for (const [name, input] of [
      ['add_setting', { key: 'opening_hours', type: 'string', label: 'Opening hours' }],
      ['set_columns', { table: MESSAGES_TABLE, columns: [STAGE] }],
      ['add_board', { table: MESSAGES_TABLE, column: 'stage', title: 'Messages by stage' }],
      ['add_table', BOOKINGS],
      ['set_form_entry', { table: 'bookings', writable: ['name', 'phone', 'day', 'note'], requires: ['name', 'phone', 'day'] }],
      ['set_sample_rows', { table: 'bookings', rows: [{ name: 'Ada', phone: '+39 06 555 0100', day: '2026-12-24' }] }],
    ] as const) {
      const outcome = await call(name, input);
      expect(outcome.isError, `${name}: ${outcome.content}`).toBeUndefined();
    }
    const installed = await applyProject(project, engine, KEY);
    expect(installed.status, installed.warnings.join('\n')).toBe('installed');
    const manifest = installed.document as { pages?: { ref: string; template: string }[]; settings?: { key: string }[] };
    expect(manifest.pages?.map((page) => [page.ref, page.template])).toEqual(
      expect.arrayContaining([
        [`${KEY}-messages`, 'page-crud'],
        [`${KEY}-messages-board`, 'page-board'],
      ]),
    );
    expect(manifest.pages).toHaveLength(2);
    expect((manifest as { publicAccess?: { table: string; key: string }[] }).publicAccess?.map((entry) => `${entry.table}:${entry.key}`)).toEqual([`${MESSAGES_TABLE}:forms`, 'bookings:forms']);
    expect(manifest.settings?.map((setting) => setting.key)).toEqual(['opening_hours']);
    const main = await project.manager.connections.findByProjectKey('main');
    const names = await appTablesRepo(project.meta).realNames(main!.id, KEY);
    const data = await project.manager.data(main!.id);
    expect(await data.db.selectFrom(names[MESSAGES_TABLE]!).select(['name', 'email', 'stage']).execute()).toEqual([]);
    // The table the site's booking writes into is made, its phone column with it.
    expect(await data.db.selectFrom(names['bookings']!).select(['name', 'phone']).execute()).toEqual(expect.any(Array));
  });
});

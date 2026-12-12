// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The left panel:
 *
 *  1. Layers: the header, the page's sections and what they hold, the footer, as a tree; each row says its
 *     name, where it is shown and the AI's mark. Alt+Down moves an element, F2 renames it, Shift+F10 opens its
 *     menu, where it is hidden on a frame. A landing page shows the server's header and footer locked.
 *  2. Pages: a page added at the end, a page duplicated with new ids and its words copied, the home page never
 *     deleted, a page moved with the arrows on its handle.
 *  3. Site: the name, a language added from the menu (the first can't be taken off), the missing words said,
 *     the home page chosen; Change on the icon opens Assets to choose, and choosing sets it.
 *  4. Every change is one operation: Undo takes it back.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { findNode, type SiteDocument } from '@adminium/site';
import { useState } from 'react';
import { beforeAll, describe, expect, it } from 'vitest';

import { installTestI18n } from '../../../i18n/testing.js';
import { sampleLanding, sampleSite } from '../canvas.fixture.js';
import { useCanvasDoc, type CanvasDoc } from '../model.js';
import { useCanvasView, type CanvasView } from '../useCanvasView.js';
import { LayersTree, dropOps, hiddenOn, layerName, layerRows, visibilityOps } from './LayersTree.js';
import { LeftPanel, type LeftTab } from './LeftPanel.js';
import { addPageOps, cannotDelete, duplicatePageOps } from './PagesTab.js';
import { languageOps, missingWords } from './SiteTab.js';

beforeAll(() => installTestI18n());

let latest: { doc: CanvasDoc; view: CanvasView; page: string } | null = null;

function Harness(props: { initial?: LeftTab; start?: SiteDocument }) {
  const doc = useCanvasDoc(props.start ?? sampleSite(), { profile: 'site' });
  const view = useCanvasView();
  const [page, setPage] = useState('home');
  const [language, setLanguage] = useState('en');
  latest = { doc, view, page };
  return (
    <LeftPanel
      doc={doc}
      view={view}
      page={page}
      language={language}
      onLanguage={setLanguage}
      onPage={setPage}
      initial={props.initial ?? 'layers'}
      pictures={[{ id: 'oven', label: 'Pizza in the oven · Unsplash', licence: 'Unsplash Licence', picture: { src: 'oven', decorative: true } }]}
    />
  );
}

const doc = () => latest!.doc.document;

describe('the pure parts', () => {
  it('lists the rows, names them and says where they are hidden', () => {
    const site = sampleSite();
    const rows = layerRows(site, 'home', new Set());
    expect(rows.map((row) => row.node.id)).toEqual(['hdr', 'hdr-name', 'hdr-nav', 'hero', 'hero-h', 'hero-p', 'about', 'about-p', 'ftr', 'ftr-text']);
    expect(layerRows(site, 'home', new Set(['hero'])).map((row) => row.node.id)).not.toContain('hero-h');
    expect(layerName(findNode(site, 'hero-h')!.node, site, 'en')).toBe('Heading “Wood-fired since this spring”');
    expect(layerName(site.header!, site, 'en', 'header')).toBe('Header');
    expect(hiddenOn(findNode(site, 'hero-p')!.node)).toEqual(['phone']);
    expect(visibilityOps(findNode(site, 'hero-p')!.node, 'phone', true)).toEqual([{ op: 'set', target: { node: 'hero-p' }, key: 'phone' }]);
    expect(dropOps(site, 'about', 'hero')).toEqual([{ op: 'move', target: { node: 'about' }, into: { page: 'home' }, index: 0 }]);
    expect(dropOps(site, 'hero', 'hero')).toBeNull();
  });

  it('adds, duplicates and guards pages, and counts missing words', () => {
    const site = sampleSite();
    expect(addPageOps(site, 'New page').ops[0]).toMatchObject({ op: 'insert', into: { pages: true }, index: 3, item: { address: 'page', sections: [] } });
    const copy = duplicatePageOps(site, 'contact')!;
    const inserted = copy.ops[0] as { item: { id: string; address: string; title: string; sections: { id: string }[] } };
    expect(inserted.item.id).not.toBe('contact');
    expect(inserted.item.address).toBe('contact-2');
    expect(inserted.item.sections[0]!.id).not.toBe('contact-s');
    expect(copy.ops.filter((op) => op.op === 'word' && op.key === inserted.item.title).map((op) => (op as { language: string }).language).sort()).toEqual(['de', 'en']);
    expect(cannotDelete(site, 'home')).toBe('home');
    expect(cannotDelete(site, 'contact')).toBeNull();
    expect(missingWords(site)).toEqual([{ language: 'de', count: 2 }]);
    expect(languageOps(site, 'en', false)).toBeNull();
    expect(languageOps(site, 'fr', true)).toEqual([{ op: 'set', target: { site: true }, key: 'languages', value: ['en', 'de', 'fr'] }]);
  });
});

describe('Layers', () => {
  it('is a tree whose rows say their name, where they show and the AI mark', () => {
    render(<Harness />);
    const tree = screen.getByRole('tree', { name: 'Layers' });
    const hero = within(tree).getByRole('treeitem', { name: /^Section\. AI · check\. Shown on Desktop, Tablet, Phone$/ });
    expect(hero.getAttribute('aria-level')).toBe('1');
    expect(hero.getAttribute('aria-expanded')).toBe('true');
    expect(within(tree).getByRole('treeitem', { name: 'Text “Slow dough, hot oven.”. Shown on Desktop, Tablet; hidden on Phone' }).getAttribute('aria-level')).toBe('2');
    expect(within(tree).getAllByRole('treeitem').filter((item) => item.tabIndex === 0)).toHaveLength(1);
    // Label in name: each row's own text, word for word, starts its name (the frame letters are drawn by CSS).
    const words = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' ');
    for (const item of within(tree).getAllByRole('treeitem')) expect(`${words(item.getAttribute('aria-label')!)} `.startsWith(`${words(item.textContent!)} `)).toBe(true);
    expect(words(hero.textContent!)).toBe('section ai check');
  });

  it('moves with Alt+Down, renames with F2 and hides on a frame from its menu; Undo takes each back', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const tree = screen.getByRole('tree', { name: 'Layers' });
    const hero = within(tree).getByRole('treeitem', { name: /^Section\. AI · check\. Shown on Desktop, Tablet, Phone$/ });
    hero.focus();
    fireEvent.keyDown(hero, { key: 'ArrowDown', altKey: true });
    expect(doc().pages[0]!.sections.map((section) => section.id)).toEqual(['about', 'hero']);
    act(() => latest!.doc.undo());
    expect(doc().pages[0]!.sections.map((section) => section.id)).toEqual(['hero', 'about']);

    fireEvent.keyDown(within(tree).getByRole('treeitem', { name: /^Section\. AI · check\. Shown on Desktop, Tablet, Phone$/ }), { key: 'F2' });
    const field = screen.getByRole('textbox', { name: 'Layer name' });
    await user.clear(field);
    await user.type(field, 'Welcome{Enter}');
    expect(findNode(doc(), 'hero')!.node.name).toBe('Welcome');

    fireEvent.keyDown(within(tree).getByRole('treeitem', { name: /^Welcome\./ }), { key: 'F10', shiftKey: true });
    const menu = screen.getByRole('menu', { name: 'More for Welcome' });
    await user.click(within(menu).getByRole('menuitemcheckbox', { name: 'Shown on Phone' }));
    expect(hiddenOn(findNode(doc(), 'hero')!.node)).toEqual(['phone']);
    expect(within(tree).getByRole('treeitem', { name: /^Welcome\. AI · check\. Shown on Desktop, Tablet; hidden on Phone$/ })).toBeTruthy();
  });

  it('shows a landing page with the server’s header and footer locked', () => {
    function Landing() {
      const canvas = useCanvasDoc(sampleLanding(), { profile: 'landing' });
      const view = useCanvasView();
      return <LayersTree doc={canvas} view={view} page={canvas.document.pages[0]!.id} language="en" lockedChrome={{ header: 'Page header', footer: 'Page footer', locked: 'Locked' }} aiLabel="Milo · check" />;
    }
    render(<Landing />);
    const items = screen.getAllByRole('treeitem');
    expect(items[0]!.textContent).toContain('Page header');
    expect(items[0]!.getAttribute('aria-disabled')).toBe('true');
    expect(items.at(-1)!.textContent).toContain('Page footer');
    expect(screen.getAllByText('Milo · check').length).toBeGreaterThan(0);
  });
});

describe('Pages', () => {
  it('adds a page and opens it, moves one with its handle, and keeps the home page', async () => {
    const user = userEvent.setup();
    render(<Harness initial="pages" />);
    await user.click(screen.getByRole('button', { name: 'Add a page' }));
    expect(doc().pages).toHaveLength(4);
    expect(latest!.page).toBe(doc().pages[3]!.id);
    expect(screen.getByRole('button', { name: /^New page/ }).getAttribute('aria-current')).toBe('page');

    const handle = screen.getByRole('button', { name: 'Move Contact' });
    fireEvent.keyDown(handle, { key: 'ArrowUp' });
    expect(doc().pages.map((page) => page.id).slice(0, 2)).toEqual(['contact', 'home']);

    await user.click(screen.getByRole('button', { name: 'More for Home' }));
    expect((within(screen.getByRole('menu', { name: 'More for Home' })).getByRole('menuitem', { name: 'Delete' }) as HTMLButtonElement).disabled).toBe(true);
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'More for Contact' }));
    await user.click(screen.getByRole('menuitem', { name: 'Duplicate' }));
    expect(doc().pages.filter((page) => page.address.startsWith('contact'))).toHaveLength(2);
  });
});

describe('Site', () => {
  it('adds a language, says the missing words, and chooses the home page', async () => {
    const user = userEvent.setup();
    render(<Harness initial="site" />);
    expect(screen.getByText(/Deutsch is missing 2 words: visitors see the English ones\./)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Add a language' }));
    const menu = screen.getByRole('menu', { name: 'Add a language' });
    expect((within(menu).getByRole('menuitemcheckbox', { name: 'English' }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(within(menu).getByRole('menuitemcheckbox', { name: 'français' }));
    expect(doc().languages).toEqual(['en', 'de', 'fr']);
    // A language added gets its own words, empty until they are written.
    expect(doc().words['fr']).toEqual({});
    await user.keyboard('{Escape}');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Home page' }), 'contact');
    expect(doc().home).toBe('contact');

    const name = screen.getByRole('textbox', { name: 'Name' });
    await user.clear(name);
    await user.type(name, 'Pepperwell');
    expect(doc().words['en']!['site.name']).toBe('Pepperwell');

    // A language's chip edits in it: the name field writes that language's words.
    expect(screen.getByRole('button', { name: 'English (first)' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'français' }).getAttribute('title')).toBe('Edit in français');
    await user.click(screen.getByRole('button', { name: 'français' }));
    expect(screen.getByRole('button', { name: 'français' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'English (first)' }).getAttribute('aria-pressed')).toBe('false');
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Pepperwell FR');
    expect(doc().words['fr']!['site.name']).toBe('Pepperwell FR');
    expect(doc().words['en']!['site.name']).toBe('Pepperwell');
  });

  it('chooses the icon from Assets', async () => {
    const user = userEvent.setup();
    render(<Harness initial="site" />);
    await user.click(screen.getByRole('button', { name: 'Change Icon' }));
    expect(screen.getByRole('tab', { name: 'Assets' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Choose a picture for the Icon.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Use Pizza in the oven · Unsplash as the Icon' }));
    expect(doc().icon).toEqual({ src: 'oven', decorative: true });
    expect(screen.getByRole('tab', { name: 'Site' }).getAttribute('aria-selected')).toBe('true');
    await user.click(screen.getByRole('tab', { name: 'Assets' }));
    expect(screen.getByText('Fraunces · SIL OFL 1.1')).toBeTruthy();
  });
});

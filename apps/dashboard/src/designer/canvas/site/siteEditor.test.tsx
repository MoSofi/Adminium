// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The site canvas in site mode:
 *
 *  1. The overlay text editor: a double click opens it over the element; Enter keeps the words (one operation),
 *     Escape puts them back, an input method's Enter keeps nothing; strong, emphasis and links come back as runs.
 *  2. Insert a section: from the library, after the selected section, with fresh ids and word keys.
 *  3. The AI's mark: "AI · check" on a written section, "Looks right" takes it away.
 *  4. Preview as visitor draws the published copy; with none, it says so.
 *  5. Data elements without rows show sample rows made from their columns.
 *  6. Swap a picture: Assets chooses another file, and the picture keeps its alt text.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { findNode, type SiteDocument } from '@adminium/site';
import { beforeAll, describe, expect, it } from 'vitest';

import { installTestI18n } from '../../../i18n/testing.js';
import { sampleSite } from '../canvas.fixture.js';
import { editableWord, nodesWord, wordNodes } from '../TextEditor.js';
import { sampleRows } from './canvasRows.js';
import { insertSectionOps, sectionEntry, sectionWordKeys } from './sectionLibrary.js';
import { SiteEditor } from './SiteEditor.js';

beforeAll(() => installTestI18n());

let latest: SiteDocument | null = null;

function renderEditor(published: { document: SiteDocument; when: string } | null = null, start: SiteDocument = sampleSite(), language = 'en') {
  latest = start;
  return render(
    <div className="h-[800px]">
      <SiteEditor
        document={start}
        language={language}
        status="ready"
        published={published}
        pictures={[{ id: 'oven', label: 'Pizza in the oven', licence: 'Unsplash Licence', picture: { src: 'oven', decorative: true } }]}
        onChange={(document) => {
          latest = document;
        }}
        topBar={({ onPreview }) => (
          <button type="button" onClick={onPreview}>
            Preview as visitor
          </button>
        )}
      />
    </div>,
  );
}

const editingFrame = () => screen.getByRole('group', { name: 'Desktop frame, editing' });
const nodeIn = (id: string) => editingFrame().querySelector(`[data-node-id="${id}"]`)!;

describe('the words of an element', () => {
  it('reads the editor back as plain text, or as runs when something is marked', () => {
    const root = document.createElement('div');
    root.append(...wordNodes(document, 'Hot oven'));
    expect(nodesWord(root)).toBe('Hot oven');
    root.replaceChildren(...wordNodes(document, [{ text: 'Hot ' }, { text: 'oven', strong: true }, { text: ' here', link: { kind: 'page', page: 'contact' } }]));
    expect(nodesWord(root)).toEqual([{ text: 'Hot ' }, { text: 'oven', strong: true }, { text: ' here', link: { kind: 'page', page: 'contact' } }]);
    root.replaceChildren(document.createTextNode('One'), document.createElement('br'), document.createTextNode('Two'));
    expect(nodesWord(root)).toBe('One\nTwo');
    const site = sampleSite();
    expect(editableWord(findNode(site, 'hero-h')!.node)).toEqual({ key: 'home.hero.heading', marks: true, lines: false });
    expect(editableWord(findNode(site, 'hero')!.node)).toBeNull();
  });

  it('opens over the element, keeps on Enter, puts back on Escape, and waits for an input method', () => {
    renderEditor();
    fireEvent.doubleClick(nodeIn('hero-h'));
    const box = screen.getByRole('textbox', { name: 'The words of Heading · H1' });
    expect(box.getAttribute('dir')).toBe('ltr');
    box.textContent = 'Fired at dawn';
    fireEvent.keyDown(box, { key: 'Enter', isComposing: true });
    expect(screen.getByRole('textbox', { name: 'The words of Heading · H1' })).toBeTruthy();
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(latest!.words['en']?.['home.hero.heading']).toBe('Fired at dawn');
    expect(screen.queryByRole('textbox', { name: 'The words of Heading · H1' })).toBeNull();

    fireEvent.doubleClick(nodeIn('hero-h'));
    const again = screen.getByRole('textbox', { name: 'The words of Heading · H1' });
    again.textContent = 'Something else';
    fireEvent.keyDown(again, { key: 'Escape' });
    expect(latest!.words['en']?.['home.hero.heading']).toBe('Fired at dawn');
  });
});

describe('an input method, in Chinese and in Arabic', () => {
  it.each([
    { language: 'zh', dir: 'ltr', composing: '火', words: '柴火烤的比萨' },
    { language: 'ar', dir: 'rtl', composing: 'بي', words: 'بيتزا على الحطب' },
  ])('keeps nothing while $language composes, then keeps its words', ({ language, dir, composing, words }) => {
    const start = sampleSite();
    start.languages = [...start.languages, language];
    start.words[language] = {};
    renderEditor(null, start, language);
    fireEvent.doubleClick(nodeIn('hero-h'));
    const box = screen.getByRole('textbox', { name: 'The words of Heading · H1' });
    expect(box.getAttribute('dir')).toBe(dir);
    expect(box.getAttribute('lang')).toBe(language);
    fireEvent.compositionStart(box);
    box.textContent = composing;
    // The input method's own Enter (it picks a word): keyCode 229, or isComposing.
    fireEvent.keyDown(box, { key: 'Enter', keyCode: 229 });
    fireEvent.keyDown(box, { key: 'Enter', isComposing: true });
    expect(latest!.words[language]?.['home.hero.heading']).toBeUndefined();
    box.textContent = words;
    fireEvent.compositionEnd(box);
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(latest!.words[language]?.['home.hero.heading']).toBe(words);
    expect(latest!.words['en']?.['home.hero.heading']).toBe('Wood-fired since this spring');
  });
});

describe('the section library', () => {
  it('copies a section with fresh ids and word keys', () => {
    const site = sampleSite();
    const entry = sectionEntry(site, site.pages[0]!.sections[0]!, 'Hero');
    expect(sectionWordKeys(entry.section)).toContain('home.hero.heading');
    const { ops, id } = insertSectionOps(site, 'contact', 1, entry);
    expect(id).not.toBe('hero');
    const insert = ops.at(-1) as { item: { id: string; children: { id: string; text?: string }[] } };
    expect(insert.item.children.map((kid) => kid.id)).not.toContain('hero-h');
    expect(insert.item.children[0]?.text).toBe('home.hero.heading-2');
    expect(ops.filter((op) => op.op === 'word').map((op) => (op as { language: string }).language)).toContain('de');
  });

  it('inserts a section after the selected one and selects it', async () => {
    const user = userEvent.setup();
    renderEditor();
    act(() => {
      fireEvent.click(nodeIn('hero'));
    });
    await user.click(screen.getByRole('button', { name: 'Insert a section' }));
    const dialog = screen.getByRole('dialog', { name: 'Insert a section' });
    await user.click(within(dialog).getByRole('option', { name: 'Quote' }));
    const sections = latest!.pages[0]!.sections;
    expect(sections.map((section) => section.id)).toEqual(['hero', 'quote-2', 'about']);
    expect(latest!.words['en']?.['lib.quote.text']).toBe('What a happy customer said about you.');
    expect(screen.queryByRole('dialog', { name: 'Insert a section' })).toBeNull();
  });
});

describe('swapping a picture', () => {
  it('chooses another file in Assets and keeps the alt text', async () => {
    const user = userEvent.setup();
    const start = sampleSite();
    start.pages[0]!.sections[1]!.children!.push({ id: 'about-pic', kind: 'picture', picture: { src: 'old-oven', alt: 'home.about.alt' } });
    start.words['en']!['home.about.alt'] = 'Our oven';
    renderEditor(null, start);
    fireEvent.click(nodeIn('about-pic'));
    await user.click(screen.getByRole('button', { name: 'Swap the picture' }));
    expect(screen.getByRole('tab', { name: 'Assets' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Choose the picture to show in its place. Its alt text stays.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Use Pizza in the oven' }));
    const node = findNode(latest!, 'about-pic')!.node;
    expect(node.kind === 'picture' ? node.picture : null).toEqual({ src: 'oven', alt: 'home.about.alt' });
    expect(screen.getByRole('tab', { name: 'Layers' }).getAttribute('aria-selected')).toBe('true');
  });
});

describe('motion on the canvas', () => {
  it('holds every appear still until Play runs it', async () => {
    const user = userEvent.setup();
    renderEditor();
    const still = () => editingFrame().querySelector('[class*="animate-none"]') !== null;
    expect(still()).toBe(true);
    fireEvent.click(nodeIn('hero'));
    await user.click(screen.getByRole('button', { name: 'Play' }));
    expect(still()).toBe(false);
  });
});

describe('the AI mark and the preview', () => {
  it('takes the mark away when it looks right', async () => {
    const user = userEvent.setup();
    renderEditor();
    expect(findNode(latest!, 'hero')!.node.ai).toBe(true);
    fireEvent.click(nodeIn('hero'));
    await user.click(screen.getByRole('button', { name: 'Looks right' }));
    expect(findNode(latest!, 'hero')!.node.ai).toBeUndefined();
  });

  it('draws the published copy, or says there is none', async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.click(screen.getByRole('button', { name: 'Preview as visitor' }));
    expect(screen.getByText('Nothing is published yet: visitors see no site.')).toBeTruthy();
  });

  it('opens the preview of what visitors see', async () => {
    const user = userEvent.setup();
    const published = sampleSite();
    renderEditor({ document: published, when: 'today at 10:42' });
    // The frames draw the page's box, never a landmark of their own.
    expect(document.querySelectorAll('.site-main').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('main.site-main')).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Preview as visitor' }));
    expect(screen.getByText('Preview as visitor: what visitors see now · published today at 10:42')).toBeTruthy();
    expect(screen.getByRole('main', { name: 'Preview as visitor' })).toBeTruthy();
    // The preview is the one main: the page it shows adds none inside it.
    expect(document.querySelectorAll('main')).toHaveLength(1);
  });
});

describe('data on the canvas', () => {
  it('makes sample rows from the columns an element draws', () => {
    const rows = sampleRows({ children: [{ id: 'f1', kind: 'field', column: 'dish_name' }, { id: 'f2', kind: 'field', column: 'price', as: 'money' }] });
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual({ id: 'sample-1', values: { dish_name: 'dish name 1', price: 9.5 } });
  });
});

// SPDX-License-Identifier: MIT
/**
 * The right panel:
 *
 *  1. Style for the selection: on Desktop a change is the node's own; on Phone the panel says it is an
 *     override, the property is marked as differing from Desktop, and "Reset to Desktop" takes it off. A value
 *     equal to Desktop's is no override. Hiding on one frame leaves the others as they were.
 *  2. The link picker: every kind the profile allows; a web address applies once it is a whole https one;
 *     Escape closes it and gives the focus back.
 *  3. The Page inspector with nothing selected: title and description words, the address checked (shape,
 *     the server's own, another page's), header and footer hidden on the page.
 *  4. The Theme: a token's hex in Light and Dark (Dark starts as Light's copy), the contrast it reaches, a face
 *     chosen from the list joins the theme's faces.
 *  4b. Motion: an appear is set, and Play runs the motion once.
 *  5. While the Designer works, nothing can be changed and the panel says so.
 *  5b. The header's place (top, a side, the foot) per frame, a menu's and a form's look, a stack that stays in view.
 *  6. "Count clicks" on a button: counted under its words to start with, under the name written after.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { findNode, type SiteDocument } from '@adminium/site';
import { useState } from 'react';
import { beforeAll, describe, expect, it } from 'vitest';

import { installTestI18n } from '../../../i18n/testing.js';
import { sampleSite } from '../canvas.fixture.js';
import { useCanvasDoc, type CanvasDoc } from '../model.js';
import { useCanvasView, type CanvasView } from '../useCanvasView.js';
import { linkSummary } from './LinkPicker.js';
import { RightPanel } from './RightPanel.js';
import { addressProblem, normalHex, resetOps, sectionsFor, shownOn, shownOps, styleKeyOps, themeColourOps, themeFaceOps } from './styleModel.js';

beforeAll(() => installTestI18n());

let latest: { doc: CanvasDoc; view: CanvasView } | null = null;

function Harness(props: { locked?: boolean; theme?: boolean; start?: SiteDocument }) {
  const doc = useCanvasDoc(props.start ?? sampleSite(), { profile: 'site' });
  const view = useCanvasView();
  const [inspect, setInspect] = useState<'theme' | null>(props.theme === true ? 'theme' : null);
  latest = { doc, view };
  return <RightPanel doc={doc} view={view} page="home" language="en" inspect={inspect} onInspect={setInspect} locked={props.locked === true} pictures={[{ id: 'logo', label: 'Logo' }, { id: 'logo-white', label: 'White logo' }]} settings={{ mail: ['contact.email'], tel: [] }} />;
}

const doc = () => latest!.doc.document;
const node = (id: string) => findNode(doc(), id)!.node;

/** The sample site with a button in its hero. */
function withButton(): SiteDocument {
  const site = sampleSite();
  site.words['en'] = { ...site.words['en'], 'hero.book': 'Book a table' };
  site.pages[0]!.sections[0]!.children.push({ id: 'hero-b', kind: 'button', label: 'hero.book', link: { kind: 'page', page: 'contact' } });
  return site;
}

describe('the pure parts', () => {
  it('overrides a key on a frame only where it differs, and resets it', () => {
    const heading = findNode(sampleSite(), 'hero-h')!.node;
    expect(styleKeyOps(heading, 'phone', 'textSize', '2xl')).toEqual([{ op: 'set', target: { node: 'hero-h' }, key: 'phone', value: { textSize: '2xl' } }]);
    const sized = { ...heading, style: { textSize: '3xl' as const }, phone: { textSize: '2xl' as const } };
    expect(styleKeyOps(sized, 'phone', 'textSize', '3xl')).toEqual([{ op: 'set', target: { node: 'hero-h' }, key: 'phone' }]);
    expect(resetOps(sized, 'phone', ['textSize'])).toEqual([{ op: 'set', target: { node: 'hero-h' }, key: 'phone' }]);
    expect(resetOps(sized, 'desktop', ['textSize'])).toEqual([]);
  });

  it('hides a node on one frame and leaves the others as they were', () => {
    const heading = findNode(sampleSite(), 'hero-h')!.node;
    const ops = shownOps(heading, 'desktop', false);
    let hidden = { ...heading };
    for (const op of ops) if (op.op === 'set') hidden = { ...hidden, [op.key]: op.value };
    expect([shownOn(hidden, 'desktop'), shownOn(hidden, 'tablet'), shownOn(hidden, 'phone')]).toEqual([false, true, true]);
    const back = shownOps(hidden, 'desktop', true);
    let shown = { ...hidden };
    for (const op of back) if (op.op === 'set') shown = { ...shown, [op.key]: op.value };
    expect([shownOn(shown, 'desktop'), shownOn(shown, 'tablet'), shownOn(shown, 'phone')]).toEqual([true, true, true]);
  });

  it('shows the sections each kind has', () => {
    const site = sampleSite();
    expect(sectionsFor(site, findNode(site, 'hero-h')!.node)).toEqual(['size', 'text', 'position', 'vis', 'motion']);
    expect(sectionsFor(site, findNode(site, 'hero')!.node)).toEqual(['size', 'layout', 'box', 'vis', 'motion']);
    expect(sectionsFor(site, site.header!)).toEqual(['size', 'layout', 'box', 'position', 'vis', 'motion']);
  });

  it('checks an address, a hex and a link line', () => {
    const site = sampleSite();
    expect(addressProblem(site, 'home', 'Big Page')).toBe('shape');
    expect(addressProblem(site, 'home', 'api')).toBe('reserved');
    expect(addressProblem(site, 'home', 'contact')).toBe('taken');
    expect(addressProblem(site, 'home', 'start')).toBeNull();
    expect(normalHex('ABC')).toBe('#aabbcc');
    expect(normalHex('#12345g')).toBeNull();
    expect(linkSummary(site, { kind: 'page', page: 'contact' }, 'en')).toBe('A page on this site: Contact');
  });

  it('starts Dark as a copy of Light and keeps the faces the theme uses', () => {
    const theme = sampleSite().theme!;
    const [op] = themeColourOps(theme, 'dark', 'bg', '#111111');
    const next = (op as { value: typeof theme }).value;
    expect(next.colors.dark?.bg).toBe('#111111');
    expect(next.colors.dark?.fg).toBe(theme.colors.light.fg);
    expect(next.colors.light.bg).toBe('#ffffff');
    const [face] = themeFaceOps(theme, 'heading', 'Inter', ['system-sans', 'system-serif', 'system-mono']);
    expect((face as { value: typeof theme }).value.fonts).toEqual({ heading: 'Inter', body: 'system-sans', faces: [{ family: 'Inter', weights: [400, 700] }] });
  });
});

describe('Style', () => {
  it('stands the header at a side or at the foot, where it always stays in view', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    act(() => latest!.view.select('hdr'));
    const where = screen.getByRole('radiogroup', { name: 'Where it stands' });
    expect(within(where).getByRole('radio', { name: 'Top' }).getAttribute('aria-checked')).toBe('true');
    screen.getByRole('switch', { name: 'Stick to the top' });
    await user.click(within(where).getByRole('radio', { name: 'Start' }));
    expect(node('hdr').style).toEqual({ place: 'start' });
    expect(screen.queryByRole('switch', { name: 'Stick to the top' })).toBeNull();
    // A phone has it at the top by itself, may have it at the side too when asked, or at the foot.
    act(() => latest!.view.setEdited('phone'));
    expect(within(screen.getByRole('radiogroup', { name: 'Where it stands' })).getByRole('radio', { name: 'Top' }).getAttribute('aria-checked')).toBe('true');
    expect(node('hdr').phone).toBeUndefined();
    await user.click(within(screen.getByRole('radiogroup', { name: 'Where it stands' })).getByRole('radio', { name: 'Start' }));
    expect(node('hdr').phone).toEqual({ place: 'start' });
    await user.click(within(screen.getByRole('radiogroup', { name: 'Where it stands' })).getByRole('radio', { name: 'Top' }));
    expect(node('hdr').phone ?? {}).toEqual({});
    await user.click(within(screen.getByRole('radiogroup', { name: 'Where it stands' })).getByRole('radio', { name: 'Bottom' }));
    expect(node('hdr').phone).toEqual({ place: 'bottom' });
    act(() => latest!.view.setEdited('desktop'));
    await user.click(within(screen.getByRole('radiogroup', { name: 'Where it stands' })).getByRole('radio', { name: 'Top' }));
    expect(node('hdr').style ?? {}).toEqual({});
  });

  it('gives a menu and a form their look, and keeps a stack in view', async () => {
    const user = userEvent.setup();
    const site = sampleSite();
    site.words['en'] = { ...site.words['en'], 'ask.send': 'Send', 'ask.done': 'Thank you', 'ask.name': 'Name' };
    site.pages[0]!.sections[0]!.children.push(
      { id: 'side', kind: 'stack', children: [] },
      { id: 'ask', kind: 'form', entry: 'asks', fields: [{ column: 'name', kind: 'text', label: 'ask.name' }], submit: 'ask.send', done: 'ask.done' },
    );
    render(<Harness start={site} />);
    act(() => latest!.view.select('hdr-nav'));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Look' }), 'Soft pads');
    expect(node('hdr-nav')).toMatchObject({ look: 'pads' });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Look' }), 'What suits its place');
    expect(node('hdr-nav')).not.toHaveProperty('look');
    act(() => latest!.view.select('ask'));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Look' }), 'A sentence with gaps');
    expect(node('ask')).toMatchObject({ look: 'sentence' });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Look' }), 'Boxes');
    expect(node('ask')).not.toHaveProperty('look');
    act(() => latest!.view.select('side'));
    await user.click(screen.getByRole('switch', { name: 'Stay in view while the page scrolls' }));
    expect(node('side').style).toEqual({ sticky: true });
    const keep = screen.getByRole('switch', { name: 'Keep the places in languages written from the right' });
    await user.click(keep);
    expect(node('side').style).toEqual({ sticky: true, mirror: false });
    await user.click(keep);
    expect(node('side').style).toEqual({ sticky: true });
    act(() => latest!.view.select('hero-h'));
    expect(screen.queryByRole('combobox', { name: 'Look' })).toBeNull();
  });

  it('changes the heading on Desktop, then overrides it on Phone and resets it', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    act(() => latest!.view.select('hero-h'));
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Heading · H1');

    await user.click(within(screen.getByRole('radiogroup', { name: 'Level' })).getByRole('radio', { name: 'H2' }));
    expect(node('hero-h')).toMatchObject({ level: 2 });

    await user.selectOptions(screen.getByRole('combobox', { name: 'Text style' }), 'Heading 1');
    expect(node('hero-h').style).toEqual({ textSize: '3xl' });

    act(() => latest!.view.setEdited('phone'));
    expect(screen.getByRole('status').textContent).toBe('Editing: Phone · override');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Text style' }), 'Heading 2');
    expect(node('hero-h').phone).toEqual({ textSize: '2xl' });
    expect(screen.getAllByRole('img', { name: 'Differs from Desktop' })).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Reset to Desktop: Text style' }));
    expect(node('hero-h').phone).toBeUndefined();
    expect(screen.queryByRole('img', { name: 'Differs from Desktop' })).toBeNull();

    act(() => {
      latest!.doc.undo();
    });
    expect(node('hero-h').phone).toEqual({ textSize: '2xl' });
  });

  it('puts a photograph behind words, shapes it, and lets a section run to the edges', async () => {
    const user = userEvent.setup();
    const site = sampleSite();
    site.pages[0]!.sections[0]!.children.push({ id: 'hero-photo', kind: 'picture', picture: { src: 'hero', decorative: true } });
    render(<Harness start={site} />);
    act(() => latest!.view.select('hero-photo'));
    await user.click(within(screen.getByRole('radiogroup', { name: 'Place' })).getByRole('radio', { name: 'Behind the rest' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Shape' }), 'Portrait (4:5)');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Keep in view' }), 'Top');
    expect(node('hero-photo').style).toMatchObject({ layer: 'behind', ratio: 'portrait', focus: 'top' });
    const turned = screen.getByRole('switch', { name: 'Turn over in languages written from the right' });
    await user.click(turned);
    expect(node('hero-photo').style).toMatchObject({ mirror: true });
    await user.click(turned);
    expect(node('hero-photo').style?.mirror).toBeUndefined();

    act(() => latest!.view.select('hero'));
    await user.click(within(screen.getByRole('radiogroup', { name: 'Content' })).getByRole('radio', { name: 'Edge to edge' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Darken the picture behind' }), 'From the start');
    expect(node('hero').style).toMatchObject({ content: 'full', shade: 'start' });
    // A phone may take the shade back; Desktop keeps it.
    act(() => latest!.view.setEdited('phone'));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Darken the picture behind' }), 'None');
    expect(node('hero').style).toMatchObject({ shade: 'start' });
  });

  it('puts a logo in place of a link’s words, and another for a dark page', async () => {
    const user = userEvent.setup();
    const site = sampleSite();
    site.pages[0]!.sections[0]!.children.push({ id: 'hero-home', kind: 'link', label: 'home.hero.heading', link: { kind: 'page', page: 'home' } });
    render(<Harness start={site} />);
    act(() => latest!.view.select('hero-home'));
    expect(screen.queryByRole('combobox', { name: 'Logo on a dark page' })).toBeNull();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Logo' }), 'Logo');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Logo on a dark page' }), 'White logo');
    expect(node('hero-home')).toMatchObject({ logo: { src: 'logo', dark: 'logo-white' } });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Logo on a dark page' }), 'The same one');
    expect(node('hero-home')).toMatchObject({ logo: { src: 'logo' } });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Logo' }), 'None: the link’s words');
    expect(node('hero-home')).not.toHaveProperty('logo');
  });

  it('sets an appear and plays the motion once', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    act(() => latest!.view.select('about'));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Appear' }), 'Slide up');
    expect(node('about').motion).toEqual({ appear: 'slide-up' });
    // A section's words don't come in one by one: that is a heading's.
    expect(within(screen.getByRole('combobox', { name: 'Appear' })).queryByRole('option', { name: 'Word by word' })).toBeNull();
    for (const [menu, choice] of [['Hover', 'Pull out'], ['At rest', 'Float'], ['With the pointer', 'Lean towards it'], ['With the scroll', 'Grow to full size']] as const) await user.selectOptions(screen.getByRole('combobox', { name: menu }), choice);
    expect(node('about').motion).toEqual({ appear: 'slide-up', hover: 'pull', idle: 'float', pointer: 'tilt', scroll: 'grow' });
    for (const menu of ['Hover', 'At rest', 'With the pointer', 'With the scroll']) await user.selectOptions(screen.getByRole('combobox', { name: menu }), '');
    expect(node('about').motion).toEqual({ appear: 'slide-up' });
    const play = screen.getByRole('button', { name: 'Play' });
    await user.click(play);
    expect(play.getAttribute('aria-pressed')).toBe('true');
    expect(latest!.view.said).toBe('Playing the motion once.');
    await waitFor(() => expect(play.getAttribute('aria-pressed')).toBe('false'), { timeout: 2500 });
  });

  it('hides an element on Phone only and names it', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    act(() => latest!.view.select('hero-h'));
    const group = screen.getByRole('group', { name: 'Shown on' });
    await user.click(within(group).getByRole('button', { name: 'Phone' }));
    expect(node('hero-h').phone).toEqual({ visible: false });
    expect(within(group).getByRole('button', { name: 'Phone' }).getAttribute('aria-pressed')).toBe('false');
    expect(within(group).getByRole('button', { name: 'Desktop' }).getAttribute('aria-pressed')).toBe('true');

    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Big line' } });
    expect(node('hero-h').name).toBe('Big line');
  });

  it('chooses where a button goes', async () => {
    const user = userEvent.setup();
    render(<Harness start={withButton()} />);
    act(() => latest!.view.select('hero-b'));
    const trigger = screen.getByRole('button', { name: 'A page on this site: Contact' });
    await user.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Link' });
    const kinds = within(dialog).getAllByRole('radio').map((radio) => radio.closest('label')!.textContent);
    expect(kinds).toEqual(['A page on this site', 'A row', 'A form', 'A web address', 'E-mail from a setting', 'Phone number from a setting']);
    expect((within(dialog).getByRole('radio', { name: 'A row' }) as HTMLInputElement).disabled).toBe(true);

    await user.click(within(dialog).getByRole('radio', { name: 'A web address' }));
    const field = within(dialog).getByRole('textbox', { name: 'A web address' });
    await user.type(field, 'example.com');
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(within(dialog).getByText('Use a whole address that starts with https://')).toBeTruthy();
    await user.clear(field);
    await user.type(field, 'https://example.com/book');
    expect(node('hero-b')).toMatchObject({ link: { kind: 'url', href: 'https://example.com/book' } });

    await user.click(within(dialog).getByRole('radio', { name: 'E-mail from a setting' }));
    expect(node('hero-b')).toMatchObject({ link: { kind: 'mail', setting: 'contact.email' } });

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Link' })).toBeNull();
    expect(document.activeElement?.textContent).toBe('E-mail from a setting: contact.email');
  });

  it('counts a button\'s clicks under its words, a name that can be changed, and stops', async () => {
    const user = userEvent.setup();
    render(<Harness start={withButton()} />);
    act(() => latest!.view.select('hero-b'));
    await user.click(screen.getByRole('switch', { name: 'Count clicks' }));
    expect(node('hero-b')).toMatchObject({ measure: 'Book a table' });
    const name = screen.getByRole('textbox', { name: 'Counted as' });
    await user.clear(name);
    await user.type(name, '  Book from the hero  ');
    expect(node('hero-b')).toMatchObject({ measure: 'Book from the hero' });
    await user.click(screen.getByRole('switch', { name: 'Count clicks' }));
    expect('measure' in node('hero-b')).toBe(false);
    expect(screen.queryByRole('textbox', { name: 'Counted as' })).toBeNull();
  });
});

describe('the Page inspector', () => {
  it('edits the page when nothing is selected', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'Welcome' } });
    expect(doc().words['en']?.['home.title']).toBe('Welcome');
    fireEvent.change(screen.getByRole('textbox', { name: 'Description' }), { target: { value: 'Hot oven.' } });
    expect(doc().words['en']?.['home.description']).toBe('Hot oven.');
    expect(screen.getByText('9/200')).toBeTruthy();

    const address = screen.getByRole('textbox', { name: 'Address' });
    fireEvent.change(address, { target: { value: 'contact' } });
    expect(address.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Another page has that address.')).toBeTruthy();
    fireEvent.change(address, { target: { value: 'start' } });
    expect(doc().pages[0]?.address).toBe('start');

    await user.click(screen.getByRole('checkbox', { name: 'Hide the footer on this page' }));
    expect(doc().pages[0]?.hideFooter).toBe(true);
  });
});

describe('the Theme', () => {
  it('edits a token, says its contrast and changes a face', async () => {
    const user = userEvent.setup();
    render(<Harness theme />);
    await user.click(screen.getByRole('button', { name: 'Text: Light #1d1b18, Dark #1d1b18' }));
    const editor = screen.getByRole('group', { name: 'Text' });
    expect(within(editor).getByText('Text on Page: 17.2:1 (needs 4.5)')).toBeTruthy();
    fireEvent.change(within(editor).getByRole('textbox', { name: 'Hex value' }), { target: { value: '#000' } });
    expect(doc().theme?.colors.light.fg).toBe('#000000');
    expect(doc().theme?.colors.dark).toBeUndefined();

    await user.click(within(editor).getByRole('radio', { name: 'Dark' }));
    fireEvent.change(within(screen.getByRole('group', { name: 'Text' })).getByRole('textbox', { name: 'Hex value' }), { target: { value: '#eeeeee' } });
    expect(doc().theme?.colors.dark?.fg).toBe('#eeeeee');
    expect(doc().theme?.colors.dark?.bg).toBe('#ffffff');

    await user.click(screen.getByRole('button', { name: 'Change: Headings' }));
    await user.click(within(screen.getByRole('listbox', { name: 'Change: Headings' })).getByRole('option', { name: /^Inter/ }));
    expect(doc().theme?.fonts.heading).toBe('Inter');
    expect(doc().theme?.fonts.faces.map((face) => face.family)).toEqual(['Inter']);

    await user.click(within(screen.getByRole('radiogroup', { name: 'Shadows' })).getByRole('radio', { name: 'Lifted' }));
    expect(doc().theme?.shadow).toBe('lifted');

    await user.click(screen.getByRole('button', { name: 'Close the theme' }));
    expect(screen.getByRole('textbox', { name: 'Title' })).toBeTruthy();
  });
});

describe('while the Designer works', () => {
  it('changes nothing and says so', () => {
    render(<Harness locked />);
    expect(screen.getByRole('status').textContent).toBe('You can edit again when the Designer stops.');
    expect((screen.getByRole('textbox', { name: 'Title' }) as HTMLInputElement).readOnly).toBe(true);
    act(() => latest!.view.select('hero-h'));
    expect((within(screen.getByRole('radiogroup', { name: 'Level' })).getByRole('radio', { name: 'H2' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

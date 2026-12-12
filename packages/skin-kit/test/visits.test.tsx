// SPDX-License-Identifier: MIT
// @vitest-environment happy-dom
/**
 * Visit counting on an app's customer side: the banner draws only what the
 * server's read asks for, in its words; Accept all, Reject all and Choose are
 * the same buttons and nothing is ticked; the Choose sheet and the panel are
 * dialogs; "Visit counting" is drawn by the app's footer link where it has
 * one, else under the page; every answer goes through the app's public client.
 */
import { act, StrictMode, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { visitBannerWords } from '../../legal-kit/src/visit-notice.js';
import { adoptVisitsLook, visitDirOf } from '../src/visits-drawn.js';
import { drawsVisits, VisitBanner, VisitCountingLink, visitStoreOf, type VisitChoiceClient, type VisitChoiceHere, type VisitChoiceRead } from '../src/visits.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const EN = visitBannerWords('en-US');
const AR = visitBannerWords('ar-EG');

function readOf(over: Partial<VisitChoiceHere> = {}, words = EN): VisitChoiceHere {
  return { state: 'ok', ask: ['measure', 'link'], groups: ['measure', 'link'], said: {}, optOut: false, footer: true, notice: false, held: false, since: {}, words, privacyNotice: 'https://shop.example/privacy', ...over };
}

interface Fake extends VisitChoiceClient {
  asked: string[];
  answers: unknown[];
  forgotten: number;
}

/** A public client whose server holds `read`, and answers as the server would. */
function fakeClient(first: VisitChoiceRead, options: { answer?: 'fails' | 'throws' } = {}): Fake {
  let read = first;
  const fake: Fake = {
    asked: [],
    answers: [],
    forgotten: 0,
    async visitChoice(opts) {
      fake.asked.push(opts?.language ?? '');
      return read;
    },
    async answerVisitChoice(groups) {
      fake.answers.push(groups);
      if (options.answer === 'throws') throw new Error('offline');
      if (options.answer === 'fails' || read.state !== 'ok') return { state: 'failed' };
      const said = { ...read.said, ...groups };
      const since = { ...read.since };
      for (const [group, value] of Object.entries(groups)) if (value === 'yes') since[group as 'measure'] = Date.UTC(2026, 11, 8);
      read = { ...read, ask: read.ask.filter((group) => said[group] === undefined), said, held: true, since };
      const { words: _words, privacyNotice: _notice, ...reply } = read;
      return reply;
    },
    async dontMeasureMyVisits(optOut = true) {
      fake.answers.push({ optOut });
      if (read.state !== 'ok') return { state: 'failed' };
      read = { ...read, optOut, held: true };
      return read;
    },
    async deleteMyHistory() {
      fake.forgotten += 1;
      if (options.answer === 'throws') throw new Error('offline');
      return options.answer !== 'fails';
    },
  };
  return fake;
}

let root: Root | null = null;
let host: HTMLElement;
async function draw(node: ReactNode): Promise<HTMLElement> {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<StrictMode>{node}</StrictMode>));
  await settle();
  return host;
}
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
}
async function press(element: Element | null | undefined): Promise<void> {
  expect(element).toBeTruthy();
  await act(async () => (element as HTMLElement).click());
  await settle();
}
const buttonsOf = (scope: ParentNode): HTMLButtonElement[] => [...scope.querySelectorAll('button')];
const named = (scope: ParentNode, name: string): HTMLButtonElement | undefined => buttonsOf(scope).find((button) => button.textContent === name);
const dialog = (): HTMLElement | null => document.querySelector('[role="dialog"]');

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  host?.remove();
  document.documentElement.lang = '';
});

describe('VisitBanner', () => {
  it('draws nothing without a client, off a customer surface, without words, or with nothing to ask', async () => {
    expect((await draw(<VisitBanner client={null} />)).innerHTML).toBe('');
    for (const read of [{ state: 'not-counted', reason: 'no-door' } as const, { state: 'failed' } as const, readOf({ words: undefined } as never), readOf({ ask: [], footer: false, held: false, notice: false })]) {
      const shown = await draw(<VisitBanner client={fakeClient(read)} />);
      expect(shown.querySelector('[data-kit-visits]')).toBeNull();
      await act(async () => root?.unmount());
    }
    expect(drawsVisits(null)).toBe(false);
  });

  it('asks in the page\'s language: the purposes, the privacy notice, three equal buttons, nothing ticked', async () => {
    document.documentElement.lang = 'en-GB';
    const client = fakeClient(readOf());
    const shown = await draw(<VisitBanner client={client} />);
    expect(client.asked).toEqual(['en-GB']);
    const band = shown.querySelector('[data-kit-visits="band"]')!;
    expect(band.getAttribute('dir')).toBe('ltr');
    expect(band.querySelector('[role="region"]')?.getAttribute('aria-labelledby')).toBe(band.querySelector('h2')?.id);
    expect(band.querySelector('h2')?.textContent).toBe(EN.title);
    const text = band.querySelector('p')!.textContent!;
    expect(text).toContain(EN.lead);
    expect(text).toContain(EN.groups.measure.doing);
    expect(text).toContain(EN.groups.link.doing);
    expect(band.querySelector('a')?.getAttribute('href')).toBe('https://shop.example/privacy');
    const buttons = buttonsOf(band);
    expect(buttons.map((button) => button.textContent)).toEqual([EN.acceptAll, EN.rejectAll, EN.choose]);
    expect(new Set(buttons.map((button) => button.className))).toEqual(new Set(['kit-vc-button']));
    expect(band.querySelector('[aria-checked="true"]')).toBeNull();
    // No footer link mounted: "Visit counting" is drawn under the page.
    expect(named(shown.querySelector('[data-kit-visits="foot"]')!, EN.footerLink)).toBeTruthy();
  });

  it('Accept all says yes to every group asked here, then the band goes and the answer is said', async () => {
    const client = fakeClient(readOf());
    const shown = await draw(<VisitBanner client={client} language="en-US" />);
    await press(named(shown, EN.acceptAll));
    expect(client.answers).toEqual([{ measure: 'yes', link: 'yes' }]);
    expect(shown.querySelector('[data-kit-visits="band"]')).toBeNull();
    expect(shown.querySelector('[role="status"]')?.textContent).toBe(EN.saved);
  });

  it('Reject all says no to every group', async () => {
    const client = fakeClient(readOf());
    const shown = await draw(<VisitBanner client={client} language="en-US" />);
    await press(named(shown, EN.rejectAll));
    expect(client.answers).toEqual([{ measure: 'no', link: 'no' }]);
  });

  it('Choose opens the sheet as a dialog: switches off, focus on its title, a saved choice per group, focus back', async () => {
    const client = fakeClient(readOf({ ask: ['link'], said: { measure: 'yes' } }));
    const shown = await draw(<VisitBanner client={client} language="en-US" />);
    const choose = named(shown, EN.choose)!;
    choose.focus();
    await press(choose);
    const sheet = dialog()!;
    expect(sheet.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(sheet.querySelector('h2'));
    const switches = [...sheet.querySelectorAll('[role="switch"]')];
    // A group said yes to shows on; one not answered is off.
    expect(switches.map((one) => one.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    expect(document.getElementById(switches[1]!.getAttribute('aria-labelledby')!)?.textContent).toBe(EN.groups.link.name);
    expect(document.getElementById(switches[1]!.getAttribute('aria-describedby')!)?.textContent).toBe(EN.groups.link.text);
    await press(switches[1]);
    await press(switches[0]);
    await press(named(sheet, EN.save));
    expect(client.answers).toEqual([{ measure: 'no', link: 'yes' }]);
    expect(dialog()).toBeNull();
    // The band went with the button that opened the sheet: focus goes to "Visit counting".
    expect(document.activeElement?.textContent).toBe(EN.footerLink);
  });

  it('gives focus back to Choose when the sheet closes and the band stays, and to "Visit counting" after Accept all', async () => {
    const shown = await draw(<VisitBanner client={fakeClient(readOf())} language="en-US" />);
    const choose = named(shown, EN.choose)!;
    choose.focus();
    await press(choose);
    await press(named(dialog()!, EN.close));
    expect(document.activeElement).toBe(choose);
    const accept = named(shown, EN.acceptAll)!;
    accept.focus();
    await press(accept);
    expect(document.activeElement?.textContent).toBe(EN.footerLink);
  });

  it('closes the sheet with Escape, Close or a press beside it, sending nothing', async () => {
    const client = fakeClient(readOf());
    const shown = await draw(<VisitBanner client={client} language="en-US" />);
    await press(named(shown, EN.choose));
    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(dialog()).toBeNull();
    await press(named(shown, EN.choose));
    await press(named(dialog()!, EN.close));
    expect(dialog()).toBeNull();
    await press(named(shown, EN.choose));
    await press(dialog()!.querySelector('.kit-vc-group'));
    expect(dialog()).not.toBeNull();
    await press(document.querySelector('.kit-vc-scrim'));
    expect(dialog()).toBeNull();
    expect(client.answers).toEqual([]);
  });

  it('says it failed, in an alert, when an answer does not go through, and keeps the band', async () => {
    for (const answer of ['fails', 'throws'] as const) {
      const client = fakeClient(readOf(), { answer });
      const shown = await draw(<VisitBanner client={client} language="en-US" />);
      await press(named(shown, EN.acceptAll));
      expect(shown.querySelector('[role="alert"]')?.textContent).toBe(EN.failed);
      expect(shown.querySelector('[data-kit-visits="band"]')).not.toBeNull();
      await act(async () => root?.unmount());
    }
  });

  it('is drawn right to left in Arabic, the buttons in the same order', async () => {
    const shown = await draw(<VisitBanner client={fakeClient(readOf({}, AR))} language="ar-EG" />);
    const band = shown.querySelector('[data-kit-visits="band"]')!;
    expect(band.getAttribute('dir')).toBe('rtl');
    expect(band.getAttribute('lang')).toBe('ar-EG');
    expect(buttonsOf(band).map((button) => button.textContent)).toEqual([AR.acceptAll, AR.rejectAll, AR.choose]);
    expect(visitDirOf('he')).toBe('rtl');
    expect(visitDirOf('de-DE')).toBe('ltr');
  });

  it('takes the app\'s privacy notice where the server sends none, and draws no link where neither has one', async () => {
    let shown = await draw(<VisitBanner client={fakeClient(readOf({ privacyNotice: null }))} language="en-US" privacyNotice="/legal/privacy" />);
    expect(shown.querySelector('[data-kit-visits="band"] a')?.getAttribute('href')).toBe('/legal/privacy');
    await act(async () => root?.unmount());
    shown = await draw(<VisitBanner client={fakeClient(readOf({ privacyNotice: null, groups: [] }))} language="en-US" />);
    expect(shown.querySelector('[data-kit-visits="band"] a')).toBeNull();
    expect(shown.querySelector('[data-kit-visits="band"] p')?.textContent).not.toContain(EN.groups.measure.doing);
  });

  it('tells and lets them say no where a measure only tells: "We measure visits · How · Say no"', async () => {
    const client = fakeClient(readOf({ ask: [], groups: ['measure'], notice: true, footer: true }));
    const shown = await draw(<VisitBanner client={client} language="en-US" />);
    const foot = shown.querySelector('[data-kit-visits="foot"]')!;
    expect(foot.textContent).toContain(EN.noticeLine);
    expect([...foot.querySelectorAll('a')].map((link) => link.textContent)).toEqual([EN.how]);
    await press(named(foot, EN.sayNo));
    expect(client.answers).toEqual([{ measure: 'no' }]);
    expect(shown.querySelector('[data-kit-visits="foot"]')?.textContent).not.toContain(EN.noticeLine);
  });

  it('draws the notice line without "How" where there is no privacy notice', async () => {
    const shown = await draw(<VisitBanner client={fakeClient(readOf({ ask: [], groups: ['measure'], notice: true, footer: false, privacyNotice: null }))} language="en-US" />);
    const foot = shown.querySelector('[data-kit-visits="foot"]')!;
    expect(foot.querySelector('a')).toBeNull();
    expect(named(foot, EN.footerLink)).toBeUndefined();
  });
});

describe('VisitCountingLink', () => {
  it('draws "Visit counting" in the app\'s footer, with its class, and the banner leaves its own out', async () => {
    const client = fakeClient(readOf());
    const shown = await draw(
      <>
        <VisitBanner client={client} language="en-US" />
        <footer>
          <VisitCountingLink client={client} language="en-US" className="shop-foot-link" />
        </footer>
      </>,
    );
    const feet = [...shown.querySelectorAll('[data-kit-visits="foot"]')];
    expect(feet).toHaveLength(1);
    expect(feet[0]!.closest('footer')).not.toBeNull();
    expect(feet[0]!.classList.contains('shop-foot-link')).toBe(true);
    expect(feet[0]!.hasAttribute('data-own')).toBe(false);
    // One read for both.
    expect(client.asked).toEqual(['en-US']);
  });

  it('draws nothing without a client', async () => {
    expect((await draw(<VisitCountingLink client={undefined} />)).innerHTML).toBe('');
  });

  it('opens the panel: each answer with its day, "Don\'t measure my visits" pressed while on, "Delete my history"', async () => {
    const client = fakeClient(readOf({ ask: [], said: { measure: 'yes', link: 'no' }, since: { measure: Date.UTC(2026, 11, 8) }, held: true }));
    const shown = await draw(<VisitCountingLink client={client} language="en-US" />);
    const link = named(shown, EN.footerLink)!;
    expect(link.getAttribute('aria-haspopup')).toBe('dialog');
    link.focus();
    await press(link);
    const panel = dialog()!;
    expect(link.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(panel.querySelector('h2'));
    const rows = [...panel.querySelectorAll('.kit-vc-row')].map((row) => [row.querySelector('dt')?.textContent, row.querySelector('dd')?.textContent]);
    expect(rows).toEqual([
      [EN.groups.measure.name, EN.yesSince.replace('{date}', new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short' }).format(Date.UTC(2026, 11, 8)))],
      [EN.groups.link.name, EN.no],
    ]);
    const optOut = named(panel, EN.optOut)!;
    expect(optOut.getAttribute('aria-pressed')).toBe('false');
    await press(optOut);
    expect(client.answers).toEqual([{ optOut: true }]);
    expect(named(dialog()!, EN.optOut)!.getAttribute('aria-pressed')).toBe('true');
    expect(shown.querySelector('[role="status"]')?.textContent).toBe(EN.optedOut);
    await press(named(dialog()!, EN.optOut));
    expect(client.answers).toEqual([{ optOut: true }, { optOut: false }]);
    await press(named(dialog()!, EN.deleteHistory));
    expect(client.forgotten).toBe(1);
    expect(shown.querySelector('[role="status"]')?.textContent).toBe(EN.deleted);
    await press(named(dialog()!, EN.close));
    expect(document.activeElement).toBe(link);
  });

  it('says "Yes" without a day it does not know, and goes from the panel to the sheet', async () => {
    const client = fakeClient(readOf({ ask: [], said: { measure: 'yes' }, held: true }));
    const shown = await draw(<VisitCountingLink client={client} language="en-US" />);
    await press(named(shown, EN.footerLink));
    expect(dialog()!.querySelector('dd')?.textContent).toBe(EN.yes);
    await press(named(dialog()!, EN.change));
    expect(dialog()!.getAttribute('data-kit-visits')).toBe('sheet');
    await press(named(dialog()!, EN.save));
    expect(client.answers).toEqual([{ measure: 'yes', link: 'no' }]);
  });

  it('leaves "Change each choice" out where nothing is asked here, and says a failed delete', async () => {
    const client = fakeClient(readOf({ ask: [], groups: [], said: { remember: 'yes' }, held: true, footer: false }), { answer: 'fails' });
    const shown = await draw(<VisitCountingLink client={client} language="en-US" />);
    await press(named(shown, EN.footerLink));
    expect(named(dialog()!, EN.change)).toBeUndefined();
    expect([...dialog()!.querySelectorAll('dt')].map((dt) => dt.textContent)).toEqual([EN.groups.remember.name]);
    await press(named(dialog()!, EN.deleteHistory));
    expect(shown.querySelector('[role="alert"]')?.textContent).toBe(EN.failed);
  });

  it('says a delete that throws as failed', async () => {
    const client = fakeClient(readOf({ ask: [], held: true }), { answer: 'throws' });
    expect(await visitStoreOf(client).forget()).toBe(false);
  });
});

describe('the store and the look', () => {
  it('reads once per language, takes one answer at a time, and keeps the read\'s words after an answer', async () => {
    const client = fakeClient(readOf());
    const store = visitStoreOf(client);
    expect(visitStoreOf(client)).toBe(store);
    store.load('en-US');
    store.load('en-US');
    await settle();
    expect(client.asked).toEqual(['en-US']);
    const first = store.answer({ measure: 'yes' });
    const second = store.answer({ measure: 'no' });
    const third = store.forget();
    expect(await Promise.all([first, second, third])).toEqual([true, false, false]);
    expect(store.choice?.words).toBe(EN);
    expect(store.choice?.privacyNotice).toBe('https://shop.example/privacy');
    expect(client.answers).toEqual([{ measure: 'yes' }]);
  });

  it('forgets a read whose language was changed before it came, and a read that throws', async () => {
    const slow = fakeClient(readOf());
    const store = visitStoreOf(slow);
    store.load('en-US');
    store.load('de-DE');
    await settle();
    expect(slow.asked).toEqual(['en-US', 'de-DE']);
    expect(store.choice).not.toBeNull();
    const broken: VisitChoiceClient = { ...fakeClient(readOf()), visitChoice: () => Promise.reject(new Error('offline')) };
    const failing = visitStoreOf(broken);
    failing.load('en-US');
    await settle();
    expect(failing.choice).toBeNull();
  });

  it('keeps no privacy notice when neither the answer nor the read had one', async () => {
    const client = fakeClient(readOf({ privacyNotice: undefined } as never));
    const store = visitStoreOf(client);
    store.load('en-US');
    await settle();
    await store.answer({ measure: 'yes' });
    expect(store.choice?.privacyNotice).toBeNull();
  });

  it('adopts its look once per document, as a constructed sheet, else as a style element', () => {
    const doc = document.implementation.createHTMLDocument('x');
    const before = doc.adoptedStyleSheets.length;
    adoptVisitsLook(doc);
    adoptVisitsLook(doc);
    expect(doc.adoptedStyleSheets.length).toBe(before + 1);
    expect(doc.querySelector('style[data-kit-visits]')).toBeNull();
    vi.stubGlobal(
      'CSSStyleSheet',
      class {
        replaceSync(): void {
          throw new Error('no constructed sheets here');
        }
      },
    );
    const older = document.implementation.createHTMLDocument('y');
    adoptVisitsLook(older);
    vi.unstubAllGlobals();
    expect(older.querySelector('style[data-kit-visits]')?.textContent).toContain('@layer kit-visits');
  });
});

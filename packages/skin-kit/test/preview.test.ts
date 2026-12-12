// SPDX-License-Identifier: MIT
/**
 * A CUSTOMER TAB TAKES A LOOK PREVIEW ONLY FROM THE STAFF PAGE THAT OPENED IT.
 *
 * Only with the fragment's one-time number, only from its opener, only from an
 * origin it trusts, only values the app's checkers keep; a shopper's tab (no
 * opener) asks nothing and shows nothing. The staff page answers a number it
 * gave out once, only at the customer side's origin.
 */
import { describe, expect, it, vi } from 'vitest';
import { createPreviewHost, newPreviewNonce, pictureTypeOf, previewKinds, previewNonceOf, readPreviewMessage, startPreview, type PreviewShape, type PreviewWindow } from '../src/preview.js';
import { checkTarget } from '../src/target.js';

const NONCE = 'a'.repeat(32);
const HEX = /^#[0-9a-f]{6}$/;
const SHAPE: PreviewShape = {
  prefix: 'maker-look-preview',
  columns: {
    look: (v) => v === 'workshop' || v === 'poster',
    page_bg: (v) => v === null || (typeof v === 'string' && HEX.test(v)),
    heading_face: (v) => v === null || v === 'bricolage',
    announcement_text: (v) => v === null || typeof v === 'string',
    announcement_link: (v) => v === null || (typeof v === 'string' && checkTarget(v, { routes: ['shop'] }) !== null),
    announcement_shown: (v) => typeof v === 'boolean',
  },
  lists: { lookSections: {}, footerLinks: { row: (row) => typeof row['url'] === 'string' && checkTarget(row['url'], { routes: [] }) !== null }, navPages: { max: 3 } },
};
const SETTINGS = { look: 'poster', page_bg: '#fff7ed', heading_face: 'bricolage', announcement_text: 'Winter kiln', announcement_shown: true };
// As the first app sends them: its lists beside the settings.
const VALUES = { settings: SETTINGS, lookSections: [], footerLinks: [{ label: 'Instagram', url: 'https://instagram.com/birchrow', position: 1 }], navPages: [] };

function fakeWindow(opener: boolean) {
  const sent: { message: unknown; origin: string }[] = [];
  let listener: ((event: MessageEvent) => void) | null = null;
  const openerWin = { postMessage: (message: unknown, origin: string) => sent.push({ message, origin }) };
  const win: PreviewWindow = {
    location: { hash: `#look-preview=${NONCE}` },
    opener: opener ? openerWin : null,
    addEventListener: (_type, l) => (listener = l),
    removeEventListener: () => (listener = null),
  };
  const deliver = (data: unknown, origin: string, source: unknown = openerWin) => listener?.({ data, origin, source } as MessageEvent);
  return { win, sent, deliver, openerWin, listening: () => listener !== null };
}

describe('the preview tab', () => {
  it('is only a tab opened with the fragment’s number', () => {
    expect(previewNonceOf(`#look-preview=${NONCE}`)).toBe(NONCE);
    expect(previewNonceOf('#look-preview=short')).toBeNull();
    expect(previewNonceOf('')).toBeNull();
    expect(newPreviewNonce()).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(newPreviewNonce()).not.toBe(newPreviewNonce());
  });

  it('asks nothing and shows nothing in a shopper’s tab, which has no opener', () => {
    const { win, sent } = fakeWindow(false);
    const onValues = vi.fn();
    expect(startPreview(SHAPE, { origins: ['https://shop.example'], onValues }, win)).toBeNull();
    expect(sent).toEqual([]);
    // Nor with no origin it can trust.
    expect(startPreview(SHAPE, { origins: ['javascript:x'], onValues }, fakeWindow(true).win)).toBeNull();
    expect(startPreview(SHAPE, { origins: ['https://shop.example'], onValues }, fakeWindow(true).win, '#elsewhere')).toBeNull();
  });

  it('asks its opener at the trusted origins only, and takes the values only from it, there, with its number', () => {
    const { win, sent, deliver, listening } = fakeWindow(true);
    const onValues = vi.fn();
    const onSaved = vi.fn();
    const tab = startPreview(SHAPE, { origins: ['https://shop.example', 'javascript:x', 'https://shop.example'], onValues, onSaved }, win)!;
    expect(sent).toEqual([{ message: { kind: 'maker-look-preview-ready', nonce: NONCE }, origin: 'https://shop.example' }]);
    deliver({ kind: 'maker-look-preview', nonce: NONCE, values: VALUES }, 'https://evil.example');
    deliver({ kind: 'maker-look-preview', nonce: NONCE, values: VALUES }, 'https://shop.example', {});
    deliver({ kind: 'maker-look-preview', nonce: 'b'.repeat(32), values: VALUES }, 'https://shop.example');
    deliver({ kind: 'maker-look-preview', nonce: NONCE, values: { ...VALUES, settings: { look: { evil: true } } } }, 'https://shop.example');
    expect(onValues).not.toHaveBeenCalled();
    deliver({ kind: 'maker-look-preview', nonce: NONCE, values: VALUES }, 'https://shop.example');
    expect(onValues).toHaveBeenCalledWith({ settings: SETTINGS, lists: { lookSections: [], footerLinks: VALUES.footerLinks, navPages: [] } });
    tab.askLive();
    expect(sent.at(-1)).toEqual({ message: { kind: 'maker-look-preview-live', nonce: NONCE }, origin: 'https://shop.example' });
    deliver({ kind: 'maker-look-preview-saved', nonce: NONCE, ok: true }, 'https://shop.example');
    expect(onSaved).toHaveBeenCalledWith(true);
    tab.stop();
    expect(listening()).toBe(false);
    tab.askLive();
    expect(sent).toHaveLength(2);
  });

  it('reads a message strictly, each value through the app’s checker', () => {
    const read = (values: unknown) => readPreviewMessage({ kind: 'maker-look-preview', nonce: NONCE, values }, SHAPE);
    expect(read({ ...VALUES, extra: 1 })).not.toBeNull();
    expect(read({ ...VALUES, navPages: [{ page: { a: 1 } }] })).toBeNull();
    expect(read({ ...VALUES, navPages: [{}, {}, {}, {}] })).toBeNull();
    expect(read({ ...VALUES, settings: { page_bg: 'x'.repeat(3000) } })).toBeNull();
    expect(read({ settings: [] })).toBeNull();
    // A value its checker refuses is left as saved; the rest still preview.
    const kept = read({ settings: { ...SETTINGS, page_bg: 'red; }', announcement_link: 'javascript:alert(1)', unknown: 'x' }, lists: { footerLinks: [{ label: 'Bad', url: 'javascript:x' }, { label: 'Good', url: 'https://ok.example/' }] } });
    expect(kept?.kind === 'values' ? kept.values : null).toEqual({ settings: { look: 'poster', heading_face: 'bricolage', announcement_text: 'Winter kiln', announcement_shown: true }, lists: { footerLinks: [{ label: 'Good', url: 'https://ok.example/' }] } });
    expect(readPreviewMessage({ kind: 'something-else', nonce: NONCE }, SHAPE)).toBeNull();
    expect(readPreviewMessage({ kind: 'maker-look-preview-ready', nonce: 'short' }, SHAPE)).toBeNull();
    expect(readPreviewMessage('maker-look-preview', SHAPE)).toBeNull();
    expect(readPreviewMessage({ kind: 'maker-look-preview-saved', nonce: NONCE, ok: 'yes' }, SHAPE)).toEqual({ kind: 'saved', nonce: NONCE, ok: false });
    expect(previewKinds('x')).toEqual({ ready: 'x-ready', values: 'x', live: 'x-live', saved: 'x-saved' });
  });
});

describe('the staff page', () => {
  function staff() {
    let listener: ((event: MessageEvent) => void) | null = null;
    const win = { addEventListener: (_t: 'message', l: (event: MessageEvent) => void) => (listener = l), removeEventListener: () => (listener = null) };
    const deliver = (data: unknown, origin: string, source: unknown) => listener?.({ data, origin, source } as MessageEvent);
    return { win, deliver, listening: () => listener !== null };
  }
  const tabWindow = () => {
    const got: { message: unknown; origin: string }[] = [];
    return { got, closed: false, postMessage: (message: unknown, origin: string) => got.push({ message, origin }) };
  };
  const values = { settings: { look: 'poster' }, lists: {} };

  it('answers a tab only for a number it gave out, once, at the customer side’s origin', async () => {
    const { win, deliver, listening } = staff();
    let saved = true;
    const host = createPreviewHost(SHAPE, { shopOrigin: 'https://shop.example', values: () => values, makeLive: () => Promise.resolve(saved), newNonce: () => NONCE }, win);
    const tab = tabWindow();
    // Not issued yet; then from the wrong origin; then from this very window.
    deliver({ kind: 'maker-look-preview-ready', nonce: NONCE }, 'https://shop.example', tab);
    expect(host.issue()).toBe(NONCE);
    deliver({ kind: 'maker-look-preview-ready', nonce: NONCE }, 'https://evil.example', tab);
    deliver({ kind: 'maker-look-preview-ready', nonce: NONCE }, 'https://shop.example', win);
    deliver({ kind: 'maker-look-preview-ready', nonce: NONCE }, 'https://shop.example', null);
    expect(tab.got).toEqual([]);
    deliver({ kind: 'maker-look-preview-ready', nonce: NONCE }, 'https://shop.example', tab);
    expect(tab.got).toEqual([{ message: { kind: 'maker-look-preview', nonce: NONCE, values }, origin: 'https://shop.example' }]);
    // The number is spent: another window saying it is not answered.
    const other = tabWindow();
    deliver({ kind: 'maker-look-preview-ready', nonce: NONCE }, 'https://shop.example', other);
    expect(other.got).toEqual([]);
    // The tab asks again after a reload: answered, as it is known.
    deliver({ kind: 'maker-look-preview-ready', nonce: NONCE }, 'https://shop.example', tab);
    expect(tab.got).toHaveLength(2);
    host.push();
    expect(tab.got).toHaveLength(3);
    deliver({ kind: 'maker-look-preview-live', nonce: NONCE }, 'https://shop.example', tab);
    await Promise.resolve();
    await Promise.resolve();
    expect(tab.got.at(-1)).toEqual({ message: { kind: 'maker-look-preview-saved', nonce: NONCE, ok: true }, origin: 'https://shop.example' });
    saved = false;
    deliver({ kind: 'maker-look-preview-live', nonce: NONCE }, 'https://shop.example', tab);
    await Promise.resolve();
    await Promise.resolve();
    expect(tab.got.at(-1)).toEqual({ message: { kind: 'maker-look-preview-saved', nonce: NONCE, ok: false }, origin: 'https://shop.example' });
    deliver('junk', 'https://shop.example', tab);
    tab.closed = true;
    host.push();
    expect(tab.got).toHaveLength(5);
    host.stop();
    expect(listening()).toBe(false);
  });

  it('says a save failed when the save throws, and sends nothing while it has no values', async () => {
    const { win, deliver } = staff();
    const host = createPreviewHost(SHAPE, { shopOrigin: 'https://shop.example', values: () => null, makeLive: () => Promise.reject(new Error('no')) }, win);
    const nonce = host.issue();
    const tab = tabWindow();
    deliver({ kind: 'maker-look-preview-ready', nonce }, 'https://shop.example', tab);
    host.push();
    expect(tab.got).toEqual([]);
    deliver({ kind: 'maker-look-preview-live', nonce }, 'https://shop.example', tab);
    await new Promise((r) => setTimeout(r, 0));
    expect(tab.got).toEqual([{ message: { kind: 'maker-look-preview-saved', nonce, ok: false }, origin: 'https://shop.example' }]);
  });
});

describe('an unsaved picture in the preview (kit 1.2)', () => {
  const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]).buffer;
  const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>').buffer as ArrayBuffer;
  const PICTURED: PreviewShape = { ...SHAPE, pictures: { hero_picture: { maxBytes: 64 } } };
  const kind = previewKinds('maker-look-preview').values;

  it('reads the picture by its bytes, and refuses one that is not what it says', () => {
    expect(pictureTypeOf(PNG)).toBe('image/png');
    expect(pictureTypeOf(SVG)).toBeNull();
    const read = (pictures: unknown) => readPreviewMessage({ kind, nonce: NONCE, values: { settings: SETTINGS, pictures } }, PICTURED);
    expect(read({ hero_picture: { type: 'image/png', bytes: PNG } })).toMatchObject({ values: { pictures: { hero_picture: { type: 'image/png' } } } });
    expect(read({ hero_picture: { type: 'image/png', bytes: SVG } })).toBeNull();
    expect(read({ hero_picture: { type: 'image/jpeg', bytes: PNG } })).toBeNull();
    expect(read({ hero_picture: { type: 'image/png', bytes: new ArrayBuffer(65) } })).toBeNull();
    // A column the shape names no picture for is ignored.
    expect(read({ other: { type: 'image/png', bytes: PNG } })?.kind).toBe('values');
    expect((read({ other: { type: 'image/png', bytes: PNG } }) as { values: { pictures?: unknown } }).values.pictures).toBeUndefined();
  });

  it('hands the app an object URL made in the tab, and drops it on the next values and on stop', () => {
    const { win, deliver } = fakeWindow(true);
    const made: string[] = [];
    const revoked: string[] = [];
    const objectUrl = { create: () => { made.push(`blob:x/${String(made.length)}`); return made.at(-1)!; }, revoke: (u: string) => revoked.push(u) };
    const onValues = vi.fn();
    const tab = startPreview(PICTURED, { origins: ['https://shop.example'], onValues, objectUrl }, win)!;
    deliver({ kind, nonce: NONCE, values: { settings: SETTINGS, pictures: { hero_picture: { type: 'image/png', bytes: PNG } } } }, 'https://shop.example');
    expect(onValues.mock.calls[0]?.[0].pictureUrls).toEqual({ hero_picture: 'blob:x/0' });
    deliver({ kind, nonce: NONCE, values: { settings: SETTINGS } }, 'https://shop.example');
    expect(revoked).toEqual(['blob:x/0']);
    expect(onValues.mock.calls[1]?.[0].pictureUrls).toBeUndefined();
    deliver({ kind, nonce: NONCE, values: { settings: SETTINGS, pictures: { hero_picture: { type: 'image/png', bytes: PNG } } } }, 'https://shop.example');
    tab.stop();
    expect(revoked).toEqual(['blob:x/0', 'blob:x/1']);
  });
});

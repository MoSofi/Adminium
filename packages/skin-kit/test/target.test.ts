// SPDX-License-Identifier: MIT
/**
 * AN OWNER'S LINK: what both shop apps kept before the check was shared, it
 * still keeps, and what either refused, it refuses. The one `mailto:` rule is
 * the broader of the two (letters outside ASCII kept), so no owner's saved
 * link is dropped by the move.
 */
import { describe, expect, it } from 'vitest';
import { checkTarget, linkShapeSafe, MAILTO_MAX } from '../src/target.js';

// One app lets an owner link to a list of its pages; the other to any of its route ids.
const OWNER_ROUTES = ['shop', 'pieces', 'postage', 'care', 'about', 'ask', 'order', 'again', 'wrong'];
const owner = (raw: string | null | undefined) => checkTarget(raw, { routes: OWNER_ROUTES });
const FIXED = ['home', 'shop', 'new', 'search', 'basket', 'find', 'sign-in', 'account', 'gift-cards', 'gift-balance', 'help-shipping', 'help-sizes', 'help-contact', 'about', 'privacy', 'terms'];
const isRoute = (id: string) => FIXED.includes(id) || /^(category|product):[A-Za-z0-9][A-Za-z0-9._~-]{0,119}$/.test(id);
const shop = (raw: string | null | undefined, tel = false) => checkTarget(raw, { routes: isRoute, tel });

describe('an owner’s link, with a list of pages', () => {
  it('is one of the pages by name, an https address or a mailto one', () => {
    expect(owner('postage')).toBe('postage');
    expect(owner('mailto:studio@birchrow.example')).toBe('mailto:studio@birchrow.example');
    expect(owner('MAILTO:studio@birchrow.example')).toBe('mailto:studio@birchrow.example');
    expect(owner(' pieces ')).toBe('pieces');
    expect(owner('https://birchrow.example/news')).toBe('https://birchrow.example/news');
    expect(owner('HTTPS://Birchrow.example')).toBe('https://birchrow.example/');
  });

  it('is nothing else', () => {
    for (const typed of ['', '   ', null, undefined, 'checkout', 'basket', 'product:coast-wal', 'http://birchrow.example', 'javascript:alert(1)', '//evil.example', 'https://', 'https://a b.example', 'https://user:pw@birchrow.example', 'mailto:a@b.example?bcc=c@d.example', 'mailto:', 'mailto:a@b', 'mailto:a b@c.example', 'data:text/html,x', 'tel:+15551234']) {
      expect(owner(typed), String(typed)).toBeNull();
    }
  });
});

describe('an owner’s link, with the app’s own route test', () => {
  it('is a route id, an https address or a mailto one', () => {
    expect(shop('gift-cards')).toBe('gift-cards');
    expect(shop(' product:basalt-shell ')).toBe('product:basalt-shell');
    expect(shop('https://example.com/sale')).toBe('https://example.com/sale');
    expect(shop('mailto:hello@example.com')).toBe('mailto:hello@example.com');
  });

  it('is nothing else, and a tel: number only when asked', () => {
    for (const bad of ['http://example.com', 'javascript:alert(1)', '/shop', '//evil.example', 'https://', 'https://user:pw@example.com', 'mailto:nobody', 'data:text/html,x', 'tel:+15551234', 'shop now', '', null]) expect(shop(bad), String(bad)).toBeNull();
    expect(shop('tel:+15551234', true)).toBe('tel:+15551234');
    expect(shop('TEL:+1-555-1234', true)).toBe('tel:+1-555-1234');
    expect(shop('tel:call-me', true)).toBeNull();
  });
});

describe('the one mailto rule', () => {
  it('keeps letters outside ASCII on both sides of the @', () => {
    expect(shop('mailto:jürgen@müller.example')).toBe('mailto:jürgen@müller.example');
    expect(owner('mailto:مرحبا@مثال.example')).toBe('mailto:مرحبا@مثال.example');
  });

  it('keeps no query, no fragment, no path, and nothing too long', () => {
    for (const bad of ['mailto:a@b.example?subject=x', 'mailto:a@b.example#x', 'mailto:a/b@c.example', 'mailto:a@@b.example', `mailto:${'a'.repeat(MAILTO_MAX)}@b.example`]) expect(owner(bad), bad).toBeNull();
  });

  it('shows a lookalike host in its written-out form', () => {
    expect(owner('https://exаmple.com/')).toBe('https://xn--exmple-4nf.com/');
    expect(owner(`https://example.com/${'a'.repeat(3000)}`)).toBeNull();
  });
});

// What a script link, a path or a hidden character looks like, in every case and dress.
const HOSTILE = [
  'javascript:alert(1)',
  'JaVaScRiPt:alert(1)',
  'javascript:alert',
  'javascript:document.cookie',
  '\x01javascript:alert(1)',
  'java\tscript:alert(1)',
  '\u202ejavascript:alert(1)',
  'sh\u200bop',
  'vbscript:msgbox',
  'data:text/html,<script>alert(1)</script>',
  'DATA:text/html;base64,PHNjcmlwdD4=',
  'blob:https://evil.example/x',
  'file:///etc/passwd',
  'http://evil.example',
  'https:evil.example',
  'https:/evil.example',
  '//evil.example',
  '/\\evil.example',
  '\\evil.example',
  '\\\\evil.example',
  '/shop',
  'shop\\x',
  'about:blank',
  'tel:+15551234',
];

describe('an owner’s link, with a route test that says yes to anything', () => {
  const anything = (raw: string) => checkTarget(raw, { routes: () => true });

  it('never asks the test about a scheme, a path, a backslash or a hidden character', () => {
    const asked: string[] = [];
    for (const bad of HOSTILE) expect(checkTarget(bad, { routes: (id) => (asked.push(id), true) }), JSON.stringify(bad)).toBeNull();
    expect(asked).toEqual([]);
  });

  it('still asks it about a plain route id or a scoped one', () => {
    expect(anything('shop')).toBe('shop');
    expect(anything('product:basalt-shell')).toBe('product:basalt-shell');
    expect(anything('page:the-pieces')).toBe('page:the-pieces');
    // Written like a scope but carrying more than a plain code: not a route id.
    expect(anything('product:a(1)')).toBeNull();
    expect(anything('product:a:b')).toBeNull();
  });

  it('keeps the addresses it always kept', () => {
    expect(anything('https://example.com/sale')).toBe('https://example.com/sale');
    expect(anything('mailto:hello@example.com')).toBe('mailto:hello@example.com');
    expect(checkTarget('tel:+15551234', { routes: () => true, tel: true })).toBe('tel:+15551234');
  });
});

describe('a mailto link can’t carry a header', () => {
  it('refuses an encoded line break or other control character', () => {
    for (const bad of ['mailto:victim@b.example%0aSubject:hi', 'mailto:victim@b.example%0D%0ABcc:c', 'mailto:a%0d@b.example', 'mailto:a@b.example%00', 'mailto:a@b.example%7F', 'mailto:a@b.example%1b']) expect(owner(bad), bad).toBeNull();
  });

  it('keeps every other character it kept: any but a space and @?#/ on each side', () => {
    for (const good of ["mailto:o'brien+shop@b.example", 'mailto:a%20b@c.example', 'mailto:a.b-c_d!$&*=^`{|}~@x.example', 'mailto:a%2Fb@c.example']) expect(owner(good), good).toBe(good);
    expect(owner(`mailto:${'a'.repeat(MAILTO_MAX - 'mailto:@b.example'.length)}@b.example`)).not.toBeNull();
  });
});

describe('the renderer’s last word on a link’s shape', () => {
  it('lets through a route id, an anchor and the allowed addresses', () => {
    for (const good of ['shop', 'product:basalt-shell', '#sk-story', 'https://example.com/', 'mailto:a@b.example', 'tel:+15551234']) expect(linkShapeSafe(good), good).toBe(true);
  });

  it('refuses what checkTarget refuses before it asks the routes', () => {
    for (const bad of [...HOSTILE.filter((one) => one !== 'tel:+15551234'), '', 'a b', 'mailto:a@b.example%0a', 'mailto:nobody', 'https://user:pw@example.com']) expect(linkShapeSafe(bad), JSON.stringify(bad)).toBe(false);
  });
});

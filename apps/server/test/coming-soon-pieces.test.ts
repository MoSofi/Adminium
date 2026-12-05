// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The pieces of coming soon (84-T22) that need no server: which address a
 * host or path names, the signed ticket and cookie, the pay page's token, the
 * page and the legal page as drawn, the preview bar, and the setting's own
 * schema.
 */
import { comingSoonSchema, isCalendarDay, SETTINGS_REGISTRY } from '@adminium/meta';
import { describe, expect, it } from 'vitest';

import { alwaysOpenWhileSoon, payTokenOf, readClaims, signClaims, soonTargetOf } from '../src/surfaces/coming-soon.js';
import { anyComingSoon, customerSurfacesOf } from '../src/surfaces/customer-surfaces.js';
import type { SurfaceSettings } from '../src/surfaces/settings.js';
import { previewBarHtml, renderComingSoonLegal, renderComingSoonPage } from '../src/surfaces/unavailable-page.js';

const t = (_key: string, fallback: string, args?: Record<string, unknown>) => fallback.replace(/\{(\w+)\}/g, (_, name: string) => String(args?.[name] ?? ''));

const settings: SurfaceSettings = {
  apps: { shop: { customerSurfaces: [{ id: 'trade', name: 'Trade' }, { id: 'shut', name: 'Shut', off: true }] }, 'shop~b': {} },
  domains: {
    'shop.example': { appKey: 'shop', side: 'customer' },
    'trade.example': { appKey: 'shop', side: 'customer', surface: 'trade' },
    'b.example': { appKey: 'shop', side: 'customer', instance: 'b' },
    'desk.example': { appKey: 'shop', side: 'staff' },
  },
  statuses: { shop: 'installed', 'shop~b': 'installed' },
  installs: { shop: { id: 'ins_a', connectionId: 'c1' }, 'shop~b': { id: 'ins_b', connectionId: 'c2' } },
  comingSoon: { shop: { main: { message: 'Soon.' }, shut: { message: 'never shown' } } },
};

describe('which address a request names', () => {
  it('reads a mapped host as its surface, and its own mount on it as its root', () => {
    expect(soonTargetOf(settings, 'shop.example', '/products/1')).toMatchObject({ address: 'shop', surfaceId: 'main', root: '/', rest: 'products/1', soon: { message: 'Soon.', opensOn: null } });
    expect(soonTargetOf(settings, 'SHOP.example:443', '/apps/shop/customer/_legal/notice')).toMatchObject({ root: '/', rest: '_legal/notice' });
    // Another surface of the same install, another install, a staff host: not coming soon.
    expect(soonTargetOf(settings, 'trade.example', '/')).toBeNull();
    expect(soonTargetOf(settings, 'b.example', '/')).toBeNull();
    expect(soonTargetOf(settings, 'desk.example', '/apps/shop/customer/')).toMatchObject({ address: 'shop', surfaceId: 'main' });
  });

  it('reads a mount on any other host as surface one of its install', () => {
    expect(soonTargetOf(settings, 'localhost:4600', '/apps/shop/customer/basket')).toMatchObject({ address: 'shop', root: '/apps/shop/customer/', rest: 'basket' });
    expect(soonTargetOf(settings, 'localhost', '/apps/shop/b/customer/')).toBeNull();
    expect(soonTargetOf(settings, 'localhost', '/apps/shop/staff/')).toBeNull();
    // An instance nobody declared is nobody's address.
    expect(soonTargetOf(settings, 'localhost', '/apps/shop/zz/customer/')).toBeNull();
    expect(soonTargetOf(settings, 'localhost', '/api/v1/public/config')).toBeNull();
  });

  it('never lets a switched-off surface be coming soon', () => {
    const shut = customerSurfacesOf(settings, 'shop').find((surface) => surface.id === 'shut')!;
    expect(shut).toMatchObject({ open: false, soon: null });
    expect(anyComingSoon(settings)).toBe(true);
    expect(anyComingSoon({ ...settings, comingSoon: { shop: {} } })).toBe(false);
    expect(anyComingSoon({ ...settings, comingSoon: undefined })).toBe(false);
  });

  it('keeps the doors that must keep working open', () => {
    for (const path of ['/api/v1/healthz', '/api/v1/payments/webhook/stripe', '/m/u/abc', '/m', '/api/v1/email/notices/postmark', '/api/v1/inbound/x', '/api/v1/add-ons/google-reviews/oauth/callback']) {
      expect(alwaysOpenWhileSoon(path), path).toBe(true);
    }
    for (const path of ['/', '/pay/abc', '/x/forms/a', '/api/v1/public/config', '/mail']) expect(alwaysOpenWhileSoon(path), path).toBe(false);
  });

  it('finds the link a pay page names, and none in its files or a checkout’s return', () => {
    expect(payTokenOf('/pay/tok123')).toBe('tok123');
    expect(payTokenOf('/pay/api/tok123/challenge')).toBe('tok123');
    expect(payTokenOf('/pay/api/back/nonce')).toBeNull();
    expect(payTokenOf('/pay/assets/index.js')).toBeNull();
    expect(payTokenOf('/pay')).toBeNull();
    expect(payTokenOf('/payments')).toBeNull();
  });
});

describe('the preview’s ticket and cookie', () => {
  const key = Buffer.alloc(32, 7);
  const claims = { k: 'c' as const, s: 'ses_1', u: 'usr_1', a: 'shop', v: 'main', h: 'shop.example', e: Date.now() + 1000, n: 'abc' };

  it('reads back what it signed, and nothing else', () => {
    const token = signClaims(key, claims);
    expect(readClaims(key, token)).toEqual(claims);
    expect(readClaims(Buffer.alloc(32, 8), token)).toBeNull();
    const [body, mac] = token.split('.') as [string, string];
    // The claims changed, the MAC kept: refused.
    const forged = Buffer.from(JSON.stringify({ ...claims, a: 'shop~b' })).toString('base64url');
    expect(readClaims(key, `${forged}.${mac}`)).toBeNull();
    expect(readClaims(key, `${body}.`)).toBeNull();
    expect(readClaims(key, body)).toBeNull();
    expect(readClaims(key, 'x'.repeat(3000))).toBeNull();
    // Well signed but not of this shape.
    const odd = signClaims(key, { ...claims, k: 'z' as never });
    expect(readClaims(key, odd)).toBeNull();
  });
});

describe('the pages', () => {
  it('draws the coming-soon page with no script, escaped, right to left in Arabic', () => {
    const html = renderComingSoonPage({ businessName: 'Birch & <Row>', logo: null, message: 'Line one\n<b>two</b>', opensOn: '1 March 2027', links: [{ href: '/_legal/notice', label: 'Legal notice' }], lang: 'ar-EG', t });
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('Birch &amp; &lt;Row&gt;');
    expect(html).toContain('Line one\n&lt;b&gt;two&lt;/b&gt;');
    expect(html).toContain('Opens on 1 March 2027');
    expect(html).toContain('<a href="/_legal/notice">Legal notice</a>');
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/adminium/i);
    const bare = renderComingSoonPage({ businessName: null, logo: null, message: null, opensOn: null, links: [], lang: 'en-US', t });
    expect(bare).toContain('dir="ltr"');
    expect(bare).not.toContain('<footer>');
    expect(bare).not.toContain('class="venue"');
  });

  it('draws a legal text as text, its links only to safe addresses', () => {
    const html = renderComingSoonLegal({
      heading: 'Legal notice',
      identity: ['Birch Row', 'Mill Lane <4>'],
      blocks: [
        { kind: 'heading', level: 1, text: 'Who' },
        { kind: 'para', text: [{ kind: 'text', text: 'Mail ' }, { kind: 'link', text: 'us', href: 'mailto:a@b.example' }] },
        { kind: 'list', ordered: true, items: [[{ kind: 'text', text: '<one>' }]] },
      ],
      back: '/',
      links: [],
      lang: 'en-US',
      t,
    });
    expect(html).toContain('<h2>Who</h2>');
    expect(html).toContain('<address>Birch Row<br>Mill Lane &lt;4&gt;</address>');
    expect(html).toContain('<a href="mailto:a@b.example" rel="noopener noreferrer">us</a>');
    expect(html).toContain('<ol><li>&lt;one&gt;</li></ol>');
    expect(html).toContain('<a class="back" href="/">Back</a>');
    expect(html).not.toMatch(/<script/i);
  });

  it('draws the preview bar with no script, saying orders are real', () => {
    const bar = previewBarHtml({ end: '/_preview/end', t });
    expect(bar).toContain('role="status"');
    expect(bar).toContain('Orders placed here are real.');
    expect(bar).toContain('href="/_preview/end"');
    expect(bar).not.toMatch(/<script/i);
  });
});

describe('the setting', () => {
  it('takes a real day and a short message, and nothing else', () => {
    expect(isCalendarDay('2027-03-01')).toBe(true);
    expect(isCalendarDay('2027-02-30')).toBe(false);
    expect(isCalendarDay('2027-3-1')).toBe(false);
    expect(comingSoonSchema.safeParse({ message: 'Hi', opensOn: '2028-02-29' }).success).toBe(true);
    expect(comingSoonSchema.safeParse({ message: 'x'.repeat(281) }).success).toBe(false);
    expect(comingSoonSchema.safeParse({ message: '  ' }).success).toBe(false);
    expect(comingSoonSchema.safeParse({ live: true }).success).toBe(false);
    const entry = SETTINGS_REGISTRY['surfaces.comingSoon'] as { schema: { safeParse: (value: unknown) => { success: boolean } }; portable?: boolean };
    expect(entry.schema.safeParse({ shop: { main: {} } }).success).toBe(true);
    expect(entry.schema.safeParse({ shop: { Main: {} } }).success).toBe(false);
    expect(entry.portable ?? false).toBe(false);
  });
});

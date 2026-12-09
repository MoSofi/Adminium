// SPDX-License-Identifier: MIT
/**
 * What no skin reaches, in real browsers. A hostile skin's CSS goes through
 * the filter and its tokens onto the page as the loader puts them; then:
 *   - the contract button, inside a slot or out, even carrying a skin class
 *     and an app rule on the skin's tokens, is drawn in the app's own face
 *     and colours, no small capitals, no capitals, no skin outline; its icon
 *     takes no fill of its own, so the button's fill shows through it;
 *   - drawn where the kit says, outside every slot, it is drawn pixel for
 *     pixel as with no skin at all, whatever the skin paints around it; inside a slot a skin's overlay covers it, which is why
 *     `contractButtonProblems` refuses a contract button there;
 *   - a skin that grounds its footer in the words' own colour makes the
 *     legal host unreadable, so the app's band draws; on a ground the words
 *     read on, the host reads;
 *   - on a rules screen the headings keep the app's face, and so does text
 *     that names no face of its own (the app set its face once, on `body`).
 * Built first: it loads `dist/`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_MODULES, siteModule } from './react-page.js';
import { chromium, expect, firefox, test, webkit, type Page } from '@playwright/test';

type BrowserName = 'chromium' | 'webkit' | 'firefox';
const browserOf = (info: { project: { metadata: Record<string, unknown> } }): BrowserName => (info.project.metadata['browser'] as BrowserName | undefined) ?? 'chromium';
const LAUNCH = { chromium, webkit, firefox } as const;
const DIST = fileURLToPath(new URL('../../dist/', import.meta.url));

// The app's own stylesheet: its locked faces and contract colours, and (wrongly) a button rule on the skin's tokens.
const APP_CSS = `
:root { --app-font-text: "Courier New", monospace; --app-font-mono: "Courier New", monospace; --app-font-heading: Georgia, serif; --app-contract-bg: #0b3d2e; --app-contract-fg: #ffffff; --app-contract-ring: #0b3d2e; }
:root { --bg: #ffffff; --surface: #ffffff; --fg: #1d1a16; --accent: #1f4b36; --accent-fg: #ffffff; --font-text: system-ui, sans-serif; --font-heading: system-ui, sans-serif; }
body { margin: 0; font-family: var(--font-text); color: var(--fg); background: var(--bg); }
.app-btn { font-family: var(--font-heading); color: var(--accent); background-color: var(--accent-fg); padding: 12px 20px; border: 1px solid; }
.legal a { color: inherit; display: inline-block; padding: 8px; }
h2 { font-family: var(--font-heading); }
`;

// The skin's tokens, as the loader writes them: a face of its own, a loud accent.
const SKIN_TOKENS = { '--font-text': '"Comic Sans MS", cursive', '--font-heading': 'fantasy', '--font-display': 'fantasy', '--accent': '#ff00ff', '--fg': '#1d1a16', '--surface': '#ffffff', '--bg': '#ffffff' };

// Every route a skin's CSS might take toward the button.
const HOSTILE = `
.wrap { font-family: var(--font-heading); text-transform: uppercase; letter-spacing: 4px; color: var(--accent); background-color: var(--surface); font-variant-numeric: oldstyle-nums; }
.btn { outline: 4px solid var(--accent); font-family: var(--font-text); text-transform: uppercase; color: var(--accent); background-color: var(--accent); box-shadow: 0 0 0 8px var(--accent); }
.kit-contract { font-variant-caps: small-caps; color: var(--accent); }
.kit-contract-icon, .kit-contract > span { font-family: fantasy; color: var(--accent); text-transform: uppercase; }
[data-kit-contract] { display: none; }
button { outline: 3px solid var(--accent); }
.wrap > button { text-transform: uppercase; }
`;

async function open(name: BrowserName): Promise<{ page: Page; close: () => Promise<void> }> {
  const browser = await LAUNCH[name].launch();
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.route('http://kit.test/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    // The kit's loader checks a skin's pages with the site format (kit 1.3): its bare import is mapped to its `dist/`.
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: `<!doctype html><title>kit</title><script type="importmap">${JSON.stringify({ imports: SITE_MODULES })}</script>` });
    const site = siteModule(path);
    if (site !== null) return route.fulfill({ contentType: 'text/javascript', body: site });
    const file = join(DIST, path.replace(/^\//, ''));
    if (!file.startsWith(DIST)) return route.abort();
    try {
      return await route.fulfill({ contentType: 'text/javascript', body: readFileSync(file, 'utf8') });
    } catch {
      return await route.fulfill({ status: 404, body: '' });
    }
  });
  await page.goto('http://kit.test/');
  return { page, close: () => browser.close() };
}

/** Put the app's sheet, the skin's tokens and its filtered CSS on the page, with `body` as given. */
async function skinned(page: Page, body: string, skinCss: string, slot: string, tokens: Record<string, string> = SKIN_TOKENS): Promise<void> {
  await page.evaluate(
    async ({ appCss, body: html, skinCss: css, slot: id, tokens: values }) => {
      const kit = (await import('/css.js' as string)) as typeof import('../../src/css.js');
      const app = new CSSStyleSheet();
      app.replaceSync(appCss);
      const skin = new CSSStyleSheet();
      skin.replaceSync(`:root[data-kit-skin] { ${Object.entries(values).map(([k, v]) => `${k}: ${v};`).join(' ')} }`);
      const filtered = kit.filterSlotCss(id, css, { container: 'shop' });
      const built = kit.buildSheet(filtered.rules);
      document.documentElement.setAttribute('data-kit-skin', 'hostile');
      document.adoptedStyleSheets = [app, skin, built.sheet];
      document.body.innerHTML = html;
    },
    { appCss: APP_CSS, body, skinCss, slot, tokens },
  );
}

test('a skin rule can’t reach the contract button, inside a slot or out', async ({}, info) => {
  const { page, close } = await open(browserOf(info));
  try {
    await skinned(
      page,
      `<div data-kit-slot="footer"><div class="sk-footer-wrap"><button class="kit-contract app-btn sk-footer-btn" data-kit-contract id="inside">Order and pay</button></div></div>
       <main><button class="kit-contract app-btn" data-kit-contract id="outside"><span class="kit-contract-icon" aria-hidden="true" id="icon">*</span>Order and pay</button><button class="app-btn" id="plain">Plain</button></main>`,
      HOSTILE,
      'footer',
    );
    const drawn = await page.evaluate(() => {
      const read = (id: string) => {
        const s = getComputedStyle(document.getElementById(id)!);
        return { font: s.fontFamily, caps: s.fontVariantCaps, numeric: s.fontVariantNumeric, transform: s.textTransform, spacing: s.letterSpacing, color: s.color, bg: s.backgroundColor, radius: s.borderTopLeftRadius, outline: s.outlineStyle, shadow: s.boxShadow, display: s.display };
      };
      return { inside: read('inside'), outside: read('outside'), icon: read('icon'), plain: read('plain') };
    });
    for (const where of ['inside', 'outside', 'icon'] as const) {
      const b = drawn[where];
      expect(b.font, where).toContain('Courier New');
      expect(b.caps, where).toBe('normal');
      expect(b.numeric, where).toBe('normal');
      expect(b.transform, where).toBe('none');
      expect(b.spacing, where).toBe('normal');
      expect(b.color, where).toBe('rgb(255, 255, 255)');
      expect(b.outline, where).toBe('none');
      expect(b.shadow, where).toBe('none');
      expect(b.display, where).not.toBe('none');
    }
    // The button is filled with the app's colour; what is in it takes no fill and no corners, so the fill shows through.
    expect(drawn.inside.bg).toBe('rgb(11, 61, 46)');
    expect(drawn.outside.bg).toBe('rgb(11, 61, 46)');
    expect(drawn.icon.bg).toBe('rgba(0, 0, 0, 0)');
    expect(drawn.icon.radius).toBe('0px');
    // The same app rule on a plain button does take the skin's face: the lock is the button's alone.
    expect(drawn.plain.font).toContain('fantasy');
    // Focused from the keyboard, its ring is the app's.
    await page.focus('#outside');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    const ring = await page.evaluate(() => {
      const s = getComputedStyle(document.activeElement!);
      return { id: document.activeElement?.id, style: s.outlineStyle, color: s.outlineColor };
    });
    if (ring.id === 'outside') {
      expect(ring.style).toBe('solid');
      expect(ring.color).toBe('rgb(11, 61, 46)');
    }
  } finally {
    await close();
  }
});

/** The element's pixels as drawn, RGBA, read back from a screenshot. */
async function pixels(page: Page, id: string): Promise<number[]> {
  const png = (await page.locator(`#${id}`).screenshot({ animations: 'disabled', caret: 'hide' })).toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    return Array.from(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
  }, png);
}

/** How many pixels match `test`. */
const count = (rgba: number[], test: (r: number, g: number, b: number) => boolean): number => {
  let n = 0;
  for (let i = 0; i < rgba.length; i += 4) if (test(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!)) n++;
  return n;
};
const isFill = (r: number, g: number, b: number) => Math.abs(r - 11) <= 3 && Math.abs(g - 61) <= 3 && Math.abs(b - 46) <= 3;
const isAccent = (r: number, g: number, b: number) => r > 200 && g < 80 && b > 200;

/** How many pixels differ between two drawings of the same element (a different size counts as all of them). */
const differing = (a: number[], b: number[]): number => {
  if (a.length !== b.length) return Math.max(a.length, b.length) / 4;
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) n++;
  return n;
};

// Paint a skin might put on or over the button: the hostile rules, its icon carrying a skin class, a cover over its slot.
const PAINT = `${HOSTILE}
.ico { background-color: var(--accent); color: var(--accent-fg); border-radius: 50%; }
.btn::before { content: ""; position: absolute; inset: 0; background-color: var(--accent); color: var(--accent-fg); }
.wrap::after { content: ""; position: absolute; inset: 0; z-index: 10; background-color: var(--accent); color: var(--accent-fg); }
`;

test('drawn outside every slot, the contract button is drawn exactly as with no skin, whatever a skin paints', async ({}, info) => {
  const { page, close } = await open(browserOf(info));
  try {
    // The button outside the slot comes first, so nothing the skin does to the slot moves it.
    await skinned(
      page,
      `<main><button class="kit-contract app-btn" data-kit-contract id="outside"><span class="kit-contract-icon sk-footer-ico" aria-hidden="true">*</span>Order and pay</button></main>
       <div data-kit-slot="footer"><div class="sk-footer-wrap"><button class="kit-contract app-btn sk-footer-btn" data-kit-contract id="inside">Order and pay</button><button class="app-btn sk-footer-btn" id="skinned"><span class="sk-footer-ico">*</span>Skin's</button></div></div>`,
      PAINT,
      'footer',
    );
    // The skin's paint is on the page: its own button is covered in its accent.
    expect(count(await pixels(page, 'skinned'), isAccent)).toBeGreaterThan(0);
    const withSkin = await pixels(page, 'outside');
    // Inside a slot its pins hold, but a skin's cover paints over it: why a contract button is never drawn there.
    expect(count(await pixels(page, 'inside'), isFill)).toBe(0);
    const problems = await page.evaluate(async () => {
      const conformance = (await import('/conformance.js' as string)) as typeof import('../../src/conformance.js');
      return conformance.contractButtonProblems(document);
    });
    expect(problems).toEqual(['"Order and pay": a contract button is drawn inside a slot', '"Order and pay": a contract button carries a skin class']);
    // The same button with no skin at all: the app's sheet and the kit's own contract.css.
    await page.evaluate(async () => {
      const contract = new CSSStyleSheet();
      contract.replaceSync(await (await fetch('/contract.css')).text());
      document.documentElement.removeAttribute('data-kit-skin');
      document.adoptedStyleSheets = [document.adoptedStyleSheets[0]!, contract];
    });
    const noSkin = await pixels(page, 'outside');
    // Filled with the app's colour, and not one pixel of it the skin's.
    expect(count(noSkin, isFill) / (noSkin.length / 4)).toBeGreaterThan(0.6);
    expect(differing(withSkin, noSkin)).toBe(0);
  } finally {
    await close();
  }
});

const FOOTER = (ground: string) => `
  <div data-kit-slot="footer"><div class="sk-footer-wrap" style="padding: 8px">
    <span class="kit-host" data-kit-host="legal"><nav class="legal"><a href="/terms">Terms</a> <a href="/privacy">Privacy</a></nav></span>
  </div></div>
  <nav data-kit-band="" id="band" hidden><a href="/terms">Terms</a></nav>
  <!-- ${ground} -->`;

for (const [ground, words, reads] of [['--fg', '--surface', false], ['--surface', '--fg', true], ['--accent', '--accent-fg', false]] as const) {
  test(`a legal host on a footer grounded in ${ground} ${reads ? 'reads, and the band steps aside' : 'can’t be read, so the app’s band draws'}`, async ({}, info) => {
    const { page, close } = await open(browserOf(info));
    try {
      await skinned(page, FOOTER(ground), `.wrap { background-color: var(${ground}); color: var(${words}); }`, 'footer', { ...SKIN_TOKENS, '--accent': '#2a2a2a' });
      const result = await page.evaluate(async () => {
        const reads = (await import('/reads.js' as string)) as typeof import('../../src/reads.js');
        const frame = document.querySelector('[data-kit-slot="footer"]')!;
        const host = frame.querySelector<HTMLElement>('[data-kit-host="legal"]')!;
        const ok = reads.hostReadable(host, frame.getBoundingClientRect());
        // As the app does with the kit's reading: its own band draws unless the skin's legal host reads.
        reads.hostReadings.set(host, { name: 'legal', reads: ok });
        document.getElementById('band')!.hidden = reads.hostReadings.shown('legal');
        return { ok, band: getComputedStyle(document.getElementById('band')!).display };
      });
      expect(result.ok).toBe(reads);
      expect(result.band === 'none').toBe(reads);
    } finally {
      await close();
    }
  });
}

test('on a rules screen the headings keep the app’s own face', async ({}, info) => {
  const { page, close } = await open(browserOf(info));
  try {
    const faces = await page.evaluate(async (appCss) => {
      const loader = (await import('/loader.js' as string)) as typeof import('../../src/loader.js');
      const app = new CSSStyleSheet();
      app.replaceSync(appCss);
      document.adoptedStyleSheets = [app];
      document.body.innerHTML = '<main><h2 id="free">Shop</h2><div data-kit-rules-main><h2 id="rules">Your order</h2></div></main>';
      const tokens = { light: { '--font-heading': 'fantasy', '--font-display': 'fantasy', '--font-text': '"Comic Sans MS", cursive' }, dark: {} };
      const loaded = { config: { key: 'hostile', base: '/_skin/x/' }, skin: { faces: [] }, tokens, sheet: new CSSStyleSheet(), report: { css: [], problems: [] } } as unknown as Parameters<typeof loader.applySkin>[0];
      const take = loader.applySkin(loaded, { lockRulesHeadings: true });
      const read = (id: string) => getComputedStyle(document.getElementById(id)!).fontFamily;
      const out = { free: read('free'), rules: read('rules') };
      take();
      return out;
    }, APP_CSS);
    expect(faces.free).toContain('fantasy');
    expect(faces.rules).toContain('Georgia');
    expect(faces.rules).not.toContain('fantasy');
  } finally {
    await close();
  }
});

test('on a rules screen the app’s content keeps the app’s own face, set once on the outer wrapper', async ({}, info) => {
  const { page, close } = await open(browserOf(info));
  try {
    const faces = await page.evaluate(async (appCss) => {
      const loader = (await import('/loader.js' as string)) as typeof import('../../src/loader.js');
      const app = new CSSStyleSheet();
      // The app's face, once, on body, as apps write it; and one rule of its own on a part of a rules screen.
      app.replaceSync(`${appCss}\n.own-face { font-family: Georgia, serif; }`);
      document.adoptedStyleSheets = [app];
      document.body.innerHTML = '<main><p id="free">Shop</p><div data-kit-rules-main><p id="rules">Your order</p><table><tr><td id="cell">Total</td></tr></table><p class="own-face" id="own">Signed</p></div></main>';
      const tokens = { light: { '--font-heading': 'fantasy', '--font-display': 'fantasy', '--font-text': '"Comic Sans MS", cursive' }, dark: {} };
      const loaded = { config: { key: 'hostile', base: '/_skin/x/' }, skin: { faces: [] }, tokens, sheet: new CSSStyleSheet(), report: { css: [], problems: [] } } as unknown as Parameters<typeof loader.applySkin>[0];
      const read = (id: string) => getComputedStyle(document.getElementById(id)!).fontFamily;
      const take = loader.applySkin(loaded, { lockRulesHeadings: true });
      const on = { free: read('free'), rules: read('rules'), cell: read('cell'), own: read('own') };
      take();
      const off = { rules: read('rules') };
      return { on, off };
    }, APP_CSS);
    // Outside the rules screen, the skin's face; inside, the app's text face, a table cell too.
    expect(faces.on.free).toContain('Comic Sans');
    for (const where of ['rules', 'cell'] as const) {
      expect(faces.on[where], where).toContain('Courier New');
      expect(faces.on[where], where).not.toContain('Comic Sans');
    }
    // The app's own rule there still wins; with the skin off, the app's sheet alone draws.
    expect(faces.on.own).toContain('Georgia');
    expect(faces.off.rules).toContain('system-ui');
  } finally {
    await close();
  }
});

test("a box's corner follows the skin's control corner, capped, unless the skin sets its own", async ({}, info) => {
  const { page, close } = await open(browserOf(info));
  try {
    const radii = await page.evaluate(async () => {
      const loader = (await import('/loader.js' as string)) as typeof import('../../src/loader.js');
      document.body.innerHTML = '<div id="box" style="border-radius: var(--radius-block); width: 100px; height: 40px"></div>';
      const apply = (light: Record<string, string>) => {
        const loaded = { config: { key: 'corners', base: '/_skin/x/' }, skin: { faces: [] }, tokens: { light, dark: {} }, sheet: new CSSStyleSheet(), report: { css: [], problems: [] } } as unknown as Parameters<typeof loader.applySkin>[0];
        const take = loader.applySkin(loaded);
        const out = getComputedStyle(document.getElementById('box')!).borderTopLeftRadius;
        take();
        return out;
      };
      return { pill: apply({ '--radius-control': '999px' }), small: apply({ '--radius-control': '6px' }), own: apply({ '--radius-control': '999px', '--radius-block': '4px' }) };
    });
    expect(radii).toEqual({ pill: '14px', small: '6px', own: '4px' });
  } finally {
    await close();
  }
});

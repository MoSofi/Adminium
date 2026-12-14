// SPDX-License-Identifier: MIT
/**
 * `surface.json` and `demo.json`, the files a build writes beside
 * `index.html`: the documents as pure functions, then the plugins that write
 * them only in the build they belong to.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { DEMO_LOCALES, demoJsonIssues } from '../../src/demo/index.js';
import type { SurfaceNavEntry } from '../../src/url.js';
import {
  adminiumApp,
  buildDemoJson,
  buildSurfaceJson,
  demoJsonPlugin,
  SURFACE_JSON_VERSION,
  surfaceJsonPlugin,
  type DemoEmitOptions,
  type EmitPlugin,
} from '../../src/vite/index.js';

let out: string | null = null;
afterEach(() => {
  if (out !== null) rmSync(out, { recursive: true, force: true });
  out = null;
  vi.restoreAllMocks();
});

/** Run one emitter as a build would, and give the file it would write. */
function run(plugin: EmitPlugin, base: string, file: string): string {
  vi.spyOn(console, 'info').mockImplementation(() => {});
  out = mkdtempSync(join(tmpdir(), 'app-kit-emit-'));
  mkdirSync(join(out, 'dist'));
  plugin.configResolved({ root: out, base, build: { outDir: 'dist' } });
  plugin.writeBundle();
  return join(out, 'dist', file);
}

// ── surface.json ─────────────────────────────────────────────────────────────

type V = 'home' | 'orders' | 'entry';

const NAV: (SurfaceNavEntry<V> & { labelKey: string })[] = [
  { id: 'home', path: 'home', view: 'home', side: 'staff', icon: 'house', labelKey: 'nav.home' },
  { id: 'orders', path: 'orders', view: 'orders', side: 'staff', persona: 'floor', requires: 'table:@settings:update', labelKey: 'nav.orders' },
  { id: 'entry', path: '', view: 'entry', side: 'customer', labelKey: 'nav.entry' },
];

const SURFACE_MESSAGES = {
  'en-US': { 'nav.home': 'Home', 'nav.orders': 'Orders', 'nav.entry': 'Portal', app: 'Demo' },
  'de-DE': { 'nav.home': 'Start', 'nav.orders': 'Aufträge', 'nav.entry': 'Portal', app: 'Demo' },
};

const SURFACE = { appKey: 'clients', nav: NAV, appLabelKey: 'app', messages: SURFACE_MESSAGES };

describe('buildSurfaceJson', () => {
  it('writes only the side being built', () => {
    expect(buildSurfaceJson('staff', SURFACE).nav.map((n) => n.id)).toEqual(['home', 'orders']);
    expect(buildSurfaceJson('customer', SURFACE).nav.map((n) => n.id)).toEqual(['entry']);
  });

  it("carries every locale, not the builder's", () => {
    const doc = buildSurfaceJson('staff', SURFACE);
    expect(doc.nav[0]?.labels).toEqual({ 'en-US': 'Home', 'de-DE': 'Start' });
    expect(doc.appLabels).toEqual({ 'en-US': 'Demo', 'de-DE': 'Demo' });
  });

  it('stamps the version, the app key and the side', () => {
    const doc = buildSurfaceJson('staff', SURFACE);
    expect([doc.v, doc.appKey, doc.side]).toEqual([SURFACE_JSON_VERSION, 'clients', 'staff']);
  });

  it('keeps icon, persona and requires optional rather than emitting nulls', () => {
    const [home, orders] = buildSurfaceJson('staff', SURFACE).nav;
    expect(home).not.toHaveProperty('persona');
    expect(home).not.toHaveProperty('requires');
    expect(orders).not.toHaveProperty('icon');
    expect(orders?.persona).toBe('floor');
    expect(orders?.requires).toBe('table:@settings:update');
  });

  it('THROWS on a missing translation instead of falling back to English', () => {
    const holes = { ...SURFACE_MESSAGES, 'de-DE': { ...SURFACE_MESSAGES['de-DE'], 'nav.home': '' } };
    expect(() => buildSurfaceJson('staff', { ...SURFACE, messages: holes })).toThrow(/de-DE.*nav\.home/);
  });

  it('refuses an absolute nav path', () => {
    const bad = [{ ...NAV[0], path: '/home' } as (typeof NAV)[number]];
    expect(() => buildSurfaceJson('staff', { ...SURFACE, nav: bad })).toThrow(/must not start with/);
  });
});

describe('surfaceJsonPlugin', () => {
  it('writes surface.json on a surface build, for its side', () => {
    const written = run(surfaceJsonPlugin(SURFACE, { env: { VITE_ADMINIUM_SURFACE_SIDE: 'customer' } }), '/apps/clients/customer/', 'surface.json');
    expect(JSON.parse(readFileSync(written, 'utf8'))).toEqual(buildSurfaceJson('customer', SURFACE));
  });

  it('writes nothing in a build with no side, or a side it does not know', () => {
    expect(existsSync(run(surfaceJsonPlugin(SURFACE, { env: {} }), '/', 'surface.json'))).toBe(false);
    rmSync(out!, { recursive: true, force: true });
    expect(existsSync(run(surfaceJsonPlugin(SURFACE, { env: { VITE_ADMINIUM_SURFACE_SIDE: 'both' } }), '/', 'surface.json'))).toBe(false);
  });

  it('is a build-only plugin', () => {
    expect(surfaceJsonPlugin(SURFACE)).toMatchObject({ name: 'adminium:surface-json', apply: 'build' });
  });
});

// ── demo.json ────────────────────────────────────────────────────────────────

const words: Record<string, string> = {
  'nav.till': 'Till',
  'nav.floor': 'Floor',
  'do.pay': 'Take a payment',
  'mode.cafe': 'Café',
  'mode.shop': 'Shop',
  'who.guest': 'Guest',
  'who.staff': 'Staff',
  'who.staff.line': 'Runs the till',
  'clock.15m': '+15 min',
  'clock.reset': 'Back to this morning',
  'note.demo': 'Sample data, reset nightly',
  'addon.loyalty': 'Loyalty',
};
const DEMO_MESSAGES = Object.fromEntries(DEMO_LOCALES.map((l) => [l, Object.fromEntries(Object.entries(words).map(([k, v]) => [k, `${v} (${l})`]))]));

const DEMO: DemoEmitOptions = {
  appKey: 'pos',
  dir: 'point-of-sale',
  frames: ['tablet', 'phone'],
  screens: [
    { id: 'till', view: 'register', icon: 'receipt', labelKey: 'nav.till', shortcuts: [{ id: 'pay', icon: 'credit-card', labelKey: 'do.pay' }] },
    { id: 'floor', view: 'floor', icon: 'layout-grid', side: 'staff', labelKey: 'nav.floor' },
  ],
  modes: [{ id: 'service', options: [{ id: 'restaurant', labelKey: 'mode.cafe' }, { id: 'retail', labelKey: 'mode.shop' }] }],
  toggles: ['online'],
  messages: DEMO_MESSAGES,
};
const CONTEXT = { appKey: 'pos', dir: 'point-of-sale', addOnKeys: new Set(['loyalty']) };

describe('buildDemoJson', () => {
  it("writes the app's screens, shortcuts and modes with labels in all eight languages", () => {
    const doc = buildDemoJson(DEMO);
    expect(doc.base).toBe('/demo/point-of-sale/app/');
    expect(doc.screens[0]?.shortcuts?.[0]?.labels['ar-EG']).toBe('Take a payment (ar-EG)');
    expect(doc.screens[1]?.side).toBe('staff');
    expect(Object.keys(doc.screens[1]!.labels).sort()).toEqual([...DEMO_LOCALES].sort());
    expect(demoJsonIssues(doc, CONTEXT)).toEqual([]);
  });

  it('writes the same document as before for an app that declares no note, who or step icon', () => {
    const doc = buildDemoJson({ ...DEMO, personas: [{ id: 'staff', labelKey: 'who.staff' }], clock: { advance: [{ id: '15m', labelKey: 'clock.15m' }], reset: true } });
    expect(doc).not.toHaveProperty('note');
    expect(doc.personas?.[0]).toEqual({ id: 'staff', labels: expect.any(Object) });
    expect(doc.clock?.advance[0]).toEqual({ id: '15m', labels: expect.any(Object) });
    expect(Object.keys(doc)).toEqual(['v', 'appKey', 'base', 'frames', 'screens', 'personas', 'modes', 'toggles', 'clock']);
  });

  it('throws on a missing translation rather than falling back to English', () => {
    const messages = { ...DEMO_MESSAGES, 'cs-CZ': { ...DEMO_MESSAGES['cs-CZ'], 'do.pay': '' } };
    expect(() => buildDemoJson({ ...DEMO, messages })).toThrow('no cs-CZ string for "do.pay"');
    const { ['zh-TW']: _gone, ...seven } = DEMO_MESSAGES;
    expect(() => buildDemoJson({ ...DEMO, messages: seven })).toThrow('no zh-TW messages');
  });

  it('writes persona icons, step icons and a reset named in all eight languages', () => {
    const doc = buildDemoJson({
      ...DEMO,
      personas: [{ id: 'guest', icon: 'user-round', labelKey: 'who.guest' }, { id: 'staff', labelKey: 'who.staff' }],
      clock: { advance: [{ id: '15m', icon: 'clock', labelKey: 'clock.15m' }], reset: { labelKey: 'clock.reset' } },
    });
    expect(doc.personas).toEqual([
      { id: 'guest', icon: 'user-round', labels: expect.objectContaining({ 'en-US': 'Guest (en-US)' }) },
      { id: 'staff', labels: expect.objectContaining({ 'zh-TW': 'Staff (zh-TW)' }) },
    ]);
    expect(doc.clock?.advance[0]?.icon).toBe('clock');
    expect(doc.clock?.reset).toEqual({ labels: expect.objectContaining({ 'ar-EG': 'Back to this morning (ar-EG)' }) });
    expect(demoJsonIssues(doc, CONTEXT)).toEqual([]);
  });

  it("writes a persona's who line, the card's note and add-ons in all eight languages", () => {
    const doc = buildDemoJson({
      ...DEMO,
      personas: [{ id: 'staff', labelKey: 'who.staff', who: { labelKey: 'who.staff.line' } }, { id: 'guest', labelKey: 'who.guest' }],
      note: { labelKey: 'note.demo' },
      addOns: [{ key: 'loyalty', labelKey: 'addon.loyalty' }],
    });
    const [staff, guest] = doc.personas ?? [];
    expect(Object.keys(staff?.who?.labels ?? {}).sort()).toEqual([...DEMO_LOCALES].sort());
    expect(staff?.who?.labels['da-DK']).toBe('Runs the till (da-DK)');
    expect(guest).not.toHaveProperty('who');
    expect(doc.note?.labels['fr-FR']).toBe('Sample data, reset nightly (fr-FR)');
    expect(doc.addOns).toEqual([{ key: 'loyalty', labels: expect.objectContaining({ 'cs-CZ': 'Loyalty (cs-CZ)' }) }]);
    expect(demoJsonIssues(doc, CONTEXT)).toEqual([]);
    const messages = { ...DEMO_MESSAGES, 'fr-FR': { ...DEMO_MESSAGES['fr-FR'], 'who.staff.line': '' } };
    expect(() => buildDemoJson({ ...DEMO, messages, personas: [{ id: 'staff', labelKey: 'who.staff', who: { labelKey: 'who.staff.line' } }] })).toThrow(
      'no fr-FR string for "who.staff.line"',
    );
  });
});

describe('demoJsonPlugin', () => {
  it('writes demo.json in the demo build, and nothing in any other', () => {
    const written = run(demoJsonPlugin(DEMO, { env: {} }), '/demo/point-of-sale/app/', 'demo.json');
    expect(JSON.parse(readFileSync(written, 'utf8'))).toEqual(buildDemoJson(DEMO));
    rmSync(out!, { recursive: true, force: true });
    expect(existsSync(run(demoJsonPlugin(DEMO, { env: {} }), '/', 'demo.json'))).toBe(false);
    rmSync(out!, { recursive: true, force: true });
    expect(existsSync(run(demoJsonPlugin(DEMO, { env: { VITE_ADMINIUM_SURFACE_SIDE: 'staff' } }), '/demo/point-of-sale/app/', 'demo.json'))).toBe(false);
  });

  it("fails a demo build whose base is not this app's", () => {
    expect(() => run(demoJsonPlugin(DEMO, { env: {} }), '/demo/point-of-sale/', 'demo.json')).toThrow('demo lives at "/demo/point-of-sale/app/"');
  });

  it('reads the side from the shell when no env is passed', () => {
    process.env['VITE_ADMINIUM_SURFACE_SIDE'] = 'customer';
    try {
      expect(existsSync(run(demoJsonPlugin(DEMO), '/demo/point-of-sale/app/', 'demo.json'))).toBe(false);
      rmSync(out!, { recursive: true, force: true });
      expect(existsSync(run(surfaceJsonPlugin(SURFACE), '/apps/clients/customer/', 'surface.json'))).toBe(true);
    } finally {
      delete process.env['VITE_ADMINIUM_SURFACE_SIDE'];
    }
  });
});

describe('adminiumApp emit', () => {
  it('adds the emitters it is given, reading the same env', () => {
    const plugins = adminiumApp({ env: { VITE_ADMINIUM_SURFACE_SIDE: 'staff' }, emit: { surface: SURFACE, demo: DEMO } });
    expect(plugins.map((p) => p.name)).toEqual(['adminium:app', 'adminium:surface-json', 'adminium:demo-json']);
    const written = run(plugins[1] as EmitPlugin, '/apps/clients/staff/', 'surface.json');
    expect(JSON.parse(readFileSync(written, 'utf8')).side).toBe('staff');
    rmSync(out!, { recursive: true, force: true });
    expect(existsSync(run(plugins[2] as EmitPlugin, '/demo/point-of-sale/app/', 'demo.json'))).toBe(false);
  });
});

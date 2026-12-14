// SPDX-License-Identifier: MIT
/**
 * What a build inlines, and where the dev server sends the API.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
  ADMINIUM_FLAGS,
  adminiumApp,
  buildDefine,
  DEFAULT_DEV_API,
  devProxy,
  type ConfigPlugin,
} from '../../src/vite/index.js';

/** A developer's machine: every address and key set, as a `.env` or shell would. */
const DEV = {
  VITE_ADMINIUM_API_BASE_URL: 'http://localhost:4600',
  VITE_ADMINIUM_PUBLISHABLE_KEY: 'dev-publishable-not-a-real-key',
  VITE_ADMINIUM_LINK_KEY: 'dev-link-not-a-real-key',
  VITE_ADMINIUM_SALE_KEY: 'dev-sale-not-a-real-key',
  VITE_LUMEN_CUSTOMER: '1',
};
const OWN = ['VITE_ADMINIUM_LINK_KEY', 'VITE_ADMINIUM_SALE_KEY', 'VITE_LUMEN_CUSTOMER'];
const value = (define: Record<string, string>, name: string): string => JSON.parse(define[`import.meta.env.${name}`] ?? 'null') as string;
const configOf = (plugins: ReturnType<typeof adminiumApp>): ConfigPlugin => plugins[0] as ConfigPlugin;

describe('buildDefine', () => {
  it('defines every flag even when unset, as a literal "" and by its dot name', () => {
    const define = buildDefine({}, { flags: OWN });
    expect(Object.keys(define)).toEqual([...ADMINIUM_FLAGS, ...OWN].map((name) => `import.meta.env.${name}`));
    for (const literal of Object.values(define)) expect(literal).toBe('""');
  });

  it('keeps the address and keys in a standalone build: they are how it finds its Adminium', () => {
    const define = buildDefine(DEV, { flags: OWN });
    for (const [name, set] of Object.entries(DEV)) expect(value(define, name), name).toBe(set);
    expect(value(define, 'VITE_ADMINIUM_SURFACE_SIDE')).toBe('');
  });

  it.each(['staff', 'customer', 'anything'])('blanks every address and key in a hosted %s build', (side) => {
    const define = buildDefine({ ...DEV, VITE_ADMINIUM_SURFACE_SIDE: side }, { flags: OWN });
    for (const name of Object.keys(DEV)) expect(value(define, name), name).toBe('');
    expect(value(define, 'VITE_ADMINIUM_SURFACE_SIDE')).toBe(side);
  });

  it('keeps only the flags the app names as safe in a hosted build, never the API base or the key', () => {
    const define = buildDefine({ ...DEV, VITE_ADMINIUM_SURFACE_SIDE: 'customer' }, { flags: OWN, hostedFlags: ['VITE_LUMEN_CUSTOMER'] });
    expect(value(define, 'VITE_LUMEN_CUSTOMER')).toBe('1');
    expect(value(define, 'VITE_ADMINIUM_LINK_KEY')).toBe('');
    expect(() => buildDefine(DEV, { flags: OWN, hostedFlags: ['VITE_ADMINIUM_PUBLISHABLE_KEY'] })).toThrow(/not one of the app's flags/);
  });

  it('refuses a flag named twice or not spelled as a flag', () => {
    expect(() => buildDefine({}, { flags: ['VITE_ADMINIUM_API_BASE_URL'] })).toThrow(/named twice/);
    expect(() => buildDefine({}, { flags: ['VITE_X', 'VITE_X'] })).toThrow(/named twice/);
    expect(() => buildDefine({}, { flags: ['vite_lower'] })).toThrow(/not a build flag/);
    expect(() => buildDefine({}, { flags: ['VITE_ADMINIUM_KEY"]'] })).toThrow(/not a build flag/);
  });
});

describe("a developer's key never lands in a hosted define", () => {
  it.each(['staff', 'customer'])('through the plugin, for the %s side', (side) => {
    const plugins = adminiumApp({ flags: OWN, env: { ...DEV, VITE_ADMINIUM_SURFACE_SIDE: side } });
    const part = configOf(plugins).config({});
    const written = JSON.stringify(part.define);
    for (const [name, secret] of Object.entries(DEV)) {
      if (name === 'VITE_LUMEN_CUSTOMER') continue;
      expect(written, name).not.toContain(secret);
    }
  });
});

describe('devProxy', () => {
  it('sends /api to a local Adminium, Host untouched', () => {
    expect(devProxy({})).toEqual({ '/api': { target: DEFAULT_DEV_API, changeOrigin: false } });
    expect(DEFAULT_DEV_API).toBe('http://127.0.0.1:4600');
    expect(devProxy({ ADMINIUM_DEV_API: 'http://127.0.0.1:4715' })['/api' as never]).toEqual({ target: 'http://127.0.0.1:4715', changeOrigin: false });
  });

  it("adds a side's surface-config when asked, and reads another variable when told", () => {
    const proxy = devProxy({ ADMINIUM_ORIGIN: 'http://127.0.0.1:4700', ADMINIUM_DEV_API: 'http://ignored' }, { surfaceConfig: true, targetEnv: 'ADMINIUM_ORIGIN' });
    expect(proxy).toEqual({
      '/api': { target: 'http://127.0.0.1:4700', changeOrigin: false },
      '^/apps/[^/]+/(staff|customer)/surface-config\\.json$': { target: 'http://127.0.0.1:4700', changeOrigin: false },
    });
    const pattern = new RegExp(Object.keys(proxy ?? {})[1] ?? '');
    expect(pattern.test('/apps/hotel/staff/surface-config.json')).toBe(true);
    expect(pattern.test('/apps/hotel/berlin/staff/surface-config.json')).toBe(false);
  });

  it('gives none for an app that has no dev loop', () => {
    expect(devProxy({}, false)).toBeNull();
  });
});

describe('adminiumApp', () => {
  it('adds the flags and the proxy, and only the emitters it was given', () => {
    const plugins = adminiumApp({ env: {} });
    expect(plugins.map((p) => p.name)).toEqual(['adminium:app']);
    expect(configOf(plugins).config({ define: { 'import.meta.env.VITE_OTHER': '"x"' } })).toEqual({
      define: Object.fromEntries(ADMINIUM_FLAGS.map((name) => [`import.meta.env.${name}`, '""'])),
      server: { proxy: { '/api': { target: DEFAULT_DEV_API, changeOrigin: false } } },
    });
    expect(configOf(adminiumApp({ env: {}, proxy: false })).config({})).not.toHaveProperty('server');
  });

  it("refuses an app config that still defines a flag itself, since Vite's merge would pick a winner silently", () => {
    const plugins = adminiumApp({ env: {} });
    expect(() => configOf(plugins).config({ define: { 'import.meta.env.VITE_ADMINIUM_PUBLISHABLE_KEY': '"k"' } })).toThrow(
      /defines import\.meta\.env\.VITE_ADMINIUM_PUBLISHABLE_KEY itself/,
    );
  });

  it("refuses an app config that proxies a path the plugin proxies, since Vite would let the plugin's rule win", () => {
    expect(() => configOf(adminiumApp({ env: {} })).config({ server: { proxy: { '/api': 'http://127.0.0.1:9999' } } })).toThrow(/proxies \/api itself/);
    expect(() => configOf(adminiumApp({ env: {}, proxy: false })).config({ server: { proxy: { '/api': 'http://127.0.0.1:9999' } } })).not.toThrow();
    expect(() => configOf(adminiumApp({ env: {} })).config({ server: { proxy: { '/pdf-worker': 'http://x.test' } } })).not.toThrow();
  });

  it('reads the shell when no env is passed', () => {
    const before = process.env['VITE_ADMINIUM_SURFACE_SIDE'];
    process.env['VITE_ADMINIUM_SURFACE_SIDE'] = 'staff';
    try {
      const part = configOf(adminiumApp()).config({});
      expect(value(part.define, 'VITE_ADMINIUM_SURFACE_SIDE')).toBe('staff');
    } finally {
      if (before === undefined) delete process.env['VITE_ADMINIUM_SURFACE_SIDE'];
      else process.env['VITE_ADMINIUM_SURFACE_SIDE'] = before;
    }
  });
});

/**
 * The same through Vite itself (a devDependency, so these never skip): the
 * plugin's `define` reaches the resolved config, blanked in a hosted build.
 */
describe('inside Vite', async () => {
  const vite = await import('vite');
  let root: string | null = null;
  afterEach(() => {
    if (root !== null) rmSync(root, { recursive: true, force: true });
    root = null;
  });

  it('resolves the define and the proxy the plugin gives', async () => {
    root = mkdtempSync(join(tmpdir(), 'app-kit-vite-'));
    const plugins = adminiumApp({ flags: OWN, proxy: { surfaceConfig: true }, env: { ...DEV, VITE_ADMINIUM_SURFACE_SIDE: 'customer' } });
    const resolved = await vite.resolveConfig({ root, configFile: false, logLevel: 'silent', plugins: plugins as never }, 'build');
    const define = resolved.define as Record<string, string>;
    expect(value(define, 'VITE_ADMINIUM_SURFACE_SIDE')).toBe('customer');
    for (const name of ['VITE_ADMINIUM_API_BASE_URL', 'VITE_ADMINIUM_PUBLISHABLE_KEY', 'VITE_ADMINIUM_LINK_KEY']) expect(value(define, name), name).toBe('');
    expect(Object.keys(resolved.server.proxy ?? {})).toHaveLength(2);
  });

  it('fails the config that defines a flag itself', async () => {
    root = mkdtempSync(join(tmpdir(), 'app-kit-vite-'));
    const config = { root, configFile: false as const, logLevel: 'silent' as const, define: { 'import.meta.env.VITE_ADMINIUM_API_BASE_URL': '"http://x"' }, plugins: adminiumApp({ env: {} }) as never };
    await expect(vite.resolveConfig(config, 'build')).rejects.toThrow(/itself/);
  });
});

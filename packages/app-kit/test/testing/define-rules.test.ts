// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import {
  defineRuleFindings,
  defineRulesTests,
  definedFlags,
  describeFinding,
  shippedSources,
} from '../../src/testing/index.js';
import { folder, recorder } from './runner.js';

/** The fleet's define block, as most apps' `vite.config.ts` writes it. */
const CONFIG = `
const FLAGS = [
  "VITE_ADMINIUM_SURFACE_SIDE",
  "VITE_ADMINIUM_API_BASE_URL",
  "VITE_ADMINIUM_PUBLISHABLE_KEY",
] as const;
const define = Object.fromEntries(FLAGS.map((name) => [\`import.meta.env.\${name}\`, JSON.stringify(process.env[name] ?? "")]));
// process.env["VITE_ADMINIUM_SECRET"] is read by the config itself, and is not a define
export default defineConfig({ define, plugins: [side(process.env["VITE_ADMINIUM_OTHER"])] });
`;

/** The surface constants, written right. */
const SURFACE = `
const SIDE_RAW = import.meta.env.VITE_ADMINIUM_SURFACE_SIDE;
export const HOSTED = SIDE_RAW !== undefined && SIDE_RAW !== "";
export const CONNECTED = !!(
  import.meta.env.VITE_ADMINIUM_API_BASE_URL && import.meta.env.VITE_ADMINIUM_PUBLISHABLE_KEY
);
export const DEMO = !HOSTED && !CONNECTED;
// Boolean(import.meta.env.VITE_ADMINIUM_SURFACE_SIDE) in a comment is prose, and so is import.meta.env["X"]
const base = import.meta.env.BASE_URL;
const message = "Boolean(DEMO) and import.meta.env[\\"VITE_X\\"] in a string are words";
const active = Boolean(row.active);
`;

const findings = (sources: Record<string, string>, config: string | string[] = CONFIG) =>
  defineRuleFindings({ config, sources }).map((f) => `${f.file}:${String(f.line)} ${f.rule} ${f.text}`);

describe('definedFlags', () => {
  it('reads the FLAGS list a config maps onto import.meta.env, and nothing else it quotes', () => {
    expect([...definedFlags(CONFIG)]).toEqual([
      'VITE_ADMINIUM_SURFACE_SIDE',
      'VITE_ADMINIUM_API_BASE_URL',
      'VITE_ADMINIUM_PUBLISHABLE_KEY',
    ]);
  });

  it('reads a list kept in another module, as one app keeps its build flags', () => {
    const config = 'const define = buildDefine(process.env);';
    const flags = `export const BUILD_FLAGS = ["VITE_ADMINIUM_SURFACE_SIDE", "VITE_ADMINIUM_LINK_KEY"] as const;
      export const buildDefine = (env) => Object.fromEntries(BUILD_FLAGS.map((name) => [\`import.meta.env.\${name}\`, JSON.stringify(env[name] ?? "")]));`;
    expect([...definedFlags([config, flags])]).toEqual(['VITE_ADMINIUM_SURFACE_SIDE', 'VITE_ADMINIUM_LINK_KEY']);
  });

  it('reads keys written out, and ignores a list nothing maps', () => {
    const config = `define: { "import.meta.env.VITE_ADMINIUM_SURFACE_SIDE": JSON.stringify("customer"), 'import.meta.env.VITE_ADMINIUM_API_BASE_URL': '""' }`;
    expect([...definedFlags(config)]).toEqual(['VITE_ADMINIUM_SURFACE_SIDE', 'VITE_ADMINIUM_API_BASE_URL']);
    expect([...definedFlags('const FLAGS = ["VITE_ADMINIUM_SURFACE_SIDE"];')]).toEqual([]);
    expect([...definedFlags('/* const FLAGS = ["VITE_X"]; `import.meta.env.${name}` */')]).toEqual([]);
  });
});

describe('defineRuleFindings', () => {
  it('finds nothing in sources that keep all three rules', () => {
    expect(findings({ 'surface.ts': SURFACE })).toEqual([]);
  });

  it('finds import.meta cast or bracketed on the way to env', () => {
    const rules = (code: string) => findings({ 'x.ts': code }).map((f) => f.split(' ')[1]);
    expect(rules('const k = (import.meta as any).env.VITE_ADMINIUM_LINK_KEY;')).toContain('dot');
    expect(rules('const k = import.meta["env"].VITE_ADMINIUM_LINK_KEY;')).toContain('dot');
    expect(rules('const u = new URL("./a.svg", import.meta.url); const g = import.meta.glob("./skins/*/x.ts");')).toEqual([]);
  });

  it('refuses any call around a flag in the gating module, and only there', () => {
    const gate = 'export const ON = String(import.meta.env.VITE_ADMINIUM_SURFACE_SIDE) === "staff";';
    expect(findings({ 'surface.ts': gate }).map((f) => f.split(' ')[1])).toEqual(['call']);
    expect(findings({ 'client.ts': gate })).toEqual([]);
    expect(findings({ 'surface.ts': 'if (import.meta.env.VITE_ADMINIUM_SURFACE_SIDE) { void 0; }' })).toEqual([]);
    expect(defineRuleFindings({ config: CONFIG, sources: { 'flags.ts': gate }, gating: ['flags.ts'] }).map((f) => f.rule)).toEqual(['call']);
  });

  it('finds a read through a cast, and the undefined flag it hides (the Ordering shape)', () => {
    const live = `const linkKey = served.publicKeys?.["link"] ?? (import.meta.env as { VITE_ADMINIUM_LINK_KEY?: string }).VITE_ADMINIUM_LINK_KEY;`;
    expect(findings({ 'data/live.ts': live })).toEqual([
      'data/live.ts:1 dot import.meta.env as { VITE_ADMINIUM_LINK_KEY?: string })',
      'data/live.ts:1 defined VITE_ADMINIUM_LINK_KEY',
    ]);
  });

  it('finds an alias read with brackets, and each flag it reads that is not defined (the shops)', () => {
    const served = [
      'export function bakedConfig() {',
      '  const env = import.meta.env as Record<string, string | undefined>;',
      '  return {',
      '    apiBaseUrl: env["VITE_ADMINIUM_API_BASE_URL"],',
      "    linkKey: env['VITE_ADMINIUM_LINK_KEY'],",
      '  };',
      '}',
    ].join('\n');
    expect(findings({ 'shop/served.ts': served })).toEqual([
      'shop/served.ts:2 dot import.meta.env as Record<string, string | undefined>;',
      'shop/served.ts:5 defined VITE_ADMINIUM_LINK_KEY',
    ]);
    expect(findings({ 'a.ts': 'const x = import.meta.env["VITE_ADMINIUM_API_BASE_URL"];' })).toEqual([
      'a.ts:1 dot import.meta.env["VITE_ADMINIUM_API_BASE_URL"];',
    ]);
    expect(findings({ 'b.ts': 'const { VITE_X } = import.meta.env;' }).map((f) => f.split(' ')[1])).toEqual(['dot']);
  });

  it('finds a dot read of a flag the config does not define', () => {
    expect(findings({ 'c.ts': 'if (import.meta.env.VITE_LUMEN_CUSTOMER === "1") start();' })).toEqual([
      'c.ts:1 defined VITE_LUMEN_CUSTOMER',
    ]);
  });

  it('finds Boolean(...) around a flag or a constant made of one, and never !!(...)', () => {
    const sources = {
      'd.ts': [
        'export const CONNECTED = Boolean(',
        '  import.meta.env.VITE_ADMINIUM_API_BASE_URL && import.meta.env.VITE_ADMINIUM_PUBLISHABLE_KEY',
        ');',
        'const showDock = Boolean(DEMO && open);',
        'const fine = !!(HOSTED && open);',
        'const alsoFine = Boolean(isDEMO);',
      ].join('\n'),
    };
    expect(findings(sources)).toEqual([
      'd.ts:1 boolean Boolean( import.meta.env.VITE_ADMINIUM_API_BASE_URL && imp',
      'd.ts:4 boolean Boolean(DEMO && open); const fine = !!(HOSTED && open); cons',
    ]);
    expect(defineRuleFindings({ config: CONFIG, sources, constants: [] }).map((f) => f.line)).toEqual([1]);
    expect(defineRuleFindings({ config: CONFIG, sources: { 'e.ts': 'Boolean(import.meta.env.VITE_ADMINIUM_SURFACE_SIDE' } }).map((f) => f.rule)).toEqual(['boolean']);
  });

  it('says what each rule needs in its failure line', () => {
    const lines = defineRuleFindings({
      config: CONFIG,
      sources: { 'f.ts': 'const a = Boolean(DEMO);\nconst e = import.meta.env;\nconst b = import.meta.env.VITE_NOPE;' },
    }).map(describeFinding);
    expect(lines[0]).toMatch(/^f\.ts:1 Boolean\(\.\.\.\) around a flag does not fold; write !!\(\.\.\.\)/);
    expect(lines[1]).toMatch(/^f\.ts:2 import\.meta\.env read other than as import\.meta\.env\.NAME/);
    expect(lines[2]).toMatch(/^f\.ts:3 reads a flag the Vite config does not define: VITE_NOPE$/);
  });
});

describe('defineRulesTests', () => {
  const app = (sources: Record<string, string>, config: Record<string, string> = { 'vite.config.ts': CONFIG }) =>
    folder({ ...config, ...sources });

  it('passes an app that keeps the rules, and skips tests, declarations and testing/', async () => {
    const root = app({
      'src/surface.ts': SURFACE,
      'src/surface.test.ts': 'const env = import.meta.env as Record<string, string>;',
      'src/vite-env.d.ts': 'interface ImportMetaEnv { readonly VITE_ADMINIUM_SURFACE_SIDE?: string }',
      'src/testing/env.ts': 'export const all = import.meta.env;',
      'src/styles.css': 'import.meta.env',
    });
    expect(Object.keys(shippedSources(root))).toEqual(['surface.ts']);
    const r = recorder();
    defineRulesTests({ vitest: r.vitest, root });
    expect(await r.failed()).toEqual([]);
  });

  it('fails an app that breaks one, a missing config, and a config that defines nothing', async () => {
    const broken = recorder();
    defineRulesTests({ vitest: broken.vitest, root: app({ 'src/a.ts': 'const x = Boolean(HOSTED);' }) });
    expect((await broken.run())[1]?.error).toContain('a.ts:1 Boolean(...) around a flag');

    const noConfig = recorder();
    defineRulesTests({ vitest: noConfig.vitest, root: app({ 'src/a.ts': 'export {};' }, {}) });
    expect((await noConfig.run())[0]?.error).toContain('a config file is missing');

    const nothing = recorder();
    defineRulesTests({ vitest: nothing.vitest, root: app({ 'src/a.ts': 'export {};' }, { 'vite.config.ts': 'export default {};' }) });
    expect((await nothing.run())[0]?.error).toContain('the Vite config defines no flag');
  });

  it('takes the config files, the source folder, the skipped folders and the constants it is given', async () => {
    const root = app(
      {
        'web/flags.ts': 'export const BUILD_FLAGS = ["VITE_ADMINIUM_SURFACE_SIDE"]; const d = `import.meta.env.${x}`;',
        'web/main.ts': 'export const side = import.meta.env.VITE_ADMINIUM_SURFACE_SIDE; const on = Boolean(LIVE);',
        'web/fixtures/env.ts': 'export const all = import.meta.env;',
      },
      { 'vite.config.ts': 'const define = buildDefine(process.env);' },
    );
    const r = recorder();
    defineRulesTests({ vitest: r.vitest, root, config: ['vite.config.ts', 'web/flags.ts'], src: 'web', skip: ['fixtures'], constants: ['LIVE'] });
    expect((await r.run())[1]?.error).toContain('main.ts:1 Boolean(...)');
    const quiet = recorder();
    defineRulesTests({ vitest: quiet.vitest, root, config: ['vite.config.ts', 'web/flags.ts'], src: 'web', skip: ['fixtures'], constants: [] });
    expect(await quiet.failed()).toEqual([]);
  });
});

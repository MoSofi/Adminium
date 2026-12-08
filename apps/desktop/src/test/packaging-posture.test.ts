// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Two packaging facts a project in the app stands on, read from the files a
 * release is built from.
 *
 * 1. The Mac entitlements: exactly these, no more. One of them is wide
 *    (library validation off), and a key added here beside it should be a
 *    decision somebody made, not a line that rode along.
 * 2. Two fuses stay as Electron ships them. The app runs its own program as
 *    Node to be the project's Node and npm, and the read guard that keeps a
 *    copied app's build inside its own folder is put in front of that Node
 *    through NODE_OPTIONS. Flipping either fuse breaks one of those with no
 *    error at build time.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const DESKTOP = join(import.meta.dirname, '..', '..');
const read = (file: string): string => readFileSync(join(DESKTOP, file), 'utf8');

describe('the Mac entitlements', () => {
  const plist = read('build/entitlements.mac.plist');
  const body = plist.slice(plist.indexOf('<plist'));
  const granted = [...body.matchAll(/<key>([^<]+)<\/key>\s*<true\/>/g)].map((match) => match[1]);

  it('grants the JIT, loading a project’s own libraries and the microphone, and nothing else', () => {
    expect(granted).toEqual(['com.apple.security.cs.allow-jit', 'com.apple.security.cs.disable-library-validation', 'com.apple.security.device.audio-input']);
    expect([...body.matchAll(/<key>/g)]).toHaveLength(3);
  });

  it('says what the wide one costs, where the next reader will look', () => {
    expect(plist).toContain('load a library nobody at');
    expect(plist).not.toContain('Nothing here disables library validation');
  });

  it('serves the app and its helpers from the one file', () => {
    const builder = read('electron-builder.yml');
    expect(builder).toMatch(/^\s*entitlements: build\/entitlements\.mac\.plist$/m);
    expect(builder).toMatch(/^\s*entitlementsInherit: build\/entitlements\.mac\.plist$/m);
    expect(builder).toMatch(/^\s*hardenedRuntime: true$/m);
  });
});

describe('the fuses', () => {
  /** The build's settings with their comments taken out. */
  const settings = read('electron-builder.yml').replace(/^\s*#.*$/gm, '');

  it('the app’s program still runs as Node, and still reads NODE_OPTIONS', () => {
    expect(settings).not.toMatch(/runAsNode:\s*false/i);
    expect(settings).not.toMatch(/enableNodeOptionsEnvironmentVariable:\s*false/i);
    // Nor through the fuses' own tool, should a script ever call it.
    expect(read('package.json')).not.toContain('@electron/fuses');
  });
});

describe('the .deb', () => {
  it('asks for every library the program links against, the two a desktop system hides included', () => {
    const builder = read('electron-builder.yml').replace(/^\s*#.*$/gm, '');
    const block = /^deb:\n\s+depends:\n((?:\s+- .*\n)+)/m.exec(builder)?.[1] ?? '';
    const asked = block.split('\n').map((line) => line.replace(/^\s+- /, '').trim()).filter((line) => line !== '');
    expect(asked).toEqual(['libgtk-3-0', 'libnotify4', 'libnss3', 'libxss1', 'libxtst6', 'xdg-utils', 'libatspi2.0-0', 'libuuid1', 'libsecret-1-0', 'libgbm1', 'libasound2 | libasound2t64']);
  });
});

describe('the archive', () => {
  const builder = read('electron-builder.yml').replace(/^\s*#.*$/gm, '');

  it('cuts a workspace package back to what the package itself ships', () => {
    const cut = /"!node_modules\/@adminium\/\*\/\{([^}]*)\}\{,\/\*\*\}"/.exec(builder)?.[1]?.split(',') ?? [];
    expect(cut).toEqual(expect.arrayContaining(['coverage', '.turbo', 'vrt', 'storybook-static', 'scripts', 'data']));
    expect(builder).toContain('/src{,/**}"');
    // The carried npm is beside the archive, not in it.
    expect(builder).toContain('"!node_modules/npm{,/**}"');
  });

  it('is checked after it is made, by the step that also carries npm', () => {
    expect(builder).toMatch(/^afterPack: build\/after-pack\.cjs$/m);
    const hook = read('build/after-pack.cjs');
    expect(hook).toContain('checkWorkspacePackages(context)');
    expect(hook).toContain('the carried npm is not whole');
  });

  it('gets everything the server’s npm prepack bundles but the dashboard before it is made, and is stopped without it', () => {
    // 0.3.31 shipped with none of it: no Milo (no AI allow-lists), no skill pages and no styles.
    expect(builder).toMatch(/^beforePack: build\/before-pack\.cjs$/m);
    const before = read('build/before-pack.cjs');
    const prepack = (JSON.parse(readFileSync(join(DESKTOP, '..', 'server', 'package.json'), 'utf8')) as { scripts: { prepack: string } }).scripts.prepack;
    const bundlers = [...prepack.matchAll(/scripts\/(bundle-[a-z-]+\.mjs)/g)].map((match) => match[1]).filter((script) => script !== 'bundle-dashboard.mjs');
    expect(bundlers).toEqual(['bundle-allowlists.mjs', 'bundle-samples.mjs', 'bundle-skills.mjs']);
    for (const script of bundlers) expect(before).toContain(`'${String(script)}'`);
    const hook = read('build/after-pack.cjs');
    expect(hook).toContain('checkServerBundles(context)');
    expect(hook).toContain("['vocabulary', 'llm-allowlist.json']");
    expect(hook).toContain("['samples', 'demo-seed.mjs']");
    expect(hook).toContain("['skills', 'adminium', 'SKILL.md']");
    expect(hook).toContain("['skills', 'adminium-design', 'styles']");
  });
});

describe('the adminium: link', () => {
  const builder = read('electron-builder.yml').replace(/^\s*#.*$/gm, '');

  it('is registered on every system with the link after --, where the app reads it', () => {
    // macOS's CFBundleURLTypes and Linux's MimeType come from this block.
    expect(builder).toMatch(/^protocols:\n\s+- name: Adminium template link\n\s+schemes: \[adminium\]$/m);
    // Linux: `Exec=… adminium -- %U`.
    expect(builder).toMatch(/^\s+executableArgs: \["--", "%U"\]$/m);
    // Windows: electron-builder's NSIS target writes no protocol keys, so the installer's own include does.
    expect(builder).toMatch(/^nsis:\n\s+include: build\/installer\.nsh$/m);
    const nsh = read('build/installer.nsh');
    expect(nsh).toContain(`WriteRegStr SHELL_CONTEXT "Software\\Classes\\adminium\\shell\\open\\command" "" '"$appExe" -- "%1"'`);
    expect(nsh).toContain('WriteRegStr SHELL_CONTEXT "Software\\Classes\\adminium" "URL Protocol" ""');
    expect(nsh).toMatch(/!macro customUnInstall\n\s+DeleteRegKey SHELL_CONTEXT "Software\\Classes\\adminium"\n!macroend/);
  });
});

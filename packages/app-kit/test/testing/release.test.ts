// SPDX-License-Identifier: MIT
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { describe, expect, it } from 'vitest';

import { asRelease, isServerPackage, readServerAs } from '../../src/testing/engine-release.js';
import { engineRelease, engineReleasePreload, releaseAtLeast, serverRelease } from '../../src/testing/index.js';
import { folder } from './runner.js';

const checkout = (version: string) =>
  folder({ 'apps/server/package.json': JSON.stringify({ name: '@adminium/server', version }) });

describe('releaseAtLeast', () => {
  it('compares major.minor.patch, and reads a candidate as the release it is for', () => {
    expect(releaseAtLeast('0.3.99', '0.3.99')).toBe(true);
    expect(releaseAtLeast('0.3.100', '0.3.99')).toBe(true);
    expect(releaseAtLeast('0.3.98', '0.3.99')).toBe(false);
    expect(releaseAtLeast('1.0.0', '0.9.9')).toBe(true);
    expect(releaseAtLeast('0.4.0-rc.5', '0.4.0')).toBe(true);
    expect(releaseAtLeast('0.4.0-rc.5', '0.3.99')).toBe(true);
    expect(releaseAtLeast('0.3.99', '0.4.0-rc.1')).toBe(false);
  });
});

describe('engineRelease', () => {
  it("reads the checkout's server release, and none without a checkout", () => {
    expect(serverRelease(checkout('0.3.99'))).toBe('0.3.99');
    expect(serverRelease(folder({ 'apps/server/package.json': '{}' }))).toBeNull();
    expect(serverRelease(folder({}))).toBeNull();
    expect(serverRelease('')).toBeNull();
    expect(serverRelease(undefined)).toBeNull();
  });

  it('runs a checkout as the release it becomes', () => {
    const engine = engineRelease({ adminiumRepo: checkout('0.3.98'), becomes: '0.3.99' });
    expect(engine.found).toBe('0.3.98');
    expect(engine.release).toBe('0.3.99');
    expect(engine.atLeast('0.3.99')).toBe(true);
    expect(engine.atLeast('0.4.0')).toBe(false);
    expect(engineRelease({ adminiumRepo: checkout('0.3.98'), becomes: '' }).release).toBe('0.3.98');
  });

  it('is no release at all without a checkout, whatever it would become', () => {
    const engine = engineRelease({ adminiumRepo: undefined, becomes: '0.3.99', floor: '0.3.99', asked: true });
    expect(engine).toMatchObject({ found: null, release: null });
    expect(engine.atLeast('0.0.1')).toBe(false);
  });

  it('refuses a checkout older than the floor only when the contract is asked for', () => {
    const old = checkout('0.3.97');
    expect(() => engineRelease({ adminiumRepo: old, floor: '0.3.99', asked: true })).toThrow(
      "the contract needs Adminium 0.3.99 or later, the app's floor; ADMINIUM_REPO has 0.3.97",
    );
    expect(engineRelease({ adminiumRepo: old, floor: '0.3.99', asked: false }).atLeast('0.3.97')).toBe(true);
    expect(engineRelease({ adminiumRepo: old, floor: '0.3.99', asked: true, becomes: '0.3.99' }).release).toBe('0.3.99');
    expect(engineRelease({ adminiumRepo: old, asked: true }).release).toBe('0.3.97');
  });
});

describe('the release preload', () => {
  it('names the module to preload, from the source here', () => {
    const preload = engineReleasePreload();
    expect(preload).toMatch(/^file:.*\/engine-release\.ts$/);
    expect(fs.existsSync(fileURLToPath(preload))).toBe(true);
  });

  it("knows the server's package file, and rewrites only its version", () => {
    expect(isServerPackage('/x/adminium/apps/server/package.json')).toBe(true);
    expect(isServerPackage(pathToFileURL('/x/apps/server/package.json'))).toBe(true);
    expect(isServerPackage('C:\\x\\apps\\server\\package.json')).toBe(true);
    expect(isServerPackage('/x/apps/dashboard/package.json')).toBe(false);
    // With the checkout named, an older Adminium beside it keeps its own number.
    expect(isServerPackage('/new/apps/server/package.json', '/new')).toBe(true);
    expect(isServerPackage('/old/apps/server/package.json', '/new')).toBe(false);
    expect(isServerPackage('/old/apps/server/package.json', '')).toBe(true);
    expect(JSON.parse(asRelease('{"name":"s","version":"0.3.98"}', '0.3.99'))).toEqual({ name: 's', version: '0.3.99' });
  });

  it("makes readFileSync read the server's package as the release named, text or bytes", () => {
    const root = checkout('0.3.98');
    const server = join(root, 'apps', 'server', 'package.json');
    const other = join(root, 'other.json');
    fs.writeFileSync(other, '{"version":"1.0.0"}');
    const original = fs.readFileSync;
    try {
      readServerAs('0.3.99');
      expect(JSON.parse(fs.readFileSync(server, 'utf8')).version).toBe('0.3.99');
      expect(JSON.parse(fs.readFileSync(server).toString('utf8')).version).toBe('0.3.99');
      expect(JSON.parse(fs.readFileSync(other, 'utf8')).version).toBe('1.0.0');
    } finally {
      (fs as { readFileSync: unknown }).readFileSync = original;
      syncBuiltinESMExports();
    }
    expect(JSON.parse(fs.readFileSync(server, 'utf8')).version).toBe('0.3.98');
  });

  it('does that in a server process it is preloaded into, and nothing when no release is named', () => {
    const root = checkout('0.3.98');
    const script = join(root, 'read.mjs');
    fs.writeFileSync(
      script,
      `import { readFileSync } from 'node:fs';\nprocess.stdout.write(JSON.parse(readFileSync(${JSON.stringify(join(root, 'apps', 'server', 'package.json'))}, 'utf8')).version);\n`,
    );
    const run = (release: string | undefined) =>
      execFileSync(process.execPath, [`--import=${engineReleasePreload()}`, script], {
        env: { PATH: process.env['PATH'] ?? '', ...(release === undefined ? {} : { CONTRACT_ENGINE_RELEASE: release }) },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
    expect(run('0.3.99')).toBe('0.3.99');
    expect(run(undefined)).toBe('0.3.98');
  });
});

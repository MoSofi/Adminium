// SPDX-License-Identifier: MIT
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  importsTestOnly,
  manifestFloorTests,
  manifestTests,
  SLOW_TEST_MS,
  type ManifestValidator,
} from '../../src/testing/index.js';
import { CHECKOUT, MANIFEST, folder, recorder } from './runner.js';

/** Enough of the validator's rules to accept the fixture and refuse each planted mistake. */
const fakeValidator: ManifestValidator = {
  MANIFEST_VERSION: 1,
  RESERVED_KEYS: ['core', 'admin'],
  MANIFEST_CATEGORIES: ['hospitality', 'retail'],
  MANIFEST_CAPABILITIES: ['payments'],
  validateManifest(input: unknown) {
    const m = input as typeof MANIFEST & { addOn?: unknown; capabilities?: string[] };
    const issues: string[] = [];
    if (m.publisher.id !== 'adminium') issues.push('publisher.id');
    if (m.manifestVersion !== 1) issues.push('manifestVersion');
    if (m.addOn !== undefined) issues.push('addOn');
    if (!m.categories.every((c) => fakeValidator.MANIFEST_CATEGORIES.includes(c))) issues.push('categories');
    if (!(m.capabilities ?? []).every((c) => fakeValidator.MANIFEST_CAPABILITIES.includes(c))) issues.push('capabilities');
    if (m.frontends.length === 0) issues.push('frontends');
    return issues.length === 0 ? { ok: true } : { ok: false, issues };
  },
};

const app = (manifest: unknown = MANIFEST, extra: Record<string, string> = {}) =>
  folder({
    'manifest.json': JSON.stringify(manifest),
    'package.json': JSON.stringify({ devDependencies: { '@adminiumjs/manifest': '0.3.99' } }),
    'node_modules/@adminiumjs/manifest/package.json': JSON.stringify({ version: '0.3.99' }),
    'src/main.ts': "import { start } from './app.ts';\nstart();\n",
    'src/app.ts': '// a comment that says from "../testing/x" is not an import\nexport const start = () => 1;\n',
    'src/testing/helper.ts': "import { z } from 'zod';\nexport const s = z.string();\n",
    'src/main.test.ts': "import { s } from './testing/helper.ts';\n",
    ...extra,
  });

// The suites registered with the real runner, over a good app: what an app's thin file does.
const GOOD = app();
manifestTests({ vitest: { describe, it, expect }, validator: fakeValidator, root: GOOD });
manifestFloorTests({ vitest: { describe, it, expect }, root: GOOD });

describe('manifestTests', () => {
  it('passes every test on a good app, the manifest read from its folder or passed in', async () => {
    const read = recorder();
    manifestTests({ vitest: read.vitest, validator: fakeValidator, root: app() });
    expect(read.tests.length).toBe(17);
    expect(await read.failed()).toEqual([]);
    const passed = recorder();
    manifestTests({ vitest: passed.vitest, validator: fakeValidator, root: app({ kind: 'nothing' }), manifest: MANIFEST });
    expect(await passed.failed()).toEqual([]);
  });

  it('fails on each mistake the schema cannot see', async () => {
    const [rooms, stays] = MANIFEST.requiredSchema.tables;
    const bad = {
      ...MANIFEST,
      categories: ['hospitality', 'hospitality'],
      frontends: [
        { side: 'staff', kind: 'spa', entry: '' },
        { side: 'staff', kind: 'spa' },
        { side: 'dashboard', kind: 'spa', entry: 'x.html' },
      ],
      requiredSchema: {
        tables: [
          { ...rooms, columns: [...(rooms?.columns ?? []), { ref: 'name', type: 'text' }] },
          { ...stays, columns: [{ ref: 'guest', type: 'fk', references: 'guests' }] },
          { ...rooms },
        ],
      },
      pages: [
        { ref: 'p', template: 'page-crud', bindings: { rows: 'nowhere' } },
        { ref: 'p', template: 'page-crud' },
      ],
    };
    const r = recorder();
    manifestTests({ vitest: r.vitest, validator: fakeValidator, root: app(bad) });
    expect((await r.failed()).map((name) => name.split(' > ')[1])).toEqual([
      'declares each side at most once',
      "names no dashboard side — that half is Adminium's and is never optional",
      'gives every declared side something to load',
      'gives every table a distinct ref',
      'gives every page a distinct ref',
      'names each facet once',
      'gives every table a distinct column ref',
      'points every foreign key at a table it also declares',
      'binds every page to a table it declares',
    ]);
  });

  it('fails a manifest the validator refuses, and prints its issues', async () => {
    const r = recorder();
    manifestTests({
      vitest: r.vitest,
      validator: fakeValidator,
      root: app({ ...MANIFEST, kind: 'add-on', key: 'core', publisher: { id: 'x' }, categories: ['x'], capabilities: ['x'], frontends: [] }),
    });
    const outcomes = await r.run();
    const failed = outcomes.filter((o) => o.error !== null).map((o) => o.name.split(' > ')[1]);
    expect(failed).toContain('validates against the frozen v1 schema with no issues at all');
    expect(failed).toContain('is an app at the frozen spec version, keyed outside the reserved set');
    expect(failed).toContain('is first-party, which is the only publisher v1 accepts');
    expect(failed).toContain('takes its facets and capabilities from the closed vocabularies');
    expect(failed).toContain('ships at least one side, which is what makes it an app and not a schema');
    expect(outcomes[0]?.error).toContain('publisher.id');
  });

  it('fails a validator that refuses nothing, so a stub is never a pass', async () => {
    const r = recorder();
    manifestTests({ vitest: r.vitest, validator: { ...fakeValidator, validateManifest: () => ({ ok: true }) }, root: app() });
    expect((await r.failed()).map((name) => name.split(' > ')[1])).toEqual([
      'refuses real mistakes, so it is wired up and not a stub',
    ]);
  });

  it('fails a shipped source that imports a test-only module, and a src with nothing in it', async () => {
    const r = recorder();
    manifestTests({
      vitest: r.vitest,
      validator: fakeValidator,
      root: app(MANIFEST, { 'src/screens/leak.tsx': "import { manifestTests } from '@adminiumjs/app-kit/testing';\n" }),
    });
    const outcomes = await r.run();
    const leak = outcomes.find((o) => o.name.endsWith('imports neither testing/, zod nor the validator from any shipped source'));
    expect(leak?.error).toContain('screens/leak.tsx');
    const empty = recorder();
    manifestTests({ vitest: empty.vitest, validator: fakeValidator, root: folder({ 'manifest.json': JSON.stringify(MANIFEST), 'src/a.test.ts': '' }) });
    expect(await empty.failed()).toEqual([
      'nothing shipped can reach the test-only directory > read something, so an empty result is never a pass',
    ]);
  });

  it('reads an import, never a mention in a comment', () => {
    expect(importsTestOnly("import { x } from '../testing/x.ts';")).toBe(true);
    expect(importsTestOnly('import { z } from "zod";')).toBe(true);
    expect(importsTestOnly('import { validateManifest } from "@adminiumjs/manifest";')).toBe(true);
    expect(importsTestOnly("import { demoTypesMatch } from '@adminiumjs/app-kit/testing';")).toBe(true);
    expect(importsTestOnly("// from '../testing/x.ts'\n/* from 'zod' */\nconst u = 'https://x.test';")).toBe(false);
    expect(importsTestOnly("import { urlSync } from '@adminiumjs/app-kit/url';")).toBe(false);
    // A "/*" inside a string opens no comment, so what follows is still read.
    expect(importsTestOnly('const g = import.meta.glob("./skins/*/x.ts");\nimport { z } from "zod/v4";')).toBe(true);
    expect(importsTestOnly('const a = "image/*";\nimport { helper } from "./testing";')).toBe(true);
    expect(importsTestOnly('const m = await import("../testing/fake.ts");')).toBe(true);
    expect(importsTestOnly("import { x } from './testing-notes.ts';")).toBe(false);
  });

  const VALIDATOR = join(CHECKOUT, 'packages', 'manifest', 'dist', 'index.js');
  it('asks vitest for time where it runs the validator many times, and nowhere else', () => {
    const r = recorder();
    manifestTests({ vitest: r.vitest, validator: fakeValidator, root: app() });
    const slow = r.tests.filter((t) => t.timeout !== undefined);
    expect(slow.map((t) => [t.name.split(' > ').pop(), t.timeout])).toEqual([['refuses real mistakes, so it is wired up and not a stub', SLOW_TEST_MS]]);
  });

  it.skipIf(!existsSync(VALIDATOR))('passes with the real validator, which refuses every planted mistake', async () => {
    const validator = (await import(pathToFileURL(VALIDATOR).href)) as ManifestValidator;
    const r = recorder();
    manifestTests({ vitest: r.vitest, validator, root: app() });
    expect(await r.failed()).toEqual([]);
    // The real validator over every planted mistake: about 1.5 s alone, far more on a loaded machine.
  }, 30_000);
});

describe('manifestFloorTests', () => {
  const floorApp = (pin: unknown, installed: string, floor: unknown = '0.3.99') =>
    folder({
      'manifest.json': JSON.stringify({ compatibility: floor === undefined ? undefined : { minAdminiumVersion: floor } }),
      'package.json': JSON.stringify(pin === undefined ? {} : { devDependencies: { '@adminiumjs/manifest': pin } }),
      'node_modules/@adminiumjs/manifest/package.json': JSON.stringify({ version: installed }),
    });
  const failures = async (root: string) => {
    const r = recorder();
    manifestFloorTests({ vitest: r.vitest, root });
    return (await r.failed()).map((name) => name.split(' > ')[1]);
  };

  it('passes an exact pin at the floor that is installed, an rc floor too', async () => {
    expect(await failures(floorApp('0.3.99', '0.3.99'))).toEqual([]);
    expect(await failures(floorApp('0.4.0-rc.5', '0.4.0-rc.5', '0.4.0-rc.5'))).toEqual([]);
  });

  it('fails a range, a pin off the floor, a stale install and a missing floor or pin', async () => {
    expect(await failures(floorApp('^0.3.99', '0.3.99'))).toEqual([
      'pins @adminiumjs/manifest exactly, with no range',
      "pins the floor's version",
    ]);
    expect(await failures(floorApp('0.3.98', '0.3.98'))).toEqual(["pins the floor's version", 'has that version installed']);
    expect(await failures(floorApp('0.3.99', '0.3.98'))).toEqual(['has that version installed']);
    expect(await failures(floorApp(undefined, '0.3.99'))).toEqual([
      'pins @adminiumjs/manifest exactly, with no range',
      "pins the floor's version",
    ]);
    const noFloor = floorApp('0.3.99', '0.3.99', undefined);
    writeFileSync(join(noFloor, 'manifest.json'), '{}');
    expect(await failures(noFloor)).toEqual(['names a floor', "pins the floor's version", 'has that version installed']);
  });
});

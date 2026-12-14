// SPDX-License-Identifier: MIT
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { engineEntry, manifestPagesTests, SLOW_TEST_MS } from '../../src/testing/index.js';
import { CHECKOUT, MANIFEST, folder, recorder } from './runner.js';

/** An engine checkout whose page check says what it is told to. */
const fakeEngine = (issues: unknown[], table: string | null) =>
  folder({
    'packages/engine/dist/index.js': [
      `export const checkManifestPages = () => ${JSON.stringify(issues)};`,
      `export const pageSourceTable = () => ${JSON.stringify(table)};`,
      `export const isTableBoundTemplate = (template) => template === 'page-crud';`,
    ].join('\n'),
  });

const outcomes = async (options: Parameters<typeof manifestPagesTests>[0]['engineRoot'], extra: { required?: boolean; manifest?: unknown; root?: string } = {}) => {
  const r = recorder();
  manifestPagesTests({ vitest: r.vitest, engineRoot: options, manifest: extra.manifest ?? MANIFEST, ...(extra.required === undefined ? {} : { required: extra.required }), ...(extra.root === undefined ? {} : { root: extra.root }) });
  return r.run();
};

// Registered with the real runner over the lane's own built engine, as an app's thin file does.
const BUILT = existsSync(engineEntry(CHECKOUT));
manifestPagesTests({ vitest: { describe, it, expect }, manifest: MANIFEST, engineRoot: CHECKOUT, required: BUILT });

describe('manifestPagesTests', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks vitest for time for the two tests that load the engine', () => {
    const r = recorder();
    manifestPagesTests({ vitest: r.vitest, engineRoot: fakeEngine([], 'rooms'), manifest: MANIFEST });
    expect(r.tests.filter((t) => t.timeout === SLOW_TEST_MS)).toHaveLength(2);
  });

  it('passes when the engine finds every page bound to a declared table', async () => {
    const out = await outcomes(fakeEngine([], 'rooms'), { required: true });
    expect(out.map((o) => [o.name.split(' > ').pop(), o.skipped, o.error])).toEqual([
      ['has the product engine that CI promised', false, null],
      ['has no unbound, unknown or unfit page', false, null],
      ['binds every page it declares to a table it declares', false, null],
    ]);
  });

  it("fails on the engine's findings, and on a page bound to a table the app does not declare", async () => {
    const out = await outcomes(fakeEngine([{ page: 'rooms-list', code: 'X', message: 'unfit' }], 'guests'));
    expect(out[1]?.error).toContain('rooms-list: unfit');
    expect(out[2]?.error).toContain('rooms-list → guests');
    const none = await outcomes(fakeEngine([], null));
    expect(none[2]?.error).toContain('rooms-list names no table');
    const unbound = await outcomes(fakeEngine([], 'rooms'), { manifest: { ...MANIFEST, pages: [] } });
    expect(unbound[2]?.error).toBeTypeOf('string');
  });

  it('skips with a word when there is no engine, and fails when CI promised one', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const nowhere = folder({});
    const skipped = await outcomes(nowhere, { required: false });
    expect(skipped.every((o) => o.skipped)).toBe(true);
    expect(String(info.mock.calls[0]?.[0])).toContain(join(nowhere, 'packages', 'engine', 'dist', 'index.js'));
    const promised = await outcomes(nowhere, { required: true });
    expect(promised[0]?.error).toContain('ADMINIUM_REQUIRE_VALIDATOR is set');
  });

  it('takes the requirement from ADMINIUM_REQUIRE_VALIDATOR when not told', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    vi.stubEnv('ADMINIUM_REQUIRE_VALIDATOR', 'true');
    try {
      expect((await outcomes(folder({})))[0]?.skipped).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("reads the manifest from the app's folder, and needs one of the two", async () => {
    const root = folder({ 'manifest.json': JSON.stringify(MANIFEST) });
    const r = recorder();
    manifestPagesTests({ vitest: r.vitest, root, engineRoot: fakeEngine([], 'rooms') });
    expect(await r.failed()).toEqual([]);
    expect(() => manifestPagesTests({ vitest: r.vitest, engineRoot: CHECKOUT })).toThrow(/needs the manifest/);
  });
});

// SPDX-License-Identifier: MIT
/**
 * An add-on whose deciding code ran out of time as it was loaded, on a
 * computer too busy, is loaded again by itself until it is there; one that
 * is broken is not.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';

import { addOnManifestSchema } from '@adminium/manifest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createLoadAgain, LOAD_AGAIN_MS } from '../src/add-ons/load-again.js';
import { buildAddOnRuntime, deciderFor, type AddOnRuntimeState } from '../src/add-ons/runtime.js';
import { createAddOnStore, sha512Integrity, type AddOnStore } from '../src/add-ons/store.js';
import { packageTarball } from './app-bundle-helpers.js';

const manifest = addOnManifestSchema.parse({
  kind: 'add-on',
  manifestVersion: 1,
  key: 'kit',
  name: 'Kit',
  version: '1.0.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'addon.kit.line', fallback: 'x' },
  categories: ['data'],
  compatibility: { minAdminiumVersion: '0.3.1' },
  addOn: { attaches: [{ app: '*', range: '*' }], connect: { kind: 'none' }, provides: [{ contract: 'posting-rows', version: 1, server: 'dist/server.js' }] },
});

let dataDir: string;
let store: AddOnStore;
beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'add-on-again-'));
  store = createAddOnStore({ dataDir });
});
afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  await rm(dataDir, { recursive: true, force: true });
});

/** A server's runtime, built as `compose.ts` builds it. */
async function server(code: string) {
  const tarball = packageTarball({ 'manifest.json': JSON.stringify(manifest), 'dist/server.js': code });
  const integrity = sha512Integrity(tarball);
  await store.stage({ key: 'kit', version: '1.0.0', tarball, expectedIntegrity: integrity });
  const said: string[] = [];
  const out = { state: null as AddOnRuntimeState | null, builds: 0, said };
  const again = createLoadAgain({ rebuild: () => build(), log: { info: (_fields, message) => void said.push(message), warn: (_fields, message) => void said.push(message) }, waits: [20, 40] });
  const build = async (): Promise<void> => {
    out.builds += 1;
    out.state = await buildAddOnRuntime({ store, installed: [{ manifest, version: '1.0.0' }], trust: { bundled: [], recorded: { 'kit@1.0.0': integrity } } });
    again.heard(out.state.problems.flatMap((problem) => (problem.late === true ? [problem.addOnKey] : [])));
  };
  return { out, again, build };
}

/** Every script is stopped by the clock, as on a computer that gives this process no time; until it is let go. */
function starve(): () => void {
  let busy = true;
  const real = vm.Script.prototype.runInContext;
  vi.spyOn(vm.Script.prototype, 'runInContext').mockImplementation(function (this: vm.Script, ...args: Parameters<typeof real>) {
    // As the clock stops it.
    if (busy) throw Object.assign(new Error('Script execution timed out after 160ms'), { code: 'ERR_SCRIPT_EXECUTION_TIMEOUT' });
    return real.apply(this, args) as unknown;
  });
  // It computed all it may, so each build is one try.
  let computed = 0;
  vi.spyOn(process as { threadCpuUsage: () => NodeJS.CpuUsage }, 'threadCpuUsage').mockImplementation(() => ({ user: (computed += 1_000_000), system: 0 }));
  return () => void (busy = false);
}

describe('an add-on that ran out of time as it was loaded', () => {
  it('is loaded again until it is there, and the log says so', async () => {
    const { out, again, build } = await server('module.exports = { rows: function () { return { rows: [] }; } };');
    const calm = starve();
    await build();
    expect(out.state!.problems).toEqual([expect.objectContaining({ addOnKey: 'kit', reason: 'IMPORT_FAILED', late: true, message: expect.stringContaining('may be too busy') })]);
    expect(deciderFor(out.state, 'kit', 'rows')).toBeNull();
    await vi.waitFor(() => expect(out.builds).toBeGreaterThanOrEqual(3), { timeout: 5_000 });
    calm();
    await vi.waitFor(() => expect(deciderFor(out.state, 'kit', 'rows')).not.toBeNull(), { timeout: 5_000 });
    expect(out.state!.problems).toEqual([]);
    expect(out.said.filter((one) => one.includes('they are loaded again')).length).toBe(out.builds - 1);
    expect(out.said.at(-1)).toContain('are loaded now');
    // And no more once it is there.
    const { builds } = out;
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(out.builds).toBe(builds);
    again.stop();
  });

  it('one that is broken is not tried again', async () => {
    const { out, build } = await server('throw new Error("broken");');
    await build();
    expect(out.state!.problems[0]).not.toHaveProperty('late');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect([out.builds, out.said]).toEqual([1, []]);
  });

  it('waits longer each time, goes on when a build fails, and stops with the server', async () => {
    vi.useFakeTimers();
    let builds = 0;
    const again = createLoadAgain({ rebuild: async () => { builds += 1; throw new Error('the store is away'); }, log: { info: () => undefined, warn: () => undefined } });
    again.heard(['kit']);
    for (const [nth, wait] of [...LOAD_AGAIN_MS, LOAD_AGAIN_MS.at(-1)!].entries()) {
      await vi.advanceTimersByTimeAsync(wait - 1);
      expect(builds).toBe(nth);
      await vi.advanceTimersByTimeAsync(1);
      expect(builds).toBe(nth + 1);
    }
    again.stop();
    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000);
    expect(builds).toBe(LOAD_AGAIN_MS.length + 1);
  });
});

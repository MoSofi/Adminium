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

import { createAddOnBuilds } from '../src/add-ons/builds.js';
import { deciderGate } from '../src/add-ons/decide.js';
import { createLoadAgain, LOAD_AGAIN_MS } from '../src/add-ons/load-again.js';
import { buildAddOnRuntime, deciderFor, type AddOnRuntimeState, type InstalledAddOn } from '../src/add-ons/runtime.js';
import { createAddOnStore, sha512Integrity, type AddOnStore } from '../src/add-ons/store.js';
import { packageTarball } from './app-bundle-helpers.js';

const manifestOf = (key: string, version: string) => addOnManifestSchema.parse({
  kind: 'add-on',
  manifestVersion: 1,
  key,
  name: 'Kit',
  version,
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: `addon.${key}.line`, fallback: 'x' },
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

const GOOD = 'module.exports = { rows: function () { return { rows: [] }; } };';

/** A server's runtime, built as `compose.ts` builds it. */
async function server(code: string) {
  const recorded: Record<string, string> = {};
  const add = async (key: string, version: string, file: string): Promise<InstalledAddOn> => {
    const manifest = manifestOf(key, version);
    const tarball = packageTarball({ 'manifest.json': JSON.stringify(manifest), 'dist/server.js': file });
    recorded[`${key}@${version}`] = sha512Integrity(tarball);
    await store.stage({ key, version, tarball, expectedIntegrity: recorded[`${key}@${version}`]! });
    return { manifest, version };
  };
  const said: string[] = [];
  const out = { state: null as AddOnRuntimeState | null, builds: 0, said, installed: [await add('kit', '1.0.0', code)] as InstalledAddOn[], during: null as (() => Promise<void> | void) | null, put: [] as string[], heard: [] as (readonly string[])[] };
  const log = { info: (_fields: unknown, message: string) => void said.push(message), warn: (_fields: unknown, message: string) => void said.push(message) };
  const again = createLoadAgain({ load: (late) => builds.again(late), log, waits: [20, 40] });
  const builds = createAddOnBuilds({
    installed: async () => [...out.installed],
    build: async (installed, loaded) => {
      out.builds += 1;
      const state = await buildAddOnRuntime({ store, installed, loaded, trust: { bundled: [], recorded } });
      const { during } = out;
      out.during = null;
      await during?.();
      return state;
    },
    state: () => out.state,
    put: (state) => {
      out.state = state;
      out.put.push(versionOf('kit') ?? 'none');
    },
    heard: (late) => {
      out.heard.push(late);
      again.heard(late);
    },
  });
  const versionOf = (key: string): string | undefined => deciderFor(out.state, key, 'rows')?.version;
  return { out, again, builds, build: () => builds.all(), add, versionOf };
}

const realRun = vm.Script.prototype.runInContext;

/** Every script is stopped by the clock, as on a computer that gives this process no time; until it is let go. */
function starve(): () => void {
  let busy = true;
  vi.spyOn(vm.Script.prototype, 'runInContext').mockImplementation(function (this: vm.Script, ...args: Parameters<typeof realRun>) {
    // As the clock stops it.
    if (busy) throw Object.assign(new Error('Script execution timed out after 160ms'), { code: 'ERR_SCRIPT_EXECUTION_TIMEOUT' });
    return realRun.apply(this, args) as unknown;
  });
  // It computed all it may, so each build is one try.
  let computed = 0;
  vi.spyOn(process as { threadCpuUsage: () => NodeJS.CpuUsage }, 'threadCpuUsage').mockImplementation(() => ({ user: (computed += 1_000_000), system: 0 }));
  return () => void (busy = false);
}

describe('an add-on that ran out of time as it was loaded', () => {
  it('is loaded again until it is there, and the log says so', async () => {
    const { out, again, build } = await server(GOOD);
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

  it('nothing is left once the last one is removed', async () => {
    const s = await server(GOOD);
    await s.build();
    expect(s.versionOf('kit')).toBe('1.0.0');
    s.out.installed = [];
    await s.build();
    expect(s.out.state).toBeNull();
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
    const again = createLoadAgain({ load: async () => { builds += 1; throw new Error('the store is away'); }, log: { info: () => undefined, warn: () => undefined } });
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

describe('an add-on that is loaded again while a person changes what is installed', () => {
  /** The kit was late, and its next try is under way. */
  const late = async () => {
    const one = await server(GOOD);
    const calm = starve();
    await one.build();
    one.again.stop();
    expect(one.versionOf('kit')).toBeUndefined();
    calm();
    return one;
  };

  it('an update that comes meanwhile waits for it, and is what stands after', async () => {
    const { out, builds, add, versionOf } = await late();
    const next = await add('kit', '1.1.0', GOOD);
    let update: Promise<void> | null = null;
    out.during = () => {
      update = deciderGate('kit').write(async () => {
        out.installed = [next];
        await builds.all();
      }, { mark: false });
    };
    await builds.again(['kit']);
    await update;
    expect([out.put, versionOf('kit'), out.state!.problems]).toEqual([['none', '1.0.0', '1.1.0'], '1.1.0', []]);
  });

  it('an update that is under way is not disturbed: the new try waits, and finds nothing left to do', async () => {
    const { out, builds, add, versionOf } = await late();
    const next = await add('kit', '1.1.0', GOOD);
    let tried: Promise<void> | null = null;
    await deciderGate('kit').write(async () => {
      tried = builds.again(['kit']);
      await new Promise((resolve) => setTimeout(resolve, 20));
      out.installed = [next];
      await builds.all();
    }, { mark: false });
    await tried;
    expect([out.put, versionOf('kit')]).toEqual([['none', '1.1.0', '1.1.0'], '1.1.0']);
  });

  it.each(['the new try', 'a build of all'])('one that is removed during %s is not put back', async (which) => {
    const { out, builds, versionOf } = await late();
    out.during = () => void (out.installed = []);
    await (which === 'the new try' ? builds.again(['kit']) : builds.all());
    expect([versionOf('kit'), out.put.at(-1), out.state?.problems ?? []]).toEqual([undefined, 'none', []]);
  });

  it('a build of all that an update overtakes ends with the update, whichever is done first', async () => {
    const { out, builds, add } = await late();
    const next = await add('kit', '1.1.0', GOOD);
    let update: Promise<void> | null = null;
    out.during = () => {
      out.installed = [next];
      update = builds.all();
    };
    await builds.all();
    await update;
    expect(out.put).toEqual(['none', '1.1.0', '1.1.0']);
  });

  it('leaves the others alone, and costs none that worked', async () => {
    const { out, builds, again, add, versionOf } = await server(GOOD);
    const other = await add('other', '1.0.0', GOOD);
    const kit = out.installed[0]!;
    out.installed = [other];
    await builds.all();
    const loaded = deciderFor(out.state, 'other', 'rows');
    const calm = starve();
    out.installed = [kit, other];
    // Every script runs out of time now: the one that is loaded stays.
    await builds.all();
    again.stop();
    expect([versionOf('kit'), deciderFor(out.state, 'other', 'rows') === loaded, out.state!.problems.map((one) => one.addOnKey)]).toEqual([undefined, true, ['kit']]);
    const before = out.state!;
    await builds.again(['kit']);
    calm();
    await builds.again(['kit']);
    expect([versionOf('kit'), deciderFor(out.state, 'other', 'rows') === loaded, out.state!.problems, out.state!.slots === before.slots, out.state!.providers === before.providers]).toEqual(['1.0.0', true, [], true, true]);
  });

  it('one that a build found late while another’s try waited for its turn is waited for too', async () => {
    const { out, builds, add, versionOf } = await late();
    const calm = starve();
    out.installed = [...out.installed, await add('other', '1.0.0', GOOD)];
    await builds.all();
    expect([...out.heard.at(-1)!].sort()).toEqual(['kit', 'other']);
    calm();
    await builds.again(['kit']);
    expect([versionOf('kit'), out.heard.at(-1), out.state!.problems.map((one) => one.addOnKey)]).toEqual(['1.0.0', ['other'], ['other']]);
    await builds.again(['other']);
    expect([versionOf('kit'), versionOf('other'), out.heard.at(-1)]).toEqual(['1.0.0', '1.0.0', []]);
  });

  it('a build that fails does not keep the next one from its turn', async () => {
    const { out, builds, versionOf } = await late();
    out.during = () => {
      throw new Error('the store is away');
    };
    const [first, second] = await Promise.allSettled([builds.all(), builds.all()]);
    expect([first.status, second.status, versionOf('kit')]).toEqual(['rejected', 'fulfilled', '1.0.0']);
  });
});

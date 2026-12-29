// SPDX-License-Identifier: MIT
/**
 * THE BUILDS OF THE ADD-ON RUNTIME, ONE AFTER THE OTHER.
 *
 * What is loaded is built anew at the start and after every install, update
 * and removal, and an add-on that ran out of time is loaded once more by
 * itself (`load-again.ts`). Two at once could end in the wrong order, and
 * put back an add-on a person had just updated or removed. So:
 *
 *  - Builds wait for each other. Each reads what is installed when its turn
 *    comes, and once more right before its result is put in place: where a
 *    version changed, or an add-on came or went, it is built again.
 *  - Loading one again is not a build of all. It touches the deciding code
 *    of the add-ons that were late and nothing else, under their gates, as
 *    an update of them is: neither is there while the other is at work.
 *  - Deciding code that is loaded and has not changed is kept, so a computer
 *    that is busy at the wrong moment never costs an add-on that worked.
 *
 * The gate always comes first and the turn after it: an update holds its
 * add-on's gate as it asks for a build, and no build ever asks for a gate.
 */
import { DECIDER_CONTRACTS, withDeciders, type InstalledDecider } from './decide.js';
import type { AddOnRuntimeState, InstalledAddOn, LoadProblem } from './runtime.js';

/** More changes than this while one build runs: it is put in place, for each of them has a build of its own to come. */
const BUILDS_MAX = 10;

export interface AddOnBuilds {
  /** All of what is installed. */
  all(): Promise<void>;
  /** The deciding code of these, which ran out of time before. */
  again(late: readonly string[]): Promise<void>;
}

export function createAddOnBuilds(deps: {
  /** What is installed and may be loaded now, once per key. `first`: the first look of a build, whose faults are logged. */
  installed: (first: boolean) => Promise<readonly InstalledAddOn[]>;
  build: (installed: readonly InstalledAddOn[], loaded: ReadonlyMap<string, readonly InstalledDecider[]> | undefined) => Promise<AddOnRuntimeState>;
  state: () => AddOnRuntimeState | null;
  put: (state: AddOnRuntimeState | null) => void;
  /** After all of it was put in place. */
  built?: (state: AddOnRuntimeState, installed: readonly InstalledAddOn[]) => Promise<void>;
  /** The add-ons that ran out of time. */
  heard: (late: readonly string[]) => void;
}): AddOnBuilds {
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const mine = last.then(work);
    last = mine.catch(() => undefined);
    return mine;
  };
  /** The versions of what is in place. */
  let versions: ReadonlyMap<string, string> = new Map();
  const versionsOf = (installed: readonly InstalledAddOn[]): Map<string, string> => new Map(installed.map((one) => [one.manifest.key, one.version]));
  const lateOf = (problems: readonly LoadProblem[]): string[] => [...new Set(problems.flatMap((problem) => (problem.late === true ? [problem.addOnKey] : [])))];

  async function full(): Promise<void> {
    for (let nth = 1; ; nth += 1) {
      const installed = await deps.installed(nth === 1);
      // Nothing installed is a result too: the last one removed must not stay reachable.
      const state = installed.length === 0 ? null : await deps.build(installed, deps.state()?.deciders);
      const [had, has] = [versionsOf(installed), versionsOf(await deps.installed(false))];
      if (nth < BUILDS_MAX && (had.size !== has.size || [...had].some(([key, version]) => has.get(key) !== version))) continue;
      versions = had;
      deps.put(state);
      deps.heard(lateOf(state?.problems ?? []));
      if (state !== null) await deps.built?.(state, installed);
      return;
    }
  }

  async function some(late: ReadonlySet<string>): Promise<void> {
    const read = async (): Promise<InstalledAddOn[]> => (await deps.installed(false)).filter((one) => late.has(one.manifest.key));
    const mine = await read();
    // Another version than the one that is in place: all of that add-on is to be loaded, not its deciding code alone.
    if (deps.state() === null || mine.some((one) => versions.get(one.manifest.key) !== one.version)) return full();
    const deciding = mine.map(({ manifest, version }) => ({ version, manifest: { ...manifest, addOn: { ...manifest.addOn, slots: [], provides: (manifest.addOn.provides ?? []).filter((one) => DECIDER_CONTRACTS[one.contract] !== undefined) } } }));
    const tried = await deps.build(deciding, deps.state()!.deciders);
    const now = versionsOf(await read());
    const stands = (key: string): boolean => now.get(key) !== undefined && now.get(key) === versions.get(key);
    // Nothing is awaited from here on: it goes into what is in place at this moment.
    const state = deps.state()!;
    const deciders = new Map(state.deciders);
    for (const key of late) {
      const loaded = stands(key) ? tried.deciders.get(key) : undefined;
      if (loaded === undefined) deciders.delete(key);
      else deciders.set(key, loaded);
    }
    const decides = (problem: LoadProblem): boolean => late.has(problem.addOnKey) && problem.contract !== undefined && DECIDER_CONTRACTS[problem.contract.split('@')[0]!] !== undefined;
    const problems = tried.problems.filter((problem) => stands(problem.addOnKey));
    const left = [...state.problems.filter((problem) => !decides(problem)), ...problems];
    deps.put({ ...state, deciders, problems: left });
    // Every late one, also those a build since found: what is told here is all that is waited for.
    // One that changed meanwhile is looked for again; one that is gone is not.
    deps.heard([...new Set([...lateOf(left), ...[...now.keys()].filter((key) => !stands(key))])]);
  }

  return {
    all: () => inTurn(full),
    again: (late) => withDeciders(late, () => inTurn(() => some(new Set(late)))),
  };
}

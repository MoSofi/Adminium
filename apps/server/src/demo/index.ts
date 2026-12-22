// SPDX-License-Identifier: MIT
/**
 * A public demo (`ADMINIUM_DEMO_MODE`), put together: the routing its store and
 * data handles are opened with, and the visitors' copies. Made once, before
 * the store is opened (`cli/runtime.ts`), and carried by the store's handle to
 * the server composed on it.
 */
import type { Env } from '../config/env.js';
import { APP_VERSION } from '../version.js';
import { createDemoCopies, SWEEP_MS, type ControlPool, type DemoCopies } from './copies.js';
import { createDemoRouting, type DemoRouting } from './routing.js';
import { createSetupReads, type SetupReads } from './setup-reads.js';

export interface Demo {
  routing: DemoRouting;
  copies: DemoCopies;
  /** The store's setup, answered from memory. */
  setup: SetupReads;
  /** Sweeps until it is called again to stop. */
  startSweeping(onError: (error: unknown) => void): () => void;
}

export async function createDemo(
  env: Pick<Env, 'ADMINIUM_DEMO_CONTROL_URL' | 'ADMINIUM_DEMO_TEMPLATE' | 'ADMINIUM_DEMO_MAX_COPIES'>,
  openPool: (url: string) => Promise<ControlPool>,
  onError: (error: unknown, what: string) => void = () => undefined,
): Promise<Demo> {
  const { ADMINIUM_DEMO_CONTROL_URL: url, ADMINIUM_DEMO_TEMPLATE: template } = env;
  if (url === undefined || template === undefined) throw new Error('A demo needs ADMINIUM_DEMO_CONTROL_URL and ADMINIUM_DEMO_TEMPLATE.');
  const routing = createDemoRouting();
  const copies = createDemoCopies({ pool: await openPool(url), routing, template, version: APP_VERSION, maxCopies: env.ADMINIUM_DEMO_MAX_COPIES, onError });
  const told = new Set<string>();
  const setup = createSetupReads({
    onOwnSetup: (table) => {
      if (told.has(table)) return;
      told.add(table);
      onError(new Error(`${table} was written by a visitor's request`), 'a demo visitor changed setup; they read it from their own copy from now on');
    },
  });
  return {
    routing,
    copies,
    setup,
    startSweeping(failed) {
      let running = false;
      const timer = setInterval(() => {
        if (running) return;
        running = true;
        copies
          .sweep()
          .catch(failed)
          .finally(() => {
            running = false;
          });
      }, SWEEP_MS);
      timer.unref();
      return () => clearInterval(timer);
    },
  };
}

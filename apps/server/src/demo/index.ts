// SPDX-License-Identifier: MIT
/**
 * A public demo (`ADMINIUM_DEMO_MODE`), put together: the routing its store and
 * data handles are opened with, and the visitors' copies. Made once, before
 * the store is opened (`cli/runtime.ts`), and carried by the store's handle to
 * the server composed on it.
 */
import type { Env } from '../config/env.js';
import { APP_VERSION } from '../version.js';
import { createDemoBackground, type DemoBackground } from './background.js';
import { createDemoCopies, SWEEP_MS, type ControlPool, type DemoCopies } from './copies.js';
import { demoFileBytes, dropDemoFiles, dropOtherDemoFiles } from './files.js';
import { createDemoOutbox, type DemoOutbox } from './outbox.js';
import { createDemoPages, type DemoPages } from './pages.js';
import { createDemoRouting, type DemoRouting } from './routing.js';
import { createSetupReads, type SetupReads } from './setup-reads.js';

export interface Demo {
  routing: DemoRouting;
  copies: DemoCopies;
  /** The store's setup, answered from memory. */
  setup: SetupReads;
  /** The messages kept for each visitor, and the pages that show them. */
  outbox: DemoOutbox;
  pages: DemoPages;
  /** The visitors' jobs and schedules. */
  background: DemoBackground;
  /** Sweeps until what it answers is called. `told` hears whatever goes wrong in work nobody waits for, from here on. */
  start(told: (error: unknown, what: string) => void): () => void;
}

export async function createDemo(
  env: Pick<Env, 'ADMINIUM_DEMO_CONTROL_URL' | 'ADMINIUM_DEMO_TEMPLATE' | 'ADMINIUM_DEMO_MAX_COPIES' | 'ADMINIUM_DATA_DIR' | 'ADMINIUM_DEMO_ABOUT_URL' | 'ADMINIUM_DEMO_CUSTOMER' | 'ADMINIUM_DEMO_COOKIE_DOMAIN' | 'ADMINIUM_PUBLIC_ORIGIN'>,
  openPool: (url: string) => Promise<ControlPool>,
): Promise<Demo> {
  const { ADMINIUM_DEMO_CONTROL_URL: url, ADMINIUM_DEMO_TEMPLATE: template, ADMINIUM_DATA_DIR: dataDir } = env;
  if (url === undefined || template === undefined) throw new Error('A demo needs ADMINIUM_DEMO_CONTROL_URL and ADMINIUM_DEMO_TEMPLATE.');
  // Made before there is a log to write to.
  let hears: (error: unknown, what: string) => void = () => undefined;
  const onError = (error: unknown, what: string): void => hears(error, what);
  const routing = createDemoRouting();
  const copies = createDemoCopies({
    pool: await openPool(url),
    routing,
    template,
    version: APP_VERSION,
    maxCopies: env.ADMINIUM_DEMO_MAX_COPIES,
    files: { drop: (id) => dropDemoFiles(dataDir, id), keepOnly: (ids) => dropOtherDemoFiles(dataDir, ids), bytes: (id) => demoFileBytes(dataDir, id) },
    onError,
  });
  const written = new Set<string>();
  const setup = createSetupReads({
    onOwnSetup: (table) => {
      if (written.has(table)) return;
      written.add(table);
      onError(new Error(`${table} was written by a visitor's request`), 'a demo visitor changed setup; they read it from their own copy from now on');
    },
  });
  const outbox = createDemoOutbox(dataDir);
  return {
    outbox,
    pages: createDemoPages({ outbox, about: env.ADMINIUM_DEMO_ABOUT_URL ?? null, customer: env.ADMINIUM_DEMO_CUSTOMER ?? null, origin: env.ADMINIUM_PUBLIC_ORIGIN ?? null, domain: env.ADMINIUM_DEMO_COOKIE_DOMAIN }),
    routing,
    copies,
    setup,
    background: createDemoBackground({ about: (ms) => copies.about(ms), onError }),
    start(told) {
      hears = told;
      let running = false;
      const timer = setInterval(() => {
        if (running) return;
        running = true;
        copies
          .sweep()
          .catch((error: unknown) => told(error, 'the demo copies could not be swept; tried again in a minute'))
          .finally(() => {
            running = false;
          });
      }, SWEEP_MS);
      timer.unref();
      return () => clearInterval(timer);
    },
  };
}

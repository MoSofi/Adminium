// SPDX-License-Identifier: MIT
/**
 * Error reports on one server: made only where its operator can both switch
 * them (`ADMINIUM_OPERATOR_LISTEN`) and receive them
 * (`ADMINIUM_OPERATOR_EVENTS_URL`), and hung on its requests.
 */
import { resolve } from 'node:path';

import type { MetaDb } from '@adminium/meta';
import type { FastifyInstance, FastifyRequest } from 'fastify';

import { publishedReleases } from '../add-ons/catalog.js';
import { ADD_ONS_DIR, createAddOnStore } from '../add-ons/store.js';
import { APPS_DIR, createAppStore } from '../apps/store.js';
import { APP_VERSION } from '../version.js';
import { createCatalogue } from './catalogue.js';
import { errorReportFiles } from './files.js';
import { createErrorReports, type ErrorReports } from './reports.js';

export interface InstallErrorReports {
  meta: MetaDb | null | undefined;
  dataDir: string;
  /** Whether an operator can switch them and receive them here. */
  operated: boolean;
  /** The hash recorded for a package on disk (`add-ons/package-review.ts`). */
  integrityOf(kind: 'app' | 'add-on', key: string, version: string): Promise<string | null>;
}

/** The reports of this server, listening to its requests; null where nobody could switch them on. */
export function installErrorReports(app: FastifyInstance, opts: InstallErrorReports): ErrorReports | null {
  const { meta } = opts;
  if (!opts.operated || meta == null) return null;
  const files = errorReportFiles(opts.dataDir);
  const apps = createAppStore({ dataDir: opts.dataDir });
  const reports = createErrorReports({
    meta,
    version: APP_VERSION,
    files,
    catalogue: createCatalogue({
      meta,
      file: files.publicPackages,
      integrityOf: opts.integrityOf,
      published: {
        'add-on': publishedReleases(createAddOnStore({ dataDir: opts.dataDir })),
        app: publishedReleases(apps, 'apps'),
      },
      folders: { 'add-on': resolve(opts.dataDir, ADD_ONS_DIR), app: resolve(opts.dataDir, APPS_DIR) },
      // Read and hashed against the pin written as it was unpacked; it throws for any other file.
      isAsPacked: async (key, version, path) => (await apps.readVerifiedFile(key, version, path)) !== null,
    }),
    log: app.log,
  });

  // A route's own handler may answer an error, so what was thrown is only noted here...
  const thrown = new WeakMap<FastifyRequest, unknown>();
  app.addHook('onError', async (request, _reply, error) => {
    if (reports.state().on) thrown.set(request, error);
  });
  // ...and is a report only when the answer that left was a 500.
  app.addHook('onResponse', async (request, reply) => {
    if (!reports.state().on) return;
    if (reply.statusCode === 500 && thrown.has(request)) reports.requestFailed(thrown.get(request), request.routeOptions.url);
    reports.requestAnswered(request.routeOptions.url, reply.elapsedTime);
  });
  app.addHook('onReady', async () => {
    await reports.start();
  });
  app.addHook('onClose', async () => {
    await reports.stop();
  });
  return reports;
}

/** The server whose crash is written down; a server rebuilt in this process (a meta store moved) takes its place. */
let crashing: ErrorReports | null = null;
let watching = false;

/**
 * Note a crash as the process ends on it. Node.js tells
 * `uncaughtExceptionMonitor` of the error and then goes on to end the process
 * exactly as it would have: nothing is held back.
 */
export function watchCrashes(reports: ErrorReports | null, proc: Pick<NodeJS.Process, 'on'> = process): void {
  crashing = reports;
  if (watching) return;
  watching = true;
  proc.on('uncaughtExceptionMonitor', (error) => crashing?.crashed(error));
}

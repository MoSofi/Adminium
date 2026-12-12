// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A TEMPLATE'S SITE, in a browser: `adminium template preview`.
 *
 * The template's app is made a package as a remix would see it, its site
 * published as it is, and installed on a throwaway Adminium
 * (`project/throwaway-app.ts`) with sites on and its sample rows loaded: the
 * site is then what a visitor of a remix that publishes it at once would
 * get. Only what a template carries goes into the package: the app's parts
 * composed into one manifest, the site's working copy as its published copy,
 * its faces, its sample rows and its pictures. The review has passed first
 * (the caller's), so nothing of it runs.
 *
 * A site's forms are served only once a privacy notice is set, and a
 * throwaway server has none: the preview is given a stand-in
 * ({@link PREVIEW_NOTICE}), named as a preview's and pointing nowhere
 * (`.invalid`), so the booking and contact forms draw. It is written into the
 * throwaway server's settings alone, and goes with its folder.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { trustForThisRun } from '../../add-ons/dev-trust.js';
import { packStagedTree } from '../../add-ons/pack.js';
import { sha512Integrity } from '../../add-ons/store.js';
import type { CliDeps } from '../../cli/runtime.js';
import { PUBLISHED_FOLDER, SITE_FILE, SITE_FOLDER, sitesEnabled, useSites } from '../../sites/document.js';
import { TEMPLATE_PICTURES, TEMPLATE_SEEDS, TEMPLATE_SITE, type TemplateFiles } from '../../templates/review.js';
import { addOnKeysIn, startThrowawayApp, type ThrowawayApp, type ThrowawayPackage } from '../throwaway-app.js';

/**
 * Where each of a template's files goes in its app's package, or null for one that doesn't: the site's working
 * copy becomes its published copy; its faces, sample rows and pictures keep their paths; the app's parts are the
 * manifest.
 */
export function packagePathOf(path: string): string | null {
  if (path === `${TEMPLATE_SITE}/${SITE_FILE}`) return `${SITE_FOLDER}/${PUBLISHED_FOLDER}/${SITE_FILE}`;
  if (path.startsWith(`${TEMPLATE_SITE}/fonts/`) || path.startsWith(`${TEMPLATE_SEEDS}/`) || path.startsWith(`${TEMPLATE_PICTURES}/`)) return path;
  return null;
}

/** The template's app as a package: `app` the manifest its parts compose to (the review's). */
export async function templateAppPackage(pkg: TemplateFiles, app: Record<string, unknown>): Promise<ThrowawayPackage> {
  const staging = mkdtempSync(join(tmpdir(), 'adminium-template-app-'));
  try {
    writeFileSync(join(staging, 'manifest.json'), `${JSON.stringify(app, null, 2)}\n`);
    for (const [path, bytes] of pkg.files) {
      const as = packagePathOf(path);
      if (as === null) continue;
      const target = join(staging, ...as.split('/'));
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, bytes);
    }
    const packed = await packStagedTree(staging);
    return { key: String(app['key']), version: String(app['version']), tarball: packed.tarball, integrity: sha512Integrity(packed.tarball) };
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

/** The public address a template preview is told it has. */
export const PREVIEW_ORIGIN = 'https://template-preview.invalid';

/** The preview's stand-in privacy notice: a business named as a preview, its notice at an address that resolves nowhere. */
export const PREVIEW_NOTICE = { businessName: 'Template preview (not a real business)', noticeUrl: `${PREVIEW_ORIGIN}/privacy-notice` } as const;

export interface TemplatePreviewOptions {
  pkg: TemplateFiles;
  /** The manifest the template's app parts compose to (the review's `app`). */
  app: Record<string, unknown>;
  /** A folder of add-on packages the app needs (`<key>-<version>.tgz` + `.tgz.integrity`). */
  addOnsDir?: string | undefined;
  port?: number | undefined;
  keep?: boolean | undefined;
  /** Where the dashboard build is, which draws the site; found as `adminium start` finds it when omitted. */
  staticRoot?: string | undefined;
  openRuntime?: CliDeps['openRuntime'] | undefined;
  onStep?: ((text: string) => void) | undefined;
}

/** Start the preview server with the template's site published. Throws, having cleaned up, when it can't be installed. */
export async function startTemplatePreview(opts: TemplatePreviewOptions): Promise<ThrowawayApp> {
  const app = await templateAppPackage(opts.pkg, opts.app);
  // Sites are on for this server, and back as they were when it closes; add-ons handed over are trusted for this run alone.
  const sitesWere = sitesEnabled();
  const untrust = trustForThisRun(addOnKeysIn(opts.addOnsDir));
  return startThrowawayApp({
    app,
    label: 'template',
    addOnsDir: opts.addOnsDir,
    env: { ADMINIUM_EXPERIMENTAL_SITES: 'on' },
    // The site door serves only a server the outside can reach. This one listens on the loopback alone: it is told
    // a public address no one has (`.invalid` resolves nowhere), so its own visitor page draws the site.
    publicOrigin: PREVIEW_ORIGIN,
    // Forms draw only under a privacy notice: the preview's stand-in, never a real one.
    standInNotice: PREVIEW_NOTICE,
    port: opts.port,
    keep: opts.keep,
    staticRoot: opts.staticRoot,
    openRuntime: opts.openRuntime,
    onStep: opts.onStep,
    onClose: () => {
      untrust();
      useSites(sitesWere);
    },
  });
}

// SPDX-License-Identifier: MIT
/**
 * The throwaway Adminium both previews start (`project/throwaway-app.ts`),
 * for real: an empty SQLite database, the package uploaded and installed.
 *
 *  - `adminium template preview`: the template's app installed with sites on
 *    and its site published, so the site door answers the published copy on
 *    the loopback until the command is stopped; then everything is gone and
 *    sites are as they were.
 *  - `skin preview`'s server, now on the same helper: what it trusts and
 *    wears for its run is undone when it closes, and when the app won't
 *    install.
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { MetaDb } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { runTrustedKeys } from '../src/add-ons/dev-trust.js';
import { runCli } from '../src/cli/run.js';
import { openRuntime } from '../src/cli/runtime.js';
import { CONTACT_FORM, writeBlankSite } from '../src/designer/site/blank.js';
import { startSkinPreview } from '../src/project/skins/preview-skin.js';
import { packagePathOf, PREVIEW_NOTICE, templateAppPackage } from '../src/project/templates/preview-template.js';
import { readTemplateDir } from '../src/project/templates/template-folder.js';
import { sitesEnabled } from '../src/sites/document.js';
import { reviewTemplate } from '../src/templates/review.js';
import { APP_VERSION } from '../src/version.js';
import { fakeDeps, fakeIo } from './cli-helpers.js';

let root: string;
beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'adminium-template-preview-'));
  writeFileSync(join(root, 'adminium.config.ts'), 'export default {};\n');
  writeBlankSite(root, { key: 'pizza-place', name: 'Pizza place', version: APP_VERSION });
  const made = await runCli(['template', 'new', 'pizza-place'], { io: fakeIo({ interactive: false }), deps: fakeDeps({ cwd: root, env: {} }) });
  expect(made).toBe(0);
});
afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

const folder = () => join(root, 'templates', 'pizza-place');

describe("a template's app as a package", () => {
  it('publishes the working copy and keeps the faces, sample rows and pictures; the parts are the manifest', () => {
    expect(packagePathOf('site/site.json')).toBe('site/.published/site.json');
    expect(packagePathOf('site/fonts/inter-400.woff2')).toBe('site/fonts/inter-400.woff2');
    expect(packagePathOf('seeds/sample.json')).toBe('seeds/sample.json');
    expect(packagePathOf('assets/pictures/hero.png')).toBe('assets/pictures/hero.png');
    expect(packagePathOf('app/app.json')).toBeNull();
    expect(packagePathOf('site/notes.md')).toBeNull();
  });
});

describe('adminium template preview, on a throwaway Adminium', () => {
  it('serves the published site on the loopback until stopped, then leaves nothing and sites as they were', async () => {
    const io = fakeIo({ interactive: false });
    const stop = new AbortController();
    // A stand-in for the dashboard build, which draws a site's pages: without one every page answered 503.
    const dashboard = join(root, 'dashboard-build');
    mkdirSync(join(dashboard, 'x'), { recursive: true });
    writeFileSync(join(dashboard, 'index.html'), '<!doctype html><title>dashboard</title>');
    writeFileSync(join(dashboard, 'x', 'index.html'), '<!doctype html><html><head><title>x</title></head><body><div id="x-stand-in"></div></body></html>');
    const env = { ADMINIUM_EXPERIMENTAL_SITES: 'on', ADMINIUM_STATIC_ROOT: dashboard };
    const running = runCli(['template', 'preview', folder()], { io, deps: { ...fakeDeps({ cwd: root, env }), openRuntime, signal: stop.signal } });
    let url: string | null = null;
    for (let waited = 0; url === null && waited < 120_000; waited += 100) {
      url = /http:\/\/127\.0\.0\.1:\d+\/apps\/pizza-place\/customer\//.exec(io.stdout())?.[0] ?? null;
      if (url === null) {
        if (io.stderr() !== '') break;
        await new Promise((done) => setTimeout(done, 100));
      }
    }
    expect(url, io.stdout() + io.stderr()).not.toBeNull();
    expect(io.stdout()).toContain('✓ pizza-place');
    expect(sitesEnabled()).toBe(true);
    const origin = new URL(url!).origin;
    const site = await fetch(`${origin}/x/sites/api/pizza-place/site`);
    expect(site.status).toBe(200);
    const body = (await site.json()) as { state: string; document: { home: string } };
    expect(body.state).toBe('live');
    expect(body.document.home).toBe('home');
    // Its forms draw: the preview has a stand-in privacy notice, named as a preview's and pointing nowhere.
    const form = await fetch(`${origin}/x/sites/api/pizza-place/forms/${CONTACT_FORM}`);
    expect(form.status, await form.clone().text()).toBe(200);
    expect(((await form.json()) as { state: string }).state).toBe('live');
    expect(PREVIEW_NOTICE).toEqual({ businessName: 'Template preview (not a real business)', noticeUrl: 'https://template-preview.invalid/privacy-notice' });
    // The site's own page, drawn by the dashboard build's x bundle.
    const page = await fetch(url!);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('x-stand-in');
    stop.abort();
    expect(await running).toBe(0);
    expect(sitesEnabled()).toBe(false);
    await expect(fetch(`${origin}/x/sites/api/pizza-place/site`)).rejects.toThrow();
  }, 180_000);
});

describe("skin preview's server, on the shared helper", () => {
  it('undoes what it trusts when it closes, and when the app will not install', async () => {
    const { pkg } = readTemplateDir(folder());
    const review = await reviewTemplate(pkg, { profile: 'private' });
    const packed = await templateAppPackage(pkg, review.app!);
    const app = { ...packed, tarball: Buffer.from(packed.tarball), from: 'test' };
    let meta: MetaDb | undefined;
    const kept: typeof openRuntime = async (...args) => {
      const runtime = await openRuntime(...args);
      meta = runtime.metaStore.meta;
      return runtime;
    };
    const preview = await startSkinPreview({ app, look: 'plain', currency: 'GBP', openRuntime: kept });
    expect(runTrustedKeys()).toContain('pizza-place');
    expect((await fetch(`${preview.origin}/api/v1/healthz`)).status).toBe(200);
    expect(await meta!.db.selectFrom('adminium_connections').select('currency').execute()).toEqual([{ currency: 'GBP' }]);
    await preview.close();
    expect(runTrustedKeys()).not.toContain('pizza-place');
    expect(existsSync(preview.dir)).toBe(false);

    await expect(startSkinPreview({ app: { ...app, integrity: 'sha512-AAAA' }, look: 'plain', openRuntime })).rejects.toThrow(/would not upload/);
    expect(runTrustedKeys()).not.toContain('pizza-place');
  }, 180_000);
});

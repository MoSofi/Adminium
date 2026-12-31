// SPDX-License-Identifier: MIT
/**
 * An app's name and its files' names go out only for files that are, byte for
 * byte, a public package's. A shop's name is often in what an owner made
 * themselves (`assets/HollisBakeryMenu-Zz9.js`), and there are many ways to
 * have made it under a public app's key: their own build of its customer side,
 * the whole app detached, a changed file, a project's folder, a skin, a site.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { manifestsRepo, type AppFork } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { sha512Integrity } from '../src/add-ons/store.js';
import { createForkBuilds, installedRefOf } from '../src/apps/forks.js';
import { surfacesOfInstalled } from '../src/apps/installed.js';
import { createAppStore } from '../src/apps/store.js';
import { createCatalogue } from '../src/error-reports/catalogue.js';
import { errorReportFiles } from '../src/error-reports/files.js';
import type { ErrorBatch, ErrorReport } from '../src/error-reports/format.js';
import { createErrorReports, type ErrorReports } from '../src/error-reports/reports.js';
import { packageTarball } from './app-bundle-helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const HTML = '<!doctype html><html><head></head><body></body></html>';
const OURS = 'assets/index-Bx3f.js';
const THEIRS = 'assets/HollisBakeryMenu-Zz9.js';
const crypto = { encrypt: (v: string) => v, decrypt: (v: string) => v };
const PRIVATE = { app: 'private app', places: [] };

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a customer page’s files in an error report [${engine.name}]`, { timeout: 60_000 }, () => {
    let handle: MetaHandle;
    let dir: string;
    let id: string;
    let reports: ErrorReports;
    let batches: ErrorBatch[];
    let store: ReturnType<typeof createAppStore>;

    beforeEach(async () => {
      handle = await engine.make();
      dir = await mkdtemp(join(tmpdir(), 'error-own-'));
      store = createAppStore({ dataDir: dir });
      // The public app, unpacked as an install unpacks it: its real hash is the one the catalogue lists.
      const tarball = packageTarball({ 'manifest.json': '{}', 'customer/index.html': HTML, [`customer/${OURS}`]: 'let a', 'staff/index.html': HTML });
      const integrity = sha512Integrity(tarball);
      await store.stage({ key: 'bookings', version: '0.2.15', tarball, expectedIntegrity: integrity });
      id = (await install({ publisher: { id: 'adminium' } })).id;
      reports = createErrorReports({
        meta: handle.meta,
        version: '0.4.32',
        files: errorReportFiles(dir),
        catalogue: createCatalogue({
          meta: handle.meta,
          file: join(dir, 'public.json'),
          integrityOf: async () => integrity,
          published: { app: async () => new Map([['bookings@0.2.15', integrity]]), 'add-on': async () => new Map() },
          folders: { app: store.root, 'add-on': join(dir, 'add-ons') },
          isAsPacked: async (key, version, path) => (await store.readVerifiedFile(key, version, path)) !== null,
        }),
      });
      batches = [];
      reports.sendWith(async (batch) => void batches.push(batch));
      await reports.set({ on: true, visitors: true });
    });
    afterEach(async () => {
      await handle.destroy();
      await rm(dir, { recursive: true, force: true });
    });

    const install = async (document: object) => (await manifestsRepo(handle.meta, crypto).install({ manifestKey: 'bookings', version: '0.2.15', source: 'file', document, kind: 'app' })).row;
    const served = async () => {
      const [row] = await manifestsRepo(handle.meta, crypto).list('app');
      return surfacesOfInstalled(store, installedRefOf(row!, createForkBuilds({ dataDir: dir }))).find((one) => one.side === 'customer')!;
    };
    /** What leaves for an error at this file of the page the server really serves now. */
    async function told(file: string, at: { root?: string; under?: string; site?: boolean } = {}): Promise<ErrorReport> {
      const surface = await served();
      const root = at.root ?? surface.root;
      reports.browserFailed({ where: 'customer page', error: { name: 'TypeError', message: 'x', stack: `TypeError: x\n    at a (https://shop.example/apps/bookings/customer/${at.under ?? ''}${file}:1:20)` }, userAgent: 'x', root, appKey: surface.appKey, site: at.site === true, route: '/apps/:app/customer/*' });
      await reports.flush(true);
      const [error] = batches.at(-1)!.errors;
      expect(JSON.stringify(batches)).not.toContain('Hollis');
      return error!;
    }

    it('names the public app and its file while both are the public package’s', async () => {
      expect(await told(OURS)).toMatchObject({ app: 'bookings 0.2.15', places: [`${OURS}:1:20`] });
    });

    it('names neither for the owner’s own build of the customer side', async () => {
      const kept = await createForkBuilds({ dataDir: dir }).keep(id, [{ path: 'index.html', bytes: Buffer.from(HTML) }, { path: THEIRS, bytes: Buffer.from('let b') }, { path: OURS, bytes: Buffer.from('let c') }], Buffer.from('x'));
      const mark = { at: 1, by: null, byLabel: 'x', version: '0.2.15' };
      const build = { id: kept.id, integrity: kept.integrity, bytes: 1, files: 3, at: 1, by: null, byLabel: 'x' };
      await manifestsRepo(handle.meta, crypto).changeFork(id, (): AppFork => ({ customer: { ...mark, build } }));
      expect((await served()).root).toContain('app-forks');
      for (const file of [THEIRS, OURS]) expect(await told(file)).toMatchObject(PRIVATE);
      // Even were the record gone when the report is made: the folder it was served from says so.
      const root = (await served()).root;
      await manifestsRepo(handle.meta, crypto).changeFork(id, () => null);
      expect(await told(THEIRS, { root })).toMatchObject(PRIVATE);
    });

    it('names neither for an app the owner detached, nor for one that is their own under the same key', async () => {
      await manifestsRepo(handle.meta, crypto).changeFork(id, (): AppFork => ({ app: { at: 1, by: null, byLabel: 'x', version: '0.2.15' } }));
      expect(await told(OURS)).toMatchObject(PRIVATE);
      await manifestsRepo(handle.meta, crypto).changeFork(id, () => null);
      expect(await told(OURS)).toMatchObject({ app: 'bookings 0.2.15' });
      await handle.meta.db.deleteFrom('adminium_manifests').where('id', '=', id).execute();
      // A project's folder is installed as its owner's; a copy of the public package may lie in the store beside it.
      await install({ publisher: { id: 'local' } });
      expect(await told(OURS)).toMatchObject(PRIVATE);
    });

    it('names neither for a file changed or put there after the package was unpacked', async () => {
      const page = join(store.dirFor('bookings', '0.2.15'), 'customer');
      await writeFile(join(page, THEIRS), 'let b');
      expect(await told(THEIRS)).toMatchObject(PRIVATE);
      await writeFile(join(page, OURS), 'let changed');
      expect(await told(OURS)).toMatchObject(PRIVATE);
    });

    it('names neither for a folder the server’s operator points at', async () => {
      const root = join(dir, 'surfaces', 'bookings', 'customer');
      await mkdir(join(root, 'assets'), { recursive: true });
      await writeFile(join(root, THEIRS), '');
      expect(await told(THEIRS, { root })).toMatchObject(PRIVATE);
    });

    it('takes no file of a shop’s own skin for the app’s, and names no site by its template', async () => {
      expect(await told(OURS, { under: '_skin/hollis/1.0.0/' })).toMatchObject({ places: [] });
      const root = join(dir, 'spa', 'x');
      await mkdir(join(root, 'assets'), { recursive: true });
      await writeFile(join(root, 'assets', 'x-Qq1.js'), '');
      // The site is the owner's, whichever template it began as; the script that draws it is this server's own.
      expect(await told('assets/x-Qq1.js', { root, site: true })).toMatchObject({ app: 'private app', places: ['assets/x-Qq1.js:1:20'] });
    });
  });
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SKIN FOLDER ON A RELEASED APP, in a browser: `adminium skin preview`.
 *
 * A throwaway Adminium in a temp folder, listening on the loopback only, with
 * an empty SQLite database: the released app is uploaded and installed the
 * way Studio does it, its sample data loaded, and the folder worn as its skin
 * (`skins/dev-folder.ts`), read again on every request. The owner it signs
 * in as is made here with a random password never shown, and is gone with the
 * folder.
 *
 * With `look` in place of a folder it wears one of the app's built-in looks,
 * bare (no skin over it): what `adminium skin new <app> --from <look>` reads.
 *
 * It is also the catalog's review harness: the review CI and the form's
 * check start it, open the routes they list, and run the kit's rendered
 * review and shots on each.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import BetterSqlite3 from 'better-sqlite3';
import { createFirstSuperAdmin, firstRun, settingsRepo } from '@adminium/meta';

import { trustForThisRun } from '../../add-ons/dev-trust.js';
import { hashPassword } from '../../auth/passwords.js';
import { loadCliEnv, openRuntime as defaultOpenRuntime, type CliDeps } from '../../cli/runtime.js';
import { composeServer } from '../../compose.js';
import { wearFolderForThisRun, wearLookForThisRun } from '../../skins/dev-folder.js';
import { forgetSkinVerdicts } from '../../skins/state.js';
import type { ReleasedApp } from './released-app.js';

export interface SkinPreviewOptions {
  app: ReleasedApp;
  /** The skin folder (holding `skin.json`). One of `folder` and `look`. */
  folder?: string;
  /** One of the app's built-in looks (its contract's `looks` id), worn with no skin over it. */
  look?: string;
  /** A folder of add-on packages the app needs (`<key>-<version>.tgz` + `.tgz.integrity`). */
  addOnsDir?: string;
  /** The loopback port; 0 picks a free one. */
  port?: number;
  /** Keep the temp folder when closed. */
  keep?: boolean;
  openRuntime?: CliDeps['openRuntime'];
  onStep?: (text: string) => void;
}

export interface SkinPreview {
  /** `http://127.0.0.1:<port>` */
  origin: string;
  /** The customer side wearing the folder (or the look): `<origin>/apps/<key>/customer/`. */
  customerUrl: string;
  /** The temp folder. */
  dir: string;
  close: () => Promise<void>;
}

const record = (value: unknown): Record<string, unknown> => (value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

function why(reply: { status: number; json: unknown }): string {
  const error = record(record(reply.json)['error']);
  return typeof error['message'] === 'string' ? `${error['message']} (HTTP ${String(reply.status)})` : `HTTP ${String(reply.status)}`;
}

/** Start the preview server. Throws, having cleaned up, when the app can't be installed. */
export async function startSkinPreview(opts: SkinPreviewOptions): Promise<SkinPreview> {
  if ((opts.folder === undefined) === (opts.look === undefined)) throw new Error('A skin preview wears a skin folder or a built-in look: one of them.');
  if (opts.folder !== undefined && !existsSync(join(opts.folder, 'skin.json'))) throw new Error(`${opts.folder} holds no skin.json.`);
  const { key, version } = opts.app;
  const say = opts.onStep ?? (() => undefined);
  const dir = mkdtempSync(join(tmpdir(), `adminium-skin-preview-${key}-`));
  const sourceFile = join(dir, 'app.sqlite');
  new BetterSqlite3(sourceFile).close();
  const tried = opts.addOnsDir !== undefined && existsSync(opts.addOnsDir) ? [...new Set(readdirSync(opts.addOnsDir).flatMap((name) => /^(.+)-\d+\.\d+\.\d+[^/]*\.tgz$/.exec(name)?.slice(1, 2) ?? []))] : [];
  // The released app's own server code runs here as in any shop; add-ons handed over are trusted for this run alone.
  const untrust = trustForThisRun([key, ...tried]);
  const unwear = opts.folder !== undefined ? wearFolderForThisRun(key, opts.folder) : wearLookForThisRun(key, opts.look!);
  const env = loadCliEnv(
    { ADMINIUM_SECRET: randomBytes(32).toString('hex'), ADMINIUM_PUBLIC_API_ORIGINS: 'self', ADMINIUM_LOG_LEVEL: 'fatal' },
    { host: '127.0.0.1', ...(opts.port === undefined || opts.port === 0 ? {} : { port: opts.port }), dataDir: join(dir, 'data') },
  );
  let runtime: Awaited<ReturnType<typeof defaultOpenRuntime>> | null = null;
  let app: Awaited<ReturnType<typeof composeServer>>['app'] | null = null;
  const close = async () => {
    unwear();
    untrust();
    forgetSkinVerdicts();
    if (app !== null) await app.close().catch(() => undefined);
    if (runtime !== null) await runtime.close().catch(() => undefined);
    if (opts.keep !== true) rmSync(dir, { recursive: true, force: true });
  };
  try {
    runtime = await (opts.openRuntime ?? defaultOpenRuntime)(env, { blockLoopback: false });
    const meta = runtime.metaStore.meta;
    await firstRun(meta);
    const password = randomBytes(24).toString('base64url');
    const email = 'owner@preview.adminium.invalid';
    await createFirstSuperAdmin(meta, { email, name: 'Preview', passwordHash: await hashPassword(password) }, undefined, { local: true });
    await settingsRepo(meta).set('publicApi.enabled', true, { updatedBy: null, at: Date.now() });
    const composed = await composeServer({ env, metaStore: runtime.metaStore, manager: runtime.manager, runService: runtime.runService, applyService: runtime.applyService, allowed: runtime.allowed, collectStats: runtime.collectStats, logger: false, telemetry: false });
    app = composed.app;
    await app.ready();
    await composed.packagesSeeded;
    const server = app;
    let cookie: string | null = null;
    const call = async (method: string, url: string, init: { payload?: unknown; body?: Buffer } = {}) => {
      const reply = await server.inject({
        method: method as 'GET',
        url,
        headers: { ...(cookie === null ? {} : { cookie }), ...(init.body === undefined ? {} : { 'content-type': 'application/octet-stream' }) },
        ...(init.body !== undefined ? { payload: init.body } : init.payload === undefined ? {} : { payload: init.payload as object }),
      });
      let json: unknown = null;
      try {
        json = reply.json();
      } catch {
        json = null;
      }
      return { status: reply.statusCode, json, headers: reply.headers as Record<string, unknown> };
    };
    const login = await call('POST', '/api/v1/auth/login', { payload: { email, password } });
    const setCookie = login.headers['set-cookie'];
    cookie = String(Array.isArray(setCookie) ? setCookie[0] : (setCookie ?? '')).split(';')[0] ?? null;
    if (login.status !== 200) throw new Error(`A fresh Adminium would not sign in: ${why(login)}`);
    const created = await call('POST', '/api/v1/connections', { payload: { name: 'Preview', engine: 'sqlite', dsn: `sqlite:${sourceFile}` } });
    const connectionId = record(created.json)['id'];
    if (created.status !== 201 || typeof connectionId !== 'string') throw new Error(`A fresh Adminium would not take its database: ${why(created)}`);
    await call('POST', `/api/v1/connections/${connectionId}/introspect`);

    for (const name of opts.addOnsDir === undefined ? [] : readdirSync(opts.addOnsDir).filter((n) => n.endsWith('.tgz')).sort()) {
      const file = join(opts.addOnsDir!, name);
      const integrity = existsSync(`${file}.integrity`) ? readFileSync(`${file}.integrity`, 'utf8').trim() : '';
      const staged = await call('POST', `/api/v1/add-ons/upload?expectedSha512=${encodeURIComponent(integrity)}`, { body: readFileSync(file) });
      const error = record(record(staged.json)['error']);
      if (staged.status !== 200 && !(error['code'] === 'ADD_ON_UNTRUSTED' && record(error['details'])['stored'] === true)) throw new Error(`The add-on ${name} was refused: ${why(staged)}`);
    }

    const upload = await call('POST', `/api/v1/apps/upload?expectedSha512=${encodeURIComponent(opts.app.integrity)}`, { body: opts.app.tarball });
    if (upload.status !== 200) throw new Error(`${key} ${version} would not upload: ${why(upload)}`);
    const planned = await call('POST', '/api/v1/apps/plan', { payload: { key, version, connectionId } });
    const plan = record(record(planned.json)['plan']);
    if (planned.status !== 200 || plan['installable'] !== true) throw new Error(`${key} ${version} can't be installed here: ${planned.status === 200 ? JSON.stringify(plan['blockers'] ?? plan['problems'] ?? plan).slice(0, 600) : why(planned)}${opts.addOnsDir === undefined ? ' (does it need an add-on? pass --add-ons <folder>)' : ''}`);
    // Every add-on the check ticks and has here is taken, as an owner leaving the ticks would: the app's parts on them then work in the preview.
    const chosen = (Array.isArray(plan['addOns']) ? plan['addOns'] : []).map(record).flatMap((row) =>
      row['checked'] === true && row['action'] === 'install' && row['staged'] === true && typeof row['key'] === 'string' && typeof row['offeredVersion'] === 'string' ? [{ key: row['key'], version: row['offeredVersion'] }] : [],
    );
    const installed = await call('POST', '/api/v1/apps/install', { payload: { key, version, connectionId, publicAccess: true, ...(chosen.length > 0 ? { addOns: chosen } : {}), ...(typeof plan['checksum'] === 'string' ? { planChecksum: plan['checksum'] } : {}) } });
    if (installed.status !== 200) throw new Error(`${key} ${version} would not install: ${why(installed)}`);
    say(`${key} ${version} is installed on a throwaway Adminium`);

    const asked = await call('POST', `/api/v1/apps/${key}/sample-data`);
    if (asked.status === 200) {
      let loaded = false;
      for (let waited = 0; !loaded && waited < 90_000; waited += 250) {
        loaded = record((await call('GET', `/api/v1/apps/${key}/sample-data`)).json)['loaded'] === true;
        if (!loaded) await sleep(250);
      }
      say(loaded ? 'its sample data is loaded' : 'its sample data did not finish loading in 90 seconds: the pages may be empty');
    }

    const address = await server.listen({ host: '127.0.0.1', port: opts.port ?? 0 });
    const origin = address.replace('localhost', '127.0.0.1');
    return { origin, customerUrl: `${origin}/apps/${key}/customer/`, dir, close };
  } catch (error) {
    await close();
    throw error;
  }
}

// SPDX-License-Identifier: MIT
/**
 * AN APP PACKAGE ON A THROWAWAY ADMINIUM, for a look in a browser.
 *
 * A server in a temp folder, listening on the loopback only, with an empty
 * SQLite database: the package is uploaded and installed the way Studio does
 * it (the add-ons handed over first), its sample data loaded, and the server
 * left listening. The owner it signs in as is made here with a random
 * password never shown, and is gone with the folder.
 *
 * `adminium skin preview` shows a released app wearing a skin folder on it;
 * `adminium template preview` shows a template's site on it. What a caller
 * sets for its run alone (a folder worn, add-ons trusted) it undoes in
 * `onClose`, which runs first when the server closes, and when it fails to
 * start.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import BetterSqlite3 from 'better-sqlite3';
import { createFirstSuperAdmin, firstRun, settingsRepo } from '@adminium/meta';

import { hashPassword } from '../auth/passwords.js';
import { loadCliEnv, openRuntime as defaultOpenRuntime, type CliDeps } from '../cli/runtime.js';
import { resolveStaticRoot } from '../cli/static-root.js';
import { composeServer } from '../compose.js';

/** An app package: `<key>-<version>.tgz` and its fingerprint. */
export interface ThrowawayPackage {
  key: string;
  version: string;
  tarball: Uint8Array;
  /** `sha512-<base64>` */
  integrity: string;
}

export interface ThrowawayAppOptions {
  app: ThrowawayPackage;
  /** Names the temp folder: `adminium-<label>-preview-<key>-…`. */
  label: string;
  /** A folder of add-on packages the app needs (`<key>-<version>.tgz` + `.tgz.integrity`). */
  addOnsDir?: string | undefined;
  /** More of the server's environment (a switch the preview needs). */
  env?: Readonly<Record<string, string>>;
  /** The public address it is told it has (`system.publicOrigin`): none when omitted. */
  publicOrigin?: string | undefined;
  /**
   * A stand-in privacy notice (the business's name and the notice's address), so the forms a public page draws are
   * served: a form is refused until one is set. Only a preview's: it is written into this throwaway server's own
   * settings, which go with its folder.
   */
  standInNotice?: { businessName: string; noticeUrl: string } | undefined;
  /** The currency its database sells in (`GBP`): prices are shown without one when omitted, unless the app's sample says its own. */
  currency?: string | undefined;
  /** The loopback port; 0 picks a free one. */
  port?: number | undefined;
  /** Keep the temp folder when closed. */
  keep?: boolean | undefined;
  /** Where the dashboard build is (`ADMINIUM_STATIC_ROOT`); found as `adminium start` finds it when omitted. */
  staticRoot?: string | undefined;
  openRuntime?: CliDeps['openRuntime'] | undefined;
  onStep?: ((text: string) => void) | undefined;
  /** Runs first when it closes, and when it fails to start. */
  onClose?: (() => void) | undefined;
}

export interface ThrowawayApp {
  /** `http://127.0.0.1:<port>` */
  origin: string;
  /** The app's customer side: `<origin>/apps/<key>/customer/`. */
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

/** The add-on keys of a folder of add-on packages, by their file names. */
export function addOnKeysIn(addOnsDir: string | undefined): string[] {
  if (addOnsDir === undefined || !existsSync(addOnsDir)) return [];
  return [...new Set(readdirSync(addOnsDir).flatMap((name) => /^(.+)-\d+\.\d+\.\d+[^/]*\.tgz$/.exec(name)?.slice(1, 2) ?? []))];
}

/** Start the server with the app installed. Throws, having cleaned up, when the app can't be installed. */
export async function startThrowawayApp(opts: ThrowawayAppOptions): Promise<ThrowawayApp> {
  const { key, version } = opts.app;
  const say = opts.onStep ?? (() => undefined);
  let dir: string | null = null;
  let runtime: Awaited<ReturnType<typeof defaultOpenRuntime>> | null = null;
  let app: Awaited<ReturnType<typeof composeServer>>['app'] | null = null;
  const close = async () => {
    opts.onClose?.();
    if (app !== null) await app.close().catch(() => undefined);
    if (runtime !== null) await runtime.close().catch(() => undefined);
    if (opts.keep !== true && dir !== null) rmSync(dir, { recursive: true, force: true });
  };
  try {
    dir = mkdtempSync(join(tmpdir(), `adminium-${opts.label}-preview-${key}-`));
    const sourceFile = join(dir, 'app.sqlite');
    new BetterSqlite3(sourceFile).close();
    const env = loadCliEnv(
      { ADMINIUM_SECRET: randomBytes(32).toString('hex'), ADMINIUM_PUBLIC_API_ORIGINS: 'self', ADMINIUM_LOG_LEVEL: 'fatal', ...opts.env },
      { host: '127.0.0.1', ...(opts.port === undefined || opts.port === 0 ? {} : { port: opts.port }), dataDir: join(dir, 'data') },
    );
    runtime = await (opts.openRuntime ?? defaultOpenRuntime)(env, { blockLoopback: false });
    const meta = runtime.metaStore.meta;
    await firstRun(meta);
    const password = randomBytes(24).toString('base64url');
    const email = 'owner@preview.adminium.invalid';
    await createFirstSuperAdmin(meta, { email, name: 'Preview', passwordHash: await hashPassword(password) }, undefined, { local: true });
    const settings = settingsRepo(meta);
    await settings.set('publicApi.enabled', true, { updatedBy: null, at: Date.now() });
    if (opts.publicOrigin !== undefined) await settings.set('system.publicOrigin', opts.publicOrigin, { updatedBy: null, at: Date.now() });
    if (opts.standInNotice !== undefined) {
      await settings.set('privacy.businessName', opts.standInNotice.businessName, { updatedBy: null, at: Date.now() });
      await settings.set('privacy.noticeUrl', opts.standInNotice.noticeUrl, { updatedBy: null, at: Date.now() });
    }
    // The dashboard build, found as `adminium start` finds it: a site's pages and a skin's shop are drawn by its `x` bundle,
    // and without it every page of a site answers 503.
    const staticRoot = resolveStaticRoot({ override: opts.staticRoot });
    const composed = await composeServer({
      env,
      metaStore: runtime.metaStore,
      manager: runtime.manager,
      runService: runtime.runService,
      applyService: runtime.applyService,
      allowed: runtime.allowed,
      collectStats: runtime.collectStats,
      logger: false,
      telemetry: false,
      ...(staticRoot === undefined ? {} : { staticRoot }),
    });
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
    if (opts.currency !== undefined) {
      const set = await call('PATCH', `/api/v1/connections/${connectionId}`, { payload: { currency: opts.currency } });
      if (set.status !== 200) throw new Error(`The preview would not take the currency ${opts.currency}: ${why(set)}`);
    }
    await call('POST', `/api/v1/connections/${connectionId}/introspect`);

    for (const name of opts.addOnsDir === undefined ? [] : readdirSync(opts.addOnsDir).filter((n) => n.endsWith('.tgz')).sort()) {
      const file = join(opts.addOnsDir!, name);
      const integrity = existsSync(`${file}.integrity`) ? readFileSync(`${file}.integrity`, 'utf8').trim() : '';
      const staged = await call('POST', `/api/v1/add-ons/upload?expectedSha512=${encodeURIComponent(integrity)}`, { body: readFileSync(file) });
      const error = record(record(staged.json)['error']);
      if (staged.status !== 200 && !(error['code'] === 'ADD_ON_UNTRUSTED' && record(error['details'])['stored'] === true)) throw new Error(`The add-on ${name} was refused: ${why(staged)}`);
    }

    const upload = await call('POST', `/api/v1/apps/upload?expectedSha512=${encodeURIComponent(opts.app.integrity)}`, { body: Buffer.from(opts.app.tarball) });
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

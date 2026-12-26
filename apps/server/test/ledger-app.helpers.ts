// SPDX-License-Identifier: MIT
/**
 * An app and the test ledger add-on on one database, behind the whole server:
 * what a test needs when it follows a row from the app into the add-on (or
 * back) by the doors people use. Both are installed through their routes;
 * people sign in and write through the data routes; the test runs the jobs.
 */
import { parseDatabaseModel } from '@adminium/engine';
import { rolesRepo, snapshotsRepo, usersRepo } from '@adminium/meta';
import { sql } from 'kysely';

import type { AdminiumServer } from '../src/app.js';
import { addOnHarness, type Dialect, type Harness } from './app-add-ons.helpers.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { ledgerKitFiles, ledgerKitManifest } from './fixtures/ledger-kit/index.js';
import { servePublic, type Served } from './public-lane.helpers.js';

type Doc = Record<string, unknown>;
export type Reply = Awaited<ReturnType<AdminiumServer['inject']>>;

export interface LedgerApp {
  h: Harness;
  served: Served;
  app: AdminiumServer;
  /** A table by the name the database gives it, as the data routes name it. */
  t: (name: string) => string;
  send: (who: string, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: unknown, headers?: Record<string, string>) => Promise<Reply>;
  make: (who: string, table: string, values: Doc, more?: Doc) => Promise<Reply>;
  change: (who: string, table: string, id: unknown, values: Doc) => Promise<Reply>;
  remove: (who: string, table: string, id: unknown) => Promise<Reply>;
  /** The id of a row just made; throws with the reply when it was refused. */
  made: (reply: Reply | Promise<Reply>) => Promise<number>;
  /** Any statement straight on the database; `{name}` is quoted as it quotes. */
  rows: (statement: string) => Promise<Doc[]>;
  /** Everything Adminium still has to do, waits included. */
  jobs: () => Promise<void>;
  /** The server stopped and started again over the same stores: what was waiting still waits. */
  restart: () => Promise<void>;
  close: () => Promise<void>;
}

const quoted = (dialect: Dialect, name: string) => (dialect === 'mysql' ? `\`${name}\`` : `"${name}"`);

export interface LedgerAppOptions {
  /** The add-on's manifest; the test ledger as it is when absent. */
  kit?: Doc;
  /** Its package's files, when they are not the test ledger's. */
  files?: Record<string, string>;
  /** Which is installed first. The app names the add-on when it comes after it (or brings it). */
  first?: 'app' | 'add-on';
  /** People to make, each with the roles they hold, by the role's slug. */
  people?: Record<string, readonly string[]>;
  install?: Doc;
  /** Connects the add-on to an app that only suggests it. */
  attach?: true;
}

export const addKit = async (h: Harness, kit: Doc = ledgerKitManifest()): Promise<void> => {
  const key = String(kit['key']);
  const res = await h.inject({ method: 'POST', url: '/add-ons', payload: { key, version: kit['version'], attachTo: [] } });
  if (res.statusCode !== 200) throw new Error(`installing ${key} answered ${String(res.statusCode)}: ${res.body.slice(0, 1200)}`);
};

export async function ledgerApp(dialect: Dialect, manifest: Doc, opts: LedgerAppOptions = {}): Promise<LedgerApp> {
  const kit = opts.kit ?? ledgerKitManifest();
  const h = await addOnHarness(dialect, { unbuiltWords: {} });
  await h.stageAddOn(kit, { bundled: true, files: opts.files ?? ledgerKitFiles(kit) });
  await h.stageApp(manifest);
  if (opts.first !== 'app') await addKit(h, kit);
  const res = await h.install(String(manifest['key']), String(manifest['version']), opts.install ?? {});
  if (res.statusCode !== 200) throw new Error(`installing the app answered ${String(res.statusCode)}: ${res.body.slice(0, 2000)}`);
  if (opts.first === 'app') await addKit(h, kit);
  if (opts.attach === true) {
    const attached = await h.inject({ method: 'POST', url: `/add-ons/${String(kit['key'])}/attachments`, payload: { app: manifest['key'] } });
    if (attached.statusCode !== 200) throw new Error(`connecting the add-on answered ${String(attached.statusCode)}: ${attached.body.slice(0, 1200)}`);
  }

  const users = usersRepo(h.meta);
  const roles = rolesRepo(h.meta);
  const passwordHash = await adminPasswordHash();
  const held: Record<string, readonly string[]> = { boss: ['super-admin'], ...opts.people };
  for (const [name, slugs] of Object.entries(held)) {
    const user = await users.create({ email: `${name}@ledger-app.test`, name: `${name[0]!.toUpperCase()}${name.slice(1)}`, passwordHash });
    for (const slug of slugs) {
      const role = await roles.findBySlug(slug);
      if (role === null) throw new Error(`no role ${slug}`);
      await roles.assignToUser(user.id, role.id);
    }
  }

  let served!: Served;
  let turn = 0;
  const cookies: Record<string, string> = {};
  const start = async () => {
    served = await servePublic(h as never, null, { ADMINIUM_DATA_DIR: h.dataDir });
    for (const name of Object.keys(held)) {
      const signedIn = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.14.0.${String((turn += 1))}`, payload: { email: `${name}@ledger-app.test`, password: ADMIN_PASSWORD } });
      if (signedIn.statusCode !== 200) throw new Error(`${name} could not sign in: ${signedIn.body}`);
      cookies[name] = sessionCookie(signedIn.headers['set-cookie']);
    }
  };
  const trusted = process.env['ADMINIUM_ADD_ON_DEV_TRUST'];
  process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = String(kit['key']);
  await start();

  const model = parseDatabaseModel((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema);
  const t = (name: string): string => {
    const found = model.tables.find((table) => table.name === name);
    if (found === undefined) throw new Error(`no table ${name}`);
    return found.id;
  };
  const send: LedgerApp['send'] = (who, method, url, payload, headers = {}) => served.composed.app.inject({ method, url, headers: { cookie: cookies[who]!, ...headers }, ...(payload === undefined ? {} : { payload: payload as never }) });
  const at = (table: string) => `/api/v1/data/${h.connectionId}/${t(table)}`;
  return {
    h,
    get served() {
      return served;
    },
    get app() {
      return served.composed.app;
    },
    t,
    send,
    make: (who, table, values, more = {}) => send(who, 'POST', at(table), { values, ...more }),
    change: (who, table, id, values) => send(who, 'PATCH', `${at(table)}/${String(id)}`, { values }),
    remove: (who, table, id) => send(who, 'DELETE', `${at(table)}/${String(id)}`),
    made: async (reply) => {
      const res = await reply;
      if (res.statusCode !== 201) throw new Error(`${String(res.statusCode)}: ${res.body.slice(0, 800)}`);
      return Number((res.json() as { data: { id: unknown } }).data.id);
    },
    // Through the manager: after a restart the harness's own handle is closed.
    rows: async (statement) => (await sql.raw<Doc>(statement.replace(/\{(\w+)\}/g, (_all, name: string) => quoted(dialect, name))).execute((await h.manager.data(h.connectionId)).db)).rows,
    jobs: async () => {
      for (let round = 0; round < 60; round += 1) {
        await h.meta.db.updateTable('adminium_jobs').set({ runAt: 0 } as never).where('status', '=', 'pending' as never).execute();
        if ((await served.composed.jobs.worker.runOnce()) === 0) return;
      }
      throw new Error('the jobs never ran dry');
    },
    restart: async () => {
      await served.close();
      await start();
    },
    close: async () => {
      await served.close();
      await h.close();
      if (trusted === undefined) delete process.env['ADMINIUM_ADD_ON_DEV_TRUST'];
      else process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = trusted;
    },
  };
}

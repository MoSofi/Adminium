// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The host's own add-ons (`ADMINIUM_OPERATOR_ADD_ONS`, `add-ons/operator.ts`), on a meta store of
 * each engine: seeded from their folder with the operator's trust and installed on the first boot,
 * left alone on the next, updated when a newer tarball appears and never downgraded, a tarball
 * whose `.integrity` does not match refused and logged while the boot goes on, and an admin's
 * uninstall refused while the page can still be switched off. Unset, nothing changes.
 */
import { mkdir, mkdtemp, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { AdapterRegistry, type AdapterProvider } from '@adminium/engine/adapter';
import { gzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { manifestsRepo, rolesRepo, settingsRepo, type MetaDb } from '@adminium/meta';

import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { keepOperatorAddOns, operatorAddOnKeys, operatorAddOnsDir } from '../src/add-ons/operator.js';
import { createAddOnStore, sha512Integrity, type AddOnStore } from '../src/add-ons/store.js';
import type { ComposedServer } from '../src/compose.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { ConnectionManager } from '../src/connections/manager.js';
import { registerAdapters } from '../src/connections/register-adapters.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const BLOCK = 512;
const crypto = addOnCredentialCryptoFromSecret(TEST_SECRET);

function put(b: Uint8Array, at: number, len: number, v: string): void {
  b.set(Buffer.from(v, 'latin1').subarray(0, len), at);
}

/** A real npm-shaped tarball, so the store's own checks run on the seed. */
function packageTarball(files: Record<string, string>): Uint8Array {
  const members: Uint8Array[] = [];
  for (const [path, content] of Object.entries(files)) {
    const body = Buffer.from(content, 'utf8');
    const h = new Uint8Array(BLOCK);
    put(h, 0, 100, `package/${path}`);
    put(h, 100, 8, '0000644\0');
    put(h, 124, 12, `${body.length.toString(8).padStart(11, '0')}\0`);
    put(h, 136, 12, '00000000000\0');
    put(h, 156, 1, '0');
    put(h, 257, 6, 'ustar\0');
    put(h, 263, 2, '00');
    h.set(Buffer.from('        ', 'latin1'), 148);
    let sum = 0;
    for (let i = 0; i < BLOCK; i += 1) sum += h[i] ?? 0;
    put(h, 148, 8, `${sum.toString(8).padStart(6, '0')}\0 `);
    const pad = (BLOCK - (body.length % BLOCK)) % BLOCK;
    const m = new Uint8Array(BLOCK + body.length + pad);
    m.set(h, 0);
    m.set(body, BLOCK);
    members.push(m);
  }
  const out = new Uint8Array(members.reduce((n, m) => n + m.byteLength, 0) + BLOCK * 2);
  let at = 0;
  for (const m of members) {
    out.set(m, at);
    at += m.byteLength;
  }
  return gzipSync(out, { mtime: 0 });
}

/** An add-on with a dashboard page and no tables: what a host's Studio add-on is. */
function pageAddOn(key: string, version: string, requiredSchema?: unknown) {
  return {
    kind: 'add-on',
    manifestVersion: 1,
    key,
    name: `Host ${key}`,
    version,
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'AGPL-3.0-only',
    description: { key: `addon.${key}.line`, fallback: 'The host’s own add-on.' },
    categories: ['data'],
    compatibility: { minAdminiumVersion: '0.2.11' },
    addOn: {
      attaches: [{ app: '*' }],
      connect: { kind: 'none' },
      hostApi: 1,
      pages: [{ ref: key, title: { key: `addon.${key}.nav`, fallback: 'Host page' }, icon: 'sparkles', client: 'dist/page.js', nav: { group: 'library', order: 30 } }],
    },
    ...(requiredSchema === undefined ? {} : { requiredSchema }),
  };
}

/** The same with a role of its own and still no tables, as the Studio add-on is: it installs on a database, as an app does. */
function roleAddOn(key: string, version: string) {
  const base = pageAddOn(key, version);
  return { ...base, compatibility: { minAdminiumVersion: '0.3.18' }, roles: [{ key: 'maker', name: 'Studio maker', permissions: [`page:@${key}:view`] }] };
}

/** Writes `<key>-<version>.tgz` and its `.integrity`, as a host's folder holds them; a wrong sidecar on request. */
async function put_(dir: string, key: string, version: string, opts: { wrongIntegrity?: boolean; requiredSchema?: unknown; role?: boolean } = {}): Promise<void> {
  const manifest = opts.role === true ? roleAddOn(key, version) : pageAddOn(key, version, opts.requiredSchema);
  const tarball = packageTarball({ 'manifest.json': JSON.stringify(manifest), 'dist/page.js': `export const version = '${version}';\n` });
  await writeFile(join(dir, `${key}-${version}.tgz`), tarball);
  await writeFile(join(dir, `${key}-${version}.tgz.integrity`), `${opts.wrongIntegrity === true ? sha512Integrity(new Uint8Array([1, 2, 3])) : sha512Integrity(tarball)}\n`);
}

describe('where the host’s add-ons are', () => {
  it('is nothing when the variable is unset or empty', async () => {
    expect(operatorAddOnsDir(undefined)).toBeNull();
    expect(operatorAddOnsDir('  ')).toBeNull();
    expect(await operatorAddOnKeys(null)).toEqual(new Set());
  });

  it('is the keys of the folder’s tarballs, read each time', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'operator-keys-'));
    try {
      await put_(dir, 'host-studio', '1.0.0');
      await writeFile(join(dir, 'README.txt'), 'not a package');
      expect(await operatorAddOnKeys(dir)).toEqual(new Set(['host-studio']));
      await unlink(join(dir, 'host-studio-1.0.0.tgz'));
      expect(await operatorAddOnKeys(dir)).toEqual(new Set());
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe.each(META_ENGINES)('keeping the host’s add-ons — $name', (engine) => {
  let handle: MetaHandle;
  let root: string;
  let dir: string;
  let store: AddOnStore;
  const logged: { level: string; message: string; data?: Record<string, unknown> }[] = [];
  const keep = () => keepOperatorAddOns({ meta: handle.meta, store, credentialCrypto: crypto, dir, log: (level, message, data) => void logged.push({ level, message, ...(data === undefined ? {} : { data }) }) });
  const rows = async () => (await manifestsRepo(handle.meta, crypto).listByKey('host-studio')).filter((one) => one.row.kind === 'add-on');
  const audits = async (action: string) => handle.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', '=', action).execute();

  beforeAll(async () => {
    if (!engine.available) return;
    handle = await engine.make();
    root = await mkdtemp(join(tmpdir(), 'operator-add-ons-'));
    dir = join(root, 'operator');
    await mkdir(dir);
    store = createAddOnStore({ dataDir: join(root, 'data') });
    await put_(dir, 'host-studio', '1.0.0');
    // A tarball whose sidecar does not match it: refused, said, and the rest go on.
    await put_(dir, 'host-broken', '1.0.0', { wrongIntegrity: true });
  }, 120_000);

  afterAll(async () => {
    if (!engine.available) return;
    await handle.destroy();
    await rm(root, { recursive: true, force: true });
  });

  it.skipIf(!engine.available)('the first boot seeds the folder, vouches for it, and installs each add-on, by nobody', async () => {
    const outcome = await keep();
    expect(outcome.seeded).toEqual(['host-studio@1.0.0']);
    expect(outcome.addOns.find((one) => one.key === 'host-studio')).toEqual({ key: 'host-studio', version: '1.0.0', done: 'installed' });
    const [row] = await rows();
    expect(row!.row.version).toBe('1.0.0');
    expect(row!.row.installedBy).toBeNull();
    expect(row!.attachments.map((one) => one.attachedTo)).toEqual(['dashboard']);
    const installed = await audits('add-on.installed');
    expect(installed).toHaveLength(1);
    expect(installed[0]!.actorKind).toBe('system');
    // Vouched for as the build's own are: its code loads.
    expect(Object.keys(await settingsRepo(handle.meta).get('addOns.deciderTrust'))).toContain('host-studio@1.0.0');
  });

  it.skipIf(!engine.available)('a bad integrity file is refused and logged, never installed, and blocks nothing', async () => {
    expect(await store.versions('host-broken')).toEqual([]);
    expect((await manifestsRepo(handle.meta, crypto).listByKey('host-broken')).length).toBe(0);
    expect(logged.some((one) => one.level === 'error' && one.data?.['name'] === 'host-broken-1.0.0.tgz')).toBe(true);
    expect(logged.some((one) => one.level === 'error' && one.data?.['key'] === 'host-broken')).toBe(true);
  });

  it.skipIf(!engine.available)('the next boot does nothing', async () => {
    const outcome = await keep();
    expect(outcome.seeded).toEqual([]);
    expect(outcome.addOns.find((one) => one.key === 'host-studio')).toEqual({ key: 'host-studio', version: '1.0.0', done: 'kept' });
    expect(await rows()).toHaveLength(1);
    expect(await audits('add-on.installed')).toHaveLength(1);
  });

  it.skipIf(!engine.available)('a newer tarball in the folder updates it in place, its page kept switched off', async () => {
    const [before] = await rows();
    await manifestsRepo(handle.meta, crypto).setAttachmentEnabled(before!.row.id, { key: 'dashboard', hostInstall: before!.attachments[0]!.hostInstall }, false);
    await put_(dir, 'host-studio', '1.1.0');
    const outcome = await keep();
    expect(outcome.addOns.find((one) => one.key === 'host-studio')).toEqual({ key: 'host-studio', version: '1.1.0', done: 'updated', from: '1.0.0' });
    const [after] = await rows();
    expect(after!.row.id).toBe(before!.row.id);
    expect(after!.row.version).toBe('1.1.0');
    expect(after!.attachments[0]!.disabledAt).not.toBeNull();
    expect(await audits('add-on.upgraded')).toHaveLength(1);
  });

  it.skipIf(!engine.available)('never downgrades: a folder left with an older version keeps the newer one installed', async () => {
    await unlink(join(dir, 'host-studio-1.1.0.tgz'));
    await unlink(join(dir, 'host-studio-1.1.0.tgz.integrity'));
    const outcome = await keep();
    expect(outcome.addOns.find((one) => one.key === 'host-studio')).toEqual({ key: 'host-studio', version: '1.0.0', done: 'newer-kept', installed: '1.1.0' });
    expect((await rows())[0]!.row.version).toBe('1.1.0');
  });

  it.skipIf(!engine.available)('an add-on that keeps tables of its own is seeded and not installed', async () => {
    const tables = { tables: [{ ref: 'notes', keyField: 'body', columns: [{ ref: 'id', type: 'id', role: 'pk' }, { ref: 'body', type: 'text' }] }] };
    await put_(dir, 'host-notes', '1.0.0', { requiredSchema: tables });
    const outcome = await keep();
    expect(outcome.addOns.find((one) => one.key === 'host-notes')).toEqual({ key: 'host-notes', version: '1.0.0', done: 'skipped', reason: 'needs-tables' });
    expect(await store.versions('host-notes')).toEqual(['1.0.0']);
    expect((await manifestsRepo(handle.meta, crypto).listByKey('host-notes')).length).toBe(0);
  });
});

/** The database adapters, registered once, as `adminium start` registers them. */
const registry = new AdapterRegistry<AdapterProvider>();
const registered = registerAdapters(registry);

/** The connections of a server on this meta store, as its boot makes them. */
const managerOf = (meta: MetaDb): ConnectionManager => new ConnectionManager({ meta, crypto: dsnCryptoFromSecret(TEST_SECRET), registry, metaDsn: null });

/** A whole server's boot, as `adminium start` makes it, on one meta store. */
async function boot(meta: MetaDb, engine: 'sqlite' | 'postgres' | 'mysql', dataDir: string, operatorDir: string | null): Promise<ComposedServer> {
  const { composeServer } = await import('../src/compose.js');
  await registered;
  const runService = createRunService({ meta });
  const composed = await composeServer({
    env: makeEnv({ ADMINIUM_DATA_DIR: dataDir, HOST: '127.0.0.1', ...(operatorDir === null ? {} : { ADMINIUM_OPERATOR_ADD_ONS: operatorDir }) }),
    metaStore: { meta, url: `${engine}://test`, engine, source: engine === 'sqlite' ? 'embedded' : 'env', close: async () => Promise.resolve() },
    manager: managerOf(meta),
    runService,
    applyService: createApplyService({ meta, runService }),
    allowed: { templates: [], widgets: [], widgetContracts: {} },
    logger: false,
    telemetry: false,
    onMetaRelocated: () => {
      /* never relocates */
    },
  });
  await composed.app.ready();
  await composed.addOnsLoaded;
  return composed;
}

describe.each(META_ENGINES)('a server whose host provides an add-on — $name', (engine) => {
  let handle: MetaHandle;
  let root: string;
  let dir: string;
  let dataDir: string;
  let composed: ComposedServer | null = null;
  let cookie = '';
  const call = (method: 'GET' | 'DELETE' | 'PATCH', url: string, payload?: unknown) =>
    composed!.app.inject({ method, url: `/api/v1/${url}`, headers: { cookie }, ...(payload === undefined ? {} : { payload: payload as never }) });
  const listed = async () => (JSON.parse((await call('GET', 'add-ons')).body) as { addOns: { key: string; version: string; providedByHost?: true }[] }).addOns.filter((one) => one.key === 'host-studio');
  const signIn = async (): Promise<void> => {
    const created = await composed!.app.inject({ method: 'POST', url: '/api/v1/setup/super-admin', payload: { name: 'Owner', email: 'owner@host.test', password: 'operator-add-ons-1' } });
    if (created.statusCode === 201) {
      cookie = String([created.headers['set-cookie']].flat()[0]).split(';')[0] ?? '';
      return;
    }
    const login = await composed!.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'owner@host.test', password: 'operator-add-ons-1' } });
    expect(login.statusCode, login.body).toBe(200);
    cookie = String([login.headers['set-cookie']].flat()[0]).split(';')[0] ?? '';
  };
  const restart = async (operatorDir: string | null): Promise<void> => {
    await composed?.app.close();
    composed = await boot(handle.meta, engine.name, dataDir, operatorDir);
    await signIn();
  };

  beforeAll(async () => {
    if (!engine.available) return;
    handle = await engine.make();
    root = await mkdtemp(join(tmpdir(), 'operator-boot-'));
    dir = join(root, 'operator');
    dataDir = join(root, 'data');
    await Promise.all([mkdir(dir), mkdir(dataDir)]);
    await put_(dir, 'host-studio', '1.0.0');
    await restart(dir);
  }, 180_000);

  afterAll(async () => {
    if (!engine.available) return;
    await composed?.app.close();
    await handle.destroy();
    await rm(root, { recursive: true, force: true });
  });

  it.skipIf(!engine.available)('is installed at boot, and listed as the host’s', async () => {
    expect(await listed()).toEqual([expect.objectContaining({ key: 'host-studio', version: '1.0.0', providedByHost: true })]);
  });

  it.skipIf(!engine.available)('can’t be uninstalled by an admin; its page can be switched off', async () => {
    const res = await call('DELETE', 'add-ons/host-studio', {});
    expect(res.statusCode, res.body).toBe(409);
    expect((JSON.parse(res.body) as { error: { code: string } }).error.code).toBe('ADD_ON_FROM_HOST');
    expect(await listed()).toHaveLength(1);
    const off = await call('PATCH', 'add-ons/host-studio', { attachedTo: 'dashboard', enabled: false });
    expect(off.statusCode, off.body).toBe(200);
  });

  it.skipIf(!engine.available)('a second boot adds nothing; a newer tarball is installed at the next', async () => {
    await restart(dir);
    const rows = await manifestsRepo(handle.meta, crypto).listByKey('host-studio');
    expect(rows).toHaveLength(1);
    await put_(dir, 'host-studio', '1.2.0');
    await restart(dir);
    expect(await listed()).toEqual([expect.objectContaining({ version: '1.2.0', providedByHost: true })]);
    expect((await manifestsRepo(handle.meta, crypto).listByKey('host-studio'))[0]!.row.id).toBe(rows[0]!.row.id);
  });

  it.skipIf(!engine.available)('unset, nothing is the host’s: the add-on stays, and is the admins’ to remove', async () => {
    await restart(null);
    const [row] = await listed();
    expect(row).toBeDefined();
    expect(row).not.toHaveProperty('providedByHost');
    const res = await call('DELETE', 'add-ons/host-studio', {});
    expect(res.statusCode, res.body).toBe(200);
  });
});

describe.each(META_ENGINES)('a host’s add-on with a role and no tables — $name', (engine) => {
  let handle: MetaHandle;
  let root: string;
  let dir: string;
  let dataDir: string;
  let composed: ComposedServer | null = null;
  const copies = async (key: string) => (await manifestsRepo(handle.meta, crypto).listByKey(key)).filter((one) => one.row.kind === 'add-on');
  const restart = async (): Promise<void> => {
    await composed?.app.close();
    composed = await boot(handle.meta, engine.name, dataDir, dir);
  };
  const connect = async (name: string): Promise<string> => {
    const dsn = `sqlite:${join(root, `${name}.db`)}`;
    return (await managerOf(handle.meta).connections.create({ name, engine: 'sqlite', introspectDsn: dsn, dataDsn: dsn })).id;
  };

  beforeAll(async () => {
    if (!engine.available) return;
    handle = await engine.make();
    root = await mkdtemp(join(tmpdir(), 'operator-roles-'));
    dir = join(root, 'operator');
    dataDir = join(root, 'data');
    await Promise.all([mkdir(dir), mkdir(dataDir)]);
    await put_(dir, 'host-maker', '1.0.0', { role: true });
  }, 180_000);

  afterAll(async () => {
    if (!engine.available) return;
    await composed?.app.close();
    await handle.destroy();
    await rm(root, { recursive: true, force: true });
  });

  it.skipIf(!engine.available)('with no database yet it is seeded, not installed; the boot after one is connected installs it there, with its role', async () => {
    await restart();
    expect(await copies('host-maker')).toHaveLength(0);
    const connectionId = await connect('shop');
    await restart();
    const [row] = await copies('host-maker');
    expect(row?.row.status).toBe('installed');
    expect(row?.row.connectionId).toBe(connectionId);
    expect(row?.row.installedBy).toBeNull();
    expect((await rolesRepo(handle.meta).list()).filter((role) => role.appKey === 'host-maker').map((role) => role.name)).toEqual(['Studio maker']);
    // The next boot keeps it as it is.
    await restart();
    expect(await copies('host-maker')).toHaveLength(1);
  });

  it.skipIf(!engine.available)('with more than one database to choose from it is seeded, not installed: an admin picks', async () => {
    await connect('second');
    await put_(dir, 'host-maker-two', '1.0.0', { role: true });
    await restart();
    expect(await copies('host-maker-two')).toHaveLength(0);
    // Seeded all the same, for an admin to install on the database they pick.
    expect(await createAddOnStore({ dataDir }).versions('host-maker-two')).toEqual(['1.0.0']);
    // The one already installed is kept.
    expect(await copies('host-maker')).toHaveLength(1);
  });
});

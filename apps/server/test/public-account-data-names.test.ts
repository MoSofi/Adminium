// SPDX-License-Identifier: MIT
/**
 * "Download my data" at an address two people use: what says another name is
 * left out, what says none is in the file and named as found by the address
 * alone, and the file says that the business can be asked about the rest.
 */
import { rolesRepo, usersRepo } from '@adminium/meta';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { addOnHarness, addOnManifest, type Harness } from './app-add-ons.helpers.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

type Doc = Record<string, unknown>;
const pk = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength: number, more: Doc = {}) => ({ ref, type: 'text', maxLength, nullable: true, ...more });
const email = (ref: string, more: Doc = {}) => text(ref, 254, { rules: { normalize: 'email' }, ...more });

const app = (key: string, table: string, more: Doc): Doc => ({
  kind: 'app', manifestVersion: 1, key, name: key, version: '1.0.0', publisher: { id: 'adminium', name: 'Adminium' }, license: 'MIT',
  description: { key: 'd', fallback: 'An app.' }, categories: ['commerce'], compatibility: { minAdminiumVersion: '0.4.17' },
  pages: [{ ref: `${key}-people`, template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: table } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }], ...more,
});
const club = (): Doc =>
  app('club', 'people', {
    requiredSchema: { prefixed: true, tables: [
      { ref: 'people', keyField: 'name', columns: [pk, text('name', 80), email('email'), email('sign_in_email', { unique: true })] },
      { ref: 'bills', columns: [pk, { ref: 'payer_id', type: 'fk', references: 'people', nullable: true }, email('payer_email'), text('about', 80)] },
    ] },
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }, { side: 'customer', kind: 'spa', entry: 'index.html' }],
    people: [{ table: 'people', kind: 'people', name: 'name', email: 'email', signIn: 'sign_in_email', copies: [{ table: 'bills', column: 'payer_email', holds: 'email', via: 'payer_id' }, { table: 'bills', column: 'about', holds: 'details', via: 'payer_id' }] }],
    // A member keeps their own letters address up to date, as in any "my details" page.
    publicAccess: [{ table: 'people', methods: ['GET', 'PATCH'], select: ['name', 'email', 'sign_in_email'], writable: ['email'], claim: { verify: 'email-link', email: 'sign_in_email' }, humanCheck: true, download: true }],
  });
const shop = (): Doc => app('shop', 'customers', { requiredSchema: { prefixed: true, tables: [{ ref: 'customers', keyField: 'name', columns: [pk, text('name', 80), email('email')] }] }, people: [{ table: 'customers', kind: 'people', email: 'email', name: 'name' }] });

const mark = (ref: string) => ({ ref, type: 'bool', default: false });
const status = { ref: 'status', type: 'enum', enum: ['issued', 'used'], default: 'issued' };
const left = { ref: 'uses_left', type: 'int', nullable: true };
const wallet = (): Doc =>
  addOnManifest('wallet', {
    compatibility: { minAdminiumVersion: '0.4.17', requires: [] },
    requiredSchema: { prefixed: true, tables: [
      { ref: 'passes', holders: { live: { status: 'status', open: ['issued'], left: 'uses_left' }, people: [{ email: 'holder_email', name: 'holder_name', key: 'holder_key', forgotten: 'holder_forgotten' }] },
        columns: [pk, status, left, email('holder_email'), text('holder_key', 64, { rules: { customerKey: { of: 'holder_email' } } }), text('holder_name', 80), mark('holder_forgotten'), text('note', 200)] },
    ] },
  });

describe.each(LEGS)('my data at an address of two — %s', (dialect, available) => {
  let h: Harness;
  let served: Served;
  let g: ReturnType<typeof guest>;
  let cookie = '';
  let ip = 0;
  const post = async (url: string, payload: Doc) => {
    ip += 1;
    const res = await served.composed.app.inject({ method: 'POST', url: `/api/v1/privacy/${url}`, remoteAddress: `10.71.${String(Math.floor(ip / 200))}.${String((ip % 200) + 1)}`, headers: { cookie }, payload });
    const body = res.json() as { data?: Doc; error?: { details?: { reason?: string } } };
    return { status: res.statusCode, raw: res.body, data: body.data ?? {}, why: body.error?.details?.reason ?? null };
  };
  /** Their own download, file by file. */
  const mine = async (address: string, headers: Record<string, string> = {}) => {
    const res = await served.composed.app.inject({ method: 'GET', url: '/api/v1/public/account/data', remoteAddress: '10.73.0.1', headers: { ...served.headers(await g.signIn(address)), ...headers } });
    expect(res.statusCode, res.body.slice(0, 300)).toBe(200);
    const files = Object.fromEntries(Object.entries(unzipSync(new Uint8Array(res.rawPayload))).map(([name, bytes]) => [name, strFromU8(bytes)]));
    return { files, all: Object.values(files).join('\n') };
  };

  beforeAll(async () => {
    if (!available) return;
    process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = 'wallet';
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    let keyId: string | null = null;
    for (const one of [club(), shop()]) {
      await h.stageApp(one);
      const installed = await h.install(String(one['key']), '1.0.0');
      expect(installed.statusCode, installed.body).toBe(200);
      keyId ??= (installed.json() as { publicAccess?: { keyId?: string } }).publicAccess?.keyId ?? null;
    }
    await h.stageAddOn(wallet());
    const added = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'wallet', version: '1.0.0', attachTo: ['club'] } });
    expect(added.statusCode, added.body).toBe(200);
    await mailReady(h.meta);
    served = await servePublic(h as never, keyId, { ADMINIUM_DATA_DIR: h.dataDir });
    g = guest(served, h as never);
    const owner = await usersRepo(h.meta).create({ email: 'pia@club.dev', name: 'Pia', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(owner.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: '10.70.0.1', payload: { email: 'pia@club.dev', password: ADMIN_PASSWORD } });
    cookie = sessionCookie(login.headers['set-cookie']);
  }, 300_000);
  afterAll(async () => {
    if (!available) return;
    delete process.env['ADMINIUM_ADD_ON_DEV_TRUST'];
    await served?.close();
    await h?.close();
  });

  it.skipIf(!available)('hands Anna what is hers and what has no name, not what has Jens’s name on it', async () => {
    const at = 'falk@home.example';
    await h.rows(`insert into club_people (id, name, email, sign_in_email) values (90, 'Anna Falk', '${at}', '${at}')`);
    await h.rows(`insert into club_bills (id, payer_id, payer_email, about) values (90, 90, '${at}', 'Rowing for Anna'), (91, null, '${at}', 'A guest at the door')`);
    await h.rows(`insert into wallet_passes (id, status, uses_left, holder_email, holder_name, note) values (90, 'used', 0, '${at}', 'Jens Falk', 'Jens has a bad knee'), (91, 'used', 0, '${at}', null, 'Nobody wrote a name')`);
    const listed = await post('find', { address: at });
    expect((listed.data['people'] as { name: string | null }[]).map((entry) => entry.name)).toEqual(['Anna Falk', 'Jens Falk', null]);
    const { files, all } = await mine(at);
    expect(all).toContain('Rowing for Anna');
    expect(all).not.toMatch(/Jens Falk|bad knee/);
    // What has no name is in it, and said to be found by the address alone; hers is not.
    expect(all).toContain('A guest at the door');
    expect(all).toContain('Nobody wrote a name');
    const said = files['read-me.txt']!;
    expect(said).toMatch(/found by the address alone/);
    expect(said).toMatch(/bills: 1 entry \(91\)/);
    expect(said).toMatch(/passes: 1 entry\n/);
    expect(said).not.toMatch(/- people-|\(90\)|Jens|Falk/);
    expect(said).toMatch(/another person’s name on them are not included\..* ask the business\./);
  });

  it.skipIf(!available)('hands somebody whose own row says no name none of the named rows', async () => {
    const at = 'gus@home.example';
    await h.rows(`insert into club_people (id, name, email, sign_in_email) values (93, null, '${at}', '${at}')`);
    await h.rows(`insert into club_bills (id, payer_id, payer_email, about) values (93, 93, '${at}', 'Judo, July')`);
    await h.rows(`insert into wallet_passes (id, status, uses_left, holder_email, holder_name, note) values (93, 'used', 0, '${at}', 'Lea Berg', 'Lea is allergic to nuts')`);
    const { files, all } = await mine(at, { 'accept-language': 'de-DE' });
    expect(all).toContain('Judo, July');
    expect(all).not.toMatch(/Lea/);
    expect(files['read-me.txt']).toMatch(/^Dieser Download enthält[^]*beim Unternehmen\.\n$/);
  });
});

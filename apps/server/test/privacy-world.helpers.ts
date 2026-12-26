// SPDX-License-Identifier: MIT
/**
 * One business for the privacy tests: a club whose members get letters at one
 * address and sign in with another, a shop on the same database, and an
 * add-on where people hold passes and a programme's members are known by a
 * mobile alone, with the parts of what they hold; with the privacy routes of the real server, asked by a Super
 * Admin.
 */
import { rolesRepo, usersRepo } from '@adminium/meta';
import { strFromU8, unzipSync } from 'fflate';
import { expect } from 'vitest';

import { createConsentService, type ConsentService } from '../src/consent/index.js';
import type { EraseDeps } from '../src/privacy/erase.js';
import { addOnHarness, addOnManifest, type Harness } from './app-add-ons.helpers.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { TEST_SECRET } from './helpers.js';
import { createTestFileStore } from './helpers/file-store.js';
import { mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

export type Doc = Record<string, unknown>;
const pk = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength: number, more: Doc = {}) => ({ ref, type: 'text', maxLength, nullable: true, ...more });
const email = (ref: string, more: Doc = {}) => text(ref, 254, { rules: { normalize: 'email' }, ...more });

const app = (key: string, table: string, more: Doc): Doc => ({
  kind: 'app',
  manifestVersion: 1,
  key,
  name: key,
  version: '1.0.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'd', fallback: 'An app.' },
  categories: ['commerce'],
  compatibility: { minAdminiumVersion: '0.4.17' },
  pages: [{ ref: `${key}-people`, template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: table } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  ...more,
});

const club = (): Doc =>
  app('club', 'people', {
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'people', keyField: 'name', columns: [pk, text('name', 80), email('email'), email('sign_in_email', { unique: true }), text('phone', 24, { rules: { personal: true } })] },
        { ref: 'bills', columns: [pk, { ref: 'payer_id', type: 'fk', references: 'people', nullable: true }, email('payer_email'), text('about', 80)] },
      ],
    },
    people: [{ table: 'people', kind: 'people', name: 'name', email: 'email', signIn: 'sign_in_email', copies: [{ table: 'bills', column: 'payer_email', holds: 'email', via: 'payer_id' }, { table: 'bills', column: 'about', holds: 'details', via: 'payer_id' }] }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }, { side: 'customer', kind: 'spa', entry: 'index.html' }],
    publicAccess: [{ table: 'people', methods: ['GET'], select: ['name', 'sign_in_email'], claim: { verify: 'email-link', email: 'sign_in_email' }, humanCheck: true, download: true }],
  });
const shop = (): Doc => app('shop', 'customers', { requiredSchema: { prefixed: true, tables: [{ ref: 'customers', keyField: 'name', columns: [pk, text('name', 80), email('email'), text('reach_at', 24, { rules: { personal: true } })] }] }, people: [{ table: 'customers', kind: 'people', email: 'email', name: 'name', phone: 'reach_at' }] });

const mark = (ref: string) => ({ ref, type: 'bool', default: false });
const status = { ref: 'status', type: 'enum', enum: ['issued', 'used'], default: 'issued' };
const left = { ref: 'uses_left', type: 'int', nullable: true };
const wallet = (): Doc =>
  addOnManifest('wallet', {
    compatibility: { minAdminiumVersion: '0.4.17', requires: [] },
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'passes',
          holders: { live: { status: 'status', open: ['issued'], left: 'uses_left' }, people: [{ email: 'holder_email', name: 'holder_name', key: 'holder_key', forgotten: 'holder_forgotten' }] },
          columns: [pk, status, left, text('code', 32, { unique: true, rules: { normalize: 'code' } }), email('holder_email'), text('holder_key', 64, { rules: { customerKey: { of: 'holder_email' } } }), text('holder_name', 80), mark('holder_forgotten'), text('note', 200)],
        },
        // What happened to a pass: when, where, what for.
        { ref: 'moves', columns: [pk, { ref: 'pass_id', type: 'fk', references: 'passes' }, { ref: 'to_pass_id', type: 'fk', references: 'passes', nullable: true }, { ref: 'found_id', type: 'fk', references: 'passes', nullable: true, rules: { lookup: { from: 'typed_code', table: 'passes', column: 'code' } } }, text('what_for', 80), text('typed_code', 32, { rules: { normalize: 'code' } }), text('served_by', 80), { ref: 'raw', type: 'json', nullable: true }] },
        { ref: 'move_notes', columns: [pk, { ref: 'move_id', type: 'fk', references: 'moves' }, text('words', 80)] },
        // A programme's members: joined at the till with a mobile, or with an address.
        {
          ref: 'members',
          holders: { live: { status: 'status', open: ['issued'], left: 'uses_left' }, people: [{ email: 'email', name: 'name', phone: 'mobile', key: 'member_key', forgotten: 'forgotten' }] },
          columns: [pk, status, left, email('email'), text('member_key', 64, { rules: { customerKey: { of: 'email' } } }), text('name', 80, { rules: { personal: true } }), text('mobile', 24, { rules: { personal: true } }), mark('forgotten'), { ref: 'brought_by', type: 'fk', references: 'members', nullable: true }],
        },
        // The parts of what a member holds, each on a row of its own with no name: straight off the member, or off a purchase of theirs.
        { ref: 'buys', columns: [pk, { ref: 'member_id', type: 'fk', references: 'members' }, text('till', 80)] },
        {
          ref: 'lots',
          holders: { live: { status: 'status', open: ['issued'], left: 'uses_left' }, people: [{ email: 'email', key: 'lot_key', forgotten: 'forgotten' }] },
          columns: [pk, status, left, { ref: 'member_id', type: 'fk', references: 'members', nullable: true }, { ref: 'buy_id', type: 'fk', references: 'buys', nullable: true }, { ref: 'to_member_id', type: 'fk', references: 'members', nullable: true }, email('email'), text('lot_key', 64, { rules: { customerKey: { of: 'email' } } }), mark('forgotten')],
        },
        // …and what was given for a part: a link to a link.
        {
          ref: 'vouchers',
          holders: { live: { status: 'status', open: ['issued'], left: 'uses_left' }, people: [{ email: 'holder_email', name: 'holder_name', key: 'holder_key', forgotten: 'forgotten' }] },
          columns: [pk, status, left, { ref: 'lot_id', type: 'fk', references: 'lots' }, email('holder_email'), text('holder_key', 64, { rules: { customerKey: { of: 'holder_email' } } }), text('holder_name', 80), mark('forgotten')],
        },
        { ref: 'points', columns: [pk, { ref: 'member_id', type: 'fk', references: 'members' }, { ref: 'points', type: 'int' }, text('earned_on', 80)] },
      ],
    },
  });

export interface World {
  h: Harness;
  served: Served;
  consent: ConsentService;
  /** What an erasure asked for without the routes runs with. */
  deps: EraseDeps;
  cookie: string;
  post(url: string, payload: Doc): Promise<{ status: number; raw: string; data: Doc; why: string | null }>;
  /** Every file of the download asked for, as one text. */
  download(url: string, body: Doc): Promise<string>;
  /** The same, file by file. */
  files(url: string, body: Doc): Promise<Record<string, string>>;
  close(): Promise<void>;
}

export async function privacyWorld(dialect: Parameters<typeof addOnHarness>[0]): Promise<World> {
  process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = 'wallet';
  const h = await addOnHarness(dialect, { unbuiltWords: {} });
  for (const one of [club(), shop()]) {
    await h.stageApp(one);
    const installed = await h.install(String(one['key']), '1.0.0');
    expect(installed.statusCode, installed.body).toBe(200);
  }
  await h.stageAddOn(wallet());
  const added = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'wallet', version: '1.0.0', attachTo: ['club'] } });
  expect(added.statusCode, added.body).toBe(200);
  await mailReady(h.meta);
  const served = await servePublic(h as never, null, { ADMINIUM_DATA_DIR: h.dataDir });
  const consent = createConsentService({ meta: h.meta, secret: TEST_SECRET });
  const owner = await usersRepo(h.meta).create({ email: 'pia@club.dev', name: 'Pia', passwordHash: await adminPasswordHash() });
  await rolesRepo(h.meta).assignToUser(owner.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
  const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: '10.70.0.1', payload: { email: 'pia@club.dev', password: ADMIN_PASSWORD } });
  const cookie = sessionCookie(login.headers['set-cookie']);
  let ip = 0;
  const post: World['post'] = async (url, payload) => {
    ip += 1;
    const res = await served.composed.app.inject({ method: 'POST', url: `/api/v1/privacy/${url}`, remoteAddress: `10.71.${String(Math.floor(ip / 200))}.${String((ip % 200) + 1)}`, headers: { cookie }, payload });
    const body = res.json() as { data?: Doc; error?: { details?: { reason?: string } } };
    return { status: res.statusCode, raw: res.body, data: body.data ?? {}, why: body.error?.details?.reason ?? null };
  };
  const files: World['files'] = async (url, body) => {
    const asked = await post(url, body);
    expect(asked.status, asked.raw).toBe(202);
    while ((await served.composed.jobs.worker.runOnce()) > 0);
    const file = await served.composed.app.inject({ method: 'GET', url: `/api/v1/privacy/exports/${String(asked.data['id'])}/download`, headers: { cookie } });
    expect(file.statusCode, file.body.slice(0, 300)).toBe(200);
    return Object.fromEntries(Object.entries(unzipSync(new Uint8Array(file.rawPayload))).map(([name, bytes]) => [name, strFromU8(bytes)]));
  };
  return {
    h,
    served,
    consent,
    deps: { meta: h.meta, manager: h.manager, consent, storage: createTestFileStore({ dataDir: h.dataDir, meta: h.meta }), secret: TEST_SECRET },
    cookie,
    post,
    files,
    download: async (url, body) => Object.values(await files(url, body)).join('\n'),
    async close() {
      delete process.env['ADMINIUM_ADD_ON_DEV_TRUST'];
      await served.close();
      await h.close();
    },
  };
}

// SPDX-License-Identifier: MIT
/**
 * A PERSON WITH TWO ADDRESSES (`people.signIn`, `privacy/whose.ts`), through
 * the whole server on SQLite, Postgres and MySQL.
 *
 * A club writes to a family at one address; the grown-ups sign in with their
 * own. A shop on the same database keeps one address for a customer.
 *
 *  - a person is found by either address while it is theirs alone, with what
 *    is kept under both;
 *  - an address several people have finds nobody by itself: they are named,
 *    each is downloaded and erased by themself, and what is kept under that
 *    address alone is in nobody's copy;
 *  - what a signed-in person downloads is theirs, never the family's;
 *  - someone who objects through a mail's link to a shared address takes
 *    nobody else with them;
 *  - an app that says no second address is read as it always was.
 */
import { manifestsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { createConsentService, type ConsentService } from '../src/consent/index.js';
import { erasePerson, type EraseDeps } from '../src/privacy/erase.js';
import { addressesOfRow, whoseAddress } from '../src/privacy/whose.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { TEST_SECRET } from './helpers.js';
import { createTestFileStore } from './helpers/file-store.js';
import { LEGS } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

type Doc = Record<string, unknown>;
const FAMILY = 'berg@family.example';
const GUS = 'gus@work.example';
const MIA = 'mia@work.example';
const SAM = 'sam@home.example';
const SAM_IN = 'sam@work.example';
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
        { ref: 'people', keyField: 'name', columns: [pk, text('name', 80), email('email'), email('sign_in_email', { unique: true })] },
        { ref: 'bills', columns: [pk, { ref: 'payer_id', type: 'fk', references: 'people' }, email('payer_email'), text('about', 80)] },
      ],
    },
    frontends: [
      { side: 'staff', kind: 'spa', entry: 'index.html' },
      { side: 'customer', kind: 'spa', entry: 'index.html' },
    ],
    people: [{ table: 'people', kind: 'people', name: 'name', email: 'email', signIn: 'sign_in_email', copies: [{ table: 'bills', column: 'payer_email', holds: 'email', via: 'payer_id' }, { table: 'bills', column: 'about', holds: 'details', via: 'payer_id' }] }],
    publicAccess: [{ table: 'people', methods: ['GET'], select: ['name', 'sign_in_email'], claim: { verify: 'email-link', email: 'sign_in_email' }, humanCheck: true, download: true }],
  });
const shop = (): Doc => app('shop', 'customers', { requiredSchema: { prefixed: true, tables: [{ ref: 'customers', keyField: 'name', columns: [pk, text('name', 80), email('email')] }] }, people: [{ table: 'customers', kind: 'people', email: 'email', name: 'name' }] });

type Person = { connectionId: string; table: string; key: string; app: string; name: string | null };
type Found = { address: string; found: boolean; person: { name: string | null } | null; sources: { id: string; kind: string; app: string | null; count: number; keys: string[] }[]; sharing: Person[]; children: Person[] };

describe.each(LEGS)('two addresses for a person — %s', (dialect, available) => {
  let h: Harness;
  let served: Served;
  let g: ReturnType<typeof guest>;
  let consent: ConsentService;
  let cookie = '';
  let ip = 0;

  const post = async (url: string, payload: Doc) => {
    ip += 1;
    const res = await served.composed.app.inject({ method: 'POST', url: `/api/v1/privacy/${url}`, remoteAddress: `10.71.${String(Math.floor(ip / 200))}.${String((ip % 200) + 1)}`, headers: { cookie }, payload });
    const body = res.json() as { data?: Doc; error?: { details?: { reason?: string } } };
    return { status: res.statusCode, raw: res.body, data: body.data ?? {}, why: body.error?.details?.reason ?? null };
  };
  const find = async (address: string) => {
    const res = await post('find', { address });
    expect(res.status, res.raw).toBe(200);
    return res.data as unknown as Found;
  };
  const keysOf = (found: Found) => Object.fromEntries(found.sources.filter((one) => one.kind === 'people' || one.kind === 'copy').map((one) => [`${String(one.app)}-${one.kind}`, one.keys.map(Number).sort()]));
  const countOf = (found: Found, kind: string) => found.sources.filter((one) => one.kind === kind).reduce((sum, one) => sum + one.count, 0);
  const refOf = ({ connectionId, table, key }: Person) => ({ connectionId, table, key });
  const textOf = (bytes: Uint8Array) => Object.values(unzipSync(new Uint8Array(bytes))).map((one) => strFromU8(one)).join('\n');
  const download = async (url: string, body: Doc) => {
    const asked = await post(url, body);
    expect(asked.status, asked.raw).toBe(202);
    while ((await served.composed.jobs.worker.runOnce()) > 0);
    const file = await served.composed.app.inject({ method: 'GET', url: `/api/v1/privacy/exports/${String(asked.data['id'])}/download`, headers: { cookie } });
    expect(file.statusCode, file.body.slice(0, 300)).toBe(200);
    return textOf(file.rawPayload);
  };
  const people = async () => (await h.rows('select id, name, email, sign_in_email from club_people order by id')).map((row) => [Number(row['id']), row['name'], row['email'], row['sign_in_email']]);
  const said = async (address: string) => (await consent.history({ address }, { limit: 10 })).length;

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    let keyId: string | null = null;
    for (const one of [club(), shop()]) {
      await h.stageApp(one);
      const installed = await h.install(String(one['key']), '1.0.0');
      expect(installed.statusCode, installed.body).toBe(200);
      keyId ??= (installed.json() as { publicAccess?: { keyId?: string } }).publicAccess?.keyId ?? null;
    }
    await mailReady(h.meta);
    await h.rows(
      `insert into club_people (id, name, email, sign_in_email) values (1, 'Gus Berg', '${FAMILY}', '${GUS}'), (2, 'Mia Berg', '${FAMILY}', '${MIA}'), (3, 'Lea Berg', '${FAMILY}', null), (4, 'Sam Holt', '${SAM}', '${SAM_IN}'), (5, 'Kai Lund', 'kai@home.example', null)`,
    );
    await h.rows(
      `insert into club_bills (id, payer_id, payer_email, about) values (1, 1, '${FAMILY}', 'Fee for rowing'), (2, 2, '${FAMILY}', 'Fee for judo'), (3, 4, '${SAM}', 'Fee for chess')`,
    );
    await h.rows(`insert into shop_customers (id, name, email) values (1, 'The Bergs', '${FAMILY}'), (2, 'Sam H.', '${SAM_IN}'), (3, 'Kai L.', 'kai@home.example')`);
    served = await servePublic(h as never, keyId, { ADMINIUM_DATA_DIR: h.dataDir });
    g = guest(served, h as never);
    consent = createConsentService({ meta: h.meta, secret: TEST_SECRET });
    for (const [address, detail] of [[FAMILY, 'Family form'], [GUS, 'Gus form'], [SAM, 'Sam form'], [SAM_IN, 'Sam work form']] as const) await consent.record({ address, purpose: 'newsletter', state: 'yes', source: 'form', detail });
    const owner = await usersRepo(h.meta).create({ email: 'pia@club.dev', name: 'Pia', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(owner.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: '10.70.0.1', payload: { email: 'pia@club.dev', password: ADMIN_PASSWORD } });
    cookie = sessionCookie(login.headers['set-cookie']);
  }, 300_000);
  afterAll(async () => {
    if (!available) return;
    await served?.close();
    await h?.close();
  });

  it.skipIf(!available)('finds a person by either address, with what is kept under both', async () => {
    const letters = await find(SAM);
    const signIn = await find(` ${SAM_IN.toUpperCase()} `);
    for (const found of [letters, signIn]) {
      expect(keysOf(found)).toEqual({ 'club-people': [4], 'club-copy': [3], 'shop-people': [2] });
      expect(countOf(found, 'consent')).toBe(2);
      expect(found.sharing).toEqual([]);
    }
    expect([letters.address, signIn.address]).toEqual([SAM, SAM_IN]);
    for (const address of [SAM, SAM_IN]) {
      const file = await download('exports', { address });
      for (const word of ['Sam Holt', 'Sam H.', 'Fee for chess', SAM, SAM_IN]) expect(file, `${address} ${word}`).toContain(word);
      expect(file).not.toMatch(/Berg|rowing|judo/);
    }
  });

  it.skipIf(!available)('finds somebody who signs in with their own address by it, without the family', async () => {
    const found = await find(GUS);
    expect(keysOf(found)).toEqual({ 'club-people': [1], 'club-copy': [1] });
    expect(countOf(found, 'consent')).toBe(1);
    const file = await download('exports', { address: GUS });
    expect(file).toContain('Fee for rowing');
    // The letters address is on their own row; nothing kept under it alone, and nobody else who has it.
    expect(file).not.toMatch(/Mia|Lea|judo|The Bergs|Family form/);
  });

  it.skipIf(!available)('asks whom an address means when several have it, and finds nothing by it alone', async () => {
    const found = await find(FAMILY);
    expect(found).toMatchObject({ address: FAMILY, found: false, person: null, sources: [] });
    expect(found.sharing.map((one) => [one.app, one.name, one.key])).toEqual([['club', 'Gus Berg', '1'], ['club', 'Lea Berg', '3'], ['club', 'Mia Berg', '2'], ['shop', 'The Bergs', '1']]);
    for (const [url, body] of [['exports', {}], ['erase/preview', {}], ['erase', { confirm: FAMILY }], ['what-stays', {}]] as const) expect(await post(url, { address: FAMILY, ...body }), url).toMatchObject({ status: 409, why: 'address-shared' });
    expect((await people()).map((row) => row[1])).toEqual(['Gus Berg', 'Mia Berg', 'Lea Berg', 'Sam Holt', 'Kai Lund']);
  });

  it.skipIf(!available)('hands out one of them alone', async () => {
    const { sharing } = await find(FAMILY);
    const of = (name: string) => refOf(sharing.find((one) => one.name === name)!);
    const mia = await download('child/exports', { address: FAMILY, child: of('Mia Berg') });
    for (const word of ['Mia Berg', 'Fee for judo', MIA]) expect(mia, word).toContain(word);
    expect(mia).not.toMatch(/Gus|Lea|rowing|The Bergs|Family form/);
    // A child of the family with no sign-in of their own.
    const lea = await download('child/exports', { address: FAMILY, child: of('Lea Berg') });
    expect(lea).toContain('Lea Berg');
    expect(lea).not.toMatch(/Gus|Mia|judo|rowing|The Bergs|Family form/);
    // Only whom the address names: another's row, or the right row under another address.
    expect((await post('child/exports', { address: FAMILY, child: { ...of('Lea Berg'), key: '4' } })).status).toBe(404);
    expect((await post('child/exports', { address: SAM, child: of('Lea Berg') })).status).toBe(404);
  });

  it.skipIf(!available)('gives a signed-in person their own data, and never the family’s', async () => {
    const res = await g.request('GET', '/account/data', { session: await g.signIn(MIA) });
    expect(res.statusCode, res.body).toBe(200);
    const file = textOf(res.rawPayload);
    for (const word of ['Mia Berg', 'Fee for judo']) expect(file, word).toContain(word);
    expect(file).not.toMatch(/Gus|Lea|rowing|The Bergs|Family form/);
  });

  it.skipIf(!available)('who objects at a shared address takes nobody else with them', async () => {
    const deps: EraseDeps = { meta: h.meta, manager: h.manager, consent, storage: createTestFileStore({ dataDir: h.dataDir, meta: h.meta }), secret: TEST_SECRET };
    const before = await people();
    await erasePerson(deps, FAMILY, { apps: null, by: '', objecting: [] });
    expect(await people()).toEqual(before);
    // No mail goes there any more.
    expect(await consent.stop.entryFor(FAMILY)).not.toBeNull();
  });

  it.skipIf(!available)('erases one of them alone, by name', async () => {
    const { sharing } = await find(FAMILY);
    const lea = sharing.find((one) => one.name === 'Lea Berg')!;
    const body = { address: FAMILY, child: refOf(lea) };
    const preview = await post('child/erase/preview', body);
    expect(preview.status, preview.raw).toBe(200);
    expect((preview.data['goes'] as Doc[]).map((one) => [one['kind'], one['count']])).toEqual([['people', 1]]);
    expect(await post('child/erase', { ...body, confirm: FAMILY })).toMatchObject({ status: 409, why: 'confirm-mismatch' });
    expect((await post('child/erase', { ...body, confirm: 'lea berg' })).status).toBe(200);
    const after = await people();
    expect(after.map((row) => row[2])).toEqual([FAMILY, FAMILY, null, SAM, 'kai@home.example']);
    expect(after[2]![1]).not.toBe('Lea Berg');
    // One with a sign-in of their own: what is kept under it goes too, and the family's stays.
    const gus = { address: FAMILY, child: refOf(sharing.find((one) => one.name === 'Gus Berg')!) };
    expect((await post('child/erase', { ...gus, confirm: 'Gus Berg' })).status).toBe(200);
    expect([await said(GUS), await said(FAMILY)]).toEqual([0, 1]);
    expect((await h.rows('select payer_email, about from club_bills order by id')).map((row) => [row['payer_email'], row['about']])).toEqual([[null, null], [FAMILY, 'Fee for judo'], [SAM, 'Fee for chess']]);
    expect((await h.rows('select name from shop_customers order by id')).map((row) => row['name'])).toEqual(['The Bergs', 'Sam H.', 'Kai L.']);
  });

  it.skipIf(!available)('an address one person is left with is theirs again, with what was kept under it', async () => {
    const found = await find(FAMILY);
    expect(found.sharing).toEqual([]);
    expect(keysOf(found)).toEqual({ 'club-people': [2], 'club-copy': [2], 'shop-people': [1] });
    expect(countOf(found, 'consent')).toBe(1);
  });

  it.skipIf(!available)('erases a person by one address and leaves nothing under the other', async () => {
    expect((await post('erase', { address: SAM_IN, confirm: SAM_IN })).status).toBe(200);
    const row = (await people())[3]!;
    expect([row[2], row[3]]).toEqual([null, null]);
    expect([await said(SAM), await said(SAM_IN)]).toEqual([0, 0]);
    for (const address of [SAM, SAM_IN]) expect(await consent.stop.entryFor(address), address).not.toBeNull();
    expect(JSON.stringify(await h.rows('select * from club_bills'))).not.toMatch(/sam@|chess/);
    expect(JSON.stringify(await h.rows('select * from shop_customers'))).not.toMatch(/sam@|Sam/);
  });

  it.skipIf(!available)('an app with one address for a person is read as before', async () => {
    const found = await find('kai@home.example');
    expect(keysOf(found)).toEqual({ 'club-people': [5], 'shop-people': [3] });
    // Within the shop's own reach nothing asks whose an address is, however many rows hold it.
    await h.rows(`insert into shop_customers (id, name, email) values (4, 'Kai again', 'kai@home.example')`);
    const shopApp = (await manifestsRepo(h.meta, addOnCredentialCryptoFromSecret(TEST_SECRET)).list('app')).find((one) => one.row.manifestKey === 'shop')!;
    expect(await whoseAddress(h, 'kai@home.example', new Set([shopApp.row.id]))).toEqual({ addresses: ['kai@home.example'], rows: [], sharing: [] });
    expect(await addressesOfRow(h, { connectionId: h.connectionId, table: 'nowhere', key: '1' })).toEqual([]);
  });
});

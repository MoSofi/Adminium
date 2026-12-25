// SPDX-License-Identifier: MIT
/**
 * A PERSON WITH TWO ADDRESSES (`people.signIn`, `privacy/whose.ts`), through
 * the whole server on SQLite, Postgres and MySQL.
 *
 * A club writes to a family at one address; the grown-ups sign in with their
 * own. A shop on the same database keeps one address for a customer.
 *
 *  - the address somebody signs in with finds what is theirs, everywhere;
 *  - the address for letters finds the row it stands on and nothing else:
 *    not in the shop, not under the address itself;
 *  - an address that stands for several people names them, each with their
 *    app; one is picked, and the others stay untouched and are named;
 *  - what somebody types for letters opens nobody's data to them, and takes
 *    nothing from the person whose address it is;
 *  - someone who objects through a mail's link takes the mailbox's own data
 *    and the row the mail was about, and nobody else's;
 *  - an app that says no second address is read as it always was.
 */
import { auditRepo, manifestsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { createConsentService, type ConsentService } from '../src/consent/index.js';
import { erasePerson, type EraseDeps } from '../src/privacy/erase.js';
import { holdersOf, personOfRow } from '../src/privacy/whose.js';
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
const UTE = 'ute@home.example';
const VIC = 'vic@home.example';
const EVE = 'eve@work.example';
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
        { ref: 'bills', columns: [pk, { ref: 'payer_id', type: 'fk', references: 'people', nullable: true }, email('payer_email'), text('about', 80)] },
      ],
    },
    frontends: [
      { side: 'staff', kind: 'spa', entry: 'index.html' },
      { side: 'customer', kind: 'spa', entry: 'index.html' },
    ],
    people: [{ table: 'people', kind: 'people', name: 'name', email: 'email', signIn: 'sign_in_email', copies: [{ table: 'bills', column: 'payer_email', holds: 'email', via: 'payer_id' }, { table: 'bills', column: 'about', holds: 'details', via: 'payer_id' }] }],
    publicAccess: [{ table: 'people', methods: ['GET', 'PATCH'], select: ['name', 'email', 'sign_in_email'], writable: ['email'], claim: { verify: 'email-link', email: 'sign_in_email' }, humanCheck: true, download: true }],
  });
const shop = (): Doc => app('shop', 'customers', { requiredSchema: { prefixed: true, tables: [{ ref: 'customers', keyField: 'name', columns: [pk, text('name', 80), email('email')] }] }, people: [{ table: 'customers', kind: 'people', email: 'email', name: 'name' }] });

type Ref = { connectionId: string; table: string; key: string };
type Person = Ref & { app: string; name: string | null };
type Picked = { itself?: true; row: Ref | null; app: string | null; name: string | null };
type Found = { address: string; found: boolean; person: { name: string | null } | null; sources: { id: string; kind: string; app: string | null; count: number; keys: string[] }[]; sharing: Picked[]; others: Person[]; children: Person[]; signsInAs?: string };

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
  const find = async (address: string, more: Doc = {}) => {
    const res = await post('find', { address, ...more });
    expect(res.status, res.raw).toBe(200);
    return res.data as unknown as Found;
  };
  const keysOf = (found: Found) => Object.fromEntries(found.sources.filter((one) => one.kind === 'people' || one.kind === 'copy').map((one) => [`${String(one.app)}-${one.kind}`, one.keys.map(Number).sort()]));
  const countOf = (found: Found, kind: string) => found.sources.filter((one) => one.kind === kind).reduce((sum, one) => sum + one.count, 0);
  const shown = (found: Found) => found.sharing.map((one) => [one.itself ?? false, one.app, one.name, one.row?.key ?? null]);
  const rowNamed = (found: Found, name: string): Ref => found.sharing.find((one) => one.name === name)!.row!;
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
      `insert into club_people (id, name, email, sign_in_email) values (1, 'Gus Berg', '${FAMILY}', '${GUS}'), (2, 'Mia Berg', '${FAMILY}', '${MIA}'), (3, 'Lea Berg', '${FAMILY}', null), (4, 'Sam Holt', '${SAM}', '${SAM_IN}'), (5, 'Kai Lund', 'kai@home.example', null), (6, 'Ute Falk', '${UTE}', 'ute@work.example'), (7, 'Vic Moe', '${VIC}', '${VIC}'), (8, 'Eve Rask', 'eve@home.example', '${EVE}')`,
    );
    await h.rows(
      `insert into club_bills (id, payer_id, payer_email, about) values (1, 1, '${FAMILY}', 'Fee for rowing'), (2, 2, '${FAMILY}', 'Fee for judo'), (3, 4, '${SAM}', 'Fee for chess'), (6, 6, '${UTE}', 'Fee for fencing'), (7, null, '${VIC}', 'Vic pays for skates'), (8, null, 'vera@home.example', 'Vera pays as a guest')`,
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

  it.skipIf(!available)('finds a person by the address they sign in with, everywhere, and by their letters address on their row alone', async () => {
    const signIn = await find(` ${SAM_IN.toUpperCase()} `);
    expect(signIn.address).toBe(SAM_IN);
    expect(keysOf(signIn)).toEqual({ 'club-people': [4], 'club-copy': [3], 'shop-people': [2] });
    expect(countOf(signIn, 'consent')).toBe(1);
    expect([signIn.sharing, signIn.others]).toEqual([[], []]);
    const file = await download('exports', { address: SAM_IN });
    for (const word of ['Sam Holt', 'Sam H.', 'Fee for chess', SAM]) expect(file, word).toContain(word);
    // A yes given under the letters address proves nothing about who gave it.
    expect(file).not.toMatch(/Berg|rowing|judo|Sam form/);
    // Nothing else is kept under this one: it can only mean the person on the row.
    const letters = await find(UTE);
    expect(keysOf(letters)).toEqual({ 'club-people': [6], 'club-copy': [6] });
    // That more goes with it is said, with the address they sign in with masked.
    expect([letters.person?.name, letters.signsInAs, signIn.signsInAs]).toEqual(['Ute Falk', 'u•••@w•••.example', undefined]);
    expect(await download('exports', { address: UTE })).toContain('Fee for fencing');
    // Something is, by somebody: one of the two is picked.
    const either = await find(SAM);
    expect([either.found, shown(either)]).toEqual([false, [[true, null, null, null], [false, 'club', 'Sam Holt', '4']]]);
    const itself = await find(SAM, { itself: true });
    expect([keysOf(itself), countOf(itself, 'consent'), itself.others.map((one) => one.name)]).toEqual([{}, 1, ['Sam Holt']]);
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

  it.skipIf(!available)('asks whom an address means when it stands for several, and names each with their app', async () => {
    const found = await find(FAMILY);
    expect(found).toMatchObject({ address: FAMILY, found: false, person: null, sources: [], others: [] });
    expect(shown(found)).toEqual([[true, 'shop', 'The Bergs', '1'], [false, 'club', 'Gus Berg', '1'], [false, 'club', 'Lea Berg', '3'], [false, 'club', 'Mia Berg', '2']]);
    for (const [url, body] of [['exports', {}], ['erase/preview', {}], ['erase', { confirm: FAMILY }], ['what-stays', {}]] as const) expect(await post(url, { address: FAMILY, ...body }), url).toMatchObject({ status: 409, why: 'address-shared' });
    expect((await people()).map((row) => row[1]).slice(0, 4)).toEqual(['Gus Berg', 'Mia Berg', 'Lea Berg', 'Sam Holt']);
  });

  it.skipIf(!available)('hands out what is the address’s own, without the people it only writes to', async () => {
    const found = await find(FAMILY, { itself: true });
    expect([keysOf(found), countOf(found, 'consent')]).toEqual([{ 'shop-people': [1] }, 1]);
    expect(found.others.map((one) => [one.app, one.name])).toEqual([['club', 'Gus Berg'], ['club', 'Lea Berg'], ['club', 'Mia Berg']]);
    const file = await download('exports', { address: FAMILY, itself: true });
    for (const word of ['The Bergs', 'Family form']) expect(file, word).toContain(word);
    expect(file).not.toMatch(/Gus|Mia|Lea|rowing|judo/);
    const preview = await post('erase/preview', { address: FAMILY, itself: true });
    expect((preview.data['goes'] as Doc[]).filter((one) => one['kind'] === 'people' || one['kind'] === 'copy').map((one) => [one['app'], one['count']])).toEqual([['shop', 1]]);
  });

  it.skipIf(!available)('hands out one of them alone', async () => {
    const asked = await find(FAMILY);
    const of = (name: string) => rowNamed(asked, name);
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

  it.skipIf(!available)('opens nobody’s data to whoever types their address for letters, and takes nothing from them', async () => {
    const mine = async (session: string) => textOf((await g.request('GET', '/account/data', { session })).rawPayload);
    const letters = async (session: string, email: string) => {
      const done = await Promise.all(['club_people_claimed', 'club_people_verified'].map((at) => g.request('PATCH', `/records/${at}/8`, { session, payload: { values: { email } }, proof: 'write' })));
      expect(done.some((one) => one.statusCode === 200), done.map((one) => one.body).join(' ')).toBe(true);
      expect((await people())[7]![2]).toBe(email);
    };
    const eve = await g.signIn(EVE);
    // A guest who is no member: what is kept under her address stays hers.
    await letters(eve, 'vera@home.example');
    const file = await mine(eve);
    expect(file).toContain('Eve Rask');
    expect(file).not.toContain('Vera pays');
    // A member: his own copy is as whole as before, and staff who ask by his address are shown both.
    const vic = await g.signIn(VIC);
    expect(await mine(vic)).toContain('Vic pays for skates');
    await letters(eve, VIC);
    const after = await mine(vic);
    expect(after).toContain('Vic pays for skates');
    expect(after).not.toContain('Eve');
    expect(await mine(eve)).not.toMatch(/Vic Moe|skates/);
    expect(shown(await find(VIC))).toEqual([[true, 'club', 'Vic Moe', '7'], [false, 'club', 'Eve Rask', '8']]);
  });

  it.skipIf(!available)('erases one of them alone, by name', async () => {
    const asked = await find(FAMILY);
    const body = { address: FAMILY, child: rowNamed(asked, 'Lea Berg') };
    const preview = await post('child/erase/preview', body);
    expect(preview.status, preview.raw).toBe(200);
    expect((preview.data['goes'] as Doc[]).map((one) => [one['kind'], one['count']])).toEqual([['people', 1]]);
    // She has no address of her own: nothing is promised about the do-not-email list, on which nothing goes.
    const listed = (one: Doc) => (one['stays'] as Doc[]).some((item) => item['kind'] === 'do-not-email');
    expect([listed(preview.data), preview.data['signsInAs']]).toEqual([false, undefined]);
    const gusPreview = await post('child/erase/preview', { address: FAMILY, child: rowNamed(asked, 'Gus Berg') });
    expect([listed(gusPreview.data), gusPreview.data['signsInAs'], gusPreview.raw.includes(GUS)]).toEqual([true, 'g•••@w•••.example', false]);
    expect(await post('child/erase', { ...body, confirm: FAMILY })).toMatchObject({ status: 409, why: 'confirm-mismatch' });
    expect((await post('child/erase', { ...body, confirm: 'lea berg' })).status).toBe(200);
    const after = await people();
    expect(after.map((row) => row[2]).slice(0, 5)).toEqual([FAMILY, FAMILY, null, SAM, 'kai@home.example']);
    expect(after[2]![1]).not.toBe('Lea Berg');
    // One with a sign-in of their own: what is kept under it goes too, and the family's stays.
    const gus = { address: FAMILY, child: rowNamed(asked, 'Gus Berg') };
    expect((await post('child/erase', { ...gus, confirm: 'Gus Berg' })).status).toBe(200);
    expect([await said(GUS), await said(FAMILY)]).toEqual([0, 1]);
    expect((await h.rows('select payer_email, about from club_bills where id < 4 order by id')).map((row) => [row['payer_email'], row['about']])).toEqual([[null, null], [FAMILY, 'Fee for judo'], [SAM, 'Fee for chess']]);
    expect((await h.rows('select name from shop_customers order by id')).map((row) => row['name'])).toEqual(['The Bergs', 'Sam H.', 'Kai L.']);
  });

  it.skipIf(!available)('erases a person by the address they sign in with, and nothing kept under the other', async () => {
    expect((await post('erase', { address: SAM_IN, confirm: SAM_IN })).status).toBe(200);
    const row = (await people())[3]!;
    expect([row[2], row[3]]).toEqual([null, null]);
    expect([await said(SAM), await said(SAM_IN)]).toEqual([1, 0]);
    // Only the address they proved is never mailed again.
    expect(await consent.stop.entryFor(SAM_IN)).not.toBeNull();
    expect(await consent.stop.entryFor(SAM)).toBeNull();
    expect(JSON.stringify(await h.rows('select * from club_bills'))).not.toMatch(/sam@|chess/);
    expect(JSON.stringify(await h.rows('select * from shop_customers'))).not.toMatch(/sam@|Sam/);
  });

  it.skipIf(!available)('erases what is the address’s own, and leaves the people it only writes to as they were', async () => {
    // What Mia herself agreed to, and what was changed on her row, name the family's address too.
    const mia = { connectionId: h.connectionId, table: rowNamed(await find(FAMILY), 'Mia Berg').table, key: '2' };
    await consent.record({ person: mia, address: FAMILY, purpose: 'newsletter', state: 'yes', source: 'form', detail: 'Mia form' });
    await auditRepo(h.meta).append({ actorKind: 'system', actorId: null, actorLabel: 'test', category: 'data', action: 'record.update', entity: { connectionId: mia.connectionId, table: mia.table, pk: { id: 2 }, label: '2' }, changes: { after: { email: FAMILY } } });
    const before = await people();
    const deps: EraseDeps = { meta: h.meta, manager: h.manager, consent, storage: createTestFileStore({ dataDir: h.dataDir, meta: h.meta }), secret: TEST_SECRET };
    // Through the link in a mail, about nobody's row: the mailbox's own data goes.
    await erasePerson(deps, FAMILY, { apps: null, by: '', objecting: [] });
    expect(await people()).toEqual(before);
    expect((await h.rows('select payer_email, about from club_bills where id = 2'))[0]).toMatchObject({ payer_email: FAMILY, about: 'Fee for judo' });
    expect((await h.rows('select email from shop_customers where id = 1'))[0]).toMatchObject({ email: null });
    expect((await consent.history({ address: FAMILY }, { limit: 10 })).map((one) => one.detail)).toEqual(['Mia form']);
    expect((await auditRepo(h.meta).list({ action: 'record.update' })).some((one) => JSON.stringify(one.changes ?? null).includes(FAMILY))).toBe(true);
    // No mail goes there any more.
    expect(await consent.stop.entryFor(FAMILY)).not.toBeNull();
    // Through the link in a mail about Mia's row: hers goes too.
    await erasePerson(deps, FAMILY, { apps: null, by: '', objecting: [mia] });
    expect((await people())[1]!.slice(2)).toEqual([null, null]);
    expect((await h.rows('select payer_email, about from club_bills where id = 2'))[0]).toMatchObject({ payer_email: null, about: null });
  });

  it.skipIf(!available)('an app with one address for a person is read as before', async () => {
    const found = await find('kai@home.example');
    expect(shown(found)).toEqual([[true, 'shop', 'Kai L.', '3'], [false, 'club', 'Kai Lund', '5']]);
    // Within the shop's own reach nothing asks whose an address is, however many rows hold it.
    await h.rows(`insert into shop_customers (id, name, email) values (4, 'Kai again', 'kai@home.example')`);
    const shopApp = (await manifestsRepo(h.meta, addOnCredentialCryptoFromSecret(TEST_SECRET)).list('app')).find((one) => one.row.manifestKey === 'shop')!;
    expect(await holdersOf(h, 'kai@home.example', new Set([shopApp.row.id]))).toEqual({ own: [], letters: [] });
    const nowhere = { connectionId: h.connectionId, table: 'nowhere', key: '1' };
    expect(await personOfRow(h, nowhere)).toEqual({ address: '', rows: [nowhere], except: [] });
  });
});

// SPDX-License-Identifier: MIT
/**
 * WHAT A PERSON HOLDS ON AN ADD-ON'S TABLE, FOUND AND HANDED OUT (`privacy/held-tables.ts`).
 *
 * A shop and a clinic on one database. The shop alone uses `wallet`: passes,
 * gift cards that may name who paid and who it is for, members kept by an
 * address or a mobile, and the mail about them. Both use `club`.
 *
 *  - the search lists what somebody holds, and the download holds it;
 *  - one person's download never holds another's name, address, number, or the
 *    words on a row the two of them share; nor a code, a keyed hash, what a
 *    stranger typed, or which member of staff did it;
 *  - an app's owner reaches the add-on only their app uses, never the shared one;
 *  - what was shown is what the erasure empties or keeps.
 */
import { rolesRepo, usersRepo } from '@adminium/meta';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { theirPartOf } from '../src/privacy/held-tables.js';
import { installedCustomerKey } from '../src/public-api/customer-key.js';
import { addOnHarness, addOnManifest, type Harness } from './app-add-ons.helpers.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

type Doc = Record<string, unknown>;
const LEA = 'lea@fieldmail.io';
const MAX = 'max@fieldmail.io';
const DAY = 86_400_000;
const later = new Date(Date.now() + 60 * DAY).toISOString().slice(0, 10);
const pk = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength: number, more: Doc = {}) => ({ ref, type: 'text', maxLength, nullable: true, ...more });
const email = (ref: string) => text(ref, 254, { rules: { personal: true, normalize: 'email' } });
const mark = (ref: string) => ({ ref, type: 'bool', default: false });

const app = (key: string, table: string, owner: boolean): Doc => ({
  kind: 'app',
  manifestVersion: 1,
  key,
  name: key,
  version: '1.0.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'd', fallback: 'An app.' },
  categories: ['commerce'],
  compatibility: { minAdminiumVersion: '0.3.71' },
  requiredSchema: { prefixed: true, tables: [{ ref: table, keyField: 'name', columns: [pk, text('name', 80), text('email', 120)] }] },
  pages: [{ ref: `${key}-people`, template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: table } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  people: [{ table, kind: 'people', email: 'email', name: 'name' }],
  roles: owner ? [{ key: 'owner', name: 'Owner', permissions: [`table:@${table}:read`, 'privacy:@:people'] }] : [{ key: 'nurse', name: 'Nurse', permissions: [`table:@${table}:read`] }],
});

const status = { ref: 'status', type: 'enum', enum: ['issued', 'used'], default: 'issued' };
const left = { ref: 'uses_left', type: 'int', nullable: true };

const wallet = (): Doc =>
  addOnManifest('wallet', {
    compatibility: { minAdminiumVersion: '0.3.71', requires: [] },
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'passes',
          holders: { live: { status: 'status', open: ['issued'], left: 'uses_left' }, people: [{ email: 'holder_email', name: 'holder_name', key: 'holder_key', forgotten: 'holder_forgotten' }] },
          columns: [
            pk,
            status,
            left,
            text('code', 16, { nullable: true, unique: true, rules: { code: { length: 12 } } }),
            text('code_last4', 4, { rules: { codeLast4: { of: 'code' } } }),
            email('holder_email'),
            text('holder_key', 64, { rules: { customerKey: { of: 'holder_email' } } }),
            text('holder_name', 80),
            mark('holder_forgotten'),
            text('note', 200),
            text('issued_by', 120),
          ],
        },
        {
          ref: 'cards',
          holders: {
            live: { status: 'status', open: ['issued'], left: 'uses_left' },
            people: [
              { email: 'owner_email', key: 'owner_key', forgotten: 'owner_forgotten' },
              { email: 'recipient_email', name: 'recipient_name', sale: { table: 'source_table', row: 'source_row' }, forgotten: 'recipient_forgotten' },
            ],
          },
          columns: [
            pk,
            status,
            left,
            { ref: 'ends_on', type: 'date', nullable: true },
            email('owner_email'),
            text('owner_key', 64, { rules: { customerKey: { of: 'owner_email' } } }),
            mark('owner_forgotten'),
            email('recipient_email'),
            text('recipient_name', 80),
            mark('recipient_forgotten'),
            text('sender_name', 80, { rules: { plainText: true } }),
            text('note', 200),
            { ref: 'source_table', type: 'text', maxLength: 96, default: '', rules: { tableRef: true } },
            { ref: 'source_row', type: 'text', maxLength: 64, default: '' },
          ],
        },
        {
          ref: 'members',
          holders: {
            live: { status: 'status', open: ['issued'], left: 'uses_left' },
            people: [
              { email: 'email', name: 'name', key: 'member_key', forgotten: 'forgotten' },
              { email: 'address_too', name: 'mobile', key: 'address_key', forgotten: 'forgotten' },
            ],
          },
          columns: [
            pk,
            status,
            left,
            email('email'),
            text('member_key', 64, { rules: { customerKey: { of: 'email' } } }),
            text('name', 80, { rules: { personal: true } }),
            email('address_too'),
            text('address_key', 64, { rules: { customerKey: { of: 'address_too' } } }),
            text('mobile', 24, { rules: { personal: true } }),
            mark('forgotten'),
          ],
        },
        {
          ref: 'mail',
          columns: [
            pk,
            { ref: 'kind', type: 'enum', enum: ['note'] },
            { ref: 'status', type: 'enum', enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' },
            text('to_address', 254),
            text('error', 500),
            { ref: 'pass_id', type: 'fk', references: 'passes', nullable: true },
            { ref: 'card_id', type: 'fk', references: 'cards', nullable: true },
          ],
        },
      ],
    },
    outbox: {
      table: 'mail',
      columns: { kind: 'kind', status: 'status', to: 'to_address', error: 'error' },
      links: { pass: 'pass_id', card: 'card_id' },
      recipient: { via: 'pass_id', table: 'passes', email: 'holder_email', name: 'holder_name' },
      kinds: { note: 'wallet-note' },
      classes: { note: 'service' },
      producers: [{ kind: 'note', link: 'pass_id', onCreate: { table: 'passes' } }],
    },
    emailTemplates: [{ key: 'wallet-note', name: 'Note', locales: { 'en-US': { subject: 'Your pass', blocks: [{ block: 'email.text', data: { text: 'Your pass.' } }] } } }],
  });

const club = (): Doc =>
  addOnManifest('club', {
    compatibility: { minAdminiumVersion: '0.3.71', requires: [] },
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'stamps',
          holders: { live: { status: 'status', open: ['issued'], left: 'uses_left' }, people: [{ email: 'email', key: 'email_key', forgotten: 'forgotten' }] },
          columns: [pk, status, left, email('email'), text('email_key', 64, { rules: { customerKey: { of: 'email' } } }), mark('forgotten')],
        },
      ],
    },
  });

type Source = { id: string; kind: string; group: string; app: string | null; count: number; keys: string[] };

describe('what of a row is theirs', () => {
  const held = {
    table: { id: 'wallet_passes', primaryKey: ['id'], columns: new Map() } as never,
    columns: [
      { ref: 'id', type: 'int' },
      { ref: 'a', type: 'text' },
      { ref: 'a_name', type: 'text' },
      { ref: 'b', type: 'text' },
      { ref: 'b_name', type: 'text' },
      { ref: 'left', type: 'money' },
      { ref: 'note', type: 'text' },
    ],
  };
  const holders = (second: string) => ({ live: { status: 's', open: ['x'], left: 'left' }, people: [{ email: 'a', name: 'a_name', forgotten: 'f' }, { email: 'b', name: 'b_name', forgotten: second }] });
  const of = (second: string, row: Doc) => {
    const part = theirPartOf({ ...held, holders: holders(second) }, row, LEA);
    return [[...part.columns], part.someoneElse];
  };

  it('two entries with one mark are one person: a number beside the address is theirs', () => {
    expect(of('f', { a: LEA, b: null, b_name: '+45 1234' })).toEqual([['id', 'a', 'a_name', 'b', 'b_name', 'left', 'note'], false]);
  });
  it('two marks are two people: a name with no address is somebody else', () => {
    expect(of('g', { a: LEA, b: null, b_name: 'Max' })).toEqual([['id', 'a', 'a_name', 'left'], true]);
  });
  it('another address under one mark is read as somebody else', () => {
    expect(of('f', { a: LEA, b: MAX, b_name: '+45 1234' })).toEqual([['id', 'a', 'a_name', 'left'], true]);
  });
  it('a row that names them twice is all theirs, however the address is spelled', () => {
    expect(of('g', { a: LEA, b: ` ${LEA.toUpperCase()} `, b_name: 'Lea' })).toEqual([['id', 'a', 'a_name', 'b', 'b_name', 'left', 'note'], false]);
  });
});

describe.each(LEGS)('what somebody holds, found and handed out — %s', (dialect, available) => {
  let h: Harness;
  let served: Served;
  const cookies = new Map<string, string>();
  let at = 0;

  const signIn = async (who: string, slug: string): Promise<void> => {
    const member = await usersRepo(h.meta).create({ email: `${who}@shop.dev`, name: who, passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(member.id, (await rolesRepo(h.meta).findBySlug(slug))!.id);
    at += 1;
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.6.1.${String(at)}`, payload: { email: `${who}@shop.dev`, password: ADMIN_PASSWORD } });
    expect(login.statusCode, login.body).toBe(200);
    cookies.set(who, sessionCookie(login.headers['set-cookie']));
  };
  const post = async (who: string, url: string, payload: Doc) => {
    const res = await served.composed.app.inject({ method: 'POST', url: `/api/v1/privacy/${url}`, headers: { cookie: cookies.get(who)! }, payload });
    expect(res.statusCode, `${url} ${res.body}`).toBeLessThan(300);
    return (res.json() as { data: never }).data;
  };
  const find = async (who: string, address: string) => (await post(who, 'find', { address })) as { found: boolean; person: { name: string | null } | null; sources: Source[] };
  const heldOf = (sources: Source[]) => Object.fromEntries(sources.filter((one) => one.id.startsWith('held-')).map((one) => [one.id, one.keys.map(Number)]));
  const download = async (who: string, address: string): Promise<Record<string, string>> => {
    const { id } = (await post(who, 'exports', { address })) as { id: string };
    while ((await served.composed.jobs.worker.runOnce()) > 0);
    const file = await served.composed.app.inject({ method: 'GET', url: `/api/v1/privacy/exports/${id}/download`, headers: { cookie: cookies.get(who)! } });
    expect(file.statusCode, file.body.slice(0, 300)).toBe(200);
    return Object.fromEntries(Object.entries(unzipSync(new Uint8Array(file.rawPayload))).map(([name, bytes]) => [name, strFromU8(bytes)]));
  };
  const rowsIn = (files: Record<string, string>, name: string) => JSON.parse(files[`${name}.json`] ?? '[]') as Doc[];

  beforeAll(async () => {
    if (!available) return;
    process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = 'wallet,club';
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    for (const one of [app('shop', 'customers', true), app('clinic', 'patients', false)]) {
      await h.stageApp(one);
      const installed = await h.install(String(one['key']), '1.0.0');
      expect(installed.statusCode, installed.body).toBe(200);
    }
    for (const [one, attachTo] of [[wallet(), ['shop']], [club(), ['shop', 'clinic']]] as const) {
      await h.stageAddOn(one);
      const added = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: one['key'], version: '1.0.0', attachTo } });
      expect(added.statusCode, added.body).toBe(200);
    }
    // The server first: it says the secret a customer key is made with.
    served = await servePublic(h as never, null, { ADMINIUM_DATA_DIR: h.dataDir });
    const key = (address: string) => installedCustomerKey(h.connectionId, address);
    await h.rows(`insert into shop_customers (id, name, email) values (1, 'Lea Stone', '${LEA}')`);
    await h.rows(
      `insert into wallet_passes (id, status, uses_left, code, code_last4, holder_email, holder_key, holder_name, note, issued_by) values
        (1, 'issued', 3, 'PASSCODE0001', '0001', '${LEA}', '${key(LEA)}', 'Lea Stone', 'Lea asked for a window seat', 'Staff Berta'),
        (2, 'used', 0, 'PASSCODE0002', '0002', '${LEA}', '${key(LEA)}', 'Lea Stone', null, 'Staff Berta'),
        (3, 'issued', 5, 'PASSCODE0003', '0003', '${MAX}', '${key(MAX)}', 'Max Bell', 'Max is slow to pay', 'Staff Berta')`,
    );
    await h.rows(
      `insert into wallet_cards (id, status, uses_left, ends_on, owner_email, owner_key, recipient_email, recipient_name, sender_name, note) values
        (1, 'issued', 20, '${later}', '${LEA}', '${key(LEA)}', '${MAX}', 'Max Bell', 'Aunt Lea', 'Max must not be told the price'),
        (2, 'issued', 10, '${later}', null, null, '${LEA}', 'Lea Stone', 'Uncle Karl', null)`,
    );
    await h.rows(
      `insert into wallet_members (id, status, uses_left, email, member_key, name, address_too, mobile) values
        (1, 'issued', 60, '${LEA}', '${key(LEA)}', 'Lea Stone', '${LEA}', '+45 55501'),
        (2, 'issued', 70, '${MAX}', '${key(MAX)}', 'Max Bell', null, '+45 55502')`,
    );
    await h.rows(
      `insert into wallet_mail (id, kind, status, to_address, pass_id, card_id) values
        (1, 'note', 'sent', '${LEA}', 1, null), (2, 'note', 'sent', '${MAX}', 3, null), (3, 'note', 'queued', '${MAX}', null, 1), (4, 'note', 'sent', '${LEA}', 1, 1)`,
    );
    await h.rows(`insert into club_stamps (id, status, uses_left, email, email_key) values (1, 'issued', 4, '${LEA}', '${key(LEA)}'), (2, 'used', 0, '${LEA}', '${key(LEA)}')`);
    await signIn('olga', 'shop-owner');
    await signIn('pia', 'super-admin');
  }, 300_000);

  afterAll(async () => {
    if (!available) return;
    delete process.env['ADMINIUM_ADD_ON_DEV_TRUST'];
    await served?.close();
    await h?.close();
  });

  it.skipIf(!available)('the search lists the rows and the mail about them, each once', async () => {
    const { sources } = await find('pia', LEA);
    expect(heldOf(sources)).toEqual({ 'held-wallet-passes': [1, 2], 'held-wallet-cards': [1, 2], 'held-wallet-members': [1], 'held-wallet-mail': [1, 4], 'held-club-stamps': [1, 2] });
    expect(sources.filter((one) => one.id.startsWith('held-')).map((one) => [one.kind, one.app]).every(([kind, of]) => (kind === 'copy' || kind === 'outbox') && (of === 'wallet' || of === 'club'))).toBe(true);
  });

  it.skipIf(!available)('somebody no app knows is found by what they hold, and named by it', async () => {
    const found = await find('pia', MAX);
    expect(found.found).toBe(true);
    expect(found.person?.name).toBe('Max Bell');
    expect(heldOf(found.sources)).toEqual({ 'held-wallet-passes': [3], 'held-wallet-cards': [1], 'held-wallet-members': [2], 'held-wallet-mail': [2, 3] });
  });

  it.skipIf(!available)("the download holds what is theirs, and nothing of anybody else's", async () => {
    const files = await download('pia', LEA);
    const whole = Object.values(files).join('\n');
    for (const word of ['Max', MAX, '55502', 'price', 'Uncle Karl', 'Berta', 'PASSCODE', installedCustomerKey(h.connectionId, LEA)]) expect(whole, word).not.toContain(word);
    expect(rowsIn(files, 'held-wallet-passes').map((row) => [Number(row['uses_left']), row['code_last4'], row['holder_name'], row['note']])).toEqual([[3, '0001', 'Lea Stone', 'Lea asked for a window seat'], [0, '0002', 'Lea Stone', null]]);
    const [paid, got] = rowsIn(files, 'held-wallet-cards') as [Doc, Doc];
    expect(Object.keys(paid)).not.toContain('recipient_name');
    expect(paid).toMatchObject({ owner_email: LEA, status: 'issued', ends_on: expect.stringContaining(later) as unknown });
    expect(got).toMatchObject({ recipient_email: LEA, recipient_name: 'Lea Stone' });
    expect(rowsIn(files, 'held-wallet-members')).toMatchObject([{ email: LEA, name: 'Lea Stone', mobile: '+45 55501' }]);

    const other = Object.values(await download('pia', MAX)).join('\n');
    for (const word of ['Lea', LEA, '55501', 'must not be told', 'window seat']) expect(other, word).not.toContain(word);
    expect(other).toContain('+45 55502');
    expect(other).toContain('Max is slow to pay');
  });

  it.skipIf(!available)("an app's owner finds what the add-on of their app alone holds, never one they share", async () => {
    expect(heldOf((await find('olga', LEA)).sources)).toEqual({ 'held-wallet-passes': [1, 2], 'held-wallet-cards': [1, 2], 'held-wallet-members': [1], 'held-wallet-mail': [1, 4] });
    expect(Object.keys(await download('olga', LEA)).some((name) => name.startsWith('held-club'))).toBe(false);
  });

  it.skipIf(!available)('what was shown is what is emptied or kept: by the owner their add-on alone, by the manager the rest', async () => {
    type Preview = { goes: { kind: string; app?: string; count: number }[]; stays: { kind: string; count: number }[] };
    const preview = (await post('olga', 'erase/preview', { address: LEA })) as Preview;
    expect(preview.goes.filter((one) => one.app === 'wallet').map((one) => one.count)).toEqual([1]);
    expect(preview.stays.filter((one) => one.kind === 'held-values').map((one) => one.count).sort()).toEqual([1, 1, 2]);
    await post('olga', 'erase', { address: LEA, confirm: LEA });
    const passes = await h.rows('select id, holder_email, holder_name from wallet_passes order by id');
    expect(passes.map((row) => row['holder_email'])).toEqual([LEA, null, MAX]);
    expect((await h.rows('select email from club_stamps order by id')).map((row) => row['email'])).toEqual([LEA, LEA]);
    // A pass with value left stays theirs, and is still found; the one used up is nobody's.
    expect(heldOf((await find('olga', LEA)).sources)['held-wallet-passes']).toEqual([1]);

    await post('pia', 'erase', { address: LEA, confirm: LEA });
    expect((await h.rows('select email from club_stamps order by id')).map((row) => row['email'])).toEqual([LEA, null]);
    // Whoever shares the card is as they were.
    expect((await h.rows('select recipient_email, recipient_name from wallet_cards where id = 1'))[0]).toMatchObject({ recipient_email: MAX, recipient_name: 'Max Bell' });
  });
});

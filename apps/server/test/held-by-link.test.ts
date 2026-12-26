// SPDX-License-Identifier: MIT
/**
 * AN ADD-ON'S ROWS THAT NAME NOBODY BUT LINK TO ONE THAT DOES: a member has a
 * name, an address and a mobile; the parts of what they hold stand on rows of
 * their own, with the member's address and a link to the member, and no name.
 *
 * "Two rows are one person when one links to the other": whoever ticks the
 * member has ticked their parts, by the mobile and by the address.
 */
import { rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { installedCustomerKey } from '../src/public-api/customer-key.js';
import { addOnHarness, addOnManifest, type Harness } from './app-add-ons.helpers.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

type Doc = Record<string, unknown>;
const pk = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength: number, more: Doc = {}) => ({ ref, type: 'text', maxLength, nullable: true, ...more });
const email = (ref: string) => text(ref, 254, { rules: { personal: true, normalize: 'email' } });
const keyOf = (ref: string, of: string) => text(ref, 64, { rules: { customerKey: { of } } });
const forgotten = { ref: 'forgotten', type: 'bool', default: false };
const stays = { ref: 'stays', type: 'enum', enum: ['yes', 'no'], default: 'no' };
const left = { ref: 'points_left', type: 'int', nullable: true };
const live = { status: 'stays', open: ['yes'], left: 'points_left' };

const shop: Doc = {
  kind: 'app',
  manifestVersion: 1,
  key: 'shop',
  name: 'shop',
  version: '1.0.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'd', fallback: 'An app.' },
  categories: ['commerce'],
  compatibility: { minAdminiumVersion: '0.3.71' },
  requiredSchema: { prefixed: true, tables: [{ ref: 'customers', keyField: 'name', columns: [pk, text('name', 80), text('email', 120)] }] },
  pages: [{ ref: 'shop-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'customers' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  people: [{ table: 'customers', kind: 'people', email: 'email', name: 'name' }],
  roles: [{ key: 'nurse', name: 'Nurse', permissions: ['table:@customers:read'] }],
};

const points = (): Doc =>
  addOnManifest('points', {
    compatibility: { minAdminiumVersion: '0.4.17', requires: [] },
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'members',
          holders: { live, people: [{ email: 'email', name: 'name', phone: 'mobile', key: 'email_key', forgotten: 'forgotten' }] },
          columns: [pk, stays, left, email('email'), keyOf('email_key', 'email'), text('name', 80, { rules: { personal: true } }), text('mobile', 24, { rules: { personal: true } }), forgotten],
        },
        {
          ref: 'lots',
          holders: { live, people: [{ email: 'email', key: 'email_key', forgotten: 'forgotten' }] },
          columns: [pk, stays, left, { ref: 'member_id', type: 'fk', references: 'members' }, email('email'), keyOf('email_key', 'email'), forgotten],
        },
      ],
    },
  });

describe.each(LEGS)('parts that link to a member — %s', (dialect, available) => {
  let h: Harness;
  let served: Served;
  let cookie = '';
  const people = [
    ['Lea Stone', 'lea@fieldmail.io', '+4915123456701'],
    ['Max Bell', 'max@fieldmail.io', '+4915123456702'],
    ['Ida Moss', 'ida@fieldmail.io', '+4915123456703'],
  ] as const;

  const post = async <T>(url: string, payload: Doc): Promise<T> => {
    const res = await served.composed.app.inject({ method: 'POST', url: `/api/v1/privacy/${url}`, headers: { cookie }, payload });
    expect(res.statusCode, `${url} ${res.body}`).toBeLessThan(300);
    return (res.json() as { data: T }).data;
  };
  const addresses = async (id: number) => [
    (await h.rows(`select email from points_members where id = ${String(id)}`))[0]!['email'],
    (await h.rows(`select email from points_lots where member_id = ${String(id)}`))[0]!['email'],
  ];

  beforeAll(async () => {
    if (!available) return;
    process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = 'points';
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageApp(shop);
    const installed = await h.install('shop', '1.0.0');
    expect(installed.statusCode, installed.body).toBe(200);
    await h.stageAddOn(points());
    const added = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'points', version: '1.0.0', attachTo: ['shop'] } });
    expect(added.statusCode, added.body).toBe(200);
    served = await servePublic(h as never, null, { ADMINIUM_DATA_DIR: h.dataDir });
    for (const [at, [name, address, mobile]] of people.entries()) {
      const [id, key] = [String(at + 1), installedCustomerKey(h.connectionId, address)];
      await h.rows(`insert into points_members (id, stays, points_left, email, email_key, name, mobile) values (${id}, 'no', 60, '${address}', '${key}', '${name}', '${mobile}')`);
      await h.rows(`insert into points_lots (id, stays, points_left, member_id, email, email_key) values (${id}, 'no', 60, ${id}, '${address}', '${key}')`);
    }
    const member = await usersRepo(h.meta).create({ email: 'pia@shop.dev', name: 'pia', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(member.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'pia@shop.dev', password: ADMIN_PASSWORD } });
    cookie = sessionCookie(login.headers['set-cookie']);
  }, 300_000);

  afterAll(async () => {
    if (!available) return;
    delete process.env['ADMINIUM_ADD_ON_DEV_TRUST'];
    await served?.close();
    await h?.close();
  });

  it.skipIf(!available)('by the address with nobody ticked: the member and their parts (as it is today)', async () => {
    await post('erase', { address: people[0][1], confirm: people[0][1] });
    expect(await addresses(1)).toEqual([null, null]);
  });

  it.skipIf(!available)('by the mobile: the member and their parts', async () => {
    const answer = await post<Doc>('erase', { phone: people[1][2], confirm: people[1][2] });
    expect(await addresses(2), JSON.stringify(answer)).toEqual([null, null]);
  });

  it.skipIf(!available)('by the address with the member ticked: the member and their parts, on one line', async () => {
    const found = await post<{ people: { id: string; name: string | null }[] }>('find', { address: people[2][1] });
    const ticked = found.people.find((one) => one.name === people[2][0])!;
    // The only one on the list, so the address is what is typed again.
    await post('erase', { address: people[2][1], confirm: people[2][1], people: [ticked.id] });
    expect(await addresses(3)).toEqual([null, null]);
    expect(found.people.map((one) => one.name)).toEqual([people[2][0]]);
  });
});

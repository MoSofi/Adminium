// SPDX-License-Identifier: AGPL-3.0-only
/**
 * TWO INSTALLS OF ONE APP ARE TWO BUSINESSES, on SQLite, Postgres and MySQL.
 *
 * One server runs the same shop twice, each on its own database: the bare
 * install (`shop`, partner A) and a later one (`shop~<slug>`, partner B). Each
 * owner's role carries the app's `privacy:@:people`, `payments:@:refund`,
 * `texts:@:read` and `accounts:@:connect`. Partner B's owner:
 *
 *  - never finds, downloads or erases partner A's customer, while finding,
 *    downloading and erasing their own;
 *  - never sees, nor refunds, a payment of A's records: the refund right is
 *    the app's, but every refund asks for the record on its own database first;
 *  - never reads A's text conversations, nor A's record's text standing: the
 *    texts grant, a text's conversation and a record's app name the install;
 *  - holds table grants on B's database alone, so A's connected accounts are
 *    out of reach as every other row of A's is.
 *
 * The Super Admin's `privacy.manage` still reaches both businesses.
 */
import { randomBytes } from 'node:crypto';

import { payableProfilesRepo, paymentAttemptsRepo, permissionsRepo, rolesRepo, usersRepo, type MetaDb } from '@adminium/meta';
import { strFromU8, unzipSync } from 'fflate';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { runIntrospection } from '../src/connections/introspect.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { grantKeyOf, installRoleSlug } from '../src/installs/resolve.js';
import { matrixRowsFromGrants } from '../src/rbac/permissions.js';
import { resolveForRoles } from '../src/rbac/resolver.js';
import { addOnHarness, type Dialect, type Harness } from './app-add-ons.helpers.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

type Doc = Record<string, unknown>;
const ANA = 'ana@example.com';
const BEA = 'bea@example.com';
const T0 = 1_750_000_000_000;

const shop = (): Doc => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'shop',
  name: 'Shop',
  version: '1.0.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'd', fallback: 'A shop.' },
  categories: ['commerce'],
  compatibility: { minAdminiumVersion: '0.3.76' },
  requiredSchema: {
    prefixed: true,
    tables: [
      {
        ref: 'customers',
        keyField: 'name',
        columns: [
          { ref: 'id', type: 'int', role: 'pk' },
          { ref: 'name', type: 'text', maxLength: 80, nullable: true },
          { ref: 'email', type: 'text', maxLength: 120, nullable: true },
          { ref: 'phone', type: 'text', maxLength: 40, nullable: true, rules: { personal: true } },
        ],
      },
      { ref: 'orders', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true }, { ref: 'email', type: 'text', maxLength: 120, nullable: true }, { ref: 'total', type: 'decimal', scale: 'currency', nullable: true }] },
    ],
  },
  pages: [{ ref: 'shop-customers', template: 'page-crud', title: { key: 't', fallback: 'Customers' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'customers' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  people: [{ table: 'customers', kind: 'people', email: 'email', name: 'name', copies: [{ table: 'orders', column: 'email', holds: 'email', via: 'customer_id' }] }],
  roles: [{ key: 'owner', name: 'Owner', permissions: ['app:@:staff', 'table:@customers:read', 'table:@orders:read', 'privacy:@:people', 'payments:@:refund', 'texts:@:read', 'accounts:@:connect'] }],
});

/** A database of its own on the same server, whichever the engine: partner B's shop goes there. */
async function anotherDatabase(h: Harness, dialect: Dialect): Promise<{ id: string; drop: () => Promise<void> }> {
  if (dialect === 'sqlite') return { id: await h.addConnection('Partner'), drop: async () => undefined };
  const name = `adminium_partner_${randomBytes(4).toString('hex')}`;
  let dsn: string;
  let drop: () => Promise<void>;
  if (dialect === 'postgres') {
    const { Client } = await import('pg');
    const base = process.env['TEST_POSTGRES_URL'] as string;
    const admin = new Client({ connectionString: base });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${name}`);
    await admin.end();
    const url = new URL(base);
    url.pathname = `/${name}`;
    dsn = url.toString();
    drop = async () => {
      const again = new Client({ connectionString: base });
      await again.connect();
      await again.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await again.end();
    };
  } else {
    const mysql = await import('mysql2/promise');
    const base = process.env['TEST_MYSQL_URL'] as string;
    const admin = await mysql.createConnection(base);
    await admin.query(`CREATE DATABASE \`${name}\``);
    await admin.end();
    const url = new URL(base);
    url.pathname = `/${name}`;
    dsn = url.toString();
    drop = async () => {
      const again = await mysql.createConnection(base);
      await again.query(`DROP DATABASE IF EXISTS \`${name}\``);
      await again.end();
    };
  }
  const made = await h.manager.connections.create({ name: 'Partner', engine: dialect, introspectDsn: dsn, dataDsn: dsn });
  await runIntrospection({ manager: h.manager, meta: h.meta, connectionId: made.id });
  return { id: made.id, drop };
}

/** A table's id in the snapshot of one database, by the name it ends in. */
async function tableIdOf(meta: MetaDb, connectionId: string, name: string): Promise<string> {
  const view = await loadSnapshotView(meta, connectionId);
  const table = view.model.tables.find((one) => one.name === name || one.id.endsWith(name));
  if (table === undefined) throw new Error(`no ${name} on ${connectionId}`);
  return table.id;
}

describe.each(LEGS)('two installs of one app are two businesses — %s', (dialect, available) => {
  let h: Harness;
  let served: Served;
  let partner: { id: string; drop: () => Promise<void> };
  let bKey: string;
  const cookies = new Map<string, string>();
  let at = 0;

  const signIn = async (who: string, slug: string): Promise<string> => {
    const member = await usersRepo(h.meta).create({ email: `${who}@staff.dev`, name: who, passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(member.id, (await rolesRepo(h.meta).findBySlug(slug))!.id);
    at += 1;
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.7.0.${String(at)}`, payload: { email: `${who}@staff.dev`, password: ADMIN_PASSWORD } });
    expect(login.statusCode, login.body).toBe(200);
    return sessionCookie(login.headers['set-cookie']);
  };
  const send = (who: string, method: string, url: string, payload?: Doc) =>
    served.composed.app.inject({ method: method as 'GET', url: `/api/v1${url}`, headers: { cookie: cookies.get(who)! }, ...(payload === undefined ? {} : { payload }) });
  /** A statement on partner B's database. */
  const onB = async (statement: string) => {
    const { db } = await h.manager.data(partner.id);
    return (await sql.raw<Record<string, unknown>>(statement).execute(db as never)).rows;
  };
  const download = async (who: string, address: string): Promise<Record<string, string>> => {
    const asked = await send(who, 'POST', '/privacy/exports', { address });
    expect(asked.statusCode, asked.body).toBe(202);
    const exportId = (asked.json() as { data: { id: string } }).data.id;
    while ((await served.composed.jobs.worker.runOnce()) > 0);
    const file = await send(who, 'GET', `/privacy/exports/${exportId}/download`);
    expect(file.statusCode, file.body).toBe(200);
    return Object.fromEntries(Object.entries(unzipSync(new Uint8Array(file.rawPayload))).map(([name, bytes]) => [name, strFromU8(bytes)]));
  };

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    partner = await anotherDatabase(h, dialect);
    await h.stageApp(shop());
    const a = await h.install('shop', '1.0.0');
    expect(a.statusCode, a.body).toBe(200);
    const b = await h.install('shop', '1.0.0', { connectionId: partner.id });
    expect(b.statusCode, b.body).toBe(200);
    const installs = (await h.meta.db.selectFrom('adminium_manifests').select(['id', 'manifestKey', 'instanceSlug', 'connectionId']).where('manifestKey', '=', 'shop').execute()).sort((x, y) => x.instanceSlug.localeCompare(y.instanceSlug));
    expect(installs.map((one) => one.connectionId)).toEqual([h.connectionId, partner.id]);
    bKey = grantKeyOf(installs[1]!);
    expect(bKey).toMatch(/^shop~/);

    await h.rows(`INSERT INTO shop_customers (id, name, email, phone) VALUES (1, 'Ana Lopes', '${ANA}', '+14155550101')`);
    await h.rows(`INSERT INTO shop_orders (id, customer_id, email, total) VALUES (1, 1, '${ANA}', 20)`);
    await onB(`INSERT INTO shop_customers (id, name, email, phone) VALUES (1, 'Bea Brandt', '${BEA}', '+14155550102')`);
    await onB(`INSERT INTO shop_orders (id, customer_id, email, total) VALUES (1, 1, '${BEA}', 30)`);

    served = await servePublic(h as never, null, { ADMINIUM_DATA_DIR: h.dataDir });
    cookies.set('a', await signIn('olga', 'shop-owner'));
    cookies.set('b', await signIn('bert', installRoleSlug('shop', 'owner', installs[1]!.instanceSlug)));
    cookies.set('admin', await signIn('pia', 'super-admin'));
  }, 300_000);
  afterAll(async () => {
    if (!available) return;
    await served?.close();
    await h?.close();
    await partner?.drop();
  });

  it.skipIf(!available)("B's owner holds B's texts grant and table grants on B's database alone", async () => {
    const role = (await rolesRepo(h.meta).findBySlug(installRoleSlug('shop', 'owner', bKey.slice('shop~'.length))))!;
    const grants = [...(await resolveForRoles(h.meta, [role])).grants];
    expect(grants).toContain(`texts:${bKey}:read`);
    expect(grants).not.toContain('texts:shop:read');
    const tables = grants.filter((grant) => grant.startsWith('table:'));
    expect(tables.length).toBeGreaterThan(0);
    expect(tables.every((grant) => grant.startsWith(`table:${partner.id}:`))).toBe(true);
    // The refund and accounts rights are the app's: they reach a row only through the table grant above.
    expect(grants).toEqual(expect.arrayContaining(['payments:shop:refund', 'accounts:shop:connect']));
  });

  it.skipIf(!available)("B's owner never finds A's customer, and finds their own", async () => {
    const found = await send('b', 'POST', '/privacy/find', { address: ANA });
    expect(found.statusCode, found.body).toBe(200);
    expect(found.body).not.toContain('Ana Lopes');
    expect((found.json() as { data: { sources: { table: string | null }[] } }).data.sources.filter((source) => (source.table ?? '').includes('shop_'))).toEqual([]);
    const own = await send('b', 'POST', '/privacy/find', { address: BEA });
    expect(own.statusCode, own.body).toBe(200);
    expect(own.body).toContain('shop_customers');
    // …and A's owner never finds B's.
    expect((await send('a', 'POST', '/privacy/find', { address: BEA })).body).not.toContain('Bea Brandt');
  });

  it.skipIf(!available)("B's owner's download holds nothing of A's customer; A's own holds her", async () => {
    const theirs = await download('b', ANA);
    expect(Object.keys(theirs).filter((name) => name.startsWith('people-'))).toEqual([]);
    expect(Object.values(theirs).join('\n')).not.toContain('Ana Lopes');
    const own = await download('a', ANA);
    expect(Object.keys(own)).toEqual(expect.arrayContaining(['people-shop-customers.json']));
    expect(own['people-shop-customers.json']).toContain('Ana Lopes');
  });

  it.skipIf(!available)("B's owner's erasure leaves A's customer whole; the Super Admin still reaches both", async () => {
    const preview = await send('b', 'POST', '/privacy/erase/preview', { address: ANA });
    expect(preview.statusCode, preview.body).toBe(200);
    expect(preview.body).not.toContain('shop_customers');
    const erased = await send('b', 'POST', '/privacy/erase', { address: ANA, confirm: ANA });
    expect(erased.statusCode, erased.body).toBe(200);
    expect(JSON.stringify(await h.rows('SELECT name, email FROM shop_customers'))).toContain(ANA);
    expect(JSON.stringify(await h.rows('SELECT email FROM shop_orders'))).toContain(ANA);
    const admin = await send('admin', 'POST', '/privacy/find', { address: ANA });
    expect(admin.body).toContain('shop_customers');
    expect((await send('admin', 'POST', '/privacy/find', { address: BEA })).body).toContain('shop_customers');
  });

  it.skipIf(!available)("B's owner may not see or refund a payment of A's records; A's owner may", async () => {
    const orders = await tableIdOf(h.meta, h.connectionId, 'shop_orders');
    await payableProfilesRepo(h.meta).create({ connectionId: h.connectionId, tableName: orders, mapping: { kind: 'shape' } as never, ownerApp: 'shop', createdBy: null });
    const attempts = paymentAttemptsRepo(h.meta);
    const attempt = (await attempts.create({ provider: 'stripe', mode: 'live', accountId: 'acct', payable: { kind: 'profile', connectionId: h.connectionId, tableName: orders, rowKey: '1' }, payableLabel: 'Order 1', amount: '20.00', currency: 'EUR', linkId: null, nonce: `nonce-${dialect}-partner`, createdBy: null }))!;
    await attempts.move(attempt.id, 'open', { providerRef: `cs_${dialect}_partner` });
    await attempts.move(attempt.id, 'succeeded', { takenAmount: '20.00', takenCurrency: 'EUR', paymentRef: `pi_${dialect}_partner`, paidWith: { method: 'card', label: 'Visa ••4242', delayed: false } });

    const theirs = await send('b', 'GET', `/payments/attempts/${attempt.id}/refund`);
    expect(theirs.statusCode, theirs.body).toBe(403);
    expect((theirs.json() as { error: { code: string } }).error.code).toBe('TABLE_FORBIDDEN');
    const asked = await send('b', 'POST', '/payments/refunds', { attemptId: attempt.id, amount: '20.00', reason: 'requested_by_customer', note: null, key: `rk-${dialect}-partner-0001-abcdefgh` });
    expect(asked.statusCode, asked.body).toBe(403);
    expect((asked.json() as { error: { code: string } }).error.code).toBe('TABLE_FORBIDDEN');
    expect(await h.meta.db.selectFrom('adminium_refunds').select('id').execute()).toEqual([]);
    // A's owner reaches it: the same right, on their own records.
    const own = await send('a', 'GET', `/payments/attempts/${attempt.id}/refund`);
    expect(own.statusCode, own.body).toBe(200);
  });

  it.skipIf(!available)("B's owner reads B's conversations alone, and A's owner A's", async () => {
    const thread = (id: string, appKey: string, hash: string) =>
      h.meta.db
        .insertInto('adminium_text_threads')
        .values({ id, phoneHash: hash, keyVersion: 1, appKey, phoneEncrypted: null, phoneMasked: '+1 ••• 101', line: null, recordConnection: null, recordTable: null, recordKey: null, lastAt: T0, lastDirection: 'in', lastKind: 'message', unread: 1, readAt: null, readById: null, readByLabel: null, createdAt: T0, updatedAt: T0 } as never)
        .execute();
    await thread('tth_partner_a', 'shop', 'h'.repeat(64));
    await thread('tth_partner_b', bKey, 'i'.repeat(64));
    const ids = async (who: string) => {
      const listed = await send(who, 'GET', '/texts/threads');
      expect(listed.statusCode, listed.body).toBe(200);
      return (listed.json() as { data: { threads: { id: string }[] } }).data.threads.map((one) => one.id).sort();
    };
    expect(await ids('a')).toEqual(['tth_partner_a']);
    expect(await ids('b')).toEqual(['tth_partner_b']);
    expect(await ids('admin')).toEqual(['tth_partner_a', 'tth_partner_b']);
    // Asking for A's by name opens nothing.
    expect((await send('b', 'GET', '/texts/threads?app=shop')).json()).toMatchObject({ data: { threads: [] } });
  });

  it.skipIf(!available)("a record's text standing names its install, and B's owner never reaches A's record", async () => {
    const customersA = await tableIdOf(h.meta, h.connectionId, 'shop_customers');
    const customersB = await tableIdOf(h.meta, partner.id, 'shop_customers');
    const standing = (who: string, connection: string, table: string) => send(who, 'GET', `/texts/consent?connection=${encodeURIComponent(connection)}&table=${encodeURIComponent(table)}&row=1&column=phone`);
    const own = await standing('b', partner.id, customersB);
    expect(own.statusCode, own.body).toBe(200);
    expect((own.json() as { data: { app: string | null } }).data.app).toBe(bKey);
    const ownA = await standing('a', h.connectionId, customersA);
    expect(ownA.statusCode, ownA.body).toBe(200);
    expect((ownA.json() as { data: { app: string | null } }).data.app).toBe('shop');
    expect((await standing('b', h.connectionId, customersA)).statusCode).toBe(404);
    // Nor A's connected accounts: the same row, refused as missing.
    expect((await send('b', 'GET', `/connected-accounts?connection=${encodeURIComponent(h.connectionId)}&table=${encodeURIComponent(customersA)}&row=1`)).statusCode).toBe(404);
  });

  it.skipIf(!available)('the replies switches list each install by its own key and name', async () => {
    const replies = await send('admin', 'GET', '/texts/replies');
    expect(replies.statusCode, replies.body).toBe(200);
    const apps = (replies.json() as { data: { apps: { app: string; name: string }[] } }).data.apps.filter((one) => one.app.startsWith('shop'));
    expect(apps.map((one) => one.app)).toEqual(['shop', bKey]);
    expect(apps[1]!.name).toBe(`Shop · ${bKey.slice('shop~'.length)}`);
  });

  // Last: it uninstalls both.
  it.skipIf(!available)("a server role keeps the app's refund right while one install stays, and loses it with the last", async () => {
    const clerk = await rolesRepo(h.meta).create({ slug: `clerk-${dialect}`, name: 'Clerk' });
    const given = [
      'payments:shop:refund',
      'accounts:shop:connect',
      'accounts:shop:disconnect',
      'texts:shop:read',
      `texts:${bKey}:read`,
      `texts:${bKey}:reply`,
      `people:${bKey}:manage`,
      `leave:${bKey}:report`,
      `legal:${bKey}:edit`,
      `shipping:${bKey}:book`,
    ];
    for (const row of matrixRowsFromGrants(given).rows) await permissionsRepo(h.meta).grant(clerk.id, row.resourceKind, row.resourceRef, row.actions as never);
    const held = async () => [...(await resolveForRoles(h.meta, [(await rolesRepo(h.meta).findBySlug(clerk.slug))!])).grants].sort();
    expect(await held()).toEqual([...given].sort());

    // B goes: what names B goes, and the app's own rights stay for A.
    const b = await h.inject({ method: 'DELETE', url: `/apps/shop?connectionId=${partner.id}`, payload: {} });
    expect(b.statusCode, b.body).toBe(200);
    expect(await held()).toEqual(['accounts:shop:connect', 'accounts:shop:disconnect', 'payments:shop:refund', 'texts:shop:read']);

    // A, the last, goes: a later install of the key opens for no role nobody gave it to.
    const a = await h.inject({ method: 'DELETE', url: `/apps/shop?connectionId=${h.connectionId}`, payload: {} });
    expect(a.statusCode, a.body).toBe(200);
    expect(await held()).toEqual([]);
    expect(await permissionsRepo(h.meta).listForRole(clerk.id)).toEqual([]);
  });
});

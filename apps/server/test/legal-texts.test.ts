// SPDX-License-Identifier: AGPL-3.0-only
/**
 * LEGAL TEXTS PER INSTALL, on SQLite, Postgres and MySQL app databases.
 *
 * One server runs the same shop twice, each on its own database: the bare
 * install (`shop`, partner A) and a later one (`shop~<slug>`, partner B).
 * Each owner's role carries `legal:@:edit`. What holds:
 *
 *  - a new install starts own and empty: its customers read no texts and the
 *    business its own settings name, never the server's or the other shop's;
 *  - B's owner never reads nor writes A's texts, drafts or business, nor the
 *    server's set; A's public read never shows B's texts, nor B's A's;
 *  - one number per install, every kind in it, gapless; crossing publishes
 *    make one version, never a duplicate;
 *  - the server's legal notice reaches an install only when its owner says
 *    "use this server's text", and every later server publish is copied in;
 *  - the read is open on a surface switched off and on one for signed-in
 *    customers only, while the shop's own entries are not;
 *  - an uninstall keeps the versions and stops serving them;
 *  - the empty needed texts are one engine answer, by the EU switch;
 *  - the pay page's business is the install's own, a partner's never the
 *    server's.
 */
import { randomBytes } from 'node:crypto';

import { LEGAL_SERVER_SCOPE, legalTextsRepo, payableProfilesRepo, publicKeysRepo, rolesRepo, settingsRepo, snapshotsRepo, usersRepo } from '@adminium/meta';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { decryptSecret, encryptSecret } from '../src/config/secrets.js';
import { runIntrospection } from '../src/connections/introspect.js';
import { seedBuiltinEmailTemplates } from '../src/email/builtins.js';
import { emailSecretKey } from '../src/email/config.js';
import { emailEnvelopeKey } from '../src/email/send.js';
import { grantKeyOf, installRoleSlug } from '../src/installs/resolve.js';
import { shownSet } from '../src/legal/store.js';
import { sendPayLinkEmail } from '../src/payments/emails.js';
import { linkSealFromSecret, mintLink, payUrl } from '../src/payments/links.js';
import { businessName } from '../src/privacy/business.js';
import { resolveForRoles } from '../src/rbac/resolver.js';
import { addOnHarness, type Dialect, type Harness } from './app-add-ons.helpers.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

type Doc = Record<string, unknown>;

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
  compatibility: { minAdminiumVersion: '0.3.86' },
  requiredSchema: {
    prefixed: true,
    tables: [
      {
        ref: 'settings',
        columns: [
          { ref: 'id', type: 'int', role: 'pk' },
          { ref: 'shop_name', type: 'text', maxLength: 120, nullable: true },
          { ref: 'street', type: 'text', maxLength: 120, nullable: true },
          { ref: 'city', type: 'text', maxLength: 120, nullable: true },
          { ref: 'shop_email', type: 'text', maxLength: 120, nullable: true },
          { ref: 'eu_on', type: 'bool', nullable: true },
        ],
      },
      { ref: 'products', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'title', type: 'text', maxLength: 120, nullable: true }] },
    ],
  },
  pages: [{ ref: 'shop-products', template: 'page-crud', title: { key: 't', fallback: 'Products' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'products' } }],
  frontends: [
    { side: 'staff', kind: 'spa', entry: 'index.html' },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ],
  publicAccess: [{ table: 'products', methods: ['GET'], select: ['id', 'title'] }],
  legal: {
    kinds: ['legal_notice', 'privacy', 'terms', 'withdrawal_info'],
    whenEu: ['withdrawal_info'],
    eu: { table: 'settings', column: 'eu_on' },
    identity: { table: 'settings', name: 'shop_name', address: ['street', 'city'], email: 'shop_email' },
  },
  roles: [{ key: 'owner', name: 'Owner', permissions: ['app:@:staff', 'table:@products:read', 'legal:@:edit'] }],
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

interface LegalRead {
  version: number | null;
  texts: Record<string, { body: string; source: 'own' | 'server'; language?: string }>;
  identity: { name?: string; address?: string; email?: string } | null;
}

describe.each(LEGS)('legal texts per install — %s', (dialect, available) => {
  let h: Harness;
  let served: Served;
  let partner: { id: string; drop: () => Promise<void> };
  let aId: string;
  let bId: string;
  let bKey: string;
  let aPublicKey: string;
  let bPublicKey: string;
  const cookies = new Map<string, string>();
  let at = 0;

  const signIn = async (who: string, slug: string): Promise<string> => {
    const member = await usersRepo(h.meta).create({ email: `${who}@staff.dev`, name: who, passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(member.id, (await rolesRepo(h.meta).findBySlug(slug))!.id);
    at += 1;
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.8.0.${String(at)}`, payload: { email: `${who}@staff.dev`, password: ADMIN_PASSWORD } });
    expect(login.statusCode, login.body).toBe(200);
    return sessionCookie(login.headers['set-cookie']);
  };
  /** A staff request; A's owner names A's install as A's own screens do (the key alone names neither of two installs). */
  const send = (who: string, method: string, url: string, payload?: Doc, headers?: Record<string, string>) =>
    served.composed.app.inject({
      method: method as 'GET',
      url: `/api/v1${url}`,
      headers: { cookie: cookies.get(who)!, ...(headers ?? (who === 'a' ? { 'x-adminium-install': aId } : {})) },
      ...(payload === undefined ? {} : { payload }),
    });
  const ok = async (who: string, method: string, url: string, payload?: Doc, headers?: Record<string, string>) => {
    const res = await send(who, method, url, payload, headers);
    expect(res.statusCode, `${method} ${url}: ${res.body}`).toBe(200);
    return (res.json() as { data: Doc }).data;
  };
  const onB = async (statement: string) => {
    const { db } = await h.manager.data(partner.id);
    return (await sql.raw<Record<string, unknown>>(statement).execute(db as never)).rows;
  };
  let ip = 0;
  /** The public legal read through one install's own customer key. */
  const publicRead = async (keyId: string, extra: Record<string, string> = {}, path = '/legal') => {
    await served.useKey(keyId);
    ip += 1;
    return served.composed.app.inject({ method: 'GET', url: `/api/v1/public${path}`, remoteAddress: `10.9.0.${String(ip)}`, headers: served.headers(undefined, extra) });
  };
  const legalOf = async (keyId: string, extra: Record<string, string> = {}): Promise<LegalRead> => {
    const res = await publicRead(keyId, extra);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    return (res.json() as { data: LegalRead }).data;
  };

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    partner = await anotherDatabase(h, dialect);
    await h.stageApp(shop(), { 'customer/index.html': '<!doctype html><html><body data-side="customer"></body></html>' });
    const a = await h.install('shop', '1.0.0');
    expect(a.statusCode, a.body).toBe(200);
    const b = await h.install('shop', '1.0.0', { connectionId: partner.id });
    expect(b.statusCode, b.body).toBe(200);
    const installs = (await h.meta.db.selectFrom('adminium_manifests').select(['id', 'manifestKey', 'instanceSlug', 'connectionId']).where('manifestKey', '=', 'shop').execute()).sort((x, y) => x.instanceSlug.localeCompare(y.instanceSlug));
    aId = installs[0]!.id;
    bId = installs[1]!.id;
    bKey = grantKeyOf(installs[1]!);
    expect(bKey).toMatch(/^shop~/);
    const keyOf = async (installId: string) => (await publicKeysRepo(h.meta).listManagedBy('shop', installId)).find((key) => key.purpose === 'customer' && key.revokedAt === null)!.id;
    aPublicKey = await keyOf(aId);
    bPublicKey = await keyOf(bId);
    expect(aPublicKey).not.toBe(bPublicKey);

    await h.rows(`INSERT INTO shop_settings (id, shop_name, street, city, shop_email, eu_on) VALUES (1, 'Kestrel Cycles', 'Hauptstr. 1', '10115 Berlin', 'hi@kestrel.example', ${dialect === 'postgres' ? 'false' : '0'})`);
    await onB(`INSERT INTO shop_settings (id, shop_name, street, city, shop_email, eu_on) VALUES (1, 'Oaktide Tea', 'Marktplatz 2', '20095 Hamburg', 'hello@oaktide.example', ${dialect === 'postgres' ? 'true' : '1'})`);

    const settings = settingsRepo(h.meta);
    await settings.set('privacy.businessName', 'Host Server GmbH');
    await settings.set('surfaces.apps', { shop: { customerSurfaces: [{ id: 'members', name: 'Members', audience: 'signed-in' }, { id: 'shut', name: 'Shut', off: true }] } });
    await settings.set('surfaces.domains', {
      'shop.example': { appKey: 'shop', side: 'customer' },
      'members.example': { appKey: 'shop', side: 'customer', surface: 'members' },
      'shut.example': { appKey: 'shop', side: 'customer', surface: 'shut' },
    });

    served = await servePublic(h as never, aPublicKey, { ADMINIUM_DATA_DIR: h.dataDir });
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

  const bHeaders = () => ({ 'x-adminium-install': bId });

  it.skipIf(!available)("gives each owner their own install's grant, and no one's server set", async () => {
    const role = (await rolesRepo(h.meta).findBySlug(installRoleSlug('shop', 'owner', bKey.slice('shop~'.length))))!;
    const grants = [...(await resolveForRoles(h.meta, [role])).grants];
    expect(grants).toContain(`legal:${bKey}:edit`);
    expect(grants).not.toContain('legal:shop:edit');
    expect(grants.filter((grant) => grant.startsWith('system:'))).toEqual([]);
  });

  it.skipIf(!available)('starts each install own and empty: no texts, the business its own settings name', async () => {
    const a = await legalOf(aPublicKey);
    expect(a).toEqual({ version: null, publishedAt: null, texts: {}, identity: { name: 'Kestrel Cycles', address: 'Hauptstr. 1\n10115 Berlin', email: 'hi@kestrel.example' } });
    const b = await legalOf(bPublicKey);
    expect(b.version).toBeNull();
    expect(b.identity?.name).toBe('Oaktide Tea');
    // The empty needed texts: A sells outside the EU (no withdrawal information needed), B inside.
    const needsA = await ok('a', 'GET', '/legal/needs');
    expect(needsA['installs']).toEqual([{ scope: aId, key: 'shop', address: 'shop', name: 'Shop', number: null, eu: false, missing: ['legal_notice', 'privacy', 'terms'], identityMissing: false, importFailed: false }]);
    const needsB = await ok('b', 'GET', '/legal/needs');
    expect((needsB['installs'] as Doc[]).map((one) => [one['scope'], one['missing'], one['eu']])).toEqual([[bId, ['legal_notice', 'privacy', 'terms', 'withdrawal_info'], true]]);
  });

  it.skipIf(!available)("keeps B's owner out of A's texts, business and the server's set", async () => {
    // The key alone names neither install: B's owner is asked which, and told only of their own.
    const ambiguous = await send('b', 'GET', '/legal/apps/shop');
    expect(ambiguous.statusCode).toBe(409);
    expect(ambiguous.body).toContain(bId);
    expect(ambiguous.body).not.toContain(aId);
    // A's install named: B's owner is refused, and learns nothing.
    for (const [method, url, payload] of [
      ['GET', '/legal/apps/shop', undefined],
      ['PUT', '/legal/apps/shop/drafts/terms', { body: 'Hijacked terms' }],
      ['POST', '/legal/apps/shop/publish', {}],
      ['GET', '/legal/apps/shop/identity', undefined],
      ['PUT', '/legal/apps/shop/identity', { name: 'Not Kestrel' }],
      ['PUT', '/legal/apps/shop/follow/legal_notice', { follows: true }],
      ['GET', '/legal/server', undefined],
      ['PUT', '/legal/server/drafts/legal_notice', { body: 'Hijacked notice' }],
      ['POST', '/legal/server/publish', {}],
    ] as const) {
      const res = await send('b', method, url, payload as Doc | undefined, { 'x-adminium-install': aId });
      expect(res.statusCode, `${method} ${url}`).toBe(403);
      expect(res.body).not.toContain('Kestrel');
    }
    // Naming A's install by header or database opens nothing either.
    expect((await send('b', 'GET', `/legal/apps/shop?connectionId=${encodeURIComponent(h.connectionId)}`, undefined, {})).statusCode).toBe(403);
    // …and A's owner none of B's.
    expect((await send('a', 'GET', `/legal/apps/${bKey}`, undefined, {})).statusCode).toBe(403);
    // Each lists only their own install; the server's set is the admin's.
    const matrixB = await ok('b', 'GET', '/legal');
    expect(matrixB['server']).toBeUndefined();
    expect((matrixB['installs'] as Doc[]).map((one) => one['scope'])).toEqual([bId]);
    const matrixAdmin = await ok('admin', 'GET', '/legal');
    expect(matrixAdmin['server']).toBeDefined();
    expect((matrixAdmin['installs'] as Doc[]).map((one) => one['scope'])).toEqual([aId, bId]);
    expect(await legalTextsRepo(h.meta).drafts(aId)).toEqual([]);
  });

  it.skipIf(!available)('publishes one number per install, every kind in it, and never shows one install the other\'s', async () => {
    await ok('a', 'PUT', '/legal/apps/shop/drafts/terms', { body: '# Terms\nKestrel terms 1' });
    await ok('a', 'PUT', '/legal/apps/shop/drafts/privacy', { body: 'Kestrel privacy' });
    const shown = await ok('a', 'GET', '/legal/apps/shop');
    expect(shown).toMatchObject({ number: null, next: 1, reads: true, key: 'shop', address: 'shop' });
    expect((await ok('a', 'POST', '/legal/apps/shop/publish', { expect: 1 }))['number']).toBe(1);
    // A publish whose number moved is refused, and so is one with nothing new.
    const moved = await send('a', 'POST', '/legal/apps/shop/publish', { expect: 1 });
    expect(moved.statusCode).toBe(409);
    expect((moved.json() as { error: { code: string } }).error.code).toBe('LEGAL_VERSION_MOVED');
    const same = await send('a', 'POST', '/legal/apps/shop/publish', {});
    expect((same.json() as { error: { code: string } }).error.code).toBe('LEGAL_NOTHING_TO_PUBLISH');
    // One kind changes; the version holds every kind, at the next number.
    await ok('a', 'PUT', '/legal/apps/shop/drafts/terms', { body: '# Terms\nKestrel terms 2' });
    expect((await ok('a', 'POST', '/legal/apps/shop/publish', { expect: 2 }))['number']).toBe(2);
    const a = await legalOf(aPublicKey);
    expect(a.version).toBe(2);
    // A text written with no language is read as the server's own (`locale.default`, `en_US` → `en-US`).
    expect(a.texts).toEqual({ privacy: { body: 'Kestrel privacy', source: 'own', language: 'en-US' }, terms: { body: '# Terms\nKestrel terms 2', source: 'own', language: 'en-US' } });
    // An old version is read by its number, and only the install's own.
    const old = await publicRead(aPublicKey, {}, '/legal/versions/1');
    expect(old.statusCode, old.body).toBe(200);
    expect((old.json() as { data: LegalRead }).data.texts['terms']?.body).toBe('# Terms\nKestrel terms 1');
    expect((await publicRead(aPublicKey, {}, '/legal/versions/3')).statusCode).toBe(404);
    // B's customers read nothing of A's, by either door.
    await ok('b', 'PUT', `/legal/apps/${bKey}/drafts/terms`, { body: 'Oaktide terms' });
    expect((await ok('b', 'POST', `/legal/apps/${bKey}/publish`, {}))['number']).toBe(1);
    const b = await legalOf(bPublicKey);
    expect(b).toMatchObject({ version: 1, texts: { terms: { body: 'Oaktide terms', source: 'own' } } });
    expect(JSON.stringify(b)).not.toContain('Kestrel');
    const bOld = await publicRead(bPublicKey, {}, '/legal/versions/2');
    expect(bOld.statusCode).toBe(404);
    expect(JSON.stringify(await legalOf(aPublicKey))).not.toContain('Oaktide');
    // History, newest first.
    const history = (await ok('a', 'GET', '/legal/apps/shop/versions'))['versions'] as Doc[];
    expect(history.map((one) => [one['number'], one['cause'], one['publishedByName']])).toEqual([
      [2, 'publish', 'olga'],
      [1, 'publish', 'olga'],
    ]);
    // Each write and publish is in the activity log, with the install.
    const audited = await h.meta.db.selectFrom('adminium_audit_log').select(['action', 'changes']).where('action', 'like', 'legal.%').execute();
    expect(audited.map((row) => row.action)).toEqual(expect.arrayContaining(['legal.draft.update', 'legal.publish']));
  });

  it.skipIf(!available)('makes one version of publishes that cross, never a duplicate', async () => {
    await ok('a', 'PUT', '/legal/apps/shop/drafts/legal_notice', { body: 'Kestrel notice' });
    const raced = await Promise.all(Array.from({ length: 5 }, () => send('a', 'POST', '/legal/apps/shop/publish', {})));
    const won = raced.filter((res) => res.statusCode === 200);
    expect(won).toHaveLength(1);
    expect((won[0]!.json() as { data: { number: number } }).data.number).toBe(3);
    for (const lost of raced.filter((res) => res.statusCode !== 200)) expect((lost.json() as { error: { code: string } }).error.code).toBe('LEGAL_NOTHING_TO_PUBLISH');
    expect((await legalTextsRepo(h.meta).history(aId)).map((one) => one.number)).toEqual([3, 2, 1]);
  });

  it.skipIf(!available)("takes the server's legal notice only when the owner says so, and every later one with it", async () => {
    await ok('admin', 'PUT', '/legal/server/drafts/legal_notice', { body: 'Server notice 1' });
    // Terms are each app's own: the server keeps none.
    expect((await send('admin', 'PUT', '/legal/server/drafts/terms', { body: 'Server terms' })).statusCode).toBe(422);
    const first = await ok('admin', 'POST', '/legal/server/publish', {});
    expect(first).toEqual({ number: 1, copies: [] });
    // Nobody follows yet: both shops keep their own.
    expect((await legalOf(aPublicKey)).texts['legal_notice']).toEqual({ body: 'Kestrel notice', source: 'own', language: 'en-US' });
    expect((await legalOf(bPublicKey)).texts['legal_notice']).toBeUndefined();
    // B's owner switches it on: B's next version takes the server's text at once.
    const followed = await ok('b', 'PUT', `/legal/apps/${bKey}/follow/legal_notice`, { follows: true });
    expect(followed).toEqual({ kind: 'legal_notice', follows: true, number: 2 });
    expect(await legalOf(bPublicKey)).toMatchObject({ version: 2, texts: { legal_notice: { body: 'Server notice 1', source: 'server' }, terms: { body: 'Oaktide terms', source: 'own' } } });
    // Terms are never the server's.
    expect((await send('b', 'PUT', `/legal/apps/${bKey}/follow/terms`, { follows: true })).statusCode).toBe(422);
    // The server's next publish is copied into B (its own next number), not into A.
    await ok('admin', 'PUT', '/legal/server/drafts/legal_notice', { body: 'Server notice 2' });
    const second = await ok('admin', 'POST', '/legal/server/publish', {});
    expect(second).toEqual({ number: 2, copies: [{ scope: bId, number: 3 }] });
    expect(await legalOf(bPublicKey)).toMatchObject({ version: 3, texts: { legal_notice: { body: 'Server notice 2', source: 'server' }, terms: { body: 'Oaktide terms', source: 'own' } } });
    expect((await legalOf(aPublicKey)).texts['legal_notice']).toEqual({ body: 'Kestrel notice', source: 'own', language: 'en-US' });
    // Studio's cell: "Server's, version 3" (the install's number), and the server's own number beside it.
    const state = await ok('b', 'GET', `/legal/apps/${bKey}`);
    expect(state['number']).toBe(3);
    expect((state['kinds'] as Doc[]).find((one) => one['kind'] === 'legal_notice')).toMatchObject({ source: 'server', fromServerNumber: 2, followsServer: true });
    expect(((await ok('b', 'GET', `/legal/apps/${bKey}/versions`))['versions'] as Doc[])[0]).toMatchObject({ number: 3, cause: 'server' });
    // Switched off: nothing is published, and the draft starts from what B shows.
    expect(await ok('b', 'PUT', `/legal/apps/${bKey}/follow/legal_notice`, { follows: false })).toEqual({ kind: 'legal_notice', follows: false, number: null });
    expect((await legalTextsRepo(h.meta).draft(bId, 'legal_notice'))?.body).toBe('Server notice 2');
    await ok('admin', 'PUT', '/legal/server/drafts/legal_notice', { body: 'Server notice 3' });
    expect(await ok('admin', 'POST', '/legal/server/publish', {})).toEqual({ number: 3, copies: [] });
    expect((await legalOf(bPublicKey)).version).toBe(3);
    // Switching off a text never taken from the server keeps the install's own on its next publish.
    expect(await ok('a', 'PUT', '/legal/apps/shop/follow/legal_notice', { follows: false })).toEqual({ kind: 'legal_notice', follows: false, number: null });
    await ok('a', 'PUT', '/legal/apps/shop/drafts/privacy', { body: 'Kestrel privacy 2' });
    expect((await ok('a', 'POST', '/legal/apps/shop/publish', {}))['number']).toBe(4);
    expect((await legalOf(aPublicKey)).texts).toMatchObject({ legal_notice: { body: 'Kestrel notice', source: 'own' }, privacy: { body: 'Kestrel privacy 2', source: 'own' } });
  });

  it.skipIf(!available)('answers the texts on a surface switched off and on one for signed-in customers, the shop\'s entries not', async () => {
    for (const host of ['shut.example', 'members.example']) {
      const read = await legalOf(aPublicKey, { host });
      expect(read.texts['terms']?.body).toBe('# Terms\nKestrel terms 2');
      ip += 1;
      const records = await served.composed.app.inject({ method: 'GET', url: '/api/v1/public/records/shop_products', remoteAddress: `10.9.1.${String(ip)}`, headers: served.headers(undefined, { host }) });
      expect(served.codeOf(records), `${host} ${records.body}`).toBe(host === 'shut.example' ? 'SURFACE_CLOSED' : 'SURFACE_SIGN_IN_REQUIRED');
    }
    // A shut surface still answers its config, so the page can say "closed" beside its legal pages.
    await served.useKey(aPublicKey);
    const config = await served.composed.app.inject({ method: 'GET', url: '/api/v1/public/config', remoteAddress: '10.9.2.1', headers: served.headers(undefined, { host: 'shut.example' }) });
    expect(config.statusCode, config.body).toBe(200);
  });

  it.skipIf(!available)("names the install's own business, and a partner's never the server's", async () => {
    // A's business from its own settings, live; B with none of its own in Studio and a later install: never the server's.
    const dataFor = async (connectionId: string) => (await h.manager.data(connectionId)).db;
    expect(await businessName(h.meta, { installId: aId, identity: { dataFor } })).toBe('Kestrel Cycles');
    expect(await businessName(h.meta, { installId: bId, identity: { dataFor } })).toBe('Oaktide Tea');
    // Without the live read, A (the server's own business) falls back to the server; B to nothing of the server's.
    expect(await businessName(h.meta, { installId: aId })).toBe('Host Server GmbH');
    expect(await businessName(h.meta, { installId: bId })).not.toBe('Host Server GmbH');
    // A's pay link mail speaks with the name A's pay page shows: its own settings, read live by the same reader.
    await seedBuiltinEmailTemplates(h.meta, Date.now());
    await settingsRepo(h.meta).set('email.smtp', { host: '127.0.0.1', port: 9, user: 'postmaster', passEncrypted: encryptSecret('not-a-real-password', emailSecretKey(TEST_SECRET)), from: 'Shop <no-reply@shop.test>', secure: false }, { updatedBy: null });
    const snapshot = await snapshotsRepo(h.meta).latest(h.connectionId);
    const products = (snapshot!.schema as { tables: { id: string; name: string }[] }).tables.find((table) => table.name === 'shop_products')!.id;
    await payableProfilesRepo(h.meta).create({ connectionId: h.connectionId, tableName: products, mapping: { kind: 'shape' } as never, ownerApp: 'shop', createdBy: null });
    const ref = { kind: 'profile' as const, connectionId: h.connectionId, tableName: products, rowKey: '7' };
    const payable = { ref, label: 'P-7', dueDate: null, currency: 'EUR', total: '12.00', due: '12.00', refusal: null, manualOnly: false, customerEmail: 'kim@example.com', customerCountry: 'DE', status: null, recordInto: { kind: 'kept' } } as never;
    const subjectOf = async (identity: { dataFor: typeof dataFor } | undefined) => {
      const { link, token } = await mintLink(h.meta, linkSealFromSecret(TEST_SECRET), { payable: ref, mode: 'live', createdBy: null });
      const outcome = await sendPayLinkEmail({ meta: h.meta, sources: {} as never, secret: TEST_SECRET, identity }, { link, url: payUrl('https://pay.kestrel.example', token), payable });
      expect(outcome).toMatchObject({ sent: true });
      const job = await h.meta.db.selectFrom('adminium_jobs').select('payload').where('id', '=', (outcome as { jobId: string }).jobId).executeTakeFirstOrThrow();
      const sealed = (typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload) as { envelope: string };
      return (JSON.parse(decryptSecret(sealed.envelope, emailEnvelopeKey(TEST_SECRET))) as { subject: string }).subject;
    };
    expect(await subjectOf({ dataFor })).toBe(`Your pay link for P-7 from ${await businessName(h.meta, { installId: aId, identity: { dataFor } })}`);
    expect(await subjectOf({ dataFor })).toContain('Kestrel Cycles');
    // The reader left out, the mail falls back as the name does without it: what the fix keeps from happening in compose.
    expect(await subjectOf(undefined)).toContain('Host Server GmbH');
    // Written in Studio, the business wins over the app's settings, for its own install alone.
    const written = await ok('b', 'PUT', `/legal/apps/${bKey}/identity`, { name: 'Oaktide Tea GmbH', address: 'Marktplatz 2\n20095 Hamburg', email: 'legal@oaktide.example', profession: { chamber: 'IHK Hamburg', rulesUrl: '' } });
    expect(written).toMatchObject({ source: 'studio', identity: { name: 'Oaktide Tea GmbH', profession: { chamber: 'IHK Hamburg' } } });
    expect((await legalOf(bPublicKey)).identity?.name).toBe('Oaktide Tea GmbH');
    expect((await legalOf(aPublicKey)).identity?.name).toBe('Kestrel Cycles');
    expect(await businessName(h.meta, { installId: bId })).toBe('Oaktide Tea GmbH');
    expect(await businessName(h.meta)).toBe('Host Server GmbH');
    // An empty name gives the app's own settings the word again.
    expect(await ok('b', 'PUT', `/legal/apps/${bKey}/identity`, { name: '' })).toMatchObject({ source: 'app', written: null, identity: { name: 'Oaktide Tea' } });
  });

  it.skipIf(!available)("says each text's language: the one it was written in, else the server's; a language alone is a new version", async () => {
    // A's owner says the privacy notice is German (any casing; kept canonical), with the text as it was.
    const before = await ok('a', 'GET', '/legal/apps/shop');
    const privacy = (before['kinds'] as Doc[]).find((one) => one['kind'] === 'privacy')!;
    const saved = await ok('a', 'PUT', '/legal/apps/shop/drafts/privacy', { body: String(privacy['published']), language: 'de-de' });
    expect(saved['language']).toBe('de-DE');
    const drafted = await ok('a', 'GET', '/legal/apps/shop');
    expect((drafted['kinds'] as Doc[]).find((one) => one['kind'] === 'privacy')).toMatchObject({ language: 'de-DE', publishedLanguage: null, changed: true });
    // Only the language changed, and that is a version: the text's page says another language now.
    const next = Number(before['next']);
    expect((await ok('a', 'POST', '/legal/apps/shop/publish', { expect: next }))['number']).toBe(next);
    const read = await legalOf(aPublicKey);
    expect(read.texts['privacy']).toMatchObject({ language: 'de-DE' });
    expect(read.texts['terms']).toMatchObject({ language: 'en-US' });
    // A save that names no language keeps the one there; nothing new to publish.
    await ok('a', 'PUT', '/legal/apps/shop/drafts/privacy', { body: String(privacy['published']) });
    expect((await legalTextsRepo(h.meta).draft(aId, 'privacy'))?.language).toBe('de-DE');
    expect(((await send('a', 'POST', '/legal/apps/shop/publish', {})).json() as { error: { code: string } }).error.code).toBe('LEGAL_NOTHING_TO_PUBLISH');
    // A text with no language of its own follows the server's language; one with its own keeps it.
    await settingsRepo(h.meta).set('locale.default', 'fr_FR');
    expect((await legalOf(aPublicKey)).texts).toMatchObject({ privacy: { language: 'de-DE' }, terms: { language: 'fr-FR' } });
    await settingsRepo(h.meta).set('locale.default', 'en_US');
    // The version a customer read before keeps the language it was published with.
    const old = await publicRead(aPublicKey, {}, `/legal/versions/${String(next - 1)}`);
    expect((old.json() as { data: LegalRead }).data.texts['privacy']).toMatchObject({ language: 'en-US' });
    // Studio's version view says it too.
    const version = await ok('a', 'GET', `/legal/apps/shop/versions/${String(next)}`);
    expect((version['texts'] as Doc[]).find((one) => one['kind'] === 'privacy')).toMatchObject({ language: 'de-DE' });
    // Not a language: refused, the draft untouched.
    const bad = await send('a', 'PUT', '/legal/apps/shop/drafts/privacy', { body: 'x', language: 'not a language!' });
    expect(bad.statusCode, bad.body).toBe(422);
    expect((await legalTextsRepo(h.meta).draft(aId, 'privacy'))?.body).toBe(String(privacy['published']));
    // The server's text carries its language into every install that follows it; B never sees A's.
    await ok('b', 'PUT', `/legal/apps/${bKey}/follow/legal_notice`, { follows: true });
    await ok('admin', 'PUT', '/legal/server/drafts/legal_notice', { body: 'Server notice 3', language: 'da-DK' });
    const third = await ok('admin', 'POST', '/legal/server/publish', {});
    expect(third['copies']).toEqual([{ scope: bId, number: expect.any(Number) }]);
    const b = await legalOf(bPublicKey);
    expect(b.texts['legal_notice']).toMatchObject({ body: 'Server notice 3', source: 'server', language: 'da-DK' });
    expect(b.texts['terms']).toMatchObject({ language: 'en-US' });
    expect((await legalOf(aPublicKey)).texts['legal_notice']).toMatchObject({ language: 'en-US' });
  });

  it.skipIf(!available)('keeps an uninstalled install\'s versions and stops serving them', async () => {
    const before = await legalTextsRepo(h.meta).history(bId);
    expect(before.length).toBeGreaterThan(0);
    const gone = await h.inject({ method: 'DELETE', url: '/apps/shop', headers: bHeaders(), payload: {} });
    expect(gone.statusCode, gone.body).toBe(200);
    // Kept: the scope with its app key and address, and every version whole.
    expect(await legalTextsRepo(h.meta).source(bId)).toMatchObject({ scope: bId, installId: null, appKey: 'shop', address: bKey });
    expect((await legalTextsRepo(h.meta).history(bId)).map((one) => one.number)).toEqual(before.map((one) => one.number));
    // Never served again: not for the install, not through its key.
    expect(await shownSet(h.meta, bId)).toBeNull();
    const read = await publicRead(bPublicKey);
    if (read.statusCode === 200) expect((read.json() as { data: LegalRead }).data).toMatchObject({ version: null, texts: {} });
    else expect(read.statusCode).toBe(401);
    // No longer listed; A untouched, and the server set no longer copies into it.
    expect(((await ok('admin', 'GET', '/legal'))['installs'] as Doc[]).map((one) => one['scope'])).toEqual([aId]);
    expect(await legalTextsRepo(h.meta).followers('legal_notice')).toEqual([]);
    expect((await legalTextsRepo(h.meta).latest(LEGAL_SERVER_SCOPE))?.number).toBe(4);
  });
});

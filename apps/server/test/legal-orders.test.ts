// SPDX-License-Identifier: MIT
/**
 * THE LEGAL TEXTS AN ORDER WAS PLACED UNDER, on SQLite, Postgres and MySQL
 * app databases.
 *
 * One server runs the same shop twice, each on its own database: partner A
 * (the bare install) and partner B (a later one). Both start on 1.0.0, which
 * keeps its terms and privacy notice in settings columns; A is updated to
 * 1.1.0, which keeps them in Adminium (`legal`, with an import of the old
 * columns), takes the version an order was placed under (`legalVersion`),
 * caps its order mail per day and makes that mail carry the terms. What
 * holds:
 *
 *  - the update copies A's settings texts in as version 1, once: run again
 *    it changes nothing; an empty text is never published;
 *  - A's config says where a version goes; B, still on 1.0.0, is told
 *    nothing and keeps taking orders without one;
 *  - A's order takes A's newest version (or the one it replaced, for two
 *    hours), never B's, never an unknown one; one that sends none takes the
 *    newest, marked assumed; staff orders take the newest unstamped; the
 *    column is never changed afterwards;
 *  - the order mail prints the order's own version, never today's, and an
 *    operator's edited copy still carries the terms;
 *  - past the daily cap the mail waits, held, until staff release it;
 *  - B's update, after B's owner published and edited a draft in Studio,
 *    keeps the owner's draft and takes the old texts as drafts only;
 *  - a Maker-shaped table of versions is copied with its numbers and dates.
 */
import { randomBytes } from 'node:crypto';

import { documentSequencesRepo, emailTemplatesRepo, legalTextsRepo, outboxDayCountsRepo, publicKeysRepo, rolesRepo, settingsRepo, snapshotsRepo, usersRepo } from '@adminium/meta';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { NEVER_ARCHIVED_TABLES, sanitizeDump } from '../src/archive/policy.js';
import { decryptSecret, encryptSecret } from '../src/config/secrets.js';
import { runIntrospection } from '../src/connections/introspect.js';
import { emailSecretKey } from '../src/email/config.js';
import { emailEnvelopeKey } from '../src/email/send.js';
import { grantKeyOf, installsOf } from '../src/installs/resolve.js';
import { importLegalTexts, importingInstall } from '../src/legal/import.js';
import { DAILY_CAP_SENTENCE } from '../src/outbox/producers.js';
import { NO_RECORD_HOOKS, createWriteService, type WriteContext } from '../src/crud/write-service.js';
import { withLegalVersions } from '../src/legal/order-version.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { solveProof } from '../src/public-api/proof.js';
import { addOnHarness, type Dialect, type Harness } from './app-add-ons.helpers.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

type Doc = Record<string, unknown>;

const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength = 120) => ({ ref, type: 'text', maxLength, nullable: true });
const long = (ref: string) => ({ ref, type: 'text', nullable: true });

/** The shop: 1.0.0 keeps its texts in settings; 1.1.0 keeps them in Adminium and records them on each order. */
function shop(version: '1.0.0' | '1.1.0'): Doc {
  const next = version === '1.1.0';
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
    version,
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'A shop.' },
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: '0.3.86' },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'settings', columns: [id, text('shop_name'), text('shop_email'), long('terms'), long('privacy')] },
        {
          ref: 'orders',
          columns: [
            id,
            text('email', 254),
            ...(next
              ? [
                  { ref: 'legal_version', type: 'text', maxLength: 36, nullable: true, rules: { legalVersion: { acceptedAt: 'terms_accepted_at', assumed: 'legal_version_assumed' } } },
                  { ref: 'terms_accepted_at', type: 'timestamptz', nullable: true },
                  { ref: 'legal_version_assumed', type: 'bool', nullable: true },
                ]
              : []),
          ],
        },
        ...(next
          ? [
              {
                ref: 'mails',
                columns: [
                  id,
                  { ref: 'kind', type: 'enum', enum: ['received'] },
                  { ref: 'status', type: 'enum', enum: ['queued', 'held', 'sent', 'failed', 'skipped'], default: 'queued' },
                  text('to_address', 254),
                  text('error', 200),
                  { ref: 'sent_at', type: 'timestamptz', nullable: true },
                  { ref: 'approved_by', type: 'text', maxLength: 120, nullable: true },
                  { ref: 'order_id', type: 'fk', references: 'orders', nullable: true },
                ],
              },
            ]
          : []),
      ],
    },
    pages: [{ ref: 'shop-orders', template: 'page-crud', title: { key: 't', fallback: 'Orders' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'orders' } }],
    frontends: [
      { side: 'staff', kind: 'spa', entry: 'index.html' },
      { side: 'customer', kind: 'spa', entry: 'index.html' },
    ],
    publicAccess: [{ table: 'orders', methods: ['POST'], humanCheck: true, select: ['id'], writable: next ? ['email', 'legal_version'] : ['email'] }],
    ...(next
      ? {
          legal: {
            kinds: ['legal_notice', 'privacy', 'terms', 'withdrawal_info'],
            identity: { table: 'settings', name: 'shop_name', email: 'shop_email' },
            import: { settings: { table: 'settings', columns: { terms: 'terms', privacy: 'privacy' } } },
          },
          outbox: {
            table: 'mails',
            columns: { kind: 'kind', status: 'status', to: 'to_address', error: 'error', sentAt: 'sent_at', approvedBy: 'approved_by' },
            links: { order: 'order_id' },
            recipient: { via: 'order_id', table: 'orders', email: 'email' },
            settings: { table: 'settings', name: 'shop_name' },
            producers: [{ kind: 'received', link: 'order_id', onCreate: { table: 'orders' }, dailyCap: 3 }],
            kinds: { received: 'shop-received' },
            classes: { received: 'service' },
          },
          emailTemplates: [
            {
              key: 'shop-received',
              name: 'Order received',
              mustCarry: ['terms'],
              locales: {
                'en-US': {
                  subject: 'Order received',
                  blocks: [
                    { block: 'email.text', id: 'thanks', data: { text: 'Thank you for your order.' } },
                    { block: 'email.text', id: 'terms', data: { text: 'TERMS[{{order.legal.terms}}] v{{order.legal.version}}' }, showWhen: { var: 'order.legal.terms' } },
                  ],
                },
              },
            },
          ],
        }
      : {}),
    roles: [{ key: 'owner', name: 'Owner', permissions: ['app:@:staff', 'table:@orders:read', ...(next ? ['legal:@:edit'] : [])] }],
  };
}

/** A Maker-shaped studio: 1.0.0 keeps numbered, locked versions of its own; 1.1.0 hands them to Adminium. */
function studio(version: '1.0.0' | '1.1.0'): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'studio',
    name: 'Studio',
    version,
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'A studio.' },
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: '0.3.86' },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'settings', columns: [id, text('name')] },
        {
          ref: 'legal_versions',
          columns: [id, { ref: 'version', type: 'int', nullable: true }, long('legal_notice'), long('terms'), long('privacy'), long('withdrawal_info'), { ref: 'published_at', type: 'timestamptz', nullable: true }, text('published_by', 80)],
        },
      ],
    },
    pages: [{ ref: 'studio-versions', template: 'page-crud', title: { key: 't', fallback: 'Versions' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'legal_versions' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
    ...(version === '1.1.0'
      ? {
          legal: {
            kinds: ['legal_notice', 'privacy', 'terms', 'withdrawal_info'],
            import: {
              versions: {
                table: 'legal_versions',
                number: 'version',
                publishedAt: 'published_at',
                publishedBy: 'published_by',
                columns: { legal_notice: 'legal_notice', terms: 'terms', privacy: 'privacy', withdrawal_info: 'withdrawal_info' },
              },
            },
          },
        }
      : {}),
  };
}

/**
 * An app whose table of versions arrives with the version that hands its
 * texts to Adminium: 0.9.0 has none; 1.0.0 brings it, with its first row as
 * a starting row (`seeds`) or empty (`seeded: false`); 1.0.1 changes nothing.
 */
function atelier(key: string, version: '0.9.0' | '1.0.0' | '1.0.1', seeded: boolean): Doc {
  const versions = version !== '0.9.0';
  return {
    kind: 'app',
    manifestVersion: 1,
    key,
    name: 'Atelier',
    version,
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'An atelier.' },
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: '0.3.86' },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'settings', columns: [id, text('name')] },
        ...(versions
          ? [{ ref: 'legal_versions', columns: [id, { ref: 'version', type: 'int', nullable: true }, long('terms'), long('privacy'), { ref: 'published_at', type: 'timestamptz', nullable: true }, text('published_by', 80)] }]
          : []),
      ],
    },
    pages: [{ ref: `${key}-settings`, template: 'page-crud', title: { key: 't', fallback: 'Settings' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'settings' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
    ...(versions
      ? {
          legal: {
            kinds: ['privacy', 'terms'],
            import: { versions: { table: 'legal_versions', number: 'version', publishedAt: 'published_at', publishedBy: 'published_by', columns: { terms: 'terms', privacy: 'privacy' } } },
          },
          ...(seeded ? { seeds: [{ table: 'legal_versions', rows: [{ id: 1, version: 1, terms: 'Atelier terms one', privacy: 'Atelier privacy one', published_at: '2026-03-02T10:00:00.000Z', published_by: 'Ada' }] }] } : {}),
        }
      : {}),
  };
}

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

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

describe.each(LEGS)('the legal texts an order was placed under — %s', (dialect, available) => {
  let h: Harness;
  let served: Served;
  let partner: { id: string; drop: () => Promise<void> };
  let aId: string;
  let bId: string;
  let bKey: string;
  let bSlug: string;
  let aPublicKey: string;
  let bPublicKey: string;
  const cookies = new Map<string, string>();
  let at = 0;
  let ip = 0;

  const signIn = async (who: string, slug: string): Promise<string> => {
    const member = await usersRepo(h.meta).create({ email: `${who}@staff.dev`, name: who, passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(member.id, (await rolesRepo(h.meta).findBySlug(slug))!.id);
    at += 1;
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.8.1.${String(at)}`, payload: { email: `${who}@staff.dev`, password: ADMIN_PASSWORD } });
    expect(login.statusCode, login.body).toBe(200);
    return sessionCookie(login.headers['set-cookie']);
  };
  const staff = (who: string, method: string, url: string, payload?: Doc, headers: Record<string, string> = {}) =>
    served.composed.app.inject({ method: method as 'GET', url: `/api/v1${url}`, headers: { cookie: cookies.get(who)!, ...headers }, ...(payload === undefined ? {} : { payload }) });
  const onB = async (statement: string) => {
    const { db } = await h.manager.data(partner.id);
    return (await sql.raw<Record<string, unknown>>(statement).execute(db as never)).rows;
  };
  /** A customer's order through one install's own key, with the human check solved. */
  const order = async (keyId: string, values: Doc) => {
    await served.useKey(keyId);
    ip += 1;
    const address = `10.9.${String((ip >> 8) & 255)}.${String(ip & 255)}`;
    const challenge = await served.composed.app.inject({ method: 'GET', url: '/api/v1/public/challenge?purpose=write', remoteAddress: address, headers: served.headers() });
    const c = (challenge.json() as { data: { id: string; salt: string; difficulty: number } }).data;
    return served.composed.app.inject({
      method: 'POST',
      url: '/api/v1/public/records/shop_orders',
      remoteAddress: address,
      headers: served.headers(undefined, { 'x-adminium-proof': `${c.id}.${solveProof(c.salt, c.difficulty)}` }),
      payload: { values },
    });
  };
  const codeOf = (res: { json: () => unknown }) => (res.json() as { error?: { code: string; details?: Doc; params?: Doc } }).error;
  const orderRow = async (orderId: unknown) => (await h.rows(`SELECT legal_version, terms_accepted_at, legal_version_assumed FROM shop_orders WHERE id = ${String(orderId)}`))[0]!;
  const createdId = (res: { json: () => unknown }) => (res.json() as { data: { id: unknown } }).data.id;
  const tableId = async (connectionId: string, name: string) => {
    const snapshot = await snapshotsRepo(h.meta).latest(connectionId);
    const tables = (snapshot!.schema as { tables: { id: string; name: string }[] }).tables;
    return tables.find((table) => table.name === name)!.id;
  };
  const versionsOf = async (scope: string) => (await legalTextsRepo(h.meta).history(scope)).map((one) => [one.number, one.cause]);
  /** Every mail the composed server queued since the last ask, opened. */
  const seenMail = new Set<string>();
  const mails = async () => {
    const rows = await h.meta.db.selectFrom('adminium_jobs').select(['id', 'payload']).where('kind', '=', 'email.send').orderBy('createdAt', 'asc').execute();
    const out: { to: string; subject: string; html: string; text: string }[] = [];
    for (const row of rows) {
      if (seenMail.has(row.id)) continue;
      seenMail.add(row.id);
      const payload = (typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload) as { envelope: string };
      out.push(JSON.parse(decryptSecret(payload.envelope, emailEnvelopeKey(TEST_SECRET))) as { to: string; subject: string; html: string; text: string });
    }
    return out;
  };
  /** The mail rows of an order, once its producer has run. */
  const mailOf = async (orderId: unknown) => {
    for (let tries = 0; tries < 40; tries += 1) {
      const rows = await h.rows(`SELECT id, status, error FROM shop_mails WHERE order_id = ${String(orderId)}`);
      if (rows.length > 0) return rows[0]!;
      await settle();
    }
    throw new Error(`no mail was queued for order ${String(orderId)}`);
  };

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    partner = await anotherDatabase(h, dialect);
    const customer = { 'customer/index.html': '<!doctype html><html><body data-side="customer"></body></html>' };
    await h.stageApp(shop('1.0.0'), customer);
    const a = await h.install('shop', '1.0.0');
    expect(a.statusCode, a.body).toBe(200);
    const b = await h.install('shop', '1.0.0', { connectionId: partner.id });
    expect(b.statusCode, b.body).toBe(200);
    const installs = (await h.meta.db.selectFrom('adminium_manifests').select(['id', 'manifestKey', 'instanceSlug', 'connectionId']).where('manifestKey', '=', 'shop').execute()).sort((x, y) => x.instanceSlug.localeCompare(y.instanceSlug));
    aId = installs[0]!.id;
    bId = installs[1]!.id;
    bKey = grantKeyOf(installs[1]!);
    bSlug = installs[1]!.instanceSlug;
    const keyOf = async (installId: string) => (await publicKeysRepo(h.meta).listManagedBy('shop', installId)).find((key) => key.purpose === 'customer' && key.revokedAt === null)!.id;
    aPublicKey = await keyOf(aId);
    bPublicKey = await keyOf(bId);

    // A's settings hold terms and an empty privacy notice; B's both.
    await h.rows(`INSERT INTO shop_settings (id, shop_name, shop_email, terms, privacy) VALUES (1, 'Kestrel Cycles', 'hi@kestrel-cycles.dev', 'Kestrel settings terms', '  ')`);
    await onB(`INSERT INTO shop_settings (id, shop_name, shop_email, terms, privacy) VALUES (1, 'Oaktide Tea', 'hello@oaktide-tea.dev', 'Oaktide settings terms', 'Oaktide settings privacy')`);
    await h.rows(`INSERT INTO shop_orders (id, email) VALUES (1000, 'old@kestrel-cycles.dev')`);
    await settingsRepo(h.meta).set('email.smtp', { host: '127.0.0.1', port: 9, user: 'postmaster', passEncrypted: encryptSecret('not-a-real-password', emailSecretKey(TEST_SECRET)), from: 'Shop <no-reply@shop.test>', secure: false }, { updatedBy: null });

    served = await servePublic(h as never, aPublicKey, { ADMINIUM_DATA_DIR: h.dataDir });
    cookies.set('admin', await signIn('pia', 'super-admin'));

    // Partner A alone moves to 1.1.0; B stays on 1.0.0.
    await h.stageApp(shop('1.1.0'), customer);
    const updated = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: { to: '1.1.0', publicAccess: true, roleGrants: true, publicWider: true }, headers: { 'x-adminium-install': aId } });
    expect(updated.statusCode, updated.body).toBe(200);
    expect((await installsOf(h.meta).findById(bId))!.row.version).toBe('1.0.0');
  }, 400_000);
  afterAll(async () => {
    if (!available) return;
    await served?.close();
    await h?.close();
    await partner?.drop();
  });

  it.skipIf(!available)("copies A's settings texts in once, as version 1, an empty one left out", async () => {
    expect(await versionsOf(aId)).toEqual([[1, 'import']]);
    const one = (await legalTextsRepo(h.meta).latest(aId))!;
    expect(one.texts).toEqual([{ kind: 'terms', body: 'Kestrel settings terms', fromServerNumber: null, language: null }]);
    expect(await legalTextsRepo(h.meta).importMarker(aId)).toMatchObject({ state: 'done', outcome: 'published', source: 'settings' });
    // Run again: done is done. With the marker gone (a run that failed after writing): nothing twice.
    const install = importingInstall((await installsOf(h.meta).findById(aId))!.row, shop('1.1.0') as never, 'shop');
    const deps = { meta: h.meta, data: async (connectionId: string) => (await h.manager.data(connectionId)).db as never };
    expect(await importLegalTexts(deps, install)).toEqual({ state: 'already' });
    await h.meta.db.deleteFrom('adminium_legal_imports').where('installId', '=', aId).execute();
    expect(await importLegalTexts(deps, install)).toMatchObject({ state: 'done', outcome: 'published', made: 0 });
    expect(await versionsOf(aId)).toEqual([[1, 'import']]);
    // B was not updated: nothing of its texts was copied.
    expect(await versionsOf(bId)).toEqual([]);
    // Studio is told how it went.
    const shown = await staff('admin', 'GET', '/legal/apps/shop', undefined, { 'x-adminium-install': aId });
    expect((shown.json() as { data: Doc }).data['import']).toMatchObject({ state: 'done', outcome: 'published', versions: 1, error: null });
    expect(((shown.json() as { data: { needs: Doc } }).data.needs)['importFailed']).toBe(false);
  });

  it.skipIf(!available)("tells A's build where a version goes, and B's (still on 1.0.0) nothing", async () => {
    const aConfig = await served.composed.app.inject({ method: 'GET', url: '/apps/shop/customer/surface-config.json' });
    expect(aConfig.statusCode, aConfig.body).toBe(200);
    expect((aConfig.json() as Doc)['legal']).toEqual({ scope: aId, version: 1, legalVersion: { orders: 'legal_version' } });
    const bConfig = await served.composed.app.inject({ method: 'GET', url: `/apps/shop/${bSlug}/customer/surface-config.json` });
    expect(bConfig.statusCode, bConfig.body).toBe(200);
    expect((bConfig.json() as Doc)['legal']).toBeUndefined();
    // The key's own config says the same, by its ref.
    await served.useKey(aPublicKey);
    const aPublic = await served.composed.app.inject({ method: 'GET', url: '/api/v1/public/config', remoteAddress: '10.9.3.1', headers: served.headers() });
    expect((aPublic.json() as { data: Doc }).data['legal']).toEqual({ scope: aId, version: 1, legalVersion: { shop_orders: 'legal_version' } });
    await served.useKey(bPublicKey);
    const bPublic = await served.composed.app.inject({ method: 'GET', url: '/api/v1/public/config', remoteAddress: '10.9.3.2', headers: served.headers() });
    expect((bPublic.json() as { data: Doc }).data['legal']).toBeUndefined();
    // B keeps taking orders as 1.0.0 did; a version sent there is refused, as any column B does not take.
    expect((await order(bPublicKey, { email: 'a@oaktide-tea.dev' })).statusCode).toBe(201);
    const refused = await order(bPublicKey, { email: 'b@oaktide-tea.dev', legal_version: 1 });
    expect(refused.statusCode).toBe(400);
    expect(codeOf(refused)?.code).toBe('PUBLIC_WRITE_REFUSED');
  });

  it.skipIf(!available)("keeps A's own version on A's order, stamped; never B's, never an unknown one", async () => {
    const one = (await legalTextsRepo(h.meta).latest(aId))!;
    const placed = await order(aPublicKey, { email: 'c1@kestrel-cycles.dev', legal_version: 1 });
    expect(placed.statusCode, placed.body).toBe(201);
    const row = await orderRow(createdId(placed));
    expect(row['legal_version']).toBe(one.id);
    expect(row['terms_accepted_at']).not.toBeNull();
    expect([false, 0, '0', null]).toContain(row['legal_version_assumed'] === null ? null : (row['legal_version_assumed'] as unknown));
    // The id itself is taken too, spelled as Adminium spells it.
    const byId = await order(aPublicKey, { email: 'c2@kestrel-cycles.dev', legal_version: one.id.toLowerCase() });
    expect(byId.statusCode, byId.body).toBe(201);
    expect((await orderRow(createdId(byId)))['legal_version']).toBe(one.id);
    // B's own version, published by B's owner: never on A's order.
    const drafted = await staff('admin', 'PUT', `/legal/apps/${bKey}/drafts/terms`, { body: 'Oaktide own terms' }, { 'x-adminium-install': bId });
    expect(drafted.statusCode, drafted.body).toBe(200);
    expect((await staff('admin', 'POST', `/legal/apps/${bKey}/publish`, {}, { 'x-adminium-install': bId })).statusCode).toBe(200);
    const bVersion = (await legalTextsRepo(h.meta).latest(bId))!;
    for (const sent of [bVersion.id, 2, 'lgv_00000000000000000000000000', 'three']) {
      const res = await order(aPublicKey, { email: 'x@kestrel-cycles.dev', legal_version: sent });
      expect(res.statusCode, `${String(sent)}: ${res.body}`).toBe(409);
      expect(codeOf(res)?.code).toBe('LEGAL_VERSION_MOVED');
    }
  });

  it.skipIf(!available)('gives an order that sends no version the newest, marked assumed', async () => {
    const placed = await order(aPublicKey, { email: 'c3@kestrel-cycles.dev' });
    expect(placed.statusCode, placed.body).toBe(201);
    const row = await orderRow(createdId(placed));
    expect(row['legal_version']).toBe((await legalTextsRepo(h.meta).latest(aId))!.id);
    expect(row['terms_accepted_at']).not.toBeNull();
    expect([true, 1, '1']).toContain(row['legal_version_assumed']);
  });

  it.skipIf(!available)('takes the version a publish replaced for two hours, then refuses it', async () => {
    const [one] = [(await legalTextsRepo(h.meta).latest(aId))!];
    expect((await staff('admin', 'PUT', '/legal/apps/shop/drafts/terms', { body: 'Kestrel terms two' }, { 'x-adminium-install': aId })).statusCode).toBe(200);
    expect((await staff('admin', 'POST', '/legal/apps/shop/publish', { expect: 2 }, { 'x-adminium-install': aId })).statusCode).toBe(200);
    const two = (await legalTextsRepo(h.meta).latest(aId))!;
    const open = await order(aPublicKey, { email: 'c4@kestrel-cycles.dev', legal_version: 1 });
    expect(open.statusCode, open.body).toBe(201);
    expect((await orderRow(createdId(open)))['legal_version']).toBe(one.id);
    // Version 2 published three hours ago: a tab that still shows 1 reads the texts again.
    await h.meta.db.updateTable('adminium_legal_versions').set({ publishedAt: Date.now() - 3 * 60 * 60 * 1_000 }).where('id', '=', two.id).execute();
    const stale = await order(aPublicKey, { email: 'c5@kestrel-cycles.dev', legal_version: 1 });
    expect(stale.statusCode).toBe(409);
    expect(codeOf(stale)?.code).toBe('LEGAL_VERSION_MOVED');
    expect(JSON.stringify(stale.json())).toContain('"latest":2');
    expect((await order(aPublicKey, { email: 'c6@kestrel-cycles.dev', legal_version: 2 })).statusCode).toBe(201);
  });

  it.skipIf(!available)("gives a staff order the newest unstamped, and never lets staff change an order's version", async () => {
    const orders = encodeURIComponent(await tableId(h.connectionId, 'shop_orders'));
    const made = await staff('admin', 'POST', `/data/${h.connectionId}/${orders}`, { values: { email: 'phone@kestrel-cycles.dev', terms_accepted_at: '2020-01-01T00:00:00Z' } });
    expect(made.statusCode, made.body).toBe(201);
    const orderId = (made.json() as { data: Doc }).data['id'];
    const row = await orderRow(orderId);
    const two = (await legalTextsRepo(h.meta).latest(aId))!;
    expect(row['legal_version']).toBe(two.id);
    expect(row['terms_accepted_at']).toBeNull();
    const one = (await legalTextsRepo(h.meta).version(aId, 1))!;
    const changed = await staff('admin', 'PATCH', `/data/${h.connectionId}/${orders}/${String(orderId)}`, { values: { legal_version: one.id } });
    expect(changed.statusCode, changed.body).toBe(409);
    expect(codeOf(changed)?.code).toBe('LEGAL_VERSION_FIXED');
    // Saying the same again is no change: by its id, or by the number a page shows.
    const same = await staff('admin', 'PATCH', `/data/${h.connectionId}/${orders}/${String(orderId)}`, { values: { legal_version: two.id, email: 'phone2@kestrel-cycles.dev' } });
    expect(same.statusCode, same.body).toBe(200);
    for (const repeated of [2, '2']) {
      const again = await staff('admin', 'PATCH', `/data/${h.connectionId}/${orders}/${String(orderId)}`, { values: { legal_version: repeated, email: `phone-${String(repeated)}@kestrel-cycles.dev` } });
      expect(again.statusCode, again.body).toBe(200);
    }
    expect((await orderRow(orderId))['legal_version']).toBe(two.id);
    // Another number is another version, even one B also holds as its own 1.
    for (const other of [1, '1', 3]) {
      const refused = await staff('admin', 'PATCH', `/data/${h.connectionId}/${orders}/${String(orderId)}`, { values: { legal_version: other } });
      expect(refused.statusCode, `${String(other)}: ${refused.body}`).toBe(409);
      expect(codeOf(refused)?.code).toBe('LEGAL_VERSION_FIXED');
    }
  });

  it.skipIf(!available)("prints the order's own version in its mail, never today's; nothing for an order with none", async () => {
    // The orders above took today's places under the cap: this one starts the day afresh.
    await h.meta.db.deleteFrom('adminium_outbox_day_counts').execute();
    await mails();
    const placed = await order(aPublicKey, { email: 'mail1@kestrel-cycles.dev', legal_version: 2 });
    expect(placed.statusCode, placed.body).toBe(201);
    const orderId = createdId(placed);
    // Version 3 is published after the order: its mail still reads version 2.
    expect((await staff('admin', 'PUT', '/legal/apps/shop/drafts/terms', { body: 'Kestrel terms three' }, { 'x-adminium-install': aId })).statusCode).toBe(200);
    expect((await staff('admin', 'POST', '/legal/apps/shop/publish', {}, { 'x-adminium-install': aId })).statusCode).toBe(200);
    expect((await mailOf(orderId))['status']).toBe('queued');
    // An order placed before the rule (none recorded), and one that names a version this shop does not hold.
    const bVersion = (await legalTextsRepo(h.meta).latest(bId))!;
    await h.rows(`INSERT INTO shop_orders (id, email, legal_version) VALUES (901, 'none@kestrel-cycles.dev', NULL), (902, 'other@kestrel-cycles.dev', '${bVersion.id}')`);
    await h.rows(`INSERT INTO shop_mails (id, kind, status, order_id) VALUES (901, 'received', 'queued', 901), (902, 'received', 'queued', 902)`);
    await served.composed.app.outboxSender.sendApp('shop', Date.now());
    const sent = await mails();
    const to = (address: string) => sent.find((one) => one.to.includes(address));
    expect(to('mail1@kestrel-cycles.dev')?.text).toContain('TERMS[Kestrel terms two] v2');
    expect(to('mail1@kestrel-cycles.dev')?.text).not.toContain('Kestrel terms three');
    expect(to('none@kestrel-cycles.dev')?.text).not.toContain('TERMS[');
    expect(to('none@kestrel-cycles.dev')?.text).not.toContain('Kestrel terms');
    expect(to('other@kestrel-cycles.dev')?.text).toContain('kept by Kestrel Cycles; ask us for a copy');
    expect(to('other@kestrel-cycles.dev')?.text).not.toContain('Oaktide');
  });

  it.skipIf(!available)("still carries the terms in an operator's edited copy", async () => {
    const templates = emailTemplatesRepo(h.meta);
    const stored = (await templates.findByKeyLocale('shop-received', 'en_US'))!;
    await templates.upsert('shop-received', 'en_US', { ...stored, subject: 'Your order', blocks: [{ block: 'email.text', id: 'thanks', data: { text: 'Cheers from the workshop.' } }] } as never);
    await h.meta.db.deleteFrom('adminium_outbox_day_counts').execute();
    await mails();
    const placed = await order(aPublicKey, { email: 'edited@kestrel-cycles.dev', legal_version: 3 });
    expect(placed.statusCode, placed.body).toBe(201);
    await mailOf(createdId(placed));
    await served.composed.app.outboxSender.sendApp('shop', Date.now());
    const mail = (await mails()).find((one) => one.to.includes('edited@kestrel-cycles.dev'))!;
    expect(mail.subject).toBe('Your order');
    expect(mail.text).toContain('Cheers from the workshop.');
    expect(mail.text).toContain('TERMS[Kestrel terms three] v3');
    // The stored copy is the operator's, as they left it.
    expect(JSON.stringify((await templates.findByKeyLocale('shop-received', 'en_US'))!.blocks)).not.toContain('TERMS');
  });

  it.skipIf(!available)('holds a mail past the daily cap until staff release it; the customer is answered the same', async () => {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    await h.meta.db.deleteFrom('adminium_outbox_day_counts').execute();
    // Fill the day to its cap of 3, then one more.
    let last: unknown;
    for (let n = 0; n <= 3; n += 1) {
      const placed = await order(aPublicKey, { email: `cap${String(n)}@kestrel-cycles.dev`, legal_version: 3 });
      expect(placed.statusCode, placed.body).toBe(201);
      last = createdId(placed);
    }
    const held = await mailOf(last);
    expect(held['status']).toBe('held');
    expect(held['error']).toBe(DAILY_CAP_SENTENCE);
    expect(await outboxDayCountsRepo(h.meta).used(aId, 'received', day)).toBe(3);
    // B's day is B's own: nothing of A's counts there.
    expect(await outboxDayCountsRepo(h.meta).used(bId, 'received', day)).toBe(0);
    await served.composed.app.outboxSender.sendApp('shop', Date.now());
    expect((await mailOf(last))['status']).toBe('held');
    const box = encodeURIComponent(await tableId(h.connectionId, 'shop_mails'));
    const released = await staff('admin', 'PATCH', `/data/${h.connectionId}/${box}/${String(held['id'])}`, { values: { status: 'queued' } });
    expect(released.statusCode, released.body).toBe(200);
    await served.composed.app.outboxSender.sendApp('shop', Date.now());
    expect(await mailOf(last)).toMatchObject({ status: 'sent' });
  });

  it.skipIf(!available)('gives a place under the cap back when the mail could not be written, and no file brings a count back', async () => {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    await h.meta.db.deleteFrom('adminium_outbox_day_counts').execute();
    const counts = outboxDayCountsRepo(h.meta);
    // Two places of three are taken; the mail table refuses every row for a moment.
    await counts.take(aId, 'received', day, 3);
    await counts.take(aId, 'received', day, 3);
    const refuse =
      dialect === 'sqlite'
        ? ["CREATE TRIGGER shop_mails_refuse BEFORE INSERT ON shop_mails BEGIN SELECT RAISE(ABORT, 'refused'); END"]
        : dialect === 'postgres'
          ? ["CREATE FUNCTION shop_mails_refuse() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'refused'; END $$", 'CREATE TRIGGER shop_mails_refuse BEFORE INSERT ON shop_mails FOR EACH ROW EXECUTE FUNCTION shop_mails_refuse()']
          : ["CREATE TRIGGER shop_mails_refuse BEFORE INSERT ON shop_mails FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'refused'"];
    const allow = dialect === 'postgres' ? ['DROP TRIGGER shop_mails_refuse ON shop_mails', 'DROP FUNCTION shop_mails_refuse()'] : ['DROP TRIGGER shop_mails_refuse'];
    // An order whose producer is told of it here, so its run is over when the call returns.
    const view = (await factsViewFor(h.meta, h.connectionId))!;
    const orders = view.table(await tableId(h.connectionId, 'shop_orders'));
    const told = async (orderId: number) => {
      await h.rows(`INSERT INTO shop_orders (id, email) VALUES (${String(orderId)}, 'gap${String(orderId)}@kestrel-cycles.dev')`);
      const after = (await h.rows(`SELECT * FROM shop_orders WHERE id = ${String(orderId)}`))[0]!;
      await served.composed.app.outbox.onRecordEvent({ connectionId: h.connectionId, table: orders, action: 'create', entity: { connectionId: h.connectionId, table: orders.id, pk: { id: orderId } } as never, before: null, after, origin: 'public' });
    };
    for (const statement of refuse) await h.rows(statement);
    try {
      await told(960);
      expect(await h.rows('SELECT id FROM shop_mails WHERE order_id = 960')).toEqual([]);
      // The refused mail took its place and gave it back.
      expect(await counts.used(aId, 'received', day)).toBe(2);
    } finally {
      for (const statement of allow) await h.rows(statement);
    }
    // So the next order's mail still goes, and the one after it waits.
    await told(961);
    expect(await mailOf(961)).toMatchObject({ status: 'queued' });
    await told(962);
    expect(await mailOf(962)).toMatchObject({ status: 'held', error: DAILY_CAP_SENTENCE });
    expect(await counts.used(aId, 'received', day)).toBe(3);
    // The day's counts are this server's: never in an archive, never written by a restore.
    expect(NEVER_ARCHIVED_TABLES).toContain('adminium_outbox_day_counts');
    for (const kind of ['full', 'export'] as const) {
      const tables = new Map([['adminium_outbox_day_counts', { columns: ['manifest_id', 'kind', 'day', 'amount'], kinds: {}, rows: [[aId, 'received', day, 0]] }]]);
      expect(sanitizeDump(tables as never, { kind, dialect: 'sqlite' }).droppedTables).toContain('adminium_outbox_day_counts');
      expect(tables.size).toBe(0);
    }
  });

  it.skipIf(!available)("lets a customer's own change accept newer texts, never older ones, and nobody else", async () => {
    const before = (await legalTextsRepo(h.meta).latest(aId))!;
    const placed = await order(aPublicKey, { email: 'dates@kestrel-cycles.dev', legal_version: before.number });
    expect(placed.statusCode, placed.body).toBe(201);
    const orderId = createdId(placed);
    expect((await orderRow(orderId))['legal_version']).toBe(before.id);
    expect((await staff('admin', 'PUT', '/legal/apps/shop/drafts/terms', { body: 'Kestrel terms for a change of dates' }, { 'x-adminium-install': aId })).statusCode).toBe(200);
    expect((await staff('admin', 'POST', '/legal/apps/shop/publish', {}, { 'x-adminium-install': aId })).statusCode).toBe(200);
    const after = (await legalTextsRepo(h.meta).latest(aId))!;
    expect(after.number).toBe(before.number + 1);

    // The writes a customer's change makes, through the hooks every door runs.
    const view = (await createPublicViews(h.meta).viewFor(h.connectionId))!;
    const writes = createWriteService({ sequences: documentSequencesRepo(h.meta), hooks: () => withLegalVersions(NO_RECORD_HOOKS, { meta: h.meta }) });
    const { db, dialect: engine } = await h.manager.data(h.connectionId);
    const target = { connectionId: h.connectionId, view, table: view.table(await tableId(h.connectionId, 'shop_orders')), db, dialect: engine, timezone: 'Europe/London' };
    const guest: WriteContext = { origin: 'public', hops: 0, actor: { kind: 'public', id: null, label: `public:${aPublicKey}` }, request: null };
    const desk: WriteContext = { origin: 'dashboard', hops: 0, actor: { kind: 'user', id: 'usr_desk', label: 'Desk' }, request: null };
    const change = (values: Doc, context: WriteContext) =>
      writes.update({ target, pk: { id: orderId }, values, context, announce: async () => {} }).then(
        () => 'ok',
        (error: { code?: string }) => error.code,
      );

    // Staff never accept for the customer.
    expect(await change({ legal_version: after.number }, desk)).toBe('LEGAL_VERSION_FIXED');
    expect((await orderRow(orderId))['legal_version']).toBe(before.id);
    // A number never published reads the texts again.
    expect(await change({ legal_version: after.number + 5 }, guest)).toBe('LEGAL_VERSION_MOVED');
    // The customer's change under the newer texts is recorded and stamped again, never as assumed.
    await h.rows(`UPDATE shop_orders SET terms_accepted_at = NULL WHERE id = ${String(orderId)}`);
    expect(await change({ legal_version: after.number }, guest)).toBe('ok');
    const moved = await orderRow(orderId);
    expect(moved['legal_version']).toBe(after.id);
    expect(moved['terms_accepted_at']).not.toBeNull();
    expect([false, 0, '0']).toContain(moved['legal_version_assumed']);
    // Back to the older texts: refused, even while they are still taken for a new order.
    expect(await change({ legal_version: before.number }, guest)).toBe('LEGAL_VERSION_FIXED');
    expect((await orderRow(orderId))['legal_version']).toBe(after.id);
    // The same again is no change.
    expect(await change({ legal_version: after.id }, guest)).toBe('ok');
  });

  it.skipIf(!available)("stamps a customer's first acceptance of the version a staff-made order already holds, once", async () => {
    const held = (await legalTextsRepo(h.meta).latest(aId))!;
    const view = (await createPublicViews(h.meta).viewFor(h.connectionId))!;
    const writes = createWriteService({ sequences: documentSequencesRepo(h.meta), hooks: () => withLegalVersions(NO_RECORD_HOOKS, { meta: h.meta }) });
    const { db, dialect: engine } = await h.manager.data(h.connectionId);
    const target = { connectionId: h.connectionId, view, table: view.table(await tableId(h.connectionId, 'shop_orders')), db, dialect: engine, timezone: 'Europe/London' };
    const guest: WriteContext = { origin: 'public', hops: 0, actor: { kind: 'public', id: null, label: `public:${aPublicKey}` }, request: null };
    const desk: WriteContext = { origin: 'dashboard', hops: 0, actor: { kind: 'user', id: 'usr_desk', label: 'Desk' }, request: null };
    // A quote staff made: the newest texts, nobody's acceptance yet.
    const made = await staff('admin', 'POST', `/data/${h.connectionId}/${encodeURIComponent(target.table.id)}`, { values: { email: 'quote@kestrel-cycles.dev' } });
    expect(made.statusCode, made.body).toBe(201);
    const orderId = Number((made.json() as { data: { id: unknown } }).data.id);
    expect((await orderRow(orderId))['legal_version']).toBe(held.id);
    expect((await orderRow(orderId))['terms_accepted_at']).toBeNull();
    const change = (values: Doc, context: WriteContext) =>
      writes.update({ target, pk: { id: orderId }, values, context, announce: async () => {} }).then(
        () => 'ok',
        (error: { code?: string }) => error.code,
      );

    // Staff repeating the version stamp nothing.
    expect(await change({ legal_version: held.id, email: 'quote2@kestrel-cycles.dev' }, desk)).toBe('ok');
    expect((await orderRow(orderId))['terms_accepted_at']).toBeNull();
    // The customer accepts under the same texts, by the number the page showed: stamped, not assumed, the version kept.
    expect(await change({ legal_version: held.number }, guest)).toBe('ok');
    const accepted = await orderRow(orderId);
    expect(accepted['legal_version']).toBe(held.id);
    expect(accepted['terms_accepted_at']).not.toBeNull();
    expect([false, 0, '0']).toContain(accepted['legal_version_assumed']);
    // Once: the same acceptance again never moves the moment.
    const first = String(accepted['terms_accepted_at']);
    await new Promise((resolve) => setTimeout(resolve, 1_100));
    expect(await change({ legal_version: held.id }, guest)).toBe('ok');
    expect(String((await orderRow(orderId))['terms_accepted_at'])).toBe(first);
  });

  it.skipIf(!available)("keeps B's owner's draft when B's update brings the old texts after B published in Studio", async () => {
    // B's owner published version 1 (above) and is now writing a new terms draft.
    expect((await staff('admin', 'PUT', `/legal/apps/${bKey}/drafts/terms`, { body: 'Oaktide draft edit' }, { 'x-adminium-install': bId })).statusCode).toBe(200);
    const updated = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: { to: '1.1.0', publicAccess: true, roleGrants: true, publicWider: true }, headers: { 'x-adminium-install': bId } });
    expect(updated.statusCode, updated.body).toBe(200);
    expect(await versionsOf(bId)).toEqual([[1, 'publish']]);
    expect(await legalTextsRepo(h.meta).importMarker(bId)).toMatchObject({ state: 'done', outcome: 'drafts' });
    const drafts = Object.fromEntries((await legalTextsRepo(h.meta).drafts(bId)).map((one) => [one.kind, one.body]));
    expect(drafts['terms']).toBe('Oaktide draft edit');
    expect(drafts['privacy']).toBe('Oaktide settings privacy');
    // Now on 1.1.0, B is told where its own version goes.
    const bConfig = await served.composed.app.inject({ method: 'GET', url: `/apps/shop/${bSlug}/customer/surface-config.json` });
    expect((bConfig.json() as Doc)['legal']).toEqual({ scope: bId, version: 1, legalVersion: { orders: 'legal_version' } });
  });

  it.skipIf(!available)('copies a Maker-shaped table of versions with its numbers, dates and publishers, once', async () => {
    await h.stageApp(studio('1.0.0'));
    expect((await h.install('studio', '1.0.0')).statusCode).toBe(200);
    const may = Date.UTC(2026, 4, 2, 9, 30);
    const june = Date.UTC(2026, 5, 14, 16, 0);
    // Written through Adminium's own handle, so each engine keeps the moment as it keeps every other.
    const { db } = await h.manager.data(h.connectionId);
    const row = (n: number, texts: (string | null)[], when: number, by: string) => ({ id: n, version: n, legal_notice: texts[0], terms: texts[1], privacy: texts[2], withdrawal_info: texts[3], published_at: dialect === 'sqlite' ? new Date(when).toISOString() : new Date(when), published_by: by });
    await (db as unknown as { insertInto: (table: string) => { values: (rows: unknown[]) => { execute: () => Promise<unknown> } } })
      .insertInto('studio_legal_versions')
      .values([
        row(1, [null, null, null, null], may - 86_400_000, 'Ada'),
        row(2, ['Notice two', 'Terms two', 'Privacy two', ''], may, 'Ada Lovelace'),
        row(3, ['Notice two', 'Terms three', 'Privacy two', 'Withdraw three'], june, 'Grace'),
      ])
      .execute();
    const studioId = (await h.meta.db.selectFrom('adminium_manifests').select('id').where('manifestKey', '=', 'studio').executeTakeFirstOrThrow()).id;
    // A try that cannot read its source fails safe: kept on the marker, said on the needs, and tried again by the update.
    const broken = studio('1.1.0') as { legal: { import: { versions: { table: string } } } };
    broken.legal.import.versions.table = 'settings';
    const failing = importingInstall((await installsOf(h.meta).findById(studioId))!.row, broken as never, 'studio');
    expect(await importLegalTexts({ meta: h.meta, data: async () => { throw new Error('the database is not reachable'); } }, failing)).toEqual({ state: 'failed', error: 'the database is not reachable' });
    expect(await legalTextsRepo(h.meta).importMarker(studioId)).toMatchObject({ state: 'failed', error: 'the database is not reachable' });
    await h.stageApp(studio('1.1.0'));
    const updated = await h.inject({ method: 'POST', url: '/apps/studio/update', payload: { to: '1.1.0' } });
    expect(updated.statusCode, updated.body).toBe(200);
    expect(await legalTextsRepo(h.meta).importMarker(studioId)).toMatchObject({ state: 'done', outcome: 'published', versions: 2, error: null });
    const history = await legalTextsRepo(h.meta).history(studioId);
    expect(history.map((one) => [one.number, one.cause, one.publishedAt, one.publishedByName])).toEqual([
      [3, 'import', june, 'Grace'],
      [2, 'import', may, 'Ada Lovelace'],
    ]);
    const two = (await legalTextsRepo(h.meta).version(studioId, 2))!;
    expect(Object.fromEntries(two.texts.map((one) => [one.kind, one.body]))).toEqual({ legal_notice: 'Notice two', privacy: 'Privacy two', terms: 'Terms two' });
    // Again, with the marker gone: the same versions, none twice; and the next publish is number 4.
    await h.meta.db.deleteFrom('adminium_legal_imports').where('installId', '=', studioId).execute();
    const install = importingInstall((await installsOf(h.meta).findById(studioId))!.row, studio('1.1.0') as never, 'studio');
    expect(await importLegalTexts({ meta: h.meta, data: async (connectionId) => (await h.manager.data(connectionId)).db as never }, install)).toMatchObject({ state: 'done', made: 0 });
    expect((await legalTextsRepo(h.meta).history(studioId)).map((one) => one.number)).toEqual([3, 2]);
    expect((await staff('admin', 'PUT', '/legal/apps/studio/drafts/terms', { body: 'Terms four' })).statusCode).toBe(200);
    const published = await staff('admin', 'POST', '/legal/apps/studio/publish', {});
    expect(published.statusCode, published.body).toBe(200);
    expect((published.json() as { data: Doc }).data['number']).toBe(4);
  });

  it.skipIf(!available)('copies a table of versions the same update brings, after its starting rows', async () => {
    await h.stageApp(atelier('atelier', '0.9.0', true));
    expect((await h.install('atelier', '0.9.0')).statusCode).toBe(200);
    const atelierId = (await h.meta.db.selectFrom('adminium_manifests').select('id').where('manifestKey', '=', 'atelier').executeTakeFirstOrThrow()).id;
    await h.stageApp(atelier('atelier', '1.0.0', true));
    const updated = await h.inject({ method: 'POST', url: '/apps/atelier/update', payload: { to: '1.0.0' } });
    expect(updated.statusCode, updated.body).toBe(200);
    expect(await legalTextsRepo(h.meta).importMarker(atelierId)).toMatchObject({ state: 'done', outcome: 'published', versions: 1 });
    const history = await legalTextsRepo(h.meta).history(atelierId);
    expect(history.map((one) => [one.number, one.cause, one.publishedAt, one.publishedByName])).toEqual([[1, 'import', Date.UTC(2026, 2, 2, 10, 0), 'Ada']]);
  });

  it.skipIf(!available)('copies, on a later update, a table of versions that was empty when it arrived', async () => {
    await h.stageApp(atelier('loom', '0.9.0', false));
    expect((await h.install('loom', '0.9.0')).statusCode).toBe(200);
    const loomId = (await h.meta.db.selectFrom('adminium_manifests').select('id').where('manifestKey', '=', 'loom').executeTakeFirstOrThrow()).id;
    await h.stageApp(atelier('loom', '1.0.0', false));
    expect((await h.inject({ method: 'POST', url: '/apps/loom/update', payload: { to: '1.0.0' } })).statusCode).toBe(200);
    // Nothing there yet: said so, and tried again.
    expect(await legalTextsRepo(h.meta).importMarker(loomId)).toMatchObject({ state: 'done', outcome: 'nothing' });
    expect(await legalTextsRepo(h.meta).history(loomId)).toEqual([]);
    await h.rows(`INSERT INTO loom_legal_versions (id, version, terms, published_by) VALUES (1, 1, 'Loom terms one', 'Grace')`);
    await h.stageApp(atelier('loom', '1.0.1', false));
    expect((await h.inject({ method: 'POST', url: '/apps/loom/update', payload: { to: '1.0.1' } })).statusCode).toBe(200);
    expect(await legalTextsRepo(h.meta).importMarker(loomId)).toMatchObject({ state: 'done', outcome: 'published', versions: 1 });
    expect((await legalTextsRepo(h.meta).history(loomId)).map((one) => [one.number, one.cause, one.publishedByName])).toEqual([[1, 'import', 'Grace']]);
    // Once the scope holds a version, a run that would find nothing is not run again.
    await h.rows(`DELETE FROM loom_legal_versions`);
    const install = importingInstall((await installsOf(h.meta).findById(loomId))!.row, atelier('loom', '1.0.1', false) as never, 'loom');
    expect(await importLegalTexts({ meta: h.meta, data: async (connectionId) => (await h.manager.data(connectionId)).db as never }, install)).toEqual({ state: 'already' });
  });

  it.skipIf(!available)("makes drafts, never a published version, of texts found later while the owner drafts in Studio", async () => {
    await h.stageApp(atelier('ember', '0.9.0', false));
    expect((await h.install('ember', '0.9.0')).statusCode).toBe(200);
    const emberId = (await h.meta.db.selectFrom('adminium_manifests').select('id').where('manifestKey', '=', 'ember').executeTakeFirstOrThrow()).id;
    await h.stageApp(atelier('ember', '1.0.0', false));
    expect((await h.inject({ method: 'POST', url: '/apps/ember/update', payload: { to: '1.0.0' } })).statusCode).toBe(200);
    expect(await legalTextsRepo(h.meta).importMarker(emberId)).toMatchObject({ state: 'done', outcome: 'nothing' });
    // The owner starts on the terms in Studio; the old table is filled meanwhile.
    const drafted = await staff('admin', 'PUT', '/legal/apps/ember/drafts/terms', { body: 'Terms, being written' });
    expect(drafted.statusCode, drafted.body).toBe(200);
    await h.rows(`INSERT INTO ember_legal_versions (id, version, terms, privacy, published_by) VALUES (1, 1, 'Ember terms one', 'Ember privacy one', 'Grace')`);
    await h.stageApp(atelier('ember', '1.0.1', false));
    expect((await h.inject({ method: 'POST', url: '/apps/ember/update', payload: { to: '1.0.1' } })).statusCode).toBe(200);
    // Nothing published that nobody pressed publish for: the owner's draft kept, the other text a draft beside it.
    expect(await legalTextsRepo(h.meta).importMarker(emberId)).toMatchObject({ state: 'done', outcome: 'drafts', versions: 0 });
    expect(await legalTextsRepo(h.meta).history(emberId)).toEqual([]);
    expect(Object.fromEntries((await legalTextsRepo(h.meta).drafts(emberId)).map((one) => [one.kind, one.body]))).toEqual({ terms: 'Terms, being written', privacy: 'Ember privacy one' });
  });
});

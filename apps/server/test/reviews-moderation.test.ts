// SPDX-License-Identifier: AGPL-3.0-only
/**
 * HOW A REVIEW GOES OUT, on SQLite, Postgres and MySQL: the review word's
 * `publish` reads the app's settings when a review is taken.
 *
 *  - "publish at once, hold flagged ones": an honest review goes on the site
 *    and into the totals in the take's own transaction, and the reply says
 *    `published`; one with a phone number waits, its reason kept as a code;
 *  - "check each first" takes every review to wait;
 *  - while the site shows no reviews, no review and no total is read through
 *    the app's key, Publish is refused, and a review taken then is private for
 *    good, even after the site shows reviews again;
 *  - a person who did not say their review may be shown, or who chose no
 *    name: private, or shown with no name; a name without spaces is cut;
 *  - the person's own say sent with the review decides, whatever the row
 *    said, and is written where the word's paths end; Publish reads it there,
 *    so a review whose person's yes is gone (or never came) is not published;
 *  - the business's own address passes the refusal;
 *  - a review is deleted by an Admin or the Super Admin alone, with a reason:
 *    out of the totals, a word-free audit entry, its older entries scrubbed,
 *    and its row never reviewed again;
 *  - the gate asks what is installed through the held answer: reads of a
 *    table that keeps no reviews read no install stamp;
 *  - the holds and delete routes take the reviews table as a page names it:
 *    its bare real name, qualified, or its model id; any other table, and a
 *    reviews table the reader may not read, answer 404.
 */
import { auditRepo, permissionsRepo, publicKeysRepo, reviewModerationRepo, rolesRepo, settingsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { matrixRowsFromGrants, PERMISSIONS } from '../src/rbac/permissions.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { REVIEWS_KIT, REVIEWS_TABLE, reviewedShopManifest, reviewsKitManifest, TOTALS_TABLE } from './fixtures/reviews-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.5' }));

/** Every keeper the composed servers make: a clock a test may hold still, and its stamp reads counted. */
const keepers = vi.hoisted(() => ({ heldAt: null as number | null, stampReads: 0 }));
vi.mock('../src/apps/table-ref.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/apps/table-ref.js')>();
  const { addOnInstallsStamp } = await vi.importActual<typeof import('../src/apps/add-on-tables.js')>('../src/apps/add-on-tables.js');
  return {
    ...real,
    keepAddOnInstalls: (...[meta, models, opts]: Parameters<typeof real.keepAddOnInstalls>) =>
      real.keepAddOnInstalls(meta, models, {
        ...opts,
        now: () => keepers.heldAt ?? Date.now(),
        stamp: async (store) => {
          keepers.stampReads += 1;
          return addOnInstallsStamp(store);
        },
      }),
  };
});

type Doc = Record<string, unknown>;

/** The shop with its two review settings, and each order's "you may show my review" and name choice. */
function moderatedShop(): Doc {
  const m = structuredClone(reviewedShopManifest('shop')) as Doc & { requiredSchema: { tables: Doc[] }; compatibility: Doc };
  m.compatibility['minAdminiumVersion'] = '0.4.0-rc.5';
  m.requiredSchema.tables.push({ ref: 'settings', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'reviews_publish', type: 'enum', enum: ['check', 'hold', 'open'], default: 'check' }, { ref: 'reviews_public', type: 'bool', default: true }] });
  const orders = m.requiredSchema.tables.find((table) => table['ref'] === 'orders')!;
  (orders['columns'] as Doc[]).push({ ref: 'may_show', type: 'bool', nullable: true }, { ref: 'show_as', type: 'enum', enum: ['name', 'anonymous'], default: 'name' });
  const lines = m.requiredSchema.tables.find((table) => table['ref'] === 'order_lines')!;
  (lines['review'] as Doc)['publish'] = { mode: { table: 'settings', column: 'reviews_publish' }, site: { table: 'settings', column: 'reviews_public' }, mayPublish: ['order_id', 'may_show'], showAs: { path: ['order_id', 'show_as'], name: ['name'] } };
  return m;
}

describe.each(LEGS)('how a review goes out — %s', (dialect, available) => {
  let h: Harness;
  let link: Served;
  let staff: Served;
  let superAdmin: string;
  let admin: string;
  let shopOwner: string;
  let reviewsTable: string;
  let qualifiedReviews: string;
  let deleter: string;
  let ip = 0;
  const fresh = () => {
    ip += 1;
    return `10.8.${String((ip >> 8) & 255)}.${String(ip & 255)}`;
  };
  const yes = dialect === 'postgres' ? 'true' : '1';
  const no = dialect === 'postgres' ? 'false' : '0';
  const LINES = 'shop_order_lines_verified_2';
  const tokens = { priya: 'AAAABBBBCCCCDDDD', wang: 'EEEEFFFFGGGGHHHH', silent: 'JJJJKKKKMMMMNNNN', nameless: 'PPPPQQQQRRRRSSSS', asked: 'TTTTUUUUVVVVWWWW', declines: 'XXXXYYYYZZZZAAAA' };
  const sessions: Record<keyof typeof tokens, string> = { priya: '', wang: '', silent: '', nameless: '', asked: '', declines: '' };
  const orderSays = async (order: number) => (await h.rows(`SELECT may_show, show_as FROM shop_orders WHERE id = ${String(order)}`))[0]!;
  const truth = (value: unknown) => value === true || value === 1 || value === '1' || value === 't';

  const review = (line: number, session: string, payload: Record<string, unknown> = { stars: 4, body: 'Kept me dry for three days on the ridge.' }) =>
    link.composed.app.inject({ method: 'POST', url: `/api/v1/public/records/${LINES}/${String(line)}/review`, remoteAddress: fresh(), headers: { ...link.headers(session), 'accept-language': 'en-US' }, payload });
  const codeOf = (res: { json: () => unknown }) => (res.json() as { error?: { code: string } }).error?.code;
  const reviewRow = async (line: number) => (await h.rows(`SELECT * FROM ${REVIEWS_TABLE} WHERE app = 'shop' AND subject_key = '${String(line)}'`))[0];
  const count = async () => Number((await h.rows(`SELECT count FROM ${TOTALS_TABLE} WHERE app = 'shop' AND about_key = ''`))[0]?.['count'] ?? 0);
  const settings = (mode: string, site: boolean) => h.rows(`UPDATE shop_settings SET reviews_publish = '${mode}', reviews_public = ${site ? yes : no} WHERE id = 1`);
  const patch = (cookie: string, id: unknown, values: Record<string, unknown>) => staff.composed.app.inject({ method: 'PATCH', url: `/api/v1/data/${h.connectionId}/${reviewsTable}/${String(id)}`, remoteAddress: fresh(), headers: { cookie }, payload: { values } });
  const holds = (cookie: string, ids: unknown[], table = reviewsTable) => staff.composed.app.inject({ method: 'GET', url: `/api/v1/reviews/${h.connectionId}/${encodeURIComponent(table)}/holds?ids=${ids.map(String).join(',')}`, remoteAddress: fresh(), headers: { cookie } });
  const remove = (cookie: string, id: unknown, reason: string, table = reviewsTable) => staff.composed.app.inject({ method: 'POST', url: `/api/v1/reviews/${h.connectionId}/${encodeURIComponent(table)}/${String(id)}/delete`, remoteAddress: fresh(), headers: { cookie }, payload: { reason } });
  const publicReviews = () => staff.get(`/records/${REVIEWS_TABLE}`);
  const publicTotals = () => staff.get(`/records/${TOTALS_TABLE}`);
  const name = (line: number) => ({ connectionId: h.connectionId, app: 'shop', subjectTable: 'order_lines', subjectKey: String(line) });

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageAddOn(reviewsKitManifest());
    await h.stageApp(moderatedShop());
    const installed = await h.install('shop', '1.0.0', { addOns: [{ key: REVIEWS_KIT, version: '1.0.0' }], publicAccess: true });
    expect(installed.statusCode, installed.body).toBe(200);
    const customerKey = (installed.json() as { publicAccess: { keyId: string } }).publicAccess.keyId;
    await h.rows(`INSERT INTO shop_settings (id, reviews_publish, reviews_public) VALUES (1, 'hold', ${yes})`);
    await h.rows(`INSERT INTO shop_customers (id, first_name, last_name, email) VALUES (1, 'Dr. Priya', 'Rao', 'priya@example.com'), (2, '小明', '王', 'wang@example.com'), (3, 'Ben', 'Cole', 'ben@example.com')`);
    await h.rows(`INSERT INTO shop_products (id, name) VALUES (1, 'Ridge Shell'), (2, 'Trail Fleece')`);
    await h.rows(
      `INSERT INTO shop_orders (id, customer_id, status, link_token, customer_proved, may_show, show_as) VALUES (1, 1, 'shipped', '${tokens.priya}', ${yes}, ${yes}, 'name'), (2, 2, 'shipped', '${tokens.wang}', ${yes}, ${yes}, 'name'), (3, 3, 'shipped', '${tokens.silent}', ${yes}, ${no}, 'name'), (4, 3, 'shipped', '${tokens.nameless}', ${yes}, ${yes}, 'anonymous'), (5, 3, 'shipped', '${tokens.asked}', ${yes}, NULL, 'anonymous'), (6, 3, 'shipped', '${tokens.declines}', ${yes}, ${yes}, 'name')`,
    );
    await h.rows(
      `INSERT INTO shop_order_lines (id, order_id, product_id, product_name) VALUES (1, 1, 1, 'Ridge Shell'), (2, 1, 2, 'Trail Fleece'), (3, 1, 1, 'Ridge Shell'), (4, 1, 2, 'Trail Fleece'), (5, 1, 1, 'Ridge Shell'), (6, 1, 2, 'Trail Fleece'), (7, 2, 1, 'Ridge Shell'), (8, 3, 1, 'Ridge Shell'), (9, 4, 1, 'Ridge Shell'), (10, 5, 1, 'Ridge Shell'), (11, 5, 2, 'Trail Fleece'), (12, 6, 1, 'Ridge Shell')`,
    );
    await settingsRepo(h.meta).set('system.publicOrigin', 'https://ridge-shop.dk');
    const linkKey = (await publicKeysRepo(h.meta).listManagedBy('shop')).find((key) => key.purpose === 'link' && key.revokedAt === null);
    link = await servePublic(h as never, linkKey!.id);
    staff = await servePublic(h as never, customerKey, { ADMINIUM_DATA_DIR: h.dataDir });
    for (const who of Object.keys(tokens) as (keyof typeof tokens)[]) {
      const claimed = await link.post('/claim/token', { token: tokens[who] });
      expect(claimed.statusCode, claimed.body).toBe(200);
      sessions[who] = (claimed.json() as { data: { session: string } }).data.session;
    }
    const hash = await adminPasswordHash();
    const roles = rolesRepo(h.meta);
    const made = async (email: string, slug: string) => {
      const user = await usersRepo(h.meta).create({ email, name: email.split('@')[0]!, passwordHash: hash });
      await roles.assignToUser(user.id, (await roles.findBySlug(slug))!.id);
    };
    await made('pia@shop.dev', 'super-admin');
    await made('ada@shop.dev', 'admin');
    await made('sam@shop.dev', 'shop-owner');
    // May delete reviews, but may not read the reviews table.
    const deletes = await roles.create({ slug: 'review-deleter', name: 'Review deleter' });
    for (const row of matrixRowsFromGrants([PERMISSIONS.reviewsDelete]).rows) await permissionsRepo(h.meta).grant(deletes.id, row.resourceKind, row.resourceRef, row.actions as never);
    await made('del@shop.dev', 'review-deleter');
    const login = async (email: string) => sessionCookie((await staff.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: fresh(), payload: { email, password: ADMIN_PASSWORD } })).headers['set-cookie']);
    superAdmin = await login('pia@shop.dev');
    admin = await login('ada@shop.dev');
    shopOwner = await login('sam@shop.dev');
    deleter = await login('del@shop.dev');
    const view = await loadSnapshotView(h.meta, h.connectionId);
    const reviews = view.model.tables.find((table) => table.name === REVIEWS_TABLE)!;
    reviewsTable = reviews.id;
    qualifiedReviews = `${reviews.schema}.${reviews.name}`;
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await link?.close();
    await staff?.close();
    await h?.close();
  });

  it.skipIf(!available)('publishes an honest review at once, into the totals in the same take, with no title in the name', async () => {
    const taken = await review(1, sessions.priya);
    expect(taken.statusCode, taken.body).toBe(201);
    expect(taken.json()).toEqual({ data: { reviewedAt: expect.any(String), state: 'published' } });
    expect((await reviewRow(1))!).toMatchObject({ state: 'published', shown_name: 'Priya R.' });
    expect(await count()).toBe(1);
    expect(await reviewModerationRepo(h.meta).holdOf(name(1))).toMatchObject({ reasons: [], private: null, mode: 'hold', held: false });
    expect(((await publicReviews()).json() as { data: unknown[] }).data).toHaveLength(1);
  });

  it.skipIf(!available)('holds one with a phone number, keeping the code alone', async () => {
    const taken = await review(2, sessions.priya, { stars: 2, body: 'Ring me on 12 34 56 78 about it' });
    expect(taken.statusCode, taken.body).toBe(201);
    expect(taken.json()).toMatchObject({ data: { state: 'waiting' } });
    expect(await count()).toBe(1);
    const id = (await reviewRow(2))!['id'];
    const read = await holds(shopOwner, [id, (await reviewRow(1))!['id'], 'nothing']);
    expect(read.statusCode, read.body).toBe(200);
    expect(read.json()).toEqual({
      data: [
        { id: String(id), reasons: ['phone'], private: null, mode: 'hold', held: true },
        { id: String((await reviewRow(1))!['id']), reasons: [], private: null, mode: 'hold', held: false },
      ],
    });
  });

  it.skipIf(!available)("lets the business's own address through, and takes every review to wait in check", async () => {
    await settings('check', true);
    const taken = await review(3, sessions.priya, { stars: 5, body: 'They answered on ridge-shop.dk within the hour.' });
    expect(taken.statusCode, taken.body).toBe(201);
    expect(taken.json()).toMatchObject({ data: { state: 'waiting' } });
    expect((await review(4, sessions.priya, { stars: 5, body: 'Cheaper on evil.com' })).statusCode).toBe(400);
    expect(await count()).toBe(1);
  });

  it.skipIf(!available)('shows a name without spaces as its first character, and none for a person who chose none', async () => {
    await settings('open', true);
    expect((await review(7, sessions.wang)).json()).toMatchObject({ data: { state: 'published' } });
    expect((await reviewRow(7))!['shown_name']).toBe('王＊＊');
    expect((await review(9, sessions.nameless)).json()).toMatchObject({ data: { state: 'published' } });
    expect((await reviewRow(9))!['shown_name']).toBe('');
  });

  it.skipIf(!available)("keeps a review private for good when its person did not say it may be shown", async () => {
    expect((await review(8, sessions.silent)).json()).toMatchObject({ data: { state: 'waiting' } });
    expect(await reviewModerationRepo(h.meta).holdOf(name(8))).toMatchObject({ private: 'not-allowed' });
    const refused = await patch(superAdmin, (await reviewRow(8))!['id'], { state: 'published' });
    expect(refused.statusCode, refused.body).toBe(403);
    expect((await reviewRow(8))!['state']).toBe('waiting');
  });

  it.skipIf(!available)('while the site shows no reviews: none read, no Publish, and one taken then is private for good', async () => {
    await settings('open', false);
    const reads = await publicReviews();
    expect(reads.statusCode, reads.body).toBe(403);
    expect(codeOf(reads)).toBe('PUBLIC_SWITCHED_OFF');
    expect((await publicTotals()).statusCode).toBe(403);
    const taken = await review(5, sessions.priya);
    expect(taken.json()).toMatchObject({ data: { state: 'waiting' } });
    expect(await reviewModerationRepo(h.meta).holdOf(name(5))).toMatchObject({ private: 'site-off' });
    const waiting = (await reviewRow(3))!['id'];
    expect((await patch(superAdmin, waiting, { state: 'published' })).statusCode).toBe(403);
    // On again: an earlier review may be published; the one taken while off never.
    await settings('open', true);
    expect((await publicTotals()).statusCode).toBe(200);
    expect((await patch(superAdmin, waiting, { state: 'published' })).statusCode).toBe(200);
    expect((await patch(superAdmin, (await reviewRow(5))!['id'], { state: 'published' })).statusCode).toBe(403);
  });

  it.skipIf(!available)('reads a table that keeps no reviews without asking for the install stamp', async () => {
    keepers.heldAt = Date.now();
    try {
      expect((await staff.get('/records/shop_products')).statusCode).toBe(200);
      keepers.stampReads = 0;
      for (let n = 0; n < 5; n += 1) {
        const read = await staff.get('/records/shop_products');
        expect(read.statusCode, read.body).toBe(200);
      }
      expect(keepers.stampReads).toBe(0);
      // The held answer still knows the reviews table: still none while the site shows none.
      await settings('open', false);
      expect((await publicReviews()).statusCode).toBe(403);
      expect(keepers.stampReads).toBe(0);
    } finally {
      keepers.heldAt = null;
      await settings('open', true);
    }
  });

  it.skipIf(!available)('deletes a review for an Admin alone, with a reason: out of the totals, word-free, never again', async () => {
    const id = (await reviewRow(1))!['id'];
    // Staff of the shop moderate, but do not delete.
    expect((await remove(shopOwner, id, 'looks-fake')).statusCode).toBe(403);
    expect((await remove(admin, id, 'because')).statusCode).toBe(422);
    const before = await count();
    const gone = await remove(admin, id, 'looks-fake');
    expect(gone.statusCode, gone.body).toBe(200);
    expect(await reviewRow(1)).toBeUndefined();
    expect(await count()).toBe(before - 1);
    expect(await reviewModerationRepo(h.meta).wasDeleted(name(1))).toBe(true);
    expect(await reviewModerationRepo(h.meta).holdOf(name(1))).toBeNull();
    const entries = (await auditRepo(h.meta).list({ limit: 500 })).filter((entry) => entry.entity?.table === reviewsTable && entry.entity?.label === String(id));
    const deleted = entries.find((entry) => entry.action === 'review.deleted');
    expect(deleted?.changes).toEqual({ before: { stars: 4 }, after: { reason: 'looks-fake' } });
    expect(JSON.stringify(entries)).not.toContain('Kept me dry');
    expect(JSON.stringify(entries)).not.toContain('Priya');
    // The row stays stamped; cleared, it still takes no second review.
    await h.rows(`UPDATE shop_order_lines SET reviewed_at = NULL WHERE id = 1`);
    const again = await review(1, sessions.priya);
    expect(again.statusCode, again.body).toBe(409);
    expect(codeOf(again)).toBe('PUBLIC_REVIEW_DONE');
    expect((await remove(superAdmin, id, 'abusive')).statusCode).toBe(404);
  });

  it.skipIf(!available)('takes the reviews table by its bare real name, qualified, or its model id', async () => {
    const waiting = String((await reviewRow(2))!['id']);
    const expected = { data: [{ id: waiting, reasons: ['phone'], private: null, mode: 'hold', held: true }] };
    // The bare name is what a page's config gives (`addOns.<key>.tables`).
    for (const table of [REVIEWS_TABLE, qualifiedReviews, reviewsTable]) {
      const read = await holds(shopOwner, [waiting], table);
      expect(read.statusCode, `${table}: ${read.body}`).toBe(200);
      expect(read.json()).toEqual(expected);
    }
    for (const [line, table] of [[9, REVIEWS_TABLE], [7, qualifiedReviews], [3, reviewsTable]] as const) {
      const id = (await reviewRow(line))!['id'];
      const before = await count();
      const gone = await remove(admin, id, 'looks-fake', table);
      expect(gone.statusCode, `${table}: ${gone.body}`).toBe(200);
      expect(await reviewRow(line)).toBeUndefined();
      expect(await reviewModerationRepo(h.meta).wasDeleted(name(line))).toBe(true);
      // Each was published, so each leaves the totals.
      expect(await count()).toBe(before - 1);
    }
  });

  it.skipIf(!available)('answers 404 for a table that keeps no reviews, and for a reviews table the reader may not read', async () => {
    const waiting = (await reviewRow(2))!['id'];
    for (const table of ['shop_products', TOTALS_TABLE, 'nothing_here']) {
      const read = await holds(shopOwner, [waiting], table);
      expect(read.statusCode, `${table}: ${read.body}`).toBe(404);
      const gone = await remove(admin, waiting, 'looks-fake', table);
      expect(gone.statusCode, `${table}: ${gone.body}`).toBe(404);
    }
    // Another schema's table of that name is not the default schema's.
    expect((await holds(shopOwner, [waiting], `elsewhere.${REVIEWS_TABLE}`)).statusCode).toBe(404);
    for (const table of [REVIEWS_TABLE, reviewsTable]) {
      expect((await holds(deleter, [waiting], table)).statusCode).toBe(404);
      const refused = await remove(deleter, waiting, 'looks-fake', table);
      expect(refused.statusCode, refused.body).toBe(404);
    }
    expect(await reviewRow(2)).toBeDefined();
  });

  it.skipIf(!available)('takes the person\'s own yes and name with the review, over what the row said, and keeps them on the row', async () => {
    await settings('open', true);
    const taken = await review(10, sessions.asked, { stars: 5, body: 'Warm and light, wore it all winter.', mayShow: true, showName: true });
    expect(taken.statusCode, taken.body).toBe(201);
    expect(taken.json()).toMatchObject({ data: { state: 'published' } });
    expect((await reviewRow(10))!).toMatchObject({ state: 'published', shown_name: 'Ben C.' });
    expect(await reviewModerationRepo(h.meta).holdOf(name(10))).toMatchObject({ private: null });
    const says = await orderSays(5);
    expect(truth(says['may_show'])).toBe(true);
    expect(says['show_as']).toBe('name');
  });

  it.skipIf(!available)('keeps a review private for good on the person\'s own no, though the row said yes, and shows no name', async () => {
    const taken = await review(12, sessions.declines, { stars: 4, body: 'Good fit, the hood is a bit small.', mayShow: false, showName: true });
    expect(taken.statusCode, taken.body).toBe(201);
    expect(taken.json()).toMatchObject({ data: { state: 'waiting' } });
    expect((await reviewRow(12))!['shown_name']).toBe('');
    expect(await reviewModerationRepo(h.meta).holdOf(name(12))).toMatchObject({ private: 'not-allowed' });
    expect(truth((await orderSays(6))['may_show'])).toBe(false);
    expect((await patch(superAdmin, (await reviewRow(12))!['id'], { state: 'published' })).statusCode).toBe(403);
  });

  it.skipIf(!available)('refuses Publish once the person\'s yes is gone from the row, and for a review kept before it was asked', async () => {
    await settings('check', true);
    const taken = await review(11, sessions.asked, { stars: 4, body: 'Soft and warm, sleeves run long.' });
    expect(taken.statusCode, taken.body).toBe(201);
    expect(taken.json()).toMatchObject({ data: { state: 'waiting' } });
    const id = (await reviewRow(11))!['id'];
    // Taken with the yes, so nothing kept beside it says private: Publish reads the row's yes now.
    expect(await reviewModerationRepo(h.meta).holdOf(name(11))).toMatchObject({ private: null });
    await h.rows(`UPDATE shop_orders SET may_show = ${no} WHERE id = 5`);
    const refused = await patch(superAdmin, id, { state: 'published' });
    expect(refused.statusCode, refused.body).toBe(403);
    expect((await reviewRow(11))!['state']).toBe('waiting');
    // A review kept before its take asked (no hold at all), on a row with no yes: refused the same.
    await h.rows(`UPDATE shop_orders SET may_show = NULL WHERE id = 5`);
    await reviewModerationRepo(h.meta).dropHold(name(11));
    expect((await patch(superAdmin, id, { state: 'published' })).statusCode).toBe(403);
    // The yes back on the row: it may be published.
    await h.rows(`UPDATE shop_orders SET may_show = ${yes} WHERE id = 5`);
    const published = await patch(superAdmin, id, { state: 'published' });
    expect(published.statusCode, published.body).toBe(200);
    await settings('open', true);
  });
});

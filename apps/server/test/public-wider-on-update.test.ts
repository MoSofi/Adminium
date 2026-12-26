// SPDX-License-Identifier: MIT
/**
 * AN UPDATE THAT WIDENS A PUBLIC ENDPOINT A KEY ALREADY USES ASKS FIRST.
 *
 * A new version may show visitors a column the running one did not (a shop
 * page that now reads which app a ready-made design is for). The endpoint is
 * already on the app's own key, so saving it widens what that key reaches:
 * the operator's call, as a wider role grant is. The update's check lists
 * each such endpoint (`publicWider`), the update is refused before anything
 * moves unless it says `"publicWider": true`, only someone who may manage API
 * keys may say it, and the widening is audited. A narrowing, and an endpoint
 * that does not change, go through without a question.
 *
 * For an app's own endpoint, an add-on's (on the app's key and on its own
 * link key), and an app update that updates the add-on with it ("Update it
 * too"), on every engine this run can reach.
 */
import { auditRepo, manifestsRepo, permissionsRepo, publicEndpointsRepo, rolesRepo, usersRepo, type User } from '@adminium/meta';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { parseDefinition } from '../src/public-api/endpoint.js';
import { addOnHarness, CRYPTO, type Harness } from './app-add-ons.helpers.js';
import { BALANCE_REF, CARDS_KIT, LINK_REF, cardsKitManifest, shopManifest } from './fixtures/cards-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { servePublic } from './public-lane.helpers.js';

// The mails step fails once when asked to: an update that stops after its version moved, before its endpoints are saved.
const fault = vi.hoisted(() => ({ armed: false }));
vi.mock('../src/apps/manifest-outbox.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/apps/manifest-outbox.js')>();
  return {
    ...real,
    installOutbox: async (...args: Parameters<typeof real.installOutbox>) => {
      if (fault.armed) {
        fault.armed = false;
        throw new Error('The mail store could not be reached.');
      }
      return real.installOutbox(...args);
    },
  };
});

const WIDEN_403 = 'widens what its public endpoints show, which only someone who may manage API keys can allow';

/** The shop at `version`, its products read with `select`; the products table gains `sku` from 1.0.1 on. */
function shopAt(version: string, select: string[], over: Record<string, unknown> = {}): Record<string, unknown> {
  const made = shopManifest({ version, publicAccess: [{ table: 'products', methods: ['GET'], select }], ...over });
  if (version !== '1.0.0') {
    ((made['requiredSchema'] as { tables: { columns: unknown[] }[] }).tables[0]!.columns as unknown[]).push({ ref: 'sku', type: 'text', maxLength: 40, nullable: true });
  }
  return made;
}

/** The cards kit at `version`, its balance entry reading `balance` and its link entry reading `link`. */
function kitAt(version: string, balance: string[], link: string[]): Record<string, unknown> {
  const base = cardsKitManifest({ version }) as { publicAccess: Record<string, unknown>[] };
  return { ...base, publicAccess: [{ ...base.publicAccess[0], select: balance }, { ...base.publicAccess[1], select: link }] };
}

describe.each(LEGS)('an update that widens a public endpoint a key uses — %s', (dialect, available) => {
  let h: Harness;
  afterEach(async () => {
    if (available) await h.close();
  });

  const selectOf = async (ref: string): Promise<string[]> => {
    const row = (await publicEndpointsRepo(h.meta).findByRef(h.connectionId, ref))!;
    const parsed = parseDefinition(row.definition);
    if (!parsed.ok) throw new Error('unparseable');
    return parsed.definition.select;
  };
  const versionOf = async (key: string) => (await manifestsRepo(h.meta, CRYPTO).findInScope(key, h.connectionId))!.row.version;
  const audited = async (action: string) => (await auditRepo(h.meta).list({ limit: 300 })).filter((row) => row.action === action).map((row) => (row.changes as { after?: Record<string, unknown> }).after);
  /** Someone who may install and update apps and add-ons, and may not hand out API keys. */
  const fitter = async (): Promise<User> => {
    const member = await usersRepo(h.meta).create({ email: 'fitter@test', name: 'Fitter' });
    const role = await rolesRepo(h.meta).create({ slug: 'fitter', name: 'Fitter' } as never);
    await permissionsRepo(h.meta).grant(role.id, 'system', 'manifests.manage', { allowed: true });
    await rolesRepo(h.meta).assignToUser(member.id, role.id);
    return member;
  };

  it.skipIf(!available)("an app's update: listed on the check, refused unless allowed, saved and audited when allowed", async () => {
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageApp(shopAt('1.0.0', ['id', 'name']));
    const installed = await h.install('shop', '1.0.0');
    expect(installed.statusCode, installed.body).toBe(200);
    const keyId = installed.json().publicAccess.keyId as string;

    // 1.0.1 shows `price` and the new `sku` to the visitors the shop's key already serves.
    await h.stageApp(shopAt('1.0.1', ['id', 'name', 'price', 'sku']));
    const plan = await h.inject({ method: 'POST', url: '/apps/plan', payload: { key: 'shop', version: '1.0.1', connectionId: h.connectionId } });
    expect(plan.statusCode, plan.body).toBe(200);
    expect(plan.json().plan.publicWider).toEqual([
      { ref: 'shop_products', owner: 'shop', table: 'products', columns: ['price', 'sku'], methods: [], rows: false, reasons: [expect.stringContaining('would see more of "shop_products"')] },
    ]);

    // Not allowed: refused, naming the endpoint, before anything moves.
    const refused = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: { publicAccess: true } });
    expect(refused.statusCode, refused.body).toBe(422);
    expect(refused.json().error.details).toMatchObject({ reason: 'PUBLIC_WIDER', publicWider: [{ ref: 'shop_products', columns: ['price', 'sku'] }] });
    expect(refused.json().error.message).toContain('"shop_products" would show price, sku');
    expect(await versionOf('shop')).toBe('1.0.0');
    expect(await selectOf('shop_products')).toEqual(['id', 'name']);
    expect((await h.tableNames()).length).toBeGreaterThan(0);

    // Allowed by someone who may not hand out API keys: refused all the same.
    const member = await fitter();
    const notTheirs = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: { publicWider: true }, as: member });
    expect(notTheirs.statusCode, notTheirs.body).toBe(403);
    expect(notTheirs.json().error.message).toContain(WIDEN_403);
    expect(await versionOf('shop')).toBe('1.0.0');

    // Allowed: saved as the version defines it, and the key serves the new columns.
    const updated = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: { publicWider: true } });
    expect(updated.statusCode, updated.body).toBe(200);
    expect(await versionOf('shop')).toBe('1.0.1');
    expect(await selectOf('shop_products')).toEqual(['id', 'name', 'price', 'sku']);
    expect(updated.json().app.publicAccess.skipped).toEqual([]);
    expect(await audited('public-endpoint.widen')).toEqual([
      { connectionId: h.connectionId, ref: 'shop_products', app: 'shop', columns: ['price', 'sku'], methods: [], rows: false, reasons: [expect.stringContaining('would see more of "shop_products"')] },
    ]);
    await h.rows(`INSERT INTO shop_products (id, name, price, sku) VALUES (1, 'Mug', 9.5, 'MUG-1')`);
    const served = await servePublic(h as never, keyId);
    try {
      const read = await served.composed.app.inject({ method: 'GET', url: '/api/v1/public/records/shop_products', headers: served.headers() });
      expect(read.statusCode, read.body).toBe(200);
      expect((read.json() as { data: Record<string, unknown>[] }).data[0]).toMatchObject({ name: 'Mug', sku: 'MUG-1' });
    } finally {
      await served.close();
    }

    // A narrowing, and a version that changes no endpoint: no question, no refusal.
    await h.stageApp(shopAt('1.0.2', ['id', 'name']));
    const narrowPlan = await h.inject({ method: 'POST', url: '/apps/plan', payload: { key: 'shop', version: '1.0.2', connectionId: h.connectionId } });
    expect(narrowPlan.json().plan).not.toHaveProperty('publicWider');
    const narrowed = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: {} });
    expect(narrowed.statusCode, narrowed.body).toBe(200);
    expect(await selectOf('shop_products')).toEqual(['id', 'name']);
    await h.stageApp(shopAt('1.0.3', ['id', 'name']));
    // The say is refused from someone who may not manage API keys even when nothing would widen.
    const saidAnyway = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: { publicWider: true }, as: member });
    expect(saidAnyway.statusCode, saidAnyway.body).toBe(403);
    expect(saidAnyway.json().error.message).toContain(WIDEN_403);
    const same = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: {} });
    expect(same.statusCode, same.body).toBe(200);
    expect(await audited('public-endpoint.widen')).toHaveLength(1);
  }, 120_000);

  it.skipIf(!available)('an app whose public access is a shared link alone: allowed to widen, it widens, and the next update asks nothing', async () => {
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    // A quote opened by its own link: the app's only public door is the link's key, no guest key at all.
    const linked = (version: string, select: string[]) =>
      shopManifest({
        version,
        requiredSchema: {
          prefixed: true,
          tables: [
            {
              ref: 'products',
              columns: [
                { ref: 'id', type: 'int', role: 'pk' },
                { ref: 'name', type: 'text', maxLength: 80, nullable: true },
                { ref: 'price', type: 'decimal', scale: 2, default: 0 },
                { ref: 'share_token', type: 'text', maxLength: 16, nullable: true, unique: true, rules: { code: { length: 16 } } },
              ],
            },
          ],
        },
        publicKeys: { handover: {} },
        publicAccess: [{ table: 'products', key: 'handover', methods: ['GET'], select, claim: { by: 'token', column: 'share_token' } }],
      });
    await h.stageApp(linked('1.0.0', ['id', 'name']));
    expect((await h.install('shop', '1.0.0')).statusCode).toBe(200);

    // 1.0.1 shows the link's holder the price too.
    await h.stageApp(linked('1.0.1', ['id', 'name', 'price']));
    const refused = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: {} });
    expect(refused.statusCode, refused.body).toBe(422);
    expect(refused.json().error.details).toMatchObject({ reason: 'PUBLIC_WIDER', publicWider: [{ ref: 'shop_products_claimed', columns: ['price'] }] });
    // Allowed to widen, and nothing else: the access allowed at install follows the version, as a guest key's does.
    const updated = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: { publicWider: true } });
    expect(updated.statusCode, updated.body).toBe(200);
    expect(await versionOf('shop')).toBe('1.0.1');
    expect(await selectOf('shop_products_claimed')).toEqual(['id', 'name', 'price']);
    expect((await audited('public-endpoint.widen')).map((after) => after?.['ref'])).toEqual(['shop_products_claimed']);

    // The next version changes no door: nothing is asked again.
    await h.stageApp(linked('1.0.2', ['id', 'name', 'price']));
    const again = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: {} });
    expect(again.statusCode, again.body).toBe(200);
  }, 120_000);

  it.skipIf(!available)('a widening that shows no new column (a filter dropped) is asked, and audited with why', async () => {
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    const named = { table: 'products', methods: ['GET'], select: ['id', 'name'] };
    await h.stageApp(shopManifest({ publicAccess: [{ ...named, filters: [{ column: 'name', op: 'neq', value: 'hidden' }] }] }));
    expect((await h.install('shop', '1.0.0')).statusCode).toBe(200);
    // 1.0.1 reads the same columns of every row.
    await h.stageApp(shopManifest({ version: '1.0.1', publicAccess: [named] }));
    const refused = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: {} });
    expect(refused.statusCode, refused.body).toBe(422);
    expect(refused.json().error.details).toMatchObject({ reason: 'PUBLIC_WIDER', publicWider: [{ ref: 'shop_products', columns: [], rows: true }] });
    const updated = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: { publicWider: true } });
    expect(updated.statusCode, updated.body).toBe(200);
    expect(await audited('public-endpoint.widen')).toEqual([
      { connectionId: h.connectionId, ref: 'shop_products', app: 'shop', columns: [], methods: [], rows: true, changes: [{ kind: 'reach', word: 'where' }], reasons: [expect.stringContaining('would reach more rows of "shop_products"')] },
    ]);
  }, 120_000);

  it.skipIf(!available)('an entry strangers write through is asked the same way: one more column, or a check dropped', async () => {
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    const asks = (version: string, more: Record<string, unknown>) => shopManifest({ version, publicAccess: [{ table: 'products', methods: ['POST'], select: ['id'], writable: ['name'], humanCheck: true, ...more }] });
    await h.stageApp(asks('1.0.0', {}));
    const installed = await h.install('shop', '1.0.0');
    expect(installed.statusCode, installed.body).toBe(200);
    for (const [version, more, said] of [['1.0.1', { writable: ['name', 'price'] }, { writes: ['price'], rows: false }], ['1.0.2', { writable: ['name', 'price'], humanCheck: undefined }, { rows: false, changes: [{ kind: 'robots', word: 'humanCheck' }] }]] as const) {
      await h.stageApp(asks(version, more));
      const refused = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: { publicAccess: true } });
      expect(refused.statusCode, refused.body).toBe(422);
      expect(refused.json().error.details).toMatchObject({ reason: 'PUBLIC_WIDER', publicWider: [{ columns: [], methods: [], ...said }] });
      const updated = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: { publicWider: true } });
      expect(updated.statusCode, updated.body).toBe(200);
      expect(await versionOf('shop')).toBe(version);
    }
    expect((await audited('public-endpoint.widen')).map((after) => [after?.['writes'], after?.['changes']])).toEqual(expect.arrayContaining([[['price'], undefined], [undefined, [{ kind: 'robots', word: 'humanCheck' }]]]));
  }, 120_000);

  it.skipIf(!available)('an update that stopped after its version moved asks again when it is finished', async () => {
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageApp(shopAt('1.0.0', ['id', 'name']));
    expect((await h.install('shop', '1.0.0')).statusCode).toBe(200);
    await h.stageApp(shopAt('1.0.1', ['id', 'name', 'sku']));
    fault.armed = true;
    const stopped = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: { publicWider: true } });
    expect(stopped.statusCode, stopped.body).toBe(409);
    expect(stopped.json().error.code).toBe('APP_UPDATE_INCOMPLETE');
    expect(await versionOf('shop')).toBe('1.0.1');
    expect(await selectOf('shop_products')).toEqual(['id', 'name']);

    // Finished without the say: refused, naming the endpoint, and it stays as it was.
    const unsaid = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: {} });
    expect(unsaid.statusCode, unsaid.body).toBe(422);
    expect(unsaid.json().error.details).toMatchObject({ reason: 'PUBLIC_WIDER', publicWider: [{ ref: 'shop_products', columns: ['sku'] }] });
    expect(await selectOf('shop_products')).toEqual(['id', 'name']);
    // …and by someone who may not manage API keys: refused.
    const member = await fitter();
    const notTheirs = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: { publicWider: true }, as: member });
    expect(notTheirs.statusCode, notTheirs.body).toBe(403);
    expect(notTheirs.json().error.message).toContain(WIDEN_403);

    const finished = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: { publicWider: true } });
    expect(finished.statusCode, finished.body).toBe(200);
    expect(await selectOf('shop_products')).toEqual(['id', 'name', 'sku']);
    expect((await audited('public-endpoint.widen')).map((after) => after?.['ref'])).toEqual(['shop_products']);
  }, 120_000);

  it.skipIf(!available)("an add-on's update: its entry on the app's key and on its own link key", async () => {
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageApp(shopManifest());
    expect((await h.install('shop', '1.0.0')).statusCode).toBe(200);
    await h.stageAddOn(kitAt('1.0.0', ['id', 'balance'], ['id', 'balance']));
    const added = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: CARDS_KIT, version: '1.0.0', attachTo: ['shop'], publicAccess: true } });
    expect(added.statusCode, added.body).toBe(200);

    // 1.0.1 shows the card's label through both doors.
    await h.stageAddOn(kitAt('1.0.1', ['id', 'balance', 'label'], ['id', 'balance', 'label']));
    const plan = await h.inject({ method: 'POST', url: `/add-ons/${CARDS_KIT}/update/plan`, payload: {} });
    expect(plan.statusCode, plan.body).toBe(200);
    expect((plan.json().publicWider as { ref: string; owner: string; columns: string[] }[]).map((entry) => [entry.ref, entry.owner, entry.columns]).sort()).toEqual(
      [
        [BALANCE_REF, CARDS_KIT, ['label']],
        [LINK_REF, CARDS_KIT, ['label']],
      ].sort(),
    );

    const refused = await h.inject({ method: 'POST', url: `/add-ons/${CARDS_KIT}/update`, payload: { planChecksum: plan.json().checksum } });
    expect(refused.statusCode, refused.body).toBe(422);
    expect(refused.json().error.details.reason).toBe('PUBLIC_WIDER');
    expect(await versionOf(CARDS_KIT)).toBe('1.0.0');
    expect(await selectOf(BALANCE_REF)).toEqual(['id', 'balance']);

    const member = await fitter();
    const notTheirs = await h.inject({ method: 'POST', url: `/add-ons/${CARDS_KIT}/update`, payload: { publicWider: true }, as: member });
    expect(notTheirs.statusCode, notTheirs.body).toBe(403);
    expect(notTheirs.json().error.message).toContain(WIDEN_403);
    expect(await versionOf(CARDS_KIT)).toBe('1.0.0');

    const updated = await h.inject({ method: 'POST', url: `/add-ons/${CARDS_KIT}/update`, payload: { publicWider: true } });
    expect(updated.statusCode, updated.body).toBe(200);
    expect(await versionOf(CARDS_KIT)).toBe('1.0.1');
    expect(await selectOf(BALANCE_REF)).toEqual(['id', 'balance', 'label']);
    expect(await selectOf(LINK_REF)).toEqual(['id', 'balance', 'label']);
    expect((await audited('public-endpoint.widen')).map((after) => [after?.['ref'], after?.['columns']]).sort()).toEqual(
      [
        [BALANCE_REF, ['label']],
        [LINK_REF, ['label']],
      ].sort(),
    );

    // Narrowed again: no question.
    await h.stageAddOn(kitAt('1.0.2', ['id', 'balance'], ['id', 'balance', 'label']));
    const narrowed = await h.inject({ method: 'POST', url: `/add-ons/${CARDS_KIT}/update`, payload: {} });
    expect(narrowed.statusCode, narrowed.body).toBe(200);
    expect(await selectOf(BALANCE_REF)).toEqual(['id', 'balance']);
  }, 120_000);

  it.skipIf(!available)('an app update that updates the add-on with it ("Update it too") asks for both', async () => {
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageApp(shopManifest());
    expect((await h.install('shop', '1.0.0')).statusCode).toBe(200);
    await h.stageAddOn(kitAt('1.0.0', ['id', 'balance'], ['id', 'balance']));
    expect((await h.inject({ method: 'POST', url: '/add-ons', payload: { key: CARDS_KIT, version: '1.0.0', attachTo: ['shop'], publicAccess: true } })).statusCode).toBe(200);

    // Shop 1.0.1 needs the kit at 1.0.1, which shows the card's label.
    await h.stageAddOn(kitAt('1.0.1', ['id', 'balance', 'label'], ['id', 'balance']));
    await h.stageApp(shopManifest({ version: '1.0.1', addOns: { requires: [{ key: CARDS_KIT, range: '^1.0.1', reason: { 'en-US': 'Gift cards.' } }] } }));
    const plan = await h.inject({ method: 'POST', url: '/apps/plan', payload: { key: 'shop', version: '1.0.1', connectionId: h.connectionId } });
    expect(plan.statusCode, plan.body).toBe(200);
    expect((plan.json().plan.addOns as { key: string; action: string; offeredVersion: string }[]).map((row) => [row.key, row.action, row.offeredVersion])).toEqual([[CARDS_KIT, 'update', '1.0.1']]);
    expect((plan.json().plan.publicWider as { ref: string; owner: string }[]).map((entry) => [entry.ref, entry.owner])).toEqual([[BALANCE_REF, CARDS_KIT]]);

    // The tick missing: the add-on's own refusal.
    const untick = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: {} });
    expect(untick.statusCode, untick.body).toBe(422);
    expect(untick.json().error.code).toBe('ADD_ON_REQUIRED');
    // Ticked, and the widening not allowed: refused before either moves.
    const tick = { addOns: [{ key: CARDS_KIT, version: '1.0.1', update: true }] };
    const refused = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: tick });
    expect(refused.statusCode, refused.body).toBe(422);
    expect(refused.json().error.details).toMatchObject({ reason: 'PUBLIC_WIDER', publicWider: [{ ref: BALANCE_REF, owner: CARDS_KIT, columns: ['label'] }] });
    expect(await versionOf('shop')).toBe('1.0.0');
    expect(await versionOf(CARDS_KIT)).toBe('1.0.0');
    // Only the kit's entry widens (the shop's own do not): allowed by someone who may not manage API keys, refused all the same.
    const member = await fitter();
    const notTheirs = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: { ...tick, publicWider: true }, as: member });
    expect(notTheirs.statusCode, notTheirs.body).toBe(403);
    expect(notTheirs.json().error.message).toContain(WIDEN_403);
    expect(await versionOf('shop')).toBe('1.0.0');
    expect(await versionOf(CARDS_KIT)).toBe('1.0.0');

    const updated = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: { ...tick, publicWider: true } });
    expect(updated.statusCode, updated.body).toBe(200);
    expect(await versionOf('shop')).toBe('1.0.1');
    expect(await versionOf(CARDS_KIT)).toBe('1.0.1');
    expect(await selectOf(BALANCE_REF)).toEqual(['id', 'balance', 'label']);
    expect((await audited('public-endpoint.widen')).map((after) => after?.['ref'])).toContain(BALANCE_REF);
  }, 120_000);
});

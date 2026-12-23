// SPDX-License-Identifier: MIT
/**
 * WHAT IS LEFT TO GIVE BACK IS TOLD ONLY TO WHOEVER MAY READ IT, on SQLite,
 * PostgreSQL and MySQL, through the staff routes. A refund that asks for too
 * much is refused with the most it could have been, a figure worked out from
 * the order, the refunds before it and its payments. Somebody who adds refunds
 * and may not read one of those is refused all the same, without the figure.
 */
import { permissionsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { matrixRowsFromGrants } from '../src/rbac/permissions.js';
import { priceWorld, seedOffers, type PriceWorld } from './adjust.helpers.js';
import { saveWorld, sentLine } from './adjust-save.helpers.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { MARKET_ADJUST, PRICE_KIT, marketManifest } from './fixtures/price-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

type Doc = Record<string, unknown>;
type Limits = Record<string, Doc>;

describe.each(LEGS)('a refund refused for asking too much — %s', (dialect, available) => {
  let w: PriceWorld;
  let served: Served;
  let order: unknown;
  let mug: unknown;
  const trusted = process.env['ADMINIUM_ADD_ON_DEV_TRUST'];
  let people = 0;

  beforeAll(async () => {
    if (!available) return;
    w = await priceWorld(dialect, { market: marketManifest({}, MARKET_ADJUST, { refunds: true }) });
    await seedOffers(w, { timeless: true });
    const s = saveWorld(w);
    const made = await s.tree({ table: 'market_orders', values: { customer_id: await w.insert('market_customers', { name: 'Ada', email: 'ada@example.com' }) }, lists: { order_lines: { table: 'market_order_lines', via: 'order_id', rows: [sentLine(w, 'Mug, speckled', 2)] } } });
    order = made.root['id'];
    mug = (await w.rows(`SELECT id FROM market_order_lines WHERE order_id = ${String(order)}`))[0]!['id'];
    await s.create('market_payments', { order_id: order, method: 'cash', amount: '5.00' });
    process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = PRICE_KIT;
    served = await servePublic(w.h as never, null, { ADMINIUM_DATA_DIR: w.h.dataDir });
  }, 240_000);
  afterAll(async () => {
    if (trusted === undefined) delete process.env['ADMINIUM_ADD_ON_DEV_TRUST'];
    else process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = trusted;
    await served?.close();
    if (available) await w.close();
  });

  const NAMES = ['orders', 'order_lines', 'payments', 'refunds', 'refund_lines'] as const;
  /** Somebody who adds refunds and reads these tables, some of them only in part. */
  const clerk = async (reads: readonly (typeof NAMES)[number][], limits: Limits = {}): Promise<string> => {
    people += 1;
    const email = `clerk${String(people)}@market.example`;
    const user = await usersRepo(w.h.meta).create({ email, name: 'Clerk', passwordHash: await adminPasswordHash(), status: 'active' });
    const role = await rolesRepo(w.h.meta).create({ slug: `clerk-${String(people)}`, name: 'Clerk' });
    const on = (name: string, action: string) => `table:${w.h.connectionId}:${w.table(`market_${name}`).id}:${action}`;
    const grants = [...reads.map((name) => on(name, 'read')), on('refunds', 'create'), on('refund_lines', 'create')];
    for (const row of matrixRowsFromGrants(grants).rows) {
      const limit = Object.entries(limits).find(([name]) => row.resourceRef.endsWith(w.table(`market_${name}`).id))?.[1] ?? {};
      await permissionsRepo(w.h.meta).grant(role.id, row.resourceKind, row.resourceRef, { ...(row.actions as Doc), ...limit } as never);
    }
    await rolesRepo(w.h.meta).assignToUser(user.id, role.id);
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.7.0.${String(people)}`, payload: { email, password: ADMIN_PASSWORD } });
    return sessionCookie(login.headers['set-cookie']);
  };
  const refused = async (cookie: string, body: Doc) => {
    const res = await served.composed.app.inject({ method: 'POST', url: `/api/v1/data/${w.h.connectionId}/${encodeURIComponent(w.table('market_refunds').id)}`, headers: { cookie }, payload: body });
    expect(res.statusCode, res.body).toBe(409);
    return (res.json() as { error: { code: string; message: string; details: Doc } }).error;
  };
  /** Money asked back with nothing returned, when nothing is owed back. */
  const nothing = () => ({ values: { order_id: order } });
  /** Three mugs back of the two that were bought. */
  const three = () => ({ values: { order_id: order }, children: { refund_lines: [{ values: { line_id: mug, qty: 3 } }] } });
  const WORDS = 'This is more than is left to give back.';

  it.skipIf(!available)('says the most it could be to somebody who reads the order, its refunds and its payments', async () => {
    const all = await clerk(NAMES);
    expect(await refused(all, nothing())).toMatchObject({ code: 'ADJUST_REFUSED', message: WORDS, details: { reason: 'refund-over', max: '0.00' } });
    expect(await refused(all, three())).toMatchObject({ code: 'ADJUST_REFUSED', message: WORDS, details: { reason: 'refund-over', max: '2' } });
  });

  it.skipIf(!available)('leaves the figure out for somebody who may not read the payments, one payment, or the column', async () => {
    const without = NAMES.filter((name) => name !== 'payments');
    const some = { payments: { rowLimit: { read: { reach: 'all', while: { column: 'method', in: ['card'] } } } } };
    const part = { payments: { readLimit: { readable: ['id', 'order_id', 'method'] } } };
    for (const cookie of [await clerk(without), await clerk(NAMES, some), await clerk(NAMES, part)]) {
      const error = await refused(cookie, nothing());
      expect(error).toMatchObject({ code: 'ADJUST_REFUSED', message: WORDS, details: { reason: 'refund-over' } });
      expect(error.details).not.toHaveProperty('max');
    }
  });

  it.skipIf(!available)('leaves out how many were bought for somebody who may not read the order\'s lines', async () => {
    const error = await refused(await clerk(['orders', 'refunds', 'refund_lines', 'payments']), three());
    expect(error).toMatchObject({ code: 'ADJUST_REFUSED', details: { reason: 'refund-over' } });
    expect(error.details).not.toHaveProperty('max');
  });
});

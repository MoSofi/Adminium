// SPDX-License-Identifier: MIT
/**
 * A VOUCHER WITH NO HOLDER, NAMED BY ITS KEY AT THE DESK. A guest who gave a
 * mobile alone holds a voucher no address is on, and no till reads its code.
 * Where the add-on says so of such a row (`vouchers.unheld`), a signed-in
 * person who may read that very row names it as `held:<key>`. Everybody else,
 * and every other row, gets the answer of a code nobody knows.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

import { parseDatabaseModel } from '@adminium/engine';
import { publicKeysRepo, rolesRepo, snapshotsRepo } from '@adminium/meta';

import { ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { PRICE_ADJUSTER, marketManifest, priceKitFiles, priceKitManifest } from './fixtures/price-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { ledgerApp, type LedgerApp } from './ledger-app.helpers.js';
import { guest } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

type Doc = Record<string, unknown>;
const UNHELD = { where: [{ column: 'public_name', eq: 'Reward' }, { column: 'sale_row', set: true }] };

function kit(unheld: Doc | undefined): Doc {
  const manifest = priceKitManifest();
  const adjuster = { ...PRICE_ADJUSTER, vouchers: { ...PRICE_ADJUSTER.vouchers, ...(unheld === undefined ? {} : { unheld }) } };
  return { ...manifest, compatibility: { minAdminiumVersion: '0.4.17' }, addOn: { ...(manifest['addOn'] as Doc), adjuster } };
}

/** A shop with a till that reads vouchers but never a code, one that reads some of them, and one that reads none. */
function shop(): Doc {
  const own = ['orders', 'order_lines', 'order_codes'].flatMap((table) => ['read', 'create', 'update', 'import'].map((action) => `table:@${table}:${action}`));
  const role = (key: string, limit?: Doc) => ({
    key,
    name: key,
    permissions: own,
    ...(limit === undefined ? {} : { tables: [{ addOn: 'price-kit', table: 'vouchers', actions: ['read'], limit: { readable: ['id', 'worth', 'value', 'status', 'uses_left'], ...limit } }] }),
  });
  return marketManifest({
    compatibility: { minAdminiumVersion: '0.4.17', engines: ['postgres', 'mysql', 'sqlite'] },
    roles: [role('till', {}), role('some', { rows: { read: { reach: 'all', while: { column: 'worth', in: ['thing'] } } } }), role('blind')],
    frontends: [
      { side: 'staff', kind: 'none' },
      { side: 'customer', kind: 'none' },
    ],
    publicAccess: [
      {
        table: 'orders',
        methods: ['POST'],
        select: ['id', 'discount', 'total'],
        writable: ['note'],
        children: { order_lines: { via: 'order_id', writable: ['unit_price', 'qty'], select: ['id'], min: 1, max: 5 }, order_codes: { via: 'order_id', writable: ['typed'], select: ['typed'], max: 4 } },
        humanCheck: true,
      },
    ],
  });
}

describe.each(LEGS)('a voucher with no holder, named at the desk — %s', (dialect, available) => {
  let s: LedgerApp;
  let from = 0;
  const id = { reward: 1, plain: 2, held: 3, second: 4, unmade: 5, third: 6, fourth: 7 };

  const seed = async (app: LedgerApp) => {
    const row = (key: number, name: string, sale: string | null, holder: string | null) => `(${String(key)}, 'KADE0000000${String(key)}', 'amount', 5, 1, 1, 'issued', '${name}', ${sale === null ? 'NULL' : `'${sale}'`}, ${holder === null ? 'NULL' : `'${holder}'`})`;
    await app.rows(
      `INSERT INTO price_kit_vouchers (id, code, worth, {value}, units, uses_left, status, public_name, sale_row, holder_key) VALUES ` +
        [row(1, 'Reward', '1', null), row(2, 'Gift', '1', null), row(3, 'Reward', '1', 'k-somebody'), row(4, 'Reward', '1', null), row(5, 'Reward', null, null), row(6, 'Reward', '1', null), row(7, 'Reward', '1', null)].join(', '),
    );
  };
  /** An order of one line at 20.00, and what naming this voucher on it answers. */
  const order = async (app = s) => {
    const made = await app.made(app.make('boss', 'market_orders', { note: 'x' }));
    await app.made(app.make('boss', 'market_order_lines', { order_id: made, unit_price: '20.00', qty: 1 }));
    return made;
  };
  const name = (who: string, on: number, typed: string, more: Doc = {}, app = s) => app.make(who, 'market_order_codes', { order_id: on, typed, ...more });
  const off = async (on: number, app = s) => Number((await app.rows(`SELECT discount FROM market_orders WHERE id = ${String(on)}`))[0]!['discount']);
  /** A child list as the data routes name it: the relation's id. */
  let lists: Record<string, string> = {};
  const listOf = (table: string): string => lists[table]!;
  const cookieOf = async (who: string) => {
    const res = await s.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.15.0.${String((from += 1))}`, payload: { email: `${who}@ledger-app.test`, password: ADMIN_PASSWORD } });
    return sessionCookie(res.headers['set-cookie']);
  };
  const said = (body: string) => body.replace(/"requestId":"[^"]*"/, '').replace(/held:\d+/g, 'held:?');

  beforeAll(async () => {
    if (!available) return;
    const add = kit(UNHELD);
    s = await ledgerApp(dialect, shop(), { kit: add, files: priceKitFiles(add), attach: true, install: { publicAccess: true }, people: { till: ['market-till'], some: ['market-some'], blind: ['market-blind'] } });
    await seed(s);
    const model = parseDatabaseModel((await snapshotsRepo(s.h.meta).latest(s.h.connectionId))!.schema);
    lists = Object.fromEntries(['market_order_lines', 'market_order_codes'].map((child) => [child, model.relations.find((relation) => relation.through === null && relation.from.tableId === s.t(child) && relation.to.tableId === s.t('market_orders'))!.id]));
  }, 240_000);
  afterAll(async () => {
    await s?.close();
  });

  it.skipIf(!available)('is taken from somebody who may read that row, though not its code', async () => {
    const on = await order();
    const res = await name('till', on, `held:${String(id.reward)}`);
    expect(res.statusCode, res.body).toBe(201);
    expect(await off(on)).toBe(5);
    // Whoever changes the order next keeps what it took: somebody who may not read the row, too.
    const [line] = await s.rows(`SELECT id FROM market_order_lines WHERE order_id = ${String(on)}`);
    const more = await s.change('blind', 'market_order_lines', line!['id'], { qty: 2 });
    expect(more.statusCode, more.body).toBe(200);
    expect(await off(on)).toBe(5);
  });

  it.skipIf(!available)('is a code nobody knows to whoever may not read it, the same as a key of no row', async () => {
    const on = await order();
    const nothing = await name('blind', on, 'held:999');
    expect(nothing.statusCode).toBeGreaterThanOrEqual(400);
    expect(nothing.body).toContain('unknown');
    for (const who of ['blind', 'some']) {
      const res = await name(who, on, `held:${String(id.second)}`);
      expect([who, res.statusCode, said(res.body)]).toEqual([who, nothing.statusCode, said(nothing.body)]);
    }
    // Nor with the link sent along, nor by typing another key over one that stands.
    expect((await name('blind', on, `held:${String(id.second)}`, { voucher_id: id.second })).statusCode).toBeGreaterThanOrEqual(400);
    const code = await s.made(name('till', on, `held:${String(id.second)}`));
    expect((await s.change('blind', 'market_order_codes', code, { typed: `held:${String(id.third)}` })).statusCode).toBeGreaterThanOrEqual(400);
    expect(await off(on)).toBe(5);
    expect(await s.rows(`SELECT voucher_id FROM market_order_codes WHERE order_id = ${String(on)}`)).toEqual([{ voucher_id: id.second }]);
  });

  it.skipIf(!available)('typed before there is anything to take it off, it is still the order\'s own when somebody else goes on', async () => {
    const on = await s.made(s.make('boss', 'market_orders', { note: 'x' }));
    const typed = await name('till', on, `held:${String(id.fourth)}`);
    expect(typed.statusCode, typed.body).toBe(201);
    const line = await s.make('blind', 'market_order_lines', { order_id: on, unit_price: '20.00', qty: 1 });
    expect(line.statusCode, line.body).toBe(201);
    expect(await off(on)).toBe(5);
  });

  it.skipIf(!available)('stays on the order it was named for: moved to another, it is named anew by whoever moves it', async () => {
    const mover = async (who: string, to: number) => {
      const from = await order();
      const code = await s.made(name('till', from, `held:${String(id.fourth)}`));
      const res = await s.change(who, 'market_order_codes', code, { order_id: to });
      return { from, code, res };
    };
    const mine = await order();
    const refused = await mover('blind', mine);
    expect(refused.res.statusCode, refused.res.body).toBeGreaterThanOrEqual(400);
    expect(refused.res.body).toContain('unknown');
    expect([await off(refused.from), await off(mine)]).toEqual([5, 0]);
    // Somebody who reads that voucher may.
    const may = await mover('till', mine);
    expect(may.res.statusCode, may.res.body).toBe(200);
    expect([await off(may.from), await off(mine)]).toEqual([0, 5]);
  });

  it.skipIf(!available)('is shown before the order is saved, by the same rule', async () => {
    const quote = (who: string, key: number) =>
      s.send(who, 'POST', `/api/v1/data/${s.h.connectionId}/${s.t('market_orders')}/dry-run`, { values: { note: 'x' }, children: { [listOf('market_order_lines')]: [{ values: { unit_price: '20.00', qty: 1 } }], [listOf('market_order_codes')]: [{ values: { typed: `held:${String(key)}` } }] } });
    const shown = await quote('till', id.third);
    expect(shown.statusCode, shown.body).toBe(200);
    expect(shown.body).toContain('"applied":[{');
    const blind = await quote('blind', id.third);
    expect(said(blind.body)).toBe(said((await quote('blind', 999)).body));
    expect(blind.body).toContain('unknown');
  });

  it.skipIf(!available)('no import brings the link of a voucher its person may not read, so no row poses as one the order has', async () => {
    const on = await order();
    const bring = async (who: string, voucher: number): Promise<number> => {
      const up = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=codes.csv', headers: { cookie: (await cookieOf(who)), 'content-type': 'text/csv' }, payload: `order,typed,voucher\n${String(on)},held:${String(voucher)},${String(voucher)}\n` });
      expect(up.statusCode, up.body).toBeLessThan(300);
      const made = await s.send(who, 'POST', '/api/v1/imports', {
        fileId: (up.json() as { data: { fileId: string } }).data.fileId,
        connectionId: s.h.connectionId,
        table: s.t('market_order_codes'),
        mapping: { columns: [{ from: 'order', to: 'order_id' }, { from: 'typed', to: 'typed' }, { from: 'voucher', to: 'voucher_id' }] },
        options: { mode: 'insert' },
      });
      expect(made.statusCode, made.body).toBeLessThan(300);
      const run = await s.send(who, 'POST', `/api/v1/imports/${(made.json() as { data: { import: { id: string } } }).data.import.id}/run`);
      expect(run.statusCode, run.body).toBeLessThan(300);
      await s.jobs();
      return Number((await s.rows(`SELECT COUNT(*) AS n FROM market_order_codes WHERE order_id = ${String(on)} AND voucher_id = ${String(voucher)}`))[0]!['n']);
    };
    // One there is, one there is not, one somebody holds: refused alike.
    for (const voucher of [id.third, 999, id.held]) expect([voucher, await bring('blind', voucher)]).toEqual([voucher, 0]);
    expect(await bring('till', id.third)).toBe(1);
    // The same while the owner has the add-on switched off for the app: its vouchers are still there to be read.
    const switched = async (enabled: boolean) => {
      const res = await s.h.inject({ method: 'PATCH', url: '/add-ons/price-kit', payload: { attachedTo: 'market', enabled } });
      expect(res.statusCode, res.body).toBe(200);
    };
    await switched(false);
    try {
      expect(await bring('blind', id.fourth)).toBe(0);
      expect(await bring('till', id.fourth)).toBe(1);
    } finally {
      await switched(true);
      await s.rows(`DELETE FROM market_order_codes WHERE voucher_id = ${String(id.fourth)}`);
    }
  });

  it.skipIf(!available)('only for the rows the add-on says: another kind, one that misses a condition, and one with a holder keep their rules', async () => {
    const on = await order();
    const nothing = await name('boss', on, 'held:999');
    for (const key of [id.plain, id.unmade]) expect(said((await name('boss', on, `held:${String(key)}`)).body)).toBe(said(nothing.body));
    const held = await name('boss', on, `held:${String(id.held)}`);
    expect(held.statusCode).toBe(nothing.statusCode);
    expect(held.body).toContain('needs-customer');
    expect(await off(on)).toBe(0);
  });

  it.skipIf(!available)('never through the public key, and never through a server\'s key', async () => {
    const [key] = (await publicKeysRepo(s.h.meta).listManagedBy('market')).filter((one) => one.revokedAt === null);
    const open: Served = await servePublic(s.h as never, key!.id, { ADMINIUM_DATA_DIR: s.h.dataDir });
    const g = guest(open, s.h as never);
    const ask = (typed: string) => g.request('POST', '/records/market_orders', { proof: 'write', payload: { values: {}, children: { order_lines: [{ values: { unit_price: '20.00', qty: 1 } }], order_codes: [{ values: { typed } }] } } });
    const nothing = await ask('held:999');
    const named = await ask(`held:${String(id.third)}`);
    expect(nothing.statusCode).toBeGreaterThanOrEqual(400);
    expect(nothing.body).toContain('unknown');
    expect([named.statusCode, said(named.body)]).toEqual([nothing.statusCode, said(nothing.body)]);
    await open.close();

    const role = (await rolesRepo(s.h.meta).findBySlug('super-admin'))!;
    const minted = await s.send('boss', 'POST', '/api/v1/api-keys', { name: 'Books', roleId: role.id });
    expect(minted.statusCode, minted.body).toBeLessThan(300);
    const token = (minted.json() as { token?: string; key?: string }).token ?? (minted.json() as { key: string }).key;
    const on = await order();
    const res = await s.app.inject({ method: 'POST', url: `/api/v1/data/${s.h.connectionId}/${s.t('market_order_codes')}`, headers: { authorization: `Bearer ${token}` }, payload: { values: { order_id: on, typed: `held:${String(id.third)}` } } });
    expect(said(res.body)).toBe(said((await name('boss', on, 'held:999')).body));
    expect(await off(on)).toBe(0);
  });
});

describe('without the word', () => {
  it('a voucher with no holder has no name but its code', async () => {
    const add = kit(undefined);
    const s = await ledgerApp('sqlite', shop(), { kit: add, files: priceKitFiles(add), attach: true });
    try {
      await s.rows(`INSERT INTO price_kit_vouchers (id, code, worth, value, units, uses_left, status, public_name, sale_row) VALUES (1, 'KADE00000001', 'amount', 5, 1, 1, 'issued', 'Reward', '1')`);
      const on = await s.made(s.make('boss', 'market_orders', { note: 'x' }));
      await s.made(s.make('boss', 'market_order_lines', { order_id: on, unit_price: '20.00', qty: 1 }));
      expect((await s.make('boss', 'market_order_codes', { order_id: on, typed: 'held:1' })).statusCode).toBeGreaterThanOrEqual(400);
      expect((await s.make('boss', 'market_order_codes', { order_id: on, typed: 'VC-KADE00000001' })).statusCode).toBe(201);
    } finally {
      await s.close();
    }
  }, 120_000);
});

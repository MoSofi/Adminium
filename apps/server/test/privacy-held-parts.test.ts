// SPDX-License-Identifier: MIT
/**
 * What hangs on somebody's own row of value by a declared link goes with them,
 * however they are found (`held-links.ts`): straight, through a row between,
 * and a link further; in the list, the preview, the download, "My data" and
 * the erasure alike. A row that names somebody else as well stays out. An
 * erasure is done only when a second search finds nothing.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { erasePerson, erasePersonOf, type EraseDeps } from '../src/privacy/erase.js';
import { forgetHeld, heldIndex, holderTablesOn } from '../src/privacy/held-values.js';
import { myDataOf } from '../src/privacy/my-data.js';
import { installedCustomerKey } from '../src/public-api/customer-key.js';
import { LEGS } from './invoicing-install.helpers.js';
import { privacyWorld, type World } from './privacy-world.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

type Line = { id: string; by: string; name: string | null; holds: { kind: string; label: string | null; count: number }[] };

describe.each(LEGS)('the parts of what somebody holds — %s', (dialect, available) => {
  let w: World;
  const q = (value: string | number | null): string => (value === null ? 'null' : typeof value === 'number' ? String(value) : `'${value}'`);
  const member = (id: number, name: string | null, email: string | null, mobile: string | null, broughtBy: number | null = null) =>
    w.h.rows(`insert into wallet_members (id, status, uses_left, email, name, mobile, brought_by) values (${[id, 'used', 0, email, name, mobile, broughtBy].map(q).join(', ')})`);
  const lot = (id: number, email: string | null, links: { member?: number; buy?: number; to?: number }) =>
    w.h.rows(`insert into wallet_lots (id, status, uses_left, member_id, buy_id, to_member_id, email) values (${[id, 'used', 0, links.member ?? null, links.buy ?? null, links.to ?? null, email].map(q).join(', ')})`);
  const buy = (id: number, of: number) => w.h.rows(`insert into wallet_buys (id, member_id, till) values (${String(id)}, ${String(of)}, 'Front')`);
  const voucher = (id: number, of: number, email: string | null, name: string | null) => w.h.rows(`insert into wallet_vouchers (id, status, uses_left, lot_id, holder_email, holder_name) values (${[id, 'used', 0, of, email, name].map(q).join(', ')})`);
  /** The address each of these rows holds now. */
  const holding = async (table: 'members' | 'lots' | 'vouchers', ids: readonly number[]) => {
    const column = table === 'vouchers' ? 'holder_email' : 'email';
    const rows = await w.h.rows(`select id, ${column} as held from wallet_${table} where id in (${ids.join(', ')}) order by id`);
    return Object.fromEntries(rows.map((row) => [Number(row['id']), row['held']]));
  };
  const lines = async (asked: Record<string, unknown>): Promise<Line[]> => {
    const found = await w.post('find', asked);
    expect(found.status, found.raw).toBe(200);
    return found.data['people'] as Line[];
  };
  const keysIn = (file: string | undefined): number[] => (file === undefined ? [] : (JSON.parse(file) as { id: unknown }[]).map((row) => Number(row.id)).sort((a, b) => a - b));

  beforeAll(async () => {
    if (available) w = await privacyWorld(dialect);
  }, 300_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  it.skipIf(!available)('go with a member found by the mobile: a link, a row between, a link to a link', async () => {
    const [max, lea] = ['max@home.example', 'lea@home.example'];
    await member(100, 'Max Bell', max, '+4531555100');
    await member(101, 'Lea Stone', lea, '+4531555101');
    await buy(100, 100);
    await lot(100, max, { member: 100 });
    await lot(101, max, { buy: 100 });
    await voucher(100, 101, max, null);
    await voucher(101, 101, null, 'Max  bell');
    // Somebody else is on these as well: by a name, by an address, by a second link, and one who was brought in.
    await voucher(102, 101, max, 'Lea Stone');
    await voucher(103, 101, 'ida@home.example', null);
    await lot(102, null, { member: 100, to: 101 });
    await member(102, null, null, '+4531555102', 100);
    await member(103, null, null, null, 100);

    const found = await lines({ phone: '+4531555100' });
    expect(found.map((one) => one.name)).toEqual(['Max Bell']);
    const file = await w.files('exports', { phone: '+4531555100' });
    expect([keysIn(file['held-wallet-members.json']), keysIn(file['held-wallet-lots.json']), keysIn(file['held-wallet-vouchers.json']), keysIn(file['held-wallet-buys.json'])]).toEqual([[100], [100, 101], [100, 101], [100]]);
    expect(Object.values(file).join('\n')).not.toMatch(/Lea|lea@|ida@|555102/);
    const goes = (await w.post('erase/preview', { phone: '+4531555100' })).data['goes'] as { table?: string; held?: true; count: number }[];
    expect(goes.filter((one) => one.held === true).map((one) => one.count).sort()).toEqual([1, 2, 2]);

    const erased = await w.post('erase', { phone: '+4531555100', confirm: '+4531555100' });
    expect([erased.status, erased.data['done']], erased.raw).toEqual([200, true]);
    expect([await holding('members', [100, 101]), await holding('lots', [100, 101])]).toEqual([{ 100: null, 101: lea }, { 100: null, 101: null }]);
    expect(await holding('vouchers', [100, 102, 103])).toEqual({ 100: null, 102: max, 103: 'ida@home.example' });
    const names = await w.h.rows('select id, holder_name from wallet_vouchers where id in (101, 102) order by id');
    expect(names.map((row) => row['holder_name'])).toEqual([null, 'Lea Stone']);
    // Another member's row is not theirs because it says who brought them in, nor is a transfer to somebody.
    const marked = async (table: string, ids: string) => (await w.h.rows(`select forgotten from wallet_${table} where id in (${ids}) order by id`)).map((row) => [true, 1].includes(row['forgotten'] as never));
    expect([await marked('members', '101, 102, 103'), await marked('lots', '102')]).toEqual([[false, false, false], [false]]);
    expect((await w.h.rows('select mobile from wallet_members where id = 102'))[0]!['mobile']).toBe('+4531555102');
  });

  it.skipIf(!available)('are on the line of the one they hang on, and a row nobody’s link leads to is on its own', async () => {
    const family = 'berg@home.example';
    await member(110, 'Ole Berg', family, null);
    await member(111, null, null, '+4531555111');
    await lot(110, family, { member: 110 });
    await lot(111, family, {});
    await voucher(110, 110, family, null);
    const found = await lines({ address: family });
    expect(found.map((one) => [one.by, one.name])).toEqual([['own', 'Ole Berg'], ['address', null]]);
    const counted = (line: Line) => line.holds.reduce((sum, one) => sum + one.count, 0);
    expect(found.map(counted)).toEqual([3, 1]);
    const file = await w.files('exports', { address: family, people: [found[0]!.id] });
    expect([keysIn(file['held-wallet-lots.json']), keysIn(file['held-wallet-vouchers.json'])]).toEqual([[110], [110]]);
    const erased = await w.post('erase', { address: family, people: [found[0]!.id], confirm: 'Ole Berg' });
    expect([erased.status, erased.data['done']], erased.raw).toEqual([200, true]);
    expect([await holding('members', [110]), await holding('lots', [110, 111]), await holding('vouchers', [110])]).toEqual([{ 110: null }, { 110: null, 111: family }, { 110: null }]);
  });

  it.skipIf(!available)('stay with whom each hangs on where two share the address, in "My data" too', async () => {
    const family = 'moss@home.example';
    await w.h.rows(`insert into club_people (id, name, email, sign_in_email) values (120, 'Ida Moss', '${family}', '${family}')`);
    await member(120, 'Ida Moss', family, null);
    await member(121, 'Kai Moss', family, null);
    await lot(120, family, { member: 120 });
    await lot(121, family, { member: 121 });
    await lot(122, family, { member: 120, to: 121 });
    const found = await lines({ address: family });
    expect(found.map((one) => one.name)).toEqual(['Ida Moss', 'Kai Moss', null]);

    const table = (await loadSnapshotView(w.h.meta, w.h.connectionId, { forPrivacy: true })).table('club_people').id;
    const mine = await myDataOf({ ...w.deps }, { address: family, own: { connectionId: w.h.connectionId, table, key: '120' } }, null);
    const of = (id: string) => mine.found.sources.find((one) => one.id === id)?.keys.map(Number).sort();
    expect([of('held-wallet-members'), of('held-wallet-lots')]).toEqual([[120], [120, 122]]);
    // The one that names both is there by the address alone, and says so; what hangs on their own row is theirs.
    expect(mine.byAddressAlone).toEqual([{ file: 'held-wallet-lots', count: 1, keys: ['122'] }]);

    const erased = await w.post('erase', { address: family, people: [found[1]!.id], confirm: 'Kai Moss' });
    expect([erased.status, erased.data['done']], erased.raw).toEqual([200, true]);
    expect([await holding('members', [120, 121]), await holding('lots', [120, 121, 122])]).toEqual([{ 120: family, 121: null }, { 120: family, 121: null, 122: family }]);
  });

  it.skipIf(!available)('go with a member who gave no address; an address nobody can place stays', async () => {
    await member(130, 'Uli Dahl', null, '+4531555130');
    await lot(130, null, { member: 130 });
    await lot(131, 'present@home.example', { member: 130 });
    await voucher(130, 130, null, 'Uli Dahl');
    const file = await w.files('exports', { phone: '+4531555130' });
    expect([keysIn(file['held-wallet-lots.json']), keysIn(file['held-wallet-vouchers.json'])]).toEqual([[130], [130]]);
    const erased = await w.post('erase', { phone: '+4531555130', confirm: '+4531555130' });
    expect([erased.status, erased.data['done']], erased.raw).toEqual([200, true]);
    expect(await holding('lots', [130, 131])).toEqual({ 130: null, 131: 'present@home.example' });
    expect((await w.h.rows('select holder_name from wallet_vouchers where id = 130'))[0]!['holder_name']).toBeNull();
  });

  it.skipIf(!available)('an erasure is not done while a second search finds one, and is once it went on', async () => {
    const address = 'nia@home.example';
    await member(140, 'Nia Holm', address, null);
    await lot(140, address, { member: 140 });
    // A sale saved while the erasure ran, once with a link and once with the address alone.
    const late: EraseDeps = {
      ...w.deps,
      calendars: {
        onErased: async () => {
          await lot(141, address, { member: 140 });
          await lot(142, address, {});
          return { events: 0, accounts: 0 };
        },
      },
    };
    const first = await erasePerson(late, address);
    expect([first.done, await holding('lots', [140, 141, 142])]).toEqual([false, { 140: null, 141: address, 142: address }]);
    const again = await erasePersonOf(w.deps, { address, rows: [], except: [] });
    expect([again.done, await holding('lots', [141, 142])]).toEqual([true, { 141: null, 142: null }]);
  });

  it.skipIf(!available)('go when the person asks on a public page, by the link and not by a typed address', async () => {
    const address = 'pim@home.example';
    await w.h.rows(`insert into wallet_members (id, status, uses_left, email, member_key, name) values (150, 'used', 0, '${address}', '${installedCustomerKey(w.h.connectionId, address)}', 'Pim Vos')`);
    await lot(150, address, { member: 150 });
    await lot(151, address, {});
    const view = await loadSnapshotView(w.h.meta, w.h.connectionId, { forPrivacy: true });
    const { db, dialect: engine } = await w.h.manager.data(w.h.connectionId);
    const tables = await holderTablesOn(w.h.meta, w.h.connectionId, view);
    const outcome = await forgetHeld(db, engine, view, await heldIndex(w.h.meta, w.h.connectionId, view), tables, { address, key: installedCustomerKey(w.h.connectionId, address) }, Date.now());
    expect(outcome).toEqual({ kept: 0, emptied: 2 });
    expect([await holding('members', [150]), await holding('lots', [150, 151])]).toEqual([{ 150: null }, { 150: null, 151: address }]);
  });
});

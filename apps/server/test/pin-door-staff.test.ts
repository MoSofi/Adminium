// SPDX-License-Identifier: MIT
/** WHO LOOKS AFTER THE TABLETS, on SQLite, PostgreSQL and MySQL: each asked as themselves, with the role they really hold. */
import { PIN_DOORS_FLOOR } from '@adminium/manifest';
import { NO_MAILBOX_DOMAIN, notificationsRepo, pinDoorsRepo, settingsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { encryptSecret } from '../src/config/secrets.js';
import { emailSecretKey } from '../src/email/config.js';
import { tidyPinDoors } from '../src/pin/tidy.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { DAY, DOOR, instant, MINUTE, permissionsOf, pinWorld, rotaTable, type PinWorld, type Staff } from './pin-door.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: PIN_DOORS_FLOOR }));
vi.setConfig({ testTimeout: 120_000 });
const query = 'addOn=rota&door=clock';

describe.each(LEGS)('a PIN door for staff — %s', (dialect, available) => {
  let w: PinWorld;
  let shelf: { token: string; id: string };
  let nord: { token: string; id: string };
  const test = it.skipIf(!available);
  const status = async (who: Staff, method: 'GET' | 'POST' | 'DELETE', path: string, payload?: unknown) => (await w.staff(who, method, path, payload)).statusCode;

  beforeAll(async () => {
    if (!available) return;
    w = await pinWorld(dialect);
    shelf = await w.tablet('Oven shelf', 1, 'lena');
    nord = await w.tablet('Door', 2, 'pat');
  }, 240_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  test('shows a lead their own place, whoever may change places all of them, and anybody else nothing', async () => {
    const read = async (who: Staff) => (await w.staff(who, 'GET', `pin-devices?${query}`)).json().data;
    expect(await read('lena')).toMatchObject({ places: [{ key: '1', name: 'Mitte' }], devices: [{ id: shelf.id, label: 'Oven shelf', place: '1', state: 'on' }] });
    expect((await read('pat')).devices.map((one: { id: string }) => one.id)).toEqual([nord.id]);
    expect((await read('boss')).devices).toHaveLength(2);
    expect((await read('owner')).places).toHaveLength(2);
    for (const who of ['will', 'zoe'] as const) {
      expect(await status(who, 'GET', `pin-devices?${query}`)).toBe(404);
      expect(await status(who, 'GET', `pin-codes?${query}`)).toBe(404);
      expect(await status(who, 'GET', `pin-noted?${query}`)).toBe(404);
      expect(await status(who, 'POST', 'pin-devices', { ...DOOR, label: 'Mine', place: '1' })).toBe(404);
      expect(await status(who, 'POST', 'pin-codes/1/reset', DOOR)).toBe(404);
      expect(await status(who, 'DELETE', `pin-devices/${shelf.id}`)).toBe(404);
    }
    expect((await w.served.composed.app.inject({ method: 'GET', url: `/api/v1/pin-devices?${query}` })).statusCode).toBe(401);
  });

  test('lets no lead near another place: its tablets, its people, its presses', async () => {
    await w.pinFor(nord.token, 5, '7391', 'pat');
    await w.open(nord.token, 5, '0000');
    const [press] = await w.noted('pat');
    expect(press).toMatchObject({ person: { row: '5', name: 'Pat H.' }, why: 'wrong', place: '2' });
    for (const [method, path, body] of [
      ['POST', 'pin-devices', { ...DOOR, label: 'Mine', place: '2' }],
      ['DELETE', `pin-devices/${nord.id}`, undefined],
      ['POST', `pin-devices/${nord.id}/fine`, undefined],
      ['POST', 'pin-codes/5/reset', DOOR],
      ['GET', `pin-codes?${query}&place=2`, undefined],
      ['GET', `pin-noted?${query}&place=2`, undefined],
      ['POST', `pin-noted/${String(press!['id'])}/settle`, { count: true, act: 'in' }],
    ] as const) {
      expect(await status('lena', method, path, body), `${method} ${path}`).toBe(404);
    }
    expect(await w.noted('lena')).toEqual([]);
    expect(await w.taps()).toEqual([]);
    // Ali works at both, on a row for each, with one PIN.
    await w.pinFor(shelf.token, 2, '3691', 'lena');
    expect(await w.open(nord.token, 3, '3691')).toMatchObject({ state: 'open' });
    // …and stands at no tablet with his row of the other place.
    expect(await w.open(nord.token, 2, '3691')).toMatchObject({ state: 'noted' });
  });

  test('ends a lead’s say the moment they lead no more', async () => {
    const lead = dialect === 'mysql' ? '`lead`' : 'lead';
    await w.sql(`UPDATE rota_members SET ${lead} = ${dialect === 'postgres' ? 'false' : '0'} WHERE id = 4`);
    expect(await status('lena', 'GET', `pin-devices?${query}`)).toBe(404);
    await w.sql(`UPDATE rota_members SET ${lead} = ${dialect === 'postgres' ? 'true' : '1'} WHERE id = 4`);
    expect(await status('lena', 'GET', `pin-devices?${query}`)).toBe(200);
    // …or stand on its list no more, whatever else their row still says.
    await w.sql(`UPDATE rota_members SET active = ${dialect === 'postgres' ? 'false' : '0'} WHERE id = 4`);
    expect(await status('lena', 'POST', 'pin-codes/1/reset', DOOR)).toBe(404);
    await w.sql(`UPDATE rota_members SET active = ${dialect === 'postgres' ? 'true' : '1'} WHERE id = 4`);
  });

  test('holds a role that may change some places to those', async () => {
    const role = (await w.h.meta.db.selectFrom('adminium_roles').select('id').where('slug', '=', 'rota-planner').executeTakeFirst())!;
    const resource = `${w.h.connectionId}/${await rotaTable(w.h, 'places')}`;
    const held = (await permissionsOf(w.h).find(role.id, 'table', resource))!;
    const grant = (actions: object) => permissionsOf(w.h).grant(role.id, 'table', resource, actions as never);
    try {
      await grant({ ...(held.actions as object), update: false });
      expect(await status('boss', 'GET', `pin-devices?${query}`)).toBe(404);
      await grant({ ...(held.actions as object), rowLimit: { update: { reach: 'all', while: { column: 'name', in: ['Nord'] } } } });
      expect((await w.staff('boss', 'GET', `pin-devices?${query}`)).json().data.places).toEqual([{ key: '2', name: 'Nord' }]);
      expect(await status('boss', 'DELETE', `pin-devices/${shelf.id}`)).toBe(404);
    } finally {
      await grant(held.actions as object);
    }
    expect(await status('boss', 'GET', `pin-devices?${query}`)).toBe(200);
  });

  test('connects one tablet with one code, for ten minutes', async () => {
    const offer = async () => (await w.staff('lena', 'POST', 'pin-devices', { ...DOOR, label: 'Till', place: '1', language: 'de-DE' })).json().data;
    const { code } = await offer();
    expect(code).toMatch(/^\d{6}$/);
    const both = await Promise.all([w.door('pair', { code }), w.door('pair', { code })]);
    expect(both.map((res) => res.statusCode).sort()).toEqual([200, 404]);
    const token = both.find((res) => res.statusCode === 200)!.json().token;
    expect((await w.door('names', { device: token })).json()).toMatchObject({ language: 'de-DE', title: 'Kommen und Gehen' });
    const late = await offer();
    w.later(11 * MINUTE);
    expect((await w.door('pair', { code: late.code })).json()).toEqual({ error: 'old' });
    expect((await w.door('pair', { code: '000001' })).json()).toEqual({ error: 'wrong' });
    // Ten a network in ten minutes: a million codes are out of reach.
    let last = 0;
    for (let i = 0; i < 12; i += 1) last = (await w.door('pair', { code: `0000${String(10 + i)}` })).statusCode;
    expect(last).toBe(429);
    w.later(11 * MINUTE);
  });

  test('tells a person at once of a new start code: by their account, by mail, else on the tablet', async () => {
    const of = async (user: string) => (await notificationsRepo(w.h.meta).listForUser(user)).filter((one) => one.kind === 'pin.new-code');
    await w.pinFor(shelf.token, 7, '6284', 'lena');
    const [note] = await of(w.people.zoe);
    expect(note!.body).toContain('Lena made you a new start code');
    // No mail goes from this server, so the tablet says it after a right PIN, from the second start code on: for a week, for the first to type it may be whoever made it.
    expect(await w.open(shelf.token, 7, '6284')).toMatchObject({ state: 'open', newCode: null });
    const at = Date.now();
    await w.pinFor(shelf.token, 7, '7391', 'boss');
    expect(await w.open(shelf.token, 7, '7391')).toMatchObject({ newCode: { by: 'Boss', at: new Date(at).toISOString() } });
    expect(await w.open(shelf.token, 7, '7391')).toMatchObject({ newCode: { by: 'Boss' } });
    // Each tap says which start code its PIN goes back to.
    await w.press(shelf.token, 7, '7391', 'in');
    expect((await w.taps()).at(-1)).toMatchObject({ code_round: 2 });
    // …and whoever looks after the place can say whose hand that was.
    const codes = (await w.staff('lena', 'GET', `pin-codes?${query}`)).json().data as { person: string; lastCode: unknown }[];
    expect(codes.find((one) => one.person === '7')!.lastCode).toEqual({ round: 2, at: new Date(at).toISOString(), by: 'Boss' });
    w.later(7 * DAY);
    expect(await w.open(shelf.token, 7, '7391')).toMatchObject({ state: 'open', newCode: null });
  });

  test('says "told" only of a mail that went to a mailbox', async () => {
    await settingsRepo(w.h.meta).set('email.smtp', { host: 'localhost', port: 587, user: 'p', passEncrypted: encryptSecret('x', emailSecretKey(TEST_SECRET)), from: 'Rota <hello@rota.example>', secure: false } as never);
    const users = (email: string) => w.h.meta.db.updateTable('adminium_users').set({ email }).where('id', '=', w.people.zoe).execute();
    const told = async () => (await w.staff('lena', 'POST', 'pin-codes/7/reset', DOOR)).json().data.told;
    try {
      expect(await told()).toBe(true);
      // Somebody who signs in with a name has none.
      await users(`zoe@${NO_MAILBOX_DOMAIN}`);
      expect(await told()).toBe(false);
    } finally {
      await users('zoe@rota.test');
      await settingsRepo(w.h.meta).set('email.smtp', null as never);
      await w.pinFor(shelf.token, 7, '7391');
    }
  });

  test('lets somebody signed in set their own PIN, and nobody else’s', async () => {
    expect((await w.staff('zoe', 'GET', `pin-codes/mine?${query}`)).json().data).toEqual({ state: 'set', digits: 4 });
    expect((await w.staff('zoe', 'POST', 'pin-codes/mine', { ...DOOR, pin: '5555' })).statusCode).toBe(422);
    expect((await w.staff('zoe', 'POST', 'pin-codes/mine', { ...DOOR, pin: '8026' })).json().data).toEqual({ state: 'set', digits: 4 });
    expect(await w.open(shelf.token, 7, '7391')).toMatchObject({ state: 'noted' });
    expect(await w.open(shelf.token, 7, '8026')).toMatchObject({ state: 'open' });
    // Will stands on no list.
    expect(await status('will', 'POST', 'pin-codes/mine', { ...DOOR, pin: '8026' })).toBe(404);
  });

  test('counts a noted press once, by hand, with its own time, or closes it', async () => {
    w.later(MINUTE);
    const said = new Date().toISOString();
    await w.open(shelf.token, 2, '0000');
    w.later(MINUTE);
    await w.open(shelf.token, 2, '0001');
    const mine = (await w.noted('lena')).filter((one) => (one['person'] as { row: string } | null)?.row === '2');
    const settle = (id: unknown, body: object) => w.staff('lena', 'POST', `pin-noted/${String(id)}/settle`, body);
    expect((await settle(mine[0]!['id'], { count: true })).statusCode).toBe(422);
    const before = (await w.taps()).length;
    const both = await Promise.all([settle(mine[0]!['id'], { count: true, act: 'out' }), settle(mine[0]!['id'], { count: true, act: 'out' })]);
    expect(both.map((res) => res.statusCode).sort()).toEqual([200, 409]);
    const taps = await w.taps();
    expect(taps).toHaveLength(before + 1);
    expect([Number(taps.at(-1)!['member_id']), taps.at(-1)!['kind'], instant(taps.at(-1)!['said_at']), taps.at(-1)!['via']]).toEqual([2, 'out', said, 'tablet']);
    expect((await settle(mine[1]!['id'], { count: false })).json().data).toEqual({ outcome: 'closed' });
    expect((await settle(mine[1]!['id'], { count: true, act: 'in' })).statusCode).toBe(409);
    // Nobody known pressed: there is nobody to count it for.
    await w.open(shelf.token, 4711, '0000');
    const nobody = (await w.noted('lena')).find((one) => one['person'] === null)!;
    expect((await settle(nobody['id'], { count: true, act: 'in' })).statusCode).toBe(409);
    expect((await settle(nobody['id'], { count: false })).statusCode).toBe(200);
  });

  test('writes down who did what, and never a code or a PIN', async () => {
    const res = await w.staff('lena', 'POST', 'pin-codes/1/reset', DOOR);
    const { code } = res.json().data;
    const log = await w.h.meta.db.selectFrom('adminium_audit_log').selectAll().execute();
    const actions = new Set(log.map((row) => String((row as unknown as { action: string }).action)));
    for (const action of ['pin-tablet.offer', 'pin-code.reset', 'pin-code.own', 'pin-noted.count', 'pin-noted.close']) expect([...actions]).toContain(action);
    const ours = log.filter((row) => String((row as unknown as { action: string }).action).startsWith('pin-'));
    expect(JSON.stringify(ours)).not.toContain(`"${String(code)}"`);
    expect(JSON.stringify(ours)).not.toContain('8026');
  });

  test('forgets after a fortnight, and whoever is gone within the hour', async () => {
    const deps = { meta: w.h.meta, viewFor: (id: string, locale?: string) => factsViewFor(w.h.meta, id, locale), data: (id: string) => w.h.manager.data(id) };
    const fail = (error: unknown) => {
      throw error;
    };
    await w.open(shelf.token, 7, '0000');
    const noted = (await w.noted('lena')).length;
    expect(noted).toBeGreaterThan(0);
    await tidyPinDoors(deps, fail);
    expect(await w.noted('lena')).toHaveLength(noted);
    const pins = pinDoorsRepo(w.h.meta);
    const live = (await pins.device(shelf.id))!;
    expect(await pins.code({ installId: live.installId, door: 'clock', whoKey: '6' })).not.toBeNull();
    await w.sql('DELETE FROM rota_taps WHERE member_id = 7');
    await w.sql('DELETE FROM rota_members WHERE id = 7');
    expect((await tidyPinDoors(deps, fail)).people).toBe(1);
    expect(await pins.code({ installId: live.installId, door: 'clock', whoKey: '6' })).toBeNull();
    w.later(15 * DAY);
    await tidyPinDoors(deps, fail);
    expect(await w.noted('lena')).toEqual([]);
  });
});

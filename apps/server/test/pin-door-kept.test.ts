// SPDX-License-Identifier: MIT
/**
 * NO PRESS IS LOST, AND NO PIN OUTLIVES ITS PERSON, on SQLite, PostgreSQL and
 * MySQL: a server that stops in the middle, wrong PINs sent after right ones,
 * a page without https, a start code its maker used, somebody erased, and a
 * key that is given to somebody new.
 */
import { PIN_DOORS_FLOOR } from '@adminium/manifest';
import { pinDoorsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createPinDoor } from '../src/pin/door.js';
import { pinDoorNow, type LivePinDoor } from '../src/pin/doors.js';
import { createPinGone } from '../src/pin/gone.js';
import { createPinKeys } from '../src/pin/keys.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { LEGS } from './invoicing-install.helpers.js';
import { DAY, instant, MINUTE, pinWorld, pressId, rotaTable, type PinWorld } from './pin-door.helpers.js';
import { lockPin } from './pin-lock.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: PIN_DOORS_FLOOR }));
vi.setConfig({ testTimeout: 240_000 });

describe.each(LEGS)('presses that wait — %s', (dialect, available) => {
  let w: PinWorld;
  let shelf: { token: string; id: string };
  let lock: string;
  const test = it.skipIf(!available);

  beforeAll(async () => {
    if (!available) return;
    w = await pinWorld(dialect);
    shelf = await w.tablet('Oven shelf');
    for (const [who, pin] of [[1, '2580'], [2, '3691'], [7, '7391']] as const) await w.pinFor(shelf.token, who, pin);
    lock = (await w.door('names', { device: shelf.token, kept: 1 })).json().lock;
  }, 240_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  const alike = async () => {
    w.later(61 * MINUTE);
    await Promise.all(Array.from({ length: 30 }, (_, i) => w.open(shelf.token, `nobody-${String(i)}`, '0000')));
    w.later(MINUTE);
  };
  const kept = (person: string, pin: string | null, at: number, act = 'in') => {
    const about = { person, act, key: pressId(), saidAt: new Date(at).toISOString() };
    return { ...about, by: 'row', sealed: pin === null ? null : lockPin(lock, pin, about) };
  };
  const send = async (items: unknown[]) => expect((await w.door('queue', { device: shelf.token, items, more: true })).statusCode).toBe(200);
  const fine = async () => (await w.staff('lena', 'POST', `pin-devices/${shelf.id}/fine`)).json().data.counted as number;
  const of = (all: Record<string, unknown>[], row: string) => all.filter((one) => (one['person'] as { row: string } | null)?.row === row);

  test('a server that stops while a held press is written leaves it waiting, and the next one writes it once', async () => {
    await alike();
    const at = new Date().toISOString();
    await w.press(shelf.token, 1, '2580', 'out');
    const viewFor = (id: string, locale?: string) => factsViewFor(w.h.meta, id, locale);
    const data = (id: string) => w.h.manager.data(id);
    let writing: () => void = () => undefined;
    const begun = new Promise<void>((resolve) => (writing = resolve));
    // Its write has begun, and nothing after it ever runs.
    const stopped = createPinDoor({
      meta: w.h.meta,
      secret: 'x'.repeat(32),
      keys: createPinKeys('x'.repeat(32)),
      viewFor,
      data,
      sources: { table: async (id: string, name: string) => ({ table: (await viewFor(id))!.table(name), target: { ...(await data(id)), connectionId: id, view: (await viewFor(id))! } }) } as never,
      writes: () => ({ create: () => (writing(), new Promise<never>(() => undefined)) }) as never,
    });
    const pins = pinDoorsRepo(w.h.meta);
    const live = (await pinDoorNow({ meta: w.h.meta, viewFor, data }, (await pins.device(shelf.id))!)) as LivePinDoor;
    const [waiting] = await pins.waiting({ ...live.key, deviceIds: [shelf.id], whoKey: '1' });
    void stopped.count(live, (await pins.noteById(waiting!.id))!, 'out', null);
    await begun;
    const before = (await w.taps()).length;
    expect(await fine()).toBe(1);
    expect((await w.taps()).slice(before).map((tap) => instant(tap['said_at']))).toEqual([at]);
    expect(await fine()).toBe(0);
    expect(await w.taps()).toHaveLength(before + 1);
  });

  test('wrong PINs sent afterwards do not lock what somebody pressed before', async () => {
    await alike();
    const early = Date.now() - 30 * MINUTE;
    for (const act of ['in', 'break', 'back', 'out']) {
      await w.press(shelf.token, 2, '3691', act);
      w.later(60 * MINUTE);
    }
    // Their times are set before the first press; they came after it.
    await send(Array.from({ length: 5 }, (_, i) => kept('2', `900${String(i)}`, early + i)));
    expect(await fine()).toBe(4);
  });

  test('a press that came with no PIN is kept, however many wrong ones somebody typed', async () => {
    w.later(DAY + MINUTE);
    for (let i = 0; i < 21; i += 1) {
      await w.open(shelf.token, 1, '0000');
      if (i % 10 === 9) w.later(MINUTE);
    }
    await send([kept('1', null, Date.now(), 'out')]);
    expect(of(await w.noted('lena'), '1').filter((one) => one['late'] === true)).toMatchObject([{ why: 'unchecked', act: 'out' }]);
    await fine();
  });

  test('whoever made a start code and used it does not use up the word to its owner', async () => {
    await w.sql('UPDATE rota_members SET mail = NULL');
    w.later(DAY + MINUTE);
    await w.pinFor(shelf.token, 2, '8026', 'lena');
    expect(await w.press(shelf.token, 2, '8026', 'in')).toMatchObject({ state: 'done' });
    w.later(60 * MINUTE);
    expect((await w.open(shelf.token, 2, '8026')).newCode).toMatchObject({ by: 'Lena' });
  });

  test('somebody ended while their name is open: the press counts for nothing, and the lead reads whose it was', async () => {
    const no = dialect === 'postgres' ? 'false' : '0';
    const yes = dialect === 'postgres' ? 'true' : '1';
    const door = await w.tablet('Back door');
    await w.pinFor(door.token, 2, '3691');
    const opened = await w.open(door.token, 2, '3691');
    const before = (await w.taps()).length;
    await w.sql(`UPDATE rota_members SET active = ${no} WHERE id = 2`);
    try {
      const press = { device: door.token, ticket: opened.ticket, act: 'out', key: pressId(), saidAt: new Date().toISOString() };
      // Once more with the same key, as after an answer that got lost: still one.
      for (let i = 0; i < 2; i += 1) expect((await w.door('act', press)).json()).toEqual({ state: 'noted', at: press.saidAt });
      const mine = async () => (await w.noted('lena')).filter((one) => (one['device'] as { id: string }).id === door.id);
      const [one, ...others] = await mine();
      expect(others).toEqual([]);
      expect(one).toMatchObject({ person: { row: '2', name: 'Ali D.' }, act: 'out', why: 'inactive', saidAt: press.saidAt, late: false });
      expect(await w.taps()).toHaveLength(before);
      // Typed anew it is nobody's PIN any more, and the tablet's word names nobody.
      expect(await w.open(door.token, 2, '3691')).toMatchObject({ state: 'noted' });
      expect((await mine()).filter((each) => each['person'] !== null)).toHaveLength(1);
      // The lead may count it by hand.
      expect((await w.staff('lena', 'POST', `pin-noted/${String(one!['id'])}/settle`, { count: true })).json().data).toEqual({ outcome: 'written' });
      expect((await w.taps()).slice(before)).toMatchObject([{ kind: 'out' }]);
    } finally {
      await w.sql(`UPDATE rota_members SET active = ${yes} WHERE id = 2`);
    }
  });

  test('somebody erased has no PIN left, and nothing is noted of them', async () => {
    await w.open(shelf.token, 7, '0000');
    await w.h.meta.db.updateTable('adminium_users').set({ status: 'suspended' }).where('id', '=', w.people.zoe).execute();
    const erased = await w.staff('owner', 'POST', 'privacy/staff/erase', { userId: w.people.zoe, confirm: 'zoe@rota.test' });
    expect(erased.statusCode, erased.body).toBe(200);
    expect(await w.h.meta.db.selectFrom('adminium_pin_codes').select(['whoKey']).where('whoKey', '=', '6').execute()).toEqual([]);
    expect(await w.h.meta.db.selectFrom('adminium_pin_noted').select(['id']).where('whoKey', '=', '6').execute()).toEqual([]);
    expect(await w.open(shelf.token, 7, '7391')).toEqual({ state: 'none' });
  });

  test('the address of two people ends the PIN of the one who is meant', async () => {
    const gone = createPinGone({ meta: w.h.meta, viewFor: (id, locale) => factsViewFor(w.h.meta, id, locale), data: (id) => w.h.manager.data(id), warn: () => undefined });
    await w.sql(`UPDATE rota_members SET mail = 'house@rota.test' WHERE id = 2`);
    try {
      const table = await rotaTable(w.h, 'members');
      expect(await gone.count([], { address: 'house@rota.test' })).toBe(1);
      expect(await gone.count([], { address: 'house@rota.test', others: { has: (_connection, name, key) => name === table && key === '2' } })).toBe(0);
    } finally {
      await w.sql('UPDATE rota_members SET mail = NULL WHERE id = 2');
    }
  });

  test('a PIN goes with the last row of its person, at once', async () => {
    const remove = async (table: string, id: string) => {
      const res = await w.staff('owner', 'DELETE', `data/${w.h.connectionId}/${await rotaTable(w.h, table)}/${id}`);
      expect(res.statusCode, res.body).toBe(200);
    };
    const left = async () => (await w.h.meta.db.selectFrom('adminium_pin_codes').select(['whoKey']).where('whoKey', '=', '2').execute()).length;
    await w.sql('DELETE FROM rota_taps');
    // Ali works at two places: one row less, and he still has his PIN.
    await remove('members', '3');
    expect(await left()).toBe(1);
    await remove('members', '2');
    expect(await left()).toBe(0);
  });

  // SQLite gives the last key again once its row is gone.
  it.skipIf(!available || dialect !== 'sqlite')('somebody new does not get the PIN of whoever had their key before', async () => {
    await w.pinFor(shelf.token, 7, '7391');
    const remove = async (table: string, id: string) => (await w.staff('owner', 'DELETE', `data/${w.h.connectionId}/${await rotaTable(w.h, table)}/${id}`)).statusCode;
    expect([await remove('members', '7'), await remove('persons', '6')]).toEqual([200, 200]);
    await w.sql(`INSERT INTO rota_persons (full_name) VALUES ('Nina Neu')`);
    const [person] = await w.sql(`SELECT id FROM rota_persons WHERE full_name = 'Nina Neu'`);
    expect(Number(person!['id'])).toBe(6);
    await w.sql(`INSERT INTO rota_members (person_id, place_id, short_name, active, clock_state) VALUES (6, 1, 'Nina N.', 1, 'out')`);
    const [member] = await w.sql(`SELECT id FROM rota_members WHERE short_name = 'Nina N.'`);
    expect(await w.open(shelf.token, Number(member!['id']), '7391')).toEqual({ state: 'none' });
  });
});

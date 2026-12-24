// SPDX-License-Identifier: MIT
/**
 * WHAT A TABLET KEPT WHILE IT HAD NO SIGNAL, on SQLite, PostgreSQL and MySQL:
 * locked as the page locks it, sent when the line is back, judged after
 * the answer, and marked where a time does not fit.
 */
import { PIN_DOORS_FLOOR } from '@adminium/manifest';
import { pinDoorsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { PIN_KEPT_A_DAY } from '../src/pin/door.js';
import { LEGS } from './invoicing-install.helpers.js';
import { DAY, instant, isYes, MINUTE, pinWorld, pressId, type PinWorld } from './pin-door.helpers.js';
import { lockPin } from './pin-lock.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: PIN_DOORS_FLOOR }));
vi.setConfig({ testTimeout: 120_000 });

interface Kept {
  person: string;
  by: 'row' | 'number';
  act: string;
  key: string;
  saidAt: string;
  sealed: string | null;
}

describe.each(LEGS)('a tablet without a signal — %s', (dialect, available) => {
  let w: PinWorld;
  let shelf: { token: string; id: string };
  let lock: string;
  const test = it.skipIf(!available);
  const kept = async (person: number | string, pin: string, act: string, at: number, over: Partial<Kept> = {}): Promise<Kept> => {
    const about = { person: String(person), act, key: pressId(), saidAt: new Date(at).toISOString() };
    return { ...about, by: 'row', sealed: lockPin(lock, pin, about), ...over };
  };
  const send = async (items: Kept[], more = false, token = shelf.token) => {
    const res = await w.door('queue', { device: token, items, more });
    expect(res.statusCode, res.body).toBe(200);
    // They are judged after the answer; whoever reads the notes waits for it.
    await w.noted();
    return res.json() as { taken: string[] };
  };
  const names = async (keptNow = 0) => (await w.door('names', { device: shelf.token, kept: keptNow })).json();

  beforeAll(async () => {
    if (!available) return;
    w = await pinWorld(dialect);
    shelf = await w.tablet('Oven shelf');
    for (const [who, pin] of [[1, '2580'], [2, '3691'], [7, '7391']] as const) await w.pinFor(shelf.token, who, pin);
    lock = (await names()).lock;
  }, 240_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  test('writes a morning with its own times, in order, marked as sent later, and answers only what arrived', async () => {
    const from = Date.now();
    w.later(3 * 60 * MINUTE);
    const items = [await kept(2, '3691', 'in', from + 20 * MINUTE), await kept(1, '2580', 'in', from + 10 * MINUTE), await kept(1, '2581', 'out', from + 90 * MINUTE), await kept('4711', '2580', 'in', from + 95 * MINUTE)];
    // The tablet asks for its names meanwhile; what it still holds is said, and it does not count as heard from.
    await names(4);
    expect(await send(items.slice(0, 2), true)).toEqual({ taken: [items[1]!.key, items[0]!.key] });
    const second = await send(items.slice(2));
    expect(second).toEqual({ taken: [items[2]!.key, items[3]!.key] });
    const taps = await w.taps();
    expect(taps.map((tap) => [Number(tap['member_id']), tap['kind'], instant(tap['said_at']), isYes(tap['late']), tap['doubt'], tap['device']])).toEqual([
      [1, 'in', items[1]!.saidAt, true, null, 'Oven shelf'],
      [2, 'in', items[0]!.saidAt, true, null, 'Oven shelf'],
    ]);
    expect((await w.noted('lena')).map((one) => [one['why'], one['act'], one['late'], one['saidAt']])).toEqual([['wrong', 'out', true, items[2]!.saidAt], ['unknown', 'in', true, items[3]!.saidAt]]);
    // Sent again, because the answer did not arrive: nothing twice.
    expect((await send(items)).taken).toHaveLength(4);
    expect(await w.taps()).toHaveLength(2);
    expect(await w.noted('lena')).toHaveLength(2);
    // One wrong while there was no signal locks nobody.
    expect(await w.open(shelf.token, 1, '2580')).toMatchObject({ state: 'open' });
  });

  test('marks a time before the tablet was last heard from, and one ahead of the server, and refuses neither', async () => {
    await names();
    const now = Date.now();
    const count = (await w.taps()).length;
    await send([await kept(1, '2580', 'in', now - 60 * MINUTE), await kept(1, '2580', 'break', now + 10 * MINUTE), await kept(1, '2580', 'back', now + 2 * MINUTE)]);
    expect((await w.taps()).slice(count).map((tap) => [tap['kind'], tap['doubt']])).toEqual([['in', 'before-seen'], ['back', null], ['break', 'ahead']]);
  });

  test('opens nothing that was locked for another press', async () => {
    const count = (await w.taps()).length;
    const mine = await kept(1, '2580', 'in', Date.now());
    const moved = [
      { ...mine, key: pressId(), person: '7' },
      { ...mine, key: pressId() },
      { ...mine, key: pressId(), act: 'out' },
      { ...mine, saidAt: new Date(Date.now() - 1_000).toISOString() },
    ];
    await send(moved);
    expect(await w.taps()).toHaveLength(count);
    // Locked with somebody else's key, no lock at all, and rubbish: noted, never written.
    await send([await kept(7, '7391', 'in', Date.now(), { sealed: null }), await kept(7, '7391', 'in', Date.now(), { sealed: 'AAAA' }), { ...(await kept(7, '7391', 'out-rested', Date.now())) }]);
    expect(await w.taps()).toHaveLength(count);
    expect((await w.noted('lena')).filter((one) => one['why'] === 'unchecked')).toHaveLength(7);
  });

  test('judges them under the limits every try has: five in a row, and fifteen a day', async () => {
    w.later(DAY + MINUTE);
    const count = (await w.taps()).length;
    const zoe = async () => (await pinDoorsRepo(w.h.meta).code({ installId: (await pinDoorsRepo(w.h.meta).device(shelf.id))!.installId, door: 'clock', whoKey: '6' }))!;
    const guesses = async (from: number) => Promise.all(Array.from({ length: 8 }, (_, i) => kept(7, `4${String(from + i).padStart(3, '0')}`, 'in', Date.now() - (20 - i) * 1_000)));
    // The right one came after five wrong of one sending: Zoe is locked by then, and the lead sees it.
    const first = await kept(7, '7391', 'in', Date.now());
    await send([...(await guesses(0)), first]);
    expect(await w.taps()).toHaveLength(count);
    expect((await zoe()).dayMisses).toBe(5);
    expect(await w.open(shelf.token, 7, '7391')).toMatchObject({ state: 'noted' });
    for (const from of [10, 20]) {
      w.later(16 * MINUTE);
      await send(await guesses(from));
    }
    // Fifteen were looked at in all, whatever else was sent.
    expect(await zoe()).toMatchObject({ dayMisses: 15, stoppedAt: Date.now() });
    w.later(16 * MINUTE);
    const last = await kept(7, '7391', 'out', Date.now());
    await send([last]);
    expect(await w.taps()).toHaveLength(count);
    // Over twenty notes of a day both with the right PIN are kept, beside the many somebody else may have typed.
    const locked = (await w.noted('lena')).filter((one) => one['why'] === 'locked').map((one) => one['saidAt']);
    expect(locked).toEqual(expect.arrayContaining([first.saidAt, last.saidAt]));
    await w.pinFor(shelf.token, 7, '7391');
    expect(await w.open(shelf.token, 7, '7391')).toMatchObject({ state: 'open' });
  });

  test('finds the fifteen of a day also in sendings that arrive together', async () => {
    w.later(DAY + MINUTE);
    const from = Date.now();
    const at = (round: number, i: number) => kept(2, `1${String(round)}0${String(i)}`, 'in', from);
    await Promise.all(Array.from({ length: 6 }, async (_, round) => w.door('queue', { device: shelf.token, items: await Promise.all([0, 1, 2, 3].map((i) => at(round, i))), more: true })));
    const ali = (await w.noted('lena')).filter((one) => (one['person'] as { row: string } | null)?.row === '2');
    // Five were looked at, and locked him; none of the others was.
    expect(ali.filter((one) => one['why'] === 'wrong')).toHaveLength(5);
    expect(ali.filter((one) => one['why'] === 'locked')).toHaveLength(15);
  });

  test('stops judging a stolen queue after thirty wrong in all, and holds the rest until a lead looks', async () => {
    w.later(DAY + MINUTE);
    const count = (await w.taps()).length;
    for (let round = 0; round < 3; round += 1) {
      const items: Kept[] = [];
      for (const who of [1, 2, 7]) for (let i = 0; i < 5; i += 1) items.push(await kept(who, `8${String(round)}${String(who)}${String(i)}`, 'in', Date.now() - 60_000 + round * 1_000 + i));
      await send(items);
    }
    expect((await names()).alike).toBe(true);
    w.later(16 * MINUTE);
    const right = await kept(1, '2580', 'out', Date.now());
    expect(await send([right])).toEqual({ taken: [right.key] });
    expect(await w.taps()).toHaveLength(count);
    expect((await w.staff('lena', 'POST', `pin-devices/${shelf.id}/fine`)).json().data).toMatchObject({ counted: 1 });
    expect((await w.taps()).slice(count).map((tap) => [Number(tap['member_id']), instant(tap['said_at'])])).toEqual([[1, right.saidAt]]);
  });

  test('leaves what it takes no more of a person a day of with the tablet, till the day after', async () => {
    w.later(DAY + MINUTE);
    const pins = pinDoorsRepo(w.h.meta);
    const device = (await pins.device(shelf.id))!;
    const one = { installId: device.installId, door: 'clock', deviceId: shelf.id, whoKey: '1', rowKey: '1', act: 'in', saidAt: Date.now(), receivedAt: Date.now(), why: 'locked', sealedPin: null, doubt: null, late: true };
    await Promise.all(Array.from({ length: PIN_KEPT_A_DAY - 1 }, () => pins.note({ ...one, press: pressId() })));
    const [first, second, other] = [await kept(1, '2580', 'in', Date.now() - MINUTE), await kept(1, '2580', 'out', Date.now()), await kept(2, '3691', 'in', Date.now())];
    const count = (await w.taps()).length;
    expect((await send([first, second, other])).taken.sort()).toEqual([first.key, other.key].sort());
    expect(await send([second])).toEqual({ taken: [] });
    w.later(DAY + MINUTE);
    expect(await send([second])).toEqual({ taken: [second.key] });
    expect(await w.taps()).toHaveLength(count + 3);
  });

  test('takes numbers where the names are switched off', async () => {
    await w.staff('lena', 'POST', `pin-devices/${shelf.id}/fine`);
    w.later(DAY);
    await w.sql(`UPDATE rota_settings SET names = ${dialect === 'postgres' ? 'false' : '0'}`);
    const count = (await w.taps()).length;
    await send([await kept('102', '3691', 'out', Date.now(), { by: 'number' })]);
    expect((await w.taps()).slice(count).map((tap) => Number(tap['member_id']))).toEqual([2]);
  });
});

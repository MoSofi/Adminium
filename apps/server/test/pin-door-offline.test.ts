// SPDX-License-Identifier: MIT
/**
 * WHAT A TABLET KEPT WHILE IT HAD NO SIGNAL, on SQLite, PostgreSQL and MySQL:
 * locked as the page locks it, sent when the line is back, judged in the
 * order of its times, and marked where a time does not fit.
 */
import { PIN_DOORS_FLOOR } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { lockPin } from '../../dashboard/src/x/pin/lock.js';
import { LEGS } from './invoicing-install.helpers.js';
import { DAY, instant, isYes, MINUTE, pinWorld, pressId, type PinWorld } from './pin-door.helpers.js';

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
    return { ...about, by: 'row', sealed: await lockPin(lock, pin, about), ...over };
  };
  const send = async (items: Kept[], more = false, token = shelf.token) => {
    const res = await w.door('queue', { device: token, items, more });
    expect(res.statusCode, res.body).toBe(200);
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

  test('judges at most five wrong for a person and sending, and fifteen a day', async () => {
    w.later(DAY + MINUTE);
    const count = (await w.taps()).length;
    const guesses = async (from: number, right = false) => {
      const items: Kept[] = [];
      for (let i = 0; i < 8; i += 1) items.push(await kept(7, `4${String(from + i).padStart(3, '0')}`, 'in', Date.now() - (20 - i) * 1_000));
      if (right) items.push(await kept(7, '7391', 'in', Date.now()));
      return items;
    };
    await send(await guesses(0, true));
    // The right one came after five wrong of one sending: not looked at, and the lead sees it.
    expect(await w.taps()).toHaveLength(count);
    await send(await guesses(10));
    await send(await guesses(20));
    // Fifteen were looked at in all, whatever else was sent.
    expect(await w.h.meta.db.selectFrom('adminium_form_marks').select(['id']).where('purpose', '=', 'pin-queue').where('createdAt', '>', Date.now() - MINUTE).execute()).toHaveLength(15);
    await send([await kept(7, '7391', 'in', Date.now())]);
    expect(await w.taps()).toHaveLength(count);
    // Over twenty notes of a day both with the right PIN are kept, beside the many somebody else may have typed.
    expect((await w.noted('lena')).filter((one) => one['why'] === 'unchecked' && one['saidAt'] === new Date().toISOString() && (one['person'] as { row: string }).row === '7')).toHaveLength(2);
    // At the tablet with a signal they are not locked by any of it.
    w.later(MINUTE);
    expect(await w.open(shelf.token, 7, '7391')).toMatchObject({ state: 'open' });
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
    const right = await kept(1, '2580', 'out', Date.now());
    expect(await send([right])).toEqual({ taken: [right.key] });
    expect(await w.taps()).toHaveLength(count);
    await w.staff('lena', 'POST', `pin-devices/${shelf.id}/fine`);
    // Five of Mia's were still held and wrong: hers came at the same moment, so the lead looks at it.
    const all = await w.taps();
    const noted = (await w.noted('lena')).find((one) => one['act'] === 'out' && one['why'] === 'locked');
    expect(all.length - count + (noted === undefined ? 0 : 1)).toBe(1);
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

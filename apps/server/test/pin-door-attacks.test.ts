// SPDX-License-Identifier: MIT
/**
 * THE PIN DOOR AS SOMEBODY TRIES IT who holds the tablet's token, on SQLite,
 * PostgreSQL and MySQL: a colleague after another's PIN, a thief with the
 * tablet, a stranger after a pairing code. What they read must tell them
 * nothing, by its words or by its time.
 */
import { PIN_DOORS_FLOOR } from '@adminium/manifest';
import { pinDoorsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { PIN_ANSWER_MS } from '../src/pin/door.js';
import { LEGS } from './invoicing-install.helpers.js';
import { DAY, DOOR, MINUTE, pinWorld, pressId, type PinWorld } from './pin-door.helpers.js';
import { lockPin } from './pin-lock.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: PIN_DOORS_FLOOR }));
vi.setConfig({ testTimeout: 240_000 });

describe.each(LEGS)('trying a PIN door — %s', (dialect, available) => {
  let w: PinWorld;
  let shelf: { token: string; id: string };
  let lock: string;
  const test = it.skipIf(!available);
  const yes = dialect === 'postgres' ? 'true' : '1';
  const no = dialect === 'postgres' ? 'false' : '0';

  beforeAll(async () => {
    if (!available) return;
    w = await pinWorld(dialect);
    shelf = await w.tablet('Oven shelf');
    for (const [who, pin] of [[1, '2580'], [4, '6284'], [7, '7391']] as const) await w.pinFor(shelf.token, who, pin);
    lock = (await w.door('names', { device: shelf.token, kept: 1 })).json().lock;
  }, 240_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  const guess = (person: string, pin: string, by: 'row' | 'number' = 'row') => {
    const about = { person, act: 'in', key: pressId(), saidAt: new Date().toISOString() };
    return { ...about, by, sealed: lockPin(lock, pin, about) };
  };
  const send = async (items: ReturnType<typeof guess>[], token = shelf.token) => {
    const from = performance.now();
    const res = await w.door('queue', { device: token, items, more: true });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ taken: items.map((item) => item.key) });
    return performance.now() - from;
  };
  /** What a ticket of one's own says of a press under a key. */
  const probe = async (ticket: string, key: string): Promise<string> => (await w.door('act', { device: shelf.token, ticket, act: 'in', key, saidAt: new Date().toISOString() })).json().state;
  const code = async (whoKey: string) => (await pinDoorsRepo(w.h.meta).code({ installId: (await pinDoorsRepo(w.h.meta).device(shelf.id))!.installId, door: 'clock', whoKey }))!;
  const fine = () => w.staff('boss', 'POST', `pin-devices/${shelf.id}/fine`);
  /** Thirty wrong on a tablet: from now on it holds everything. */
  const alike = async (token: string) => {
    w.later(61 * MINUTE);
    await Promise.all(Array.from({ length: 30 }, (_, i) => w.open(token, `nobody-${String(i)}`, '0000')));
    w.later(MINUTE);
  };

  test('says of no kept press whether its PIN was right, and counts each against whom it names', async () => {
    const taps = (await w.taps()).length;
    const items = [...Array.from({ length: 24 }, (_, i) => guess('4', `00${String(10 + i)}`)), guess('4', '6284')];
    await send(items);
    // Asked with a ticket of one's own, fresh and run out, before they are judged and after.
    const { ticket } = await w.open(shelf.token, 1, '2580');
    const states = async () => new Set(await Promise.all(items.slice(-12).map((item) => probe(ticket, item.key))));
    expect(await states()).toEqual(new Set(['over']));
    await w.noted();
    expect(await states()).toEqual(new Set(['over']));
    w.later(MINUTE);
    expect(await states()).toEqual(new Set(['over']));
    // Five were looked at, as at the tablet itself: then she is locked, on every tablet, and the lead sees it.
    expect(await code('3')).toMatchObject({ dayMisses: 5 });
    expect(await w.taps()).toHaveLength(taps);
    expect(await w.open(shelf.token, 4, '6284')).toMatchObject({ state: 'noted' });
    expect((await w.noted('lena')).filter((one) => one['why'] === 'wrong')).toHaveLength(5);
    // Many more, and the tablet judges nothing at all.
    await send(Array.from({ length: 10 }, (_, i) => guess('7', `11${String(10 + i)}`)));
    await w.noted();
    expect((await w.door('names', { device: shelf.token, kept: 1 })).json().alike).toBe(true);
    await fine();
  });

  test('takes as long for a right guess sent again as for a wrong one, and for a number of nobody as for somebody’s', async () => {
    w.later(DAY);
    const took: Record<'right' | 'wrong' | 'known' | 'nobody', number[]> = { right: [], wrong: [], known: [], nobody: [] };
    const again = async (item: ReturnType<typeof guess>) => {
      await send([item]);
      await w.noted();
      return send([item]);
    };
    for (let i = 0; i < 4; i += 1) {
      took.wrong.push(await again(guess('7', `12${String(10 + i)}`)));
      took.right.push(await again(guess('7', '7391')));
    }
    await w.sql(`UPDATE rota_settings SET names = ${no}`);
    try {
      for (let i = 0; i < 4; i += 1) {
        took.known.push(await send([guess('107', '0000', 'number')]));
        took.nobody.push(await send([guess('901', '0000', 'number')]));
      }
    } finally {
      await w.sql(`UPDATE rota_settings SET names = ${yes}`);
    }
    const least = (values: number[]) => Math.min(...values);
    for (const values of Object.values(took)) expect(least(values)).toBeGreaterThanOrEqual(PIN_ANSWER_MS - 5);
    expect(Math.abs(least(took.right) - least(took.wrong))).toBeLessThan(60);
    expect(Math.abs(least(took.known) - least(took.nobody))).toBeLessThan(60);
  });

  test('tells nobody which staff numbers are somebody’s', async () => {
    w.later(DAY);
    await w.sql(`UPDATE rota_settings SET names = ${no}`);
    try {
      const { ticket } = await w.open(shelf.token, '101', '2580');
      await send(Array.from({ length: 22 }, () => guess('900', '0000', 'number')));
      // 102 and 107 work here, 103 elsewhere, 555 and 777 are nobody.
      const said: string[] = [];
      for (const number of ['102', '103', '107', '555', '777']) {
        const item = guess(number, '0000', 'number');
        await send([item]);
        said.push(await probe(ticket, item.key));
      }
      expect(new Set(said).size).toBe(1);
    } finally {
      await w.sql(`UPDATE rota_settings SET names = ${yes}`);
    }
    await w.noted();
    await fine();
  });

  test('tries no pairing code after a hundred wrong ones from everywhere together, the right one neither', async () => {
    const pairFrom = (address: string, typed: string) => w.served.composed.app.inject({ method: 'POST', url: '/x/pin/api/pair', remoteAddress: address, headers: { host: 'rota.example', origin: 'http://rota.example' }, payload: { code: typed } });
    const offer = async () => (await w.staff('lena', 'POST', 'pin-devices', { ...DOOR, label: 'Till', place: '1' })).json().data.code as string;
    const right = await offer();
    const wrong = right === '000000' ? '000001' : '000000';
    const said: number[] = [];
    for (let net = 0; net < 10; net += 1) for (let i = 0; i < 10; i += 1) said.push((await pairFrom(`10.20.${String(net)}.1`, wrong)).statusCode);
    expect(new Set(said)).toEqual(new Set([404]));
    const stopped = await pairFrom('10.21.0.1', right);
    expect([stopped.statusCode, stopped.json()]).toEqual([429, { error: 'wait' }]);
    // Ten minutes later a new code connects, and a right one takes nothing from the hundred.
    w.later(11 * MINUTE);
    expect((await pairFrom('10.21.0.2', await offer())).statusCode).toBe(200);
  });

  test('opens nothing at a tablet from the moment a lead ends it', async () => {
    const stolen = await w.tablet('Stolen');
    await alike(stolen.token);
    for (let i = 0; i < 6; i += 1) await w.press(stolen.token, 1, '2580', 'in');
    const taps = (await w.taps()).length;
    const ending = w.staff('lena', 'DELETE', `pin-devices/${stolen.id}`);
    const states = await Promise.all(
      Array.from({ length: 10 }, async (_, i) => {
        await new Promise((resolve) => setTimeout(resolve, i * 30));
        const res = await w.door('open', { device: stolen.token, person: '1', pin: '2580' });
        return res.statusCode === 404 ? 'gone' : (res.json() as { state: string }).state;
      }),
    );
    expect((await ending).statusCode).toBe(200);
    expect(states).not.toContain('open');
    expect(states.at(-1)).toBe('gone');
    expect(await w.taps()).toHaveLength(taps);
    expect((await w.noted('lena')).filter((one) => one['device'] !== null && one['why'] === 'unchecked').length).toBeGreaterThanOrEqual(6);
  });

  test('ends a tablet also while a press it held cannot be written', async () => {
    const stolen = await w.tablet('Stolen too');
    await alike(stolen.token);
    await w.press(stolen.token, 1, '2580', 'out');
    await w.sql('ALTER TABLE rota_taps RENAME TO rota_taps_away');
    try {
      expect((await w.staff('lena', 'DELETE', `pin-devices/${stolen.id}`)).json().data).toEqual({ ended: true });
    } finally {
      await w.sql('ALTER TABLE rota_taps_away RENAME TO rota_taps');
    }
    expect((await w.door('names', { device: stolen.token })).statusCode).toBe(404);
  });
});

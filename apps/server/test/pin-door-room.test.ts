// SPDX-License-Identifier: MIT
/**
 * MORE PRESSES THAN ANYBODY MAKES, on SQLite, PostgreSQL and MySQL: somebody
 * with the tablet's token hands in junk. It keeps nobody else's press out,
 * the lead clears it in one go and sees the real one before, and one press
 * that can never be written holds up none after it.
 */
import { PIN_DOORS_FLOOR } from '@adminium/manifest';
import { pinDoorsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { PIN_KEPT_A_DAY } from '../src/pin/door.js';
import { LEGS } from './invoicing-install.helpers.js';
import { DAY, DOOR, instant, MINUTE, moment, pinWorld, pressId, type PinWorld } from './pin-door.helpers.js';
import { lockPin } from './pin-lock.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: PIN_DOORS_FLOOR }));
vi.setConfig({ testTimeout: 400_000 });

describe.each(LEGS)('junk at a PIN door — %s', (dialect, available) => {
  let w: PinWorld;
  let lock: string;
  const test = it.skipIf(!available);
  const yes = dialect === 'postgres' ? 'true' : '1';
  const no = dialect === 'postgres' ? 'false' : '0';

  beforeAll(async () => {
    if (!available) return;
    w = await pinWorld(dialect);
    const first = (await w.tablet('First')).token;
    for (const [who, pin] of [[1, '2580'], [2, '3691'], [4, '6284'], [7, '7391']] as const) await w.pinFor(first, who, pin);
    lock = (await w.door('names', { device: first, kept: 1 })).json().lock;
  }, 240_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  const kept = (person: string, pin: string | null, over: { by?: 'number'; act?: string; at?: number } = {}) => {
    const about = { person, act: over.act ?? 'in', key: pressId(), saidAt: new Date(over.at ?? Date.now()).toISOString() };
    return { ...about, by: over.by ?? 'row', sealed: pin === null ? null : lockPin(lock, pin, about) };
  };
  type Item = ReturnType<typeof kept>;
  const send = async (device: string, items: Item[]): Promise<number> => {
    let taken = 0;
    for (let from = 0; from < items.length; from += 25) {
      // Thirty sendings a minute are all a tablet has.
      if (from > 0 && from % 625 === 0) w.later(MINUTE);
      const res = await w.door('queue', { device, items: items.slice(from, from + 25), more: true });
      expect(res.statusCode, res.body).toBe(200);
      taken += (res.json() as { taken: string[] }).taken.length;
    }
    return taken;
  };
  const many = (n: number, make: (i: number) => Item): Item[] => Array.from({ length: n }, (_, i) => make(i));
  const alike = async (token: string) => {
    w.later(61 * MINUTE);
    await Promise.all(Array.from({ length: 30 }, (_, i) => w.open(token, `nobody-${String(i)}`, '0000')));
    w.later(MINUTE);
  };
  const of = async (device: string) => (await w.noted('lena')).filter((one) => (one['device'] as { id: string }).id === device);
  const close = (who: 'lena' | 'pat', tablet: string, from: number, over: object = {}) => w.staff(who, 'POST', 'pin-noted/close', { ...DOOR, tablet, from: new Date(from).toISOString(), to: new Date(Date.now()).toISOString(), ...over });
  const tapsOf = async (member: number, from: number) => (await w.taps()).slice(from).filter((tap) => Number(tap['member_id']) === member);

  test('keeps out only more of the same person, and a lead who settles one of them makes room', async () => {
    const door = await w.tablet('Door');
    await alike(door.token);
    const begun = Date.now();
    // Every name but Ali's is filled up; names of nobody as well.
    expect(await send(door.token, many(PIN_KEPT_A_DAY + 20, (i) => kept('1', String(1000 + i))))).toBe(PIN_KEPT_A_DAY);
    expect(await send(door.token, many(1_100, (i) => kept(`4${String(711 + (i % 20))}`, '0000')))).toBe(1_100);
    const before = (await w.taps()).length;
    expect(await w.press(door.token, 2, '3691', 'in')).toMatchObject({ state: 'noted' });
    expect(await send(door.token, [kept('2', '3691', { act: 'out' })])).toBe(1);
    // Mia's own stays with the tablet, by either way, and is said to do so.
    const mia = await w.open(door.token, 1, '2580');
    const pressed = await w.door('act', { device: door.token, ticket: mia.ticket, act: 'in', key: pressId(), saidAt: new Date().toISOString() });
    expect([pressed.statusCode, pressed.json()]).toEqual([503, { error: 'full' }]);
    expect(await send(door.token, [kept('1', '2580')])).toBe(0);
    // Closed by the lead, there is room again for her.
    w.later(MINUTE);
    const [one] = (await of(door.id)).filter((each) => (each['person'] as { row: string } | null)?.row === '1');
    expect((await w.staff('lena', 'POST', `pin-noted/${String(one!['id'])}/settle`, { count: false })).statusCode).toBe(200);
    w.later(MINUTE);
    expect(await send(door.token, [kept('1', '2580')])).toBe(1);
    // Everything of hers is closed, and what Ali pressed counts by itself.
    await close('lena', door.id, begun);
    expect(await tapsOf(2, before)).toHaveLength(0);
    expect(await send(door.token, [kept('2', '3691')])).toBe(1);
    await w.staff('lena', 'POST', `pin-devices/${door.id}/fine`);
    expect(await tapsOf(2, before)).toHaveLength(1);
  });

  test('has the same room for a number of nobody, and says nothing of a PIN by it', async () => {
    const said: Record<string, number[]> = {};
    await w.sql(`UPDATE rota_settings SET names = ${no}`);
    try {
      for (const [number, pin] of [['102', '0000'], ['107', '7391'], ['555', '0000'], ['777', '7391']] as const) {
        w.later(DAY + 61 * MINUTE);
        const one = await w.tablet(`T${number}`);
        await alike(one.token);
        const first = await send(one.token, many(PIN_KEPT_A_DAY - 10, (i) => kept(number, i === 3 ? pin : '1111', { by: 'number' })));
        await w.staff('lena', 'POST', `pin-devices/${one.id}/fine`);
        await w.noted();
        w.later(MINUTE);
        await alike(one.token);
        said[number] = [first, await send(one.token, many(PIN_KEPT_A_DAY + 10, () => kept(number, pin, { by: 'number' })))];
      }
    } finally {
      await w.sql(`UPDATE rota_settings SET names = ${yes}`);
    }
    expect(new Set(Object.values(said).map((one) => one.join())), JSON.stringify(said)).toEqual(new Set([`${String(PIN_KEPT_A_DAY - 10)},${String(PIN_KEPT_A_DAY)}`]));
  });

  test('counts a press without a PIN as no try, whoever it names', async () => {
    await w.sql(`UPDATE rota_settings SET names = ${no}`);
    try {
      for (const number of ['107', '777']) {
        w.later(DAY + MINUTE);
        const one = await w.tablet(`N${number}`);
        await send(one.token, many(35, () => kept(number, null, { by: 'number' })));
        await w.noted();
        expect((await w.door('names', { device: one.token, kept: 1 })).json().alike, number).toBe(false);
      }
    } finally {
      await w.sql(`UPDATE rota_settings SET names = ${yes}`);
    }
  });

  test('clears what a stolen tablet left in one go, and leaves what fits a shift to be looked at', async () => {
    w.later(DAY);
    const stolen = await w.tablet('Stolen');
    await alike(stolen.token);
    const begun = Date.now();
    const shift = (id: number, member: number, from: number, to: number) => w.sql(`INSERT INTO rota_shifts (id, member_id, starts_at, ends_at, week_state) VALUES (${String(id)}, ${String(member)}, '${moment(dialect, begun + from)}', '${moment(dialect, begun + to)}', 'published')`);
    await shift(901, 1, 5 * MINUTE, 8 * 60 * MINUTE);
    await shift(902, 2, -20 * 60 * MINUTE, -12 * 60 * MINUTE);
    expect(await w.press(stolen.token, 1, '2580', 'in')).toMatchObject({ state: 'noted' });
    await send(stolen.token, [
      ...many(90, (i) => kept('1', '0000', { at: begun - (3 + (i % 20)) * 60 * MINUTE })),
      ...many(90, (i) => kept('2', '0000', { at: begun - (i % 10) * 60 * MINUTE })),
      ...many(60, (i) => kept(`47${String(i)}`, '0000')),
    ]);
    await w.staff('lena', 'DELETE', `pin-devices/${stolen.id}`);
    const open = await of(stolen.id);
    expect(open).toHaveLength(261);
    expect(open.filter((one) => one['fits'] === true)).toMatchObject([{ person: { row: '1' }, act: 'in', why: 'unchecked' }]);
    expect(open.filter((one) => one['person'] === null).every((one) => one['fits'] === null)).toBe(true);

    // Not another place's lead, not somebody who leads nothing, and nothing from before the span.
    expect((await close('pat', stolen.id, begun)).statusCode).toBe(404);
    expect((await w.staff('will', 'POST', 'pin-noted/close', { ...DOOR, tablet: stolen.id, from: new Date(begun).toISOString(), to: new Date().toISOString() })).statusCode).toBe(404);
    const other = await w.tablet('Beside it');
    await w.open(other.token, 7, '0000');
    const done = await close('lena', stolen.id, begun);
    expect(done.json().data).toEqual({ closed: 240, left: 1 });
    // What came before the span: thirty wrong ones, twenty of them kept, wait on.
    const left = await of(stolen.id);
    expect(left.filter((one) => one['receivedAt'] !== undefined && Date.parse(String(one['receivedAt'])) >= begun)).toMatchObject([{ fits: true, act: 'in' }]);
    expect(await of(other.id)).toHaveLength(1);
    // The one that fits is looked at, and counted by hand with its own time.
    const real = left.find((one) => one['fits'] === true)!;
    const before = (await w.taps()).length;
    expect((await w.staff('lena', 'POST', `pin-noted/${String(real['id'])}/settle`, { count: true })).json().data).toEqual({ outcome: 'written' });
    expect((await tapsOf(1, before)).map((tap) => instant(tap['said_at']))).toEqual([real['saidAt']]);
    // Said to count neither, those that fit go as well.
    expect((await close('lena', stolen.id, 0, { fitting: true })).json().data).toMatchObject({ left: 0 });
    expect(await of(stolen.id)).toEqual([]);
    const log = await w.h.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', '=', 'pin-noted.close-many').execute();
    expect(log.filter((one) => JSON.stringify(one).includes('Stolen'))).toHaveLength(2);
  });

  test('gives a press with a time nobody can have pressed at to the lead at once, and goes on with the others', async () => {
    w.later(DAY + MINUTE);
    const door = await w.tablet('Back door');
    const before = (await w.taps()).length;
    const at = new Date().toISOString();
    const years = ['0000-01-01T00:00:00.000Z', '1970-01-01T00:00:00.000Z', '2024-01-01T00:00:00.000Z', '9999-12-31T00:00:00.000Z'].map((year) => ({ ...kept('1', '2580'), saidAt: year }));
    expect(await send(door.token, [...years, kept('2', '3691')])).toBe(5);
    expect(await of(door.id)).toMatchObject(years.map(() => ({ why: 'date', doubt: 'clock', saidAt: at, late: true, person: { row: '1' } })));
    expect(await tapsOf(2, before)).toHaveLength(1);
    // By hand it counts with the time it arrived.
    const [one] = await of(door.id);
    expect((await w.staff('lena', 'POST', `pin-noted/${String(one!['id'])}/settle`, { count: true })).json().data).toEqual({ outcome: 'written' });
    expect((await tapsOf(1, before)).map((tap) => [instant(tap['said_at']), tap['doubt']])).toEqual([[at, 'clock']]);
  });

  test('goes past a press that cannot be written, tries it again later, and gives it to the lead in the end', async () => {
    w.later(DAY + MINUTE);
    const door = await w.tablet('Till');
    const before = (await w.taps()).length;
    const pins = pinDoorsRepo(w.h.meta);
    const device = (await pins.device(door.id))!;
    // Handed in before such a time was looked at on arrival: a year PostgreSQL holds in no column. The others take any.
    const bad = { installId: device.installId, door: 'clock', deviceId: door.id, whoKey: '1', rowKey: '1', act: 'in', receivedAt: Date.now(), why: 'held', sealedPin: null, doubt: null, late: true };
    for (let i = 0; i < 4; i += 1) {
      const { id } = await pins.note({ ...bad, press: pressId(), saidAt: Date.parse(`-004800-01-0${String(i + 1)}T00:00:00.000Z`) });
      await w.h.meta.db.updateTable('adminium_pin_noted').set({ verdict: 'right' }).where('id', '=', id).execute();
    }
    w.later(MINUTE);
    await send(door.token, [kept('2', '3691')]);
    await w.noted();
    expect(await tapsOf(2, before)).toHaveLength(1);
    // Her own next press is not held up by them either.
    expect(await w.press(door.token, 1, '2580', 'in')).toMatchObject({ state: 'done' });
    if (dialect !== 'postgres') return;
    for (let i = 0; i < 8; i += 1) {
      w.later(61 * MINUTE);
      await w.noted();
    }
    expect((await of(door.id)).map((one) => one['why'])).toEqual(['refused', 'refused', 'refused', 'refused']);
  });

  test('says "switched off", and not "one moment", when an update took the door away', async () => {
    const door = await w.tablet('Old door');
    const row = await w.h.meta.db.selectFrom('adminium_manifests').select(['id', 'manifest']).where('manifestKey', '=', 'rota').executeTakeFirstOrThrow();
    const text = typeof row.manifest === 'string' ? row.manifest : JSON.stringify(row.manifest);
    const put = (manifest: string) => w.h.meta.db.updateTable('adminium_manifests').set({ manifest } as never).where('id', '=', row.id).execute();
    const names = async () => {
      const res = await w.door('names', { device: door.token, kept: 0 });
      return [res.statusCode, res.json().error];
    };
    await put(text.replace('"pinDoors"', '"pinDoorsGone"'));
    expect(await names()).toEqual([503, 'off']);
    await put(text);
    expect(await names()).toEqual([200, undefined]);
  });
});

// SPDX-License-Identifier: MIT
/**
 * MANY WRONG PINS ON ONE TABLET, on SQLite, PostgreSQL and MySQL: it never
 * closes. It takes every press, tells nobody whether a PIN was right, by its
 * time either, and once a lead says it is fine again the right ones count
 * with their own time and the wrong ones wait for the lead.
 */
import { PIN_DOORS_FLOOR } from '@adminium/manifest';
import { notificationsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { LEGS } from './invoicing-install.helpers.js';
import { DOOR, instant, MINUTE, pinWorld, pressId, type PinWorld } from './pin-door.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: PIN_DOORS_FLOOR }));
vi.setConfig({ testTimeout: 120_000 });

const PINS: Record<number, string> = { 1: '2580', 2: '3691', 4: '6284', 7: '7391' };

describe.each(LEGS)('a tablet with many wrong PINs — %s', (dialect, available) => {
  let w: PinWorld;
  let shelf: { token: string; id: string };
  let bar: { token: string; id: string };
  const test = it.skipIf(!available);
  const names = async (token: string) => (await w.door('names', { device: token })).json();
  /** Types wrong PINs of people nobody knows, so that nobody is locked by it: thirty within the hour, and a tablet judges no more. */
  const wrong = async (token: string, times: number) => {
    w.later(MINUTE);
    await Promise.all(Array.from({ length: times }, (_, i) => w.open(token, `nobody-${String(i)}`, '0000')));
    w.later(MINUTE);
  };
  const thirtyWrong = (token: string) => wrong(token, 30);

  beforeAll(async () => {
    if (!available) return;
    w = await pinWorld(dialect);
    shelf = await w.tablet('Oven shelf');
    bar = await w.tablet('Bar');
    for (const [who, pin] of Object.entries(PINS)) await w.pinFor(shelf.token, Number(who), pin);
  }, 240_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  test('takes a whole shift in and out after thirty wrong, answers all alike, and loses nothing', async () => {
    await wrong(shelf.token, 29);
    expect((await names(shelf.token)).alike).toBe(false);
    await w.open(shelf.token, 'nobody', '0000');
    expect((await names(shelf.token)).alike).toBe(true);
    // The other tablet of the place goes on as ever, and the leads were told once.
    expect((await names(bar.token)).alike).toBe(false);
    const told = async (user: string) => (await notificationsRepo(w.h.meta).listForUser(user)).filter((one) => one.kind === 'pin.tablet');
    expect([(await told(w.people.lena)).length, (await told(w.people.pat)).length, (await told(w.people.boss)).length, (await told(w.people.will)).length]).toEqual([1, 0, 0, 0]);
    expect((await told(w.people.lena))[0]!.title).toContain('Oven shelf');

    const said: { member: number; act: string; at: string }[] = [];
    const answers: unknown[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- an answer of the door, read freely by a test
    const shape = (value: any) => ({ ...value, ticket: typeof value.ticket, at: undefined });
    for (const act of ['in', 'out']) {
      for (const [who, pin] of Object.entries(PINS)) {
        w.later(MINUTE);
        const opened = await w.open(shelf.token, who, pin);
        expect(opened.acts.map((one: { id: string; first: boolean }) => [one.id, one.first])).toEqual([['in', true], ['break', true], ['back', true], ['out', true]]);
        answers.push(shape(opened));
        const at = new Date().toISOString();
        const done = (await w.door('act', { device: shelf.token, ticket: opened.ticket, act, key: pressId(), saidAt: at })).json();
        expect(done).toEqual({ state: 'noted', at });
        said.push({ member: Number(who), act, at });
      }
      w.later(4 * 60 * MINUTE);
    }
    // A wrong PIN, somebody without one, somebody elsewhere, nobody: the very same.
    w.later(MINUTE);
    for (const [who, pin] of [['1', '1112'], ['5', '1112'], ['4711', '1112'], ['6', '1112']] as const) {
      const opened = await w.open(shelf.token, who, pin);
      answers.push(shape(opened));
      const at = new Date().toISOString();
      expect((await w.door('act', { device: shelf.token, ticket: opened.ticket, act: 'out', key: pressId(), saidAt: at })).json()).toEqual({ state: 'noted', at });
    }
    expect(new Set(answers.map((one) => JSON.stringify(one))).size).toBe(1);
    expect(JSON.stringify(answers)).not.toContain('Mia');
    // Nothing counts yet, so nobody at the tablet sees who came in.
    expect(await w.taps()).toEqual([]);
    expect((await names(shelf.token)).people.every((one: { here: boolean }) => !one.here)).toBe(true);
    // A start code is not judged either: right or wrong, one answer, and it can still be used.
    const { code } = (await w.staff('lena', 'POST', 'pin-codes/2/reset', DOOR)).json().data;
    for (const typed of [code, '000000']) expect((await w.door('setup', { device: shelf.token, person: '2', code: typed, pin: '9517' })).json()).toEqual({ state: 'later' });

    // Another place's lead has no say in it.
    expect((await w.staff('pat', 'POST', `pin-devices/${shelf.id}/fine`)).statusCode).toBe(404);
    const fine = await w.staff('lena', 'POST', `pin-devices/${shelf.id}/fine`);
    expect(fine.json().data.counted).toBe(8);
    const taps = await w.taps();
    expect(taps.map((tap) => ({ member: Number(tap['member_id']), act: tap['kind'], at: instant(tap['said_at']) })).sort((a, b) => a.at.localeCompare(b.at))).toEqual(said);
    // The wrong ones stay for the lead, as does the wish for a new PIN.
    const left = await w.noted('lena');
    expect(left.filter((one) => one['act'] === 'out').map((one) => [one['why'], (one['person'] as { row: string } | null)?.row ?? null])).toEqual([['wrong', '1']]);
    // Of people nobody knows, twenty a day are kept of one tablet.
    expect(left.filter((one) => one['why'] === 'unknown')).toHaveLength(20);
    expect((await names(shelf.token)).alike).toBe(false);
    expect(await w.open(shelf.token, 1, '2580')).toMatchObject({ state: 'open' });
    // Ali's old PIN was judged while it was known, and is dead since; the unused code still opens.
    expect((await w.door('setup', { device: shelf.token, person: '2', code, pin: '9517' })).json()).toMatchObject({ state: 'set' });
    // Pressed twice, nothing counts twice.
    await w.staff('lena', 'POST', `pin-devices/${shelf.id}/fine`);
    expect(await w.taps()).toHaveLength(8);
  });

  test('needs as long for a right PIN as for a wrong one', async () => {
    await thirtyWrong(shelf.token);
    const took = { right: [] as number[], wrong: [] as number[] };
    for (let i = 0; i < 8; i += 1) {
      const kind = i % 2 === 0 ? 'right' : 'wrong';
      const from = performance.now();
      await w.press(shelf.token, 7, kind === 'right' ? '7391' : '0001', 'in');
      took[kind].push(performance.now() - from);
    }
    const least = (values: number[]) => Math.min(...values);
    // Two answers of 400 ms each: what was found takes none of it away and adds nothing.
    expect(least(took.right)).toBeGreaterThanOrEqual(790);
    expect(least(took.wrong)).toBeGreaterThanOrEqual(790);
    expect(Math.abs(least(took.right) - least(took.wrong))).toBeLessThan(120);
  });

  test('judges what it held under the limits a person has anyway: many tries are no way in', async () => {
    const before = (await w.taps()).length;
    await w.staff('lena', 'POST', `pin-devices/${shelf.id}/fine`);
    const counted = (await w.taps()).length - before;
    // Four right and four wrong of Zoe's before: never five wrong in a row.
    expect(counted).toBe(4);
    await thirtyWrong(shelf.token);
    w.later(MINUTE);
    // Five wrong, then the right one within the quarter of an hour they would have been locked.
    for (let i = 0; i < 5; i += 1) await w.press(shelf.token, 4, `900${String(i)}`, 'out');
    await w.press(shelf.token, 4, '6284', 'out');
    w.later(16 * MINUTE);
    await w.press(shelf.token, 4, '6284', 'in');
    const taps = (await w.taps()).length;
    expect((await w.staff('boss', 'POST', `pin-devices/${shelf.id}/fine`)).json().data.counted).toBe(1);
    expect((await w.taps()).slice(taps).map((tap) => tap['kind'])).toEqual(['in']);
    const mine = (await w.noted('lena')).filter((one) => (one['person'] as { row: string } | null)?.row === '4');
    expect(mine.map((one) => one['why']).sort()).toEqual(['locked', 'wrong', 'wrong', 'wrong', 'wrong', 'wrong']);
    // The lead looks at it, and it counts with its own time.
    const locked = mine.find((one) => one['why'] === 'locked')!;
    expect((await w.staff('lena', 'POST', `pin-noted/${String(locked['id'])}/settle`, { count: true })).json().data).toEqual({ outcome: 'written' });
    const last = (await w.taps()).at(-1)!;
    expect([Number(last['member_id']), last['kind'], instant(last['said_at'])]).toEqual([4, 'out', locked['saidAt']]);
  });

  test('says "noted" again for a press sent again, whatever its PIN', async () => {
    w.later(61 * MINUTE);
    await thirtyWrong(shelf.token);
    const twice = async (pin: string) => {
      const opened = await w.open(shelf.token, 1, pin);
      const body = { device: shelf.token, ticket: opened.ticket, act: 'in', key: pressId(), saidAt: new Date().toISOString() };
      const first = (await w.door('act', body)).json();
      return [first, (await w.door('act', body)).json()];
    };
    for (let i = 0; i < 21; i += 1) {
      await w.press(shelf.token, 1, `70${String(10 + i)}`, 'in');
      if (i % 8 === 7) w.later(MINUTE);
    }
    const at = new Date().toISOString();
    expect(await twice('7099')).toEqual([{ state: 'noted', at }, { state: 'noted', at }]);
    expect(await twice('2580')).toEqual([{ state: 'noted', at }, { state: 'noted', at }]);
    // All are kept, also over twenty of a person a day: that only one with the right PIN was would tell which it is.
    const held = await w.h.meta.db.selectFrom('adminium_pin_noted').select(['id']).where('why', '=', 'held').where('whoKey', '=', '1').where('settledAt', 'is', null).where('receivedAt', '>', Date.now() - 86_400_000).execute();
    expect(held).toHaveLength(23);
    // Its PINs are kept sealed, never in clear.
    expect(JSON.stringify(await w.h.meta.db.selectFrom('adminium_pin_noted').selectAll().execute())).not.toContain('2580');
  });

  test('hands what it held to the lead, unjudged, when the tablet is taken away', async () => {
    const other = await w.tablet('Till');
    await thirtyWrong(other.token);
    const at = new Date().toISOString();
    await w.press(other.token, 7, '7391', 'out');
    const before = (await w.taps()).length;
    expect((await w.staff('lena', 'DELETE', `pin-devices/${other.id}`)).json().data).toEqual({ ended: true });
    expect((await w.door('names', { device: other.token })).statusCode).toBe(404);
    expect(await w.taps()).toHaveLength(before);
    // A press is somebody's hours: it waits there with its own time, and counts by hand.
    const held = (await w.noted('lena')).find((one) => one['saidAt'] === at && one['act'] === 'out')!;
    expect(held).toMatchObject({ why: 'unchecked', person: { row: '7' } });
    expect((await w.staff('lena', 'POST', `pin-noted/${String(held['id'])}/settle`, { count: true })).json().data).toEqual({ outcome: 'written' });
    expect((await w.taps()).slice(before).map((tap) => [Number(tap['member_id']), tap['device']])).toEqual([[7, 'Till']]);
  });
});

// SPDX-License-Identifier: MIT
/**
 * A PRESS ADMINIUM CANNOT SAVE JUST THEN, on SQLite, PostgreSQL and MySQL:
 * the add-on did not answer in its time, or cannot be asked, or the database
 * gave the write up. Nothing is wrong with the press, so the tablet keeps it
 * and it goes again with its own key and time, before what the same person
 * pressed after it. A refusal that is meant stays one.
 */
import { PIN_DOORS_FLOOR } from '@adminium/manifest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { AdjustFailed } from '../src/crud/adjust/step.js';
import { writeConflict, writeOutOfTime } from '../src/crud/db-errors.js';
import type { RecordWriteService } from '../src/crud/write-service.js';
import { AppError, PostingRefusedError } from '../src/errors.js';
import { LEGS } from './invoicing-install.helpers.js';
import { DAY, instant, MINUTE, pinWorld, pressId, type PinWorld } from './pin-door.helpers.js';
import { lockPin } from './pin-lock.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: PIN_DOORS_FLOOR }));
/** What the next saves of a tap answer, one after the other; `always` once they are used up. */
const fails = vi.hoisted(() => ({ next: [] as unknown[], always: null as unknown, asked: 0 }));
vi.mock('../src/crud/write-service.js', async (original) => {
  const real = await original<typeof import('../src/crud/write-service.js')>();
  const createWriteService: typeof real.createWriteService = (options) => {
    const service: RecordWriteService = real.createWriteService(options);
    const create = service.create.bind(service);
    service.create = ((input: Parameters<RecordWriteService['create']>[0]) => {
      if (input.target.table.id.includes('rota_taps')) {
        fails.asked += 1;
        const error = fails.next.shift() ?? fails.always;
        if (error !== null) return Promise.reject(error as Error);
      }
      return create(input);
    }) as RecordWriteService['create'];
    return service;
  };
  return { ...real, createWriteService };
});
vi.setConfig({ testTimeout: 240_000 });

const failed = () => new AdjustFailed('timeout', 'Script execution timed out');
const away = () => new PostingRefusedError('The add-on this depends on cannot be asked right now.', { reason: 'add-on-unavailable' });

describe.each(LEGS)('a press that cannot be saved just then — %s', (dialect, available) => {
  let w: PinWorld;
  let door: { token: string; id: string };
  let lock: string;
  const test = it.skipIf(!available);

  beforeAll(async () => {
    if (!available) return;
    w = await pinWorld(dialect);
    door = await w.tablet('Door');
    for (const [who, pin] of [[1, '2580'], [2, '3691']] as const) await w.pinFor(door.token, who, pin);
    lock = (await w.door('names', { device: door.token, kept: 1 })).json().lock;
  }, 240_000);
  afterEach(() => {
    fails.next = [];
    fails.always = null;
  });
  afterAll(async () => {
    if (available) await w?.close();
  });

  const PIN = { 1: '2580', 2: '3691' } as const;
  /** Presses with a signal, and hands back what the tablet would keep of it. */
  const press = async (person: 1 | 2, act: string) => {
    const opened = await w.open(door.token, person, PIN[person]);
    const about = { person: String(person), act, key: pressId(), saidAt: new Date().toISOString() };
    const res = await w.door('act', { device: door.token, ticket: opened.ticket, act, key: about.key, saidAt: about.saidAt });
    return { said: [res.statusCode, res.json()] as const, kept: { ...about, by: 'row', sealed: lockPin(lock, PIN[person], about) } };
  };
  const send = async (...items: object[]) => (await w.door('queue', { device: door.token, items, more: false })).json();
  /** The tablet reads the names, as it does by itself; what waits is tried in the meantime. */
  const names = async (ms: number) => {
    w.later(ms);
    expect((await w.door('names', { device: door.token, kept: 0 })).statusCode).toBe(200);
    await w.noted();
  };
  const since = async (from: number) => (await w.taps()).slice(from).map((tap) => [Number(tap['member_id']), tap['kind'], instant(tap['said_at'])]);
  const mine = async () => (await w.noted('lena')).filter((one) => (one['device'] as { id: string }).id === door.id);

  test('stays on the tablet when it fails, and is there once, with its own time, after three failures', async () => {
    const before = (await w.taps()).length;
    fails.next = [failed(), failed()];
    const first = await press(1, 'in');
    expect(first.said).toEqual([503, { error: 'wait' }]);
    expect(await mine()).toEqual([]);
    // Sent again with the same key it arrives, and fails again; what she and Ali press meanwhile goes to the tablet and through.
    expect(await send(first.kept)).toEqual({ taken: [first.kept.key] });
    await w.noted();
    expect(await since(before)).toEqual([]);
    w.later(1_000);
    const second = await press(1, 'out');
    expect(second.said).toEqual([503, { error: 'wait' }]);
    const ali = await press(2, 'in');
    expect(ali.said).toMatchObject([200, { state: 'done' }]);
    fails.next = [failed()];
    expect(await send(first.kept, second.kept)).toEqual({ taken: [first.kept.key, second.kept.key] });
    await names(3_000);
    expect(fails.next).toEqual([]);
    expect(await since(before)).toEqual([[2, 'in', ali.kept.saidAt]]);
    await names(MINUTE);
    expect(await since(before)).toEqual([
      [2, 'in', ali.kept.saidAt],
      [1, 'in', first.kept.saidAt],
      [1, 'out', second.kept.saidAt],
    ]);
    // Once more, as after an answer that got lost: still one row, and nothing for the lead.
    expect(await send(first.kept)).toEqual({ taken: [first.kept.key] });
    await names(MINUTE);
    expect(await since(before)).toHaveLength(3);
    expect(await mine()).toEqual([]);
  });

  test.each([
    ['the add-on cannot be asked', away],
    ['somebody else held the rows', writeConflict],
    ['the database cut it off', writeOutOfTime],
    ['the server failed', () => new AppError(500, 'INTERNAL', 'Broken')],
    ['nothing answered', () => Object.assign(new Error('connect ETIMEDOUT'), { code: 'ETIMEDOUT' })],
  ])('is kept when %s', async (_, error) => {
    w.later(DAY);
    const before = (await w.taps()).length;
    fails.next = [error()];
    const one = await press(1, 'in');
    expect(one.said).toEqual([503, { error: 'wait' }]);
    expect(await mine()).toEqual([]);
    await send(one.kept);
    await w.noted();
    expect(await since(before)).toEqual([[1, 'in', one.kept.saidAt]]);
  });

  test('is the lead’s when the add-on means it, and is not tried again', async () => {
    w.later(DAY);
    const before = (await w.taps()).length;
    fails.next = [new PostingRefusedError('Not possible.', { reason: 'not-valid' })];
    const asked = fails.asked;
    expect((await press(1, 'in')).said).toMatchObject([200, { state: 'noted' }]);
    await names(5 * MINUTE);
    expect(fails.asked).toBe(asked + 1);
    expect(await since(before)).toEqual([]);
    const [one] = await mine();
    expect(one).toMatchObject({ why: 'refused', act: 'in' });
    // A lead who counts it in a bad moment is told so; the press stays theirs to count.
    fails.next = [failed()];
    const settle = () => w.staff('lena', 'POST', `pin-noted/${String(one!['id'])}/settle`, { count: true });
    const told = await settle();
    expect([told.statusCode, told.json().error.details.reason]).toEqual([409, 'planner-failed']);
    expect(await mine()).toHaveLength(1);
    expect((await settle()).statusCode).toBe(200);
    expect(await since(before)).toHaveLength(1);
  });

  test('is the lead’s after an hour of failures, and what was pressed after it goes on', async () => {
    w.later(DAY);
    const before = (await w.taps()).length;
    fails.always = failed();
    const one = await press(1, 'in');
    w.later(1_000);
    const two = await press(1, 'out');
    await send(one.kept, two.kept);
    await names(MINUTE);
    expect(await mine()).toMatchObject([{ why: 'held', act: 'in' }, { why: 'held', act: 'out' }]);
    for (let i = 0; i < 6; i += 1) await names(33 * MINUTE);
    expect(await mine()).toMatchObject([{ why: 'refused', act: 'in' }, { act: 'out' }]);
    fails.always = null;
    await names(61 * MINUTE);
    expect(await since(before)).toEqual([[1, 'out', two.kept.saidAt]]);
  });
});

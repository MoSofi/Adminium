// SPDX-License-Identifier: MIT
/**
 * Rows a page keeps on the phone, at the edges where keeping them would be
 * wrong: past their hours or the sign-in's end, for somebody else, after a
 * sign-out, on a clock turned back, once the server said no, and past their
 * number.
 */
import { describe, expect, it, vi } from 'vitest';

import { endsKept, forgetKept, keepFrame, keepOnly, memoryKept, noKept, openFrame, openKept, type KeptOptions, type KeptOwner, type KeptStore } from '../../src/offline/kept.js';

const HOUR = 3_600_000;
const START = Date.UTC(2026, 7, 5, 9, 12);
const driver: KeptOwner = { scope: '/add-ons/', page: 'rounds/rounds-mine', install: 'i1', connection: 'c1', person: 'u1' };
const said = (status: number) => Object.assign(new Error('no'), { status, code: 'SAID_NO' });
const noSignal = () => Promise.reject(new TypeError('Failed to fetch'));
const stops = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ({ id: from + i }));

function phone(store: KeptStore = memoryKept()) {
  let at = START;
  const open = (over: Partial<KeptOptions> = {}) => openKept({ owner: driver, limits: { hours: 36, rows: 500 }, now: () => new Date(at), ready: () => ({ left: 720 * HOUR }), store, ...over });
  return { store, open, pass: (ms: number) => (at += ms), now: () => new Date(at) };
}

describe('rows kept on the phone', () => {
  it('show the last answer with its moment when there is no signal, on the next day too', async () => {
    const p = phone();
    const first = await p.open().ask('stops', () => Promise.resolve(stops(3)));
    expect(first).toEqual({ rows: stops(3), live: true, asOf: new Date(START), cut: false });
    p.pass(20 * HOUR);
    expect(await p.open().ask('stops', noSignal)).toEqual({ rows: stops(3), live: false, asOf: new Date(START), cut: false });
  });

  it('are gone after their hours, and a new answer starts the hours again', async () => {
    const p = phone();
    await p.open().ask('stops', () => Promise.resolve(stops(1)));
    p.pass(35 * HOUR);
    await p.open().ask('stops', () => Promise.resolve(stops(2)));
    p.pass(35 * HOUR);
    expect((await p.open().ask('stops', noSignal)).rows).toEqual(stops(2));
    p.pass(HOUR + 1);
    await expect(p.open().ask('stops', noSignal)).rejects.toThrow('Failed to fetch');
    expect(await p.open().read('stops')).toBeNull();
  });

  it('are gone when the sign-in would have ended, though the hours are not over', async () => {
    const p = phone();
    await p.open({ ready: () => ({ left: 2 * HOUR }) }).ask('stops', () => Promise.resolve(stops(1)));
    p.pass(2 * HOUR - 1);
    expect(await p.open().read('stops')).not.toBeNull();
    p.pass(1);
    expect(await p.open().read('stops')).toBeNull();
  });

  it('go when the page is finished with them, whatever its hours say', async () => {
    const p = phone();
    const until = (rows: { id: number }[]) => (rows.length === 0 ? null : new Date(START + 12 * HOUR));
    await p.open().ask('round', () => Promise.resolve(stops(4)), { until });
    p.pass(12 * HOUR);
    expect(await p.open().read('round')).toBeNull();
    // Finished before it was even heard: never written.
    await p.open().ask('round', () => Promise.resolve(stops(4)), { until });
    expect(await p.open().read('round')).toBeNull();
  });

  it('are nobody else\'s: opening as another person throws them away, on every page', async () => {
    const p = phone();
    await p.open().ask('stops', () => Promise.resolve(stops(3)));
    await p.open({ owner: { ...driver, scope: '/apps/tours/staff/', page: 'side' } }).ask('tours', () => Promise.resolve(stops(2)));
    expect(await p.open({ owner: { ...driver, person: 'u2' } }).read('stops')).toBeNull();
    // And they are gone, not hidden: the first person finds nothing either.
    expect(await p.open().read('stops')).toBeNull();
    expect(await p.open({ owner: { ...driver, scope: '/apps/tours/staff/', page: 'side' } }).read('tours')).toBeNull();
  });

  it('are kept apart by connection and by page of one person', async () => {
    const p = phone();
    await p.open().ask('stops', () => Promise.resolve(stops(3)));
    expect(await p.open({ owner: { ...driver, connection: 'c2' } }).read('stops')).toBeNull();
    expect(await p.open({ owner: { ...driver, page: 'rounds/other' } }).read('stops')).toBeNull();
    expect((await p.open().read('stops'))?.rows).toHaveLength(3);
  });

  it.each([401, 403, 404, 410])('end with the server\'s %i, all of the page\'s at once, and the page is told', async (status) => {
    const p = phone();
    const kept = p.open();
    await kept.ask('stops', () => Promise.resolve(stops(3)));
    await kept.ask('parcels', () => Promise.resolve(stops(3)));
    await expect(kept.ask('stops', () => Promise.reject(said(status)))).rejects.toMatchObject({ status });
    expect(await p.open().read('stops')).toBeNull();
    expect(await p.open().read('parcels')).toBeNull();
  });

  it('stay through a server that is not well (500, 429)', async () => {
    const p = phone();
    const kept = p.open();
    await kept.ask('stops', () => Promise.resolve(stops(3)));
    for (const status of [500, 502, 429]) expect((await kept.ask('stops', () => Promise.reject(said(status)))).live).toBe(false);
    expect(endsKept(new TypeError('x'))).toBe(false);
    expect(endsKept(null)).toBe(false);
  });

  it('are written no more by a page left open over a sign-out in another tab', async () => {
    const p = phone();
    const open = p.open();
    await open.ask('stops', () => Promise.resolve(stops(3)));
    await forgetKept(p.store);
    expect((await open.ask('stops', () => Promise.resolve(stops(3)))).live).toBe(true);
    expect(await open.read('stops')).toBeNull();
    expect(await p.open().read('stops')).toBeNull();
    // The next sign-in keeps again.
    await p.open().ask('stops', () => Promise.resolve(stops(1)));
    expect((await p.open().read('stops'))?.rows).toHaveLength(1);
  });

  it('are not believed on a clock turned back, and a small correction is no harm', async () => {
    const p = phone();
    await p.open().ask('stops', () => Promise.resolve(stops(3)));
    p.pass(-2 * 60_000);
    expect(await p.open().read('stops')).not.toBeNull();
    p.pass(30 * HOUR);
    expect(await p.open().read('stops')).not.toBeNull();
    p.pass(-20 * HOUR);
    expect(await p.open().read('stops')).toBeNull();
  });

  it('are never more than the page may keep, over all its questions: the oldest answer goes first', async () => {
    const p = phone();
    const kept = p.open({ limits: { hours: 36, rows: 10 } });
    await kept.ask('a', () => Promise.resolve(stops(4)));
    p.pass(1000);
    await kept.ask('b', () => Promise.resolve(stops(4)));
    p.pass(1000);
    await kept.ask('c', () => Promise.resolve(stops(5)));
    expect(await kept.read('a')).toBeNull();
    expect((await kept.read('b'))?.rows).toHaveLength(4);
    expect((await kept.read('c'))?.rows).toHaveLength(5);
    // One answer larger than the whole: its first rows, and it says so.
    expect((await kept.ask('c', () => Promise.resolve(stops(25)))).cut).toBe(false);
    expect(await kept.read('c')).toMatchObject({ rows: stops(10), cut: true });
    expect(await kept.read('b')).toBeNull();
  });

  it('are not written until the page\'s worker is ready, and then the last of each', async () => {
    const p = phone();
    let ready: { left: number } | null = null;
    const kept = p.open({ ready: () => ready });
    await kept.ask('stops', () => Promise.resolve(stops(1)));
    await kept.ask('stops', () => Promise.resolve(stops(2)));
    await kept.flush();
    expect(await kept.read('stops')).toBeNull();
    ready = { left: HOUR };
    await kept.flush();
    expect((await kept.read('stops'))?.rows).toHaveLength(2);
  });

  it('show after a while when the server is slow, and the late answer follows', async () => {
    const p = phone();
    const kept = p.open({ wait: 5 });
    await kept.ask('stops', () => Promise.resolve(stops(1)));
    const late = vi.fn();
    let answer: (rows: object[]) => void = () => undefined;
    const slow = await kept.ask('stops', () => new Promise<object[]>((resolve) => (answer = resolve)), { late });
    expect(slow.live).toBe(false);
    answer(stops(2));
    await vi.waitFor(() => expect(late).toHaveBeenCalledWith(expect.objectContaining({ live: true, rows: stops(2) })));
    // Nothing kept: the page waits for the server, however slow.
    const other = kept.ask('new', () => new Promise<object[]>((resolve) => setTimeout(() => resolve(stops(7)), 30)));
    expect((await other).rows).toHaveLength(7);
  });

  it('a phone that keeps nothing passes answers through and says so', async () => {
    const p = phone(noKept);
    const kept = p.open();
    expect(kept.kind()).toBe('none');
    expect((await kept.ask('stops', () => Promise.resolve(stops(3)))).live).toBe(true);
    await expect(kept.ask('stops', noSignal)).rejects.toThrow();
  });

  it('a store that breaks while the page is open is said, and the page goes on', async () => {
    const real = memoryKept();
    let broken = false;
    const p = phone({ kind: 'phone', change: (work) => (broken ? Promise.reject(new Error('quota')) : real.change(work)) });
    const kept = p.open();
    const heard = vi.fn();
    kept.subscribe(heard);
    await kept.ask('stops', () => Promise.resolve(stops(3)));
    expect(kept.kind()).toBe('phone');
    broken = true;
    expect((await kept.ask('stops', () => Promise.resolve(stops(3)))).live).toBe(true);
    expect(kept.kind()).toBe('none');
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe('the frame', () => {
  it('is one per page, goes with its hours, and is the last person\'s alone', async () => {
    const p = phone();
    expect(await keepFrame(driver, { name: 'Ava' }, { hours: 36 }, 720 * HOUR, p.now(), p.store)).toBe('kept');
    expect((await openFrame(driver.scope, driver.page, p.now(), p.store))?.data).toEqual({ name: 'Ava' });
    expect(await openFrame(driver.scope, 'rounds/other', p.now(), p.store)).toBeNull();
    await keepFrame({ ...driver, person: 'u2' }, { name: 'Ben' }, { hours: 36 }, 720 * HOUR, p.now(), p.store);
    expect(await openFrame(driver.scope, driver.page, p.now(), p.store)).toMatchObject({ person: 'u2', data: { name: 'Ben' } });
    p.pass(36 * HOUR);
    expect(await openFrame(driver.scope, driver.page, p.now(), p.store)).toBeNull();
    expect(await keepFrame(driver, {}, { hours: 36 }, 0, p.now(), p.store)).toBe(false);
    expect(await keepFrame(driver, {}, { hours: 36 }, HOUR, p.now(), noKept)).toBe(false);
  });

  it('goes with everything of anybody else\'s when somebody signs in', async () => {
    const p = phone();
    await keepFrame(driver, { name: 'Ava' }, { hours: 36 }, 720 * HOUR, p.now(), p.store);
    await p.open().ask('stops', () => Promise.resolve(stops(3)));
    await keepOnly('u1', p.store);
    expect(await openFrame(driver.scope, driver.page, p.now(), p.store)).not.toBeNull();
    await keepOnly('u2', p.store);
    expect(await openFrame(driver.scope, driver.page, p.now(), p.store)).toBeNull();
    expect(await p.open().read('stops')).toBeNull();
  });
});

// SPDX-License-Identifier: MIT
/** THE PIN DOOR, on SQLite, PostgreSQL and MySQL: what a shared tablet is told, one press and its row, and the limits on wrong PINs. */
import { PIN_DOORS_FLOOR } from '@adminium/manifest';
import { manifestsRepo, settingsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { LEGS } from './invoicing-install.helpers.js';
import { DAY, DOOR, instant, isYes, MINUTE, moment, pinWorld, pressId, type PinWorld } from './pin-door.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: PIN_DOORS_FLOOR }));
vi.setConfig({ testTimeout: 120_000 });

describe.each(LEGS)('the PIN door — %s', (dialect, available) => {
  let w: PinWorld;
  let shelf: { token: string; id: string };
  const test = it.skipIf(!available);

  beforeAll(async () => {
    if (!available) return;
    w = await pinWorld(dialect);
    shelf = await w.tablet('Oven shelf');
  }, 240_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  test('serves one page to everybody, and lists short names and nothing else', async () => {
    const page = await w.served.composed.app.inject({ method: 'GET', url: '/x/pin' });
    expect([200, 503]).toContain(page.statusCode);
    expect(page.headers['x-robots-tag']).toContain('noindex');
    expect(String(page.headers['content-security-policy'])).toContain("frame-ancestors 'none'");
    // It has one worker, at one address, and no other script may be made one.
    expect(String(page.headers['content-security-policy'])).toMatch(/worker-src \S+\/x\/pin\/sw\.js; .*trusted-types adminium-pin-worker$/);
    const worker = async () => w.served.composed.app.inject({ method: 'GET', url: '/x/pin/sw.js' });
    const script = await worker();
    expect([script.statusCode, script.headers['service-worker-allowed'], script.headers['cache-control']]).toEqual([200, '/x/pin', 'no-cache']);
    expect(script.headers['content-type']).toContain('text/javascript');
    expect(script.headers['content-security-policy']).toBe("default-src 'none'; connect-src 'self'");
    expect(script.body).toContain("addEventListener('fetch'");
    await settingsRepo(w.h.meta).set('offline.pages', false, { updatedBy: null });
    expect((await worker()).body).toContain('unregister()');
    expect((await w.door('names', { device: shelf.token })).json().keeps).toBe(false);
    await settingsRepo(w.h.meta).set('offline.pages', true, { updatedBy: null });
    await w.sql(`UPDATE rota_members SET clock_state = 'in' WHERE id = 1`);
    const read = await w.door('names', { device: shelf.token });
    expect(read.statusCode, read.body).toBe(200);
    expect(read.json().people).toEqual([
      { key: '2', name: 'Ali D.', here: false, near: null },
      { key: '4', name: 'Lena V.', here: false, near: null },
      { key: '1', name: 'Mia K.', here: true, near: null },
      { key: '7', name: 'Zoe L.', here: false, near: null },
    ]);
    expect(read.json()).toMatchObject({ place: 'Mitte', zone: 'Europe/Berlin', digits: 4, alike: false, title: 'Clock in and out' });
    expect(read.json().acts.map((act: { id: string }) => act.id)).toEqual(['in', 'break', 'back', 'out']);
    // Nobody of another place, nobody who left, no full name, address, number or account.
    for (const kept of ['Pat', 'Tom', 'Krause', 'ali@home', 'staff_no', '101', w.people.lena]) expect(read.body).not.toContain(kept);
  });

  test('says who is around now, by what is planned and published', async () => {
    const at = (ms: number) => moment(dialect, Date.now() + ms);
    const plan = (id: number, member: number, from: number, to: number, state = 'published') => w.sql(`INSERT INTO rota_shifts (id, member_id, starts_at, ends_at, week_state, job) VALUES (${String(id)}, ${String(member)}, '${at(from)}', '${at(to)}', '${state}', 'Kitchen')`);
    await plan(1, 1, 10 * MINUTE, 8 * 60 * MINUTE);
    await plan(2, 2, -8 * 60 * MINUTE, -30 * MINUTE);
    await plan(3, 4, 10 * MINUTE, 60 * MINUTE, 'draft');
    await plan(4, 7, 3 * 60 * MINUTE, 6 * 60 * MINUTE);
    const read = (await w.door('names', { device: shelf.token })).json();
    expect(read.people.filter((one: { near: unknown }) => one.near !== null).map((one: { key: string }) => one.key)).toEqual(['2', '1']);
    expect(read.people.filter((one: { near: unknown }) => one.near !== null).map((one: { near: { ends: boolean; at: string } }) => [one.near.ends, new Date(one.near.at).getTime() < Date.now()])).toEqual([[true, true], [false, false]]);
    // Where the owner does not say who is there, no time is said either.
    const no = dialect === 'postgres' ? 'false' : '0';
    await w.sql(`UPDATE rota_settings SET who_is_in = ${no}`);
    const quiet = (await w.door('names', { device: shelf.token })).json();
    expect(quiet.people.map((one: { here: boolean; near: unknown }) => [one.here, one.near])).toEqual([[false, { at: null, ends: false }], [false, null], [false, { at: null, ends: false }], [false, null]]);
    await w.sql(`UPDATE rota_settings SET who_is_in = ${dialect === 'postgres' ? 'true' : '1'}`);
  });

  test('asks somebody without a PIN for a start code, and takes the code once', async () => {
    expect(await w.open(shelf.token, 1, '2580')).toEqual({ state: 'none' });
    const reset = await w.staff('lena', 'POST', 'pin-codes/1/reset', DOOR);
    const { code } = reset.json().data;
    const setup = (over: object) => w.door('setup', { device: shelf.token, person: '1', code, ...over }).then((res) => res.json());
    expect(await setup({})).toEqual({ state: 'choose' });
    expect(await setup({ pin: '1111' })).toEqual({ state: 'easy', why: 'same' });
    expect(await setup({ pin: '4321' })).toEqual({ state: 'easy', why: 'run' });
    expect(await setup({ pin: '2026' })).toEqual({ state: 'easy', why: 'year' });
    expect(await setup({ pin: '258013' })).toEqual({ state: 'easy', why: 'digits' });
    const set = await setup({ pin: '2580' });
    expect(set).toMatchObject({ state: 'set', name: 'Mia K.' });
    expect(await setup({ pin: '1470' })).toMatchObject({ state: 'noted' });
    // An old one says so: a day is over.
    const late = (await w.staff('boss', 'POST', 'pin-codes/2/reset', DOOR)).json().data.code;
    w.later(DAY + MINUTE);
    expect((await w.door('setup', { device: shelf.token, person: '2', code: late, pin: '3691' })).json()).toEqual({ state: 'old' });
    await w.pinFor(shelf.token, 2, '3691');
    await w.pinFor(shelf.token, 7, '7391');
  });

  test('lets in whoever just chose their PIN here, for one press and as long as after typing it', async () => {
    const chosen = async (pin: string) => {
      const { code } = (await w.staff('boss', 'POST', 'pin-codes/2/reset', DOOR)).json().data;
      const set = (await w.door('setup', { device: shelf.token, person: '2', code, pin })).json();
      const { state, ticket, newCode, ...typed } = await w.open(shelf.token, 2, pin);
      expect([state, typeof ticket, newCode === undefined]).toEqual(['open', 'string', false]);
      expect(set).toEqual({ state: 'set', ticket: expect.any(String), ...typed });
      return set.ticket as string;
    };
    const other = (await w.tablet('Side door')).token;
    const press = (ticket: string, device = shelf.token) => w.door('act', { device, ticket, act: 'break', key: pressId(), saidAt: new Date().toISOString() }).then((res) => res.json());
    const before = (await w.taps()).length;
    const first = await chosen('8026');
    expect(await press(first, other)).toEqual({ state: 'over' });
    expect(await press(first)).toMatchObject({ state: 'done', act: 'break' });
    expect(await press(first)).toEqual({ state: 'over' });
    const late = await chosen('3691');
    w.later(31_000);
    expect(await press(late)).toEqual({ state: 'over' });
    const rows = (await w.taps()).slice(before);
    expect(rows.map((tap) => [Number(tap['member_id']), tap['kind']])).toEqual([[2, 'break']]);
    await w.sql(`DELETE FROM rota_taps WHERE id = ${String(rows[0]!['id'])}`);
  });

  test('shows what the door lists, sorts the buttons, and writes one row', async () => {
    await w.sql(`UPDATE rota_members SET clock_state = 'in', week_minutes = 1115 WHERE id = 1`);
    const opened = await w.open(shelf.token, 1, '2580');
    expect(opened).toMatchObject({ state: 'open', name: 'Mia K.', newCode: null, shows: [{ label: 'This week {value}', value: { kind: 'minutes', value: 1115 } }] });
    expect(opened.acts.map((act: { id: string; first: boolean }) => [act.id, act.first])).toEqual([['in', false], ['break', true], ['back', false], ['out', true]]);
    const key = pressId();
    const saidAt = new Date(Date.now() - 2_000).toISOString();
    const act = (over: object = {}) => w.door('act', { device: shelf.token, ticket: opened.ticket, act: 'out', key, saidAt, ...over }).then((res) => res.json());
    expect(await act()).toEqual({ state: 'done', act: 'out', at: saidAt });
    const [tap, ...rest] = await w.taps();
    expect(rest).toEqual([]);
    expect(tap).toMatchObject({ member_id: 1, kind: 'out', device: 'Oven shelf', via: 'tablet', doubt: null, code_round: 1 });
    expect([instant(tap!['said_at']), isYes(tap!['late']), isYes(tap!['break_said'])]).toEqual([saidAt, false, false]);
    expect(String(tap!['client_key'])).toMatch(/^[0-9a-f]{64}$/);
    // The same press again is the same row; its ticket opens nothing else.
    expect(await act()).toEqual({ state: 'done', act: 'out', at: saidAt });
    expect(await act({ key: pressId() })).toEqual({ state: 'over' });
    expect(await w.taps()).toHaveLength(1);
  });

  test('writes one row for one press sent six times at once', async () => {
    const before = (await w.taps()).length;
    const { ticket } = await w.open(shelf.token, 1, '2580');
    const key = pressId();
    const said = new Date().toISOString();
    const all = await Promise.all(Array.from({ length: 6 }, () => w.door('act', { device: shelf.token, ticket, act: 'in', key, saidAt: said }).then((res) => res.json())));
    expect(all.some((one) => one.state === 'done')).toBe(true);
    // Whoever was told "over" sends the same press again and hears of its row.
    expect((await w.door('act', { device: shelf.token, ticket, act: 'in', key, saidAt: said })).json().state).toBe('done');
    // Two presses with one ticket: one row.
    const second = await w.open(shelf.token, 1, '2580');
    await Promise.all([pressId(), pressId(), pressId()].map((one) => w.door('act', { device: shelf.token, ticket: second.ticket, act: 'out', key: one, saidAt: said })));
    expect(await w.taps()).toHaveLength(before + 2);
  });

  test('refuses a ticket that is old, somebody’s of another tablet, or bent; and an act that is not offered now', async () => {
    const before = (await w.taps()).length;
    const other = await w.tablet('Bar');
    const act = (token: string, ticket: string, id = 'in') => w.door('act', { device: token, ticket, act: id, key: pressId(), saidAt: new Date().toISOString() }).then((res) => res.json());
    const { ticket } = await w.open(shelf.token, 1, '2580');
    expect(await act(other.token, ticket)).toEqual({ state: 'over' });
    expect(await act(shelf.token, `${ticket.slice(0, -6)}AAAAAA`)).toEqual({ state: 'over' });
    expect(await act(shelf.token, ticket, 'out-rested')).toEqual({ state: 'over' });
    expect(await act(shelf.token, ticket, 'delete')).toEqual({ state: 'over' });
    w.later(31_000);
    expect(await act(shelf.token, ticket)).toEqual({ state: 'over' });
    // Once its moment is there, the extra button is offered beside the others and writes its own values.
    const past = moment(dialect, Date.now() - MINUTE);
    await w.sql(`UPDATE rota_members SET break_due_at = '${past}' WHERE id = 1`);
    const opened = await w.open(shelf.token, 1, '2580');
    expect(opened.acts.at(-1)).toMatchObject({ id: 'out-rested', extra: true });
    expect(await act(shelf.token, opened.ticket, 'out-rested')).toMatchObject({ state: 'done' });
    const taps = await w.taps();
    expect(taps).toHaveLength(before + 1);
    expect([taps.at(-1)!['kind'], isYes(taps.at(-1)!['break_said'])]).toEqual(['out', true]);
    await w.sql('UPDATE rota_members SET break_due_at = NULL WHERE id = 1');
  });

  test('sorts nothing once somebody should have clocked out long ago', async () => {
    const past = moment(dialect, Date.now() - MINUTE);
    await w.sql(`UPDATE rota_members SET ask_at = '${past}' WHERE id = 1`);
    expect((await w.open(shelf.token, 1, '2580')).acts.every((act: { first: boolean }) => act.first)).toBe(true);
    await w.sql('UPDATE rota_members SET ask_at = NULL WHERE id = 1');
  });

  test('counts the server’s time, and says so, when the tablet’s clock is off by more than five minutes', async () => {
    expect(await w.press(shelf.token, 1, '2580', 'in', { saidAt: new Date(Date.now() - 4 * MINUTE).toISOString() })).toMatchObject({ state: 'done' });
    expect((await w.taps()).at(-1)!['doubt']).toBeNull();
    const now = new Date().toISOString();
    expect(await w.press(shelf.token, 1, '2580', 'out', { saidAt: new Date(Date.now() - 6 * MINUTE).toISOString() })).toMatchObject({ state: 'done', at: now });
    const tap = (await w.taps()).at(-1)!;
    expect([tap['doubt'], instant(tap['said_at'])]).toEqual(['clock', now]);
  });

  test('keeps the day of the place, also just after its midnight', async () => {
    const night = Date.parse('2026-11-20T23:10:00Z');
    w.later(night - Date.now());
    await w.press(shelf.token, 1, '2580', 'out');
    const tap = (await w.taps()).at(-1)!;
    const day = (value: unknown) => (value instanceof Date ? `${String(value.getFullYear())}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}` : String(value).slice(0, 10));
    expect([day(tap['said_on']), day(tap['said_prev'])]).toEqual(['2026-11-21', '2026-11-20']);
  });

  test('gives a wrong PIN, somebody of another place, somebody who left and nobody one same answer, and notes each', async () => {
    const before = await w.noted();
    const answers = [await w.open(shelf.token, 1, '9999'), await w.open(shelf.token, 5, '9999'), await w.open(shelf.token, 6, '9999'), await w.open(shelf.token, 4711, '9999'), ...(await Promise.all(["1' OR 1=1 --", '1x', '01', '99999999999', '\u0000'].map((one) => w.open(shelf.token, one, '9999'))))];
    for (const answer of answers) expect(answer).toEqual({ state: 'noted', at: new Date().toISOString() });
    const fresh = (await w.noted()).slice(before.length);
    expect(fresh.map((one) => [one['why'], (one['person'] as { row: string } | null)?.row ?? null, one['act']]).sort()).toEqual([...Array.from({ length: 8 }, () => ['unknown', null, null]), ['wrong', '1', null]].sort());
    // The right PIN, typed again within two minutes, settles the wrong one.
    expect(await w.open(shelf.token, 1, '2580')).toMatchObject({ state: 'open' });
    expect((await w.noted()).some((one) => one['why'] === 'wrong')).toBe(false);
  });

  test('locks a person for a quarter of an hour after five wrong, on every tablet, and says nothing of it', async () => {
    const other = await w.tablet('Bar two');
    for (let i = 0; i < 4; i += 1) expect(await w.open(shelf.token, 7, '0000')).toMatchObject({ state: 'noted' });
    expect(await w.open(other.token, 7, '0000')).toMatchObject({ state: 'noted' });
    // The right PIN now: the same answer, and the lead sees a press.
    expect(await w.open(shelf.token, 7, '7391')).toEqual({ state: 'noted', at: new Date().toISOString() });
    expect(await w.open(other.token, 7, '7391')).toMatchObject({ state: 'noted' });
    expect((await w.noted()).filter((one) => one['why'] === 'locked')).toHaveLength(2);
    expect((await w.staff('lena', 'GET', 'pin-codes?addOn=rota&door=clock')).json().data.find((one: { person: string }) => one.person === '7')).toMatchObject({ state: 'locked' });
    // Nobody else is locked by it.
    expect(await w.open(shelf.token, 1, '2580')).toMatchObject({ state: 'open' });
    w.later(16 * MINUTE);
    expect(await w.open(shelf.token, 7, '7391')).toMatchObject({ state: 'open' });
  });

  test('stops a person after fifteen wrong in a day until there is a new start code', async () => {
    // Five were wrong already today.
    for (let round = 0; round < 2; round += 1) {
      for (let i = 0; i < 5; i += 1) await w.open(shelf.token, 7, '0000');
      w.later(61 * MINUTE);
    }
    expect(await w.open(shelf.token, 7, '7391')).toMatchObject({ state: 'noted' });
    w.later(2 * DAY);
    expect(await w.open(shelf.token, 7, '7391')).toMatchObject({ state: 'noted' });
    await w.pinFor(shelf.token, 7, '6284');
    expect(await w.open(shelf.token, 7, '7391')).toMatchObject({ state: 'noted' });
    expect(await w.open(shelf.token, 7, '6284')).toMatchObject({ state: 'open' });
  });

  test('keeps twenty notes of a person a day, and no more', async () => {
    w.later(DAY + MINUTE);
    const before = (await w.noted()).length;
    for (let i = 0; i < 27; i += 1) {
      await w.open(shelf.token, 1, '0000');
      if (i % 10 === 9) w.later(61 * MINUTE);
    }
    expect((await w.noted()).length - before).toBe(20);
    // One with the right PIN is kept all the same: nobody loses a tap to somebody who typed twenty wrong ones.
    await w.open(shelf.token, 1, '2580');
    // It is written after the answer, which took no longer for it.
    await expect.poll(async () => (await w.noted()).length - before).toBe(21);
    await w.pinFor(shelf.token, 1, '2580');
  });

  test('gives every tablet that is none the same answer, whatever is wrong with it', async () => {
    const gone = await w.tablet('Ended');
    expect((await w.staff('boss', 'DELETE', `pin-devices/${gone.id}`)).json().data).toEqual({ ended: true });
    const said = async (token: string, headers = {}) => {
      const out: unknown[] = [];
      for (const [path, body] of [['names', {}], ['open', { person: '1', pin: '2580' }], ['act', { ticket: 'x', act: 'in', key: pressId(), saidAt: new Date().toISOString() }], ['setup', { person: '1', code: '123456' }], ['queue', { items: [], more: false }]] as const) {
        const res = await w.door(path, { device: token, ...body }, headers);
        out.push([res.statusCode, res.json()]);
      }
      return new Set(out.map((one) => JSON.stringify(one)));
    };
    const one = new Set([JSON.stringify([404, { error: 'unconnected' }])]);
    expect(await said(gone.token)).toEqual(one);
    expect(await said('never')).toEqual(one);
    expect(await said('A'.repeat(43))).toEqual(one);
    // From another site's page.
    expect(await said(shelf.token, { origin: 'https://elsewhere.example', 'sec-fetch-site': 'cross-site' })).toEqual(one);
    // One that is connected is told why it cannot go on now, and keeps what is pressed: the owner has the tablets off, or the add-on.
    const closed = (error: string) => new Set([JSON.stringify([503, { error }])]);
    await w.sql(`UPDATE rota_settings SET tablet = ${dialect === 'postgres' ? 'false' : '0'}`);
    expect(await said(shelf.token)).toEqual(closed('off'));
    await w.sql(`UPDATE rota_settings SET tablet = ${dialect === 'postgres' ? 'true' : '1'}`);
    const row = (await manifestsRepo(w.h.meta, { encrypt: (v: string) => v, decrypt: (v: string) => v } as never).listByKey('rota'))[0]!.row;
    const status = (value: string) => w.h.meta.db.updateTable('adminium_manifests').set({ status: value } as never).where('id', '=', row.id).execute();
    await status('disabled');
    expect(await said(shelf.token)).toEqual(closed('off'));
    // …or the add-on is being updated: in a moment it is there again.
    await status('updating');
    expect(await said(shelf.token)).toEqual(closed('wait'));
    expect(await said(gone.token)).toEqual(one);
    await status('installed');
    w.later(MINUTE);
    expect((await w.door('names', { device: shelf.token })).statusCode).toBe(200);
  });

  test('is nobody’s door for whoever is signed in on the same browser', async () => {
    const cookie = await w.cookie('owner');
    expect((await w.door('open', { device: 'never', person: '1', pin: '2580' }, { cookie })).statusCode).toBe(404);
    expect((await w.door('open', { device: shelf.token, person: '1', pin: '0001' }, { cookie })).json()).toMatchObject({ state: 'noted' });
    // Nor does a tablet's token open anything of the server's own.
    const api = await w.served.composed.app.inject({ method: 'GET', url: '/api/v1/pin-devices?addOn=rota&door=clock', headers: { authorization: `Bearer ${shelf.token}` } });
    expect(api.statusCode).toBe(401);
  });

  test('takes numbers for names where the list is switched off, and tells nobody whether one is a number of theirs', async () => {
    await w.sql(`UPDATE rota_settings SET names = ${dialect === 'postgres' ? 'false' : '0'}`);
    try {
      const read = await w.door('names', { device: shelf.token });
      expect(read.json().people).toBeNull();
      expect(read.body).not.toContain('Mia');
      expect(await w.open(shelf.token, '101', '2580')).toMatchObject({ state: 'open', name: 'Mia K.' });
      // Lena has no PIN, 999 is nobody, 105 works elsewhere, and 1 is a row and no number.
      for (const typed of ['104', '999', '105', '1']) expect(await w.open(shelf.token, typed, '2580')).toEqual({ state: 'noted', at: new Date().toISOString() });
    } finally {
      await w.sql(`UPDATE rota_settings SET names = ${dialect === 'postgres' ? 'true' : '1'}`);
    }
  });

  test('asks for six digits once the owner does: a PIN of four is none any more', async () => {
    await w.sql('UPDATE rota_settings SET digits = 6');
    w.later(MINUTE);
    try {
      expect((await w.door('names', { device: shelf.token })).json().digits).toBe(6);
      expect(await w.open(shelf.token, 1, '2580')).toEqual({ state: 'none' });
      await w.pinFor(shelf.token, 1, '258013');
      expect(await w.open(shelf.token, 1, '258013')).toMatchObject({ state: 'open' });
    } finally {
      await w.sql('UPDATE rota_settings SET digits = 4');
      await w.pinFor(shelf.token, 1, '2580');
    }
  });

  test('keeps no PIN and no code in clear anywhere of its own', async () => {
    const db = w.h.meta.db as never as { selectFrom: (table: string) => { selectAll: () => { execute: () => Promise<Record<string, unknown>[]> } } };
    const codes = await db.selectFrom('adminium_pin_codes').selectAll().execute();
    expect(codes.length).toBeGreaterThan(0);
    for (const row of codes) expect(String(row['hash'] ?? '$argon2id$')).toMatch(/^\$argon2id\$/);
    const all = JSON.stringify([codes, await db.selectFrom('adminium_pin_devices').selectAll().execute(), await db.selectFrom('adminium_pin_noted').selectAll().execute(), await db.selectFrom('adminium_audit_log').selectAll().execute()]);
    for (const secret of ['"2580"', '"7391"', shelf.token]) expect(all).not.toContain(secret);
  });
});

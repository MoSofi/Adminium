// SPDX-License-Identifier: AGPL-3.0-only
/**
 * SEATS, through the public door, on SQLite, Postgres and MySQL. A buyer
 * hands out the seats they bought, by address, while the purchase is open and
 * never past its count; the day's invites are capped; a seat somebody took
 * moves at most once a period; the holder takes it only signed in with the
 * address it went to, and reads the course through it while it stands; the
 * buyer sees the holders' status only, and nobody else's purchase.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { schoolPeople } from '../../../packages/manifest/test/school-people-fixture.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.16' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

type Doc = Record<string, unknown>;
const DAY = 86_400_000;
const when = (offset: number): string => new Date(Date.now() + offset).toISOString().slice(0, 19).replace('T', ' ');

describe.each(LEGS)('seats — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  const s: Record<'bea' | 'ana' | 'ben' | 'mia', string> = {} as never;

  const invite = (seat: number, email: string, session = s.bea) => g.request('POST', '/records/seat_holders_verified', { payload: { values: { seat_id: seat, email } }, session });
  const reason = (res: { statusCode: number; json: () => unknown }) => (res.statusCode === 201 ? 'made' : `${String(res.statusCode)} ${String((res.json() as { error: { params?: { reason?: string }; code: string } }).error.params?.reason ?? (res.json() as { error: { code: string } }).error.code)}`);
  const door = (verb: 'remove' | 'take', id: unknown, session: string) => g.request('POST', `/seats/seat_holders_verified/${String(id)}/${verb}`, { payload: {}, session });
  const idOf = (res: { statusCode: number; body: string; json: () => unknown }) => {
    expect(res.statusCode, res.body).toBe(201);
    return (res.json() as { data: { id: number } }).data.id;
  };
  const lessons = async (session: string) => {
    const res = await g.request('GET', '/records/lessons_verified', { session });
    return res.statusCode === 200 ? (res.json() as { data: { title: string }[] }).data.map((row) => row.title).sort() : res.statusCode;
  };
  const live = async (seat: number) => Number((await h.rows(`select count(*) as n from seat_holders where seat_id = ${String(seat)} and removed_at is null`))[0]!['n']);

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, schoolPeople());
    await mailReady(h.meta);
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (5, 'Bea', 'bea@example.com'), (6, 'Ana', 'ana@example.com'), (7, 'Ben', 'ben@example.com')`);
    await h.rows(`insert into courses (id, title) values (1, 'Spanish'), (2, 'French')`);
    await h.rows(`insert into lessons (id, course_id, title, opens_at, drip_days) values (1, 1, 'Hola', null, null), (2, 2, 'Bonjour', null, null)`);
    await h.rows(`insert into seats (id, buyer_id, course_id, count, state) values (1, 5, 1, 2, 'waiting'), (2, 5, 1, 1, 'open'), (3, 5, 2, 20, 'open'), (4, 1, 2, 5, 'open')`);
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    g = guest(shop, h);
    s.bea = await g.signIn('bea@example.com');
    s.ana = await g.signIn('ana@example.com');
    s.ben = await g.signIn('ben@example.com');
    s.mia = await g.signIn('mia@example.com');
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await h.close();
  });

  it.skipIf(!available)('hands out seats only while the purchase is open, and never past its count', async () => {
    expect(reason(await invite(1, 'ana@example.com'))).toBe('409 closed');
    await h.rows(`update seats set state = 'open' where id = 1`);
    expect(reason(await invite(1, 'ana@example.com'))).toBe('made');
    expect(reason(await invite(1, 'ana@example.com'))).toBe('409 taken');
    expect(reason(await invite(1, 'ben@example.com'))).toBe('made');
    expect(reason(await invite(1, 'cat@example.com'))).toBe('409 full');
    // The buyer sees each holder's status, and nothing of who they are.
    const listed = (await g.request('GET', '/records/seat_holders_verified', { session: s.bea })).json() as { data: Doc[] };
    expect(listed.data).toHaveLength(2);
    expect(Object.keys(listed.data[0]!).sort()).toEqual(['accepted_at', 'email', 'id', 'invited_at', 'removed_at', 'seat_id']);
    expect(listed.data.every((row) => row['invited_at'] !== null)).toBe(true);
  });

  it.skipIf(!available)('lets nobody hand out, read or free another buyer’s seats', async () => {
    expect((await invite(1, 'eve@example.com', s.mia)).statusCode).not.toBe(201);
    expect(((await g.request('GET', '/records/seat_holders_verified', { session: s.mia })).json() as { data: Doc[] }).data).toHaveLength(0);
    const id = (await h.rows(`select id from seat_holders where email = 'ana@example.com'`))[0]!['id'];
    expect((await door('remove', id, s.mia)).statusCode).toBe(404);
    expect(await live(1)).toBe(2);
  });

  it.skipIf(!available)('opens the course to the holder who takes the seat with the address it went to', async () => {
    const id = (await h.rows(`select id from seat_holders where email = 'ana@example.com'`))[0]!['id'];
    expect(await lessons(s.ana)).toBe(403);
    // Someone else signed in cannot take Ana's seat.
    expect((await door('take', id, s.ben)).statusCode).toBe(404);
    const taken = await door('take', id, s.ana);
    expect(taken.statusCode, taken.body).toBe(200);
    expect((taken.json() as { data: { acceptedAt: string | null } }).data.acceptedAt).not.toBeNull();
    expect(Number((await h.rows(`select person_id from seat_holders where id = ${String(id)}`))[0]!['person_id'])).toBe(6);
    expect(await lessons(s.ana)).toEqual(['Hola']);
    // The purchase ends: the seat opens nothing.
    await h.rows(`update seats set state = 'ended' where id = 1`);
    expect(await lessons(s.ana)).toBe(403);
    await h.rows(`update seats set state = 'open' where id = 1`);
  });

  it.skipIf(!available)('moves a taken seat at most once a period; an untaken invite is withdrawn freely', async () => {
    // Purchase 2 has one seat. An invite nobody took goes and comes back as often as the day's invites allow.
    const first = idOf(await invite(2, 'ana@example.com'));
    expect((await door('remove', first, s.bea)).statusCode).toBe(200);
    const ben = idOf(await invite(2, 'ben@example.com'));
    expect((await door('take', ben, s.ben)).statusCode).toBe(200);
    expect(await lessons(s.ben)).toEqual(['Hola']);
    // The taken seat moves once…
    expect((await door('remove', ben, s.bea)).statusCode).toBe(200);
    expect(await lessons(s.ben)).toBe(403);
    const ana = idOf(await invite(2, 'ana@example.com'));
    expect((await door('take', ana, s.ana)).statusCode).toBe(200);
    // …and not twice in the period.
    expect(reason(await door('remove', ana, s.bea))).toBe('409 moved');
    // A period on, it may move again.
    await h.rows(`update seat_holders set removed_at = '${when(-31 * DAY)}' where id = ${String(ben)}`);
    expect((await door('remove', ana, s.bea)).statusCode).toBe(200);
    // A removed holder's seat stays removed: taking it again opens nothing.
    expect((await door('take', ana, s.ana)).statusCode).toBe(404);
  });

  it.skipIf(!available)('caps the day’s invites, whatever is withdrawn in between', async () => {
    const made: string[] = [];
    for (const name of ['a1', 'a2', 'a3', 'a4', 'a5', 'a6']) {
      const res = await invite(3, `${name}@example.com`);
      made.push(reason(res));
      if (res.statusCode === 201) await door('remove', idOf(res), s.bea);
    }
    // Purchase 2's invites today count for purchase 2 alone: purchase 3 had five.
    expect(made).toEqual(['made', 'made', 'made', 'made', 'made', '409 invites']);
  });

  it.skipIf(!available)('never holds more than it has, when invites race', async () => {
    // Ben's own purchase: a buyer whose requests this file has not spent yet.
    await h.rows(`insert into seats (id, buyer_id, course_id, count, state) values (5, 7, 1, 2, 'open')`);
    const raced = await Promise.all(['r1', 'r2', 'r3', 'r4'].map((name) => invite(5, `${name}@example.com`, s.ben)));
    expect(raced.filter((res) => res.statusCode === 201).length).toBeLessThanOrEqual(2);
    expect(await live(5)).toBeLessThanOrEqual(2);
    // Every racer may have been taken back (each saw the others): the buyer asks again, alone.
    if ((await live(5)) === 0) expect(reason(await invite(5, 'r5@example.com', s.ben))).toBe('made');
    // Lowering the count hands nothing more out; the holders already there stay.
    await h.rows(`update seats set count = 1 where id = 5`);
    expect(reason(await invite(5, 'r9@example.com', s.ben))).toBe('409 full');
  });
});

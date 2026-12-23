// SPDX-License-Identifier: MIT
/**
 * A TEST MEMBERSHIP ON THE WAITING LIST: what the page says is what happens.
 * Somebody rehearsing the app's checkout joins a full class's list and is told
 * their test membership books them; when a place frees it does, the rehearsal
 * long over, and the booking is a sample row as one made at the door is.
 * Outside a rehearsal a test membership pays for nothing, here as at the door,
 * and neither the page nor the desk says it does.
 */
import { publicKeysRepo, publicSessionsRepo, rolesRepo, sessionsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { sampleListsNaming } from '../src/apps/sample-ledger.js';
import { lineFor } from '../src/book/list.js';
import type { Row } from '../src/crud/mask.js';
import { rehearsalRowMaker, rehearsalRowOwner, setRehearsal } from '../src/payments/rehearsal-state.js';
import { generatePublicSessionToken } from '../src/public-api/keys.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { DAY, openStudio, type Studio } from './book-studio.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { ORIGIN, servePublic } from './public-lane.helpers.js';

// The release that reads the rule.
vi.mock('../src/version.js', async (load) => ({ ...(await load<typeof import('../src/version.js')>()), APP_VERSION: '0.4.11' }));

interface List {
  on?: boolean;
  me: { position: number } | null;
  uses: { way: string; name: string | null } | null;
}

describe.each(LEGS)('a test membership on the waiting list — %s', (dialect, available) => {
  let s: Studio;
  let shop: Awaited<ReturnType<typeof servePublic>>;
  let ref: string;
  let people: string;
  let keyId: string;
  let ownerId: string;
  /** What the staff side's own tab sends along: the cookie, and the token a write carries. */
  let staff: Record<string, string>;

  const signIn = async (who: Row): Promise<string> => {
    const minted = generatePublicSessionToken();
    await publicSessionsRepo(s.h.meta).create({ keyId, tokenHash: minted.tokenHash, grants: JSON.stringify({ ref: people, column: 'id', value: who['id'] }), expiresAt: Date.now() + 30 * 60_000, level: 'verified', kind: 'link' });
    return minted.token;
  };
  const ask = async (method: 'GET' | 'POST' | 'DELETE', path: string, session: string, extra: Record<string, string> = {}) => {
    const res = await shop.composed.app.inject({ method, url: `/api/v1/public/book/${ref}/${path}`, headers: shop.headers(session, extra), ...(method === 'POST' ? { payload: {} } : {}) });
    expect(res.statusCode, res.body).toBeLessThan(300);
    return (res.json() as { data: unknown }).data;
  };
  const sheet = async (session: Row, token: string, extra?: Record<string, string>) => (await ask('GET', s.keyOf(session), token, extra)) as { state: string; ways: { way: string; canBook: boolean }[]; list: List };
  const join = async (session: Row, token: string, extra?: Record<string, string>) => (await ask('POST', `${s.keyOf(session)}/wait`, token, extra)) as { joined: boolean; list: List };
  const paid = (one: { ways: { way: string; canBook: boolean }[] }) => one.ways.filter((way) => way.canBook).map((way) => way.way);
  const tester = async () => {
    const who = await s.person();
    await s.member(who, s.plan, {}, { mode: 'test' });
    return who;
  };
  const full = async () => {
    const [session, holder] = [await s.klass({ places: 1, price: null }), await s.person()];
    await s.member(holder, s.plan);
    await s.book(session, holder);
    return { session, holder };
  };
  const desk = async (session: Row) => (await lineFor(await s.input(), session, Date.now())).map((row) => [row.person, row.books, row.reason, row.holding]);
  const marked = async (table: 'bookings' | 'waiting_list', row: Row) => {
    const { table: at, db } = s.w.targetOf(table);
    const pk = { id: row['id'] };
    return [(await sampleListsNaming(s.h.meta, db, s.h.connectionId, at, pk)).length, await rehearsalRowMaker(s.h.meta, s.h.connectionId, at.id, pk)];
  };
  const bookedOf = (session: Row, who: Row) => s.bookings(`session_id = ${s.keyOf(session)} AND person_id = ${s.keyOf(who)} AND state = 'booked'`);

  beforeAll(async () => {
    if (!available) return;
    s = await openStudio(dialect);
    const keys = await publicKeysRepo(s.h.meta).list();
    keyId = (keys.find((one) => one.managedBy !== null && one.purpose === 'customer') ?? keys[0]!).id;
    shop = await servePublic(s.h, keyId);
    const config = (await shop.get('/config')).json() as { data?: { refs: Record<string, unknown> }; refs?: Record<string, unknown> };
    const refs = Object.keys((config.data?.refs ?? config.refs)!);
    ref = refs.find((one) => one.includes('bookings'))!;
    people = refs.find((one) => one.includes('people'))!;
    const owner = await usersRepo(s.h.meta).create({ email: 'selma@studio.test', name: 'Selma', passwordHash: await adminPasswordHash() });
    await rolesRepo(s.h.meta).assignToUser(owner.id, (await rolesRepo(s.h.meta).findBySlug('super-admin'))!.id);
    ownerId = owner.id;
    const login = await shop.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: '10.9.0.1', payload: { email: 'selma@studio.test', password: ADMIN_PASSWORD } });
    expect(login.statusCode, login.body).toBe(200);
    staff = { host: new URL(ORIGIN).host, cookie: sessionCookie(login.headers['set-cookie']), 'x-adminium-csrf': shop.composed.app.csrfTokenFor((await sessionsRepo(s.h.meta).listForUser(owner.id))[0]!.id) };
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await s.h.close();
  });

  it.skipIf(!available)('books whoever joined in a rehearsal, as the page told them, with the rehearsal long over', async () => {
    const [{ session, holder }, who] = [await full(), await tester()];
    const token = await signIn(who);
    await setRehearsal(s.h.meta, ownerId, true);
    const seen = await sheet(session, token, staff);
    expect([seen.state, paid(seen), seen.list.uses]).toEqual(['full', ['membership'], { way: 'membership', name: 'Unlimited' }]);
    const joined = await join(session, token, staff);
    expect([joined.joined, joined.list.uses]).toEqual([true, { way: 'membership', name: 'Unlimited' }]);
    const [row] = await s.line(session);
    expect(await marked('waiting_list', row!)).toEqual([1, ownerId]);
    await setRehearsal(s.h.meta, ownerId, false);
    // Their page still says so with the rehearsal over, and the desk sees what the list would book them with.
    expect((await sheet(session, token)).list.uses).toEqual({ way: 'membership', name: 'Unlimited' });
    expect(await desk(session)).toEqual([[s.keyOf(who), true, null, 'Unlimited']]);
    await s.cancel(session, holder, 'free');
    // Two days on: longer than a rehearsal's own mail is kept to whoever rehearsed.
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 2 * DAY });
    try {
      expect(await s.move(session)).toMatchObject({ booked: 1, passed: 0 });
    } finally {
      vi.useRealTimers();
    }
    const [booking] = await bookedOf(session, who);
    expect(booking).toMatchObject({ way: 'membership' });
    // A sample row, noted as the rehearsal's of whoever rehearsed.
    expect(await marked('bookings', booking!)).toEqual([1, ownerId]);
  }, 60_000);

  it.skipIf(!available)('says days later, to whoever rehearsed, that nothing they hold books the class', async () => {
    const [{ session, holder }, who] = [await full(), await s.person()];
    const token = await signIn(who);
    await setRehearsal(s.h.meta, ownerId, true);
    expect((await join(session, token, staff)).joined).toBe(true);
    await setRehearsal(s.h.meta, ownerId, false);
    await s.cancel(session, holder, 'free');
    const { table } = s.w.targetOf('waiting_list');
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 2 * DAY });
    try {
      const [row] = await s.line(session);
      const mailed = () => rehearsalRowOwner(s.h.meta, s.h.connectionId, table.id, { id: row!['id'] });
      expect(await mailed()).toBeNull();
      expect(await s.move(session)).toMatchObject({ booked: 0, passed: 1 });
      expect(await mailed()).toBe(ownerId);
    } finally {
      vi.useRealTimers();
    }
  }, 60_000);

  it.skipIf(!available)('promises nothing outside a rehearsal, and books nobody', async () => {
    const [{ session, holder }, who] = [await full(), await tester()];
    const token = await signIn(who);
    const seen = await sheet(session, token);
    expect([seen.state, paid(seen), seen.list.uses]).toEqual(['full', [], null]);
    expect((await join(session, token)).list.uses).toBeNull();
    // A rehearsal begun afterwards makes no rehearsal's turn of one already taken: the page goes by the turn.
    await setRehearsal(s.h.meta, ownerId, true);
    expect((await sheet(session, token, staff)).list.uses).toBeNull();
    expect((await join(session, token, staff)).joined).toBe(false);
    await setRehearsal(s.h.meta, ownerId, false);
    expect(await marked('waiting_list', (await s.line(session))[0]!)).toEqual([0, null]);
    expect(await desk(session)).toEqual([[s.keyOf(who), false, 'nothing', null]]);
    await s.cancel(session, holder, 'free');
    expect(await s.move(session, { paysOnline: false })).toMatchObject({ booked: 0 });
    expect(await bookedOf(session, who)).toEqual([]);
  }, 60_000);

  it.skipIf(!available)('goes by the last time they joined: for real, then in a rehearsal again', async () => {
    const [{ session, holder }, who] = [await full(), await tester()];
    const token = await signIn(who);
    await setRehearsal(s.h.meta, ownerId, true);
    await join(session, token, staff);
    await setRehearsal(s.h.meta, ownerId, false);
    await ask('DELETE', `${s.keyOf(session)}/wait`, token);
    expect((await join(session, token)).list.uses).toBeNull();
    // No sample row either: "Remove sample data" would take somebody's real place in line.
    expect(await marked('waiting_list', (await s.line(session))[0]!)).toEqual([0, null]);
    expect(await desk(session)).toEqual([[s.keyOf(who), false, 'nothing', null]]);
    await ask('DELETE', `${s.keyOf(session)}/wait`, token);
    await setRehearsal(s.h.meta, ownerId, true);
    expect((await join(session, token, staff)).list.uses).toEqual({ way: 'membership', name: 'Unlimited' });
    await setRehearsal(s.h.meta, ownerId, false);
    await s.cancel(session, holder, 'free');
    expect(await s.move(session)).toMatchObject({ booked: 1 });
  }, 60_000);
});

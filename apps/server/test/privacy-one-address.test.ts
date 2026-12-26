// SPDX-License-Identifier: MIT
/**
 * One address and everybody at it, and an erasure of one of them gone on with.
 *
 *  - an empty name, or the address written where a name goes, makes nobody of
 *    its own, and is shown as nobody's: a caller that sends the address alone is served while one person
 *    is there. Once several are, nothing is done, and the answer says where to
 *    choose;
 *  - customers, letters, passes, members and rows with no name are all on the
 *    list; an app's owner sees and ticks that app's people alone;
 *  - finished later, an erasure names as "came since" only who came since: not
 *    whoever was at the address all along. What was linked to them meanwhile
 *    goes with them, and a row known by a number alone goes only while it is
 *    still theirs.
 */
import { manifestsRepo, permissionsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { erasePeople, erasePerson, type EraseDeps } from '../src/privacy/erase.js';
import { peopleAt, peopleWith } from '../src/privacy/people-list.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { privacyWorld, type World } from './privacy-world.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

const ALL = { apps: null, by: '' };
const NO_SECRETS = { encrypt: (value: string) => value, decrypt: (value: string) => value };

interface Line {
  id: string;
  by: string;
  name: string | null;
  maybe: boolean;
  places: { app: string }[];
}

describe.each(LEGS)('everybody at one address — %s', (dialect, available) => {
  let w: World;
  const one = async (query: string) => (await w.h.rows(query))[0]!;
  const find = async (asked: Record<string, unknown>) => {
    const found = await w.post('find', asked);
    expect(found.status, found.raw).toBe(200);
    return found.data as unknown as { people: Line[]; unfinished: boolean };
  };
  const lost = async (): Promise<never> => {
    throw new Error('the connection was lost');
  };
  /** Fails after their rows are emptied. */
  const cutLate = (): EraseDeps => ({ ...w.deps, desk: { preview: async () => ({ desk: null, goes: [] }), erase: lost } as never });
  /** Fails before their rows are emptied. */
  const cutEarly = (): EraseDeps => ({ ...w.deps, statusLinks: { end: lost } as never });
  const reading = () => ({ meta: w.h.meta, manager: w.h.manager, consent: w.consent, secret: TEST_SECRET }) as never;
  const numberOf = (e164: string) => ({ e164, country: null, callingCode: '45', digits: e164.slice(3) });
  const finish = async (asked: Record<string, unknown>) => {
    const finished = await w.post('erase', { ...asked, finish: true });
    expect([finished.status, finished.data['done']], finished.raw).toEqual([200, true]);
    return finished.data as { since: { name: string | null; app: string | null; label: string | null }[]; kept: { kind: string }[] };
  };
  /** The owner of the shop: its people alone (`privacy.people` through the app's role). */
  const shopOwner = async (email: string) => {
    const app = (await manifestsRepo(w.h.meta, NO_SECRETS as never).list('app')).find((entry) => entry.row.manifestKey === 'shop')!;
    const role = await rolesRepo(w.h.meta).create({ slug: 'shop-owner', name: 'Shop owner', appKey: 'shop', manifestId: app.row.id } as never);
    await permissionsRepo(w.h.meta).grant(role.id, 'system', 'privacy.people', { allowed: true } as never);
    const user = await usersRepo(w.h.meta).create({ email, name: 'Kim', passwordHash: await adminPasswordHash() });
    await rolesRepo(w.h.meta).assignToUser(user.id, role.id);
    const login = await w.served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: '10.70.0.9', payload: { email, password: ADMIN_PASSWORD } });
    const cookie = sessionCookie(login.headers['set-cookie']);
    return async (url: string, payload: Record<string, unknown>) => {
      const res = await w.served.composed.app.inject({ method: 'POST', url: `/api/v1/privacy/${url}`, remoteAddress: '10.72.0.1', headers: { cookie }, payload });
      return { status: res.statusCode, raw: res.body, people: (res.json() as { data?: { people?: Line[] } }).data?.people ?? [] };
    };
  };

  beforeAll(async () => {
    if (available) w = await privacyWorld(dialect);
  }, 300_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  it.skipIf(!available)('is one person to a caller that sends the address alone, where a row beside theirs has no name, or the address for one', async () => {
    const at = 'anna@home.example';
    await w.h.rows(`insert into shop_customers (id, name, email) values (100, 'Anna Falk', '${at}'), (101, 'ANNA@home.example ', '${at}'), (102, null, '${at}'), (103, '  ', '${at}')`);
    const { people } = await find({ address: at });
    expect(people.map((line) => [line.by, line.name])).toEqual([['own', 'Anna Falk'], ['address', null]]);
    // Asked with the address alone, as an app from before the list does.
    const asked = [await w.post('erase/preview', { address: at }), await w.post('exports', { address: at }), await w.post('erase', { address: at, confirm: at })];
    expect(asked.map((reply) => [reply.status, reply.why])).toEqual([[200, null], [202, null], [200, null]]);
    expect(await one(`select count(email) as n from shop_customers where id between 100 and 103`)).toMatchObject({ n: expect.toSatisfy((n: unknown) => Number(n) === 0) as number });
    // Nobody but the address: no name is made of it.
    await w.h.rows(`insert into shop_customers (id, name, email) values (104, 'mail@home.example', 'mail@home.example')`);
    expect((await find({ address: 'mail@home.example' })).people.map((line) => [line.by, line.name])).toEqual([['address', null]]);
    expect((await w.post('erase', { address: 'mail@home.example', confirm: 'mail@home.example' })).status).toBe(200);
  });

  it.skipIf(!available)('takes nobody while several are there and none is ticked, and says where to choose', async () => {
    const at = 'falk@home.example';
    await w.h.rows(`insert into shop_customers (id, name, email) values (106, 'Anna Falk', '${at}')`);
    await w.h.rows(`insert into club_people (id, name, email, sign_in_email) values (106, 'Jens Falk', '${at}', '${at}')`);
    for (const [url, more] of [['erase/preview', {}], ['exports', {}], ['erase', { confirm: at }]] as const) {
      const reply = await w.post(url, { address: at, ...more });
      expect([reply.status, reply.why], url).toEqual([409, 'choose-people']);
      const { message, details } = (JSON.parse(reply.raw) as { error: { message: string; details: Record<string, unknown> } }).error;
      expect(message).toBe("Several people share this address, so nothing was done. Choose who is meant in Adminium: Studio, Privacy & public pages, A person's data (/studio/privacy?tab=person).");
      expect(details).toMatchObject({ people: 2, page: '/studio/privacy?tab=person' });
      expect(reply.raw).not.toMatch(/Falk|falk@/);
    }
    expect([await one('select name from shop_customers where id = 106'), await one('select name from club_people where id = 106')]).toMatchObject([{ name: 'Anna Falk' }, { name: 'Jens Falk' }]);
    // A number says "number".
    await w.h.rows(`insert into wallet_members (id, status, uses_left, name, mobile) values (107, 'used', 0, 'Ole Dahl', '+4531555107'), (108, 'used', 0, 'Pia Dahl', '+4531555107'), (109, 'used', 0, 'Ugo Dahl', '31555109')`);
    expect((await w.post('erase', { phone: '+4531555107', confirm: '+4531555107' })).raw).toContain('Several people share this number');
    expect((await w.post('erase', { phone: '+4531555109', confirm: '+4531555109' })).raw).toContain("This number may be somebody else's");
  });

  it.skipIf(!available)('is on the list whole: customer, letters, pass, member of a programme, and what has no name', async () => {
    const at = 'house@home.example';
    await w.h.rows(`insert into shop_customers (id, name, email, reach_at) values (140, 'Rita Berg', '${at}', '+4915550001400'), (141, null, '${at}', null)`);
    await w.h.rows(`insert into club_people (id, name, email, sign_in_email) values (140, 'Tom Berg', '${at}', 'tom@home.example'), (141, 'Ute Berg', '${at}', null)`);
    await w.h.rows(`insert into club_bills (id, payer_email, about) values (140, '${at}', 'A bill with nobody on it')`);
    await w.h.rows(`insert into wallet_passes (id, status, uses_left, holder_email, holder_name) values (140, 'used', 0, '${at}', 'Vera Berg')`);
    await w.h.rows(`insert into wallet_members (id, status, uses_left, email, name) values (140, 'used', 0, '${at}', 'Willi Berg')`);
    const all = [null, 'Rita Berg', 'Tom Berg', 'Ute Berg', 'Vera Berg', 'Willi Berg'];
    const namesNow = async () => (await find({ address: at })).people.map((line) => line.name).sort();
    expect(await namesNow()).toEqual([...all].sort());
    expect((await w.post('erase', { address: at, confirm: at, people: [] })).status).toBe(422);
    const vera = (await find({ address: at })).people.find((line) => line.name === 'Vera Berg')!;
    const file = await w.download('exports', { address: at, people: [vera.id] });
    expect(file).toContain('Vera Berg');
    expect(file).not.toMatch(/Rita|Tom|Ute|Willi/);
    const gone = await w.post('erase', { address: at, people: [vera.id], confirm: 'Vera Berg' });
    expect(gone.status, gone.raw).toBe(200);
    // What is kept is told without the others.
    expect(gone.raw).not.toMatch(/Rita|Tom|Ute|Willi/);
    expect(await namesNow()).toEqual(all.filter((name) => name !== 'Vera Berg').sort());
  });

  it.skipIf(!available)('is the shop’s people alone to the shop’s owner, and no staff account through a number', async () => {
    const at = 'both@home.example';
    await w.h.rows(`insert into shop_customers (id, name, email, reach_at) values (150, 'Olga Lind', '${at}', '+4915550001500')`);
    await w.h.rows(`insert into club_people (id, name, email, sign_in_email, phone) values (150, 'Paul Lind', '${at}', '${at}', '+4915550001500')`);
    const ask = await shopOwner('kim@club.dev');
    const all = (await find({ address: at })).people;
    expect(all.map((line) => line.name)).toEqual(['Olga Lind', 'Paul Lind']);
    for (const asked of [{ address: at }, { phone: '+4915550001500' }]) {
      const mine = await ask('find', asked);
      expect(mine.status, mine.raw).toBe(200);
      expect(mine.people.map((line) => line.name)).toEqual(['Olga Lind']);
      expect(mine.raw).not.toContain('Paul');
    }
    const paul = all.find((line) => line.name === 'Paul Lind')!;
    const tick = await ask('erase', { address: at, people: [paul.id], confirm: 'Paul Lind' });
    expect([tick.status, tick.raw.includes('people-changed')]).toEqual([409, true]);
    await w.h.rows(`insert into shop_customers (id, name, email, reach_at) values (151, 'Kim Staff', 'kim@club.dev', '+4915550001510')`);
    expect((await ask('find', { address: 'kim@club.dev' })).status).toBe(403);
    const kim = await ask('find', { phone: '+4915550001510' });
    expect(kim.raw).not.toContain('Kim Staff');
    if (kim.people[0] !== undefined) for (const [url, more] of [['erase', { confirm: '+4915550001510' }], ['exports', {}], ['erase/preview', {}]] as const) expect((await ask(url, { phone: '+4915550001510', people: [kim.people[0].id], ...more })).status, url).toBe(403);
    expect(await one('select name from shop_customers where id = 151')).toMatchObject({ name: 'Kim Staff' });
  });

  it.skipIf(!available)('names nobody as new who had the address all along', async () => {
    const at = 'holm@home.example';
    await w.h.rows(`insert into shop_customers (id, name, email) values (110, 'Berta Holm', '${at}'), (111, 'Bert Holm', '${at}')`);
    const berta = (await peopleAt(reading(), at, null)).people.find((line) => line.name === 'Berta Holm')!;
    await expect(erasePeople(cutLate(), [{ person: berta.person, name: berta.name, rows: berta.rows }], { ...ALL, asked: { address: at } })).rejects.toThrow('the connection was lost');
    expect((await finish({ address: at, confirm: at })).since).toEqual([]);
    expect(await one('select name from shop_customers where id = 111')).toMatchObject({ name: 'Bert Holm' });
  });

  it.skipIf(!available)('…nor a child whose letters go there, with a row in another app too', async () => {
    const at = 'dahl@home.example';
    await w.h.rows(`insert into shop_customers (id, name, email) values (115, 'Rita Dahl', '${at}'), (116, 'Ben Dahl', 'ben@home.example')`);
    await w.h.rows(`insert into club_people (id, name, email, sign_in_email) values (115, 'Ben Dahl', '${at}', 'ben@home.example')`);
    await expect(erasePerson(cutLate(), at, ALL)).rejects.toThrow('the connection was lost');
    expect((await finish({ address: at, confirm: at })).since).toEqual([]);
  });

  it.skipIf(!available)('takes what was linked to them while it was cut short, and says what came with nobody’s name', async () => {
    const at = 'samh@work.example';
    await w.h.rows(`insert into club_people (id, name, email, sign_in_email) values (120, 'Sam Holt', 'samh@home.example', '${at}')`);
    await expect(erasePerson(cutLate(), at, ALL)).rejects.toThrow('the connection was lost');
    // The monthly run writes a bill for the row, with the address it had read a moment before; and somebody a bill of nobody's.
    await w.h.rows(`insert into club_bills (id, payer_id, payer_email, about) values (120, 120, '${at}', 'Sam Holt, July'), (121, null, '${at}', 'Bill at the door')`);
    const { since } = await finish({ address: at, confirm: at });
    expect(await one('select payer_email, about from club_bills where id = 120')).toMatchObject({ payer_email: null, about: null });
    expect(await one('select payer_email from club_bills where id = 121')).toMatchObject({ payer_email: at });
    expect(since).toEqual([{ name: null, app: 'club', label: expect.any(String) as string }]);
  });

  it.skipIf(!available)('keeps from an erasure a row that a number no longer leads to them', async () => {
    const phone = '+4531555130';
    await w.h.rows(`insert into wallet_members (id, status, uses_left, name, mobile) values (130, 'used', 0, 'Ole Vang', '${phone}')`);
    await w.h.rows(`insert into shop_customers (id, name, email, reach_at) values (130, 'Ole Vang', null, '${phone}'), (131, 'Ole Vang', null, '${phone}')`);
    const { people } = await peopleWith(reading(), numberOf(phone) as never, null);
    expect(people.map((line) => line.name)).toEqual(['Ole Vang', 'Ole Vang', 'Ole Vang']);
    await expect(erasePeople(cutEarly(), people.map((line) => ({ person: line.person, name: line.name, rows: line.rows })), { ...ALL, asked: { address: `tel:${phone}` } })).rejects.toThrow('the connection was lost');
    // Given to somebody else, with a number of their own; 131 is Ole's still, his number written another way.
    await w.h.rows(`update wallet_members set name = 'Pia Vang', mobile = '+4531555131' where id = 130`);
    await w.h.rows(`update shop_customers set name = 'Pia Vang', reach_at = '+4531555131' where id = 130`);
    await w.h.rows(`update shop_customers set reach_at = '+45 31 55 51 30' where id = 131`);
    for (let i = 0; i < 4 && (await find({ phone })).unfinished; i += 1) await finish({ phone, confirm: phone });
    expect(await one('select name, mobile from wallet_members where id = 130')).toMatchObject({ name: 'Pia Vang', mobile: '+4531555131' });
    expect(await one('select name, reach_at from shop_customers where id = 130')).toMatchObject({ name: 'Pia Vang', reach_at: '+4531555131' });
  });
});

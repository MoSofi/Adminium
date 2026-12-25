// SPDX-License-Identifier: MIT
/**
 * Rows with nobody's name beside the only named person at an address.
 *
 *  - the list shows them as a line of their own, not as hers: also beside a
 *    named child, where a name is out of the asker's sight, and by a number
 *    that stands on them alone. It says how their phone numbers end;
 *  - her file and her erasure, ticked by name, leave them;
 *  - a caller that sends the address alone still gets everything under it, as
 *    the only named person's, and is told how many rows had no name.
 */
import { auditRepo, manifestsRepo, permissionsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { privacyWorld, type World } from './privacy-world.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

type Line = { id: string; by: string; name: string | null; maybe: boolean; phoneEnds: string[]; places: { app: string; label: string }[]; holds: { kind: string; app: string | null; label: string | null; count: number }[] | null };

describe.each(LEGS)('rows with nobody’s name — %s', (dialect, available) => {
  let w: World;
  const one = async (query: string) => (await w.h.rows(query))[0]!;
  const find = async (asked: Record<string, unknown>) => {
    const found = await w.post('find', asked);
    expect(found.status, found.raw).toBe(200);
    return found.data as unknown as { people: Line[]; person: { name: string | null } | null; sources: { app: string | null; count: number }[] };
  };
  const shown = (people: Line[]) => people.map((line) => [line.by, line.name]);
  const line = (people: Line[], name: string) => people.find((entry) => entry.name === name)!;
  beforeAll(async () => {
    if (available) w = await privacyWorld(dialect);
  }, 300_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  /** Anna is a customer of the shop. Jens, at the same family address, joined the club with the address alone; his bills say what he does. */
  const family = async (id: number, at: string) => {
    await w.h.rows(`insert into shop_customers (id, name, email) values (${id}, 'Anna Falk', '${at}')`);
    await w.h.rows(`insert into club_people (id, name, email, sign_in_email, phone) values (${id}, null, '${at}', '${at}', '+4915550${id}99')`);
    await w.h.rows(`insert into club_bills (id, payer_id, payer_email, about) values (${id}, ${id}, '${at}', 'Physiotherapy for Jens')`);
    await w.h.rows(`insert into wallet_passes (id, status, uses_left, holder_email, holder_name, note) values (${id}, 'used', 0, '${at}', null, 'Jens comes on Mondays')`);
  };

  it.skipIf(!available)('the list shows them as open beside the named one', async () => {
    await family(300, 'falk0@home.example');
    const { people, person, sources } = await find({ address: 'falk0@home.example' });
    expect(shown(people)).toEqual([['own', 'Anna Falk'], ['address', null]]);
    expect(people.map((line) => [line.places.map((place) => place.app).sort(), line.phoneEnds])).toEqual([[['shop'], []], [['club', 'wallet'], ['099']]]);
    expect(people[1]!.holds!.map((one) => [one.app, one.count]).sort()).toEqual([['club', 1], ['club', 1], ['wallet', 1]]);
    // Whoever asks as before the list gets the only named person, with all of it.
    expect(person?.name).toBe('Anna Falk');
    expect([...new Set(sources.map((one) => one.app))].sort()).toEqual(['club', 'shop', 'wallet']);
  });

  it.skipIf(!available)('a file for Anna, ticked by name, has nothing of nobody’s in it', async () => {
    await family(301, 'falk1@home.example');
    const { people } = await find({ address: 'falk1@home.example' });
    const file = await w.download('exports', { address: 'falk1@home.example', people: [line(people, 'Anna Falk').id] });
    expect(file).toContain('Anna Falk');
    expect(file).not.toMatch(/Physiotherapy|Mondays|\+4915550/);
  });

  it.skipIf(!available)('an erasure of Anna, ticked by name, leaves them', async () => {
    await family(302, 'falk2@home.example');
    const { people } = await find({ address: 'falk2@home.example' });
    const asked = { address: 'falk2@home.example', people: [line(people, 'Anna Falk').id] };
    const preview = await w.post('erase/preview', asked);
    expect(preview.data).toMatchObject({ confirm: 'name', names: ['Anna Falk'], namelessRows: 0 });
    const erased = await w.post('erase', { ...asked, confirm: 'Anna Falk' });
    expect(erased.status, erased.raw).toBe(200);
    expect(erased.data['namelessRows']).toBe(0);
    expect(await one('select name, email from shop_customers where id = 302')).toMatchObject({ name: null, email: null });
    expect(await one('select email from club_people where id = 302')).toMatchObject({ email: 'falk2@home.example' });
    expect(await one('select about from club_bills where id = 302')).toMatchObject({ about: 'Physiotherapy for Jens' });
  });

  it.skipIf(!available)('rows open while two were named stay open when one of the two is erased', async () => {
    const at = 'falk3@home.example';
    await family(303, at);
    await w.h.rows(`insert into shop_customers (id, name, email) values (403, 'Ute Falk', '${at}')`);
    const before = (await find({ address: at })).people;
    expect(shown(before)).toEqual(expect.arrayContaining([['address', null]]));
    const gone = await w.post('erase', { address: at, people: [line(before, 'Ute Falk').id], confirm: 'Ute Falk' });
    expect(gone.status, gone.raw).toBe(200);
    const after = (await find({ address: at })).people;
    expect(shown(after)).toEqual(expect.arrayContaining([['own', 'Anna Falk'], ['address', null]]));
  });

  it.skipIf(!available)('a parent who gave no name is not the child whose name stands on the form', async () => {
    const at = 'gus@home.example';
    await w.h.rows(`insert into shop_customers (id, name, email) values (304, 'Lea Berg', '${at}')`);
    await w.h.rows(`insert into club_people (id, name, email, sign_in_email, phone) values (304, null, '${at}', '${at}', '+491555030499')`);
    await w.h.rows(`insert into club_bills (id, payer_id, payer_email, about) values (304, 304, '${at}', 'Reminder: Gus owes 80')`);
    const { people } = await find({ address: at });
    const file = await w.download('exports', { address: at, people: [line(people, 'Lea Berg').id] });
    expect(file).toContain('Lea Berg');
    expect(file).not.toMatch(/Gus owes|\+491555030499/);
    // The parent alone, with a child who has no address: two lines all the same.
    await w.h.rows(`delete from shop_customers where id = 304`);
    expect(shown((await find({ address: at })).people)).toEqual([['address', null]]);
  });

  it.skipIf(!available)('a shop’s owner, who cannot see the other name, is not told that nobody’s rows are the one they see', async () => {
    const at = 'office@home.example';
    await w.h.rows(`insert into shop_customers (id, name, email, reach_at) values (305, 'Olga Lind', '${at}', null), (306, null, '${at}', '+4915550305000')`);
    await w.h.rows(`insert into club_people (id, name, email, sign_in_email) values (305, 'Paul Lind', '${at}', '${at}')`);
    const all = (await find({ address: at })).people;
    expect(shown(all)).toEqual(expect.arrayContaining([['own', 'Olga Lind'], ['own', 'Paul Lind'], ['address', null]]));
    const app = (await manifestsRepo(w.h.meta, { encrypt: (x: string) => x, decrypt: (x: string) => x } as never).list('app')).find((entry) => entry.row.manifestKey === 'shop')!;
    const role = await rolesRepo(w.h.meta).create({ slug: 'shop-owner', name: 'Shop owner', appKey: 'shop', manifestId: app.row.id } as never);
    await permissionsRepo(w.h.meta).grant(role.id, 'system', 'privacy.people', { allowed: true } as never);
    const user = await usersRepo(w.h.meta).create({ email: 'kim@club.dev', name: 'Kim', passwordHash: await adminPasswordHash() });
    await rolesRepo(w.h.meta).assignToUser(user.id, role.id);
    const login = await w.served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: '10.70.0.9', payload: { email: 'kim@club.dev', password: ADMIN_PASSWORD } });
    const res = await w.served.composed.app.inject({ method: 'POST', url: '/api/v1/privacy/find', remoteAddress: '10.72.0.1', headers: { cookie: sessionCookie(login.headers['set-cookie']) }, payload: { address: at } });
    const mine = (res.json() as { data: { people: Line[] } }).data.people;
    expect(shown(mine)).toEqual(expect.arrayContaining([['own', 'Olga Lind'], ['address', null]]));
  });

  it.skipIf(!available)('the number on nobody’s row does not lead to the named one, whose number it is not', async () => {
    const at = 'falk8@home.example';
    await w.h.rows(`insert into shop_customers (id, name, email) values (318, 'Anna Falk', '${at}')`);
    await w.h.rows(`insert into club_people (id, name, email, sign_in_email, phone) values (318, null, '${at}', '${at}', '+4915550003180')`);
    const { people } = await find({ phone: '+4915550003180' });
    expect(shown(people)).toEqual([['address', null]]);
    // Hers by her own number: her rows alone.
    await w.h.rows(`update shop_customers set reach_at = '+4915550003181' where id = 318`);
    expect(shown((await find({ phone: '+4915550003181' })).people)).toEqual([['own', 'Anna Falk']]);
    expect((await w.post('erase', { phone: '+4915550003181', confirm: '+4915550003181' })).status).toBe(200);
    expect(await one('select email from club_people where id = 318')).toMatchObject({ email: at });
  });

  it.skipIf(!available)('the address alone, with one name there, takes everything under it and says how many rows had no name', async () => {
    await family(307, 'falk7@home.example');
    const asked = [await w.post('erase/preview', { address: 'falk7@home.example' }), await w.post('exports', { address: 'falk7@home.example' }), await w.post('erase', { address: 'falk7@home.example', confirm: 'falk7@home.example' })];
    expect(asked.map((reply) => [reply.status, reply.why, reply.data['namelessRows']])).toEqual([[200, null, 2], [202, null, 2], [200, null, 2]]);
    expect(asked[0]!.data).toMatchObject({ names: ['Anna Falk'], confirm: 'address' });
    expect((await auditRepo(w.h.meta).list({ action: 'privacy.erase' })).filter((entry) => (entry.changes as { after?: { namelessRows?: number } } | null)?.after?.namelessRows === 2)).toHaveLength(1);
    expect(await one('select email, about from (select payer_email as email, about from club_bills where id = 307) t')).toMatchObject({ email: null, about: null });
  });

  it.skipIf(!available)('a name that is the address in other letters is no name; one that is another address, or a part of it, is somebody', async () => {
    const at = 'anna@holm.example';
    await w.h.rows(`insert into shop_customers (id, name, email) values (310, 'Anna Holm', '${at}'), (311, ' ANNA@Holm.Example', '${at}')`);
    expect((await find({ address: 'Anna@HOLM.example' })).people.filter((entry) => entry.by === 'own')).toHaveLength(1);
    // Composed and decomposed letters are not compared as one: somebody more on the list, and nothing taken without a tick.
    const ae = '\u00e4nna@holm.example';
    await w.h.rows(`insert into shop_customers (id, name, email) values (316, '\u00c4nna Holm', '${ae}'), (317, 'a\u0308nna@holm.example', '${ae}')`);
    expect((await w.post('erase/preview', { address: ae })).why).toBe('choose-people');
    const to = 'ole@home.example';
    await w.h.rows(`insert into shop_customers (id, name, email) values (312, 'Ole Dahl', '${to}'), (313, 'ole@work.example', '${to}'), (314, 'ole', '${to}')`);
    expect((await find({ address: to })).people.map((entry) => entry.name).sort()).toEqual(['Ole Dahl', 'ole', 'ole@work.example'].sort());
    expect((await w.post('erase', { address: to, confirm: to })).why).toBe('choose-people');
  });

  it.skipIf(!available)('somebody named since the list was shown is not taken by an old tick', async () => {
    const at = 'late@home.example';
    await family(315, at);
    const { people } = await find({ address: at });
    const [anna, open] = people;
    await w.h.rows(`update club_people set name = 'Jens Falk' where id = 315`);
    const reply = await w.post('erase', { address: at, people: [open!.id], confirm: at });
    expect([reply.status, reply.why], reply.raw).toEqual([409, 'people-changed']);
    expect((await w.post('erase', { address: at, confirm: at })).why).toBe('choose-people');
    // Anna's own tick is hers alone, whoever is named since.
    expect((await w.post('erase', { address: at, people: [anna!.id], confirm: 'Anna Falk' })).status).toBe(200);
    expect(await one('select name from club_people where id = 315')).toMatchObject({ name: 'Jens Falk' });
  });
});

// SPDX-License-Identifier: MIT
/**
 * SAMPLE DATA ADDED AGAIN after a removal that kept what the owner changed,
 * on the whole server and each engine. Their row holds a value only one row
 * may hold (a coach's pay code; a floor and a door together): the sample's
 * own row is left out and theirs stands for it, every time, and it is never
 * the sample's to take. A record they made themselves is named, and stops it.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const fk = (ref: string, references: string) => ({ ref, type: 'fk', references });
const text = (ref: string, more: Record<string, unknown> = {}) => ({ ref, type: 'text', maxLength: 60, nullable: true, ...more });

const MANIFEST = {
  kind: 'app',
  manifestVersion: 1,
  key: 'gym',
  name: 'Gym',
  version: '1.0.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'd', fallback: 'Coaches.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.4.6' },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'coaches', keyField: 'name', columns: [id, text('name'), text('pay_code', { unique: true }), text('note'), { ref: 'places', type: 'int', default: 0, rules: { rollup: { from: 'coach_rooms', via: 'coach_id', count: true } } }] },
      { ref: 'rooms', keyField: 'name', columns: [id, text('name'), { ref: 'floor', type: 'int' }, { ref: 'door', type: 'int' }, { ref: 'open', type: 'bool', default: true }], unique: [['floor', 'door', 'open']] },
      { ref: 'coach_rooms', columns: [id, fk('coach_id', 'coaches'), fk('room_id', 'rooms')], unique: [['coach_id', 'room_id']] },
    ],
  },
  sampleData: { file: 'seeds/gym.sample.json' },
  pages: [{ ref: 'gym-coaches', template: 'page-crud', title: { key: 'p', fallback: 'Coaches' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'coaches' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
};

const BUNDLE = {
  format: 'adminium.sample/1',
  app: 'gym',
  tables: [
    { ref: 'coaches', rows: [{ '@label': 'anna', name: 'Anna', pay_code: 'PAY-01' }, { '@label': 'ole', name: 'Ole', pay_code: 'PAY-02' }] },
    // The second has no name of its own in the file.
    { ref: 'rooms', rows: [{ '@label': 'hall', name: 'Hall', floor: 1, door: 1, open: true }, { name: 'Loft', floor: 2, door: 1, open: true }] },
    { ref: 'coach_rooms', rows: [{ coach_id: { '@ref': 'anna' }, room_id: { '@ref': 'hall' } }, { coach_id: { '@ref': 'ole' }, room_id: { '@ref': 'hall' } }] },
  ],
};

describe.each(LEGS)('sample data added again — %s', (dialect, available) => {
  let s: WholeServer | undefined;
  afterEach(async () => {
    await s?.close();
    s = undefined;
  });
  const all = (ref: string) => s!.rows(`SELECT * FROM ${s!.t(ref).slice(s!.t(ref).lastIndexOf('.') + 1)} ORDER BY id`);
  const names = async (ref: string) => (await all(ref)).map((row) => row['name']);
  const idOf = async (ref: string, name: string) => (await all(ref)).find((row) => row['name'] === name)!['id'];
  const loaded = async () => ((await s!.send('owner', 'GET', '/api/v1/apps/gym/sample-data')).json() as { loaded: boolean }).loaded;
  const add = async () => {
    const reply = await s!.send('owner', 'POST', '/api/v1/apps/gym/sample-data');
    expect(reply.statusCode, reply.body).toBeLessThan(300);
    await s!.jobs();
    const job = await s!.meta.db.selectFrom('adminium_jobs').select(['status', 'lastError']).where('id', '=', (reply.json() as { jobId: string }).jobId).executeTakeFirstOrThrow();
    return String(job.lastError ?? '');
  };
  const remove = async (keepChanged = true) => {
    const reply = await s!.send('owner', 'POST', '/api/v1/apps/gym/sample-data/remove', { keepChanged });
    expect(reply.statusCode, reply.body).toBe(200);
    return reply.json() as { removed: number; kept: number };
  };
  const open = async () => {
    s = await wholeServer(dialect, MANIFEST, { files: { 'seeds/gym.sample.json': JSON.stringify(BUNDLE) } });
  };

  it.runIf(available)('lets the rows its owner changed stand for the sample\'s, as often as it is added', async () => {
    await open();
    expect(await add()).toBe('');
    const [anna, loft] = [await idOf('coaches', 'Anna'), await idOf('rooms', 'Loft')];
    expect(said(await s!.change('owner', 'coaches', anna, { note: 'On Mondays' }))).toBe('ok');
    expect(said(await s!.change('owner', 'rooms', loft, { name: 'Our loft' }))).toBe('ok');
    expect(await remove()).toMatchObject({ removed: 4, kept: 2 });
    expect([await names('coaches'), await names('rooms')]).toEqual([['Anna'], ['Our loft']]);

    for (let round = 0; round < 2; round += 1) {
      expect(await add()).toBe('');
      expect(await loaded()).toBe(true);
      // Theirs once, as they left it, and the sample's rows beside it name theirs.
      expect((await names('coaches')).sort()).toEqual(['Anna', 'Ole']);
      expect((await names('rooms')).sort()).toEqual(['Hall', 'Our loft']);
      const mine = (await all('coaches')).find((row) => row['name'] === 'Anna')!;
      expect(mine).toMatchObject({ id: anna, note: 'On Mondays', pay_code: 'PAY-01' });
      expect(Number(mine['places'])).toBe(1);
      expect((await all('coach_rooms')).map((row) => row['coach_id'])).toContainEqual(anna);
      // Never the sample's to take, whether changes are kept or not.
      expect(await remove(round === 0)).toMatchObject({ removed: 4, kept: 0 });
      expect([await names('coaches'), await names('rooms'), await all('coach_rooms')]).toEqual([['Anna'], ['Our loft'], []]);
      expect(Number((await all('coaches'))[0]!['places'])).toBe(0);
      expect(await loaded()).toBe(false);
    }
  }, 180_000);

  it.runIf(available)('says which record of theirs is in the way, and adds nothing', async () => {
    await open();
    expect(said(await s!.make('owner', 'rooms', { name: 'Own room', floor: 2, door: 1, open: true }))).toBe('ok');
    const refused = await add();
    expect(refused).toContain('a sample row for "rooms" clashes with a record already there with floor "2" and door "1"');
    expect([await names('coaches'), await names('rooms')]).toEqual([[], ['Own room']]);
    expect(await loaded()).toBe(false);
  }, 120_000);
});

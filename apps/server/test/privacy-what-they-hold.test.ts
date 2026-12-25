// SPDX-License-Identifier: MIT
/**
 * What a person holds on an add-on's tables, looked up, handed out and erased:
 *
 *  - every row is counted, and a download that is too long for one file says
 *    how many are left out;
 *  - what happened to it is in the download, and says nothing of anybody else;
 *  - somebody known by a number alone is found, handed out and erased by it, read
 *    exactly; on a row with an address, only the number is theirs;
 *  - an address in another spelling is another person, whatever the database
 *    reads as equal.
 */
import { auditEntityKeyPart, auditRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { sweepKeptHolders } from '../src/privacy/held-values.js';
import { LEGS } from './invoicing-install.helpers.js';
import { privacyWorld, type World } from './privacy-world.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

interface Source {
  id: string;
  count: number;
  held?: string;
  keys: string[];
}

describe.each(LEGS)('what a person holds — %s', (dialect, available) => {
  let w: World;
  const sources = async (address: string) => {
    const found = await w.post('find', { address });
    expect(found.status, found.raw).toBe(200);
    return found.data['sources'] as Source[];
  };

  beforeAll(async () => {
    if (available) w = await privacyWorld(dialect);
  }, 300_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  it.skipIf(!available)('is counted whole, and the file says what it leaves out', async () => {
    const values = Array.from({ length: 2_005 }, (_none, i) => `(${String(1_000 + i)}, 'issued', 1, 'big@home.example', 'Big')`);
    for (let at = 0; at < values.length; at += 401) await w.h.rows(`insert into wallet_passes (id, status, uses_left, holder_email, holder_name) values ${values.slice(at, at + 401).join(', ')}`);
    expect((await sources('big@home.example')).find((one) => one.id === 'held-wallet-passes')).toMatchObject({ count: 2_005 });
    const file = JSON.parse((await w.files('exports', { address: 'big@home.example' }))['not-in-this-file.json']!) as unknown;
    expect(file).toEqual([{ file: 'held-wallet-passes', found: 2_005, inThisFile: 2_000, leftOut: 5, why: 'more than one file holds' }]);
    // A file that holds everything says nothing.
    await w.h.rows(`insert into wallet_passes (id, status, uses_left, holder_email, holder_name) values (60, 'issued', 1, 'small@home.example', 'Small')`);
    expect(Object.keys(await w.files('exports', { address: 'small@home.example' }))).not.toContain('not-in-this-file.json');
  });

  it.skipIf(!available)('comes with what happened to it, without what it says of anybody else', async () => {
    await w.h.rows(`insert into wallet_passes (id, status, uses_left, holder_email, holder_name) values (40, 'issued', 3, 'kim@home.example', 'Kim Dahl'), (41, 'issued', 3, 'lou@home.example', 'Lou')`);
    await w.h.rows(`insert into wallet_moves (id, pass_id, to_pass_id, what_for, typed_code, served_by, raw) values
      (40, 40, null, 'Back massage', 'CODE-40', 'Staff Berta', '{"till":"front"}'),
      (41, 40, null, 'asked by lou@home.example', null, null, null),
      (42, 40, 41, 'A present for Lou', null, null, null),
      (43, 41, null, 'Foot massage', null, null, null)`);
    await w.h.rows(`insert into wallet_move_notes (id, move_id, words) values (40, 40, 'Warm towels'), (42, 42, 'Lou is shy'), (43, 43, 'Lou slept')`);
    const found = await sources('kim@home.example');
    expect(found.filter((one) => one.id.startsWith('held-')).map((one) => [one.id, one.held, one.count])).toEqual([
      ['held-wallet-passes', 'row', 1],
      ['held-wallet-moves', 'trail', 3],
      ['held-wallet-move_notes', 'trail', 2],
    ]);
    const files = await w.files('exports', { address: 'kim@home.example' });
    const rows = (name: string) => (JSON.parse(files[`held-wallet-${name}.json`]!) as Record<string, unknown>[]).map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value])));
    expect(rows('moves')).toEqual([
      { id: 40, pass_id: 40, to_pass_id: null, found_id: null, what_for: 'Back massage' },
      { id: 41, pass_id: 40, to_pass_id: null, found_id: null },
      { id: 42, pass_id: 40, found_id: null },
    ]);
    expect(rows('move_notes')).toEqual([{ id: 40, move_id: 40, words: 'Warm towels' }, { id: 42, move_id: 42 }]);
    expect(Object.values(files).join('\n')).not.toMatch(/CODE-40|Berta|shy|slept|lou@/);
  });

  it.skipIf(!available)('is found, handed out and erased by the number of somebody who gave no address', async () => {
    await w.h.rows(`insert into wallet_members (id, status, uses_left, email, name, mobile) values
      (50, 'issued', 60, null, 'Ole Berg', '+45 31 55 50 50'),
      (51, 'used', 0, null, 'Ole Berg', '+4531555050'),
      (52, 'issued', 9, 'ida@home.example', 'Ida Berg', '+4531555050'),
      (53, 'issued', 9, null, 'Somebody', '+4531555051')`);
    await w.h.rows(`insert into wallet_points (id, member_id, points, earned_on) values (50, 50, 60, 'Two coffees'), (52, 52, 9, 'A cake'), (53, 53, 9, 'Tea')`);
    const audit = auditRepo(w.h.meta);
    const id = ((await sources('ida@home.example')).find((one) => one.id === 'held-wallet-members') as unknown as { table: string }).table;
    for (const [key, name] of [['50', 'Ole Berg'], ['51', 'Ole Berg'], ['52', 'Ida Berg']]) {
      await audit.append({ actorKind: 'system', actorLabel: 'x', category: 'data', action: 'record.create', connectionId: w.h.connectionId, entity: { connectionId: w.h.connectionId, table: id, pk: { id: Number(key) }, label: key! }, changes: { after: { name, mobile: '+4531555050' } } });
    }
    // Two cards of one name and no address are not known to be one person's: both are named, and ticked.
    const people = (await w.post('find', { phone: '+4531555050' })).data['people'] as { id: string; name: string }[];
    expect(people.map((one) => one.name)).toEqual(['Ida Berg', 'Ole Berg', 'Ole Berg']);
    const ole = people.filter((one) => one.name === 'Ole Berg').map((one) => one.id);
    const preview = await w.post('erase/preview', { phone: '+4531555050', people: ole });
    expect(preview.status, preview.raw).toBe(200);
    const of = (items: unknown) => (items as { table?: string; kind: string; count: number; held?: true }[]).filter((one) => one.table === id).map((one) => [one.kind, one.count, one.held ?? false]);
    expect([of(preview.data['goes']), of(preview.data['stays'])]).toEqual([[['copy', 1, true]], [['held-values', 1, false]]]);

    const both = [await w.files('exports', { phone: '+4531555050', people: [ole[0]] }), await w.files('exports', { phone: '+4531555050', people: [ole[1]] })];
    const members = both.flatMap((files) => JSON.parse(files['held-wallet-members.json']!) as Record<string, unknown>[]);
    expect(members.map((row) => [Number(row['id']), row['name'] ?? null, row['mobile'] ?? null]).sort((a, b) => Number(a[0]) - Number(b[0]))).toEqual([[50, 'Ole Berg', '+45 31 55 50 50'], [51, 'Ole Berg', '+4531555050']]);
    const files = both.map((one) => Object.values(one).join('\n')).join('\n');
    expect(files).toContain('Two coffees');
    expect(files).not.toMatch(/Ida|ida@|cake|Somebody|Tea/);

    const erased = await w.post('erase', { phone: '+4531555050', people: ole, confirm: '+45 31555050' });
    expect([erased.status, erased.data['done']], erased.raw).toEqual([200, true]);
    expect(erased.data['counts']).toMatchObject({ 'held-emptied': 1, 'held-kept': 1 });
    // Why the card is still there, by kind and number.
    expect(erased.data['kept']).toContainEqual(expect.objectContaining({ kind: 'held-values', reason: 'live-balance', count: 1 }));
    const now = async () => (await w.h.rows('select id, email, name, mobile, forgotten from wallet_members order by id')).map((row) => [Number(row['id']), row['email'], row['name'], row['mobile'], [true, 1].includes(row['forgotten'] as never)]);
    expect(await now()).toEqual([
      // Sixty points still to spend: kept until they are, and marked.
      [50, null, 'Ole Berg', '+45 31 55 50 50', true],
      [51, null, null, null, true],
      // Not ticked: every word of hers stays.
      [52, 'ida@home.example', 'Ida Berg', '+4531555050', false],
      [53, null, 'Somebody', '+4531555051', false],
    ]);
    const said = async (key: string) => JSON.stringify(await w.h.meta.db.selectFrom('adminium_audit_log').select('changes').where('entityTable', '=', auditEntityKeyPart(id)).where('entityId', '=', key).execute());
    expect([await said('51'), await said('52')]).toEqual([expect.not.stringMatching(/Ole|4531/), expect.stringMatching(/Ida Berg/)]);
    expect(await said('52')).toContain('4531');

    // Spent since: the daily sweep keeps the promise, though the row never had an address.
    await w.h.rows('update wallet_members set uses_left = 0 where id = 50');
    await sweepKeptHolders({ meta: w.h.meta, manager: w.h.manager });
    expect((await now())[0]).toEqual([50, null, null, null, true]);
    expect(await said('50')).not.toMatch(/Ole|4531/);
  });

  it.skipIf(!available)('is found by a mobile alone, and what of it stays is said', async () => {
    await w.h.rows(`insert into wallet_members (id, status, uses_left, name, mobile) values (70, 'issued', 60, 'Kai Berg', '+4531555070')`);
    const found = await w.post('find', { phone: '+4531555070' });
    expect((found.data['people'] as { name: string }[]).map((one) => one.name), found.raw).toEqual(['Kai Berg']);
    expect(found.raw).toContain('wallet_members');
    // Sixty points still to spend.
    expect((await w.post('erase/preview', { phone: '+4531555070' })).data['stays']).toContainEqual(expect.objectContaining({ kind: 'held-values', reason: 'live-balance', count: 1 }));
  });

  it.skipIf(!available)('is found by a number an app keeps under a name of its own', async () => {
    await w.h.rows(`insert into shop_customers (id, name, reach_at) values (80, 'Una', '+4531555080')`);
    expect((await w.files('exports', { phone: '+4531555080' }))['people-shop-customers.json']).toContain('Una');
    const erased = await w.post('erase', { phone: '+4531555080', confirm: '+4531555080' });
    expect(erased.status, erased.raw).toBe(200);
    expect((await w.h.rows('select name, reach_at from shop_customers where id = 80'))[0]).toMatchObject({ name: null, reach_at: null });
  });

  it.skipIf(!available)('is another person\u2019s under an address with an accent', async () => {
    await w.h.rows(`insert into wallet_passes (id, status, uses_left, holder_email, holder_name) values (70, 'issued', 5, 'jos\u00e9@home.example', 'Jos\u00e9 Ruiz'), (71, 'used', 0, 'jos\u00e9@home.example', 'Jos\u00e9 Ruiz')`);
    expect((await sources('jose@home.example')).filter((one) => one.id.startsWith('held-'))).toEqual([]);
    const preview = await w.post('erase/preview', { address: 'jose@home.example' });
    expect(preview.raw).not.toContain('wallet_passes');
    await w.post('erase', { address: 'jose@home.example', confirm: 'jose@home.example' });
    expect((await w.h.rows('select holder_name from wallet_passes where id = 71'))[0]).toMatchObject({ holder_name: 'Jos\u00e9 Ruiz' });
  });
});

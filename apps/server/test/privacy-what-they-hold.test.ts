/**
 * What a person holds on an add-on's tables, looked up, handed out and erased:
 *
 *  - every row is counted, and a download that is too long for one file says
 *    how many are left out;
 *  - what happened to it is in the download, and says nothing of anybody else;
 *  - an address in another spelling is another person, whatever the database
 *    reads as equal.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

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
    expect(file).toEqual([{ file: 'held-wallet-passes', found: 2_005, inThisFile: 2_000, leftOut: 5 }]);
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

  it.skipIf(!available)('is another person\u2019s under an address with an accent', async () => {
    await w.h.rows(`insert into wallet_passes (id, status, uses_left, holder_email, holder_name) values (70, 'issued', 5, 'jos\u00e9@home.example', 'Jos\u00e9 Ruiz'), (71, 'used', 0, 'jos\u00e9@home.example', 'Jos\u00e9 Ruiz')`);
    expect((await sources('jose@home.example')).filter((one) => one.id.startsWith('held-'))).toEqual([]);
    const preview = await w.post('erase/preview', { address: 'jose@home.example' });
    expect(preview.raw).not.toContain('wallet_passes');
    await w.post('erase', { address: 'jose@home.example', confirm: 'jose@home.example' });
    expect((await w.h.rows('select holder_name from wallet_passes where id = 71'))[0]).toMatchObject({ holder_name: 'Jos\u00e9 Ruiz' });
  });
});

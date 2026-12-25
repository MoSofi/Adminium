// SPDX-License-Identifier: MIT
/**
 * The database refuses one of the rows an erasure empties: no row of that
 * database is changed, the search says the erasure was cut short, and once
 * the row may be written it is finished, whole.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { LEGS } from './invoicing-install.helpers.js';
import { privacyWorld, type World } from './privacy-world.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

describe.each(LEGS)('a refused write — %s', (dialect, available) => {
  let w: World;
  const one = async (query: string) => (await w.h.rows(query))[0]!;
  beforeAll(async () => {
    if (available) w = await privacyWorld(dialect);
  }, 300_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  it.skipIf(!available)('no row of theirs goes while one is refused, it is said to be unfinished, and finished it is whole', async () => {
    const at = 'refused@home.example';
    await w.h.rows(`insert into shop_customers (id, name, email) values (500, 'Anna Falk', '${at}')`);
    await w.h.rows(`insert into club_people (id, name, email, sign_in_email) values (500, 'Anna Falk', '${at}', '${at}')`);
    await w.h.rows(`insert into club_bills (id, payer_id, payer_email, about) values (500, 500, '${at}', 'Anna, July')`);
    await w.h.rows(`insert into wallet_passes (id, status, uses_left, holder_email, holder_name) values (500, 'used', 0, '${at}', 'Anna Falk')`);
    if (dialect === 'sqlite') await w.h.rows(`create trigger zz_no before update on club_bills begin select raise(abort, 'refused'); end`);
    else if (dialect === 'mysql') await w.h.rows(`create trigger zz_no before update on club_bills for each row signal sqlstate '45000' set message_text = 'refused'`);
    else {
      await w.h.rows(`create function zz_no() returns trigger language plpgsql as $$ begin raise exception 'refused'; end $$`);
      await w.h.rows(`create trigger zz_no before update on club_bills for each row execute function zz_no()`);
    }
    const state = async () => [await one('select name, email from shop_customers where id = 500'), await one('select name, email from club_people where id = 500'), await one('select payer_email, about from club_bills where id = 500'), await one('select holder_email, holder_name from wallet_passes where id = 500')];
    const before = await state();
    const refused = await w.post('erase', { address: at, confirm: at });
    expect(refused.status).toBe(500);
    expect((await state()).slice(0, 3)).toEqual(before.slice(0, 3));
    const found = await w.post('find', { address: at });
    expect(found.data['unfinished']).toBe(true);
    await w.h.rows(dialect === 'postgres' ? 'drop trigger zz_no on club_bills' : 'drop trigger zz_no');
    const finished = await w.post('erase', { address: at, confirm: at, finish: true });
    expect([finished.status, finished.data['done']], finished.raw).toEqual([200, true]);
    expect(JSON.stringify(await state())).not.toMatch(/Anna|refused@/);
  });
});

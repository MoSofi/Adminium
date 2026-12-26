// SPDX-License-Identifier: MIT
/**
 * An erasure that is cut short after a person's rows are emptied: nothing on
 * those rows says any more whose the rest is.
 *
 *  - what is to do is written down, sealed, before the first change;
 *  - asked for again, by the address or the number it was first asked for by,
 *    it goes on where it stopped, and is not done before nothing is left;
 *  - nobody asks: it goes on by itself a quarter of an hour later;
 *  - a row somebody else was given since is left alone;
 *  - once it is done, the list is empty.
 */
import { filesRepo, jobsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { PRIVACY_ERASE_AGAIN_JOB } from '../src/privacy/erase-plan.js';
import { erasePeople, erasePerson, finishErasure, type EraseDeps } from '../src/privacy/erase.js';
import { LEGS } from './invoicing-install.helpers.js';
import { privacyWorld, type World } from './privacy-world.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

const ALL = { apps: null, by: '' };

describe.each(LEGS)('an erasure cut short — %s', (dialect, available) => {
  let w: World;
  /** The club's list, as the server names the table. */
  let clubTable = '';
  /** The deps with a step after their rows are emptied that fails: a desk that cannot be reached. */
  const cut = (): EraseDeps => ({
    ...w.deps,
    desk: {
      preview: async () => ({ desk: null, goes: [] }),
      erase: async () => {
        throw new Error('the connection was lost');
      },
    } as never,
  });
  /** Their row on the club's list, as the page names it. */
  const rowOf = async (address: string, key: string) => {
    const found = await w.post('find', { address });
    expect(found.status, found.raw).toBe(200);
    const { table } = (found.data['sources'] as { kind: string; table: string }[]).find((source) => source.kind === 'people')!;
    clubTable = table;
    return { connectionId: w.h.connectionId, table, key };
  };
  const plans = async () => (await jobsRepo(w.h.meta).keptOfKind(PRIVACY_ERASE_AGAIN_JOB)).filter((job) => 'plan' in (job.payload as object));
  const one = async (query: string) => (await w.h.rows(query))[0];
  const member = async (id: number, name: string) => {
    await w.h.rows(`insert into club_people (id, name, email, sign_in_email, phone) values (${String(id)}, '${name}', '${name.toLowerCase()}@home.example', '${name.toLowerCase()}@work.example', '+4915550000${String(id)}')`);
    await w.h.rows(`insert into club_bills (id, payer_id, payer_email, about) values (${String(id)}, ${String(id)}, '${name.toLowerCase()}@home.example', 'Fee of ${name}')`);
    await w.h.rows(`insert into wallet_passes (id, status, uses_left, holder_email, holder_name) values (${String(id)}, 'used', 0, '${name.toLowerCase()}@work.example', '${name}')`);
  };

  beforeAll(async () => {
    if (available) w = await privacyWorld(dialect);
  }, 300_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  it.skipIf(!available)('goes on by the address it was asked for by, though the row no longer says whose it is', async () => {
    await member(30, 'Sam');
    const row = await rowOf('sam@home.example', '30');
    // As he was ticked on the list: by his row, and by the address he proved.
    const person = { address: 'sam@work.example', rows: [row], except: [] };
    await expect(erasePeople(cut(), [{ person, name: 'Sam', child: row }], { ...ALL, asked: { address: 'sam@home.example' } })).rejects.toThrow('the connection was lost');
    expect(await one('select email, sign_in_email from club_people where id = 30')).toMatchObject({ email: null, sign_in_email: null });
    expect(await one('select holder_name from wallet_passes where id = 30')).toMatchObject({ holder_name: 'Sam' });
    // Nothing of them is readable in what was written down.
    const [open, ...more] = await plans();
    expect(more).toEqual([]);
    // Sealed text holds any three letters by chance, and never an "@".
    expect(JSON.stringify(open!.payload)).not.toMatch(/sam@/i);
    // The page says that one is unfinished, by either address.
    for (const address of ['sam@home.example', 'sam@work.example']) expect((await w.post('find', { address })).data['unfinished'], address).toBe(true);
    expect((await w.post('find', { address: 'nobody@home.example' })).data['unfinished']).toBe(false);
    // By the same words again, with nobody left to tick.
    const again = await w.post('erase', { address: 'sam@home.example', confirm: 'sam@home.example', finish: true });
    expect([again.status, again.data['done']], again.raw).toEqual([200, true]);
    expect(await one('select holder_email, holder_name from wallet_passes where id = 30')).toMatchObject({ holder_email: null, holder_name: null });
    expect(await plans()).toEqual([]);
    expect((await w.post('find', { address: 'sam@home.example' })).data['unfinished']).toBe(false);
    // The address for letters was never theirs to stop.
    expect([await w.consent.stop.entryFor('sam@work.example') !== null, await w.consent.stop.entryFor('sam@home.example')]).toEqual([true, null]);
  });

  it.skipIf(!available)('is finished by the page’s own button, and only that', async () => {
    await member(31, 'Ute');
    await expect(erasePerson(cut(), 'ute@work.example', ALL)).rejects.toThrow('the connection was lost');
    const finished = await w.post('erase', { address: 'ute@work.example', confirm: 'ute@work.example', finish: true });
    expect([finished.status, finished.data['done']], finished.raw).toEqual([200, true]);
    expect(await one('select holder_name from wallet_passes where id = 31')).toMatchObject({ holder_name: null });
    expect((await w.post('erase', { address: 'ute@work.example', confirm: 'ute@work.example', finish: true })).status).toBe(404);
  });

  it.skipIf(!available)('goes on by the number, once no row holds it any more', async () => {
    await w.h.rows(`insert into club_people (id, name, phone) values (32, 'Ole', '+4531555032')`);
    await w.h.rows(`insert into club_bills (id, payer_id, about) values (32, 32, 'Fee of Ole')`);
    const texts = { exact: (raw: unknown) => (typeof raw === 'string' && raw.startsWith('+') ? raw : null), country: async () => null, erase: async () => ({ stopEntry: 0, consentRows: 0, inboundEvents: 0, deliveries: 0, marketing: 0, conversations: 0 }), clearQuotedErrors: async () => 0 };
    const person = { address: '', rows: [{ connectionId: w.h.connectionId, table: clubTable, key: '32' }], except: [], phone: { e164: '+4531555032', country: null } };
    await expect(erasePeople({ ...cut(), texts: texts as never }, [{ person, name: 'Ole' }], { ...ALL, asked: { address: 'tel:+4531555032' } })).rejects.toThrow('the connection was lost');
    expect(await one('select phone from club_people where id = 32')).toMatchObject({ phone: null });
    const tickets: unknown[] = [];
    const desk = { preview: async () => ({ desk: null, goes: [] }), erase: async (input: { rows: { key: string; before: unknown }[] }) => (tickets.push(...input.rows.map((row) => [row.key, row.before])), { counts: null, tickets: [], fileIds: [] }) };
    const done = await finishErasure({ ...w.deps, desk: desk as never, texts: texts as never }, { address: 'tel:+4531555032' }, null);
    expect(done?.done).toBe(true);
    // The step that failed reads the name their row had.
    expect(tickets).toContainEqual(['32', { name: 'Ole', phone: '+4531555032' }]);
    expect(await plans()).toEqual([]);
  });

  it.skipIf(!available)('goes on by itself a quarter of an hour later, and leaves a row alone that is somebody else’s by then', async () => {
    await member(33, 'Pit');
    await member(34, 'Mia');
    for (const name of ['pit', 'mia']) await expect(erasePerson(cut(), `${name}@work.example`, ALL)).rejects.toThrow('the connection was lost');
    // Mia's old row was given to a new member.
    await w.h.rows(`update club_people set name = 'Lee', email = 'lee@home.example', sign_in_email = 'lee@work.example' where id = 34`);
    expect(await plans()).toHaveLength(2);
    // Not before its time.
    while ((await w.served.composed.jobs.worker.runOnce()) > 0);
    expect(await plans()).toHaveLength(2);
    await w.h.meta.db.updateTable('adminium_jobs').set({ runAt: 1 }).where('kind', '=', PRIVACY_ERASE_AGAIN_JOB).where('status', '=', 'pending').execute();
    while ((await w.served.composed.jobs.worker.runOnce()) > 0);
    expect((await w.h.rows('select holder_name from wallet_passes where id in (33, 34)')).map((row) => row['holder_name'])).toEqual([null, null]);
    expect(await one('select name, email, sign_in_email from club_people where id = 34')).toMatchObject({ name: 'Lee', email: 'lee@home.example', sign_in_email: 'lee@work.example' });
    expect(await plans()).toEqual([]);
  });

  it.skipIf(!available)('is not done while something is left, and says so', async () => {
    await member(35, 'Ida');
    const stuck = { ...w.deps, storage: { ...w.deps.storage, remove: async () => { throw new Error('no store'); } } as never };
    const { table } = await rowOf('ida@work.example', '35');
    const file = await filesRepo(w.h.meta).create({ filename: 'ida.pdf', mime: 'application/pdf', sizeBytes: 3, sha256: 'x', kind: 'upload', entity: { connectionId: w.h.connectionId, table, pk: { id: 35 }, label: '35' } });
    const first = await erasePerson(stuck, 'ida@work.example', ALL);
    expect([first.done, first.filesFailed]).toEqual([false, 1]);
    expect(await plans()).toHaveLength(1);
    const second = await erasePerson(w.deps, 'ida@work.example', ALL);
    expect([second.done, second.filesFailed]).toEqual([true, 0]);
    expect(await filesRepo(w.h.meta).findById(file.id)).toBeNull();
    expect(await plans()).toEqual([]);
  });
});

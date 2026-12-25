// SPDX-License-Identifier: MIT
/**
 * Whom an address or a number means, and what an erasure of them may touch.
 *
 *  - two people with one address of their own, or with one number, are two on
 *    the list, by name and app; a download holds one of them, an erasure the
 *    ticked alone, and without a tick nothing is done;
 *  - a number is compared by its digits where its country is not known: such a
 *    one is a "maybe", never taken by itself; when nobody has it, the answer
 *    says in which forms it was looked for;
 *  - an erasure gone on with works through the rows it wrote down at the
 *    start: a row that came since stays and is named, one that was found then
 *    is emptied though nothing links to it any more;
 *  - one that cannot be finished stays open and says so, past the clean-up;
 *  - what stays is told by kind and number in the result, the file and the
 *    log, without the data itself;
 *  - the audit log keeps no name of somebody erased, nor of a former holder.
 */
import { auditRepo, filesRepo, jobsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { PRIVACY_ERASE_AGAIN_JOB } from '../src/privacy/erase-plan.js';
import { erasePerson, type EraseDeps } from '../src/privacy/erase.js';
import { sweepKeptHolders } from '../src/privacy/held-values.js';
import { LEGS } from './invoicing-install.helpers.js';
import { privacyWorld, type World } from './privacy-world.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

const ALL = { apps: null, by: '' };
const DAY = 86_400_000;

interface Line {
  id: string;
  by: string;
  maybe: boolean;
  name: string | null;
  places: { app: string }[];
}

describe.each(LEGS)('who is meant — %s', (dialect, available) => {
  let w: World;
  const one = async (query: string) => (await w.h.rows(query))[0]!;
  const names = async (table: string, from: number, to: number) => (await w.h.rows(`select name from ${table} where id between ${String(from)} and ${String(to)} order by id`)).map((row) => row['name']);
  const find = async (asked: { address: string } | { phone: string }) => {
    const found = await w.post('find', asked);
    expect(found.status, found.raw).toBe(200);
    return found.data as unknown as { people: Line[]; looked: string[]; unfinished: boolean; stuck: boolean; sources: { table: string | null }[] };
  };
  const shown = (people: Line[]) => people.map((line) => [line.name, line.places[0]?.app ?? null, line.by, line.maybe]);
  const idOf = (people: Line[], name: string) => people.find((line) => line.name === name)!.id;
  const plans = async () => (await jobsRepo(w.h.meta).keptOfKind(PRIVACY_ERASE_AGAIN_JOB)).filter((job) => 'plan' in (job.payload as object));
  /** The job, as often as it is tried. */
  const later = async () => {
    for (let i = 0; i < 4; i += 1) {
      await w.h.meta.db.updateTable('adminium_jobs').set({ runAt: 1 }).where('kind', '=', PRIVACY_ERASE_AGAIN_JOB).where('status', '=', 'pending').execute();
      while ((await w.served.composed.jobs.worker.runOnce()) > 0);
    }
  };
  const lost = async (): Promise<never> => {
    throw new Error('the connection was lost');
  };
  /** Fails after their rows are emptied. */
  const cutLate = (): EraseDeps => ({ ...w.deps, desk: { preview: async () => ({ desk: null, goes: [] }), erase: lost } as never });
  /** Fails before their rows are emptied. */
  const cutEarly = (): EraseDeps => ({ ...w.deps, statusLinks: { end: lost } as never });
  /** The file store gives nothing up. */
  const stuck = (): EraseDeps => ({ ...w.deps, storage: { ...w.deps.storage, remove: lost } as never });
  /** Every try of the job used up. */
  const giveUp = (ago = 0) => w.h.meta.db.updateTable('adminium_jobs').set({ status: 'failed', finishedAt: Date.now() - ago }).where('kind', '=', PRIVACY_ERASE_AGAIN_JOB).where('status', '=', 'pending').execute();
  const fileOf = async (table: string, id: number, filename: string) => {
    await filesRepo(w.h.meta).create({ filename, mime: 'application/pdf', sizeBytes: 3, sha256: 'x', kind: 'upload', entity: { connectionId: w.h.connectionId, table, pk: { id }, label: String(id) } });
  };
  const logged = async (table: string, id: number, changes: Record<string, unknown>) =>
    (await auditRepo(w.h.meta).append({ actorKind: 'user', actorId: null, actorLabel: 'Pia', category: 'data', action: 'record.update', connectionId: w.h.connectionId, entity: { connectionId: w.h.connectionId, table, pk: { id }, label: String(id) }, changes } as never)).id;
  const entry = async (id: string) => JSON.stringify(await w.h.meta.db.selectFrom('adminium_audit_log').select('changes').where('id', '=', id).executeTakeFirst());
  /** A table as the server names it, by its last part. */
  const tableNamed = (table: string, name: string) => table.replace(/(shop_customers|club_people|wallet_\w+)/, name);
  let customers = '';

  beforeAll(async () => {
    if (!available) return;
    w = await privacyWorld(dialect);
    await w.h.rows(`insert into shop_customers (id, name, email) values (1, 'Una Moe', 'una@home.example')`);
    customers = (await find({ address: 'una@home.example' })).sources[0]!.table!;
  }, 300_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  it.skipIf(!available)('two customers with one address of their own are two; the ticked one goes alone', async () => {
    await w.h.rows(`insert into shop_customers (id, name, email) values (40, 'Berta Holm', 'holm@home.example'), (41, 'Bert Holm', 'holm@home.example')`);
    const { people } = await find({ address: 'holm@home.example' });
    expect(shown(people)).toEqual([['Bert Holm', 'shop', 'own', false], ['Berta Holm', 'shop', 'own', false]]);
    for (const [url, more] of [['erase', { confirm: 'holm@home.example' }], ['erase/preview', {}], ['exports', {}], ['what-stays', {}]] as const) expect(await w.post(url, { address: 'holm@home.example', ...more }), url).toMatchObject({ status: 409, why: 'choose-people' });
    const berta = { address: 'holm@home.example', people: [idOf(people, 'Berta Holm')] };
    const file = await w.download('exports', berta);
    expect([file.includes('Berta Holm'), file.includes('Bert Holm')]).toEqual([true, false]);
    // The shared address says nothing about whom of them: the name does.
    expect((await w.post('erase/preview', berta)).data).toMatchObject({ names: ['Berta Holm'], confirm: 'name' });
    expect(await w.post('erase', { ...berta, confirm: 'holm@home.example' })).toMatchObject({ status: 409, why: 'confirm-mismatch' });
    expect(await w.post('erase', { ...berta, confirm: 'Berta Holm' })).toMatchObject({ status: 200 });
    expect(await names('shop_customers', 40, 41)).toEqual([null, 'Bert Holm']);
    // Whoever is left is the only one by now; a tick from before names nobody.
    expect(await w.post('erase', { ...berta, confirm: 'Berta Holm' })).toMatchObject({ status: 409, why: 'people-changed' });
    expect(shown((await find({ address: 'holm@home.example' })).people)).toEqual([['Bert Holm', 'shop', 'own', false]]);
  });

  it.skipIf(!available)('one name and one proved address in two apps is one person, however the name is spaced', async () => {
    await w.h.rows(`insert into club_people (id, name, email, sign_in_email) values (44, 'Ada  Lund', 'ada@home.example', 'ada@work.example')`);
    await w.h.rows(`insert into shop_customers (id, name, email) values (44, 'ada lund', 'ada@work.example')`);
    const { people } = await find({ address: 'ada@work.example' });
    expect(people.map((line) => line.places.map((place) => place.app).sort())).toEqual([['club', 'shop']]);
  });

  it.skipIf(!available)('an address on the do-not-email list alone is a line of its own, and can be erased', async () => {
    const added = await w.served.composed.app.inject({ method: 'POST', url: '/api/v1/consent/stop-list', headers: { cookie: w.cookie }, payload: { addresses: ['left@home.example'] } });
    expect(added.statusCode, added.body).toBeLessThan(300);
    const { people } = await find({ address: 'left@home.example' });
    expect(people).toMatchObject([{ by: 'address', name: null, maybe: false, holds: [{ kind: 'stop-list' }] }]);
    expect(await w.post('erase', { address: 'left@home.example', confirm: 'left@home.example' })).toMatchObject({ status: 200 });
  });

  it.skipIf(!available)('one number of two people: each is named, and only the ticked one is handed out or erased', async () => {
    await w.h.rows(`insert into wallet_members (id, status, uses_left, name, mobile) values (50, 'used', 0, 'Ole Berg', '+4531555050'), (51, 'used', 0, 'Pia Berg', '+4531555050')`);
    const { people } = await find({ phone: '+4531555050' });
    expect(shown(people)).toEqual([['Ole Berg', 'wallet', 'own', false], ['Pia Berg', 'wallet', 'own', false]]);
    expect(await w.post('exports', { phone: '+4531555050' })).toMatchObject({ status: 409, why: 'choose-people' });
    const ole = { phone: '+4531555050', people: [idOf(people, 'Ole Berg')] };
    const file = await w.download('exports', ole);
    expect([file.includes('Ole Berg'), file.includes('Pia Berg')]).toEqual([true, false]);
    expect(await w.post('exports', { phone: '+4531555050', people: people.map((line) => line.id) })).toMatchObject({ status: 422, why: 'one-person-a-file' });
    expect((await w.post('erase', { ...ole, confirm: 'Ole Berg' })).status).toBe(200);
    expect(await names('wallet_members', 50, 51)).toEqual([null, 'Pia Berg']);
    expect(await one('select mobile from wallet_members where id = 51')).toMatchObject({ mobile: '+4531555050' });
  });

  it.skipIf(!available)('a number written as at home is found as a "maybe", whoever has it, and none is taken by itself', async () => {
    await w.h.rows(`insert into wallet_members (id, status, uses_left, name, mobile) values
      (60, 'used', 0, 'Uta Lang', '+43 (0) 660 1234567'), (61, 'used', 0, 'Uli Kern', '0660 123 45 67'), (62, 'used', 0, 'Udo Zorn', '0043 660 1234567'), (63, 'used', 0, 'Ugo Berg', '0660 1234568')`);
    const { people } = await find({ phone: '+436601234567' });
    expect(shown(people)).toEqual([['Uta Lang', 'wallet', 'own', false], ['Udo Zorn', 'wallet', 'own', true], ['Uli Kern', 'wallet', 'own', true]]);
    expect((await w.post('erase', { phone: '+436601234567', people: [idOf(people, 'Uli Kern')], confirm: 'uli kern' })).status).toBe(200);
    expect(await names('wallet_members', 60, 63)).toEqual(['Uta Lang', null, 'Udo Zorn', 'Ugo Berg']);
    // The only one there is, and still only maybe.
    expect(shown((await find({ phone: '+436601234568' })).people)).toEqual([['Ugo Berg', 'wallet', 'own', true]]);
    expect(await w.post('erase', { phone: '+436601234568', confirm: '+436601234568' })).toMatchObject({ status: 409, why: 'choose-people' });
    expect(await names('wallet_members', 63, 63)).toEqual(['Ugo Berg']);
  });

  it.skipIf(!available)('a number nobody has says in which forms it was looked for', async () => {
    const none = await find({ phone: '+43 660 7777777' });
    expect([none.people, none.looked]).toEqual([[], expect.arrayContaining(['+436607777777'])]);
    expect(none.looked.length).toBeGreaterThan(1);
    expect((await find({ address: 'nobody@home.example' })).looked).toEqual([]);
  });

  it.skipIf(!available)('gone on with by itself, it leaves what came to the address since, and names it to whoever finishes', async () => {
    await w.h.rows(`insert into shop_customers (id, name, email) values (10, 'Erika Old', 'erika@home.example')`);
    await expect(erasePerson(cutLate(), 'erika@home.example', ALL)).rejects.toThrow('the connection was lost');
    expect(await one('select email from shop_customers where id = 10')).toMatchObject({ email: null });
    await w.h.rows(`insert into shop_customers (id, name, email) values (11, 'Erika New', 'erika@home.example')`);
    await w.h.rows(`insert into wallet_passes (id, status, uses_left, holder_email, holder_name) values (11, 'issued', 10, 'erika@home.example', 'Erika New')`);
    await later();
    expect(await plans()).toEqual([]);
    expect(await one('select name, email from shop_customers where id = 11')).toMatchObject({ name: 'Erika New', email: 'erika@home.example' });
    expect(await one('select holder_name, holder_forgotten as gone from wallet_passes where id = 11')).toMatchObject({ holder_name: 'Erika New', gone: expect.toSatisfy((gone: unknown) => Number(gone) === 0) });
  });

  it.skipIf(!available)('…nor does "Finish it now", weeks later', async () => {
    await w.h.rows(`insert into shop_customers (id, name, email) values (12, 'Jan Old', 'jan@home.example')`);
    await fileOf(customers, 12, 'jan.pdf');
    expect((await erasePerson(stuck(), 'jan@home.example', ALL)).done).toBe(false);
    await giveUp();
    await w.h.rows(`insert into shop_customers (id, name, email) values (13, 'Jan New', 'jan@home.example')`);
    const open = await find({ address: 'jan@home.example' });
    expect([open.unfinished, open.stuck, shown(open.people)]).toEqual([true, true, [['Jan New', 'shop', 'own', false]]]);
    const finished = await w.post('erase', { address: 'jan@home.example', confirm: 'jan@home.example', finish: true });
    expect([finished.status, finished.data['done'], finished.data['since']], finished.raw).toEqual([200, true, [{ name: 'Jan New', app: 'shop', label: expect.any(String) as string }]]);
    expect(await names('shop_customers', 12, 13)).toEqual([null, 'Jan New']);
    expect((await find({ address: 'jan@home.example' })).unfinished).toBe(false);
  });

  it.skipIf(!available)('a row it found is emptied by its key, though nothing leads to it any more', async () => {
    await w.h.rows(`insert into club_people (id, name, email, sign_in_email) values (20, 'Sam Holt', 'sam@home.example', 'sam@work.example')`);
    await w.h.rows(`insert into club_bills (id, payer_id, payer_email, about) values (20, 20, 'sam@home.example', 'Sam Holt pays for physiotherapy')`);
    await expect(erasePerson(cutEarly(), 'sam@work.example', ALL)).rejects.toThrow('the connection was lost');
    await w.h.rows('update club_bills set payer_id = null where id = 20');
    await w.h.rows('delete from club_people where id = 20');
    await later();
    expect([await plans(), JSON.stringify(await one('select payer_email, about from club_bills where id = 20'))]).toEqual([[], expect.not.stringMatching(/sam/i)]);
  });

  it.skipIf(!available)('one nobody can finish is not forgotten by the clean-up', async () => {
    await w.h.rows(`insert into shop_customers (id, name, email) values (90, 'Kai Lost', 'kai@home.example')`);
    await fileOf(customers, 90, 'kai.pdf');
    await erasePerson(stuck(), 'kai@home.example', ALL);
    await giveUp(400 * DAY);
    await jobsRepo(w.h.meta).gc(Date.now(), 30);
    expect(await find({ address: 'kai@home.example' })).toMatchObject({ unfinished: true, stuck: true });
    expect((await w.post('erase', { address: 'kai@home.example', confirm: 'kai@home.example', finish: true })).data['done']).toBe(true);
    expect((await find({ address: 'kai@home.example' })).unfinished).toBe(false);
  });

  it.skipIf(!available)('what stands under the address their letters go to is told, not shown', async () => {
    await w.h.rows(`insert into club_people (id, name, email, sign_in_email) values (30, 'Mia Berg', 'mia@home.example', 'mia@work.example')`);
    await w.h.rows(`insert into wallet_passes (id, status, uses_left, holder_email, holder_name) values (30, 'used', 0, 'mia@home.example', 'Mia Berg')`);
    const told = expect.objectContaining({ kind: 'other-address', reason: 'not-proved', count: 1 }) as unknown;
    const asked = { address: 'mia@work.example' };
    expect((await w.post('erase/preview', asked)).data['stays']).toContainEqual(told);
    expect((await w.post('what-stays', asked)).data['items']).toContainEqual(told);
    const missing = (await w.files('exports', asked))['not-in-this-file.json'] ?? '';
    expect(missing).toMatch(/"found": ?1/);
    expect(missing).not.toMatch(/mia/i);
    const erased = await w.post('erase', { ...asked, confirm: 'mia@work.example' });
    expect(erased.data['kept']).toContainEqual(told);
    expect(JSON.stringify(erased.data['kept'])).not.toMatch(/mia/i);
    expect(await one('select holder_email, holder_name from wallet_passes where id = 30')).toMatchObject({ holder_email: 'mia@home.example', holder_name: 'Mia Berg' });
    const said = await w.h.meta.db.selectFrom('adminium_audit_log').select('changes').where('action', 'like', '%eras%').orderBy('createdAt', 'desc').limit(3).execute();
    expect(JSON.stringify(said)).toContain('other-address');
    expect(JSON.stringify(said)).not.toMatch(/mia/i);
  });

  it.skipIf(!available)('the audit log keeps no name of who was erased before, nor of a former holder', async () => {
    const passes = tableNamed(customers, 'wallet_passes');
    await w.h.rows(`insert into wallet_passes (id, status, uses_left, holder_forgotten) values (70, 'used', 0, ${dialect === 'postgres' ? 'true' : '1'})`);
    const before = await logged(passes, 70, { before: { holder_name: 'Ona Lind', holder_email: null }, after: { holder_name: 'Ona Lind', holder_email: null, status: 'used' } });
    await sweepKeptHolders({ meta: w.h.meta, manager: w.h.manager });
    expect(await entry(before)).not.toContain('Ona Lind');
    expect(await entry(before)).toContain('used');
    // The pass went from Nora to Olaf: she goes, he stays.
    await w.h.rows(`insert into wallet_passes (id, status, uses_left, holder_email, holder_name) values (80, 'issued', 5, 'olaf@home.example', 'Olaf Vik')`);
    const passed = await logged(passes, 80, { before: { holder_name: 'Nora Dahl', holder_email: 'nora@home.example' }, after: { holder_name: 'Olaf Vik', holder_email: 'olaf@home.example' } });
    await w.post('erase', { address: 'nora@home.example', confirm: 'nora@home.example' });
    expect(await entry(passed)).not.toMatch(/nora/i);
    expect(await entry(passed)).toContain('Olaf Vik');
  });
});

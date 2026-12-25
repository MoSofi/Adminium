// SPDX-License-Identifier: MIT
/**
 * Which entry a yes belongs to after a deploy, what goes on open that the new
 * version has no more, and two servers that start with one version at once.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { publicKeysRepo, publicScopesRepo } from '@adminium/meta';

import { ENGINES } from './app-install-harness.js';
import { folderHarness, type FolderHarness } from './folder-app-harness.js';
import { compileScope } from '../src/public-api/scope.js';
import { plannedPublicEndpointsFor } from '../src/apps/manifest-public.js';

type Doc = Record<string, unknown>;
let h: FolderHarness;
afterEach(async () => {
  await h?.close();
});
const LIMIT = 300_000;

describe.each(ENGINES)('the entries of a deploy [%s]', (dialect, available) => {
  const pk = { ref: 'id', type: 'int', role: 'pk' };
  const text = (ref: string, more: Doc = {}) => ({ ref, type: 'text', maxLength: 120, nullable: true, label: { 'en-US': ref }, ...more });
  const person = { ref: 'person_id', type: 'fk', references: 'people', nullable: true, label: { 'en-US': 'Person' } };
  const PEOPLE = { table: 'people', methods: ['GET'], select: ['id'], claim: { match: ['code', 'mobile'], verify: 'email-code', email: 'email' } };
  const VISITS = [pk, person, text('note'), text('state'), text('place')];
  const when = (state: string) => ({ filters: [{ column: 'state', op: 'eq', value: state }] });
  const anyone = (select: string[], more: Doc = {}) => ({ table: 'visits', methods: ['GET'], select, ...more });
  const mine = (select: string[], more: Doc = {}) => ({ table: 'visits', methods: ['GET'], select, level: 'verified', claimedBy: { table: 'people', column: 'person_id' }, ...more });

  const visits = (columns: Doc[]) => h.put('apps/repairs/manifest/tables/visits.json', { ref: 'visits', label: { 'en-US': 'Visits' }, columns });
  const start = async (entries: Doc[]) => {
    h = await folderHarness(dialect, { mode: 'server', apps: { repairs: { publicAccess: true } } });
    await h.newApp('repairs');
    h.put('apps/repairs/manifest/tables/people.json', { ref: 'people', label: { 'en-US': 'People' }, columns: [pk, text('code'), text('mobile'), text('email', { rules: { normalize: 'email' } })] });
    visits(VISITS);
    h.put('apps/repairs/manifest/access.json', { publicAccess: entries });
    const [done] = await h.sync();
    expect(done, `${JSON.stringify(done)}\n${h.lines.warn.join('\n')}`).toMatchObject({ state: 'installed' });
  };
  const deploy = async (entries: Doc[]) => {
    h.lines.log.length = 0;
    h.lines.warn.length = 0;
    h.put('apps/repairs/manifest/access.json', { publicAccess: entries });
    expect((await h.sync())[0], h.lines.warn.join('\n')).toMatchObject({ state: 'applied' });
    return h.lines.log.join('\n');
  };
  const liveKey = async () => (await publicKeysRepo(h.harness.meta).listManagedBy('repairs')).find((one) => one.revokedAt === null)!;
  const document = async () => JSON.parse((await publicScopesRepo(h.harness.meta).findById((await liveKey()).scopeId))!.document) as { resources: { ref: string; table: string; expose: string[]; where?: unknown[]; claim?: unknown }[] };
  /** What the key serves of `visits`: name → who, which rows, which columns. */
  const open = async () => {
    const served = (await document()).resources.filter((one) => one.table.endsWith('visits'));
    return Object.fromEntries(served.map((one) => [one.ref.replace('repairs_', ''), `${one.claim === undefined ? 'anyone' : 'own'} ${(one.where ?? []).length === 0 ? 'all' : (/"(done|new|lost)"/.exec(JSON.stringify(one.where))?.[1] ?? '?')}: ${one.expose.join()}`]));
  };
  const lists = async () => Object.values(await open()).sort();
  const allow = async (log: string) => {
    const code = /publicAccessCode: '([a-z2-9-]+)'/.exec(log)![1]!;
    h.restart({ mode: 'server', apps: { repairs: { publicAccess: true, publicAccessCode: code } } } as never);
    await h.sync();
  };

  /* An entry that goes on, though the new version has it no more. */

  it.skipIf(!available)('control: a list taken out goes at once', async () => {
    await start([PEOPLE, anyone(['id', 'place'])]);
    await deploy([PEOPLE]);
    expect(await open()).toEqual({});
  }, LIMIT);

  it.skipIf(!available)('a list taken out goes at once, also while another of the same table has waited for long', async () => {
    await start([PEOPLE, anyone(['id', 'place'])]);
    await deploy([PEOPLE, anyone(['id', 'place']), mine(['id', 'note'])]);
    expect(await open()).toEqual({ visits: 'anyone all: id,place' });
    // Nothing is put in its place: the version only has it no more.
    const log = await deploy([PEOPLE, mine(['id', 'note'])]);
    expect(await open(), log).toEqual({});
  }, LIMIT);

  it.skipIf(!available)('one new entry takes the place of one, not of every one taken out beside it', async () => {
    await start([PEOPLE, anyone(['id', 'place'], when('done')), anyone(['id', 'note'], when('new'))]);
    const log = await deploy([PEOPLE, mine(['id', 'state'])]);
    expect((await lists()).length, `${JSON.stringify(await open())}\n${log}`).toBeLessThanOrEqual(1);
  }, LIMIT);

  it.skipIf(!available)('the first is taken out and the second gets a column: the second goes on, the first is gone', async () => {
    await start([PEOPLE, mine(['id', 'place'], when('done')), mine(['id', 'note'], when('new'))]);
    expect(await lists()).toEqual(['own done: id,place', 'own new: id,note']);
    const log = await deploy([PEOPLE, mine(['id', 'note', 'state'], when('new'))]);
    expect(await lists(), log).toEqual(['own new: id,note']);
  }, LIMIT);

  it.skipIf(!available)('control: the first is taken out and the second stays as it is', async () => {
    await start([PEOPLE, mine(['id', 'place'], when('done')), mine(['id', 'note'], when('new'))]);
    await deploy([PEOPLE, mine(['id', 'note'], when('new'))]);
    expect(await open()).toEqual({ visits_verified: 'own new: id,note' });
  }, LIMIT);

  /* A yes that lands on another entry. */

  it.skipIf(!available)('a yes does not go to a list with another reach', async () => {
    // Anyone's done ones → each person's own, of every state: more for that person.
    await start([PEOPLE, anyone(['id', 'note'], when('done'))]);
    let log = await deploy([PEOPLE, mine(['id', 'note'])]);
    expect(await lists(), log).toEqual(['anyone done: id,note']);
    expect(log).toContain('publicAccessCode');
    await h.close();
    // Own ones → anyone's.
    await start([PEOPLE, mine(['id', 'note'])]);
    log = await deploy([PEOPLE, anyone(['id', 'note'])]);
    expect(await lists(), log).toEqual(['own all: id,note']);
    await h.close();
    // One removed, and one with the same columns over other rows added.
    await start([PEOPLE, mine(['id', 'note'], when('done')), mine(['id', 'state'], when('new'))]);
    log = await deploy([PEOPLE, mine(['id', 'state'], when('new')), mine(['id', 'note'], when('lost'))]);
    expect(await lists(), log).not.toContain('own lost: id,note');
    expect(await lists(), log).toContain('own new: id,state');
  }, LIMIT);

  it.skipIf(!available)('two alike, swapped, and swapped with one changed', async () => {
    const [a, b] = [mine(['id', 'note'], when('done')), mine(['id', 'state'], when('new'))];
    await start([PEOPLE, a, a, b]);
    expect(await open()).toEqual({ visits_verified: 'own done: id,note', visits_verified_2: 'own done: id,note', visits_verified_3: 'own new: id,state' });
    let log = await deploy([PEOPLE, b, a, a]);
    expect(await open()).toEqual({ visits_verified: 'own new: id,state', visits_verified_2: 'own done: id,note', visits_verified_3: 'own done: id,note' });
    expect(log).not.toContain('publicAccessCode');
    // One of the two alike gets a column: it alone waits, and nothing shows the column.
    log = await deploy([PEOPLE, mine(['id', 'note', 'place'], when('done')), b, a]);
    expect(JSON.stringify(await open()), log).not.toContain('place');
    expect(new Set(await lists())).toEqual(new Set(['own done: id,note', 'own new: id,state']));
    await allow(log);
    expect(await lists()).toEqual(['own done: id,note', 'own done: id,note,place', 'own new: id,state']);
  }, LIMIT);

  it.skipIf(!available)('two deploys before one yes: the first code opens nothing of the second, and the yes leaves only what the last version has', async () => {
    await start([PEOPLE, anyone(['id', 'note'])]);
    const first = await deploy([PEOPLE, mine(['id', 'note', 'state'])]);
    const second = await deploy([PEOPLE, mine(['id', 'note', 'place'])]);
    expect(await lists()).toEqual(['anyone all: id,note']);
    await allow(first);
    expect(await lists()).toEqual(['anyone all: id,note']);
    await allow(second);
    expect(await open()).toEqual({ visits_verified: 'own all: id,note,place' });
  }, LIMIT);

  it.skipIf(!available)('back to the older version: what waited is dropped, what took effect asks again', async () => {
    const [old, wide, strong] = [anyone(['id', 'note']), mine(['id', 'note', 'place']), mine(['id', 'note'])];
    await start([PEOPLE, old]);
    await deploy([PEOPLE, wide]);
    let log = await deploy([PEOPLE, old]);
    expect(await open()).toEqual({ visits: 'anyone all: id,note' });
    expect(log).not.toContain('publicAccessCode');
    await deploy([PEOPLE, strong]);
    expect(await open()).toEqual({ visits_verified: 'own all: id,note' });
    log = await deploy([PEOPLE, old]);
    expect(await open(), log).toEqual({ visits_verified: 'own all: id,note' });
    expect(log).toContain('publicAccessCode');
  }, LIMIT);

  /* Two servers on one database. */

  const plannedNow = async () => {
    const row = (await h.row('repairs'))!;
    const access = h.harness.deps.publicAccess!;
    const names = Object.fromEntries(['people', 'visits', 'items', 'requests'].map((one) => [one, `repairs_${one}`]));
    return plannedPublicEndpointsFor(row.document as never, names, (await access.viewFor(h.harness.connectionId)) as never, {}, []).filter((one) => !one.pending);
  };

  it.skipIf(!available)('names worked out by two servers at once are changed once', async () => {
    const [a, b] = [mine(['id', 'note'], when('done')), mine(['id', 'state'], when('new'))];
    await start([PEOPLE, a, b]);
    const service = h.harness.deps.publicAccess!.service;
    const connectionId = h.harness.connectionId;
    const planned = await plannedNow();
    const refs = planned.filter((one) => one.table.endsWith('visits')).map((one) => one.ref);
    expect(refs).toHaveLength(2);
    // The next version: the two change places.
    const swapped = planned.map((one) => {
      const at = refs.indexOf(one.ref);
      if (at === -1) return one;
      const other = planned.find((two) => two.ref === refs[1 - at])!;
      return { ...other, ref: one.ref, definition: { ...other.definition!, path: one.definition!.path } };
    });
    const [mineToo, theirs] = [await service.movesFor({ connectionId, planned: swapped }), await service.movesFor({ connectionId, planned: swapped })];
    expect(mineToo.size).toBe(2);
    await service.moveEndpoints({ connectionId, moves: mineToo });
    expect(await open()).toEqual({ visits_verified: 'own new: id,state', visits_verified_2: 'own done: id,note' });
    await service.moveEndpoints({ connectionId, moves: theirs });
    expect(await open()).toEqual({ visits_verified: 'own new: id,state', visits_verified_2: 'own done: id,note' });
  }, LIMIT);

  it.skipIf(!available)('two servers start with the new version at once: every list goes on, the new one waits', async () => {
    const [a, b, c] = [mine(['id', 'note'], when('done')), mine(['id', 'state'], when('new')), mine(['id', 'place'], when('lost'))];
    const seen: string[] = [];
    for (let round = 0; round < 4; round += 1) {
      await start([PEOPLE, a, b]);
      h.put('apps/repairs/manifest/access.json', { publicAccess: [PEOPLE, c, b, a] });
      const one = h.apps();
      const two = h.restart();
      await h.build();
      const done = await Promise.allSettled([one.reconcile(), two.reconcile()]);
      const after = await open();
      // As the next start leaves it.
      h.restart();
      await h.sync();
      seen.push(JSON.stringify({ states: done.map((x) => (x.status === 'fulfilled' ? (x.value as { state: string }[])[0]!.state : String(x.reason))), after: Object.values(after).sort(), next: await lists() }));
      await h.close();
    }
    for (const each of seen) {
      const { next } = JSON.parse(each) as { next: string[] };
      expect(next, seen.join('\n')).toEqual(['own done: id,note', 'own new: id,state']);
    }
  }, LIMIT * 2);

  /** While this server is about to change the names it worked out, another one starts and finishes the same version. */
  const overtaken = async () => {
    const service = h.harness.deps.publicAccess!.service;
    const real = service.moveEndpoints;
    const first = h.apps();
    const second = h.restart();
    await h.build();
    let other: unknown;
    service.moveEndpoints = async (input) => {
      if (input.moves.size > 0) {
        service.moveEndpoints = real;
        other = await second.reconcile();
      }
      return real(input);
    };
    try {
      return [await first.reconcile(), other] as { state: string; error?: unknown }[][];
    } finally {
      service.moveEndpoints = real;
    }
  };

  it.skipIf(!available)('a server overtaken by another: a form that did not change stays open', async () => {
    const list = mine(['id', 'state'], when('done'));
    const form = mine(['id', 'note'], { methods: ['GET', 'POST'], writable: ['note'] });
    await start([PEOPLE, list, form]);
    const can = async () => {
      const held = await h.harness.deps.publicAccess!.service.heldByKey(h.harness.connectionId, (await liveKey()).id);
      return [...held].filter(([ref]) => ref.includes('visits')).map(([, methods]) => methods.join('+')).sort();
    };
    expect(await can()).toEqual(['GET', 'GET+POST']);
    // Control: the two change places on one server.
    await deploy([PEOPLE, form, list]);
    expect(await can()).toEqual(['GET', 'GET+POST']);
    h.put('apps/repairs/manifest/access.json', { publicAccess: [PEOPLE, list, form] });
    const states = await overtaken();
    const told = JSON.stringify(states.map((one) => one[0]));
    expect(await can(), told).toEqual(['GET', 'GET+POST']);
  }, LIMIT);

  it.skipIf(!available)('a server overtaken by another, one entry put in front of two: both lists go on and both servers start', async () => {
    const [a, b] = [mine(['id', 'note'], when('done')), mine(['id', 'state'], when('new'))];
    await start([PEOPLE, a, b]);
    h.put('apps/repairs/manifest/access.json', { publicAccess: [PEOPLE, mine(['id', 'place'], when('lost')), a, b] });
    const states = await overtaken();
    const told = JSON.stringify(states.map((one) => one[0]));
    expect([await lists(), states.map((one) => one[0]!.state)], told).toEqual([['own done: id,note', 'own new: id,state'], ['applied', 'applied']]);
  }, LIMIT);

  /* An old entry over what is there no more. */

  const compiles = async () => {
    const view = (await h.harness.deps.publicAccess!.viewFor(h.harness.connectionId))!;
    const columnsOf = (id: string) => {
      try {
        return new Set(view.table(id).columns.keys());
      } catch {
        return null;
      }
    };
    try {
      compileScope(await document(), columnsOf, { timezone: 'UTC', currency: 'EUR' } as never, { derived: true });
      return 'answers';
    } catch (error) {
      return `dark: ${JSON.stringify((error as { issues?: { code: string; message: string }[] }).issues ?? String(error))}`;
    }
  };

  it.skipIf(!available)('a column the new version has no more stays on a server, so the replaced list goes on answering', async () => {
    await start([PEOPLE, anyone(['id', 'place'])]);
    await h.harness.run("INSERT INTO repairs_visits (place) VALUES ('Bonn')");
    expect(await compiles()).toBe('answers');
    visits(VISITS.filter((one) => one.ref !== 'place'));
    const log = await deploy([PEOPLE, mine(['id', 'note'])]);
    expect(await open(), log).toEqual({ visits: 'anyone all: id,place' });
    expect(await compiles()).toBe('answers');
    expect(await h.harness.rows('SELECT place FROM repairs_visits')).toEqual([{ place: 'Bonn' }]);
  }, LIMIT);
});

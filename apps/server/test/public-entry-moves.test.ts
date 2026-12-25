// SPDX-License-Identifier: MIT
/**
 * The entries of a new version matched with the ones that are here by what
 * they say, not by their place in the list; and what goes on, or closes,
 * while the one that takes an entry's place waits for a yes.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { publicEndpointsRepo, publicKeysRepo, publicScopesRepo } from '@adminium/meta';

import { entryMoves, movedDefinition, movedDocument, type StoredEntry, type WantedEntry } from '../src/public-api/entry-moves.js';
import type { PublicEndpointDefinition } from '../src/public-api/endpoint.js';
import { ENGINES } from './app-install-harness.js';
import { folderHarness, type FolderHarness } from './folder-app-harness.js';

type Doc = Record<string, unknown>;

describe('which entry is which', () => {
  const says = (ref: string, select: string[], more: Doc = {}): PublicEndpointDefinition =>
    ({ path: `/${ref}`, source: 'public.orders', methods: ['GET'], select, filters: [], pagination: { limit: 50, default_order: null }, auth: { role: 'anon' }, rate_limit: { requests: 60, window: '1m' }, response: { shape: 'array' }, ...more }) as unknown as PublicEndpointDefinition;
  const here = (ref: string, select: string[], more: Doc = {}): StoredEntry => ({ ref, owner: 'shop', purposes: new Set(['customer']), definition: says(ref, select, more) });
  const next = (ref: string, select: string[], more: Doc = {}): WantedEntry => ({ ref, owner: 'shop', key: 'customer', definition: says(ref, select, more) });
  const match = async (stored: StoredEntry[], wanted: WantedEntry[], more: { reserved?: string[]; idle?: string[]; narrower?: string[] } = {}) =>
    Object.fromEntries(
      await entryMoves({ stored, wanted, reserved: new Set(more.reserved ?? []), idle: new Set(more.idle ?? []), narrower: (one) => Promise.resolve((more.narrower ?? []).includes(one.ref)) }),
    );

  it('one put in front of two others gives each its new number, and nobody else’s', async () => {
    expect(await match([here('o', ['a']), here('o_2', ['b'])], [next('o', ['c']), next('o_2', ['a']), next('o_3', ['b'])])).toEqual({ o: 'o_2', o_2: 'o_3' });
    // Two that change places, one taken out of the middle, and nothing to do.
    expect(await match([here('o', ['a']), here('o_2', ['b'])], [next('o', ['b']), next('o_2', ['a'])])).toEqual({ o: 'o_2', o_2: 'o' });
    expect(await match([here('o', ['a']), here('o_2', ['b']), here('o_3', ['c'])], [next('o', ['a']), next('o_2', ['c'])])).toEqual({ o_3: 'o_2', o_2: 'o_4' });
    expect(await match([here('o', ['a']), here('o_2', ['b'])], [next('o', ['b'])])).toEqual({ o_2: 'o', o: 'o_3' });
    expect(await match([here('o', ['a']), here('o_2', ['a'])], [next('o', ['a']), next('o_2', ['a', 'b'])])).toEqual({});
  });

  it('one that changed is held against the entry of its own name', async () => {
    expect(await match([here('o', ['a'])], [next('o', ['a', 'b'])], { narrower: ['o'] })).toEqual({});
    // Narrower than what is there under a name that goes on: a new entry, never the other's.
    expect(await match([here('o', ['a', 'b'])], [next('o', ['a', 'b', 'c']), next('o_2', ['a'])], { narrower: ['o_2'] })).toEqual({});
  });

  it('one under another name takes the place of what is gone only where it opens nothing', async () => {
    expect(await match([here('o_claimed', ['a'])], [next('o_verified', ['a'], { level: 'verified' })], { narrower: ['o_verified'] })).toEqual({ o_claimed: 'o_verified' });
    expect(await match([here('o_claimed', ['a'])], [next('o_verified', ['a'], { level: 'verified' })])).toEqual({});
  });

  it('never across owners, tables or keys, and never over somebody else’s name', async () => {
    const other = here('o', ['a']);
    for (const one of [{ ...other, owner: 'kit' }, { ...other, purposes: new Set(['kiosk']) }, here('o', ['a'], { source: 'public.lines' })]) expect(await match([one], [next('o_2', ['a'])])).toEqual({});
    expect(await match([other], [next('o', ['b']), next('o_2', ['a'])], { reserved: ['o_2'] })).toEqual({});
    // One no key holds makes way.
    expect(await match([other], [next('o', ['b']), next('o_2', ['a'])], { idle: ['o_2'] })).toEqual({ o: 'o_2', o_2: 'o_3' });
  });

  it('a name is changed wherever an endpoint is named, and nothing else is', () => {
    const moves = new Map([['o', 'o_2'], ['o_2', 'o']]);
    const definition = says('lines', ['o'], { visible_with: { ref: 'o', localColumn: 'o', foreignColumn: 'id' }, claim: { column: 'o', ref: 'people' } });
    expect(movedDefinition(definition, moves)).toEqual({ ...definition, visible_with: { ref: 'o_2', localColumn: 'o', foreignColumn: 'id' } });
    expect(movedDefinition(says('o', ['a']), moves).path).toBe('/o_2');
    expect(movedDocument({ version: 1, claim: { ref: 'people' }, resources: [{ ref: 'o', table: 'o' }, { ref: 'o_2', visibleWith: { ref: 'o' } }] }, moves)).toEqual({
      version: 1,
      claim: { ref: 'people' },
      resources: [{ ref: 'o', visibleWith: { ref: 'o_2' } }, { ref: 'o_2', table: 'o' }],
    });
  });
});

describe.each(ENGINES)('a deploy that moves the entries of a list [%s]', (dialect, available) => {
  let h: FolderHarness;
  afterEach(async () => {
    await h?.close();
  });
  const pk = { ref: 'id', type: 'int', role: 'pk' };
  const text = (ref: string, more: Doc = {}) => ({ ref, type: 'text', maxLength: 120, nullable: true, label: { 'en-US': ref }, ...more });
  const person = { ref: 'person_id', type: 'fk', references: 'people', nullable: true, label: { 'en-US': 'Person' } };
  const PEOPLE = { table: 'people', methods: ['GET'], select: ['id'], claim: { match: ['code', 'mobile'], verify: 'email-code', email: 'email' } };
  const mine = (level: 'lookup' | 'verified', select: string[], more: Doc = {}) => ({ table: 'visits', methods: ['GET'], select, level, claimedBy: { table: 'people', column: 'person_id' }, ...more });

  const start = async (entries: Doc[], access: Doc = {}) => {
    h = await folderHarness(dialect, { mode: 'server', apps: { repairs: { publicAccess: true } }, ...access });
    await h.newApp('repairs');
    const people = [pk, text('code'), text('mobile'), text('email', { rules: { normalize: 'email' } })];
    h.put('apps/repairs/manifest/tables/people.json', { ref: 'people', label: { 'en-US': 'People' }, columns: people });
    h.put('apps/repairs/manifest/tables/members.json', { ref: 'members', label: { 'en-US': 'Members' }, columns: people });
    h.put('apps/repairs/manifest/tables/visits.json', { ref: 'visits', label: { 'en-US': 'Visits' }, columns: [pk, person, { ...person, ref: 'member_id', references: 'members' }, text('note'), text('state')] });
    h.put('apps/repairs/manifest/access.json', { publicAccess: entries });
    expect((await h.sync())[0], h.lines.warn.join('\n')).toMatchObject({ state: 'installed' });
  };
  const deploy = async (entries: Doc[]) => {
    h.lines.log.length = 0;
    h.lines.warn.length = 0;
    h.put('apps/repairs/manifest/access.json', { publicAccess: entries });
    expect((await h.sync())[0], h.lines.warn.join('\n')).toMatchObject({ state: 'applied' });
    expect(h.lines.warn).toEqual([]);
    return h.lines.log.join('\n');
  };
  /** What the app's key serves: each entry with the columns it shows, from the document it is answered by. */
  const open = async () => {
    const [key] = (await publicKeysRepo(h.harness.meta).listManagedBy('repairs')).filter((one) => one.revokedAt === null);
    const scope = await publicScopesRepo(h.harness.meta).findById(key!.scopeId);
    const document = JSON.parse(scope!.document) as { resources: { ref: string; expose: string[] }[] };
    const held = await h.harness.deps.publicAccess!.service.heldByKey(h.harness.connectionId, key!.id);
    expect([...held.keys()].sort()).toEqual(document.resources.map((one) => one.ref).sort());
    return Object.fromEntries(document.resources.map((one) => [one.ref.replace('repairs_', ''), one.expose.join()]));
  };
  const view = async () => (await h.service.folderAccess.view({ id: null, label: 'x', kind: 'system', superAdmin: () => Promise.resolve(true), can: () => Promise.resolve(true) } as never, 'repairs'))!;
  const allow = async (log: string) => {
    const code = /publicAccessCode: '([a-z2-9-]+)'/.exec(log)![1]!;
    h.restart({ mode: 'server', apps: { repairs: { publicAccess: true, publicAccessCode: code } } } as never);
    await h.sync();
  };

  it.skipIf(!available)('a stronger sign-in is the same list: open at once under it, with nobody asked', async () => {
    await start([PEOPLE, mine('lookup', ['id', 'note'])]);
    expect(await open()).toEqual({ people_claimed: 'id', visits_claimed: 'id,note' });
    const log = await deploy([PEOPLE, mine('verified', ['id', 'note'])]);
    expect(await open()).toEqual({ people_claimed: 'id', visits_verified: 'id,note' });
    expect(log).not.toContain('asks for more');
    // A list anyone could read, put behind the sign-in: the open one is gone the same moment.
    await h.close();
    await start([PEOPLE, { table: 'visits', methods: ['GET'], select: ['id', 'note'] }]);
    expect(await open()).toEqual({ people_claimed: 'id', visits: 'id,note' });
    await deploy([PEOPLE, mine('lookup', ['id'])]);
    expect(await open()).toEqual({ people_claimed: 'id', visits_claimed: 'id' });
  }, 180_000);

  it.skipIf(!available)('a weaker sign-in waits, and the list goes on under the old one until the yes', async () => {
    await start([PEOPLE, mine('verified', ['id', 'note'])]);
    const log = await deploy([PEOPLE, mine('lookup', ['id', 'note'])]);
    const before = { people_claimed: 'id', visits_verified: 'id,note' };
    expect(await open()).toEqual(before);
    expect(log).toContain('What was allowed goes on as it was. It waits for a yes:\n  - new: GET visits (shows id, note)\nUntil then these go on as before, and a yes puts the new ones in their place:\n  - GET visits (shows id, note)\n');
    expect(log).not.toContain('CLOSED');
    expect((await view()).replaced).toMatchObject({ open: [{ ref: 'repairs_visits_verified', table: 'visits' }], closed: [] });
    // Deployed again without a yes, it still goes on.
    await deploy([PEOPLE, { table: 'items', methods: ['GET'], select: ['id'] }, mine('lookup', ['id', 'note'])]);
    expect(await open()).toEqual(before);
    await allow(await deploy([PEOPLE, mine('lookup', ['id', 'note'])]));
    expect(await open()).toEqual({ people_claimed: 'id', visits_claimed: 'id,note' });
    expect((await view()).replaced).toEqual({ open: [], closed: [] });
    // Taken out with nothing in its place: gone at once.
    await deploy([PEOPLE]);
    expect(await open()).toEqual({ people_claimed: 'id' });
  }, 180_000);

  it.skipIf(!available)('where the old sign-in is gone the list is closed, and the log and the page say so', async () => {
    await start([PEOPLE, mine('verified', ['id', 'note'])]);
    const members = { ...PEOPLE, table: 'members' };
    const theirs = mine('verified', ['id', 'note'], { claimedBy: { table: 'members', column: 'member_id' } });
    const log = await deploy([members, theirs]);
    expect(await open()).toEqual({});
    expect(log).toContain('What was allowed goes on as it was, apart from what is listed as closed.');
    expect(log).toContain('These are CLOSED until then, because this version no longer has the sign-in or the list they were opened through:\n  - GET visits (shows id, note)\n');
    expect((await view()).replaced).toMatchObject({ open: [], closed: [{ ref: 'repairs_visits_verified_2', table: 'visits' }] });
    await allow(log);
    expect(await open()).toEqual({ members_claimed: 'id', visits_verified: 'id,note' });
  }, 180_000);

  it.skipIf(!available)('an entry put in front of two others waits alone, and theirs go on under their new names', async () => {
    const only = (state: string) => ({ filters: [{ column: 'state', op: 'eq', value: state }] });
    const [a, b] = [mine('verified', ['id', 'note'], only('done')), mine('verified', ['id', 'state'], only('new'))];
    await start([PEOPLE, a, b]);
    expect(await open()).toEqual({ people_claimed: 'id', visits_verified: 'id,note', visits_verified_2: 'id,state' });
    const ids = async () => new Map((await publicEndpointsRepo(h.harness.meta).listByConnection(h.harness.connectionId)).map((one) => [one.ref, one.id]));
    const was = await ids();
    const log = await deploy([PEOPLE, mine('verified', ['id'], only('lost')), a, b]);
    expect(await open()).toEqual({ people_claimed: 'id', visits_verified_2: 'id,note', visits_verified_3: 'id,state' });
    expect((await ids()).get('repairs_visits_verified_2')).toBe(was.get('repairs_visits_verified'));
    expect(log.split('\n').filter((line) => line.startsWith('  - '))).toEqual(['  - new: GET visits (shows id)']);
    await allow(log);
    expect(await open()).toEqual({ people_claimed: 'id', visits_verified: 'id', visits_verified_2: 'id,note', visits_verified_3: 'id,state' });
  }, 180_000);
});

// SPDX-License-Identifier: MIT
/**
 * A PERSON'S CALENDAR FEED SHOWS NO MORE THAN THE APP DOES, on SQLite,
 * Postgres and MySQL. The school opens its sessions list only to people who
 * hold something: a class whose fee is not overdue, or a membership. The feed
 * is fetched by the link alone, with no session, so each test keeps the link,
 * closes the list, and fetches again.
 */
import { membershipsRepo, publicKeysRepo, settingsRepo, snapshotsRepo } from '@adminium/meta';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { schoolPeople } from '../../../packages/manifest/test/school-people-fixture.js';
import { installInvoicing, LEGS } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.11' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

type Doc = Record<string, unknown>;
const DAY = 86_400_000;
const when = (offset: number): string => new Date(Date.now() + offset).toISOString().slice(0, 19).replace('T', ' ');
const day = (offset: number): string => new Date(Date.now() + offset).toISOString().slice(0, 10);

/** The sessions a person in the class reads while its fee is not overdue. */
const BY_FEE: Doc = { rows: [{ table: 'class_members', by: 'person_id', where: [{ column: 'left_on', empty: true }, { column: 'fee_due_on', notBefore: 'today', orEmpty: true }], match: { column: 'class_id', row: 'class_id' } }] };
const BY_MEMBERSHIP: Doc = { membership: { table: 'memberships' } };

const school = (holds: Doc, over: Doc = {}): Doc => {
  const doc = schoolPeople({ more: [{ table: 'sessions', methods: ['GET'], select: ['id', 'class_id', 'title', 'starts_at'], level: 'verified', holds, ...over }] });
  const tables = (doc['requiredSchema'] as { tables: { ref: string; columns: Doc[] }[] }).tables;
  tables.find((one) => one.ref === 'class_members')!.columns.push({ ref: 'fee_due_on', type: 'date', nullable: true });
  return doc;
};

describe.each(LEGS)('a calendar feed beside a list for holders — %s', (dialect, available) => {
  let closing: (() => Promise<void>)[] = [];
  afterEach(async () => {
    for (const close of closing.splice(0)) await close();
    closing = [];
  });

  async function open(doc: Doc) {
    const h = await installInvoicing(dialect, doc);
    closing.push(() => h.close());
    await mailReady(h.meta);
    await settingsRepo(h.meta).set('system.publicOrigin', 'https://school.example');
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (2, 'Noor', 'noor@example.com')`);
    await h.rows(`insert into courses (id, title) values (1, 'Spanish')`);
    await h.rows(`insert into classes (id, course_id, name) values (1, 1, 'Tuesday')`);
    await h.rows(`insert into class_members (id, class_id, person_id, left_on, fee_due_on) values (1, 1, 1, null, null), (2, 1, 2, null, null)`);
    await h.rows(`insert into sessions (id, class_id, title, starts_at, ends_at, room) values (1, 1, 'Week 3', '${when(2 * DAY)}', '${when(2 * DAY + 3_600_000)}', 'Room 4'), (2, 1, 'Week 4', '${when(9 * DAY)}', '${when(9 * DAY + 3_600_000)}', 'Room 4')`);
    const shop = await servePublic(h, (h.reply['publicAccess'] as { keys: Record<string, string> }).keys['customer']!);
    closing.unshift(() => shop.close());
    const g = guest(shop, h);
    const linkOf = async (address: string) => {
      const res = await g.request('GET', '/calendar-feed', { session: await g.signIn(address) });
      expect(res.statusCode, res.body).toBe(200);
      return new URL((res.json() as { data: { link: string } }).data.link).pathname;
    };
    const fetched = async (path: string) => {
      const res = await shop.composed.app.inject({ method: 'GET', url: path, remoteAddress: g.from() });
      return { status: res.statusCode, weeks: [...res.body.matchAll(/SUMMARY:(.+)\r/g)].map((one) => one[1]), body: res.body };
    };
    return { h, shop, g, linkOf, fetched };
  }

  it.skipIf(!available)('a fee that falls overdue empties it, and a fee paid fills it again', async () => {
    const { h, linkOf, fetched } = await open(school(BY_FEE));
    const link = await linkOf('mia@example.com');
    const noors = await linkOf('noor@example.com');
    expect((await fetched(link)).weeks).toEqual(['Week 3', 'Week 4']);
    await h.rows(`update class_members set fee_due_on = '${day(-3 * DAY)}' where id = 1`);
    const shut = await fetched(link);
    // The link still opens, with nothing in it: no title, time or place.
    expect(shut).toMatchObject({ status: 200, weeks: [] });
    expect(shut.body).not.toContain('Room 4');
    expect((await fetched(noors)).weeks).toEqual(['Week 3', 'Week 4']);
    await h.rows(`update class_members set fee_due_on = '${day(3 * DAY)}' where id = 1`);
    expect((await fetched(link)).weeks).toEqual(['Week 3', 'Week 4']);
  });

  it.skipIf(!available)('a membership that ends empties it', async () => {
    const { h, linkOf, fetched } = await open(school(BY_MEMBERSHIP));
    const link = await linkOf('mia@example.com');
    // In the class, and never a member.
    expect((await fetched(link)).weeks).toEqual([]);
    const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
    const repo = membershipsRepo(h.meta);
    const made = await repo.start({ connectionId: h.connectionId, appKey: 'studio', membersTable: tables.find((one) => one.name === 'memberships')!.id, customerKey: '1', way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active' });
    if (!made.ok) throw new Error('slot taken');
    const member = (await repo.move(made.membership.id, made.membership.version, { paidThrough: Date.now() + 20 * DAY }))!;
    expect((await fetched(link)).weeks).toEqual(['Week 3', 'Week 4']);
    await repo.move(member.id, member.version, { status: 'ended', paidThrough: Date.now() - DAY });
    expect((await fetched(link)).weeks).toEqual([]);
  });

  it.skipIf(!available)('is empty where the list is read only with a parent open to holders', async () => {
    const doc = school(BY_MEMBERSHIP, { holds: undefined, visibleWith: { table: 'classes', via: 'class_id', holds: true } });
    const entries = (doc as { publicAccess: Doc[] }).publicAccess;
    entries.push({ table: 'classes', methods: ['GET'], select: ['id', 'name'], level: 'verified', holds: BY_MEMBERSHIP });
    (doc as { compatibility: Doc }).compatibility['minAdminiumVersion'] = '0.4.11';
    const { linkOf, fetched } = await open(doc);
    // In the class, with no membership: the app shows no session, and neither does the feed.
    const shut = await fetched(await linkOf('mia@example.com'));
    expect(shut).toMatchObject({ status: 200, weeks: [] });
    expect(shut.body).not.toContain('Room 4');
  });

  it.skipIf(!available)('keeps the list’s own filters, and opens nothing once the app has no customer key', async () => {
    const { h, linkOf, fetched } = await open(school(BY_FEE, { filters: [{ column: 'title', op: 'neq', value: 'Week 4' }] }));
    const link = await linkOf('mia@example.com');
    expect((await fetched(link)).weeks).toEqual(['Week 3']);
    const keys = publicKeysRepo(h.meta);
    const key = (await keys.newestLiveByAppAndConnection('studio', 'customer', h.connectionId))!;
    await keys.revoke(key.id);
    expect((await fetched(link)).weeks).toEqual([]);
  });
});

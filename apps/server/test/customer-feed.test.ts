// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A PERSON'S OWN CALENDAR FEED, on SQLite, Postgres and MySQL. A signed-in
 * student gets a private link to the sessions of the classes they are in: the
 * title, the times and the room, nothing else; a class they left drops out;
 * renewing or stopping the link ends the old one at once, and a row that comes
 * to hold another address opens nothing.
 */
import { settingsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { schoolPeople } from '../../../packages/manifest/test/school-people-fixture.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.16' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

const DAY = 86_400_000;
const when = (offset: number): string => new Date(Date.now() + offset).toISOString().slice(0, 19).replace('T', ' ');

describe.each(LEGS)('a person’s own calendar feed — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  const s: Record<'mia' | 'noor', string> = {} as never;

  const linkOf = async (session: string, method: 'GET' | 'POST' | 'DELETE' = 'GET') => {
    const res = await g.request(method, method === 'POST' ? '/calendar-feed/renew' : '/calendar-feed', { session, ...(method === 'POST' ? { payload: {} } : {}) });
    expect(res.statusCode, res.body).toBe(200);
    return (res.json() as { data: { link: string | null } }).data.link;
  };
  const fetchFeed = async (link: string) => {
    const path = new URL(link).pathname;
    return shop.composed.app.inject({ method: 'GET', url: path, remoteAddress: g.from() });
  };

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, schoolPeople());
    await mailReady(h.meta);
    await settingsRepo(h.meta).set('system.publicOrigin', 'https://school.example');
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (2, 'Noor', 'noor@example.com')`);
    await h.rows(`insert into courses (id, title) values (1, 'Spanish')`);
    await h.rows(`insert into classes (id, course_id, name) values (1, 1, 'Tuesday'), (2, 1, 'Thursday')`);
    await h.rows(`insert into class_members (id, class_id, person_id, left_on) values (1, 1, 1, null), (2, 2, 1, '2026-11-01'), (3, 2, 2, null)`);
    await h.rows(
      `insert into sessions (id, class_id, title, starts_at, ends_at, room, meeting_link) values
        (1, 1, 'Spanish B1, week 3', '${when(2 * DAY)}', '${when(2 * DAY + 3_600_000)}', 'Room 4', 'https://meet.example/secret'),
        (2, 2, 'Spanish B1, Thursday', '${when(3 * DAY)}', '${when(3 * DAY + 3_600_000)}', 'Room 9', null),
        (3, 1, 'Spanish B1, far ahead', '${when(100 * DAY)}', '${when(100 * DAY + 3_600_000)}', null, null)`,
    );
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    g = guest(shop, h);
    s.mia = await g.signIn('mia@example.com');
    s.noor = await g.signIn('noor@example.com');
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await h.close();
  });

  it.skipIf(!available)('holds the sessions of the classes the person is in, by title, time and room alone', async () => {
    const link = await linkOf(s.mia);
    expect(link).toMatch(/^https:\/\/school\.example\/x\/cal\/.+\.ics$/);
    // Asked again, a link that opens the same feed, until it is renewed.
    expect((await fetchFeed((await linkOf(s.mia))!)).statusCode).toBe(200);
    const feed = await fetchFeed(link!);
    expect(feed.statusCode, feed.body).toBe(200);
    expect(feed.headers['content-type']).toContain('text/calendar');
    expect(feed.body).toContain('SUMMARY:Spanish B1\\, week 3');
    expect(feed.body).toContain('LOCATION:Room 4');
    // Not a class they left, not past the window, never a meeting link.
    expect(feed.body).not.toContain('Thursday');
    expect(feed.body).not.toContain('far ahead');
    expect(feed.body).not.toContain('meet.example');
    // Noor's is hers.
    const hers = await fetchFeed((await linkOf(s.noor))!);
    expect(hers.body).toContain('Spanish B1\\, Thursday');
    expect(hers.body).not.toContain('week 3');
  });

  it.skipIf(!available)('drops a class at once when the person leaves it', async () => {
    const link = (await linkOf(s.mia))!;
    await h.rows(`update class_members set left_on = '2026-12-01' where id = 1`);
    expect((await fetchFeed(link)).body).not.toContain('week 3');
    await h.rows(`update class_members set left_on = null where id = 1`);
  });

  it.skipIf(!available)('ends the old link on a renew, on a stop, and when the row holds another address', async () => {
    const old = (await linkOf(s.mia))!;
    const fresh = (await linkOf(s.mia, 'POST'))!;
    expect(fresh).not.toBe(old);
    expect((await fetchFeed(old)).statusCode).toBe(404);
    expect((await fetchFeed(fresh)).statusCode).toBe(200);
    // A made-up link and a link with one character changed: the same answer.
    expect((await fetchFeed('https://school.example/x/cal/nothing.ics')).statusCode).toBe(404);
    expect((await fetchFeed(fresh.replace(/.\.ics$/, (end) => `${end[0] === 'A' ? 'B' : 'A'}.ics`))).statusCode).toBe(404);
    await h.rows(`update customers set email = 'mia.new@example.com' where id = 1`);
    expect((await fetchFeed(fresh)).statusCode).toBe(404);
    await h.rows(`update customers set email = 'mia@example.com' where id = 1`);
    expect((await fetchFeed(fresh)).statusCode).toBe(200);
    expect(await linkOf(s.mia, 'DELETE')).toBeNull();
    expect((await fetchFeed(fresh)).statusCode).toBe(404);
  });

  it.skipIf(!available)('is given to a signed-in person only', async () => {
    expect((await g.request('GET', '/calendar-feed', {})).statusCode).toBe(404);
  });
});

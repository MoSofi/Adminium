// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A PERSON'S LEAVE FEED, on SQLite, Postgres and MySQL: their own days as a
 * colleague is told of them, each "Away", and nobody else's; whole days; a link
 * that a renew ends, and that stops with the account. The window is counted from the holder's own today, in their
 * location's zone. Run it once more with `TZ=Pacific/Kiritimati`.
 */
import { leaveCore } from '@adminium/manifest';
import { calendarFeedsRepo, LEAVE_FEED_TABLE, rolesRepo, settingsRepo, userPrefsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { dayOff, entriesOf, feedCalls, feedWorld, icsLines, ORIGIN, withTypeNames } from './leave-feed.helpers.js';
import { clearLeave, LEAVE_NOW, leaveDoorWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';
import { LEGS } from './whole-server.helpers.js';

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a person's leave feed [${dialect}]`, () => {
    let w: LeaveWorld;
    let now = LEAVE_NOW;
    let calls: ReturnType<typeof feedCalls>;
    const zone = (name: string) => w.rows(`UPDATE ${w.real('locations')} SET time_zone = '${name}' WHERE id = '1'`);
    const made = () => calls.fetch(`${ORIGIN}/x/cal/${'A'.repeat(90)}.ics`);

    beforeAll(async () => {
      w = await leaveDoorWorld(dialect, withTypeNames(), [], () => now);
      await feedWorld(w);
      calls = feedCalls(w);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      now = LEAVE_NOW;
      await clearLeave(w);
      await zone('Europe/London');
    });

    const away = (from: string, until: string) => ({ title: 'Away', from, until });
    /** Everything but its UIDs (digests), which could spell anything. */
    const said = (body: string) => icsLines(body).filter((line) => !line.startsWith('UID:')).join('\n');

    it('holds the person\'s own days as a colleague is told of them: leave ahead shows, each entry Away', async () => {
      for (const day of ['2026-12-07', '2026-12-08', '2026-12-09']) await dayOff(w, { person: PERSON.ann, who: 'ann', type: TYPE.annual, day });
      await dayOff(w, { person: PERSON.ann, who: 'ann', type: TYPE.annual, day: '2026-12-10', part: 'am' });
      // Not away: a request still waiting, and a public holiday inside an allowance.
      await dayOff(w, { person: PERSON.ann, who: 'ann', type: TYPE.annual, day: '2026-12-14', state: 'pending' });
      await dayOff(w, { person: PERSON.ann, who: 'ann', type: TYPE.annual, day: '2026-12-25', request: null });
      const body = await calls.body(await calls.link('ann'));
      expect(entriesOf(body)).toEqual([away('20261207', '20261210'), away('20261210', '20261211')]);
      // The type's own name is kept by the app, and never reaches the feed.
      expect(said(body)).not.toMatch(/annual|leave|morning|afternoon|approved|pending/i);
      expect(icsLines(body).filter((line) => /^(URL|LOCATION|ATTENDEE|ORGANIZER)/.test(line))).toEqual([]);
      expect(icsLines(body).filter((line) => line.startsWith('DESCRIPTION:') && line !== 'DESCRIPTION:')).toEqual([]);
    });

    it('a sick day and a day of holiday are the same entry', async () => {
      await dayOff(w, { person: PERSON.ann, who: 'ann', type: TYPE.sick, day: '2026-11-17', state: 'reported' });
      await dayOff(w, { person: PERSON.bob, who: 'bob', type: TYPE.annual, day: '2026-11-17' });
      const [sick, holiday] = [await calls.body(await calls.link('ann')), await calls.body(await calls.link('bob'))];
      expect(entriesOf(sick)).toEqual([away('20261117', '20261118')]);
      expect(entriesOf(holiday)).toEqual(entriesOf(sick));
      // Line for line the same, but for the moment it was made and the UIDs.
      const bare = (body: string) => said(body).replace(/^DTSTAMP:.*$/gm, '');
      expect(bare(sick)).toBe(bare(holiday));
      expect(said(sick)).not.toMatch(/sick|reported/i);
    });

    it('a running absence stops at today, whatever its type', async () => {
      for (const day of ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20']) await dayOff(w, { person: PERSON.ann, who: 'ann', type: TYPE.annual, day });
      for (const day of ['2026-11-17', '2026-11-18']) await dayOff(w, { person: PERSON.bob, who: 'bob', type: TYPE.sick, day, state: 'reported' });
      expect(entriesOf(await calls.body(await calls.link('ann')))).toEqual([away('20261116', '20261118')]);
      expect(entriesOf(await calls.body(await calls.link('bob')))).toEqual([away('20261117', '20261118')]);
    });

    it('a discreet type is hidden before its first day, then shows only up to today', async () => {
      for (const day of ['2026-12-01', '2026-12-02']) await dayOff(w, { person: PERSON.ann, who: 'ann', type: TYPE.parental, day });
      const url = await calls.link('ann');
      expect(entriesOf(await calls.body(url))).toEqual([]);
      now = Date.UTC(2026, 11, 1, 10, 0);
      expect(entriesOf(await calls.body(url))).toEqual([away('20261201', '20261202')]);
      now = Date.UTC(2026, 11, 2, 10, 0);
      expect(entriesOf(await calls.body(url))).toEqual([away('20261201', '20261203')]);
      expect(said(await calls.body(url))).not.toMatch(/parental/i);
    });

    it('holds nobody else\'s days: not a manager\'s reports, a manager\'s manager\'s, a cover\'s or HR\'s', async () => {
      await dayOff(w, { person: PERSON.ann, who: 'ann', type: TYPE.annual, day: '2026-12-07' });
      await dayOff(w, { person: PERSON.ann, who: 'ann', type: TYPE.sick, day: '2026-11-17', state: 'reported' });
      await w.rows(`INSERT INTO ${w.real('covers')} (for_user_id, cover_user_id, from_day, to_day) VALUES ('${w.ids['max']!}', '${w.ids['nia']!}', '2026-11-16', '2026-12-31')`);
      for (const who of ['max', 'bob', 'cora', 'nia', 'hana']) {
        const body = await calls.body(await calls.link(who));
        expect(entriesOf(body), who).toEqual([]);
        expect(body, who).not.toContain('Ann');
        // An empty calendar is still a valid one.
        expect(icsLines(body), who).toContain('BEGIN:VFREEBUSY');
      }
    });

    it('is a valid calendar of whole days: named Away, stable UIDs, a version tag that ignores the fetch', async () => {
      for (const day of ['2026-12-07', '2026-12-08']) await dayOff(w, { person: PERSON.ann, who: 'ann', type: TYPE.annual, day });
      const url = await calls.link('ann');
      const first = await calls.fetch(url);
      now += 3_600_000;
      const second = await calls.fetch(url);
      expect(first.headers['content-type']).toBe('text/calendar; charset=utf-8');
      expect(first.headers['cache-control']).toBe('private, no-store');
      expect(first.headers['etag']).toBe(second.headers['etag']);
      expect(first.body).not.toBe(second.body);
      expect((await calls.fetch(url, { 'if-none-match': String(first.headers['etag']) })).statusCode).toBe(304);
      const lines = icsLines(first.body);
      expect(first.body.endsWith('\r\n')).toBe(true);
      expect(first.body.split('\r\n').every((line) => Buffer.byteLength(line, 'utf8') <= 75)).toBe(true);
      expect(lines[0]).toBe('BEGIN:VCALENDAR');
      expect(lines.at(-1)).toBe('END:VCALENDAR');
      expect(lines).toContain('X-WR-CALNAME:Away');
      expect(lines.some((line) => line.startsWith('METHOD'))).toBe(false);
      expect(lines.filter((line) => /^DT(START|END)/.test(line))).toEqual(['DTSTART;VALUE=DATE:20261207', 'DTEND;VALUE=DATE:20261209']);
      const uids = (body: string) => icsLines(body).filter((line) => line.startsWith('UID:'));
      expect(uids(first.body)).toEqual(uids(second.body));
      expect(uids(first.body)[0]).toMatch(/^UID:leave-[A-Za-z0-9_-]{32}@\S+$/);
      expect(first.body).not.toContain(w.ids['ann']!);
    });

    it('says "Away" in the holder\'s language: their account\'s, else the install\'s, and stays a valid calendar', async () => {
      await dayOff(w, { person: PERSON.ann, who: 'ann', type: TYPE.annual, day: '2026-12-07' });
      await dayOff(w, { person: PERSON.bob, who: 'bob', type: TYPE.sick, day: '2026-11-17', state: 'reported' });
      const [ann, bob] = [await calls.link('ann'), await calls.link('bob')];
      const titled = (body: string) => icsLines(body).filter((line) => /^(SUMMARY|X-WR-CALNAME):/.test(line));
      const valid = (body: string) => {
        expect(body.endsWith('\r\n')).toBe(true);
        expect(body.split('\r\n').every((line) => Buffer.byteLength(line, 'utf8') <= 75)).toBe(true);
        expect([icsLines(body)[0], icsLines(body).at(-1)]).toEqual(['BEGIN:VCALENDAR', 'END:VCALENDAR']);
      };
      try {
        // Ann reads German; the install reads Arabic, so Bob, who chose nothing, does too.
        await userPrefsRepo(w.meta).set(w.ids['ann']!, { locale: 'de_DE' });
        await settingsRepo(w.meta).set('locale.default', 'ar_EG');
        const [german, arabic] = [await calls.body(ann), await calls.body(bob)];
        expect(titled(german)).toEqual(['X-WR-CALNAME:Abwesend', 'SUMMARY:Abwesend']);
        expect(entriesOf(german)).toEqual([{ title: 'Abwesend', from: '20261207', until: '20261208' }]);
        expect(titled(arabic)).toEqual(['X-WR-CALNAME:غياب', 'SUMMARY:غياب']);
        expect(entriesOf(arabic)).toEqual([{ title: 'غياب', from: '20261117', until: '20261118' }]);
        for (const body of [german, arabic]) valid(body);
        expect(said(german)).not.toMatch(/annual|urlaub|away/i);
        expect(said(arabic)).not.toMatch(/sick|reported|away/i);
        // Ann's own choice gone, she reads the install's language too.
        await userPrefsRepo(w.meta).set(w.ids['ann']!, { locale: null });
        expect(titled(await calls.body(ann))).toEqual(['X-WR-CALNAME:غياب', 'SUMMARY:غياب']);
      } finally {
        await userPrefsRepo(w.meta).set(w.ids['ann']!, { locale: null });
        await settingsRepo(w.meta).set('locale.default', 'en_US');
      }
      expect(titled(await calls.body(ann))).toEqual(['X-WR-CALNAME:Away', 'SUMMARY:Away']);
    });

    it('a renew ends the old link at once, with the answer a made-up link gets', async () => {
      const old = await calls.link('ann');
      expect(await calls.link('ann')).not.toBe(old);
      expect((await calls.fetch(old)).statusCode).toBe(200);
      const renewed = await w.send('ann', 'POST', `/api/v1/leave/${w.connectionId}/feed/renew`);
      expect(renewed.statusCode, renewed.body).toBe(200);
      const fresh = (JSON.parse(renewed.body) as { data: { link: string } }).data.link;
      const dead = await calls.fetch(old);
      const none = await made();
      expect([dead.statusCode, dead.body, dead.headers['cache-control']]).toEqual([404, none.body, none.headers['cache-control']]);
      expect((await calls.fetch(fresh)).statusCode).toBe(200);
      const audit = await w.meta.db.selectFrom('adminium_audit_log').select(['action', 'actorId']).where('action', '=', 'leave.feed.renew').execute();
      expect(audit.at(-1)).toEqual({ action: 'leave.feed.renew', actorId: w.ids['ann'] });
    });

    it('stops with the account: an ended access, a suspension, a role taken away', async () => {
      await dayOff(w, { person: PERSON.ann, who: 'ann', type: TYPE.annual, day: '2026-12-07' });
      const url = await calls.link('ann');
      const none = (await made()).body;
      const users = w.meta.db.updateTable('adminium_users').where('id', '=', w.ids['ann']!);
      // An end still ahead changes nothing; once it has passed, the feed is gone.
      await users.set({ accessEndsAt: Date.now() + 3_600_000 }).execute();
      expect((await calls.fetch(url)).statusCode).toBe(200);
      await users.set({ accessEndsAt: Date.now() - 1 }).execute();
      expect([(await calls.fetch(url)).statusCode, (await calls.fetch(url)).body]).toEqual([404, none]);
      await users.set({ accessEndsAt: null }).execute();
      expect((await calls.fetch(url)).statusCode).toBe(200);
      await usersRepo(w.meta).updateStatus(w.ids['ann']!, 'suspended');
      expect((await calls.fetch(url)).statusCode).toBe(404);
      await usersRepo(w.meta).updateStatus(w.ids['ann']!, 'active');
      expect((await calls.fetch(url)).statusCode).toBe(200);
      const roles = await rolesRepo(w.meta).rolesForUser(w.ids['ann']!);
      for (const role of roles) await rolesRepo(w.meta).removeFromUser(w.ids['ann']!, role.id);
      expect((await calls.fetch(url)).statusCode).toBe(404);
      for (const role of roles) await rolesRepo(w.meta).assignToUser(w.ids['ann']!, role.id, null, Date.now());
      expect((await calls.fetch(url)).statusCode).toBe(200);
      // With its nonce gone (an erasure, a rehire), the link never opens again.
      expect(await calendarFeedsRepo(w.meta).deleteFor({ tableName: LEAVE_FEED_TABLE, rowKey: w.ids['ann']! })).toBe(1);
      expect((await calls.fetch(url)).statusCode).toBe(404);
    });

    it('is the asker\'s own: nobody who is no person here gets a link, and a key gets none', async () => {
      expect((await w.get('owner', `/api/v1/leave/${w.connectionId}/feed`)).statusCode).toBe(404);
      expect((await w.send('owner', 'POST', `/api/v1/leave/${w.connectionId}/feed/renew`)).statusCode).toBe(404);
      expect((await w.app.inject({ method: 'GET', url: `/api/v1/leave/${w.connectionId}/feed` })).statusCode).toBe(401);
      expect((await w.get('ann', `/api/v1/leave/not-a-connection/feed`)).statusCode).toBe(404);
    });

    it('counts its window from the holder\'s own today, in their location\'s zone', async () => {
      // 23:30 in London is already the next day on Kiritimati (UTC+14).
      now = Date.UTC(2026, 10, 17, 23, 30);
      const edges = ['2026-11-10', '2026-11-11', '2027-01-16', '2027-01-17'];
      for (const day of edges) await dayOff(w, { person: PERSON.ann, who: 'ann', type: TYPE.annual, day, part: 'am' });
      const url = await calls.link('ann');
      const seen = async () => entriesOf(await calls.body(url)).map((one) => one.from);
      const window = (name: string) => {
        const today = leaveCore.dayInZone(now, name);
        return edges.filter((day) => day >= leaveCore.addDays(today, -leaveCore.AWAY_DAYS_BACK) && day <= leaveCore.addDays(today, leaveCore.AWAY_DAYS_AHEAD)).map((day) => day.replace(/-/g, ''));
      };
      expect(leaveCore.dayInZone(now, 'Europe/London')).toBe('2026-11-17');
      expect(await seen()).toEqual(window('Europe/London'));
      expect(await seen()).toEqual(['20261110', '20261111', '20270116']);
      await zone('Pacific/Kiritimati');
      expect(leaveCore.dayInZone(now, 'Pacific/Kiritimati')).toBe('2026-11-18');
      expect(await seen()).toEqual(window('Pacific/Kiritimati'));
      expect(await seen()).toEqual(['20261111', '20270116', '20270117']);
    });
  });
}

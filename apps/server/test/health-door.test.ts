// SPDX-License-Identifier: MIT
/**
 * HEALTH ANSWERS, on the whole server and each engine: who gives them, whose
 * yes they need, who of the staff reads them and on which days, and when they
 * go. Every reader is asked as the role itself.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { readLogRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { rowLimitContextOf } from '../src/crud/row-limit-context.js';
import { rowLimitFor } from '../src/crud/row-limit.js';
import { throughLoggedDoor } from '../src/crud/read-log-door.js';
import { resolvePermissionSet } from '../src/rbac/resolver.js';
import { LEGS } from './invoicing-install.helpers.js';
import { ANSWERS, DAY, HEALTH, MARKER, onDay, studioWorld, type Doc, type StudioWorld } from './special-world.helpers.js';
import { published } from './forms-door.helpers.js';

// The release that reads these words, whatever this checkout's own number still says.
vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: '0.4.9' }));

const reason = (reply: { body: string }): string | undefined => (JSON.parse(reply.body) as Doc)['error']?.params?.reason;

describe.each(LEGS)('health answers — %s', (dialect, available) => {
  let w: StudioWorld;
  const health = (who: string | null, forChild?: number) => w.me('GET', `/health${forChild === undefined ? '' : `?for=${String(forChild)}`}`, who);
  const give = (who: string, over: Doc = {}) => w.me('PUT', '/health', who, { ...ANSWERS, ...over });
  /** What stands for the answers as this reader is shown them now. */
  const seen = async (who: string, forChild?: number): Promise<string> => (await health(who, forChild)).json()['data'].kept.seen;
  const answerOf = async (person: number): Promise<Doc | undefined> => (await w.rows('health_answers')).find((row) => row['person_key'] === String(person));
  const consentOf = async (person: number): Promise<Doc | undefined> => (await w.rows('health_consents')).find((row) => Number(row['person_id']) === person);
  /** What a member of staff opens of a person's answers, by the key the consent holds (or the row's own). */
  const opened = async (who: string, person: number) => {
    const row = await answerOf(person);
    return w.as(who, 'GET', w.data('health_answers', `/${String(row!['id'])}`));
  };
  const listed = async (who: string): Promise<number[]> => {
    const reply = await w.as(who, 'GET', w.data('health_consents'));
    return reply.statusCode === 200 ? (reply.json()['data'] as Doc[]).map((row) => Number(row['person_id'])).sort() : [-reply.statusCode];
  };

  beforeAll(async () => {
    if (available) w = await studioWorld(dialect);
  }, 300_000);
  afterAll(async () => {
    await w?.close();
  });

  it.skipIf(!available)('are asked of a person signed in with a proved mailbox, and of nobody else', async () => {
    const reply = await health('lena');
    expect(reply.statusCode, reply.body).toBe(200);
    expect(reply.json()['data']).toMatchObject({ form: { consent: { version: 2 } }, kept: null, may: { answer: true, why: null, both: false } });
    expect((await health(null)).statusCode).toBe(404);
    // The ordinary forms door knows nothing of the form.
    const stranger = await w.served.composed.app.inject({ method: 'GET', url: '/x/health' });
    expect(stranger.body).not.toContain('Anything your instructor');
  });

  it.skipIf(!available)('need their own yes, to the words as they stand', async () => {
    expect(reason(await give('lena', { consent: false }))).toBe('consent');
    const old = await give('lena', { version: 1 });
    expect([old.statusCode, reason(old)]).toEqual([409, 'version']);
    const odd = await give('lena', { values: { qany: 'yes', qwhat: 'x'.repeat(3000) } });
    expect(odd.statusCode).toBe(400);
    expect(odd.body).not.toContain('xxx');
    expect(await w.rows('health_answers')).toHaveLength(0);
    expect(await w.rows('health_consents')).toHaveLength(0);
  });

  it.skipIf(!available)('are kept in one write with the consent, and read back by the person themself', async () => {
    const given = await give('lena');
    expect(given.statusCode, given.body).toBe(200);
    expect(given.json()['data']).toEqual({ state: 'kept', version: 2 });
    const [answer, consent] = [await answerOf(1), await consentOf(1)];
    expect(String(consent!['answer_id'])).toBe(String(answer!['id']));
    expect(answer).toMatchObject({ app: 'studio', person_table: 'studio:people', given_by: null, consent_version: 2 });
    const mine = (await health('lena')).json()['data'].kept;
    expect(mine).toMatchObject({ state: 'kept', values: { qwhat: MARKER }, givenBy: 'self', yours: false });
    // Given again: in place of the old ones, never beside them.
    expect((await give('lena')).statusCode).toBe(200);
    expect((await w.rows('health_answers')).filter((row) => row['person_key'] === '1')).toHaveLength(1);
    expect((await answerOf(1))!['id']).not.toBe(answer!['id']);
    // Nobody else's session finds them.
    expect((await health('paul')).json()['data'].kept).toBeNull();
    expect((await health('paul', 1)).statusCode).toBe(403);
  });

  it.skipIf(!available)('of a child are the guardian’s to give, and never the child’s or a stranger’s', async () => {
    expect((await give('paul', { for: '3' })).statusCode).toBe(403);
    const given = await give('jana', { for: '3' });
    expect(given.statusCode, given.body).toBe(200);
    expect(given.json()['data'].state).toBe('kept');
    expect(await answerOf(3)).toMatchObject({ given_by: '2' });
    expect(Number((await consentOf(3))!['given_by_id'])).toBe(2);
    // The guardian's look is written down; the link ended, they see nothing.
    expect((await health('jana', 3)).json()['data'].kept.givenBy).toBe('guardian');
    await w.set('guardian_links', 1, { state: 'ended' });
    expect((await health('jana', 3)).statusCode).toBe(403);
    await w.set('guardian_links', 1, { state: 'active' });
  });

  it.skipIf(!available)('are not a child’s to give, though the child signs in themself', async () => {
    const [tom] = (await w.rows('people')).filter((row) => Number(row['id']) === 4);
    const born = new Date(Date.now() - 14 * 365.25 * DAY).toISOString().slice(0, 10);
    await w.set('people', 4, { born_on: born });
    const given = await give('tom');
    expect([given.statusCode, reason(given)]).toEqual([403, 'guardian-only']);
    expect((await health('tom')).json()['data'].may).toMatchObject({ answer: false, why: 'guardian-only' });
    expect(await answerOf(4)).toBeUndefined();
    await w.set('people', 4, { born_on: tom!['born_on'] });
  });

  it.skipIf(!available)('between sixteen and eighteen wait for both, and are read by no one on the staff until then', async () => {
    const given = await give('tom');
    expect(given.json()['data'].state).toBe('waiting');
    expect(await consentOf(4)).toBeUndefined();
    expect((await opened('olga', 4)).statusCode).toBe(404);
    // Not agreed to twice by the same one.
    expect(reason(await w.me('POST', '/health/agree', 'tom', { consent: true, version: 2, seen: 'x' }))).toBe('nothing');
    expect((await health('jana', 4)).json()['data'].kept.yours).toBe(true);
    expect(reason(await w.me('POST', '/health/agree', 'jana', { for: '4', consent: false, version: 2, seen: await seen('jana', 4) }))).toBe('consent');
    const agreed = await w.me('POST', '/health/agree', 'jana', { for: '4', consent: true, version: 2, seen: await seen('jana', 4) });
    expect(agreed.statusCode, agreed.body).toBe(200);
    expect(await consentOf(4)).toBeDefined();
    expect((await opened('olga', 4)).statusCode).toBe(200);
    expect(reason(await w.me('POST', '/health/confirm', 'tom', { consent: true, version: 2, seen: await seen('tom') }))).toBe('both');
    // Turned eighteen: theirs alone, the guardian sees nothing more.
    const born = (await w.rows('people')).find((row) => Number(row['id']) === 4)!['born_on'];
    await w.set('people', 4, { born_on: `${String(new Date().getUTCFullYear() - 18)}-01-01` });
    expect(reason(await health('jana', 4))).toBe('self-only');
    expect(reason(await w.me('DELETE', '/health?for=4', 'jana'))).toBe('self-only');
    await w.set('people', 4, { born_on: born });
  });

  it.skipIf(!available)('are agreed to as they were read: changed since, the yes is to nothing', async () => {
    const asthma = { for: '4', values: { qany: 'yes', qwhat: 'asthma' } };
    expect((await give('jana', asthma)).json()['data'].state).toBe('waiting');
    const read = await seen('tom');
    // Read twice, the same mark; and a yes that says nothing of what was read is none.
    expect(await seen('tom')).toBe(read);
    expect((await w.me('POST', '/health/agree', 'tom', { consent: true, version: 2 })).statusCode).toBe(400);
    expect((await give('jana', { ...asthma, values: { qany: 'yes', qwhat: 'epilepsy' } })).json()['data'].state).toBe('waiting');
    const late = await w.me('POST', '/health/agree', 'tom', { consent: true, version: 2, seen: read });
    expect([late.statusCode, reason(late)], late.body).toEqual([409, 'changed']);
    expect(late.body).not.toContain('epilepsy');
    expect(await consentOf(4)).toBeUndefined();
    expect((await answerOf(4))!['agreed_at']).toBeNull();
    // Sent and pressed at once: whichever is first, no yes to what was not read.
    for (let i = 0; i < 4; i += 1) {
      const shown = await seen('tom');
      await Promise.all([give('jana', { ...asthma, values: { qany: 'yes', qwhat: `round ${String(i)}` } }), w.me('POST', '/health/agree', 'tom', { consent: true, version: 2, seen: shown })]);
      const kept = (await health('tom')).json()['data'].kept;
      if (kept.seen !== shown) expect([kept.state, await consentOf(4)], String(i)).toEqual(['waiting', undefined]);
      else expect(kept.state).toBe('kept');
      if (kept.state === 'kept') expect((await give('jana', asthma)).statusCode).toBe(200);
    }
    const agreed = await w.me('POST', '/health/agree', 'tom', { consent: true, version: 2, seen: await seen('tom') });
    expect(agreed.statusCode, agreed.body).toBe(200);
    // "Still right" too is said of what was read.
    const old = await seen('lena');
    expect((await give('lena')).statusCode).toBe(200);
    expect(reason(await w.me('POST', '/health/confirm', 'lena', { consent: true, version: 2, seen: old }))).toBe('changed');
    // Pressed twice, it is said twice.
    const still = { consent: true, version: 2, seen: await seen('lena') };
    for (let i = 0; i < 2; i += 1) expect((await w.me('POST', '/health/confirm', 'lena', still)).statusCode).toBe(200);
  });

  it.skipIf(!available)('are not taken from somebody whose age nobody knows', async () => {
    expect((await health('marco')).json()['data'].may).toMatchObject({ answer: false, why: 'age-unknown' });
    expect(reason(await give('marco'))).toBe('age-unknown');
  });

  it.skipIf(!available)('are read by the owner one at a time, each open written down with whose and never what', async () => {
    const reply = await opened('olga', 1);
    expect(reply.statusCode, reply.body).toBe(200);
    expect(reply.body).toContain(MARKER);
    expect(reply.body).toContain('Anything your instructor should know?');
    const [line] = await readLogRepo(w.h.meta).list({ limit: 1 });
    expect(line).toMatchObject({ actorId: w.staff['olga']!.id, tableRef: w.id['health_answers'], subjectKey: '1', door: 'record' });
    // No page of them, for the owner either.
    const page = await w.as('olga', 'GET', w.data('health_answers'));
    expect(page.statusCode).toBe(403);
    // The log names the person, not the row.
    const log = await w.as('olga', 'GET', '/api/v1/privacy/records/log?limit=10');
    expect(log.statusCode, log.body).toBe(200);
    expect(log.body).toContain('Lena');
    expect(log.body).not.toContain(MARKER);
  });

  it.skipIf(!available)('say to whoever builds the form which app asks, and how long it keeps them', async () => {
    const status = await w.as('fred', 'GET', '/api/v1/forms/status');
    expect(status.statusCode, status.body).toBe(200);
    expect(status.json()['data'].health).toEqual([{ app: 'studio', name: 'Studio', days: 30, months: 12 }]);
    expect((await w.as('mia', 'GET', '/api/v1/forms/status')).statusCode).toBe(403);
  });

  it.skipIf(!available)('are counted for the add-on’s own staff, one bare figure, and the count is written down', async () => {
    const url = '/api/v1/add-ons/forms/forms/health-1/summary';
    const counted = await w.as('fred', 'GET', url);
    expect(counted.statusCode, counted.body).toBe(200);
    expect(counted.json()['data']).toEqual({ total: 3, byLanguage: {}, recommendScore: null, questions: {}, invited: null, answered: null });
    const [line] = await readLogRepo(w.h.meta).list({ limit: 1 });
    expect(line).toMatchObject({ actorId: w.staff['fred']!.id, door: 'count', subjectKey: null, tableRef: w.id['health_answers'] });
    expect((await w.as('mia', 'GET', url)).statusCode).toBe(403);
  });

  describe.skipIf(!available)('and an instructor', () => {
    const book = async (id: number, person: number, instructor: number, startsAt: number, state = 'booked') => {
      await w.put('sessions', [{ id, title: `Class ${String(id)}`, location: 'Ottensen', instructor_id: instructor, starts_at: w.stamp(startsAt) }]);
      await w.put('bookings', [{ id, session_id: id, person_id: person, state, instructor_id: instructor, starts_at: w.stamp(startsAt) }]);
    };

    it('reads the answers of who is booked into their own class from the day before to its day', async () => {
      await book(1, 1, 1, onDay(1, 18 * 60));
      expect(await listed('anna')).toEqual([1]);
      const reply = await opened('anna', 1);
      expect(reply.statusCode, reply.body).toBe(200);
      // What the add-on lets an app read, and nothing about who else has a part in it.
      expect(reply.json()['data'].values).toBeDefined();
      expect(reply.json()['data'].person_key).toBeUndefined();
      // Another instructor, who has a class of his own with somebody else: nothing.
      await book(2, 6, 2, onDay(0, 60));
      expect(await listed('ivo')).toEqual([]);
      expect((await opened('ivo', 1)).statusCode).toBe(404);
      // Who runs the location and teaches there: the classes are theirs to run, the answers are not theirs to read.
      expect(await listed('max')).toEqual([]);
      expect((await opened('max', 1)).statusCode).toBe(404);
    });

    it('stops with the booking: attended, missed, cancelled, or the class called off the day before', async () => {
      for (const state of ['attended', 'no_show', 'cancelled', 'class_cancelled']) {
        await w.set('bookings', 1, { state });
        expect(await listed('anna'), state).toEqual([]);
        expect((await opened('anna', 1)).statusCode, state).toBe(404);
      }
      await w.set('bookings', 1, { state: 'booked' });
      expect(await listed('anna')).toEqual([1]);
    });

    it('passes to a substitute with the class, at once', async () => {
      const moved = await w.as('olga', 'PATCH', w.data('sessions', '/1'), { values: { instructor_id: 2 } });
      expect(moved.statusCode, moved.body).toBe(200);
      expect(await listed('ivo')).toEqual([1]);
      expect((await opened('ivo', 1)).statusCode).toBe(200);
      expect(await listed('anna')).toEqual([]);
      expect((await opened('anna', 1)).statusCode).toBe(404);
      await w.as('olga', 'PATCH', w.data('sessions', '/1'), { values: { instructor_id: 1 } });
      expect(await listed('anna')).toEqual([1]);
    });

    it('is held to the days by the studio’s calendar, to the second, across a change of the clocks', async () => {
      const model = (await loadSnapshotView(w.h.meta, w.h.connectionId)).model;
      const set = await resolvePermissionSet(w.h.meta, { kind: 'user', id: w.staff['anna']!.id, label: '' });
      const { db } = await w.h.manager.data(w.h.connectionId);
      const reaches = async (now: string): Promise<boolean> => {
        const context = throughLoggedDoor((await rowLimitContextOf(w.h.meta, set, w.h.connectionId, model, new Date(now)))!, w.id['health_consents']!);
        const test = rowLimitFor(context, w.id['health_consents']!, 'read')!;
        const rows = await db.selectFrom(w.id['health_consents']! as never).select('id' as never).where('person_id' as never, '=', 1 as never).where(test(db as never, w.id['health_consents']!.split('.').pop()!)).execute();
        return rows.length === 1;
      };
      const at = async (startsAt: string) => w.set('bookings', 1, { starts_at: w.stamp(Date.parse(startsAt)) });
      // Thursday 15 October 2026, 18:00 in Berlin (summer time).
      await at('2026-10-15T16:00:00Z');
      expect(await reaches('2026-10-13T21:59:59Z')).toBe(false);
      expect(await reaches('2026-10-13T22:00:00Z')).toBe(true);
      expect(await reaches('2026-10-15T21:59:59Z')).toBe(true);
      expect(await reaches('2026-10-15T22:00:00Z')).toBe(false);
      // Sunday 25 October, the clocks go back: that day has 25 hours, and the class the day after opens at its first minute.
      await at('2026-10-26T06:30:00Z');
      expect(await reaches('2026-10-24T21:59:59Z')).toBe(false);
      expect(await reaches('2026-10-24T22:00:00Z')).toBe(true);
      expect(await reaches('2026-10-26T22:59:59Z')).toBe(true);
      expect(await reaches('2026-10-26T23:00:00Z')).toBe(false);
      // A class half an hour after midnight is that day's, though it is still the day before by the world's clock.
      await at('2026-10-15T22:30:00Z');
      expect(await reaches('2026-10-14T21:59:59Z')).toBe(false);
      expect(await reaches('2026-10-14T22:00:00Z')).toBe(true);
      await at(new Date(onDay(1, 18 * 60)).toISOString());
    });
  });

  it.skipIf(!available)('are gone when the consent is withdrawn, before the answer comes back', async () => {
    const gone = await w.me('DELETE', '/health', 'lena');
    expect(gone.json()['data']).toEqual({ withdrawn: true });
    expect(await answerOf(1)).toBeUndefined();
    expect(await consentOf(1)).toBeUndefined();
    expect(await listed('anna')).toEqual([]);
    expect((await w.me('DELETE', '/health', 'lena')).json()['data']).toEqual({ withdrawn: false });
    // On SQLite, out of the file itself: not left in a free page of it, or in the journal beside it.
    if (dialect === 'sqlite') {
      expect((await w.me('DELETE', '/health?for=3', 'jana')).json()['data'].withdrawn).toBe(true);
      expect((await w.me('DELETE', '/health', 'tom')).json()['data'].withdrawn).toBe(true);
      for (const name of readdirSync(w.h.dataDir).filter((file) => file.startsWith('source.db'))) expect(readFileSync(join(w.h.dataDir, name)).includes(MARKER), name).toBe(false);
      await give('tom');
      await give('jana', { for: '3' });
    }
    // A child's guardian takes theirs back too; the person themself always may, whatever their age.
    expect((await w.me('DELETE', '/health?for=3', 'jana')).json()['data'].withdrawn).toBe(true);
    expect((await w.me('DELETE', '/health', 'tom')).json()['data'].withdrawn).toBe(true);
    expect(await w.rows('health_answers')).toHaveLength(0);
  });

  it.skipIf(!available)('go thirty days after the last thing that held them ended, a year after the last word, and when a second yes never came', async () => {
    const now = Date.now();
    await give('lena');
    // A membership runs: nothing goes.
    await w.sweep(now + 200 * DAY);
    expect(await answerOf(1)).toBeDefined();
    // It ended yesterday, a pack holds them ten days more: from its last day.
    await w.set('memberships', 1, { status: 'ended', ended_at: w.stamp(now - DAY) });
    // The studio's day, not UTC's: they differ for an hour or two at night.
    const until = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(now + 10 * DAY);
    // Ten days from when it was paid; one that was never paid holds nothing, nor does a class that was cancelled.
    await w.set('bookings', 1, { state: 'cancelled' });
    await w.put('orders', [{ id: 1, paid_at: w.stamp(now) }, { id: 2 }]);
    await w.put('packs', [{ id: 1, order_id: 1, person_id: 1, valid_days: 10 }, { id: 2, order_id: 2, person_id: 1, valid_days: 900 }]);
    await w.sweep(Date.parse(`${until}T12:00:00Z`) + 29 * DAY);
    expect(await answerOf(1)).toBeDefined();
    // A class they are booked into holds them past the pack.
    await w.put('sessions', [{ id: 9, title: 'Later', location: 'Ottensen', instructor_id: 1, starts_at: w.stamp(now + 20 * DAY) }]);
    await w.put('bookings', [{ id: 9, session_id: 9, person_id: 1, state: 'booked', instructor_id: 1, starts_at: w.stamp(now + 20 * DAY) }]);
    await w.sweep(Date.parse(`${until}T12:00:00Z`) + 30 * DAY);
    expect(await answerOf(1)).toBeDefined();
    await w.set('bookings', 9, { state: 'class_cancelled' });
    // Never by itself where Adminium doesn't write.
    await w.h.manager.connections.update(w.h.connectionId, { readOnly: true });
    expect(await w.sweep(Date.parse(`${until}T12:00:00Z`) + 30 * DAY)).toEqual({});
    await w.h.manager.connections.update(w.h.connectionId, { readOnly: false });
    expect(await w.sweep(Date.parse(`${until}T12:00:00Z`) + 30 * DAY)).toEqual({ ended: 1 });
    expect(await answerOf(1)).toBeUndefined();
    expect(await consentOf(1)).toBeUndefined();
    await w.set('memberships', 1, { status: 'active', ended_at: null });

    // A year with nobody saying they still hold, though the membership runs; confirmed in between, a year from there.
    await give('paul');
    await w.sweep(now + 360 * DAY);
    expect(await answerOf(6)).toBeDefined();
    expect(await w.sweep(now + 367 * DAY)).toEqual({ unconfirmed: 1 });
    await give('paul');
    const { db } = await w.h.manager.data(w.h.connectionId);
    await db.updateTable(w.id['health_answers']! as never).set({ confirmed_at: w.stamp(now - 300 * DAY) } as never).execute();
    expect((await w.me('POST', '/health/confirm', 'paul', { consent: true, version: 2, seen: await seen('paul') })).statusCode).toBe(200);
    await w.sweep(now + 100 * DAY);
    expect(await answerOf(6)).toBeDefined();

    await give('tom');
    expect(await w.sweep(now + 29 * DAY)).toEqual({});
    expect(await w.sweep(now + 31 * DAY)).toEqual({ waited: 1 });
    await w.me('DELETE', '/health', 'paul');
  });

  it.skipIf(!available)('ask again when the consent is reworded, and leave with nothing to agree to when the questions are off', async () => {
    await give('lena');
    const reworded = { ...HEALTH, health: { ...HEALTH.health!, version: 3 } };
    const { db } = await w.h.manager.data(w.h.connectionId);
    const form = (values: Doc) => db.updateTable(w.id['forms']! as never).set(values as never).where('id' as never, '=', 'health-1' as never).execute();
    await form({ published: published(reworded, {}) });
    expect(reason(await w.me('POST', '/health/confirm', 'lena', { consent: true, version: 2, seen: await seen('lena') }))).toBe('version');
    expect((await w.me('POST', '/health/confirm', 'lena', { consent: true, version: 3, seen: await seen('lena') })).statusCode).toBe(200);
    expect(await consentOf(1)).toMatchObject({ consent_version: 3 });
    // Closed: nothing new is taken, and what is kept is still theirs to see and take back.
    await form({ state: 'closed' });
    expect(reason(await give('lena', { version: 3 }))).toBe('not-asked');
    expect((await health('lena')).json()['data']).toMatchObject({ form: null, kept: { state: 'kept' } });
    expect((await w.me('DELETE', '/health', 'lena')).json()['data'].withdrawn).toBe(true);
    // Nothing asked and nothing kept: said so, as an answer and not as a failure, to her and to nobody else.
    const none = await health('lena');
    expect([none.statusCode, none.json()['data']]).toEqual([200, { form: null, kept: null, may: { answer: false, why: 'not-asked', both: false } }]);
    expect((await health('jana', 3)).json()['data']).toMatchObject({ form: null, kept: null, may: { answer: false } });
    expect((await health(null)).statusCode).toBe(404);
    expect((await give('lena', { version: 3 })).statusCode).not.toBe(200);
    await form({ state: 'live', published: published(HEALTH, {}) });
  });

  it.skipIf(!available)('one write wins when two arrive together, and never two rows', async () => {
    // A session of its own: the last one has asked a great deal by now.
    await w.signIn('lena@mail.example', 'lena');
    const replies = await Promise.all(Array.from({ length: 6 }, () => give('lena')));
    expect(replies.some((reply) => reply.statusCode === 200)).toBe(true);
    for (const reply of replies) expect([200, 409], reply.body).toContain(reply.statusCode);
    expect(await w.rows('health_answers')).toHaveLength(1);
    expect(await w.rows('health_consents')).toHaveLength(1);
    // Withdrawn against an answer on its way: whatever is left is whole.
    await Promise.all([give('lena'), w.me('DELETE', '/health', 'lena'), give('lena'), w.me('DELETE', '/health', 'lena')]);
    expect((await w.rows('health_consents')).length).toBe((await w.rows('health_answers')).length);
    await w.me('DELETE', '/health', 'lena');
  });

  it.skipIf(!available)('go with the person, a child’s by the child’s own row', async () => {
    // A new session each: the writes of this file so far are a session's hour of them.
    await w.signIn('lena@mail.example', 'lena');
    await w.signIn('jana@mail.example', 'jana');
    expect((await give('lena')).statusCode).toBe(200);
    expect((await give('jana', { for: '3' })).statusCode).toBe(200);
    // The child follows her address, and is a person of their own on the list: she alone is ticked.
    const listed = (await w.as('olga', 'POST', '/api/v1/privacy/find', { address: 'jana@mail.example' })).json()['data'].people as { id: string; by: string; name: string }[];
    expect(listed.map((one) => one.by)).toEqual(['own', 'child']);
    const erased = await w.as('olga', 'POST', '/api/v1/privacy/erase', { address: 'jana@mail.example', people: [listed[0]!.id], confirm: listed[0]!.name });
    expect(erased.statusCode, erased.body).toBe(200);
    // The guardian erased: what they said for the child is the child's, and stays.
    expect(await answerOf(3)).toBeDefined();
    const preview = await w.as('olga', 'POST', '/api/v1/privacy/erase/preview', { address: 'lena@mail.example' });
    expect((preview.json()['goes'] as Doc[] | undefined) ?? preview.json()['data']?.goes).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'special', count: 2 })]));
    const own = await w.as('olga', 'POST', '/api/v1/privacy/erase', { address: 'lena@mail.example', confirm: 'lena@mail.example' });
    expect(own.statusCode, own.body).toBe(200);
    expect(await answerOf(1)).toBeUndefined();
    expect(await consentOf(1)).toBeUndefined();
    const { eraseSpecialOf } = await import('../src/special/person.js');
    const { keepAddOnInstalls } = await import('../src/apps/table-ref.js');
    const { snapshotsRepo } = await import('@adminium/meta');
    const installs = keepAddOnInstalls(w.h.meta, async (id) => ((await snapshotsRepo(w.h.meta).latest(id))?.schema as never) ?? null);
    const gone = await eraseSpecialOf({ meta: w.h.meta, manager: w.h.manager, installs: () => installs.fresh(), storage: { remove: async () => undefined } }, [{ connectionId: w.h.connectionId, table: w.id['people']!, key: '3' }]);
    expect(Object.values(gone).reduce((sum, n) => sum + n, 0)).toBe(2);
    expect(await w.rows('health_answers')).toHaveLength(0);
  });

  it.skipIf(!available)('that were due are gone once a server has started, before it answers anybody: a restored backup is cleaned first', async () => {
    // Last: a server that stops ends the pools it shares with this one.
    await w.signIn('paul@mail.example', 'paul');
    expect((await give('paul')).statusCode).toBe(200);
    const { db } = await w.h.manager.data(w.h.connectionId);
    await db.updateTable(w.id['health_answers']! as never).set({ confirmed_at: w.stamp(Date.now() - 400 * DAY) } as never).where('person_key' as never, '=', '6' as never).execute();
    expect(await w.restart(['health_answers', 'health_consents'])).toEqual([0, 0]);
  });
});

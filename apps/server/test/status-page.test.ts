// SPDX-License-Identifier: MIT
/**
 * A ROW'S STATUS PAGE, on SQLite, PostgreSQL and MySQL, through the whole
 * server: what the page says and what it never says, every way a link ends,
 * who may hand one out, and the mails and texts that carry one.
 *
 * Each case asks as who it is about (a stranger, the desk, a mechanic held to
 * their own jobs), never as an admin.
 */
import { apiKeysRepo, manifestsRepo, overridesRepo, rolesRepo, settingsRepo, translationsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { STATUS_PAGES_FLOOR } from '@adminium/manifest';

import { mayGoWithout } from '../../../packages/manifest/test/status-pages-fixture.js';
import { composeText } from '../src/sms/send/compose.js';
import { fillText } from '../src/sms/send/template.js';
import type { TextSendReport } from '../src/sms/send/types.js';
import { giveStatusLink, statusTokenHash } from '../src/status/links.js';
import { statusPagesOn } from '../src/status/pages.js';
import { tidyStatusLinks } from '../src/status/tidy.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { generateApiKey } from '../src/rbac/api-keys.js';
import { adminPasswordHash } from './auth-helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';
import { DAY, PUBLIC, statusWorld, tokenIn, workshopWithStages, type Answer, type StatusWorld } from './status-page.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: STATUS_PAGES_FLOOR }));

const NOBODY = 'A'.repeat(32);

describe.each(LEGS)('a status page by private link — %s', (dialect, available) => {
  let w: StatusWorld;
  /** Further servers on the same data: closed last, since closing one lets go of its databases. */
  const others: Served[] = [];
  const deps = () => ({ meta: w.h.meta, viewFor: (connectionId: string, locale?: string) => factsViewFor(w.h.meta, connectionId, locale), data: (connectionId: string) => w.h.manager.data(connectionId) });
  /** A job of its own for a case, so that none leans on another. */
  let next = 100;
  const job = async (values: Record<string, unknown> = {}): Promise<number> => {
    next += 1;
    await w.insert('jobs', { id: next, number: `J-${String(next)}`, customer_id: 1, state: 'ready', mechanic_id: w.people.mike, ...values });
    return next;
  };
  /** What a link that never was answers: every other dead link must answer the same. */
  const dead = async (token: string): Promise<void> => {
    const plain = (res: Answer) => ({ status: res.statusCode, body: res.body, headers: Object.fromEntries(Object.entries(res.headers).filter(([name]) => !['date', 'x-request-id'].includes(name) && !name.startsWith('x-ratelimit'))) });
    expect(plain(await w.open(token))).toEqual(plain(await w.open(NOBODY)));
  };

  beforeAll(async () => {
    if (available) w = await statusWorld(dialect, workshopWithStages(mayGoWithout));
  }, 240_000);
  afterAll(async () => {
    if (available) await w?.close();
    for (const other of others) await other.close();
  });

  it.skipIf(!available)('says how far the row has come, and only what the page lists', async () => {
    const res = await w.open(await w.copy(1));
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({
      language: 'en-US',
      languages: ['en-US', 'de-DE'],
      status: {
        title: 'Your repair',
        steps: [
          { label: 'Booked in', state: 'done', at: null },
          { label: 'On the stand', state: 'done', at: null },
          { label: 'Ready to collect', state: 'now', at: { kind: 'moment', value: '2026-11-04T15:30:00.000Z' } },
          { label: 'Collected', state: 'next', at: null },
        ],
        show: [
          { label: 'Repair number', value: { kind: 'text', value: 'J-1' } },
          { label: 'Bike', value: { kind: 'text', value: 'Red tourer' } },
          { label: 'Price' },
          { label: 'Pickup window', value: { kind: 'moment', value: '2026-11-05T09:00:00.000Z', to: '2026-11-05T17:00:00.000Z' } },
          { label: 'Expected', value: { kind: 'day', value: '2026-11-04' } },
        ],
        lines: { labels: ['Part', 'Quantity', 'State'], more: false },
      },
    });
    expect(Number(res.json().status.show[2].value.value)).toBe(89.5);
    for (const kept of ['Ana', 'rider.dev', '+49', 'Secret Lane', '31.07', 'desk-only', 'PICKUP77', w.people.mike, 'mike', 'Saddle', '"id"', 'jobs', 'mechanic']) expect(res.body).not.toContain(kept);
  });

  it.skipIf(!available)('is written in the customer\'s language, a line\'s state too', async () => {
    const token = await w.copy(1);
    const german = { title: 'Ihre Reparatur', lines: { labels: ['Teil', 'Menge', 'Stand'], rows: [[{ value: 'Chain' }, { value: '1' }, { kind: 'text', value: 'Eingetroffen' }], [{ value: 'Brake pads' }, { value: '2' }, { kind: 'text', value: 'Bestellt' }]] } };
    expect((await w.open(token)).json().status.lines.rows[0][2]).toEqual({ kind: 'text', value: 'Arrived' });
    // The browser's, then the row's own over it, then the one the reader picks on the page.
    expect((await w.open(token, { headers: { 'accept-language': 'de-AT,en;q=0.5' } })).json()).toMatchObject({ language: 'de-DE', status: german });
    await w.set('jobs', 1, { lang: 'de-DE' });
    expect((await w.open(token, { headers: { 'accept-language': 'en-US' } })).json()).toMatchObject({ language: 'de-DE', status: german });
    expect((await w.open(token, { language: 'en-US' })).json()).toMatchObject({ language: 'en-US', status: { title: 'Your repair' } });
    await w.set('jobs', 1, { lang: null });
  });

  it.skipIf(!available)('speaks the words the owner changed, in the language they changed, and no draft nobody approved', async () => {
    const token = await w.copy(await job({ state: 'ready' }));
    const { title } = workshopWithStages()['statusPages'][0];
    const repo = translationsRepo(w.h.meta);
    const word = (key: string, value: string, origin: 'person' | 'ai' = 'person') => ({ scope: 'app:workshop', locale: 'de_DE', namespace: 'manifest', key, value, origin });
    const told = async (language: string) => (await w.open(token, { language })).json().status as { title: string; steps: { label: string }[] };
    const [english, german] = [await told('en-US'), await told('de-DE')];
    await repo.upsertMany([word(title['en-US'], 'Ihr Rad bei uns'), word(english.steps[0]!.label, 'Nur ein Entwurf', 'ai')]);
    expect(await told('de-DE')).toEqual({ ...german, title: 'Ihr Rad bei uns' });
    expect(await told('en-US')).toEqual(english);
    await repo.upsert(word(english.steps[0]!.label, 'Bei uns angekommen'));
    const after = await told('de-DE');
    expect(after.steps.map((step) => step.label)).toEqual(['Bei uns angekommen', ...german.steps.slice(1).map((step) => step.label)]);
  });

  it.skipIf(!available)('is one page for a visit with several bikes: each with its own steps and price, and no other visit\'s', async () => {
    const visits = await w.id('visits');
    const ask = (who: Parameters<StatusWorld['call']>[0], visit: number) => w.call(who, 'POST', 'status-links', { connection: w.h.connectionId, table: visits, row: String(visit) });
    await w.insert('visits', { id: 1, customer_id: 1, total: '120.50' });
    await w.insert('visits', { id: 2, customer_id: 2, total: '15.00' });
    const red = await job({ visit_id: 1, bike: 'Red one', state: 'ready', ready_at: '2026-11-04T15:30:00Z', total: '80.50' });
    await job({ visit_id: 1, bike: 'Blue one', state: 'working', total: '40.00' });
    await job({ visit_id: 1, bike: 'Old one', state: 'cancelled', total: null });
    await job({ visit_id: 2, customer_id: 2, bike: 'Ben\'s own', state: 'waiting', total: '15.00' });
    const res = await ask('desk', 1);
    expect(res.statusCode, res.body).toBe(200);
    const token = tokenIn(res.json().data.link);
    const drawn = (await w.open(token)).json().status;
    expect(drawn.steps).toEqual([]);
    expect(Number(drawn.show[0].value.value)).toBe(120.5);
    expect(drawn.lines.rows.map((row: { value: string }[]) => row[0]!.value)).toEqual(['Red one', 'Blue one', 'Old one']);
    expect(Number(drawn.lines.rows[0][1].value)).toBe(80.5);
    expect(drawn.lines.steps[0].map((step: { state: string }) => step.state)).toEqual(['done', 'done', 'now', 'next']);
    expect(drawn.lines.steps[0][2]).toEqual({ label: 'Ready to collect', state: 'now', at: { kind: 'moment', value: '2026-11-04T15:30:00.000Z' } });
    expect(drawn.lines.steps[1][1]).toEqual({ label: 'On the stand', state: 'now', at: null });
    expect(drawn.lines.steps[2]).toEqual([{ label: 'Cancelled', state: 'stopped', at: null }]);
    expect((await w.open(token, { language: 'de-DE' })).json().status.lines.steps[1][1].label).toBe('In Arbeit');
    expect((await w.open(token)).body).not.toMatch(/Ben|J-\d|mechanic/);
    // Moved to another visit, it leaves this page at once.
    await w.set('jobs', red, { visit_id: 2 });
    expect((await w.open(token)).body).not.toContain('Red one');
    await w.set('jobs', red, { visit_id: 1 });
    // A mechanic who does not reach every bike of it hands out no link: Nora has none of these.
    expect((await ask('nora', 1)).statusCode).toBe(403);
    expect((await ask('mike', 1)).statusCode).toBe(200);
  });

  it.skipIf(!available)('draws no step for a state the page does not name, and the stop of one that ended', async () => {
    const id = await job({ state: 'draft' });
    const token = await w.copy(id);
    const drawn = await w.open(token);
    expect(drawn.json().status.steps).toEqual([]);
    expect(drawn.body).not.toContain('draft');
    await w.set('jobs', id, { state: 'cancelled', ready_at: '2026-11-03T10:00:00Z' });
    expect((await w.open(token)).json().status.steps).toEqual([
      { label: 'Ready to collect', state: 'done', at: { kind: 'moment', value: '2026-11-03T10:00:00.000Z' } },
      { label: 'Cancelled', state: 'stopped', at: null },
    ]);
  });

  it.skipIf(!available)('leaves a step out that was passed over: one that says when it was reached, and never was', async () => {
    const id = await job({ state: 'collected', ready_at: null });
    const token = await w.copy(id);
    const drawn = async () => ((await w.open(token)).json().status.steps as { label: string; state: string }[]).map((step) => [step.label, step.state]);
    // "Booked in" and "On the stand" name no moment: nothing says they were passed over, so they stand.
    expect(await drawn()).toEqual([['Booked in', 'done'], ['On the stand', 'done'], ['Collected', 'now']]);
    await w.set('jobs', id, { ready_at: '2026-11-03T10:00:00Z' });
    expect(await drawn()).toEqual([['Booked in', 'done'], ['On the stand', 'done'], ['Ready to collect', 'done'], ['Collected', 'now']]);
    // Not reached yet, it is still ahead; and where the row stands at it, it is shown without a time.
    await w.set('jobs', id, { state: 'working', ready_at: null });
    expect(await drawn()).toEqual([['Booked in', 'done'], ['On the stand', 'now'], ['Ready to collect', 'next'], ['Collected', 'next']]);
    await w.set('jobs', id, { state: 'ready' });
    expect((await drawn())[2]).toEqual(['Ready to collect', 'now']);
  });

  it.skipIf(!available)('keeps the link of a repair that is ready and not collected, for a year and no longer', async () => {
    const id = await job();
    const token = await w.copy(id);
    const age = (days: number) => w.h.meta.db.updateTable('adminium_status_links').set({ createdAt: Date.now() - days * DAY }).where('tokenHash', '=', statusTokenHash(token)).execute();
    await age(364);
    expect((await w.open(token)).statusCode).toBe(200);
    await age(366);
    await dead(token);
    // The next one who asks is given a new one: the row is still open.
    const fresh = await w.copy(id);
    expect(fresh).not.toBe(token);
    expect((await w.open(fresh)).statusCode).toBe(200);
    await dead(token);
  });

  it.skipIf(!available)('closes so many days after the job ended, and makes no link for one that has', async () => {
    const id = await job();
    const token = await w.copy(id);
    await w.set('jobs', id, { state: 'collected', collected_at: new Date(Date.now() - 29 * DAY).toISOString() });
    expect((await w.open(token)).statusCode).toBe(200);
    await w.set('jobs', id, { collected_at: new Date(Date.now() - 31 * DAY).toISOString() });
    await dead(token);
    expect((await w.ask('desk', '', id)).statusCode).toBe(409);
  });

  it.skipIf(!available)('stops when the row is somebody else\'s', async () => {
    const id = await job();
    const token = await w.copy(id);
    await w.set('jobs', id, { customer_id: 2 });
    await dead(token);
    const theirs = await w.copy(id);
    expect(theirs).not.toBe(token);
    // Handed back, the first person's old link stays dead.
    await w.set('jobs', id, { customer_id: 1 });
    await dead(token);
    await dead(theirs);
  });

  it.skipIf(!available)('is not inherited by the next row of a deleted row\'s key', async () => {
    const id = await job();
    const token = await w.copy(id);
    const gone = await w.call('owner', 'DELETE', `data/${w.h.connectionId}/${encodeURIComponent(await w.id('jobs'))}/${String(id)}`);
    expect(gone.statusCode, gone.body).toBeLessThan(300);
    await w.insert('jobs', { id, number: 'J-new', customer_id: 1, state: 'waiting' });
    await dead(token);
    // Deleted where Adminium does not hear of it: the nightly pass ends the link.
    const other = await job();
    const second = await w.copy(other);
    await w.h.rows(`DELETE FROM workshop_jobs WHERE id = ${String(other)}`);
    await dead(second);
    await tidyStatusLinks(deps());
    await w.insert('jobs', { id: other, number: 'J-again', customer_id: 1, state: 'waiting' });
    await dead(second);
    // And with no night between: a row made with that key ends what the last one left.
    const third = await job();
    const left = await w.copy(third);
    await w.h.rows(`DELETE FROM workshop_jobs WHERE id = ${String(third)}`);
    const made = await w.call('owner', 'POST', `data/${w.h.connectionId}/${encodeURIComponent(await w.id('jobs'))}`, { values: { id: third, number: 'J-third', customer_id: 1, state: 'waiting' } });
    expect(made.statusCode, made.body).toBe(201);
    expect((await w.h.rows(`SELECT number FROM workshop_jobs WHERE id = ${String(third)}`))[0]).toEqual({ number: 'J-third' });
    await dead(left);
    // The pass forgets a link that ran out, and keeps one whose app is only off, and one staff are still to read of: it stopped with its person.
    const [ran, moved] = [await job(), await job()];
    const [ranOut, theirs] = [await w.copy(ran), await w.copy(moved)];
    await w.set('jobs', ran, { collected_at: new Date(Date.now() - 31 * DAY).toISOString() });
    await w.set('jobs', moved, { customer_id: 2 });
    const manifests = manifestsRepo(w.h.meta, { encrypt: (v: string) => v, decrypt: (v: string) => v } as never);
    const install = (await manifests.listByKey('workshop'))[0]!;
    await manifests.setStatus(install.row.id, 'disabled');
    await tidyStatusLinks(deps());
    expect(await w.links().byHash(statusTokenHash(ranOut))).not.toBeNull();
    await manifests.setStatus(install.row.id, 'installed');
    await tidyStatusLinks(deps());
    expect(await w.links().byHash(statusTokenHash(ranOut))).toBeNull();
    expect(await w.links().byHash(statusTokenHash(theirs))).not.toBeNull();
    await dead(theirs);
    // The pass leaves every link of a row that stands.
    const kept = await w.copy(1);
    await tidyStatusLinks(deps());
    expect((await w.open(kept)).statusCode).toBe(200);
  });

  it.skipIf(!available)('is replaced by staff, and two who press at once leave one that works', async () => {
    const id = await job();
    const token = await w.copy(id);
    expect(await w.copy(id)).toBe(token);
    const pressed = await Promise.all([w.ask('desk', '/renew', id), w.ask('mike', '/renew', id), w.ask('desk', '/renew', id)]);
    for (const res of pressed) expect(res.statusCode, res.body).toBe(200);
    await dead(token);
    const live = await w.copy(id);
    expect(pressed.map((res) => tokenIn(res.json().data.link))).toContain(live);
    expect((await w.open(live)).statusCode).toBe(200);
    expect((await w.ask('desk', '/end', id)).json()).toEqual({ data: { ended: true } });
    await dead(live);
    expect((await w.ask('desk', '/end', id)).json()).toEqual({ data: { ended: false } });
  });

  it.skipIf(!available)('two who ask for the first link at once are given the same one', async () => {
    const id = await job();
    const tokens = await Promise.all([w.copy(id), w.copy(id, 'mike'), w.copy(id)]);
    expect(new Set(tokens).size).toBe(1);
  });

  it.skipIf(!available)('a link sealed with a secret that was changed or lost is replaced, with no error', async () => {
    const id = await job();
    const old = await w.copy(id);
    const [live] = await statusPagesOn(deps(), w.h.connectionId, await w.id('jobs'));
    const row = (await w.h.rows(`SELECT * FROM workshop_jobs WHERE id = ${String(id)}`))[0]!;
    const given = await giveStatusLink({ meta: w.h.meta, secret: 'another-secret-of-at-least-32-characters', now: Date.now() }, live!, row, { by: null });
    expect(given).toMatchObject({ made: true });
    await dead(old);
    expect((await w.open(given!.token)).statusCode).toBe(200);
    // And back: staff copy, and get one that works; nothing is refused.
    const again = await w.copy(id);
    expect(again).not.toBe(given!.token);
    expect((await w.open(again)).statusCode).toBe(200);
    // A seal that is no seal at all.
    await w.h.meta.db.updateTable('adminium_status_links').set({ sealed: 'broken' }).where('tokenHash', '=', statusTokenHash(again)).execute();
    expect((await w.open(await w.copy(id))).statusCode).toBe(200);
  });

  it.skipIf(!available)('is handed out only by who reads the row, all the page shows, and every line', async () => {
    expect((await w.ask('mike', '', 1)).statusCode).toBe(200);
    // Nora's reach is her own jobs: Mike's is not there, to copy, to replace or to end.
    for (const what of ['', '/renew', '/end'] as const) expect((await w.ask('nora', what, 1)).statusCode).toBe(404);
    expect((await w.served.composed.app.inject({ method: 'POST', url: '/api/v1/status-links', payload: { connection: w.h.connectionId, table: await w.id('jobs'), row: '1' } })).statusCode).toBe(401);
    const pages = async (who: 'desk' | 'nora') => (await w.call(who, 'GET', `status-links/pages?connection=${w.h.connectionId}&table=${encodeURIComponent(await w.id('jobs'))}`)).json().data;
    expect(await pages('desk')).toEqual([{ owner: 'workshop', page: 'repair', title: 'Your repair' }]);
    // A table with no page has none, and a page that is not there is not found.
    expect((await w.call('desk', 'GET', `status-links/pages?connection=${w.h.connectionId}&table=${encodeURIComponent(await w.id('parts'))}`)).json().data).toEqual([]);
    expect((await w.ask('desk', '', 1, { page: 'other' })).statusCode).toBe(404);
    expect((await w.ask('desk', '', 9999)).statusCode).toBe(404);
  });

  it.skipIf(!available)('knows who was handed a link, and ends all of theirs when they leave', async () => {
    const [one, two] = [await job(), await job()];
    const mikes = [await w.copy(one, 'mike'), await w.copy(two, 'mike')];
    const desks = await w.copy(1);
    expect(await w.copy(one)).toBe(mikes[0]);
    const copies = async (who: 'desk' | 'nora') => w.call(who, 'GET', `status-links/copies?connection=${w.h.connectionId}&table=${encodeURIComponent(await w.id('jobs'))}&row=${String(one)}`);
    expect((await copies('desk')).json().data.map((copy: { name: string }) => copy.name).sort()).toEqual(['desk', 'mike']);
    expect((await copies('nora')).statusCode).toBe(404);
    for (const [method, path] of [['GET', ''], ['POST', '/end']] as const) expect((await w.call('desk', method, `status-links/copied-by/${w.people.mike}${path}`)).statusCode).toBe(403);
    const held = (await w.call('owner', 'GET', `status-links/copied-by/${w.people.mike}`)).json().data.links;
    expect(held).toBeGreaterThanOrEqual(2);
    expect((await w.call('owner', 'POST', `status-links/copied-by/${w.people.mike}/end`)).json()).toEqual({ data: { links: held } });
    for (const token of mikes) await dead(token);
    // A link only the desk was handed stands, unless Mike was handed that one too.
    expect((await w.call('owner', 'GET', `status-links/copied-by/${w.people.mike}`)).json()).toEqual({ data: { links: 0 } });
    expect((await w.open(await w.copy(1))).statusCode).toBe(200);
    expect(desks).toHaveLength(32);
  });

  it.skipIf(!available)('ends the links of somebody whose account is closed, by the same call', async () => {
    const id = await job();
    const token = await w.copy(id, 'mike');
    const hash = await adminPasswordHash();
    const users = usersRepo(w.h.meta);
    const leaver = (await users.create({ email: 'leaver@bikes.test', name: 'Lee', passwordHash: hash })).id;
    const other = await w.copy(1);
    await w.links().noteCopy(statusTokenHash(token), leaver, Date.now());
    const kept = await w.call('owner', 'DELETE', `users/${leaver}`);
    expect(kept.statusCode, kept.body).toBe(200);
    expect((await w.open(token)).statusCode).toBe(200);
    const res = await w.call('owner', 'DELETE', `users/${leaver}?permanent=true&endLinks=true`);
    expect(res.statusCode, res.body).toBe(200);
    await dead(token);
    expect((await w.open(other)).statusCode).toBe(200);
  });

  it.skipIf(!available)('tells no end of the link to somebody who may not read the day it closes by', async () => {
    const id = await job({ collected_at: new Date(Date.now() - 2 * DAY).toISOString() });
    expect((await w.ask('desk', '', id)).json().data.endsAt).toBe(new Date(Date.parse((await w.ask('owner', '', id)).json().data.endsAt)).toISOString());
    const mark = await overridesRepo(w.h.meta).create({ connectionId: w.h.connectionId, op: 'column.pii', tableName: await w.id('jobs'), columnName: 'collected_at', value: { masked: true }, origin: 'user' } as never);
    const told = await w.ask('desk', '', id);
    expect(told.statusCode, told.body).toBe(200);
    expect(told.json().data).toMatchObject({ link: expect.any(String), endsAt: null });
    expect((await w.ask('owner', '', id)).json().data.endsAt).not.toBeNull();
    await w.h.meta.db.deleteFrom('adminium_schema_overrides').where('id', '=', mark.id).execute();
  });

  it.skipIf(!available)('counts made-up links by the network they come from, and a genuine one by itself', async () => {
    const token = await w.copy(1);
    const from = (host: number, sent: string) => w.served.composed.app.inject({ method: 'POST', url: '/x/status/api/open', remoteAddress: `2001:db8:77:1::${host.toString(16)}`, headers: { host: 'bikes.example', origin: PUBLIC }, payload: { token: sent } });
    const answers = [];
    for (let i = 1; i <= 61; i += 1) answers.push((await from(i, NOBODY)).statusCode);
    expect(answers.slice(0, 60).every((status) => status === 404)).toBe(true);
    expect(answers[60]).toBe(429);
    expect((await from(99, token)).statusCode).toBe(200);
  });

  it.skipIf(!available)('leaves off a column the owner has since marked personal or secret, and whoever may not read it hands out no link', async () => {
    const token = await w.copy(1);
    const table = await w.id('jobs');
    const mark = (op: string, columnName: string, value: unknown) => overridesRepo(w.h.meta).create({ connectionId: w.h.connectionId, op, tableName: table, columnName, value, origin: 'user' } as never);
    const pii = await mark('column.pii', 'bike', { masked: true });
    const secret = await mark('column.secret', 'number', { secret: true });
    const drawn = await w.open(token);
    expect(drawn.statusCode).toBe(200);
    expect(drawn.json().status.show.map((entry: { label: string }) => entry.label)).toEqual(['Price', 'Pickup window', 'Expected']);
    expect(drawn.body).not.toContain('Red tourer');
    expect(drawn.body).not.toContain('J-1');
    expect((await w.ask('desk', '', 1)).statusCode).toBe(403);
    for (const row of [pii, secret]) await w.h.meta.db.deleteFrom('adminium_schema_overrides').where('id', '=', row.id).execute();
    expect((await w.ask('desk', '', 1)).statusCode).toBe(200);
  });

  it.skipIf(!available)('opens nothing while the app is switched off, and the same link again when it is on', async () => {
    const token = await w.copy(1);
    const manifests = manifestsRepo(w.h.meta, { encrypt: (v: string) => v, decrypt: (v: string) => v } as never);
    const install = (await manifests.listByKey('workshop'))[0]!;
    await manifests.setStatus(install.row.id, 'disabled');
    await dead(token);
    await manifests.setStatus(install.row.id, 'installed');
    expect((await w.open(token)).statusCode).toBe(200);
  });

  it.skipIf(!available)('answers every link that opens nothing alike, and takes no call from another site', async () => {
    for (const wrong of ['', 'short', 'x'.repeat(128), "' OR 1=1 --", '../../etc/passwd', `${NOBODY}=`]) await dead(wrong);
    const token = await w.copy(1);
    for (const headers of [{ origin: 'https://evil.example' }, { 'sec-fetch-site': 'cross-site' }] as Record<string, string>[]) expect((await w.open(token, { headers })).statusCode).toBe(404);
    // Through a proxy this server does not trust it opens: the link is the gate, wherever it is opened from.
    expect((await w.open(token, { headers: { 'x-forwarded-for': '203.0.113.9' } })).statusCode).toBe(200);
    await dead('x'.repeat(32));
  });

  it.skipIf(!available)('is kept by no cache and no search engine, stands in no frame, and is written nowhere', async () => {
    const token = await w.copy(1);
    const res = await w.open(token);
    const page = await w.served.composed.app.inject({ method: 'GET', url: '/x/status', headers: { host: 'bikes.example' } });
    for (const answer of [res, page]) {
      expect(answer.headers['cache-control']).toBe('no-store');
      expect(answer.headers['x-robots-tag']).toContain('noindex');
      expect(answer.headers['referrer-policy']).toBe('no-referrer');
      expect(String(answer.headers['content-security-policy'])).toContain("frame-ancestors 'none'");
      expect(answer.headers['set-cookie']).toBeUndefined();
    }
    expect(w.log()).not.toContain(token);
    const audit = JSON.stringify(await w.h.meta.db.selectFrom('adminium_audit_log').selectAll().execute());
    expect(audit).toContain('status-link.copy');
    expect(audit).not.toContain(token);
    expect(JSON.stringify(await w.h.meta.db.selectFrom('adminium_status_links').selectAll().execute())).not.toContain(token);
  });

  it.skipIf(!available)('goes with the mails the app names, the same link in each, and with no other', async () => {
    const id = await job();
    const queue = async (kind: string, values: Record<string, unknown> = {}) => w.insert('messages', { kind, status: 'queued', customer_id: 1, job_id: id, ...values });
    const last = async () => (await w.h.rows('SELECT status, error FROM workshop_messages ORDER BY id DESC'))[0]!;
    await queue('job_ready');
    const sentFirst = await w.send();
    expect(await last()).toMatchObject({ status: 'sent', error: null });
    const first = sentFirst.at(-1)!;
    const link = /https:\/\/bikes\.example\/x\/status#[A-Za-z0-9_-]{32}/.exec(first.text)![0];
    expect((await w.open(tokenIn(link))).json().status.show[0].value.value).toBe(`J-${String(id)}`);
    await queue('job_ready');
    expect((await w.send()).at(-1)!.text).toContain(link);
    expect(await w.copy(id)).toBe(tokenIn(link));
    // What waits to be sent is kept sealed, and the message's own row does not repeat it.
    for (const kept of [await w.h.meta.db.selectFrom('adminium_jobs').selectAll().execute(), await w.h.rows('SELECT * FROM workshop_messages')]) expect(JSON.stringify(kept)).not.toContain(tokenIn(link));
    await queue('thanks');
    expect((await w.send()).at(-1)!.text).not.toContain('/x/status');
    // Nothing to open: the message is not sent, and says why.
    await queue('job_ready', { job_id: null });
    await w.send();
    expect(await last()).toMatchObject({ status: 'skipped', error: expect.stringContaining('names no row') });
    await w.set('jobs', id, { state: 'collected', collected_at: new Date(Date.now() - 40 * DAY).toISOString() });
    await queue('job_ready');
    await w.send();
    expect(await last()).toMatchObject({ status: 'skipped', error: expect.stringContaining('has closed') });
    // A row the app never sealed with this server's secret: replaced, sent, no error.
    const other = await job();
    const [live] = await statusPagesOn(deps(), w.h.connectionId, await w.id('jobs'));
    const row = (await w.h.rows(`SELECT * FROM workshop_jobs WHERE id = ${String(other)}`))[0]!;
    const old = await giveStatusLink({ meta: w.h.meta, secret: 'the-secret-this-server-had-before-it-was-lost', now: Date.now() }, live!, row, { by: null });
    await queue('job_ready', { job_id: other });
    const sent = (await w.send()).at(-1)!;
    expect(await last()).toMatchObject({ status: 'sent', error: null });
    expect(sent.text).not.toContain(old!.token);
    expect((await w.open(tokenIn(/https:\/\/\S+#[A-Za-z0-9_-]{32}/.exec(sent.text)![0]))).statusCode).toBe(200);
  });

  it.skipIf(!available)('goes to nobody but the person the row is about: not to an address somebody typed, nor to who had it before', async () => {
    const id = await job();
    const last = async () => (await w.h.rows('SELECT status, error FROM workshop_messages ORDER BY id DESC'))[0]!;
    const refused = async (values: Record<string, unknown>) => {
      const [mails, texts] = [(await w.send()).length, w.texts.length];
      await w.insert('messages', { status: 'queued', job_id: id, ...values });
      expect((await w.send()).length).toBe(mails);
      expect(w.texts.length).toBe(texts);
      expect(await last()).toMatchObject({ status: 'skipped', error: expect.stringContaining('only to the address of the person its row names') });
    };
    // A colleague's own address or number typed on the message, with and without the customer beside it.
    await refused({ kind: 'job_ready', customer_id: null, to: 'colleague@rider.dev' });
    await refused({ kind: 'job_ready_text', customer_id: null, to: '+4915199999999' });
    // Another customer's message that names this job.
    await refused({ kind: 'job_ready', customer_id: 2 });
    // A message that waited while the job was given to somebody else.
    await w.insert('messages', { kind: 'job_ready', status: 'queued', customer_id: 1, job_id: id });
    await w.set('jobs', id, { customer_id: 2 });
    const before = (await w.h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', 'email.send').execute()).length;
    expect((await w.send()).length).toBe(before);
    expect(await last()).toMatchObject({ status: 'skipped' });
    await refused({ kind: 'job_ready_text', customer_id: 1 });
    // None of them made a link either.
    expect((await w.h.meta.db.selectFrom('adminium_status_links').selectAll().where('rowKey', '=', String(id)).execute())).toEqual([]);
    // To the one it is about, it goes.
    await w.insert('messages', { kind: 'job_ready', status: 'queued', customer_id: 2, job_id: id });
    expect((await w.send()).at(-1)!).toMatchObject({ to: 'ben@rider.dev', text: expect.stringContaining('/x/status#') });
  });

  it.skipIf(!available)('is given to nobody while strangers cannot open it: not copied, not mailed, not texted, and each says why', async () => {
    const id = await job();
    const settings = settingsRepo(w.h.meta);
    const kept = await w.copy(id);
    const last = async () => (await w.h.rows('SELECT status, error FROM workshop_messages ORDER BY id DESC'))[0]!;
    /** The door, the copy, the mail and the text, asked one after the other: one answer, and one reason. */
    const shut = async (why: string, address = PUBLIC) => {
      const { host } = new URL(address);
      const opened = await w.open(kept, { headers: { host, origin: new URL(address).origin } });
      for (const what of ['', '/renew'] as const) {
        const asked = await w.ask('desk', what, id);
        expect(asked.statusCode, asked.body).toBe(409);
        expect(asked.json().error.message).toContain(why);
      }
      const [mails, texts] = [(await w.send()).length, w.texts.length];
      for (const kind of ['job_ready', 'job_ready_text']) {
        await w.insert('messages', { kind, status: 'queued', customer_id: 1, job_id: id });
        expect((await w.send()).length).toBe(mails);
        expect(await last()).toMatchObject({ status: 'skipped', error: expect.stringContaining(why) });
      }
      expect(w.texts.length).toBe(texts);
      return opened.statusCode;
    };
    for (const [address, why] of [
      ['http://bikes.example', 'is not https'],
      ['https://192.168.1.20', 'on a private network'],
      ['https://bikes.local', 'a .local name'],
      ['https://localhost:4999', 'points at this computer'],
    ] as const) {
      await settings.set('system.publicOrigin', address, { updatedBy: null });
      expect(await shut(why, address), address).toBe(404);
    }
    await settings.set('system.publicOrigin', PUBLIC, { updatedBy: null });
    // The same link, never replaced meanwhile, opens again with the address.
    expect(await w.copy(id)).toBe(kept);
    expect((await w.open(kept)).statusCode).toBe(200);
    // A server whose network features are off: asked of one that is so, on the same data, and of its sender.
    const quiet = await servePublic(w.h as never, null, { ADMINIUM_DATA_DIR: w.h.dataDir, ADMINIUM_NETWORK_FEATURES: 'off' });
    others.push(quiet);
    const { app } = w.served.composed;
    try {
      w.served.composed.app = quiet.composed.app;
      w.reach.networkFeatures = false;
      expect(await shut('network features are switched off')).toBe(404);
    } finally {
      w.served.composed.app = app;
      w.reach.networkFeatures = true;
    }
    expect((await w.open(kept)).statusCode).toBe(200);
  }, 240_000);

  it.skipIf(!available)('is left out of a message that may go without it, where nobody could open it and nowhere else', async () => {
    const settings = settingsRepo(w.h.meta);
    const id = await job();
    const last = async () => (await w.h.rows('SELECT id, status, error FROM workshop_messages ORDER BY id DESC'))[0]!;
    const links = async () => (await w.h.meta.db.selectFrom('adminium_status_links').selectAll().where('rowKey', '=', String(id)).execute()).length;
    const queue = (kind: string, values: Record<string, unknown> = {}) => w.insert('messages', { kind, status: 'queued', customer_id: 1, job_id: id, ...values });
    /** Queues one and lets the outbox send: the mail it made, or null. */
    const goes = async (kind: string, values: Record<string, unknown> = {}) => {
      const before = (await w.send()).length;
      await queue(kind, values);
      const after = await w.send();
      return after.length === before ? null : after.at(-1)!;
    };
    const shut: [string, () => Promise<unknown>][] = [
      ['has no public address', () => settings.set('system.publicOrigin', null as never, { updatedBy: null })],
      ['is not https', () => settings.set('system.publicOrigin', 'http://bikes.example', { updatedBy: null })],
      ['on a private network', () => settings.set('system.publicOrigin', 'https://192.168.1.20', { updatedBy: null })],
      ['desktop app', async () => (w.reach.desktop = true)],
      ['network features are switched off', async () => (w.reach.networkFeatures = false)],
    ];
    const open = async () => {
      Object.assign(w.reach, { desktop: false, networkFeatures: true });
      await settings.set('system.publicOrigin', PUBLIC, { updatedBy: null });
    };
    try {
      for (const [why, close] of shut) {
        await close();
        const mail = (await goes('job_news'))!;
        expect(await last(), why).toMatchObject({ status: 'sent', error: expect.stringMatching(new RegExp(`^Sent without its status link: it would open for nobody, because .*${why}`)) });
        for (const body of [mail.text, mail.html]) {
          expect(body).toContain('Ring us to hear how far it is.');
          expect(body).toContain('We ring you when it is ready.');
          for (const hole of ['Follow it here', 'See how far it is', 'until you have your bike', '/x/status', 'status_link', 'href="#"']) expect(body, `${why}: ${hole}`).not.toContain(hole);
        }
        // Its neighbour, which does not say so, is not sent.
        expect(await goes('job_ready'), why).toBeNull();
        expect(await last()).toMatchObject({ status: 'skipped', error: expect.stringContaining('would open for nobody') });
        await open();
      }
      expect(await links()).toBe(0);

      // Every other reason stops it, on a server nobody reaches as on any other.
      const refusals: [string, () => Promise<Record<string, unknown>>][] = [
        ['names no row', async () => ({ job_id: null })],
        ['only to the address of the person', async () => ({ customer_id: null, to: 'colleague@rider.dev' })],
        ['only to the address of the person', async () => ({ customer_id: 2 })],
        ['has closed', async () => ({ job_id: await job({ state: 'collected', collected_at: new Date(Date.now() - 40 * DAY).toISOString() }) })],
      ];
      for (const reachable of [true, false]) {
        w.reach.networkFeatures = reachable;
        for (const [why, values] of refusals) {
          expect(await goes('job_news', await values()), why).toBeNull();
          expect(await last(), why).toMatchObject({ status: 'skipped', error: expect.stringContaining(why) });
        }
        const texts = w.texts.length;
        await goes('job_news_text', { customer_id: null, to: '+4915199999999' });
        expect(await last()).toMatchObject({ status: 'skipped', error: expect.stringContaining('only to the address of the person') });
        expect(w.texts.length).toBe(texts);
      }

      // Words the owner changed so that they need the link: not sent with a hole.
      w.reach.networkFeatures = false;
      const words = await w.h.meta.db.selectFrom('adminium_email_templates').selectAll().where('key', '=', 'workshop-news').executeTakeFirstOrThrow();
      const blocks = typeof words.blocks === 'string' ? words.blocks : JSON.stringify(words.blocks);
      const put = (value: string) => w.h.meta.db.updateTable('adminium_email_templates').set({ blocks: value as never }).where('id', '=', words.id).execute();
      await put(blocks.replace('Bike {{job.number}} is on the stand.', 'Bike {{job.number}}: {{status_link}}'));
      expect(await goes('job_news')).toBeNull();
      expect(await last()).toMatchObject({ status: 'skipped', error: expect.stringContaining('network features are switched off') });
      await put(blocks);

      // One that went is never sent again, whoever sets it back to queued with nothing asked.
      expect(await goes('job_news')).not.toBeNull();
      const went = await last();
      await w.set('messages', Number(went['id']), { status: 'queued', sent_at: new Date().toISOString() });
      const mails = (await w.send()).length;
      expect((await w.send()).length).toBe(mails);
      expect(await last()).toEqual({ ...went });
    } finally {
      await open();
    }
    // Reachable: the link, and nothing to say about it.
    const mail = (await goes('job_news'))!;
    expect(mail.text).toContain(`Follow it here: ${PUBLIC}/x/status#`);
    expect(mail.text).toContain('See how far it is: https://');
    expect(mail.text).not.toContain('Ring us');
    expect(await last()).toMatchObject({ status: 'sent', error: null });
  }, 240_000);

  it.skipIf(!available)('is left out of a text as well, and the row says so until the text has gone and after', async () => {
    const id = await job();
    const last = async () => (await w.h.rows('SELECT status, error FROM workshop_messages ORDER BY id DESC'))[0]!;
    const reports: TextSendReport[] = [];
    let opensAt: number | null = null;
    w.texting = {
      prepare: async (input) => (w.texts.push(input), { action: 'send', opensAt, text: { to: input.phone } } as never),
      queue: async (_text, about) => (reports.push(about.report!), { queued: true } as never),
    };
    w.reach.networkFeatures = false;
    try {
      const send = async () => {
        await w.insert('messages', { kind: 'job_news_text', status: 'queued', customer_id: 1, job_id: id });
        await w.send();
        return w.texts.at(-1)!;
      };
      const asked = await send();
      const composed = composeText({ template: asked.template, values: { ...asked.values, appName: 'Bikes' }, statusLink: asked.statusLink, codeNames: asked.codeNames, optOut: 'reply-stop' as never, country: 'DE', sender: { kind: 'number', value: '+14155550100' } as never, business: asked.business });
      expect(composed.ok ? composed.body : composed.reason).toMatch(/^Bikes: your bike is on the stand\.(?!.*status)/);
      const note = expect.stringMatching(/^Sent without its status link: .*network features are switched off/) as string;
      expect(await last()).toEqual({ status: 'sent', error: note });
      await w.sender().markText(reports.at(-1)!, { state: 'accepted', reason: null } as never);
      expect(await last()).toEqual({ status: 'sent', error: note });
      // Held for its hours: the row says that first, and the other once it went.
      opensAt = Date.now() + 3_600_000;
      await send();
      expect(await last()).toEqual({ status: 'sent', error: expect.stringContaining('Waiting for the sending hours') });
      await w.sender().markText(reports.at(-1)!, { state: 'accepted', reason: null } as never);
      expect(await last()).toEqual({ status: 'sent', error: note });
      // A text that needs its link is not handed over.
      const before = w.texts.length;
      await w.insert('messages', { kind: 'job_ready_text', status: 'queued', customer_id: 1, job_id: id });
      await w.send();
      expect([w.texts.length, await last()]).toEqual([before, { status: 'skipped', error: expect.stringContaining('would open for nobody') }]);
    } finally {
      w.reach.networkFeatures = true;
      w.texting = null;
    }
  });

  it.skipIf(!available)('stays with a walk-in whom the desk adds later, and with nobody after them', async () => {
    const id = await job({ customer_id: null });
    const token = await w.copy(id);
    expect((await w.links().byHash(statusTokenHash(token)))!.personKey).toBeNull();
    await w.set('jobs', id, { customer_id: 1 });
    // The first who asks notes whose it is: here staff, who are given the same link.
    expect(await w.copy(id)).toBe(token);
    expect((await w.open(token)).statusCode).toBe(200);
    expect((await w.links().byHash(statusTokenHash(token)))!.personKey).toBe('1');
    const copies = async () => (await w.call('desk', 'GET', `status-links/copies?connection=${w.h.connectionId}&table=${encodeURIComponent(await w.id('jobs'))}&row=${String(id)}`)).json();
    expect(await copies()).toMatchObject({ moved: false, data: [{ name: 'desk' }] });
    await w.set('jobs', id, { customer_id: 2 });
    await dead(token);
    // Staff read that it stopped, and nobody is named as having a link that works.
    expect(await copies()).toEqual({ moved: true, data: [] });
    const next = await w.copy(id);
    expect(next).not.toBe(token);
    expect(await copies()).toMatchObject({ moved: false, data: [{ name: 'desk' }] });
    // Taken off everybody again, it is not the last one's to keep.
    await w.set('jobs', id, { customer_id: null });
    await dead(next);
    // Two who open it as the first person is named: one note, and it opens for both.
    const other = await job({ customer_id: null });
    const both = await w.copy(other);
    await w.set('jobs', other, { customer_id: 2 });
    for (const res of await Promise.all([w.open(both), w.open(both), w.open(both)])) expect(res.statusCode, res.body).toBe(200);
    expect((await w.links().byHash(statusTokenHash(both)))!.personKey).toBe('2');
  });

  it.skipIf(!available)('is not read out to an API key, whatever role it has', async () => {
    const generated = generateApiKey();
    await apiKeysRepo(w.h.meta).create({ name: 'script', prefix: generated.prefix, tokenHash: generated.tokenHash, roleId: (await rolesRepo(w.h.meta).findBySlug('workshop-desk'))!.id, createdBy: w.people.owner });
    const by = { authorization: `Bearer ${generated.key}` };
    const rows = await w.served.composed.app.inject({ method: 'GET', url: `/api/v1/data/${w.h.connectionId}/${encodeURIComponent(await w.id('jobs'))}/1`, headers: by });
    expect(rows.statusCode, rows.body).toBe(200);
    for (const what of ['', '/renew', '/end']) {
      const res = await w.served.composed.app.inject({ method: 'POST', url: `/api/v1/status-links${what}`, headers: by, payload: { connection: w.h.connectionId, table: await w.id('jobs'), row: '1' } });
      expect(res.statusCode, res.body).toBe(401);
    }
  });

  it.skipIf(!available)('is no longer read out by somebody whose role was taken away meanwhile', async () => {
    const roles = rolesRepo(w.h.meta);
    const desk = (await roles.findBySlug('workshop-desk'))!.id;
    await w.copy(1);
    await roles.removeFromUser(w.people.desk, desk);
    try {
      for (const what of ['', '/renew', '/end'] as const) expect((await w.ask('desk', what, 1)).statusCode).toBe(403);
      expect((await w.call('desk', 'GET', `status-links/pages?connection=${w.h.connectionId}&table=${encodeURIComponent(await w.id('jobs'))}`)).json()).toEqual({ data: [] });
    } finally {
      await roles.assignToUser(w.people.desk, desk);
    }
    expect((await w.ask('desk', '', 1)).statusCode).toBe(200);
  });

  it.skipIf(!available)('goes with a text the app names, given apart from its values', async () => {
    const id = await job();
    await w.insert('messages', { kind: 'job_ready_text', status: 'queued', customer_id: 1, job_id: id });
    await w.send();
    const asked = w.texts.at(-1)!;
    expect(asked.statusLink).toBe(`${PUBLIC}/x/status#${await w.copy(id)}`);
    expect(asked.values['status_link']).toBeUndefined();
    const composed = composeText({ template: asked.template, values: { ...asked.values, appName: 'Bikes' }, statusLink: asked.statusLink, codeNames: asked.codeNames, optOut: 'reply-stop' as never, country: 'DE', sender: { kind: 'number', value: '+14155550100' } as never, business: asked.business });
    expect(composed.ok ? composed.body : composed.reason).toContain(asked.statusLink);
  });

  it.skipIf(!available)('is not handed out by somebody who may not read one of its columns', async () => {
    const read = await w.call('gil', 'GET', `data/${w.h.connectionId}/${encodeURIComponent(await w.id('jobs'))}/1`);
    expect(read.statusCode, read.body).toBe(200);
    expect(read.body).not.toContain('89.5');
    for (const what of ['', '/renew', '/end'] as const) expect((await w.ask('gil', what, 1)).statusCode).toBe(403);
    expect((await w.call('gil', 'GET', `status-links/pages?connection=${w.h.connectionId}&table=${encodeURIComponent(await w.id('jobs'))}`)).json()).toEqual({ data: [] });
  });

  it.skipIf(!available)('leaves off the lines of a part that is switched off, and keeps the page', async () => {
    const token = await w.copy(1);
    const put = (on: boolean) => w.call('owner', 'PUT', 'apps/workshop/parts/parts-list', { on });
    expect((await w.open(token)).body).toContain('Chain');
    expect((await put(false)).statusCode).toBe(200);
    const off = await w.open(token);
    expect(off.statusCode, off.body).toBe(200);
    expect(off.json().status.lines).toBeNull();
    expect((await put(true)).statusCode).toBe(200);
    expect((await w.open(token)).body).toContain('Chain');
  });

  it.skipIf(!available)('asks the owner before an update shows more of people, and says it at the install', async () => {
    const wider = workshopWithStages((doc) => {
      doc['version'] = '1.1.0';
      mayGoWithout(doc);
      doc['statusPages'][0].show.push({ column: 'pickup_address', personal: true, label: { 'en-US': 'Pickup address' } });
      // A text links only to a page that shows nothing personal.
      doc['outbox'].statusLinks = doc['outbox'].statusLinks.filter((one: { kind: string }) => !one.kind.endsWith('_text'));
      for (const template of doc['textTemplates']) template.locales['en-US'].body = '{{appName}}: your bike is ready.';
    });
    await w.h.stageApp(wider);
    const plan = await w.h.inject({ method: 'POST', url: '/apps/plan', payload: { key: 'workshop', version: '1.1.0', connectionId: w.h.connectionId } });
    expect(plan.json().plan).toMatchObject({ personalStatusPages: [{ page: 'repair', title: { 'en-US': 'Your repair' }, shows: [{ label: { 'en-US': 'Pickup address' }, column: 'jobs.pickup_address' }] }], publicWider: [{ ref: 'repair', columns: ['jobs.pickup_address'] }] });
    const token = await w.copy(1);
    const refused = await w.h.inject({ method: 'POST', url: '/apps/workshop/update', payload: {} });
    expect(refused.statusCode).toBe(422);
    expect(refused.body).toContain('repair');
    const moved = await w.h.inject({ method: 'POST', url: '/apps/workshop/update', payload: { publicWider: true } });
    expect(moved.statusCode, moved.body).toBe(200);
    // The update keeps every link; the page shows what was allowed.
    const drawn = await w.open(token);
    expect(drawn.statusCode, drawn.body).toBe(200);
    expect(drawn.body).toContain('1 Secret Lane');
    // The desk reads no personal data, so it no longer hands this page out; the owner may.
    expect((await w.ask('desk', '', 1)).statusCode).toBe(403);
    expect((await w.ask('owner', '', 1)).statusCode).toBe(200);
  });

  it.skipIf(!available)('ends with the person when they are erased, on their rows alone, and the erasure says how many', async () => {
    await w.insert('customers', { id: 3, name: 'Cleo Gone', email: 'cleo@rider.dev', mobile: '+4915111111111' });
    await w.insert('visits', { id: 30, customer_id: 3, total: '10.00' });
    const [one, two, bens] = [await job({ customer_id: 3 }), await job({ customer_id: 3 }), await job({ customer_id: 2 })];
    const visit = await w.call('owner', 'POST', 'status-links', { connection: w.h.connectionId, table: await w.id('visits'), row: '30' });
    expect(visit.statusCode, visit.body).toBe(200);
    const theirs = [await w.copy(one, 'owner'), await w.copy(two, 'owner'), tokenIn(visit.json().data.link)];
    // A job that was theirs and is Ben's by now: its dead link still names them.
    const moved = await job({ customer_id: 3 });
    theirs.push(await w.copy(moved, 'owner'));
    await w.set('jobs', moved, { customer_id: 2 });
    const kept = await w.copy(bens, 'owner');
    for (const token of theirs.slice(0, 3)) expect((await w.open(token)).statusCode).toBe(200);
    const goes = async (address: string) => {
      const preview = await w.call('owner', 'POST', 'privacy/erase/preview', { address });
      expect(preview.statusCode, preview.body).toBe(200);
      return (preview.json().data.goes as { kind: string; count: number }[]).find((item) => item.kind === 'status-links');
    };
    expect(await goes('cleo@rider.dev')).toEqual({ kind: 'status-links', count: 4 });
    // A preview ends nothing.
    expect((await w.open(theirs[0]!)).statusCode).toBe(200);
    // A page that is switched off as they are erased: its links are taken too.
    const manifests = manifestsRepo(w.h.meta, { encrypt: (v: string) => v, decrypt: (v: string) => v } as never);
    const install = (await manifests.listByKey('workshop'))[0]!;
    await manifests.setStatus(install.row.id, 'disabled');
    expect(await goes('cleo@rider.dev')).toEqual({ kind: 'status-links', count: 4 });
    await manifests.setStatus(install.row.id, 'installed');
    const done = await w.call('owner', 'POST', 'privacy/erase', { address: 'cleo@rider.dev', confirm: 'cleo@rider.dev' });
    expect(done.statusCode, done.body).toBe(200);
    expect(done.json().data.counts['status-links']).toBe(4);
    for (const token of theirs) {
      await dead(token);
      expect(await w.links().byHash(statusTokenHash(token))).toBeNull();
    }
    expect(await w.h.meta.db.selectFrom('adminium_status_links').selectAll().where('personKey', '=', '3').execute()).toEqual([]);
    // The repair stays, as the shop's record, and Ben's link works on.
    expect((await w.h.rows(`SELECT number FROM workshop_jobs WHERE id = ${String(one)}`))).toHaveLength(1);
    expect((await w.open(kept)).statusCode).toBe(200);
  });

  it.skipIf(!available)('ends with the app: uninstalled as an owner does it, and not back with its next install', async () => {
    const token = tokenIn((await w.ask('owner', '', 1)).json().data.link);
    expect((await w.open(token)).statusCode).toBe(200);
    const manifests = manifestsRepo(w.h.meta, { encrypt: (v: string) => v, decrypt: (v: string) => v } as never);
    const before = (await manifests.listByKey('workshop'))[0]!.row.id;
    const gone = await w.call('owner', 'DELETE', 'apps/workshop', { dropTables: false });
    expect(gone.statusCode, gone.body).toBe(200);
    await dead(token);
    // The tables stayed with their rows, and the app is put on them again.
    await w.h.stageApp({ ...workshopWithStages(), version: '9.0.0' });
    const again = await w.h.install('workshop', '9.0.0', { existing: 'use' });
    expect(again.statusCode, again.body).toBe(200);
    expect((await manifests.listByKey('workshop'))[0]!.row.id).not.toBe(before);
    await dead(token);
    expect(await tidyStatusLinks(deps())).toBeGreaterThan(0);
    expect(await w.links().byHash(statusTokenHash(token))).toBeNull();
  });
});

describe('a status link in a text', () => {
  const LINK = `${PUBLIC}/x/status#${NOBODY}`;
  it('is the engine\'s own or none: a value of that name never fills it', () => {
    expect(fillText('See {{status_link}}', {}, LINK)).toEqual({ ok: true, body: `See ${LINK}` });
    expect(fillText('See {{status_link}}', { status_link: LINK })).toEqual({ ok: false, reason: 'unfilled-placeholder' });
    expect(fillText('See {{status_link|here}}', {})).toEqual({ ok: false, reason: 'unfilled-placeholder' });
    // One that goes without its link prints the words in its place, and a template with none does not go.
    expect(fillText('Ready. {{status_link|}} Bye', {}, '')).toEqual({ ok: true, body: 'Ready. Bye' });
    expect(fillText('Ready. {{status_link|Ask us}}', { status_link: LINK }, '')).toEqual({ ok: true, body: 'Ready. Ask us' });
    expect(fillText('Ready. {{status_link}}', {}, '')).toEqual({ ok: false, reason: 'unfilled-placeholder' });
    for (const wrong of ['http://bikes.example/x/status#' + NOBODY, `${PUBLIC}/x/pay#${NOBODY}`, `${LINK}&x=1`, `https://evil.example/?${LINK}`]) expect(fillText('See {{status_link}}', {}, wrong)).toEqual({ ok: false, reason: 'unfilled-placeholder' });
    // Every other value stays held to its rule.
    expect(fillText('See {{note}}', { note: LINK }, LINK)).toEqual({ ok: false, reason: 'value-has-link' });
  });
});

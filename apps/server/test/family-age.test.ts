// SPDX-License-Identifier: MIT
/**
 * WHO IS OF AGE, AND WHO MAY BUY, through the public door on SQLite, Postgres
 * and MySQL, each step as the person themself.
 *
 * A minor is told by their birth date, at the age the app's setting says, on
 * the morning of the day. Every door that sells refuses a minor and one whose
 * age nobody knows, each by its own reason; a guardian buys for a child by
 * their own age. The date is given once: by the person, or by a guardian for a
 * child, never by a child for themself, never again, and one of two sent
 * together is kept. No entry of the page's own changes it.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { validateManifest } from '@adminium/manifest';

import { agedBy, buyerRefusal, minorNow, plausibleBirth } from '../src/public-api/minors.js';
import { LEGS } from './invoicing-install.helpers.js';
import { agedFamily, bornYearsAgo, guardiansOf } from './family-app.helpers.js';
import { familyManifest, openFamily, type Family } from './memberships-family.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.7' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

const LEGAL = { version: '2027-01', earlyStart: true };

describe('a birth date', () => {
  const spec = { born: 'born_on', age: 18 };
  const at = (day: string, timezone = 'Europe/Berlin') => ({ now: Date.parse(day), timezone });
  it('makes somebody of age on the morning of the day, on the business’s own calendar', () => {
    const row = { born_on: '2008-10-20' };
    expect(minorNow(spec, row, at('2026-10-19T21:59:00Z'))).toBe('minor');
    expect(minorNow(spec, row, at('2026-10-19T22:01:00Z'))).toBe('of-age');
    expect(minorNow(spec, row, at('2026-10-19T22:01:00Z', 'America/New_York'))).toBe('minor');
    expect(minorNow(spec, { born_on: '2008-02-29' }, at('2026-02-28T12:00:00Z'))).toBe('minor');
    expect(minorNow(spec, { born_on: '2008-02-29' }, at('2026-03-01T12:00:00Z'))).toBe('of-age');
  });
  it('that is missing, ahead or no date is nobody’s age, and no age that is not a number lets anybody buy', () => {
    for (const born of [null, undefined, '', '2999-01-01', 'x']) expect(minorNow(spec, { born_on: born }, at('2026-10-19T12:00:00Z'))).toBe('unknown');
    expect(minorNow({ born: 'born_on', age: { table: 'settings' } as never }, { born_on: '1980-01-01' }, at('2026-10-19T12:00:00Z'))).toBe('minor');
    expect([buyerRefusal('minor')?.reason, buyerRefusal('unknown')?.reason, buyerRefusal('of-age')]).toEqual(['minor', 'age-unknown', null]);
  });
  it('is judged by the setting’s age where it says one, else by the manifest’s', async () => {
    const aged = { ...spec, setting: { table: 'settings', column: 'adult_age' } };
    for (const [value, age] of [[19, 19], ['21', 21], [null, 18], [0, 18], [12, 18], [99, 18], [18.5, 18], ['x', 18]] as const) expect((await agedBy(aged, async () => value)) as { age: number }).toMatchObject({ age });
    expect(await agedBy(aged, async () => Promise.reject(new Error('away')))).toMatchObject({ age: 18 });
    expect(await agedBy('minor', async () => 1)).toBe('minor');
  });
  it('is a real day, not ahead, of somebody who may be living', () => {
    for (const born of ['2027-01-01', '1890-01-01', '2020-02-30', '2020-13-01', '20-01-01']) expect(plausibleBirth(born, '2026-12-22'), born).toBe(false);
    for (const born of ['2026-12-22', '1930-01-01']) expect(plausibleBirth(born, '2026-12-22'), born).toBe(true);
  });
});

describe('the word', () => {
  const issues = (edit: (g: Record<string, unknown>, doc: Record<string, unknown>) => void) => {
    const doc = familyManifest((one) => {
      agedFamily(one);
      edit(guardiansOf(one), one);
    });
    const said = validateManifest(doc);
    return said.ok ? '' : said.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
  };
  it('names a day that may be empty and a whole-number setting, and lets no entry change the day', () => {
    expect(issues(() => undefined)).toBe('');
    expect(issues((g) => (g['minor'] = { born: 'name', age: 18 }))).toContain('"customers.name" is a day that may be empty');
    expect(issues((g) => (g['minor'] = { born: 'born_on', age: 18, setting: { table: 'settings', column: 'nope' } }))).toContain('"settings.nope" is not a column');
    expect(issues((g) => (g['minor'] = { born: 'born_on', age: 7 }))).not.toBe('');
    expect(issues((_g, doc) => ((doc['publicAccess'] as Record<string, unknown>[]).find((one) => one['name'] === 'details')!['writable'] = ['name', 'born_on']))).toContain('says who may buy');
    expect(issues((_g, doc) => (doc['compatibility'] = { minAdminiumVersion: '0.4.6' }))).toContain('is read by Adminium 0.4.7 and later');
  });
});

describe.each(LEGS)('who may buy — %s', (dialect, available) => {
  let f: Family;
  const s: Record<'gus' | 'ida' | 'sam' | 'tea', string> = {} as never;
  const born = async (id: number, day: string | null) => void (await f.h.rows(`update customers set born_on = ${day === null ? 'null' : `'${day}'`} where id = ${String(id)}`));
  const kept = async (id: number) => String((await f.h.rows(`select ${dialect === 'mysql' ? "date_format(born_on, '%Y-%m-%d')" : 'cast(born_on as text)'} as born from customers where id = ${String(id)}`))[0]!['born'] ?? '').slice(0, 10);
  const age = async (session: string, child?: string) => {
    const res = await f.g.request('GET', `/age${child === undefined ? '' : `?for=${child}`}`, { session });
    return res.statusCode === 200 ? (res.json() as { data: { age: string; asks: boolean } }).data : `${String(res.statusCode)} ${(res.json() as { error: { code: string } }).error.code}`;
  };
  const give = async (session: string, day: string, child?: string) => {
    const res = await f.g.request('POST', '/age', { session, payload: { born: day, ...(child === undefined ? {} : { for: child }) } });
    const body = res.json() as { data?: { age: string }; error?: { code: string; params?: { reason?: string } } };
    return res.statusCode === 200 ? body.data!.age : `${String(res.statusCode)} ${body.error?.params?.reason ?? body.error?.code ?? ''}`;
  };
  const join = (session: string, over: Record<string, unknown> = {}) => f.g.request('POST', '/memberships/start', { session, proof: 'pay-start', payload: { plan: '7', way: 'trial', legal: LEGAL, ...over } });
  const order = (session: string) => f.g.request('POST', '/records/tickets_verified', { session, payload: { values: { note: 'one' } } });
  const refused = (res: { statusCode: number; json(): unknown; body: string }, reason: string) => {
    expect(res.statusCode, res.body).toBe(403);
    expect(res.json()).toMatchObject({ error: { code: 'PUBLIC_BUYER_REFUSED', params: { reason } } });
  };

  beforeAll(async () => {
    if (!available) return;
    // The manifest says 21, the studio's setting 18: the setting holds, or nobody of 18 below would buy.
    f = await openFamily(dialect, (doc) => {
      agedFamily(doc);
      (guardiansOf(doc)['minor'] as { age: number }).age = 21;
    });
    await f.h.rows('insert into settings (id, adult_age) values (1, 18)');
    await f.h.rows(`insert into customers (id, name, email, minor) values (6, 'Tea Roth', 'tea@example.com', ${dialect === 'postgres' ? 'false' : '0'})`);
    s.gus = await f.g.signIn('gus@example.com');
    s.ida = await f.g.signIn('ida@example.com');
    s.sam = await f.g.signIn('sam@example.com');
    s.tea = await f.g.signIn('tea@example.com');
  }, 240_000);
  afterAll(async () => {
    if (available) await f.close();
  });

  it.skipIf(!available)('is asked first of one whose age nobody knows, who gives it once', async () => {
    expect(await age(s.gus)).toEqual({ age: 'unknown', asks: true });
    refused(await join(s.gus), 'age-unknown');
    refused(await order(s.gus), 'age-unknown');
    for (const day of ['2999-01-01', '1880-01-01', '2026-02-30']) expect(await give(s.gus, day), day).toContain('400');
    expect(await give(s.gus, '1984-05-06')).toBe('of-age');
    expect(await age(s.gus)).toEqual({ age: 'of-age', asks: false });
    expect(await give(s.gus, '1985-05-06')).toBe('409 kept');
    expect(await kept(1)).toBe('1984-05-06');
    expect((await order(s.gus)).statusCode).toBe(201);
    expect((await join(s.gus)).statusCode).toBe(200);
  });

  it.skipIf(!available)('is never a minor, at any door that sells, who still ends what they hold', async () => {
    await born(5, bornYearsAgo(17, 300));
    expect(await age(s.sam)).toEqual({ age: 'minor', asks: false });
    // A minor cannot make themself of age by giving it again.
    expect(await give(s.sam, '1990-01-01')).toBe('409 kept');
    refused(await join(s.sam), 'minor');
    refused(await order(s.sam), 'minor');
    await f.h.rows(`insert into tickets (id, customer_id, amount, due, state) values (900, 5, 12, 12, 'due')`);
    refused(await f.g.request('POST', '/payments/start', { session: s.sam, proof: 'pay-start', payload: { ref: 'tickets_verified', id: '900' } }), 'minor');
    const held = await f.member({ customerKey: '5' });
    const mine = (await f.g.request('GET', '/memberships/mine', { session: s.sam })).json() as { data: { memberships: { actions: string[] }[] } };
    expect(mine.data.memberships[0]!.actions).toContain('cancel');
    for (const one of ['pay', 'change', 'upgrade', 'join', 'pause', 'accept-price']) expect(mine.data.memberships[0]!.actions).not.toContain(one);
    for (const [path, payload] of [['change', { plan: '7', when: 'renewal' }], ['join', {}], ['pay', {}], ['accept-price', {}], ['pause', {}]] as const) refused(await f.g.request('POST', `/memberships/${path}`, { session: s.sam, payload: { id: held.id, ...payload } }), 'minor');
    expect((await f.g.request('POST', '/memberships/cancel', { session: s.sam, payload: { id: held.id } })).statusCode).toBe(200);
    // Their birthday: of age from the morning on.
    await born(5, bornYearsAgo(18, 1));
    expect((await order(s.sam)).statusCode).toBe(201);
  });

  it.skipIf(!available)('a guardian by their own age, for a child whose date they give', async () => {
    // A child does not give their own, whoever they say they are.
    expect(await age(s.ida)).toEqual({ age: 'unknown', asks: false });
    expect(await give(s.ida, '1990-01-01')).toBe('403 guardian');
    refused(await order(s.ida), 'age-unknown');
    expect(await kept(4)).toBe('');
    // Only somebody they follow: not a stranger, not through an invitation, not by a key that is none.
    for (const child of ['5', '99', '2 or 1=1']) expect(await give(s.gus, '2015-01-01', child), child).toBe('403 PUBLIC_NOT_GUARDIAN');
    expect(await give(s.sam, '2015-01-01', '2')).toBe('403 PUBLIC_NOT_GUARDIAN');
    expect(await age(s.gus, '4')).toEqual({ age: 'unknown', asks: true });
    expect(await give(s.gus, bornYearsAgo(16, 40), '4')).toBe('minor');
    expect(await give(s.gus, '1990-01-01', '4')).toBe('409 kept');
    refused(await order(s.ida), 'minor');
    // The guardian is judged, never the child.
    expect((await join(s.gus, { for: '4' })).statusCode).toBe(200);
    await born(1, null);
    refused(await join(s.gus, { for: '3' }), 'age-unknown');
    await born(1, bornYearsAgo(17));
    refused(await join(s.gus, { for: '3' }), 'minor');
    await born(1, '1984-05-06');
  });

  it.skipIf(!available)('keeps one of two dates sent together, and no entry of the page’s own changes it', async () => {
    const said = await Promise.all(['1991-01-01', '1992-02-02', '1993-03-03'].map((day) => give(s.tea, day)));
    expect(said.filter((one) => one === 'of-age')).toHaveLength(1);
    expect(said.filter((one) => one === '409 kept')).toHaveLength(2);
    const day = await kept(6);
    expect((await f.g.request('PATCH', '/records/customers_verified/6', { session: s.tea, payload: { values: { name: 'Tea R' } } })).statusCode).toBe(200);
    expect((await f.g.request('PATCH', '/records/customers_verified/6', { session: s.tea, payload: { values: { born_on: '2020-01-01' } } })).statusCode).toBe(400);
    expect(await kept(6)).toBe(day);
    // Nobody signed in, and a key with no session: nothing.
    expect((await f.g.request('GET', '/age')).statusCode).toBe(404);
  });
});

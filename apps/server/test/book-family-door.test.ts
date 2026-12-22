// SPDX-License-Identifier: MIT
/**
 * CLASSES SHOWN TO FAMILIES ALONE, AT THE BOOKING DOOR. A list kept to parents
 * and their children is kept at every door beside it: by its number such a
 * class is no class for somebody in no family, not to look at, not to book and
 * not to wait for. Through the whole server, as the page asks.
 */
import { publicKeysRepo, publicSessionsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { Row } from '../src/crud/mask.js';
import { generatePublicSessionToken } from '../src/public-api/keys.js';
import { DAY, iso, openStudio, type Studio } from './book-studio.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { servePublic } from './public-lane.helpers.js';

// The release that reads the rule.
vi.mock('../src/version.js', async (load) => ({ ...(await load<typeof import('../src/version.js')>()), APP_VERSION: '0.4.9' }));

type Doc = Record<string, unknown>;

describe.each(LEGS)('classes for families — %s', (dialect, available) => {
  let s: Studio;
  let shop: Awaited<ReturnType<typeof servePublic>>;
  let ref: string;
  let people: string;
  let keyId: string;
  let calls = 0;
  /** Somebody signed in who has proved their mailbox. */
  const signIn = async (who: Row): Promise<string> => {
    const minted = generatePublicSessionToken();
    await publicSessionsRepo(s.h.meta).create({ keyId, tokenHash: minted.tokenHash, grants: JSON.stringify({ ref: people, column: 'id', value: who['id'] }), expiresAt: Date.now() + 30 * 60_000, level: 'verified', kind: 'link' });
    return minted.token;
  };
  const ask = async (method: 'GET' | 'POST' | 'DELETE', path: string, session: string, payload?: Doc, child?: Row) => {
    const res = await shop.composed.app.inject({ method, url: `/api/v1/public/book/${ref}/${path}`, headers: shop.headers(session, child === undefined ? {} : { 'x-adminium-public-for': s.keyOf(child) }), ...(payload === undefined ? {} : { payload }) });
    const body = res.json() as { error?: { code: string; params?: { reason?: string } } };
    return res.statusCode < 300 ? 'ok' : (body.error?.params?.reason ?? body.error?.code);
  };
  const key = () => `family-door-key-${String((calls += 1)).padStart(8, '0')}`;

  beforeAll(async () => {
    if (!available) return;
    s = await openStudio(dialect, (manifest) => {
      const tables = (manifest['requiredSchema'] as { tables: { ref: string; columns: Doc[]; book?: { session: { public?: { in: string[] }[] } } }[] }).tables;
      (tables.find((table) => table.ref === 'sessions')!.columns.find((column) => column['ref'] === 'kind')!['enum'] as string[]).push('kids');
      tables.find((table) => table.ref === 'bookings')!.book!.session.public = [{ column: 'kind', in: ['class', 'kids'] } as never];
      (manifest['publicAccess'] as Doc[]).push(
        { table: 'sessions', methods: ['GET'], select: ['id', 'starts_at'], filters: [{ column: 'kind', op: 'eq', value: 'class' }] },
        { table: 'sessions', name: 'children', methods: ['GET'], select: ['id', 'starts_at'], filters: [{ column: 'kind', op: 'eq', value: 'kids' }], level: 'verified', family: true },
      );
    });
    const keys = await publicKeysRepo(s.h.meta).list();
    keyId = (keys.find((one) => one.managedBy !== null && one.purpose === 'customer') ?? keys[0]!).id;
    shop = await servePublic(s.h, keyId);
    const config = (await shop.get('/config')).json() as { data?: { refs: Doc }; refs?: Doc };
    const refs = Object.keys((config.data?.refs ?? config.refs)!);
    ref = refs.find((one) => one.includes('bookings'))!;
    people = refs.find((one) => one.includes('people'))!;
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await s.h.close();
  });

  it.skipIf(!available)('are none for somebody in no family, by their number neither; for a family they are', async () => {
    const [stranger, mum, kid] = [await s.person(), await s.person(), await s.person({ minor: true, born_on: '2015-01-01' })];
    for (const who of [stranger, kid]) await s.member(who, s.plan);
    await s.w.create('guardian_links', { guardian_id: mum['id'], child_id: kid['id'], state: 'active', guardian_at: iso(Date.now() - DAY), child_at: iso(Date.now() - DAY), office_at: iso(Date.now() - DAY) });
    const [kids, full, open] = [await s.klass({ kind: 'kids' }), await s.klass({ kind: 'kids', places: 0 }), await s.klass({ kind: 'class' })];
    const [a, m] = [await signIn(stranger), await signIn(mum)];
    const none = '99999';
    for (const session of [s.keyOf(kids), s.keyOf(full)]) {
      for (const [method, path, payload] of [['GET', '', undefined], ['POST', '', { key: key() }], ['POST', '/wait', {}], ['DELETE', '/wait', undefined], ['POST', '/cancel', { accept: 'late' }]] as const) {
        // Answered as a number that is no class at all is.
        expect(await ask(method, `${session}${path}`, a, payload), `${method} ${path}`).toBe(await ask(method, `${none}${path}`, a, payload));
      }
    }
    expect(await s.bookings(`person_id = ${s.keyOf(stranger)}`)).toEqual([]);
    expect([await ask('GET', s.keyOf(open), a), await ask('POST', s.keyOf(open), a, { key: key() })]).toEqual(['ok', 'ok']);
    expect([await ask('GET', s.keyOf(kids), m, undefined, kid), await ask('POST', s.keyOf(kids), m, { key: key() }, kid), await ask('POST', `${s.keyOf(full)}/wait`, m, {}, kid)]).toEqual(['ok', 'ok', 'ok']);
    expect(await ask('POST', `${s.keyOf(kids)}/cancel`, m, { accept: 'free' }, kid)).toBe('ok');
  }, 60_000);
});

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `visitChoice`, `answerVisitChoice` and `dontMeasureMyVisits`: the visit
 * banner's read and answers on the page's own host, with its cookies; a clear
 * "not counted here" where there is no door or the server does not serve the
 * choice; "failed" when the request does not go through; never a throw. A yes
 * given here is what `pageSeen` reads next.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createPublicClient } from '../src/index.js';

const CONFIG = { version: 1, side: 'customer', timezone: 'UTC', currency: null, claim: null, refs: {} };

const WORDS = { title: 'May we measure your visit?', acceptAll: 'Accept all' };
const READ = {
  state: 'ok',
  ask: ['measure', 'link'],
  groups: ['measure', 'link'],
  said: {},
  optOut: false,
  gpc: false,
  footer: true,
  notice: false,
  decisions: { views: 'count', appScreens: 'ask', customer: 'ask' },
  held: false,
  since: {},
  awaitingLegalRead: false,
  words: WORDS,
  privacyNotice: 'https://shop.example/privacy',
};
const ANSWERED = { state: 'ok', ask: [], groups: ['measure', 'link'], said: { measure: 'yes', link: 'yes' }, optOut: false, gpc: false, footer: true, notice: false, decisions: { views: 'count', appScreens: 'count', customer: 'count' } };

type Reply = Response | (() => Response);
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function clientOver(replies: { get?: Reply; post?: Reply; config?: Record<string, unknown> | 'fails' }) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
    calls.push({ url: String(url), ...(init === undefined ? {} : { init }) });
    const path = new URL(String(url)).pathname;
    if (path === '/api/v1/public/config') {
      if (replies.config === 'fails') throw new Error('offline');
      return json({ data: replies.config ?? { ...CONFIG, door: 'app:shop' } });
    }
    if (path === '/x/choice') {
      const reply = init?.method === 'POST' ? replies.post : replies.get;
      if (reply === undefined) throw new Error('offline');
      return typeof reply === 'function' ? reply() : reply.clone();
    }
    return new Response(null, { status: 204 });
  });
  const client = createPublicClient({ baseUrl: 'https://api.example', publishableKey: 'adm_pub_k', fetch: fetch as unknown as typeof globalThis.fetch })!;
  return { client, calls };
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 10; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};

describe('visitChoice', () => {
  beforeEach(() => {
    vi.stubGlobal('location', { origin: 'https://shop.example' });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads what this browser said and is asked, in a language, on the page\'s own host with its cookies', async () => {
    const { client, calls } = clientOver({ get: json(READ) });
    const read = await client.visitChoice({ language: 'ar-EG' });
    expect(read).toMatchObject({ state: 'ok', door: 'app:shop', ask: ['measure', 'link'], words: WORDS, held: false, since: {} });
    const asked = calls.find((call) => call.url.includes('/x/choice'))!;
    expect(asked.url).toBe('https://shop.example/x/choice?door=app%3Ashop&language=ar-EG');
    expect(asked.init).toMatchObject({ credentials: 'same-origin' });
  });

  it('asks without a language when none is given, and fills what an older reply leaves out', async () => {
    const { held: _held, since: _since, ...older } = READ;
    const { client, calls } = clientOver({ get: json(older) });
    expect(await client.visitChoice()).toMatchObject({ state: 'ok', held: false, since: {} });
    expect(calls.find((call) => call.url.includes('/x/choice'))!.url).toBe('https://shop.example/x/choice?door=app%3Ashop');
  });

  it('is not counted outside a browser, off a customer surface, or where the server does not serve the choice', async () => {
    expect(await clientOver({ get: json(READ), config: CONFIG }).client.visitChoice()).toEqual({ state: 'not-counted', reason: 'no-door' });
    expect(await clientOver({ get: json({ state: 'not-found' }, 404) }).client.visitChoice()).toEqual({ state: 'not-counted', reason: 'not-served' });
    expect(await clientOver({ get: json({}, 405) }).client.visitChoice()).toEqual({ state: 'not-counted', reason: 'not-served' });
    // A host that answers every path with the app's own page.
    expect(await clientOver({ get: new Response('<!doctype html>', { status: 200 }) }).client.visitChoice()).toEqual({ state: 'not-counted', reason: 'not-served' });
    expect(await clientOver({ get: json({ state: 'ok' }) }).client.visitChoice()).toEqual({ state: 'not-counted', reason: 'not-served' });
    expect(await clientOver({ get: json({ state: 'ok', ask: [] }) }).client.visitChoice()).toEqual({ state: 'not-counted', reason: 'not-served' });
    vi.unstubAllGlobals();
    const nowhere = clientOver({ get: json(READ) });
    expect(await nowhere.client.visitChoice()).toEqual({ state: 'not-counted', reason: 'no-browser' });
    expect(nowhere.calls).toEqual([]);
  });

  it('fails without throwing when the config, the read or the server does not answer', async () => {
    expect(await clientOver({ get: json(READ), config: 'fails' }).client.visitChoice()).toEqual({ state: 'failed' });
    expect(await clientOver({}).client.visitChoice()).toEqual({ state: 'failed' });
    expect(await clientOver({ get: json({ state: 'too-many' }, 429) }).client.visitChoice()).toEqual({ state: 'failed' });
  });
});

describe('answerVisitChoice and dontMeasureMyVisits', () => {
  beforeEach(() => {
    vi.stubGlobal('location', { origin: 'https://shop.example' });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('posts the answers with the door and the language read in, and keeps the words of the read', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.UTC(2026, 11, 8, 10));
    const { client, calls } = clientOver({ get: json(READ), post: json(ANSWERED) });
    await client.visitChoice({ language: 'de-DE' });
    const answered = await client.answerVisitChoice({ measure: 'yes', link: 'yes' });
    const posted = calls.find((call) => call.init?.method === 'POST')!;
    expect(posted.url).toBe('https://shop.example/x/choice');
    expect(posted.init).toMatchObject({ credentials: 'same-origin' });
    expect(JSON.parse(String(posted.init?.body))).toEqual({ door: 'app:shop', groups: { measure: 'yes', link: 'yes' }, language: 'de-DE' });
    expect(answered).toMatchObject({ state: 'ok', ask: [], said: { measure: 'yes', link: 'yes' }, held: true, words: WORDS, privacyNotice: 'https://shop.example/privacy' });
    expect(answered.state === 'ok' && answered.since).toEqual({ measure: Date.UTC(2026, 11, 8, 10), link: Date.UTC(2026, 11, 8, 10) });

    // A later yes keeps its first day; a no drops it.
    vi.setSystemTime(Date.UTC(2026, 11, 9, 10));
    const again = await client.answerVisitChoice({ measure: 'yes', link: 'no' });
    expect(again.state === 'ok' && again.since).toEqual({ measure: Date.UTC(2026, 11, 8, 10) });
  });

  it('answers without words or a language when nothing was read first', async () => {
    const { client, calls } = clientOver({ post: json(ANSWERED) });
    const answered = await client.answerVisitChoice({ measure: 'no' });
    expect(JSON.parse(String(calls.find((call) => call.init?.method === 'POST')!.init?.body))).toEqual({ door: 'app:shop', groups: { measure: 'no' } });
    expect(answered).toMatchObject({ state: 'ok', held: true, since: {} });
    expect(answered).not.toHaveProperty('words');
  });

  it('keeps no privacy notice the read did not give', async () => {
    const { privacyNotice: _notice, ...read } = READ;
    const { client } = clientOver({ get: json(read), post: json(ANSWERED) });
    await client.visitChoice({ language: 'en-US' });
    expect(await client.answerVisitChoice({ measure: 'yes' })).toMatchObject({ words: WORDS, privacyNotice: null });
  });

  it('says "don\'t measure my visits", and takes it back', async () => {
    const { client, calls } = clientOver({ post: () => json({ ...ANSWERED, optOut: true }) });
    expect(await client.dontMeasureMyVisits()).toMatchObject({ state: 'ok', optOut: true });
    await client.dontMeasureMyVisits(false);
    const bodies = calls.filter((call) => call.init?.method === 'POST').map((call) => JSON.parse(String(call.init?.body)));
    expect(bodies).toEqual([{ door: 'app:shop', optOut: true }, { door: 'app:shop', optOut: false }]);
  });

  it('is not counted, or fails, without throwing', async () => {
    expect(await clientOver({ post: json(ANSWERED), config: CONFIG }).client.answerVisitChoice({ measure: 'yes' })).toEqual({ state: 'not-counted', reason: 'no-door' });
    expect(await clientOver({ post: json({ state: 'refused' }, 403) }).client.answerVisitChoice({ measure: 'yes' })).toEqual({ state: 'failed' });
    expect(await clientOver({}).client.dontMeasureMyVisits()).toEqual({ state: 'failed' });
    expect(await clientOver({ post: json({}, 404) }).client.dontMeasureMyVisits()).toEqual({ state: 'not-counted', reason: 'not-served' });
  });

  it('lets pageSeen count the next screen after a yes given here', async () => {
    let said: Record<string, string> = {};
    const { client, calls } = clientOver({
      get: () => json({ ...READ, said, decisions: { views: 'count', appScreens: said['measure'] === 'yes' ? 'count' : 'ask' } }),
      post: () => {
        said = { measure: 'yes' };
        return json({ ...ANSWERED, said });
      },
    });
    client.pageSeen('home');
    await settle();
    expect(calls.some((call) => call.url.endsWith('/x/m'))).toBe(false);
    await client.answerVisitChoice({ measure: 'yes' });
    client.pageSeen('basket');
    await settle();
    expect(calls.filter((call) => call.url.endsWith('/x/m')).map((call) => JSON.parse(String(call.init?.body)))).toEqual([{ door: 'app:shop', screen: 'basket' }]);
  });
});

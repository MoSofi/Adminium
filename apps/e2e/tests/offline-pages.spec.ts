// SPDX-License-Identifier: MIT
/**
 * PAGES THAT OPEN AGAIN WITHOUT A SIGNAL, in a real browser with its line cut
 * (`offlineWorld.ts`). Chromium and WebKit, at a phone's size.
 *
 * What a phone may show, and what it must have thrown away: with no signal,
 * after a sign-out, for somebody else on the same phone, with a role taken
 * away, past the hours, with the add-on removed, with a new version while
 * something waits to be sent, with the switch off, with a file somebody
 * planted. And that a page which does not say `offline` is served as before.
 *
 * Run alone, on its own port, after `pnpm build`:
 * `E2E_PORT=4940 pnpm --filter @adminium/e2e e2e:offline`.
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

import { OFFICE_PAGE, SERVER, signInBody, STAFF, startOfflineWorld, STOPS_PAGE, type OfflineWorld, type Person } from './offlineWorld.js';

let world: OfflineWorld;

test.describe.configure({ mode: 'default' });
test.beforeEach(async () => {
  world = await startOfflineWorld();
});
test.afterEach(async () => {
  await world?.close();
});

async function signIn(context: BrowserContext, person: Person, more: Record<string, unknown> = {}): Promise<void> {
  const reply = await context.request.post(`${SERVER}/api/v1/auth/login`, { data: signInBody(person, more) });
  expect(reply.status(), await reply.text()).toBe(200);
}

interface OnPhone {
  caches: string[];
  files: string[];
  people: string[];
  rows: { name: string; text: string }[];
  frames: string[];
  waiting: number;
  workers: string[];
}
/** Everything the browser holds for this origin, read from inside a page of it. */
async function onPhone(page: Page): Promise<OnPhone> {
  return page.evaluate(async () => {
    const read = async (base: string, store: string): Promise<Record<string, unknown>[]> => {
      if (!(await indexedDB.databases()).some((one) => one.name === base)) return [];
      return new Promise((done, fail) => {
        const opening = indexedDB.open(base);
        opening.onerror = () => fail(opening.error ?? new Error('not opened'));
        opening.onsuccess = () => {
          const db = opening.result;
          if (!db.objectStoreNames.contains(store)) {
            db.close();
            done([]);
            return;
          }
          const all = db.transaction(store, 'readonly').objectStore(store).getAll();
          all.onsuccess = () => {
            db.close();
            done(all.result as Record<string, unknown>[]);
          };
        };
      });
    };
    const names = (await caches.keys()).filter((name) => name.startsWith('adminium-offline'));
    const files: string[] = [];
    for (const name of names) for (const request of await (await caches.open(name)).keys()) files.push(new URL(request.url).pathname);
    const rows = await read('adminium-kept', 'rows');
    const frames = await read('adminium-kept', 'frames');
    let waiting = 0;
    for (const base of await indexedDB.databases()) if (base.name?.startsWith('adminium-queue:') === true) waiting += (await read(base.name, 'lines')).filter((line) => line['state'] !== 'sent').length;
    return {
      caches: names,
      files,
      people: [...new Set([...rows, ...frames].map((one) => String(one['person'])))],
      rows: rows.map((one) => ({ name: String(one['name']), text: JSON.stringify(one['rows']) })),
      frames: frames.map((one) => JSON.stringify(one['data'])),
      waiting,
      workers: (await navigator.serviceWorker.getRegistrations()).map((one) => new URL(one.scope).pathname),
    };
  });
}
/** Opens a page with a signal and waits until the phone holds all of it. */
async function openAndKeep(page: Page, address: string, rowText: string): Promise<OnPhone> {
  await page.goto(`${SERVER}${address}`);
  await expect(page.getByText(rowText).first()).toBeVisible();
  await expect
    .poll(async () => {
      const held = await onPhone(page);
      return held.caches.length >= 2 && held.rows.some((one) => one.text.includes(rowText)) && held.frames.length > 0 && held.files.includes('/adminium-offline-list');
    })
    .toBe(true);
  return onPhone(page);
}
/** In the dashboard's own shell, and never on a kept page. */
const accountMenu = (page: Page) => page.getByRole('banner').getByRole('button', { name: /Ava Reyes|Dana Whitlock|account/i });
const stops = (page: Page) => page.getByTestId('stop');
const signalBack = (page: Page) => page.evaluate(() => void window.dispatchEvent(new Event('online')));
const EMPTY = { caches: [], people: [], rows: [], frames: [], workers: [] };
/** The kept page does not open: neither its frame nor a row of it. In a tab of its own: a browser may leave the last page standing where a load failed. */
async function opensNothing(page: Page, address: string): Promise<void> {
  const fresh = await page.context().newPage();
  await fresh.goto(`${SERVER}${address}`, { timeout: 30_000 }).catch(() => undefined);
  await fresh.waitForTimeout(6_000);
  await expect(fresh.getByTestId('kept-shell')).toHaveCount(0);
  await expect(fresh.getByText('Harbour Cafe')).toHaveCount(0);
  await fresh.close();
}

test('a page that does not say offline is served as before: no worker, nothing kept, not one request more', async ({ page, context }) => {
  await signIn(context, 'owner');
  await page.goto(`${SERVER}${OFFICE_PAGE}`);
  await expect(page.getByTestId('office')).toHaveText('Office: 3 stops');
  expect(await onPhone(page)).toMatchObject({ ...EMPTY, files: [], waiting: 0 });
  expect(world.asked().filter((one) => /sw\.js|\/offline/.test(one))).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('adminium-offline'))).toBeNull();
  await world.cut();
  await expect(page.goto(`${SERVER}${OFFICE_PAGE}`)).rejects.toThrow();
});

test('opens again with the line cut, as of a time, in its own cut-down frame; what is pressed is sent when the line is back', async ({ page, context }) => {
  await signIn(context, 'ava');
  const held = await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  expect(held.workers).toEqual(['/add-ons/']);
  // Nothing of the API is among the files but the page's own code.
  expect(held.files.filter((one) => one.startsWith('/api/') && !one.startsWith('/api/v1/add-ons/rounds/pages/rounds-mine/'))).toEqual([]);
  // The frame holds neither an address, nor a role, nor a token.
  expect(held.frames.join()).not.toMatch(/e2e-offline-ava|csrf|driver/i);

  await world.cut();
  await page.goto(`${SERVER}${STOPS_PAGE}`);
  await expect(page.getByTestId('kept-shell')).toBeVisible();
  await expect(page.getByTestId('kept-away')).toContainText(/No signal\. This page opened from your phone, as of \d/);
  await expect(stops(page)).toHaveCount(3);
  await expect(page.getByTestId('live')).toHaveText('kept');
  await expect(accountMenu(page)).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('Office');

  await page.getByRole('button', { name: 'Deliver 1' }).click();
  await expect(page.getByTestId('state-1')).toHaveText('waits');
  // Closed and opened again in the cellar: the save is still there.
  await page.goto(`${SERVER}${STOPS_PAGE}`);
  await expect(page.getByTestId('state-1')).toHaveText('waits');
  expect(world.stops()[0]).toMatchObject({ state: 'planned' });

  await page.getByLabel('Note').fill('Left with the neighbour');
  await world.join();
  await signalBack(page);
  await expect.poll(() => world.stops()[0]!.state).toBe('done');
  await expect(page.getByTestId('kept-back')).toBeVisible();
  await expect(page.getByTestId('live')).toHaveText('live');
  await expect(page.getByTestId('state-1')).toHaveText('done');
  // What was being typed is still there.
  await expect(page.getByLabel('Note')).toHaveValue('Left with the neighbour');
  await page.getByRole('link', { name: 'Open all of Adminium' }).click();
  await expect(page.getByTestId('kept-shell')).toHaveCount(0);
});

test('every file the page asks for stands in the list: nothing it needs is missing without a signal', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  await page.goto(`${SERVER}${STOPS_PAGE}`);
  await expect(stops(page)).toHaveCount(3);
  await world.cut();
  const failed: string[] = [];
  page.on('requestfailed', (request) => {
    const { pathname } = new URL(request.url());
    if (!pathname.startsWith('/api/') || /\/pages\/[^/]+\/(bundle|files\/)/.test(pathname)) failed.push(pathname);
  });
  await page.goto(`${SERVER}${STOPS_PAGE}`);
  await expect(stops(page)).toHaveCount(3);
  await page.getByRole('button', { name: 'Deliver 2' }).click();
  await expect(page.getByTestId('state-2')).toHaveText('waits');
  expect(failed.filter((one) => !/favicon|manifest|\.png$|\.svg$/.test(one))).toEqual([]);
  // Drawn with its own letters and colours, not a browser's.
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/Manrope/i);
});

test('one bar of signal: a line that takes the call and never answers opens the kept page too', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  await world.hang();
  await page.goto(`${SERVER}${STOPS_PAGE}`, { timeout: 60_000 });
  await expect(stops(page)).toHaveCount(3, { timeout: 60_000 });
  await expect(page.getByTestId('kept-away')).toBeVisible();
  await world.join();
  await signalBack(page);
  await expect(page.getByTestId('kept-back')).toBeVisible();
});

for (const [locale, away] of [['de_DE', /^Kein Empfang\. Diese Seite kommt von Ihrem Handy, Stand/], ['ar_EG', /^لا يوجد اتصال/]] as const) {
  test(`in the person's own language without a signal too (${locale})`, async ({ page, context }) => {
    await world.language('ava', locale);
    await signIn(context, 'ava');
    await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
    await world.cut();
    await page.goto(`${SERVER}${STOPS_PAGE}`);
    await expect(page.getByTestId('kept-away')).toHaveText(away);
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar_EG' ? 'rtl' : 'ltr');
    // The part's own words, a file apart.
    await expect(page.getByTestId('kit-offline-as-of')).toHaveText(locale === 'ar_EG' ? /^لا رد من الخادم/ : /^Keine Antwort vom Server/);
  });
}

test('a neighbour in the same folder that does not say offline stays a page of the server alone', async ({ page, context }) => {
  await signIn(context, 'owner');
  const held = await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  expect(held.files.some((one) => one.includes('rounds-office'))).toBe(false);
  await page.goto(`${SERVER}${OFFICE_PAGE}`);
  await expect(page.getByTestId('office')).toHaveText('Office: 3 stops');
  await expect(accountMenu(page)).toBeVisible();
  await world.cut();
  await expect(page.goto(`${SERVER}${OFFICE_PAGE}`)).rejects.toThrow();
});

test('signed out: rows, frame, files and worker go, and without a signal nothing opens', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  await accountMenu(page).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).or(page.getByRole('button', { name: 'Sign out' })).first().click();
  await expect(page).toHaveURL(/\/login/);
  await expect.poll(() => onPhone(page)).toMatchObject({ ...EMPTY, files: [], waiting: 0 });
  await world.cut();
  await opensNothing(page, STOPS_PAGE);
});

test('the session ended elsewhere: the kept rows go at the first word, the save waits, and goes once the same person signs in', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  await world.cut();
  await page.goto(`${SERVER}${STOPS_PAGE}`);
  await page.getByRole('button', { name: 'Deliver 1' }).click();
  await expect(page.getByTestId('state-1')).toHaveText('waits');
  await world.endSessions('ava');
  await world.join();
  await signalBack(page);
  await expect(page.getByText('Sign in again')).toBeVisible();
  await expect(page.getByText('Harbour Cafe')).toHaveCount(0);
  expect(await onPhone(page)).toMatchObject({ rows: [], frames: [], waiting: 1 });
  expect(world.stops()[0]).toMatchObject({ state: 'planned' });

  await signIn(context, 'ava');
  await page.goto(`${SERVER}${STOPS_PAGE}`);
  await expect.poll(() => world.stops()[0]!.state).toBe('done');
});

test('somebody else on the same phone sees nothing of the first person, and sends nothing of theirs', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  await world.cut();
  await page.goto(`${SERVER}${STOPS_PAGE}`);
  await page.getByRole('button', { name: 'Deliver 1' }).click();
  await expect(page.getByTestId('state-1')).toHaveText('waits');
  const [ava] = (await onPhone(page)).people;

  // The kept page is open while the sign-in on this phone becomes Ben's.
  await world.join();
  await signIn(context, 'ben');
  await signalBack(page);
  await expect(page.getByTestId('kept-shell')).toHaveCount(0);
  await expect(stops(page)).toHaveCount(3);
  await expect.poll(async () => (await onPhone(page)).people.length).toBe(1);
  expect((await onPhone(page)).people).not.toContain(ava);
  // Ava's save is neither shown to Ben nor sent as Ben.
  await expect(page.getByTestId('state-1')).toHaveText('planned');
  expect(world.stops()[0]).toMatchObject({ state: 'planned' });
  expect((await onPhone(page)).waiting).toBe(1);
});

test('a role taken away: rows, files and worker go at the next contact', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  await world.cut();
  await page.goto(`${SERVER}${STOPS_PAGE}`);
  await expect(stops(page)).toHaveCount(3);
  await world.roles('ava', false);
  await world.join();
  await signalBack(page);
  await expect(page.getByText('Harbour Cafe')).toHaveCount(0);
  await expect.poll(() => onPhone(page)).toMatchObject({ ...EMPTY, files: [] });
  await world.cut();
  await opensNothing(page, STOPS_PAGE);
});

test('37 hours without a signal: nothing opens, and what was kept is not shown', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  await world.cut();
  await page.goto(`${SERVER}${STOPS_PAGE}`);
  await expect(stops(page)).toHaveCount(3);
  // The phone's clock, a day and a half on, in every tab.
  await page.clock.install({ time: Date.now() + 37 * 3_600_000 });
  await opensNothing(page, STOPS_PAGE);
});

test('the add-on removed: the next look finds nothing to keep, and the worker leaves', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  await world.removeAddOn();
  await page.goto(`${SERVER}/`);
  await expect.poll(() => onPhone(page)).toMatchObject({ ...EMPTY, files: [] });
  await world.cut();
  await opensNothing(page, STOPS_PAGE);
});

test('a new version while a save waits: the save goes first, from the page that made it; then the page is offered new', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  await world.cut();
  await page.goto(`${SERVER}${STOPS_PAGE}`);
  await page.getByRole('button', { name: 'Deliver 1' }).click();
  await expect(page.getByTestId('state-1')).toHaveText('waits');
  await world.update('1.1.0');
  world.forget();
  await world.join();
  await signalBack(page);
  await expect.poll(() => world.stops()[0]!.state).toBe('done');
  await expect(page.getByTestId('build')).toHaveText('1.0.0');
  // Offered, not forced.
  await page.getByRole('button', { name: /new version|open it/i }).click();
  await expect(page.getByTestId('build')).toHaveText('1.1.0');
  // The new one is what opens without a signal from now on, whole.
  await expect.poll(async () => (await onPhone(page)).caches.length).toBe(2);
  await world.cut();
  await page.goto(`${SERVER}${STOPS_PAGE}`);
  await expect(page.getByTestId('kept-away')).toBeVisible();
  await expect(page.getByTestId('build')).toHaveText('1.1.0');
});

test('the switch off: the worker on the phone is replaced by one that empties itself and leaves', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  await world.switchPages(false);
  await page.goto(`${SERVER}${STOPS_PAGE}`);
  await expect(stops(page)).toHaveCount(3);
  await expect(page.getByText('Nothing is kept on this phone now', { exact: false })).toBeVisible();
  // The rows go at once. The files are the worker's, and Chromium puts a new worker in the old one's place only once that has gone quiet: up to half a minute.
  await expect.poll(async () => (await onPhone(page)).rows).toEqual([]);
  await expect.poll(() => onPhone(page), { timeout: 45_000 }).toMatchObject({ ...EMPTY, files: [] });
  await world.cut();
  await opensNothing(page, STOPS_PAGE);
  // On again, the same phone keeps the page again.
  await world.switchPages(true);
  await world.join();
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
});

test('what an older worker left in another layout is thrown away by the newer one', async ({ page, context }) => {
  await signIn(context, 'ava');
  await page.goto(`${SERVER}/login`);
  await page.evaluate(async () => {
    await (await caches.open('adminium-offline:0:/add-ons/|a1')).put('/assets/old.js', new Response('old'));
    await (await caches.open('somebody-elses')).put('/assets/theirs.js', new Response('theirs'));
  });
  const held = await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  expect(held.caches.filter((name) => name.startsWith('adminium-offline:0:'))).toEqual([]);
  expect(await page.evaluate(() => caches.has('somebody-elses'))).toBe(true);
});

test('a file planted among the kept ones is thrown away at the next look, and one changed is fetched again', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  const code = await page.evaluate(() => performance.getEntriesByType('resource').map((entry) => entry.name).find((name) => name.includes('/pages/rounds-mine/bundle'))!);
  await page.evaluate(async (address) => {
    const set = (await caches.keys()).find((name) => name.startsWith('adminium-offline') && !name.endsWith('|now'))!;
    const cache = await caches.open(set);
    await cache.put(address, new Response('globalThis.planted = true; export default () => null;', { headers: { 'content-type': 'text/javascript' } }));
    await cache.put('/assets/planted.js', new Response('1'));
  }, code);
  await page.goto(`${SERVER}${STOPS_PAGE}`);
  await expect(stops(page)).toHaveCount(3);
  await expect
    .poll(() =>
      page.evaluate(async (address) => {
        const set = (await caches.keys()).find((name) => name.startsWith('adminium-offline') && !name.endsWith('|now'))!;
        const cache = await caches.open(set);
        return [(await (await cache.match(address))!.text()).includes('planted'), (await cache.match('/assets/planted.js')) === undefined];
      }, code),
    )
    .toEqual([false, true]);
});

test('"Keep me signed in" left out: a phone that is not theirs keeps nothing', async ({ page, context }) => {
  await signIn(context, 'ava', { remember: false });
  await page.goto(`${SERVER}${STOPS_PAGE}`);
  await expect(stops(page)).toHaveCount(3);
  await expect(page.getByText('Nothing is kept on this phone now', { exact: false })).toBeVisible();
  expect(await onPhone(page)).toMatchObject({ ...EMPTY, files: [] });
});

test('an app\'s staff side: its named route opens without a signal, its other pages say they need one', async ({ page, context }) => {
  await signIn(context, 'guide');
  const held = await openAndKeep(page, `${STAFF}today`, 'Priya Nair');
  await expect(page.locator('#state')).toHaveText('live');
  expect(held.workers).toEqual([STAFF]);
  expect(held.files.filter((one) => one.startsWith('/api/'))).toEqual([]);

  await world.cut();
  await page.goto(`${SERVER}${STAFF}today`);
  await expect(page.locator('#state')).toHaveText('kept');
  await expect(page.getByText('Priya Nair')).toBeVisible();
  await expect(page.locator('#as-of')).toHaveText(/^as of \d{4}-/);
  await expect(page.locator('#bar .adm-kit, #bar').first()).toContainText(/as of/i);
  await page.goto(`${SERVER}${STAFF}reports`).catch(() => undefined);
  await expect(page.getByRole('heading', { name: 'This page needs a connection' })).toBeVisible();
  await page.getByRole('link').click();
  await expect(page.getByText('Priya Nair')).toBeVisible();

  // The guide's role taken away: the first word empties the phone.
  await world.roles('guide', false);
  await world.join();
  await page.goto(`${SERVER}${STAFF}today`).catch(() => undefined);
  await expect(page.getByText('Priya Nair')).toHaveCount(0);
  await expect.poll(() => onPhone(page)).toMatchObject({ ...EMPTY, files: [] });
});

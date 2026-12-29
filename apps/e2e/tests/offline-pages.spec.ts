// SPDX-License-Identifier: MIT
/**
 * PAGES THAT OPEN AGAIN WITHOUT A SIGNAL, in a real browser with its line cut
 * (`offlineWorld.ts`). Chromium and WebKit, at a phone's size.
 *
 * What a phone may show, and what it must have thrown away: with no signal,
 * after a sign-out, for somebody else on the same phone, with a role taken
 * away, past the hours, with the add-on removed, with a new version while
 * something waits to be sent, with the switch off, with a file somebody
 * planted. What must not throw it away: a proxy whose server restarts, a line
 * too slow for a new version. And that a page which does not say `offline` is served as before.
 *
 * Run alone, on its own port, after `pnpm build`:
 * `E2E_PORT=4940 pnpm --filter @adminium/e2e e2e:offline`.
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

import { BEHIND, OFFICE_PAGE, SERVER, signInBody, STAFF, startOfflineWorld, STOPS_PAGE, type OfflineWorld, type Person } from './offlineWorld.js';

let world: OfflineWorld;

test.describe.configure({ mode: 'default' });
test.beforeEach(async () => {
  world = await startOfflineWorld();
});
test.afterEach(async () => {
  await world?.close();
});

async function signIn(context: BrowserContext, person: Person, more: Record<string, unknown> = {}, at = SERVER): Promise<void> {
  const reply = await context.request.post(`${at}/api/v1/auth/login`, { data: signInBody(person, more) });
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
/**
 * Everything the browser holds for this origin, read from inside a page of it.
 * The caches by name, and what is in them only where a test asks: to look into
 * one is to open it, and one thrown away in that moment would be made anew,
 * empty, by the looking.
 */
async function onPhone(page: Page, into = false): Promise<OnPhone> {
  return page.evaluate(async (inside) => {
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
    if (inside) for (const name of names) for (const request of await (await caches.open(name)).keys()) files.push(new URL(request.url).pathname);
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
  }, into);
}
/** Opens a page with a signal and waits until the phone holds all of it. */
async function openAndKeep(page: Page, address: string, rowText: string): Promise<OnPhone> {
  await page.goto(`${SERVER}${address}`);
  await expect(page.getByText(rowText).first()).toBeVisible();
  await expect
    .poll(async () => {
      const held = await onPhone(page, true);
      return held.caches.length >= 2 && held.rows.some((one) => one.text.includes(rowText)) && held.frames.length > 0 && held.files.includes('/adminium-offline-list');
    })
    .toBe(true);
  return onPhone(page, true);
}
/** In the dashboard's own shell, and never on a kept page. */
const accountMenu = (page: Page) => page.getByRole('banner').getByRole('button', { name: /Ava Reyes|Dana Whitlock|account/i });
const stops = (page: Page) => page.getByTestId('stop');
const signalBack = (page: Page) => page.evaluate(() => void window.dispatchEvent(new Event('online')));
/** Without a cache there is no file either. */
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

/** What an address shows with the line cut, in a tab of its own. */
async function withoutSignal(context: BrowserContext, address: string): Promise<string> {
  await world.cut();
  const fresh = await context.newPage();
  await fresh.goto(`${SERVER}${address}`, { timeout: 30_000 }).catch(() => undefined);
  await fresh.waitForTimeout(6_000);
  const text = await fresh.locator('body').innerText().catch(() => '');
  await fresh.close();
  return text;
}
/** The one line of the page's queue, changed as it lies on the phone. */
async function changeLine(page: Page, over: Record<string, unknown>): Promise<void> {
  // The try the press itself started has ended first: it would write the line as it was.
  await page.waitForTimeout(2_000);
  await page.evaluate(async (change) => {
    const name = (await indexedDB.databases()).find((one) => one.name?.startsWith('adminium-queue:') === true)!.name!;
    await new Promise<void>((done) => {
      const opening = indexedDB.open(name);
      opening.onsuccess = () => {
        const db = opening.result;
        const tx = db.transaction('lines', 'readwrite');
        const all = tx.objectStore('lines').getAll();
        all.onsuccess = () => tx.objectStore('lines').put({ ...(all.result as object[])[0], ...change });
        tx.oncomplete = () => {
          db.close();
          done();
        };
      };
    });
  }, over);
}

test('a page that does not say offline is served as before: no worker, nothing kept, not one request more', async ({ page, context }) => {
  await signIn(context, 'owner');
  await page.goto(`${SERVER}${OFFICE_PAGE}`);
  await expect(page.getByTestId('office')).toHaveText('Office: 3 stops');
  expect(await onPhone(page)).toMatchObject({ ...EMPTY, waiting: 0 });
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

test('loaded again right after a line that hung: the server is asked, and what it says is shown', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  await world.hang();
  await page.goto(`${SERVER}${STOPS_PAGE}`, { timeout: 60_000 });
  await expect(page.getByTestId('kept-away')).toBeVisible({ timeout: 60_000 });
  await world.join();
  world.forget();
  await page.reload();
  await expect(stops(page)).toHaveCount(3);
  // The page itself came from the server: the half minute in which the kept one stands in is not for somebody who asks again.
  expect(world.asked()).toContain(`GET ${STOPS_PAGE}`);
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
  await expect.poll(() => onPhone(page)).toMatchObject({ ...EMPTY, waiting: 0 });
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
  await expect.poll(() => onPhone(page)).toMatchObject(EMPTY);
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
  await expect.poll(() => onPhone(page)).toMatchObject(EMPTY);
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
  await expect.poll(() => onPhone(page), { timeout: 45_000 }).toMatchObject(EMPTY);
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
  expect(await onPhone(page)).toMatchObject(EMPTY);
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
  await expect.poll(() => onPhone(page)).toMatchObject(EMPTY);
});

/** An app's own sign-out: the call every app makes, and no page after it. */
const signOutByTheApp = async (context: BrowserContext, page: Page): Promise<number> => {
  const { csrfToken } = ((await (await context.request.get(`${SERVER}/api/v1/bootstrap`)).json()) as { data: { csrfToken: string } }).data;
  return page.evaluate(async (token) => (await fetch('/api/v1/auth/logout', { method: 'POST', headers: { 'x-adminium-csrf': token } })).status, csrfToken);
};

test('signed out by a button that knows nothing of kept pages: nothing opens any more, and nothing is left', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  // An app's own sign-out, with the call every app makes. No page of the dashboard is opened after it.
  expect(await signOutByTheApp(context, page)).toBeLessThan(300);
  expect(await withoutSignal(context, STOPS_PAGE)).not.toContain('Harbour Cafe');
  await world.join();

  // The button the server draws itself, on an app's page this person may not open.
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  await page.goto(`${SERVER}${STAFF}today`);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect.poll(() => onPhone(page)).toMatchObject(EMPTY);
  expect(await withoutSignal(context, STOPS_PAGE)).not.toContain('Harbour Cafe');
});

test('somebody else who never opens the app: what its staff side kept for the first person goes all the same', async ({ page, context }) => {
  await signIn(context, 'guide');
  await openAndKeep(page, `${STAFF}today`, 'Priya Nair');
  await world.endSessions('guide');
  await world.roles('ben', false);
  await signIn(context, 'ben');
  await page.goto(`${SERVER}/`);
  await expect.poll(async () => (await onPhone(page)).rows).toEqual([]);
  expect(await withoutSignal(context, `${STAFF}today`)).not.toContain('Priya Nair');
});

test('on a slow line a waiting save is not sent with the sign-in of somebody who came after', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  await world.cut();
  await page.goto(`${SERVER}${STOPS_PAGE}`);
  await page.getByRole('button', { name: 'Deliver 1' }).click();
  await expect(page.getByTestId('state-1')).toHaveText('waits');
  // A new row, which nothing is read for before it is sent.
  await changeLine(page, { op: { type: 'create', table: 'stops', values: { name: 'Made by Ava' }, key: 'A'.repeat(32) } });
  await page.goto(`${SERVER}${STOPS_PAGE}`);
  await expect(page.getByTestId('kept-shell')).toBeVisible();
  // Before the line is back: the page asks by itself the moment it is, and would find Ava still signed in.
  await signIn(context, 'owner', {}, BEHIND);
  world.forget();
  world.slow(2_500);
  // At a cellar's door: the signal comes, goes, and comes again.
  const heard = page.waitForResponse((response) => response.url().endsWith('/api/v1/bootstrap'));
  await world.join();
  await signalBack(page).catch(() => undefined);
  await heard;
  await page.waitForTimeout(300);
  // By now the page may be on its way to being loaded as the other person's.
  await signalBack(page).catch(() => undefined);
  await page.waitForTimeout(8_000);
  expect(world.asked().filter((one) => /^(POST|PATCH) .*\/data\//.test(one))).toEqual([]);
  world.slow(0);
  await expect.poll(async () => (await onPhone(page)).waiting).toBe(1);
});

test('a proxy that says 404 while the server restarts throws nothing away', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  await world.away();
  const second = await context.newPage();
  await second.goto(`${SERVER}${STOPS_PAGE}`).catch(() => undefined);
  await second.waitForTimeout(5_000);
  await signalBack(page);
  await page.waitForTimeout(5_000);
  await world.join();
  expect((await onPhone(page)).rows.map((one) => one.text).join()).toContain('Harbour Cafe');
  expect(await withoutSignal(context, STOPS_PAGE)).toContain('Harbour Cafe');
});

test('a page that slept while its worker looked for files keeps its rows', async ({ page, context }) => {
  await page.clock.install();
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  world.slow(3_000);
  await page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(8_000);
  await page.clock.fastForward(10 * 60_000);
  await page.waitForTimeout(1_000);
  world.slow(0);
  await page.waitForTimeout(8_000);
  expect((await onPhone(page)).rows.map((one) => one.text).join()).toContain('Harbour Cafe');
  await expect(page.getByText('Nothing is kept on this phone now', { exact: false })).toHaveCount(0);
  expect(await withoutSignal(context, STOPS_PAGE)).toContain('Harbour Cafe');
});

test('a browser that says it has no network, beside a server that answers: the page is live', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  // The desktop app on a laptop with every network off.
  await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false }));
  const laptop = await context.newPage();
  await laptop.goto(`${SERVER}${STOPS_PAGE}`);
  await expect(laptop.getByTestId('live')).toHaveText('live');
  await expect(laptop.getByTestId('kept-shell')).toHaveCount(0);
});

test('a refused save holds no new version back, and a page the server drew never offers itself', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  await world.cut();
  await page.goto(`${SERVER}${STOPS_PAGE}`);
  await page.getByRole('button', { name: 'Deliver 1' }).click();
  await expect(page.getByTestId('state-1')).toHaveText('waits');
  await changeLine(page, { state: 'refused', refusal: { status: 409, code: 'CONFLICT', message: 'Moved by the office', details: {}, at: new Date().toISOString() } });
  await page.goto('about:blank');
  await world.update('1.1.0');
  await world.join();
  for (let look = 0; look < 2; look += 1) {
    await page.goto(`${SERVER}${STOPS_PAGE}`);
    await expect(page.getByTestId('build')).toHaveText('1.1.0');
    await page.waitForTimeout(5_000);
  }
  await expect(page.getByTestId('kit-offline-toggle')).toContainText('1 was not accepted');
  await expect(page.getByTestId('kit-offline-newer')).toHaveCount(0);
  expect(await withoutSignal(context, STOPS_PAGE)).toContain('1.1.0');
});

/** Somebody comes back to an open page, with a signal: it looks for its files, and what it keeps is written. */
async function lookedAtAgain(page: Page): Promise<void> {
  await page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange')));
  await signalBack(page);
}
const nameHere = async (context: BrowserContext): Promise<string | undefined> => (await context.cookies(SERVER)).find((one) => one.name === 'adminium_kept_for')?.value;

test('the sign-in page in a second tab: a bookmark takes nothing from who is signed in, and out and in again keeps the open page anew', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  const second = await context.newPage();
  await second.goto(`${SERVER}/login`);
  await second.waitForTimeout(3_000);
  expect((await onPhone(page)).rows).not.toEqual([]);

  expect(await signOutByTheApp(context, second)).toBeLessThan(300);
  await second.goto(`${SERVER}/login`);
  await expect.poll(() => onPhone(second)).toMatchObject(EMPTY);
  await signIn(context, 'ava');
  await second.close();
  await lookedAtAgain(page);
  await expect.poll(async () => { const held = await onPhone(page); return [held.rows.length > 0, held.frames.length]; }, { timeout: 20_000 }).toEqual([true, 1]);
  await expect(page.getByTestId('kit-offline-nothing')).toHaveCount(0);
  expect(await withoutSignal(context, STOPS_PAGE)).toContain('Harbour Cafe');
});

test('a list of files answered after the sign-out names nobody', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  const { csrfToken } = ((await (await context.request.get(`${SERVER}/api/v1/bootstrap`)).json()) as { data: { csrfToken: string } }).data;
  await page.evaluate(async (token) => {
    const list = fetch('/api/v1/offline/files?for=/add-ons/');
    await new Promise((resolve) => setTimeout(resolve, 3));
    await Promise.all([list, fetch('/api/v1/auth/logout', { method: 'POST', headers: { 'x-adminium-csrf': token } })]);
  }, csrfToken);
  await page.goto(`${SERVER}/health`).catch(() => undefined);
  expect(await nameHere(context)).toBeUndefined();
  expect(await withoutSignal(context, STOPS_PAGE)).not.toContain('Harbour Cafe');
});

test('an old tab of the first person beside the second one\'s: it sends nothing, and takes nothing of theirs away', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  await signIn(context, 'ben');
  const bens = await context.newPage();
  await openAndKeep(bens, STOPS_PAGE, 'Harbour Cafe');
  const ben = await nameHere(context);
  await page.bringToFront();
  await lookedAtAgain(page);
  await page.getByRole('button', { name: 'Deliver 1' }).click({ timeout: 5_000 }).catch(() => undefined);
  await page.waitForTimeout(6_000);
  expect(world.stops()[0]!.state).toBe('planned');
  const held = await onPhone(bens);
  expect([held.people, held.frames.length, await nameHere(context)]).toEqual([[ben], 1, ben]);
  expect(await withoutSignal(context, STOPS_PAGE)).toContain('Harbour Cafe');
});

test('a call with a wrong key beside a good sign-in costs the person nothing', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  expect(await page.evaluate(async () => (await fetch('/api/v1/bootstrap', { headers: { authorization: 'Bearer adm_sk_not_a_key' } })).status)).toBe(401);
  expect(await withoutSignal(context, STOPS_PAGE)).toContain('Harbour Cafe');
});

test('a save left by an add-on that is gone holds no new version back, and the person is told once', async ({ page, context }) => {
  await signIn(context, 'ava');
  await openAndKeep(page, STOPS_PAGE, 'Harbour Cafe');
  await page.evaluate(async (person) => {
    await new Promise<void>((done) => {
      const opening = indexedDB.open(`adminium-queue:add-on.checks.mft_gone:conn_x:${person}`, 1);
      opening.onupgradeneeded = () => void opening.result.createObjectStore('lines', { keyPath: 'key' });
      opening.onsuccess = () => {
        const tx = opening.result.transaction('lines', 'readwrite');
        tx.objectStore('lines').put({ key: 'one', state: 'waiting' });
        tx.oncomplete = () => {
          opening.result.close();
          done();
        };
      };
    });
  }, (await nameHere(context))!);
  await page.goto('about:blank');
  await world.update('1.1.0');
  const told = page.getByText('Some saves can’t be sent any more');
  await page.goto(`${SERVER}${STOPS_PAGE}`);
  await expect(page.getByTestId('build')).toHaveText('1.1.0');
  await expect(told).toBeVisible();
  await page.waitForTimeout(5_000);
  await page.goto(`${SERVER}${STOPS_PAGE}`);
  await expect(page.getByTestId('build')).toHaveText('1.1.0');
  await page.waitForTimeout(5_000);
  await expect(told).toHaveCount(0);
  expect(await withoutSignal(context, STOPS_PAGE)).toContain('1.1.0');
});

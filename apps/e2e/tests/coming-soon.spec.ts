// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Coming soon (plan 84, 84-T22), in a browser, on a host mapped to an app's
 * customer side.
 *
 * The fixture app is installed and `soon.localhost` and `soon-b.localhost`
 * are mapped to its customer side (`*.localhost` reaches this machine with no
 * resolver flags). The owner sets the address "coming soon" with a message
 * and a day; then:
 *
 *  - a visitor gets the server's coming-soon page there, with no script, and
 *    its legal notice link opens the engine's own legal page;
 *  - "Preview the site" in Studio opens a tab that sees the app itself with
 *    the preview bar, on that host only: the same cookie on the other host,
 *    and a forged one, see the coming-soon page;
 *  - a clerk who holds only the app's staff grant previews too, and the
 *    preview ends when the grant is taken away and when the clerk signs out.
 *
 * ONE sign-in of its own (the clerk), made from a page on the staff host and
 * waiting out one refused login if the setup minute is still spent.
 */
import { expect, test, type Browser, type Cookie, type Page } from '@playwright/test';

import { APP_KEY, APP_VERSION, REUSE_CHOICES, appBundle } from './appBundle.js';
import { BASE_URL, PORT } from './constants.js';
import { seededConnectionId } from './helpers.js';

const SHOP = `soon.localhost:${String(PORT)}`;
const OTHER = `soon-b.localhost:${String(PORT)}`;
const CLERK = { email: 'e2e-soon-clerk@adminium.local', name: 'Sol Clerk', password: 'soon-clerk-e2e-password' };
const MESSAGE = 'Our doors open in spring.';
/** The preview's checks are kept this long (`PREVIEW_CHECK_MS`), so an ended preview shows after it. */
const CHECK_MS = 5_000;

async function visitor(browser: Browser, host: string, cookie?: string): Promise<Page> {
  const context = await browser.newContext({ baseURL: `http://${host}`, storageState: { cookies: [], origins: [] } });
  if (cookie !== undefined) await context.addCookies([{ name: 'adminium_preview', value: cookie, domain: host.split(':')[0]!, path: '/' }]);
  return context.newPage();
}

async function removeClerk(page: Page): Promise<void> {
  for (const status of ['', '&status=active', '&status=invited', '&status=suspended']) {
    const listed = (await (await page.request.get(`/api/v1/users?q=e2e-soon${status}`)).json()) as { users?: { id: string; email: string }[] };
    for (const user of listed.users ?? []) if (user.email === CLERK.email) await page.request.delete(`/api/v1/users/${user.id}?permanent=true`);
  }
}

test.describe.configure({ mode: 'serial' });

test.describe('a customer address that is coming soon', () => {
  let clerkId = '';
  let roleId = '';
  let clerkCookies: Cookie[] = [];

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000);
    const page = await browser.newPage();
    const connectionId = await seededConnectionId(page);
    const bundle = appBundle('reuse');
    const query = new URLSearchParams({ key: APP_KEY, version: APP_VERSION, expectedSha512: bundle.integrity });
    const uploaded = await page.request.post(`/api/v1/apps/upload?${query.toString()}`, { headers: { 'content-type': 'application/octet-stream' }, data: bundle.buffer });
    expect(uploaded.ok(), await uploaded.text()).toBe(true);
    const installed = await page.request.post('/api/v1/apps/install', { data: { key: APP_KEY, version: APP_VERSION, connectionId, choices: REUSE_CHOICES } });
    expect(installed.ok(), await installed.text()).toBe(true);
    const mapped = await page.request.put(`/api/v1/apps/${APP_KEY}/domains`, { data: { domains: { [SHOP]: { side: 'customer' }, [OTHER]: { side: 'customer' } } } });
    expect(mapped.ok(), await mapped.text()).toBe(true);
    // The legal notice, published, so the page links it.
    expect((await page.request.put(`/api/v1/legal/apps/${APP_KEY}/identity`, { data: { name: 'Sol Ceramics', address: 'Quay 1' } })).ok()).toBe(true);
    expect((await page.request.put(`/api/v1/legal/apps/${APP_KEY}/drafts/legal_notice`, { data: { body: '## Who we are\n\nA small studio.' } })).ok()).toBe(true);
    expect((await page.request.post(`/api/v1/legal/apps/${APP_KEY}/publish`, { data: {} })).ok()).toBe(true);

    // A clerk: the app's staff grant, nothing else.
    await removeClerk(page);
    const role = await page.request.post('/api/v1/roles', { data: { name: 'Soon clerk' } });
    expect(role.status(), await role.text()).toBe(201);
    roleId = ((await role.json()) as { id: string }).id;
    expect((await page.request.put(`/api/v1/roles/${roleId}/permissions`, { data: { grants: [`app:${APP_KEY}:staff`] } })).ok()).toBe(true);
    const invited = await page.request.post('/api/v1/users', { data: { email: CLERK.email, name: CLERK.name } });
    expect(invited.status(), await invited.text()).toBe(201);
    const body = (await invited.json()) as { user: { id: string }; invite: { token: string } };
    clerkId = body.user.id;
    const activate = await browser.newPage();
    const activated = await activate.request.post('/api/v1/auth/password/reset', { data: { token: body.invite.token, newPassword: CLERK.password } });
    expect(activated.ok(), await activated.text()).toBe(true);
    await activate.close();
    // The grant once the account is active: a role given is a change the invitation does not outlive.
    const given = await page.request.post(`/api/v1/users/${clerkId}/roles`, { data: { roleId } });
    expect(given.ok(), await given.text()).toBe(true);
    await page.close();
    // Signed in once, from a page: a refusal while the setup minute is still spent is waited out once.
    const context = await browser.newContext({ baseURL: BASE_URL, storageState: { cookies: [], origins: [] } });
    const signIn = await context.newPage();
    await signIn.goto('/login');
    const login = () =>
      signIn.evaluate(
        async ([email, password]) => (await fetch('/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) })).status,
        [CLERK.email, CLERK.password] as const,
      );
    let status = await login();
    if (status === 429) {
      await signIn.waitForTimeout(61_000);
      status = await login();
    }
    expect(status, 'the clerk signs in').toBe(200);
    clerkCookies = await context.cookies();
    await context.close();
  });

  test.afterAll(async ({ browser }) => {
    const page = await browser.newPage();
    await page.request.put(`/api/v1/apps/${APP_KEY}/domains`, { data: { domains: {} } }).catch(() => undefined);
    await page.request.delete(`/api/v1/apps/${APP_KEY}`).catch(() => undefined);
    await removeClerk(page).catch(() => undefined);
    if (roleId !== '') await page.request.delete(`/api/v1/roles/${roleId}`).catch(() => undefined);
    await page.close();
  });

  test('the owner sets it coming soon in Studio, and a visitor gets the page', async ({ page, browser }) => {
    await page.goto(`/studio/apps/${APP_KEY}`);
    const card = page.locator('section[aria-labelledby="customer-surfaces-h"]');
    await card.getByRole('combobox', { name: /^State of / }).first().selectOption('soon');
    await expect(card.getByLabel('Message on the page')).toBeVisible();
    await card.getByLabel('Message on the page').fill(MESSAGE);
    await card.getByLabel('Opening day').fill('2027-03-01');
    await card.getByRole('button', { name: 'Save the page' }).click();
    await expect(card.getByRole('button', { name: 'Save the page' })).toBeDisabled();

    const guest = await visitor(browser, SHOP);
    const answered = await guest.goto('/');
    expect(answered?.status()).toBe(200);
    expect(answered?.headers()['x-robots-tag']).toContain('noindex');
    await expect(guest.getByRole('heading', { level: 1, name: 'Opening soon' })).toBeVisible();
    await expect(guest.getByText(MESSAGE)).toBeVisible();
    await expect(guest.getByText('Sol Ceramics')).toBeVisible();
    expect(await guest.locator('script').count()).toBe(0);
    // A deep link is the same page; the legal notice is the engine's own.
    await guest.goto('/products/12');
    await expect(guest.getByRole('heading', { level: 1, name: 'Opening soon' })).toBeVisible();
    await guest.getByRole('link', { name: 'Legal notice' }).click();
    await expect(guest.getByRole('heading', { level: 1, name: 'Legal notice' })).toBeVisible();
    await expect(guest.getByText('A small studio.')).toBeVisible();
    await guest.context().close();
  });

  test('"Preview the site" opens the app with the bar, on that host only', async ({ page, browser }) => {
    await page.goto(`/studio/apps/${APP_KEY}`);
    const card = page.locator('section[aria-labelledby="customer-surfaces-h"]');
    const [tab] = await Promise.all([page.context().waitForEvent('page'), card.getByRole('button', { name: 'Preview the site' }).first().click()]);
    await tab.waitForURL(`http://${SHOP}/`);
    await expect(tab.locator('#adminium-preview-bar')).toBeVisible();
    await expect(tab.locator('#adminium-preview-bar')).toContainText('Orders placed here are real.');
    await expect(tab.getByRole('heading', { level: 1, name: 'Opening soon' })).toHaveCount(0);
    const cookie = (await tab.context().cookies(`http://${SHOP}`)).find((one) => one.name === 'adminium_preview');
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe('Lax');
    expect(cookie?.domain).toBe('soon.localhost');

    // The same cookie on another host of the address, and a forged one: a visitor.
    for (const [host, value] of [
      [OTHER, cookie!.value],
      [SHOP, `${cookie!.value.slice(0, -3)}AAA`],
    ] as const) {
      const other = await visitor(browser, host, value);
      await other.goto('/');
      await expect(other.getByRole('heading', { level: 1, name: 'Opening soon' })).toBeVisible();
      await expect(other.locator('#adminium-preview-bar')).toHaveCount(0);
      await other.context().close();
    }
    // "End preview" ends it.
    await tab.locator('#adminium-preview-bar').getByRole('link', { name: 'End preview' }).click();
    await expect(tab.getByRole('heading', { level: 1, name: 'Opening soon' })).toBeVisible();
    await tab.close();
  });

  test('a clerk’s preview ends when the grant goes, and when the clerk signs out', async ({ browser, page }) => {
    test.setTimeout(60_000);
    const context = await browser.newContext({ baseURL: BASE_URL, storageState: { cookies: clerkCookies, origins: [] } });
    const clerk = await context.newPage();
    const ticket = async () => {
      const res = await clerk.request.post(`/api/v1/surfaces/${APP_KEY}/customer-surfaces/main/preview`, { data: {} });
      expect(res.status(), await res.text()).toBe(200);
      return ((await res.json()) as { url: string }).url;
    };
    await clerk.goto(await ticket());
    await expect(clerk.locator('#adminium-preview-bar')).toBeVisible();
    // The grant taken away: the next look after the short check is a visitor's.
    expect((await page.request.delete(`/api/v1/users/${clerkId}/roles/${roleId}`)).ok()).toBe(true);
    await clerk.waitForTimeout(CHECK_MS + 300);
    await clerk.reload();
    await expect(clerk.getByRole('heading', { level: 1, name: 'Opening soon' })).toBeVisible();
    expect((await clerk.request.post(`/api/v1/surfaces/${APP_KEY}/customer-surfaces/main/preview`, { data: {} })).status()).toBe(403);
    // Given back, a new preview; signing out ends it.
    expect((await page.request.post(`/api/v1/users/${clerkId}/roles`, { data: { roleId } })).ok()).toBe(true);
    await clerk.goto(await ticket());
    await expect(clerk.locator('#adminium-preview-bar')).toBeVisible();
    expect((await clerk.request.post(`${BASE_URL}/api/v1/auth/logout`, { data: {} })).status()).toBeLessThan(300);
    await clerk.waitForTimeout(CHECK_MS + 300);
    await clerk.reload();
    await expect(clerk.getByRole('heading', { level: 1, name: 'Opening soon' })).toBeVisible();
    await context.close();
  });

  test('set live again, the address is the app for everyone', async ({ page, browser }) => {
    await page.goto(`/studio/apps/${APP_KEY}`);
    const card = page.locator('section[aria-labelledby="customer-surfaces-h"]');
    await card.getByRole('combobox', { name: /^State of / }).first().selectOption('live');
    await expect(card.getByLabel('Message on the page')).toHaveCount(0);
    const guest = await visitor(browser, SHOP);
    await expect.poll(async () => (await guest.goto('/'))?.status()).toBe(200);
    await expect(guest.getByRole('heading', { level: 1, name: 'Opening soon' })).toHaveCount(0);
    await guest.context().close();
  });
});

// SPDX-License-Identifier: MIT
/**
 * A site, end to end, under `adminium design` with sites on.
 *
 * The Designer builds a second page from a table: a model that speaks Ollama's protocol from this
 * process adds the table `menu_items`, opens it to the site (the person says yes on the card in the
 * server's own words), adds the Menu page and draws the table's rows there. Each change reaches the
 * canvas as a `site-ops` event and is drawn with the AI mark; the person's "Looks right" is kept
 * through the session's operations route. The canvas, with its three frames side by side, is swept
 * by axe, light and dark.
 *
 * Then Publish (under `adminium design`, "Show it at this computer's address"): the dialog asks the
 * person to look at the AI's marks, the site is published, and a stranger with no session visits the
 * Menu page at this computer's address (the preview host) and reads the row put in the table. Preview as visitor then draws that published copy, not the working one.
 *
 * A landing page on the same canvas, as an editor and as a reader, waits for the Pages add-on to
 * mount it.
 *
 * The model proves the wiring, never that a real model builds a site.
 */
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type APIResponse, type BrowserContext, type Page, type TestInfo } from '@playwright/test';

import { PROJECT_URL, ProjectHarness } from './projectHarness.js';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const BLOCKING = new Set(['critical', 'serious']);
/** The address strangers are told the site is at; the visit runs its path against this machine. */
const PUBLIC_ORIGIN = 'https://pizza.e2e-site.dev';
/** The first message: the model builds the Menu page when it sees it. */
const ASK = 'Add a Menu page that lists our menu items from a table.';
const DONE = 'Your Menu page lists the menu items.';

/** The model's moves in the site turn, one per request, by how many tool results the turn holds. */
const MOVES: readonly [string, Record<string, unknown>][] = [
  [
    'add_table',
    {
      ref: 'menu_items',
      label: 'Menu item',
      labelPlural: 'Menu items',
      keyField: 'name',
      columns: [
        { ref: 'name', type: 'text', maxLength: 80, default: '', label: { 'en-US': 'Name' } },
        { ref: 'price', type: 'text', maxLength: 20, default: '', label: { 'en-US': 'Price' } },
      ],
    },
  ],
  ['set_access_entry', { table: 'menu_items', select: ['name', 'price'] }],
  ['add_page', { id: 'menu', address: 'menu', title: 'Menu', description: 'What we bake today', sections: [{ id: 'menu-list', kind: 'section', children: [] }] }],
  [
    'bind_rows',
    {
      id: 'menu-rows',
      kind: 'rows',
      entry: 'menu_items',
      into: 'menu-list',
      empty: 'Nothing on the menu yet.',
      children: [
        { id: 'menu-name', kind: 'field', column: 'name' },
        { id: 'menu-price', kind: 'field', column: 'price' },
      ],
    },
  ],
];
/** What each tool told the model, in order: a refusal is a failed build, said in the test. */
const told: { tool: string; content: string }[] = [];

const readBody = (req: IncomingMessage): Promise<string> =>
  new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk: Buffer) => (raw += chunk.toString()));
    req.on('end', () => resolve(raw));
  });

/** A model that builds the Menu page with the site's tools, one call a request, then says it is done. */
function siteModel(): Server {
  return createServer((req, res) => {
    if (req.method === 'GET' && String(req.url).startsWith('/api/tags')) {
      res.end(JSON.stringify({ models: [{ name: 'fake', model: 'fake' }] }));
      return;
    }
    void readBody(req).then((raw) => {
      const body = JSON.parse(raw) as { messages: { role: string; content?: string; tool_name?: string }[]; tools?: { function: { name: string } }[] };
      const tools = (body.tools ?? []).map((tool) => tool.function.name);
      const line = (value: unknown): void => {
        res.write(`${JSON.stringify(value)}\n`);
      };
      const done = { model: 'fake', done: true, done_reason: 'stop', prompt_eval_count: 900, eval_count: 40, message: { role: 'assistant', content: '' } };
      res.setHeader('content-type', 'application/x-ndjson');
      if (tools.includes('echo')) {
        if (body.messages.some((message) => message.role === 'tool')) line({ model: 'fake', done: false, message: { role: 'assistant', content: 'done' } });
        else line({ model: 'fake', done: false, message: { role: 'assistant', content: '', tool_calls: [{ function: { name: 'echo', arguments: { word: 'adminium' } } }] } });
        line(done);
        res.end();
        return;
      }
      const newest = body.messages.map((message) => message.role).lastIndexOf('user');
      const results = body.messages.slice(newest).filter((message) => message.role === 'tool');
      const last = results.at(-1);
      if (last !== undefined) told.push({ tool: MOVES[results.length - 1]?.[0] ?? '?', content: String(last.content ?? '') });
      const move = tools.includes('add_table') ? MOVES[results.length] : undefined;
      if (move !== undefined) line({ model: 'fake', done: false, message: { role: 'assistant', content: '', tool_calls: [{ function: { name: move[0], arguments: move[1] } }] } });
      else line({ model: 'fake', done: false, message: { role: 'assistant', content: tools.includes('add_table') ? DONE : 'This is not a site session.' } });
      line(done);
      res.end();
    });
  });
}

async function ok<T>(res: APIResponse): Promise<T> {
  expect(res.ok(), `${res.url()} → ${String(res.status())} ${await res.text()}`).toBe(true);
  return (await res.json()) as T;
}

async function sweep(page: Page, label: string, testInfo: TestInfo): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
  const results = await new AxeBuilder({ page }).withTags(TAGS).exclude('iframe').analyze();
  expect(results.passes.length, `${label} — axe analysed nothing`).toBeGreaterThan(3);
  const lesser = results.violations.filter((violation) => !BLOCKING.has(violation.impact ?? ''));
  if (lesser.length > 0) testInfo.annotations.push({ type: 'axe-lesser', description: `${label}: ${lesser.map((v) => `${String(v.impact)}:${v.id}`).join(', ')}` });
  const blocking = results.violations.filter((violation) => BLOCKING.has(violation.impact ?? ''));
  expect(blocking, `${label}: ${blocking.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`).join('; ')}`).toEqual([]);
}

async function bothThemes(page: Page, label: string, testInfo: TestInfo): Promise<void> {
  await sweep(page, `${label} (light)`, testInfo);
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await sweep(page, `${label} (dark)`, testInfo);
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
}

let project: ProjectHarness;
let model: Server;
let link: string;
let context: BrowserContext;
let page: Page;
/** The site session the first test made, and its app: the second goes on in them. */
let sessionUrl = '';
let appKey = '';

test.beforeAll(async ({ browser }, testInfo) => {
  testInfo.setTimeout(240_000);
  // The design link signs in: no saved session (the project group's is written by project.spec.ts).
  context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, storageState: { cookies: [], origins: [] } });
  page = await context.newPage();
  project = await ProjectHarness.create({});
  model = siteModel();
  await new Promise<void>((resolve) => model.listen(0, '127.0.0.1', resolve));
  link = await project.design({
    ADMINIUM_EXPERIMENTAL_SITES: 'true',
    ADMINIUM_AI_OLLAMA_BASE_URL: `http://localhost:${String((model.address() as AddressInfo).port)}`,
    ADMINIUM_AI_MODEL: 'ollama/fake',
  });
});

test.afterAll(async () => {
  await context?.close();
  await project?.close();
  await new Promise<void>((resolve) => (model === undefined ? resolve() : model.close(() => resolve())));
});

// eslint-disable-next-line no-empty-pattern -- Playwright reads fixtures from this pattern, and the hook needs none.
test.afterEach(async ({}, testInfo) => {
  if (testInfo.status !== testInfo.expectedStatus) {
    await testInfo.attach('design server output', { body: project.output(), contentType: 'text/plain' });
    await testInfo.attach('what the tools told the model', { body: JSON.stringify(told, null, 2), contentType: 'application/json' });
  }
});

// eslint-disable-next-line no-empty-pattern -- Playwright reads fixtures from this pattern; both tests share the page above.
test('the Designer builds a Menu page from a table, drawn on the canvas in three frames', async ({}, testInfo) => {
  testInfo.setTimeout(240_000);
  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'What do you want to build?' })).toBeVisible();

  // A new site, started blank, with its first message: no Home control starts one yet.
  const models = await ok<{ selected: { connectionId: string; model: string } | null }>(await page.request.get(`${PROJECT_URL}/api/v1/designer/models`));
  expect(models.selected, 'the fake model is the selected one').not.toBeNull();
  const made = await ok<{ session: { id: string; site?: { appKey: string } } }>(
    await page.request.post(`${PROJECT_URL}/api/v1/designer/sessions`, {
      data: { connectionId: models.selected!.connectionId, model: models.selected!.model, kind: 'site', site: { name: 'Harbor Pizza' }, text: ASK },
    }),
  );
  appKey = made.session.site?.appKey ?? '';
  expect(appKey, 'the site session names its app').not.toBe('');
  sessionUrl = `${PROJECT_URL}/design/${made.session.id}`;
  await page.goto(sessionUrl);

  // The canvas: the site's Home in three frames, the chat in the Agent tab.
  const editing = page.getByRole('group', { name: 'Desktop frame, editing' });
  await expect(editing).toBeVisible({ timeout: 60_000 });
  await page.getByRole('tab', { name: 'Agent' }).click();

  // Opening a table to the site waits for the person, in the server's own words.
  const card = page.getByRole('alert').filter({ hasText: 'This change shows more to anyone' });
  await expect(card).toBeVisible({ timeout: 120_000 });
  await expect(card).toContainText('Menu items');
  await card.getByRole('button', { name: 'Show it' }).click();
  await expect(page.getByText(DONE)).toBeVisible({ timeout: 120_000 });
  expect(told.map((one) => one.tool)).toEqual(['add_table', 'set_access_entry', 'add_page', 'bind_rows']);
  // The reply comes before the turn ends: the engine still builds the app (its new table) and the canvas
  // stays locked, a click selecting nothing, until it does. On Postgres and MySQL that build takes longer.
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toHaveCount(0, { timeout: 120_000 });

  // The Designer's page came as its changes: drawn with the AI mark.
  await page.getByRole('tab', { name: 'Pages' }).click();
  await page.getByRole('button', { name: /^Menu\b/ }).click();
  // Desktop edited, Tablet and Phone beside it (inert, out of the accessibility tree): the rows in each.
  await expect(page.locator('[data-node-id="menu-rows"]')).toHaveCount(3);
  const rows = editing.locator('[data-node-id="menu-rows"]');
  await expect(rows).toBeVisible();
  await rows.click();
  await expect(page.getByText('AI · check').first()).toBeVisible();

  // The person's "Looks right" is kept through the session's operations route.
  await page.getByRole('button', { name: 'Looks right' }).click();
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible({ timeout: 15_000 });
  const site = await ok<{ rev: number; document: { pages: { id: string }[] }; published: unknown }>(await page.request.get(`${PROJECT_URL}/api/v1/designer/sessions/${made.session.id}/site`));
  expect(site.document.pages.map((one) => one.id)).toContain('menu');
  expect(site.published).toBeNull();

  // Three frames, the panels and the publish toolbar: swept by axe, light and dark.
  // Under `adminium design` Publish shows it at this computer's address; a browser has nowhere to put it online from here.
  const publishing = page.getByRole('group', { name: 'Publishing' });
  await expect(publishing.getByRole('button', { name: 'Show it at this computer’s address' })).toBeVisible();
  await expect(publishing.getByRole('button', { name: 'Put it online' })).toHaveCount(0);
  await bothThemes(page, 'the site canvas with three frames', testInfo);
});

test('Publish puts the site online, and a stranger reads the menu from the table', async ({ browser }, testInfo) => {
  testInfo.setTimeout(180_000);
  expect(sessionUrl, 'the first test made the site').not.toBe('');

  // A row in the table the Menu page lists.
  const connections = await ok<{ connections: { id: string }[] }>(await page.request.get(`${PROJECT_URL}/api/v1/connections`));
  const connectionId = connections.connections[0]!.id;
  const schema = await ok<{ model: { tables: { id: string; name: string }[] } }>(await page.request.get(`${PROJECT_URL}/api/v1/connections/${connectionId}/schema`));
  const table = schema.model.tables.find((one) => one.name.endsWith('menu_items'));
  expect(table, `menu_items among ${schema.model.tables.map((one) => one.name).join(', ')}`).toBeDefined();
  await ok(await page.request.post(`${PROJECT_URL}/api/v1/data/${connectionId}/${encodeURIComponent(table!.id)}`, { data: { values: { name: 'Margherita', price: '9.50' } } }));

  // Publish: the dialog asks the person to look at what the AI made, then the site is live.
  // The canvas reports what it measured on the frame it drew, once it settles.
  const reported = page.waitForResponse((response) => response.url().endsWith('/site/rendered') && response.request().method() === 'PUT', { timeout: 30_000 });
  await page.goto(sessionUrl);
  expect((await reported).status()).toBe(204);
  const bar = page.getByRole('group', { name: 'Publishing' });
  await bar.getByRole('button', { name: 'Show it at this computer’s address' }).click();
  const dialog = page.getByRole('dialog', { name: /^Publish / });
  await expect(dialog).toContainText('This site isn’t online yet. Publishing opens it to anyone who has the address.');
  await expect(dialog).toContainText(/Anyone can see: .*menu.items/i);
  const looked = dialog.getByRole('checkbox', { name: 'I’ve looked at these' });
  if (await looked.isVisible()) await looked.check();
  await dialog.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Published. It’s at this computer’s address now.')).toBeVisible({ timeout: 30_000 });
  // It opens there at once, with no public address set: on the preview's name, not the Designer's.
  const here = `${PROJECT_URL.replace('127.0.0.1', 'localhost')}/apps/${appKey}/customer/`;
  const opened = page.context().waitForEvent('page');
  await bar.getByRole('link', { name: 'Open the site' }).click();
  const site = await opened;
  await expect(site).toHaveURL(here);
  await expect(site.getByRole('heading').first()).toBeVisible({ timeout: 30_000 });
  await expect(site.getByText('This page isn’t available')).toHaveCount(0);
  await site.close();
  // Preview as visitor draws the published copy.
  await bar.getByRole('button', { name: 'Preview as visitor' }).click();
  await expect(page.getByText(/^Preview as visitor: what visitors see now · published /)).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Close preview' }).click();
  // Live, with nothing new to publish; this machine has no public address yet, so the reach chip stands in for "Published".
  await expect(bar.getByRole('button', { name: 'Publish' })).toBeDisabled();
  await expect(bar).toContainText('Visitors can’t reach this server yet');

  // A stranger, with no session, at this computer's address: under `adminium design` an app's own pages are
  // served on the preview host (localhost), never the Designer's (127.0.0.1). The public origin is set as a
  // server put online would have it; the path runs against this machine.
  const before = await ok<{ data: { publicOrigin?: string | null } }>(await page.request.get(`${PROJECT_URL}/api/v1/settings/email`));
  await ok(await page.request.put(`${PROJECT_URL}/api/v1/settings/email`, { data: { publicOrigin: PUBLIC_ORIGIN } }));
  const stranger = await browser.newContext({ baseURL: PROJECT_URL.replace('127.0.0.1', 'localhost'), storageState: { cookies: [], origins: [] } });
  try {
    const visitor = await stranger.newPage();
    await visitor.goto(new URL(`${PUBLIC_ORIGIN}/apps/${appKey}/customer/menu`).pathname);
    await expect(visitor.getByText('Margherita')).toBeVisible({ timeout: 30_000 });
    await expect(visitor.getByText('9.50')).toBeVisible();
    // The canvas's marks never reach a visitor.
    await expect(visitor.getByText('AI · check')).toHaveCount(0);
    await sweep(visitor, 'the published Menu page, as a stranger', testInfo);
  } finally {
    await stranger.close();
    await page.request.put(`${PROJECT_URL}/api/v1/settings/email`, { data: { publicOrigin: before.data.publicOrigin ?? null } });
  }
});

// eslint-disable-next-line no-empty-pattern -- Playwright reads fixtures from this pattern; the tests share the page above.
test('Publish as template checks the site, saves its package, and the next one is a new version', async ({}, testInfo) => {
  testInfo.setTimeout(120_000);
  expect(sessionUrl, 'the first test made the site').not.toBe('');
  await page.goto(sessionUrl);
  const bar = page.getByRole('group', { name: 'Publishing' }).locator('xpath=..');
  const open = async () => {
    await bar.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Publish as template' }).click();
    return page.getByRole('dialog', { name: 'Publish as template' });
  };

  // Check: the catalog's review of the working copy, by tone, ending on what is never packed.
  let dialog = await open();
  await expect(dialog.getByRole('list', { name: 'Steps' })).toBeVisible();
  await expect(dialog.getByRole('status')).toContainText(/to fix · \d+ to look at · /, { timeout: 30_000 });
  await expect(dialog).toContainText('Your live rows, people, keys, chats and secrets are never packed.');
  await sweep(page, 'Publish as template, at Check', testInfo);

  // Describe: the site's name, 1.0.0.
  await dialog.getByRole('button', { name: 'Next' }).click();
  await expect(dialog.getByLabel('Name')).toHaveValue('Harbor Pizza');
  await expect(dialog.getByLabel('Version')).toHaveValue('1.0.0');
  await dialog.getByRole('button', { name: 'Food' }).click();

  // Pack: Download saves the private package.
  await dialog.getByRole('button', { name: 'Next' }).click();
  const file = `template-${appKey}-1.0.0.tgz`;
  await expect(dialog).toContainText(`Saves ${file}`);
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download' }).click();
  expect((await download).suggestedFilename()).toBe(file);
  await expect(page.getByText(new RegExp(`^Saved ${file.replace(/\./g, '\\.')} · [\\d.]+ MB$`))).toBeVisible();
  await expect(dialog).toHaveCount(0);

  // The project kept what it was packed as: the next one is a new version of it.
  dialog = await open();
  await dialog.getByRole('button', { name: 'Next' }).click();
  await expect(dialog.getByRole('status')).toHaveText('New version of Harbor Pizza 1.0.0');
  await expect(dialog.getByLabel('Version')).toHaveValue('1.0.1');
  await expect(dialog.getByRole('button', { name: 'Food' })).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: 'Back' }).click();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
});

test('a landing page on the canvas: an editor changes and keeps it, a reader only reads it', () => {
  test.fixme(true, 'waits for the Pages add-on to mount host.app.LandingCanvas (in the add-ons repo)');
  // Once it mounts: an editor opens a landing page in the Pages add-on, changes its heading on the
  // canvas and sees "Saved"; a reader opens the same page, finds the canvas read-only (no Publish,
  // no editing frame) with the editor's heading; both swept by axe, light and dark.
});

// SPDX-License-Identifier: MIT
/**
 * A SHARED TABLET AT THE DOOR, as people use it: connected with six digits, a
 * PIN chosen with a start code, in and out, a wrong PIN, a morning without a
 * signal, and a tablet somebody guessed on.
 *
 * Alone, on its own port, after `pnpm build`:
 * `E2E_PORT=4882 pnpm --filter @adminium/e2e e2e:pin-door`
 * (`PIN_DOOR_SHOTS=<folder>` keeps a picture of every screen).
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { at, SERVER, startPinDoorWorld, type PinDoorWorld } from './pinDoorWorld.js';

let world: PinDoorWorld;
let page: Page;
const SHOTS = process.env['PIN_DOOR_SHOTS'] ?? '';

test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ browser }) => {
  world = await startPinDoorWorld();
  // One tablet for the whole day: what it keeps stays from test to test.
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, locale: 'en-US' });
  page = await context.newPage();
});
test.afterAll(async () => {
  await page?.context().close();
  await world?.close();
});

const LYING = { width: 1024, height: 768 };
const STANDING = { width: 768, height: 1024 };

/** Every screen: large enough to touch, room between, nothing cut off, nothing axe objects to; and a picture of it both ways. */
async function look(name: string): Promise<void> {
  // The line of 20 seconds stands still for the checks.
  for (const [way, size] of [['standing', STANDING], ['lying', LYING]] as const) {
    await page.setViewportSize(size);
    const wrong = await page.evaluate(() => {
      const boxes = [...document.querySelectorAll('.x-pin button')].map((one) => ({ name: one.textContent, box: one.getBoundingClientRect() })).filter((one) => one.box.height > 0);
      const out: string[] = [];
      for (const { name: what, box } of boxes) {
        if (box.height < 71.5 || box.width < 71.5) out.push(`${String(what)} is ${String(Math.round(box.width))} by ${String(Math.round(box.height))}`);
        if (box.left < 0 || box.right > window.innerWidth) out.push(`${String(what)} is cut off`);
      }
      for (let i = 0; i < boxes.length; i += 1)
        for (const other of boxes.slice(i + 1)) {
          const a = boxes[i]!.box;
          const across = Math.max(a.left, other.box.left) - Math.min(a.right, other.box.right);
          const down = Math.max(a.top, other.box.top) - Math.min(a.bottom, other.box.bottom);
          if (Math.max(across, down) < 15.5) out.push(`${String(boxes[i]!.name)} and ${String(other.name)} are ${String(Math.round(Math.max(across, down)))} apart`);
        }
      if (document.documentElement.scrollWidth > window.innerWidth) out.push('the page is wider than the tablet');
      // The list of names is read by moving it; every other screen shows all of itself.
      if (document.querySelector('.x-pin-names') === null && document.documentElement.scrollHeight > window.innerHeight) out.push('the page is longer than the tablet');
      return out;
    });
    expect(wrong, `${name}, ${way}`).toEqual([]);
    if (SHOTS !== '') {
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: join(SHOTS, `${name}-${way}.png`) });
    }
  }
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((one) => `${one.id}: ${one.nodes.map((node) => node.target.join(' ')).join(', ')}`), name).toEqual([]);
}

const type = async (digits: string): Promise<void> => {
  for (const digit of digits) await page.getByRole('group', { name: 'Digits' }).getByRole('button', { name: digit, exact: true }).click();
};
const who = (name: string) => page.locator('[data-who]').filter({ hasText: name });
const home = () => expect(page.getByRole('heading', { name: 'Everybody' })).toBeVisible({ timeout: 25_000 });
const token = () => page.evaluate(() => window.localStorage.getItem('adminium-pin-tablet'));

test('is connected with the six digits of its lead’s screen', async () => {
  await page.goto(`${SERVER}/x/pin`);
  await expect(page.getByRole('heading', { name: 'Connect this tablet' })).toBeVisible();
  await look('connect');
  await type('000000');
  await expect(page.getByRole('alert')).toHaveText('These six digits do not fit. Type them again.');
  const { code } = await world.pairing('Oven shelf');
  await type(code);
  await expect(page.getByRole('heading', { name: 'Connected: Markt' })).toBeVisible();
  await look('connected');
  await home();
  await expect(page.locator('.x-pin-brand')).toHaveText('BOBäckerei Ostwind · Markt');
  // Around now: whoever starts or ends within the hour, the nearest first, with their time.
  await expect(page.locator('[data-around] .x-pin-short')).toHaveText(['Olga P.', 'Tom R.', 'Viktor M.']);
  await expect(page.locator('[data-around]').last()).toHaveText(/in\s*until \d\d:\d\d$/);
  await look('names');
  // The page a browser opens again is the same tablet.
  await page.reload();
  await home();
});

test('gives somebody a PIN of their own with a start code', async () => {
  await who('Olga').click();
  await expect(page.getByText('Your four digits')).toBeVisible();
  await type('25');
  await look('pin');
  await type('80');
  await expect(page.getByText('Ask your lead for a start code.')).toBeVisible();
  await look('no-pin');
  const code = await world.startCode(6);
  await page.getByRole('button', { name: 'I have a code' }).click();
  await type(code.slice(0, 3));
  await look('start-code');
  await type(code.slice(3));
  await expect(page.getByRole('heading', { name: 'Choose four digits' })).toBeVisible();
  await type('1234');
  await expect(page.getByRole('heading', { name: 'Once more, the same' })).toBeVisible();
  await type('1234');
  await expect(page.getByRole('alert')).toHaveText('1234 is easy to guess. Take another one.');
  await look('easy');
  await type('2580');
  await expect(page.getByRole('heading', { name: 'Once more, the same' })).toBeVisible();
  await type('2581');
  await expect(page.getByRole('alert')).toHaveText('The two were not the same. Start again.');
  await type('2580');
  await expect(page.getByRole('heading', { name: 'Once more, the same' })).toBeVisible();
  await type('2580');
  // They are in at once, and may press without typing it again.
  await expect(page.getByRole('heading', { name: /Olga\.$/ })).toBeVisible();
  await expect(page.getByText('Your PIN is set.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'In', exact: true })).toBeVisible();
  await look('set');
  await page.getByRole('button', { name: 'Back to the names' }).click();
  await home();
});

test('takes a name, four digits and one press', async () => {
  await who('Olga').click();
  await type('2580');
  await expect(page.getByRole('heading', { name: /^(Good morning|Hello|Good evening), Olga\.$/ })).toBeVisible();
  await expect(page.getByText(/^Your shift \d\d:\d\d–\d\d:\d\d, Counter$/)).toBeVisible();
  await expect(page.getByText('This week 12:00')).toBeVisible();
  // The one that fits stands large, the others under it, none is missing.
  await expect(page.locator('[data-look="only"]')).toHaveText('In');
  await expect(page.locator('[data-look="small"]')).toHaveText(['Break', 'Back', 'Out']);
  await look('acts');
  await page.getByRole('button', { name: /^Your lead changed / }).click();
  await expect(page.getByText('That day 6:15')).toBeVisible();
  await expect(page.getByText('“The till had to be counted twice”')).toBeVisible();
  await look('acts-open');
  await page.getByRole('button', { name: 'In', exact: true }).click();
  await expect(page.getByRole('heading', { name: /^In at \d\d:\d\d\.$/ })).toBeVisible();
  await look('done');
  await home();
  expect(world.taps().map((tap) => [tap['member_id'], tap['kind'], tap['device'], tap['doubt'], tap['late'], tap['via']])).toEqual([[6, 'in', 'Oven shelf', null, 0, 'tablet']]);
});

test('offers both ways to go when a break is due', async () => {
  world.sql(`UPDATE rota_members SET clock_state = 'in', since = ?, break_due_at = ? WHERE id = 6`, at(-370), at(-10));
  await who('Olga').click();
  await type('2580');
  await expect(page.locator('[data-look="big"]')).toHaveText(['Break', 'Out', 'OutI had my 30 minutes']);
  await look('acts-three');
  await page.getByRole('button', { name: 'Back to the names' }).click();
  await home();
});

test('notes a wrong PIN, and takes the right one after it', async () => {
  const before = world.taps().length;
  await who('Olga').click();
  await type('9999');
  await expect(page.getByRole('heading', { name: /^Noted \d\d:\d\d\.$/ })).toBeVisible();
  await expect(page.getByText('Your lead will check it.')).toBeVisible();
  await look('noted');
  expect(await world.noted()).toHaveLength(1);
  await page.getByRole('button', { name: 'Type my PIN again' }).click();
  await type('2580');
  await page.getByRole('button', { name: 'Break' }).click();
  await expect(page.getByRole('heading', { name: /^Break since/ })).toBeVisible();
  expect(world.taps()).toHaveLength(before + 1);
  expect(await world.noted()).toEqual([]);
  await home();
});

test('closes by itself after twenty seconds, and a touch starts them again', async () => {
  await who('Olga').click();
  await type('2580');
  await expect(page.getByRole('timer')).toBeVisible();
  await page.waitForTimeout(12_000);
  await page.locator('h1').click();
  await page.waitForTimeout(12_000);
  await expect(page.getByRole('heading', { name: /Olga\.$/ })).toBeVisible();
  await home();
});

test('keeps every tap while there is no signal, and sends them in order when it is back', async () => {
  const before = world.taps().length;
  await page.context().setOffline(true);
  await who('Olga').click();
  await type('2580');
  // It knows nothing now: no greeting, all four large.
  await expect(page.getByRole('heading', { name: 'What do you want to do?' })).toBeVisible();
  await expect(page.getByText('No connection.')).toBeVisible();
  await expect(page.locator('[data-look="big"]')).toHaveText(['In', 'Break', 'Back', 'Out']);
  await look('off-acts');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByText('It is checked when the line is back.')).toBeVisible();
  await look('off-noted');
  await home();
  await who('Olga').click();
  await type('2580');
  await page.getByRole('button', { name: 'Out', exact: true }).click();
  await expect(page.getByText('2 kept')).toBeVisible();
  await home();
  await look('off-names');
  // What the tablet keeps gives no PIN away.
  const kept = await page.evaluate(() => JSON.stringify(window.localStorage));
  expect(kept).toContain('sealed');
  expect(kept).not.toMatch(/(?<![\w-])2580(?![\w-])/);
  expect(world.taps()).toHaveLength(before);
  await page.context().setOffline(false);
  await expect.poll(() => world.taps().slice(before).map((tap) => [tap['kind'], tap['late'], tap['doubt']]), { timeout: 20_000 }).toEqual([['back', 1, null], ['out', 1, null]]);
  await expect(page.getByText('No connection.')).toBeHidden();
  // The rows are written beside the answer, which takes its even time: the tablet lets go of them once it has it.
  await expect.poll(() => page.evaluate(() => window.localStorage.getItem('adminium-pin-kept'))).toBe('[]');
});

test('opens again without a signal, with the names it had, and loses nothing pressed then', async () => {
  const before = world.taps().length;
  await page.reload();
  await home();
  await expect.poll(() => page.evaluate(async () => (await (await caches.open('adminium-pin:1')).keys()).some((one) => new URL(one.url).pathname === '/x/pin')), { timeout: 20_000 }).toBe(true);
  world.line(false);
  try {
    await page.reload();
    await home();
    await expect(page.getByText('No connection.')).toBeVisible();
    await look('off-opened');
    await who('Olga').click();
    await type('2580');
    await page.getByRole('button', { name: 'In', exact: true }).click();
    await expect(page.getByText('It is checked when the line is back.')).toBeVisible();
    // Loaded anew once more: what was pressed is there still.
    await page.reload();
    await expect(page.getByText('1 kept')).toBeVisible();
  } finally {
    world.line(true);
  }
  await expect.poll(() => world.taps().slice(before).map((tap) => [tap['kind'], tap['late']]), { timeout: 30_000 }).toEqual([['in', 1]]);
  await expect.poll(() => page.evaluate(() => window.localStorage.getItem('adminium-pin-kept'))).toBe('[]');
  await home();
});

test('keeps a press whose answer never came, and it counts once', async () => {
  const before = world.taps().length;
  await page.route('**/x/pin/api/act', async (route) => {
    await route.fetch();
    await route.abort();
  });
  await who('Olga').click();
  await type('2580');
  await page.getByRole('button', { name: 'In', exact: true }).click();
  await expect(page.getByText('It is checked when the line is back.')).toBeVisible();
  await page.unroute('**/x/pin/api/act');
  await expect.poll(() => page.evaluate(() => window.localStorage.getItem('adminium-pin-kept')), { timeout: 20_000 }).toBe('[]');
  expect(world.taps()).toHaveLength(before + 1);
  await home();
});

test('says "one moment" while the add-on is updated, and loses nothing', async () => {
  const before = world.taps().length;
  await who('Olga').click();
  await type('2580');
  await expect(page.getByRole('heading', { name: /Olga\.$/ })).toBeVisible();
  await world.addOnIs('updating');
  await page.getByRole('button', { name: 'Out', exact: true }).click();
  await expect(page.getByText('It is checked in a moment.')).toBeVisible();
  await expect(page.getByText('One moment.')).toBeVisible();
  await look('wait-noted');
  await home();
  await look('wait-names');
  // After ten minutes it says so. Its clock is moved on; the server's stays.
  await page.evaluate(() => {
    const was = Date.now;
    Date.now = () => was() + 11 * 60_000;
    window.dispatchEvent(new Event('online'));
  });
  await expect(page.getByText('This tablet is not working just now. Tell your lead.')).toBeVisible();
  await look('stuck-names');
  await world.addOnIs('installed');
  await expect.poll(() => world.taps().slice(before).map((tap) => [tap['kind'], tap['late']]), { timeout: 20_000 }).toEqual([['out', 1]]);
  await expect(page.getByText('One moment.')).toBeHidden();
  // Switched off by the owner is neither: it is the lead who knows.
  world.sql('UPDATE rota_settings SET tablet = 0');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'This tablet is switched off just now.' })).toBeVisible();
  await look('switched-off');
  world.sql('UPDATE rota_settings SET tablet = 1');
  await page.reload();
  await home();
});

test('goes on with everybody while one press has to stay on it', async () => {
  const before = world.taps().length;
  await who('Olga').click();
  await type('2580');
  const full = '**/x/pin/api/{act,queue}';
  await page.route(full, (route) => (route.request().url().endsWith('act') ? route.fulfill({ status: 503, json: { error: 'full' } }) : route.fulfill({ json: { taken: [] } })));
  await page.getByRole('button', { name: 'In', exact: true }).click();
  await expect(page.getByText('It stays on this tablet and goes later by itself. Tell your lead.')).toBeVisible();
  await look('left-noted');
  // Loaded anew it opens, says what it keeps, and asks for a PIN.
  await page.reload();
  await home();
  await expect(page.getByText('Some taps could not be handed in yet. They go later by themselves.')).toBeVisible();
  await look('left-names');
  await who('Olga').click();
  await type('2580');
  await expect(page.getByRole('heading', { name: /Olga\.$/ })).toBeVisible();
  await page.unroute(full);
  await page.reload();
  await expect.poll(() => world.taps().slice(before).map((tap) => [tap['kind'], tap['late']]), { timeout: 20_000 }).toEqual([['in', 1]]);
  await expect(page.getByText(/could not be handed in yet/)).toBeHidden();
  await home();
});

test('answers everybody alike once somebody guessed on it, and loses nothing', async () => {
  const before = world.taps().length;
  await world.guess((await token())!, 30);
  const press = async (pin: string): Promise<string> => {
    await who('Olga').click();
    await type(pin);
    await expect(page.getByRole('heading', { name: 'What do you want to do?' })).toBeVisible();
    const asked = await page.locator('.x-pin-acts').innerText();
    await page.getByRole('button', { name: 'Out', exact: true }).click();
    await expect(page.getByRole('heading', { name: /^Noted/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Type my PIN again' })).toHaveCount(0);
    const said = (await page.locator('.x-pin-said').innerText()).replace(/\d\d:\d\d/, '');
    await home();
    return asked + said;
  };
  // Right and wrong read the same, word for word.
  expect(await press('9999')).toBe(await press('2580'));
  expect(world.taps()).toHaveLength(before);
  const [device] = ((await world.staff('GET', 'pin-devices?addOn=rota&door=clock'))['data'] as { devices: { id: string }[] }).devices;
  await world.staff('POST', `pin-devices/${device!.id}/fine`);
  expect(world.taps().slice(before).map((tap) => tap['kind'])).toEqual(['out']);
});

test('takes a number where the names are switched off, and has letters where they are many', async () => {
  world.sql('UPDATE rota_settings SET names = 0');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Type your staff number' })).toBeVisible();
  await type('206');
  await look('number');
  await page.getByRole('button', { name: 'Next' }).click();
  await type('2580');
  await expect(page.getByRole('heading', { name: /Olga\.$/ })).toBeVisible();
  await page.getByRole('button', { name: 'Back to the names' }).click();
  // Nobody is told that they have no PIN yet, so the way to a first one stands there for everybody.
  const start = await world.startCode(5);
  await type('205');
  await page.getByRole('button', { name: 'Next' }).click();
  await look('number-pin');
  await page.getByRole('button', { name: 'I have a start code' }).click();
  await type(start);
  await expect(page.getByRole('heading', { name: 'Choose four digits' })).toBeVisible();
  await type('3691');
  await expect(page.getByRole('heading', { name: 'Once more, the same' })).toBeVisible();
  await type('3691');
  // They are in at once, and told by what they are found next time.
  await expect(page.getByText('Your PIN is set.')).toBeVisible();
  await expect(page.getByText(/Next time: your number, then these digits\./)).toBeVisible();
  await page.getByRole('button', { name: 'Back to the names' }).click();
  await expect(page.getByRole('heading', { name: 'Type your staff number' })).toBeVisible();
  world.sql('UPDATE rota_settings SET names = 1');
  for (let i = 0; i < 40; i += 1) {
    world.sql('INSERT INTO rota_persons (id, full_name) VALUES (?, ?)', 100 + i, `More ${String(i)}`);
    world.sql(`INSERT INTO rota_members (id, person_id, place_id, short_name, staff_no, active, "lead", clock_state) VALUES (?, ?, 1, ?, ?, 1, 0, 'out')`, 100 + i, 100 + i, `${String.fromCharCode(65 + (i % 26))}${'aeiou'[i % 5]!}ra ${String.fromCharCode(90 - (i % 26))}.`, 400 + i);
  }
  await page.reload();
  await home();
  await look('many');
  const letters = page.getByRole('navigation', { name: 'Letters' });
  await letters.getByRole('button').last().click();
  await expect(page.locator('[data-who]').last()).toBeInViewport();
});

test('speaks the language it was connected in, right to left too', async () => {
  for (const [language, title] of [['de-DE', 'Alle'], ['ar-EG', 'الجميع']] as const) {
    const { code } = await world.pairing(`In ${language}`, 1, language);
    const paired = await page.evaluate(async (digits) => (await fetch('/x/pin/api/pair', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: digits }) })).json() as Promise<{ token: string }>, code);
    await page.evaluate((given) => window.localStorage.setItem('adminium-pin-tablet', given), paired.token);
    await page.reload();
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('dir', language === 'ar-EG' ? 'rtl' : 'ltr');
    await look(`names-${language}`);
    await who('Olga').click();
    await page.getByRole('group').getByRole('button', { name: '2', exact: true }).click();
    await look(`pin-${language}`);
    await page.reload();
  }
});

test('says the same whatever ended it, and can be connected again', async () => {
  const { devices } = (await world.staff('GET', 'pin-devices?addOn=rota&door=clock'))['data'] as { devices: { id: string }[] };
  for (const device of devices) await world.staff('DELETE', `pin-devices/${device.id}`);
  await page.reload();
  await expect(page.getByRole('heading', { name: /.+/ })).toHaveCount(1);
  await look('gone');
  await page.getByRole('button').click();
  const { code } = await world.pairing('A new one');
  await page.getByRole('group').getByRole('button', { name: code[0]!, exact: true }).waitFor();
  for (const digit of code) await page.getByRole('group').getByRole('button', { name: digit, exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Connected: Markt' })).toBeVisible();
});

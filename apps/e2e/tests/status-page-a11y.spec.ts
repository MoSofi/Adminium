// SPDX-License-Identifier: MIT
/**
 * A row's status page (`/x/status#<token>`) in the BUILT bundle, through axe:
 * a repair on its way, one that was cancelled, and a link that opens nothing;
 * light and dark, desktop and phone, English and Arabic. And what a page asks:
 * an estimate still to answer, half answered, refused because it changed, and
 * answered. And two readers of one link: the first one's answer moves the page
 * on, the second one's comes too late.
 *
 * No server: the page and its files are read from the build, and its calls
 * are answered here. What the server says is pinned in its own suite
 * (`apps/server/test/status-page*.test.ts`). Every finding fails.
 */
import { readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'dashboard', 'dist');
const ORIGIN = 'https://bikes.example';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const TYPES: Readonly<Record<string, string>> = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const LIVE = 'a'.repeat(32);
const STOPPED = 'b'.repeat(32);
const DEAD = 'c'.repeat(32);
const VISIT = 'd'.repeat(32);
const ASKED = 'e'.repeat(32);
const BUSINESS = { name: 'Spoke & Wrench', legalName: 'Spoke & Wrench Ltd', email: 'hello@bikes.example', privacyNotice: null, hasLogo: false };

const say = (ar: boolean, en: string, arabic: string): string => (ar ? arabic : en);
const text = (value: string) => ({ kind: 'text', value });

function answer(token: string, language: string): { status: number; json: unknown } {
  if (token === DEAD) return { status: 404, json: { error: 'unavailable' } };
  const ar = language === 'ar-EG';
  const booked = { label: say(ar, 'Booked in', 'تم التسجيل'), state: 'done', at: { kind: 'moment', value: '2026-11-02T08:10:00.000Z' } };
  if (token === ASKED) return { status: 200, json: asking(ar, language, booked, 'open') };
  if (token === VISIT) return { status: 200, json: visit(ar, language, booked) };
  return {
    status: 200,
    json: {
      business: BUSINESS,
      accent: 'teal',
      language,
      languages: ['en-US', 'ar-EG'],
      zone: 'Europe/Berlin',
      status: {
        title: say(ar, 'Your repair', 'إصلاحك'),
        steps:
          token === STOPPED
            ? [booked, { label: say(ar, 'Cancelled', 'أُلغي'), state: 'stopped', at: null }]
            : [
                booked,
                { label: say(ar, 'On the stand', 'قيد العمل'), state: 'done', at: null },
                { label: say(ar, 'Ready to collect', 'جاهز للاستلام'), state: 'now', at: { kind: 'moment', value: '2026-11-04T15:30:00.000Z' } },
                { label: say(ar, 'Collected', 'تم الاستلام'), state: 'next', at: null },
              ],
        show: [
          { label: say(ar, 'Bike', 'الدراجة'), value: text('Cargo tandem “Zweispurlastenfahrradsonderanfertigung” with a very long name') },
          { label: say(ar, 'Price', 'السعر'), value: { kind: 'money', value: '1289.50', currency: 'EUR' } },
          { label: say(ar, 'Pickup window', 'وقت الاستلام'), value: { kind: 'moment', value: '2026-11-05T09:00:00.000Z', to: '2026-11-05T17:00:00.000Z' } },
        ],
        lines: {
          labels: [say(ar, 'Part', 'القطعة'), say(ar, 'Quantity', 'الكمية'), say(ar, 'State', 'الحالة'), say(ar, 'Price', 'السعر')],
          rows: [
            [text('Chain, 11-speed'), { kind: 'number', value: '1' }, text(say(ar, 'Arrived', 'وصلت')), { kind: 'money', value: '42', currency: 'EUR' }],
            [text('Hydraulic brake pads'), { kind: 'number', value: '2' }, text(say(ar, 'On order', 'تم طلبها')), { kind: 'money', value: '36', currency: 'EUR' }],
          ],
          more: false,
        },
      },
    },
  };
}

/** Two bikes under one link, each with steps of its own. */
function visit(ar: boolean, language: string, booked: unknown): unknown {
  const own = (label: string, at: string | null) => [booked, { label, state: 'now', at: at === null ? null : { kind: 'moment', value: at } }, { label: say(ar, 'Collected', 'تم الاستلام'), state: 'next', at: null }];
  return {
    business: BUSINESS,
    accent: 'teal',
    language,
    languages: ['en-US', 'ar-EG'],
    zone: 'Europe/Berlin',
    status: {
      title: say(ar, 'Your visit', 'زيارتك'),
      steps: [],
      show: [{ label: say(ar, 'Total', 'الإجمالي'), value: { kind: 'money', value: '205', currency: 'EUR' } }],
      lines: {
        labels: [say(ar, 'Bike', 'الدراجة'), say(ar, 'Number', 'الرقم'), say(ar, 'Price', 'السعر')],
        rows: [
          [text(say(ar, 'Black cargo bike', 'دراجة شحن سوداء')), text('R-1036'), { kind: 'money', value: '163', currency: 'EUR' }],
          [text('Zweispurlastenfahrradsonderanfertigung'), text('R-1037'), { kind: 'money', value: '42', currency: 'EUR' }],
        ],
        steps: [own(say(ar, 'Waiting for a part', 'في انتظار قطعة'), null), own(say(ar, 'Ready to collect', 'جاهز للاستلام'), '2026-11-04T15:30:00.000Z')],
        more: false,
      },
    },
  };
}

const PICTURE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** One estimate, as it waits, as a newer one that replaced it, and as it was answered. */
function asking(ar: boolean, language: string, booked: unknown, state: 'open' | 'newer' | 'answered'): unknown {
  const money = (value: string) => ({ kind: 'money', value, currency: 'EUR' });
  const line = (en: string, arabic: string, gross: string | null, more: object = {}) => ({ title: text(say(ar, en, arabic)), note: null, marks: [], pictures: [], net: null, tax: null, gross: gross === null ? null : money(gross), adds: gross === null ? null : { net: gross, tax: '4.10', gross }, ...more });
  const title = say(ar, 'Your estimate', 'عرض السعر');
  const about = text(say(ar, 'Black cargo bike', 'دراجة شحن سوداء'));
  const open = {
    state: 'open',
    proof: `ref.${state}`,
    same: state,
    title,
    about,
    version: text(state === 'newer' ? '3' : '2'),
    validUntil: { kind: 'day', value: '2026-11-30' },
    show: [{ label: say(ar, 'Estimate no.', 'رقم العرض'), value: text('KV-1036') }],
    lines: [
      line('New chain and cassette', 'سلسلة جديدة', state === 'newer' ? '95.20' : '89.20', { note: text(say(ar, 'Worn to the limit; it jumps under load.', 'مهترئة تمامًا.')), marks: [text(say(ar, 'Needed now', 'مطلوب الآن'))], pictures: ['one'] }),
      line('Zweispurlastenfahrradsonderanfertigungsbremsbeläge', 'وسادات الفرامل', '42.00', { marks: [text(say(ar, 'Can wait', 'يمكن الانتظار')), text(say(ar, 'Used part', 'قطعة مستعملة'))] }),
      line('The saddle has a small tear.', 'في المقعد تمزق صغير.', null),
    ],
    currency: 'EUR',
    taxed: true,
    before: '30.00',
    upTo: '500.00',
    terms: 'https://bikes.example/terms',
    button: { pay: say(ar, 'Place the order: I agree to pay', 'أطلب التنفيذ وأوافق على الدفع'), free: say(ar, 'Approve', 'موافقة') },
  };
  const answered = { state: 'answered', title, about, version: text('3'), said: { at: '2026-11-04T15:30:00.000Z', channel: 'link', gross: '95.20', tax: '4.10', currency: 'EUR', lines: [{ title: say(ar, 'New chain and cassette', 'سلسلة جديدة'), chosen: true, gross: '95.20' }, { title: say(ar, 'Brake pads', 'وسادات الفرامل'), chosen: false, gross: '42.00' }] } };
  return {
    business: BUSINESS,
    phone: '+49 30 123456',
    accent: 'teal',
    language,
    languages: ['en-US', 'ar-EG'],
    zone: 'Europe/Berlin',
    status: { title: say(ar, 'Your repair', 'إصلاحك'), steps: [booked], show: [], lines: null },
    asks: { cards: [state === 'answered' ? answered : open], about: [{ ref: 'a1', label: about }, { ref: 'a2', label: text(say(ar, 'Red city bike', 'دراجة حمراء')) }], say: ['call', 'question'] },
    pay: state === 'answered' ? [{ ref: 'p1', label: 'R-1036', due: '95.20', currency: 'EUR', online: true }] : [],
  };
}

async function serve(page: Page, asked: string[]): Promise<void> {
  await page.route(`${ORIGIN}/**`, async (route) => {
    const url = new URL(route.request().url());
    asked.push(url.href);
    if (url.pathname.startsWith('/x/assets/')) {
      const file = join(DIST, url.pathname);
      return route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(file) });
    }
    if (url.pathname === '/x/status/api/open') {
      const body = route.request().postDataJSON() as { token: string; language?: string };
      return route.fulfill(answer(body.token, body.language ?? 'en-US'));
    }
    if (url.pathname === '/x/status/api/file') return route.fulfill({ status: 200, contentType: 'image/png', body: PICTURE });
    if (url.pathname === '/x/status/api/answer') {
      // The first press meets a newer one; the next is taken.
      const { proof, language } = route.request().postDataJSON() as { proof: string; language: string };
      const newer = proof === 'ref.open';
      const booked = { label: say(language === 'ar-EG', 'Booked in', 'تم التسجيل'), state: 'done', at: null };
      return route.fulfill({ json: { ok: !newer, why: newer ? 'newer' : null, settled: true, page: asking(language === 'ar-EG', language, booked, newer ? 'newer' : 'answered') } });
    }
    if (url.pathname === '/x/status') return route.fulfill({ status: 200, contentType: 'text/html', body: readFileSync(join(DIST, 'x', 'index.html'), 'utf8') });
    return route.fulfill({ status: 404, body: '' });
  });
}

/** What a reader's eyes meet: how large the text is, and how far each control's edge stands out from the ground it is on. */
function looksOf(): { sentences: number[]; smallest: number; edges: number[] } {
  const size = (element: Element): number => parseFloat(getComputedStyle(element).fontSize);
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const light = (colour: string): number => {
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = colour;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((byte) => (byte / 255 <= 0.04045 ? byte / 255 / 12.92 : ((byte / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const ground = (element: Element | null): string => {
    for (let at = element; at !== null; at = at.parentElement) {
      const colour = getComputedStyle(at).backgroundColor;
      if (!/^rgba\(.*, 0\)$|^transparent$/.test(colour)) return colour;
    }
    return 'white';
  };
  const drawn = [...document.querySelectorAll('.x-page *')].filter((element) => element.closest('.x-sr') === null && [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim() !== '') && element.getBoundingClientRect().height > 0 && element.tagName !== 'OPTION');
  return {
    sentences: [...document.querySelectorAll('.x-status-note, .x-status-label, .x-status-show dd, .x-status-line-name, .x-status-line-about, .x-button, .x-language-button, .x-status-choice-note, .x-status-pick span, .x-status-open, .x-status-price')].map(size),
    smallest: Math.min(...drawn.map(size)),
    edges: [...document.querySelectorAll('.x-language-button, .x-button-secondary, .x-status-pick span, .x-status-picture, .x-status select, .x-status textarea, li[data-state="next"] > .x-status-dot')].map((element) => {
      const [a, b] = [light(getComputedStyle(element).borderTopColor), light(ground(element.parentElement))].sort((x, y) => y - x);
      return (a! + 0.05) / (b! + 0.05);
    }),
  };
}

const SHOTS = process.env['E2E_SHOTS'] ?? '';

/** Every measure of one state: no sideways scroll, text a phone can be read by, edges that are seen, and axe. */
async function measure(page: Page, at: string, name: string, phone: boolean): Promise<string[]> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${at}: ${name}: no sideways scroll`).toBe(true);
  await page.evaluate(async () => void (await document.fonts.ready));
  const looks = await page.evaluate(looksOf);
  if (phone) {
    expect(looks.sentences, `${at}: ${name}: nothing measured`).not.toEqual([]);
    expect(Math.min(...looks.sentences), `${at}: ${name}: running text`).toBeGreaterThanOrEqual(16);
    expect(looks.smallest, `${at}: ${name}: the smallest text`).toBeGreaterThanOrEqual(14);
  }
  if (name !== 'dead') expect(looks.edges.length, `${at}: ${name}: no edge measured`).toBeGreaterThan(0);
  for (const edge of looks.edges) expect(edge, `${at}: ${name}: the edge of a control`).toBeGreaterThanOrEqual(3);
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(results.passes.length, `${at}: axe examined nothing`).toBeGreaterThan(0);
  if (SHOTS !== '') await page.screenshot({ path: join(SHOTS, `status-${name}-${at.replace(/[ ,]+/g, '-')}.png`), fullPage: true });
  return results.violations.map((v) => `${at}: ${name}: ${v.id}: ${v.help}: ${v.nodes.slice(0, 3).map((n) => n.html.slice(0, 160)).join(' | ')}`);
}

test('an estimate answered on the page, with the keyboard alone: light and dark, desktop and phone, English and Arabic', async ({ browser }) => {
  test.slow();
  const failures: string[] = [];
  let states = 0;
  for (const colorScheme of ['light', 'dark'] as const) {
    for (const viewport of [{ width: 1280, height: 900 }, { width: 360, height: 740 }]) {
      for (const lang of ['en-US', 'ar-EG'] as const) {
        const context = await browser.newContext({ viewport, colorScheme, locale: 'en-US', timezoneId: 'America/New_York', deviceScaleFactor: 2 });
        const page = await context.newPage();
        const asked: string[] = [];
        await serve(page, asked);
        const at = `${colorScheme}, ${String(viewport.width)}, ${lang}`;
        const look = async (name: string): Promise<void> => {
          failures.push(...(await measure(page, at, name, viewport.width < 640)));
          states += 1;
        };
        await page.goto(`${ORIGIN}/x/status?lang=${lang}#${ASKED}`);
        await expect(page.locator('.x-status-picture img')).toBeVisible();
        await look('asked');
        // Yes to the first line, no to the second, by keys: the group, an arrow, the next group.
        const first = page.getByRole('radio').first();
        await first.focus();
        await page.keyboard.press('Space');
        await expect(first).toBeChecked();
        await look('half');
        await page.getByRole('radio').nth(3).focus();
        await page.keyboard.press('Space');
        const send = page.locator('.x-status-send');
        await expect(send).toHaveAttribute('aria-disabled', 'false');
        await send.focus();
        await page.keyboard.press('Enter');
        // What the press led to is where the reader is taken, and no choice came along to the new one.
        await expect(page.locator('.x-status-said h2')).toBeFocused();
        await expect(page.locator('.x-status-changes li')).toHaveCount(1);
        await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
        await look('newer');
        await page.getByRole('radio').first().check({ force: true });
        await page.getByRole('radio').nth(3).check({ force: true });
        await send.click();
        await expect(page.locator('.x-status-answers li')).toHaveCount(2);
        // Asking is open beside it.
        await page.locator('.x-status-asking button').nth(1).click();
        await expect(page.getByRole('textbox')).toBeFocused();
        await look('answered');
        for (const url of asked) expect(new URL(url).pathname + new URL(url).search).not.toContain(ASKED);
        await context.close();
      }
    }
  }
  expect(states).toBe(2 * 2 * 2 * 4);
  expect(failures.join('\n\n')).toBe('');
});

test('a row’s status page, its cancelled one and a dead link: light and dark, desktop and phone, English and Arabic', async ({ browser }) => {
  test.slow();
  const failures: string[] = [];
  let states = 0;
  for (const colorScheme of ['light', 'dark'] as const) {
    for (const viewport of [{ width: 1280, height: 900 }, { width: 360, height: 740 }]) {
      for (const lang of ['en-US', 'ar-EG'] as const) {
        const context = await browser.newContext({ viewport, colorScheme, locale: 'en-US', timezoneId: 'America/New_York', deviceScaleFactor: 2 });
        const page = await context.newPage();
        const asked: string[] = [];
        await serve(page, asked);
        const at = `${colorScheme}, ${String(viewport.width)}, ${lang}`;
        for (const [name, token] of [['repair', LIVE], ['cancelled', STOPPED], ['visit', VISIT], ['dead', DEAD]] as const) {
          // Another fragment alone is no new page: leave first.
          await page.goto('about:blank');
          await page.goto(`${ORIGIN}/x/status?lang=${lang}#${token}`);
          await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
          // One bike opened, the other not.
          if (token === VISIT) await page.locator('.x-status-lines summary').first().click();
          if (token !== DEAD) {
            await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar-EG' ? 'rtl' : 'ltr');
            // Told on the business's clock, wherever the reader is, and said so.
            if (lang === 'en-US' && token === LIVE) await expect(page.getByText(/Nov 4, 2026, 4:30\sPM/)).toBeVisible();
            await expect(page.getByText('Europe/Berlin')).toBeVisible();
          }
          failures.push(...(await measure(page, at, name, viewport.width < 640)));
          states += 1;
        }
        // The token is behind the #: no request's address ever holds one.
        for (const url of asked) for (const token of [LIVE, STOPPED, VISIT, DEAD]) expect(new URL(url).pathname + new URL(url).search).not.toContain(token);
        await context.close();
      }
    }
  }
  expect(states).toBe(2 * 2 * 2 * 4);
  expect(failures.join('\n\n')).toBe('');
});

test('two people with the same page open: the first one’s answer is on the page at once, the second one’s is refused with it', async ({ browser }) => {
  // One estimate, as the server holds it: the first press is taken, every later one finds it answered.
  let answered = false;
  const pressed: { choices: boolean[]; why: string | null }[] = [];
  const now = (): unknown => {
    const label = answered ? 'In work' : 'Waiting for your answer';
    const page = asking(false, 'en-US', { label: 'Booked in', state: 'done', at: null }, answered ? 'answered' : 'newer') as { status: { steps: unknown[]; show: unknown[] } };
    page.status.steps.push({ label, state: 'now', at: null });
    page.status.show.push({ label: 'Agreed so far', value: { kind: 'money', value: answered ? '125.20' : '30.00', currency: 'EUR' } });
    return page;
  };
  const reader = async (): Promise<Page> => {
    const context = await browser.newContext({ locale: 'en-US', timezoneId: 'Europe/Berlin' });
    const page = await context.newPage();
    await serve(page, []);
    await page.route(`${ORIGIN}/x/status/api/open`, (route) => route.fulfill({ json: now() }));
    await page.route(`${ORIGIN}/x/status/api/answer`, (route) => {
      const { choices } = route.request().postDataJSON() as { choices: boolean[] };
      const why = answered ? 'answered' : null;
      pressed.push({ choices, why });
      answered = true;
      return route.fulfill({ json: { ok: why === null, why, settled: true, page: now() } });
    });
    await page.goto(`${ORIGIN}/x/status?lang=en-US#${ASKED}`);
    await expect(page.locator('[aria-current="step"]')).toContainText('Waiting for your answer');
    await expect(page.locator('.x-status-show')).toContainText('€30.00');
    return page;
  };
  const [first, second] = [await reader(), await reader()];
  const answer = async (page: Page, brakes: 2 | 3): Promise<void> => {
    await page.getByRole('radio').first().check({ force: true });
    await page.getByRole('radio').nth(brakes).check({ force: true });
    await page.locator('.x-status-send').click();
  };
  const stands = async (page: Page, title: string): Promise<void> => {
    await expect(page.locator('.x-status-said h2')).toHaveText(title);
    await expect(page.locator('[aria-current="step"]')).toContainText('In work');
    await expect(page.getByText('Waiting for your answer')).toHaveCount(0);
    await expect(page.locator('.x-status-show')).toContainText('€125.20');
    await expect(page.locator('.x-status-answers li')).toHaveCount(2);
    await expect(page.getByRole('radio')).toHaveCount(0);
  };

  await answer(first, 3);
  await stands(first, 'Thank you');
  // The other page is still as it was opened, and its reader says yes to everything.
  await expect(second.getByRole('radio')).toHaveCount(4);
  await answer(second, 2);
  await stands(second, 'This was already answered');
  await expect(second.locator('.x-status-said')).toContainText('The answer below is the one that counts.');
  await expect(second.locator('.x-status-answers li').nth(1)).toContainText('You said no');
  expect(pressed).toEqual([{ choices: [true, false], why: null }, { choices: [true, true], why: 'answered' }]);
  for (const page of [first, second]) await page.context().close();
});

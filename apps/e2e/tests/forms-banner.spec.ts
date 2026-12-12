// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Visit counting on a stranger's form page, in the BUILT bundle (`apps/dashboard/dist/x/`), with the browser's own
 * cookie jar and storage read:
 *
 *  - where the read has nothing to draw, the page sets no cookie, writes no storage, sends no answer, and its form
 *    goes as it always did; no banner, no "Visit counting";
 *  - asking: nothing is stored before an answer; Reject all and the Choose sheet send their answers to
 *    `POST /x/choice`, and only the server's cookie is left; where an answer is held, "Visit counting" opens the panel;
 *  - the banner is docked under the page, never over it, its three buttons the same size, at desktop and phone width,
 *    in English and right to left in Arabic, light and dark, and passes axe (WCAG 2.2 AA and best practice) asking,
 *    with the sheet open, and after an answer.
 *
 * No server: the page and its files are read from the build, and its API is answered here as the server answers it
 * (`apps/server/test/analytics-tracking-route.test.ts` proves the server's side: the read, the cookie, the ledger).
 */
import { readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test';

const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'dashboard', 'dist');
const ORIGIN = 'https://forms.meridian.example';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const TYPES: Readonly<Record<string, string>> = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff' };

const BUSINESS = { name: 'Meridian', legalName: 'Meridian Workplace Ltd', email: 'hello@meridian.example', privacyNotice: 'https://www.meridian.example/privacy', hasLogo: false };

/** The banner's words as the server sends them (`@adminium/legal-kit`), the parts these tests press and read. */
const GROUPS = (measure: string, remember: string) => ({
  measure: { name: measure, text: '…', doing: measure.toLowerCase() },
  remember: { name: remember, text: '…', doing: remember.toLowerCase() },
  link: { name: 'Link', text: '…', doing: 'link' },
});
const BANNER = {
  'en-US': {
    title: 'May we measure your visit?',
    text: 'Choose what we may do.',
    lead: 'We count visits without asking, as totals only.',
    withYes: 'With your yes, we also: {list}.',
    acceptAll: 'Accept all',
    rejectAll: 'Reject all',
    choose: 'Choose',
    save: 'Save choices',
    groups: GROUPS('Measure the site', 'Remember me between visits'),
    footerLink: 'Visit counting',
    optOut: 'Don\'t measure my visits',
    deleteHistory: 'Delete my history',
    sheetTitle: 'Choose what we may do',
    sheetText: 'Page views are counted without asking.',
    sheetFoot: 'Change this any time.',
    close: 'Close',
    panelText: 'You decide about the rest.',
    yes: 'Yes',
    yesSince: 'Yes, since {date}',
    no: 'No',
    panelHelp: 'Help.',
    change: 'Change each choice',
    noticeLine: 'We measure visits',
    how: 'How',
    sayNo: 'Say no',
    saved: 'Saved. Change it any time under Visit counting.',
    optedOut: 'Saved: plain page views only.',
    deleted: 'Your history here is deleted.',
    failed: 'Your choice could not be saved. Try again.',
    privacyNotice: 'Privacy notice',
  },
  'ar-EG': {
    title: 'هل نقيس زيارتك؟',
    text: 'اختر ما تسمح لنا به.',
    lead: 'نحصي الزيارات دون أن نسأل، كمجاميع فقط.',
    withYes: 'وبموافقتك نقوم أيضًا بما يلي: {list}.',
    acceptAll: 'قبول الكل',
    rejectAll: 'رفض الكل',
    choose: 'اختيار',
    save: 'حفظ الاختيارات',
    groups: GROUPS('قياس الموقع', 'تذكّرني بين الزيارات'),
    footerLink: 'إحصاء الزيارات',
    optOut: 'لا تقِس زياراتي',
    deleteHistory: 'حذف سجلي',
    sheetTitle: 'اختر ما تسمح لنا به',
    sheetText: 'تُحصى مشاهدات الصفحات دون سؤال.',
    sheetFoot: 'غيّر ذلك في أي وقت.',
    close: 'إغلاق',
    panelText: 'والباقي قرارك.',
    yes: 'نعم',
    yesSince: 'نعم، منذ {date}',
    no: 'لا',
    panelHelp: 'مساعدة.',
    change: 'غيّر كل اختيار',
    noticeLine: 'نقيس الزيارات',
    how: 'كيف',
    sayNo: 'ارفض',
    saved: 'تم الحفظ.',
    optedOut: 'تم الحفظ.',
    deleted: 'حُذف سجلك هنا.',
    failed: 'تعذّر حفظ اختيارك.',
    privacyNotice: 'إشعار الخصوصية',
  },
} as const;

type Tag = keyof typeof BANNER;

const w = (en: string, ar: string) => ({ 'en-US': en, 'ar-EG': ar });

function form(tag: Tag) {
  const pick = (words: Record<string, string>) => ({ [tag]: words[tag] });
  return {
    v: 1,
    kind: 'form',
    languages: [tag],
    defaultLanguage: tag,
    title: pick(w('Book a showroom visit', 'احجز زيارة لصالة العرض')),
    intro: pick(w('See the new booths and desks in our Leeds showroom.', 'شاهد الكبائن والمكاتب الجديدة في صالة العرض في ليدز.')),
    questions: [
      { id: 'qname', kind: 'short', role: 'name', required: true, maxLength: 200, label: pick(w('Your name', 'اسمك')) },
      { id: 'qemail', kind: 'short', check: 'email', role: 'email', required: true, maxLength: 200, label: pick(w('Work e-mail', 'البريد الإلكتروني للعمل')) },
      { id: 'qnote', kind: 'long', required: false, maxLength: 2000, label: pick(w('Anything else?', 'أي شيء آخر؟')) },
    ],
    ending: { kind: 'words', words: pick(w("We'll confirm your visit within one working day.", 'سنؤكد زيارتك خلال يوم عمل واحد.')) },
  };
}

interface World {
  /** Whether the read asks at all (a group on here that asks first). */
  asks: boolean;
  /** The answers the server holds, from its cookie. */
  said: Record<string, 'yes' | 'no'>;
  choices: { method: string; body: unknown }[];
  answers: { cookie: string | undefined }[];
}

/** Serves the built page and answers its API as the server would. */
async function serve(page: Page, world: World): Promise<void> {
  await page.route(`${ORIGIN}/**`, async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const cookie = (await request.allHeaders())['cookie'];
    if (path.startsWith('/x/assets/')) {
      const file = join(DIST, path);
      return route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(file) });
    }
    if (path === '/x/choice') {
      const tag: Tag = url.searchParams.get('language') === 'ar-EG' ? 'ar-EG' : 'en-US';
      const asked = world.asks ? ['measure', 'remember'].filter((group) => world.said[group] === undefined) : [];
      const block = { state: 'ok', ask: asked, groups: world.asks ? ['measure', 'remember'] : [], said: world.said, optOut: false, gpc: false, footer: world.asks, notice: false, decisions: { views: 'count' } };
      if (request.method() === 'GET') {
        const held = Object.keys(world.said).length > 0;
        return route.fulfill({ status: 200, json: { ...block, held, since: {}, awaitingLegalRead: false, words: BANNER[tag], privacyNotice: BUSINESS.privacyNotice } });
      }
      const body = request.postDataJSON() as { groups?: Record<string, 'yes' | 'no'> };
      world.choices.push({ method: request.method(), body });
      world.said = { ...world.said, ...(body.groups ?? {}) };
      // The server's cookie, as `views/choice.ts` sets it (a fulfilled route's Set-Cookie is not applied, so the jar is told directly).
      await page.context().addCookies([{ name: '__Host-adm_choice', value: 'c2FpZA', url: `${ORIGIN}/`, expires: Math.floor(Date.now() / 1000) + 15_552_000, httpOnly: true, secure: true, sameSite: 'Lax' }]);
      return route.fulfill({ status: 200, json: { ...block, ask: [], said: world.said } });
    }
    if (path.endsWith('/challenge')) return route.fulfill({ status: 200, json: { id: 'eyJ2IjoxfQ~sig', salt: 'salt', difficulty: 1, expiresAt: Date.now() + 60_000 } });
    if (path.endsWith('/answers')) {
      world.answers.push({ cookie });
      return route.fulfill({ status: 200, json: { state: 'sent', ending: 'sent' } });
    }
    if (path === '/x/forms/api/showroom-visit') {
      const tag: Tag = url.searchParams.get('lang') === 'ar-EG' ? 'ar-EG' : 'en-US';
      return route.fulfill({ status: 200, json: { state: 'live', business: BUSINESS, accent: 'teal', today: '2026-11-18', form: { kind: 'form', language: tag, languages: [tag], definition: form(tag), anonymous: false } } });
    }
    if (path.startsWith('/x/')) return route.fulfill({ status: 200, contentType: 'text/html', body: readFileSync(join(DIST, 'x', 'index.html'), 'utf8') });
    return route.fulfill({ status: 404, body: '' });
  });
}

/** Everything the page stored: cookies, and both storages of its origin. */
async function stored(context: BrowserContext, page: Page) {
  const storage = await page.evaluate(() => ({ local: Object.keys(window.localStorage), session: Object.keys(window.sessionStorage) }));
  // Every cookie of the jar, whatever its path.
  return { cookies: await context.cookies(), ...storage };
}

async function sweep(page: Page, label: string, failures: string[]): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(results.passes.length, `${label}: axe examined nothing`).toBeGreaterThan(0);
  if (results.violations.length > 0) {
    failures.push(`${label}:\n${results.violations.map((v) => `  ${String(v.impact)}: ${v.id} — ${v.help}\n${v.nodes.slice(0, 3).map((n) => `    ${n.target.join(' ')}  ${n.html.slice(0, 160)}`).join('\n')}`).join('\n')}`);
  }
}

const fresh = { storageState: { cookies: [], origins: [] } };

test.describe('visit counting on a stranger’s form page', () => {
  test('with nothing to draw: no cookie, no storage, no banner, and no answer sent', async ({ browser }) => {
    const context = await browser.newContext(fresh);
    const page = await context.newPage();
    const world: World = { asks: false, said: {}, choices: [], answers: [] };
    await serve(page, world);
    await page.goto(`${ORIGIN}/x/forms/showroom-visit`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('[data-testid="x-banner"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="x-visit-counting"]')).toHaveCount(0);
    await page.locator('#x-q-qname').fill('Marta Kovac');
    await page.locator('#x-q-qemail').fill('marta.kovac@cobaltlegal.example');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    expect(world.answers).toHaveLength(1);
    expect(world.choices).toEqual([]);
    expect(await stored(context, page)).toEqual({ cookies: [], local: [], session: [] });
    await context.close();
  });

  test('asking: nothing stored before an answer; the answers go to the server, which alone keeps them', async ({ browser }) => {
    const words = BANNER['en-US'];
    const context = await browser.newContext(fresh);
    const page = await context.newPage();
    const world: World = { asks: true, said: {}, choices: [], answers: [] };
    await serve(page, world);
    await page.goto(`${ORIGIN}/x/forms/showroom-visit`);
    const banner = page.getByRole('region', { name: words.title });
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(`${words.lead} With your yes, we also: measure the site and remember me between visits.`);
    await expect(banner.getByRole('link', { name: words.privacyNotice })).toHaveAttribute('href', BUSINESS.privacyNotice);
    expect(await stored(context, page)).toEqual({ cookies: [], local: [], session: [] });
    expect(world.choices).toEqual([]);

    // Choose: nothing on; one turned on and saved.
    await banner.getByRole('button', { name: words.choose }).click();
    const sheet = page.getByRole('dialog', { name: words.sheetTitle });
    await expect(sheet.getByRole('heading', { name: words.sheetTitle })).toBeFocused();
    await expect(sheet.getByRole('switch', { checked: true })).toHaveCount(0);
    await sheet.getByRole('switch', { name: words.groups.measure.name }).click();
    await sheet.getByRole('button', { name: words.save }).click();
    await expect(page.getByText(words.saved)).toBeVisible();
    expect(world.choices).toEqual([{ method: 'POST', body: { door: 'forms', groups: { measure: 'yes', remember: 'no' }, language: 'en-US' } }]);
    const after = await stored(context, page);
    expect([after.local, after.session]).toEqual([[], []]);
    expect(after.cookies.map(({ name, path, httpOnly, secure, sameSite }) => ({ name, path, httpOnly, secure, sameSite }))).toEqual([
      { name: '__Host-adm_choice', path: '/', httpOnly: true, secure: true, sameSite: 'Lax' },
    ]);

    // The next page asks nothing, and Visit counting opens the panel.
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: words.title })).toHaveCount(0);
    await page.getByRole('button', { name: words.footerLink }).click();
    const panel = page.getByRole('dialog', { name: words.footerLink });
    await expect(panel.getByRole('heading', { name: words.footerLink })).toBeFocused();
    await expect(panel.getByRole('button', { name: words.optOut })).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(page.getByRole('button', { name: words.footerLink })).toBeFocused();
    await context.close();
  });

  test('docked under the page and clean through axe: desktop and phone, English and Arabic, light and dark', async ({ browser }) => {
    test.slow();
    const failures: string[] = [];
    for (const colorScheme of ['light', 'dark'] as const) {
      for (const viewport of [{ width: 1280, height: 760 }, { width: 390, height: 844 }]) {
        for (const tag of ['en-US', 'ar-EG'] as const) {
          const words = BANNER[tag];
          const context = await browser.newContext({ ...fresh, viewport, colorScheme, locale: tag });
          const page = await context.newPage();
          await serve(page, { asks: true, said: {}, choices: [], answers: [] });
          const at = `${colorScheme}, ${String(viewport.width)}, ${tag}`;
          await page.goto(`${ORIGIN}/x/forms/showroom-visit?lang=${tag}`);
          const banner = page.getByRole('region', { name: words.title });
          await expect(banner).toBeVisible();
          await expect(page.locator('[data-testid="x-banner"]')).toHaveAttribute('dir', tag === 'ar-EG' ? 'rtl' : 'ltr');
          // Under the page, never over it: the band ends at the window's foot, the page's own part above it.
          const band = (await page.locator('[data-testid="x-banner"]').boundingBox())!;
          const scroll = (await page.locator('.x-scroll').boundingBox())!;
          expect(Math.round(band.y + band.height), `${at}: the band sits at the bottom`).toBe(viewport.height);
          expect(scroll.y + scroll.height, `${at}: nothing of the page is under the band`).toBeLessThanOrEqual(band.y + 1);
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${at}: no sideways scroll`).toBe(true);
          // The three buttons are the same size, and tall enough to press.
          const boxes = await Promise.all([words.acceptAll, words.rejectAll, words.choose].map(async (name) => (await banner.getByRole('button', { name }).boundingBox())!));
          expect(new Set(boxes.map((box) => `${String(Math.round(box.width))}x${String(Math.round(box.height))}`)).size, `${at}: equal buttons`).toBe(1);
          expect(boxes[0]!.height).toBeGreaterThanOrEqual(44);
          await sweep(page, `${at}: asking`, failures);
          await banner.getByRole('button', { name: words.choose }).click();
          await expect(page.getByRole('dialog', { name: words.sheetTitle })).toBeVisible();
          await sweep(page, `${at}: the sheet`, failures);
          await page.getByRole('dialog', { name: words.sheetTitle }).getByRole('button', { name: words.close }).click();
          await banner.getByRole('button', { name: words.rejectAll }).click();
          await expect(page.getByRole('status').filter({ hasText: words.saved })).toBeVisible();
          await sweep(page, `${at}: answered`, failures);
          await context.close();
        }
      }
    }
    expect(failures, failures.join('\n\n')).toEqual([]);
  });
});

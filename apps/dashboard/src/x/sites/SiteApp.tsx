// SPDX-License-Identifier: MIT
/**
 * A SITE, AS A VISITOR SEES IT (on its app's customer side): a chunk of its
 * own, loaded only for a site's page, with the renderer and its styles
 * (`@adminium/site/render`, `@adminium/site/site.css`). A form's page, a
 * chat's window and a landing page never load a byte of it.
 *
 * THE PAGE is the site's published copy, read from the site door
 * (`./api.ts`), drawn whole by the renderer in `visitor` mode: the site's own
 * header and footer, no `/x/` shell round it. Which page is the address after
 * the site's base, both read from the head (`./address.ts`); an address no page has shows the site's
 * "not found" page. Its language is the one asked (`?lang=`), else the
 * browser's, among the languages the site is complete in; its colours the
 * visitor's light or dark, as their device asks (`prefers-color-scheme`),
 * when the theme has dark ones. Links
 * between pages are plain addresses on this site: each opens as a page load,
 * which the server answers with the same bundle.
 *
 * ITS DATA: once the document is in, every data element the page draws
 * reads its rows from the door (`./data.ts`); a row's page is its page's own
 * address with the row's id after it. ITS FORMS are drawn as real controls
 * and sent through the door (`./SiteForm.tsx`). The app's settings the
 * document reads (opening hours, an address, a phone number) come with it,
 * as text; a price is money in the page's language and the part's currency,
 * else the install's; an icon is drawn by its name (`./icons.tsx`).
 *
 * VISIT COUNTING is the renderer's banner slot: the slot every `/x/` page
 * mounts (`../banner/VisitCountingSlot.tsx`), at the site's own place.
 *
 * Not yet here, with its own task: pictures (the site door's pictures).
 *
 * A site that is not there, not published, or closed, and an address that no
 * page and no "not found" page answers: "This page isn't available.", in the
 * `/x/` shell. A site that cannot be reached says so, with "Try again".
 */
import { useEffect, useState, type ReactNode } from 'react';
import { useT } from '@adminium/i18n/react';
import { RotateCcw, SearchX, TriangleAlert } from 'lucide-react';
import { pageHead, pickLanguage, type SiteDocument } from '@adminium/site';
import type { SiteRow } from '@adminium/site/render';
import { followPointer, pageToDraw, playFilms, SiteView } from '@adminium/site/render';
import '@adminium/site/site.css';

import type { XBusiness } from '../api.js';
import { VisitCountingSlot } from '../banner/VisitCountingSlot.js';
import { Icon, MailLink } from '../parts.js';
import type { XRoute } from '../route.js';
import { XFooter, XHeader } from '../Shell.js';
import { fetchSite, sendSeen, type XSite } from './api.js';
import { addressOf, pagePath, placeAt, rowPath, siteHeadOf, type SiteHead } from './address.js';
import { needsOf, priceListKey, readNeeds, type SiteData } from './data.js';
import { siteIcon, siteMoney } from './icons.js';
import { loadSiteFonts, rowPictureSrc, spotSrc } from './media.js';
import { SiteForm } from './SiteForm.js';

const NOBODY: XBusiness = { name: '', legalName: null, email: null, privacyNotice: null, hasLogo: false };

/** The languages a visitor asks for, the address's own first. */
function wanted(route: Extract<XRoute, { kind: 'site' }>): string[] {
  return [route.lang, ...(navigator.languages ?? [navigator.language])].filter((one): one is string => typeof one === 'string' && one !== '');
}

/** The page to draw, the row it shows (on a row's page) and its language, or null when the address shows nothing. */
export function siteShown(document: SiteDocument, address: string, languages: readonly string[]): { page: string; row: string | null; language: string } | null {
  const place = placeAt(document, address);
  if (place === null) return null;
  const page = pageToDraw(document, place.page);
  if (page === null) return null;
  return { page: page.id, row: page.id === place.page ? place.row : null, language: pickLanguage(document, languages) };
}

/** A date as the page's language writes it (a day, with its time when it has one); as it came when it is no date. */
export function siteDate(value: unknown, language: string): string {
  if (typeof value !== 'string' || value === '') return value === null || value === undefined ? '' : String(value);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const when = new Date(day ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(when.getTime())) return value;
  try {
    return new Intl.DateTimeFormat(language, day ? { dateStyle: 'long', timeZone: 'UTC' } : { dateStyle: 'long', timeStyle: 'short' }).format(when);
  } catch {
    return value;
  }
}

/** Which site, and the address on it; null when the head names none or the path is not on it. */
function placeOf(path: string): { head: SiteHead; address: string } | null {
  const head = siteHeadOf(document);
  const address = head === null ? null : addressOf(head, path);
  return head === null || address === null ? null : { head, address };
}

/** The visitor's colours: dark while their device asks for dark, light otherwise; it follows a change. */
function useScheme(): 'light' | 'dark' {
  const query = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const [dark, setDark] = useState(query?.matches === true);
  useEffect(() => {
    if (query === null) return;
    const follow = (event: MediaQueryListEvent) => setDark(event.matches);
    query.addEventListener('change', follow);
    return () => query.removeEventListener('change', follow);
  }, []);
  return dark ? 'dark' : 'light';
}

export function SiteApp({ route }: { route: Extract<XRoute, { kind: 'site' }> }): ReactNode {
  const t = useT();
  const scheme = useScheme();
  const [place] = useState(() => placeOf(route.path));
  const [data, setData] = useState<XSite | null>(place === null ? { state: 'unavailable', business: NOBODY, accent: '' } : null);
  const [failed, setFailed] = useState(false);
  const [rows, setRows] = useState<SiteData>(new Map());

  async function load(): Promise<void> {
    if (place === null) return;
    setFailed(false);
    try {
      const next = await fetchSite(place.head.app, place.address);
      if (next.state === 'live') {
        const shown = siteShown(next.document, place.address, wanted(route));
        const page = shown === null ? null : pageToDraw(next.document, shown.page);
        if (shown !== null && page !== null) {
          const head = pageHead(next.document, page, shown.language);
          document.title = head.title;
          document.documentElement.lang = head.language;
          // Its faces, by the names its theme lists: a face that does not load falls back to the system's.
          if (next.document.theme !== undefined) loadSiteFonts(place.head.app, next.document.theme);
          // The page's data, read beside the drawing: each element is drawn as its rows come.
          void readNeeds(place.head.app, needsOf(next.document, shown.page), shown.row).then(setRows);
        }
      } else if (next.business.name !== '') {
        document.title = next.business.name;
      }
      setData(next);
    } catch {
      setFailed(true);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const live = data?.state === 'live' ? data : null;
  const site = live === null ? null : live.document;
  const shown = site === null || place === null ? null : siteShown(site, place.address, wanted(route));
  const shownPage = shown?.page;
  // A page the browser shows again from its back-forward cache reads nothing: the door is told it was seen.
  useEffect(() => {
    if (place === null || shownPage === undefined) return;
    const again = (event: PageTransitionEvent) => event.persisted && sendSeen(place.head.app, shownPage);
    window.addEventListener('pageshow', again);
    return () => window.removeEventListener('pageshow', again);
  }, [shownPage]);

  // What moves with the pointer and the films, while a page is shown.
  useEffect(() => {
    if (shownPage === undefined) return;
    const stops = [followPointer(document.body), playFilms(document.body)];
    return () => stops.forEach((stop) => stop());
  }, [shownPage]);

  if (live !== null && site !== null && place !== null && shown !== null) {
    const settings = live.settings ?? {};
    return (
      <SiteView
        document={site}
        page={shown.page}
        language={shown.language}
        mode="visitor"
        // Dark only where the theme has dark colours: a theme of light ones alone stays as it was made.
        scheme={site.theme?.colors.dark === undefined ? 'light' : scheme}
        slots={{
          pageHref: (id) => pagePath(site, place.head.base, id),
          rowHref: (id, row: SiteRow) => (row.id.startsWith('#') ? null : rowPath(site, place.head.base, id, row.id)),
          setting: (key) => (Object.hasOwn(settings, key) ? (settings[key] ?? null) : null),
          money: siteMoney(shown.language, live.currency ?? null),
          date: (value) => siteDate(value, shown.language),
          icon: siteIcon,
          rows: (element) => {
            const held = rows.get('id' in element ? element.id : priceListKey(element));
            return Array.isArray(held) ? held : null;
          },
          row: (element) => {
            const held = rows.get(element.id);
            return held === undefined || held === null || Array.isArray(held) ? null : held;
          },
          form: (element, words, rowWords) => ('entry' in element ? <SiteForm app={place.head.app} element={element} words={words} rowWords={rowWords} language={shown.language} /> : null),
          picture: (picture, { alt }) => <img src={spotSrc(place.head.app, picture.src)} alt={alt} loading="lazy" decoding="async" />,
          banner: () => <VisitCountingSlot door={`site:${place.head.app}`} language={shown.language} privacyNotice={null} />,
          rowPicture: (entry, row, column, alt) => {
            const src = rowPictureSrc(place.head.app, entry, row, column);
            return src === null ? null : <img src={src} alt={alt} loading="lazy" decoding="async" />;
          },
        }}
      />
    );
  }

  if (data === null && !failed) {
    return (
      <main aria-busy="true">
        <span role="status" className="x-sr">
          {t('x:pages.loading', 'Loading the page…')}
        </span>
      </main>
    );
  }

  const unavailable = !failed;
  const business = data?.state === 'unavailable' ? data.business : NOBODY;
  return (
    <div className="x-page">
      <XHeader business={business} />
      <div className="x-scroll">
        <main className="x-main">
          <section className="x-card x-status" data-tone={unavailable ? 'neutral' : 'warning'} aria-labelledby="x-status-title">
            <div className="x-status-head">
              <span className="x-tile">
                <Icon of={unavailable ? SearchX : TriangleAlert} />
              </span>
              <div className="x-status-text">
                <h1 id="x-status-title" className="x-h2">
                  {unavailable ? t('x:ending.unavailable', 'This page isn’t available.') : t('x:ending.offline', 'This page could not be reached.')}
                </h1>
                {unavailable ? null : <p>{t('x:ending.offlineBody', 'Check your connection and try again.')}</p>}
              </div>
            </div>
            {unavailable ? null : (
              <button type="button" className="x-button" onClick={() => void load()}>
                <Icon of={RotateCcw} size={16} />
                <span>{t('x:ending.retry', 'Try again')}</span>
              </button>
            )}
            {business.email !== null ? <MailLink email={business.email} icon /> : null}
          </section>
        </main>
        <XFooter business={business} />
      </div>
    </div>
  );
}

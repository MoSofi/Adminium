// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The buttons and links an app's published site, or a live landing page,
 * counts the clicks of, by the names its pages give them, for `POST /x/m`: a
 * click is counted only under one of these names, with the host an outside
 * link leads to taken from the page, never from the browser that sent it.
 */
import { clicksOf } from '@adminium/site';
import { dirname } from 'node:path';

import type { LandingCatalog } from '../landing/catalog.js';
import { isSitePage } from '../landing/format.js';
import { publishedSite } from '../sites/document.js';

/** One customer side the server serves, as the installed apps list it. */
export interface ClickSurface {
  appKey: string;
  side: string;
  site?: boolean | undefined;
  root: string;
}

/** Reads an app's published site and lists its counted buttons and links; null where the app has no site online. */
export function siteClicks(surfaces: () => readonly ClickSurface[]): (appKey: string) => Promise<ReadonlyMap<string, string | null> | null> {
  return async (appKey) => {
    const surface = surfaces().find((one) => one.site === true && one.side === 'customer' && one.appKey === appKey);
    if (surface === undefined) return null;
    const document = await publishedSite(dirname(surface.root));
    return document === null ? null : clicksOf(document);
  };
}

/** A live landing page's counted buttons and links, by its address, and the install its clicks are counted under. */
export interface LandingClicks {
  installId: string;
  names: ReadonlyMap<string, string | null>;
}

/**
 * Reads the live landing page at a slug, as strangers are served it, and lists its counted buttons and links; null
 * where no page is live there or it is not written in the site format (only that format marks a click).
 */
export function landingClicks(catalog: Pick<LandingCatalog, 'find'>): (slug: string) => Promise<LandingClicks | null> {
  return async (slug) => {
    const found = await catalog.find(slug);
    if (found.state !== 'live' || !isSitePage(found.live.page)) return null;
    return { installId: found.live.installId, names: clicksOf(found.live.page) };
  };
}

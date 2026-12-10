// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The buttons and links an app's published site counts the clicks of, by
 * the names its pages give them, for `POST /x/m`: a click is counted only
 * under one of these names, with the host an outside link leads to taken
 * from the page, never from the browser that sent it.
 */
import { clicksOf } from '@adminium/site';
import { dirname } from 'node:path';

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

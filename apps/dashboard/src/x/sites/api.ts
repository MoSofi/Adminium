// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The one call a site's page makes for itself (`/x/sites/api/<app>/site`):
 * the site's published copy, as the site door answers it
 * (`apps/server/src/routes/sites-door/index.ts`). A site that is not there,
 * not published, or closed answers 404 with the business alone: "not
 * available".
 */
import type { SiteDocument } from '@adminium/site';

import { XApiError, type XBusiness } from '../api.js';

export type XSite = { state: 'live'; document: SiteDocument } | { state: 'unavailable'; business: XBusiness; accent: string };

export async function fetchSite(app: string): Promise<XSite> {
  const response = await fetch(`/x/sites/api/${encodeURIComponent(app)}/site`, { credentials: 'same-origin', headers: { accept: 'application/json' } });
  if (!response.ok && response.status !== 404) throw new XApiError(response.status);
  const body = (await response.json()) as XSite;
  return response.status === 404 ? { state: 'unavailable', business: (body as { business: XBusiness }).business, accent: (body as { accent: string }).accent } : body;
}

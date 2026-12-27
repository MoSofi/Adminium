// SPDX-License-Identifier: MIT
/**
 * The one call a site's page makes for itself (`/x/sites/api/<app>/site`):
 * the site's published copy, as the site door answers it
 * (`apps/server/src/routes/sites-door/index.ts`). A site that is not there,
 * not published, or closed answers 404 with the business alone: "not
 * available".
 */
import type { SiteDocument } from '@adminium/site';

import { XApiError, type XBusiness } from '../api.js';
import { strangerCredentials } from '../stranger.js';

/** A live site: its document, the app's settings it reads (as text), and the currency the install's money is in. */
export type XSite = { state: 'live'; document: SiteDocument; settings?: Record<string, string>; currency?: string | null } | { state: 'unavailable'; business: XBusiness; accent: string };

/** The site's published copy; `at` is the address after the site's base, which the door counts as the page it shows. */
export async function fetchSite(app: string, at?: string): Promise<XSite> {
  const response = await fetch(`/x/sites/api/${encodeURIComponent(app)}/site${at === undefined ? '' : `?at=${encodeURIComponent(at)}`}`, { credentials: 'same-origin', headers: { accept: 'application/json' } });
  if (!response.ok && response.status !== 404) throw new XApiError(response.status);
  const body = (await response.json()) as XSite;
  return response.status === 404 ? { state: 'unavailable', business: (body as { business: XBusiness }).business, accent: (body as { accent: string }).accent } : body;
}

/** A page shown again from the browser's back-forward cache, which reads nothing: told to the door, by the page's id. */
export function sendSeen(app: string, page: string): void {
  navigator.sendBeacon?.(`/x/sites/api/${encodeURIComponent(app)}/seen`, JSON.stringify({ page }));
}

/** A row as the door sends it: the columns its entry selects. */
export type DoorRow = Record<string, unknown>;

/** What a data read answers: the rows, or null when the door has none to give (closed, refused, or busy). */
async function read<T>(path: string): Promise<T | null> {
  const response = await fetch(path, { credentials: strangerCredentials(), headers: { accept: 'application/json' } });
  if (response.status === 404 || response.status === 400 || response.status === 429) return null;
  if (!response.ok) throw new XApiError(response.status);
  return (await response.json()) as T;
}

const at = (app: string): string => `/x/sites/api/${encodeURIComponent(app)}`;

/** A query string of the values given, or '' for none. */
const query = (values: Record<string, string | number | undefined>): string => {
  const given = Object.entries(values).filter((pair): pair is [string, string | number] => pair[1] !== undefined);
  return given.length === 0 ? '' : `?${new URLSearchParams(given.map(([key, value]) => [key, String(value)])).toString()}`;
};

/** A site entry's rows, a page of them (`/rows/<entry>`), in the entry's order or by a column it lets a visitor order by. */
export async function fetchRows(app: string, entry: string, limit?: number, order?: string): Promise<DoorRow[] | null> {
  const body = await read<{ rows: DoorRow[] }>(`${at(app)}/rows/${encodeURIComponent(entry)}${query({ limit, order })}`);
  return body?.rows ?? null;
}

/** A site entry's rows by a column, in that column's order (`/groups` or, by an enum's stages, `/board`); in each group by `order`, else the entry's. */
export async function fetchGrouped(app: string, kind: 'groups' | 'board', entry: string, by: string, order?: string): Promise<DoorRow[] | null> {
  const body = await read<{ groups: { rows: DoorRow[] }[] }>(`${at(app)}/${kind}/${encodeURIComponent(entry)}${query({ by, order })}`);
  return body === null ? null : body.groups.flatMap((group) => group.rows);
}

/** One row of a site entry, by its id (`/row/<entry>/<id>`). */
export async function fetchRow(app: string, entry: string, id: string): Promise<DoorRow | null> {
  const body = await read<{ row: DoorRow }>(`${at(app)}/row/${encodeURIComponent(entry)}/${encodeURIComponent(id)}`);
  return body?.row ?? null;
}

/** What a site form's fields offer: each choice's values (`/forms/<element>`). */
export async function fetchSiteForm(app: string, element: string): Promise<{ choices: Record<string, readonly (string | number | boolean)[]> } | null> {
  return read(`${at(app)}/forms/${encodeURIComponent(element)}`);
}

/** The human check for a site form, solved when Send is pressed. */
export async function fetchSiteFormChallenge(app: string, element: string): Promise<{ id: string; salt: string; difficulty: number }> {
  const response = await fetch(`${at(app)}/forms/${encodeURIComponent(element)}/challenge`, { credentials: strangerCredentials(), headers: { accept: 'application/json' } });
  if (!response.ok) throw new XApiError(response.status);
  return (await response.json()) as { id: string; salt: string; difficulty: number };
}

export type SiteFormReply =
  | { state: 'sent' }
  | { state: 'refused'; errors: Record<string, string> }
  | { state: 'too-many' }
  | { state: 'busy' }
  | { state: 'proof' }
  | { state: 'unavailable' };

/** A visitor's form, with the solved check (`POST /forms/<element>`). */
export async function postSiteForm(app: string, element: string, payload: { values: Record<string, string | number | boolean | null>; website: string }, proof: string): Promise<SiteFormReply> {
  const response = await fetch(`${at(app)}/forms/${encodeURIComponent(element)}`, {
    method: 'POST',
    credentials: strangerCredentials(),
    headers: { accept: 'application/json', 'content-type': 'application/json', 'x-adminium-proof': proof },
    body: JSON.stringify(payload),
  });
  if (response.status === 404) return { state: 'unavailable' };
  if (response.status >= 500) throw new XApiError(response.status);
  return (await response.json()) as SiteFormReply;
}

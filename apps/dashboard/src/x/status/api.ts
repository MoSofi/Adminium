// SPDX-License-Identifier: MIT
/**
 * The one call the status page makes to its own host (`/x/status/api/open`).
 *
 * The link's token stands in the address's fragment, which no request
 * carries, and stays there: the reader comes back to this page from their
 * mail, their history or a bookmark, and reloads it.
 */
import type { XBusiness } from '../api.js';
import type { ServerWords } from '../words.js';

export type StatusValue =
  | { kind: 'text' | 'number'; value: string }
  | { kind: 'money'; value: string; currency: string }
  | { kind: 'yesNo'; value: boolean }
  | { kind: 'day' | 'moment' | 'time'; value: string; to?: string };

export interface StatusStep {
  label: string;
  state: 'done' | 'now' | 'next' | 'stopped';
  at: StatusValue | null;
}

export interface StatusOpened {
  business: XBusiness;
  accent: string;
  language: string;
  languages: string[];
  zone: string;
  status: {
    title: string;
    steps: StatusStep[];
    show: { label: string; value: StatusValue }[];
    /** `steps`: how far each line is, in the order of `rows`. */
    lines: { labels: string[]; rows: (StatusValue | null)[][]; steps?: StatusStep[][]; more: boolean } | null;
  };
  i18n?: ServerWords;
}

export const tokenOf = (hash: string): string | null => /^#([A-Za-z0-9_-]{32})$/.exec(hash)?.[1] ?? null;

/** The server answered, and could not serve the page now: too many tries, or a fault of its own. */
export class StatusBusy extends Error {
  override readonly name = 'StatusBusy';
}

/** What the link shows. Null: it opens nothing, whichever the reason. */
export async function openStatus(token: string, language: string | null): Promise<StatusOpened | null> {
  const response = await fetch('/x/status/api/open', {
    method: 'POST',
    credentials: 'omit',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ token, ...(language === null ? {} : { language }) }),
  });
  if (response.status === 404) return null;
  if (response.status === 429 || response.status >= 500) throw new StatusBusy();
  if (!response.ok) throw new Error('offline');
  return (await response.json()) as StatusOpened;
}

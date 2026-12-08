// SPDX-License-Identifier: AGPL-3.0-only
/**
 * PUBLISHING A SITE SESSION'S SITE: the working copy becomes the copy
 * visitors see, at the rev the canvas last saved.
 *
 * `POST …/designer/sessions/:id/site/publish {rev}` → `{published: {rev}}`;
 * 409 `SITE_REV` when the rev is not the working copy's, 422 `SITE_CHECK`
 * with the site check's blocking problems. A server without the route
 * answers 404: the site can't be published from here yet. Each publish comes
 * back as a `site-published` event, so a second tab sees it too.
 *
 * `GET …/site/published` → `{rev, document, at?}` gives the copy visitors
 * see (Preview as visitor draws it); 404 `SITE_UNPUBLISHED`, or a server
 * without the route, gives none.
 */
import { api, ApiError } from '../../../app/api.js';

export type PublishOutcome =
  | { ok: true; rev: number }
  | { ok: false; kind: 'missing' }
  | { ok: false; kind: 'stale' }
  | { ok: false; kind: 'refused'; reasons: readonly string[] }
  | { ok: false; kind: 'failed'; message: string };

/** The site check's problems, in words, from a 422's details: each problem's `message` (or `text`). */
function reasonsOf(details: unknown): string[] {
  const list = typeof details === 'object' && details !== null && 'problems' in details ? (details as { problems: unknown }).problems : details;
  if (!Array.isArray(list)) return [];
  return list.flatMap((one: unknown) => {
    if (typeof one === 'string') return [one];
    if (typeof one !== 'object' || one === null) return [];
    const words = (one as { message?: unknown; text?: unknown }).message ?? (one as { text?: unknown }).text;
    return typeof words === 'string' ? [words] : [];
  });
}

export async function publishSite(sessionId: string, rev: number): Promise<PublishOutcome> {
  try {
    const reply = await api.post<{ published: { rev: number } }>(`/api/v1/designer/sessions/${encodeURIComponent(sessionId)}/site/publish`, { rev });
    return { ok: true, rev: reply.published.rev };
  } catch (error) {
    if (!(error instanceof ApiError)) return { ok: false, kind: 'failed', message: error instanceof Error ? error.message : String(error) };
    if (error.status === 404) return { ok: false, kind: 'missing' };
    if (error.status === 409) return { ok: false, kind: 'stale' };
    if (error.status === 422) {
      const reasons = reasonsOf(error.details);
      return { ok: false, kind: 'refused', reasons: reasons.length > 0 ? reasons : [error.message] };
    }
    return { ok: false, kind: 'failed', message: error.message };
  }
}

/** The rev of the latest `site-published` event, or undefined while none came. */
export function sitePublishedOf(events: readonly { kind: string; rev?: unknown }[]): number | undefined {
  let rev: number | undefined;
  for (const event of events) {
    if (event.kind === 'site-published' && typeof event.rev === 'number') rev = event.rev;
  }
  return rev;
}

/** The copy visitors see: its rev, the document as stored, and when it was published (an ISO time) where the server says. */
export interface PublishedCopy {
  rev: number;
  document: unknown;
  at: string | null;
}

export async function readPublished(sessionId: string): Promise<PublishedCopy | null> {
  try {
    const reply = await api.get<{ rev: number; document: unknown; at?: string }>(`/api/v1/designer/sessions/${encodeURIComponent(sessionId)}/site/published`);
    return { rev: reply.rev, document: reply.document, at: typeof reply.at === 'string' ? reply.at : null };
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * PUBLISHING A SITE SESSION'S SITE: the working copy becomes the copy
 * visitors see, at the rev the canvas last saved.
 *
 * `POST …/designer/sessions/:id/site/publish {rev}` → `{published: {rev}}`;
 * 409 `SITE_REV` when the rev is not the working copy's, or `TURN_RUNNING` /
 * `DESIGNER_BUSY` while something else writes; 422 `SITE_CHECK` with the
 * site check's blocking findings (nothing is written); a finding about a form
 * whose table has no forms entry carries its fix (`{kind: 'form-entry',
 * table, writable, requires}`), which the canvas offers. A server without the route
 * answers 404: the site can't be published from here yet. Each publish comes
 * back as a `site-published` event, so a second tab sees it too.
 *
 * `GET …/site/published` → `{rev, document, at?}` gives the copy visitors
 * see (Preview as visitor draws it); 404 `SITE_UNPUBLISHED`, or a server
 * without the route, gives none.
 */
import { api, ApiError } from '../../../app/api.js';

/** One thing the site check says must be fixed: its words, and where (a node's id, a page's, a language, the app). */
export interface PublishReason {
  words: string;
  where: string | null;
  /** The step that fixes it, where the check names one: a forms entry for the form's table. */
  fix?: FormEntryFix;
}

/** Let the site's forms write into `table`: the columns they fill, and those they must. */
export interface FormEntryFix {
  kind: 'form-entry';
  table: string;
  writable: string[];
  requires: string[];
}

const strings = (value: unknown): string[] | null => (Array.isArray(value) && value.every((one) => typeof one === 'string') ? value : null);

function fixOf(value: unknown): FormEntryFix | null {
  if (typeof value !== 'object' || value === null) return null;
  const { kind, table, writable, requires } = value as Record<string, unknown>;
  const fills = strings(writable);
  const must = strings(requires);
  return kind === 'form-entry' && typeof table === 'string' && fills !== null && fills.length > 0 && must !== null ? { kind, table, writable: fills, requires: must } : null;
}

export type PublishOutcome =
  | { ok: true; rev: number }
  | { ok: false; kind: 'missing' }
  | { ok: false; kind: 'stale' }
  | { ok: false; kind: 'busy' }
  | { ok: false; kind: 'refused'; reasons: readonly PublishReason[] }
  | { ok: false; kind: 'failed'; message: string };

/** The site check's blocking findings, from a 422's details (`{reason, rev, blocking: [{code, where, words}], advice}`). */
function reasonsOf(details: unknown): PublishReason[] {
  const list = typeof details === 'object' && details !== null && 'blocking' in details ? (details as { blocking: unknown }).blocking : null;
  if (!Array.isArray(list)) return [];
  return list.flatMap((one: unknown) => {
    if (typeof one !== 'object' || one === null) return [];
    const { words, where, fix } = one as { words?: unknown; where?: unknown; fix?: unknown };
    if (typeof words !== 'string') return [];
    const fixes = fixOf(fix);
    return [{ words, where: typeof where === 'string' ? where : null, ...(fixes === null ? {} : { fix: fixes }) }];
  });
}

/** A 409's reason: the working copy moved on (`SITE_REV`), or something else is writing (`TURN_RUNNING`, `DESIGNER_BUSY`). */
function conflictOf(details: unknown): 'stale' | 'busy' {
  const reason = typeof details === 'object' && details !== null && 'reason' in details ? (details as { reason: unknown }).reason : null;
  return reason === 'TURN_RUNNING' || reason === 'DESIGNER_BUSY' ? 'busy' : 'stale';
}

export async function publishSite(sessionId: string, rev: number): Promise<PublishOutcome> {
  try {
    const reply = await api.post<{ published: { rev: number } }>(`/api/v1/designer/sessions/${encodeURIComponent(sessionId)}/site/publish`, { rev });
    return { ok: true, rev: reply.published.rev };
  } catch (error) {
    if (!(error instanceof ApiError)) return { ok: false, kind: 'failed', message: error instanceof Error ? error.message : String(error) };
    if (error.status === 404) return { ok: false, kind: 'missing' };
    if (error.status === 409) return { ok: false, kind: conflictOf(error.details) };
    if (error.status === 422) {
      const reasons = reasonsOf(error.details);
      return { ok: false, kind: 'refused', reasons: reasons.length > 0 ? reasons : [{ words: error.message, where: null }] };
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

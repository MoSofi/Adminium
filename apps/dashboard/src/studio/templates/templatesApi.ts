// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Studio › Templates, against the server:
 *
 *   GET /api/v1/templates/catalog?refresh=true → {data: {enabled, vetoed, fetchedAt, refusal, templates}}
 *   PUT /api/v1/templates/catalog {enabled}    → {data: {enabled, vetoed}}
 *   POST /api/v1/designer/remix {template: {key, version}} → {session: {id}, appKey}
 *
 * The list answers 404 on a server without sites. Remix is the Designer's
 * (plan 88 T5); a server without it answers 404, which reads as "not on this
 * server yet".
 */
import { queryOptions } from '@tanstack/react-query';

import { api, ApiError } from '../../app/api.js';

export interface ListedTemplate {
  key: string;
  version: string;
  /** By language; English is always there. */
  name: Record<string, string>;
  tagline: Record<string, string>;
  author: { name: string; page?: string };
  languages: string[];
  shots: { src: string; thumb?: string; label?: Record<string, string> }[];
  /** Its page on adminium.dev. */
  page: string;
  /** Its live demo, when it has one. */
  demo?: string;
}

export interface TemplatesList {
  enabled: boolean;
  /** The environment's network features are off: no setting turns the list on. */
  vetoed: boolean;
  fetchedAt: number | null;
  refusal: string | null;
  templates: ListedTemplate[];
}

export const TEMPLATES_QUERY_KEY = ['studio', 'templates'] as const;

/** The list, read fresh when the page opens (`refresh`); the server keeps it for showing. */
export function templatesQuery() {
  return queryOptions({
    queryKey: TEMPLATES_QUERY_KEY,
    queryFn: async () => (await api.get<{ data: TemplatesList }>('/api/v1/templates/catalog?refresh=true')).data,
    retry: false,
    staleTime: 60_000,
  });
}

export async function setTemplatesCatalog(enabled: boolean): Promise<{ enabled: boolean; vetoed: boolean }> {
  return (await api.put<{ data: { enabled: boolean; vetoed: boolean } }>('/api/v1/templates/catalog', { enabled })).data;
}

export type RemixOutcome = { ok: true; sessionId: string; appKey: string } | { ok: false; kind: 'missing' } | { ok: false; kind: 'failed'; message: string };

/** Starts a remix in the Designer: a new site session, which opens on the Remix card. */
export async function remixTemplate(key: string, version: string): Promise<RemixOutcome> {
  try {
    const reply = await api.post<{ session: { id: string }; appKey: string }>('/api/v1/designer/remix', { template: { key, version } });
    return { ok: true, sessionId: reply.session.id, appKey: reply.appKey };
  } catch (error) {
    // A 404 with no reason is a server without the route; one with a reason (a template no longer offered) is said.
    const reason = error instanceof ApiError && typeof error.details === 'object' && error.details !== null && 'reason' in error.details;
    if (error instanceof ApiError && error.status === 404 && !reason) return { ok: false, kind: 'missing' };
    return { ok: false, kind: 'failed', message: error instanceof Error ? error.message : String(error) };
  }
}

/** The command a person runs on a server without the Designer, to remix this template there. */
export function remixCommand(key: string): string {
  return `adminium new --from ${key}`;
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Studio › Templates, against the server:
 *
 *   GET /api/v1/templates/catalog?refresh=true → {data: {enabled, vetoed, fetchedAt, refusal, templates}}
 *   PUT /api/v1/templates/catalog {enabled}    → {data: {enabled, vetoed}}
 *
 * The list answers 404 on a server without sites. It is Studio's, not the
 * Designer's `GET /designer/templates`: it answers where no Designer runs
 * (those cards say where a remix is made), and carries each template's demo,
 * pictures and the switch's state. Remix itself is the Designer's
 * (`designer/remix/RemixTemplateAction.tsx`).
 */
import { queryOptions } from '@tanstack/react-query';

import { api } from '../../app/api.js';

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
  /** It came with this Adminium: shown because adminium.dev's list can't be read here. */
  bundled: boolean;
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

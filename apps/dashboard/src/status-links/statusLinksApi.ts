// SPDX-License-Identifier: MIT
/** The links of a row's status page, for staff (`/api/v1/status-links`), and what one person was handed. */
import { queryOptions } from '@tanstack/react-query';

import { api } from '../app/api.js';

export interface StatusLinkRecord {
  connection: string;
  table: string;
  row: string;
}
export interface StatusLinkPage {
  owner: string;
  page: string;
  title: string;
}
export interface StatusLinkCopy {
  user: string;
  name: string | null;
  at: string;
}

const ROOT = '/api/v1/status-links';

/** The status pages of a table this reader may hand out: asked once a table, not once a record. */
export const statusPagesQuery = (connection: string, table: string) =>
  queryOptions({
    queryKey: ['status-links', 'pages', connection, table] as const,
    queryFn: async () => (await api.get<{ data: StatusLinkPage[] }>(`${ROOT}/pages?${new URLSearchParams({ connection, table }).toString()}`)).data,
    staleTime: 300_000,
    // A refusal means no panel, not a retried error.
    retry: false,
  });

const named = (record: StatusLinkRecord, page: StatusLinkPage) => ({ ...record, page: page.page, owner: page.owner });

/** Who was handed the row's live link, and whether the last one stopped because the row is somebody else's now. */
export const statusCopiesQuery = (record: StatusLinkRecord, page: StatusLinkPage) =>
  queryOptions({
    queryKey: ['status-links', 'copies', record.connection, record.table, record.row, page.owner, page.page] as const,
    queryFn: () => api.get<{ data: StatusLinkCopy[]; moved: boolean }>(`${ROOT}/copies?${new URLSearchParams(named(record, page)).toString()}`),
    retry: false,
  });

export async function takeStatusLink(record: StatusLinkRecord, page: StatusLinkPage, renew: boolean): Promise<{ link: string; endsAt: string | null }> {
  return (await api.post<{ data: { link: string; endsAt: string | null } }>(renew ? `${ROOT}/renew` : ROOT, named(record, page))).data;
}

export async function endStatusLink(record: StatusLinkRecord, page: StatusLinkPage): Promise<boolean> {
  return (await api.post<{ data: { ended: boolean } }>(`${ROOT}/end`, named(record, page))).data.ended;
}

/** How many live links one person was handed. */
export const copiedLinksQuery = (user: string) =>
  queryOptions({
    queryKey: ['status-links', 'copied-by', user] as const,
    queryFn: async () => (await api.get<{ data: { links: number } }>(`${ROOT}/copied-by/${encodeURIComponent(user)}`)).data.links,
    enabled: user !== '',
    retry: false,
  });

export async function endCopiedLinks(user: string): Promise<number> {
  return (await api.post<{ data: { links: number } }>(`${ROOT}/copied-by/${encodeURIComponent(user)}/end`, {})).data.links;
}

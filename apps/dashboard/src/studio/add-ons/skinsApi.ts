// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Skins view's data layer over `/api/v1/add-ons/skins` and the skin doors
 * beside it (`apps/server/src/routes/add-ons/`). Shapes mirror the server's
 * Zod replies (`skinsReply`, `useSkinReply`, `everyInstallReply`): change both
 * together.
 */
import { queryOptions } from '@tanstack/react-query';

import { api } from '../../app/api.js';

export const SKINS_QUERY_KEY = ['add-ons', 'skins'] as const;

export interface CatalogSkin {
  key: string;
  name: Record<string, string>;
  tagline: Record<string, string>;
  app: { key: string; contract: string; range?: string };
  author: { name: string; url?: string; page?: string };
  license: string;
  fonts: { family: string; license: string }[];
  languages: string[];
  shots: { src: string; thumb?: string; label?: Record<string, string> }[];
  page: string;
  version: string;
  integrity: string;
  minAdminiumVersion: string;
  size: number | null;
  changes?: { version: string; line: Record<string, string> }[];
  fit: { fits: boolean; speaks: string | null; why: 'NO_APP' | 'CONTRACT' | null };
  installed: string[];
  /** The shops (installs of its app) whose database has it, any version: what an update changes. */
  shops: string[];
}

export interface SkinsList {
  online: boolean;
  fetchedAt: number | null;
  refusal: string | null;
  skins: CatalogSkin[];
  withdrawn: { key: string; app: string; at: string; reason: string }[];
  everyInstall: Record<string, { key: string; version: string }>;
  /** Each app's installs (shops) here, by address. */
  installs: Record<string, string[]>;
}

/** The skins list; `refresh` asks the catalog again (Studio does when Skins opens). */
export function skinsQuery(refresh: boolean) {
  return queryOptions({
    queryKey: [...SKINS_QUERY_KEY, refresh],
    queryFn: () => api.get<SkinsList>(`/api/v1/add-ons/skins${refresh ? '?refresh=true' : ''}`),
    staleTime: 60_000,
  });
}

export async function useSkinOn(key: string, version: string, installs: 'all' | string[]): Promise<{ installs: { address: string; change: string }[] }> {
  return api.post(`/api/v1/add-ons/skins/${encodeURIComponent(key)}/use`, { version, installs });
}

export interface EveryInstallReply {
  appKey: string;
  skin: { key: string; version: string } | null;
  installs: { address: string; follows: string[]; keeps: { id: string; skin: string | null }[] }[];
}

export async function setEveryInstall(appKey: string, skin: { key: string; version: string } | null): Promise<EveryInstallReply> {
  return api.put(`/api/v1/add-ons/skins/every-install/${encodeURIComponent(appKey)}`, { skin });
}

/** A preview of the shop wearing a stored package: a ticket address to open in a new tab. */
export async function previewOnShop(appKey: string, pkg: string): Promise<{ url: string }> {
  return api.post(`/api/v1/surfaces/${encodeURIComponent(appKey)}/customer-surfaces/main/preview`, { skin: { pkg } });
}

/** A text in the reader's language, else English, else the first. */
export function localized(map: Record<string, string>, language: string): string {
  return map[language] ?? map[language.split('-')[0] ?? ''] ?? map['en'] ?? Object.values(map)[0] ?? '';
}

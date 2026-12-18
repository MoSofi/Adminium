// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Settings → Video players, on the wire: `GET|PUT /api/v1/settings/media` —
 * mirrors `settingsMediaReply` in `apps/server/src/routes/settings/schema.ts`
 * (copied-mirror convention from app/bootstrap.ts: change both together).
 */
import { queryOptions } from '@tanstack/react-query';

import { api } from '../../app/api.js';

/** The video services Adminium knows: a fixed list, never typed in. */
export const MEDIA_PLAYERS = ['youtube', 'vimeo', 'bunny', 'mux', 'wistia', 'loom', 'cloudflare'] as const;
export type MediaPlayer = (typeof MEDIA_PLAYERS)[number];

export interface MediaSettings {
  /** The players a customer page may frame. */
  players: MediaPlayer[];
  /** Every player, with the origins it adds to a customer page's `frame-src`. */
  known: { key: MediaPlayer; origins: string[] }[];
}

export const MEDIA_SETTINGS_QUERY_KEY = ['settings', 'media'] as const;

export function mediaSettingsQuery() {
  return queryOptions({
    queryKey: MEDIA_SETTINGS_QUERY_KEY,
    queryFn: async () => (await api.get<{ data: MediaSettings }>('/api/v1/settings/media')).data,
  });
}

export async function putMediaSettings(players: readonly MediaPlayer[]): Promise<MediaSettings> {
  return (await api.put<{ data: MediaSettings }>('/api/v1/settings/media', { players })).data;
}

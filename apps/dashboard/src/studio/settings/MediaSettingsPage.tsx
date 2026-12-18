// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Settings → Video players (`/settings/media`): which video services a
 * customer page may show a film from, in that service's own player.
 *
 * A fixed list, switched on one by one, never an address typed in: each one
 * switched on adds its player's origins to the `frame-src` of the customer
 * pages Adminium serves, and a box a settings admin could type into would be
 * a way to let every customer's browser frame any page. Films kept in
 * Adminium itself play by a signed link and need nothing here.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Clapperboard } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Alert, Card, IconTile, Switch } from '@adminium/ui';

import { t } from '../../i18n/t.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { PageSurface } from '../../shell/PageSurface.js';
import { MEDIA_PLAYERS, MEDIA_SETTINGS_QUERY_KEY, mediaSettingsQuery, putMediaSettings, type MediaPlayer } from './mediaApi.js';

/** A service's own name: a brand, the same in every language. */
const PLAYER_NAMES: Record<MediaPlayer, string> = {
  youtube: 'YouTube',
  vimeo: 'Vimeo',
  bunny: 'Bunny Stream',
  mux: 'Mux',
  wistia: 'Wistia',
  loom: 'Loom',
  cloudflare: 'Cloudflare Stream',
};

/** `https://player.vimeo.com` → `player.vimeo.com`. */
function hostOf(origin: string): string {
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
}

export function MediaSettingsPage(): ReactNode {
  const queryClient = useQueryClient();
  const query = useQuery(mediaSettingsQuery());
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const title = (
    <PageActions title={t('studio:settingsMedia.title', 'Video players')} subtitle={t('studio:settingsMedia.subtitle', 'Which video services a customer page may show a film from.')} />
  );

  if (query.data === undefined) {
    return (
      <PageSurface width="page" className="flex flex-col gap-4">
        {title}
        {query.isError ? <Alert tone="danger" title={t('studio:settingsMedia.loadFailed', 'These settings could not be read. Reload the page.')} /> : null}
      </PageSurface>
    );
  }

  const settings = query.data;
  const toggle = async (player: MediaPlayer, on: boolean): Promise<void> => {
    setSaving(true);
    setFailed(false);
    try {
      const next = MEDIA_PLAYERS.filter((one) => (one === player ? on : settings.players.includes(one)));
      queryClient.setQueryData(MEDIA_SETTINGS_QUERY_KEY, await putMediaSettings(next));
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageSurface width="page" className="flex flex-col gap-4">
      {title}
      <p className="text-body-sm text-fg-muted">
        {t(
          'studio:settingsMedia.intro',
          'A film you upload plays from this server, only for the people allowed to see it, and needs nothing here. A film kept on a video service plays in that service’s player, framed in the page: switch on each service an app’s pages use. The service sees the visitor’s internet address and what they watch.',
        )}
      </p>
      {failed ? <Alert tone="danger" role="alert" title={t('studio:settingsMedia.saveFailed', 'This could not be saved. Try again.')} /> : null}
      <Card padded={false} className="divide-y divide-border">
        {MEDIA_PLAYERS.map((player) => {
          const origins = settings.known.find((one) => one.key === player)?.origins ?? [];
          const name = PLAYER_NAMES[player];
          return (
            <div key={player} data-part={`player-${player}`} className="flex flex-wrap items-start gap-3 px-[var(--card-pad)] py-[calc(var(--card-pad)*0.8)]">
              <IconTile tone="accent" size="md" icon={<Clapperboard />} />
              <div className="min-w-0 flex-1 basis-56">
                <h3 className="text-section text-fg">{name}</h3>
                <p className="mt-1 text-body-sm text-fg-muted">
                  {t('studio:settingsMedia.frames', 'Customer pages may frame {hosts}.', { hosts: origins.map(hostOf).join(', ') })}
                </p>
              </div>
              <Switch
                checked={settings.players.includes(player)}
                disabled={saving}
                onCheckedChange={(on) => void toggle(player, on)}
                aria-label={t('studio:settingsMedia.switch', 'Allow {name} videos', { name })}
              />
            </div>
          );
        })}
      </Card>
    </PageSurface>
  );
}

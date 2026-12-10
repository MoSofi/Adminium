// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A site session that began as a remix and waits on its Remix card: the card,
 * over the session's page, until it is answered. Nothing of the site exists
 * before the yes, so the page behind it has nothing to show; a no leaves for
 * the Designer's home, the session gone with it.
 */
import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';

import { useAppToasts } from '../../pages/toasts.js';
import { t } from '../../i18n/t.js';
import { designerApi, designerKeys, type DesignerSession } from '../api.js';
import { RemixCardSheet } from './RemixCardSheet.js';

export function PendingRemix({ session }: { session: DesignerSession }): ReactNode {
  const asking = session.site?.remix?.state === 'asking';
  const navigate = useNavigate();
  const toasts = useAppToasts();
  const queryClient = useQueryClient();
  const card = useQuery({ queryKey: designerKeys.remix(session.id), queryFn: () => designerApi.remixCard(session.id), enabled: asking, retry: false });
  if (!asking) return null;
  if (card.error !== null) {
    return (
      <div role="alert" className="mx-auto my-6 max-w-[520px] rounded-xl border border-border bg-surface p-4 text-[13px] text-fg">
        <p className="m-0 font-bold">{t('designer:remix.cannot', 'This template can’t be remixed now.')}</p>
        <p className="m-0 mt-1 text-fg-muted">{card.error.message}</p>
      </div>
    );
  }
  if (card.data === undefined) return null;
  return (
    <RemixCardSheet
      sessionId={session.id}
      card={card.data.card}
      onMade={(made, problems) => {
        queryClient.setQueryData(designerKeys.session(session.id), (before: { session: DesignerSession } | undefined) => (before === undefined ? before : { ...before, session: made }));
        void queryClient.invalidateQueries({ queryKey: designerKeys.session(session.id) });
        void queryClient.invalidateQueries({ queryKey: designerKeys.apps });
        // The page behind the card read the site before there was one: it reads it again now.
        void queryClient.invalidateQueries({ queryKey: ['designer', 'site', session.id] });
        if (problems.length > 0) toasts.push({ variant: 'error', title: t('designer:remix.notApplied', 'The remix was made, but not applied yet'), description: problems.join(' ') });
      }}
      onDeclined={() => {
        void queryClient.invalidateQueries({ queryKey: designerKeys.apps });
        void navigate({ to: '/design' });
      }}
    />
  );
}

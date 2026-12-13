// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Resend address on the list of mailboxes, when one is connected: its
 * address, how it is doing, and a way to its own page.
 */
import { useQuery } from '@tanstack/react-query';
import { Activity, AtSign } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button, Card, IconTile, StatusPill } from '@adminium/ui';

import { t } from '../../i18n/t.js';
import { readerName } from './mailboxActions.js';
import { when } from './mailboxWords.js';
import { resendQuery } from './resendApi.js';
import { resendHealthWords } from './ResendPanel.js';

/** The Resend address's page, in the mailbox's place: `/settings/mailboxes/resend`. A mailbox's own id is never this. */
export const RESEND_PAGE_ID = 'resend';

export function ResendCard({ onOpen }: { onOpen: () => void }): ReactNode {
  const query = useQuery(resendQuery());
  const state = query.data;
  const account = state?.account ?? null;
  if (state === undefined || account === null) return null;
  const health = resendHealthWords(account.health);
  const name = account.address ?? t('studio:mailboxes.resend.noAddress', 'Resend address not given yet');
  return (
    <Card data-part="resend-card" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-3">
        <IconTile tone="accent" size="md" icon={<AtSign />} />
        <div className="min-w-0 flex-1 basis-52">
          <h3 className="break-all font-mono text-[14px] font-semibold text-fg [unicode-bidi:isolate]">{name}</h3>
          <p className="mt-0.5 text-caption text-fg-muted">{t('studio:mailboxes.way.resend', 'Resend address')}</p>
        </div>
        <StatusPill status={account.health} tone={health.tone}>
          {health.label}
        </StatusPill>
      </div>
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-x-5 gap-y-3">
        <div className="min-w-0">
          <dt className="text-[10.5px] font-bold uppercase tracking-[.05em] text-fg-muted">{t('studio:mailboxes.fact.last', 'Last message')}</dt>
          <dd className="mt-1 font-mono text-body-sm font-semibold text-fg">{account.lastMessageAt === null ? t('studio:mailboxes.fact.none', 'None yet') : when(account.lastMessageAt)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[10.5px] font-bold uppercase tracking-[.05em] text-fg-muted">{t('studio:mailboxes.fact.reader', 'Read by')}</dt>
          <dd className="mt-1 text-body-sm text-fg">{readerName(state, account.reader)}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-2 border-t border-border pt-3">
        <Button size="sm" variant="secondary" className="max-sm:min-h-11" onClick={onOpen} data-part="resend-open">
          <Activity aria-hidden className="size-4" />
          {t('studio:mailboxes.action.details', 'Details')}
        </Button>
      </div>
    </Card>
  );
}

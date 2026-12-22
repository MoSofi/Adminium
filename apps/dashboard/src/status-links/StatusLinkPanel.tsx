// SPDX-License-Identifier: MIT
/**
 * A record's status page, for staff: copy its private link, make a new one,
 * end it, and see who was handed the one that works now.
 *
 * Drawn on the record page of a table an app or add-on opens a status page
 * on, for whoever may hand its link out (`GET /status-links/pages` names no
 * page to anybody else). A new link and an ended one stop the link in
 * messages already sent, so both ask first.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Alert, Button, Input, Modal, ModalBody, ModalFooter, ModalHeader } from '@adminium/ui';
import { Copy } from 'lucide-react';

import { useCommonWords } from '../i18n/commonWords.js';
import { getI18nInstance, t } from '../i18n/t.js';
import { endStatusLink, statusCopiesQuery, takeStatusLink, type StatusLinkPage, type StatusLinkRecord } from './statusLinksApi.js';

const day = (at: string): string => new Intl.DateTimeFormat(getI18nInstance()?.language ?? 'en-US', { dateStyle: 'medium' }).format(new Date(at));

export default function StatusLinkPanel({ record, pages, canChange }: { record: StatusLinkRecord; pages: readonly StatusLinkPage[]; canChange: boolean }): ReactNode {
  useCommonWords();
  return (
    <section aria-labelledby="status-link-title" className="flex flex-col gap-3" data-testid="status-link-panel">
      <h2 id="status-link-title" className="text-body font-bold">
        {t('statusLink.title', 'Status page')}
      </h2>
      <p className="text-body-sm text-fg-muted">{t('statusLink.intro', 'Anyone who has the private link sees how far this is, without an account.')}</p>
      {pages.map((page) => (
        <OnePage key={`${page.owner}/${page.page}`} record={record} page={page} named={pages.length > 1} canChange={canChange} />
      ))}
    </section>
  );
}

function OnePage({ record, page, named, canChange }: { record: StatusLinkRecord; page: StatusLinkPage; named: boolean; canChange: boolean }): ReactNode {
  const queryClient = useQueryClient();
  const copies = useQuery(statusCopiesQuery(record, page));
  const [asking, setAsking] = useState<'renew' | 'end' | null>(null);
  const [given, setGiven] = useState<{ link: string; endsAt: string | null; copied: boolean } | null>(null);
  const [ended, setEnded] = useState(false);
  const act = useMutation({
    mutationFn: async (what: 'copy' | 'renew' | 'end') => {
      if (what === 'end') {
        await endStatusLink(record, page);
        return null;
      }
      const taken = await takeStatusLink(record, page, what === 'renew');
      // A browser may refuse the clipboard: the link is then shown to be copied by hand.
      const copied = await (navigator.clipboard?.writeText(taken.link) ?? Promise.reject(new Error('none'))).then(
        () => true,
        () => false,
      );
      return { ...taken, copied };
    },
    onSuccess: async (taken) => {
      setGiven(taken);
      setEnded(taken === null);
      setAsking(null);
      await queryClient.invalidateQueries({ queryKey: statusCopiesQuery(record, page).queryKey });
    },
    onError: () => setAsking(null),
  });
  const holders = copies.data?.data ?? [];
  return (
    <div className="flex flex-col gap-2">
      {named ? <h3 className="text-body-sm font-semibold">{page.title}</h3> : null}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" iconLeft={<Copy className="size-4" />} loading={act.isPending && asking === null} onClick={() => act.mutate('copy')}>
          {t('statusLink.copy', 'Copy link')}
        </Button>
        {canChange ? (
          <>
            <Button size="sm" variant="ghost" disabled={act.isPending} onClick={() => setAsking('renew')}>
              {t('statusLink.renew', 'New link…')}
            </Button>
            <Button size="sm" variant="ghost" disabled={act.isPending} onClick={() => setAsking('end')}>
              {t('statusLink.end', 'End link…')}
            </Button>
          </>
        ) : null}
      </div>
      <div role="status" className="flex flex-col gap-2 text-body-sm text-fg-muted">
        {given === null ? null : (
          <>
            <p>
              {given.endsAt === null
                ? given.copied
                  ? t('statusLink.copiedOnly', 'Copied.')
                  : t('statusLink.byHandOnly', 'Copy this link.')
                : given.copied
                  ? t('statusLink.copied', 'Copied. The link works until {date} at the latest.', { date: day(given.endsAt) })
                  : t('statusLink.byHand', 'Copy this link. It works until {date} at the latest.', { date: day(given.endsAt) })}
            </p>
            {given.copied ? null : <Input readOnly value={given.link} aria-label={t('statusLink.link', 'Private link')} onFocus={(event) => event.currentTarget.select()} />}
          </>
        )}
        {ended ? <p>{t('statusLink.ended', 'The link has ended. Copying it again, or the next message, makes a new one.')}</p> : null}
      </div>
      {copies.data?.moved === true ? (
        <p className="text-body-sm text-fg-muted" data-testid="status-link-moved">
          {t('statusLink.moved', 'The link handed out before has stopped, because this record now belongs to somebody else. Copying the link makes a new one.')}
        </p>
      ) : null}
      {holders.length === 0 ? null : (
        <p className="text-body-sm text-fg-muted" data-testid="status-link-copies">
          {t('statusLink.copiedBy', 'Copied by {people}', {
            people: holders.map((one) => `${one.name ?? t('statusLink.somebodyGone', 'a removed account')} (${day(one.at)})`).join(', '),
          })}
        </p>
      )}
      {act.error === null ? null : <Alert role="alert" tone="danger" title={t('statusLink.failed', 'That did not work')} body={act.error.message} />}
      {asking === null ? null : (
        <Modal
          open
          size="sm"
          onOpenChange={(open) => {
            if (!open && !act.isPending) setAsking(null);
          }}
        >
          <ModalHeader title={asking === 'renew' ? t('statusLink.renewTitle', 'Make a new link?') : t('statusLink.endTitle', 'End this link?')} closeLabel={t('common.close', 'Close')} />
          <ModalBody className="text-body-sm text-fg-muted">
            {asking === 'renew'
              ? t('statusLink.renewBody', 'The old link stops working now, also in messages already sent. The new one is copied for you.')
              : t('statusLink.endBody', 'It stops working now, also in messages already sent.')}
          </ModalBody>
          <ModalFooter>
            <Button variant="secondary" disabled={act.isPending} onClick={() => setAsking(null)}>
              {t('common.cancel', 'Cancel')}
            </Button>
            <Button variant={asking === 'renew' ? 'primary' : 'destructive'} loading={act.isPending} onClick={() => act.mutate(asking)}>
              {asking === 'renew' ? t('statusLink.renewConfirm', 'Make a new link') : t('statusLink.endConfirm', 'End the link')}
            </Button>
          </ModalFooter>
        </Modal>
      )}
    </div>
  );
}

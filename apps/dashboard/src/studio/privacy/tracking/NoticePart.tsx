// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Tracking › Notice paragraph (frame 8): the suggested privacy-notice paragraph, written by the server from the
 * switches, places and regions (`GET /api/v1/analytics/notice`), in any of the eight languages.
 *
 *  - While what is counted changed since the paragraph was last copied: "Your notice paragraph is out of date", with
 *    the day it changed, where the privacy notice is, and Copy.
 *  - Copy puts the paragraph on the clipboard and marks it copied (`POST …/notice/copied`, refused with 409 when the
 *    paragraph changed meanwhile: it is read again). "Download as text" saves it as a file.
 *  - Never legal advice: a line says so.
 *  - While the server says its words still wait for a legal read, none of them is shown: a line says they are being
 *    checked, and nothing is out of date.
 */
import { parse } from '@adminium/legal-kit';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Download, FileText, TriangleAlert } from 'lucide-react';
import { useId, useMemo, useState, type ReactNode } from 'react';
import { Button, Select, Skeleton } from '@adminium/ui';

import { ApiError } from '../../../app/api.js';
import { t } from '../../../i18n/t.js';
import { useAppToasts } from '../../../pages/toasts.js';
import { NOTICE_QUERY_KEY, noticeCopied, noticeQuery, type NoticeState } from '../../../tracking/trackingApi.js';
import { locale, shortDay } from '../../../tracking/trackingWords.js';
import { SM } from '../../../tracking/WhatIsCounted.js';
import { BlockOf } from '../../legal/LegalPreview.js';
import { privacyNoticeQuery } from '../privacyApi.js';
import type { PartProps } from './trackingModel.js';

/** The languages the paragraph is written in. */
export const NOTICE_LOCALES = ['en-US', 'de-DE', 'fr-FR', 'cs-CZ', 'da-DK', 'ar-EG', 'zh-CN', 'zh-TW'] as const;

function languageName(tag: string, lang: string): string {
  try {
    return new Intl.DisplayNames([lang], { type: 'language' }).of(tag) ?? tag;
  } catch {
    return tag;
  }
}

export function NoticePart({ state }: PartProps): ReactNode {
  const lang = locale();
  const start = (NOTICE_LOCALES as readonly string[]).includes(lang) ? lang : 'en-US';
  const [language, setLanguage] = useState<string>(start);
  const read = useQuery(noticeQuery(language));
  const privacy = useQuery(privacyNoticeQuery());
  const headingId = useId();
  const selectId = useId();
  const toasts = useAppToasts();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const notice = read.data;
  const held = notice?.awaitingLegalRead === true;
  const blocks = useMemo(() => (notice?.paragraph == null ? [] : parse(notice.paragraph)), [notice?.paragraph]);
  const changedOn = state.changed === null ? null : shortDay(state.changed.at, lang);

  async function copy(held: NoticeState): Promise<void> {
    if (held.paragraph === null || held.version === null) return;
    setBusy(true);
    try {
      await navigator.clipboard.writeText(held.paragraph);
      const next = await noticeCopied(held.version, language);
      queryClient.setQueryData(noticeQuery(language).queryKey, next);
      void queryClient.invalidateQueries({ queryKey: NOTICE_QUERY_KEY });
      toasts.push({ variant: 'success', title: t('tracking:notice.copied', 'Copied. The paragraph is marked up to date.') });
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'ANALYTICS_NOTICE_CHANGED') {
        void queryClient.invalidateQueries({ queryKey: NOTICE_QUERY_KEY });
        toasts.push({ variant: 'error', title: t('tracking:notice.changed', 'The paragraph changed meanwhile. Copy it again.') });
      } else {
        toasts.push({ variant: 'error', title: t('tracking:notice.copyFailed', 'The paragraph was not copied. Try again.') });
      }
    } finally {
      setBusy(false);
    }
  }

  function download(held: NoticeState): void {
    if (held.paragraph === null) return;
    const url = URL.createObjectURL(new Blob([held.paragraph], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `privacy-notice-paragraph-${language}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-[18px]" data-testid="tracking-notice">
      {!held && notice?.outOfDate === true && notice.paragraph !== null ? (
        <div role="note" className="flex flex-wrap items-start gap-[11px] rounded-[12px] border border-warn/25 bg-warn-soft px-[15px] py-[13px] text-body-sm text-fg" data-testid="tracking-notice-stale">
          <TriangleAlert aria-hidden className="mt-px size-[18px] shrink-0 text-warn" />
          <p className="min-w-[220px] flex-1">
            <span className="font-bold">{t('tracking:notice.stale', 'Your notice paragraph is out of date.')}</span>{' '}
            {changedOn === null ? '' : `${t('tracking:notice.changedOn', 'What is counted changed on {date}.', { date: changedOn })} `}
            {privacy.data?.noticeUrl == null ? (
              t('tracking:notice.copyInto', 'Copy the new paragraph into your privacy notice.')
            ) : (
              <>
                {t('tracking:notice.copyIntoAt', 'Copy the new paragraph into your privacy notice at')}{' '}
                <a className="font-bold text-accent underline underline-offset-2" href={privacy.data.noticeUrl} target="_blank" rel="noopener noreferrer">
                  {privacy.data.noticeUrl}
                </a>
                .
              </>
            )}
          </p>
          {state.editable ? (
            <Button className={SM} loading={busy} onClick={() => void copy(notice)}>
              <Copy aria-hidden />
              {t('tracking:notice.copyShort', 'Copy')}
            </Button>
          ) : null}
        </div>
      ) : null}
      <section aria-labelledby={headingId} className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-card">
        <div className="flex flex-wrap items-start gap-3 border-b border-border px-5 py-[18px]">
          <div className="min-w-0 flex-1">
            <h2 id={headingId} className="text-section text-fg">
              {t('tracking:notice.heading', 'Suggested privacy-notice paragraph')}
            </h2>
            <p className="mt-[3px] text-body-sm text-fg-muted">
              {t('tracking:notice.sub', 'Written from your switches, places and regions.')}{' '}
              {notice?.copied == null
                ? t('tracking:notice.neverCopied', 'Not copied yet.')
                : notice.copied.byName === null
                  ? t('tracking:notice.lastCopied', 'Last copied {date}.', { date: shortDay(notice.copied.at, lang) })
                  : t('tracking:notice.lastCopiedBy', 'Last copied {date} by {name}.', { date: shortDay(notice.copied.at, lang), name: notice.copied.byName })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor={selectId} className="text-body-sm font-bold text-fg">
              {t('tracking:notice.language', 'Language')}
            </label>
            <Select id={selectId} wrapperClassName="w-auto min-w-[160px]" className="min-h-[34px] text-body-sm" value={language} onChange={(event) => setLanguage(event.target.value)}>
              {NOTICE_LOCALES.map((tag) => (
                <option key={tag} value={tag}>
                  {languageName(tag, tag)}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div className="flex flex-col gap-3 px-5 py-4">
          <p className="flex items-center gap-2 text-[12px] font-semibold text-fg-muted">
            <FileText aria-hidden className="size-3.5 shrink-0" />
            {t('tracking:notice.notAdvice', 'A starting point, not legal advice. Read it before you publish it.')}
          </p>
          {notice === undefined ? (
            <Skeleton className="h-[220px] w-full" />
          ) : held ? (
            <p className="rounded-[12px] border border-dashed border-border-strong px-4 py-6 text-center text-body-sm text-fg-muted" data-testid="tracking-notice-held">
              {t('tracking:notice.held', 'The paragraph’s words are still being checked. It appears here once they are.')}
            </p>
          ) : notice.paragraph === null ? (
            <p className="rounded-[12px] border border-dashed border-border-strong px-4 py-6 text-center text-body-sm text-fg-muted">
              {t('tracking:notice.notReady', 'Name your business and your privacy notice’s address first: the paragraph says who counts.')}
            </p>
          ) : (
            <div lang={notice.locale} dir="auto" className="rounded-[12px] border border-border bg-bg px-[18px] py-4 text-[13.5px] leading-[1.65] text-fg" data-testid="tracking-notice-paragraph">
              {blocks.map((block, index) => (
                <BlockOf key={index} block={block} />
              ))}
            </div>
          )}
        </div>
        {!held && notice?.paragraph != null ? (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border bg-surface-2 px-5 py-3">
            <span className="flex-1 text-[12px] text-fg-muted">{t('tracking:notice.copyNote', 'Copying marks the paragraph up to date.')}</span>
            <Button variant="secondary" className={SM} onClick={() => download(notice)}>
              <Download aria-hidden />
              {t('tracking:notice.download', 'Download as text')}
            </Button>
            {state.editable ? (
              <Button className={SM} loading={busy} onClick={() => void copy(notice)} data-testid="tracking-notice-copy">
                <Copy aria-hidden />
                {t('tracking:notice.copy', 'Copy paragraph')}
              </Button>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}

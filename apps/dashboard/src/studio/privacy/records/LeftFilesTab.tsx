// SPDX-License-Identifier: MIT
/**
 * "Files left behind": files in Adminium's storage that nothing names any
 * more, for a Super Admin. Adminium lists them and never deletes one by
 * itself. The look runs in the background, once a week and when asked for
 * here; opening the page only reads what the last one found. While a database
 * or a table can't be read nothing is listed, and the page names what is in
 * the way.
 */
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { File as FileIcon, Info, RefreshCw, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Alert, Button, Modal, ModalBody, ModalFooter, ModalHeader, Skeleton } from '@adminium/ui';

import { ApiError } from '../../../app/api.js';
import { t } from '../../../i18n/t.js';
import { useAppToasts } from '../../../pages/toasts.js';
import { formatBytes } from '../../storage/storageApi.js';
import { dayWords, momentWords, numberWords } from './recordWords.js';
import { LEFT_FILES_KEY, deleteLeftFiles, leftFilesQuery, lookForLeftFiles, type LeftFile, type LeftFiles, type LeftUnread } from './recordsApi.js';

const CARD = 'rounded-[14px] border border-border bg-surface shadow-[var(--shadow)]';

/** Why files are missing from the list, one line for each place that could not be read. */
function unreadWords(one: LeftUnread): string {
  const names = { database: one.database ?? '', table: one.table ?? '' };
  if (one.kind === 'folder') return t('studio:privacy.records.leftUnreadFolder', 'The project’s folder couldn’t be read.');
  if (one.kind === 'removed') return t('studio:privacy.records.leftUnreadGone', 'Files of a database that is no longer connected aren’t listed.');
  if (one.kind === 'paused') return t('studio:privacy.records.leftUnreadPaused', '{database}: the database is paused. Resume it to get a list.', names);
  if (one.kind === 'database') return t('studio:privacy.records.leftUnreadDatabase', '{database}: the database couldn’t be read.', names);
  if (one.kind === 'set-aside') return t('studio:privacy.records.leftUnreadAside', '{database}: the table {table} isn’t shown in Adminium, so files attached to its rows aren’t listed.', names);
  if (one.kind === 'apart') return t('studio:privacy.records.leftUnreadApart', '{database}: a table is kept apart, so files attached to its rows aren’t listed.', names);
  return t('studio:privacy.records.leftUnreadTable', '{database}: the table {table} couldn’t be read.', names);
}

function Picture({ file }: { file: LeftFile }): ReactNode {
  const [failed, setFailed] = useState(false);
  const box = 'flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-3';
  if (file.picture === null || failed) {
    return (
      <span className={box}>
        <FileIcon aria-hidden className="size-[18px] text-fg-subtle" />
      </span>
    );
  }
  return (
    <a href={file.picture} target="_blank" rel="noreferrer" className={box} aria-label={t('studio:privacy.records.leftOpen', 'Open {name}', { name: file.name })}>
      <img src={file.picture} alt="" loading="lazy" className="size-full object-cover" onError={() => setFailed(true)} />
    </a>
  );
}

function DeleteDialog({ left, look, onClose, onAsked }: { left: LeftFiles; look: string; onClose: () => void; onAsked: () => void }): ReactNode {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function remove(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await deleteLeftFiles(look);
      onAsked();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : t('studio:privacy.records.leftDeleteFailed', 'The files weren’t deleted. Nothing has changed.'));
      setBusy(false);
    }
  }
  return (
    <Modal open size="md" className="max-w-[480px] rounded-xl leading-[normal]" onOpenChange={(open) => (open || busy ? undefined : onClose())}>
      <ModalHeader title={t('studio:privacy.records.leftDeleteTitle', 'Delete {count, plural, one {# file} other {# files}}?', { count: left.files })} closeLabel={t('studio:privacy.records.cancel', 'Cancel')} />
      <ModalBody className="flex flex-col gap-3">
        <p className="text-[13px] leading-[1.55] text-fg-muted [text-wrap:pretty]">
          {t('studio:privacy.records.leftDeleteBody', 'This can’t be undone: the files don’t go to the bin. Each one is checked again first, and one that something uses by then is kept. {size} in all.', { size: formatBytes(left.bytes) })}
        </p>
        {error === null ? null : <Alert tone="danger" title={error} />}
      </ModalBody>
      <ModalFooter className="flex-wrap gap-2">
        <Button autoFocus variant="secondary" size="sm" className="max-sm:min-h-11" onClick={onClose}>
          {t('studio:privacy.records.cancel', 'Cancel')}
        </Button>
        <Button variant="destructive" size="sm" className="max-sm:min-h-11" disabled={busy} onClick={() => void remove()}>
          <Trash2 aria-hidden />
          {t('studio:privacy.records.leftDelete', 'Delete these files')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}

function Figure({ label, value }: { label: string; value: string }): ReactNode {
  return (
    <div className="min-w-0">
      <dt className="text-[10.5px] font-bold uppercase tracking-[var(--ls)] text-fg-subtle">{label}</dt>
      <dd className="mt-1 text-[15px] font-bold">{value}</dd>
    </div>
  );
}

export function LeftFilesTab(): ReactNode {
  const client = useQueryClient();
  const toasts = useAppToasts();
  const [asking, setAsking] = useState(false);
  const pages = useInfiniteQuery(leftFilesQuery());
  const left = pages.data?.pages[0];
  const again = (): void => void client.invalidateQueries({ queryKey: LEFT_FILES_KEY });

  async function look(): Promise<void> {
    try {
      await lookForLeftFiles();
      again();
    } catch (failure) {
      toasts.push({ variant: 'error', title: failure instanceof ApiError ? failure.message : t('studio:privacy.records.leftLookFailed', 'The look couldn’t be started. Try again.') });
    }
  }

  if (pages.isError) return <Alert tone="danger" title={t('studio:privacy.records.leftLoadFailed', 'The list couldn’t be loaded. Try again in a moment.')} />;
  if (left === undefined) return <Skeleton className="h-40 rounded-[14px]" />;
  const busy = left.state === 'looking' || left.state === 'deleting';
  const list = pages.data?.pages.flatMap((page) => page.list) ?? [];
  const inTheWay = left.unread.filter((one) => ['database', 'paused', 'table', 'folder'].includes(one.kind));
  const reasons = [...new Set((left.stopped ? inTheWay : left.unread).map(unreadWords))];

  return (
    <>
      <section className={`${CARD} flex flex-col gap-3.5 p-[var(--card-pad)]`} data-testid="files-left-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="max-w-[640px] text-[13px] leading-[1.55] text-fg-muted [text-wrap:pretty]">
            {t('studio:privacy.records.leftIntro', 'Files in Adminium’s storage that nothing uses any more, at least 30 days old. Adminium looks once a week and never deletes them by itself.')}
          </p>
          <Button variant="secondary" size="sm" className="max-sm:min-h-11" disabled={busy} onClick={() => void look()}>
            <RefreshCw aria-hidden />
            {t('studio:privacy.records.leftLook', 'Look now')}
          </Button>
        </div>
        <p role="status" className="text-[12.5px] font-semibold text-fg-muted">
          {left.state === 'looking'
            ? t('studio:privacy.records.leftLooking', 'Looking through your databases. This can take a while; you can leave this page.')
            : left.state === 'deleting'
              ? t('studio:privacy.records.leftDeleting', 'Checking and deleting the files. You can leave this page.')
              : left.state === 'failed'
                ? t('studio:privacy.records.leftFailed', 'The last look didn’t finish, so nothing is listed. Look again.')
                : left.at === null
                  ? t('studio:privacy.records.leftNever', 'Adminium hasn’t looked yet.')
                  : t('studio:privacy.records.leftAt', 'Last looked {when}.', { when: momentWords(left.at) })}
        </p>
        {left.state === 'looked' && left.gone !== null ? (
          <p className="text-[12.5px] text-fg-muted">
            {t('studio:privacy.records.leftGone', '{count, plural, one {# file} other {# files}} deleted, {size}.', { count: left.gone.files, size: formatBytes(left.gone.bytes) })}
            {left.gone.kept > 0 ? ` ${t('studio:privacy.records.leftKept', '{count, plural, one {# file was} other {# files were}} kept: something uses it now, or it couldn’t be deleted.', { count: left.gone.kept })}` : ''}
          </p>
        ) : null}
        {left.state === 'looked' && left.files > 0 ? (
          <div className="flex flex-wrap items-end justify-between gap-4 border-t border-border pt-3.5">
            <dl className="flex flex-wrap gap-x-9 gap-y-3">
              <Figure label={t('studio:privacy.records.leftCount', 'Files')} value={numberWords(left.files)} />
              <Figure label={t('studio:privacy.records.leftSize', 'Size')} value={formatBytes(left.bytes)} />
              <Figure label={t('studio:privacy.records.leftOldest', 'Oldest')} value={left.oldest === null ? '–' : dayWords(left.oldest)} />
            </dl>
            <Button variant="destructive" size="sm" className="max-sm:min-h-11" onClick={() => setAsking(true)}>
              <Trash2 aria-hidden />
              {t('studio:privacy.records.leftDelete', 'Delete these files')}
            </Button>
          </div>
        ) : null}
        {left.state === 'looked' && left.files === 0 && !left.stopped && (left.gone?.kept ?? 0) === 0 ? <p className="border-t border-border pt-3.5 text-[13px] font-semibold">{t('studio:privacy.records.leftNone', 'No files are left behind.')}</p> : null}
      </section>
      {left.state === 'looked' && reasons.length > 0 ? (
        <div role="note" className="flex items-start gap-2.5 rounded-[12px] bg-info-soft px-3.5 py-[11px] text-fg">
          <Info aria-hidden className="mt-px size-[17px] shrink-0 text-info" />
          <div className="text-[13px] leading-normal [text-wrap:pretty]">
            <p className="font-semibold">
              {left.stopped
                ? t('studio:privacy.records.leftStopped', 'Nothing is listed, because Adminium couldn’t read everything and any row may use a file. Put right what is in the way, or remove a database you no longer use, then look again.')
                : t('studio:privacy.records.leftShort', 'The list may be short. Where Adminium can’t tell whether a file is used, it leaves the file out.')}
            </p>
            <ul className="mt-1 list-disc ps-4">
              {reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
      {left.state === 'looked' && list.length > 0 ? (
        <section className={`${CARD} overflow-hidden`}>
          <ul aria-label={t('studio:privacy.records.tabFiles', 'Files left behind')}>
            {list.map((file) => (
              <li key={file.id} className="flex items-center gap-3 border-b border-border px-[var(--card-pad)] py-2.5 last:border-b-0">
                <Picture file={file} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-bold" title={file.name}>
                    <bdi>{file.name}</bdi>
                  </span>
                  <span className="block text-[11.5px] text-fg-subtle">
                    {formatBytes(file.bytes)} · {dayWords(file.at)}
                  </span>
                  {file.record === null ? null : (
                    <span className="block truncate text-[11.5px] text-fg-subtle">{t('studio:privacy.records.leftRecord', 'Belonged to record {record} in {table}, {database}', { record: file.record.label, table: file.record.table, database: file.record.database })}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {pages.hasNextPage ? (
            <div className="border-t border-border p-3 text-center">
              <Button variant="secondary" size="sm" className="max-sm:min-h-11" disabled={pages.isFetchingNextPage} onClick={() => void pages.fetchNextPage()}>
                {t('studio:privacy.records.leftMore', 'Show more')}
              </Button>
            </div>
          ) : null}
        </section>
      ) : null}
      {asking && left.look !== null ? (
        <DeleteDialog
          left={left}
          look={left.look}
          onClose={() => setAsking(false)}
          onAsked={() => {
            setAsking(false);
            again();
          }}
        />
      ) : null}
    </>
  );
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A board's History (its menu › History): the last 10 versions, newest first, each by who and when; Milo's changes
 * read "Milo, asked by …". Opening a version shows it, read-only (its cards where they stood); "Restore" puts it back
 * as a new version, any of the 10.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button, FormDialog, FormDialogBody, FormDialogHeader, Spinner, cn } from '@adminium/ui';

import { getI18nInstance, t } from '../i18n/t.js';
import { changeText, whenText } from './boardWords.js';
import { BOARDS_QUERY_KEY, boardChangesQuery, boardVersionQuery, restoreBoardVersion, type BoardChangeView } from './api.js';

export { changeText };

/** Who made a version: the person, or Milo for them. */
export function whoText(change: BoardChangeView): string {
  const name = change.userName ?? t('analytics.history.someone', 'Someone no longer here');
  if (change.tool === 'layout' || change.tool === 'add_to_board' || change.tool === 'restore') return name;
  return t('analytics.history.milo', 'Milo, asked by {name}', { name: name.split(' ')[0] ?? name });
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/** One version, read-only: its cards where they stood, by title. */
function VersionPreview({ pageId, changeId }: { pageId: string; changeId: string }): ReactNode {
  const version = useQuery(boardVersionQuery(pageId, changeId));
  if (version.isPending) {
    return (
      <div className="flex justify-center p-3">
        <Spinner size="sm" />
      </div>
    );
  }
  const items = version.data?.items ?? [];
  return (
    <div
      role="img"
      aria-label={t('analytics.history.preview', 'This version: {list}', { list: items.map((item) => (typeof item.config?.title === 'string' ? item.config.title : item.widget)).join(', ') })}
      className="mt-2 grid grid-cols-12 gap-1 rounded-[10px] border border-border bg-surface-2 p-2"
      data-part="version-preview"
    >
      {items.map((item) => (
        <span
          key={item.i}
          className={cn('truncate rounded-[6px] border border-border bg-surface px-1.5 py-1 text-[10.5px] font-semibold text-fg-muted', SPAN[Math.min(12, Math.max(1, item.w)) - 1])}
        >
          {typeof item.config?.title === 'string' ? item.config.title : item.widget}
        </span>
      ))}
    </div>
  );
}

/** Column spans as classes (no inline styles). */
const SPAN = ['col-span-1', 'col-span-2', 'col-span-3', 'col-span-4', 'col-span-5', 'col-span-6', 'col-span-7', 'col-span-8', 'col-span-9', 'col-span-10', 'col-span-11', 'col-span-12'];

export interface BoardHistoryProps {
  pageId: string;
  title: string;
  onClose: () => void;
  now?: number | undefined;
}

export default function BoardHistory({ pageId, title, onClose, now: nowProp }: BoardHistoryProps): ReactNode {
  const queryClient = useQueryClient();
  const history = useQuery(boardChangesQuery(pageId));
  const restore = useMutation({
    mutationFn: (changeId: string) => restoreBoardVersion(pageId, changeId),
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ['analytics', 'board-changes', pageId] });
      await queryClient.invalidateQueries({ queryKey: BOARDS_QUERY_KEY });
      // The board itself is read again: it changed.
      await queryClient.invalidateQueries({ queryKey: ['page', pageId] });
      await queryClient.invalidateQueries({ queryKey: ['widget-data', pageId] });
    },
    onSuccess: () => setOpen(null),
  });
  const [open, setOpen] = useState<string | null>(null);
  const now = nowProp ?? Date.now();
  const lang = getI18nInstance()?.language ?? 'en-US';
  return (
    <FormDialog open width={440} onOpenChange={(open) => (open ? undefined : onClose())}>
      <FormDialogHeader icon={<History />} title={t('analytics.history.title', 'History · last 10 versions')} subtitle={title} closeLabel={t('common.close', 'Close')} />
      <FormDialogBody className="flex flex-col gap-1" data-testid="board-history">
        {history.isPending ? (
          <div className="flex justify-center p-6">
            <Spinner size="md" />
          </div>
        ) : (history.data?.changes ?? []).length === 0 ? (
          <p className="py-3 text-[13px] text-fg-muted">{t('analytics.history.none', 'No versions yet. Each change to the board is kept here, the last 10.')}</p>
        ) : (
          <ul className="flex flex-col">
            {(history.data?.changes ?? []).map((change, index) => (
              <li key={change.id} className="flex flex-col rounded-[10px] px-2 py-2 hover:bg-surface-2" data-change={change.id}>
                <div className="flex items-center gap-2.5">
                <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft-solid text-[11px] font-bold text-accent">
                  {change.tool === 'layout' || change.tool === 'add_to_board' || change.tool === 'restore' ? initials(change.userName ?? '?') : 'MI'}
                </span>
                <button
                  type="button"
                  aria-expanded={open === change.id}
                  onClick={() => setOpen(open === change.id ? null : change.id)}
                  className="flex min-w-0 flex-1 flex-col text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <b className="truncate text-[13px] text-fg">{changeText(change)}</b>
                  <small className="text-[12px] text-fg-muted">
                    {whoText(change)} · {whenText(change.createdAt, now, lang)}
                  </small>
                </button>
                {index === 0 ? (
                  <span className="text-[12px] font-semibold text-fg-subtle">{t('analytics.history.now', 'Now')}</span>
                ) : (
                  <Button size="sm" variant="secondary" disabled={restore.isPending} onClick={() => restore.mutate(change.id)}>
                    {t('analytics.history.restore', 'Restore')}
                  </Button>
                )}
                </div>
                {open === change.id ? <VersionPreview pageId={pageId} changeId={change.id} /> : null}
              </li>
            ))}
          </ul>
        )}
        {restore.isError ? (
          <p role="alert" className="text-[12.5px] font-semibold text-danger">
            {t('analytics.history.refused', 'It cannot be put back: the board changed since.')}
          </p>
        ) : null}
        <p className="pt-1 text-[12px] text-fg-muted">{t('analytics.history.note', 'Opening a version shows it; “Restore” puts it back as a new version.')}</p>
      </FormDialogBody>
    </FormDialog>
  );
}

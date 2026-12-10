// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A board's History (its menu › History): the last 10 versions, newest first, each by who and when; Milo's changes
 * read "Milo, asked by …". "Restore" puts the board back as it was before a version, as a new version, while nobody
 * changed it since; otherwise it says why not.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { History } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button, FormDialog, FormDialogBody, FormDialogHeader, Spinner } from '@adminium/ui';

import { getI18nInstance, t } from '../i18n/t.js';
import { BOARDS_QUERY_KEY, boardChangesQuery, undoBoardChange, type BoardChangeView } from './api.js';
import { whenText } from './Boards.js';

/** What a version did, in a few words. */
export function changeText(change: BoardChangeView): string {
  const first = change.summary.figures[0]?.title ?? '';
  const count = change.summary.figures.length;
  const fields = change.summary.fields;
  if (change.tool === 'make_board') return t('analytics.history.made', 'Made the board');
  if (change.tool === 'set_board_period') return t('analytics.history.period', 'Changed the period');
  if (change.tool === 'add_figure' || change.tool === 'add_to_board' || (fields.length === 1 && fields[0] === 'added' && count === 1)) {
    return t('analytics.history.added', 'Added “{title}”', { title: first });
  }
  if (fields.length === 1 && fields[0] === 'removed' && count === 1) return t('analytics.history.removed', 'Took off “{title}”', { title: first });
  if (fields.length === 1 && fields[0] === 'moved') {
    return count === 1 ? t('analytics.history.movedOne', 'Moved “{title}”', { title: first }) : t('analytics.history.moved', 'Moved {n} figures', { n: String(count) });
  }
  if (count === 1) return t('analytics.history.changedOne', 'Changed “{title}”', { title: first });
  return t('analytics.history.changed', 'Changed the board');
}

/** Who made a version: the person, or Milo for them. */
export function whoText(change: BoardChangeView): string {
  const name = change.userName ?? t('analytics.history.someone', 'Someone no longer here');
  if (change.tool === 'layout' || change.tool === 'add_to_board') return name;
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
    mutationFn: (changeId: string) => undoBoardChange(pageId, changeId),
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ['analytics', 'board-changes', pageId] });
      await queryClient.invalidateQueries({ queryKey: BOARDS_QUERY_KEY });
      // The board itself is read again: it changed.
      await queryClient.invalidateQueries({ queryKey: ['page', pageId] });
      await queryClient.invalidateQueries({ queryKey: ['widget-data', pageId] });
    },
  });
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
            {(history.data?.changes ?? []).map((change) => (
              <li key={change.id} className="flex items-center gap-2.5 rounded-[10px] px-2 py-2 hover:bg-surface-2" data-change={change.id}>
                <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft-solid text-[11px] font-bold text-accent">
                  {change.tool === 'layout' || change.tool === 'add_to_board' ? initials(change.userName ?? '?') : 'MI'}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="truncate text-[13px] text-fg">{changeText(change)}</b>
                  <small className="text-[12px] text-fg-muted">
                    {whoText(change)} · {whenText(change.createdAt, now, lang)}
                  </small>
                </span>
                {change.undo === 'available' ? (
                  <Button size="sm" variant="secondary" disabled={restore.isPending} onClick={() => restore.mutate(change.id)}>
                    {t('analytics.history.restore', 'Restore')}
                  </Button>
                ) : change.undo === 'undone' ? (
                  <span className="text-[12px] font-semibold text-fg-subtle">{t('analytics.history.restored', 'Put back')}</span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {restore.isError ? (
          <p role="alert" className="text-[12.5px] font-semibold text-danger">
            {t('analytics.history.refused', 'It cannot be put back: the board changed since.')}
          </p>
        ) : null}
        <p className="pt-1 text-[12px] text-fg-muted">{t('analytics.history.note', '“Restore” puts the board back as it was before that change, as a new version.')}</p>
      </FormDialogBody>
    </FormDialog>
  );
}

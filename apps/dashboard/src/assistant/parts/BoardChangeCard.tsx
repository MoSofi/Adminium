// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A change the assistant made to a board, under its answer: what it did, in words, with Undo for a day. An Undo the
 * board refuses (someone changed it since, or the day is over) says why, with the way to the board's History. The
 * newest answer's boards are read again, so the board on screen shows the change.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Check, LayoutDashboard, TriangleAlert, Undo2 } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { Button, Spinner } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { BOARDS_QUERY_KEY, undoBoardChange } from '../../analytics/api.js';
import { boardChangeOf } from '../../analytics/boardChange.js';
import { t } from '../../i18n/t.js';
import type { AssistantBoardChange } from '../api.js';

export interface BoardChangeCardProps {
  change: AssistantBoardChange;
  /** The newest answer: its board is read again so it shows the change. */
  fresh: boolean;
}

/** What the change did, in the assistant's own words (the panel is not behind the Analytics place's lazy load). */
function changeText(change: AssistantBoardChange): string {
  const { kind, title, n } = boardChangeOf(change);
  switch (kind) {
    case 'made':
      return t('assistant:board.change.made', 'Made the board');
    case 'restoredVersion':
      return t('assistant:board.change.restoredVersion', 'Put an earlier version back');
    case 'period':
      return t('assistant:board.change.period', 'Changed the period');
    case 'added':
      return t('assistant:board.change.added', 'Added “{title}”', { title });
    case 'removed':
      return t('assistant:board.change.removed', 'Took off “{title}”', { title });
    case 'movedOne':
      return t('assistant:board.change.movedOne', 'Moved “{title}”', { title });
    case 'moved':
      return t('assistant:board.change.moved', 'Moved {n} figures', { n: String(n) });
    case 'changedOne':
      return t('assistant:board.change.changedOne', 'Changed “{title}”', { title });
    default:
      return t('assistant:board.change.changed', 'Changed the board');
  }
}

/** One line on what else the change did, beside the sentence. */
function detailOf(change: AssistantBoardChange): string | null {
  const count = change.summary.figures.length;
  if (change.tool === 'make_board') return t('assistant:board.madeDetail', 'Undo removes the board again.');
  if (change.tool === 'add_figure' && count === 1) return t('assistant:board.addedDetail', 'Added 1 figure. Nothing else moved.');
  return null;
}

export function BoardChangeCard({ change, fresh }: BoardChangeCardProps): ReactNode {
  const queryClient = useQueryClient();
  const { pageId } = change;
  useEffect(() => {
    if (!fresh) return;
    void queryClient.invalidateQueries({ queryKey: ['page', pageId] });
    void queryClient.invalidateQueries({ queryKey: ['widget-data', pageId] });
    void queryClient.invalidateQueries({ queryKey: BOARDS_QUERY_KEY });
  }, [fresh, pageId, queryClient]);
  const undo = useMutation({
    mutationFn: () => undoBoardChange(pageId, change.changeId),
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ['page', pageId] });
      await queryClient.invalidateQueries({ queryKey: ['widget-data', pageId] });
      await queryClient.invalidateQueries({ queryKey: BOARDS_QUERY_KEY });
      await queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
    },
  });
  const refused = undo.error instanceof ApiError && undo.error.status === 409;
  const detail = detailOf(change);
  const sentence =
    change.tool === 'make_board'
      ? t('assistant:board.made', 'I made the board “{board}”.', { board: change.title })
      : change.tool === 'add_figure' && change.summary.figures.length === 1
        ? t('assistant:board.added', 'I added “{title}” to {board}.', { title: change.summary.figures[0]?.title ?? '', board: change.title })
        : t('assistant:board.did', '{change} on {board}.', { change: changeText(change), board: change.title });
  return (
    <section aria-label={t('assistant:board.region', 'Change made by Milo')} className="flex flex-col gap-2 rounded-[12px] border border-border bg-surface p-3 leading-[normal]" data-part="board-change">
      <div className="flex items-center gap-1.5 text-[12.5px]">
        <LayoutDashboard aria-hidden="true" className="size-4 text-accent" />
        <b className="text-fg">{t('assistant:board.changed', 'Board changed')}</b>
      </div>
      <p className="text-[13px] text-fg">{sentence}</p>
      {detail === null ? null : <p className="text-[12px] text-fg-muted">{detail}</p>}
      {undo.isSuccess ? (
        <p role="status" className="flex items-center gap-1.5 text-[12.5px] font-semibold text-fg-muted">
          <Check aria-hidden="true" className="size-4" />
          {t('assistant:board.undone', 'Undone')}
        </p>
      ) : refused ? (
        <div role="status" className="flex items-start gap-1.5 rounded-[8px] bg-warn-soft px-2.5 py-2 text-[12.5px] text-fg">
          <TriangleAlert aria-hidden="true" className="mt-px size-4 shrink-0 text-warn" />
          <span>
            {t('assistant:board.refused', 'Undo isn’t possible: the board changed since.')}{' '}
            <Link to={'/analytics' as never} search={{ tab: 'boards', board: change.slug, history: '1' } as never} className="font-semibold text-accent underline">
              {t('assistant:board.openHistory', 'Open history')}
            </Link>
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="secondary" className="gap-1.5" disabled={undo.isPending} onClick={() => undo.mutate()}>
            {undo.isPending ? <Spinner size="sm" /> : <Undo2 aria-hidden="true" className="size-4 rtl:-scale-x-100" />}
            {t('assistant:board.undo', 'Undo')}
          </Button>
          <span className="text-[12px] text-fg-muted">{t('assistant:board.lasts', 'Undo lasts 24 hours')}</span>
          {undo.isError && !refused ? (
            <span role="alert" className="text-[12px] font-semibold text-danger">
              {t('assistant:board.failed', 'Undo did not go through. Try again.')}
            </span>
          ) : null}
        </div>
      )}
    </section>
  );
}

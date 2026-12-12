// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A figure's ⋯ › "Add to a board", for a figure that is on no board yet (the Visitors figures, and any figure drawn
 * outside a board): the boards the person may change, or a new one, then the figure goes at that board's bottom and
 * the board is a click away. Mount it with `useAddToBoard` (the menu item and the dialog), or render it directly.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Check, LayoutDashboard, Plus } from 'lucide-react';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Button, FormDialog, FormDialogBody, FormDialogFooter, FormDialogHeader, Input, Spinner } from '@adminium/ui';

import { t } from '../i18n/t.js';
import { BOARDS_QUERY_KEY, addFigureToBoard, boardsQuery, createBoard, type BoardFigure } from './api.js';

export interface AddToBoardProps {
  figure: BoardFigure;
  onClose: () => void;
}

const NEW = '__new__';

export default function AddToBoard({ figure, onClose }: AddToBoardProps): ReactNode {
  const ids = useId();
  const queryClient = useQueryClient();
  const boards = useQuery(boardsQuery());
  const mine = (boards.data?.boards ?? []).filter((board) => board.canEdit && board.place !== 'overview');
  const canCreate = boards.data?.canCreate === true;
  const [chosen, setChosen] = useState<string>('');
  const [name, setName] = useState('');
  const target = chosen === '' ? (mine[0]?.pageId ?? (canCreate ? NEW : '')) : chosen;
  const add = useMutation({
    mutationFn: async () => {
      const pageId = target === NEW ? (await createBoard(name.trim())).pageId : target;
      return addFigureToBoard(pageId, figure);
    },
    onSuccess: async (placed) => {
      await queryClient.invalidateQueries({ queryKey: BOARDS_QUERY_KEY });
      await queryClient.invalidateQueries({ queryKey: ['page', placed.pageId] });
      await queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
    },
  });
  const ready = target !== '' && (target !== NEW || name.trim() !== '');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready && !add.isPending && !add.isSuccess) add.mutate();
  };
  return (
    <FormDialog open width={480} onOpenChange={(open) => (open || add.isPending ? undefined : onClose())}>
      <form onSubmit={submit} data-testid="add-to-board" className="leading-[normal]">
        <FormDialogHeader icon={<LayoutDashboard />} title={t('analytics.addTo.title', 'Add to a board')} subtitle={figure.title} closeLabel={t('common.close', 'Close')} />
        <FormDialogBody className="flex flex-col gap-2">
          {add.isSuccess ? (
            <p role="status" className="flex items-center gap-2 text-[13.5px] text-fg">
              <Check aria-hidden="true" className="size-4 text-pos" />
              {t('analytics.addTo.done', 'Added at the bottom of the board.')}
              <Link to={'/analytics' as never} search={{ tab: 'boards', board: add.data.slug } as never} className="font-semibold text-accent underline" onClick={onClose}>
                {t('analytics.addTo.open', 'Open the board')}
              </Link>
            </p>
          ) : boards.isPending ? (
            <div className="flex justify-center p-4">
              <Spinner size="sm" />
            </div>
          ) : mine.length === 0 && !canCreate ? (
            <p className="text-[13px] text-fg-muted">{t('analytics.addTo.none', 'There is no board you may change, and you may not make one.')}</p>
          ) : (
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 text-[12.5px] font-bold text-fg-muted">{t('analytics.addTo.which', 'Which board')}</legend>
              {mine.map((board) => (
                <label key={board.pageId} className="flex items-center gap-2.5 rounded-[8px] px-2 py-2 text-[13.5px] hover:bg-surface-2">
                  <input type="radio" name={`${ids}-board`} value={board.pageId} checked={target === board.pageId} onChange={() => setChosen(board.pageId)} className="accent-accent" />
                  <span className="min-w-0 flex-1 truncate font-semibold text-fg">{board.title}</span>
                  <span className="text-[12px] text-fg-muted">{board.figures === 1 ? t('analytics.boards.figure', '1 figure') : t('analytics.boards.figures', '{n} figures', { n: String(board.figures) })}</span>
                </label>
              ))}
              {canCreate ? (
                <label className="flex items-center gap-2.5 rounded-[8px] px-2 py-2 text-[13.5px] hover:bg-surface-2">
                  <input type="radio" name={`${ids}-board`} value={NEW} checked={target === NEW} onChange={() => setChosen(NEW)} className="accent-accent" />
                  <Plus aria-hidden="true" className="size-4 text-fg-muted" />
                  <span className="font-semibold text-fg">{t('analytics.addTo.new', 'A new board')}</span>
                </label>
              ) : null}
              {target === NEW ? (
                <label className="ms-8 flex flex-col gap-1 text-[12.5px] font-bold text-fg-muted">
                  <span>{t('analytics.boards.name', 'Name')}</span>
                  <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} autoFocus />
                </label>
              ) : null}
            </fieldset>
          )}
          {add.isError ? (
            <p role="alert" className="text-[12.5px] font-semibold text-danger">
              {t('analytics.addTo.failed', 'The figure could not be added. Try again.')}
            </p>
          ) : null}
        </FormDialogBody>
        <FormDialogFooter>
          {add.isSuccess ? (
            <Button type="button" onClick={onClose}>
              {t('analytics.addTo.close', 'Done')}
            </Button>
          ) : (
            <>
              <Button type="button" variant="secondary" onClick={onClose} disabled={add.isPending}>
                {t('common.cancel', 'Cancel')}
              </Button>
              <Button type="submit" className="gap-[7px]" disabled={!ready || add.isPending}>
                {add.isPending ? <Spinner size="sm" /> : <LayoutDashboard aria-hidden="true" className="size-4" />}
                {t('analytics.addTo.add', 'Add to board')}
              </Button>
            </>
          )}
        </FormDialogFooter>
      </form>
    </FormDialog>
  );
}

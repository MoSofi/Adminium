// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A board opened in the Analytics place: "Boards › its name", the place's period control and "Compare with" (its
 * figures that follow a period read them), Edit for who may change it, and its menu; then the board itself, drawn as
 * its own address draws it.
 */
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ChartColumn, Copy, ExternalLink, History, LayoutDashboard, Mail, MoreHorizontal, PanelLeft, Pencil, Share2 } from 'lucide-react';
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, IconButton, Spinner } from '@adminium/ui';

import { bootstrapQuery, findPageBySlug } from '../app/bootstrap.js';
import { hrefForPage } from '../app/links.js';
import { t } from '../i18n/t.js';
import { BOARDS_QUERY_KEY, boardsQuery, duplicateBoard, moveBoard } from './api.js';
import { PlaceEmpty } from './PlaceEmpty.js';

const PageBySlugLazy = lazy(async () => ({ default: (await import('../pages/PageRenderer.js')).PageBySlug }));
const BoardHistoryLazy = lazy(() => import('./BoardHistory.js'));
const EmailWeeklyLazy = lazy(() => import('./EmailWeekly.js'));

export interface BoardViewProps {
  slug: string;
  /** The place's period control, drawn in the board's header. */
  period: ReactNode;
  /** Open with its History showing. */
  openHistory?: boolean;
}

const BUTTON = 'h-[34px] gap-[7px] rounded-[10px] px-3 text-[12.5px] font-bold';

export default function BoardView({ slug, period, openHistory = false }: BoardViewProps): ReactNode {
  const { data: bootstrap } = useSuspenseQuery(bootstrapQuery());
  const boards = useQuery(boardsQuery());
  const [history, setHistory] = useState(openHistory);
  const [sharing, setSharing] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: BOARDS_QUERY_KEY });
    await queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
  };
  const move = useMutation({ mutationFn: (place: 'analytics' | null) => moveBoard(board?.pageId ?? '', place), onSettled: refresh });
  const duplicate = useMutation({
    mutationFn: (title: string) => duplicateBoard(board?.pageId ?? '', title),
    onSuccess: async ({ slug: copy }) => {
      await refresh();
      void navigate({ to: '/analytics', search: { tab: 'boards', board: copy } as never });
    },
  });
  const item = findPageBySlug(bootstrap, slug);
  const board = boards.data?.boards.find((one) => one.slug === slug);
  if (item === null || item.board !== true) {
    return (
      <PlaceEmpty testId="analytics-board-gone" icon={<LayoutDashboard />} title={t('analytics.board.gone', 'This board is not there')} body={t('analytics.board.goneBody', 'It was removed, or you may not open it.')}>
        <div className="flex justify-center">
          <Link to="/analytics" search={{ tab: 'boards' } as never} className="text-[13px] font-bold text-accent hover:underline">
            {t('analytics.board.back', 'All boards')}
          </Link>
        </div>
      </PlaceEmpty>
    );
  }
  const title = board?.title ?? t(item.labelKey, item.fallback);
  // A copy is a new board: who may make boards may make one.
  const canDuplicate = boards.data?.canCreate === true && board !== undefined;
  return (
    <div className="flex flex-col gap-3" data-testid="analytics-board" data-board={slug}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <nav aria-label={t('analytics.board.breadcrumb', 'Breadcrumb')} className="flex min-w-0 items-center gap-1.5 text-[13.5px]">
          <Link to="/analytics" search={{ tab: 'boards' } as never} className="font-semibold text-fg-muted hover:text-fg hover:underline">
            {t('analytics.tab.boards', 'Boards')}
          </Link>
          <span aria-hidden="true" className="text-fg-subtle rtl:-scale-x-100">
            ›
          </span>
          <span aria-current="page" className="truncate font-bold text-fg">
            {title}
          </span>
        </nav>
        <span className="grow" />
        {period}
        {board === undefined ? null : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" className={BUTTON} data-part="board-share">
                <Share2 aria-hidden="true" className="size-4" />
                {t('analytics.board.shareButton', 'Share')}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[220px]">
              <DropdownMenuItem onSelect={() => setSharing(true)}>
                <Mail aria-hidden="true" />
                {t('analytics.email.title', 'Email this weekly')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {board?.canEdit === true ? (
          <Button asChild variant="secondary" className={BUTTON}>
            <Link to={hrefForPage(slug) as never} search={{ edit: 'board' } as never} data-part="board-edit">
              <Pencil aria-hidden="true" className="size-4" />
              {t('analytics.board.edit', 'Edit')}
            </Link>
          </Button>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton size="md" variant="bordered" label={t('analytics.board.menu', 'Board menu')}>
              <MoreHorizontal aria-hidden="true" className="size-4" />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[220px]">
            {board?.canEdit === true ? (
              <DropdownMenuItem onSelect={() => void navigate({ to: hrefForPage(slug) as never, search: { edit: 'board' } as never })}>
                <Pencil aria-hidden="true" />
                {t('analytics.board.edit', 'Edit')}
              </DropdownMenuItem>
            ) : null}
            {board === undefined ? null : (
              <DropdownMenuItem onSelect={() => setHistory(true)}>
                <History aria-hidden="true" />
                {t('analytics.boards.history', 'History')}
              </DropdownMenuItem>
            )}
            {board === undefined ? null : (
              <DropdownMenuItem onSelect={() => setSharing(true)}>
                <Share2 aria-hidden="true" />
                {t('analytics.board.share', 'Share…')}
              </DropdownMenuItem>
            )}
            {board?.canMove === true ? (
              <DropdownMenuItem onSelect={() => move.mutate(board.place === null ? 'analytics' : null)}>
                {board.place === null ? <ChartColumn aria-hidden="true" /> : <PanelLeft aria-hidden="true" className="rtl:-scale-x-100" />}
                {board.place === null ? t('analytics.boards.toAnalytics', 'Move to Analytics') : t('analytics.boards.toPages', 'Move to Pages')}
              </DropdownMenuItem>
            ) : null}
            {canDuplicate ? (
              <DropdownMenuItem onSelect={() => duplicate.mutate(t('analytics.board.copyName', '{name} (copy)', { name: title }).slice(0, 120))}>
                <Copy aria-hidden="true" />
                {t('analytics.board.duplicate', 'Duplicate')}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem asChild>
              <Link to={hrefForPage(slug) as never}>
                <ExternalLink aria-hidden="true" />
                {t('analytics.board.asPage', 'Open as a page')}
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {/* The board as its own address draws it, without a second page padding. */}
      <div className="[--main-pad:0px]">
        <Suspense
          fallback={
            <div className="flex justify-center p-10">
              <Spinner size="md" />
            </div>
          }
        >
          <PageBySlugLazy slug={slug} />
        </Suspense>
      </div>
      {history && board !== undefined ? (
        <Suspense fallback={null}>
          <BoardHistoryLazy pageId={board.pageId} title={title} onClose={() => setHistory(false)} />
        </Suspense>
      ) : null}
      {sharing && board !== undefined ? (
        <Suspense fallback={null}>
          <EmailWeeklyLazy board={{ pageId: board.pageId, title }} onClose={() => setSharing(false)} />
        </Suspense>
      ) : null}
    </div>
  );
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A board opened in the Analytics place: "Boards › its name", the place's period control and "Compare with" (its
 * figures that follow a period read them), Edit for who may change it, and its menu; then the board itself, drawn as
 * its own address draws it.
 */
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ExternalLink, History, LayoutDashboard, MoreHorizontal, Pencil } from 'lucide-react';
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, IconButton, Spinner } from '@adminium/ui';

import { bootstrapQuery, findPageBySlug } from '../app/bootstrap.js';
import { hrefForPage } from '../app/links.js';
import { t } from '../i18n/t.js';
import { boardsQuery } from './api.js';
import { PlaceEmpty } from './PlaceEmpty.js';

const PageBySlugLazy = lazy(async () => ({ default: (await import('../pages/PageRenderer.js')).PageBySlug }));
const BoardHistoryLazy = lazy(() => import('./BoardHistory.js'));

export interface BoardViewProps {
  slug: string;
  /** The place's period control, drawn in the board's header. */
  period: ReactNode;
}

const BUTTON = 'h-[34px] gap-[7px] rounded-[10px] px-3 text-[12.5px] font-bold';

export default function BoardView({ slug, period }: BoardViewProps): ReactNode {
  const { data: bootstrap } = useSuspenseQuery(bootstrapQuery());
  const boards = useQuery(boardsQuery());
  const [history, setHistory] = useState(false);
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
            <DropdownMenuItem asChild>
              <Link to={hrefForPage(slug) as never}>
                <ExternalLink aria-hidden="true" />
                {t('analytics.board.asPage', 'Open as a page')}
              </Link>
            </DropdownMenuItem>
            {board === undefined ? null : (
              <DropdownMenuItem onSelect={() => setHistory(true)}>
                <History aria-hidden="true" />
                {t('analytics.boards.history', 'History')}
              </DropdownMenuItem>
            )}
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
    </div>
  );
}

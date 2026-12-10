// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Analytics place's Boards: every board (a dashboard page) this person may open.
 *
 * - All / Made here / From apps; how many there are; "New board" for who may make pages, which names the board and
 *   opens the dashboard builder on it (no second builder).
 * - Each board a card: its name, how many figures, when it was last changed and by whom, where it shows in the rail
 *   (Analytics or Pages) and where it came from. Its ⋯ menu: Open, Edit in the builder, and moving it between the
 *   place and Pages for who may (an app's board stays where its app puts it).
 * - None yet: one sentence and the one button.
 */
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ChartColumn, ExternalLink, History, LayoutDashboard, MoreHorizontal, Package, PanelLeft, Pencil, Plus, UserRound } from 'lucide-react';
import { lazy, Suspense, useState, type FormEvent, type ReactNode } from 'react';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  FormDialog,
  FormDialogBody,
  FormDialogFooter,
  FormDialogHeader,
  FormField,
  IconButton,
  Input,
  Spinner,
  cn,
} from '@adminium/ui';

import { appSectionsOf, bootstrapQuery } from '../app/bootstrap.js';
import { hrefForPage } from '../app/links.js';
import { getI18nInstance, t } from '../i18n/t.js';
import { BOARDS_QUERY_KEY, boardsQuery, createBoard, moveBoard, type BoardSummary } from './api.js';
import { PlaceEmpty } from './PlaceEmpty.js';

const BoardHistoryLazy = lazy(() => import('./BoardHistory.js'));

export type BoardsFilter = 'all' | 'here' | 'apps';

export interface BoardsProps {
  /** "Now", for tests and stories; the clock otherwise. */
  now?: number | undefined;
}

function locale(): string {
  return getI18nInstance()?.language ?? 'en-US';
}

/** "2 hours ago", "yesterday", "28 Nov". */
export function whenText(at: number, now: number, lang: string): string {
  const minutes = Math.round((now - at) / 60_000);
  const relative = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  if (minutes < 1) return relative.format(0, 'minute');
  if (minutes < 60) return relative.format(-minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (hours < 24) return relative.format(-hours, 'hour');
  const days = Math.round(hours / 24);
  if (days < 2) return relative.format(-1, 'day');
  const sameYear = new Date(at).getUTCFullYear() === new Date(now).getUTCFullYear();
  return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) }).format(at);
}

/** The card's line under its name: how many figures, and its last change or where it came from. */
export function boardLine(board: BoardSummary, appName: string | null, now: number, lang: string): string {
  const figures = board.figures === 1 ? t('analytics.boards.figure', '1 figure') : t('analytics.boards.figures', '{n} figures', { n: String(board.figures) });
  const after =
    board.appKey !== null
      ? t('analytics.boards.fromApp', 'From the {app} app', { app: appName ?? board.appKey })
      : board.place === 'overview'
        ? t('analytics.boards.savedFromOverview', 'Saved from Overview on {date}', {
            date: new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(board.createdAt),
          })
        : board.editedBy === null
          ? t('analytics.boards.edited', 'Edited {when}', { when: whenText(board.updatedAt, now, lang) })
          : t('analytics.boards.editedBy', 'Edited {when} by {name}', { when: whenText(board.updatedAt, now, lang), name: board.editedBy });
  return `${figures} · ${after}`;
}

const CHIP = 'inline-flex items-center gap-1 rounded-full bg-surface-3 px-2 py-[3px] text-[11px] font-semibold text-fg-muted [&_svg]:size-3';

/** The decorative miniature at the top of a card: three counts and a few bars. */
function Thumb({ seed }: { seed: string }): ReactNode {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const bars = Array.from({ length: 6 }, (_, n) => 30 + ((hash >> (n * 4)) % 60));
  return (
    <div aria-hidden="true" className="grid h-[92px] grid-cols-3 grid-rows-[22px_1fr] gap-1.5 rounded-t-[14px] border-b border-border bg-surface-2 p-3">
      <span className="rounded-[6px] bg-surface" />
      <span className="rounded-[6px] bg-surface" />
      <span className="rounded-[6px] bg-surface" />
      <span className="col-span-3 flex items-end gap-1.5 rounded-[6px] bg-surface px-2 pb-1.5 pt-2">
        {bars.map((height, n) => (
          <i key={n} className={cn('flex-1 rounded-t-[3px] bg-accent-soft-solid', HEIGHTS[Math.min(HEIGHTS.length - 1, Math.floor(height / 10))])} />
        ))}
      </span>
    </div>
  );
}

/** Bar heights as classes (no inline styles): a tenth at a time. */
const HEIGHTS = ['h-[10%]', 'h-[20%]', 'h-[30%]', 'h-[40%]', 'h-[50%]', 'h-[60%]', 'h-[70%]', 'h-[80%]', 'h-[90%]', 'h-full'];

function BoardCard({ board, appName, now, onMove, onHistory }: { board: BoardSummary; appName: string | null; now: number; onMove: (place: 'analytics' | null) => void; onHistory: () => void }): ReactNode {
  const navigate = useNavigate();
  const inPlace = board.place !== null;
  return (
    <article className="flex flex-col overflow-hidden rounded-[14px] border border-border bg-surface" data-board={board.slug}>
      <Thumb seed={board.pageId} />
      <div className="flex flex-col gap-1.5 px-3.5 pb-3.5 pt-3">
        <div className="flex items-center gap-2">
          <h3 className="min-w-0 flex-1 truncate text-[14px] font-bold text-fg">
            <Link to="/analytics" search={{ tab: 'boards', board: board.slug } as never} className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
              {board.title}
            </Link>
          </h3>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton size="sm" label={t('analytics.boards.more', '{name}: more', { name: board.title })}>
                <MoreHorizontal aria-hidden="true" className="size-4" />
              </IconButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[200px]">
              <DropdownMenuItem onSelect={() => void navigate({ to: '/analytics', search: { tab: 'boards', board: board.slug } as never })}>
                <ExternalLink aria-hidden="true" />
                {t('analytics.boards.open', 'Open')}
              </DropdownMenuItem>
              {board.canEdit ? (
                <DropdownMenuItem onSelect={() => void navigate({ to: hrefForPage(board.slug) as never, search: { edit: 'board' } as never })}>
                  <Pencil aria-hidden="true" />
                  {t('analytics.boards.edit', 'Edit in the builder')}
                </DropdownMenuItem>
              ) : null}
              {board.canMove ? (
                <DropdownMenuItem onSelect={() => onMove(inPlace ? null : 'analytics')}>
                  {inPlace ? <PanelLeft aria-hidden="true" className="rtl:-scale-x-100" /> : <ChartColumn aria-hidden="true" />}
                  {inPlace ? t('analytics.boards.toPages', 'Move to Pages') : t('analytics.boards.toAnalytics', 'Move to Analytics')}
                </DropdownMenuItem>
              ) : null}
              {!board.canEdit ? null : (
                <DropdownMenuItem onSelect={onHistory}>
                  <History aria-hidden="true" />
                  {t('analytics.boards.history', 'History')}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <p className="text-[12.5px] text-fg-muted" data-part="board-line">
          {boardLine(board, appName, now, locale())}
        </p>
        <div className="flex flex-wrap gap-1.5">
          <span className={CHIP} data-part="board-place">
            {inPlace ? <ChartColumn aria-hidden="true" /> : <PanelLeft aria-hidden="true" className="rtl:-scale-x-100" />}
            {inPlace ? t('analytics.boards.inAnalytics', 'Analytics') : t('analytics.boards.inPages', 'Pages')}
          </span>
          <span className={CHIP} data-part="board-origin">
            {board.appKey === null ? <UserRound aria-hidden="true" /> : <Package aria-hidden="true" />}
            {board.appKey === null ? t('analytics.boards.madeHere', 'Made here') : t('analytics.boards.fromApps', 'From apps')}
          </span>
        </div>
      </div>
    </article>
  );
}

/** "New board": its name, then the builder. */
function NewBoard({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }): ReactNode {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const make = useMutation({
    mutationFn: () => createBoard(title.trim()),
    onSuccess: async ({ slug }) => {
      await queryClient.invalidateQueries({ queryKey: BOARDS_QUERY_KEY });
      onOpenChange(false);
      void navigate({ to: hrefForPage(slug) as never, search: { edit: 'board' } as never });
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (title.trim() !== '') make.mutate();
  };
  return (
    <FormDialog open={open} onOpenChange={(next) => (make.isPending ? undefined : onOpenChange(next))} width={440}>
      <form onSubmit={submit} data-testid="analytics-new-board">
        <FormDialogHeader icon={<LayoutDashboard />} title={t('analytics.boards.new', 'New board')} subtitle={t('analytics.boards.newNote', 'It opens in the builder, kept in Analytics.')} closeLabel={t('common.close', 'Close')} />
        <FormDialogBody className="flex flex-col gap-3">
          <FormField label={t('analytics.boards.name', 'Name')}>
            <Input value={title} maxLength={120} autoFocus onChange={(event) => setTitle(event.target.value)} />
          </FormField>
          {make.isError ? (
            <p role="alert" className="text-[12.5px] font-semibold text-danger">
              {t('analytics.boards.newFailed', 'The board could not be made. Try again.')}
            </p>
          ) : null}
        </FormDialogBody>
        <FormDialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={make.isPending}>
            {t('common.cancel', 'Cancel')}
          </Button>
          <Button type="submit" disabled={title.trim() === '' || make.isPending} className="gap-[7px]">
            {make.isPending ? <Spinner size="sm" /> : null}
            {t('analytics.boards.make', 'Make board')}
          </Button>
        </FormDialogFooter>
      </form>
    </FormDialog>
  );
}

export default function Boards({ now: nowProp }: BoardsProps): ReactNode {
  const { data: bootstrap } = useSuspenseQuery(bootstrapQuery());
  const queryClient = useQueryClient();
  const boards = useQuery(boardsQuery());
  const [filter, setFilter] = useState<BoardsFilter>('all');
  const [making, setMaking] = useState(false);
  const [history, setHistory] = useState<BoardSummary | null>(null);
  const move = useMutation({
    mutationFn: ({ pageId, place }: { pageId: string; place: 'analytics' | null }) => moveBoard(pageId, place),
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: BOARDS_QUERY_KEY });
      await queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
    },
  });
  const now = nowProp ?? Date.now();
  const appNames = new Map(appSectionsOf(bootstrap).map((section) => [section.appKey, section.label]));

  if (boards.isPending) {
    return (
      <div className="flex justify-center p-10">
        <Spinner size="md" />
      </div>
    );
  }
  const all = boards.data?.boards ?? [];
  const canCreate = boards.data?.canCreate === true;
  const newBoard = canCreate ? (
    <Button className="gap-[7px]" onClick={() => setMaking(true)} data-part="new-board">
      <Plus aria-hidden="true" className="size-4" />
      {t('analytics.boards.new', 'New board')}
    </Button>
  ) : null;

  if (all.length === 0) {
    return (
      <>
        <PlaceEmpty
          testId="analytics-boards-empty"
          icon={<LayoutDashboard />}
          title={t('analytics.boards.none', 'No boards yet')}
          body={t('analytics.boards.noneBody', 'A board is a page of figures you choose. Make one in the builder, or edit the Overview and it is saved as your first board.')}
        >
          {newBoard === null ? null : <div className="flex justify-center">{newBoard}</div>}
        </PlaceEmpty>
        <NewBoard open={making} onOpenChange={setMaking} />
      </>
    );
  }

  const shown = all.filter((board) => (filter === 'all' ? true : filter === 'here' ? board.appKey === null : board.appKey !== null));
  const filters: { id: BoardsFilter; label: string }[] = [
    { id: 'all', label: t('analytics.boards.all', 'All') },
    { id: 'here', label: t('analytics.boards.madeHere', 'Made here') },
    { id: 'apps', label: t('analytics.boards.fromApps', 'From apps') },
  ];
  return (
    <div className="flex flex-col gap-3" data-testid="analytics-boards">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div role="group" aria-label={t('analytics.boards.show', 'Show')} className="inline-flex rounded-[10px] border border-border-strong bg-surface p-0.5">
          {filters.map((one) => (
            <button
              key={one.id}
              type="button"
              aria-pressed={filter === one.id}
              onClick={() => setFilter(one.id)}
              className="rounded-[8px] px-3 py-1.5 text-[12.5px] font-semibold text-fg-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-pressed:bg-accent-soft-solid aria-pressed:text-accent"
            >
              {one.label}
            </button>
          ))}
        </div>
        <span className="text-[12.5px] text-fg-muted" data-part="boards-count">
          {all.length === 1 ? t('analytics.boards.countOne', '1 board you may open') : t('analytics.boards.count', '{n} boards you may open', { n: String(all.length) })}
        </span>
        <span className="grow" />
        {newBoard}
      </div>
      <p className="-mt-1 text-[12.5px] text-fg-muted">{t('analytics.boards.note', 'A board is a dashboard page. It shows in one place in the rail: Analytics or Pages.')}</p>
      {move.isError ? (
        <p role="alert" className="text-[12.5px] font-semibold text-danger">
          {t('analytics.boards.moveFailed', 'The board could not be moved. Try again.')}
        </p>
      ) : null}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((board) => (
          <BoardCard
            key={board.pageId}
            board={board}
            appName={board.appKey === null ? null : (appNames.get(board.appKey) ?? null)}
            now={now}
            onMove={(place) => move.mutate({ pageId: board.pageId, place })}
            onHistory={() => setHistory(board)}
          />
        ))}
      </div>
      <NewBoard open={making} onOpenChange={setMaking} />
      {history === null ? null : (
        <Suspense fallback={null}>
          <BoardHistoryLazy pageId={history.pageId} title={history.title} onClose={() => setHistory(null)} now={nowProp} />
        </Suspense>
      )}
    </div>
  );
}

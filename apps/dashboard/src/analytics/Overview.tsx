// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Analytics place's Overview: one board per database, drawn for this person.
 *
 * - Until someone edits it, the board is the automatic one the server draws from the database's tables (its counts,
 *   its monthly line, its breakdown). "Edit board" saves it as a board of its own first, then opens it to change.
 * - Its figures over the table the monthly line is dated by follow the place's period; a figure with a window of its
 *   own keeps it and says so with a chip ("Last 12 months (fixed)"), and the place's note counts how many follow.
 * - Who may see visitors gets the visitor card too (four figures, one card), while visitors can reach the server and
 *   counting is on. Counting off says so: with the link to turn it on for who looks after privacy, and whom to ask
 *   for everyone else. The day counting starts says that too, never four zeros.
 * - A figure over a table this person reads only some rows of is left out, and the board says so once.
 */
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowRight, ChevronDown, CircleCheck, Database, EyeOff, Lock, Pencil, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useEffect, useMemo, type ReactNode } from 'react';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioDotItem,
  DropdownMenuRadioGroup,
  DropdownMenuTrigger,
  Spinner,
  buttonVariants,
  cn,
} from '@adminium/ui';
import { PageDashboard, type FigureFile, type WidgetDataState } from '@adminium/widgets';
import type { PageEnvelope } from '@adminium/engine/config';

import { extractBindings } from '../api/pageDocument.js';
import { pageQuery } from '../api/pages.js';
import { useDashboardData } from '../api/widgetData.js';
import { bootstrapQuery, holdsSystemAction } from '../app/bootstrap.js';
import { hrefForPage } from '../app/links.js';
import { t } from '../i18n/t.js';
import { usePlaceFigures } from './placeFigures.js';
import { OVERVIEW_QUERY_ROOT, overviewQuery, placeQuery, saveOverview, type AnalyticsPlaceFacts, type OverviewFacts } from './api.js';
import { appliesOf, figureWindowOf, layoutOf, withItems, withVisitorTiles, withoutVisitorFigures, type LayoutItem } from './overviewBoard.js';
import { CONTROL } from './PeriodControl.js';
import { todayIn, type Compare } from './period.js';
import { downloadFigureExcel } from './figureFile.js';
import { PlaceEmpty } from './PlaceEmpty.js';

export interface OverviewProps {
  period: string;
  compare: Compare;
  /** The database asked for (the address's, else the one this person last looked at). */
  connection: string | undefined;
  onConnection: (connectionId: string) => void;
}

const CONNECTION_KEY = 'adminium.analytics.connection';

/** The database this person last looked at here, remembered on this device. */
export function rememberedConnection(): string | undefined {
  try {
    return globalThis.localStorage?.getItem(CONNECTION_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

function remember(connectionId: string): void {
  try {
    globalThis.localStorage?.setItem(CONNECTION_KEY, connectionId);
  } catch {
    // A browser that keeps nothing: the selector starts at the first database each time.
  }
}

/** The chip on a figure that keeps a window of its own. */
export function fixedChipText(item: Pick<LayoutItem, 'config'>): string | null {
  const window = figureWindowOf(item);
  if (window.kind === 'all-time') return t('analytics.overview.allTime', 'All time (fixed)');
  if (window.kind !== 'fixed') return null;
  const n = String(window.last);
  if (window.unit === 'month') return t('analytics.overview.fixedMonths', 'Last {n} months (fixed)', { n });
  if (window.unit === 'day') return t('analytics.overview.fixedDays', 'Last {n} days (fixed)', { n });
  return t('analytics.overview.fixedOwn', 'Its own period (fixed)');
}

function FixedChip({ text }: { text: string }): ReactNode {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-surface-3 px-2 py-[3px] text-[11px] font-semibold leading-[normal] text-fg-muted" data-part="fixed-chip">
      <Lock aria-hidden="true" className="size-3" />
      {text}
    </span>
  );
}

function Loading(): ReactNode {
  return (
    <div className="flex justify-center p-10">
      <Spinner size="md" />
    </div>
  );
}

/** A one-line note above the figures: day one, or figures left out. */
function Note({ icon, children, tone = 'muted', testId }: { icon: ReactNode; children: ReactNode; tone?: 'info' | 'muted'; testId: string }): ReactNode {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-[12px] border px-3.5 py-3 text-[13px] leading-[1.5] [&>svg]:size-4 [&>svg]:shrink-0',
        tone === 'info' ? 'border-accent-soft bg-accent-soft text-fg [&>svg]:text-accent' : 'border-border bg-surface-2 text-fg-muted',
      )}
      data-testid={testId}
    >
      {icon}
      {children}
    </div>
  );
}

/** Counting is off: the visitor card's place. The link to turn it on only for who may. */
function CountingOff({ canTurnOn }: { canTurnOn: boolean }): ReactNode {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-dashed border-border-strong bg-surface px-4 py-3.5" data-testid="analytics-counting-off">
      <EyeOff aria-hidden="true" className="size-5 shrink-0 text-fg-muted" />
      <div className="min-w-0 flex-1 text-[13px] leading-[1.5]">
        <b className="font-bold text-fg">{t('analytics.overview.off.title', 'Counting is off.')}</b>
        <p className="text-fg-muted">
          {canTurnOn
            ? t('analytics.overview.off.none', 'Nothing about visitors is counted on this server.')
            : t('analytics.overview.off.ask', 'Ask the people who look after privacy to turn it on.')}
        </p>
      </div>
      {canTurnOn ? (
        <Link to="/studio/privacy" search={{ tab: 'counting' } as never} className={cn(buttonVariants({ variant: 'secondary' }), 'gap-[7px]')}>
          <SlidersHorizontal aria-hidden="true" className="size-4" />
          {t('analytics.overview.off.turnOn', 'Turn on in Tracking')}
        </Link>
      ) : null}
    </div>
  );
}

function ConnectionMenu({ facts, onConnection }: { facts: OverviewFacts; onConnection: (id: string) => void }): ReactNode {
  const current = facts.connections.find((one) => one.id === facts.connectionId);
  if (current === undefined) return null;
  const name = (one: { name: string; engine: string }) => `${one.name} · ${engineName(one.engine)}`;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(CONTROL, 'gap-2')} data-part="connection-button">
        <span className="text-fg-muted">{t('analytics.overview.connection', 'Connection')}</span>
        <Database aria-hidden="true" />
        <b className="max-w-[260px] truncate font-bold">{name(current)}</b>
        <ChevronDown aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[280px] rounded-[12px] p-1.5">
        <DropdownMenuLabel>{t('analytics.overview.connection', 'Connection')}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={current.id} onValueChange={onConnection}>
          {facts.connections.map((one) => (
            <DropdownMenuRadioDotItem key={one.id} value={one.id}>
              {name(one)}
            </DropdownMenuRadioDotItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function engineName(engine: string): string {
  switch (engine) {
    case 'postgres':
    case 'postgresql':
      return 'PostgreSQL';
    case 'mysql':
      return 'MySQL';
    case 'mariadb':
      return 'MariaDB';
    case 'sqlite':
      return 'SQLite';
    default:
      return engine;
  }
}

/** The board's figures, read in one batch with the place's period. */
function Board({ page, period, compare }: { page: PageEnvelope; period: string; compare: Compare }): ReactNode {
  const params = useMemo(() => ({ period, compare }), [period, compare]);
  const dashboard = useDashboardData(page, params);
  const { requests, invalid, tooNew } = useMemo(() => extractBindings(page), [page]);
  const states = useMemo(() => {
    const record: Record<string, WidgetDataState> = {};
    for (const instanceId of [...requests.map((request) => request.instanceId), ...invalid.keys(), ...tooNew]) {
      const state = dashboard.stateFor(instanceId);
      if (state !== null) record[instanceId] = state;
    }
    return record;
  }, [dashboard, requests, invalid, tooNew]);
  const layout = (page.config as { layout: Parameters<typeof PageDashboard>[0]['layout'] }).layout;
  return (
    <PageDashboard
      layout={layout}
      states={states}
      decorate={(item) => {
        const text = fixedChipText(item);
        const chip = text === null ? undefined : <FixedChip text={text} />;
        if (item.widget !== 'visitor-tiles') return { ...(chip === undefined ? {} : { chip }), onExcel: excel };
        return {
          onExcel: excel,
          chip: (
            <Link
              to="/analytics"
              search={((prev: Record<string, unknown>) => ({ ...prev, tab: 'visitors' })) as never}
              className="inline-flex items-center gap-1 text-[12px] font-bold text-accent hover:underline"
              data-part="all-visitors"
            >
              {t('analytics.overview.allVisitors', 'All visitors')}
              <ArrowRight aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />
            </Link>
          ),
        };
      }}
    />
  );
}

/** A figure's ⋯ › Download › Excel: written by the server. */
function excel(file: FigureFile): void {
  downloadFigureExcel(file).catch((error: unknown) => console.warn('[analytics] Excel download failed', error));
}

/** Counting began today, in the business's zone: the day nobody has come yet. */
function countingStartedToday(facts: AnalyticsPlaceFacts | undefined): boolean {
  const since = facts?.counting?.since ?? null;
  if (facts?.counting?.on !== true || since === null) return false;
  return todayIn(facts.zone, new Date(since)) === todayIn(facts.zone);
}

export default function Overview({ period, compare, connection, onConnection }: OverviewProps): ReactNode {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: bootstrap } = useSuspenseQuery(bootstrapQuery());
  const place = useQuery(placeQuery());
  const overview = useQuery(overviewQuery(connection ?? rememberedConnection()));
  const facts = overview.data;
  const saved = useQuery({ ...pageQuery(facts?.saved?.pageId ?? ''), enabled: facts?.saved != null });
  const figures = usePlaceFigures();

  const seesVisitors = holdsSystemAction(bootstrap, 'analytics.view');
  const placeFacts = place.data;
  const counting = placeFacts?.counting ?? null;
  const looksAfterPrivacy = holdsSystemAction(bootstrap, 'privacy.manage');
  const visitorsCome = seesVisitors && placeFacts?.reach === 'reachable';
  const showTiles = visitorsCome && counting?.on === true;

  const board = useMemo<PageEnvelope | null>(() => {
    // The automatic board's figures are read under an id of the database's own: another database's board is another batch.
    const base =
      facts?.saved != null
        ? saved.data?.status === 'ok'
          ? saved.data.page
          : null
        : facts?.board == null || facts.connectionId === null
          ? null
          : ({ ...facts.board, id: `page_overview_${facts.connectionId}` } as PageEnvelope);
    if (base === null || facts?.connectionId == null) return null;
    const items = layoutOf(base);
    if (!showTiles) return withItems(base, withoutVisitorFigures(items));
    const subtitle = [
      t('analytics.overview.visitorsWhere', 'Your site and shop'),
      compare === 'year' ? t('analytics.overview.vsYear', 'vs the same period last year') : compare === 'prior' ? t('analytics.overview.vsPrior', 'vs the period before') : null,
    ]
      .filter((part) => part !== null)
      .join(' · ');
    return withItems(base, withVisitorTiles(items, { connectionId: facts.connectionId, title: t('analytics.overview.visitorsTitle', 'Visitors'), subtitle }));
  }, [facts, saved.data, showTiles, compare]);

  // The place's note counts this board's figures.
  const applies = useMemo(() => (board === null ? null : appliesOf(layoutOf(board))), [board]);
  const setApplies = figures?.setApplies;
  const shown = applies?.n;
  const all = applies?.m;
  useEffect(() => {
    setApplies?.(shown === undefined || all === undefined ? null : { n: shown, m: all });
    return () => setApplies?.(null);
  }, [setApplies, shown, all]);

  const save = useMutation({
    mutationFn: async () => {
      if (facts?.saved != null) return { slug: facts.saved.slug };
      if (facts?.board == null || facts.connectionId === null) throw new Error('Nothing to save.');
      const items = board === null ? layoutOf(facts.board) : layoutOf(board);
      const layout = { ...((facts.board.config as { layout?: Record<string, unknown> }).layout ?? { version: 1 }), items };
      return saveOverview({ connectionId: facts.connectionId, title: t('analytics.tab.overview', 'Overview'), layout });
    },
    onSuccess: async ({ slug }) => {
      await queryClient.invalidateQueries({ queryKey: OVERVIEW_QUERY_ROOT });
      // Opened to be changed: the edit that saved it goes on in the builder.
      void navigate({ to: hrefForPage(slug) as never, search: { edit: 'board' } as never });
    },
  });

  // The place's facts first: whether the visitor card is drawn decides what the one batch asks.
  if (overview.isPending || place.isPending) return <Loading />;
  if (facts === undefined || facts.connectionId === null) {
    return (
      <PlaceEmpty
        testId="analytics-overview-empty"
        icon={<Database />}
        title={t('analytics.overview.nothing.title', 'No figures to show yet')}
        body={t('analytics.overview.nothing.body', 'Once a database with tables you can read is connected, its figures show here.')}
      />
    );
  }
  const pick = (id: string) => {
    remember(id);
    onConnection(id);
  };

  return (
    <div className="flex flex-col gap-4" data-testid="analytics-overview">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <ConnectionMenu facts={facts} onConnection={pick} />
        <span className="text-[12.5px] text-fg-muted">
          {facts.saved != null ? t('analytics.overview.savedNote', 'Saved as a board') : t('analytics.overview.automatic', 'An automatic board from your tables')}
        </span>
        <span className="grow" />
        {facts.canSave && board !== null ? (
          <>
            {facts.saved == null ? <span className="text-[12.5px] text-fg-muted">{t('analytics.overview.firstEdit', 'Your first edit saves it as a board')}</span> : null}
            <Button variant="secondary" className="gap-[7px]" onClick={() => save.mutate()} disabled={save.isPending} data-part="edit-board">
              {save.isPending ? <Spinner size="sm" /> : <Pencil aria-hidden="true" className="size-4" />}
              {t('analytics.overview.edit', 'Edit board')}
            </Button>
          </>
        ) : null}
      </div>
      {save.isError ? (
        <p role="alert" className="text-[12.5px] font-semibold text-danger">
          {t('analytics.overview.saveFailed', 'The board could not be saved. Try again.')}
        </p>
      ) : null}
      {visitorsCome && countingStartedToday(placeFacts) ? (
        <Note tone="info" icon={<Sparkles aria-hidden="true" />} testId="analytics-day-one">
          <span className="min-w-0 flex-1">
            <b className="font-bold">{t('analytics.overview.dayOne.title', 'Counting started today.')}</b>{' '}
            {t('analytics.overview.dayOne.body', 'Visits show here as people open your site and shop.')}{' '}
            <Link to="/studio/privacy" search={{ tab: 'websites' } as never} className="font-bold text-accent hover:underline">
              {t('analytics.overview.dayOne.link', 'Your public pages')}
            </Link>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-pos-soft-solid px-2 py-[3px] text-[11px] font-semibold text-pos">
            <CircleCheck aria-hidden="true" className="size-3" />
            {t('analytics.overview.reachable', 'Visitors can reach this server')}
          </span>
        </Note>
      ) : null}
      {facts.heldToRows ? (
        <Note icon={<EyeOff aria-hidden="true" />} testId="analytics-held-to-rows">
          <span>{t('analytics.overview.held', 'Some figures are hidden because you can read only some rows.')}</span>
        </Note>
      ) : null}
      {board === null ? (
        facts.saved != null && saved.isPending ? (
          <Loading />
        ) : (
          <PlaceEmpty
            testId="analytics-overview-none"
            icon={<Database />}
            title={t('analytics.overview.none.title', 'Nothing to count here yet')}
            body={t('analytics.overview.none.body', 'This database has no table with dates to draw figures from. Boards you make show in the Boards tab.')}
          />
        )
      ) : (
        <Board page={board} period={period} compare={compare} />
      )}
      {(seesVisitors || looksAfterPrivacy) && placeFacts?.reach === 'reachable' && counting?.on === false ? <CountingOff canTurnOn={looksAfterPrivacy} /> : null}
    </div>
  );
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Analytics › Visitors, as its comp draws it (`Analytics Place.dc.html`,
 * frames F5, F6, F6·2 and F11): fed by props, so a story or a test draws any
 * state without a server.
 *
 * Top to bottom, always in this order: where (everywhere public, or one
 * place) and what is counted; the four tiles; views and visitors over time;
 * "What they look at" (top pages, the counted rows, forms, funnels); "Where
 * they come from" (sources, campaigns); "Breakdowns", one card per measure
 * that is on. Every section that counts from a later day says "since …" in
 * the same pattern, and every estimate says "About" with a ⓘ that says why.
 *
 * Narrower than 768 px (its own width, not the window's) it is one column: tiles two by two, and every
 * breakdown after the first folded under one button.
 */
import { Link } from '@tanstack/react-router';
import { CalendarClock, ChevronDown, Filter, Globe, GlobeLock, Info, Minus, Monitor, MoreHorizontal, Radar, Table2, TrendingDown, TrendingUp } from 'lucide-react';
import { Suspense, createContext, lazy, useContext, useId, useState, type ReactNode } from 'react';
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger, Popover, PopoverContent, PopoverTrigger, Skeleton } from '@adminium/ui';

import { useCommonWords } from '../../i18n/commonWords.js';
import { t } from '../../i18n/t.js';
import { useAddToBoard } from '../addToBoardMenu.js';
import { boardFigureOf, pagesKind, type VisitorsAsk } from './boardFigures.js';
import { ChartTable, LineChart, Sparkline, type Series } from './charts.js';
import { formatChange, formatCount, formatDay, formatShare } from './format.js';
import { BREAKDOWN_CARDS, isFew, type Breakdown, type CampaignRow, type Change, type FormRow, type Row, type Tile, type VisitorsModel, type Where } from './model.js';
import type { Compare, DayRange } from './period.js';
import type { ReachState } from './visitorsApi.js';
import { breakdownSub, breakdownTitle, measureWord, sourceKindWord, valueWord } from './words.js';

/** The Pages add-on's funnels (`/add-ons/pages/pages/funnels`), where steps from a page to a sent form are counted. */
export const FUNNELS_ADDRESS = { key: 'pages', _splat: 'pages/funnels' };
/** Where "How to move to a server" leads. */
export const SELF_HOSTING_DOCS = 'https://docs.adminium.dev/self-hosting/';

export interface WhereOption {
  /** An install's id; null for everywhere public. */
  id: string | null;
  label: string;
}

export type VisitorsState =
  | { kind: 'loading' }
  | { kind: 'error'; retry: () => void }
  | { kind: 'no-reach'; reach: ReachState }
  | { kind: 'off' }
  | { kind: 'ready'; model: VisitorsModel; range: DayRange; compare: Compare };

export interface VisitorsViewProps {
  state: VisitorsState;
  locale: string;
  rtl: boolean;
  /** May change what is counted: draws "See in Tracking", "Turn on in Tracking" and the reach check. */
  managesPrivacy: boolean;
  where: { options: readonly WhereOption[]; value: string | null; onChange: (id: string | null) => void };
  /** Starts with the read-only "What is counted" open (for whoever may not change it). */
  countedOpen?: boolean | undefined;
}

const CARD = 'relative rounded-lg border border-border bg-surface shadow-card';

export function VisitorsView({ state, locale, rtl, managesPrivacy, where, countedOpen }: VisitorsViewProps): ReactNode {
  // Each card's "Add to a board" reads the place's own deferred words (a no-op inside the place, which waits first).
  useCommonWords();
  return (
    <div className="@container [--visitors-s2:#b45309] [--visitors-s4:#b9b9c6] dark:[--visitors-s2:#f0a04b] dark:[--visitors-s4:#4d4d5a]" data-testid="analytics-visitors">
      <div className="flex flex-col gap-3.5 px-3.5 pb-6 pt-3.5 leading-[normal] text-fg @3xl:gap-4 @3xl:px-6 @3xl:pb-7 @3xl:pt-[18px]">
      {state.kind === 'loading' ? <Loading /> : null}
      {state.kind === 'error' ? <Failed retry={state.retry} /> : null}
      {state.kind === 'no-reach' ? <NoReach reach={state.reach} managesPrivacy={managesPrivacy} /> : null}
      {state.kind === 'off' ? <CountingOff managesPrivacy={managesPrivacy} /> : null}
      {state.kind === 'ready' ? <Ready model={state.model} range={state.range} compare={state.compare} locale={locale} rtl={rtl} managesPrivacy={managesPrivacy} where={where} countedOpen={countedOpen === true} /> : null}
      </div>
    </div>
  );
}

function Loading(): ReactNode {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" data-testid="visitors-loading">
      <span className="sr-only" role="status">
        {t('analytics:visitors.loading', 'Reading the visits…')}
      </span>
      <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-4 @3xl:gap-4">
        {[0, 1, 2, 3].map((one) => (
          <Skeleton key={one} className="h-[112px] w-full rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-[280px] w-full rounded-lg" />
    </div>
  );
}

function Failed({ retry }: { retry: () => void }): ReactNode {
  return (
    <div className="mx-auto flex max-w-[560px] flex-col items-center gap-2.5 px-5 pb-16 pt-14 text-center text-fg-muted" role="alert" data-testid="visitors-failed">
      <h3 className="text-[17px] font-extrabold text-fg">{t('analytics:visitors.failed.title', 'The visits could not be read')}</h3>
      <p className="text-[13px] leading-[1.55]">{t('analytics:visitors.failed.body', 'Something went wrong while reading what was counted. Try again in a moment.')}</p>
      <Button variant="secondary" onClick={retry}>
        {t('analytics:visitors.failed.retry', 'Try again')}
      </Button>
    </div>
  );
}

/** The comp's empty state: a 56 px tile with its icon, a heading, a paragraph, and what to do. */
function EmptyState({ icon, title, children, testId }: { icon: ReactNode; title: string; children: ReactNode; testId: string }): ReactNode {
  return (
    <div className="mx-auto flex max-w-[560px] flex-col items-center gap-2.5 px-5 pb-16 pt-14 text-center text-fg-muted" data-testid={testId}>
      <span className="flex size-14 items-center justify-center rounded-[16px] bg-accent-soft text-accent [&>svg]:size-7" aria-hidden="true">
        {icon}
      </span>
      <h3 className="text-[17px] font-extrabold text-fg">{title}</h3>
      {children}
    </div>
  );
}

/** Strangers cannot reach the server: nothing is counted (the same answer the forms give). */
function NoReach({ reach, managesPrivacy }: { reach: ReachState; managesPrivacy: boolean }): ReactNode {
  if (reach === 'desktop') {
    return (
      <EmptyState icon={<Monitor />} title={t('analytics:visitors.desktop.title', 'This computer doesn’t serve public pages')} testId="visitors-desktop">
        <p className="text-[13px] leading-[1.55]">
          {t('analytics:visitors.desktop.body', 'Adminium Desktop runs on this computer only, so nobody outside can visit and nothing is counted. Put your app on a server to count visitors. Your boards and figures work as usual.')}
        </p>
        <a className="inline-flex items-center gap-1 font-bold text-accent" href={SELF_HOSTING_DOCS} target="_blank" rel="noreferrer">
          {t('analytics:visitors.desktop.link', 'How to move to a server')}
        </a>
      </EmptyState>
    );
  }
  return (
    <EmptyState icon={<GlobeLock />} title={t('analytics:visitors.noReach.title', 'Visitors can’t reach this server yet')} testId="visitors-no-reach">
      <p className="text-[13px] leading-[1.55]">
        {t('analytics:visitors.noReach.body', 'This server has no public address that visitors can open, so nothing is counted. Once it has one, visits show here within a minute.')}
      </p>
      {managesPrivacy ? (
        <div className="flex justify-center">
          <Link
            to="/studio/privacy"
            search={{ tab: 'websites' } as never}
            className="inline-flex items-center gap-[7px] whitespace-nowrap rounded-md border border-border-strong bg-surface px-[13px] py-2 text-[13px] font-bold text-fg"
            data-testid="visitors-reach-check"
          >
            <Radar aria-hidden className="size-[15px]" />
            {t('analytics:visitors.noReach.check', 'Can visitors reach your public pages?')}
          </Link>
        </div>
      ) : null}
    </EmptyState>
  );
}

/** Counting is off: who may turn it on is told how; everyone else whom to ask. */
function CountingOff({ managesPrivacy }: { managesPrivacy: boolean }): ReactNode {
  return (
    <EmptyState icon={<Globe />} title={t('analytics:visitors.off.title', 'Counting is off')} testId="visitors-off">
      {managesPrivacy ? (
        <>
          <p className="text-[13px] leading-[1.55]">{t('analytics:visitors.off.body', 'Nothing is counted about the people who open your public pages. Turn counting on to see visits here.')}</p>
          <Link to="/studio/privacy" search={{ tab: 'tracking' } as never} className="font-bold text-accent" data-testid="visitors-turn-on">
            {t('analytics:visitors.off.turnOn', 'Turn on in Tracking')}
          </Link>
        </>
      ) : (
        <p className="text-[13px] leading-[1.55]">{t('analytics:visitors.off.ask', 'Counting is off. Ask the people who look after privacy to turn it on.')}</p>
      )}
    </EmptyState>
  );
}

function Ready({ model, range, compare, locale, rtl, managesPrivacy, where, countedOpen: openAtFirst }: { model: VisitorsModel; range: DayRange; compare: Compare; locale: string; rtl: boolean; managesPrivacy: boolean; where: VisitorsViewProps['where']; countedOpen: boolean }): ReactNode {
  const [allBreakdowns, setAllBreakdowns] = useState(false);
  const [countedOpen, setCountedOpen] = useState(openAtFirst);
  const countedId = useId();
  const board = useAddToBoard();
  const addItem = (ask: VisitorsAsk, words: { title: string; sub: string }): ReactNode => board.item(boardFigureOf(ask, words, where.value));
  const [first, ...rest] = model.breakdowns;
  return (
    <BoardItem.Provider value={addItem}>
      <div className="flex flex-wrap items-center gap-3">
        <WhereControl where={where} />
        <span className="grow" />
        <CountedLine measures={model.measuresOn} managesPrivacy={managesPrivacy} open={countedOpen} panelId={countedId} onToggle={() => setCountedOpen((was) => !was)} />
      </div>
      {!managesPrivacy && countedOpen ? (
        <div id={countedId} data-testid="visitors-what-is-counted">
          <Suspense fallback={<Skeleton className="h-[420px] w-full" />}>
            <WhatIsCountedReadOnly />
          </Suspense>
        </div>
      ) : null}
      {model.empty ? (
        <p className="rounded-lg border border-dashed border-border-strong bg-surface-2 px-4 py-3 text-[12.5px] text-fg-muted" data-testid="visitors-empty">
          {t('analytics:visitors.empty', 'Nothing was counted in this period yet. Visits show here within a minute of the first one.')}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-12 @3xl:gap-4">
        {model.tiles.map((tile) => (
          <div key={tile.id} className="col-span-1 @3xl:col-span-3">
            <TileCard tile={tile} label={tileLabel(tile, model.countedLabel)} locale={locale} rtl={rtl} compare={compare} />
          </div>
        ))}
        {model.countedLabel === null ? (
          <div className="col-span-1 @3xl:col-span-3">
            <CountedMissing />
          </div>
        ) : null}
        <div className="col-span-2 @3xl:col-span-12">
          <OverTime model={model} range={range} locale={locale} rtl={rtl} />
        </div>
      </div>

      <SectionHeading>{t('analytics:visitors.section.look', 'What they look at')}</SectionHeading>
      <div className="grid grid-cols-1 gap-3 @3xl:grid-cols-12 @3xl:gap-4">
        <div className="@3xl:col-span-7">
          <ListCard
            title={t('analytics:visitors.pages.title', 'Top pages')}
            sub={t('analytics:visitors.pages.sub', 'Landing pages and site pages · views')}
            rows={model.pages}
            locale={locale}
            rtl={rtl}
            compare={compare}
            empty={t('analytics:visitors.pages.none', 'No page was opened in this period.')}
            testId="visitors-pages"
            board={{ ask: { figure: 'tops', kind: pagesKind(model.pages) }, sub: t('analytics:visitors.pages.sub', 'Landing pages and site pages · views') }}
          />
        </div>
        {model.countedLabel !== null ? (
          <div className="@3xl:col-span-5">
            <ProductsCard model={model} range={range} locale={locale} rtl={rtl} />
          </div>
        ) : null}
        <div className="@3xl:col-span-5">
          <FormsCard forms={model.forms} locale={locale} />
        </div>
        <div className="@3xl:col-span-7">
          <FunnelsCard rtl={rtl} />
        </div>
      </div>

      {model.measuresOn.includes('source') || model.measuresOn.includes('campaign') || model.sources.length > 0 || model.campaigns.length > 0 ? (
        <>
          <SectionHeading>{t('analytics:visitors.section.from', 'Where they come from')}</SectionHeading>
          <div className="grid grid-cols-1 gap-3 @3xl:grid-cols-12 @3xl:gap-4">
            <div className="@3xl:col-span-6">
              <ListCard
                title={t('analytics:visitors.sources.title', 'Sources')}
                sub={t('analytics:visitors.sources.sub', 'Views by the site they came from')}
                rows={model.sources}
                locale={locale}
                rtl={rtl}
                compare={model.sourcesSince === null ? compare : 'none'}
                since={model.sourcesSince}
                nameOf={(row) => valueWord(locale, 'source', row.name)}
                empty={t('analytics:visitors.sources.none', 'No source was counted in this period.')}
                foot={t('analytics:visitors.sources.foot', 'Sources are estimates per network: with several server processes a few visits count as direct.')}
                testId="visitors-sources"
                board={{ ask: { figure: 'breakdown', dim: 'source' }, sub: t('analytics:visitors.sources.sub', 'Views by the site they came from') }}
              />
            </div>
            <div className="@3xl:col-span-6">
              <CampaignsCard rows={model.campaigns} since={model.campaignsSince} locale={locale} />
            </div>
          </div>
        </>
      ) : null}

      {model.breakdowns.length > 0 ? (
        <>
          <SectionHeading>{t('analytics:visitors.section.breakdowns', 'Breakdowns')}</SectionHeading>
          <div className="grid grid-cols-1 gap-3 @3xl:grid-cols-12 @3xl:gap-4">
            {first === undefined ? null : (
              <div className="@3xl:col-span-4">
                <BreakdownCard breakdown={first} locale={locale} rtl={rtl} />
              </div>
            )}
            {rest.map((one) => (
              <div key={one.id} className={`@3xl:col-span-4 ${allBreakdowns ? '' : '@max-3xl:hidden'}`}>
                <BreakdownCard breakdown={one} locale={locale} rtl={rtl} />
              </div>
            ))}
            {rest.length > 0 && !allBreakdowns ? (
              <div className="@3xl:hidden">
                <button
                  type="button"
                  className="flex w-full items-center justify-between rounded-[12px] border border-border bg-surface px-3.5 py-3 text-[13px] font-bold"
                  onClick={() => setAllBreakdowns(true)}
                  aria-expanded={false}
                  data-testid="visitors-more-breakdowns"
                >
                  {rest.map((one) => breakdownTitle(one.id)).join(t('analytics:visitors.breakdown.joiner', ', '))}
                  <ChevronDown aria-hidden className="size-3.5" />
                </button>
              </div>
            ) : null}
          </div>
        </>
      ) : null}
      <p className="flex items-center justify-center gap-1.5 text-[11.5px] text-fg-muted">{t('analytics:visitors.fewFoot', '“few” means fewer than 3 views: small counts are never shown exactly.')}</p>
      {board.dialog}
    </BoardItem.Provider>
  );
}

function SectionHeading({ children }: { children: ReactNode }): ReactNode {
  return <h2 className="-mb-1 mt-1.5 text-[12px] font-extrabold uppercase tracking-[.07em] text-fg-subtle rtl:tracking-normal">{children}</h2>;
}

function WhereControl({ where }: { where: VisitorsViewProps['where'] }): ReactNode {
  const chosen = where.options.find((one) => one.id === where.value) ?? where.options[0];
  const label = t('analytics:visitors.where.label', 'Where');
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="inline-flex items-center gap-2 border-0 bg-transparent p-0" aria-label={`${label}: ${chosen?.label ?? ''}`} data-testid="visitors-where">
          <span className="text-[12px] font-bold text-fg-muted">{label}</span>{' '}
          <span className="inline-flex items-center gap-[7px] rounded-md border border-border-strong bg-surface px-[11px] py-[7px] text-[12.5px]">
            <Globe aria-hidden className="size-[15px]" />
            <b className="font-bold">{chosen?.label}</b>
            <ChevronDown aria-hidden className="size-3.5" />
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup value={where.value ?? ''} onValueChange={(value) => where.onChange(value === '' ? null : value)}>
          {where.options.map((one) => (
            <DropdownMenuRadioItem key={one.id ?? ''} value={one.id ?? ''}>
              {one.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Tracking's own "What is counted", without its controls, for whoever may not change it; loaded on first open. */
const WhatIsCountedReadOnly = lazy(async () => ({ default: (await import('../../tracking/WhatIsCounted.js')).WhatIsCountedReadOnly }));

function CountedLine({ measures, managesPrivacy, open, panelId, onToggle }: { measures: readonly VisitorsModel['measuresOn'][number][]; managesPrivacy: boolean; open: boolean; panelId: string; onToggle: () => void }): ReactNode {
  const list = measures.map(measureWord).join(t('analytics:visitors.counted.joiner', ', '));
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-fg-muted @max-3xl:basis-full" data-testid="visitors-counted">
      <Info aria-hidden className="size-3.5 shrink-0" />
      <span>
        {measures.length === 0 ? t('analytics:visitors.counted.none', 'Nothing is counted.') : t('analytics:visitors.counted.line', 'What is counted: {list}.', { list })}{' '}
        {managesPrivacy ? (
          <Link to="/studio/privacy" search={{ tab: 'tracking' } as never} className="font-bold text-accent">
            {t('analytics:visitors.counted.seeInTracking', 'See in Tracking')}
          </Link>
        ) : (
          <button type="button" className="font-bold text-accent" aria-expanded={open} aria-controls={panelId} onClick={onToggle} data-testid="visitors-counted-toggle">
            {open ? t('analytics:visitors.counted.hide', 'Hide what is counted') : t('analytics:visitors.counted.see', 'See what is counted')}
          </button>
        )}
      </span>
    </span>
  );
}

function tileLabel(tile: Tile, countedLabel: string | null): string {
  switch (tile.id) {
    case 'views':
      return t('analytics:visitors.tile.views', 'Views');
    case 'visitors':
      return t('analytics:visitors.tile.visitors', 'Visitors');
    case 'formsSent':
      return t('analytics:visitors.tile.formsSent', 'Forms sent');
    case 'counted':
      return countedLabel === null || countedLabel === '' ? t('analytics:visitors.tile.countedMany', 'Views on your apps') : t('analytics:visitors.tile.counted', '{label}: views', { label: countedLabel });
  }
}

/** A change against the days held against: up, down, or "new". */
function DeltaPill({ change, locale }: { change: Change; locale: string }): ReactNode {
  if (change === null) return null;
  const base = 'inline-flex items-center gap-[3px] whitespace-nowrap rounded-full px-[7px] py-0.5 text-[11px] font-bold';
  if (change.kind === 'new') {
    return (
      <span className={`${base} bg-surface-3 text-fg-muted`} data-testid="visitors-delta">
        <Minus aria-hidden className="size-3" />
        {t('analytics:visitors.delta.new', 'new')}
      </span>
    );
  }
  const rounded = Math.round(change.ratio * 100);
  const tone = rounded > 0 ? 'bg-pos-soft-solid text-pos' : rounded < 0 ? 'bg-danger-soft-solid text-danger' : 'bg-surface-3 text-fg-muted';
  const Icon = rounded > 0 ? TrendingUp : rounded < 0 ? TrendingDown : Minus;
  return (
    <span className={`${base} ${tone}`} data-testid="visitors-delta">
      <Icon aria-hidden className="size-3 rtl:-scale-x-100" />
      <span dir="ltr">{formatChange(locale, change.ratio)}</span>
    </span>
  );
}

/** A number that reads "few" below 3. */
function Count({ views, locale }: { views: number; locale: string }): ReactNode {
  if (isFew(views)) {
    return (
      <span className="font-sans font-bold italic text-fg-muted" title={t('analytics:visitors.fewTitle', 'Fewer than 3')}>
        {t('analytics:visitors.few', 'few')}
      </span>
    );
  }
  return <>{formatCount(locale, views)}</>;
}

function EstimateTip(): ReactNode {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="inline-flex rounded-[6px] border-0 bg-transparent p-0.5 text-fg-subtle" aria-label={t('analytics:visitors.estimate.button', 'Why an estimate')} data-testid="visitors-estimate">
          <Info aria-hidden className="size-[13px]" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[270px] rounded-[10px] border-0 bg-fg px-3 py-2.5 text-[12px] leading-[1.45] text-bg">
        <b className="mb-0.5 block">{t('analytics:visitors.estimate.title', 'An estimate')}</b>
        {t('analytics:visitors.estimate.body', 'Each day’s different visitors are counted without remembering anyone, so a day’s number is about 3% off. A longer period adds its days up: someone who came on two days counts twice.')}
      </PopoverContent>
    </Popover>
  );
}

function TileCard({ tile, label, locale, rtl, compare }: { tile: Tile; label: string; locale: string; rtl: boolean; compare: Compare }): ReactNode {
  const priorText = (() => {
    if (tile.prior === null || compare === 'none') return null;
    const value = formatCount(locale, tile.prior);
    if (tile.about) return compare === 'year' ? t('analytics:visitors.tile.vsYearAbout', 'vs about {value} the same period last year', { value }) : t('analytics:visitors.tile.vsPriorAbout', 'vs about {value} the period before', { value });
    return compare === 'year' ? t('analytics:visitors.tile.vsYear', 'vs {value} the same period last year', { value }) : t('analytics:visitors.tile.vsPrior', 'vs {value} the period before', { value });
  })();
  return (
    <div className={`${CARD} flex h-full flex-col gap-1 p-3 @3xl:px-[15px] @3xl:py-3.5`} data-testid={`visitors-tile-${tile.id}`}>
      <div className="flex items-center gap-2">
        <span className="inline-flex flex-1 items-center gap-1 text-[12px] font-bold text-fg-muted">
          {label}
          {tile.about ? <EstimateTip /> : null}
        </span>
        <DeltaPill change={tile.change} locale={locale} />
      </div>
      <div className="mt-0.5 font-mono text-[20px] font-extrabold tabular-nums tracking-[-.03em] @3xl:text-[24px] rtl:tracking-normal">
        {tile.about ? <span className="me-0.5 font-sans text-[.62em] font-bold tracking-normal text-fg-muted">{t('analytics:visitors.about', 'About')}</span> : null}
        {tile.about ? ' ' : null}
        {formatCount(locale, tile.value)}
      </div>
      {priorText === null ? null : <div className="text-[11.5px] text-fg-subtle">{priorText}</div>}
      {tile.spark === null ? null : <Sparkline values={tile.spark} tone={tile.id === 'visitors' ? 'second' : 'accent'} rtl={rtl} />}
    </div>
  );
}

/** No app marks an entry it counts: the line that says how one does. */
function CountedMissing(): ReactNode {
  return (
    <div className={`${CARD} flex h-full flex-col gap-1 border-dashed p-3 shadow-none @3xl:px-[15px] @3xl:py-3.5`} data-testid="visitors-counted-missing">
      <span className="text-[12px] font-bold text-fg-muted">{t('analytics:visitors.tile.countedNone', 'Product views')}</span>
      <p className="text-[11.5px] leading-[1.45] text-fg-subtle">
        {t('analytics:visitors.tile.countedHow', 'Shown here once an app counts how often its entries are looked at, such as its products: the app marks them as counted in its app file.')}
      </p>
    </div>
  );
}

function CardHead({ title, sub, right }: { title: string; sub: string; right?: ReactNode }): ReactNode {
  return (
    <div className="flex items-start gap-2.5 px-[15px] pt-[13px]">
      <div className="min-w-0 flex-1">
        <h3 className="text-[13.5px] font-bold">{title}</h3>
        <p className="mt-0.5 text-[11.5px] text-fg-subtle">{sub}</p>
      </div>
      {right === undefined ? null : <div className="flex items-center gap-1.5">{right}</div>}
    </div>
  );
}

/** "Add to a board" for a card's ⋯, given the place the figures are narrowed to; none outside Ready. */
const BoardItem = createContext<((ask: VisitorsAsk, words: { title: string; sub: string }) => ReactNode) | null>(null);

/** What a card puts on a board: what it reads, and its words there (the card's title unless given). */
interface OnBoard {
  ask: VisitorsAsk;
  sub: string;
  title?: string;
}

/** A card's ⋯: "Add to a board" first, then its rows as a CSV file. */
function CardMenu({ name, csv, board }: { name: string; csv: () => string; board?: OnBoard | undefined }): ReactNode {
  const addItem = useContext(BoardItem);
  const download = (): void => {
    const blob = new Blob([csv()], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'visitors'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="inline-flex size-7 flex-none items-center justify-center rounded-[8px] border-0 bg-transparent text-fg-subtle" aria-label={t('analytics:visitors.card.more', '{name}: more', { name })}>
          <MoreHorizontal aria-hidden className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {board === undefined || addItem === null ? null : addItem(board.ask, { title: board.title ?? name, sub: board.sub })}
        <DropdownMenuItem onSelect={download}>{t('analytics:visitors.card.downloadCsv', 'Download CSV')}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function csvOf(header: readonly string[], rows: readonly (readonly (string | number)[])[]): string {
  const cell = (value: string | number): string => {
    const text = String(value);
    // A cell a spreadsheet would read as a formula is written as text.
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  return [header, ...rows].map((row) => row.map(cell).join(',')).join('\n');
}

/** The "since …" note, the same in every card: a chip in the head and one line in the body. */
function SinceChip({ since, locale }: { since: string; locale: string }): ReactNode {
  return (
    <span className="inline-flex items-center gap-[5px] whitespace-nowrap rounded-full bg-surface-3 px-[9px] py-[3px] text-[11px] font-bold text-fg-muted" data-testid="visitors-since">
      {t('analytics:visitors.since.chip', 'since {day}', { day: formatDay(locale, since) })}
    </span>
  );
}

function SinceNote({ since, locale }: { since: string; locale: string }): ReactNode {
  const day = formatDay(locale, since);
  return (
    <p className="mb-2 flex items-start gap-[7px] rounded-[9px] border border-dashed border-[var(--border-control,var(--border-strong))] bg-surface-2 px-[9px] py-[7px] text-[11.5px] text-fg-muted">
      <CalendarClock aria-hidden className="mt-px size-[13px] shrink-0" />
      <span>
        <b>{t('analytics:visitors.since.lead', 'Since {day}.', { day })}</b> {t('analytics:visitors.since.body', 'Not counted before {day} · no comparison: counting started {day}.', { day })}
      </span>
    </p>
  );
}

function whereWords(where: Where | null, locale: string): string | null {
  if (where === null) return null;
  switch (where.kind) {
    case 'landing':
      return t('analytics:visitors.where.landing', 'Landing page');
    case 'site':
      return where.site === null ? t('analytics:visitors.where.siteUnnamed', 'Your site') : t('analytics:visitors.where.site', 'Your site · {site}', { site: where.site });
    case 'share':
      return formatShare(locale, where.ratio);
    case 'sourceKind':
      return sourceKindWord(where.sourceKind);
    case 'unknownCountry':
      return t('analytics:visitors.where.unknownCountry', 'private or unknown address');
  }
}

/** The comp's bar list: name (and what it is) · bar · number · change. */
function BarList({ rows, locale, rtl, compare, nameOf }: { rows: readonly Row[]; locale: string; rtl: boolean; compare: boolean; nameOf?: ((row: Row) => string) | undefined }): ReactNode {
  void rtl;
  const grid = compare ? 'grid-cols-[minmax(0,1.4fr)_minmax(0,.8fr)_52px_56px] @3xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_64px_64px]' : 'grid-cols-[minmax(0,1.4fr)_minmax(0,.8fr)_56px] @3xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_64px]';
  return (
    <ul className="flex flex-col">
      {rows.map((row) => {
        const where = whereWords(row.where, locale);
        return (
          <li key={row.key} className={`grid items-center gap-2 border-b border-border py-[7px] text-[12.5px] last:border-b-0 @3xl:gap-3 ${grid}`} data-testid="visitors-row">
            <span className="flex min-w-0 flex-col font-semibold">
              <bdi className="truncate">{nameOf === undefined ? row.name : nameOf(row)}</bdi>
              {where === null ? null : <small className="truncate text-[11px] font-medium text-fg-subtle">{where}</small>}
            </span>
            <span className="block h-2 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
              <i className="block h-full rounded-full bg-accent [inline-size:var(--visitors-bar)]" style={{ '--visitors-bar': `${String(Math.round(row.share * 100))}%` }} />
            </span>
            <span className="text-end font-mono text-[12px] font-bold tabular-nums">
              <Count views={row.views} locale={locale} />
            </span>
            {compare ? (
              <span className="flex justify-end">
                <DeltaPill change={row.change} locale={locale} />
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function ListCard({
  title,
  sub,
  rows,
  locale,
  rtl,
  compare,
  since,
  nameOf,
  empty,
  foot,
  testId,
  board,
}: {
  title: string;
  sub: string;
  rows: readonly Row[];
  locale: string;
  rtl: boolean;
  compare: Compare;
  since?: string | null;
  nameOf?: ((row: Row) => string) | undefined;
  empty: string;
  foot?: string;
  testId: string;
  board?: OnBoard | undefined;
}): ReactNode {
  const csv = (): string => csvOf([title, t('analytics:visitors.col.views', 'Views')], rows.map((row) => [nameOf === undefined ? row.name : nameOf(row), row.views]));
  return (
    <section className={`${CARD} h-full`} aria-label={title} data-testid={testId}>
      <CardHead title={title} sub={sub} right={<>{since === null || since === undefined ? null : <SinceChip since={since} locale={locale} />}<CardMenu name={title} csv={csv} board={board} /></>} />
      <div className="px-[15px] pb-[15px] pt-3">
        {since === null || since === undefined ? null : <SinceNote since={since} locale={locale} />}
        {rows.length === 0 ? <p className="text-[12.5px] text-fg-muted">{empty}</p> : <BarList rows={rows} locale={locale} rtl={rtl} compare={compare !== 'none' && rows.some((row) => row.change !== null)} nameOf={nameOf} />}
        {foot === undefined ? null : (
          <p className="mt-2.5 flex items-center gap-1.5 text-[11.5px] text-fg-muted">
            <Info aria-hidden className="size-[13px] shrink-0" />
            {foot}
          </p>
        )}
      </div>
    </section>
  );
}

function Legend({ items }: { items: readonly { label: string; tone: 'accent' | 'second' | 'grey'; dashed?: boolean }[] }): ReactNode {
  const colour = { accent: 'border-accent', second: 'border-[var(--visitors-s2)]', grey: 'border-[var(--visitors-s4)]' } as const;
  return (
    <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1.5" aria-hidden="true">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-fg-muted">
          <span className={`h-0 w-4 rounded-[2px] border-t-[3px] ${colour[item.tone]} ${item.dashed === true ? 'border-dashed' : ''}`} />
          {item.label}
        </span>
      ))}
    </div>
  );
}

function OverTime({ model, range, locale, rtl }: { model: VisitorsModel; range: DayRange; locale: string; rtl: boolean }): ReactNode {
  const [asTable, setAsTable] = useState(false);
  const title = t('analytics:visitors.overTime.title', 'Views and visitors over time');
  const views = t('analytics:visitors.legend.views', 'Views');
  const visitors = t('analytics:visitors.legend.visitors', 'Visitors (about)');
  const series: Series[] = [
    { label: views, values: model.viewsByDay, tone: 'accent' },
    { label: visitors, values: model.visitorsByDay, tone: 'second', dashed: true },
  ];
  const label = t('analytics:visitors.overTime.aria', 'Views and visitors per day, {from} to {to}: {views} views and about {visitors} visitors.', {
    from: formatDay(locale, range.from),
    to: formatDay(locale, range.to),
    views: formatCount(locale, model.viewsByDay.reduce((a, b) => a + b, 0)),
    visitors: formatCount(locale, model.visitorsByDay.reduce<number>((a, b) => a + (b ?? 0), 0)),
  });
  const csv = (): string => csvOf([t('analytics:visitors.col.day', 'Day'), views, visitors], model.days.map((day, i) => [day, model.viewsByDay[i] ?? 0, model.visitorsByDay[i] ?? '']));
  return (
    <section className={CARD} aria-label={title} data-testid="visitors-over-time">
      <CardHead
        title={title}
        sub={t('analytics:visitors.overTime.sub', 'Per day · the dashed line is an estimate')}
        right={
          <>
            <button
              type="button"
              className="inline-flex items-center gap-[7px] whitespace-nowrap rounded-[8px] border border-transparent bg-transparent px-2.5 py-[5px] text-[12px] font-bold text-fg-muted"
              aria-pressed={asTable}
              onClick={() => setAsTable((on) => !on)}
              data-testid="visitors-show-table"
            >
              <Table2 aria-hidden className="size-3.5" />
              {t('analytics:visitors.overTime.showTable', 'Show as table')}
            </button>
            <CardMenu name={title} csv={csv} board={{ ask: { figure: 'series' }, title: t('analytics:visitors.products.perDay', 'Views per day'), sub: t('analytics:visitors.pages.sub', 'Landing pages and site pages · views') }} />
          </>
        }
      />
      <div className="px-[15px] pb-[15px] pt-3">
        {asTable ? (
          <div className="max-h-[320px] overflow-auto" tabIndex={0} role="region" aria-label={title}>
            <ChartTable days={model.days} series={series} locale={locale} dayLabel={t('analytics:visitors.col.day', 'Day')} caption={title} />
          </div>
        ) : (
          <>
            <Legend items={[{ label: views, tone: 'accent' }, { label: visitors, tone: 'second', dashed: true }]} />
            <LineChart days={model.days} series={series} locale={locale} rtl={rtl} label={label} width={1130} height={230} className="hidden h-auto w-full @3xl:block" />
            <LineChart days={model.days} series={series} locale={locale} rtl={rtl} label={label} width={350} height={190} className="block h-auto w-full @3xl:hidden" />
          </>
        )}
      </div>
    </section>
  );
}

function ProductsCard({ model, range, locale, rtl }: { model: VisitorsModel; range: DayRange; locale: string; rtl: boolean }): ReactNode {
  const title = model.countedLabel === null || model.countedLabel === '' ? t('analytics:visitors.products.titleMany', 'Most viewed entries') : t('analytics:visitors.products.title', 'Top: {label}', { label: model.countedLabel });
  const views = t('analytics:visitors.legend.views', 'Views');
  const series: Series[] = [{ label: views, values: model.countedByDay ?? [], tone: 'accent' }];
  const chartLabel = t('analytics:visitors.products.aria', 'Views per day, {from} to {to}', { from: formatDay(locale, range.from), to: formatDay(locale, range.to) });
  const csv = (): string => csvOf([title, views], model.products.map((row) => [row.name, row.views]));
  return (
    <section className={`${CARD} h-full`} aria-label={title} data-testid="visitors-products">
      <CardHead title={title} sub={t('analytics:visitors.products.sub', 'Views on your apps’ customer sides')} right={<CardMenu name={title} csv={csv} board={{ ask: { figure: 'tops', kind: 'row-view' }, sub: t('analytics:visitors.products.sub', 'Views on your apps’ customer sides') }} />} />
      <div className="px-[15px] pb-[15px] pt-3">
        <div className="flex flex-col gap-1 text-[12px]">
          <b>{t('analytics:visitors.products.perDay', 'Views per day')}</b>
          <Legend items={[{ label: views, tone: 'accent' }]} />
        </div>
        <LineChart days={model.days} series={series} locale={locale} rtl={rtl} label={chartLabel} width={420} height={120} axis={false} />
        <ChartTable days={model.days} series={series} locale={locale} dayLabel={t('analytics:visitors.col.day', 'Day')} caption={chartLabel} className="sr-only" />
        {model.products.length === 0 ? (
          <p className="text-[12.5px] text-fg-muted">{t('analytics:visitors.products.none', 'Nothing was looked at in this period.')}</p>
        ) : (
          <BarList rows={model.products} locale={locale} rtl={rtl} compare={false} />
        )}
      </div>
    </section>
  );
}

function FormsCard({ forms, locale }: { forms: readonly FormRow[]; locale: string }): ReactNode {
  const title = t('analytics:visitors.forms.title', 'Forms');
  const opened = t('analytics:visitors.legend.opened', 'Opened');
  const sent = t('analytics:visitors.legend.sent', 'Sent');
  const csv = (): string => csvOf([title, opened, sent], forms.map((row) => [row.name, row.opened, row.sent]));
  return (
    <section className={`${CARD} h-full`} aria-label={title} data-testid="visitors-forms">
      <CardHead title={title} sub={t('analytics:visitors.forms.sub', 'Opened / sent')} right={<CardMenu name={title} csv={csv} board={{ ask: { figure: 'tops', kind: 'form-sent' }, sub: sent }} />} />
      <div className="px-[15px] pb-[15px] pt-3">
        {forms.length === 0 ? (
          <p className="text-[12.5px] text-fg-muted">{t('analytics:visitors.forms.none', 'No form was opened in this period.')}</p>
        ) : (
          <ul className="mb-2 flex flex-col gap-0.5">
            {forms.map((row) => (
              <li key={row.key} className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_40px_40px] items-center gap-2.5 border-b border-border py-2 text-[12.5px] font-semibold">
                <bdi className="truncate">{row.name}</bdi>
                <span className="relative block h-2.5 rounded-full bg-surface-3" aria-hidden="true">
                  <i className="absolute inset-y-0 start-0 rounded-full bg-[var(--visitors-s4)] [inline-size:var(--visitors-bar)]" style={{ '--visitors-bar': `${String(Math.round(row.openedShare * 100))}%` }} />
                  <i className="absolute inset-y-0 start-0 rounded-full bg-accent [inline-size:var(--visitors-bar)]" style={{ '--visitors-bar': `${String(Math.round(row.sentShare * 100))}%` }} />
                </span>
                <span className="text-end font-mono text-[12px] tabular-nums">
                  <span className="sr-only">{opened} </span>
                  <Count views={row.opened} locale={locale} />
                </span>
                <span className="text-end font-mono text-[12px] font-extrabold tabular-nums">
                  <span className="sr-only">{sent} </span>
                  <Count views={row.sent} locale={locale} />
                </span>
              </li>
            ))}
          </ul>
        )}
        <Legend items={[{ label: opened, tone: 'grey' }, { label: sent, tone: 'accent' }]} />
      </div>
    </section>
  );
}

function FunnelsCard({ rtl }: { rtl: boolean }): ReactNode {
  return (
    <div className={`${CARD} flex h-full items-center gap-3.5 px-[18px] py-4`} data-testid="visitors-funnels">
      <span className="flex size-[38px] flex-none items-center justify-center rounded-[11px] bg-accent-soft text-accent" aria-hidden="true">
        <Filter className="size-[18px]" />
      </span>
      <div className="flex-1">
        <b className="text-[13px]">{t('analytics:visitors.funnels.title', 'Funnels')}</b>
        <p className="text-[12px] text-fg-muted">{t('analytics:visitors.funnels.body', 'Steps from a landing page to a sent form or an order live in the Pages add-on.')}</p>
      </div>
      <Link className="inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-bold text-accent" to="/add-ons/$key/$" params={FUNNELS_ADDRESS} data-testid="visitors-funnels-link">
        {rtl ? t('analytics:visitors.funnels.linkRtl', 'Funnels in the Pages add-on ←') : t('analytics:visitors.funnels.link', 'Funnels in the Pages add-on →')}
      </Link>
    </div>
  );
}

function CampaignsCard({ rows, since, locale }: { rows: readonly CampaignRow[]; since: string | null; locale: string }): ReactNode {
  const title = t('analytics:visitors.campaigns.title', 'Campaigns');
  const tag = t('analytics:visitors.campaigns.tag', 'Tag');
  const value = t('analytics:visitors.campaigns.value', 'Value');
  const views = t('analytics:visitors.col.views', 'Views');
  const csv = (): string => csvOf([tag, value, views], rows.map((row) => [row.tag, row.value, row.views]));
  const captionId = useId();
  return (
    <section className={`${CARD} h-full`} aria-label={title} data-testid="visitors-campaigns">
      <CardHead title={title} sub={t('analytics:visitors.campaigns.sub', 'From the utm_ tags in the address')} right={<>{since === null ? null : <SinceChip since={since} locale={locale} />}<CardMenu name={title} csv={csv} board={{ ask: { figure: 'breakdown', dim: 'utm_campaign' }, sub: t('analytics:visitors.campaigns.sub', 'From the utm_ tags in the address') }} /></>} />
      <div className="px-[15px] pb-[15px] pt-3">
        {since === null ? null : <SinceNote since={since} locale={locale} />}
        {rows.length === 0 ? (
          <p className="text-[12.5px] text-fg-muted">{t('analytics:visitors.campaigns.none', 'No address carried utm_ tags in this period.')}</p>
        ) : (
          <table className="w-full border-collapse text-[12.5px]" aria-describedby={captionId}>
            <thead>
              <tr>
                <th scope="col" className="border-b border-border px-2 py-1.5 text-start font-mono text-[10.5px] font-bold text-fg-subtle">{tag}</th>
                <th scope="col" className="border-b border-border px-2 py-1.5 text-start font-mono text-[10.5px] font-bold text-fg-subtle">{value}</th>
                <th scope="col" className="border-b border-border px-2 py-1.5 text-end font-mono text-[10.5px] font-bold text-fg-subtle">{views}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.tag}|${row.value}`}>
                  <td className="border-b border-border p-2 font-mono text-[11.5px] text-fg-muted">{row.tag}</td>
                  <td className="border-b border-border p-2">
                    <bdi>{valueWord(locale, 'campaign', row.value)}</bdi>
                  </td>
                  <td className="border-b border-border p-2 text-end font-mono tabular-nums">
                    <Count views={row.views} locale={locale} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p id={captionId} className="mt-2.5 text-[11.5px] text-fg-muted">
          {t('analytics:visitors.campaigns.apart', 'Each tag is counted on its own: a campaign is never matched to a source.')}
        </p>
      </div>
    </section>
  );
}

/** A breakdown on a board: its dimension's values, or for app screens the screens most opened. */
function breakdownAsk(breakdown: Breakdown): VisitorsAsk {
  const dim = BREAKDOWN_CARDS.find((card) => card.id === breakdown.id)?.dim ?? null;
  return dim === null ? { figure: 'tops', kind: 'app-screen' } : { figure: 'breakdown', dim };
}

function BreakdownCard({ breakdown, locale, rtl }: { breakdown: Breakdown; locale: string; rtl: boolean }): ReactNode {
  const title = breakdownTitle(breakdown.id);
  const nameOf = (row: Row): string => (breakdown.id === 'appScreens' ? row.name : valueWord(locale, breakdown.id, row.name));
  const csv = (): string => csvOf([title, t('analytics:visitors.col.views', 'Views')], breakdown.rows.map((row) => [nameOf(row), row.views]));
  return (
    <section className={`${CARD} h-full`} aria-label={title} data-testid={`visitors-breakdown-${breakdown.id}`}>
      <CardHead title={title} sub={breakdownSub(breakdown.id)} right={<>{breakdown.since === null ? null : <SinceChip since={breakdown.since} locale={locale} />}<CardMenu name={title} csv={csv} board={{ ask: breakdownAsk(breakdown), sub: breakdownSub(breakdown.id) }} /></>} />
      <div className="px-[15px] pb-[15px] pt-3">
        {breakdown.since === null ? null : <SinceNote since={breakdown.since} locale={locale} />}
        {breakdown.rows.length === 0 ? (
          <p className="text-[12.5px] text-fg-muted">{t('analytics:visitors.breakdown.none', 'Nothing counted in this period yet.')}</p>
        ) : (
          <BarList rows={breakdown.rows} locale={locale} rtl={rtl} compare={false} nameOf={nameOf} />
        )}
      </div>
    </section>
  );
}

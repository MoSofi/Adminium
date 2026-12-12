// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `/analytics`: figures from the business's tables and from its visitors, in one place.
 *
 * Three tabs, each with its own address (`?tab=`):
 *
 * - Overview: an automatic board per connection, with the visitor tiles for who may see visitors;
 * - Boards: every board (a page of figures) this person may open;
 * - Visitors: what visitors did, for who holds `analytics.view` alone.
 *
 * One period control and one "Compare with" for the whole place, at the end of the tab band, carried in the address
 * so a link shows the same figures. Boards lists boards and has no period of its own to set, so the control is not
 * drawn there. A figure with a window of its own keeps it; the note "Applies to n of m figures" says how many follow.
 *
 * The header's "Your alerts" opens the person's own alerts (Alert me) over the place, at `?alerts=1`.
 *
 * The Visitors tab is drawn only where visitors can come: with no public address, or on Adminium Desktop, it says so
 * instead (and the check is offered to who looks after privacy).
 */
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { Suspense, lazy, useMemo, useState, type ReactNode } from 'react';
import { Bell } from 'lucide-react';
import { Button, Spinner, cn } from '@adminium/ui';

import { bootstrapQuery, holdsSystemAction } from '../app/bootstrap.js';
import { useCommonWords } from '../i18n/commonWords.js';
import { t } from '../i18n/t.js';
import { PlacePeriodContext, type PlacePeriod } from '../pages/placePeriod.js';
import { PageActions } from '../shell/PageActionsProvider.js';
import { PageSurface } from '../shell/PageSurface.js';
import { placeQuery } from './api.js';
import { PeriodControl, type FiguresApplied } from './PeriodControl.js';
import { PlaceFiguresContext, type PlaceFigures } from './placeFigures.js';
import { NoReach } from './PlaceEmpty.js';
import { DEFAULT_COMPARE, DEFAULT_PERIOD, type Compare } from './period.js';
import { tabOf, validateAnalyticsSearch, type AnalyticsSearch, type AnalyticsTab } from './search.js';

const VisitorsTabLazy = lazy(() => import('./visitors/VisitorsTab.js'));
const OverviewLazy = lazy(() => import('./Overview.js'));
const BoardsLazy = lazy(() => import('./Boards.js'));
const BoardViewLazy = lazy(() => import('./BoardView.js'));
const YourAlertsLazy = lazy(() => import('./YourAlerts.js'));

/** The comp's tab: 13.5/700 links, 14 above and 12 below, a 2px accent rule under the one on show. */
const TAB =
  'inline-flex items-center border-b-2 border-transparent px-0.5 pb-3 pt-3.5 text-[13.5px] font-bold text-fg-muted hover:text-fg ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-[current=page]:border-accent aria-[current=page]:text-fg';

function Loading(): ReactNode {
  return (
    <div className="flex justify-center p-10">
      <Spinner size="md" />
    </div>
  );
}

export function AnalyticsPlace(): ReactNode {
  useCommonWords();
  const navigate = useNavigate();
  const raw = useSearch({ strict: false }) as Record<string, unknown>;
  const search = useMemo(() => validateAnalyticsSearch(raw), [raw]);
  const { data: bootstrap } = useSuspenseQuery(bootstrapQuery());
  const facts = useQuery(placeQuery());
  const seesVisitors = holdsSystemAction(bootstrap, 'analytics.view');
  const asked = tabOf(search);
  const tab: AnalyticsTab = asked === 'visitors' && !seesVisitors ? 'overview' : asked;
  const period = search.period ?? DEFAULT_PERIOD;
  const compare: Compare = search.compare ?? DEFAULT_COMPARE;
  const [applies, setApplies] = useState<FiguresApplied | null>(null);
  const figures = useMemo<PlaceFigures>(() => ({ setApplies }), []);
  const placePeriod = useMemo<PlacePeriod>(() => ({ period, compare }), [period, compare]);

  const go = (next: Partial<AnalyticsSearch>) =>
    void navigate({ to: '/analytics', search: validateAnalyticsSearch({ ...search, ...next }) as never, replace: true });
  const tabs: { id: AnalyticsTab; label: string }[] = [
    { id: 'overview', label: t('analytics.tab.overview', 'Overview') },
    { id: 'boards', label: t('analytics.tab.boards', 'Boards') },
    ...(seesVisitors ? [{ id: 'visitors' as const, label: t('analytics.tab.visitors', 'Visitors') }] : []),
  ];
  const reach = facts.data?.reach ?? null;
  // An open board has its own header with the period control; the list of boards has none to set.
  const showsPeriod = tab === 'overview' || (tab === 'visitors' && reach === 'reachable');

  return (
    <>
      <PageActions title={t('analytics.title', 'Analytics')} subtitle={t('analytics.subtitle', 'Figures from your tables and from your visitors, in one place.')}>
        <Button variant="secondary" className="gap-[7px]" onClick={() => go({ alerts: '1' })} data-testid="your-alerts-open">
          <Bell aria-hidden="true" className="size-4" />
          {t('analytics.alerts.title', 'Your alerts')}
        </Button>
      </PageActions>
      <PageSurface padding="none" className="leading-[normal]" testId="analytics-place">
        <PlaceFiguresContext.Provider value={figures}>
          <PlacePeriodContext.Provider value={placePeriod}>
            <div className="flex flex-wrap items-center gap-x-4 border-b border-border bg-surface px-6 max-sm:gap-0 max-sm:px-3.5">
              <nav aria-label={t('analytics.title', 'Analytics')} className="flex gap-[22px] self-stretch max-sm:gap-[18px]">
                {tabs.map((one) => (
                  <Link
                    key={one.id}
                    to="/analytics"
                    search={validateAnalyticsSearch({ ...search, tab: one.id, board: undefined }) as never}
                    replace
                    aria-current={one.id === tab ? 'page' : undefined}
                    className={TAB}
                    data-tab={one.id}
                  >
                    {one.label}
                  </Link>
                ))}
              </nav>
              {showsPeriod ? (
                <div className="ms-auto max-sm:ms-0">
                  <PeriodControl
                    period={period}
                    compare={compare}
                    zone={facts.data?.zone ?? 'UTC'}
                    applies={tab === 'overview' && applies !== null && applies.n < applies.m ? applies : null}
                    onPeriod={(next) => go({ period: next })}
                    onCompare={(next) => go({ compare: next === 'prior' ? undefined : next })}
                  />
                </div>
              ) : null}
            </div>
            <div className={cn('flex flex-col gap-4 px-6 pb-7 pt-[18px] max-sm:px-3.5 max-sm:pb-6 max-sm:pt-3.5')} data-tab-body={tab}>
              {tab === 'overview' ? (
                <Suspense fallback={<Loading />}>
                  <OverviewLazy period={period} compare={compare} connection={search.connection} onConnection={(connection) => go({ connection })} />
                </Suspense>
              ) : null}
              {tab === 'boards' ? (
                <Suspense fallback={<Loading />}>
                  {search.board === undefined ? (
                    <BoardsLazy />
                  ) : (
                    <BoardViewLazy
                      key={search.board}
                      slug={search.board}
                      openHistory={search.history === '1'}
                      period={
                        <PeriodControl
                          period={period}
                          compare={compare}
                          zone={facts.data?.zone ?? 'UTC'}
                          applies={applies !== null && applies.n < applies.m ? applies : null}
                          onPeriod={(next) => go({ period: next })}
                          onCompare={(next) => go({ compare: next === 'prior' ? undefined : next })}
                        />
                      }
                    />
                  )}
                </Suspense>
              ) : null}
              {tab === 'visitors' ? (
                facts.isPending ? (
                  <Loading />
                ) : reach !== 'reachable' ? (
                  <NoReach desktop={reach === 'desktop'} canCheck={holdsSystemAction(bootstrap, 'privacy.manage')} />
                ) : (
                  <Suspense fallback={<Loading />}>
                    <VisitorsTabLazy period={period} compare={compare} />
                  </Suspense>
                )
              ) : null}
            </div>
          </PlacePeriodContext.Provider>
        </PlaceFiguresContext.Provider>
        {search.alerts === '1' ? (
          <Suspense fallback={null}>
            <YourAlertsLazy onClose={() => go({ alerts: undefined })} />
          </Suspense>
        ) : null}
      </PageSurface>
    </>
  );
}

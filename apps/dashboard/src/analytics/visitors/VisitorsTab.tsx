// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Analytics › Visitors: reads what was counted in the period the place's
 * control chose (and in the days it is held against), and draws it with
 * {@link VisitorsView}.
 *
 * The place hands it the period and what to compare with, in the place's
 * own words: `today`, `7d`, `30d`, `month`, `last-month` or
 * `YYYY-MM-DD..YYYY-MM-DD`, and `prior`, `year` or `none`.
 *
 * Strangers who cannot reach this server are counted by nobody, so when the
 * server says so and nothing was counted, the tab says why instead of drawing
 * empty charts.
 */
import { useQuery } from '@tanstack/react-query';
import { use, useMemo, useState, type ReactNode } from 'react';

import { bootstrapQuery, holdsSystemAction } from '../../app/bootstrap.js';
import { deferredMessagesReady } from '../../i18n/deferredMessages.js';
import { getI18nInstance, t } from '../../i18n/t.js';
import { isRtl } from './format.js';
import { visitorsModel } from './model.js';
import { periodRanges, type Compare } from './period.js';
import { visitorsQuery, type ReachState, type VisitorsData } from './visitorsApi.js';
import { VisitorsView, type VisitorsState, type WhereOption } from './VisitorsView.js';

/** The answers that mean no stranger can open this server's public pages. */
const UNREACHABLE: ReadonlySet<ReachState> = new Set(['operator-off', 'network-off', 'desktop', 'not-set', 'this-computer', 'private-network', 'dot-local']);

export interface VisitorsTabProps {
  period: string;
  compare: Compare;
}

/** The places a reader can narrow the tab to: everywhere public, then each install that was counted. */
export function whereOptions(data: VisitorsData | undefined): WhereOption[] {
  const options: WhereOption[] = [{ id: null, label: t('analytics:visitors.where.everywhere', 'Everywhere public') }];
  for (const install of data?.installs ?? []) {
    const named = data?.named.installs.find((one) => one.installId === install.installId);
    const label = named?.site ?? named?.name ?? install.key;
    if (label === null || label === undefined) continue;
    options.push({ id: install.installId, label });
  }
  return options;
}

/** What the tab shows, from the reads' states. */
export function visitorsState(input: {
  everywhere: { data: VisitorsData | undefined; isError: boolean };
  current: { data: VisitorsData | undefined; isError: boolean };
  prior: { data: VisitorsData | undefined; isError: boolean } | null;
  ranges: ReturnType<typeof periodRanges>;
  compare: Compare;
  retry: () => void;
}): VisitorsState {
  const { current, prior, ranges, compare } = input;
  if (current.isError || (prior?.isError ?? false)) return { kind: 'error', retry: input.retry };
  if (current.data === undefined || (prior !== null && prior.data === undefined)) return { kind: 'loading' };
  const data = current.data;
  const nothing = data.totals.length === 0 && data.history.length === 0;
  if (data.reach !== null && UNREACHABLE.has(data.reach) && (nothing || data.reach === 'desktop')) return { kind: 'no-reach', reach: data.reach };
  const viewsOn = data.measures.find((one) => one.id === 'views')?.on === true;
  if (!viewsOn && nothing) return { kind: 'off' };
  return { kind: 'ready', model: visitorsModel({ data, prior: prior?.data ?? null, range: ranges.range }), range: ranges.range, compare };
}

export default function VisitorsTab({ period, compare }: VisitorsTabProps): ReactNode {
  if (getI18nInstance() !== null) use(deferredMessagesReady('analytics'));
  const locale = getI18nInstance()?.language ?? 'en-US';
  const [installId, setInstallId] = useState<string | null>(null);
  // The day changes at most once a session; the period is read against the day the tab opened.
  const ranges = useMemo(() => periodRanges(period, compare), [period, compare]);
  const bootstrap = useQuery(bootstrapQuery());
  const everywhere = useQuery(visitorsQuery(ranges.range));
  const where = installId === null ? {} : { installId };
  const narrowed = useQuery({ ...visitorsQuery(ranges.range, where), enabled: installId !== null });
  const against = useQuery({ ...visitorsQuery(ranges.against ?? ranges.range, where), enabled: ranges.against !== null });
  const current = installId === null ? everywhere : narrowed;
  const state = visitorsState({
    everywhere,
    current,
    prior: ranges.against === null ? null : against,
    ranges,
    compare: ranges.against === null ? 'none' : compare,
    retry: () => {
      void current.refetch();
      if (ranges.against !== null) void against.refetch();
    },
  });
  return (
    <VisitorsView
      state={state}
      locale={locale}
      rtl={isRtl(locale)}
      managesPrivacy={bootstrap.data !== undefined && holdsSystemAction(bootstrap.data, 'privacy.manage')}
      where={{ options: whereOptions(everywhere.data), value: installId, onChange: setInstallId }}
    />
  );
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Analytics › Visitors, in the states its comp draws: a week of visits held
 * against the week before, at full width and at a phone's width, in Arabic
 * with its digits and time running right to left, and the two answers for a
 * server no stranger can reach, and Tracking's own read-only "What is
 * counted" opened by someone who may not change it, and a card's figure
 * on its way to a board ("Add to a board" from its ⋯). Light and dark come from
 * the Storybook globals and the VRT matrix. Nothing reads a server.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory, createRootRoute, createRouter } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';

import { createQueryClient } from '../../app/query.js';
import AddToBoard from '../AddToBoard.js';
import { TRACKING_QUERY_KEY } from '../../tracking/trackingApi.js';
import { sampleCustom, stateOf } from '../../tracking/trackingSamples.js';
import { boardFigureOf } from './boardFigures.js';
import { visitorsModel } from './model.js';
import { sampleVisitors } from './samples.js';
import { VisitorsView, type VisitorsState } from './VisitorsView.js';

// Plain CSF objects: Storybook needs no types, and the dashboard does not depend on Storybook.
const meta = { title: 'Analytics/Visitors', excludeStories: ['VisitorsFrame'] };
export default meta;

const RANGE = { from: '2026-12-04', to: '2026-12-10', days: 7 };
const WHERE = [
  { id: null, label: 'Everywhere public' },
  { id: 'site', label: 'Marrow Lane' },
  { id: 'shop', label: 'Bakery shop' },
];

const BOARD = { slug: 'weekly', connectionId: null, createdAt: 0, updatedAt: 0, editedBy: null, place: 'analytics' as const, appKey: null, canEdit: true, canMove: true };
const BOARDS = [
  { ...BOARD, pageId: 'page_w', title: 'Weekly sales', figures: 8 },
  { ...BOARD, pageId: 'page_t', slug: 'traffic', title: 'Traffic', figures: 1 },
];

function readyState(): VisitorsState {
  const { current, prior } = sampleVisitors();
  return { kind: 'ready', model: visitorsModel({ data: current, prior, range: RANGE }), range: RANGE, compare: 'prior' };
}

export function VisitorsFrame({ state, width, locale = 'en-US', readOnly = false, adding = false }: { state: VisitorsState; width?: number; locale?: string; readOnly?: boolean; adding?: boolean }): ReactNode {
  const rtl = locale.startsWith('ar');
  const [client] = useState(() => {
    const made = createQueryClient();
    made.setQueryData(TRACKING_QUERY_KEY, stateOf(sampleCustom().tracking, { editable: false }));
    made.setQueryData(['analytics', 'boards'], { boards: BOARDS, canCreate: true });
    return made;
  });
  const [where, setWhere] = useState<string | null>(null);
  const [router] = useState(() =>
    createRouter({
      routeTree: createRootRoute({
        component: () => (
          <div dir={rtl ? 'rtl' : undefined} lang={locale} className="w-[var(--visitors-frame)] bg-bg" style={{ '--visitors-frame': `${String(width ?? 1180)}px` }}>
            <VisitorsView state={state} locale={locale} rtl={rtl} managesPrivacy={!readOnly} countedOpen={readOnly} where={{ options: WHERE, value: where, onChange: setWhere }} />
            {adding ? <AddToBoard figure={boardFigureOf({ figure: 'breakdown', dim: 'source' }, { title: 'Sources', sub: 'Views by the site they came from' }, where)} onClose={() => undefined} /> : null}
          </div>
        ),
      }),
      history: createMemoryHistory({ initialEntries: ['/analytics/visitors'] }),
    }),
  );
  return (
    <QueryClientProvider client={client}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>
  );
}

export const Week = { tags: ['vrt'], render: (): ReactNode => <VisitorsFrame state={readyState()} /> };
export const PhoneWidth = { tags: ['vrt'], render: (): ReactNode => <VisitorsFrame state={readyState()} width={390} /> };
export const Arabic = { tags: ['vrt'], render: (): ReactNode => <VisitorsFrame state={readyState()} locale="ar-EG" /> };
export const ArabicPhoneWidth = { tags: ['vrt'], render: (): ReactNode => <VisitorsFrame state={readyState()} locale="ar-EG" width={390} /> };
export const NoReach = { tags: ['vrt'], render: (): ReactNode => <VisitorsFrame state={{ kind: 'no-reach', reach: 'private-network' }} /> };
export const Desktop = { tags: ['vrt'], render: (): ReactNode => <VisitorsFrame state={{ kind: 'no-reach', reach: 'desktop' }} /> };
export const WhatIsCountedReadOnly = { tags: ['vrt'], render: (): ReactNode => <VisitorsFrame state={readyState()} readOnly /> };
export const WhatIsCountedReadOnlyArabicPhone = { tags: ['vrt'], render: (): ReactNode => <VisitorsFrame state={readyState()} readOnly locale="ar-EG" width={390} /> };
export const AddSourcesToBoard = { tags: ['vrt'], render: (): ReactNode => <VisitorsFrame state={readyState()} adding /> };
export const AddSourcesToBoardArabic = { tags: ['vrt'], render: (): ReactNode => <VisitorsFrame state={readyState()} adding locale="ar-EG" /> };
export const Loading = { render: (): ReactNode => <VisitorsFrame state={{ kind: 'loading' }} /> };

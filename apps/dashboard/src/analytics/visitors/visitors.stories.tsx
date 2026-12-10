// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Analytics › Visitors, in the states its comp draws: a week of visits held
 * against the week before, at full width and at a phone's width, in Arabic
 * with its digits and time running right to left, and the two answers for a
 * server no stranger can reach. Light and dark come from the Storybook
 * globals and the VRT matrix. Nothing reads a server.
 */
import { RouterProvider, createMemoryHistory, createRootRoute, createRouter } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';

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

function readyState(): VisitorsState {
  const { current, prior } = sampleVisitors();
  return { kind: 'ready', model: visitorsModel({ data: current, prior, range: RANGE }), range: RANGE, compare: 'prior' };
}

export function VisitorsFrame({ state, width, locale = 'en-US' }: { state: VisitorsState; width?: number; locale?: string }): ReactNode {
  const rtl = locale.startsWith('ar');
  const [where, setWhere] = useState<string | null>(null);
  const [router] = useState(() =>
    createRouter({
      routeTree: createRootRoute({
        component: () => (
          <div dir={rtl ? 'rtl' : undefined} lang={locale} className="w-[var(--visitors-frame)] bg-bg" style={{ '--visitors-frame': `${String(width ?? 1180)}px` }}>
            <VisitorsView state={state} locale={locale} rtl={rtl} managesPrivacy where={{ options: WHERE, value: where, onChange: setWhere }} />
          </div>
        ),
      }),
      history: createMemoryHistory({ initialEntries: ['/analytics/visitors'] }),
    }),
  );
  return <RouterProvider router={router as never} />;
}

export const Week = { tags: ['vrt'], render: (): ReactNode => <VisitorsFrame state={readyState()} /> };
export const PhoneWidth = { tags: ['vrt'], render: (): ReactNode => <VisitorsFrame state={readyState()} width={390} /> };
export const Arabic = { tags: ['vrt'], render: (): ReactNode => <VisitorsFrame state={readyState()} locale="ar-EG" /> };
export const ArabicPhoneWidth = { tags: ['vrt'], render: (): ReactNode => <VisitorsFrame state={readyState()} locale="ar-EG" width={390} /> };
export const NoReach = { tags: ['vrt'], render: (): ReactNode => <VisitorsFrame state={{ kind: 'no-reach', reach: 'private-network' }} /> };
export const Desktop = { tags: ['vrt'], render: (): ReactNode => <VisitorsFrame state={{ kind: 'no-reach', reach: 'desktop' }} /> };
export const Loading = { render: (): ReactNode => <VisitorsFrame state={{ kind: 'loading' }} /> };

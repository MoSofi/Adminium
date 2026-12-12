// SPDX-License-Identifier: AGPL-3.0-only
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense, useState, type ReactNode } from 'react';

import { makeBootstrap } from '../test/fixtures.js';
import AddToBoard from './AddToBoard.js';
import AlertMe from './AlertMe.js';
import EmailWeekly from './EmailWeekly.js';
import { BoardChangeCard } from '../assistant/parts/BoardChangeCard.js';

const count = { v: 2, kind: 'table-query', connectionId: 'conn_1', source: { name: 'orders' }, aggregations: [{ fn: 'count', alias: 'value' }], shape: 'metric+delta' };

function Dialog(): ReactNode {
  const [client] = useState(() => {
    const seeded = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    seeded.setQueryData(['bootstrap'], makeBootstrap());
    return seeded;
  });
  return (
    <QueryClientProvider client={client}>
      <div className="min-h-[560px] bg-bg leading-[normal]">
        <Suspense fallback={null}>
          <AlertMe figure={{ title: 'Orders today', board: { pageId: 'page_w', title: 'Weekly sales' }, widgetId: 'k1', connectionId: 'conn_1', descriptor: count, compares: true }} onClose={() => undefined} />
        </Suspense>
      </div>
    </QueryClientProvider>
  );
}

const meta = { title: 'Analytics/Alert me' };
export default meta;

export const AlertMeDialog = { tags: ['vrt'], render: (): ReactNode => <Dialog /> };

const ME = makeBootstrap().user.id;
const PREVIEW = {
  pageId: 'page_w',
  days: { from: '2026-11-30', to: '2026-12-06' },
  figures: [
    { id: 'w1', title: 'Orders' },
    { id: 'w2', title: 'Revenue' },
    { id: 'w3', title: 'New customers' },
    { id: 'w4', title: 'Average order' },
  ],
  recipients: [
    { userId: ME, name: 'Owen Reyes', state: 'all', shown: ['w1', 'w2', 'w3', 'w4'], leftOut: [], values: { w1: { value: 298, deltaPct: 0.06 }, w2: { value: 4690, deltaPct: 0.04 }, w3: { value: 44, deltaPct: 0.02 }, w4: { value: 15.74, deltaPct: 0.01 } } },
    { userId: 'usr_sam', name: 'Sam Okafor', state: 'some', shown: ['w1', 'w3', 'w4'], leftOut: ['w2'] },
  ],
};

function Email(): ReactNode {
  const [client] = useState(() => {
    const seeded = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    const bootstrap = makeBootstrap();
    seeded.setQueryData(['bootstrap'], { ...bootstrap, user: { ...bootstrap.user, name: 'Owen Reyes' } });
    seeded.setQueryData(['analytics', 'board-email-preview', 'page_w', ME, '7-days-before'], { ...PREVIEW, recipients: PREVIEW.recipients.slice(0, 1) });
    seeded.setQueryData(['analytics', 'board-email-preview', 'page_w', `${ME},usr_sam`, '7-days-before'], PREVIEW);
    return seeded;
  });
  return (
    <QueryClientProvider client={client}>
      <div className="min-h-[640px] bg-bg leading-[normal]">
        <Suspense fallback={null}>
          <EmailWeekly board={{ pageId: 'page_w', title: 'Weekly sales' }} also={[{ id: 'usr_sam', name: 'Sam Okafor' }]} onClose={() => undefined} />
        </Suspense>
      </div>
    </QueryClientProvider>
  );
}

export const EmailThisWeekly = { tags: ['vrt'], render: (): ReactNode => <Email /> };

/** Milo's change to a board, under its answer, with Undo. */
function MiloChange(): ReactNode {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } }));
  return (
    <QueryClientProvider client={client}>
      <div className="w-[360px] bg-bg p-4 leading-[normal]">
        <BoardChangeCard
          fresh={false}
          change={{ pageId: 'page_w', slug: 'weekly-sales', title: 'Weekly sales', changeId: 'chg_1', tool: 'add_figure', summary: { figures: [{ id: 'f1', title: 'Sales by product, this month vs last month' }], fields: ['added'] } }}
        />
      </div>
    </QueryClientProvider>
  );
}

export const MiloBoardChange = { tags: ['vrt'], render: (): ReactNode => <MiloChange /> };

/** A figure on no board yet, put on one. */
function Picker(): ReactNode {
  const [client] = useState(() => {
    const seeded = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    const board = { connectionId: 'conn_1', createdAt: 0, updatedAt: 0, editedBy: null, place: 'analytics', appKey: null, canEdit: true, canMove: true };
    seeded.setQueryData(['analytics', 'boards'], {
      boards: [
        { ...board, pageId: 'page_w', slug: 'weekly-sales', title: 'Weekly sales', figures: 8 },
        { ...board, pageId: 'page_c', slug: 'christmas', title: 'Christmas', figures: 3 },
      ],
      canCreate: true,
    });
    return seeded;
  });
  return (
    <QueryClientProvider client={client}>
      <div className="min-h-[480px] bg-bg leading-[normal]">
        <AddToBoard figure={{ title: 'Views and visitors over time', widget: 'line-chart', w: 12, h: 4, config: {} }} onClose={() => undefined} />
      </div>
    </QueryClientProvider>
  );
}

export const AddToABoard = { tags: ['vrt'], render: (): ReactNode => <Picker /> };

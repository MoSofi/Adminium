// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The builder's Data source dialog reading who comes back (a cohort, on the cohort card) and how far rows get (a
 * funnel, on the funnel card: by a choice column's stages, and by date columns over the board's period). The
 * connection's snapshot is put in the query cache first; nothing asks a server. Dark and right-to-left come from the
 * Storybook globals and the VRT matrix; each has a narrow story for a phone.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { getWidget, type WidgetDefinition } from '@adminium/widgets';
import type { QueryDescriptor } from '@adminium/engine/config';

import type { SchemaReply } from '../../studio/api.js';
import { BindingEditor } from './BindingEditor.js';

const CUSTOMERS = {
  id: 'public.customers',
  schema: 'public',
  name: 'customers',
  rowCountEstimate: 1_240,
  columns: [
    { name: 'id', logicalType: 'integer' },
    { name: 'name', logicalType: 'text' },
    { name: 'stage', logicalType: 'enum', enumRef: 'public.customer_stage' },
    { name: 'joined_at', logicalType: 'timestamptz' },
    { name: 'trial_at', logicalType: 'date' },
    { name: 'paid_at', logicalType: 'date' },
  ],
};
const ORDERS = {
  id: 'public.orders',
  schema: 'public',
  name: 'orders',
  rowCountEstimate: 8_310,
  columns: [
    { name: 'id', logicalType: 'integer' },
    { name: 'customer_id', logicalType: 'integer', references: { tableId: 'public.customers', column: 'id' } },
    { name: 'placed_at', logicalType: 'timestamptz' },
    { name: 'total', logicalType: 'decimal' },
  ],
};

const SCHEMA: SchemaReply = {
  connectionId: 'conn_1',
  snapshotId: 'snap_1',
  checksum: 'c1',
  createdAt: 0,
  source: 'introspection',
  appliedOverrides: 0,
  model: { tables: [CUSTOMERS, ORDERS], enums: [{ id: 'public.customer_stage', values: ['lead', 'trial', 'paying', 'renewed'] }] },
};

const source = { schema: 'public', name: 'customers', type: 'table' as const };

const COHORT = {
  v: 2,
  kind: 'cohort',
  connectionId: 'conn_1',
  source,
  shape: 'matrix',
  cohort: { first: 'joined_at', returns: { table: 'public.orders', link: 'customer_id', date: 'placed_at' }, unit: 'month', periods: 12, value: 'percent' },
} as QueryDescriptor;

const STAGES = {
  v: 2,
  kind: 'funnel',
  connectionId: 'conn_1',
  source,
  shape: 'categorical',
  funnel: { stages: { column: 'stage', steps: ['lead', 'trial', 'paying'] } },
} as QueryDescriptor;

const DATES = {
  v: 2,
  kind: 'funnel',
  connectionId: 'conn_1',
  source,
  shape: 'categorical',
  funnel: { dates: ['joined_at', 'trial_at', 'paid_at'], param: 'period' },
} as QueryDescriptor;

function Editor({ widget, binding, narrow = false }: { widget: string; binding: QueryDescriptor; narrow?: boolean }): ReactNode {
  const [client] = useState(() => {
    const made = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    made.setQueryData(['studio', 'schema', 'conn_1'], SCHEMA);
    return made;
  });
  return (
    <QueryClientProvider client={client}>
      <div className={narrow ? 'min-h-[760px] w-[390px] bg-bg leading-[normal]' : 'min-h-[760px] bg-bg leading-[normal]'}>
        <BindingEditor
          connectionId="conn_1"
          definition={getWidget(widget) as WidgetDefinition}
          widgetName={widget === 'chart-funnel' ? 'Funnel' : 'Cohort matrix'}
          binding={binding}
          onSave={() => undefined}
          onClear={() => undefined}
          onClose={() => undefined}
        />
      </div>
    </QueryClientProvider>
  );
}

const meta = { title: 'Builder/Data source/Cohorts and funnels' };
export default meta;

export const Cohort = { tags: ['vrt'], render: (): ReactNode => <Editor widget="chart-cohort-matrix" binding={COHORT} /> };
export const CohortNarrow = { tags: ['vrt'], render: (): ReactNode => <Editor widget="chart-cohort-matrix" binding={COHORT} narrow /> };
export const FunnelByStages = { tags: ['vrt'], render: (): ReactNode => <Editor widget="chart-funnel" binding={STAGES} /> };
export const FunnelByDates = { tags: ['vrt'], render: (): ReactNode => <Editor widget="chart-funnel" binding={DATES} /> };
export const FunnelNarrow = { tags: ['vrt'], render: (): ReactNode => <Editor widget="chart-funnel" binding={DATES} narrow /> };
/** Right to left, as an admin reading Adminium in Arabic sees it. */
export const CohortArabic = { tags: ['vrt'], globals: { dir: 'rtl' }, render: (): ReactNode => <Editor widget="chart-cohort-matrix" binding={COHORT} /> };

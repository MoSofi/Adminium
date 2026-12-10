// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `visitor-tiles` in its card: a week of visits held against the week before, the day nobody has come yet, and a
 * reader who sees some product views left out. Light, dark, narrow and right to left come from the globals.
 */
import { visitorTilesDemoData } from './visitor-tiles-config.js';
import { domainOpsTrackDefinitions } from './domain-ops-track.definitions.js';
import { WidgetHost } from '../../frame/WidgetHost.js';
import { buildRegistry } from '../../registry/index.js';

const registry = buildRegistry(domainOpsTrackDefinitions);

const meta = { title: 'Widgets/Domain/Visitor tiles' };
export default meta;

const config = { title: 'Visitors', subtitle: 'Your site and shop · vs the period before', format: { locale: 'en-US' } };

function Card({ data, width = 'w-[44rem]' }: { data: unknown; width?: string }) {
  return (
    <div className={`${width} bg-bg p-4`}>
      <WidgetHost widgetId="visitor-tiles" instanceId="visitors" config={config} registry={registry} data={{ status: 'success', data }} />
    </div>
  );
}

export const AWeek = { name: 'a week, against the week before', render: () => <Card data={visitorTilesDemoData(7)} /> };

export const NoVisitsYet = {
  name: 'day one — no visits yet',
  render: () => (
    <Card
      data={{ row: { views: 0, visitors: null, formsSent: 0, productViews: 0, viewsBefore: 0, visitorsBefore: null, formsSentBefore: 0, productViewsBefore: 0, leftOut: 0 } }}
    />
  ),
};

export const SomeLeftOut = {
  name: 'no estimate yet, some product views left out',
  render: () => <Card data={{ row: { ...visitorTilesDemoData(3).row, visitors: null, visitorsBefore: null, leftOut: 1 } }} />,
};

export const Narrow = { name: 'narrow', render: () => <Card data={visitorTilesDemoData(7)} width="w-[22rem]" /> };

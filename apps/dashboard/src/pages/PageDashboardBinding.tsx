// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `page-dashboard` binding: projects the page envelope onto the real
 * `PageDashboard` template from `@adminium/widgets`.
 *
 * Data flow: the host's `useDashboardData` (src/api/widgetData.ts) already
 * runs the ONE deduped `POST /api/v1/widget-data/batch` per page mount under
 * TanStack Query key `['widget-data', pageId, params]` — a live observer, so
 * WS `widget-data:*`/`table:*` invalidations refetch automatically. This
 * binding materializes those per-instance `WidgetDataState`s and hands them
 * to the template through its `states` prop (per-instance resolution:
 * `states` → adapter → demo), leaving the template's `adapter` unset so
 * unbound instances keep the deterministic demo-data path.
 *
 * Widget events re-enter the host sink (`adapters.onEvent`): record-open →
 * hrefForRecord navigation, drill-through → href push, mutate → CRUD + undo
 * toast (PageRenderer.usePageAdapters).
 *
 * The binding hands the resolved page + per-instance data states to the
 * `DashboardBuilder` shell: in view mode it renders the same live
 * `PageDashboard`; in edit mode it swaps in the builder (palette, inspector,
 * add/duplicate/remove, save/reset) over a demo-data working draft.
 */
import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter, useSearch } from '@tanstack/react-router';
import type { WidgetDataState, WidgetEvent } from '@adminium/widgets';
import { staffLinkPath } from '@adminium/widgets/page-config';

import { extractBindings } from '../api/pageDocument.js';
import { addOnNavOf, bootstrapQuery, findPageBySlug } from '../app/bootstrap.js';
import { splitAddress } from '../apps/installAddress.js';
import { useFigureMenu } from '../analytics/figureMenu.js';
import { useCommonWords } from '../i18n/commonWords.js';
import { t } from '../i18n/t.js';
import { DashboardBuilder } from './dashboard-builder/index.js';
import { openStaffTarget, staffTargetFor } from './staffLink.js';
import type { PageTemplateProps } from './template-types.js';


export function PageDashboardBinding({ page, adapters, canEditLayout, currency }: PageTemplateProps) {
  // A board's ⋯ menu draws Alert me, Add to a board and the board email: the Analytics words, deferred.
  useCommonWords();
  const dashboard = adapters.dashboard;
  const router = useRouter();
  // `?edit=board`: opened to be changed (the Analytics place's "Edit board", a board's "Edit in the builder").
  const startEditing = (useSearch({ strict: false }) as { edit?: unknown }).edit === 'board';
  /*
   * `@staff`: the owning app's staff screens, opened where the sidebar opens
   * them. Resolved here, in the dashboard template's own chunk, rather than in
   * the page host every template shares: only a dashboard draws a page link.
   */
  const { data: bootstrap } = useQuery(bootstrapQuery());
  // `@staff` and `@staff/<path>`: where each goes for this page's app, or null (another `@` address, a path that could leave the side).
  const staffAt = useCallback(
    (href: string) => {
      const path = staffLinkPath(href);
      return path === null || bootstrap === undefined ? null : staffTargetFor(bootstrap, page.id, path);
    },
    [bootstrap, page.id],
  );
  const linkAvailable = useCallback(
    (href: string) => {
      if (href.startsWith('@')) return staffAt(href) !== null;
      // A link to a page is drawn for a reader who may open that page: the pages they were sent are the ones they may.
      const [path = ''] = href.split(/[?#]/);
      const page = /^\/p\/([^/]+)/.exec(path);
      if (page !== null) return bootstrap !== undefined && findPageBySlug(bootstrap, decodeURIComponent(page[1]!)) !== null;
      // An add-on's own page — one with no place in the rail too: listed for whoever may open it.
      const own = /^\/add-ons\/([^/]+)\/([^/]+)/.exec(path);
      if (own !== null) return bootstrap !== undefined && addOnNavOf(bootstrap).pages.some((one) => one.addOnKey === splitAddress(decodeURIComponent(own[1]!)).key && one.ref === decodeURIComponent(own[2]!));
      return true;
    },
    [staffAt, bootstrap],
  );
  const onEvent = useCallback(
    (event: WidgetEvent) => {
      if (event.type === 'drill-through' && event.href.startsWith('@')) {
        // Another `@` address names something this host does not know: it
        // opens nothing (and `linkAvailable` kept its button from being drawn).
        const staff = staffAt(event.href);
        if (staff !== null) openStaffTarget(staff, (href) => router.history.push(href));
        return undefined;
      }
      // Forward the host's result so optimistic widgets (kanban) get the
      // mutate promise and can roll back a rejected move.
      return adapters.onEvent(event);
    },
    [adapters, router, staffAt],
  );
  const { requests, invalid, tooNew } = useMemo(() => extractBindings(page), [page]);

  const states = useMemo(() => {
    if (dashboard === null) return undefined;
    const record: Record<string, WidgetDataState> = {};
    const instanceIds = [...requests.map((request) => request.instanceId), ...invalid.keys(), ...tooNew];
    for (const instanceId of instanceIds) {
      const state = dashboard.stateFor(instanceId);
      if (state !== null) record[instanceId] = state;
    }
    return record;
  }, [dashboard, requests, invalid, tooNew]);

  // A figure's own ⋯ items on a board: Alert me, and its Excel file.
  const figureMenu = useFigureMenu(page.id === '' ? null : { pageId: page.id, title: t(page.title.key, page.title.fallback) });

  return (
    <>
    <DashboardBuilder
      page={page}
      canEditLayout={canEditLayout ?? false}
      startEditing={startEditing}
      decorate={figureMenu.decorate}
      states={states}
      day={adapters.dashboardDay ?? null}
      // An `@staff` link (`@staff/<path>` too) is drawn only when the owning app has staff screens.
      linkAvailable={linkAvailable}
      // The connection's currency: a money card that names none reads in it.
      {...(currency === undefined || currency === null ? {} : { currency })}
      onEvent={(instanceId, event) => {
        void instanceId;
        return onEvent(event);
      }}
    />
    {figureMenu.dialog}
    </>
  );
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A board figure's own ⋯ items: "Alert me" on a single number or a line over time (the Download submenu comes with
 * the card), and its Excel file through the server. No "Add to a board" here: the figure is on one already.
 */
import { BellPlus } from 'lucide-react';
import { lazy, Suspense, useCallback, useState, type ReactNode } from 'react';
import { DropdownMenuItem } from '@adminium/ui';
import type { FigureFile, PageDashboardProps } from '@adminium/widgets';

import { t } from '../i18n/t.js';
import { alertableOf, type AlertFigure } from './alertable.js';
import { downloadFigureExcel } from './figureFile.js';

const AlertMeLazy = lazy(() => import('./AlertMe.js'));

type Item = Parameters<NonNullable<PageDashboardProps['decorate']>>[0];

function excel(file: FigureFile): void {
  downloadFigureExcel(file).catch((error: unknown) => console.warn('[board] Excel download failed', error));
}

/** The items, and the dialog they open (drawn by the caller beside the board). */
export function useFigureMenu(board: { pageId: string; title: string } | null): { decorate: (item: Item) => { menu?: ReactNode; onExcel: (file: FigureFile) => void }; dialog: ReactNode } {
  const [alerting, setAlerting] = useState<AlertFigure | null>(null);
  const pageId = board?.pageId;
  const boardTitle = board?.title;
  const decorate = useCallback(
    (item: Item) => {
      const config = (item.config ?? {}) as { title?: unknown; binding?: unknown };
      const watched = alertableOf(config.binding);
      if (watched === null) return { onExcel: excel };
      const title = typeof config.title === 'string' && config.title !== '' ? config.title : item.widget;
      const figure: AlertFigure = {
        title,
        board: pageId === undefined || boardTitle === undefined ? null : { pageId, title: boardTitle },
        widgetId: item.i,
        connectionId: (config.binding as { connectionId: string }).connectionId,
        descriptor: watched.descriptor,
        compares: watched.compares,
      };
      return {
        onExcel: excel,
        menu: (
          <DropdownMenuItem icon={<BellPlus />} onSelect={() => setAlerting(figure)}>
            {t('analytics.alert.title', 'Alert me')}
          </DropdownMenuItem>
        ),
      };
    },
    [pageId, boardTitle],
  );
  const dialog =
    alerting === null ? null : (
      <Suspense fallback={null}>
        <AlertMeLazy figure={alerting} onClose={() => setAlerting(null)} />
      </Suspense>
    );
  return { decorate, dialog };
}

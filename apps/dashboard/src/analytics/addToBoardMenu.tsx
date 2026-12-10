// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Add to a board" for a figure's ⋯ menu, first in it: `item(figure)` is the menu item, `dialog` is drawn beside the
 * figures. Only for a figure on no board yet; the dialog's code loads when it is opened.
 */
import { LayoutDashboard } from 'lucide-react';
import { lazy, Suspense, useCallback, useState, type ReactNode } from 'react';
import { DropdownMenuItem } from '@adminium/ui';

import { t } from '../i18n/t.js';
import type { BoardFigure } from './api.js';

const AddToBoardLazy = lazy(() => import('./AddToBoard.js'));

export function useAddToBoard(): { item: (figure: BoardFigure) => ReactNode; dialog: ReactNode } {
  const [adding, setAdding] = useState<BoardFigure | null>(null);
  const item = useCallback(
    (figure: BoardFigure) => (
      <DropdownMenuItem icon={<LayoutDashboard />} onSelect={() => setAdding(figure)}>
        {t('analytics.addTo.title', 'Add to a board')}
      </DropdownMenuItem>
    ),
    [],
  );
  const dialog =
    adding === null ? null : (
      <Suspense fallback={null}>
        <AddToBoardLazy figure={adding} onClose={() => setAdding(null)} />
      </Suspense>
    );
  return { item, dialog };
}

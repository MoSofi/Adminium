// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What one change to a board did, as a kind and the figure it names: shared by History's rows (in the Analytics
 * place's words, `./boardWords.ts`) and Milo's change cards (in the assistant's own words). No words here, so the
 * assistant's card, which is not behind the place's lazy load, reads none of the place's deferred words.
 */
import type { BoardChangeView } from './api.js';

export type BoardChangeKind = 'made' | 'restoredVersion' | 'period' | 'added' | 'removed' | 'movedOne' | 'moved' | 'changedOne' | 'changed';

export function boardChangeOf(change: Pick<BoardChangeView, 'tool' | 'summary'>): { kind: BoardChangeKind; title: string; n: number } {
  const title = change.summary.figures[0]?.title ?? '';
  const n = change.summary.figures.length;
  const fields = change.summary.fields;
  const kind: BoardChangeKind =
    change.tool === 'make_board'
      ? 'made'
      : change.tool === 'restore'
        ? 'restoredVersion'
        : change.tool === 'set_board_period'
          ? 'period'
          : change.tool === 'add_figure' || change.tool === 'add_to_board' || (fields.length === 1 && fields[0] === 'added' && n === 1)
            ? 'added'
            : fields.length === 1 && fields[0] === 'removed' && n === 1
              ? 'removed'
              : fields.length === 1 && fields[0] === 'moved'
                ? n === 1
                  ? 'movedOne'
                  : 'moved'
                : n === 1
                  ? 'changedOne'
                  : 'changed';
  return { kind, title, n };
}

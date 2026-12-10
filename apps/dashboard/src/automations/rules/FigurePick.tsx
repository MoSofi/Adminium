// SPDX-License-Identifier: AGPL-3.0-only
/**
 * New rule › "A figure crosses a line": a board, one of its cards that is a single number (or a line over time,
 * watched as its last period), above / below / changes by %, and the line. The rule then reads the figure as the
 * person who saves it, every 15 minutes.
 */
import { useQuery } from '@tanstack/react-query';
import { Input, Select } from '@adminium/ui';
import type { ReactNode } from 'react';

import { alertableOf } from '../../analytics/alertable.js';
import { boardsQuery } from '../../analytics/api.js';
import { pageQuery } from '../../api/pages.js';
import { t } from '../../i18n/t.js';

export interface FigureChoice {
  pageId: string;
  widgetId: string;
  title: string;
  connectionId: string;
  descriptor: Record<string, unknown>;
  compares: boolean;
}

export interface FigurePickProps {
  pageId: string;
  onPage: (pageId: string) => void;
  figure: FigureChoice | null;
  onFigure: (figure: FigureChoice | null) => void;
  crosses: 'above' | 'below' | 'change';
  onCrosses: (crosses: 'above' | 'below' | 'change') => void;
  line: string;
  onLine: (line: string) => void;
}

/** A board's cards that can be watched as one number. */
function figuresOf(items: unknown, pageId: string): FigureChoice[] {
  if (!Array.isArray(items)) return [];
  const out: FigureChoice[] = [];
  for (const item of items as { i?: unknown; widget?: unknown; config?: { title?: unknown; binding?: unknown } }[]) {
    const watched = alertableOf(item.config?.binding);
    if (watched === null || typeof item.i !== 'string') continue;
    const title = typeof item.config?.title === 'string' && item.config.title !== '' ? item.config.title : String(item.widget);
    out.push({ pageId, widgetId: item.i, title, connectionId: (item.config?.binding as { connectionId: string }).connectionId, descriptor: watched.descriptor, compares: watched.compares });
  }
  return out;
}

export function FigurePick({ pageId, onPage, figure, onFigure, crosses, onCrosses, line, onLine }: FigurePickProps): ReactNode {
  const boards = useQuery(boardsQuery());
  const page = useQuery({ ...pageQuery(pageId), enabled: pageId !== '' });
  const document = page.data?.status === 'ok' ? page.data.page : null;
  const layout = (document?.config as { layout?: { items?: unknown } } | undefined)?.layout;
  const figures = document === null ? [] : figuresOf(layout?.items, pageId);
  return (
    <div className="flex flex-col gap-3" data-testid="new-rule-figure">
      <label className="block">
        <span className="mb-1.5 block text-xs font-semibold">{t('automations:modal.figure.board', 'Board')}</span>
        <Select
          value={pageId}
          onChange={(event) => {
            onPage(event.target.value);
            onFigure(null);
          }}
        >
          <option value="">{t('automations:modal.figure.pickBoard', 'Pick a board')}</option>
          {(boards.data?.boards ?? []).map((board) => (
            <option key={board.pageId} value={board.pageId}>
              {board.title}
            </option>
          ))}
        </Select>
      </label>
      {pageId === '' ? null : (
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold">{t('automations:modal.figure.card', 'Figure')}</span>
          <Select value={figure?.widgetId ?? ''} onChange={(event) => onFigure(figures.find((one) => one.widgetId === event.target.value) ?? null)}>
            <option value="">{figures.length === 0 && !page.isPending ? t('automations:modal.figure.none', 'This board has no single numbers') : t('automations:modal.figure.pick', 'Pick a figure')}</option>
            {figures.map((one) => (
              <option key={one.widgetId} value={one.widgetId}>
                {one.title}
              </option>
            ))}
          </Select>
        </label>
      )}
      {figure === null ? null : (
        <div className="flex gap-2">
          <label className="block flex-1">
            <span className="mb-1.5 block text-xs font-semibold">{t('automations:modal.figure.direction', 'Direction')}</span>
            <Select value={crosses} onChange={(event) => onCrosses(event.target.value as 'above' | 'below' | 'change')}>
              <option value="above">{t('automations:modal.figure.above', 'above')}</option>
              <option value="below">{t('automations:modal.figure.below', 'below')}</option>
              {figure.compares ? <option value="change">{t('automations:modal.figure.change', 'changes by %')}</option> : null}
            </Select>
          </label>
          <label className="block w-[120px]">
            <span className="mb-1.5 block text-xs font-semibold">{t('automations:modal.figure.line', 'Line')}</span>
            <Input inputMode="decimal" value={line} onChange={(event) => onLine(event.target.value)} />
          </label>
        </div>
      )}
    </div>
  );
}

/** The line as a number, or null when it is not one (a change needs more than 0). */
export function lineOf(line: string, crosses: 'above' | 'below' | 'change'): number | null {
  const value = Number(line.replace(',', '.'));
  if (line.trim() === '' || !Number.isFinite(value) || (crosses === 'change' && value <= 0)) return null;
  return value;
}

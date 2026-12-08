// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The canvas bar: All frames / Desktop / Tablet / Phone, the zoom
 * (out, the real scale, in, Fit), Undo and Redo, and the status line at the
 * end ("Designer is ready", or the landing page's save state).
 */
import type { KeyboardEvent, ReactNode } from 'react';
import { Minus, Plus, Redo2, Undo2 } from 'lucide-react';

import { t } from '../../i18n/t.js';
import { frameName } from './Frames.js';
import { zoomStep, zoomText, type FrameChoice } from './model.js';
import type { CanvasView } from './useCanvasView.js';

const CHOICES: readonly FrameChoice[] = ['all', 'desktop', 'tablet', 'phone'];

export function choiceName(choice: FrameChoice): string {
  return choice === 'all' ? t('designer:canvas.allFrames', 'All frames') : frameName(choice);
}

const SEG = 'inline-flex h-7 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-[9px] text-xs font-bold';
const SEG_ON = 'bg-surface text-fg shadow-[0_1px_2px_rgba(20,20,35,.1),0_0_0_1px_var(--border)]';
const SEG_OFF = 'text-fg-muted';
const ICON = 'flex size-[30px] shrink-0 items-center justify-center rounded-[9px] border border-transparent text-fg-muted hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-45';

export function Sep(): ReactNode {
  return <span aria-hidden="true" className="h-5 w-px bg-border-strong" />;
}

export interface CanvasBarProps {
  view: CanvasView;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  /** Undo and Redo are left out (a reader has none). */
  noHistory?: boolean;
  status: ReactNode;
}

export function CanvasBar(props: CanvasBarProps): ReactNode {
  const { view } = props;
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = CHOICES.indexOf(view.frames);
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const dir = getComputedStyle(event.currentTarget).direction === 'rtl' ? -step : step;
    const next = CHOICES[(at + dir + CHOICES.length) % CHOICES.length] ?? 'all';
    view.setFrames(next);
    event.currentTarget.querySelector<HTMLElement>(`[data-choice="${next}"]`)?.focus();
  };
  return (
    <div className="relative z-20 flex min-h-11 shrink-0 items-center gap-2.5 border-b border-border bg-surface px-3">
      <div role="radiogroup" aria-label={t('designer:canvas.framesAria', 'Frames')} onKeyDown={onKey} className="flex shrink-0 gap-0.5 rounded-[10px] bg-surface-3 p-0.5">
        {CHOICES.map((choice) => (
          <button
            key={choice}
            type="button"
            role="radio"
            data-choice={choice}
            aria-checked={view.frames === choice}
            tabIndex={view.frames === choice ? 0 : -1}
            onClick={() => view.setFrames(choice)}
            className={`${SEG} ${view.frames === choice ? SEG_ON : SEG_OFF}`}
          >
            {choiceName(choice)}
          </button>
        ))}
      </div>
      <Sep />
      <div role="group" aria-label={t('designer:canvas.zoomAria', 'Zoom')} className="flex items-center gap-0.5">
        <button type="button" aria-label={t('designer:canvas.zoomOut', 'Zoom out')} title={t('designer:canvas.zoomOut', 'Zoom out')} onClick={() => view.setZoom(zoomStep(view.zoom, -1))} className={ICON}>
          <Minus aria-hidden="true" className="size-[15px]" />
        </button>
        <span dir="ltr" aria-live="polite" className="min-w-10 text-center font-mono text-xs font-semibold text-fg">
          {zoomText(view.zoom)}
        </span>
        <button type="button" aria-label={t('designer:canvas.zoomIn', 'Zoom in')} title={t('designer:canvas.zoomIn', 'Zoom in')} onClick={() => view.setZoom(zoomStep(view.zoom, 1))} className={ICON}>
          <Plus aria-hidden="true" className="size-[15px]" />
        </button>
        <button type="button" aria-pressed={view.fit} onClick={view.fitToArea} className="inline-flex h-[30px] items-center rounded-[9px] border border-transparent px-2.5 text-[12.5px] font-bold text-fg hover:bg-surface-2">
          {t('designer:canvas.fit', 'Fit')}
        </button>
      </div>
      {props.noHistory === true ? null : (
        <>
          <Sep />
          <button type="button" aria-label={t('designer:canvas.undo', 'Undo')} title={t('designer:canvas.undo', 'Undo')} disabled={!props.canUndo} onClick={props.onUndo} className={ICON}>
            <Undo2 aria-hidden="true" className="size-[15px] rtl:-scale-x-100" />
          </button>
          <button type="button" aria-label={t('designer:canvas.redo', 'Redo')} title={t('designer:canvas.redo', 'Redo')} disabled={!props.canRedo} onClick={props.onRedo} className={ICON}>
            <Redo2 aria-hidden="true" className="size-[15px] rtl:-scale-x-100" />
          </button>
        </>
      )}
      <span role="status" className="ms-auto whitespace-nowrap text-[12.5px] font-semibold text-fg-muted">
        {props.status}
      </span>
    </div>
  );
}

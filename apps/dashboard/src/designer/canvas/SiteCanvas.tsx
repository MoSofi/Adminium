// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE CANVAS SHELL.
 *
 * One core for both adapters: the site mode in the Designer and the
 * landing mode lent to the Pages add-on. The host draws its own top bar (the
 * Designer's top bar with the Publish toolbar, or landing mode's bar) and the
 * panels; the shell draws the canvas bar, the frames on their dotted ground,
 * the selection and its tools, the "Designer is working… Stop" bar (
 * while a turn runs, nothing on the canvas changes, and the panels'
 * selection stays live), the toasts, and the line a screen reader hears after
 * each change.
 *
 * Narrow: one frame, the panels as sheets from the bottom bar, the
 * host's Publish and More beside them.
 *
 * Every change goes through the core's document (`useCanvasDoc`): the tool
 * bar's Move, Duplicate, Wrap and Delete are the site format's operations, and Undo/Redo
 * their inverses.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { LoaderCircle, RefreshCw, Undo2 } from 'lucide-react';
import { findNode, type SiteNode, type SiteProfile, type Word } from '@adminium/site';
import type { SiteSlots } from '@adminium/site/render';
import '@adminium/site/site.css';

import { t } from '../../i18n/t.js';
import { CanvasBar } from './CanvasBar.js';
import { Frames } from './Frames.js';
import { toolOps, type CanvasDoc, type SelectionTool, type SiteFrame } from './model.js';
import { BTN_SEC } from './PublishBar.js';
import type { CanvasView } from './useCanvasView.js';

export const DOTS = 'bg-surface-3 bg-[radial-gradient(var(--border-strong)_1px,transparent_1px)] bg-[length:16px_16px]';

export interface CanvasSheet {
  key: string;
  label: string;
  icon: ReactNode;
  body: ReactNode;
  /** The Agent sheet takes the whole height. */
  full?: boolean;
}

export interface SiteCanvasProps {
  doc: CanvasDoc;
  view: CanvasView;
  page: string;
  language: string;
  scheme: 'light' | 'dark';
  slots?: SiteSlots | undefined;
  /** The host's own bar over the canvas bar. */
  topBar: ReactNode;
  /** The canvas bar's status line. */
  status: ReactNode;
  /** Wide: the panels beside the canvas. */
  left?: ReactNode;
  right?: ReactNode;
  /** Narrow: the panels as sheets, and the host's actions after them. */
  narrow?: boolean;
  sheets?: readonly CanvasSheet[];
  narrowActions?: ReactNode;
  /** A reader: nothing changes, no tool bar. */
  readOnly?: boolean;
  /** The host draws Undo and Redo itself (landing mode puts them in its top bar). */
  noHistory?: boolean;
  /** A Designer turn runs. */
  locked?: boolean;
  onStop?: () => void;
  /** Lines over the frames (a reader's band, an older page's note). */
  notices?: ReactNode;
  /** "Ask the Designer" / "Ask Milo". */
  askLabel: string;
  onAsk?: (id: string) => void;
  markFor?: (node: SiteNode, selected: boolean) => ReactNode;
  /** Preview as visitor: the host's bar and the published copy, instead of the canvas. */
  preview?: { bar: ReactNode; body: ReactNode } | null;
  /** Over everything: the host's dialogs. */
  dialogs?: ReactNode;
  /** The document's profile (which links its words may hold). */
  profile?: SiteProfile;
  /** A class on each frame's site root: the host's look for the page, so the frames draw it as visitors see it. */
  siteClassName?: string;
  /** Under the frames: the host's "+" to insert a section. */
  after?: ReactNode;
  /** The edited frame was drawn: the host may measure it (the render report). */
  onDrawn?: ((frame: SiteFrame, root: HTMLElement) => void) | undefined;
}

function said(tool: SelectionTool): string {
  switch (tool) {
    case 'up':
      return t('designer:canvas.said.up', 'Moved up.');
    case 'down':
      return t('designer:canvas.said.down', 'Moved down.');
    case 'duplicate':
      return t('designer:canvas.said.duplicate', 'Duplicated.');
    case 'wrap':
      return t('designer:canvas.said.wrap', 'Wrapped in a stack.');
    case 'delete':
      return t('designer:canvas.said.delete', 'Deleted.');
    case 'ask':
      return '';
  }
}

export function SiteCanvas(props: SiteCanvasProps): ReactNode {
  const { doc, view } = props;
  const area = useRef<HTMLElement>(null);
  const [sheet, setSheet] = useState<string | null>(null);
  const editable = props.readOnly !== true && props.locked !== true;
  const [editing, setEditing] = useState<string | null>(null);
  // The words' editor closes when the selection moves or editing stops.
  if (editing !== null && (editing !== view.selected || !editable)) setEditing(null);
  const onWord = (node: SiteNode, word: Word | null) => {
    const key = node.kind === 'button' || node.kind === 'link' ? node.label : 'text' in node ? node.text : null;
    if (typeof key !== 'string') return;
    const outcome = doc.apply([{ op: 'word', language: props.language, key, value: word }]);
    if (outcome.ok) view.say(t('designer:canvas.said.words', 'Words kept.'));
    else view.toast('warn', t('designer:canvas.couldNot', 'Couldn’t change that: {reason}', { reason: outcome.message }));
  };

  useEffect(() => {
    const el = area.current;
    if (el === null) return;
    view.measure(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(() => view.measure(el.clientWidth));
    watch.observe(el);
    return () => watch.disconnect();
  }, [view.measure, props.preview]);
  // A selection whose node is gone (deleted, undone, reloaded) is let go.
  useEffect(() => {
    if (view.selected !== null && findNode(doc.document, view.selected) === null) view.select(null);
  }, [doc.document, view]);

  const toolsFor = (id: string): ReadonlySet<SelectionTool> => {
    const out = new Set<SelectionTool>();
    for (const tool of ['up', 'down', 'duplicate', 'wrap', 'delete'] as const) if (toolOps(doc.document, id, tool) !== null) out.add(tool);
    if (props.onAsk !== undefined) out.add('ask');
    return out;
  };
  const onTool = (tool: SelectionTool, id: string) => {
    if (tool === 'ask') {
      props.onAsk?.(id);
      return;
    }
    const ops = toolOps(doc.document, id, tool);
    if (ops === null) return;
    const outcome = doc.apply(ops);
    if (!outcome.ok) {
      view.toast('warn', t('designer:canvas.couldNot', 'Couldn’t change that: {reason}', { reason: outcome.message }));
      return;
    }
    if (tool === 'delete') view.select(null);
    view.say(said(tool));
  };
  const undo = () => {
    const outcome = doc.undo();
    if (outcome === null) return;
    if (outcome.ok) view.say(t('designer:canvas.said.undo', 'Undone.'));
    else view.toast('warn', t('designer:canvas.undoChanged', 'Couldn’t undo: that part changed since.'));
  };
  const redo = () => {
    const outcome = doc.redo();
    if (outcome === null) return;
    if (outcome.ok) view.say(t('designer:canvas.said.redo', 'Redone.'));
    else view.toast('warn', t('designer:canvas.redoChanged', 'Couldn’t redo: that part changed since.'));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!editable) return;
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, select, [contenteditable="true"]') !== null) return;
    if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z') return;
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
  };

  const canvasBar = (
    <CanvasBar view={view} canUndo={editable && doc.canUndo} canRedo={editable && doc.canRedo} onUndo={undo} onRedo={redo} noHistory={props.readOnly === true || props.noHistory === true} status={props.locked === true ? '' : props.status} />
  );
  const stage = (
    <section ref={area} aria-label={t('designer:canvas.canvasAria', 'Canvas')} className={`relative min-w-0 flex-1 overflow-auto ${DOTS}`}>
      {props.locked === true ? (
        <div role="status" className="absolute inset-x-3 top-2.5 z-30 flex items-center gap-2.5 rounded-xl border border-border-strong bg-surface py-[7px] pe-2 ps-3.5 text-[13px] font-bold shadow-[0_10px_28px_-14px_rgba(20,20,35,.4)]">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin text-accent" />
          {t('designer:canvas.working', 'Designer is working…')}
          {props.onStop !== undefined ? (
            <button type="button" onClick={props.onStop} className={`${BTN_SEC} ms-auto h-[30px] px-2.5`}>
              <span aria-hidden="true" className="size-[9px] rounded-[2px] bg-current" />
              {t('designer:canvas.stop', 'Stop')}
            </button>
          ) : null}
        </div>
      ) : null}
      {props.notices !== undefined ? <div className="px-[18px] pt-3">{props.notices}</div> : null}
      <div className={props.locked === true ? 'pt-6' : undefined}>
        <Frames
          document={doc.document}
          page={props.page}
          language={props.language}
          scheme={props.scheme}
          slots={props.slots}
          view={view}
          live={props.locked !== true}
          editable={editable}
          showTools={props.readOnly !== true}
          askLabel={props.askLabel}
          onTool={onTool}
          toolsFor={toolsFor}
          markFor={props.markFor}
          editing={editing}
          onEditText={setEditing}
          onWord={onWord}
          profile={props.profile ?? 'site'}
          siteClassName={props.siteClassName}
          onDrawn={props.onDrawn}
        />
        {props.after === undefined ? null : <div className="px-[18px] pb-8">{props.after}</div>}
      </div>
      <div role="status" aria-live="polite" className="pointer-events-none absolute inset-x-0 bottom-[22px] z-30 flex flex-col items-center gap-2">
        {view.toasts.map((one) => (
          <div key={one.id} className="pointer-events-auto flex max-w-[440px] items-center gap-2 rounded-xl border border-white/10 bg-[#1c1c22] px-[15px] py-[11px] text-[13px] font-semibold text-white shadow-[0_12px_34px_rgba(10,10,20,.34)]">
            {one.tone === 'warn' ? <Undo2 aria-hidden="true" className="size-4 shrink-0 text-[#e0a458] rtl:-scale-x-100" /> : <RefreshCw aria-hidden="true" className="size-4 shrink-0 text-[#6ea8ff]" />}
            <span>{one.text}</span>
          </div>
        ))}
      </div>
      <p aria-live="polite" className="sr-only">
        {view.said}
      </p>
    </section>
  );

  if (props.narrow === true) {
    const open = props.sheets?.find((one) => one.key === sheet) ?? null;
    return (
      <div onKeyDown={onKeyDown} className="relative flex h-full min-h-0 flex-col overflow-clip bg-bg text-fg">
        {props.topBar}
        {props.preview != null ? props.preview.bar : null}
        {props.preview != null ? props.preview.body : stage}
        <div className="relative z-[45] flex h-16 shrink-0 items-center gap-1.5 border-t border-border bg-surface px-2.5">
          <div role="group" aria-label={t('designer:canvas.panels', 'Panels')} className="flex min-w-0 flex-auto gap-0.5 rounded-[10px] bg-surface-3 p-0.5">
            {props.sheets?.map((one) => (
              <button
                key={one.key}
                type="button"
                aria-expanded={sheet === one.key}
                aria-controls="site-canvas-sheet"
                onClick={() => setSheet((cur) => (cur === one.key ? null : one.key))}
                className={`inline-flex h-[34px] flex-1 items-center justify-center gap-1 rounded-lg px-1 text-xs font-bold ${sheet === one.key ? 'bg-surface text-fg shadow-[0_1px_2px_rgba(20,20,35,.1),0_0_0_1px_var(--border)]' : 'text-fg-muted'}`}
              >
                {one.icon}
                {one.label}
              </button>
            ))}
          </div>
          {props.narrowActions}
        </div>
        {open !== null ? (
          <div
            id="site-canvas-sheet"
            role="dialog"
            aria-label={open.label}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setSheet(null);
            }}
            className={`absolute inset-x-0 bottom-16 z-40 flex flex-col rounded-t-[20px] bg-surface shadow-[0_-16px_40px_-12px_rgba(10,10,20,.35),0_0_0_1px_var(--border)] ${open.full === true ? 'h-[calc(100%-124px)]' : 'h-[62%]'}`}
          >
            <div className="flex shrink-0 flex-col items-center gap-1.5 border-b border-border px-4 py-2">
              <span aria-hidden="true" className="h-[5px] w-10 rounded-[3px] bg-fg-subtle opacity-60" />
              <h2 className="m-0 self-start text-sm font-extrabold">{open.label}</h2>
            </div>
            <div className="min-h-0 flex-auto overflow-y-auto">{open.body}</div>
          </div>
        ) : null}
        {props.dialogs}
      </div>
    );
  }

  return (
    <div onKeyDown={onKeyDown} className="relative flex h-full min-h-0 flex-col overflow-clip bg-bg text-fg">
      {props.topBar}
      {props.preview != null ? props.preview.bar : canvasBar}
      <div className="flex min-h-0 flex-auto">
        {props.preview != null ? (
          props.preview.body
        ) : (
          <>
            {props.left}
            {stage}
            {props.right}
          </>
        )}
      </div>
      {props.dialogs}
    </div>
  );
}

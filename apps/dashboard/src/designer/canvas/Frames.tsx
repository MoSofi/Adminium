// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The frames: Desktop, Tablet and Phone, each the site drawn by
 * the same renderer visitors get, at its own width. The frame's width is the
 * site root's container width, so the site's own container queries choose
 * the layout: nothing here measures a width to pick one.
 *
 * Only the edited frame is live: it takes hover and clicks and is reachable by
 * keyboard. The others are `inert` and `aria-hidden`, and a click on their
 * label makes them the edited one. Links and forms inside a frame never
 * navigate or send.
 *
 * Over the edited frame: the hover ring, the selection ring with its chip,
 * and the floating tool bar (Move up, Move down, Duplicate, Wrap in a stack,
 * Ask, Delete). They are drawn over the frame, measured from the node's box,
 * never inside the site's own markup.
 */
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { ArrowDown, ArrowUp, Copy, Group, Pencil, Sparkles, Trash2 } from 'lucide-react';
import { findNode, type SiteDocument, type SiteNode, type SiteProfile, type Word } from '@adminium/site';
import { SiteView, type SiteSlots } from '@adminium/site/render';

import { t } from '../../i18n/t.js';
import { FRAME_WIDTHS, framesShown, type SelectionTool, type SiteFrame } from './model.js';
import { editableWord, TextEditor } from './TextEditor.js';
import type { CanvasView } from './useCanvasView.js';

export function frameName(frame: SiteFrame): string {
  switch (frame) {
    case 'desktop':
      return t('designer:canvas.desktop', 'Desktop');
    case 'tablet':
      return t('designer:canvas.tablet', 'Tablet');
    case 'phone':
      return t('designer:canvas.phone', 'Phone');
  }
}

/** Every "appear" held still (drawn as it ends) until Play runs it: the site's canvas mode would hold it at its first, unseen frame. */
const STILL = '[&_[class*=m-appear-]]:animate-none! [&_.m-stagger>*]:animate-none!';

/** The chip over a selected node: "Heading · H1", "Hero · Stack", "Button". */
export function nodeChip(node: SiteNode): string {
  if (node.kind === 'text' && node.as === 'heading') return `${t('designer:canvas.kind.heading', 'Heading')} · H${node.level}`;
  const kind = kindName(node);
  return node.name !== undefined && node.name !== '' && node.kind !== 'text' ? `${node.name} · ${kind}` : kind;
}

export function kindName(node: SiteNode): string {
  switch (node.kind) {
    case 'section':
      return t('designer:canvas.kind.section', 'Section');
    case 'stack':
      return t('designer:canvas.kind.stack', 'Stack');
    case 'grid':
      return t('designer:canvas.kind.grid', 'Grid');
    case 'text':
      return node.as === 'list' ? t('designer:canvas.kind.list', 'List') : t('designer:canvas.kind.text', 'Text');
    case 'picture':
      return t('designer:canvas.kind.picture', 'Picture');
    case 'button':
      return t('designer:canvas.kind.button', 'Button');
    case 'link':
      return t('designer:canvas.kind.link', 'Link');
    case 'form':
      return t('designer:canvas.kind.form', 'Form');
    case 'disclosure':
      return t('designer:canvas.kind.question', 'Question');
    case 'quote':
      return t('designer:canvas.kind.quote', 'Quote');
    case 'nav':
      return t('designer:canvas.kind.nav', 'Navigation');
    case 'part':
      return t('designer:canvas.kind.part', 'Part');
    case 'rows':
    case 'row':
    case 'groups':
    case 'board':
    case 'field':
      return t('designer:canvas.kind.data', 'Data');
    default:
      return t('designer:canvas.kind.element', 'Element');
  }
}

export interface FramesProps {
  document: SiteDocument;
  page: string;
  language: string;
  scheme: 'light' | 'dark';
  slots?: SiteSlots | undefined;
  view: CanvasView;
  /** Whether a click selects (off while the Designer works). */
  live: boolean;
  /** Whether the tool bar's changes are allowed (off for a reader and while the Designer works). */
  editable: boolean;
  /** Whether a reader sees the tool bar at all (readers get none). */
  showTools: boolean;
  askLabel: string;
  onTool: (tool: SelectionTool, id: string) => void;
  /** The tools a node may use now (Move up is off for the first, and so on). */
  toolsFor: (id: string) => ReadonlySet<SelectionTool>;
  /** Drawn on a node's top edge while it is selected or hovered: the AI chip and its card. */
  markFor?: ((node: SiteNode, selected: boolean) => ReactNode) | undefined;
  /** The node whose words are being edited over the frame. */
  editing?: string | null;
  onEditText?: (id: string | null) => void;
  /** Keeps an element's words (null: this language takes the first language's). */
  onWord?: (node: SiteNode, word: Word | null) => void;
  profile?: SiteProfile;
  /** The edited frame was drawn (its document, page, language, theme or width changed): the host may measure it. */
  onDrawn?: ((frame: SiteFrame, root: HTMLElement) => void) | undefined;
}

export function Frames(props: FramesProps): ReactNode {
  const { view } = props;
  return (
    <div className="flex items-start gap-[22px] px-[18px] pt-[46px] pb-8">{/* gap-[22px] is FRAME_GAP */}
      {framesShown(view.frames).map((frame) => (
        <FrameBox key={frame} {...props} frame={frame} edited={frame === view.edited} />
      ))}
    </div>
  );
}

function FrameBox(props: FramesProps & { frame: SiteFrame; edited: boolean }): ReactNode {
  const { frame, edited, view } = props;
  const width = FRAME_WIDTHS[frame];
  const name = frameName(frame);
  const box = useRef<HTMLDivElement>(null);
  const { onDrawn } = props;
  useEffect(() => {
    if (edited && box.current !== null) onDrawn?.(frame, box.current);
  }, [edited, frame, onDrawn, props.document, props.page, props.language, props.scheme]);

  const nodeAt = (target: EventTarget | null): string | null => {
    const el = target instanceof Element ? target.closest('[data-node-id]') : null;
    return el === null || !box.current?.contains(el) ? null : el.getAttribute('data-node-id');
  };
  const onClick = (event: MouseEvent) => {
    // A link or a form inside a frame never navigates or sends.
    event.preventDefault();
    if (!props.live) return;
    view.select(nodeAt(event.target));
  };
  const editText = (id: string | null) => {
    if (id === null || !props.live || !props.editable || props.onEditText === undefined) return false;
    const node = findNode(props.document, id)?.node;
    if (node === undefined || editableWord(node) === null) return false;
    view.select(id);
    props.onEditText(id);
    return true;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' && editText(view.selected)) {
      event.preventDefault();
      return;
    }
    const order = [...(box.current?.querySelectorAll('[data-node-id]') ?? [])].map((el) => el.getAttribute('data-node-id') ?? '');
    if (event.key === 'Escape') {
      view.select(null);
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const at = view.selected === null ? -1 : order.indexOf(view.selected);
    const next = event.key === 'ArrowDown' ? Math.min(order.length - 1, at + 1) : Math.max(0, at - 1);
    if (order[next] !== undefined) view.select(order[next]);
  };

  return (
    <div className={`relative flex shrink-0 flex-col gap-1.5 ${edited ? 'z-[3]' : 'z-[1]'}`}>
      <FrameLabel frame={frame} width={width} edited={edited} onEdit={() => view.setEdited(frame)} />
      <div className="relative">
        <div
          ref={box}
          {...(edited
            ? { role: 'group', tabIndex: 0, 'aria-label': t('designer:canvas.frameEditing', '{frame} frame, editing', { frame: name }), onKeyDown }
            : { inert: true, 'aria-hidden': true })}
          onClick={onClick}
          onDoubleClick={edited ? (event) => editText(nodeAt(event.target)) : undefined}
          onSubmit={(event) => event.preventDefault()}
          onMouseMove={edited && props.live ? (event) => view.hover(nodeAt(event.target)) : undefined}
          onMouseLeave={edited ? () => view.hover(null) : undefined}
          className={`w-[var(--adm-fw)] ${edited ? 'rounded-md shadow-[0_0_0_2px_var(--accent),0_14px_34px_-18px_rgba(20,20,35,.45)]' : 'rounded-md opacity-55 shadow-[0_0_0_1px_var(--border-strong)]'}`}
          style={{ '--adm-fw': `${width * view.zoom}px` }}
        >
          <div className={`w-[var(--adm-w)] overflow-hidden rounded-md [zoom:var(--adm-zoom)] ${view.playing ? '' : STILL}`} style={{ '--adm-zoom': String(view.zoom), '--adm-w': `${width}px`, '--site-motion-play': 'running' }}>
            <SiteView document={props.document} page={props.page} language={props.language} mode="canvas" scheme={props.scheme} idPrefix={`${frame}-`} {...(props.slots !== undefined ? { slots: props.slots } : {})} />
          </div>
        </div>
        {edited ? <Marks {...props} box={box} /> : null}
      </div>
    </div>
  );
}

function FrameLabel(props: { frame: SiteFrame; width: number; edited: boolean; onEdit: () => void }): ReactNode {
  const name = frameName(props.frame);
  const label = props.edited
    ? t('designer:canvas.frameLabelEditing', '{frame} · {width}, editing', { frame: name, width: props.width })
    : t('designer:canvas.frameLabel', '{frame} · {width}. Click to edit this frame', { frame: name, width: props.width });
  return (
    <button
      type="button"
      aria-label={label}
      aria-current={props.edited ? 'true' : undefined}
      title={props.edited ? undefined : t('designer:canvas.clickEdit', 'Click to edit this frame')}
      onClick={props.edited ? undefined : props.onEdit}
      className={`-ms-1.5 inline-flex min-h-6 items-center gap-1.5 self-start whitespace-nowrap rounded-[7px] border border-transparent px-1.5 py-0.5 text-[11.5px] font-bold ${props.edited ? 'cursor-default text-fg' : 'cursor-pointer text-fg-muted hover:border-border-strong hover:bg-surface'}`}
    >
      {/* Spaces between the parts: the visible words, read in order, are the label's (whitespace in a flex box draws nothing). */}
      {name}{' '}
      <span aria-hidden="true">·</span>{' '}
      <span dir="ltr" className="font-mono font-semibold">
        {props.width}
      </span>{' '}
      {props.edited ? (
        <span className="inline-flex h-[18px] items-center gap-[3px] rounded-full bg-accent px-1.5 text-[10.5px] font-extrabold text-accent-fg">
          <Pencil aria-hidden="true" className="size-2.5" />
          {t('designer:canvas.editing', 'Editing')}
        </span>
      ) : null}
    </button>
  );
}

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const px = (n: number): string => `${n}px`;
/** Placed by `--adm-t/l/w/h` (the style rule allows custom properties only), measured from the
 * left: the overlay is `dir="ltr"`, so `start` is the left edge in either UI direction. */
const AT = 'top-[var(--adm-t)] start-[var(--adm-l)]';
const BOX = `${AT} h-[var(--adm-h)] w-[var(--adm-w)]`;

/** A node's box inside the frame, in the frame's screen pixels. */
function boxOf(frame: HTMLElement, id: string | null): Box | null {
  if (id === null) return null;
  const el = frame.querySelector(`[data-node-id="${CSS.escape(id)}"]`);
  if (el === null) return null;
  const a = frame.getBoundingClientRect();
  const b = el.getBoundingClientRect();
  return { top: b.top - a.top, left: b.left - a.left, width: b.width, height: b.height };
}

/** Over a node's inline start, in the site's direction (the chip and the tool bar). */
function startAt(box: Box, rtl: boolean, above: number): { top: string; left: string } {
  return { top: px(box.top - above), left: px(rtl ? box.left + box.width + 3 : box.left - 3) };
}

const TOOLS: readonly { tool: SelectionTool; icon: typeof ArrowUp; label: () => string; danger?: true }[] = [
  { tool: 'up', icon: ArrowUp, label: () => t('designer:canvas.tool.up', 'Move up') },
  { tool: 'down', icon: ArrowDown, label: () => t('designer:canvas.tool.down', 'Move down') },
  { tool: 'duplicate', icon: Copy, label: () => t('designer:canvas.tool.duplicate', 'Duplicate') },
  { tool: 'wrap', icon: Group, label: () => t('designer:canvas.tool.wrap', 'Wrap in a stack') },
  { tool: 'ask', icon: Sparkles, label: () => '' },
  { tool: 'delete', icon: Trash2, label: () => t('designer:canvas.tool.delete', 'Delete'), danger: true },
];

function Marks(props: FramesProps & { box: RefObject<HTMLDivElement | null> }): ReactNode {
  const { view, document } = props;
  const [boxes, setBoxes] = useState<{ sel: Box | null; hov: Box | null; rtl: boolean; ui: 'ltr' | 'rtl' }>({ sel: null, hov: null, rtl: false, ui: 'ltr' });
  useLayoutEffect(() => {
    const frame = props.box.current;
    if (frame === null) return;
    const measure = () =>
      setBoxes({ sel: boxOf(frame, view.selected), hov: view.hovered === view.selected ? null : boxOf(frame, view.hovered), rtl: frame.querySelector('.site-root')?.getAttribute('dir') === 'rtl', ui: getComputedStyle(frame).direction === 'rtl' ? 'rtl' : 'ltr' });
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(measure);
    watch.observe(frame);
    return () => watch.disconnect();
  }, [props.box, view.selected, view.hovered, view.zoom, document]);

  const selected = view.selected === null ? null : findNode(document, view.selected)?.node ?? null;
  const hovered = view.hovered === null || view.hovered === view.selected ? null : findNode(document, view.hovered)?.node ?? null;
  const allowed = selected === null ? new Set<SelectionTool>() : props.toolsFor(selected.id);
  const chip = boxes.sel === null ? null : startAt(boxes.sel, boxes.rtl, 3);
  const bar = boxes.sel === null ? null : startAt(boxes.sel, boxes.rtl, 30);
  return (
    <div dir="ltr" aria-hidden={selected === null ? true : undefined} className="pointer-events-none absolute inset-x-0 bottom-0 top-[30px]">
      {boxes.hov !== null && hovered !== null ? (
        <>
          <div className={`absolute rounded-[3px] outline outline-1 outline-offset-[3px] outline-accent ${BOX}`} style={{ '--adm-t': px(boxes.hov.top), '--adm-l': px(boxes.hov.left), '--adm-w': px(boxes.hov.width), '--adm-h': px(boxes.hov.height) }} />
          {props.markFor !== undefined ? <div dir={boxes.ui} className={`pointer-events-auto absolute -translate-x-full ${AT}`} style={{ '--adm-t': px(boxes.hov.top - 11), '--adm-l': px(boxes.hov.left + boxes.hov.width - 12) }}>{props.markFor(hovered, false)}</div> : null}
        </>
      ) : null}
      {boxes.sel !== null && chip !== null && bar !== null && selected !== null ? (
        <>
          <div className={`absolute rounded-[3px] outline outline-2 outline-offset-[3px] outline-accent ${BOX}`} style={{ '--adm-t': px(boxes.sel.top), '--adm-l': px(boxes.sel.left), '--adm-w': px(boxes.sel.width), '--adm-h': px(boxes.sel.height) }} />
          <span dir={boxes.ui} className={`absolute inline-flex h-5 -translate-y-full items-center gap-1 whitespace-nowrap rounded-md bg-accent px-[7px] text-[11px] font-bold text-accent-fg shadow-[0_2px_6px_rgba(10,10,20,.18)] ${AT} ${boxes.rtl ? '-translate-x-full' : ''}`} style={{ '--adm-t': chip.top, '--adm-l': chip.left }}>
            {nodeChip(selected)}
          </span>
          {props.editing === selected.id && props.onWord !== undefined && editableWord(selected) !== null ? (
            <div dir={boxes.ui} className={`pointer-events-auto absolute z-[4] w-[var(--adm-w)] ${AT}`} style={{ '--adm-t': px(boxes.sel.top - 6), '--adm-l': px(Math.max(0, boxes.sel.left - 6)), '--adm-w': px(Math.min(560, Math.max(300, boxes.sel.width + 12))) }}>
              <TextEditor
                document={document}
                node={selected}
                word={editableWord(selected)!}
                language={props.language}
                profile={props.profile ?? 'site'}
                onCommit={(word) => {
                  props.onWord?.(selected, word);
                  props.onEditText?.(null);
                  props.box.current?.focus();
                }}
                onCancel={() => {
                  props.onEditText?.(null);
                  props.box.current?.focus();
                }}
              />
            </div>
          ) : props.showTools ? (
            <div
              role="toolbar"
              dir={boxes.ui}
              aria-label={t('designer:canvas.toolsAria', 'Selection')}
              className={`pointer-events-auto absolute flex -translate-y-full gap-0.5 rounded-[11px] border border-border-strong bg-surface p-[3px] shadow-[0_10px_26px_-8px_rgba(10,10,20,.35)] ${AT} ${boxes.rtl ? '-translate-x-full' : ''}`}
              style={{ '--adm-t': bar.top, '--adm-l': bar.left }}
            >
              {TOOLS.map(({ tool, icon: Icon, label, danger }) => {
                const name = tool === 'ask' ? props.askLabel : label();
                const off = !props.editable || !allowed.has(tool);
                return (
                  <button
                    key={tool}
                    type="button"
                    aria-label={name}
                    title={name}
                    disabled={off}
                    onClick={() => props.onTool(tool, selected.id)}
                    className={`flex size-7 items-center justify-center rounded-lg border border-transparent hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-45 ${danger === true ? 'text-danger' : 'text-fg-muted'}`}
                  >
                    <Icon aria-hidden="true" className="size-[15px]" />
                  </button>
                );
              })}
            </div>
          ) : null}
          {props.markFor !== undefined ? <div dir={boxes.ui} className={`pointer-events-auto absolute -translate-x-full ${AT}`} style={{ '--adm-t': px(boxes.sel.top - 11), '--adm-l': px(boxes.sel.left + boxes.sel.width - 12) }}>{props.markFor(selected, true)}</div> : null}
        </>
      ) : null}
    </div>
  );
}

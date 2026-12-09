// SPDX-License-Identifier: AGPL-3.0-only
/**
 * LAYERS: the page as a tree.
 *
 * The site's header, the page's sections and everything in them, then the
 * site's footer, as an ARIA tree with one tab stop: the arrows walk it (Right
 * opens or goes in, Left closes or goes out), Enter or Space selects on the
 * canvas, Alt+Up / Alt+Down move the element within its list (the same
 * operation as the tool bar's Move), F2 renames it (the name Layers shows;
 * the visitor never sees it), and Shift+F10 or a right click opens its menu:
 * Rename and where it is shown (Desktop, Tablet, Phone). A pointer drags a
 * row onto another row's place, in that row's list.
 *
 * Every row says its name, the AI's mark while nobody has looked at it, and
 * where it is shown. A landing page has no site header or footer of its own:
 * the host's are shown as locked rows instead.
 */
import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { ChevronDown, ChevronRight, Eye, Lock, Move, Sparkles } from 'lucide-react';
import { childrenOf, wordText, type SiteDocument, type SiteNode, type SiteOp } from '@adminium/site';

import { t } from '../../../i18n/t.js';
import { frameName, kindName } from '../names.js';
import { placeOf, toolOps, type CanvasDoc } from '../model.js';
import type { CanvasView } from '../useCanvasView.js';
import { shownOn, shownOps } from './styleModel.js';

type Frame = 'desktop' | 'tablet' | 'phone';
const FRAMES: readonly Frame[] = ['desktop', 'tablet', 'phone'];

export interface LayerRow {
  node: SiteNode;
  level: number;
  parent: string | null;
  chrome: 'header' | 'footer' | null;
  open: boolean;
  hasKids: boolean;
}

/** The rows the tree shows, in order: closed rows hide what they hold. */
export function layerRows(doc: SiteDocument, pageId: string, closed: ReadonlySet<string>): LayerRow[] {
  const out: LayerRow[] = [];
  const walk = (node: SiteNode, level: number, parent: string | null, chrome: LayerRow['chrome']) => {
    const kids = childrenOf(node) ?? [];
    const open = !closed.has(node.id);
    out.push({ node, level, parent, chrome, open, hasKids: kids.length > 0 });
    if (open) for (const kid of kids) walk(kid, level + 1, node.id, null);
  };
  if (doc.header !== undefined) walk(doc.header, 1, null, 'header');
  for (const section of doc.pages.find((page) => page.id === pageId)?.sections ?? []) walk(section, 1, null, null);
  if (doc.footer !== undefined) walk(doc.footer, 1, null, 'footer');
  return out;
}

/** The frames a node is hidden on (hidden on Desktop hides it on every frame that doesn't say otherwise). */
export function hiddenOn(node: SiteNode): Frame[] {
  return FRAMES.filter((frame) => !shownOn(node, frame));
}

/** What Layers calls a node: its own name, else its kind with its first words ("Heading “Our menu”"). */
export function layerName(node: SiteNode, doc: SiteDocument, language: string, chrome: LayerRow['chrome'] = null): string {
  if (node.name !== undefined && node.name.trim() !== '') return node.name;
  if (chrome === 'header') return t('designer:canvas.layers.header', 'Header');
  if (chrome === 'footer') return t('designer:canvas.layers.footer', 'Footer');
  const key = node.kind === 'text' && node.as !== 'list' ? node.text : node.kind === 'button' || node.kind === 'link' ? node.label : node.kind === 'quote' ? node.text : undefined;
  const kind = node.kind === 'text' && node.as === 'heading' ? t('designer:canvas.kind.heading', 'Heading') : kindName(node);
  const words = key === undefined ? '' : wordText(doc, key, language).replace(/\s+/g, ' ').trim();
  if (words === '') return kind;
  return t('designer:canvas.layers.named', '{kind} “{words}”', { kind, words: words.length > 32 ? `${words.slice(0, 31)}…` : words });
}

function shownText(node: SiteNode): string {
  const hidden = hiddenOn(node);
  const list = (frames: readonly Frame[]) => frames.map(frameName).join(', ');
  if (hidden.length === 0) return t('designer:canvas.layers.shownAll', 'Shown on {frames}', { frames: list(FRAMES) });
  if (hidden.length === FRAMES.length) return t('designer:canvas.layers.hiddenAll', 'Hidden on {frames}', { frames: list(FRAMES) });
  return t('designer:canvas.layers.shownSome', 'Shown on {shown}; hidden on {hidden}', { shown: list(FRAMES.filter((frame) => !hidden.includes(frame))), hidden: list(hidden) });
}

/** Shows or hides a node on one frame, and only there. */
export function visibilityOps(node: SiteNode, frame: Frame, shown: boolean): SiteOp[] {
  return shownOps(node, frame, shown);
}

/** A drop: the dragged node takes the place of the row it was dropped on, in that row's list. */
export function dropOps(doc: SiteDocument, dragged: string, over: string): SiteOp[] | null {
  if (dragged === over) return null;
  const to = placeOf(doc, over);
  if (to === null || placeOf(doc, dragged) === null) return null;
  return [{ op: 'move', target: { node: dragged }, into: to.into, index: to.index }];
}

export interface LayersTreeProps {
  doc: CanvasDoc;
  view: CanvasView;
  page: string;
  language: string;
  readOnly?: boolean;
  /** A landing page: the server's header and footer as locked rows (they aren't the page's). */
  lockedChrome?: { header: string; footer: string; locked: string };
  /** The AI mark's words ("AI · check", or Milo's in landing mode). */
  aiLabel?: string;
}

export function LayersTree(props: LayersTreeProps): ReactNode {
  const { doc, view } = props;
  const document = doc.document;
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const [focused, setFocused] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const tree = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => layerRows(document, props.page, closed), [document, props.page, closed]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const ai = props.aiLabel ?? t('designer:canvas.layers.ai', 'AI · check');
  const editable = props.readOnly !== true;

  const currentRow = rows.find((row) => row.node.id === (focused ?? view.selected)) ?? rows[0];
  const focusRow = (id: string) => {
    setFocused(id);
    requestAnimationFrame(() => {
      // A field opened since (Rename) keeps the focus.
      if (globalThis.document.activeElement instanceof HTMLInputElement) return;
      tree.current?.querySelector<HTMLElement>(`[data-layer="${id}"]`)?.focus();
    });
  };
  const toggle = (id: string, open: boolean) =>
    setClosed((was) => {
      const next = new Set(was);
      if (open) next.delete(id);
      else next.add(id);
      return next;
    });
  const run = (ops: SiteOp[] | null, said: string) => {
    if (ops === null) return;
    const outcome = doc.apply(ops);
    if (outcome.ok) view.say(said);
    else view.toast('warn', t('designer:canvas.couldNot', 'Couldn’t change that: {reason}', { reason: outcome.message }));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (renaming !== null || menu !== null) return;
    // The row the key was pressed on (focus may move before React has heard of it).
    const on = (event.target as HTMLElement).closest<HTMLElement>('[data-layer]')?.dataset['layer'];
    const current = rows.find((row) => row.node.id === on) ?? currentRow;
    if (current === undefined) return;
    const at = rows.indexOf(current);
    const id = current.node.id;
    const go = (index: number) => {
      const row = rows[Math.max(0, Math.min(rows.length - 1, index))];
      if (row !== undefined) focusRow(row.node.id);
    };
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      if (!editable) return;
      event.preventDefault();
      const up = event.key === 'ArrowUp';
      run(toolOps(document, id, up ? 'up' : 'down'), up ? t('designer:canvas.said.up', 'Moved up.') : t('designer:canvas.said.down', 'Moved down.'));
      focusRow(id);
      return;
    }
    const keys: Record<string, () => void> = {
      ArrowDown: () => go(at + 1),
      ArrowUp: () => go(at - 1),
      Home: () => go(0),
      End: () => go(rows.length - 1),
      ArrowRight: () => (current.hasKids && !current.open ? toggle(id, true) : current.hasKids ? go(at + 1) : undefined),
      ArrowLeft: () => (current.hasKids && current.open ? toggle(id, false) : current.parent !== null ? focusRow(current.parent) : undefined),
      Enter: () => view.select(id),
      ' ': () => view.select(id),
      F2: () => (editable && current.chrome === null ? setRenaming(id) : undefined),
    };
    const action = keys[event.key] ?? (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10') ? () => editable && setMenu(id) : undefined);
    if (action === undefined) return;
    event.preventDefault();
    action();
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!editable || over === null) return;
    run(dropOps(document, String(active.id), String(over.id)), t('designer:canvas.layers.moved', 'Moved.'));
  };

  const lockedRow = (label: string, locked: string) => (
    <div role="treeitem" aria-level={1} aria-selected={false} aria-disabled="true" tabIndex={-1} className="flex min-h-[30px] items-center gap-1.5 rounded-[7px] ps-1 pe-1.5 text-[12.5px] font-semibold text-fg-muted">
      <Lock aria-hidden="true" className="ms-[18px] size-3.5" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="text-[11px]">{locked}</span>
    </div>
  );

  return (
    <div className="px-1.5 pt-2 pb-3.5">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={rows.filter((row) => row.chrome === null).map((row) => row.node.id)} strategy={verticalListSortingStrategy}>
          <div ref={tree} role="tree" aria-label={t('designer:canvas.layers.aria', 'Layers')} onKeyDown={onKeyDown} className="flex flex-col gap-px">
            {props.lockedChrome !== undefined ? lockedRow(props.lockedChrome.header, props.lockedChrome.locked) : null}
            {rows.length === 0 ? <p className="m-0 px-3 py-2 text-[12.5px] text-fg-muted">{t('designer:canvas.layers.none', 'No sections yet.')}</p> : null}
            {rows.map((row) => (
              <Layer
                key={row.node.id}
                row={row}
                name={layerName(row.node, document, props.language, row.chrome)}
                ai={row.node.ai === true ? ai : null}
                selected={view.selected === row.node.id}
                tabStop={row === currentRow}
                editable={editable}
                renaming={renaming === row.node.id}
                menuOpen={menu === row.node.id}
                onFocus={() => setFocused(row.node.id)}
                onSelect={() => view.select(row.node.id)}
                onToggle={() => toggle(row.node.id, !row.open)}
                onMenu={() => setMenu(row.node.id)}
                onRename={(name) => {
                  setRenaming(null);
                  if (name !== null) run([name === '' ? { op: 'set', target: { node: row.node.id }, key: 'name' } : { op: 'set', target: { node: row.node.id }, key: 'name', value: name }], t('designer:canvas.layers.renamed', 'Renamed.'));
                  focusRow(row.node.id);
                }}
                onCloseMenu={(then) => {
                  setMenu(null);
                  if (then === 'rename') setRenaming(row.node.id);
                  else if (then !== null)
                    run(
                      visibilityOps(row.node, then.frame, then.shown),
                      then.shown ? t('designer:canvas.layers.nowShown', 'Shown on {frame}.', { frame: frameName(then.frame) }) : t('designer:canvas.layers.nowHidden', 'Hidden on {frame}.', { frame: frameName(then.frame) }),
                    );
                  if (then !== 'rename') focusRow(row.node.id);
                }}
              />
            ))}
            {props.lockedChrome !== undefined ? lockedRow(props.lockedChrome.footer, props.lockedChrome.locked) : null}
          </div>
        </SortableContext>
      </DndContext>
      {editable ? (
        <p className="mx-2 mt-3 mb-0 flex items-start gap-1.5 text-[11.5px] leading-[1.45] text-fg-muted">
          <Move aria-hidden="true" className="mt-px size-[13px] shrink-0" />
          {t('designer:canvas.layers.moveHint', 'Drag or use Alt+↑ ↓ to move.')}
        </p>
      ) : null}
    </div>
  );
}

type MenuEnd = null | 'rename' | { frame: Frame; shown: boolean };

function Layer(props: {
  row: LayerRow;
  name: string;
  ai: string | null;
  selected: boolean;
  tabStop: boolean;
  editable: boolean;
  renaming: boolean;
  menuOpen: boolean;
  onFocus: () => void;
  onSelect: () => void;
  onToggle: () => void;
  onMenu: () => void;
  onRename: (name: string | null) => void;
  onCloseMenu: (then: MenuEnd) => void;
}): ReactNode {
  const { row } = props;
  const sortable = useSortable({ id: row.node.id, disabled: !props.editable || row.chrome !== null || props.renaming });
  const hidden = hiddenOn(row.node);
  // The name, then the AI mark, then where it shows: the words a voice user reads off the row start its name.
  const label = [props.name, props.ai, shownText(row.node)].filter((part) => part !== null).join('. ');
  const y = sortable.transform?.y ?? 0;
  return (
    <div className="relative">
      <div
        ref={sortable.setNodeRef}
        {...sortable.attributes}
        {...sortable.listeners}
        role="treeitem"
        aria-level={row.level}
        aria-selected={props.selected}
        aria-expanded={row.hasKids ? row.open : undefined}
        aria-label={label}
        aria-roledescription={undefined}
        aria-describedby={undefined}
        aria-pressed={undefined}
        aria-disabled={undefined}
        data-layer={row.node.id}
        tabIndex={props.tabStop ? 0 : -1}
        title={props.name}
        onFocus={props.onFocus}
        onClick={props.onSelect}
        onDoubleClick={() => {
          if (props.editable && row.chrome === null) props.onCloseMenu('rename');
        }}
        onContextMenu={(event) => {
          if (!props.editable) return;
          event.preventDefault();
          props.onMenu();
        }}
        className={`flex translate-y-[var(--adm-dy)] cursor-pointer items-center gap-1.5 rounded-[7px] ps-[var(--adm-pad)] pe-1.5 outline-offset-[-2px] ${props.ai !== null ? 'min-h-10' : 'min-h-[30px]'} ${props.selected ? 'bg-accent-soft shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent)_40%,transparent)]' : 'hover:bg-surface-2'} ${sortable.isDragging ? 'relative z-[2] opacity-80' : ''}`}
        style={{ '--adm-pad': `${row.level === 1 ? 4 : 4 + (row.level - 1) * 18}px`, '--adm-dy': `${y}px` }}
      >
        {row.hasKids ? (
          <span
            aria-hidden="true"
            className="flex text-fg-subtle"
            onClick={(event) => {
              event.stopPropagation();
              props.onToggle();
            }}
          >
            {row.open ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3 rtl:-scale-x-100" />}
          </span>
        ) : (
          <span aria-hidden="true" className="w-3 shrink-0" />
        )}
        <span aria-hidden="true" className="flex min-w-0 flex-1 flex-col">
          {props.renaming ? null : <span className={`truncate text-[12.5px] text-fg ${props.selected || row.level === 1 ? 'font-bold' : 'font-semibold'}`}>{props.name}</span>}
          {/* Keeps the name and the mark apart in the row's text (a column draws no space). */}
          {' '}
          {props.ai !== null ? (
            <span className="my-0.5 inline-flex items-center gap-1 self-start rounded-full bg-info-soft px-1.5 text-[10.5px] font-bold text-info">
              <Sparkles className="size-3" />
              {props.ai}
            </span>
          ) : null}
        </span>
        <span aria-hidden="true" className="inline-flex shrink-0 items-center gap-0.5 text-fg-muted">
          <Eye className="size-3" />
          {/* The frames' first letters are a picture of where the row shows (its name says it in words), drawn
              by CSS so they are not text glued to the row's name. */}
          {FRAMES.map((frame) => (
            <span
              key={frame}
              data-letter={frameName(frame).slice(0, 1)}
              className={`font-mono text-[9.5px] font-bold before:content-[attr(data-letter)] ${hidden.includes(frame) ? 'text-danger line-through decoration-[1.5px]' : ''}`}
            />
          ))}
        </span>
      </div>
      {props.renaming ? <RenameField name={props.name} at={row.level} onDone={props.onRename} /> : null}
      {props.menuOpen ? <LayerMenu name={props.name} hidden={hidden} canRename={row.chrome === null} onDone={props.onCloseMenu} /> : null}
    </div>
  );
}

function RenameField(props: { name: string; at: number; onDone: (name: string | null) => void }): ReactNode {
  const [value, setValue] = useState(props.name);
  const done = useRef(false);
  const finish = (name: string | null) => {
    if (done.current) return;
    done.current = true;
    props.onDone(name);
  };
  return (
    <input
      // The field replaces the row's name while it is open: focus belongs in it.
      ref={(element) => element?.focus()}
      aria-label={t('designer:canvas.layers.nameAria', 'Layer name')}
      value={value}
      maxLength={60}
      onChange={(event) => setValue(event.target.value)}
      onFocus={(event) => event.target.select()}
      onKeyDown={(event) => {
        if (event.key === 'Enter') finish(value.trim());
        else if (event.key === 'Escape') finish(null);
        event.stopPropagation();
      }}
      onBlur={() => finish(value.trim())}
      className="absolute inset-y-0.5 end-1.5 start-[var(--adm-at)] h-auto rounded-md border border-accent bg-surface px-1.5 text-[12.5px] font-semibold text-fg"
      style={{ '--adm-at': `${22 + (props.at - 1) * 18}px` }}
    />
  );
}

function LayerMenu(props: { name: string; hidden: readonly Frame[]; canRename: boolean; onDone: (then: MenuEnd) => void }): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const items = (): HTMLElement[] => Array.from(box.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []);
  return (
    <>
      <div aria-hidden="true" className="fixed inset-0 z-[5]" onClick={() => props.onDone(null)} />
      <div
        ref={(element) => {
          box.current = element;
          if (element !== null && !element.contains(globalThis.document.activeElement)) element.querySelector<HTMLElement>('[role^="menuitem"]')?.focus();
        }}
        role="menu"
        aria-label={t('designer:canvas.layers.menuAria', 'More for {name}', { name: props.name })}
        onKeyDown={(event) => {
          const list = items();
          const at = list.indexOf(globalThis.document.activeElement as HTMLElement);
          if (event.key === 'Escape' || event.key === 'Tab') props.onDone(null);
          else if (event.key === 'ArrowDown') list[(at + 1) % list.length]?.focus();
          else if (event.key === 'ArrowUp') list[(at - 1 + list.length) % list.length]?.focus();
          else return;
          event.preventDefault();
          event.stopPropagation();
        }}
        className="absolute end-1 top-[calc(100%+2px)] z-[6] flex w-[220px] flex-col rounded-[11px] border border-border-strong bg-surface p-1 shadow-[0_10px_26px_-8px_rgba(10,10,20,.35)]"
      >
        {props.canRename ? (
          <button type="button" role="menuitem" tabIndex={-1} onClick={() => props.onDone('rename')} className={MENU_ITEM}>
            {t('designer:canvas.layers.rename', 'Rename')}
          </button>
        ) : null}
        {FRAMES.map((frame) => {
          const shown = !props.hidden.includes(frame);
          return (
            <button key={frame} type="button" role="menuitemcheckbox" aria-checked={shown} tabIndex={-1} onClick={() => props.onDone({ frame, shown: !shown })} className={MENU_ITEM}>
              <span aria-hidden="true" className="w-3.5 text-accent">
                {shown ? '✓' : ''}
              </span>
              {t('designer:canvas.layers.shownOn', 'Shown on {frame}', { frame: frameName(frame) })}
            </button>
          );
        })}
      </div>
    </>
  );
}

const MENU_ITEM = 'flex min-h-8 items-center gap-2 rounded-md px-2 text-start text-[12.5px] font-semibold text-fg hover:bg-surface-2 focus-visible:bg-surface-2';

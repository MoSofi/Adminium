// SPDX-License-Identifier: AGPL-3.0-only
/**
 * PAGES: the site's pages in their order.
 *
 * Each row: a handle to move it (drag it, or focus it and press Up or Down),
 * the page (its title and its address; the home page is at "/"), and "…" with
 * Rename (its title in the language being edited), Duplicate and Delete. The
 * home page can't be deleted, nor the last page. "Add a page" puts an empty
 * page at the end. Every change is one operation, so Undo takes it back.
 */
import { useRef, useState, type ReactNode } from 'react';
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Ellipsis, File, FileQuestion, GripVertical, House, Plus } from 'lucide-react';
import { childrenOf, isSiteAddress, wordText, WORD_KEY_RE, type SiteDocument, type SiteNode, type SiteOp, type SitePage } from '@adminium/site';

import { t } from '../../../i18n/t.js';
import { freshId, type CanvasDoc } from '../model.js';
import type { CanvasView } from '../useCanvasView.js';

/** Every word key a document uses, in any language. */
function wordKeys(doc: SiteDocument): Set<string> {
  const out = new Set<string>();
  for (const words of Object.values(doc.words)) for (const key of Object.keys(words)) out.add(key);
  return out;
}

function freshKey(base: string, taken: Set<string>): string {
  const stem = base.slice(0, 70);
  if (!taken.has(stem) && WORD_KEY_RE.test(stem)) {
    taken.add(stem);
    return stem;
  }
  for (let n = 2; ; n += 1) {
    const key = `${stem}-${n}`;
    if (!taken.has(key) && WORD_KEY_RE.test(key)) {
      taken.add(key);
      return key;
    }
  }
}

function freshAddress(doc: SiteDocument, base: string): string {
  const taken = new Set(doc.pages.map((page) => page.address));
  const stem = (base.replace(/[^a-z0-9-]/g, '').replace(/^-+|-+$/g, '') || 'page').slice(0, 70);
  if (!taken.has(stem) && isSiteAddress(stem)) return stem;
  for (let n = 2; ; n += 1) if (!taken.has(`${stem}-${n}`) && isSiteAddress(`${stem}-${n}`)) return `${stem}-${n}`;
}

/**
 * A page added at the end: empty, titled in the site's first language. Its
 * description starts as its title (every page needs one in the first
 * language); the Page inspector changes it.
 */
export function addPageOps(doc: SiteDocument, title: string): { ops: SiteOp[]; id: string } {
  const ids = new Set<string>();
  const id = freshId(doc, 'page', ids);
  const keys = wordKeys(doc);
  const titleKey = freshKey(`${id}.title`, keys);
  const descriptionKey = freshKey(`${id}.description`, keys);
  const page: SitePage = { id, address: freshAddress(doc, 'page'), title: titleKey, description: descriptionKey, sections: [] };
  return {
    id,
    ops: [
      { op: 'insert', into: { pages: true }, index: doc.pages.length, item: page },
      { op: 'word', language: doc.defaultLanguage, key: titleKey, value: title },
      { op: 'word', language: doc.defaultLanguage, key: descriptionKey, value: title },
    ],
  };
}

/** Fields that hold something other than a word key, whatever their value looks like. */
const NOT_WORDS = new Set(['id', 'kind', 'as', 'address', 'language', 'href', 'file', 'src', 'spot', 'page', 'form', 'route', 'setting', 'table', 'column', 'addOn', 'icon', 'family']);

/** A copy of a page after it: new ids for the page and everything on it, its words copied under new keys in every language. */
export function duplicatePageOps(doc: SiteDocument, pageId: string): { ops: SiteOp[]; id: string } | null {
  const index = doc.pages.findIndex((page) => page.id === pageId);
  const page = doc.pages[index];
  if (page === undefined) return null;
  const ids = new Set<string>();
  const keys = wordKeys(doc);
  const known = new Set(keys);
  const renamed = new Map<string, string>();
  const ops: SiteOp[] = [];
  const word = (key: string): string => {
    const had = renamed.get(key);
    if (had !== undefined) return had;
    const next = freshKey(key, keys);
    renamed.set(key, next);
    for (const [language, words] of Object.entries(doc.words)) if (Object.hasOwn(words, key)) ops.push({ op: 'word', language, key: next, value: words[key]! });
    return next;
  };
  const copy = (value: unknown, field: string): unknown => {
    if (typeof value === 'string') return !NOT_WORDS.has(field) && known.has(value) ? word(value) : value;
    if (Array.isArray(value)) return value.map((one) => copy(one, field));
    if (value === null || typeof value !== 'object') return value;
    const out: Record<string, unknown> = {};
    for (const [key, one] of Object.entries(value)) out[key] = key === 'id' && typeof one === 'string' ? freshId(doc, one, ids) : copy(one, key);
    return out;
  };
  const item = copy(page, '') as SitePage;
  item.address = freshAddress(doc, page.address);
  ops.unshift({ op: 'insert', into: { pages: true }, index: index + 1, item });
  return { ops, id: item.id };
}

/** Why a page can't be deleted, or null. */
export function cannotDelete(doc: SiteDocument, pageId: string): 'home' | 'last' | null {
  if (doc.pages.length <= 1) return 'last';
  if ((doc.home ?? doc.pages[0]?.id) === pageId) return 'home';
  return null;
}

export function deletePageOps(doc: SiteDocument, pageId: string): SiteOp[] | null {
  if (cannotDelete(doc, pageId) !== null) return null;
  const ops: SiteOp[] = [];
  if (doc.notFound === pageId) ops.push({ op: 'set', target: { site: true }, key: 'notFound' });
  ops.push({ op: 'remove', target: { page: pageId } });
  return ops;
}

/** How many elements a page holds (for the screen-reader line). */
export function pageSize(page: SitePage): number {
  let n = 0;
  const walk = (node: SiteNode) => {
    n += 1;
    for (const kid of childrenOf(node) ?? []) walk(kid);
  };
  page.sections.forEach(walk);
  return n;
}

export interface PagesTabProps {
  doc: CanvasDoc;
  view: CanvasView;
  /** The page the canvas shows. */
  page: string;
  language: string;
  readOnly?: boolean;
  onPage: (id: string) => void;
}

export function PagesTab(props: PagesTabProps): ReactNode {
  const { doc, view } = props;
  const document = doc.document;
  const [menu, setMenu] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const editable = props.readOnly !== true;
  const home = document.home ?? document.pages[0]?.id;

  const run = (ops: SiteOp[] | null, said: string): boolean => {
    if (ops === null) return false;
    const outcome = doc.apply(ops);
    if (outcome.ok) view.say(said);
    else view.toast('warn', t('designer:canvas.couldNot', 'Couldn’t change that: {reason}', { reason: outcome.message }));
    return outcome.ok;
  };
  const move = (id: string, index: number) => {
    const from = document.pages.findIndex((page) => page.id === id);
    if (from === -1 || index < 0 || index >= document.pages.length || index === from) return;
    run([{ op: 'move', target: { page: id }, into: { pages: true }, index }], index < from ? t('designer:canvas.said.up', 'Moved up.') : t('designer:canvas.said.down', 'Moved down.'));
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!editable || over === null) return;
    move(String(active.id), document.pages.findIndex((page) => page.id === String(over.id)));
  };

  return (
    <div className="flex flex-col gap-2 px-1.5 pt-2 pb-3.5">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={document.pages.map((page) => page.id)} strategy={verticalListSortingStrategy}>
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {document.pages.map((page, index) => (
              <PageRow
                key={page.id}
                page={page}
                title={wordText(document, page.title, props.language) || page.address}
                address={page.id === home ? '/' : `/${page.address}`}
                icon={page.id === home ? 'home' : page.id === document.notFound ? 'notFound' : 'page'}
                current={page.id === props.page}
                editable={editable}
                menuOpen={menu === page.id}
                renaming={renaming === page.id}
                deletable={cannotDelete(document, page.id) === null}
                onOpen={() => {
                  view.select(null);
                  props.onPage(page.id);
                }}
                onMove={(by) => move(page.id, index + by)}
                onMenu={(open) => setMenu(open ? page.id : null)}
                onAction={(action) => {
                  setMenu(null);
                  if (action === 'rename') setRenaming(page.id);
                  else if (action === 'duplicate') {
                    const copy = duplicatePageOps(document, page.id);
                    if (copy !== null && run(copy.ops, t('designer:canvas.pages.duplicated', 'Page duplicated.'))) props.onPage(copy.id);
                  } else if (run(deletePageOps(document, page.id), t('designer:canvas.said.delete', 'Deleted.')) && page.id === props.page && home !== undefined) props.onPage(home);
                }}
                onRename={(title) => {
                  setRenaming(null);
                  if (title !== null && title !== '') run([{ op: 'word', language: props.language, key: page.title, value: title }], t('designer:canvas.layers.renamed', 'Renamed.'));
                }}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      {editable ? (
        <button
          type="button"
          onClick={() => {
            const added = addPageOps(document, t('designer:canvas.pages.newTitle', 'New page'));
            if (run(added.ops, t('designer:canvas.pages.added', 'Page added.'))) props.onPage(added.id);
          }}
          className="ms-1 inline-flex h-8 items-center gap-1.5 self-start rounded-lg px-2 text-[12.5px] font-bold text-accent hover:bg-surface-2"
        >
          <Plus aria-hidden="true" className="size-3.5" />
          {t('designer:canvas.pages.add', 'Add a page')}
        </button>
      ) : null}
    </div>
  );
}

type PageAction = 'rename' | 'duplicate' | 'delete';

function PageRow(props: {
  page: SitePage;
  title: string;
  address: string;
  icon: 'home' | 'notFound' | 'page';
  current: boolean;
  editable: boolean;
  menuOpen: boolean;
  renaming: boolean;
  deletable: boolean;
  onOpen: () => void;
  onMove: (by: 1 | -1) => void;
  onMenu: (open: boolean) => void;
  onAction: (action: PageAction) => void;
  onRename: (title: string | null) => void;
}): ReactNode {
  const sortable = useSortable({ id: props.page.id, disabled: !props.editable });
  const more = useRef<HTMLButtonElement>(null);
  const Icon = props.icon === 'home' ? House : props.icon === 'notFound' ? FileQuestion : File;
  const square = 'flex h-7 w-[26px] shrink-0 items-center justify-center rounded-[7px] text-fg-muted hover:bg-surface-2';
  return (
    <li
      ref={sortable.setNodeRef}
      className={`relative flex translate-y-[var(--adm-dy)] items-center gap-0.5 rounded-[9px] px-0.5 ${props.current ? 'bg-accent-soft' : ''} ${sortable.isDragging ? 'z-[2] opacity-80' : ''}`}
      style={{ '--adm-dy': `${sortable.transform?.y ?? 0}px` }}
    >
      {props.editable ? (
        <button
          ref={sortable.setActivatorNodeRef}
          {...sortable.listeners}
          type="button"
          aria-label={t('designer:canvas.pages.move', 'Move {page}', { page: props.title })}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
            event.preventDefault();
            props.onMove(event.key === 'ArrowUp' ? -1 : 1);
            requestAnimationFrame(() => event.currentTarget?.focus());
          }}
          className={`${square} cursor-grab`}
        >
          <GripVertical aria-hidden="true" className="size-3.5" />
        </button>
      ) : null}
      {props.renaming ? (
        <TitleField title={props.title} onDone={props.onRename} />
      ) : (
        <button type="button" aria-current={props.current ? 'page' : undefined} onClick={props.onOpen} className="flex min-h-10 min-w-0 flex-1 items-center gap-[9px] rounded-lg px-1.5 py-1 text-start">
          <Icon aria-hidden="true" className={`size-[15px] shrink-0 ${props.current ? 'text-accent' : 'text-fg-muted'}`} />
          <span className="flex min-w-0 flex-col gap-px">
            <span className={`truncate text-[13px] font-bold ${props.icon === 'notFound' ? 'text-fg-muted' : 'text-fg'}`}>{props.title}</span>
            <span dir="ltr" className="self-start font-mono text-[11px] font-semibold text-fg-muted">
              {props.address}
            </span>
          </span>
        </button>
      )}
      {props.editable ? (
        <button ref={more} type="button" aria-label={t('designer:canvas.pages.more', 'More for {page}', { page: props.title })} aria-haspopup="menu" aria-expanded={props.menuOpen} onClick={() => props.onMenu(!props.menuOpen)} className={square}>
          <Ellipsis aria-hidden="true" className="size-[15px]" />
        </button>
      ) : null}
      {props.menuOpen ? (
        <PageMenu
          title={props.title}
          deletable={props.deletable}
          onClose={() => {
            props.onMenu(false);
            more.current?.focus();
          }}
          onAction={props.onAction}
        />
      ) : null}
    </li>
  );
}

function TitleField(props: { title: string; onDone: (title: string | null) => void }): ReactNode {
  const [value, setValue] = useState(props.title);
  const done = useRef(false);
  const finish = (title: string | null) => {
    if (done.current) return;
    done.current = true;
    props.onDone(title);
  };
  return (
    <input
      ref={(element) => element?.focus()}
      aria-label={t('designer:canvas.pages.titleAria', 'Page title')}
      value={value}
      maxLength={120}
      onChange={(event) => setValue(event.target.value)}
      onFocus={(event) => event.target.select()}
      onKeyDown={(event) => {
        if (event.key === 'Enter') finish(value.trim());
        else if (event.key === 'Escape') finish(null);
      }}
      onBlur={() => finish(value.trim())}
      className="h-9 min-w-0 flex-1 rounded-md border border-accent bg-surface px-1.5 text-[13px] font-bold text-fg"
    />
  );
}

function PageMenu(props: { title: string; deletable: boolean; onClose: () => void; onAction: (action: PageAction) => void }): ReactNode {
  const box = useRef<HTMLDivElement | null>(null);
  const item = 'flex min-h-8 items-center rounded-md px-2 text-start text-[12.5px] font-semibold hover:bg-surface-2 focus-visible:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-45';
  return (
    <>
      <div aria-hidden="true" className="fixed inset-0 z-[5]" onClick={props.onClose} />
      <div
        ref={(element) => {
          box.current = element;
          if (element !== null && !element.contains(globalThis.document.activeElement)) element.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus();
        }}
        role="menu"
        aria-label={t('designer:canvas.pages.more', 'More for {page}', { page: props.title })}
        onKeyDown={(event) => {
          const list = Array.from(box.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? []);
          const at = list.indexOf(globalThis.document.activeElement as HTMLElement);
          if (event.key === 'Escape' || event.key === 'Tab') props.onClose();
          else if (event.key === 'ArrowDown') list[(at + 1) % list.length]?.focus();
          else if (event.key === 'ArrowUp') list[(at - 1 + list.length) % list.length]?.focus();
          else return;
          event.preventDefault();
        }}
        className="absolute end-1 top-[calc(100%+2px)] z-[6] flex w-[180px] flex-col rounded-[11px] border border-border-strong bg-surface p-1 shadow-[0_10px_26px_-8px_rgba(10,10,20,.35)]"
      >
        <button type="button" role="menuitem" tabIndex={-1} onClick={() => props.onAction('rename')} className={`${item} text-fg`}>
          {t('designer:canvas.pages.rename', 'Rename')}
        </button>
        <button type="button" role="menuitem" tabIndex={-1} onClick={() => props.onAction('duplicate')} className={`${item} text-fg`}>
          {t('designer:canvas.tool.duplicate', 'Duplicate')}
        </button>
        <button type="button" role="menuitem" tabIndex={-1} disabled={!props.deletable} onClick={() => props.onAction('delete')} className={`${item} text-danger`}>
          {t('designer:canvas.tool.delete', 'Delete')}
        </button>
      </div>
    </>
  );
}

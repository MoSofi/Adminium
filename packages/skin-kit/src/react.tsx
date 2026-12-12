// SPDX-License-Identifier: MIT
/**
 * THE RENDERER: a skin's block trees drawn as React elements.
 *
 *  - Each slot renders inside its own wrapper (`data-kit-slot`) and error
 *    boundary; a throw draws the app's own part, and a second one in a view
 *    drops the skin for that view.
 *  - The allow-list is checked again here, at render: tags, types, levels,
 *    reused slots and depth, not only when the package was attached.
 *  - Holes are text nodes; a figure prop is drawn in the app's own face.
 *  - Hosts are the app's own elements in a wrapper the skin places by area
 *    only; every block above a host is marked, so the guard keeps it whole.
 *    Before paint each required host group must have one host that is drawn,
 *    big enough, inside its slot, not covered and with its words at 4.5:1 on
 *    their ground; otherwise the slot falls back to the app's own. It is
 *    measured again once the page settles after a change (never
 *    mid-transition), and a slot that fell back is drawn again when the
 *    `<html>` state moves to one it wasn't measured unreadable in. Every
 *    placed host's reading is kept, so an app's own band can draw where a
 *    skin's host for the same links would not read (`useHostShown`). A slot
 *    frame drawn as `display: contents` contains nothing: the app's own part.
 *  - On a bare screen no slot draws; on a rules screen only the contract's
 *    rules slots do.
 *  - Pages (kit 1.1): `PageView` draws a page document (a Landing page the
 *    app reads from its `_pages/` folder); `SkinPage` draws one of the skin's
 *    own pages through the same renderer, on a free screen only.
 */
import { Component, createContext, Fragment, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';
import type { PropSpec, SkinContract } from './contract.js';
import { PageView, type SkinLinkProps } from './page-react.js';
import { shopPageHead } from './site-page.js';
import type { RichRun } from './props.js';
import { hostReadable, hostReadings, htmlState, moving, whenSettled } from './reads.js';
import { linkShapeSafe } from './target.js';
import { BLOCK_TYPES, CONTAINER_TAGS, LIMITS, parseTemplate, specAt, type Block, type SkinPackage } from './validate.js';

export { PageView, pageHeadTitle, usePageHead, type PageViewProps, type SkinLinkProps } from './page-react.js';


/** One run of rich text, or a list of them: the shared prop types (a paragraph may be marked `heading`). */
export type { RichRun, RichBlock } from './props.js';
export { CONTRACT_ICON_CLASS, ContractButton, type ContractButtonProps } from './contract-button.js';

/** A picture prop's value. */
export interface PictureValue {
  url: string;
  alt?: string;
  w?: number;
  h?: number;
  decorative?: boolean;
}

/** A host the app draws as off (a closed surface's search), which still satisfies its group. */
export const HOST_OFF = Symbol('kit-host-off');

export interface SkinRuntime {
  skin: SkinPackage;
  contract: SkinContract;
  /** The skin's file folder (the config's `base`). */
  base: string;
  /** The shopper's language, for the skin's own words. */
  language: string;
  /** Which kind of screen is showing: from `screenKind`. */
  screen: 'free' | 'rules' | 'bare';
  /** The app's words for a slot (`t`), in the shopper's language. */
  words: (slot: string) => Readonly<Record<string, string>>;
  renderLink: (props: SkinLinkProps) => ReactNode;
  renderIcon: (name: string, className: string | undefined) => ReactNode;
  /**
   * The app's own controls: what each host draws (or HOST_OFF). In a reusable slot (kit 1.2) a host is handed the
   * element it is drawn for (the slot's `item`).
   */
  hosts: Readonly<Record<string, (item?: unknown) => ReactNode | typeof HOST_OFF>>;
}

/** The kind of screen a view is, by the contract. */
export function screenKind(contract: Pick<SkinContract, 'screens'>, view: string): 'free' | 'rules' | 'bare' {
  if (contract.screens.bare.includes(view)) return 'bare';
  if (contract.screens.rules.includes(view)) return 'rules';
  return 'free';
}

interface ViewState {
  errors: number;
  dropped: boolean;
  drop: () => void;
}

const RuntimeContext = createContext<{ runtime: SkinRuntime | null; view: ViewState } | null>(null);

/**
 * Give the slots below a loaded skin, or null for the app's own look. A new
 * `viewKey` (the route) gives the view a fresh error count.
 */
export function SkinProvider({ runtime, viewKey, children }: { runtime: SkinRuntime | null; viewKey: string; children: ReactNode }): ReactNode {
  const [droppedFor, setDroppedFor] = useState<string | null>(null);
  const counter = useRef<{ key: string; errors: number }>({ key: viewKey, errors: 0 });
  if (counter.current.key !== viewKey) counter.current = { key: viewKey, errors: 0 };
  const value = useMemo(
    () => ({
      runtime,
      view: {
        get errors() {
          return counter.current.errors;
        },
        dropped: droppedFor === viewKey,
        drop: () => {
          counter.current.errors += 1;
          if (counter.current.errors >= 2) setDroppedFor(viewKey);
        },
      },
    }),
    [runtime, droppedFor, viewKey],
  );
  return <RuntimeContext.Provider value={value}>{children}</RuntimeContext.Provider>;
}

class SlotBoundary extends Component<{ fallback: ReactNode; onError: () => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override componentDidCatch(): void {
    this.props.onError();
  }
  override render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Draw a slot of the skin, or `fallback` (the app's own part) when there is none, or it can't draw here. */
export function SkinSlot({ name, props, fallback }: { name: string; props: Readonly<Record<string, unknown>>; fallback: ReactNode }): ReactNode {
  const context = useContext(RuntimeContext);
  const runtime = context?.runtime ?? null;
  if (runtime === null || context === null || context.view.dropped) return fallback;
  if (runtime.screen === 'bare') return fallback;
  if (runtime.screen === 'rules' && !runtime.contract.rulesSlots.includes(name)) return fallback;
  const tree = runtime.skin.slots[name];
  if (tree === undefined) return fallback;
  return (
    <SlotBoundary fallback={fallback} onError={context.view.drop}>
      <SlotFrame runtime={runtime} slot={name} tree={tree} props={props} fallback={fallback} depth={0} />
    </SlotBoundary>
  );
}

/**
 * Whether a skin's host of this name is placed and reads somewhere on the
 * page (drawn, big enough, inside its slot, on top, its words at 4.5:1 on
 * their ground). An app's own band for the same links draws whenever this is
 * false: a skin can't make them invisible.
 */
export function useHostShown(name: string): boolean {
  useSyncExternalStore(hostReadings.subscribe, hostReadings.version, () => 0);
  return hostReadings.shown(name);
}

/** A slot with no required host. */
const NO_GROUPS: readonly (readonly string[])[] = [];

/** Why a slot draws the app's own part: the document, and the `<html>` states it was measured unreadable in once settled. */
interface Fallen {
  doc: Document;
  tried: Set<string>;
  /** Measured while the page was still moving: measure again once it settles. */
  unsettled: boolean;
  /** How many times it was measured again for that reason, since it last read. */
  retries: number;
}

/** How many times a slot that fell back while the page moved is measured again before it waits for the `<html>` state to change. */
const UNSETTLED_RETRIES = 2;

function SlotFrame({ runtime, slot, tree, props, fallback, depth }: { runtime: SkinRuntime; slot: string; tree: Block; props: Readonly<Record<string, unknown>>; fallback: ReactNode; depth: number }): ReactNode {
  const frame = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const fallen = useRef<Fallen | null>(null);
  const groups = runtime.contract.slots[slot]?.requiredHosts ?? NO_GROUPS;
  // Drawn: measured before paint, and again once the page settles after the layout or the `<html>` attributes (the theme, a drawer's scroll lock) change.
  useLayoutEffect(() => {
    const element = frame.current;
    if (failed || element === null) return;
    const doc = element.ownerDocument;
    const measured = new Set<Element>();
    const check = (): boolean => {
      // A frame drawn as `display: contents` has no box to contain the skin: the app's own drawing instead.
      if (doc.defaultView?.getComputedStyle(element).display === 'contents') return false;
      if (typeof element.checkVisibility !== 'function') return true;
      const box = element.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) return true;
      const reads = new Map<string, boolean>();
      for (const host of Array.from(element.querySelectorAll<HTMLElement>('[data-kit-host]'))) {
        if (host.closest('[data-kit-slot]') !== element) continue;
        const name = host.getAttribute('data-kit-host') ?? '';
        const ok = hostReadable(host, box);
        reads.set(name, (reads.get(name) ?? false) || ok);
        measured.add(host);
        hostReadings.set(host, { name, reads: ok });
      }
      return groups.every((group) => group.some((name) => reads.get(name) === true));
    };
    const fall = () => {
      const unsettled = moving(element).length > 0;
      const before = fallen.current;
      const tried = before?.tried ?? new Set<string>();
      if (!unsettled) tried.add(htmlState(doc));
      fallen.current = { doc, tried, unsettled, retries: before?.retries ?? 0 };
      setFailed(true);
    };
    const forget = () => {
      for (const host of measured) hostReadings.set(host, null);
    };
    if (!check()) {
      fall();
      return forget;
    }
    fallen.current = null;
    let cancel: (() => void) | null = null;
    // A reading taken mid-transition, or between two changes, is not trusted: wait for the page to settle, then measure once.
    const recheck = () => {
      cancel?.();
      cancel = whenSettled(doc, () => {
        cancel = null;
        if (!check()) fall();
      });
    };
    const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(recheck) : null;
    resize?.observe(element);
    const theme = typeof MutationObserver === 'function' ? new MutationObserver(recheck) : null;
    theme?.observe(doc.documentElement, { attributes: true });
    return () => {
      resize?.disconnect();
      theme?.disconnect();
      cancel?.();
      forget();
    };
  }, [failed, groups]);
  // Fallen back: drawn again (and measured before paint) once the page settles in an `<html>` state it wasn't measured unreadable in, so a slot that fell on a passing reading comes back.
  useEffect(() => {
    const at = fallen.current;
    if (!failed || at === null) return;
    let cancel: (() => void) | null = null;
    const retry = () => {
      cancel?.();
      cancel = whenSettled(at.doc, () => {
        cancel = null;
        if (at.tried.has(htmlState(at.doc))) return;
        if (at.unsettled) at.retries += 1;
        setFailed(false);
      });
    };
    if (at.unsettled && at.retries < UNSETTLED_RETRIES) retry();
    const theme = typeof MutationObserver === 'function' ? new MutationObserver(retry) : null;
    theme?.observe(at.doc.documentElement, { attributes: true });
    return () => {
      theme?.disconnect();
      cancel?.();
    };
  }, [failed]);
  if (failed) return fallback;
  const words = runtime.words(slot);
  const scope: Scope = { slot, props, words, loops: {}, loopSpecs: {} };
  return (
    <div ref={frame} data-kit-slot={slot}>
      {renderBlock(runtime, tree, scope, depth, null)}
    </div>
  );
}

interface Scope {
  slot: string;
  props: Readonly<Record<string, unknown>>;
  words: Readonly<Record<string, string>>;
  loops: Readonly<Record<string, unknown>>;
  loopSpecs: Readonly<Record<string, PropSpec>>;
}

function valueAt(runtime: SkinRuntime, scope: Scope, path: readonly string[]): unknown {
  const [root, ...rest] = path;
  if (root === 't') return scope.words[rest[0] ?? ''] ?? '';
  if (root === 'w') {
    const words = runtime.skin.words ?? {};
    const lang = runtime.language;
    const base = lang.split('-')[0] ?? lang;
    return words[lang]?.[rest[0] ?? ''] ?? words[base]?.[rest[0] ?? ''] ?? words[runtime.skin.defaultLanguage ?? '']?.[rest[0] ?? ''] ?? '';
  }
  let value: unknown = root !== undefined && root in scope.loops ? scope.loops[root] : scope.props[root ?? ''];
  for (const seg of rest) value = typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[seg] : undefined;
  return value;
}

function truthy(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  return value !== null && value !== undefined && value !== false && value !== '';
}

function holds(runtime: SkinRuntime, scope: Scope, when: string): boolean {
  const m = /^(!?)([a-zA-Z][a-zA-Z0-9.]*)(?:=([a-z0-9-]{1,32}))?$/.exec(when);
  if (m === null) throw new Error('when');
  const value = valueAt(runtime, scope, (m[2] ?? '').split('.'));
  const result = m[3] !== undefined ? value === m[3] : truthy(value);
  return m[1] === '!' ? !result : result;
}

/** Any letter, of any script: a value without one (digits, signs, spaces) has no direction of its own. */
const LETTER = /\p{L}/u;

/** A text template drawn as text nodes; a prop's value isolated (`<bdi>`); a figure in the app's own face. */
function renderTemplate(runtime: SkinRuntime, scope: Scope, template: string, keyBase: string): ReactNode[] {
  const pieces = parseTemplate(template);
  if (typeof pieces === 'string') throw new Error(pieces);
  return pieces.map((piece, i) => {
    if ('text' in piece) return <Fragment key={`${keyBase}${String(i)}`}>{piece.text}</Fragment>;
    const value = valueAt(runtime, scope, piece.hole);
    const spec = specAt(runtime.contract, scope.slot, scope.loopSpecs, piece.hole);
    if (spec?.kind === 'rich') return <Fragment key={`${keyBase}${String(i)}`}>{renderRich(runtime, value)}</Fragment>;
    const text = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
    if (spec?.kind === 'figure') {
      return (
        <span key={`${keyBase}${String(i)}`} className="kit-figure">
          {text}
        </span>
      );
    }
    if (text === '') return <Fragment key={`${keyBase}${String(i)}`} />;
    // The app's data, in whatever script it is written: isolated from the words around it, so a Latin name or a phone
    // number in an Arabic page reads as written. A value with no letter at all (a phone number) runs left to right.
    return (
      <bdi key={`${keyBase}${String(i)}`} {...(LETTER.test(text) ? {} : { dir: 'ltr' })}>
        {text}
      </bdi>
    );
  });
}

/** Template text as one string (an accessible name, an alt). */
function templateText(runtime: SkinRuntime, scope: Scope, template: string): string {
  const pieces = parseTemplate(template);
  if (typeof pieces === 'string') throw new Error(pieces);
  return pieces.map((piece) => ('text' in piece ? piece.text : String(valueAt(runtime, scope, piece.hole) ?? ''))).join('');
}

function renderRuns(runtime: SkinRuntime, runs: unknown): ReactNode {
  if (!Array.isArray(runs)) return null;
  return runs.map((run, i) => {
    if (typeof run !== 'object' || run === null || typeof (run as RichRun).text !== 'string') return null;
    const r = run as RichRun;
    let node: ReactNode = r.text;
    if (r.em === true) node = <em>{node}</em>;
    if (r.strong === true) node = <strong>{node}</strong>;
    if (typeof r.to === 'string' && linkShapeSafe(r.to)) node = runtime.renderLink({ to: r.to, external: EXTERNAL.test(r.to), children: node });
    return <Fragment key={i}>{node}</Fragment>;
  });
}

/** Rich text, drawn by the kit's own fixed renderer: paragraphs and lists. */
function renderRich(runtime: SkinRuntime, value: unknown): ReactNode {
  if (!Array.isArray(value)) return null;
  return value.map((block, i) => {
    if (typeof block !== 'object' || block === null) return null;
    const b = block as Record<string, unknown>;
    if (Array.isArray(b['p'])) return <p key={i}>{renderRuns(runtime, b['p'])}</p>;
    const list = Array.isArray(b['ul']) ? 'ul' : Array.isArray(b['ol']) ? 'ol' : null;
    if (list === null) return null;
    const items = (b[list] as unknown[]).map((runs, j) => <li key={j}>{renderRuns(runtime, runs)}</li>);
    return list === 'ul' ? <ul key={i}>{items}</ul> : <ol key={i}>{items}</ol>;
  });
}

/** A link the browser follows as an address, not one of the app's routes. */
const EXTERNAL = /^(https|mailto|tel):/i;

const cls = (slot: string, names: string | undefined): string | undefined =>
  names === undefined ? undefined : names.split(/\s+/).filter(Boolean).map((name) => `sk-${slot.replace(/\./g, '-')}-${name}`).join(' ');

function hasHost(block: Block): boolean {
  return block.t === 'host' || (block.c ?? []).some(hasHost);
}

/** Draw one block; throws on anything the allow-list doesn't hold (the boundary draws the app's part). */
function renderBlock(runtime: SkinRuntime, block: Block, scope: Scope, depth: number, ground: 'accent' | 'accent-2' | null, key?: string | number): ReactNode {
  if (depth > LIMITS.depth || !(BLOCK_TYPES as readonly string[]).includes(block.t)) throw new Error('a block outside the vocabulary');
  if (block.when !== undefined && !holds(runtime, scope, block.when)) return null;
  const on = block.on ?? null;
  const here = on ?? ground;
  const className = cls(scope.slot, block.cls);
  const onAttr = on === null ? {} : { 'data-kit-on': on };
  switch (block.t) {
    case 'stack':
    case 'row':
    case 'grid': {
      const tag = block.tag ?? 'div';
      if (!(CONTAINER_TAGS as readonly string[]).includes(tag)) throw new Error('a tag outside the vocabulary');
      const Tag = tag as 'div';
      const pathAttr = hasHost(block) ? { 'data-kit-hostpath': '' } : {};
      const label = block.label === undefined ? {} : { 'aria-label': templateText(runtime, scope, block.label) };
      let children: ReactNode;
      if (block.each !== undefined) {
        const list = valueAt(runtime, scope, block.each.split('.'));
        const items = Array.isArray(list) ? list.slice(0, LIMITS.eachDrawn) : [];
        const loop = block.as ?? 'item';
        const spec = specAt(runtime.contract, scope.slot, scope.loopSpecs, block.each.split('.'));
        children = items.map((element, i) => {
          if (typeof block.item === 'string') {
            const target = block.item.slice(1);
            const reused = runtime.skin.slots[target];
            if (runtime.contract.slots[target]?.reusable !== true || reused === undefined || target === scope.slot) throw new Error('a reused slot outside the contract');
            return (
              <SlotBoundary key={i} fallback={null} onError={() => undefined}>
                <SlotFrame runtime={runtime} slot={target} tree={reused} props={{ item: element }} fallback={null} depth={depth + 1} />
              </SlotBoundary>
            );
          }
          if (block.item === undefined) return null;
          const inner: Scope = { ...scope, loops: { ...scope.loops, [loop]: element }, loopSpecs: { ...scope.loopSpecs, ...(spec?.of === undefined ? {} : { [loop]: spec.of }) } };
          return renderBlock(runtime, block.item, inner, depth + 1, here, i);
        });
      } else children = (block.c ?? []).map((child, i) => renderBlock(runtime, child, scope, depth + 1, here, i));
      return (
        <Tag key={key} className={className} {...onAttr} {...pathAttr} {...label}>
          {children}
        </Tag>
      );
    }
    case 'heading': {
      const level = block.level ?? 2;
      if (!Number.isInteger(level) || level < 1 || level > 6) throw new Error('a heading level outside 1–6');
      const Tag = `h${String(level)}` as 'h2';
      const id = block.id === undefined ? {} : { id: `sk-${block.id.startsWith('{') ? String(valueAt(runtime, scope, block.id.slice(1, -1).split('.')) ?? '') : block.id}` };
      return (
        <Tag key={key} className={className} {...id}>
          {block.parts !== undefined ? renderParts(runtime, scope, block.parts) : renderTemplate(runtime, scope, block.text ?? '', 'h')}
        </Tag>
      );
    }
    case 'text': {
      const content = block.parts !== undefined ? renderParts(runtime, scope, block.parts) : renderTemplate(runtime, scope, block.text ?? '', 't');
      // A rich hole draws its own paragraphs: wrap it in a div, never a p.
      const rich = block.text !== undefined && specAt(runtime.contract, scope.slot, scope.loopSpecs, (/^\{([^}]+)\}$/.exec(block.text)?.[1] ?? '').split('.'))?.kind === 'rich';
      if (rich) return <div key={key} className={className}>{content}</div>;
      return block.inline === true ? <span key={key} className={className}>{content}</span> : <p key={key} className={className}>{content}</p>;
    }
    case 'image': {
      const src = block.src ?? '';
      if (src.startsWith('asset:')) {
        const file = src.slice('asset:'.length);
        const alt = block.decorative === true ? '' : templateText(runtime, scope, block.alt ?? '');
        return <img key={key} className={className} src={`${runtime.base}${file}`} alt={alt} loading="lazy" decoding="async" />;
      }
      const value = valueAt(runtime, scope, src.slice(1, -1).split('.')) as PictureValue | null | undefined;
      if (value === null || value === undefined || typeof value.url !== 'string') return null;
      const alt = block.decorative === true || value.decorative === true ? '' : block.alt !== undefined ? templateText(runtime, scope, block.alt) : (value.alt ?? '');
      return <img key={key} className={className} src={value.url} alt={alt} loading="lazy" decoding="async" {...(value.w === undefined ? {} : { width: value.w })} {...(value.h === undefined ? {} : { height: value.h })} />;
    }
    case 'link': {
      const raw = block.to ?? '';
      let to = raw;
      if (raw.startsWith('{')) {
        const path = raw.slice(1, -1).split('.');
        const value = valueAt(runtime, scope, path);
        if (typeof value !== 'string' || value === '') return null;
        const spec = specAt(runtime.contract, scope.slot, scope.loopSpecs, path);
        to = spec?.kind === 'anchor' ? `#sk-${value}` : value;
        // The app checked an owner's link (`checkTarget`); this is the last word on its shape, in any case.
        if (spec?.kind === 'target' && !linkShapeSafe(to)) return null;
      }
      const external = EXTERNAL.test(to);
      const children = block.c !== undefined ? block.c.map((child, i) => renderBlock(runtime, child, scope, depth + 1, here, i)) : block.parts !== undefined ? renderParts(runtime, scope, block.parts) : renderTemplate(runtime, scope, block.text ?? '', 'l');
      return (
        <Fragment key={key}>
          {runtime.renderLink({
            to,
            external,
            ...(className === undefined ? {} : { className }),
            ...(block.label === undefined ? {} : { label: templateText(runtime, scope, block.label) }),
            children: on === null ? children : <span {...onAttr}>{children}</span>,
          })}
        </Fragment>
      );
    }
    case 'icon': {
      const name = block.name?.startsWith('{') === true ? String(valueAt(runtime, scope, block.name.slice(1, -1).split('.')) ?? '') : (block.name ?? '');
      if (!(runtime.contract.icons ?? []).includes(name)) return null;
      return <Fragment key={key}>{runtime.renderIcon(name, className)}</Fragment>;
    }
    case 'host': {
      const name = block.name ?? '';
      if (!(runtime.contract.slots[scope.slot]?.hosts ?? []).includes(name)) throw new Error('a host outside the slot');
      const drawn = (runtime.contract.slots[scope.slot]?.reusable === true ? runtime.hosts[name]?.(scope.props['item']) : runtime.hosts[name]?.()) ?? HOST_OFF;
      const off = drawn === HOST_OFF ? { 'data-kit-host-off': '' } : {};
      return (
        <span key={key} className="kit-host" data-kit-host={name} {...off} {...(here === null ? {} : { 'data-kit-on': here })} style={{ '--kit-area': block.area ?? 'auto' }}>
          {drawn === HOST_OFF ? null : drawn}
        </span>
      );
    }
  }
}

function renderParts(runtime: SkinRuntime, scope: Scope, parts: readonly { text: string; mono?: boolean }[]): ReactNode {
  return parts.map((part, i) => {
    const content = renderTemplate(runtime, scope, part.text, `p${String(i)}-`);
    return part.mono === true ? (
      <span key={i} className="kit-mono">
        {content}
      </span>
    ) : (
      <Fragment key={i}>{content}</Fragment>
    );
  });
}

/**
 * The skin's own pages, for the app's nav and footer: by address, with each
 * one's title in the shopper's language (a site-format page's own language
 * when it has one; kit 1.3). Empty with no skin, or an app that shows no pages.
 */
export function skinPages(runtime: SkinRuntime | null, language?: string): { address: string; title: string }[] {
  if (runtime === null || runtime.contract.pages === undefined) return [];
  const lang = language ?? runtime.language;
  return Object.entries(runtime.skin.pages ?? {}).flatMap(([address, page]) => {
    const head = shopPageHead(page, lang);
    return head === null ? [] : [{ address, title: head.title }];
  });
}

/** The language a skin's page names: a version 1 page's `language`, a site-format page's only page's. */
function languageOf(page: unknown): string | undefined {
  if (typeof page !== 'object' || page === null) return undefined;
  const record = page as { language?: unknown; pages?: { language?: unknown }[] };
  const named = record.language ?? record.pages?.[0]?.language ?? (record as { defaultLanguage?: unknown }).defaultLanguage;
  return typeof named === 'string' ? named : undefined;
}

/**
 * One of the skin's own pages, at the contract's page prefix, drawn by the
 * page renderer: pictures from the skin's folder, links among its pages and
 * the app's routes. `fallback` (the app's "not available") with no skin, a
 * view that dropped it, a screen that isn't free, an app that shows no
 * pages, or no page at that address.
 */
export function SkinPage({
  address,
  language,
  dir,
  fallback,
}: {
  address: string;
  /** The page's language and direction: by default the page's own `language`, else the skin's default language, and its direction. */
  language?: string;
  dir?: 'ltr' | 'rtl';
  fallback: ReactNode;
}): ReactNode {
  const context = useContext(RuntimeContext);
  const runtime = context?.runtime ?? null;
  if (runtime === null || context === null || context.view.dropped || runtime.screen !== 'free' || runtime.contract.pages === undefined) return fallback;
  const pages = runtime.skin.pages ?? {};
  if (!Object.hasOwn(pages, address)) return fallback;
  return (
    <PageView
      page={pages[address]}
      kind="skin"
      language={language ?? languageOf(pages[address]) ?? runtime.skin.defaultLanguage ?? runtime.language}
      {...(dir === undefined ? {} : { dir })}
      pictureUrl={(file) => `${runtime.base}${file}`}
      pageRoute={(key) => (Object.hasOwn(pages, key) ? `page:${key}` : null)}
      routes={runtime.contract.routes}
      renderLink={runtime.renderLink}
      renderIcon={runtime.renderIcon}
      fallback={fallback}
    />
  );
}

/**
 * A SLOT POINT, made once per app: where the app hands a part of its chrome
 * to its look.
 *
 * `makeSlot` gives the app its `Slot` component. Each slot is given its props
 * and its own words in the shopper's language (`t`, from the app's
 * messages), and is drawn by the worn skin package when there is one (the
 * kit's `SkinSlot`), with the app's own drawing as the fallback, and by the
 * app's own drawing otherwise.
 *
 * Two elements, always: the app's wrapper (`display: contents` in the app's
 * CSS, so it draws no box; it marks where a slot's DOM begins and ends with
 * `data-slot`), and inside it the kit's own frame (`data-kit-slot`), the
 * element that contains the skin. A frame drawn as `display: contents`
 * can't contain anything, so the kit draws the app's own part there instead.
 */
/** A slot's own words, each in the shopper's language. */
type SlotWords = Readonly<Record<string, string>>;

export interface MakeSlotOptions<P extends { [K in keyof P]: { t: SlotWords } }, T> {
  /** The app's wrapper class (`display: contents`). */
  className: string;
  /** Each slot's own words, from the app's messages. */
  words: { [K in keyof P]: (t: T) => P[K]['t'] };
  /** The app's message function (a hook: called while drawing). */
  useT: () => T;
  /** The app's own drawing of a slot, for the look in force (a hook: called while drawing). */
  useDrawing: <K extends keyof P>(id: K) => ComponentType<P[K]>;
}

/** The app's `Slot`: `<Slot id="home.hero" props={…} />`. */
export function makeSlot<P extends { [K in keyof P]: { t: SlotWords } }, T>(options: MakeSlotOptions<P, T>): <K extends keyof P & string>(input: { id: K; props: Omit<P[K], 't'> }) => ReactNode {
  return function Slot<K extends keyof P & string>({ id, props }: { id: K; props: Omit<P[K], 't'> }): ReactNode {
    const t = options.useT();
    const Draw = options.useDrawing(id);
    const all = { ...props, t: options.words[id](t) } as unknown as P[K];
    return (
      <div className={options.className} data-slot={id}>
        <SkinSlot name={id} props={all as unknown as Record<string, unknown>} fallback={<Draw {...(all as P[K] & object)} />} />
      </div>
    );
  };
}

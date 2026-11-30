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
 *    big enough, inside its slot and not covered; otherwise the slot falls
 *    back to the app's own.
 *  - On a bare screen no slot draws; on a rules screen only the contract's
 *    rules slots do.
 *  - Pages (kit 1.1): `PageView` draws a page document (a Landing page the
 *    app reads from its `_pages/` folder); `SkinPage` draws one of the skin's
 *    own pages through the same renderer, on a free screen only.
 */
import { Component, createContext, Fragment, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { PropSpec, SkinContract } from './contract.js';
import { PageView } from './page-react.js';
import { BLOCK_TYPES, CONTAINER_TAGS, LIMITS, parseTemplate, specAt, type Block, type SkinPackage } from './validate.js';

export { PageView, type PageViewProps } from './page-react.js';

/** What a link the skin draws is given; the app draws it with its own router. */
export interface SkinLinkProps {
  /** A route id (`shop`), an app-checked target (`https:…`, `mailto:…`), or `#sk-<anchor>`. */
  to: string;
  external: boolean;
  className?: string;
  label?: string;
  children: ReactNode;
}

/** One run of rich text, or a list of them. */
export interface RichRun {
  text: string;
  strong?: boolean;
  em?: boolean;
  to?: string;
}
export type RichBlock = { p: RichRun[] } | { ul: RichRun[][] } | { ol: RichRun[][] };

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
  /** The app's own controls: what each host draws (or HOST_OFF). */
  hosts: Readonly<Record<string, () => ReactNode | typeof HOST_OFF>>;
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

/** Hosts are visible, big enough, inside the slot and on top. */
function hostReads(host: HTMLElement, frame: DOMRect): boolean {
  if (host.hasAttribute('data-kit-host-off')) return true;
  if (!host.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
  const rect = host.getBoundingClientRect();
  if (rect.width < 24 || rect.height < 24) return false;
  if (rect.left < frame.left - 0.5 || rect.top < frame.top - 0.5 || rect.right > frame.right + 0.5 || rect.bottom > frame.bottom + 0.5) return false;
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  if (x >= 0 && y >= 0 && x < (globalThis.innerWidth ?? 0) && y < (globalThis.innerHeight ?? 0)) {
    const hit = host.ownerDocument.elementFromPoint(x, y);
    if (hit !== null && !host.contains(hit)) return false;
  }
  return true;
}

function SlotFrame({ runtime, slot, tree, props, fallback, depth }: { runtime: SkinRuntime; slot: string; tree: Block; props: Readonly<Record<string, unknown>>; fallback: ReactNode; depth: number }): ReactNode {
  const frame = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const groups = runtime.contract.slots[slot]?.requiredHosts ?? [];
  useLayoutEffect(() => {
    const element = frame.current;
    if (element === null || groups.length === 0) return;
    const check = () => {
      if (typeof element.checkVisibility !== 'function') return;
      const box = element.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) return;
      const ok = groups.every((group) => group.some((name) => {
        const host = element.querySelector<HTMLElement>(`[data-kit-host="${name}"]`);
        return host !== null && hostReads(host, box);
      }));
      if (!ok) setFailed(true);
    };
    check();
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(check);
    observer.observe(element);
    return () => observer.disconnect();
  }, [groups]);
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

/** A text template drawn as text nodes; a figure in the app's own face. */
function renderTemplate(runtime: SkinRuntime, scope: Scope, template: string, keyBase: string): ReactNode[] {
  const pieces = parseTemplate(template);
  if (typeof pieces === 'string') throw new Error(pieces);
  return pieces.map((piece, i) => {
    if ('text' in piece) return <Fragment key={`${keyBase}${String(i)}`}>{piece.text}</Fragment>;
    const value = valueAt(runtime, scope, piece.hole);
    const spec = specAt(runtime.contract, scope.slot, scope.loopSpecs, piece.hole);
    if (spec?.kind === 'rich') return <Fragment key={`${keyBase}${String(i)}`}>{renderRich(runtime, value)}</Fragment>;
    const text = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
    return spec?.kind === 'figure' ? (
      <span key={`${keyBase}${String(i)}`} className="kit-figure">
        {text}
      </span>
    ) : (
      <Fragment key={`${keyBase}${String(i)}`}>{text}</Fragment>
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
    if (typeof r.to === 'string') node = runtime.renderLink({ to: r.to, external: /^(https|mailto|tel):/.test(r.to), children: node });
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
        if (spec?.kind === 'target' && /^[a-z]+:/.test(to) && !/^(https|mailto|tel):/.test(to)) return null;
      }
      const external = /^(https|mailto|tel):/.test(to);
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
      const drawn = runtime.hosts[name]?.() ?? HOST_OFF;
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

/** The skin's own pages, for the app's nav and footer: by address, with each one's title. Empty with no skin, or an app that shows no pages. */
export function skinPages(runtime: SkinRuntime | null): { address: string; title: string }[] {
  if (runtime === null || runtime.contract.pages === undefined) return [];
  return Object.entries(runtime.skin.pages ?? {}).map(([address, page]) => ({ address, title: page.title }));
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
  /** The shopper's language and direction: the skin's pages are written in its default language. */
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
      language={language ?? runtime.skin.defaultLanguage ?? runtime.language}
      dir={dir ?? 'ltr'}
      pictureUrl={(file) => `${runtime.base}${file}`}
      pageRoute={(key) => (Object.hasOwn(pages, key) ? `page:${key}` : null)}
      routes={runtime.contract.routes}
      renderLink={runtime.renderLink}
      renderIcon={runtime.renderIcon}
      fallback={fallback}
    />
  );
}

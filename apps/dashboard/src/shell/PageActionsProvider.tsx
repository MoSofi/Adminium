// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Page → topbar channel (03 app-shell, and the Analytics comp's header, whose
 * right cluster carries a page-owned range control and Export button next to
 * the shell's own search/bell/avatar).
 *
 * Until this landed a page had no way to put anything in the header: `Topbar`
 * took a title and four shell callbacks, and every page rendered its own
 * in-content toolbar instead. The channel exists so the APP-SIDE bindings can
 * hoist page-level chrome; the `@adminium/widgets` templates must keep out of
 * it, since they ship without the app's React context.
 *
 * Two payloads, two mechanisms, deliberately:
 *
 * - **Actions travel by portal.** A `ReactNode` has no stable identity across
 *   renders, so pushing one into context state needs either a hand-maintained
 *   dependency array at every call site or a re-render of the entire shell on
 *   every page render. A portal has neither problem: the node stays in the
 *   page's React tree (its context, its closures, its event bubbling) and only
 *   its DOM position moves.
 * - **The subtitle travels by state.** It is a string, so it compares cheaply
 *   and its effect has honest dependencies — and `Topbar` needs the value
 *   itself, not a slot, to decide whether the title block is one line or two.
 *
 * One publisher per page: a second live `<PageActions>` overwrites the first's
 * subtitle and portals into the same container.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@adminium/ui';

/**
 * What a page tells the assistant about itself: which of the server's
 * contexts it is, and the page (never a table: the server reads the page's
 * table from the page). Structural on purpose: this file may not import the
 * assistant's tree, and the assistant's types are assignable to it.
 */
export interface PageAssistantContext {
  context: string;
  host: { connectionIds: string[]; pageId?: string; documentId?: string; tab?: string };
  /** The page draws its own Ask button, where its design has it: the shell then draws none. */
  ownButton?: boolean;
}

/** What that page is showing right now, in the list route's own spellings: what "these" means. */
export interface PageAssistantView {
  q?: string;
  order?: string;
  where?: string;
  selectedIds?: string[];
  recordId?: string;
}

/**
 * The same, for the person: what the panel's header and its chip say of the
 * page. Never sent to the server: a count on screen is not a fact the
 * assistant should be told, it reads its own.
 */
export interface PageAssistantShown {
  /** The page's name. */
  title?: string;
  /** How many rows the grid counts under its search and filters; null while it does not know. */
  rows?: number | null;
  /** The open record, as the page calls it ("Order #1042"). */
  record?: string;
}

/** The page as the assistant is handed it: the context, with what the page is showing folded in. */
export interface PublishedPageAssistant {
  context: string;
  host: PageAssistantContext['host'] & { view?: PageAssistantView };
  shown: PageAssistantShown;
  ownButton: boolean;
}

/**
 * The assistant's part of the channel is a STORE, not state.
 *
 * A grid publishes what it shows on every search, sort, filter and tick. As
 * provider state each of those would re-render the top bar and every
 * publisher on the page; nothing but the assistant's button and panel reads
 * it. So the provider holds one stable object, publishers write to it, and
 * readers subscribe to it alone.
 */
interface AssistantStore {
  get: () => PublishedPageAssistant | null;
  subscribe: (listener: () => void) => () => void;
  setBase: (base: PageAssistantContext | null) => void;
  setView: (key: 'page' | 'view', view: PageAssistantView | null) => void;
  setShown: (key: 'page' | 'view', shown: PageAssistantShown | null) => void;
  /**
   * What only the page can do with a draft: draw it with the page's own
   * renderer, put it on screen, follow a save. Functions and an unsaved
   * document, so they are held by reference and read when they are needed;
   * nothing is notified when they change, and nothing has to be.
   */
  handlers: { current: unknown };
}

function createAssistantStore(): AssistantStore {
  let base: PageAssistantContext | null = null;
  // Two publishers, as for the words below: the binding says what its grid shows, the frame which
  // record is open. The frame's is laid over the binding's, so a record open on a page whose own
  // template also draws its list is still "this record".
  const views: Record<'page' | 'view', PageAssistantView | null> = { page: null, view: null };
  let merged: PublishedPageAssistant | null = null;
  // Two publishers, as for the context: the frame names the page, its binding counts what is on it.
  const shown: Record<'page' | 'view', PageAssistantShown | null> = { page: null, view: null };
  const listeners = new Set<() => void>();
  const publish = () => {
    const view = views.page === null && views.view === null ? null : { ...views.view, ...views.page };
    merged =
      base === null
        ? null
        : {
            context: base.context,
            host: view === null ? base.host : { ...base.host, view },
            shown: { ...shown.page, ...shown.view },
            ownButton: base.ownButton === true,
          };
    for (const listener of listeners) listener();
  };
  return {
    get: () => merged,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setBase: (next) => {
      base = next;
      publish();
    },
    setView: (key, next) => {
      views[key] = next;
      publish();
    },
    setShown: (key, next) => {
      shown[key] = next;
      publish();
    },
    handlers: { current: null },
  };
}

interface PageActionsChannel {
  /** The page's context for the assistant; see {@link AssistantStore}. Stable for the provider's life. */
  assistant: AssistantStore;
  /** Topbar mount point for portalled action nodes; null until the slot mounts. */
  container: HTMLElement | null;
  setContainer: (element: HTMLElement | null) => void;
  subtitle: string | null;
  title: string | null;
  documentTitle: string | null;
  backTo: string | null;
  /** A publisher's value for a field (null withdraws it); see {@link PublishedField}. Stable for the provider's life. */
  publish: (field: PublishedField, publisher: symbol, value: string | null) => void;
  /** Mount point beside the topbar h1 for a page's title chip; null until the slot mounts. */
  titleContainer: HTMLElement | null;
  setTitleContainer: (element: HTMLElement | null) => void;
}

/**
 * The texts a page publishes to the topbar. Each keeps its publishers in the
 * order they began, and shows the newest still mounted: when one goes, the one
 * before it shows again. (A field cleared by whichever publisher went last
 * once let an add-on's loading screen leave its page reading "Home".)
 */
type PublishedField = 'subtitle' | 'title' | 'documentTitle' | 'backTo';
const NOTHING_PUBLISHED: Record<PublishedField, string | null> = { subtitle: null, title: null, documentTitle: null, backTo: null };

/** One publisher's value for a field while it is mounted: updated in place, withdrawn when it goes or stops naming one. */
function usePublished(publish: PageActionsChannel['publish'] | undefined, field: PublishedField, value: string | undefined): void {
  const [publisher] = useState(() => Symbol(field));
  useEffect(() => {
    if (publish === undefined) return undefined;
    return () => publish(field, publisher, null);
  }, [publish, field, publisher]);
  useEffect(() => {
    publish?.(field, publisher, value ?? null);
  }, [publish, field, publisher, value]);
}

const PageActionsContext = createContext<PageActionsChannel | null>(null);

/** Wraps the Topbar + routed outlet pair so the slot and its publishers share a channel. */
export function PageActionsProvider({ children }: { children: ReactNode }) {
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const [shown, setShown] = useState<Record<PublishedField, string | null>>(NOTHING_PUBLISHED);
  const publishers = useRef<Record<PublishedField, { publisher: symbol; value: string }[]>>({ subtitle: [], title: [], documentTitle: [], backTo: [] });
  const publish = useCallback((field: PublishedField, publisher: symbol, value: string | null) => {
    const list = publishers.current[field];
    const at = list.findIndex((one) => one.publisher === publisher);
    if (value === null) {
      if (at >= 0) list.splice(at, 1);
    } else if (at >= 0) list[at] = { publisher, value };
    else list.push({ publisher, value });
    const next = list.at(-1)?.value ?? null;
    setShown((before) => (before[field] === next ? before : { ...before, [field]: next }));
  }, []);
  const { subtitle, title, documentTitle, backTo } = shown;
  const [titleContainer, setTitleContainer] = useState<HTMLElement | null>(null);
  const assistant = useRef<AssistantStore | null>(null);
  assistant.current ??= createAssistantStore();
  const assistantStore = assistant.current;
  const value = useMemo<PageActionsChannel>(
    () => ({
      assistant: assistantStore,
      container,
      setContainer,
      subtitle,
      title,
      documentTitle,
      backTo,
      publish,
      titleContainer,
      setTitleContainer,
    }),
    [assistantStore, container, subtitle, title, documentTitle, backTo, publish, titleContainer],
  );
  return <PageActionsContext.Provider value={value}>{children}</PageActionsContext.Provider>;
}

/**
 * The topbar mount point. `empty:hidden` matters: an always-rendered empty div
 * would still consume one `gap` step of the right cluster on every page that
 * publishes nothing, shifting search/bell/avatar by 10px for no reason.
 */
export function PageActionsSlot({ className }: { className?: string }) {
  const channel = useContext(PageActionsContext);
  if (channel === null) return null;
  return (
    <div
      ref={channel.setContainer}
      data-part="topbar-page-actions"
      className={cn('flex items-center gap-2 empty:hidden', className)}
    />
  );
}

/**
 * The mount point BESIDE the topbar h1: a chip a page pins to its own name —
 * "Based on invoices-2026-08-30.csv" — travels by portal like the actions do,
 * and for the same reason. `empty:hidden` so a page that pins nothing costs
 * the title row no gap.
 */
export function PageTitleAdornmentSlot({ className }: { className?: string }) {
  const channel = useContext(PageActionsContext);
  if (channel === null) return null;
  return (
    <span
      ref={channel.setTitleContainer}
      data-part="topbar-title-adornment"
      className={cn('inline-flex shrink-0 items-center gap-2 empty:hidden', className)}
    />
  );
}

/** The published page subtitle, or null outside a provider / when nothing is published. */
export function usePageSubtitle(): string | null {
  return useContext(PageActionsContext)?.subtitle ?? null;
}

/**
 * The published topbar heading. Null means "the shell derives it", which is
 * right for `/p/$slug` (the nav row already names it) and wrong for a routed
 * sub-screen like a page editor: the shell's fallback is `nav.home`, so those
 * screens read "Home" while their own <h1> says something else.
 */
export function usePageTitle(): string | null {
  return useContext(PageActionsContext)?.title ?? null;
}

/**
 * The published BROWSER TAB name, for the screens whose `<h1>` alone does not
 * identify them. Null means "the tab mirrors the h1", which is what nearly
 * every screen wants — see `PageActionsProps.documentTitle`.
 */
export function usePageDocumentTitle(): string | null {
  return useContext(PageActionsContext)?.documentTitle ?? null;
}

/** Where the topbar's back control returns to, or null for no back control. */
export function usePageBackTo(): string | null {
  return useContext(PageActionsContext)?.backTo ?? null;
}

const NO_SUBSCRIPTION = () => () => undefined;
const NO_ASSISTANT = () => null;

/**
 * The page's context for the assistant, or null when the page on screen
 * publishes none (and outside a provider). Re-renders its reader, and only its
 * reader, when the page or what it shows changes.
 */
export function usePageAssistant(): PublishedPageAssistant | null {
  const store = useContext(PageActionsContext)?.assistant;
  return useSyncExternalStore(store?.subscribe ?? NO_SUBSCRIPTION, store?.get ?? NO_ASSISTANT, NO_ASSISTANT);
}

/**
 * Hand the assistant what only this page can do with a draft, for as long as
 * the page is mounted. Kept apart from {@link PageActions}' props because it
 * is functions and an unsaved document: nothing to compare, nothing to publish.
 */
export function usePageAssistantHandlers<T>(handlers: T): void {
  const store = useContext(PageActionsContext)?.assistant;
  // Every render: the page's closures and its unsaved document are always the latest.
  useEffect(() => {
    if (store === undefined) return;
    store.handlers.current = handlers;
  });
  useEffect(
    () => () => {
      if (store !== undefined) store.handlers.current = null;
    },
    [store],
  );
}

/** Reads the current page's handlers at the moment they are needed; null when the page handed none. */
export function usePageAssistantHandlersRef<T>(): () => T | null {
  const store = useContext(PageActionsContext)?.assistant;
  return () => (store === undefined ? null : (store.handlers.current as T | null));
}

export interface PageActionsProps {
  /**
   * This page, for the assistant: published while mounted, cleared on
   * unmount. The shell draws the Ask button from it, so a page that publishes
   * none has none. One publisher a page, like the texts.
   */
  assistant?: PageAssistantContext | undefined;
  /**
   * What the page is showing (a grid's search, sort, filters and ticked rows;
   * the record that is open). Published apart from {@link assistant} because
   * a different component knows it: the page's frame knows which page this
   * is, its binding knows what is on screen.
   */
  assistantView?: PageAssistantView | undefined;
  /** What the panel says of the page, for the person; published beside whichever of the two above this publisher sends. */
  assistantShown?: PageAssistantShown | undefined;
  /** Topbar h1 for this screen. Overrides the shell's path-derived title. */
  title?: string | undefined;
  /** Secondary line under the topbar h1 — page context, not a restatement of the title. */
  subtitle?: string | undefined;
  /**
   * Overrides the browser tab's name for this screen. Omit it: the tab is
   * composed from the topbar h1 and the workspace name, and a screen whose
   * heading names it needs nothing here.
   *
   * It exists for the shapes the h1 cannot serve. A record page's h1 is the
   * record ("Northwind"), which in a tab strip says nothing about which page
   * you are on — it publishes "Northwind · Customers". A full-page system
   * state names the tab after the state rather than the page it replaced.
   *
   * It is NOT the way to fix a screen whose topbar reads "Home": that screen
   * is missing a `title`, and naming only its tab leaves the chrome wrong.
   */
  documentTitle?: string | undefined;
  /**
   * Path the topbar's back control returns to. A sub-screen reached from a
   * list publishes the list's path; omit it and no back control renders.
   */
  backTo?: string | undefined;
  /** A chip rendered beside the topbar h1 — a fact about THIS screen, not an action. */
  titleAdornment?: ReactNode;
  /** Controls rendered at the start of the topbar's right cluster. */
  children?: ReactNode;
}

/**
 * Publishes topbar content for as long as it is mounted. A component rather
 * than a hook so `children` re-render with the page — no dependency array to
 * keep in sync, and no stale closure in a hoisted button's onClick.
 *
 * Render it anywhere inside the page; it draws nothing where it sits.
 */
export function PageActions({
  assistant,
  assistantView,
  assistantShown,
  title,
  subtitle,
  documentTitle,
  backTo,
  titleAdornment,
  children,
}: PageActionsProps): ReactNode {
  const channel = useContext(PageActionsContext);
  const publish = channel?.publish;

  // Withdrawing on unmount is what stops one page's texts bleeding onto the
  // next: React runs every destroy before any create in the same commit, so a
  // route swap withdraws then republishes rather than the reverse. A
  // publisher that goes gives the field back to the one before it (an add-on
  // page's own state publishing inside its host's title), never to nothing.
  usePublished(publish, 'subtitle', subtitle);
  usePublished(publish, 'title', title);
  usePublished(publish, 'documentTitle', documentTitle);
  usePublished(publish, 'backTo', backTo);

  // By VALUE: a caller builds these objects as it renders, and an effect keyed on their identity
  // would publish on every render of the page.
  const assistantStore = channel?.assistant;
  const assistantKey = assistant === undefined ? null : JSON.stringify(assistant);
  useEffect(() => {
    if (assistantStore === undefined || assistantKey === null) return;
    assistantStore.setBase(JSON.parse(assistantKey) as PageAssistantContext);
    return () => assistantStore.setBase(null);
  }, [assistantStore, assistantKey]);
  // The frame's words and view go in the frame's slot and a binding's in the binding's, so neither clears the other.
  const viewSlot = assistant !== undefined ? 'page' : 'view';
  const viewKey = assistantView === undefined ? null : JSON.stringify(assistantView);
  useEffect(() => {
    if (assistantStore === undefined || viewKey === null) return;
    assistantStore.setView(viewSlot, JSON.parse(viewKey) as PageAssistantView);
    return () => assistantStore.setView(viewSlot, null);
  }, [assistantStore, viewKey, viewSlot]);

  const shownSlot = viewSlot;
  const shownKey = assistantShown === undefined ? null : JSON.stringify(assistantShown);
  useEffect(() => {
    if (assistantStore === undefined || shownKey === null) return;
    assistantStore.setShown(shownSlot, JSON.parse(shownKey) as PageAssistantShown);
    return () => assistantStore.setShown(shownSlot, null);
  }, [assistantStore, shownKey, shownSlot]);

  if (channel === null) return null;
  return (
    <>
      {channel.titleContainer !== null && titleAdornment !== undefined
        ? createPortal(titleAdornment, channel.titleContainer)
        : null}
      {channel.container !== null && children !== undefined ? createPortal(children, channel.container) : null}
    </>
  );
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE CANVAS CORE'S MODEL: what both adapters share.
 *
 * - **Frames.** Desktop, Tablet and Phone at the site format's widths
 *   (`FRAME_WIDTHS`), drawn side by side ("All frames") or one at a time.
 *   One frame is the edited one; the others are drawn `inert`.
 * - **Zoom.** The scale the frames are drawn at. "Fit" picks the scale at
 *   which the shown frames fill the area's width; the field states that real
 *   scale.
 * - **The document.** The canvas holds one site document and changes it only
 *   through the site format's operations (`applySiteSave`), so every change is re-read by
 *   the parser before it is drawn, and every change has its exact inverse.
 *   Undo and Redo walk those inverses. Typing into one field within
 *   {@link GROUP_MS} is one entry, so Undo takes back a word, not a letter.
 *   An inverse the document refuses (its nodes changed since) is dropped with
 *   "Couldn't undo: that part changed since.".
 * - **Two writers.** The person's changes and the Designer's (`receive`, the
 *   site session's `site-ops`) each have their own Undo. Each entry knows the
 *   pages, nodes, words and site keys it touches; a change by the other writer
 *   to any of them marks the entry "changed since", and its Undo is refused
 *   and dropped rather than taking back the other writer's work.
 *
 * Pure but for the clock it is handed; the React hook is `useCanvasDoc`.
 */
import { useCallback, useRef, useState } from 'react';
import {
  applySiteSave,
  findNode,
  FRAME_WIDTHS,
  SITE_FRAMES,
  type SiteDocument,
  type SiteFrame,
  type SiteNode,
  opTouches,
  type SiteOp,
  type SitePlace,
  type SitePrimitive,
  type SiteProfile,
} from '@adminium/site';

export type FrameChoice = 'all' | SiteFrame;
export { FRAME_WIDTHS, SITE_FRAMES, type SiteFrame };

/** Typing into one field within this long is one Undo entry (the Pages editor's 1,200 ms). */
export const GROUP_MS = 1200;
/** How many entries Undo keeps (the Pages editor's 30). */
export const HISTORY_MAX = 30;
/** The gap between frames and the area's own padding, in screen pixels (22, and 18 on each side). */
export const FRAME_GAP = 22;
export const AREA_PAD = 36;
export const ZOOM_MIN = 0.1;
export const ZOOM_MAX = 2;
/** The steps Zoom in and Zoom out move between. */
export const ZOOM_STEPS = [0.1, 0.15, 0.2, 0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2] as const;

/** The frames a choice shows, in order. */
export function framesShown(choice: FrameChoice): SiteFrame[] {
  return choice === 'all' ? [...SITE_FRAMES] : [choice];
}

/** The scale at which the shown frames fill `areaWidth`, between the zoom's bounds. */
export function fitScale(choice: FrameChoice, areaWidth: number): number {
  const frames = framesShown(choice);
  const total = frames.reduce((sum, frame) => sum + FRAME_WIDTHS[frame], 0);
  const room = areaWidth - AREA_PAD - FRAME_GAP * (frames.length - 1);
  if (!(room > 0) || total <= 0) return ZOOM_MIN;
  return clampZoom(Math.floor((room / total) * 100) / 100);
}

export function clampZoom(scale: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, scale));
}

/** The next step in (`+1`) or out (`-1`) from a scale that may sit between steps. */
export function zoomStep(scale: number, direction: 1 | -1): number {
  if (direction === 1) return ZOOM_STEPS.find((step) => step > scale + 0.001) ?? ZOOM_MAX;
  return [...ZOOM_STEPS].reverse().find((step) => step < scale - 0.001) ?? ZOOM_MIN;
}

/** The zoom field's text: the real scale, as a whole percent. */
export function zoomText(scale: number): string {
  return `${Math.round(scale * 100)}%`;
}

// ── the selection's place and its tools ─────────────────────────────────────

/** Where a node sits as the site format's operations name it: the list it is in, its index, how many siblings. Null for a header or footer section, which never moves. */
export function placeOf(document: SiteDocument, id: string): { into: SitePlace; index: number; count: number; node: SiteNode } | null {
  const place = findNode(document, id);
  if (place === null) return null;
  if (place.parent !== null) {
    const siblings = 'children' in place.parent && Array.isArray(place.parent.children) ? place.parent.children : [];
    return { into: { node: place.parent.id }, index: place.index, count: siblings.length, node: place.node };
  }
  if ('page' in place.home) {
    const page = document.pages.find((one) => one.id === (place.home as { page: string }).page);
    return { into: { page: place.home.page }, index: place.index, count: page?.sections.length ?? 0, node: place.node };
  }
  return null;
}

/** Every id in a node's subtree, the node first. */
export function subtreeIds(node: SiteNode): string[] {
  const out = [node.id];
  if ('children' in node && Array.isArray(node.children)) for (const child of node.children) out.push(...subtreeIds(child));
  return out;
}

/** A new id near `id`, free in the document and in `taken`: `<id>-2`, `<id>-3`… cut to 40. */
export function freshId(document: SiteDocument, id: string, taken: Set<string>): string {
  const base = id.replace(/-\d+$/, '').slice(0, 34);
  for (let n = 2; ; n += 1) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate) && findNode(document, candidate) === null && !document.pages.some((page) => page.id === candidate)) {
      taken.add(candidate);
      return candidate;
    }
  }
}

export type SelectionTool = 'up' | 'down' | 'duplicate' | 'wrap' | 'ask' | 'delete';

/** The operations a tool of the floating bar makes for the selected node; null when it can't here. */
export function toolOps(document: SiteDocument, id: string, tool: Exclude<SelectionTool, 'ask'>): SiteOp[] | null {
  const place = placeOf(document, id);
  if (place === null) return null;
  switch (tool) {
    case 'up':
      return place.index > 0 ? [{ op: 'move', target: { node: id }, into: place.into, index: place.index - 1 }] : null;
    case 'down':
      return place.index < place.count - 1 ? [{ op: 'move', target: { node: id }, into: place.into, index: place.index + 1 }] : null;
    case 'delete':
      return [{ op: 'remove', target: { node: id } }];
    case 'duplicate': {
      const taken = new Set<string>();
      const ids = Object.fromEntries(subtreeIds(place.node).map((one) => [one, freshId(document, one, taken)]));
      return [{ op: 'duplicate', target: { node: id }, ids }];
    }
    case 'wrap':
      // A section is a page's own list: it is never wrapped.
      if (place.node.kind === 'section') return null;
      return [{ op: 'wrap', ids: [id], wrapper: { id: freshId(document, `${id}-stack`, new Set()), kind: 'stack' } }];
  }
}

// ── the document, its undo and its redo ─────────────────────────────────────

interface Entry {
  /** What takes this entry back (or, on the redo stack, forward again). */
  ops: SitePrimitive[];
  group: string | null;
  at: number;
  /** What it changes: pages and nodes by id, `word:<language>:<key>`, `site:<key>`. */
  touches: string[];
  /** The other writer changed something it touches since: its Undo is refused. */
  stale?: true;
}

/** Who made a change: the person on the canvas, or the Designer. */
export type Writer = 'person' | 'ai';

/** The pages, nodes, words and site keys some primitives change. */
export function touchesOf(ops: readonly SitePrimitive[]): string[] {
  const out = new Set<string>();
  for (const op of ops) {
    if (op.op === 'word') out.add(`word:${op.language}:${op.key}`);
    else if (op.op === 'set' && 'site' in op.target) out.add(`site:${op.key}`);
    else for (const id of opTouches(op)) out.add(id);
  }
  return [...out];
}

/** Marks the entries that touch any of `touched` as changed since. */
export function markStale(entries: readonly Entry[], touched: readonly string[]): Entry[] {
  if (touched.length === 0) return [...entries];
  const set = new Set(touched);
  return entries.map((entry) => (entry.stale === undefined && entry.touches.some((one) => set.has(one)) ? { ...entry, stale: true } : entry));
}

export type ApplyOutcome = { ok: true; document: SiteDocument; applied: SitePrimitive[] } | { ok: false; code: string; message: string };

export interface DocHistory {
  past: Entry[];
  future: Entry[];
}

/** The Designer's own Undo: its changes as they arrived, newest last. */
export type AiHistory = Entry[];

/** Undo refused: the other writer changed that part since. */
export const CHANGED_SINCE = { ok: false, code: 'since', message: 'that part changed since' } as const;

/** Applies operations to a document (a change, an undo or a redo) and keeps the history: pure. */
export function applyToHistory(
  document: SiteDocument,
  history: DocHistory,
  ops: SiteOp[],
  options: { profile: SiteProfile; kind: 'edit' | 'undo' | 'redo'; group?: string | null; now: number },
): { outcome: ApplyOutcome; history: DocHistory } {
  const result = applySiteSave(document, { baseRev: document.rev, ops }, { profile: options.profile, ...(options.kind === 'edit' ? {} : { undo: true }) });
  if (!result.ok) return { outcome: { ok: false, code: result.code, message: result.message }, history };
  const outcome: ApplyOutcome = { ok: true, document: result.document, applied: result.applied };
  const entry: Entry = { ops: result.inverse, group: options.group ?? null, at: options.now, touches: touchesOf(result.applied) };
  if (options.kind === 'undo') return { outcome, history: { past: history.past.slice(0, -1), future: [...history.future, entry] } };
  if (options.kind === 'redo') return { outcome, history: { past: [...history.past, entry].slice(-HISTORY_MAX), future: history.future.slice(0, -1) } };
  const last = history.past.at(-1);
  if (last !== undefined && entry.group !== null && last.group === entry.group && options.now - last.at < GROUP_MS) {
    // One field typed into again: one entry. Taking both back runs the newer inverse first.
    const merged: Entry = { ops: [...entry.ops, ...last.ops], group: entry.group, at: options.now, touches: [...new Set([...entry.touches, ...last.touches])], ...(last.stale === undefined ? {} : { stale: true as const }) };
    return { outcome, history: { past: [...history.past.slice(0, -1), merged], future: [] } };
  }
  return { outcome, history: { past: [...history.past, entry].slice(-HISTORY_MAX), future: [] } };
}

export interface CanvasDoc {
  document: SiteDocument;
  canUndo: boolean;
  canRedo: boolean;
  /** A change made on the canvas. `group` joins typing into one field. */
  apply: (ops: SiteOp[], group?: string) => ApplyOutcome;
  undo: () => ApplyOutcome | null;
  redo: () => ApplyOutcome | null;
  /** The document read again from where it is kept: every Undo is cleared. */
  replace: (document: SiteDocument) => void;
  /** The Designer's change, already kept where the site is: drawn, and put on its own Undo. */
  receive: (ops: SiteOp[]) => ApplyOutcome;
  /** How many of the Designer's changes its Undo holds. */
  aiChanges: number;
  /** Takes back the Designer's latest change (a change of the person's, kept like one). */
  undoAi: () => ApplyOutcome | null;
}

/** Why a change happened, for the adapter that keeps it: `received` is already kept. */
export type ChangeKind = 'edit' | 'undo' | 'redo' | 'received';

interface DocState {
  document: SiteDocument;
  history: DocHistory;
  ai: AiHistory;
}

const EMPTY: Omit<DocState, 'document'> = { history: { past: [], future: [] }, ai: [] };

export function useCanvasDoc(
  initial: SiteDocument,
  options: { profile: SiteProfile; onChange?: (document: SiteDocument, applied: SitePrimitive[], kind: ChangeKind) => void; now?: () => number },
): CanvasDoc {
  const [state, setState] = useState<DocState>({ document: initial, ...EMPTY });
  // The latest state, so two changes in one tick each see the other.
  const live = useRef(state);
  live.current = state;
  const opts = useRef(options);
  opts.current = options;
  const commit = (next: DocState) => {
    live.current = next;
    setState(next);
  };

  const run = useCallback((ops: SiteOp[], kind: 'edit' | 'undo' | 'redo', group?: string): ApplyOutcome => {
    const { document, history, ai } = live.current;
    const entry = kind === 'undo' ? history.past.at(-1) : kind === 'redo' ? history.future.at(-1) : undefined;
    const dropped = (): DocHistory => (kind === 'undo' ? { past: history.past.slice(0, -1), future: history.future } : { past: history.past, future: history.future.slice(0, -1) });
    if (entry?.stale === true) {
      commit({ document, history: dropped(), ai });
      return CHANGED_SINCE;
    }
    const next = applyToHistory(document, history, ops, { profile: opts.current.profile, kind, group: group ?? null, now: (opts.current.now ?? Date.now)() });
    if (!next.outcome.ok) {
      // An inverse the document refuses is dropped: it can never apply again.
      if (kind !== 'edit') commit({ document, history: dropped(), ai });
      return next.outcome;
    }
    commit({ document: next.outcome.document, history: next.history, ai: markStale(ai, touchesOf(next.outcome.applied)) });
    opts.current.onChange?.(next.outcome.document, next.outcome.applied, kind);
    return next.outcome;
  }, []);

  const apply = useCallback((ops: SiteOp[], group?: string) => run(ops, 'edit', group), [run]);
  const undo = useCallback(() => {
    const last = live.current.history.past.at(-1);
    return last === undefined ? null : run(last.ops, 'undo');
  }, [run]);
  const redo = useCallback(() => {
    const last = live.current.history.future.at(-1);
    return last === undefined ? null : run(last.ops, 'redo');
  }, [run]);
  const replace = useCallback((document: SiteDocument) => commit({ document, ...EMPTY }), []);

  const receive = useCallback((ops: SiteOp[]): ApplyOutcome => {
    const { document, history, ai } = live.current;
    const result = applySiteSave(document, { baseRev: document.rev, ops }, { profile: opts.current.profile, writer: 'ai' });
    if (!result.ok) return { ok: false, code: result.code, message: result.message };
    const touched = touchesOf(result.applied);
    const entry: Entry = { ops: result.inverse, group: null, at: (opts.current.now ?? Date.now)(), touches: touched };
    commit({ document: result.document, history: { past: markStale(history.past, touched), future: markStale(history.future, touched) }, ai: [...ai, entry].slice(-HISTORY_MAX) });
    opts.current.onChange?.(result.document, result.applied, 'received');
    return { ok: true, document: result.document, applied: result.applied };
  }, []);

  const undoAi = useCallback((): ApplyOutcome | null => {
    const { document, history, ai } = live.current;
    const last = ai.at(-1);
    if (last === undefined) return null;
    if (last.stale === true) {
      commit({ document, history, ai: ai.slice(0, -1) });
      return CHANGED_SINCE;
    }
    const result = applySiteSave(document, { baseRev: document.rev, ops: last.ops }, { profile: opts.current.profile, undo: true });
    if (!result.ok) {
      commit({ document, history, ai: ai.slice(0, -1) });
      return { ok: false, code: result.code, message: result.message };
    }
    // Taking the Designer's change back is the person's change: their Undo puts it back.
    const entry: Entry = { ops: result.inverse, group: null, at: (opts.current.now ?? Date.now)(), touches: touchesOf(result.applied) };
    commit({ document: result.document, history: { past: [...history.past, entry].slice(-HISTORY_MAX), future: [] }, ai: ai.slice(0, -1) });
    opts.current.onChange?.(result.document, result.applied, 'edit');
    return { ok: true, document: result.document, applied: result.applied };
  }, []);

  return {
    document: state.document,
    canUndo: state.history.past.length > 0,
    canRedo: state.history.future.length > 0,
    apply,
    undo,
    redo,
    replace,
    receive,
    aiChanges: state.ai.length,
    undoAi,
  };
}

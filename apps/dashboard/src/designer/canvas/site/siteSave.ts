// SPDX-License-Identifier: AGPL-3.0-only
/**
 * KEEPING A SITE: the canvas's changes written a moment after the last one,
 * through a store the host gives. A burst of changes is one write: the
 * document as it is now, and the operations that made it since the last
 * write, in order. Two stores:
 * - `fileStore` writes the session's `site/site.json` as the Code tab does
 *   (its hash as the base, so a file changed meanwhile is a conflict);
 * - `opsStore` sends the operations to the site session's route, `{ baseRev,
 *   ops, undo: true }` (exactly as applied, so the route adds no marks; 500
 *   a write at most), a stale rev or a gone part refused as a conflict; the
 *   Designer's own changes move its rev without a write (`seen`).
 * A write that fails keeps its operations for the next one.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SiteDocument, SitePrimitive } from '@adminium/site';

import { designerApi } from '../../api.js';

export const SITE_SAVE_DELAY_MS = 1200;
/** The most operations the route takes in one write: a longer burst goes in turns. */
export const SITE_OPS_PER_WRITE = 500;

export type SiteSaveState = 'saved' | 'saving' | 'failed' | 'conflict';

/** One write: the document now, and the operations since the last write. */
export interface SiteChange {
  document: SiteDocument;
  ops: SitePrimitive[];
}

export interface SiteStore {
  /** Writes the change; `conflict` when what it was based on changed meanwhile. */
  save: (change: SiteChange) => Promise<'saved' | 'conflict'>;
}

const isConflict = (error: unknown) => typeof error === 'object' && error !== null && 'status' in error && (error as { status: number }).status === 409;

/** The session's site file as the store: each write names the hash it read. */
export function fileStore(sessionId: string, path: string, hash: string): SiteStore {
  let base = hash;
  return {
    save: async ({ document }) => {
      try {
        const reply = await designerApi.saveFiles(sessionId, [{ path, content: `${JSON.stringify(document, null, 2)}\n`, base }]);
        const written = reply.files.find((file) => file.path === path);
        if (written !== undefined) base = written.hash;
        return 'saved';
      } catch (error) {
        if (isConflict(error)) return 'conflict';
        throw error;
      }
    },
  };
}

/** The site session's operations route as the store: each write names the rev it is based on. */
export function opsStore(sessionId: string, rev: number): SiteStore & { seen: (rev: number) => void; rev: () => number } {
  let base = rev;
  return {
    save: async ({ ops }) => {
      try {
        // The canvas sends the exact primitives it applied (marks included), so the route adds none (`undo`).
        for (let at = 0; at < ops.length; at += SITE_OPS_PER_WRITE) base = (await designerApi.siteOps(sessionId, { baseRev: base, ops: ops.slice(at, at + SITE_OPS_PER_WRITE), undo: true })).rev;
        return 'saved';
      } catch (error) {
        if (isConflict(error)) return 'conflict';
        throw error;
      }
    },
    // The Designer's change arrived with the rev it made.
    seen: (next) => {
      if (next > base) base = next;
    },
    rev: () => base,
  };
}

export interface SiteSave {
  state: SiteSaveState;
  /** A change on the canvas: written once still, with the operations that made it. */
  schedule: (document: SiteDocument, ops?: readonly SitePrimitive[]) => void;
  /** Writes what waits now. */
  flush: () => Promise<void>;
}

export function useSiteSave(store: SiteStore | null, delay = SITE_SAVE_DELAY_MS): SiteSave {
  const [state, setState] = useState<SiteSaveState>('saved');
  const waiting = useRef<SiteDocument | null>(null);
  const waitingOps = useRef<SitePrimitive[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const running = useRef<Promise<void>>(Promise.resolve());

  const flush = useCallback(async () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    const document = waiting.current;
    const ops = waitingOps.current;
    if (document === null || store === null) {
      // Nothing waits, but a write may still run: a Publish reads the rev after it.
      await running.current;
      return;
    }
    waiting.current = null;
    waitingOps.current = [];
    setState('saving');
    running.current = running.current.then(async () => {
      try {
        setState((await store.save({ document, ops })) === 'conflict' ? 'conflict' : waiting.current === null ? 'saved' : 'saving');
      } catch {
        // Kept for the next write: its operations go first.
        waitingOps.current = [...ops, ...waitingOps.current];
        waiting.current ??= document;
        setState('failed');
      }
    });
    await running.current;
  }, [store]);

  const schedule = useCallback(
    (document: SiteDocument, ops: readonly SitePrimitive[] = []) => {
      waiting.current = document;
      waitingOps.current = [...waitingOps.current, ...ops];
      setState('saving');
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), delay);
    },
    [delay, flush],
  );

  // What waits is written when the canvas closes.
  useEffect(() => () => void flush(), [flush]);
  return { state, schedule, flush };
}

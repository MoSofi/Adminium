// SPDX-License-Identifier: AGPL-3.0-only
/**
 * LANDING MODE'S AUTOSAVE.
 *
 * Each change is kept on the canvas at once and written to the page's row
 * once it has been still for {@link SAVE_DELAY_MS}: one write for a burst,
 * never one per key. A change made while a write is out is written after it.
 * Leaving writes what is left at once.
 *
 * The row's `updated_at` is the base: the row read again with another
 * `updated_at` than the last one this canvas wrote or read is someone else's
 * save. It replaces the canvas only while nothing here waits to be written;
 * otherwise the canvas says "Changed by someone else: reload" and keeps the
 * person's words until they choose.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AddOnLandingCanvasProps, AddOnLandingPageRow, AddOnLandingPageValues } from '@adminium/add-on-contracts/runtime';
import type { SiteDocument } from '@adminium/site';

/** How long a change stays still before it is written (the shipped editor's). */
export const SAVE_DELAY_MS = 600;

export type SaveState = 'saved' | 'saving' | 'failed';

export interface LandingSave {
  state: SaveState;
  conflict: boolean;
  row: AddOnLandingPageRow;
  /** A change on the canvas: written once still. */
  schedule: (document: SiteDocument) => void;
  /** Writes what waits now; resolves when it is written. */
  flush: () => Promise<void>;
  /** Another write of the row (its name, its address, publishing): after what waits, then the row as written. */
  write: (values: AddOnLandingPageValues) => Promise<AddOnLandingPageRow>;
  /** The row read again: the canvas takes its copy. */
  reload: () => Promise<AddOnLandingPageRow>;
}

export function useLandingSave(props: Pick<AddOnLandingCanvasProps, 'page' | 'write' | 'reload'>, onReplace: (row: AddOnLandingPageRow) => void): LandingSave {
  const [state, setState] = useState<SaveState>('saved');
  const [conflict, setConflict] = useState(false);
  const [row, setRow] = useState(props.page);
  const base = useRef(props.page.updatedAt);
  const pending = useRef<SiteDocument | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const out = useRef<Promise<void>>(Promise.resolve());
  const live = useRef(props);
  live.current = props;
  const replace = useRef(onReplace);
  replace.current = onReplace;

  const took = useCallback((written: AddOnLandingPageRow) => {
    base.current = written.updatedAt;
    setRow(written);
    return written;
  }, []);

  const flush = useCallback((): Promise<void> => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    out.current = out.current.then(async () => {
      const doc = pending.current;
      if (doc === null) return;
      pending.current = null;
      try {
        took(await live.current.write({ draft: doc }));
        if (pending.current === null) setState('saved');
      } catch {
        // Kept for the next change or the next try.
        pending.current ??= doc;
        setState('failed');
      }
    });
    return out.current;
  }, [took]);

  const schedule = useCallback(
    (doc: SiteDocument) => {
      pending.current = doc;
      setState('saving');
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [flush],
  );

  const write = useCallback(
    async (values: AddOnLandingPageValues) => {
      await flush();
      return took(await live.current.write(values));
    },
    [flush, took],
  );

  const reload = useCallback(async () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    pending.current = null;
    const fresh = took(await live.current.reload());
    setConflict(false);
    setState('saved');
    replace.current(fresh);
    return fresh;
  }, [took]);

  // The row read again under the canvas: someone else's save?
  useEffect(() => {
    const seen = props.page;
    if (seen.updatedAt === null || seen.updatedAt === base.current) return;
    if (pending.current === null && timer.current === null) {
      took(seen);
      replace.current(seen);
    } else {
      setConflict(true);
    }
  }, [props.page, took]);

  // Leaving writes what is left.
  useEffect(
    () => () => {
      if (pending.current !== null) void flush();
    },
    [flush],
  );

  return { state, conflict, row, schedule, flush, write, reload };
}

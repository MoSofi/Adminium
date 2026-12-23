// SPDX-License-Identifier: MIT
/**
 * App-level toast queue (mutations + undo): one `useToastQueue` +
 * `ToastStack` mounted by AppShell; pages push through context.
 *
 * The queue is held from the first paint; the stack that draws it is a chunk
 * of its own (`toastStack.ts`), fetched when the browser is first idle and
 * drawn from the first toast on. A toast queued before the chunk is in waits
 * in the queue and is drawn when it lands; each toast is its own `status`
 * (`alert` for an error), so it is announced as it is drawn, with no region
 * that had to be there first. The "Notifications" region itself appears with
 * the first toast and stays.
 * `useUndoToast` is the undo-first mutation companion — a successful
 * mutation's `undoToken` becomes a 5.2 s toast whose Undo action calls `POST
 * /api/v1/data/undo/:token` and invalidates the data + widget caches.
 */
import { useQueryClient } from '@tanstack/react-query';
import { Suspense, createContext, lazy, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useToastQueue, type UseToastQueueReturn } from '@adminium/ui';

import { undoMutation } from '../api/crud.js';
import { ApiError } from '../app/api.js';
import { t } from '../i18n/t.js';

const ToastQueueContext = createContext<UseToastQueueReturn | null>(null);

const loadToastStack = () => import('./toastStack.js');
const ToastStackLazy = lazy(loadToastStack);

/** Fetch the stack's chunk once the first paint is done, so the first toast is not kept waiting for it. */
function usePreloadWhenIdle(): void {
  useEffect(() => {
    const preload = () => void loadToastStack().catch(() => undefined);
    if (typeof window.requestIdleCallback === 'function') {
      const handle = window.requestIdleCallback(preload, { timeout: 4000 });
      return () => window.cancelIdleCallback(handle);
    }
    const handle = window.setTimeout(preload, 1500);
    return () => window.clearTimeout(handle);
  }, []);
}

/** Runs once it is drawn: inside the stack's Suspense, after the stack itself. */
function WhenDrawn({ run }: { run: () => void }): null {
  useEffect(run, [run]);
  return null;
}

export function AppToastProvider({ children }: { children: ReactNode }) {
  const queue = useToastQueue();
  usePreloadWhenIdle();
  // A toast's time runs from when it is drawn: until the stack is in, every timer waits (and none is lost to a slow chunk).
  const { pauseAll, resumeAll } = queue;
  useEffect(() => pauseAll(), [pauseAll]);
  // Drawn from the first toast on, and kept: the region does not come and go with each toast.
  const [drawn, setDrawn] = useState(false);
  if (!drawn && queue.toasts.length > 0) setDrawn(true);
  return (
    <ToastQueueContext.Provider value={queue}>
      {children}
      {drawn ? (
        <Suspense fallback={null}>
          <ToastStackLazy {...queue.stackProps} dismissLabel={t('common.dismiss', 'Dismiss')} label={t('common.notifications', 'Notifications')} />
          <WhenDrawn run={resumeAll} />
        </Suspense>
      ) : null}
    </ToastQueueContext.Provider>
  );
}

export function useAppToasts(): UseToastQueueReturn {
  const queue = useContext(ToastQueueContext);
  if (queue === null) {
    throw new Error('useAppToasts must be used inside <AppToastProvider> (mounted by AppShell).');
  }
  return queue;
}

export interface UndoToastOptions {
  title: string;
  /** From the mutation reply; `null` renders a plain success toast. */
  undoToken: string | null;
  /** Runs after a successful undo (e.g. to restore selection). */
  onUndone?: (() => void) | undefined;
}

export function useUndoToast(): (options: UndoToastOptions) => void {
  const queue = useAppToasts();
  const queryClient = useQueryClient();

  return useCallback(
    ({ title, undoToken, onUndone }: UndoToastOptions) => {
      const undo = (token: string) => ({
        label: t('common.undo', 'Undo'),
        onAction: () => {
          undoMutation(token)
            .then(() => {
              void queryClient.invalidateQueries({ queryKey: ['data'] });
              void queryClient.invalidateQueries({ queryKey: ['widget-data'] });
              onUndone?.();
              queue.push({ variant: 'info', title: t('undo.done', 'Change undone') });
            })
            .catch((error: unknown) => {
              queue.push({
                variant: 'error',
                title: t('undo.failed', 'Could not undo this change'),
                description: error instanceof Error ? error.message : undefined,
                // Given up by the database at that moment: nothing was undone, and it can still be.
                ...(error instanceof ApiError && error.code === 'WRITE_CONFLICT' ? { action: undo(token) } : {}),
              });
            });
        },
      });
      queue.push({ variant: 'success', title, ...(undoToken === null ? {} : { action: undo(undoToken) }) });
    },
    [queue, queryClient],
  );
}

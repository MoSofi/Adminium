// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The SPA half of auto-update, owned by ("notification-center integration
 * / SPA surfaces").
 *
 * ─── What was dead before this file ──────────────────────────────────────────
 *
 * The main process is fully wired: in `notify` mode `updates.ts` schedules a
 * launch check + a daily one, and its autoUpdater listeners `emit()` `available`
 * / `progress` / `downloaded` / `error` events that flow
 * `emit → ipc.emitUpdateEvent → windows.broadcast → preload.onUpdateEvent`. But
 * NOTHING in the SPA subscribed to `onUpdateEvent`, and nothing called
 * `downloadUpdate()` / `quitAndInstall()` — so a broadcast update event landed on
 * a channel with zero listeners and was dropped, and even a manually-discovered
 * update could not be downloaded or installed in-app. The whole pipeline was
 * green-but-broken: built and unit-tested in the main process, output falling off
 * the end because the renderer never consumed it ("surfaces availability …
 * downloads only on user action, and installs on restart").
 *
 * ─── The two surfaces this file gives those events ───────────────────────────
 *
 * - {@link useDesktopUpdateFlow} drives About → Updates card: it subscribes to
 *  `onUpdateEvent`, tracks the available → downloading → downloaded lifecycle, and
 *  exposes the `download()` / `install()` actions the card's buttons call. This is
 *  where "downloads only on user action, and installs on restart" lives.
 *  - {@link DesktopUpdateToaster} is mounted app-wide by `AppShell` so a `notify`
 *    mode user who is NOT on the About page still learns a version shipped — the
 *    "surfaces availability" half — and so a download started anywhere (the
 *    menu's native dialog included) shows its progress and its outcome. The real notification center is still the M7
 * placeholder, so a toast is the honest minimal surface; when that center lands
 *    it should consume `onUpdateEvent` here instead.
 *
 * ─── Why the bridge access is guarded ────────────────────────────────────────
 *
 * `onUpdateEvent` / `downloadUpdate` / `quitAndInstall` are native affordances:
 * absent on self-host and Cloud (no bridge), and — in tests — absent on a partial
 * bridge stub. Every entry point here funnels through {@link getDesktopApi} and a
 * `typeof … === 'function'` check, so a browser tab, a self-host deploy, and a
 * settings-panel test that stubs only `getRuntimeInfo` all no-op rather than
 * throw.
 */
import { useCallback, useEffect, useReducer, useRef, type ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import type { DesktopUpdateEvent } from '@adminium/desktop/api';
import type { PushToastOptions } from '@adminium/ui';

import { t } from '../i18n/t.js';
import { useCommonWords } from '../i18n/commonWords.js';
import { getDesktopApi } from '../lib/desktop-runtime.js';
import { useAppToasts } from '../pages/toasts.js';

// ─── Guarded bridge access ───────────────────────────────────────────────────

/**
 * Subscribe to `onUpdateEvent` broadcasts. Returns an unsubscriber that is safe
 * to call even when there is no bridge (self-host / Cloud) or the bridge is a
 * partial stub without the channel — in which case NOTHING is subscribed and the
 * returned function is a no-op. This is the single reader main-process emitter
 * was missing.
 */
export function subscribeDesktopUpdateEvents(cb: (event: DesktopUpdateEvent) => void): () => void {
  const desktop = getDesktopApi();
  if (desktop === null || typeof desktop.onUpdateEvent !== 'function') return () => {};
  return desktop.onUpdateEvent(cb);
}

/** `downloadUpdate()` — the caller download action never had. No-op with no
 * bridge. */
async function downloadDesktopUpdate(): Promise<void> {
  await getDesktopApi()?.downloadUpdate();
}

/** `quitAndInstall()` — the caller "Restart to update" never had. No-op with
 * no bridge. */
export async function installDesktopUpdate(): Promise<void> {
  await getDesktopApi()?.quitAndInstall();
}

// ─── The About-card flow ─────────────────────────────────────────────────────

/** The update lifecycle as the About card renders it. */
export type DesktopUpdatePhase = 'idle' | 'available' | 'downloading' | 'downloaded' | 'error';

export interface DesktopUpdateFlowState {
  phase: DesktopUpdatePhase;
  /** The version an `available`/`downloaded` event named, or `null`. */
  version: string | null;
  /** 0–100 while downloading. */
  percent: number;
  /** A download error's message (only emits `error` for a download the user
   * started). */
  errorMessage: string | null;
}

type FlowAction =
  | { kind: 'event'; event: DesktopUpdateEvent }
  | { kind: 'available'; version: string | null }
  | { kind: 'download-start' }
  | { kind: 'download-fail'; message: string };

const initialFlowState: DesktopUpdateFlowState = {
  phase: 'idle',
  version: null,
  percent: 0,
  errorMessage: null,
};

/**
 * Fold events (and the two user actions) into the card's phase. A pure
 * reducer so the transitions are assertable without a bridge — the same
 * testing
 * seam `updates.ts` uses on the main side.
 */
export function desktopUpdateFlowReducer(
  state: DesktopUpdateFlowState,
  action: FlowAction,
): DesktopUpdateFlowState {
  switch (action.kind) {
    case 'available':
      return { ...initialFlowState, phase: 'available', version: action.version };
    case 'download-start':
      // Optimistic: the first `progress` event replaces this, but a slow first
      // chunk should not leave the button looking un-clicked.
      return { ...state, phase: 'downloading', percent: 0, errorMessage: null };
    case 'download-fail':
      return { ...state, phase: 'error', errorMessage: action.message };
    case 'event': {
      const event = action.event;
      switch (event.type) {
        case 'available':
          return { ...initialFlowState, phase: 'available', version: event.version ?? null };
        case 'downloading':
          // Sent at the click — including one from the menu's native dialog,
          // which this card never saw — so the card follows it too.
          return {
            ...state,
            phase: 'downloading',
            version: event.version ?? state.version,
            percent: 0,
            errorMessage: null,
          };
        case 'progress':
          return {
            ...state,
            phase: 'downloading',
            percent: clampPercent(event.percent),
            errorMessage: null,
          };
        case 'downloaded':
          return {
            ...state,
            phase: 'downloaded',
            version: event.version ?? state.version,
            errorMessage: null,
          };
        case 'error':
          // `error` is emitted only for a download the user STARTED (a failed
          // CHECK stays silent), so treating it as a download failure is exact.
          return { ...state, phase: 'error', errorMessage: event.message ?? null };
      }
    }
  }
}

function clampPercent(percent: number | undefined): number {
  if (percent === undefined || !Number.isFinite(percent)) return 0;
  return Math.max(0, Math.min(100, Math.round(percent)));
}

export interface DesktopUpdateFlow extends DesktopUpdateFlowState {
  /** The About card's Download button. */
  download: () => void;
  /** The About card's Restart-to-install button. */
  install: () => void;
  /** Seed the flow from a manual `checkForUpdates()` that returned `available`. */
  markAvailable: (version: string | undefined) => void;
}

/**
 * The About → Updates card's controller: subscribes to events and exposes the
 * download/install actions. Idle and inert off the desktop shell (the guard
 * in {@link subscribeDesktopUpdateEvents}), so the card renders the same on
 * self-host — it simply never leaves `idle`.
 */
export function useDesktopUpdateFlow(): DesktopUpdateFlow {
  const [state, dispatch] = useReducer(desktopUpdateFlowReducer, initialFlowState);

  useEffect(
    () => subscribeDesktopUpdateEvents((event) => dispatch({ kind: 'event', event })),
    [],
  );

  const download = useCallback(() => {
    dispatch({ kind: 'download-start' });
    downloadDesktopUpdate().catch((error: unknown) => {
      // A self-replaceable target that stalled ALSO emits an `error` event (so
      // this is idempotent); a deb/rpm target rejects here WITHOUT an event,
      // carrying "download from GitHub" message — the user's only signal.
      dispatch({
        kind: 'download-fail',
        message: error instanceof Error ? error.message : String(error),
      });
    });
  }, []);

  const install = useCallback(() => {
    // `quitAndInstall` ends the app, so there is no post-state to set; a reject
    // (a package type that cannot self-replace) is logged by the bridge.
    void installDesktopUpdate();
  }, []);

  const markAvailable = useCallback(
    (version: string | undefined) => dispatch({ kind: 'available', version: version ?? null }),
    [],
  );

  return { ...state, download, install, markAvailable };
}

// ─── The app-wide notify surface ─────────────────────────────────────────────

/**
 * The one toast id the whole update lifecycle shares, so each step REPLACES the
 * last one instead of stacking: available → downloading (with its percent) →
 * ready to restart, or failed.
 */
export const DESKTOP_UPDATE_TOAST_ID = 'desktop-update';

/**
 * Mounted once by `AppShell` (inside the toast provider): the app-global surface
 * that keeps `notify` mode from being silently dead, and the one place a
 * download the user started is seen through to the end — wherever it was
 * started (the menu's native "Download and Install", the About card).
 *
 * - `available` — a toast with a "View" action to the About panel, so the user
 *   hears about it wherever they are. Deduped by version: the 24 h re-check
 *   re-emits `available` for a version still pending, and one toast per version
 *   is a notice, not nagging.
 * - `downloading` / `progress` — "Downloading the update in the background",
 *   with the percent, kept open (a `loading` toast) and patched in place as the
 *   percent moves. Dismissing it is respected: later percents do not bring it
 *   back; only the outcome does.
 * - `downloaded` — "Update ready to install" with "Restart now", kept open
 *   until dismissed: it is the step the user has to take.
 * - `error` — "The update could not be downloaded" with the short reason the
 *   main process sends (or our own words when it sends none), kept open.
 *
 * Renders nothing and does nothing off the desktop shell (the subscribe guard),
 * so it is inert in a browser tab, on self-host, and in any test whose bridge
 * stub omits `onUpdateEvent`.
 */
export function DesktopUpdateToaster(): ReactNode {
  // This screen's words load with it, not with the first paint.
  useCommonWords();
  const toasts = useAppToasts();
  const navigate = useNavigate();
  const notified = useRef<Set<string>>(new Set());
  /** The percent the downloading toast shows; `null` while no download toast is up. */
  const shownPercent = useRef<number | null>(null);

  useEffect(() => {
    /** Show the lifecycle toast afresh — even when the user dismissed the last step. */
    const show = (options: Omit<PushToastOptions, 'id'>): void => {
      toasts.dismiss(DESKTOP_UPDATE_TOAST_ID);
      toasts.push({ ...options, id: DESKTOP_UPDATE_TOAST_ID });
    };
    const downloading = (percent: number): Omit<PushToastOptions, 'id'> => ({
      variant: 'loading',
      title: t('about.desktop.updates.toast.downloading', 'Downloading the update in the background'),
      description: t('about.desktop.updates.downloading', 'Downloading… {percent}%', { percent }),
      duration: null,
    });

    return subscribeDesktopUpdateEvents((event) => {
      switch (event.type) {
        case 'available': {
          const key = event.version ?? 'unknown';
          if (notified.current.has(key)) return;
          notified.current.add(key);
          shownPercent.current = null;
          show({
            variant: 'info',
            title: t('about.desktop.updates.toast.available', 'A new version of Adminium is available'),
            ...(event.version === undefined
              ? {}
              : {
                  description: t('about.desktop.updates.available', 'Version {version} is available', {
                    version: event.version,
                  }),
                }),
            action: {
              label: t('about.desktop.updates.toast.view', 'View'),
              onAction: () => void navigate({ to: '/about' }),
            },
          });
          return;
        }
        case 'downloading':
          // The click itself: always shown, so a retry after a failure (or
          // after the user closed the last one) is seen again.
          shownPercent.current = 0;
          show(downloading(0));
          return;
        case 'progress': {
          const percent = clampPercent(event.percent);
          if (shownPercent.current === null) {
            // A window that opened mid-download never saw `downloading`.
            shownPercent.current = percent;
            show(downloading(percent));
            return;
          }
          if (percent === shownPercent.current) return;
          shownPercent.current = percent;
          // A no-op once the user dismissed it — which is the point.
          toasts.update(DESKTOP_UPDATE_TOAST_ID, downloading(percent));
          return;
        }
        case 'downloaded':
          shownPercent.current = null;
          show({
            variant: 'success',
            title: t('about.desktop.updates.toast.downloaded', 'Update ready to install'),
            description: t('about.desktop.updates.toast.downloadedBody', 'Restart Adminium to finish updating.'),
            action: {
              label: t('about.desktop.updates.toast.restart', 'Restart now'),
              onAction: () => void installDesktopUpdate(),
            },
            duration: null,
          });
          return;
        case 'error':
          shownPercent.current = null;
          show({
            variant: 'error',
            title: t('about.desktop.updates.toast.failed', 'The update could not be downloaded'),
            description:
              event.message !== undefined && event.message.trim() !== ''
                ? event.message
                : t('about.desktop.updates.downloadError', 'The download did not finish. You can try again.'),
            duration: null,
          });
          return;
      }
    });
  }, [toasts, navigate]);

  return null;
}

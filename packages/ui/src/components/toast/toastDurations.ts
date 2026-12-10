// SPDX-License-Identifier: AGPL-3.0-only
/*
 * Kept apart from `Toast.tsx` so the queue (`useToastQueue`), which an app holds from its first paint, does not
 * bring the toast's view with it: a bundler keeps a module whole in one chunk, and an app may load the view only
 * once there is a toast to draw.
 */
/** A toast's kind: its tone, its icon and how long it stays. */
export type ToastVariant = 'success' | 'error' | 'warning' | 'info' | 'loading';

/**
 * Default auto-dismiss durations in ms. The imperative queue manager
 * that actually fires dismissal is wave 2 — here the duration only
 * drives the visual `nb-toastbar` countdown.
 */
export const TOAST_DEFAULT_DURATIONS: Record<ToastVariant, number | null> = {
  success: 2600,
  info: 3400,
  warning: 4200,
  error: 5200,
  loading: null,
};

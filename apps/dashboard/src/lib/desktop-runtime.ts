// SPDX-License-Identifier: MIT
/**
 * Detecting the Electron shell from the SPA.
 *
 * The detection contract, in full:
 *
 * > the SPA treats `window.adminiumDesktop !== undefined` as "running in the
 * > desktop shell"; the server independently reports `runtime: "desktop"` in
 * > `GET /api/v1/system/info`. Both must agree; the SPA trusts the server for
 * > feature gating and the bridge only for native affordances.
 *
 * READ THAT SECOND SENTENCE BEFORE USING THIS FILE. It divides the work:
 *
 *  - **Feature gating is not this file's job.** Whether to show billing, whether
 * email can send, which runtime chip the topbar renders — all of that comes from
 *    `GET /api/v1/system/info`'s `runtime`, `smtpConfigured` and
 *    `networkFeaturesAllowed` flags. Gating on the bridge instead would put the
 *    decision in the one place a compromised renderer can see and the server
 *    cannot check.
 *  - **This file is for native affordances only**: "Reveal in Finder" next to a
 *    path, a native save dialog instead of a browser download, the About panel's
 * Electron version. Those are things that exist or do not exist, and
 *    `getDesktopApi()` returning `null` is the honest answer for the same bundle
 *    running on self-host and Cloud — where there is no bridge at all.
 *
 * The types come from `@adminium/desktop/api` and nothing else does: the mapping
 * is `paths`-only (see tsconfig.json), the import is `import type`, and the
 * emitted bundle contains no reference to the desktop app. That is what lets
 * this SPA be ONE artifact that the shell serves unmodified.
 */

import type { AdminiumDesktopApi, DesktopConfigPatch } from '@adminium/desktop/api';

/**
 * The detection contract, and the only correct spelling of it.
 *
 * `typeof window !== 'undefined'` guards the SSR-less-but-not-DOM-less cases the
 * suite runs in; `window.adminiumDesktop !== undefined` is the contract itself.
 */
export function isDesktopRuntime(): boolean {
  return typeof window !== 'undefined' && window.adminiumDesktop !== undefined;
}

/**
 * The bridge, or `null` on self-host and Cloud.
 *
 * Prefer this over reaching for `window.adminiumDesktop` directly: the return
 * type makes the absent case unignorable at the call site, which is what keeps
 * a desktop-only affordance from becoming a `TypeError` in a browser tab.
 */
export function getDesktopApi(): AdminiumDesktopApi | null {
  if (typeof window === 'undefined') return null;
  return window.adminiumDesktop ?? null;
}

/**
 * A language or a theme the person just picked, kept by the desktop app too:
 * its own first screen (shown before any server runs) opens in them. Nothing
 * outside the app, and nothing for the other axes.
 */
export function rememberInDesktopApp(key: string, value: unknown): void {
  const api = getDesktopApi();
  if (api === null || typeof value !== 'string') return;
  const patch: DesktopConfigPatch | null =
    key === 'locale' ? { language: value.replace('_', '-') } : key === 'theme' && (value === 'system' || value === 'light' || value === 'dark') ? { theme: value } : null;
  if (patch === null) return;
  void api.setConfig(patch).catch(() => {
    // The pick still applied here; the app's first screen keeps what it had.
  });
}

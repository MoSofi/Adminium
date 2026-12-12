// SPDX-License-Identifier: AGPL-3.0-only
/**
 * App-wide translator. Same call signature as the pre-M8 stub —
 * `t(key, fallback)` — but now backed by the shared i18next instance
 * (@adminium/i18n) once `initDashboardI18n()` (./setup.ts) has run. Before
 * init (or in unit tests that never boot i18n) it degrades to the fallback
 * text, exactly like the old stub, so the key sweep to real bundles stays
 * mechanical.
 *
 * Keys are bare (no `ns:` prefix) and resolve in the `common` namespace by
 * default; `ui:`/`studio:`/`generated:`/`errors:` prefixes address the other
 * bundles. ICU args ride the third parameter.
 *
 * `studio:` and `email:` are the DEFERRED namespaces: not in the bundle and not
 * preloaded, so until their surface has loaded them a key resolves to the
 * `fallback` argument. That is fine inside the surface, which waits
 * (`i18n/deferredMessages.ts`), and wrong everywhere else — a key read outside it
 * renders English to every locale. `i18n/studioNamespace.test.ts` fails the build
 * on one.
 */
import { formatFallback, getI18nRevision, subscribeI18nRevision, type I18nInstance } from '@adminium/i18n';
import { useSyncExternalStore } from 'react';

export type { I18nInstance };

let instance: I18nInstance | null = null;

/**
 * Told of every instance that is put in place, before anything reads it. The
 * override layer replaces the instance rather than patching it (`setup.ts`), so
 * words added to the store at run time — an add-on's own (`add-ons/messages.ts`)
 * — exist only in the instance they were added to and have to be added again to
 * each new one, or the next override change leaves them behind.
 */
const instanceListeners = new Set<(i18n: I18nInstance) => void>();

/** Wired once by `initDashboardI18n()`; exported for tests. */
export function setI18nInstance(i18n: I18nInstance | null): void {
  instance = i18n;
  if (i18n === null) return;
  for (const listener of instanceListeners) listener(i18n);
}

/** Runs `listener` on every instance put in place from now on; returns the way to stop. */
export function onI18nInstance(listener: (i18n: I18nInstance) => void): () => void {
  instanceListeners.add(listener);
  return () => {
    instanceListeners.delete(listener);
  };
}

export function getI18nInstance(): I18nInstance | null {
  return instance;
}

export function t(key: string, fallback: string, args?: Record<string, unknown>): string {
  // Before init (and in unit tests that never boot i18n) the fallback is what
  // renders — but it must still be INTERPOLATED, or a message like
  // `'{count} changes'` reaches the screen with its braces intact. Returning
  // the raw fallback was survivable only while 48 call sites hand-substituted
  // their tokens afterwards; once those became real ICU args this is
  // the path that has to do the work. Same implementation as `useMaybeT`.
  if (instance === null) return formatFallback(fallback, args);
  return instance.t(key, { defaultValue: fallback, ...args });
}

/**
 * The words' revision, which moves on a language switch, an override change or
 * a deferred chunk landing. `t()` is read where it is called, so a render
 * follows the words by itself; a `useMemo` that bakes translated text in does
 * not, and lists this among its dependencies so it is worked out again.
 */
export function useWordsRevision(): number {
  return useSyncExternalStore(subscribeI18nRevision, getI18nRevision, getI18nRevision);
}

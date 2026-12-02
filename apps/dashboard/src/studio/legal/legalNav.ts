// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Legal texts page's address and width, shared by its three views: the
 * matrix, a scope's editor and an install's business identity.
 */
import { useEffect, useState } from 'react';

import type { LegalKind } from './legalApi.js';

export interface LegalSearch {
  scope?: string | undefined;
  kind?: LegalKind | undefined;
  view?: 'identity' | undefined;
}

/** The page's address for a scope (and a kind, or the identity). */
export function legalSearch(scope: string, more: { kind?: LegalKind; view?: 'identity' } = {}): LegalSearch {
  return { scope, ...more };
}

/** Wider than a phone: the matrix is a table, the editor and its preview sit side by side. */
export function useWide(query = '(min-width: 760px)'): boolean {
  const [wide, setWide] = useState(() => typeof window === 'undefined' || typeof window.matchMedia !== 'function' || window.matchMedia(query).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const list = window.matchMedia(query);
    const change = (): void => setWide(list.matches);
    list.addEventListener('change', change);
    return () => list.removeEventListener('change', change);
  }, [query]);
  return wide;
}

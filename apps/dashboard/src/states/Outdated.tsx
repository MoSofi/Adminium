// SPDX-License-Identifier: MIT
/**
 * A page left open while Adminium was updated asks for a file the update took away. It says so, with "Load again",
 * and loads itself anew at most once in ten minutes. Nothing the reader typed is lost by that: the part of the page
 * it stood in is gone already where this is drawn.
 */
import { useEffect } from 'react';
import { isMissingFile, loadAnew } from '@adminium/app-kit/screens';

import { StatePage } from './StatePage.js';

/** The router loads a route's own missing file anew once by itself, and keeps this per file: not a second time for it. */
function routerDid(error: unknown): boolean {
  try {
    return sessionStorage.getItem(`tanstack_router_reload:${(error as Error).message}`) !== null;
  } catch {
    return true;
  }
}

/** Loads the page anew where `error` is a file of it that is gone. */
export function useLoadsAnew(error: unknown): void {
  useEffect(() => {
    if (isMissingFile(error) && !routerDid(error)) loadAnew();
  }, [error]);
}

/** The state drawn in place of the part whose file is gone. */
export function Outdated({ error }: { error: unknown }) {
  useLoadsAnew(error);
  return <StatePage stateId="outdated" fullPage={false} />;
}

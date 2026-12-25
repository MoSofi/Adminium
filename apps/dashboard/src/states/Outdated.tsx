// SPDX-License-Identifier: MIT
/**
 * A page left open while Adminium was updated asks for a file the update took away. It says so, with "Load again",
 * and loads itself anew at most once in ten minutes. A server that does not answer at all makes a browser say the
 * same of the file: then the page says it is offline, and stays. Nothing the reader typed is lost by that: the part of the page
 * it stood in is gone already where this is drawn.
 */
import { useEffect, useState } from 'react';
import { isMissingFile, loadAnew, pageAnswers } from '@adminium/app-kit/screens';

import { StatePage } from './StatePage.js';

/** The router loads a route's own missing file anew once by itself, and keeps this per file: not a second time for it. */
function routerDid(error: unknown): boolean {
  try {
    return sessionStorage.getItem(`tanstack_router_reload:${(error as Error).message}`) !== null;
  } catch {
    return true;
  }
}

/** Loads the page anew where `error` is a file of it that is gone. True where the server does not answer: the file may well be there. */
export function useLoadsAnew(error: unknown): boolean {
  const [away, setAway] = useState(false);
  useEffect(() => {
    let left = false;
    setAway(false);
    if (isMissingFile(error)) {
      void pageAnswers().then((there) => {
        if (left) return;
        setAway(!there);
        if (there && !routerDid(error)) void loadAnew(error, { answers: () => Promise.resolve(true) });
      });
    }
    return () => {
      left = true;
    };
  }, [error]);
  return away;
}

/** The state drawn in place of the part whose file is gone. */
export function Outdated({ error }: { error: unknown }) {
  const away = useLoadsAnew(error);
  return <StatePage stateId={away ? 'offline' : 'outdated'} fullPage={false} />;
}

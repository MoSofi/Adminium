// SPDX-License-Identifier: AGPL-3.0-only
/**
 * VISIT COUNTING — the slot every `/x/` shell mounts at the foot of a page: a form's page (`XApp`), a landing page
 * and a site (the site renderer's `banner` slot). It reads what this browser is asked at the page's place
 * (`GET /x/choice?door=…&language=…`, which carries the banner's words in the page's language) and loads its own
 * chunk (`./VisitCounting.tsx`) only when there is something to draw:
 *
 *  - a group asks this visitor first and was not answered: the banner;
 *  - a measure beyond plain page views is on here, or this browser holds an answer (its choice cookie, or the
 *    visitor cookie of a yes to being remembered): "Visit counting" at the foot of the page, so an answer can be
 *    taken back on any page of the host;
 *  - a measure only tells the visitor and lets them say no: the "We measure visits · How · Say no" line.
 *
 * Nothing at all while the server holds the words back for a legal read (it sends none), on a server too old to
 * answer, or when the read fails: a page never waits on it. Only this read and the lazy import are in the page's
 * first load.
 */
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';

import type { VisitChoice } from './visitChoice.js';

const VisitCounting = lazy(() => import('./VisitCounting.js'));

export interface VisitCountingSlotProps {
  /** The place the page is: `forms`, `pages`, `site:<app>`. */
  door: string;
  /** A landing page's address (`/x/pages/<slug>`): its marked buttons' and links' clicks are counted under it. */
  page?: string | undefined;
  /** The page's language: the words come in it. */
  language: string;
  /** The business's privacy notice, linked from the banner and the panel. */
  privacyNotice: string | null;
  /** Told whether the banner's band is drawn, so the shell docks the page above it. */
  onDocked?: ((docked: boolean) => void) | undefined;
  /** Where the band is drawn: the shell's page, docked under its scrolling part. Without one, at the foot, kept in view. */
  bandHost?: (() => HTMLElement | null) | undefined;
}

/** Whether a read has anything to draw. */
export function drawsAnything(choice: VisitChoice | null): choice is VisitChoice & { words: NonNullable<VisitChoice['words']> } {
  return choice?.words !== undefined && (choice.ask.length > 0 || choice.footer || choice.held || choice.notice);
}

export function VisitCountingSlot({ door, page, language, privacyNotice, onDocked, bandHost }: VisitCountingSlotProps): ReactNode {
  const [choice, setChoice] = useState<VisitChoice | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/x/choice?door=${encodeURIComponent(door)}&language=${encodeURIComponent(language)}`, { credentials: 'same-origin', headers: { accept: 'application/json' } })
      .then((response) => (response.ok ? (response.json() as Promise<VisitChoice>) : null))
      .then((read) => {
        if (live) setChoice(read);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [door, language]);
  if (!drawsAnything(choice)) return null;
  return (
    <Suspense fallback={null}>
      <VisitCounting first={choice} door={door} page={page} language={language} privacyNotice={privacyNotice} onDocked={onDocked} bandHost={bandHost?.() ?? null} />
    </Suspense>
  );
}

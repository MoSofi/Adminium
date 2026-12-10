// SPDX-License-Identifier: MIT
/**
 * VISIT COUNTING on an app's customer side (from Adminium 0.3.97): the visit
 * banner and the "Visit counting" link, drawn as the server's own pages draw
 * them, in the app's tokens so they follow its skin.
 *
 *     <VisitBanner client={client} />          // once, in the app's layout
 *     <VisitCountingLink client={client} />    // in the footer, beside the legal links
 *
 * `client` is the app's `@adminiumjs/public-client` client (or null, in a demo
 * build: nothing is drawn). The banner reads what this browser said and is
 * asked here (`client.visitChoice`), and draws only when there is something
 * to draw:
 *
 *  - a group asks this visitor first and was not answered: the band at the
 *    foot of the window (Accept all, Reject all and Choose, the same size and
 *    look; nothing ticked);
 *  - a measure beyond page views is on here, or this browser holds an answer:
 *    "Visit counting", which opens the panel ("Don't measure my visits",
 *    "Delete my history", each choice). The link is drawn by
 *    `VisitCountingLink` where the app mounts one, else by the banner under
 *    the page, so an answer can always be taken back;
 *  - a measure only tells the visitor: "We measure visits · How · Say no".
 *
 * Every word is the server's, in the language given (by default the page's
 * `<html lang>`); nothing at all while the server holds its words back for a
 * legal read, off a customer surface, on a server before 0.3.97, or when the
 * read fails. The parts that draw are their own chunk (`./visits-drawn.js`),
 * loaded only then, with their look. A yes given here is what the client's
 * `pageSeen` reads next, and what links a signed-in customer's looks to their
 * account.
 */
import { lazy, Suspense, useEffect, useSyncExternalStore, type ReactNode } from 'react';

import { drawsVisits, visitStoreOf, type VisitChoiceClient, type VisitStore } from './visits-store.js';

export { drawsVisits, VisitStore, visitStoreOf } from './visits-store.js';
export type { VisitAnswers, VisitChoiceClient, VisitChoiceHere, VisitChoiceRead, VisitDrawn, VisitGroup, VisitWords } from './visits-store.js';

const Drawn = lazy(() => import('./visits-drawn.js'));

/** The page's language, from `<html lang>`, else the browser's. */
function pageLanguage(): string {
  const lang = typeof document === 'undefined' ? '' : document.documentElement.lang;
  return lang !== '' ? lang : typeof navigator === 'undefined' ? 'en-US' : navigator.language;
}

function useVisits(client: VisitChoiceClient | null | undefined, language: string | undefined): { store: VisitStore | null; language: string } {
  const store = client === null || client === undefined ? null : visitStoreOf(client);
  const said = language ?? pageLanguage();
  useSyncExternalStore(store?.subscribe ?? noSubscribe, store?.snapshot ?? zero, zero);
  useEffect(() => {
    store?.load(said);
  }, [store, said]);
  return { store, language: said };
}

const noSubscribe = (): (() => void) => () => undefined;
const zero = (): number => 0;

export interface VisitBannerProps {
  /** The app's public client; null (a demo build) draws nothing. */
  client: VisitChoiceClient | null | undefined;
  /** The page's language: the words come in it. By default `<html lang>`. */
  language?: string;
  /** The privacy notice's address, where the server sends none. */
  privacyNotice?: string;
}

/** The visit banner: mount it once, in the app's layout, outside every skin slot. */
export function VisitBanner({ client, language, privacyNotice }: VisitBannerProps): ReactNode {
  const { store, language: lang } = useVisits(client, language);
  if (store === null || !drawsVisits(store.choice)) return null;
  return (
    <Suspense fallback={null}>
      <Drawn store={store} choice={store.choice} part="banner" language={lang} privacyNotice={privacyNotice ?? null} />
    </Suspense>
  );
}

export interface VisitCountingLinkProps extends VisitBannerProps {
  /** The app's own class for its footer links. */
  className?: string;
}

/**
 * "Visit counting", for the app's footer: shown wherever a measure beyond page
 * views is on here or this browser holds an answer; it opens the panel.
 */
export function VisitCountingLink({ client, language, privacyNotice, className }: VisitCountingLinkProps): ReactNode {
  const { store, language: lang } = useVisits(client, language);
  useEffect(() => {
    if (store === null) return undefined;
    store.link(1);
    return () => store.link(-1);
  }, [store]);
  if (store === null || !drawsVisits(store.choice)) return null;
  return (
    <Suspense fallback={null}>
      <Drawn store={store} choice={store.choice} part="link" language={lang} privacyNotice={privacyNotice ?? null} {...(className === undefined ? {} : { className })} />
    </Suspense>
  );
}

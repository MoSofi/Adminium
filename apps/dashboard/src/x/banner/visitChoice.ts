// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What `GET /x/choice` tells a page (`apps/server/src/routes/x-consent/index.ts`), and what `POST /x/choice` answers
 * after an answer (the same, without the words, `held` and `since`). Types only: nothing here is in a bundle.
 */

export type VisitGroup = 'measure' | 'remember' | 'link';

export interface VisitBannerWords {
  title: string;
  text: string;
  acceptAll: string;
  rejectAll: string;
  choose: string;
  save: string;
  groups: Record<VisitGroup, { name: string; text: string; doing: string }>;
  footerLink: string;
  optOut: string;
  deleteHistory: string;
  lead: string;
  withYes: string;
  sheetTitle: string;
  sheetText: string;
  sheetFoot: string;
  close: string;
  panelText: string;
  yes: string;
  yesSince: string;
  no: string;
  panelHelp: string;
  change: string;
  noticeLine: string;
  how: string;
  sayNo: string;
  saved: string;
  optedOut: string;
  deleted: string;
  failed: string;
  privacyNotice: string;
}

export interface VisitChoice {
  /** Groups on here that ask this visitor first and that they have not answered: the banner asks these. */
  ask: VisitGroup[];
  /** Groups on here that ask or tell at all, for this visitor's region: the Choose sheet's rows. */
  groups: VisitGroup[];
  said: Partial<Record<VisitGroup, 'yes' | 'no'>>;
  optOut: boolean;
  /** Global Privacy Control or Do Not Track was sent and is honoured. */
  gpc: boolean;
  /** A measure beyond plain page views is on here. */
  footer: boolean;
  /** A measure here only tells the visitor and lets them say no. */
  notice: boolean;
  /** What each measure does for this visitor now: `count`, `ask`, `skip`. */
  decisions: Partial<Record<string, string>>;
  /** This browser holds an answer (a choice cookie, or a remembered visitor's cookie). */
  held: boolean;
  /** When each "yes" was given (epoch ms). */
  since: Partial<Record<VisitGroup, number>>;
  awaitingLegalRead: boolean;
  words?: VisitBannerWords | undefined;
  /** The business's privacy notice, when it is an https page; sent with the words. */
  privacyNotice?: string | null | undefined;
}

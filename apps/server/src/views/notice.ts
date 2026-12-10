// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE PRIVACY-NOTICE PARAGRAPH FROM THE SWITCHES: the facts
 * `@adminium/legal-kit` builds it from, read from this server's settings.
 *
 * The words are legal-kit's (`visit-notice.ts`), reviewed; every reply that
 * carries them says whether they still await a read (`awaitingLegalRead`,
 * false now), and nothing would show them while one did.
 *
 * - The controller: the privacy notice's business name (without it there is
 *   no paragraph), the sender's postal address, and the privacy contact
 *   (`privacy.dpoContact`, named as a contact: the setting does not say it is
 *   an officer).
 * - Each measure on anywhere, asked as visitors in the strict regions are
 *   asked (O1 B: a lowering never reaches them, so the class's asking or a
 *   stricter one set for the server), "lowered" where any place or region asks
 *   less, kept for the server's months.
 * - Global Privacy Control as Leave out says; the cookies by their https names
 *   (what a visitor sees), each with its own days.
 */
import type { VisitNoticeFacts } from '@adminium/legal-kit';
import { SIGNAL_IDS, SIGNALS, loweringsOf, settingsRepo, stricter, type AnalyticsTracking, type MetaDb } from '@adminium/meta';

import { CHOICE_COOKIE, CHOICE_MAX_AGE_S } from './choice.js';
import { trackingSnapshot } from './signals.js';
import { VISITOR_COOKIE, VISITOR_COOKIE_MAX_AGE_S } from './visitor.js';

const usable = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

/** The paragraph's facts under a setting, or null while the privacy notice names no business. */
export async function noticeFactsOf(meta: MetaDb, tracking: AnalyticsTracking): Promise<VisitNoticeFacts | null> {
  const settings = settingsRepo(meta);
  const [name, address, contact] = await Promise.all([settings.get('privacy.businessName'), settings.get('email.postalAddress'), settings.get('privacy.dpoContact')]);
  if (!usable(name)) return null;
  const snapshot = trackingSnapshot(tracking);
  const lowered = new Set(loweringsOf(tracking).flatMap((one) => (one.kind === 'consent' ? [one.signal] : [])));
  return {
    controller: { name: name.trim(), address: usable(address) ? address.trim() : null, contact: usable(contact) ? contact.trim() : null },
    measures: SIGNAL_IDS.filter((id) => snapshot.onAnywhere(id)).map((id) => ({
      id,
      asking: stricter(SIGNALS[id].consent, tracking.signals[id].consent),
      lowered: lowered.has(id),
      months: tracking.signals[id].months,
    })),
    honoursGpc: tracking.leaveOut.honourGpc,
    cookies: { choice: CHOICE_COOKIE, visitor: VISITOR_COOKIE, days: Math.round(CHOICE_MAX_AGE_S / 86_400), visitorDays: Math.round(VISITOR_COOKIE_MAX_AGE_S / 86_400) },
  };
}

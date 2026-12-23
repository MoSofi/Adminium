// SPDX-License-Identifier: MIT
/**
 * Telling the owner that an app's people cannot sign in: a sign-in link was
 * asked for, and this installation can send none, because it has no mail
 * service or the app has no public address a link could open. Whoever asked
 * reads that no link can be sent; without this, nobody who can mend it does.
 *
 * Every Super Admin, in their own language, at most once a day for each
 * reason, and for a missing address once for each app, since each has its own:
 * the first ask of a day claims it in the "told once" store the payment notices
 * use, in whichever process. Best effort: a notice that cannot be written never
 * changes the answer it is about. It says nothing of the address typed.
 */
import { paymentSettingsRepo, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import { translatorFor } from '../i18n/server-i18n.js';
import { notify, type NotificationPublisher } from '../notifications/notify.js';
import { NOTICE_CLAIM_PREFIX } from '../payments/notices.js';
import { owners } from '../public-uploads/notices.js';

/** The notice's kind (what a person's notification settings switch). */
export const LINK_AWAY_NOTICE_KIND = 'publicApi.linkAway';

/** What the installation lacks: a mail service, or a public address. */
export type LinkLacks = 'mail' | 'address';

const DAY_MS = 86_400_000;
const claimSchema = z.object({ at: z.number() }).strict();

const WORDS: Readonly<Record<LinkLacks, { titleKey: string; title: string; bodyKey: string; body: string }>> = {
  mail: {
    titleKey: 'email:linkAway.mail.title',
    title: 'Nobody can sign in to {app}',
    bodyKey: 'email:linkAway.mail.body',
    body: 'Somebody asked for a sign-in link, and Adminium has no mail service to send it with. Set one up in Settings, under Email.',
  },
  address: {
    titleKey: 'email:linkAway.address.title',
    title: 'Nobody can sign in to {app}',
    bodyKey: 'email:linkAway.address.body',
    body: 'Somebody asked for a sign-in link, and {app} has no public address it could open. Set the public address in Settings, or give the app a domain of its own.',
  },
};

/** Tells the owner once a day. Answers how many were told. */
export async function tellLinkAway(deps: { meta: MetaDb; hub?: NotificationPublisher | undefined }, lacks: LinkLacks, app: string, appKey: string, at: number): Promise<number> {
  const docs = paymentSettingsRepo(deps.meta);
  const name = `${NOTICE_CLAIM_PREFIX}link-away:${lacks}:${lacks === 'address' ? `${appKey}:` : ''}${String(Math.floor(at / DAY_MS))}`;
  let told = 0;
  try {
    const people = await owners(deps.meta);
    if (people.length === 0 || !(await docs.claim(name, claimSchema, { at }, at))) return 0;
    for (const userId of people) {
      try {
        const i18n = await translatorFor(deps.meta, userId);
        await notify(
          deps.meta,
          {
            userId,
            kind: LINK_AWAY_NOTICE_KIND,
            title: i18n.t(WORDS[lacks].titleKey, { defaultValue: WORDS[lacks].title, app }),
            body: i18n.t(WORDS[lacks].bodyKey, { defaultValue: WORDS[lacks].body, app }),
            actionUrl: '/studio/settings',
          },
          { at, ...(deps.hub === undefined ? {} : { hub: deps.hub }) },
        );
        told += 1;
      } catch {
        // One person's notice failing never stops the others'.
      }
    }
    // Told to nobody: the next ask tries again.
    if (told === 0) await docs.remove(name);
  } catch {
    // The answer stands without it.
  }
  return told;
}

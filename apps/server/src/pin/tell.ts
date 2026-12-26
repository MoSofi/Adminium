// SPDX-License-Identifier: MIT
/**
 * Whom a PIN door tells: the leads of a place, when a tablet stopped saying
 * whether a PIN was right; and a person, when somebody made them a new start
 * code. Neither says a PIN, a code or a time somebody worked.
 */
import type { MetaDb } from '@adminium/meta';
import { isNoMailbox, usersRepo } from '@adminium/meta';

import { enqueueEmail, isEmailConfigured, NOTIFICATION_EMAIL_TEMPLATE_KEY, NOTIFICATION_FALLBACK_TEMPLATE, type EmailLogger } from '../email/send.js';
import { holdersOf } from '../forms/mail.js';
import { recipientLocale, translatorFor } from '../i18n/server-i18n.js';
import { notify, type NotificationPublisher } from '../notifications/notify.js';
import type { LivePinDoor, PinDoorsDeps } from './doors.js';
import { pinKeepers } from './keepers.js';
import type { PinPerson } from './people.js';

export const PIN_TABLET_NOTICE = 'pin.tablet';
export const PIN_CODE_NOTICE = 'pin.new-code';

export interface PinTellDeps extends PinDoorsDeps {
  meta: MetaDb;
  secret: string;
  hub?: NotificationPublisher | undefined;
  logger?: EmailLogger | undefined;
}

export function pinTells(deps: PinTellDeps) {
  const { meta } = deps;
  const opts = (at: number) => ({ at, ...(deps.hub === undefined ? {} : { hub: deps.hub }), ...(deps.logger === undefined ? {} : { logger: deps.logger }) });

  return {
    /** Tells the leads of a place, in bell and mail; whoever may change the places when it has none. Never throws: the tablet goes on. */
    async tooManyMisses(live: LivePinDoor, place: { key: string; name: string }, tablet: string, at: number): Promise<number> {
      try {
        const leads = await pinKeepers(deps).usersOf(live, place.key);
        const users = usersRepo(meta);
        const active: string[] = [];
        for (const id of leads) if ((await users.findById(id))?.status === 'active') active.push(id);
        const people = active.length > 0 ? active : await holdersOf(meta, `table:${live.connectionId}:${live.table(live.door.places.table).id}:update`);
        for (const userId of people) {
          const i18n = await translatorFor(meta, userId);
          await notify(
            meta,
            {
              userId,
              kind: PIN_TABLET_NOTICE,
              title: i18n.t('email:pin.tabletTitle', { tablet, place: place.name, defaultValue: 'Many wrong PINs on the tablet “{tablet}”, {place}' }),
              body: i18n.t('email:pin.tabletBody', { tablet, defaultValue: 'Somebody typed a wrong PIN 30 times within an hour. The tablet still takes every tap, and no longer says whether a PIN was right. Look at who stands there. Once you press “It is fine again”, the taps with the right PIN count by themselves.' }),
              actionUrl: `/add-ons/${encodeURIComponent(live.owner)}`,
            },
            { ...opts(at), urgent: true },
          );
        }
        return people.length;
      } catch (error) {
        deps.logger?.warn({ err: error }, 'the leads could not be told of a tablet');
        return 0;
      }
    },

    /** Tells a person of their new start code. False when no mail could go: then the tablet tells them. */
    async newCode(live: LivePinDoor, person: PinPerson, by: string, at: number): Promise<boolean> {
      try {
        const { people } = live.door;
        const mails = await isEmailConfigured(meta, deps.secret);
        const userId = people.user === undefined ? null : person.row[people.user];
        const user = typeof userId === 'string' && userId !== '' ? await usersRepo(meta).findById(userId) : null;
        const i18n = await translatorFor(meta, user?.id ?? null);
        const title = i18n.t('email:pin.codeTitle', { defaultValue: 'You have a new start code' });
        const body = i18n.t('email:pin.codeBody', { by, defaultValue: '{by} made you a new start code for the tablet at work. Your old PIN no longer works. If you did not ask for it, speak to {by}.' });
        if (user !== null && user.status === 'active') {
          await notify(meta, { userId: user.id, kind: PIN_CODE_NOTICE, title, body, actionUrl: null }, { ...opts(at), urgent: true, channels: { inApp: true, email: true } });
          // Somebody who signs in with a name has a bell and no mailbox.
          return mails && !isNoMailbox(user.email);
        }
        const to = people.email === undefined ? null : person.row[people.email];
        if (typeof to !== 'string' || !to.includes('@') || !mails) return false;
        const job = await enqueueEmail(
          { meta, secret: deps.secret, ...(deps.logger === undefined ? {} : { logger: deps.logger }) },
          { to, templateKey: NOTIFICATION_EMAIL_TEMPLATE_KEY, locale: await recipientLocale(meta, null), vars: { appName: '', name: person.name, kind: PIN_CODE_NOTICE, title, body, actionUrl: '' }, fallback: NOTIFICATION_FALLBACK_TEMPLATE, autoSubmitted: true },
        );
        return job !== null;
      } catch (error) {
        deps.logger?.warn({ err: error }, 'somebody could not be told of a new start code');
        return false;
      }
    },
  };
}
export type PinTells = ReturnType<typeof pinTells>;

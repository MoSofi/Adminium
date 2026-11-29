// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A WAY IN THAT SOMEBODY AT WORK MADE IS SHOWN TO THE PERSON.
 *
 * The people door hands HR a printed slip for somebody with no mailbox, and a
 * new sign-in link ends a person's sessions. Whoever spends such a link signs
 * in as that person, so the person is told: a kept notice in their own
 * notifications, which their screens read as `signInIssued` on `GET /me` until
 * they dismiss it (`POST /me/sign-in-issued/dismiss`), or read it in the bell.
 *
 * Which links count: one the door marked as given by somebody else
 * (`credentialIssuedBy/At`, stamped with the time the link was made), spent
 * while that mark is the newest thing on the account. A forgot-password link is
 * never one of them; nor is a link made after the mark (an administrator's own
 * invitation), because a newer link always retires every older one.
 */
import { notificationsRepo, type MetaDb, type PasswordReset, type User } from '@adminium/meta';

import { translatorFor } from '../i18n/server-i18n.js';
import { businessZone } from '../notifications/notify.js';

/** The notice's kind: its words are `email:signInIssued.*`. */
export const SIGN_IN_ISSUED_KIND = 'account.signin-issued';

/** Who made the link the person just spent, and when; null when it was their own. */
export function issuedBySomebodyElse(user: User, link: Pick<PasswordReset, 'kind' | 'createdAt'>): { by: string; at: number } | null {
  if (link.kind === 'reset') return null;
  const { credentialIssuedBy: by, credentialIssuedAt: at } = user;
  if (by === null || at === null || by === user.id) return null;
  return Number(link.createdAt) <= Number(at) ? { by, at: Number(at) } : null;
}

function entityAt(value: unknown): number | null {
  let entity: unknown = value;
  if (typeof value === 'string') {
    try {
      entity = JSON.parse(value);
    } catch {
      return null;
    }
  }
  const at = (entity as { issuedAt?: unknown } | null)?.issuedAt;
  return typeof at === 'number' && Number.isFinite(at) ? at : null;
}

/** The newest such notice the person has not read: `{ at }` is when the link was made. */
export async function issuedSignInOf(meta: MetaDb, userId: string): Promise<{ at: number } | null> {
  const row = await meta.db
    .selectFrom('adminium_notifications')
    .select(['entity'])
    .where('userId', '=', userId)
    .where('kind', '=', SIGN_IN_ISSUED_KIND)
    .where('readAt', 'is', null)
    .orderBy('createdAt', 'desc')
    .orderBy('id', 'desc')
    .limit(1)
    .executeTakeFirst();
  const at = row === undefined ? null : entityAt(row.entity);
  return at === null ? null : { at };
}

/** Tells the person, once per link. Never throws: the sign-in it follows has already happened. */
export async function tellIssuedSignIn(meta: MetaDb, user: User, issued: { by: string; at: number }, now: number = Date.now()): Promise<boolean> {
  try {
    if ((await issuedSignInOf(meta, user.id))?.at === issued.at) return false;
    const i18n = await translatorFor(meta, user.id);
    const tag = String(i18n.language || 'en-US').replace('_', '-');
    const date = new Intl.DateTimeFormat(`${tag}-u-nu-latn`, { dateStyle: 'long', timeZone: await businessZone(meta) }).format(new Date(issued.at));
    await notificationsRepo(meta).create(
      {
        userId: user.id,
        kind: SIGN_IN_ISSUED_KIND,
        title: i18n.t('email:signInIssued.title', { date, defaultValue: 'HR issued a sign-in for you on {date}' }),
        body: i18n.t('email:signInIssued.body', { defaultValue: 'HR made a new way in to your account, and it was used to set your password. If that wasn’t you, tell HR or whoever manages accounts here.' }),
        entity: { issuedAt: issued.at },
      },
      now,
    );
    return true;
  } catch {
    return false;
  }
}

/** The person has seen it: every such notice of theirs is read. */
export async function dismissIssuedSignIn(meta: MetaDb, userId: string, now: number = Date.now()): Promise<number> {
  const res = await meta.db
    .updateTable('adminium_notifications')
    .set({ readAt: now })
    .where('userId', '=', userId)
    .where('kind', '=', SIGN_IN_ISSUED_KIND)
    .where('readAt', 'is', null)
    .executeTakeFirst();
  return Number(res.numUpdatedRows);
}

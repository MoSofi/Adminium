// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Invite minting.
 *
 * Minting is deliberately separate from DELIVERY. The token is returned to
 * the INVITER as a copyable activation link whether or not the invitation mail
 * goes out (`routes/users/index.ts` queues that through `email/send.ts` and
 * reports the outcome as `emailSent`), because an instance with no SMTP — or
 * one whose relay is silently dropping mail — must still be able to onboard
 * somebody. Passing the link on is then a human step.
 *
 * The token rides the existing password-reset table with `kind: 'invite'`, so
 * `resetPasswordHandler` consumes it: setting the first password flips
 * `invited → active` and revokes any sessions. It works only while the account
 * is still `invited`, and minting a new one retires the person's earlier links.
 */
import { passwordResetsRepo, settingsRepo, usersRepo, type MetaDb, type User } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';

import { RESET_TOKEN_PREFIX, hashToken, mintSlipCode, mintToken, slipCodeText } from '../../auth/sessions.js';
import { PASSWORD_RESET_TEMPLATE_KEY, PERSON_LINK_CONFIRM_TEMPLATE_KEY, USER_INVITE_TEMPLATE_KEY, enqueueEmail } from '../../email/send.js';
import { recipientLocale, translatorFor } from '../../i18n/server-i18n.js';
import { linkOrigin } from '../../security/public-origin.js';

/**
 * Invite links live 7 days — deliberately NOT `RESET_TOKEN_TTL_MS`. That
 * constant is 30 minutes because a forgot-password token is minted seconds
 * before the same person uses it; an invite is handed over out-of-band and
 * at 30 minutes would be dead on arrival.
 */
export const INVITE_TOKEN_TTL_MS = 7 * 86_400_000;

export interface MintedInvite {
  /** Plaintext, returned exactly once — only its SHA-256 lands at rest. */
  token: string;
  expiresAt: number;
  /** Dashboard route that consumes it (`ResetPage`, `/reset/$token`). */
  activationPath: string;
  /** The stored link's own id, for what is tied to it. Never the token. */
  resetId: string;
  /** For a printed slip: the token as a person types it. Null for a link that is only ever followed. */
  short: string | null;
}

/** Mint a single-use activation token for an `invited` user. */
export async function mintInvite(
  meta: MetaDb,
  userId: string,
  at: number = Date.now(),
  opts: { expiresAt?: number; short?: boolean } = {},
): Promise<MintedInvite> {
  const token = opts.short === true ? mintSlipCode() : mintToken(RESET_TOKEN_PREFIX);
  const expiresAt = opts.expiresAt ?? at + INVITE_TOKEN_TTL_MS;
  const stored = await passwordResetsRepo(meta).create(
    { userId, kind: 'invite', tokenHash: hashToken(token), expiresAt },
    at,
  );
  return { token, expiresAt, activationPath: `/reset/${token}`, resetId: stored.id, short: opts.short === true ? slipCodeText(token) : null };
}

/**
 * Mint a new sign-in link for an ACTIVE account, made by somebody at the
 * business. A kind of its own: the forgot form, open to anyone who knows an
 * address, retires earlier resets and must not be a way to kill a printed slip.
 */
export async function mintIssued(meta: MetaDb, userId: string, at: number, expiresAt: number, opts: { short?: boolean } = {}): Promise<MintedInvite> {
  const token = opts.short === true ? mintSlipCode() : mintToken(RESET_TOKEN_PREFIX);
  const stored = await passwordResetsRepo(meta).create({ userId, kind: 'issued', tokenHash: hashToken(token), expiresAt }, at);
  return { token, expiresAt, activationPath: `/reset/${token}`, resetId: stored.id, short: opts.short === true ? slipCodeText(token) : null };
}

/**
 * Who the invitation says it is from. An API-key principal is nobody's session
 * user, and a suspended or deleted actor can vanish between the invite and the
 * send, so this always resolves to a printable noun rather than risking the
 * empty string, which would ship "  invited you to join Acme" to a stranger.
 * The fallback is translated into the RECIPIENT's locale, not the actor's.
 */
async function inviterNameFor(meta: MetaDb, actorId: string | null, recipientId: string): Promise<string> {
  if (actorId !== null) {
    const actor = await usersRepo(meta).findById(actorId);
    const name = actor?.name.trim() ?? '';
    if (name !== '') return name;
  }
  // i18next binds `t` during init, so destructuring it is safe (same note as `email/builtins.ts`).
  const { t } = await translatorFor(meta, recipientId);
  return t('email:userInvite.inviterFallback', { defaultValue: 'An administrator' });
}

/**
 * Queue the invitation mail. Returns whether it was QUEUED, not whether it
 * arrived; the relay owns that, and the job's retry/dead-letter state is where
 * an operator watches it. Never throws: the activation link in the reply is the
 * fallback, so a broken mail path must not fail the invite that already created
 * the user row.
 */
export async function queueInviteMail(
  deps: { meta: MetaDb; secret?: string },
  request: FastifyRequest,
  user: User,
  invite: MintedInvite,
  actorId: string | null,
): Promise<boolean> {
  const { meta } = deps;
  try {
    const queued = await enqueueEmail(
      {
        meta,
        ...(deps.secret === undefined ? {} : { secret: deps.secret }),
        logger: request.log,
      },
      {
        to: user.email,
        templateKey: USER_INVITE_TEMPLATE_KEY,
        account: true,
        locale: await recipientLocale(meta, user.id),
        // Names come from BUILTIN_EMAIL_TEMPLATE_VARS['user-invite'].
        vars: {
          appName: await settingsRepo(meta).get('branding.appName'),
          name: user.name,
          email: user.email,
          inviterName: await inviterNameFor(meta, actorId, user.id),
          // Not the caller's `Origin`: an API key can send any it likes, and
          // the activation token would go to that host (security/public-origin.ts).
          activationUrl: `${await linkOrigin(meta, request)}${invite.activationPath}`,
        },
        counts: { expiresInDays: Math.round(INVITE_TOKEN_TTL_MS / 86_400_000) },
      },
    );
    return queued !== null;
  } catch (error) {
    request.log.warn({ err: error, userId: user.id }, 'could not queue the invitation email');
    return false;
  }
}

/** A new sign-in link for an active account, in the mail a password reset comes in. Never throws, as above. */
export async function queueIssuedMail(deps: { meta: MetaDb; secret?: string }, request: FastifyRequest, user: User, link: MintedInvite): Promise<boolean> {
  const { meta } = deps;
  try {
    const queued = await enqueueEmail(
      { meta, ...(deps.secret === undefined ? {} : { secret: deps.secret }), logger: request.log },
      {
        to: user.email,
        templateKey: PASSWORD_RESET_TEMPLATE_KEY,
        account: true,
        locale: await recipientLocale(meta, user.id),
        vars: {
          appName: await settingsRepo(meta).get('branding.appName'),
          name: user.name,
          email: user.email,
          resetUrl: `${await linkOrigin(meta, request)}${link.activationPath}`,
        },
        counts: { expiresInMinutes: Math.max(1, Math.round((link.expiresAt - Date.now()) / 60_000)) },
      },
    );
    return queued !== null;
  } catch (error) {
    request.log.warn({ err: error, userId: user.id }, 'could not queue the sign-in link email');
    return false;
  }
}

/** "Is this you?", to an account that already exists. Never throws, as above. */
export async function queuePersonLinkMail(deps: { meta: MetaDb; secret?: string }, request: FastifyRequest, user: User, token: string, expiresAt: number): Promise<boolean> {
  const { meta } = deps;
  try {
    const queued = await enqueueEmail(
      { meta, ...(deps.secret === undefined ? {} : { secret: deps.secret }), logger: request.log },
      {
        to: user.email,
        templateKey: PERSON_LINK_CONFIRM_TEMPLATE_KEY,
        account: true,
        locale: await recipientLocale(meta, user.id),
        vars: {
          appName: await settingsRepo(meta).get('branding.appName'),
          name: user.name,
          email: user.email,
          confirmUrl: `${await linkOrigin(meta, request)}/account/confirm-person/${token}`,
        },
        counts: { expiresInDays: Math.max(1, Math.round((expiresAt - Date.now()) / 86_400_000)) },
      },
    );
    return queued !== null;
  } catch (error) {
    request.log.warn({ err: error, userId: user.id }, 'could not queue the person-link email');
    return false;
  }
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE SERVER'S OWN MAIL GOING OUT THROUGH A MICROSOFT OR GOOGLE SIGN-IN, in
 * place of an SMTP password: password resets, receipts, every app's mail.
 *
 * ─── Through the providers' APIs, not SMTP ──────────────────────────────────
 * Graph `sendMail` and Gmail `messages.send`, not SMTP with XOAUTH2:
 *   - Microsoft lets a tenant, or one mailbox, switch SMTP AUTH off, and an
 *     OAuth token does not get past that switch; Graph needs only `Mail.Send`.
 *   - Gmail over SMTP takes only the `https://mail.google.com/` scope, which
 *     reads, changes and deletes every mail; the API sends with `gmail.send`.
 * The message is still the one SMTP would carry: nodemailer builds it
 * (`config.ts`), headers, DKIM signature, attachments and invitation included,
 * and the provider is handed those bytes. Its acceptance (Graph's 202, Gmail's
 * id) is the relay's acceptance.
 *
 * ─── Its own sign-in ────────────────────────────────────────────────────────
 * One grant at most, asked for only to send, with its own tokens: a mailbox's
 * reading token cannot send, nor this one read. `email.smtp` says which
 * provider and which account; the tokens are only here, sealed, never in a
 * config export. Saving a password in Settings → Email forgets it.
 *
 * ─── When it stops ──────────────────────────────────────────────────────────
 * A sign-in that has ended, or an app the provider refuses, stamps why and
 * tells the people who manage this server's settings once, in the app: mail
 * about it by mail would not go either. The next message that goes clears it.
 */
import { newId, settingsRepo, type MetaDb } from '@adminium/meta';

import { holdersOf } from '../../forms/mail.js';
import { translatorFor } from '../../i18n/server-i18n.js';
import { notify, type NotificationPublisher } from '../../notifications/notify.js';
import type { EmailLogger } from '../send.js';
import type { EmailSendResult } from '../types.js';
import { ApiFailure, errorOf, jsonOf, type ApiFetch, type MailboxEndpoints } from './api-http.js';
import { openMailboxSecret, sealMailboxSecret } from './guard.js';
import { refreshTokens, tokensOf, type MailboxApp, type MailboxProvider, type MailboxTokens } from './providers.js';

/** The notice's kind: its own row in each person's notification settings. */
export const MAIL_SENDING_NOTICE = 'mail.sending';

/** Where Email settings are. */
export const EMAIL_SETTINGS_PAGE = '/studio/settings#email';

/** Why sending through the sign-in stopped. */
export const SEND_GRANT_ERRORS = ['signed-out', 'app-refused', 'no-access'] as const;
export type SendGrantError = (typeof SEND_GRANT_ERRORS)[number];

/** Graph takes a request of under 4 MB: a message this large stays under it as base64. */
export const GRAPH_SEND_MAX = 2_900_000;
/** Gmail's upload takes up to 35 MB. */
export const GMAIL_SEND_MAX = 35 * 1024 * 1024;

const ANSWER_LIMIT = 64 * 1024;
const CALL_MS = 60_000;

/** What a screen sees of the grant: never a token. */
export interface SendGrantView {
  provider: MailboxProvider;
  account: string;
  signInEndsAt: number | null;
  error: SendGrantError | null;
  errorAt: number | null;
}

/** What `email.smtp` hands the transport for a message going out through the sign-in. */
export interface SignInSender {
  provider: MailboxProvider;
  account: string;
  /** Sends one message, its bytes as nodemailer built them. */
  send(mime: Buffer): Promise<EmailSendResult>;
}

export interface MailSendGrantDeps {
  meta: MetaDb;
  secret: string;
  endpoints: MailboxEndpoints;
  fetch: ApiFetch;
  /** The owner's app at the provider, its secret opened. */
  app(provider: MailboxProvider): Promise<MailboxApp | null>;
  /** `PERMISSIONS.settingsManage`: who is told when sending stops. */
  manageGrant: string;
  hub?: NotificationPublisher | undefined;
  logger?: EmailLogger | undefined;
  now?: (() => number) | undefined;
}

const isError = (value: string | null): value is SendGrantError => (SEND_GRANT_ERRORS as readonly string[]).includes(value ?? '');

/** The grant as a screen sees it, read without any secret. Null when mail does not go out through a sign-in. */
export async function sendGrantView(meta: MetaDb): Promise<SendGrantView | null> {
  const row = await meta.db.selectFrom('adminium_mail_send_grants').selectAll().orderBy('createdAt', 'desc').executeTakeFirst();
  if (row === undefined) return null;
  return {
    provider: row.provider === 'google' ? 'google' : 'microsoft',
    account: row.account,
    signInEndsAt: row.signInEndsAt === null ? null : Number(row.signInEndsAt),
    error: isError(row.error) ? row.error : null,
    errorAt: row.errorAt === null ? null : Number(row.errorAt),
  };
}

/** The providers whose app is saved: a sign-in to send goes through the same one. */
export async function signInAppsOf(meta: MetaDb): Promise<MailboxProvider[]> {
  const rows = await meta.db.selectFrom('adminium_mailbox_apps').select('provider').execute();
  return (['microsoft', 'google'] as const).filter((provider) => rows.some((row) => row.provider === provider));
}

/** Forgets the grant: mail goes out some other way now. */
export async function forgetSendGrant(meta: MetaDb): Promise<void> {
  await meta.db.deleteFrom('adminium_mail_send_grants').execute();
}

/** The display name of a From (`Name <addr>`), or null when it has none. */
export function fromName(from: string | null | undefined): string | null {
  const found = /^\s*"?([^"<]*?)"?\s*<[^>]+>\s*$/.exec(from ?? '');
  const name = found?.[1]?.trim() ?? '';
  return name.length === 0 ? null : name;
}

/** `Name <account>`, quoting the name when it needs it. */
function fromOf(name: string | null, account: string): string {
  if (name === null) return account;
  return /^[\p{L}\p{N} .'’-]+$/u.test(name) ? `${name} <${account}>` : `"${name.replace(/["\\]/g, '')}" <${account}>`;
}

export function createMailSendGrant(deps: MailSendGrantDeps) {
  const now = deps.now ?? Date.now;
  const { db } = deps.meta;
  const seal = (tokens: MailboxTokens): string => sealMailboxSecret(JSON.stringify(tokens), deps.secret);

  async function row() {
    return (await db.selectFrom('adminium_mail_send_grants').selectAll().orderBy('createdAt', 'desc').executeTakeFirst()) ?? null;
  }

  async function tell(account: string): Promise<void> {
    try {
      for (const userId of await holdersOf(deps.meta, deps.manageGrant)) {
        const i18n = await translatorFor(deps.meta, userId);
        const title = i18n.t('email:sending.alertTitle', { defaultValue: 'Mail from this server is not going out' });
        const body = i18n.t('email:sending.signedOutBody', {
          account,
          defaultValue: 'The sign-in of {account}, which Adminium sends this server’s mail with, has ended or was refused. Mail that could not go is tried again for a while. Open Settings → Email and sign in again as {account}.',
        });
        await notify(deps.meta, { userId, kind: MAIL_SENDING_NOTICE, title, body, actionUrl: EMAIL_SETTINGS_PAGE }, { at: now(), ...(deps.hub === undefined ? {} : { hub: deps.hub }), ...(deps.logger === undefined ? {} : { logger: deps.logger }) });
      }
    } catch (error) {
      deps.logger?.warn({ err: error }, 'a sending notice could not be written');
    }
  }

  /** Stamps why sending stopped; tells once, when it had been going. */
  async function stopped(id: string, account: string, why: SendGrantError, before: string | null): Promise<void> {
    await db.updateTable('adminium_mail_send_grants').set({ error: why, errorAt: now() }).where('id', '=', id).execute();
    if (before === null) await tell(account);
  }

  return {
    view: () => sendGrantView(deps.meta),
    forget: () => forgetSendGrant(deps.meta),

    /**
     * A sign-in to send ended well: the grant replaces any other, and
     * `email.smtp` says mail goes out through it, as the account, keeping the
     * From's display name.
     */
    async save(input: { provider: MailboxProvider; account: string; subject: string; tokens: MailboxTokens; signInEndsAt: number | null }, by: string | null): Promise<void> {
      const at = now();
      const settings = settingsRepo(deps.meta);
      const before = await settings.get('email.smtp');
      await db.deleteFrom('adminium_mail_send_grants').execute();
      await db
        .insertInto('adminium_mail_send_grants')
        .values({
          id: newId('msg'),
          provider: input.provider,
          account: input.account,
          subject: input.subject,
          sealedTokens: seal(input.tokens),
          signInEndsAt: input.signInEndsAt,
          error: null,
          errorAt: null,
          createdBy: by,
          createdAt: at,
          updatedAt: at,
        })
        .execute();
      await settings.set(
        'email.smtp',
        {
          host: input.provider === 'google' ? 'gmail.googleapis.com' : 'graph.microsoft.com',
          port: 443,
          user: input.account,
          passEncrypted: '',
          from: fromOf(fromName(before?.from), input.account),
          secure: true,
          signIn: input.provider,
        },
        { updatedBy: by, at },
      );
    },

    /** What the transport sends with, or null when there is no grant. */
    async sender(): Promise<SignInSender | null> {
      const held = await row();
      if (held === null) return null;
      const provider: MailboxProvider = held.provider === 'google' ? 'google' : 'microsoft';
      const grantId = held.id;
      const account = held.account;
      return {
        provider,
        account,
        async send(mime) {
          const max = provider === 'google' ? GMAIL_SEND_MAX : GRAPH_SEND_MAX;
          if (mime.byteLength > max) {
            throw new Error(`This message is ${String(Math.ceil(mime.byteLength / 1_048_576))} MB, more than ${provider === 'google' ? 'Gmail' : 'Microsoft'} takes through a sign-in. Send smaller attachments.`);
          }
          const current = await row();
          if (current === null || current.id !== grantId) throw new Error('The sign-in to send mail is gone. Sign in again under Settings → Email.');
          const app = await deps.app(provider);
          if (app === null) {
            await stopped(grantId, account, 'app-refused', current.error);
            throw new Error('No Microsoft or Google app is saved to send with. Save it again under Settings → Mailboxes.');
          }
          let tokens = tokensOf(openMailboxSecret(current.sealedTokens, deps.secret));
          if (tokens === null) {
            await stopped(grantId, account, 'signed-out', current.error);
            throw new Error(`The sign-in of ${account} to send mail has ended. Sign in again under Settings → Email.`);
          }
          const deadline = now() + CALL_MS;
          let renewed = false;
          const token = async (again: boolean): Promise<string> => {
            const held2 = tokens!;
            if (!again && held2.access !== null && held2.accessUntil > now()) return held2.access;
            const answer = await refreshTokens(deps.fetch, app, deps.endpoints, held2.refresh, now(), deadline);
            tokens = { v: 1, refresh: answer.refresh ?? held2.refresh, access: answer.access, accessUntil: answer.accessUntil };
            renewed = true;
            await db.updateTable('adminium_mail_send_grants').set({ sealedTokens: seal(tokens), updatedAt: now() }).where('id', '=', grantId).execute();
            return answer.access;
          };
          const call = async (access: string) =>
            provider === 'google'
              ? deps.fetch(`${deps.endpoints.gmail}/upload/gmail/v1/users/me/messages/send?uploadType=media`, {
                  method: 'POST',
                  headers: { authorization: `Bearer ${access}` },
                  body: { contentType: 'message/rfc822', data: new Uint8Array(mime) },
                  limit: ANSWER_LIMIT,
                  deadline,
                  step: 'read',
                })
              : deps.fetch(`${deps.endpoints.graph}/v1.0/me/sendMail`, {
                  method: 'POST',
                  headers: { authorization: `Bearer ${access}` },
                  body: { contentType: 'text/plain', data: mime.toString('base64') },
                  limit: ANSWER_LIMIT,
                  deadline,
                  step: 'read',
                });
          let response;
          try {
            response = await call(await token(false));
            if (response.status === 401 && !renewed) response = await call(await token(true));
          } catch (error) {
            if (error instanceof ApiFailure && (error.code === 'signed-out' || error.code === 'app-refused')) {
              await stopped(grantId, account, error.code, current.error);
              throw new Error(
                error.code === 'signed-out'
                  ? `The sign-in of ${account} to send mail has ended. Sign in again under Settings → Email.`
                  : 'The provider refused this server’s app: its client secret may have ended. Replace it under Settings → Mailboxes.',
                { cause: error },
              );
            }
            throw error;
          }
          const name = provider === 'google' ? 'Gmail' : 'Microsoft';
          if (response.status === 401 || response.status === 403) {
            await stopped(grantId, account, response.status === 401 ? 'signed-out' : 'no-access', current.error);
            throw new Error(`${name} refused to send as ${account}${errorOf(response).detail === null ? '' : `: ${errorOf(response).detail!}`}. Sign in again under Settings → Email.`);
          }
          if (response.status !== 202 && response.status !== 200) {
            const { word, detail } = errorOf(response);
            throw new Error(`${name} did not take the message (HTTP ${String(response.status)}${word === null ? '' : ` ${word}`})${detail === null ? '' : `: ${detail}`}`);
          }
          if (current.error !== null) await db.updateTable('adminium_mail_send_grants').set({ error: null, errorAt: null }).where('id', '=', grantId).execute();
          if (provider === 'google') {
            const id = jsonOf(response)?.['id'];
            return { response: `250 Accepted by Gmail${typeof id === 'string' ? ` as ${id}` : ''}` };
          }
          return { response: '250 Accepted by Microsoft Graph (202)' };
        },
      };
    },
  };
}

export type MailSendGrant = ReturnType<typeof createMailSendGrant>;

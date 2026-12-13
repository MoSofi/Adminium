// SPDX-License-Identifier: AGPL-3.0-only
/**
 * SIGNING A MAILBOX IN WITH MICROSOFT OR GOOGLE: the owner's app, a sign-in
 * from start to end, and the tokens a poll reads with.
 *
 * ─── The way in ─────────────────────────────────────────────────────────────
 *  1. START, by a signed-in person who manages this server's settings: the
 *     address they name, whether it is a shared mailbox (Microsoft), or the
 *     mailbox they sign in again. 256 random bits of state, kept as a hash,
 *     ten minutes; a PKCE verifier, sealed.
 *  2. The provider sends the browser to the FIXED callback. That browser is
 *     often not the one that started (the desktop app opens the system's), so
 *     the callback finishes the sign-in itself: the state is spent once, and
 *     the code is worth nothing without the verifier this server holds.
 *  3. The screen that started asks how it ended, by the sign-in's id, as the
 *     same person.
 *
 * ─── What a sign-in proves ──────────────────────────────────────────────────
 * Who signed in comes from the provider. A new mailbox connects only when the
 * account is the address the person named, or, for a shared mailbox, when that
 * account can open the named one. A sign-in again must be the same account
 * (the provider's stable id): another one is another mailbox. A grant without
 * the mail permission, or with no refresh token, connects nothing. The new
 * mailbox starts at "now".
 *
 * ─── Sending ────────────────────────────────────────────────────────────────
 * The server's own mail going out (`send-grant.ts`) signs in the same way,
 * through the same app and callback, as a sign-in of its own that asks only
 * to send. It reads nothing and connects no mailbox: whoever signs in is the
 * account mail goes out as.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { auditRepo, newId, writeBool, type MetaDb } from '@adminium/meta';

import { PLAIN_DOTTED } from '../plain-address.js';
import { readerFor, type ApiContext } from './api-readers.js';
import { ApiFailure, MAILBOX_TENANT, type ApiFetch, type MailboxEndpoints } from './api-http.js';
import { openMailboxSecret, sealMailboxSecret } from './guard.js';
import {
  authorizeUrlOf,
  callbackOf,
  exchangeCode,
  grantCarries,
  MAILBOX_PROVIDERS,
  pkcePair,
  refreshTokens,
  tokensOf,
  whoSignedIn,
  type CallbackView,
  type MailboxApp,
  type MailboxAudience,
  type MailboxProvider,
  type MailboxTokens,
  type SignInPurpose,
} from './providers.js';
import { MailboxConflictError, type MailboxRow, type MailboxStore } from './store.js';

/** How long a started sign-in can be finished. */
export const SIGN_IN_MS = 10 * 60_000;
/** How long how it ended can be asked, after it could be finished. */
const OUTCOME_KEPT_MS = 60 * 60_000;
/** One poll's own share of a sign-in's calls. */
const CALL_DEADLINE_MS = 30_000;

/** How a sign-in ended. Stable: the screen words each one. */
export const SIGN_IN_OUTCOMES = [
  'connected',
  'signed-in-again',
  /** Someone else signed in than the address named. */
  'other-account',
  /** Signing in again, as another account than the mailbox's: that is another mailbox. */
  'another-account',
  /** The account cannot open the shared mailbox named. */
  'no-access',
  /** The mail permission was not given. */
  'missing-permission',
  /** The person said no at the provider. */
  'declined',
  /** The provider refused this server's app: a wrong or ended secret, or a callback it does not know. */
  'app-refused',
  /** The address was connected meanwhile. */
  'already-connected',
  /** Too late, or the mailbox signed in again was removed. */
  'expired',
  'failed',
] as const;
export type SignInOutcome = (typeof SIGN_IN_OUTCOMES)[number];

export class SignInError extends Error {
  override readonly name = 'SignInError';

  constructor(
    readonly reason: 'no-app' | 'no-callback' | 'not-shared' | 'address' | 'client-id' | 'tenant' | 'secret' | 'gone' | 'wrong-kind',
    message: string,
  ) {
    super(message);
  }
}

/** What a screen sees of an app: never its secret. */
export interface MailboxAppView {
  provider: MailboxProvider;
  saved: boolean;
  clientId: string | null;
  audience: MailboxAudience | null;
  tenant: string | null;
  /** Always true when saved: a secret is kept. It is never shown. */
  secretSaved: boolean;
  updatedAt: number | null;
}

export interface SignInStatus {
  state: 'waiting' | 'ended';
  outcome: SignInOutcome | null;
  /** The address that signed in, when one did. */
  signedInAs: string | null;
  mailboxId: string | null;
  /** When the provider ends this sign-in by itself (Google, an app still in testing). */
  signInEndsAt: number | null;
}

export interface MailboxSignInDeps {
  meta: MetaDb;
  store: MailboxStore;
  secret: string;
  publicOrigin(): Promise<string | null>;
  endpoints: MailboxEndpoints;
  fetch: ApiFetch;
  /** Keeps a sign-in to send: `send-grant.ts`. Without it a sign-in to send ends `failed`. */
  onSendGrant?: ((grant: { provider: MailboxProvider; account: string; subject: string; tokens: MailboxTokens; signInEndsAt: number | null }, by: string) => Promise<void>) | undefined;
  now?: (() => number) | undefined;
}

const hashOf = (value: string): string => createHash('sha256').update(value).digest('hex');

/** The provider's API host, shown as the mailbox's server. */
export const API_HOSTS: Record<MailboxProvider, string> = { microsoft: 'graph.microsoft.com', google: 'gmail.googleapis.com' };

/** A Microsoft app's id is a GUID; a Google one ends in `.apps.googleusercontent.com`. */
const CLIENT_IDS: Record<MailboxProvider, RegExp> = {
  microsoft: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  google: /^[0-9]{3,32}-[a-z0-9]{8,64}\.apps\.googleusercontent\.com$/,
};

export function createMailboxSignIn(deps: MailboxSignInDeps) {
  const now = deps.now ?? Date.now;
  const { db } = deps.meta;

  async function appRow(provider: MailboxProvider) {
    return (await db.selectFrom('adminium_mailbox_apps').selectAll().where('provider', '=', provider).executeTakeFirst()) ?? null;
  }

  /** The app with its secret opened, or null when none is saved. */
  async function app(provider: MailboxProvider): Promise<MailboxApp | null> {
    const row = await appRow(provider);
    if (row === null) return null;
    const audience = row.audience === 'work' || row.audience === 'personal' || row.audience === 'any' ? row.audience : 'work';
    return { provider, clientId: row.clientId, clientSecret: openMailboxSecret(row.sealedSecret, deps.secret), audience, tenant: row.tenant };
  }

  const seal = (tokens: MailboxTokens): string => sealMailboxSecret(JSON.stringify(tokens), deps.secret);

  /**
   * The context a reader calls with, for one mailbox: its access token, renewed
   * when it ends and kept sealed when renewed. A token refused right after it
   * was renewed means the sign-in has ended.
   */
  async function contextFor(mailbox: MailboxRow, deadline: number): Promise<ApiContext> {
    if (mailbox.kind === 'imap') throw new Error('An IMAP mailbox reads with a password.');
    const held = await app(mailbox.kind);
    if (held === null) throw new ApiFailure('sign-in', 'app-refused', 'No app is saved for this provider.');
    let tokens = tokensOf(openMailboxSecret(mailbox.sealedSecret, deps.secret));
    if (tokens === null) throw new ApiFailure('sign-in', 'signed-out');
    let fresh = false;
    return {
      shared: mailbox.address === mailbox.username.toLowerCase() ? null : mailbox.address,
      deadline,
      async token(again = false) {
        const current: MailboxTokens = tokens!;
        if (!again && current.access !== null && current.accessUntil > now()) return current.access;
        if (again && fresh) throw new ApiFailure('sign-in', 'signed-out');
        const answer = await refreshTokens(deps.fetch, held, deps.endpoints, current.refresh, now(), deadline);
        tokens = { v: 1, refresh: answer.refresh ?? current.refresh, access: answer.access, accessUntil: answer.accessUntil };
        fresh = true;
        await deps.store.record(mailbox.id, mailbox.accountKey, { sealedSecret: seal(tokens) }, now());
        return answer.access;
      },
    };
  }

  async function end(id: string, outcome: SignInOutcome, extra: { address?: string | null; mailbox?: string | null } = {}): Promise<SignInOutcome> {
    await db
      .updateTable('adminium_mailbox_sign_ins')
      .set({ outcome, outcomeAddress: extra.address ?? null, outcomeMailbox: extra.mailbox ?? null })
      .where('id', '=', id)
      .execute();
    return outcome;
  }

  return {
    contextFor,
    app,

    async apps(): Promise<MailboxAppView[]> {
      const rows = await db.selectFrom('adminium_mailbox_apps').selectAll().execute();
      return MAILBOX_PROVIDERS.map((provider) => {
        const row = rows.find((one) => one.provider === provider);
        if (row === undefined) return { provider, saved: false, clientId: null, audience: null, tenant: null, secretSaved: false, updatedAt: null };
        const audience = row.audience === 'work' || row.audience === 'personal' || row.audience === 'any' ? row.audience : null;
        return { provider, saved: true, clientId: row.clientId, audience, tenant: row.tenant, secretSaved: true, updatedAt: Number(row.updatedAt) };
      });
    },

    /** The callback to register, and whether each provider takes it. */
    async callback(): Promise<CallbackView> {
      return callbackOf(await deps.publicOrigin());
    },

    /** Saves the owner's app. The secret is kept when left out; the first save needs one. */
    async saveApp(provider: MailboxProvider, input: { clientId: string; clientSecret?: string | undefined; audience?: MailboxAudience | undefined; tenant?: string | null | undefined }, by: string | null): Promise<MailboxAppView> {
      const clientId = input.clientId.trim();
      if (!CLIENT_IDS[provider].test(clientId)) {
        throw new SignInError('client-id', provider === 'microsoft' ? 'The application (client) ID is a GUID, like 1b2c3d4e-….' : 'The client ID ends in .apps.googleusercontent.com.');
      }
      const audience: MailboxAudience = provider === 'google' ? 'any' : input.audience === 'personal' ? 'personal' : 'work';
      let tenant: string | null = null;
      if (provider === 'microsoft' && audience === 'work') {
        tenant = (input.tenant ?? '').trim() || null;
        if (tenant === null || !MAILBOX_TENANT.test(tenant) || ['common', 'consumers'].includes(tenant.toLowerCase())) {
          throw new SignInError('tenant', 'Paste the directory (tenant) ID from the app’s overview.');
        }
      }
      const secret = (input.clientSecret ?? '').trim();
      const before = await appRow(provider);
      if (before === null && secret.length === 0) throw new SignInError('secret', 'Paste the client secret.');
      if (secret.length > 1024) throw new SignInError('secret', 'That is not a client secret.');
      const at = now();
      const sealedSecret = secret.length > 0 ? sealMailboxSecret(secret, deps.secret) : before!.sealedSecret;
      if (before === null) {
        await db
          .insertInto('adminium_mailbox_apps')
          .values({ id: newId('mba'), provider, revision: 1, clientId, sealedSecret, audience, tenant, createdBy: by, createdAt: at, updatedAt: at })
          .execute();
      } else {
        await db
          .updateTable('adminium_mailbox_apps')
          .set({ clientId, sealedSecret, audience, tenant, revision: Number(before.revision) + 1, updatedAt: at })
          .where('id', '=', before.id)
          .execute();
      }
      return (await this.apps()).find((one) => one.provider === provider)!;
    },

    /** Starts a sign-in: the provider's page to open. */
    async start(
      input: { provider: MailboxProvider; address?: string | undefined; shared?: boolean | undefined; mailboxId?: string | undefined; purpose?: SignInPurpose | undefined },
      by: string,
    ): Promise<{ id: string; authorizeUrl: string }> {
      const held = await app(input.provider);
      if (held === null) throw new SignInError('no-app', 'Save the app’s details first.');
      const callback = callbackOf(await deps.publicOrigin());
      if (callback.uri === null || callback.problems[input.provider] !== null) throw new SignInError('no-callback', 'This server’s address cannot take the provider’s answer.');
      const purpose: SignInPurpose = input.purpose ?? 'read';
      let address: string;
      let shared = false;
      let mailboxId: string | null = null;
      if (purpose === 'send') {
        // A hint only: whoever signs in is the account mail goes out as.
        address = (input.address ?? '').trim().toLowerCase();
        if (address.length > 254 || (address.length > 0 && !PLAIN_DOTTED.test(address))) throw new SignInError('address', 'That is not one plain e-mail address.');
      } else if (input.mailboxId !== undefined) {
        const mailbox = await deps.store.get(input.mailboxId);
        if (mailbox === null) throw new SignInError('gone', 'No such mailbox.');
        if (mailbox.kind !== input.provider) throw new SignInError('wrong-kind', 'That mailbox does not sign in there.');
        mailboxId = mailbox.id;
        address = mailbox.address;
        shared = mailbox.address !== mailbox.username.toLowerCase();
      } else {
        address = (input.address ?? '').trim().toLowerCase();
        if (address.length > 254 || !PLAIN_DOTTED.test(address)) throw new SignInError('address', 'That is not one plain e-mail address.');
        if ((await deps.store.byAddress(address)) !== null) throw new MailboxConflictError('That address is already connected.');
        shared = input.shared === true;
        if (shared && input.provider !== 'microsoft') throw new SignInError('not-shared', 'Only a Microsoft mailbox is read as shared.');
      }
      const state = randomBytes(32).toString('base64url');
      const { verifier, challenge } = pkcePair();
      const id = newId('mbs');
      const at = now();
      await db
        .insertInto('adminium_mailbox_sign_ins')
        .values({
          id,
          stateHash: hashOf(state),
          provider: input.provider,
          purpose,
          mailboxId,
          address,
          shared: writeBool(deps.meta, shared),
          verifierSealed: sealMailboxSecret(verifier, deps.secret),
          redirectUri: callback.uri,
          createdBy: by,
          outcome: null,
          outcomeAddress: null,
          outcomeMailbox: null,
          expiresAt: at + SIGN_IN_MS,
          createdAt: at,
        })
        .execute();
      return { id, authorizeUrl: authorizeUrlOf(held, deps.endpoints, { redirectUri: callback.uri, state, challenge, address, shared, purpose }) };
    },

    /** How a sign-in stands, for the person who started it only. */
    async status(id: string, by: string): Promise<SignInStatus | null> {
      const row = await db.selectFrom('adminium_mailbox_sign_ins').selectAll().where('id', '=', id).executeTakeFirst();
      if (row === undefined || row.createdBy !== by) return null;
      const outcome = (SIGN_IN_OUTCOMES as readonly string[]).includes(row.outcome ?? '') ? (row.outcome as SignInOutcome) : null;
      if (outcome === null) {
        const late = now() > Number(row.expiresAt);
        return { state: late ? 'ended' : 'waiting', outcome: late ? 'expired' : null, signedInAs: null, mailboxId: null, signInEndsAt: null };
      }
      const mailbox = row.outcomeMailbox === null ? null : await deps.store.get(row.outcomeMailbox);
      return { state: 'ended', outcome, signedInAs: row.outcomeAddress, mailboxId: row.outcomeMailbox, signInEndsAt: mailbox?.signInEndsAt ?? null };
    },

    /**
     * The provider's answer, from the callback. Spends the state once. Never
     * throws for the provider's sake: every end is an outcome.
     */
    async complete(input: { state: string | null; code: string | null; error: string | null }): Promise<{ outcome: SignInOutcome; mailboxId: string | null; purpose: SignInPurpose }> {
      if (input.state === null || input.state.length < 20 || input.state.length > 128) return { outcome: 'expired', mailboxId: null, purpose: 'read' };
      const stateHash = hashOf(input.state);
      const row = await db.selectFrom('adminium_mailbox_sign_ins').selectAll().where('stateHash', '=', stateHash).executeTakeFirst();
      if (row === undefined || !timingSafeEqual(Buffer.from(row.stateHash), Buffer.from(stateHash))) return { outcome: 'expired', mailboxId: null, purpose: 'read' };
      const purpose: SignInPurpose = row.purpose === 'send' ? 'send' : 'read';
      if (row.outcome !== null || now() > Number(row.expiresAt)) return { outcome: 'expired', mailboxId: null, purpose };
      // Spent here, once: a second return of the same answer finds it taken.
      const taken = await db.updateTable('adminium_mailbox_sign_ins').set({ outcome: 'working' }).where('id', '=', row.id).where('outcome', 'is', null).executeTakeFirst();
      if (Number(taken.numUpdatedRows) !== 1) return { outcome: 'expired', mailboxId: null, purpose };
      const provider = row.provider === 'google' ? 'google' : 'microsoft';
      const finish = async (outcome: SignInOutcome, extra: { address?: string | null; mailbox?: string | null } = {}) => ({ outcome: await end(row.id, outcome, extra), mailboxId: extra.mailbox ?? null, purpose });

      if (input.error !== null || input.code === null) return finish(input.error === 'access_denied' ? 'declined' : 'failed');
      const held = await app(provider);
      if (held === null) return finish('app-refused');
      const at = now();
      const deadline = at + CALL_DEADLINE_MS;
      const shared = row.shared === true || row.shared === 1;
      try {
        const answer = await exchangeCode(deps.fetch, held, deps.endpoints, { code: input.code, verifier: openMailboxSecret(row.verifierSealed, deps.secret), redirectUri: row.redirectUri, at, deadline });
        if (!grantCarries(provider, shared, answer.scope, purpose)) return finish('missing-permission');
        if (answer.refresh === null) return finish('failed');
        const who = await whoSignedIn(deps.fetch, held, deps.endpoints, answer, deadline, purpose);
        if (who === null) return finish('failed');
        const tokens: MailboxTokens = { v: 1, refresh: answer.refresh, access: answer.access, accessUntil: answer.accessUntil };

        if (purpose === 'send') {
          if (deps.onSendGrant === undefined) return finish('failed');
          await deps.onSendGrant({ provider, account: who.address, subject: who.subject, tokens, signInEndsAt: answer.signInEndsAt }, row.createdBy);
          await auditRepo(deps.meta)
            .append({ actorKind: 'user', actorId: row.createdBy, actorLabel: 'mail sign-in', category: 'settings', action: 'settings.email.signed-in', changes: { after: { provider, account: who.address } } })
            .catch(() => undefined);
          return finish('connected', { address: who.address });
        }

        if (row.mailboxId !== null) {
          const mailbox = await deps.store.get(row.mailboxId);
          if (mailbox === null) return finish('expired');
          if (mailbox.subject !== who.subject) return finish('another-account', { address: who.address });
          await deps.store.signedInAgain(mailbox.id, { sealedSecret: seal(tokens), username: who.address, signInEndsAt: answer.signInEndsAt }, now());
          await auditRepo(deps.meta)
            .append({ actorKind: 'user', actorId: row.createdBy, actorLabel: 'mailbox sign-in', category: 'settings', action: 'mail.mailbox.signed-in-again', changes: { after: { id: mailbox.id, address: mailbox.address, provider } } })
            .catch(() => undefined);
          return finish('signed-in-again', { address: who.address, mailbox: mailbox.id });
        }

        // The account must be the address named; a shared mailbox is the one exception, and it must open.
        const own = who.address === row.address;
        if (!own && !shared) return finish('other-account', { address: who.address });
        const reader = readerFor(provider, deps.fetch, deps.endpoints);
        const context: ApiContext = { shared: own ? null : row.address, deadline, token: async () => answer.access };
        try {
          await reader.open(context);
        } catch (error) {
          if (error instanceof ApiFailure && error.code === 'no-access') return finish('no-access', { address: who.address });
          throw error;
        }
        const cursor = await reader.start(context, now());
        let mailbox: MailboxRow;
        try {
          mailbox = await deps.store.create(
            {
              kind: provider,
              address: row.address,
              host: API_HOSTS[provider],
              port: 443,
              username: who.address,
              sealedSecret: seal(tokens),
              uidValidity: null,
              lastUid: null,
              uidNext: null,
              subject: who.subject,
              cursor,
              signInEndsAt: answer.signInEndsAt,
            },
            row.createdBy,
            now(),
          );
        } catch (error) {
          if (error instanceof MailboxConflictError) return finish('already-connected', { address: who.address });
          throw error;
        }
        await auditRepo(deps.meta)
          .append({ actorKind: 'user', actorId: row.createdBy, actorLabel: 'mailbox sign-in', category: 'settings', action: 'mail.mailbox.connected', changes: { after: { id: mailbox.id, address: mailbox.address, provider, shared: !own } } })
          .catch(() => undefined);
        return finish('connected', { address: who.address, mailbox: mailbox.id });
      } catch (error) {
        if (error instanceof ApiFailure) return finish(error.code === 'app-refused' ? 'app-refused' : 'failed');
        await end(row.id, 'failed');
        throw error;
      }
    },

    /** Sign-ins long ended. */
    async sweep(): Promise<number> {
      const result = await db.deleteFrom('adminium_mailbox_sign_ins').where('expiresAt', '<', now() - OUTCOME_KEPT_MS).executeTakeFirst();
      return Number(result.numDeletedRows);
    },
  };
}

export type MailboxSignIn = ReturnType<typeof createMailboxSignIn>;

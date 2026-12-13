// SPDX-License-Identifier: AGPL-3.0-only
/**
 * SIGNING IN TO A MICROSOFT OR GOOGLE MAILBOX: the owner's own app at the
 * provider, the permissions asked for, the sign-in page's address, the token
 * calls, and who signed in.
 *
 * ─── Read only, or send only ────────────────────────────────────────────────
 * A mailbox's sign-in asks only to read: Graph `Mail.Read` (`Mail.Read.Shared`
 * only for a shared mailbox) and Gmail `gmail.readonly`. A stolen token can't
 * send, move or delete. The server's own mail going out is a sign-in of its
 * own, asking only to send: Graph `Mail.Send`, Gmail `gmail.send`. Neither
 * token can do the other's work. A sign-in that comes back without the mail
 * permission (Google lets a person untick it) connects nothing.
 *
 * ─── Each owner's own app ───────────────────────────────────────────────────
 * Adminium registers no app at either provider and hosts nothing: the owner
 * registers one once, and pastes its ids here. The client secret is sealed and
 * never shown again.
 *
 * ─── The address the provider sends the browser back to ─────────────────────
 * Built only from `system.publicOrigin`, never from a request, so the owner
 * registers it once. It must be https on a name, or this computer
 * ({@link callbackOf}); otherwise the screen says why before anyone starts.
 */
import { createHash, randomBytes } from 'node:crypto';

import { isLoopbackHost } from '../../security/public-origin.js';
import { ApiFailure, errorOf, failureOf, jsonOf, MAILBOX_TENANT, type ApiFetch, type MailboxEndpoints } from './api-http.js';

export const MAILBOX_PROVIDERS = ['microsoft', 'google'] as const;
export type MailboxProvider = (typeof MAILBOX_PROVIDERS)[number];

/** Who signs in through a Microsoft app: work or school accounts, or personal Outlook.com accounts. Google's is `any`. */
export const MAILBOX_AUDIENCES = ['work', 'personal', 'any'] as const;
export type MailboxAudience = (typeof MAILBOX_AUDIENCES)[number];

/** The fixed path the provider sends the browser back to. Registered by hand at the provider: never change it. */
export const SIGN_IN_CALLBACK_PATH = '/api/v1/mailboxes/sign-in/callback';

/** The owner's app at a provider, its secret opened. Never leaves the server. */
export interface MailboxApp {
  provider: MailboxProvider;
  clientId: string;
  clientSecret: string;
  audience: MailboxAudience;
  tenant: string | null;
}

const GRAPH = 'https://graph.microsoft.com/';
const GMAIL_READONLY = 'https://www.googleapis.com/auth/gmail.readonly';
const GMAIL_SEND = 'https://www.googleapis.com/auth/gmail.send';

/** What a sign-in is for: reading a mailbox, or sending the server's own mail. */
export const SIGN_IN_PURPOSES = ['read', 'send'] as const;
export type SignInPurpose = (typeof SIGN_IN_PURPOSES)[number];

/** The one permission without which nothing is read, or sent. */
function mailScopeOf(provider: MailboxProvider, shared: boolean, purpose: SignInPurpose): string {
  if (purpose === 'send') return provider === 'google' ? GMAIL_SEND : `${GRAPH}Mail.Send`;
  return provider === 'google' ? GMAIL_READONLY : `${GRAPH}${shared ? 'Mail.Read.Shared' : 'Mail.Read'}`;
}

/** The permissions a sign-in asks for. */
export function scopesFor(provider: MailboxProvider, shared: boolean, purpose: SignInPurpose = 'read'): string[] {
  if (provider === 'google') return ['openid', 'email', mailScopeOf(provider, shared, purpose)];
  return ['openid', 'offline_access', `${GRAPH}User.Read`, mailScopeOf(provider, shared, purpose)];
}

/** A scope as a provider may echo it: lower case, and the last part of a full address. */
function scopeWord(scope: string): string {
  const lower = scope.toLowerCase();
  return lower.slice(lower.lastIndexOf('/') + 1);
}

/** Whether a grant carries the mail permission. A reply that names no scopes means "what was asked" (RFC 6749). */
export function grantCarries(provider: MailboxProvider, shared: boolean, granted: string | null, purpose: SignInPurpose = 'read'): boolean {
  if (granted === null) return true;
  const words = new Set(granted.split(/\s+/).filter(Boolean).map(scopeWord));
  return words.has(scopeWord(mailScopeOf(provider, shared, purpose)));
}

/** The Microsoft directory a sign-in goes through. */
function authorityOf(app: Pick<MailboxApp, 'audience' | 'tenant'>): string {
  if (app.audience === 'personal') return 'consumers';
  const tenant = app.tenant ?? 'organizations';
  if (!MAILBOX_TENANT.test(tenant)) throw new ApiFailure('sign-in', 'app-refused', 'The directory (tenant) is not one.');
  return tenant;
}

export function tokenUrlOf(app: Pick<MailboxApp, 'provider' | 'audience' | 'tenant'>, endpoints: MailboxEndpoints): string {
  return app.provider === 'google' ? `${endpoints.googleToken}/token` : `${endpoints.microsoftLogin}/${authorityOf(app)}/oauth2/v2.0/token`;
}

/** A PKCE pair (RFC 7636, S256). */
export function pkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(48).toString('base64url');
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
}

/** The provider's sign-in page, for one sign-in. */
export function authorizeUrlOf(
  app: MailboxApp,
  endpoints: MailboxEndpoints,
  input: { redirectUri: string; state: string; challenge: string; address: string; shared: boolean; purpose?: SignInPurpose | undefined },
): string {
  const params = new URLSearchParams({
    client_id: app.clientId,
    response_type: 'code',
    redirect_uri: input.redirectUri,
    scope: scopesFor(app.provider, input.shared, input.purpose ?? 'read').join(' '),
    state: input.state,
    code_challenge: input.challenge,
    code_challenge_method: 'S256',
  });
  if (app.provider === 'google') {
    // A refresh token comes only with an offline grant asked for again each time.
    params.set('access_type', 'offline');
    params.set('prompt', 'consent');
    params.set('login_hint', input.address);
    return `${endpoints.googleAuth}/o/oauth2/v2/auth?${params.toString()}`;
  }
  params.set('response_mode', 'query');
  params.set('prompt', 'select_account');
  // For a shared mailbox the person signs in as themselves, not as the mailbox.
  if (!input.shared) params.set('login_hint', input.address);
  return `${endpoints.microsoftLogin}/${authorityOf(app)}/oauth2/v2.0/authorize?${params.toString()}`;
}

/** What a mailbox keeps of a sign-in: sealed, as one value. */
export interface MailboxTokens {
  v: 1;
  refresh: string;
  access: string | null;
  /** Epoch ms after which `access` is not used. */
  accessUntil: number;
}

export function tokensOf(opened: string): MailboxTokens | null {
  try {
    const value = JSON.parse(opened) as Partial<MailboxTokens> | null;
    if (value === null || value.v !== 1 || typeof value.refresh !== 'string' || value.refresh.length === 0) return null;
    return { v: 1, refresh: value.refresh, access: typeof value.access === 'string' ? value.access : null, accessUntil: typeof value.accessUntil === 'number' ? value.accessUntil : 0 };
  } catch {
    return null;
  }
}

export interface TokenAnswer {
  access: string;
  /** Epoch ms. */
  accessUntil: number;
  refresh: string | null;
  scope: string | null;
  idToken: string | null;
  /** When the provider ends the sign-in by itself (Google, for an app still in testing). */
  signInEndsAt: number | null;
}

/** An access token is renewed this long before it ends. */
const EARLY_MS = 2 * 60_000;
const TOKEN_LIMIT = 64 * 1024;

async function tokenCall(fetchApi: ApiFetch, app: MailboxApp, endpoints: MailboxEndpoints, form: Record<string, string>, at: number, deadline: number): Promise<TokenAnswer> {
  const response = await fetchApi(tokenUrlOf(app, endpoints), { method: 'POST', form: { client_id: app.clientId, client_secret: app.clientSecret, ...form }, limit: TOKEN_LIMIT, deadline, step: 'sign-in' });
  if (response.status !== 200) {
    const { word, detail } = errorOf(response);
    if (word === 'invalid_grant') throw new ApiFailure('sign-in', 'signed-out', detail);
    if (word === 'invalid_client' || word === 'unauthorized_client') throw new ApiFailure('sign-in', 'app-refused', detail);
    if (response.status === 429) throw new ApiFailure('sign-in', 'rate-limited', detail);
    throw new ApiFailure('sign-in', 'provider-error', detail ?? word ?? `HTTP ${response.status}`);
  }
  const json = jsonOf(response);
  const access = json?.['access_token'];
  if (json === null || typeof access !== 'string' || access.length === 0) throw new ApiFailure('sign-in', 'provider-error', 'The answer carries no access token.');
  const expires = Number(json['expires_in']);
  const refreshEnds = Number(json['refresh_token_expires_in']);
  return {
    access,
    accessUntil: at + (Number.isFinite(expires) && expires > 0 ? expires * 1000 : 3_600_000) - EARLY_MS,
    refresh: typeof json['refresh_token'] === 'string' && json['refresh_token'].length > 0 ? json['refresh_token'] : null,
    scope: typeof json['scope'] === 'string' ? json['scope'] : null,
    idToken: typeof json['id_token'] === 'string' ? json['id_token'] : null,
    signInEndsAt: Number.isFinite(refreshEnds) && refreshEnds > 0 ? at + refreshEnds * 1000 : null,
  };
}

export function exchangeCode(
  fetchApi: ApiFetch,
  app: MailboxApp,
  endpoints: MailboxEndpoints,
  input: { code: string; verifier: string; redirectUri: string; at: number; deadline: number },
): Promise<TokenAnswer> {
  return tokenCall(fetchApi, app, endpoints, { grant_type: 'authorization_code', code: input.code, code_verifier: input.verifier, redirect_uri: input.redirectUri }, input.at, input.deadline);
}

export function refreshTokens(fetchApi: ApiFetch, app: MailboxApp, endpoints: MailboxEndpoints, refresh: string, at: number, deadline: number): Promise<TokenAnswer> {
  return tokenCall(fetchApi, app, endpoints, { grant_type: 'refresh_token', refresh_token: refresh }, at, deadline);
}

/** The claims of an ID token. It comes straight from the token endpoint over TLS, so its signature is not what protects it. */
function claimsOf(idToken: string): Record<string, unknown> | null {
  const part = idToken.split('.')[1];
  if (part === undefined) return null;
  try {
    const claims: unknown = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    return typeof claims === 'object' && claims !== null && !Array.isArray(claims) ? (claims as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Who signed in: the provider's stable id for the account, and its address. */
export interface SignedIn {
  subject: string;
  address: string;
}

const plainAddress = (value: unknown): string | null => (typeof value === 'string' && value.includes('@') && value.length <= 254 ? value.trim().toLowerCase() : null);

/**
 * Who signed in, asked of the provider with the new access token. Null when
 * the answer does not say. A Google grant to send cannot read the Gmail
 * profile, so the address is the ID token's, and only when Google says it is
 * verified.
 */
export async function whoSignedIn(fetchApi: ApiFetch, app: MailboxApp, endpoints: MailboxEndpoints, answer: TokenAnswer, deadline: number, purpose: SignInPurpose = 'read'): Promise<SignedIn | null> {
  if (app.provider === 'microsoft') {
    const response = await fetchApi(`${endpoints.graph}/v1.0/me?$select=id,mail,userPrincipalName`, { method: 'GET', headers: { authorization: `Bearer ${answer.access}` }, limit: TOKEN_LIMIT, deadline, step: 'sign-in' });
    if (response.status !== 200) throw failureOf(response, 'sign-in');
    const json = jsonOf(response);
    const subject = json?.['id'];
    const address = plainAddress(json?.['mail']) ?? plainAddress(json?.['userPrincipalName']);
    return typeof subject === 'string' && subject.length > 0 && subject.length <= 255 && address !== null ? { subject, address } : null;
  }
  // Google: the stable id from the ID token, made for this app; the address from Gmail itself.
  const claims = answer.idToken === null ? null : claimsOf(answer.idToken);
  const audience = claims?.['aud'];
  if (claims === null || !(audience === app.clientId || (Array.isArray(audience) && audience.includes(app.clientId)))) return null;
  const subject = claims['sub'];
  if (typeof subject !== 'string' || subject.length === 0 || subject.length > 255) return null;
  if (purpose === 'send') {
    const address = claims['email_verified'] === true || claims['email_verified'] === 'true' ? plainAddress(claims['email']) : null;
    return address === null ? null : { subject, address };
  }
  const response = await fetchApi(`${endpoints.gmail}/gmail/v1/users/me/profile`, { method: 'GET', headers: { authorization: `Bearer ${answer.access}` }, limit: TOKEN_LIMIT, deadline, step: 'sign-in' });
  if (response.status !== 200) throw failureOf(response, 'sign-in');
  const address = plainAddress(jsonOf(response)?.['emailAddress']);
  return address === null ? null : { subject, address };
}

/** Why the provider could not send a browser back to this server. */
export type CallbackProblem =
  /** No public address is set or learned yet. */
  | 'not-set'
  /** `http://` on something other than this computer: the providers want https. */
  | 'not-https'
  /** A raw IP address: the providers want a name. */
  | 'raw-ip'
  /** A name only the local network knows (`.local`, no dot): Google wants a public one. */
  | 'local-name';

export interface CallbackView {
  /** The address to register at the provider; null when there is no public address. */
  uri: string | null;
  /** Per provider: null when it can work, or why not. */
  problems: Record<MailboxProvider, CallbackProblem | null>;
}

const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;

/** The address to register, and whether each provider takes it. Localhost is exempt at both. */
export function callbackOf(publicOrigin: string | null): CallbackView {
  if (publicOrigin === null) return { uri: null, problems: { microsoft: 'not-set', google: 'not-set' } };
  let url: URL;
  try {
    url = new URL(publicOrigin);
  } catch {
    return { uri: null, problems: { microsoft: 'not-set', google: 'not-set' } };
  }
  const uri = `${url.origin}${SIGN_IN_CALLBACK_PATH}`;
  if (isLoopbackHost(url.hostname)) return { uri, problems: { microsoft: null, google: null } };
  if (url.protocol !== 'https:') return { uri, problems: { microsoft: 'not-https', google: 'not-https' } };
  const host = url.hostname;
  if (IPV4.test(host) || host.startsWith('[')) return { uri, problems: { microsoft: 'raw-ip', google: 'raw-ip' } };
  const local = !host.includes('.') || host.endsWith('.local') || host.endsWith('.lan') || host.endsWith('.home.arpa') || host.endsWith('.internal');
  return { uri, problems: { microsoft: null, google: local ? 'local-name' : null } };
}

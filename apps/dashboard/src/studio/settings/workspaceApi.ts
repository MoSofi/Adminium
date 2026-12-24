// SPDX-License-Identifier: MIT
/**
 * Workspace-settings API client — mirrors the Zod reply schemas in
 * `apps/server/src/routes/settings/schema.ts` (copied-mirror convention from
 * app/bootstrap.ts: change both together).
 */
import type { TrialRelayView } from './TrialEmailPanel.js';
import { queryOptions } from '@tanstack/react-query';

import { api } from '../../app/api.js';
import type { SettingLock } from '../../settings/SetByOperator.js';

/** The fields an admin TYPES — exactly what `PUT /settings/branding` takes. */
export interface WorkspaceBrandingInput {
  appName: string;
  showVersion: boolean;
}

/** What the form READS back: the typed fields plus the resolved logo. */
export interface WorkspaceBranding extends WorkspaceBrandingInput {
  logoUrl: string | null;
}

export interface WorkspaceSettingsData {
  branding: WorkspaceBranding;
}

export const WORKSPACE_SETTINGS_QUERY_KEY = ['settings', 'workspace'] as const;

export function workspaceSettingsQuery() {
  return queryOptions({
    queryKey: WORKSPACE_SETTINGS_QUERY_KEY,
    queryFn: async () =>
      (await api.get<{ data: WorkspaceSettingsData }>('/api/v1/settings/workspace')).data,
  });
}

export async function putWorkspaceBranding(
  body: WorkspaceBrandingInput,
): Promise<WorkspaceSettingsData> {
  return (await api.put<{ data: WorkspaceSettingsData }>('/api/v1/settings/branding', body)).data;
}

// --- security (auth.*) ----------------------------------------------------------

/**
 * `GET|PUT /settings/security` — the enforced `auth.*` policy. Symmetric, like
 * branding: the GET returns exactly what the PUT takes, so the form binds the
 * reply directly.
 *
 * `auth.allowSignup` is absent on purpose and not an oversight: the route does
 * not accept it (there is no self-signup path to gate), so a fourth field here
 * would be a control that saves nothing.
 */
export interface SecuritySettings {
  sessionTtlHours: number;
  require2fa: boolean;
  passwordMinLength: number;
  /** Whether pages that say so open again without a signal. Absent from an older server. */
  offlinePages?: boolean;
}

export const SECURITY_SETTINGS_QUERY_KEY = ['settings', 'security'] as const;

export function securitySettingsQuery() {
  return queryOptions({
    queryKey: SECURITY_SETTINGS_QUERY_KEY,
    queryFn: async () =>
      (await api.get<{ data: SecuritySettings }>('/api/v1/settings/security')).data,
  });
}

export async function putSecuritySettings(body: SecuritySettings): Promise<SecuritySettings> {
  return (await api.put<{ data: SecuritySettings }>('/api/v1/settings/security', body)).data;
}

// --- email / SMTP (email.smtp) --------------------------------------------------

/**
 * `GET|PUT /settings/email` — the transport password resets, user invites, the
 * notification `email` channel and scheduled reports all dial. The ONE
 * asymmetric pair in this file: the GET never returns a password in any form
 * (not masked, not a last-4), so the read shape and the write shape are
 * different types rather than one reused interface.
 */
export interface EmailSettings {
  /** `email.smtp` is set. The other fields are null exactly when this is false. */
  configured: boolean;
  host: string | null;
  port: number | null;
  user: string | null;
  from: string | null;
  secure: boolean | null;
  /**
   * The configured From addresses a document may choose beyond `from`.
   * `from` is the implicit first sender and is not repeated here.
   */
  senders: EmailSender[];
  /** `email.maxAttachmentBytes`. */
  maxAttachmentBytes: number;
  /**
   * `system.publicOrigin`: the address links in email open, or `null` while
   * the server has not learned it (apps/server/src/security/public-origin.ts).
   */
  publicOrigin: string | null;
  /**
   * What the server's operator set on this section: `publicOrigin` read-only
   * while the environment decides it. Absent from a server older than the lock.
   */
  locks?: { publicOrigin: SettingLock; smtp?: SettingLock };
  /**
   * On a trial: the operator's mail service, shown read-only in place of the
   * mail server fields (`TrialEmailPanel`). Null or absent on any other server.
   */
  relay?: TrialRelayView | null;
  /**
   * Mail goes out through a Microsoft or Google sign-in instead of a password:
   * who signed in, and why it stopped, if it did. Null or absent otherwise.
   */
  signIn?: EmailSignInView | null;
  /** The providers whose app is saved under Settings → Mailboxes. Absent from an older server. */
  signInApps?: ('microsoft' | 'google')[];
}

/** The sign-in mail goes out through. Never a token. */
export interface EmailSignInView {
  provider: 'microsoft' | 'google';
  account: string;
  /** When the provider ends it by itself (Google, an app still in testing). */
  signInEndsAt: number | null;
  error: 'signed-out' | 'app-refused' | 'no-access' | null;
  errorAt: number | null;
}

/** Starts a sign-in that this server's mail goes out through: the provider's page to open. */
export async function startEmailSignIn(body: { provider: 'microsoft' | 'google'; address?: string }): Promise<{ id: string; authorizeUrl: string }> {
  return (await api.post<{ data: { id: string; authorizeUrl: string } }>('/api/v1/settings/email/sign-in', body)).data;
}

export interface EmailSignInStatus {
  state: 'waiting' | 'ended';
  outcome: string | null;
  signedInAs: string | null;
}

export async function emailSignInStatus(id: string): Promise<EmailSignInStatus> {
  return (await api.get<{ data: EmailSignInStatus }>(`/api/v1/settings/email/sign-in/${encodeURIComponent(id)}`)).data;
}

export interface EmailSender {
  name: string;
  address: string;
}

/**
 * What `PUT /settings/email` takes as `{ smtp }`. `pass` is OPTIONAL and that
 * is the feature: absent keeps the stored password, so changing a port does not
 * make an admin retype a production secret; an empty string clears it.
 */
export interface EmailSettingsInput {
  host: string;
  port: number;
  user: string;
  pass?: string;
  from: string;
  secure: boolean;
}

export const EMAIL_SETTINGS_QUERY_KEY = ['settings', 'email'] as const;

export function emailSettingsQuery() {
  return queryOptions({
    queryKey: EMAIL_SETTINGS_QUERY_KEY,
    queryFn: async () => (await api.get<{ data: EmailSettings }>('/api/v1/settings/email')).data,
  });
}

/**
 * `PUT /settings/email`. Every key is optional and absent means untouched, so
 * the senders card can save on its own; `smtp: null` clears the transport —
 * the route's own way of spelling "no relay".
 */
export interface EmailSettingsPutBody {
  smtp?: EmailSettingsInput | null;
  senders?: EmailSender[];
  maxAttachmentBytes?: number;
  /** `null` clears it; the server then learns it again from the next settings admin who signs in or saves. */
  publicOrigin?: string | null;
}

export async function putEmailSettings(body: EmailSettingsPutBody): Promise<EmailSettings> {
  return (await api.put<{ data: EmailSettings }>('/api/v1/settings/email', body)).data;
}

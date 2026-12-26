// SPDX-License-Identifier: MIT
/**
 * Zod schemas for the global-defaults settings resource: the four preference
 * axes with the same enums the meta json-payloads use, plus per-axis
 * adoption counts (`following` = users whose override is NULL for that
 * axis).
 */
import { z } from 'zod';
import { accentSchema, densitySchema, localeSchema, MEDIA_PLAYER_KEYS, themeSchema } from '@adminium/meta';

import { PUBLIC_ORIGIN_MAX_LENGTH, normalizePublicOrigin } from '../../security/public-origin.js';
import { settingLockSchema } from '../../trial/operator-lock.js';

/** PUT body — a full-object write, never a partial patch. */
/** How the menu shows workspaces, for everyone: one at a time, or all in one menu. */
export const workspaceViewSchema = z.enum(['one', 'all']);

export const settingsDefaultsPutBody = z.object({
  theme: themeSchema,
  accent: accentSchema,
  density: densitySchema,
  locale: localeSchema,
  /** Absent: left as it is (a client from before workspaces sends four axes). */
  workspaceView: workspaceViewSchema.optional(),
});
export type SettingsDefaultsPutBody = z.infer<typeof settingsDefaultsPutBody>;

const adoptionView = z.object({
  totalUsers: z.number().int().min(0),
  following: z.object({
    theme: z.number().int().min(0),
    accent: z.number().int().min(0),
    density: z.number().int().min(0),
    locale: z.number().int().min(0),
  }),
});

export const settingsDefaultsReply = z.object({
  data: z.object({
    theme: themeSchema,
    accent: accentSchema,
    density: densitySchema,
    locale: localeSchema,
    workspaceView: workspaceViewSchema,
    adoption: adoptionView,
  }),
});
export type SettingsDefaultsReply = z.infer<typeof settingsDefaultsReply>;

// --- workspace identity (sectioned puts) -----------------------
// Bounds mirror the settings-registry Zod defs — the
// repo re-validates on write, so these fail fast with a 422 instead of a 500.
//
// `auth.allowSignup` is still NOT exposed: nothing reads it (there is no
// self-signup route to gate), so a toggle for it would persist inert config
// and present a dead security control in the UI. It returns when a signup
// path enforces it. The other three `auth.*` keys are exposed below, because
// enforcement for each landed with this surface.

/**
 * `PUT /settings/branding` — the workspace identity fields an admin TYPES
 * (registry `branding.appName` + `branding.showVersion`). The logo is not
 * here: bytes travel over `POST /branding/logo` (routes/branding), and a
 * JSON section-put that silently ignored a file would be the worse contract.
 */
export const settingsBrandingPutBody = z.object({
  appName: z.string().min(1).max(60),
  showVersion: z.boolean(),
});
export type SettingsBrandingPutBody = z.infer<typeof settingsBrandingPutBody>;

/**
 * What the settings screen READS back — the typed fields plus the resolved
 * logo. `logoUrl` is a URL rather than the raw `branding.logoFileId` because
 * no client should have to know how a file id becomes bytes; it carries the
 * id as a query stamp so a replaced logo busts the browser cache.
 */
export const settingsBrandingView = settingsBrandingPutBody.extend({
  logoUrl: z.string().nullable(),
});
export type SettingsBrandingView = z.infer<typeof settingsBrandingView>;

export const settingsWorkspaceReply = z.object({
  data: z.object({
    branding: settingsBrandingView,
  }),
});
export type SettingsWorkspaceReply = z.infer<typeof settingsWorkspaceReply>;

// --- security (auth.*) ----------------------------------------------------------
// Exposed only now, and only these, because each one is read by a live
// auth path — the rule the `auth.allowSignup` note above still applies:
//   sessionTtlHours   → auth/sessions.ts createSession, on every mint;
//   passwordMinLength → the reset and change handlers, on every password write
//                       (setup/service.ts already enforced it at first run);
//   require2fa        → login/session flag an account with no TOTP into the
//                       enroll flow, and 2fa/disable refuses while it is on;
//   offlinePages      → offline/switch.ts, on every config, list and worker.
// Bounds mirror the registry defs, same as the branding section.

/** `PUT /settings/security` — the enforced `auth.*` policy (full write). */
export const settingsSecurityPutBody = z.object({
  sessionTtlHours: z.number().int().min(1).max(8760),
  require2fa: z.boolean(),
  passwordMinLength: z.number().int().min(8).max(128),
  /** Whether pages that say so open again without a signal (`offline.pages`). Left out: as it is. */
  offlinePages: z.boolean().optional(),
});
export type SettingsSecurityPutBody = z.infer<typeof settingsSecurityPutBody>;

export const settingsSecurityReply = z.object({ data: settingsSecurityPutBody.required() });
export type SettingsSecurityReply = z.infer<typeof settingsSecurityReply>;

// --- telemetry + update check (`settingsTelemetryPutBody`) ----
// Both are OFF by default in the registry and are first asked on the first-run
// consent screen; this section is how they are revisited later. Exposed under
// the same rule as every other section here — both are enforced today:
// `telemetry.enabled` gates ../../telemetry/service.ts and
// `updates.checkEnabled` gates ../../telemetry/update-check.ts, each of which
// returns before touching the network when its key is false.

/** `PUT /settings/telemetry` — the two outbound-call consents (full write). */
export const settingsTelemetryPutBody = z.object({
  telemetry: z.boolean(),
  updateCheck: z.boolean(),
});
export type SettingsTelemetryPutBody = z.infer<typeof settingsTelemetryPutBody>;

export const settingsTelemetryReply = z.object({
  data: z.object({
    /** What is in force: the value a lock holds while it holds (`trial/operator-lock.ts`). */
    telemetry: z.boolean(),
    updateCheck: z.boolean(),
    /** "Set by the operator": whether each can be changed here, and why not (trial mode locks both off). */
    locks: z.object({ telemetry: settingLockSchema, updateCheck: settingLockSchema }),
  }),
});
export type SettingsTelemetryReply = z.infer<typeof settingsTelemetryReply>;

// --- maps -------------------------------------------------------------------
// The two switches, and the two servers' addresses as the environment set
// them. The addresses are shown and never written here: the map server's
// origin goes into every staff browser's content security policy, and an
// address a settings admin could type would be a door for all of them.

/** `PUT /settings/maps`: either switch, or both. */
export const settingsMapsPutBody = z
  .object({
    enabled: z.boolean().optional(),
    routing: z.boolean().optional(),
  })
  .strict();
export type SettingsMapsPutBody = z.infer<typeof settingsMapsPutBody>;

export const settingsMapsReply = z.object({
  data: z.object({
    /** The "show maps" switch. On until somebody says no. */
    enabled: z.boolean(),
    /** The "routes along roads" switch. Off until somebody says yes. */
    routing: z.boolean(),
    /** `ADMINIUM_MAP_SERVER`; null when it is `off`. */
    mapServer: z.string().nullable(),
    /** The operator switched maps off for this install: the switch above does nothing. */
    mapServerOff: z.boolean(),
    /** `ADMINIUM_ROUTING_SERVER`; null when it is `off` or outside calls are off. */
    routingServer: z.string().nullable(),
    /** The operator switched the routing server off (or every outside call, `ADMINIUM_NETWORK_FEATURES=off`). */
    routingServerOff: z.boolean(),
    /** `desktop` shows no outside map whatever the switches say. */
    runtime: z.enum(['self-host', 'desktop']),
  }),
});
export type SettingsMapsReply = z.infer<typeof settingsMapsReply>;

/**
 * The video players a customer page may embed (plan 92, LA3): names from
 * Adminium's fixed list, each standing for its player's own frame origins
 * (`public-api/media-players.ts`). A name off the list is refused.
 */
export const settingsMediaPutBody = z.object({ players: z.array(z.enum(MEDIA_PLAYER_KEYS)).max(MEDIA_PLAYER_KEYS.length) }).strict();
export type SettingsMediaPutBody = z.infer<typeof settingsMediaPutBody>;

export const settingsMediaReply = z.object({
  data: z.object({
    /** The players switched on. */
    players: z.array(z.enum(MEDIA_PLAYER_KEYS)),
    /** Every player Adminium knows, with the origins it adds to a customer page's `frame-src`. */
    known: z.array(z.object({ key: z.enum(MEDIA_PLAYER_KEYS), origins: z.array(z.string()) })),
  }),
});
export type SettingsMediaReply = z.infer<typeof settingsMediaReply>;

// --- email / SMTP (sectioned puts) --------------------------------------
// The first settings section whose stored value is a SECRET, so it is also the
// first that cannot be a symmetric read/write pair. Everything else here reads
// back exactly what it accepts; a password must never be readable, so the GET
// answers the only question a form actually needs — is one set? — and the PUT
// takes a plaintext `pass` that `email/config.ts`'s key encrypts before it ever
// reaches a row.
//
// Bounds mirror `smtpSchema` in the settings registry,
// which re-validates on write, so a bad value fails as a 422 here rather than a
// 500 out of the repo.

/** Longest hostname the DNS wire format can express. */
const SMTP_HOST_MAX = 255;
/** RFC 5321 caps an addressable path at 256 octets; the display-name form is longer. */
const SMTP_FROM_MAX = 320;
const SMTP_USER_MAX = 320;
const SMTP_PASS_MAX = 512;

/**
 * CR and LF are refused everywhere in this section. SMTP is line-oriented, so a
 * newline inside a configured value is not a typo — it is how a second header
 * or a second command gets appended to one Adminium wrote.
 */
const noControlChars = (value: string): boolean => {
  // Written as a scan rather than a regex: a character class of literal control
  // characters is unreadable in source and trips `no-control-regex` for exactly
  // the reason it usually should — this is the rare case where they ARE the
  // subject.
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 0x20 || code === 0x7f) return false;
  }
  return true;
};
const CONTROL_CHAR_MESSAGE = 'must not contain line breaks or control characters';

/**
 * `PUT /settings/email` body.
 *
 * WRAPPED IN `smtp` rather than being a bare nullable object, because clearing
 * the configuration has to be expressible: a JSON body of literal `null` is a
 * shape no other route here uses and that reads as "empty body" at every layer
 * between the client and the handler. `{"smtp": null}` says it out loud.
 *
 * `pass` is OPTIONAL AND THAT IS THE FEATURE. Without it, changing the port
 * would force the admin to retype the password — which is exactly how a
 * production SMTP password ends up in someone's notes app so it can be pasted
 * back. Absent ⇒ keep the stored one; empty string ⇒ clear it.
 */
/** One configured From address beyond `email.smtp.from`. */
export const settingsEmailSender = z.object({
  name: z.string().max(120).refine(noControlChars, CONTROL_CHAR_MESSAGE),
  address: z
    .string()
    .trim()
    .min(3)
    .max(SMTP_FROM_MAX)
    .refine(noControlChars, CONTROL_CHAR_MESSAGE)
    .refine((value) => value.includes('@'), 'must be an email address'),
});
export type SettingsEmailSender = z.infer<typeof settingsEmailSender>;

/** `email.maxAttachmentBytes` bounds — the registry's own (256 KiB … 50 MiB). */
export const ATTACHMENT_CAP_MIN = 262_144;
export const ATTACHMENT_CAP_MAX = 52_428_800;

export const settingsEmailPutBody = z.object({
  /**
   * Absent = the transport is untouched; `null` clears it (made this
   * optional so the senders and the cap can be saved on their own).
   */
  senders: z.array(settingsEmailSender).max(50).optional(),
  maxAttachmentBytes: z.number().int().min(ATTACHMENT_CAP_MIN).max(ATTACHMENT_CAP_MAX).optional(),
  /**
   * `system.publicOrigin`: where links in email point. Absent = untouched;
   * `null` clears it, and the server then learns it again from the next
   * settings admin's browser (security/public-origin.ts). Normalized before
   * it is stored, so `HTTPS://Admin.Example.com/` saves as
   * `https://admin.example.com`.
   */
  publicOrigin: z
    .string()
    .max(PUBLIC_ORIGIN_MAX_LENGTH)
    .refine(
      (value) => normalizePublicOrigin(value) !== null,
      'must be an http(s) address with no path, such as https://admin.example.com',
    )
    .nullable()
    .optional(),
  smtp: z
    .object({
      host: z.string().min(1).max(SMTP_HOST_MAX).refine(noControlChars, CONTROL_CHAR_MESSAGE),
      port: z.number().int().min(1).max(65535),
      /** Empty = an unauthenticated relay (a local postfix / MailHog). */
      user: z.string().max(SMTP_USER_MAX).refine(noControlChars, CONTROL_CHAR_MESSAGE),
      /** Omit to keep the stored password. */
      pass: z.string().max(SMTP_PASS_MAX).refine(noControlChars, CONTROL_CHAR_MESSAGE).optional(),
      /** `addr@example.com` or `Name <addr@example.com>`. */
      from: z
        .string()
        .min(3)
        .max(SMTP_FROM_MAX)
        .refine(noControlChars, CONTROL_CHAR_MESSAGE)
        .refine((value) => value.includes('@'), 'must be an email address'),
      /** true = implicit TLS (465); false = STARTTLS on a cleartext port (587). */
      secure: z.boolean(),
    })
    .nullable()
    .optional(),
});
export type SettingsEmailPutBody = z.infer<typeof settingsEmailPutBody>;

/**
 * What both verbs return. `configured` is the same question `smtpConfigured` on
 * `/system/info` answers (is `email.smtp` set?) — and the other fields are null
 * in exactly that case, so a form can bind them without inventing placeholder
 * values it would then save back.
 *
 * There is no password field, in any form: not the value, not a masked copy,
 * not a last-4. A last-4 is defensible for an API key a human reads off a
 * provider dashboard (`llm.apiKey` does it); for a password a human CHOSE it is
 * four characters of a secret they may well have reused elsewhere.
 */
export const settingsEmailView = z.object({
  configured: z.boolean(),
  host: z.string().nullable(),
  port: z.number().int().nullable(),
  user: z.string().nullable(),
  from: z.string().nullable(),
  secure: z.boolean().nullable(),
  /**
   * The configured From addresses a document may choose. `from` above is the
   * implicit first sender and is NOT repeated here — the client shows it as
   * the row that cannot be removed.
   */
  senders: z.array(settingsEmailSender),
  /** `email.maxAttachmentBytes`. */
  maxAttachmentBytes: z.number().int(),
  /**
   * `system.publicOrigin`, or `null` while it is not known yet. Links in email
   * then use the address each request arrived on.
   */
  publicOrigin: z.string().nullable(),
  /**
   * What the operator has set on this section: `publicOrigin` is locked while
   * `ADMINIUM_PUBLIC_ORIGIN` or `ADMINIUM_OPERATOR_DOMAINS` decides it
   * (`trial/operator-hosts.ts`), and then a save that changes it is refused.
   */
  locks: z.object({ publicOrigin: settingLockSchema, smtp: settingLockSchema }),
  /**
   * Mail goes out through a Microsoft or Google sign-in instead of an SMTP
   * password: who signed in, when the provider ends it by itself, and why it
   * stopped, if it did. Null when mail goes out with a password, or not at all.
   */
  signIn: z
    .object({
      provider: z.enum(['microsoft', 'google']),
      account: z.string(),
      signInEndsAt: z.number().int().nullable(),
      error: z.enum(['signed-out', 'app-refused', 'no-access']).nullable(),
      errorAt: z.number().int().nullable(),
    })
    .nullable(),
  /** The providers whose app is saved under Settings → Mailboxes: a sign-in to send goes through the same app. */
  signInApps: z.array(z.enum(['microsoft', 'google'])),
  /**
   * On a trial: the operator's mail relay as this card shows it in place of
   * the mail server fields (`email/trial-relay.ts`). On another server whose
   * operator set a mail server (`ADMINIUM_OPERATOR_SMTP_URL`), that server
   * while it is in use, above the mail server fields: until the installation
   * saves its own. Null otherwise.
   */
  relay: z
    .object({
      /** `trial`: the only way mail goes. `operator`: the operator's server, used until the installation saves its own (no cap then). */
      kind: z.enum(['trial', 'operator']),
      /** The From header a mail queued now carries; null when the operator set no relay. */
      from: z.string().nullable(),
      /** Where replies go by default: the first Super Admin's address. */
      replyTo: z.string().nullable(),
      caps: z.object({ perDay: z.number().int(), perHour: z.number().int(), recipientsPerDay: z.number().int() }),
      /** User mail taking today's (UTC) and this hour's room. */
      today: z.number().int(),
      thisHour: z.number().int(),
      /** Different people written to today. */
      people: z.number().int(),
      /** User mail waiting for a later hour or day. */
      waiting: z.number().int(),
      /** The cap a new user mail would wait for now; null when it would go at once. */
      limit: z.enum(['day', 'hour', 'recipients', 'bounces', 'system']).nullable(),
      /** When the first waiting mail goes out (ms). */
      nextAt: z.number().int().nullable(),
    })
    .nullable(),
});
export type SettingsEmailView = z.infer<typeof settingsEmailView>;

/** `GET /settings/email/waiting`: user mail a trial's caps hold for later, soonest first (empty on any other server). */
export const settingsEmailWaitingReply = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      to: z.string(),
      subject: z.string(),
      queuedAt: z.number().int(),
      goesOutAt: z.number().int(),
    }),
  ),
});
export type SettingsEmailWaitingReply = z.infer<typeof settingsEmailWaitingReply>;

export const settingsEmailReply = z.object({ data: settingsEmailView });
export type SettingsEmailReply = z.infer<typeof settingsEmailReply>;

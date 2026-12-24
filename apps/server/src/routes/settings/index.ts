// SPDX-License-Identifier: MIT
/**
 * Global-defaults settings routes:
 *
 *   GET /api/v1/settings/defaults — the four workspace default axes plus
 *     per-axis adoption counts (`following` = users with a NULL override,
 *     i.e. users who will see a change to that default immediately).
 *   PUT /api/v1/settings/defaults — full-object write. Audit-logged
 *     (category `settings`) and broadcast as `settings.defaults.updated` on
 *     the `config-changed` realtime channel so signed-in users following
 *     defaults re-resolve live without a reload.
 *
 * Both guarded by `system:settings:manage` (Super Admin built-in role).
 * Factory plugin registered by composition, like the sibling resources —
 * see apps/server/scripts/demo-v01.mjs.
 */
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { MEDIA_PLAYER_KEYS, settingsRepo, type MetaDb, type SettingValue } from '@adminium/meta';
import { MEDIA_PLAYER_ORIGINS } from '../../public-api/media-players.js';

import { audited } from '../../audit/coverage.js';
import { BRANDING_UPDATED, readBranding } from '../../branding/service.js';
import { operatorSecret } from '../../config/operator-secrets.js';
import { encryptSecret } from '../../config/secrets.js';
import { checkSmtpHost, emailSecretKey } from '../../email/config.js';
import { ValidationFailedError } from '../../errors.js';
import { raiseMoneyRedirect } from '../../payments/alarms.js';
import { payAddressMovedWith } from '../../payments/links.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { effectiveValue, refuseLockedChange, SetByOperatorError, settingLock, type SettingLock } from '../../trial/operator-lock.js';
import { trialMailPanel, waitingEmails } from '../../email/trial-relay.js';
import { forgetSendGrant, sendGrantView, signInAppsOf } from '../../email/mailbox/send-grant.js';
import { ORDINARY_POLICY, type TrialPolicy } from '../../trial/policy.js';
import {
  PUBLIC_ORIGIN_SETTING,
  heldOperatorOrigin,
  mappedOriginMessage,
  mappingOfOriginHost,
  normalizePublicOrigin,
  notePublicOrigin,
} from '../../security/public-origin.js';
import {
  settingsBrandingPutBody,
  settingsDefaultsPutBody,
  settingsDefaultsReply,
  settingsEmailPutBody,
  settingsEmailReply,
  settingsEmailWaitingReply,
  settingsMapsPutBody,
  settingsMediaPutBody,
  settingsMediaReply,
  settingsMapsReply,
  settingsSecurityPutBody,
  settingsSecurityReply,
  settingsTelemetryPutBody,
  settingsTelemetryReply,
  settingsWorkspaceReply,
  type SettingsDefaultsReply,
  type SettingsEmailPutBody,
  type SettingsEmailReply,
  type SettingsEmailView,
  type SettingsMapsReply,
  type SettingsSecurityReply,
  type SettingsTelemetryReply,
  type SettingsWorkspaceReply,
} from './schema.js';

/** Realtime event type carried on the `config-changed` channel. */
export const SETTINGS_DEFAULTS_UPDATED = 'settings.defaults.updated';

export interface SettingsRoutesDeps {
  meta: MetaDb;
  /**
   * Purpose-scoped key that encrypts `email.smtp.passEncrypted`
   * (`email/config.ts`). OPTIONAL, and derived from `ADMINIUM_SECRET` when it
   * is absent: composition already derives one for the email job handler, and
   * passing it in keeps a single derivation per process — but the settings
   * routes are also registered by harnesses that know nothing about mail, and
   * a required parameter there would only ever be filled with the same
   * derivation this module can do for itself.
   */
  emailKey?: Uint8Array;
  /**
   * Trial mode and the hosted profile (`trial/policy.ts`): which settings the
   * operator has set, shown read-only and refused on save
   * (`trial/operator-lock.ts`). Default: an ordinary server's, nothing locked.
   */
  policy?: Pick<TrialPolicy, 'allows'>;
}

/** The stored shape of the `email.smtp` registry key. */
type StoredSmtp = SettingValue<'email.smtp'>;

const AXES = ['theme', 'accent', 'density', 'locale'] as const;
type Axis = (typeof AXES)[number];

/** Settings-registry key per preference axis. */
const SETTING_KEY: Record<Axis, 'appearance.theme' | 'appearance.accent' | 'appearance.density' | 'locale.default'> = {
  theme: 'appearance.theme',
  accent: 'appearance.accent',
  density: 'appearance.density',
  locale: 'locale.default',
};

/** The most waiting emails one read lists. */
export const WAITING_LISTED = 100;

/** True when two `email.smtp` values are the same row — a no-op PUT writes nothing. */
function sameSmtp(a: StoredSmtp, b: StoredSmtp): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.host === b.host &&
    a.port === b.port &&
    a.user === b.user &&
    a.passEncrypted === b.passEncrypted &&
    a.from === b.from &&
    a.secure === b.secure &&
    a.signIn === b.signIn
  );
}

/** Everything on the email section that is not the transport. */
type EmailExtras = Pick<SettingsEmailView, 'senders' | 'maxAttachmentBytes' | 'publicOrigin' | 'locks' | 'relay' | 'signIn' | 'signInApps'>;

/** The password-free projection used by both the reply and the audit row. */
function viewOf(stored: StoredSmtp, extra: EmailExtras): SettingsEmailView {
  if (stored === null) {
    return { configured: false, host: null, port: null, user: null, from: null, secure: null, ...extra };
  }
  return {
    ...extra,
    configured: true,
    host: stored.host,
    port: stored.port,
    user: stored.user,
    from: stored.from,
    secure: stored.secure,
  };
}

export function settingsRoutes(deps: SettingsRoutesDeps): FastifyPluginAsyncZod {
  const { meta } = deps;
  const settings = settingsRepo(meta);

  /**
   * Derived at most once, and only if an SMTP password is actually written —
   * `deriveKey` throws on an empty secret, and a harness that never touches
   * this section should not have to supply one.
   */
  let cachedEmailKey: Uint8Array | null = deps.emailKey ?? null;
  function emailKey(): Uint8Array {
    if (cachedEmailKey === null) {
      // Same value `loadEnv()` read, and validated there at boot to be at
      // least 16 characters — this is a fallback for a caller that did not
      // pass one, not a second configuration channel. Held since the boot
      // took it out of `process.env` (`config/operator-secrets.ts`).
      const secret = operatorSecret('ADMINIUM_SECRET') ?? '';
      if (secret.length === 0) {
        throw new Error('ADMINIUM_SECRET is not set — the SMTP password cannot be encrypted.');
      }
      cachedEmailKey = emailSecretKey(secret);
    }
    return cachedEmailKey;
  }

  /**
   * Merges a PUT body onto what is stored. Two rules live here:
   *
   *  - an ABSENT `pass` keeps the stored one, so editing the port or the From
   *    does not make the admin retype a password (schema.ts argues why that
   *    matters); an empty-string `pass` clears it, for a relay that wants none;
   *  - a username with no password is refused. An anonymous relay is legitimate
   *    (`user: ''`), and so is an authenticated one, but a half-filled pair is
   *    a mistake that surfaces later as an opaque AUTH failure on a job.
   */
  async function buildSmtpValue(
    next: NonNullable<SettingsEmailPutBody['smtp']>,
    stored: StoredSmtp,
  ): Promise<StoredSmtp> {
    // Under ADMINIUM_NETWORK_POLICY=strict, also not this machine nor the server's own network.
    await checkSmtpHost(next.host);
    const passEncrypted =
      next.pass === undefined
        ? (stored?.passEncrypted ?? '')
        : next.pass.length === 0
          ? ''
          : encryptSecret(next.pass, emailKey());
    if (next.user.length > 0 && passEncrypted.length === 0) {
      throw new ValidationFailedError('An SMTP username needs a password.', { field: 'pass' });
    }
    return {
      host: next.host,
      port: next.port,
      user: next.user,
      passEncrypted,
      from: next.from,
      secure: next.secure,
    };
  }

  async function emailExtras(): Promise<EmailExtras> {
    const [senders, maxAttachmentBytes, publicOrigin] = await Promise.all([
      settings.get('email.senders'),
      settings.get('email.maxAttachmentBytes'),
      settings.get(PUBLIC_ORIGIN_SETTING),
    ]);
    return { senders, maxAttachmentBytes, publicOrigin, locks: { publicOrigin: publicOriginLock(), smtp: settingLock(policy, 'email.smtp') }, relay: await trialMailPanel(meta), signIn: await sendGrantView(meta), signInApps: await signInAppsOf(meta) };
  }

  /** The address in email links is the operator's while the environment names one (`trial/operator-hosts.ts`). */
  function publicOriginLock(): SettingLock {
    return settingLock(policy, 'system.publicOrigin', { envLocked: heldOperatorOrigin(meta) !== null });
  }

  async function emailReply(): Promise<SettingsEmailReply> {
    return { data: emailView(await settings.get('email.smtp'), await emailExtras()) };
  }

  /** The section as it stands: on a trial the stored mail server is not the transport, so none is shown; the relay is. */
  function emailView(stored: StoredSmtp, extras: EmailExtras): SettingsEmailView {
    // A grant `email.smtp` no longer names is not how mail goes.
    const signIn = stored?.signIn === undefined ? null : extras.signIn;
    if (extras.locks.smtp.allowed) return viewOf(stored, { ...extras, signIn });
    return { ...viewOf(null, { ...extras, signIn: null }), configured: extras.relay?.from != null };
  }

  async function readDefaults(): Promise<{
    theme: SettingsDefaultsReply['data']['theme'];
    accent: SettingsDefaultsReply['data']['accent'];
    density: SettingsDefaultsReply['data']['density'];
    locale: SettingsDefaultsReply['data']['locale'];
    workspaceView: SettingsDefaultsReply['data']['workspaceView'];
  }> {
    const [theme, accent, density, locale, workspaceView] = await Promise.all([
      settings.get('appearance.theme'),
      settings.get('appearance.accent'),
      settings.get('appearance.density'),
      settings.get('locale.default'),
      settings.get('ui.workspaceView'),
    ]);
    return { theme, accent, density, locale, workspaceView };
  }

  /** `following` = totalUsers − users holding a non-NULL override for the axis. */
  async function readAdoption(): Promise<SettingsDefaultsReply['data']['adoption']> {
    const totalRow = await meta.db
      .selectFrom('adminium_users')
      .select((eb) => eb.fn.countAll().as('total'))
      .executeTakeFirst();
    const totalUsers = Number(totalRow?.total ?? 0);

    const prefRows = await meta.db
      .selectFrom('adminium_user_prefs')
      .select(['theme', 'accent', 'density', 'locale'])
      .execute();

    const following = { theme: totalUsers, accent: totalUsers, density: totalUsers, locale: totalUsers };
    for (const row of prefRows) {
      for (const axis of AXES) {
        if (row[axis] !== null) following[axis] -= 1;
      }
    }
    return { totalUsers, following };
  }

  async function reply(): Promise<SettingsDefaultsReply> {
    const [defaults, adoption] = await Promise.all([readDefaults(), readAdoption()]);
    return { data: { ...defaults, adoption } };
  }

  /** Registry-backed workspace identity view, logo included. */
  async function workspaceReply(): Promise<SettingsWorkspaceReply> {
    return { data: { branding: await readBranding(meta) } };
  }

  /** The enforced `auth.*` policy (see schema.ts for what reads each key). */
  async function securityReply(): Promise<SettingsSecurityReply> {
    const [sessionTtlHours, require2fa, passwordMinLength, offlinePages] = await Promise.all([
      settings.get('auth.sessionTtlHours'),
      settings.get('auth.require2fa'),
      settings.get('auth.passwordMinLength'),
      settings.get('offline.pages'),
    ]);
    return { data: { sessionTtlHours, require2fa, passwordMinLength, offlinePages } };
  }

  const policy = deps.policy ?? ORDINARY_POLICY;
  const telemetryLocks = () => ({
    telemetry: settingLock(policy, 'telemetry.enabled'),
    updateCheck: settingLock(policy, 'updates.checkEnabled'),
  });

  /** The two outbound-call consents, as they are in force: a locked one reads as the value it is locked to. */
  async function telemetryReply(): Promise<SettingsTelemetryReply> {
    const [telemetry, updateCheck] = await Promise.all([
      settings.get('telemetry.enabled'),
      settings.get('updates.checkEnabled'),
    ]);
    const locks = telemetryLocks();
    return {
      data: {
        telemetry: effectiveValue('telemetry.enabled', locks.telemetry, telemetry),
        updateCheck: effectiveValue('updates.checkEnabled', locks.updateCheck, updateCheck),
        locks,
      },
    };
  }

  return async (app) => {
    /** Same channel as the defaults broadcast; no-ops in harnesses with no realtime. */
    function publishBrandingChanged(at: number): void {
      if (app.hasDecorator('realtime')) {
        app.realtime.publish('config-changed', BRANDING_UPDATED, {}, at);
      }
    }

    app.get(
      '/settings/defaults',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        schema: { response: { 200: settingsDefaultsReply } },
      },
      async () => reply(),
    );

    app.put(
      '/settings/defaults',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        schema: { body: settingsDefaultsPutBody, response: { 200: settingsDefaultsReply } },
      },
      async (request) => {
        const before = await readDefaults();
        const next = request.body;
        const at = app.rbac.now();
        const actingUserId =
          request.apiKeyPrincipal === null
            ? ((request as unknown as { user?: { id?: string } }).user?.id ?? null)
            : null;

        for (const axis of AXES) {
          if (before[axis] === next[axis]) continue;
          await settings.set(SETTING_KEY[axis], next[axis], { updatedBy: actingUserId, at });
        }
        // The menu's view of workspaces, for everyone: only when sent.
        if (next.workspaceView !== undefined && next.workspaceView !== before.workspaceView) {
          await settings.set('ui.workspaceView', next.workspaceView, { updatedBy: actingUserId, at });
        }

        await app.rbac.audit(request, {
          category: 'settings',
          action: 'settings.defaults.update',
          changes: { before: { ...before }, after: { ...next } },
        });

        // Live propagation: every signed-in session follows
        // `config-changed`; clients following a default re-resolve via
        // bootstrap invalidation on this event type.
        if (app.hasDecorator('realtime')) {
          app.realtime.publish('config-changed', SETTINGS_DEFAULTS_UPDATED, { ...next }, at);
        }

        return reply();
      },
    );

    // --- workspace identity (sectioned puts) -------------
    // Same conventions as /settings/defaults: Zod body, super-admin guard,
    // audit with before/after images. No realtime broadcast — nothing in the
    // bootstrap payload derives from this key yet.

    app.get(
      '/settings/workspace',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        schema: { response: { 200: settingsWorkspaceReply } },
      },
      async () => workspaceReply(),
    );

    app.put(
      '/settings/branding',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        schema: { body: settingsBrandingPutBody, response: { 200: settingsWorkspaceReply } },
      },
      async (request) => {
        const before = (await workspaceReply()).data.branding;
        const at = app.rbac.now();
        const actingUserId =
          request.apiKeyPrincipal === null
            ? ((request as unknown as { user?: { id?: string } }).user?.id ?? null)
            : null;
        if (before.appName !== request.body.appName) {
          await settings.set('branding.appName', request.body.appName, {
            updatedBy: actingUserId,
            at,
          });
        }
        if (before.showVersion !== request.body.showVersion) {
          await settings.set('branding.showVersion', request.body.showVersion, {
            updatedBy: actingUserId,
            at,
          });
        }
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'settings.branding.update',
          changes: { before: { ...before }, after: { ...request.body } },
        });
        // Branding IS in every client's chrome (rail wordmark, logo, version
        // chip), so unlike the other sections here a write has to reach open
        // sessions — same `config-changed` channel the defaults use.
        publishBrandingChanged(at);
        return workspaceReply();
      },
    );

    // --- security (auth.*) ---------------------------------------------------
    // Same shape as the sections above. `sessionTtlHours` binds the next mint,
    // `passwordMinLength` the next password write, and `require2fa` is re-read
    // on every login and /auth/session: no client holds a stale copy to
    // invalidate. `offlinePages` is in every open dashboard's bootstrap, so a
    // change of it is told to them, and their phones empty at once.

    app.get(
      '/settings/security',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        schema: { response: { 200: settingsSecurityReply } },
      },
      async () => securityReply(),
    );

    app.put(
      '/settings/security',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        schema: { body: settingsSecurityPutBody, response: { 200: settingsSecurityReply } },
      },
      async (request) => {
        const before = (await securityReply()).data;
        const next = request.body;
        const at = app.rbac.now();
        const actingUserId =
          request.apiKeyPrincipal === null
            ? ((request as unknown as { user?: { id?: string } }).user?.id ?? null)
            : null;

        if (before.sessionTtlHours !== next.sessionTtlHours) {
          await settings.set('auth.sessionTtlHours', next.sessionTtlHours, {
            updatedBy: actingUserId,
            at,
          });
        }
        if (before.require2fa !== next.require2fa) {
          await settings.set('auth.require2fa', next.require2fa, { updatedBy: actingUserId, at });
        }
        if (before.passwordMinLength !== next.passwordMinLength) {
          await settings.set('auth.passwordMinLength', next.passwordMinLength, {
            updatedBy: actingUserId,
            at,
          });
        }

        if (next.offlinePages !== undefined && before.offlinePages !== next.offlinePages) {
          await settings.set('offline.pages', next.offlinePages, { updatedBy: actingUserId, at });
          publishBrandingChanged(at);
        }

        await app.rbac.audit(request, {
          category: 'settings',
          action: 'settings.security.update',
          changes: { before: { ...before }, after: { ...next } },
        });

        return securityReply();
      },
    );

    // --- telemetry + update check ----------------------------------
    // Where the first-run consent answers are revisited. Audited like every
    // other settings write: flipping telemetry on is a decision someone should
    // be able to trace later.

    app.get(
      '/settings/telemetry',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        schema: { response: { 200: settingsTelemetryReply } },
      },
      async () => telemetryReply(),
    );

    app.put(
      '/settings/telemetry',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        schema: { body: settingsTelemetryPutBody, response: { 200: settingsTelemetryReply } },
      },
      async (request) => {
        // The operator's word first: a change to a locked one is refused, and nothing is written.
        refuseLockedChange(policy, 'telemetry.enabled', request.body.telemetry);
        refuseLockedChange(policy, 'updates.checkEnabled', request.body.updateCheck);
        const before = (await telemetryReply()).data;
        const next = request.body;
        const at = app.rbac.now();
        const actingUserId =
          request.apiKeyPrincipal === null
            ? ((request as unknown as { user?: { id?: string } }).user?.id ?? null)
            : null;

        if (before.telemetry !== next.telemetry) {
          await settings.set('telemetry.enabled', next.telemetry, { updatedBy: actingUserId, at });
        }
        if (before.updateCheck !== next.updateCheck) {
          await settings.set('updates.checkEnabled', next.updateCheck, {
            updatedBy: actingUserId,
            at,
          });
        }

        await app.rbac.audit(request, {
          category: 'settings',
          action: 'settings.telemetry.update',
          changes: { before: { telemetry: before.telemetry, updateCheck: before.updateCheck }, after: { ...next } },
        });

        return telemetryReply();
      },
    );

    // --- maps ----------------------------------------------------------------
    // The two switches of Settings → Maps. The servers' addresses are the
    // environment's and only shown. A write drops what the policy remembered,
    // so the next reply's content security policy already agrees.

    // The policy reads the same store these routes write (a harness may build the server without one).
    if (app.hasDecorator('maps')) app.maps.attach(settings);

    async function mapsReply(): Promise<SettingsMapsReply> {
      const [enabled, routing] = await Promise.all([settings.get('maps.enabled'), settings.get('maps.routing')]);
      const policy = app.hasDecorator('maps') ? app.maps : null;
      const routingServer = policy !== null && policy.networkFeatures ? policy.routingServer : null;
      return {
        data: {
          enabled: enabled !== false,
          routing,
          mapServer: policy?.mapServer ?? null,
          mapServerOff: policy === null || policy.mapServer === null,
          routingServer,
          routingServerOff: routingServer === null,
          runtime: policy?.runtime ?? 'self-host',
        },
      };
    }

    app.get(
      '/settings/maps',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        schema: { response: { 200: settingsMapsReply } },
      },
      async () => mapsReply(),
    );

    app.put(
      '/settings/maps',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        schema: { body: settingsMapsPutBody, response: { 200: settingsMapsReply } },
      },
      async (request) => {
        const before = (await mapsReply()).data;
        const next = request.body;
        const at = app.rbac.now();
        const actingUserId =
          request.apiKeyPrincipal === null
            ? ((request as unknown as { user?: { id?: string } }).user?.id ?? null)
            : null;

        // `enabled` is written even when it reads the same: an unanswered switch shows as on, and saying yes is an answer.
        if (next.enabled !== undefined) await settings.set('maps.enabled', next.enabled, { updatedBy: actingUserId, at });
        if (next.routing !== undefined && next.routing !== before.routing) {
          await settings.set('maps.routing', next.routing, { updatedBy: actingUserId, at });
        }
        if (app.hasDecorator('maps')) app.maps.drop();

        const after = (await mapsReply()).data;
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'settings.maps.update',
          changes: {
            before: { enabled: before.enabled, routing: before.routing },
            after: { enabled: after.enabled, routing: after.routing },
          },
        });

        return { data: after };
      },
    );

    // --- video players (plan 92, LA3) ---------------------------------------
    // The players a customer page may embed: the owner's yes for each, from Adminium's fixed list. Read by the
    // customer pages' policy within half a minute (`public-api/media-players.ts`).
    const mediaReply = async () => ({
      data: {
        players: [...new Set(await settings.get('media.players'))],
        known: MEDIA_PLAYER_KEYS.map((key) => ({ key, origins: [...MEDIA_PLAYER_ORIGINS[key]] })),
      },
    });

    app.get(
      '/settings/media',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        schema: { response: { 200: settingsMediaReply } },
      },
      async () => mediaReply(),
    );

    app.put(
      '/settings/media',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        schema: { body: settingsMediaPutBody, response: { 200: settingsMediaReply } },
      },
      async (request) => {
        const before = (await mediaReply()).data.players;
        const players = [...new Set(request.body.players)];
        const actingUserId =
          request.apiKeyPrincipal === null
            ? ((request as unknown as { user?: { id?: string } }).user?.id ?? null)
            : null;
        await settings.set('media.players', players, { updatedBy: actingUserId, at: app.rbac.now() });
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'settings.media.update',
          changes: { before: { players: before }, after: { players } },
        });
        return mediaReply();
      },
    );

    // --- email / SMTP --------------------------------------------------------
    // The transport the whole email pipeline dials (password reset, user
    // invites, the notification `email` channel, scheduled report delivery).
    // Same conventions as the sections above, with one asymmetry the header in
    // schema.ts argues: the write takes a plaintext password, the read never
    // returns one.
    //
    // No realtime broadcast. Nothing in an open client's chrome derives from
    // this key — `smtpConfigured` on `/system/info` is read on demand — so
    // there is no stale copy in a browser to invalidate.

    app.get(
      '/settings/email',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        schema: { response: { 200: settingsEmailReply } },
      },
      async () => emailReply(),
    );

    // The user mail a trial's caps hold for later: "Open the outbox" on the Email card. Empty on any other server.
    app.get(
      '/settings/email/waiting',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        schema: { response: { 200: settingsEmailWaitingReply } },
      },
      async () => ({ data: (await waitingEmails(meta, WAITING_LISTED)) ?? [] }),
    );

    app.put(
      '/settings/email',
      {
        preHandler: app.rbac.require(PERMISSIONS.settingsManage),
        // Carried on the route rather than added to the AUDIT_COVERAGE table:
        // a marker travels with the code it describes (audit/coverage.ts).
        config: { audit: audited('rbac') },
        schema: { body: settingsEmailPutBody, response: { 200: settingsEmailReply } },
      },
      async (request) => {
        // Refused before anything of the body is written: the operator's origin is not this page's to change.
        if (request.body.publicOrigin !== undefined) {
          const lock = publicOriginLock();
          const next = request.body.publicOrigin === null ? null : normalizePublicOrigin(request.body.publicOrigin);
          if (!lock.allowed && next !== heldOperatorOrigin(meta)) throw new SetByOperatorError('system.publicOrigin', lock.reason ?? 'not-allowed');
          // A new address on a host an app's side or the add-on pages answer on: its links would open them, not the dashboard.
          // The address already stored is not judged again, so a save of the other fields still goes.
          const mapping = next === null || next === (await settings.get(PUBLIC_ORIGIN_SETTING)) ? null : await mappingOfOriginHost(meta, next);
          if (mapping !== null) throw new ValidationFailedError(mappedOriginMessage(mapping), { field: 'publicOrigin', code: 'public_origin_mapped' });
        }
        // The user's own mail server is the operator's to decide on a trial: a save that names one is refused.
        if (request.body.smtp !== undefined) refuseLockedChange(policy, 'email.smtp', request.body.smtp);
        const stored = await settings.get('email.smtp');
        const extrasBefore = await emailExtras();
        const before = emailView(stored, extrasBefore);
        const at = app.rbac.now();
        const actingUserId =
          request.apiKeyPrincipal === null
            ? ((request as unknown as { user?: { id?: string } }).user?.id ?? null)
            : null;

        // Absent = untouched: the senders card saves on its own.
        const next = extrasBefore.locks.smtp.allowed ? request.body.smtp : undefined;
        const value = next === undefined ? stored : next === null ? null : await buildSmtpValue(next, stored);
        if (next !== undefined && !sameSmtp(stored, value)) {
          await settings.set('email.smtp', value, { updatedBy: actingUserId, at });
          // A password, or no mail server: the sign-in mail went out through is forgotten, its tokens with it.
          if (stored?.signIn !== undefined) await forgetSendGrant(meta);
        }
        // The senders list and the attachment cap, each written
        // only when the body carries it.
        const senders = request.body.senders;
        if (senders !== undefined) {
          const seen = new Set<string>();
          const deduped = senders.filter((s) => {
            const key = s.address.toLowerCase();
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });
          await settings.set('email.senders', deduped, { updatedBy: actingUserId, at });
        }
        if (request.body.maxAttachmentBytes !== undefined) {
          await settings.set('email.maxAttachmentBytes', request.body.maxAttachmentBytes, {
            updatedBy: actingUserId,
            at,
          });
        }
        // Where links in email point (security/public-origin.ts). Cleared by
        // deleting the row, so "unset" has one spelling and the server can learn
        // the origin again.
        const publicOrigin = request.body.publicOrigin;
        let payMoved: { from: string; to: string } | null = null;
        if (publicOrigin !== undefined) {
          const normalized = publicOrigin === null ? null : normalizePublicOrigin(publicOrigin);
          // Read before the write: with no pay address saved, pay links and webhooks follow this address.
          payMoved = await payAddressMovedWith(meta, extrasBefore.publicOrigin, normalized);
          if (normalized === null) {
            await settings.unset(PUBLIC_ORIGIN_SETTING);
          } else if (normalized !== extrasBefore.publicOrigin) {
            await settings.set(PUBLIC_ORIGIN_SETTING, normalized, { updatedBy: actingUserId, at });
          }
          notePublicOrigin(meta, normalized);
        }

        const after = emailView(value, await emailExtras());
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'settings.email.update',
          // The SAFE views — an audit row is read back by humans through the
          // audit UI and travels in an audit export, so the password must be as
          // absent here as it is in the reply.
          changes: { before: { ...before }, after: { ...after } },
        });
        if (payMoved !== null) {
          // Every pay link and webhook address moved with it: the same audit row and alarm as choosing another pay address.
          await app.rbac.audit(request, { category: 'payments', action: 'payments.pay-address.changed', changes: { before: { origin: payMoved.from }, after: { origin: payMoved.to } } });
          const user = (request as unknown as { user?: { id?: string; email?: string; name?: string } }).user;
          await raiseMoneyRedirect(meta, { what: 'pay-address', service: null, from: payMoved.from, to: payMoved.to, by: user?.name ?? user?.email ?? 'someone', byId: user?.id ?? null });
        }

        return emailReply();
      },
    );
  };
}

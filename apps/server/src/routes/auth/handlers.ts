// SPDX-License-Identifier: MIT
/**
 * Auth handlers: login (with 2FA step-up), 2FA
 * verify/enroll/activate/disable, logout, current session, own-session list
 * and revoke, password forgot/reset/change. Every mutation writes an `auth`
 * audit entry; login failures are uniform INVALID_CREDENTIALS regardless of
 * which check failed.
 *
 * The workspace's `auth.*` policy is read here rather than assumed:
 * `auth.passwordMinLength` gates every password write, and `auth.require2fa`
 * both flags accounts that have no TOTP and refuses to let one turn TOTP off.
 * (`auth.sessionTtlHours` is applied by createSession.)
 */
import { createHmac, randomBytes } from 'node:crypto';

import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  passwordResetsRepo,
  rolesRepo,
  sessionsRepo,
  settingsRepo,
  usersRepo,
  writeBool,
  type MetaDb,
  type Session,
  type User,
  isNoMailbox,
  signInKey,
  signInNameOf,
} from '@adminium/meta';

import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationFailedError,
} from '../../errors.js';
import { auditAuth } from '../../auth/audit.js';
import { hashPassword, needsRehash, verifyPassword } from '../../auth/passwords.js';
import { issuedBySomebodyElse, tellIssuedSignIn } from '../../auth/sign-in-issued.js';
import {
  RESET_TOKEN_PREFIX,
  RESET_TOKEN_TTL_MS,
  clearSessionCookie,
  consumeChallenge,
  canonicalResetToken,
  createChallenge,
  SHARED_DEVICE_IDLE_MS,
  sessionIdleMs,
  createSession,
  hashToken,
  isChallengeSession,
  isPersistentSession,
  mintToken,
  setSessionCookie,
} from '../../auth/sessions.js';
import {
  consumeRecoveryCode,
  decryptTotpSecret,
  encryptTotpSecret,
  generateRecoveryCodes,
  generateTotpEnrollment,
  hashRecoveryCodes,
  verifyTotpCode,
} from '../../auth/totp.js';
import { PASSWORD_RESET_TEMPLATE_KEY, enqueueEmail } from '../../email/send.js';
import { qrCarries, qrSvg } from '../../qr/index.js';
import { recipientLocale } from '../../i18n/server-i18n.js';
import type { AuthContext } from '../../plugins/auth.js';
import { capturePublicOriginQuietly, linkOrigin } from '../../security/public-origin.js';
import type {
  Auth2faActivateBody,
  Auth2faActivateReply,
  Auth2faDisableBody,
  Auth2faEnrollBody,
  Auth2faEnrollReply,
  Auth2faVerifyBody,
  AuthForgotBody,
  AuthLoginBody,
  AuthLoginChallengeReply,
  AuthLoginReply,
  AuthPasswordChangeBody,
  AuthResetBody,
  AuthSessionListReply,
  AuthSessionReply,
  AuthSessionRevokeParams,
  AuthUserView,
  OkReply,
} from './schema.js';

/** Uniform credential failure — no user enumeration. */
function invalidCredentials(message = 'Invalid email or password.'): AppError {
  return new AppError(401, 'INVALID_CREDENTIALS', message);
}

/**
 * The workspace password policy (`auth.passwordMinLength`) applied to a
 * password the caller is choosing. Every write path runs this — the setup
 * wizard has its own copy in setup/service.ts, so an invited user finishing a
 * reset can no longer land under the floor an admin set.
 *
 * 422 in the setup route's shape, so one client-side renderer covers both.
 */
async function assertPasswordPolicy(meta: MetaDb, password: string, field: string): Promise<void> {
  const minLength = await settingsRepo(meta).get('auth.passwordMinLength');
  if (password.length >= minLength) return;
  const message = `Password must be at least ${String(minLength)} characters.`;
  throw new ValidationFailedError(message, {
    in: 'body',
    issues: [{ path: field, message, code: 'too_small' }],
  });
}

/**
 * `auth.require2fa` is on and this account has no TOTP yet.
 *
 * Deliberately NOT a denial: the account keeps its session, which is exactly
 * what the existing enroll flow needs (`POST /auth/2fa/enroll` →
 * `/auth/2fa/activate` are both `requireAuth`). Locking the user out at login
 * would leave them no door at all — there is no second channel to enroll
 * through. The flag is what the client uses to route them there instead, and
 * disable2faHandler is what keeps them from walking back out.
 */
async function needsTwoFactorSetup(meta: MetaDb, user: User): Promise<boolean> {
  if (user.totpEnabled) return false;
  return (await settingsRepo(meta).get('auth.require2fa')) || (await rolesNeedSecondFactor(meta, user));
}

/**
 * Whether a role the person holds needs a second factor (an app's `secondFactor`, plan 92 LA23). Unlike the advisory
 * `auth.require2fa`, such a role grants nothing but its app's screens until one is set up (`rbac/resolver.ts`).
 */
async function rolesNeedSecondFactor(meta: MetaDb, user: User): Promise<boolean> {
  return (await rolesRepo(meta).rolesForUser(user.id)).some((role) => role.secondFactor);
}

/**
 * A valid argon2id hash of a random string, computed once. login always runs a
 * full verify against SOMETHING so the argon2 cost (~tens of ms) is spent on
 * every attempt — a missing/suspended/SSO-only account no longer returns before
 * the KDF and so cannot be distinguished by response latency (user enumeration).
 */
let decoyHashPromise: Promise<string> | undefined;
function decoyPasswordHash(): Promise<string> {
  decoyHashPromise ??= hashPassword(randomBytes(32).toString('hex'));
  return decoyHashPromise;
}

export function toUserView(user: User): AuthUserView {
  return {
    id: user.id,
    email: user.email,
    signInName: signInNameOf(user.email),
    name: user.name,
    status: user.status,
    totpEnabled: user.totpEnabled,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

const OK: OkReply = { data: { ok: true } };

function requestMeta(request: FastifyRequest) {
  const userAgent = request.headers['user-agent'];
  return {
    ip: request.ip,
    userAgent: typeof userAgent === 'string' ? userAgent.slice(0, 300) : null,
  };
}

/**
 * A sign-in is one of the moments `system.publicOrigin` is learned
 * (security/public-origin.ts). The request carries no session yet, so the
 * write hook in plugins/public-origin.ts cannot see it. Never fails the sign-in.
 */
async function learnPublicOrigin(request: FastifyRequest, ctx: AuthContext, user: User): Promise<void> {
  await capturePublicOriginQuietly(
    { meta: ctx.meta, allowedOrigins: request.server.csrfOrigins, user, log: request.log },
    request,
  );
}

/** The authenticated user/session, guaranteed by the requireAuth preHandler. */
function principal(request: FastifyRequest): { user: User; session: Session; sessionId: string } {
  if (request.user === null || request.session === null) {
    throw new UnauthorizedError('UNAUTHENTICATED');
  }
  return { user: request.user, session: request.session, sessionId: request.session.id };
}

/**
 * Puts the person's account on their row, if an earlier try did not get there.
 * Reached through a decoration, as `closeUserConnections` is. Never fails a sign-in.
 */
async function settleLinks(request: FastifyRequest, userId: string): Promise<void> {
  const settle = (request.server as unknown as { settlePersonLinks?: (id: string) => Promise<unknown> }).settlePersonLinks;
  try {
    await settle?.(userId);
  } catch (error) {
    request.log.warn({ err: error, userId }, 'could not settle a person link at sign-in');
  }
}

/**
 * What the log says of a failed sign-in for nobody it knows. Never what was
 * typed: on a form that takes a bare name, a password typed into the wrong box
 * would land there in clear. The keyed digest still tells repeats apart.
 */
function unknownIdentifier(ctx: AuthContext, typed: string): string {
  const digest = createHmac('sha256', ctx.env.ADMINIUM_SECRET).update(`sign-in-identifier:${signInKey(typed)}`).digest('hex').slice(0, 16);
  return `unknown:${digest}`;
}

export async function loginHandler(
  ctx: AuthContext,
  request: FastifyRequest,
  reply: FastifyReply,
  body: AuthLoginBody,
): Promise<AuthLoginReply | AuthLoginChallengeReply> {
  const now = Date.now();
  const users = usersRepo(ctx.meta);
  const user = await users.findByEmail(signInKey(body.email));
  // Spend the argon2 cost on EVERY path (real hash for an active user, a decoy
  // otherwise) so login latency cannot enumerate accounts. The `&&` chain still
  // decides the outcome; only the timing is equalized.
  const eligible = user !== null && user.status === 'active' && user.passwordHash !== null;
  const candidateHash = eligible ? (user.passwordHash as string) : await decoyPasswordHash();
  const passwordVerified = await verifyPassword(candidateHash, body.password);
  const passwordOk = eligible && passwordVerified;

  if (!passwordOk) {
    await auditAuth(ctx.meta, request, {
      action: 'login_failed',
      actorId: user?.id ?? null,
      actorLabel: user?.name ?? unknownIdentifier(ctx, body.email),
    });
    throw invalidCredentials();
  }
  // `user` is non-null with a non-null hash beyond this point.
  const activeUser = user;

  // Transparent parameter upgrades on successful verify.
  if (activeUser.passwordHash !== null && needsRehash(activeUser.passwordHash)) {
    await users.updatePassword(activeUser.id, await hashPassword(body.password), now);
  }

  // A shared device: gone with the browser, and after two minutes untouched, whatever the box said.
  const lifetime = body.sharedDevice === true ? { persistent: false, idleMs: SHARED_DEVICE_IDLE_MS } : { persistent: body.remember };

  if (activeUser.totpEnabled) {
    const challenge = await createChallenge(ctx.meta, activeUser.id, requestMeta(request), now, lifetime);
    await auditAuth(ctx.meta, request, {
      action: '2fa_challenge',
      actorId: activeUser.id,
      actorLabel: activeUser.name,
    });
    void reply.status(202);
    return { data: { twoFactorRequired: true, challengeToken: challenge.token } };
  }

  const minted = await createSession(ctx.meta, activeUser.id, requestMeta(request), now, lifetime);
  await users.recordLogin(activeUser.id, now);
  setSessionCookie(reply, minted, request);
  await auditAuth(ctx.meta, request, {
    action: 'login',
    actorId: activeUser.id,
    actorLabel: activeUser.name,
  });
  await settleLinks(request, activeUser.id);
  await learnPublicOrigin(request, ctx, activeUser);
  const fresh = (await users.findById(activeUser.id)) ?? activeUser;
  const setupRequired = await needsTwoFactorSetup(ctx.meta, fresh);
  return {
    data: { user: toUserView(fresh), ...(setupRequired ? { twoFactorSetupRequired: true } : {}) },
  };
}

export async function verify2faHandler(
  ctx: AuthContext,
  request: FastifyRequest,
  reply: FastifyReply,
  body: Auth2faVerifyBody,
): Promise<AuthLoginReply> {
  const now = Date.now();
  const users = usersRepo(ctx.meta);

  const challenge = await consumeChallenge(ctx.meta, body.challengeToken, now);
  if (challenge === null) {
    throw invalidCredentials('Invalid or expired challenge.');
  }

  const user = await users.findById(challenge.userId);
  if (user === null || user.status !== 'active' || !user.totpEnabled) {
    throw invalidCredentials('Invalid or expired challenge.');
  }

  let codeOk = false;
  if (/^\d{6}$/.test(body.code.replaceAll(/[\s-]/g, ''))) {
    if (user.totpSecretEncrypted !== null) {
      codeOk = verifyTotpCode(decryptTotpSecret(user.totpSecretEncrypted, ctx.totpKey), body.code, now);
    }
  } else if (user.recoveryCodes !== null) {
    // Recovery path: single-use — the matched hash is removed from the list.
    const remaining = await consumeRecoveryCode(user.recoveryCodes, body.code);
    if (remaining !== null) {
      await users.setRecoveryCodes(user.id, remaining, now);
      codeOk = true;
    }
  }

  if (!codeOk) {
    await auditAuth(ctx.meta, request, {
      action: '2fa_failed',
      actorId: user.id,
      actorLabel: user.name,
    });
    throw invalidCredentials('Invalid authentication code.');
  }

  // Fresh token on successful 2FA verify — fixation defense. The checkbox was
  // answered at /auth/login; the challenge row kept it.
  const minted = await createSession(ctx.meta, user.id, requestMeta(request), now, {
    persistent: isPersistentSession(challenge),
    idleMs: challenge.idleMs,
  });
  await users.recordLogin(user.id, now);
  setSessionCookie(reply, minted, request);
  await auditAuth(ctx.meta, request, { action: 'login', actorId: user.id, actorLabel: user.name });
  await settleLinks(request, user.id);
  await learnPublicOrigin(request, ctx, user);
  const fresh = (await users.findById(user.id)) ?? user;
  return { data: { user: toUserView(fresh) } };
}

export async function logoutHandler(
  ctx: AuthContext,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<OkReply> {
  const { user, sessionId } = principal(request);
  await sessionsRepo(ctx.meta).revoke(sessionId);
  clearSessionCookie(reply, request);
  await auditAuth(ctx.meta, request, { action: 'logout', actorId: user.id, actorLabel: user.name });
  return OK;
}

export async function sessionHandler(
  ctx: AuthContext,
  request: FastifyRequest,
): Promise<AuthSessionReply> {
  const { user } = principal(request);
  const roles = await rolesRepo(ctx.meta).rolesForUser(user.id);
  return {
    data: {
      user: toUserView(user),
      roles: roles.map((role) => role.slug),
      twoFactorSetupRequired: await needsTwoFactorSetup(ctx.meta, user),
    },
  };
}

export async function forgotPasswordHandler(
  ctx: AuthContext,
  request: FastifyRequest,
  body: AuthForgotBody,
): Promise<OkReply> {
  const now = Date.now();
  const user = await usersRepo(ctx.meta).findByEmail(signInKey(body.email));
  // Always 200 — the response never reveals whether the account exists.
  // A sample person never signs in: no link is minted for one. Nor for somebody with no mailbox: nothing could reach them.
  if (user === null || user.status === 'suspended' || user.status === 'sample' || isNoMailbox(user.email)) return OK;

  const token = mintToken(RESET_TOKEN_PREFIX);
  const expiresAt = now + RESET_TOKEN_TTL_MS;
  await passwordResetsRepo(ctx.meta).create(
    { userId: user.id, kind: 'reset', tokenHash: hashToken(token), expiresAt },
    now,
  );
  // TWO DELIVERIES, ON PURPOSE. The hook is the in-process test/embedder seam
  // (`buildServer({ onPasswordResetToken })`) and is `undefined` in production;
  // the queue is the real one. Both fire so the suites that assert on the hook
  // keep passing while a shipped instance actually mails the token.
  ctx.deliverResetToken?.({ userId: user.id, email: user.email, token, expiresAt });
  // NOTHING here may change the reply. The whole point is that
  // `POST /auth/password/forgot` answers identically for a known and an unknown
  // address, so an SMTP outage must not turn into a 500 that says "this account
  // exists". `enqueueEmail` already degrades quietly; the catch covers the rest.
  try {
    await enqueueEmail(
      { meta: ctx.meta, secret: ctx.env.ADMINIUM_SECRET, logger: request.log },
      {
        to: user.email,
        templateKey: PASSWORD_RESET_TEMPLATE_KEY,
        account: true,
        locale: await recipientLocale(ctx.meta, user.id),
        // Names come from BUILTIN_EMAIL_TEMPLATE_VARS['password-reset'].
        vars: {
          appName: await settingsRepo(ctx.meta).get('branding.appName'),
          name: user.name,
          email: user.email,
          // The dashboard route that consumes it (`ResetPage`, `/reset/$token`).
          // NEVER from this request's `Origin`: whoever calls this route picks
          // it, and the token would be mailed under their host
          // (security/public-origin.ts).
          resetUrl: `${await linkOrigin(ctx.meta, request)}/reset/${token}`,
        },
        counts: { expiresInMinutes: Math.round(RESET_TOKEN_TTL_MS / 60_000) },
      },
    );
  } catch (error) {
    request.log.warn({ err: error }, 'could not queue the password-reset email');
  }
  await auditAuth(ctx.meta, request, {
    action: 'password_reset_requested',
    actorId: user.id,
    actorLabel: user.name,
  });
  return OK;
}

export async function resetPasswordHandler(
  ctx: AuthContext,
  request: FastifyRequest,
  body: AuthResetBody,
): Promise<OkReply> {
  const now = Date.now();
  const resets = passwordResetsRepo(ctx.meta);
  const users = usersRepo(ctx.meta);

  // Policy BEFORE the token is consumed: a rejected password must not burn the
  // one single-use token an invited user has, or the only way back in is
  // another forgot-password round trip.
  await assertPasswordPolicy(ctx.meta, body.newPassword, 'newPassword');

  const row = await resets.findValidByTokenHash(hashToken(canonicalResetToken(body.token)), now);
  if (row === null) throw invalidCredentials('Invalid or expired reset token.');

  const user = await users.findById(row.userId);
  // An invitation sets a FIRST password. Once the account is active, an old
  // invitation link is no way to replace the password of whoever holds it now.
  if (
    user === null ||
    user.status === 'suspended' ||
    user.status === 'sample' ||
    (row.kind === 'invite' && user.status !== 'invited')
  ) {
    // Only this link is spent: a refused one must not cost the person a live one.
    await resets.consume(row.id, now);
    throw invalidCredentials('Invalid or expired reset token.');
  }
  // The single-use guard: only the first request wins, and the person's other links die with it.
  if (!(await resets.redeem(row.id, user.id, now))) {
    throw invalidCredentials('Invalid or expired reset token.');
  }

  const passwordHash = await hashPassword(body.newPassword);
  // Invite-activation path: first password set activates the account, unless it was stopped while that was hashed.
  if (user.status === 'invited') {
    if (!(await users.activateInvited(user.id, passwordHash, now))) throw invalidCredentials('Invalid or expired reset token.');
  } else await users.updatePassword(user.id, passwordHash, now);
  // Credential change revokes every existing session.
  await sessionsRepo(ctx.meta).revokeAllForUser(user.id, now);
  // A link somebody else was given (a printed slip, HR's new link): the person is told, and the log says whose it was.
  const issued = issuedBySomebodyElse(user, row);
  await auditAuth(ctx.meta, request, {
    action: 'password_reset',
    actorId: user.id,
    actorLabel: user.name,
    ...(issued === null ? {} : { changes: { after: { issuedBy: issued.by, issuedAt: issued.at } } }),
  });
  if (issued !== null) await tellIssuedSignIn(ctx.meta, user, issued, now);
  await settleLinks(request, user.id);
  return OK;
}

/**
 * `GET /auth/sessions` — the caller's own live sessions, current one flagged.
 *
 * Two filters the repo cannot apply: the sliding idle window (a row inside its
 * absolute deadline but untouched for 7 days is dead to
 * {@link resolveSessionByToken}, so listing it would offer a revoke that
 * changes nothing), and the 2FA challenge rows that share the table.
 */
export async function listSessionsHandler(
  ctx: AuthContext,
  request: FastifyRequest,
): Promise<AuthSessionListReply> {
  const now = Date.now();
  const { user, sessionId } = principal(request);
  const rows = await sessionsRepo(ctx.meta).listForUser(user.id, now);
  return {
    data: {
      sessions: rows
        .filter((row) => !isChallengeSession(row) && now < row.lastSeenAt + sessionIdleMs(row))
        .map((row) => ({
          id: row.id,
          ip: row.ip,
          userAgent: row.userAgent,
          createdAt: row.createdAt,
          lastSeenAt: row.lastSeenAt,
          expiresAt: row.expiresAt,
          current: row.id === sessionId,
        })),
    },
  };
}

/**
 * `DELETE /auth/sessions/:id` — sign a device out.
 *
 * Someone else's session id answers 404, never 403: a 403 would confirm the id
 * exists and belongs to somebody, which is a probe for valid ids. Revoking the
 * current session clears the cookie too, so the caller's own tab does not keep
 * presenting a token the server has already forgotten.
 */
export async function revokeSessionHandler(
  ctx: AuthContext,
  request: FastifyRequest,
  reply: FastifyReply,
  params: AuthSessionRevokeParams,
): Promise<OkReply> {
  const now = Date.now();
  const { user, sessionId } = principal(request);
  const target = await sessionsRepo(ctx.meta).findById(params.id);
  if (target === null || target.userId !== user.id || isChallengeSession(target)) {
    throw new NotFoundError('No such session.');
  }

  const isCurrent = target.id === sessionId;
  await sessionsRepo(ctx.meta).revoke(target.id, now);
  if (isCurrent) clearSessionCookie(reply, request);
  await auditAuth(ctx.meta, request, {
    action: 'session_revoked',
    actorId: user.id,
    actorLabel: user.name,
    changes: { after: { sessionId: target.id, current: isCurrent } },
  });
  return OK;
}

/**
 * `POST /auth/password/change` — the signed-in equivalent of a reset.
 *
 * Knowing the current password is the whole authorization: this acts on the
 * caller's own account, so no RBAC grant applies. The change revokes every
 * session and then mints a fresh one for this request, because signing
 * someone out of the tab they just typed their new password into reads as a
 * failure and sends them looking for what broke.
 */
export async function changePasswordHandler(
  ctx: AuthContext,
  request: FastifyRequest,
  reply: FastifyReply,
  body: AuthPasswordChangeBody,
): Promise<OkReply> {
  const now = Date.now();
  const { user, session } = principal(request);
  if (
    user.passwordHash === null ||
    !(await verifyPassword(user.passwordHash, body.currentPassword))
  ) {
    throw invalidCredentials('Invalid password.');
  }
  await assertPasswordPolicy(ctx.meta, body.newPassword, 'newPassword');

  await usersRepo(ctx.meta).updatePassword(user.id, await hashPassword(body.newPassword), now);
  await sessionsRepo(ctx.meta).revokeAllForUser(user.id, now);
  // The replacement keeps the "Keep me signed in" answer of the session it
  // replaces: a password change must not turn a browser-session cookie on a
  // shared computer into a 30-day one.
  const minted = await createSession(ctx.meta, user.id, requestMeta(request), now, {
    persistent: isPersistentSession(session),
    idleMs: session.idleMs,
  });
  setSessionCookie(reply, minted, request);
  await auditAuth(ctx.meta, request, {
    action: 'password_changed',
    actorId: user.id,
    actorLabel: user.name,
  });
  return OK;
}

export async function enroll2faHandler(
  ctx: AuthContext,
  request: FastifyRequest,
  body: Auth2faEnrollBody,
): Promise<Auth2faEnrollReply> {
  const now = Date.now();
  const { user } = principal(request);
  if (user.totpEnabled) {
    throw new ConflictError('Two-factor authentication is already enabled.');
  }
  // The set-up turns on the grants of a role that waits for it, and locks the person to this authenticator:
  // the session alone (a stolen cookie) may not do that, so the person proves it is them, as disabling asks.
  if (user.passwordHash === null || !(await verifyPassword(user.passwordHash, body.password))) {
    throw invalidCredentials('Invalid password.');
  }

  const enrollment = generateTotpEnrollment(signInNameOf(user.email) ?? user.email);
  // Secret encrypted at rest; not yet active until /auth/2fa/activate.
  await ctx.meta.db
    .updateTable('adminium_users')
    .set({
      totpSecretEncrypted: encryptTotpSecret(enrollment.secret, ctx.totpKey),
      updatedAt: now,
    })
    .where('id', '=', user.id)
    .execute();
  await auditAuth(ctx.meta, request, {
    action: '2fa_enroll_started',
    actorId: user.id,
    actorLabel: user.name,
  });
  // Drawn here, from the server's own encoder: the seed goes to no other service, and to the page once, beside its text.
  const qr = qrCarries(enrollment.otpauthUrl, { page: true }) ? qrSvg(enrollment.otpauthUrl, { page: true }) : null;
  return { data: { secret: enrollment.secret, otpauthUrl: enrollment.otpauthUrl, qrSvg: qr } };
}

export async function activate2faHandler(
  ctx: AuthContext,
  request: FastifyRequest,
  body: Auth2faActivateBody,
): Promise<Auth2faActivateReply> {
  const now = Date.now();
  const { user } = principal(request);
  if (user.totpEnabled) {
    throw new ConflictError('Two-factor authentication is already enabled.');
  }
  if (user.totpSecretEncrypted === null) {
    throw new ConflictError('Enroll first: POST /auth/2fa/enroll.');
  }
  const secret = decryptTotpSecret(user.totpSecretEncrypted, ctx.totpKey);
  if (!verifyTotpCode(secret, body.code, now)) {
    throw invalidCredentials('Invalid authentication code.');
  }

  const recoveryCodes = generateRecoveryCodes();
  await usersRepo(ctx.meta).setRecoveryCodes(user.id, await hashRecoveryCodes(recoveryCodes), now);
  await ctx.meta.db
    .updateTable('adminium_users')
    .set({ totpEnabled: writeBool(ctx.meta, true), updatedAt: now })
    .where('id', '=', user.id)
    .execute();
  // The app's staff rows that name the person say they have one now.
  if (request.server.hasDecorator('secondFactors')) await request.server.secondFactors.changed(user.id, true);
  await auditAuth(ctx.meta, request, {
    action: '2fa_enrolled',
    actorId: user.id,
    actorLabel: user.name,
  });
  return { data: { recoveryCodes } };
}

export async function disable2faHandler(
  ctx: AuthContext,
  request: FastifyRequest,
  body: Auth2faDisableBody,
): Promise<OkReply> {
  const now = Date.now();
  const { user } = principal(request);
  // The other half of `auth.require2fa`: a workspace that requires a second
  // factor cannot have accounts opting out of it. Checked before the password
  // verify — the answer does not depend on the credential, and it spares the
  // argon2 cost on a call that was never going to succeed.
  if (await settingsRepo(ctx.meta).get('auth.require2fa')) {
    throw new ForbiddenError('This server requires two-factor authentication.');
  }
  // …nor a person whose role needs one walking back out of it.
  if (await rolesNeedSecondFactor(ctx.meta, user)) {
    throw new ForbiddenError('A role you hold needs two-factor authentication.');
  }
  if (user.passwordHash === null || !(await verifyPassword(user.passwordHash, body.password))) {
    throw invalidCredentials('Invalid password.');
  }
  if (body.code !== undefined && user.totpSecretEncrypted !== null) {
    const secret = decryptTotpSecret(user.totpSecretEncrypted, ctx.totpKey);
    if (!verifyTotpCode(secret, body.code, now)) {
      throw invalidCredentials('Invalid authentication code.');
    }
  }

  await usersRepo(ctx.meta).setRecoveryCodes(user.id, null, now);
  await ctx.meta.db
    .updateTable('adminium_users')
    .set({
      totpEnabled: writeBool(ctx.meta, false),
      totpSecretEncrypted: null,
      updatedAt: now,
    })
    .where('id', '=', user.id)
    .execute();
  if (request.server.hasDecorator('secondFactors')) await request.server.secondFactors.changed(user.id, false);
  await auditAuth(ctx.meta, request, {
    action: '2fa_disabled',
    actorId: user.id,
    actorLabel: user.name,
  });
  return OK;
}

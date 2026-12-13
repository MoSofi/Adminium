// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The words of Settings → Mailboxes that more than one screen says: the mail
 * hosts a person can pick, the steps of a connect, what each failure means and
 * what to do about it, a mailbox's health, and the four ways to connect one.
 */
import { getI18nInstance, t } from '../../i18n/t.js';
import type { MailboxFailure, MailboxFailureCode, MailboxHealth, MailboxStep, MailboxWay, MailboxWayReason } from './mailboxesApi.js';

export function activeLocale(): string {
  return getI18nInstance()?.language ?? 'en-US';
}

/** A moment, with its weekday: "Tue 17 Nov 10:32" in English. */
export function when(at: number, locale = activeLocale()): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(at));
}

/** An hour of the day, for the 24-hour chart's axis. */
export function hourOf(at: number, locale = activeLocale()): string {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(at));
}

// ─── mail hosts ─────────────────────────────────────────────────────────────

export const PROVIDERS = ['own', 'google', 'microsoft', 'icloud', 'yahoo', 'qq', 'n163'] as const;
export type Provider = (typeof PROVIDERS)[number];

/** The incoming server each host gives; `own` keeps what the person typed. */
export const PROVIDER_HOSTS: Record<Exclude<Provider, 'own'>, string> = {
  google: 'imap.gmail.com',
  microsoft: 'outlook.office365.com',
  icloud: 'imap.mail.me.com',
  yahoo: 'imap.mail.yahoo.com',
  qq: 'imap.qq.com',
  n163: 'imap.163.com',
};

const DOMAINS: Record<string, Provider> = {
  'gmail.com': 'google',
  'googlemail.com': 'google',
  'outlook.com': 'microsoft',
  'hotmail.com': 'microsoft',
  'live.com': 'microsoft',
  'msn.com': 'microsoft',
  'icloud.com': 'icloud',
  'me.com': 'icloud',
  'mac.com': 'icloud',
  'yahoo.com': 'yahoo',
  'qq.com': 'qq',
  'foxmail.com': 'qq',
  '163.com': 'n163',
};

/** The host an address's domain points to, as a guess: null for a domain of its own. */
export function guessProvider(address: string): Provider | null {
  const domain = (address.split('@')[1] ?? '').trim().toLowerCase();
  return DOMAINS[domain] ?? null;
}

export function providerLabel(provider: Provider): string {
  switch (provider) {
    case 'own':
      return t('studio:mailboxes.provider.own', 'Own server');
    case 'google':
      return t('studio:mailboxes.provider.google', 'Google');
    case 'microsoft':
      return t('studio:mailboxes.provider.microsoft', 'Microsoft 365');
    case 'icloud':
      return t('studio:mailboxes.provider.icloud', 'iCloud');
    case 'yahoo':
      return t('studio:mailboxes.provider.yahoo', 'Yahoo');
    case 'qq':
      return t('studio:mailboxes.provider.qq', 'QQ Mail');
    case 'n163':
      return t('studio:mailboxes.provider.n163', '163 Mail');
  }
}

/** What the password box is called at each host: an app password, an authorisation code… */
export function passwordLabel(provider: Provider): string {
  switch (provider) {
    case 'google':
    case 'yahoo':
      return t('studio:mailboxes.password.app', 'App password');
    case 'icloud':
      return t('studio:mailboxes.password.appSpecific', 'App-specific password');
    case 'qq':
    case 'n163':
      return t('studio:mailboxes.password.code', 'Authorization code (授权码)');
    case 'microsoft':
      return t('studio:mailboxes.password.plain', 'Password');
    case 'own':
      return t('studio:mailboxes.password.own', 'Password or app password');
  }
}

/** How to get the password each host takes, step by step. The Chinese hosts' own words follow (`zh`). */
export function providerHelp(provider: Provider): { title: string; lines: string[]; zh: string | null } {
  switch (provider) {
    case 'own':
      return {
        title: t('studio:mailboxes.help.own.title', 'Using your own mail server'),
        lines: [
          t('studio:mailboxes.help.own.1', 'Use the mailbox’s password, or an app password if your host offers them.'),
          t('studio:mailboxes.help.own.2', 'If the server is not right, ask whoever runs your mail for the incoming (IMAP) server.'),
        ],
        zh: null,
      };
    case 'google':
      return {
        title: t('studio:mailboxes.help.google.title', 'Google or Gmail'),
        lines: [
          t('studio:mailboxes.help.google.1', 'Turn on 2-Step Verification for the account.'),
          t('studio:mailboxes.help.google.2', 'Create an app password in Google Account › Security › App passwords.'),
          t('studio:mailboxes.help.google.3', 'Paste the 16-letter app password here.'),
        ],
        zh: null,
      };
    case 'microsoft':
      return {
        title: t('studio:mailboxes.help.microsoft.title', 'Microsoft 365 or Outlook.com'),
        lines: [
          t('studio:mailboxes.help.microsoft.1', 'Most Microsoft 365 organisations have password sign-in for mailboxes switched off.'),
          t('studio:mailboxes.help.microsoft.2', 'If yours does, this test is refused. Sign in with Microsoft comes in a later version.'),
        ],
        zh: null,
      };
    case 'icloud':
      return {
        title: t('studio:mailboxes.help.icloud.title', 'iCloud Mail'),
        lines: [
          t('studio:mailboxes.help.icloud.1', 'Sign in at account.apple.com and open Sign-In and Security.'),
          t('studio:mailboxes.help.icloud.2', 'Choose App-Specific Passwords and create one for Adminium.'),
          t('studio:mailboxes.help.icloud.3', 'Paste it here. Your Apple Account password will not work.'),
        ],
        zh: null,
      };
    case 'yahoo':
      return {
        title: t('studio:mailboxes.help.yahoo.title', 'Yahoo Mail'),
        lines: [
          t('studio:mailboxes.help.yahoo.1', 'Open Account security in your Yahoo account.'),
          t('studio:mailboxes.help.yahoo.2', 'Choose Generate app password and name it Adminium.'),
          t('studio:mailboxes.help.yahoo.3', 'Paste it here.'),
        ],
        zh: null,
      };
    case 'qq':
      return {
        title: t('studio:mailboxes.help.qq.title', 'QQ Mail'),
        lines: [
          t('studio:mailboxes.help.qq.1', 'In QQ Mail, open Settings › Account.'),
          t('studio:mailboxes.help.qq.2', 'Turn on the IMAP/SMTP service and generate an authorization code.'),
          t('studio:mailboxes.help.qq.3', 'Paste the authorization code here, not your QQ password.'),
        ],
        // The host's own words, in the language its screens use: never translated.
        zh: '在 QQ 邮箱「设置 › 账号」中开启 IMAP/SMTP 服务，并生成授权码。请在此填写授权码，不要填写 QQ 密码。',
      };
    case 'n163':
      return {
        title: t('studio:mailboxes.help.n163.title', '163 Mail'),
        lines: [
          t('studio:mailboxes.help.n163.1', 'In 163 Mail, open Settings › POP3/SMTP/IMAP.'),
          t('studio:mailboxes.help.n163.2', 'Turn on the IMAP/SMTP service and set an authorization code.'),
          t('studio:mailboxes.help.n163.3', 'Paste the authorization code here, not your login password.'),
        ],
        zh: '在 163 邮箱「设置 › POP3/SMTP/IMAP」中开启 IMAP/SMTP 服务，并设置授权码。请在此填写授权码，不要填写登录密码。',
      };
  }
}

// ─── a connect's steps and failures ─────────────────────────────────────────

export function stepLabel(step: MailboxStep): string {
  switch (step) {
    case 'find':
      return t('studio:mailboxes.step.find', 'Find the server');
    case 'secure':
      return t('studio:mailboxes.step.secure', 'Open a secure connection');
    case 'sign-in':
      return t('studio:mailboxes.step.signIn', 'Sign in');
    case 'open':
      return t('studio:mailboxes.step.open', 'Open the inbox');
    case 'read':
      return t('studio:mailboxes.step.read', 'Read the newest message');
  }
}

/** What went wrong, in a heading. */
export function failureTitle(code: MailboxFailureCode | 'numbering-changed'): string {
  switch (code) {
    case 'not-found':
      return t('studio:mailboxes.failure.notFound', 'The mail server could not be found');
    case 'network-policy':
      return t('studio:mailboxes.failure.networkPolicy', 'This server may not connect to that address');
    case 'refused':
      return t('studio:mailboxes.failure.refused', 'The mail server refused the connection');
    case 'timeout':
      return t('studio:mailboxes.failure.timeout', 'The mail server did not answer in time');
    case 'tls':
      return t('studio:mailboxes.failure.tls', 'The secure connection failed');
    case 'no-starttls':
      return t('studio:mailboxes.failure.noStarttls', 'The mail server offers no secure connection on port 143');
    case 'not-imap':
      return t('studio:mailboxes.failure.notImap', 'That is not an IMAP mail server');
    case 'login-disabled':
      return t('studio:mailboxes.failure.loginDisabled', 'The mail server does not take passwords');
    case 'auth':
      return t('studio:mailboxes.failure.auth', 'The server refused the password');
    case 'no-inbox':
      return t('studio:mailboxes.failure.noInbox', 'The inbox could not be opened');
    case 'dropped':
      return t('studio:mailboxes.failure.dropped', 'The mail server closed the connection');
    case 'numbering-changed':
      return t('studio:mailboxes.failure.numbering', 'The mail server renumbered the mailbox');
    case 'signed-out':
      return t('studio:mailboxes.failure.signedOut', 'The sign-in has ended');
    case 'app-refused':
      return t('studio:mailboxes.failure.appRefused', 'The provider refused your app');
    case 'no-access':
      return t('studio:mailboxes.failure.noAccess', 'This sign-in may not read the mailbox');
    case 'rate-limited':
      return t('studio:mailboxes.failure.rateLimited', 'The provider asked to slow down');
    case 'provider-error':
      return t('studio:mailboxes.failure.providerError', 'The provider answered with an error');
    case 'unreachable':
      return t('studio:mailboxes.failure.unreachable', 'The provider could not be reached');
  }
}

/** What to do about it: one or more plain steps. */
export function failureAdvice(failure: Pick<MailboxFailure, 'code'>, provider: Provider): string[] {
  switch (failure.code) {
    case 'not-found':
      return [t('studio:mailboxes.advice.notFound', 'Check the incoming server’s name. Your mail host lists it in its IMAP settings.')];
    case 'network-policy':
      return [
        t(
          'studio:mailboxes.advice.networkPolicy',
          'This server is set to connect only to public addresses, and that name leads to a private or reserved one. Use the mail server’s public name, or ask whoever runs this server.',
        ),
      ];
    case 'refused':
    case 'timeout':
      return [t('studio:mailboxes.advice.reach', 'Check the server and the port: 993 for TLS, 143 for STARTTLS. A firewall may be in the way.')];
    case 'tls':
      return [t('studio:mailboxes.advice.tls', 'The server’s certificate is not trusted for that name. Use the exact name the certificate is for, often the one your mail host lists.')];
    case 'no-starttls':
      return [t('studio:mailboxes.advice.noStarttls', 'Adminium never signs in without encryption. Use port 993 instead.')];
    case 'not-imap':
      return [t('studio:mailboxes.advice.notImap', 'Something answered on that port, but not a mail server. Check the incoming server and the port.')];
    case 'login-disabled':
    case 'auth': {
      const lines = [
        t('studio:mailboxes.advice.appPassword', 'If this mailbox uses two-step sign-in, create an app password and use it instead of the normal password.'),
        t('studio:mailboxes.advice.imapOn', 'Check that IMAP is switched on for this mailbox in your mail host’s settings.'),
      ];
      if (provider === 'microsoft') lines.push(t('studio:mailboxes.advice.microsoftSignIn', 'Microsoft 365 has password sign-in switched off. Connect it with Sign in with Microsoft instead.'));
      return lines;
    }
    case 'no-inbox':
      return [t('studio:mailboxes.advice.noInbox', 'The account signed in but has no inbox to read. Check that it is a mailbox, not an alias.')];
    case 'dropped':
      return [t('studio:mailboxes.advice.dropped', 'Try again in a minute. If it keeps happening, the mail host may be limiting connections.')];
    case 'signed-out':
      return [t('studio:mailboxes.advice.signedOut', 'Sign in again as the same account. Nothing is lost: mail waits in the mailbox until then.')];
    case 'app-refused':
      return [t('studio:mailboxes.advice.appRefused', 'The client secret may have ended or been replaced. Create a new one in your app and paste it here.')];
    case 'no-access':
      return [t('studio:mailboxes.advice.noAccess', 'A permission was taken back, or the account lost its access to this mailbox. Sign in again as someone who can open it.')];
    case 'rate-limited':
    case 'provider-error':
    case 'unreachable':
      return [t('studio:mailboxes.advice.provider', 'Adminium tries again every minute. Nothing is lost: mail waits in the mailbox.')];
  }
}

// ─── health ─────────────────────────────────────────────────────────────────

export type HealthTone = 'pos' | 'info' | 'warn' | 'danger' | 'neutral';

export function healthWords(health: MailboxHealth): { label: string; tone: HealthTone } {
  switch (health) {
    case 'healthy':
      return { label: t('studio:mailboxes.health.healthy', 'Healthy'), tone: 'pos' };
    case 'catching-up':
      return { label: t('studio:mailboxes.health.catchingUp', 'Catching up'), tone: 'info' };
    case 'held-back':
      return { label: t('studio:mailboxes.health.heldBack', 'Waiting for the app'), tone: 'info' };
    case 'waiting-for-app':
      return { label: t('studio:mailboxes.health.noApp', 'No app reads it'), tone: 'warn' };
    case 'failing':
      return { label: t('studio:mailboxes.health.failing', 'Not receiving mail'), tone: 'danger' };
    case 'needs-person':
      return { label: t('studio:mailboxes.health.needsPerson', 'Stopped: needs you'), tone: 'warn' };
    case 'off':
      return { label: t('studio:mailboxes.health.off', 'Off on this server'), tone: 'neutral' };
  }
}

// ─── the four ways ──────────────────────────────────────────────────────────

export function wayName(way: MailboxWay): string {
  switch (way) {
    case 'imap':
      return t('studio:mailboxes.way.imap', 'Mailbox login');
    case 'microsoft':
      return t('studio:mailboxes.way.microsoft', 'Sign in with Microsoft');
    case 'google':
      return t('studio:mailboxes.way.google', 'Sign in with Google');
    case 'resend':
      return t('studio:mailboxes.way.resend', 'Resend address');
  }
}

export function wayWho(way: MailboxWay): string {
  switch (way) {
    case 'imap':
      return t('studio:mailboxes.wayWho.imap', 'Any mailbox with IMAP. Works everywhere, including the desktop app.');
    case 'microsoft':
      return t('studio:mailboxes.wayWho.microsoft', 'Microsoft 365 and Outlook.com, with no password stored.');
    case 'google':
      return t('studio:mailboxes.wayWho.google', 'Google Workspace organisations. Personal Gmail can use Mailbox login.');
    case 'resend':
      return t('studio:mailboxes.wayWho.resend', 'A new address you forward mail to. No DNS changes.');
  }
}

export function wayReason(reason: MailboxWayReason): string {
  switch (reason) {
    case 'later':
      return t('studio:mailboxes.wayReason.later', 'Comes in a later version.');
    case 'network-off':
      return t('studio:mailboxes.wayReason.networkOff', 'Unavailable: network features are off on this server (ADMINIUM_NETWORK_FEATURES=off).');
    case 'trial-mode':
      return t('studio:mailboxes.wayReason.trial', 'Off on a trial server: it reads no mailbox.');
    case 'hosted-mode':
      return t('studio:mailboxes.wayReason.hosted', 'Switched off by whoever runs this server.');
  }
}

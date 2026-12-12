// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Whether the saved mail server signs in to Microsoft 365 with a password,
 * which Microsoft plans to turn off by default at the end of December 2026:
 * https://techcommunity.microsoft.com/blog/exchange/updated-exchange-online-smtp-auth-basic-authentication-deprecation-timeline/4489835
 *
 * Counted, from Microsoft's endpoint lists:
 *   - worldwide: `smtp.office365.com` and the other `office365.com` names;
 *   - US government: `outlook.office365.us`, `outlook-dod.office365.us`,
 *     `webmail.apps.mil`;
 *   - China (21Vianet): `*.partner.outlook.cn`.
 *
 * Left out on purpose:
 *   - `*.mail.protection.*`: the relay and Direct Send hosts, which take no
 *     password, so this change does not reach them;
 *   - `smtp-mail.outlook.com`: personal Outlook.com, a different service that
 *     already requires modern sign-in.
 */

const RELAY_HOST = /(?:^|\.)mail\.protection\./;
const SUBMISSION_HOST = /(?:^|\.)(?:office365\.(?:com|us)|partner\.outlook\.cn)$/;
const DOD_WEBMAIL_HOST = 'webmail.apps.mil';

/** True for a Microsoft 365 host that takes a password sign-in over SMTP. */
export function isMicrosoft365SmtpHost(smtpHost: string): boolean {
  const host = smtpHost.trim().toLowerCase().replace(/\.$/, '');
  if (RELAY_HOST.test(host)) return false;
  return host === DOD_WEBMAIL_HOST || SUBMISSION_HOST.test(host);
}

/** A saved mail server with no username sends without signing in, so the change does not reach it. */
export function signsInToMicrosoft365WithPassword(host: string | null, user: string | null): boolean {
  if (host === null || user === null || user.trim() === '') return false;
  return isMicrosoft365SmtpHost(host);
}

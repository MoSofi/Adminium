// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { isMicrosoft365SmtpHost, signsInToMicrosoft365WithPassword } from './microsoftSmtp.js';

describe('isMicrosoft365SmtpHost', () => {
  it.each([
    'smtp.office365.com',
    'SMTP.Office365.COM',
    ' smtp.office365.com ',
    'smtp.office365.com.',
    'outlook.office365.com',
    'smtp-legacy.office365.com',
    'outlook.office365.us',
    'outlook-dod.office365.us',
    'webmail.apps.mil',
    'smtp.partner.outlook.cn',
  ])('counts %s', (host) => {
    expect(isMicrosoft365SmtpHost(host)).toBe(true);
  });

  it.each([
    'smtp.acme.io',
    'smtp.gmail.com',
    'smtp.postmarkapp.com',
    'email-smtp.eu-west-1.amazonaws.com',
    '127.0.0.1',
    // Personal Outlook.com is a different service.
    'smtp-mail.outlook.com',
    // The relay and Direct Send hosts take no password.
    'contoso-com.mail.protection.outlook.com',
    'contoso-com.mail.protection.office365.us',
    'contoso-com.mail.protection.partner.outlook.cn',
    // Names that only look like Microsoft's.
    'smtp.office365.com.example.org',
    'notoffice365.com',
    'smtp.office365.co',
    'apps.mil',
  ])('does not count %s', (host) => {
    expect(isMicrosoft365SmtpHost(host)).toBe(false);
  });
});

describe('signsInToMicrosoft365WithPassword', () => {
  it('is true for a Microsoft host with a username', () => {
    expect(signsInToMicrosoft365WithPassword('smtp.office365.com', 'mail@acme.io')).toBe(true);
  });

  it('is false for another host with a username', () => {
    expect(signsInToMicrosoft365WithPassword('smtp.acme.io', 'mail@acme.io')).toBe(false);
  });

  it.each(['', '   ', null])('is false when the username is %j, since nothing signs in', (user) => {
    expect(signsInToMicrosoft365WithPassword('smtp.office365.com', user)).toBe(false);
  });

  it('is false when no mail server is saved', () => {
    expect(signsInToMicrosoft365WithPassword(null, null)).toBe(false);
  });
});

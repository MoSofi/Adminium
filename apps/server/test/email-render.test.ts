// SPDX-License-Identifier: MIT
/**
 * Email renderer + built-in template seed.
 *
 * WHY THE SNAPSHOTS RUN THROUGH A STUB TRANSLATOR. The snapshots need
 * `password-reset` snapshotted in `en_US`, `de_DE` and `ar_EG`, and what those
 * three pin is LAYOUT: the `lang`/`dir` attributes, the alignment flip, and
 * the block structure the built-in actually declares. Feeding them the live
 * translator would make every future translation commit rewrite three
 * snapshots for reasons that have nothing to do with rendering, so the
 * snapshots use a deterministic ICU-lite stub over the built-ins' OWN
 * `defaultValue` copy — the real block structure, pinned text. The live
 * `createServerI18n` path is asserted separately, and behaviourally, by the
 * override test below.
 */
import { DESK_CONFIRM_ASK_MAIL_KEY, DESK_CONFIRM_MAIL_KEY, DESK_LINK_MAIL_KEY } from '../src/desk/mail/customer-mail.js';
import { DESK_CC_TEMPLATE_KEY, DESK_FOLLOW_UP_TEMPLATE_KEY, DESK_RECEIVED_TEMPLATE_KEY, DESK_REPLY_TEMPLATE_KEY, DESK_SOLVED_TEMPLATE_KEY, DESK_SURVEY_TEMPLATE_KEY } from '../src/desk/mail/send.js';
import { DESK_WEEK_TEMPLATE_KEY } from '../src/desk/notices.js';
import BetterSqlite3 from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import {
  createSqliteMetaDb,
  emailTemplatesRepo,
  firstRun,
  initMetaDb,
  translationsRepo,
  type MetaDb,
} from '@adminium/meta';
import { BUILTIN_LOCALE_IDS } from '@adminium/i18n';

import {
  BUILTIN_EMAIL_TEMPLATE_KEYS,
  BUILTIN_EMAIL_TEMPLATE_VARS,
  builtinEmailTemplates,
  emailChangedLines,
  resolveEmailTemplate,
  seedBuiltinEmailTemplates,
  translatorForLocale,
  type BuiltinEmailTemplate,
} from '../src/email/builtins.js';
import { DARK_MAIL_COLOURS, DARK_MAIL_STYLE, renderEmail } from '../src/email/render.js';
import {
  BOARD_EMAIL_TEMPLATE_KEY,
  DOCUMENT_READY_TEMPLATE_KEY,
  BOOKING_CONFIRMATION_TEMPLATE_KEY,
  EMAIL_CHANGED_TEMPLATE_KEY,
  EMAIL_CHANGE_CONFIRM_TEMPLATE_KEY,
  SIGN_IN_LINK_TEMPLATE_KEY,
  DETAILS_DELETED_TEMPLATE_KEY,
  PAYMENT_LINK_TEMPLATE_KEY,
  PAYMENT_RECEIPT_TEMPLATE_KEY,
  SIGN_UP_CONFIRM_TEMPLATE_KEY,
  MEMBERSHIP_CANCEL_RECEIVED_TEMPLATE_KEY,
  MEMBERSHIP_ENDING_TEMPLATE_KEY,
  MEMBERSHIP_TRIAL_REMINDER_TEMPLATE_KEY,
  MEMBERSHIP_RENEWAL_REMINDER_TEMPLATE_KEY,
  MEMBERSHIP_COOLING_OFF_TEMPLATE_KEY,
  MEMBERSHIP_CANCEL_DECISION_TEMPLATE_KEY,
  MEMBERSHIP_FORM_ENDING_TEMPLATE_KEY,
  MEMBERSHIP_PRICE_OFFER_TEMPLATE_KEY,
  MEMBERSHIP_PRICE_NOTICE_TEMPLATE_KEY,
  STILL_RIGHT_TEMPLATE_KEY,
  CHAT_REPLY_TEMPLATE_KEY,
  CONNECT_LINK_TEMPLATE_KEY,
  ACCOUNT_CONNECTED_TEMPLATE_KEY,
  TEXT_MARKETING_CONFIRM_TEMPLATE_KEY,
  SIGN_IN_CODE_TEMPLATE_KEY,
  NOTIFICATION_EMAIL_TEMPLATE_KEY,
  PASSWORD_RESET_TEMPLATE_KEY,
  USER_INVITE_TEMPLATE_KEY,
  PERSON_LINK_CONFIRM_TEMPLATE_KEY,
  SURFACE_INVITE_TEMPLATE_KEY,
  CHILD_LOGIN_TEMPLATE_KEY,
  CHILD_LOGIN_ASKED_TEMPLATE_KEY,
  CHILD_LOGIN_AGAIN_TEMPLATE_KEY,
} from '../src/email/send.js';

const RESET_URL = 'https://admin.example.com/reset?token=abc123&x=1';

/**
 * ICU-lite: return the call's `defaultValue` with `{arg}` filled from the same
 * options bag, which is exactly what intl-messageformat does for the
 * plain-argument messages the built-ins use. Anything richer (plural/select)
 * would be a second parser, and the built-ins deliberately contain none.
 */
function stubT(key: string, opts?: Record<string, unknown>): string {
  const source = typeof opts?.['defaultValue'] === 'string' ? (opts['defaultValue'] as string) : key;
  return source.replaceAll(/\{(\w+)\}/g, (whole, name: string) => {
    const value = opts?.[name];
    return typeof value === 'string' ? value : whole;
  });
}

function builtins(): BuiltinEmailTemplate[] {
  return builtinEmailTemplates(stubT as never);
}

function builtin(key: string): BuiltinEmailTemplate {
  const found = builtins().find((tpl) => tpl.key === key);
  if (found === undefined) throw new Error(`no built-in template ${key}`);
  return found;
}

const RESET_VARS = {
  appName: 'Adminium',
  name: 'Ava Reyes',
  email: 'ava@example.com',
  resetUrl: RESET_URL,
  expiresInMinutes: '30',
};

async function makeMeta(): Promise<MetaDb> {
  const meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
  await initMetaDb(meta);
  await firstRun(meta);
  return meta;
}

describe('renderEmail — password-reset snapshots', () => {
  it.each([
    ['en_US', 'ltr'],
    ['de_DE', 'ltr'],
    ['ar_EG', 'rtl'],
  ] as const)('renders password-reset for %s', (locale, dir) => {
    const rendered = renderEmail({
      document: builtin('password-reset'),
      locale,
      vars: RESET_VARS,
      dir,
    });
    expect(rendered).toMatchSnapshot();
  });
});

describe('renderEmail — direction', () => {
  it('flips the wrapper and every block for RTL', () => {
    const rtl = renderEmail({
      document: builtin('password-reset'),
      locale: 'ar_EG',
      vars: RESET_VARS,
      dir: 'rtl',
    });
    expect(rtl.html).toContain('<html lang="ar-EG" dir="rtl">');
    expect(rtl.html).toContain('text-align:right;');
    expect(rtl.html).not.toContain('text-align:left;');

    const ltr = renderEmail({
      document: builtin('password-reset'),
      locale: 'en_US',
      vars: RESET_VARS,
      dir: 'ltr',
    });
    expect(ltr.html).toContain('<html lang="en-US" dir="ltr">');
    expect(ltr.html).toContain('text-align:left;');
    expect(ltr.html).not.toContain('text-align:right;');
  });
});

describe('renderEmail — a foot with a street or a phone that nobody gave', () => {
  const FOOTS = [
    '{{appName}} · {{street|}} · {{town|}} · {{phone|}}',
    '{{appName}} · {{street|}}, {{town|}} · {{phone|}}. You are getting this because you booked with us.',
    '{{appName}} · {{street|}} · {{town|}} · {{phone|}}. تصلك هذه الرسالة لأنك حجزت لدينا.',
    '{{appName}} · {{street|}}\n{{phone|}} · {{town|}}\n{{hours|}}\n您收到这封邮件，是因为您下了订单。',
  ];
  const mail = (foot: string, vars: Record<string, string>, dir: 'ltr' | 'rtl', legacy: boolean) =>
    renderEmail({
      document: { subject: 'Booked', preheader: '', blocks: [{ block: 'email.text', id: 'a', data: { text: 'See you soon.' } }, ...(legacy ? [{ block: 'email.footer', id: 'f', data: { text: foot } }] : [])], footer: legacy ? '' : foot },
      locale: dir === 'rtl' ? 'ar_EG' : 'en_US',
      vars,
      dir,
    });

  it.each(['ltr', 'rtl'] as const)('leaves no joint behind in the page or in the text (%s), written as the foot or as an older foot block', (dir) => {
    for (const foot of FOOTS) {
      for (const legacy of [false, true]) {
        for (const vars of [{ town: 'Sitges' }, { phone: '555 0100' }, { street: 'Quay 4', town: '' }, {}] as Record<string, string>[]) {
          const sent = mail(foot, { appName: 'Bay Tours', ...vars }, dir, legacy);
          const shown = [sent.text, sent.html.slice(sent.html.lastIndexOf('<p style=')).replaceAll('<br>', '\n').replaceAll(/<[^>]*>/g, '')];
          for (const text of shown) {
            const read = text.replaceAll(/[\u2066-\u2069]/g, '');
            expect(read).toContain('Bay Tours');
            for (const value of Object.values(vars)) expect(read).toContain(value);
            expect(read).not.toMatch(/·\s*[·,.\n]|·\s*$|,\s*[·,.]|\{\{/);
          }
        }
      }
    }
  });
});

describe('renderEmail — a value in a right-to-left mail', () => {
  const VARS = { phone: '+49 341 0000 990', number: '2026-0042-R', plain: 'R1042', name: 'جوليا سومر', url: 'https://bikes.example/s/AbC/', address: 'desk@bikes.example', lines: 'شارع النيل 4\n+20 2 5550 101' };
  const document = {
    subject: 'طلبك رقم {{number}}',
    preheader: 'اتصل بنا: {{phone}}',
    footer: 'هاتف {{phone}}',
    blocks: [
      { block: 'email.heading', data: { text: 'مرحبًا {{name}}' } },
      { block: 'email.text', data: { paras: ['طلبك رقم {{number}} ({{plain}}) جاهز. اتصل بنا على {{phone}} أو {{address}}.', '{{lines}}', 'تابع هنا: {{url}}'] } },
      { block: 'email.button', data: { label: 'طلب {{number}}', url: '{{url}}' } },
    ],
  };
  const draw = (dir: 'ltr' | 'rtl') => renderEmail({ document, locale: 'ar_EG', vars: VARS, dir });

  it('stands in its own direction: a phone number and an order number are not read backwards', () => {
    const { html, text, subject } = draw('rtl');
    expect(html).toContain('اتصل بنا على <span dir="ltr">+49 341 0000 990</span>');
    expect(html).toContain('طلبك رقم <span dir="ltr">2026-0042-R</span> (R1042) جاهز');
    expect(html).toContain('هاتف <span dir="ltr">+49 341 0000 990</span>');
    // No mark a reader would copy with the number.
    expect(html.slice(html.indexOf('<table'))).not.toMatch(/[\u2066-\u2069]/);
    expect(text).toContain('على \u2066+49 341 0000 990\u2069 أو desk@bikes.example.');
    expect(renderEmail({ document: { ...document, subject: 'اتصل بنا: {{phone}}' }, locale: 'ar_EG', vars: VARS, dir: 'rtl' }).subject).toBe('اتصل بنا: \u2066+49 341 0000 990\u2069');
    // Each line its own: the marks end with the line, and so does the element.
    expect(text).toContain('شارع النيل 4\n\u2066+20 2 5550 101\u2069');
    expect(html).toContain('شارع النيل 4<br><span dir="ltr">+20 2 5550 101</span>');
    expect(subject).toBe('طلبك رقم 2026-0042-R');
  });

  it('puts no mark beside a code in the plain text, where a person would copy it along', () => {
    const paras = ['رمزك {{gift}}', 'طلبك {{number}}', 'رمز {{digits}}', 'رمز {{word}}', 'هاتف {{phone}}'];
    const { html, text, subject } = renderEmail({ document: { subject: 'رمزك {{gift}}', blocks: [{ block: 'email.text', data: { paras } }] }, locale: 'ar_EG', vars: { ...VARS, gift: '7K3M-9QXA', digits: '482913', word: 'WELCOME-10' }, dir: 'rtl' });
    expect(text).toContain('رمزك 7K3M-9QXA\n\nطلبك 2026-0042-R\n\nرمز 482913\n\nرمز WELCOME-10\n\nهاتف \u2066+49 341 0000 990\u2069');
    expect(subject).toBe('رمزك 7K3M-9QXA');
    expect(html).toContain('<span dir="ltr">7K3M-9QXA</span>');
  });

  it('leaves an address whole that the template writes around a value, and a code it writes the other half of', () => {
    const paras = ['https://shop.example/orders/{{number}}', 'https://shop.example/{{number}}/{{phone}}', '{{number}}@shop.example', 'INV-{{number}}', '{{number}}-B', '#{{phone}}'];
    const { html, text } = renderEmail({ document: { subject: 'x', blocks: [{ block: 'email.text', data: { paras } }] }, locale: 'ar_EG', vars: VARS, dir: 'rtl' });
    for (const whole of ['https://shop.example/orders/2026-0042-R', 'https://shop.example/2026-0042-R/+49 341 0000 990', '2026-0042-R@shop.example', 'INV-2026-0042-R', '2026-0042-R-B']) {
      expect(html).toContain(`>${whole}<`);
      expect(text).toContain(`${whole}\n`);
    }
    // A sign before a number is no address.
    expect(html).toContain('#<span dir="ltr">+49 341 0000 990</span>');
  });

  it('leaves a value in Arabic, a single word and every address to open as they are', () => {
    const { html, text } = draw('rtl');
    expect(html).toContain('مرحبًا جوليا سومر');
    expect(html).toContain('href="https://bikes.example/s/AbC/"');
    expect(text).toContain(': https://bikes.example/s/AbC/\n');
    // In a plain text nothing stands against an address, or the link a mail program makes of it would take it in.
    expect(text).toContain('تابع هنا: https://bikes.example/s/AbC/');
  });

  it('changes nothing in a left-to-right mail', () => {
    const { html, text, subject } = draw('ltr');
    expect(html).not.toContain('<span dir="ltr">');
    expect(`${text}${subject}`).not.toMatch(/[\u2066-\u2069]/);
  });
});

describe('renderEmail — the server’s own mail in a dark mail client', () => {
  it('carries a dark stylesheet keyed to its own inline colours; a template a person built keeps one palette', () => {
    const own = renderEmail({ document: builtin('password-reset'), locale: 'en_US', vars: RESET_VARS, dir: 'ltr', serverMail: true });
    expect(own.html).toContain('<meta name="color-scheme" content="light dark">');
    expect(own.html).toContain(DARK_MAIL_STYLE);
    expect(own.html).toContain('<body class="adm-mail"');
    expect(own.html).toContain('class="adm-mail-card"');
    // Every light colour the renderer writes has its dark one.
    for (const { light, dark } of DARK_MAIL_COLOURS) {
      expect(DARK_MAIL_STYLE).toContain(light);
      expect(DARK_MAIL_STYLE).toContain(dark);
    }
    // Outlook on Windows reads a button's padding from its own property.
    expect(own.html).toContain('mso-padding-alt:12px 24px;');
    // The plain text is the same either way.
    const plain = renderEmail({ document: builtin('password-reset'), locale: 'en_US', vars: RESET_VARS, dir: 'ltr' });
    expect(plain.text).toBe(own.text);
    expect(plain.html).not.toContain('prefers-color-scheme');
    expect(plain.html).not.toContain('adm-mail');
  });
});

describe('renderEmail — interpolation', () => {
  it('HTML-escapes interpolated values and leaves the text part raw', () => {
    const rendered = renderEmail({
      template: {
        subject: 'Hello {{name}}',
        blocks: [{ block: 'email.text', data: { text: 'Signed, {{name}}' } }],
      },
      locale: 'en_US',
      vars: { name: '<img src=x onerror="alert(1)">' },
      dir: 'ltr',
    });
    expect(rendered.html).not.toContain('<img src=x');
    expect(rendered.html).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    expect(rendered.text).toContain('Signed, <img src=x onerror="alert(1)">');
  });

  it('escapes literal template text too, without double-escaping the entities', () => {
    const rendered = renderEmail({
      template: { subject: 's', blocks: [{ block: 'email.text', data: { text: 'a < b & {{v}}' } }] },
      locale: 'en_US',
      vars: { v: 'c > d' },
      dir: 'ltr',
    });
    expect(rendered.html).toContain('a &lt; b &amp; c &gt; d');
    expect(rendered.html).not.toContain('&amp;lt;');
  });

  it('re-emits an unresolved placeholder verbatim rather than blanking it', () => {
    const rendered = renderEmail({
      template: { subject: 's', blocks: [{ block: 'email.text', data: { text: 'go: {{missing}}' } }] },
      locale: 'en_US',
      vars: {},
      dir: 'ltr',
    });
    expect(rendered.html).toContain('go: {{missing}}');
    expect(rendered.text).toContain('go: {{missing}}');
  });

  it('strips CR/LF from the subject (header injection)', () => {
    const rendered = renderEmail({
      template: { subject: 'Reset {{name}}', blocks: [] },
      locale: 'en_US',
      vars: { name: 'Ava\r\nBcc: attacker@example.com' },
      dir: 'ltr',
    });
    expect(rendered.subject).toBe('Reset Ava Bcc: attacker@example.com');
    expect(rendered.subject).not.toContain('\n');
  });
});

describe('renderEmail — unknown blocks', () => {
  it('skips unrecognised block kinds instead of throwing', () => {
    const render = (): ReturnType<typeof renderEmail> =>
      renderEmail({
        template: {
          subject: 's',
          blocks: [
            { block: 'block-line-items', data: { rows: [] } },
            { block: 'email.future-kind', data: { text: 'from a newer build' } },
            'not even an object',
            null,
            { noBlockField: true },
            { block: 'email.text', data: { text: 'survivor' } },
          ],
        },
        locale: 'en_US',
        vars: {},
        dir: 'ltr',
      });
    expect(render).not.toThrow();
    const rendered = render();
    expect(rendered.text.trim()).toBe('survivor');
    expect(rendered.html).not.toContain('from a newer build');
  });

  it('skips a block whose required data is missing', () => {
    const rendered = renderEmail({
      template: {
        subject: 's',
        blocks: [
          { block: 'email.button', data: { label: 'No url here' } },
          { block: 'email.heading', data: {} },
        ],
      },
      locale: 'en_US',
      vars: {},
      dir: 'ltr',
    });
    expect(rendered.text).toBe('');
    expect(rendered.html).not.toContain('No url here');
  });
});

describe('renderEmail — links', () => {
  it('puts the URL in the text part, not only inside an href', () => {
    const rendered = renderEmail({
      document: builtin('password-reset'),
      locale: 'en_US',
      vars: RESET_VARS,
      dir: 'ltr',
    });
    expect(rendered.text).toContain(`Choose a new password: ${RESET_URL}`);
    // The footer repeats it for clients that render HTML but strip buttons.
    expect(rendered.text.match(/https:\/\/admin\.example\.com/g)?.length).toBe(2);
    expect(rendered.html).toContain(`href="${RESET_URL.replaceAll('&', '&amp;')}"`);
  });

  it('neutralises a non-http scheme in the href but keeps it in the text', () => {
    const rendered = renderEmail({
      template: {
        subject: 's',
        blocks: [{ block: 'email.button', data: { label: 'Go', url: '{{url}}' } }],
      },
      locale: 'en_US',
      vars: { url: 'javascript:alert(1)' },
      dir: 'ltr',
    });
    expect(rendered.html).toContain('href="#"');
    expect(rendered.html).not.toContain('javascript:');
    expect(rendered.text).toContain('Go: javascript:alert(1)');
  });
});

describe('seedBuiltinEmailTemplates', () => {
  it('seeds every built-in for every compiled locale, marked as a built-in copy', async () => {
    const meta = await makeMeta();
    try {
      expect(await emailTemplatesRepo(meta).list()).toHaveLength(0);
      await seedBuiltinEmailTemplates(meta, 1_000);
      const rows = await emailTemplatesRepo(meta).list();
      expect(rows).toHaveLength(BUILTIN_EMAIL_TEMPLATE_KEYS.length * BUILTIN_LOCALE_IDS.length);
      expect(rows.every((row) => row.isBuiltinCopy)).toBe(true);
      expect(rows.every((row) => row.enabled)).toBe(true);
      expect(rows.every((row) => row.updatedBy === null)).toBe(true);

      // The stored row keeps the render-time placeholders, not a baked value.
      const reset = await emailTemplatesRepo(meta).findByKeyLocale('password-reset', 'en_US');
      expect(JSON.stringify(reset?.blocks)).toContain('{{resetUrl}}');
      expect(JSON.stringify(reset?.blocks)).toContain('{{expiresInMinutes}}');
      expect(reset?.subject).toBe('Reset your {{appName}} password');
    } finally {
      await meta.db.destroy();
    }
  });

  it('is idempotent — a second boot rewrites nothing', async () => {
    const meta = await makeMeta();
    try {
      await seedBuiltinEmailTemplates(meta, 1_000);
      await seedBuiltinEmailTemplates(meta, 2_000);
      const rows = await emailTemplatesRepo(meta).list();
      expect(rows).toHaveLength(BUILTIN_EMAIL_TEMPLATE_KEYS.length * BUILTIN_LOCALE_IDS.length);
      expect(rows.every((row) => row.updatedAt === 1_000)).toBe(true);
    } finally {
      await meta.db.destroy();
    }
  });

  it('never overwrites a row an admin has edited', async () => {
    const meta = await makeMeta();
    try {
      await emailTemplatesRepo(meta).upsert(
        'password-reset',
        'en_US',
        {
          name: 'Our reset mail',
          subject: 'Hand-written subject',
          blocks: [{ block: 'email.text', data: { text: 'ours' } }],
          enabled: false,
          isBuiltinCopy: false,
          updatedBy: null, // FK to adminium_users; `isBuiltinCopy: false` is the human marker
        },
        500,
      );
      await seedBuiltinEmailTemplates(meta, 1_000);
      const row = await emailTemplatesRepo(meta).findByKeyLocale('password-reset', 'en_US');
      expect(row?.subject).toBe('Hand-written subject');
      expect(row?.enabled).toBe(false);
      expect(row?.isBuiltinCopy).toBe(false);
      expect(row?.updatedAt).toBe(500);
    } finally {
      await meta.db.destroy();
    }
  });

  it('refreshes a stale built-in copy so re-translations reach existing installs', async () => {
    const meta = await makeMeta();
    try {
      await emailTemplatesRepo(meta).upsert(
        'password-reset',
        'en_US',
        {
          name: 'Password reset',
          subject: 'Stale wording from an older build',
          blocks: [],
          enabled: true,
          isBuiltinCopy: true,
          updatedBy: null,
        },
        500,
      );
      await seedBuiltinEmailTemplates(meta, 1_000);
      const row = await emailTemplatesRepo(meta).findByKeyLocale('password-reset', 'en_US');
      expect(row?.subject).toBe('Reset your {{appName}} password');
      expect(row?.updatedAt).toBe(1_000);
    } finally {
      await meta.db.destroy();
    }
  });

  it('resolves copy through the recipient locale, runtime overrides included', async () => {
    const meta = await makeMeta();
    try {
      // `email` is its own namespace since 2026-09-08 (it left the eagerly
      // bundled `common`); an override still filed at the old
      // common/email.passwordReset.subject address resolves for nothing, which
      // is what meta migration 0029 re-keys for real installs.
      await translationsRepo(meta).upsert({
        locale: 'de_DE',
        namespace: 'email',
        key: 'passwordReset.subject',
        value: 'Passwort zurücksetzen',
      });
      await seedBuiltinEmailTemplates(meta, 1_000);

      const de = await emailTemplatesRepo(meta).findByKeyLocale('password-reset', 'de_DE');
      expect(de?.subject).toBe('Passwort zurücksetzen');
      // Untouched locales keep the built-in wording.
      const en = await emailTemplatesRepo(meta).findByKeyLocale('password-reset', 'en_US');
      expect(en?.subject).toBe('Reset your {{appName}} password');
    } finally {
      await meta.db.destroy();
    }
  });
});

describe('resolveEmailTemplate', () => {
  it('falls back to en_US for a locale with no row', async () => {
    const meta = await makeMeta();
    try {
      await seedBuiltinEmailTemplates(meta, 1_000);
      const row = await resolveEmailTemplate(meta, 'password-reset', 'pt_BR');
      expect(row?.locale).toBe('en_US');
    } finally {
      await meta.db.destroy();
    }
  });

  it('returns null for a disabled row rather than falling back past the opt-out', async () => {
    const meta = await makeMeta();
    try {
      await seedBuiltinEmailTemplates(meta, 1_000);
      const current = await emailTemplatesRepo(meta).findByKeyLocale('password-reset', 'de_DE');
      await emailTemplatesRepo(meta).upsert('password-reset', 'de_DE', {
        name: current?.name ?? 'x',
        subject: current?.subject ?? 'x',
        blocks: current?.blocks ?? [],
        enabled: false,
        isBuiltinCopy: false,
        updatedBy: null, // FK to adminium_users; `isBuiltinCopy: false` is the human marker
      });
      expect(await resolveEmailTemplate(meta, 'password-reset', 'de_DE')).toBeNull();
    } finally {
      await meta.db.destroy();
    }
  });

  it('renders a seeded row end to end', async () => {
    const meta = await makeMeta();
    try {
      await seedBuiltinEmailTemplates(meta, 1_000);
      const row = await resolveEmailTemplate(meta, 'user-invite', 'en_US');
      expect(row).not.toBeNull();
      const rendered = renderEmail({
        template: { subject: row?.subject ?? '', blocks: row?.blocks ?? [] },
        locale: 'en_US',
        vars: {
          appName: 'Northline',
          name: 'Ava Reyes',
          email: 'ava@example.com',
          inviterName: 'Dana Whitfield',
          activationUrl: RESET_URL,
          expiresInDays: '7',
        },
        dir: 'ltr',
      });
      expect(rendered.subject).toBe('You have been invited to Northline');
      expect(rendered.text).toContain(RESET_URL);
      // The invitation names its sender: an invite from nobody reads as spam,
      // which is the one thing a stranger's first email from us must not do.
      expect(rendered.text).toContain('Dana Whitfield');
      expect(rendered.text).not.toContain('{{');
    } finally {
      await meta.db.destroy();
    }
  });
});

describe('built-in coverage', () => {
  /**
   * The enqueue sites name their template by constant; this module seeds by
   * key. A key on one side and not the other is invisible at compile time and
   * shows up in production as `enqueueEmail` returning null and logging
   * "email template not found" — i.e. a dead flow, which is the exact class of
   * bug this whole track exists to remove.
   */
  it('seeds a template for every key the send layer can name', () => {
    expect([...BUILTIN_EMAIL_TEMPLATE_KEYS].sort()).toEqual(
      [
        PASSWORD_RESET_TEMPLATE_KEY,
        USER_INVITE_TEMPLATE_KEY,
        NOTIFICATION_EMAIL_TEMPLATE_KEY,
        DOCUMENT_READY_TEMPLATE_KEY,
        BOOKING_CONFIRMATION_TEMPLATE_KEY,
        SIGN_IN_CODE_TEMPLATE_KEY,
        EMAIL_CHANGED_TEMPLATE_KEY,
        EMAIL_CHANGE_CONFIRM_TEMPLATE_KEY,
        SIGN_IN_LINK_TEMPLATE_KEY,
        DETAILS_DELETED_TEMPLATE_KEY,
        PAYMENT_LINK_TEMPLATE_KEY,
        PAYMENT_RECEIPT_TEMPLATE_KEY,
        SIGN_UP_CONFIRM_TEMPLATE_KEY,
        MEMBERSHIP_CANCEL_RECEIVED_TEMPLATE_KEY,
        MEMBERSHIP_ENDING_TEMPLATE_KEY,
        MEMBERSHIP_TRIAL_REMINDER_TEMPLATE_KEY,
        MEMBERSHIP_RENEWAL_REMINDER_TEMPLATE_KEY,
        MEMBERSHIP_COOLING_OFF_TEMPLATE_KEY,
        MEMBERSHIP_CANCEL_DECISION_TEMPLATE_KEY,
        MEMBERSHIP_FORM_ENDING_TEMPLATE_KEY,
        MEMBERSHIP_PRICE_OFFER_TEMPLATE_KEY,
        MEMBERSHIP_PRICE_NOTICE_TEMPLATE_KEY,
        STILL_RIGHT_TEMPLATE_KEY,
        CHAT_REPLY_TEMPLATE_KEY,
        CONNECT_LINK_TEMPLATE_KEY,
        ACCOUNT_CONNECTED_TEMPLATE_KEY,
        TEXT_MARKETING_CONFIRM_TEMPLATE_KEY,
        PERSON_LINK_CONFIRM_TEMPLATE_KEY,
        SURFACE_INVITE_TEMPLATE_KEY,
        CHILD_LOGIN_TEMPLATE_KEY,
        CHILD_LOGIN_ASKED_TEMPLATE_KEY,
        CHILD_LOGIN_AGAIN_TEMPLATE_KEY,
        BOARD_EMAIL_TEMPLATE_KEY,
        DESK_REPLY_TEMPLATE_KEY,
        DESK_RECEIVED_TEMPLATE_KEY,
        DESK_CC_TEMPLATE_KEY,
        DESK_FOLLOW_UP_TEMPLATE_KEY,
        DESK_SOLVED_TEMPLATE_KEY,
        DESK_SURVEY_TEMPLATE_KEY,
        DESK_CONFIRM_MAIL_KEY,
        DESK_CONFIRM_ASK_MAIL_KEY,
        DESK_LINK_MAIL_KEY,
        DESK_WEEK_TEMPLATE_KEY,
      ].sort(),
    );
    expect(builtins().map((tpl) => tpl.key).sort()).toEqual([...BUILTIN_EMAIL_TEMPLATE_KEYS].sort());
  });

  it('declares every var its own copy interpolates', () => {
    for (const tpl of builtins()) {
      const key = tpl.key as keyof typeof BUILTIN_EMAIL_TEMPLATE_VARS;
      const declared = new Set(BUILTIN_EMAIL_TEMPLATE_VARS[key]);
      const used = new Set(
        [...`${tpl.subject}${JSON.stringify(tpl.blocks)}`.matchAll(/\{\{(\w+)\}\}/g)].map(
          (match) => match[1] ?? '',
        ),
      );
      for (const name of used) expect(declared).toContain(name);
    }
  });

  it('drops the optional notification blocks when their vars resolve empty', () => {
    const rendered = renderEmail({
      document: builtin('notification'),
      locale: 'en_US',
      vars: {
        appName: 'Adminium',
        name: 'Ava Reyes',
        title: 'Export ready',
        body: '',
        actionUrl: '',
      },
      dir: 'ltr',
    });
    expect(rendered.subject).toBe('Export ready');
    expect(rendered.html).toContain('Export ready');
    expect(rendered.html).not.toContain('<a href=');
    expect(rendered.text).not.toContain('Open Adminium');
  });

  it('closes the address-change notice with the number to ring, or with "contact us" when there is none — never both', () => {
    const render = (phone: string | null) =>
      renderEmail({
        document: builtin('email-changed'),
        locale: 'en_US',
        vars: { appName: 'Hill Surgery', name: 'Ada', newEmail: 'a•••@e•••.org', ...emailChangedLines(stubT as never, phone) },
        dir: 'ltr',
      });
    const withPhone = render('0117 496 0142');
    expect(withPhone.text).toContain('If this wasn’t you, ring us on 0117 496 0142.');
    expect(withPhone.text).not.toContain('contact us');
    const without = render(null);
    expect(without.text).toContain('If this wasn’t you, contact us straight away.');
    expect(without.text).not.toContain('ring us');
    for (const rendered of [withPhone, without]) {
      expect(rendered.text).not.toContain('{{');
      expect(rendered.html).not.toContain('{{');
      // The line left empty leaves no empty paragraph behind.
      expect(rendered.html).not.toMatch(/<p[^>]*>\s*<\/p>/);
    }
  });

  it('says the number to ring in the recipient’s language', async () => {
    const meta = await makeMeta();
    try {
      const { t } = await translatorForLocale(meta, 'de_DE');
      expect(emailChangedLines(t, '0117 496 0142')).toEqual({ phoneLine: 'Wenn Sie das nicht waren, rufen Sie uns bitte sofort unter 0117 496 0142 an.', contactLine: '' });
      expect(emailChangedLines(t, null)).toEqual({ phoneLine: '', contactLine: 'Wenn Sie das nicht waren, melden Sie sich bitte sofort bei uns.' });
    } finally {
      await meta.db.destroy();
    }
  });
});

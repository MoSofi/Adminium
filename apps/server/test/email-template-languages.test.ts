// SPDX-License-Identifier: MIT
/**
 * The languages the email templates are kept in (`email.templateLanguages`).
 * A new install writes no template until its first account exists, then one
 * language's: the one picked at setup. An install from before the setting
 * keeps what it has. Adding a language writes every built-in in the shipped
 * text; removing one takes away the rows nobody touched. And a mail always
 * goes out in the reader's own language, with or without a row, unless
 * somebody switched it off.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { BUILTIN_LOCALE_IDS } from '@adminium/i18n';
import { createFirstSuperAdmin, emailTemplatesRepo, settingsRepo, workspacesRepo } from '@adminium/meta';

import {
  BUILTIN_EMAIL_TEMPLATE_KEYS,
  emailTemplateLanguages,
  listedInLanguages,
  resolveEmailTemplate,
  seedBuiltinEmailTemplates,
  seedBuiltinEmailTemplatesIfChanged,
  setEmailTemplateLanguages,
} from '../src/email/builtins.js';
import { contentHashOf } from '../src/email/content-hash.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const KEYS = BUILTIN_EMAIL_TEMPLATE_KEYS.length;

describe.each(META_ENGINES)('the languages of the email templates — $name', (engine) => {
  let handle: MetaHandle;

  beforeAll(async () => {
    if (!engine.available) return;
    handle = await engine.make();
  }, 120_000);
  afterAll(async () => {
    if (engine.available) await handle.destroy();
  });
  beforeEach(async () => {
    if (!engine.available) return;
    await handle.meta.db.deleteFrom('adminium_email_templates').execute();
    await handle.meta.db.deleteFrom('adminium_settings').where('key', 'in', ['email.builtinsSeededFor', 'email.templateLanguages', 'locale.default']).execute();
  });

  const repo = () => emailTemplatesRepo(handle.meta);
  const byLocale = async (): Promise<Record<string, number>> => {
    const out: Record<string, number> = {};
    for (const row of await repo().list()) out[row.locale] = (out[row.locale] ?? 0) + 1;
    return out;
  };

  it.skipIf(!engine.available)('writes nothing before the first account, and one language after it', async () => {
    expect(await seedBuiltinEmailTemplatesIfChanged(handle.meta, '1.2.3', 1_000)).toBe(false);
    expect(await byLocale()).toEqual({});
    // Nothing decided yet either: the person setting it up picks.
    expect(await settingsRepo(handle.meta).get('email.templateLanguages')).toBeNull();
    // A mail before that has a text all the same.
    expect((await resolveEmailTemplate(handle.meta, 'password-reset', 'de_DE'))?.locale).toBe('de_DE');

    await createFirstSuperAdmin(handle.meta, { email: `owner-${engine.name}@adminium.test`, passwordHash: 'x' });
    await settingsRepo(handle.meta).set('locale.default', 'de_DE');
    expect(await seedBuiltinEmailTemplatesIfChanged(handle.meta, '1.2.3', 2_000)).toBe(true);
    expect(await byLocale()).toEqual({ de_DE: KEYS });
    expect(await seedBuiltinEmailTemplatesIfChanged(handle.meta, '1.2.3', 3_000)).toBe(false);
  });

  it.skipIf(!engine.available)('leaves an install from before the setting with every language it has', async () => {
    await seedBuiltinEmailTemplates(handle.meta, 1_000);
    expect(await emailTemplateLanguages(handle.meta)).toEqual([...BUILTIN_LOCALE_IDS]);
    expect(await seedBuiltinEmailTemplatesIfChanged(handle.meta, '1.2.4', 2_000)).toBe(true);
    expect(Object.keys(await byLocale())).toHaveLength(BUILTIN_LOCALE_IDS.length);
  });

  it.skipIf(!engine.available)('adds a language and takes it away again, keeping what somebody touched', async () => {
    await setEmailTemplateLanguages(handle.meta, ['de_DE'], { at: 1_000 });
    expect(await setEmailTemplateLanguages(handle.meta, ['fr_FR', 'de_DE', 'nope'], { at: 2_000 })).toEqual(expect.arrayContaining(['de_DE', 'fr_FR']));
    expect(await byLocale()).toEqual({ de_DE: KEYS, fr_FR: KEYS });

    const edited = await repo().findByKeyLocale('user-invite', 'fr_FR');
    const off = await repo().findByKeyLocale('password-reset', 'fr_FR');
    await handle.meta.db.updateTable('adminium_email_templates').set({ subject: 'Salut' }).where('id', '=', edited?.id ?? '').execute();
    await repo().upsert('user-invite', 'fr_FR', { name: 'Invitation', subject: 'Salut', blocks: edited?.blocks ?? [], footer: '', category: 'lifecycle', attachments: [], enabled: true, isBuiltinCopy: false, updatedBy: null }, 3_000);
    await repo().upsert('password-reset', 'fr_FR', { name: off?.name ?? '', subject: off?.subject ?? '', blocks: off?.blocks ?? [], footer: off?.footer ?? '', category: 'transactional', attachments: [], enabled: false, isBuiltinCopy: true, updatedBy: null }, 3_000);

    await setEmailTemplateLanguages(handle.meta, ['de_DE'], { at: 4_000 });
    const left = (await repo().list()).filter((row) => row.locale === 'fr_FR').map((row) => row.key);
    expect(left.sort()).toEqual(['password-reset', 'user-invite']);
    // The edited one is still what is sent, and the one switched off still is not.
    expect((await resolveEmailTemplate(handle.meta, 'user-invite', 'fr_FR'))?.subject).toBe('Salut');
    expect(await resolveEmailTemplate(handle.meta, 'password-reset', 'fr_FR')).toBeNull();
  });

  it.skipIf(!engine.available)('refuses to keep none', async () => {
    await expect(setEmailTemplateLanguages(handle.meta, ['xx_XX'])).rejects.toThrow(RangeError);
  });

  it.skipIf(!engine.available)('sends the shipped text of a language that has no row, and nothing for a mail switched off', async () => {
    await setEmailTemplateLanguages(handle.meta, ['de_DE'], { at: 1_000 });
    const french = await resolveEmailTemplate(handle.meta, 'password-reset', 'fr_FR');
    expect(french).toMatchObject({ locale: 'fr_FR', enabled: true });
    await setEmailTemplateLanguages(handle.meta, ['de_DE', 'fr_FR'], { at: 2_000 });
    expect((await repo().findByKeyLocale('password-reset', 'fr_FR'))?.subject).toBe(french?.subject);
    await setEmailTemplateLanguages(handle.meta, ['de_DE'], { at: 3_000 });

    const german = await repo().findByKeyLocale('password-reset', 'de_DE');
    await repo().archive(german?.id ?? '', 4_000);
    expect(await resolveEmailTemplate(handle.meta, 'password-reset', 'de_DE')).toBeNull();
    expect(await resolveEmailTemplate(handle.meta, 'password-reset', 'fr_FR')).toBeNull();
    // A language added later does not switch it back on.
    await setEmailTemplateLanguages(handle.meta, ['de_DE', 'fr_FR'], { at: 5_000 });
    expect((await repo().findByKeyLocale('password-reset', 'fr_FR'))?.enabled).toBe(false);
  });

  it.skipIf(!engine.available)("falls back to the workspace's language for a template of its own", async () => {
    await settingsRepo(handle.meta).set('locale.default', 'de_DE');
    await repo().upsert('order-ready', 'de_DE', { name: 'Bestellung', subject: 'Fertig', blocks: [], footer: '', category: 'transactional', attachments: [], enabled: true, isBuiltinCopy: false, updatedBy: null }, 1_000);
    expect((await resolveEmailTemplate(handle.meta, 'order-ready', 'fr_FR'))?.locale).toBe('de_DE');
    expect(await resolveEmailTemplate(handle.meta, 'no-such-mail', 'fr_FR')).toBeNull();
  });

  it.skipIf(!engine.available)('a new language is shown in the workspaces its family is', async () => {
    await setEmailTemplateLanguages(handle.meta, ['de_DE'], { at: 1_000 });
    const german = await repo().findByKeyLocale('user-invite', 'de_DE');
    const workspaces = workspacesRepo(handle.meta);
    const first = await workspaces.create({ name: 'Corner' });
    await workspaces.setShownIn('email-template', german?.id ?? '', [first.id]);
    await setEmailTemplateLanguages(handle.meta, ['de_DE', 'fr_FR'], { at: 2_000 });
    const french = await repo().findByKeyLocale('user-invite', 'fr_FR');
    expect((await workspaces.shownIn('email-template', french?.id ?? ''))?.mode).toBe('chosen');
  });

  it.skipIf(!engine.available)("lists an app's mail in the languages kept, and one nobody edited in no other", async () => {
    const text = { subject: 's', blocks: [], footer: '', category: 'transactional' as const, attachments: [], enabled: true, isBuiltinCopy: false, updatedBy: null };
    for (const [key, locale] of [['shop--paid', 'de_DE'], ['shop--paid', 'fr_FR'], ['shop--paid', 'cs_CZ'], ['shop--odd', 'fr_FR']] as const) {
      await repo().upsert(key, locale, { ...text, name: key }, 1_000);
      const row = await repo().findByKeyLocale(key, locale);
      if (row === null) throw new Error('no row');
      await handle.meta.db
        .updateTable('adminium_email_templates')
        .set({ managedBy: 'shop', contentHash: locale === 'cs_CZ' ? 'edited since' : contentHashOf(row) })
        .where('id', '=', row.id)
        .execute();
    }
    const listed = listedInLanguages(await repo().list(), ['de_DE']).map((row) => `${row.key}/${row.locale}`);
    // The French one is hidden; the edited one and the one with no German text are not.
    expect(listed.sort()).toEqual(['shop--odd/fr_FR', 'shop--paid/cs_CZ', 'shop--paid/de_DE']);
    // Hidden, and still what a French reader is sent.
    await settingsRepo(handle.meta).set('email.templateLanguages', ['de_DE']);
    expect((await resolveEmailTemplate(handle.meta, 'shop--paid', 'fr_FR'))?.locale).toBe('fr_FR');
  });
});

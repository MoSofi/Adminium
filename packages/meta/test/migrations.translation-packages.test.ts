// SPDX-License-Identifier: MIT
/**
 * Wave 0173: the words store takes every package's words, on every available
 * dialect. A core word there before the upgrade reads as a person's word for
 * every install; the widened columns hold their full width; MySQL kept the
 * `NOT NULL` and the default it had to restate; the unique key tells installs
 * apart; and the wave run again over itself finishes instead of failing.
 */
import { sql } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ALL_MIGRATIONS, applyMigrations, columnHelpers, translationsRepo } from '../src/index.js';
import { TRANSLATION_INSTALL_MAX, TRANSLATION_NAMESPACE_MAX, TRANSLATION_SCOPE_MAX, up } from '../src/migrations/0173_translation_packages.js';
import { TEST_DIALECTS, type TestDb } from './helpers/db.js';

const T0 = 1_750_000_000_000;
const PRE_0173 = ALL_MIGRATIONS.filter((m) => m.name < '0173_translation_packages');

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`0173_translation_packages [${dialect.name}]`, () => {
    let t: TestDb;
    beforeEach(async () => {
      t = await dialect.make();
    });
    afterEach(async () => {
      await t.destroy();
    });

    it("keeps a core word from before as a person's word for every install", async () => {
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: PRE_0173 });
      await t.meta.db
        .insertInto('adminium_translations')
        .values({ id: 'trn_kept', scope: 'workspace', locale: 'de_DE', namespace: 'common', key: 'account.title', value: 'Mein Konto', sourceText: 'Account', updatedBy: null, createdAt: T0, updatedAt: T0 })
        .execute();
      expect((await applyMigrations(t.meta.db, { dialect: t.meta.dialect })).applied).toEqual(['0173_translation_packages', '0174_translations_grant_carry', '0175_translation_fill', '0176_inbound_bodies', '0177_mailboxes', '0178_mailbox_sign_in', '0179_mail_files', '0180_mailbox_sender_checks', '0181_resend_receiving', '0182_file_scan', '0183_file_scan_index', '0184_legal_text_language', '0185_review_moderation', '0186_memberships', '0187_membership_period_notes', '0200_quiz_store', '0215_media_file_kinds', '0216_public_key_classrooms', '0217_media_positions', '0225_public_devices', '0226_refund_occurred', '0227_payment_fee', '0230_role_second_factor', '0231_membership_first_access', '0232_membership_law_notices', '0235_membership_requests', '0236_chat_available', '0237_file_made', '0238_studio_runs', '0239_video_assets', '0240_timetable_runs', '0241_membership_start', '0242_membership_pauses', '0243_membership_request_rows', '0244_membership_withdrawal', '0245_point_marks', '0260_status_links', '0270_membership_notice', '0271_refund_waits', '0272_membership_withdrawn_at', '0273_owed_given', '0274_end_refund_at', '0280_outside_sends', '0281_books', '0282_nightly_deletion', '0283_receipts_looked_at', '0284_forget_asked', '0285_left_files', '0286_pin_doors', '0288_shared_rows', '0289_refund_notes', '0291_books_days', '0293_document_originals', '0294_original_dues', '0295_refund_sent', '0296_document_xml', '0297_original_numbers']);

      const row = await translationsRepo(t.meta).get({ locale: 'de_DE', namespace: 'common', key: 'account.title' });
      expect(row).toMatchObject({ scope: 'workspace', install: '', origin: 'person', runId: null, approvedBy: null, approvedAt: null, unusedSince: null, value: 'Mein Konto' });
    });

    it('holds a scope, an install, a namespace and a key of the full width', async () => {
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect });
      const scope = `addon:${'a'.repeat(TRANSLATION_SCOPE_MAX - 6)}`;
      const install = 'i'.repeat(TRANSLATION_INSTALL_MAX);
      const namespace = 'n'.repeat(TRANSLATION_NAMESPACE_MAX);
      const key = 'k'.repeat(120);
      const word = { scope, install, locale: 'zh_TW', namespace, key, value: '寬' };
      await translationsRepo(t.meta).upsert(word, { at: T0 });
      expect(await translationsRepo(t.meta).get(word)).toMatchObject(word);
    });

    it('keeps the default scope and the NOT NULLs it restated', async () => {
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect });
      // A writer that names no scope, as every writer before this wave did.
      await t.meta.db
        .insertInto('adminium_translations')
        .values({ id: 'trn_noscope', locale: 'fr_FR', namespace: 'common', key: 'a', value: 'x', sourceText: null, updatedBy: null, createdAt: T0, updatedAt: T0 })
        .execute();
      expect(await translationsRepo(t.meta).get({ locale: 'fr_FR', namespace: 'common', key: 'a' })).toMatchObject({ scope: 'workspace', install: '', origin: 'person' });
      await expect(
        sql`insert into adminium_translations (id, scope, locale, namespace, ${sql.ref('key')}, value, created_at, updated_at) values ('trn_nullscope', null, 'fr_FR', 'common', 'b', 'x', ${T0}, ${T0})`.execute(t.meta.db),
      ).rejects.toThrow();
      await expect(
        sql`insert into adminium_translations (id, locale, namespace, ${sql.ref('key')}, value, created_at, updated_at) values ('trn_nullns', 'fr_FR', null, 'c', 'x', ${T0}, ${T0})`.execute(t.meta.db),
      ).rejects.toThrow();
    });

    it('tells installs apart, and still refuses a second word for one install', async () => {
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect });
      const repo = translationsRepo(t.meta);
      const word = { scope: 'app:shop', locale: 'de_DE', namespace: 'customer', key: 'cart.total', value: 'Summe' };
      await repo.upsert(word, { at: T0 });
      await repo.upsert({ ...word, install: 'shop~b', value: 'Gesamt' }, { at: T0 });
      expect((await repo.get(word))?.value).toBe('Summe');
      expect((await repo.get({ ...word, install: 'shop~b' }))?.value).toBe('Gesamt');
      await expect(
        t.meta.db
          .insertInto('adminium_translations')
          .values({ id: 'trn_twin', scope: 'app:shop', install: '', locale: 'de_DE', namespace: 'customer', key: 'cart.total', value: 'Twin', sourceText: null, updatedBy: null, createdAt: T0, updatedAt: T0 })
          .execute(),
      ).rejects.toThrow();
    });

    it('finishes when run again over what it already did', async () => {
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect });
      await up(t.meta.db as never, columnHelpers(t.meta.dialect));
      await translationsRepo(t.meta).upsert({ scope: 'app:shop', locale: 'de_DE', namespace: 'staff', key: 'k', value: 'v' }, { at: T0 });
      expect(await translationsRepo(t.meta).totalByteSize()).toBe(1);
    });
  });
}

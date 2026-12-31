// SPDX-License-Identifier: MIT
/**
 * AN UPGRADE THAT STOPS PART WAY FINISHES ON THE NEXT START. MySQL has no
 * transactional DDL, so a wave stopped just before its ledger row keeps every
 * statement it ran, and the next start runs all of them again. Each wave of
 * this release is stopped at that worst moment and must then finish.
 *
 * One store an engine climbs through them all, each wave starting from where
 * the one before it finished, and at the top it must be made exactly as a
 * store that never stopped. A store climbed anew for each wave would cost more
 * with every migration there is; the comparison is what says that a wave run
 * twice left nothing behind for the next. After a failure the next wave starts
 * from a store of its own, so one bad wave fails alone.
 */
import type { KyselyPlugin } from 'kysely';
import { afterAll, describe, expect, it } from 'vitest';

import { ALL_MIGRATIONS, applyMigrations } from '../src/index.js';
import { shape, TEST_DIALECTS, type TestDb } from './helpers/db.js';

const WAVES = ['0100_connected_accounts', '0101_calendar_feeds', '0102_calendar_sync', '0103_email_changes', '0104_connect_link_address', '0105_revoke_stopped_keys', '0106_owner_row_limits_pending', '0125_sms_accounts', '0126_text_consent', '0127_inbound_events', '0128_text_deliveries', '0134_text_threads', '0135_text_reply_switches', '0136_text_delivery_about', '0140_person_links', '0141_user_access_end', '0142_user_credential', '0143_session_idle', '0144_notification_actor', '0173_translation_packages', '0175_translation_fill', '0176_inbound_bodies', '0177_mailboxes', '0178_mailbox_sign_in', '0179_mail_files', '0180_mailbox_sender_checks', '0181_resend_receiving', '0182_file_scan', '0183_file_scan_index', '0184_legal_text_language', '0185_review_moderation', '0186_memberships', '0187_membership_period_notes', '0200_quiz_store', '0215_media_file_kinds', '0216_public_key_classrooms', '0217_media_positions', '0225_public_devices', '0226_refund_occurred', '0227_payment_fee', '0230_role_second_factor', '0231_membership_first_access', '0232_membership_law_notices', '0235_membership_requests', '0236_chat_available', '0237_file_made', '0238_studio_runs', '0239_video_assets', '0240_timetable_runs', '0241_membership_start', '0242_membership_pauses', '0243_membership_request_rows', '0244_membership_withdrawal', '0245_point_marks', '0260_status_links', '0270_membership_notice', '0271_refund_waits', '0272_membership_withdrawn_at', '0273_owed_given', '0274_end_refund_at', '0280_outside_sends', '0281_books', '0282_nightly_deletion', '0283_receipts_looked_at', '0284_forget_asked', '0285_left_files', '0286_pin_doors', '0288_shared_rows', '0289_refund_notes', '0291_books_days', '0293_document_originals', '0294_original_dues', '0295_refund_sent', '0296_document_xml', '0297_original_numbers'];

/** Stops the run at the wave's ledger row: every statement of the wave has run. */
function stopAtLedgerRow(): KyselyPlugin {
  return {
    transformQuery: ({ node }) => {
      if (node.kind === 'InsertQueryNode' && JSON.stringify(node.into).includes('adminium_migrations')) throw new Error('the process stopped here');
      return node;
    },
    transformResult: async ({ result }) => result,
  };
}

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`an upgrade stopped part way [${dialect.name}]`, () => {
    let store: TestDb | null = null;
    let failed = false;
    const drop = async () => {
      const old = store;
      store = null;
      await old?.destroy();
    };
    afterAll(drop);

    for (const wave of WAVES) {
      it(`${wave} finishes on the next start`, async () => {
        store ??= await dialect.make();
        const { meta } = store;
        try {
          await applyMigrations(meta.db, { dialect: meta.dialect, migrations: ALL_MIGRATIONS.filter((m) => m.name < wave) });
          const upToWave = ALL_MIGRATIONS.filter((m) => m.name <= wave);
          await expect(applyMigrations(meta.db.withPlugin(stopAtLedgerRow()), { dialect: meta.dialect, migrations: upToWave })).rejects.toThrow('the process stopped here');
          const { applied } = await applyMigrations(meta.db, { dialect: meta.dialect, migrations: upToWave });
          expect(applied).toEqual([wave]);
        } catch (error) {
          failed = true;
          await drop();
          throw error;
        }
      }, 120_000);
    }

    it('leaves the store as one that never stopped', async () => {
      // A wave above failed, or was not run: there is no store that climbed through them all.
      if (failed || store === null) return;
      await applyMigrations(store.meta.db, { dialect: store.meta.dialect, migrations: ALL_MIGRATIONS });
      const clean = await dialect.make();
      try {
        await applyMigrations(clean.meta.db, { dialect: clean.meta.dialect, migrations: ALL_MIGRATIONS });
        expect(await shape(store.meta)).toEqual(await shape(clean.meta));
      } finally {
        await clean.destroy();
      }
    }, 120_000);
  });
}

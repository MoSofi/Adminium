// SPDX-License-Identifier: MIT
/**
 * AN UPGRADE THAT STOPS PART WAY FINISHES ON THE NEXT START. MySQL has no
 * transactional DDL, so a wave stopped just before its ledger row keeps every
 * statement it ran, and the next start runs all of them again. Each wave of
 * this release is stopped at that worst moment, from a store as 0.3.70 left
 * it, and must then finish.
 */
import type { KyselyPlugin } from 'kysely';
import { describe, expect, it } from 'vitest';

import { ALL_MIGRATIONS, applyMigrations } from '../src/index.js';
import { TEST_DIALECTS } from './helpers/db.js';

const WAVES = ['0100_connected_accounts', '0101_calendar_feeds', '0102_calendar_sync', '0103_email_changes', '0104_connect_link_address', '0105_revoke_stopped_keys', '0106_owner_row_limits_pending', '0125_sms_accounts', '0126_text_consent', '0127_inbound_events', '0128_text_deliveries', '0134_text_threads', '0135_text_reply_switches', '0136_text_delivery_about', '0140_person_links', '0141_user_access_end', '0142_user_credential', '0143_session_idle', '0144_notification_actor', '0173_translation_packages', '0175_translation_fill', '0176_inbound_bodies', '0177_mailboxes', '0178_mailbox_sign_in', '0179_mail_files', '0180_mailbox_sender_checks', '0181_resend_receiving', '0182_file_scan', '0183_file_scan_index', '0184_legal_text_language', '0185_review_moderation', '0186_memberships', '0187_membership_period_notes', '0200_quiz_store', '0215_media_file_kinds', '0216_public_key_classrooms', '0217_media_positions', '0225_public_devices', '0226_refund_occurred', '0227_payment_fee', '0230_role_second_factor', '0231_membership_first_access', '0232_membership_law_notices', '0235_membership_requests', '0236_chat_available', '0237_file_made', '0238_studio_runs', '0250_timetable_runs', '0260_membership_start', '0261_membership_pauses', '0262_membership_request_rows', '0263_membership_withdrawal'];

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
    for (const wave of WAVES) {
      it(`${wave} finishes on the next start`, async () => {
        const t = await dialect.make();
        try {
          const { meta } = t;
          await applyMigrations(meta.db, { dialect: meta.dialect, migrations: ALL_MIGRATIONS.filter((m) => m.name < wave) });
          const upToWave = ALL_MIGRATIONS.filter((m) => m.name <= wave);
          await expect(applyMigrations(meta.db.withPlugin(stopAtLedgerRow()), { dialect: meta.dialect, migrations: upToWave })).rejects.toThrow('the process stopped here');
          const { applied } = await applyMigrations(meta.db, { dialect: meta.dialect, migrations: upToWave });
          expect(applied).toEqual([wave]);
        } finally {
          await t.destroy();
        }
      }, 120_000);
    }
  });
}

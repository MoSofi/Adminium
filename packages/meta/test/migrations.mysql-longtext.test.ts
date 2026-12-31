// SPDX-License-Identifier: MIT
/**
 * Wave 0047 (`mysql_longtext`) on every available dialect.
 *
 * MySQL's `text` holds 65,535 bytes, and `c.text` was `text` there, so an
 * enrichment prompt, a model's reply, a public endpoint's definition or an
 * app's outbox longer than that was refused ("Data too long for column") on
 * the engine a real install is likely to use, while SQLite and PostgreSQL
 * stored it. The round trip below is the test that failed before; the upgrade
 * test builds a store the way the previous build did (`c.text` = `text`) and
 * proves 0047 converts every column, keeping NULL / NOT NULL, default and
 * character set, and the rows already in it.
 */
import { sql } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  ALL_MIGRATIONS,
  appOutboxesRepo,
  applyMigrations,
  connectionsRepo,
  firstRun,
  llmRunsRepo,
  manifestsRepo,
  migrationChecksum,
  publicEndpointsRepo,
  snapshotsRepo,
  type DsnCrypto,
  type MetaDb,
  type MetaMigration,
} from '../src/index.js';
import { TEST_DIALECTS, type TestDb } from './helpers/db.js';

const crypto: DsnCrypto = {
  encrypt: (plaintext) => `enc:test:${Buffer.from(plaintext, 'utf8').toString('base64')}`,
  decrypt: (token) => Buffer.from(token.slice('enc:test:'.length), 'base64').toString('utf8'),
};

const T0 = 1_750_000_000_000;
/** One byte past MySQL `text`, with room. */
const BIG = 'x'.repeat(100_000);
/** 30,000 characters, under 65,535, but 90,000 bytes in utf8mb4: the limit counts bytes. */
const WIDE = '漢'.repeat(30_000);
const PRE_0047 = ALL_MIGRATIONS.filter((m) => m.name < '0047_mysql_longtext');

interface ColumnFacts {
  table: string;
  column: string;
  type: string;
  nullable: string;
  default: string | null;
  charset: string | null;
  collation: string | null;
}

/** Every text-family column of the store, as MySQL describes it. */
async function textColumns(meta: MetaDb): Promise<ColumnFacts[]> {
  const rows = await sql<ColumnFacts>`
    select table_name as \`table\`, column_name as \`column\`, data_type as type, is_nullable as nullable,
           column_default as \`default\`, character_set_name as charset, collation_name as collation
      from information_schema.columns
     where table_schema = database() and data_type in ('tinytext', 'text', 'mediumtext', 'longtext')
     order by table_name, column_name`.execute(meta.db);
  return rows.rows;
}

/** Column types as the dialect's own introspection reports them, for the no-op dialects. */
async function allColumnTypes(meta: MetaDb): Promise<string[]> {
  const tables = await meta.db.introspection.getTables();
  return tables.flatMap((t) => t.columns.map((c) => `${t.name}.${c.name}:${c.dataType}:${String(c.isNullable)}`)).sort();
}

/**
 * The migrations as the previous build ran them: the same sources, with
 * `c.text` = `text` on every dialect. The ledger then gets the checksums of
 * the real sources, which is what that build wrote (the migration files did
 * not change, only the helper they are given).
 */
async function migrateLikeThePreviousBuild(meta: MetaDb): Promise<void> {
  const previous: MetaMigration[] = PRE_0047.map((m) => ({ name: m.name, up: (db, c) => m.up(db, { ...c, text: 'text' }) }));
  await applyMigrations(meta.db, { dialect: meta.dialect, migrations: previous });
  for (const m of PRE_0047) {
    await meta.db.updateTable('adminium_migrations').set({ checksum: migrationChecksum(m) }).where('name', '=', m.name).execute();
  }
}

async function sourceOf(meta: MetaDb): Promise<{ connectionId: string; snapshotId: string }> {
  const connection = await connectionsRepo(meta, crypto).create({ name: 'shop', engine: 'postgres', introspectDsn: 'postgres://ro@localhost/shop' });
  const snapshot = await snapshotsRepo(meta).create({
    connectionId: connection.id,
    source: 'introspection',
    schema: { irVersion: 1, dialect: 'postgres', name: 'shop', tables: [] },
    checksum: 'sha-shop-1',
  });
  return { connectionId: connection.id, snapshotId: snapshot.snapshot.id };
}

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`0047_mysql_longtext [${dialect.name}]`, () => {
    let t: TestDb;
    beforeEach(async () => {
      t = await dialect.make();
    });
    afterEach(async () => {
      await t.destroy();
    });

    it('stores an enrichment prompt and reply, an endpoint definition and an outbox over 64 KB', async () => {
      const m = t.meta;
      await firstRun(m);
      const { connectionId, snapshotId } = await sourceOf(m);

      const runs = llmRunsRepo(m);
      const run = await runs.create({ connectionId, snapshotId, mode: 'byo', promptVersion: 'v1', promptHash: 'a'.repeat(64), promptText: BIG });
      await runs.recordResponse(run.id, { status: 'awaiting_response', validationStatus: 'invalid', responseRaw: BIG });
      const wide = await runs.create({ connectionId, snapshotId, mode: 'byo', promptVersion: 'v1', promptHash: 'b'.repeat(64), promptText: WIDE });
      expect((await runs.findById(run.id))?.promptText).toBe(BIG);
      expect((await runs.findById(run.id))?.responseRaw).toBe(BIG);
      expect((await runs.findById(wide.id))?.promptText).toBe(WIDE);

      const definition = JSON.stringify({ path: '/notes', select: ['id'], defaults: { note: BIG } });
      const endpoint = await publicEndpointsRepo(m).create({ connectionId, ref: 'notes', origin: 'custom', definition }, T0);
      expect((await publicEndpointsRepo(m).findById(endpoint.id))?.definition).toBe(definition);

      const install = await manifestsRepo(m, crypto).install({ manifestKey: 'clinic', version: '0.2.0', kind: 'app', source: 'file', document: {}, connectionId, scopeKey: connectionId });
      const outbox = JSON.stringify({ table: 'outbox', kinds: { reminder: WIDE } });
      await appOutboxesRepo(m).put({ appKey: 'clinic', manifestId: install.row.id, connectionId, definition: outbox }, T0);
      expect((await appOutboxesRepo(m).findByInstall(install.row.id))?.definition).toBe(outbox);

      if (m.dialect === 'mysql') {
        const columns = await textColumns(m);
        // The 34 0047 converted, and 0061's Figma token, 0064's three of a removed row, the four of the consent
        // log, its keys and the stop list (0065, 0066), 0068's five secrets and keys, and 0075's workspace postal
        // address and saved workspace file, 0082's uploaded workspace file, 0100's sealed tokens and verifier,
        // 0102's cursor and channel secret, 0109's sealed rate handle and 0111's old tracking numbers, 0120's text
        // template name and body, the six of 0125 to 0128 (the SMS keys, a stopped number's sealed copy, a consent
        // note and its wording, a stored event, a delivery's report target), 0130's frozen text of a marketing run,
        // 0134's two (a conversation's sealed number and a message's sealed words), and the reason on a hold (0151) and a
        // record period (0153), the operator's reason on a package review (0156), and a legal text's draft and
        // published body (0161), a landing page's kept version 1 draft and published copy (0162), a banner
        // group's wording snapshot (0168), a day's visitors sketch (0169), and a received mail's file pointer and
        // sealed head (0176), a mailbox's sealed password (0177), and a mailbox's place, its owner's sealed app secret, a
        // sign-in's sealed verifier and the sealed tokens mail goes out with (0178), and the Resend account's sealed key,
        // webhook secret and Gmail code (0181), a quiz's key, an attempt's copy, its answers and its grades (0200), and
        // a membership's cancel request's sealed reason, its sealed address and a refusal's words (0235), and a
        // video service's sealed signing key (0239), the note on a checked point (0245), who asked to be deleted under a hold (0284), and a file for an adviser with what its writer says of it (0291, two), made `longtext` from the start.
        expect(columns).toHaveLength(102);
        expect(columns.filter((c) => c.type !== 'longtext')).toEqual([]);
      }
    });

    it('converts every text column of a store the previous build made, and keeps what else it had', async () => {
      const m = t.meta;
      expect(PRE_0047.length).toBe(46);
      await migrateLikeThePreviousBuild(m);
      const { connectionId } = await sourceOf(m);
      // A row written before the upgrade, as long as the old column allowed.
      const kept = JSON.stringify({ path: '/kept', pad: 'k'.repeat(60_000) });
      const endpoint = await publicEndpointsRepo(m).create({ connectionId, ref: 'kept', origin: 'custom', definition: kept }, T0);

      if (m.dialect !== 'mysql') {
        const before = await allColumnTypes(m);
        expect((await applyMigrations(m.db, { dialect: m.dialect })).applied).toEqual(['0047_mysql_longtext', '0048_public_key_peak', '0049_project_apps', '0050_catalog_default', '0051_automation_ownership', '0052_assistant_turn_page', '0053_assistant_use', '0054_assistant_abilities', '0055_assistant_proposal_claim', '0056_email_assistant_wrote', '0057_teams', '0058_app_modules', '0059_spells_and_quiet_hours', '0060_notification_switches', '0061_user_figma_token', '0062_payments', '0063_payment_dispute_outcome', '0064_removed_rows', '0065_consent_log', '0066_stop_list', '0067_email_send_ledger', '0068_mail_relay_secrets', '0069_email_run_track_clicks', '0070_privacy_exports', '0071_pictures_made', '0072_desktop_setup_words', '0073_form_marks', '0074_public_uploads', '0075_own_apps_and_workspaces', '0076_installs_per_database', '0077_app_parts', '0078_app_updates', '0079_app_instance_undo', '0080_template_send_as', '0082_workspace_install_document', '0083_app_after_install_hidden', '0086_app_save_names', '0087_app_save_carried', '0088_operator_holds', '0089_operator_tallies', '0090_payment_public_starts', '0091_app_refund_rows', '0092_card_readers', '0094_chat_ai_tally', '0095_chat_ai_addresses', '0096_view_days', '0097_visitors', '0099_source_days', '0100_connected_accounts', '0101_calendar_feeds', '0102_calendar_sync', '0103_email_changes', '0104_connect_link_address', '0105_revoke_stopped_keys', '0106_owner_row_limits_pending', '0107_shipping', '0108_shipping_keys', '0109_shipping_bookings', '0110_shipping_labels', '0111_shipping_tracking', '0112_shipping_refunds', '0113_shipping_customs', '0120_text_templates', '0125_sms_accounts', '0126_text_consent', '0127_inbound_events', '0128_text_deliveries', '0129_inbound_lost_claims', '0130_text_runs', '0131_text_run_recipients', '0132_text_confirmations', '0134_text_threads', '0135_text_reply_switches', '0136_text_delivery_about', '0140_person_links', '0141_user_access_end', '0142_user_credential', '0143_session_idle', '0144_notification_actor', '0150_read_log', '0151_holds', '0152_sweep_runs', '0153_record_periods', '0154_audit_short_keep', '0155_consent_confirmations', '0156_package_reviews', '0157_customer_surfaces', '0158_row_surfaces', '0159_app_forks', '0160_texts_per_install', '0161_legal_texts', '0162_landing_v1', '0163_figure_alerts', '0164_insights', '0165_view_facets', '0166_board_email', '0167_board_changes', '0168_view_ledger', '0169_view_visitors', '0170_view_months', '0171_customer_activity', '0172_page_place', '0173_translation_packages', '0174_translations_grant_carry', '0175_translation_fill', '0176_inbound_bodies', '0177_mailboxes', '0178_mailbox_sign_in', '0179_mail_files', '0180_mailbox_sender_checks', '0181_resend_receiving', '0182_file_scan', '0183_file_scan_index', '0184_legal_text_language', '0185_review_moderation', '0186_memberships', '0187_membership_period_notes', '0200_quiz_store', '0215_media_file_kinds', '0216_public_key_classrooms', '0217_media_positions', '0225_public_devices', '0226_refund_occurred', '0227_payment_fee', '0230_role_second_factor', '0231_membership_first_access', '0232_membership_law_notices', '0235_membership_requests', '0236_chat_available', '0237_file_made', '0238_studio_runs', '0239_video_assets', '0240_timetable_runs', '0241_membership_start', '0242_membership_pauses', '0243_membership_request_rows', '0244_membership_withdrawal', '0245_point_marks', '0260_status_links', '0270_membership_notice', '0271_refund_waits', '0272_membership_withdrawn_at', '0273_owed_given', '0274_end_refund_at', '0280_outside_sends', '0281_books', '0282_nightly_deletion', '0283_receipts_looked_at', '0284_forget_asked', '0285_left_files', '0286_pin_doors', '0288_shared_rows', '0289_refund_notes', '0291_books_days', '0293_document_originals', '0294_original_dues', '0295_refund_sent', '0296_document_xml', '0297_original_numbers']);
        // Nothing of 0047's here; 0048 adds a key's peak, two columns of its own, and 0049 a table of its own; 0067 lets a run's campaign go.
        expect(
          (await allColumnTypes(m)).filter((column) => !column.startsWith('adminium_locales.ai_drafts:') && !column.startsWith('adminium_files.leaving:') && !column.startsWith('adminium_app_tables.receipts_looked_at:') && !/^adminium_(original_dues|original_numbers|pin_devices|pin_codes|pin_noted|shared_rows|refund_notes|left_looks|left_files|records_said|outside_channels|outside_sends|outside_parts|books_matches|books_rules|books_answers|books_real|books_seen|books_notes|books_files|status_links|status_link_copies|read_log|holds|hold_keys|sweep_runs|record_periods|surface_members|row_surfaces|legal_sources|legal_drafts|legal_versions|legal_texts|legal_imports|outbox_day_counts)\.|^adminium_public_(sessions|challenges)\.surface:|^adminium_public_devices\.|^adminium_public_sessions\.device_id:|^adminium_roles\.second_factor:|^adminium_audit_log\.short_keep:|^adminium_pages\.place:|^adminium_files\.(scan|made):|^adminium_documents\.(cleared_at|original_(key|format|profile|row)|xml_file_id):|^adminium_translations\.(scope|namespace|install|origin|run_id|approved_by|approved_at|unused_since):|^adminium_translation_(runs|scopes)\.|^adminium_person_links\.|^adminium_users\.(access_ends_at|credential_issued_(by|at)):|^adminium_sessions\.idle_ms:|^adminium_notifications\.actor_id:|^adminium_add_on_credentials\.refused_(code|at):|^adminium_(sms_accounts|text_stop_list|text_consent_log|inbound_events|text_deliveries|text_send_days|text_runs|text_run_recipients|text_confirmations|mailboxes|mailbox_apps|mailbox_sign_ins|mail_send_grants|mail_files|resend_accounts|connected_accounts|connect_links|oauth_flows|calendar_sync|calendar_events|calendar_dirty|calendar_channels|calendar_clashes)\.|^adminium_public_keys\.(peak_(reads|writes)|classrooms):|^adminium_project_apps\.|^adminium_app_after_install_hidden\.|^adminium_automations\.(managed_by|template_key|content_hash|module|figure_side|figure_state):|^adminium_scheduled_reports\.(kind|board_options):|^adminium_manifests\.(modules|fork):|^adminium_roles\.(modules|names):|^adminium_app_tables\.module:|^adminium_automation_spells\.|^adminium_notification_schedules\.|^adminium_assistant_turns\.(context|host|draft|answer|proposal_claimed_at|proposal_done_at):|^adminium_assistant_sessions\.kind:|^adminium_assistant_use\.|^adminium_team(s|_members)\.|^adminium_email_templates\.assistant_wrote_at:|^adminium_users\.figma_|^adminium_(payment_attempts|payment_events|payments|refunds|payment_links|payable_profiles|payment_methods|payment_settings|payment_counters|payment_readers)\.|^adminium_removed_rows\.|^adminium_(address_keys|consent_log|stop_list)\.|^adminium_email_(notice_endpoints|dkim_keys)\.|^adminium_email_runs\.(template_id|rate_per_hour|state|mail_class|basis|content_id|track_clicks):|^adminium_email_(run_contents|sends|send_counters)\.|^adminium_privacy_exports\.|^adminium_form_marks\.|^adminium_picture_use\.|^adminium_public_uploads\.|^adminium_(app_saves|app_after_install|workspaces|workspace_connections|item_workspaces|workspace_saves|workspace_installs)\.|^adminium_user_prefs\.workspace_id:|^adminium_(email_templates|report_documents|invoice_documents)\.shown_in:|^adminium_manifests\.(scope_key|instance_slug):|^adminium_manifest_attachments\.(host_install|flag):|^adminium_add_on_settings\.manifest_id:|^adminium_roles\.manifest_id:|^adminium_(automations|email_templates|public_keys|public_endpoints|document_profiles|documents)\.install_id:|^adminium_add_on_settings\.add_on_key:|^adminium_(app_parts|app_updates|app_instance_undo)\.|^adminium_email_templates\.send_as:|^adminium_operator_(holds|tallies)\.|^adminium_chat_ai_(days|addresses)\.|^adminium_(view_days|visitors|visits|source_days|calendar_feeds|email_changes|shipping_settings|shipping_quotes|shipping_accounts|shipping_limits|shipping_day_labels|shipping_bookings|shipping_track_installs|shipping_parcels|shipping_track_events|text_templates|text_threads|text_thread_messages|text_reply_switches|text_auto_answers|package_reviews|consent_confirmations|landing_v1|view_facets|insights|board_changes|view_ledger|view_ledger_days|view_salts|view_visitors|view_months|view_rollup|customer_activity|review_holds|review_deletions|memberships|membership_periods|membership_prices|membership_events|membership_settings|membership_notices|membership_pauses|membership_cancel_requests|membership_price_offers|trial_history|quiz_keys|quiz_draws|media_positions|chat_available|studio_runs|video_assets|video_providers|timetable_runs|point_marks)\./.test(column)),
          // 0076 keys an add-on's settings by its install: the key column it was keyed by is no longer what it was.
          // 0173 widens the words' scope and namespace for every package's words; 0175 adds a language's AI-drafts switch.
        ).toEqual(before.filter((column) => !column.startsWith('adminium_email_runs.template_id:') && !column.startsWith('adminium_add_on_settings.add_on_key:') && !/^adminium_translations\.(scope|namespace):/.test(column)));
      } else {
        const before = await textColumns(m);
        expect(before).toHaveLength(34);
        expect(before.filter((c) => c.type !== 'text')).toEqual([]);
        expect(before.filter((c) => c.nullable === 'NO').map((c) => `${c.table}.${c.column}`)).toEqual([
          'adminium_add_on_credentials.payload',
          'adminium_app_outboxes.definition',
          'adminium_public_endpoints.definition',
          'adminium_public_keys.token_encrypted',
          'adminium_translations.value',
          'adminium_webhooks.secret_encrypted',
        ]);
        // What the previous build refused.
        await expect(
          publicEndpointsRepo(m).create({ connectionId, ref: 'refused', origin: 'custom', definition: BIG }, T0),
        ).rejects.toThrow(/Data too long/);

        expect((await applyMigrations(m.db, { dialect: m.dialect })).applied).toEqual(['0047_mysql_longtext', '0048_public_key_peak', '0049_project_apps', '0050_catalog_default', '0051_automation_ownership', '0052_assistant_turn_page', '0053_assistant_use', '0054_assistant_abilities', '0055_assistant_proposal_claim', '0056_email_assistant_wrote', '0057_teams', '0058_app_modules', '0059_spells_and_quiet_hours', '0060_notification_switches', '0061_user_figma_token', '0062_payments', '0063_payment_dispute_outcome', '0064_removed_rows', '0065_consent_log', '0066_stop_list', '0067_email_send_ledger', '0068_mail_relay_secrets', '0069_email_run_track_clicks', '0070_privacy_exports', '0071_pictures_made', '0072_desktop_setup_words', '0073_form_marks', '0074_public_uploads', '0075_own_apps_and_workspaces', '0076_installs_per_database', '0077_app_parts', '0078_app_updates', '0079_app_instance_undo', '0080_template_send_as', '0082_workspace_install_document', '0083_app_after_install_hidden', '0086_app_save_names', '0087_app_save_carried', '0088_operator_holds', '0089_operator_tallies', '0090_payment_public_starts', '0091_app_refund_rows', '0092_card_readers', '0094_chat_ai_tally', '0095_chat_ai_addresses', '0096_view_days', '0097_visitors', '0099_source_days', '0100_connected_accounts', '0101_calendar_feeds', '0102_calendar_sync', '0103_email_changes', '0104_connect_link_address', '0105_revoke_stopped_keys', '0106_owner_row_limits_pending', '0107_shipping', '0108_shipping_keys', '0109_shipping_bookings', '0110_shipping_labels', '0111_shipping_tracking', '0112_shipping_refunds', '0113_shipping_customs', '0120_text_templates', '0125_sms_accounts', '0126_text_consent', '0127_inbound_events', '0128_text_deliveries', '0129_inbound_lost_claims', '0130_text_runs', '0131_text_run_recipients', '0132_text_confirmations', '0134_text_threads', '0135_text_reply_switches', '0136_text_delivery_about', '0140_person_links', '0141_user_access_end', '0142_user_credential', '0143_session_idle', '0144_notification_actor', '0150_read_log', '0151_holds', '0152_sweep_runs', '0153_record_periods', '0154_audit_short_keep', '0155_consent_confirmations', '0156_package_reviews', '0157_customer_surfaces', '0158_row_surfaces', '0159_app_forks', '0160_texts_per_install', '0161_legal_texts', '0162_landing_v1', '0163_figure_alerts', '0164_insights', '0165_view_facets', '0166_board_email', '0167_board_changes', '0168_view_ledger', '0169_view_visitors', '0170_view_months', '0171_customer_activity', '0172_page_place', '0173_translation_packages', '0174_translations_grant_carry', '0175_translation_fill', '0176_inbound_bodies', '0177_mailboxes', '0178_mailbox_sign_in', '0179_mail_files', '0180_mailbox_sender_checks', '0181_resend_receiving', '0182_file_scan', '0183_file_scan_index', '0184_legal_text_language', '0185_review_moderation', '0186_memberships', '0187_membership_period_notes', '0200_quiz_store', '0215_media_file_kinds', '0216_public_key_classrooms', '0217_media_positions', '0225_public_devices', '0226_refund_occurred', '0227_payment_fee', '0230_role_second_factor', '0231_membership_first_access', '0232_membership_law_notices', '0235_membership_requests', '0236_chat_available', '0237_file_made', '0238_studio_runs', '0239_video_assets', '0240_timetable_runs', '0241_membership_start', '0242_membership_pauses', '0243_membership_request_rows', '0244_membership_withdrawal', '0245_point_marks', '0260_status_links', '0270_membership_notice', '0271_refund_waits', '0272_membership_withdrawn_at', '0273_owed_given', '0274_end_refund_at', '0280_outside_sends', '0281_books', '0282_nightly_deletion', '0283_receipts_looked_at', '0284_forget_asked', '0285_left_files', '0286_pin_doors', '0288_shared_rows', '0289_refund_notes', '0291_books_days', '0293_document_originals', '0294_original_dues', '0295_refund_sent', '0296_document_xml', '0297_original_numbers']);
        const after = await textColumns(m);
        // 0061's Figma token and 0064's removed rows are columns of their own, `longtext` from the start.
        const consent = ['adminium_address_keys', 'adminium_consent_log', 'adminium_stop_list'];
        const own = ['adminium_original_dues', 'adminium_books_files', 'adminium_books_seen', 'adminium_view_ledger', 'adminium_point_marks', 'adminium_view_visitors', 'adminium_legal_drafts', 'adminium_legal_texts', 'adminium_holds', 'adminium_record_periods', 'adminium_shipping_bookings', 'adminium_shipping_parcels', 'adminium_text_templates', 'adminium_sms_accounts', 'adminium_text_stop_list', 'adminium_text_consent_log', 'adminium_inbound_events', 'adminium_mailboxes', 'adminium_mailbox_apps', 'adminium_mailbox_sign_ins', 'adminium_mail_send_grants', 'adminium_mail_files', 'adminium_resend_accounts', 'adminium_text_deliveries', 'adminium_text_threads', 'adminium_text_thread_messages', 'adminium_text_runs', 'adminium_connected_accounts', 'adminium_oauth_flows', 'adminium_calendar_sync', 'adminium_calendar_channels', 'adminium_removed_rows', ...consent, 'adminium_email_notice_endpoints', 'adminium_email_dkim_keys', 'adminium_workspaces', 'adminium_workspace_saves', 'adminium_workspace_installs', 'adminium_package_reviews', 'adminium_landing_v1', 'adminium_quiz_keys', 'adminium_quiz_draws', 'adminium_membership_cancel_requests', 'adminium_video_providers'];
        expect(after.filter((c) => !(c.table === 'adminium_users' && c.column === 'figma_token_encrypted') && !own.includes(c.table))).toEqual(before.map((c) => ({ ...c, type: 'longtext' })));
        expect(after.filter((c) => consent.includes(c.table)).map((c) => `${c.table}.${c.column}:${c.type}`).sort()).toEqual([
          'adminium_address_keys.key_encrypted:longtext',
          'adminium_consent_log.note:longtext',
          'adminium_consent_log.wording:longtext',
          'adminium_stop_list.address_encrypted:longtext',
        ]);
        expect(after.filter((c) => c.table === 'adminium_removed_rows').map((c) => `${c.column}:${c.type}`).sort()).toEqual(['image:longtext', 'pk:longtext', 'reason:longtext']);
        expect(after.find((c) => c.table === 'adminium_users' && c.column === 'figma_token_encrypted')?.type).toBe('longtext');
      }

      expect((await publicEndpointsRepo(m).findById(endpoint.id))?.definition).toBe(kept);
      const big = await publicEndpointsRepo(m).create({ connectionId, ref: 'big', origin: 'custom', definition: BIG }, T0);
      expect((await publicEndpointsRepo(m).findById(big.id))?.definition).toBe(BIG);
      // The ledger holds: a second run applies nothing and reports no drift.
      expect((await applyMigrations(m.db, { dialect: m.dialect })).applied).toEqual([]);
    });
  });
}

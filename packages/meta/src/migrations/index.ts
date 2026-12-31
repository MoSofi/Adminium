// SPDX-License-Identifier: MIT
/**
 * Ordered, append-only migration list. Up-only: a
 * mistake ships as a new compensating migration; an applied migration is never
 * edited (enforced by the runner's checksum drift detection).
 *
 * MySQL DDL constraint: `CREATE INDEX IF NOT EXISTS` does not exist on MySQL
 * (tables: fine; indexes: parse error), so index creation here carries no
 * `.ifNotExists()` — the ledger's exactly-once guarantee is the idempotency
 * mechanism, and a rerun after a mid-migration crash failing loudly on a
 * duplicate index beats silently diverging. DECISION (2026-07-20,
 * pre-release): stripping those 29 index guards changed 0001–0007's checksums.
 * Acceptable exactly once — no release exists, a MySQL meta store could never
 * have migrated at all (this parse error, first caught by CI's first-ever
 * [mysql] meta leg), and dev stores re-init. The same 2026-07-20 window also
 * converted 0001–0006's 47 column-level REFERENCES clauses — which MySQL
 * parses and silently discards, leaving a MySQL meta store with zero
 * referential integrity — to named table-level `fk_adminium_*` constraints.
 * After v1.0, checksum-changing edits are forbidden; ship compensating
 * migrations instead.
 */

import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { up as up0001 } from './0001_core_auth.js';
import { up as up0002 } from './0002_rbac.js';
import { up as up0003 } from './0003_connections_schema.js';
import { up as up0004 } from './0004_pages_views.js';
import { up as up0005 } from './0005_ops.js';
import { up as up0006 } from './0006_platform.js';
import { up as up0007 } from './0007_llm_runs.js';
import { up as up0008 } from './0008_llm_overrides.js';
import { up as up0009 } from './0009_views_kind.js';
import { up as up0010 } from './0010_llm_prompt_version_width.js';
import { up as up0011 } from './0011_i18n_runtime.js';
import { up as up0012 } from './0012_locale_width.js';
import { up as up0013 } from './0013_connection_last_error_hint.js';
import { up as up0015 } from './0015_connection_tenant_config.js';
import { up as up0014 } from './0014_public_surface.js';
import { up as up0016 } from './0016_audit_entity.js';
import { up as up0017 } from './0017_surface_binding.js';
import { up as up0018 } from './0018_connection_timezone_source.js';
import { up as up0019 } from './0019_connection_disabled.js';
import { up as up0020 } from './0020_manifests_add_on.js';
import { up as up0021 } from './0021_add_on_credentials.js';
import { up as up0023 } from './0023_schema_authoring.js';
import { up as up0022 } from './0022_studio_namespace.js';
import { up as up0024 } from './0024_file_destinations.js';
import { up as up0025 } from './0025_schema_change_acknowledged_rows.js';
import { up as up0026 } from './0026_email_documents.js';
import { up as up0027 } from './0027_invoice_documents.js';
import { up as up0028 } from './0028_automations_runtime.js';
import { up as up0029 } from './0029_dataio_files_email_namespace.js';
import { up as up0031 } from './0031_documents.js';
import { up as up0032 } from './0032_nav_group_width.js';
import { up as up0033 } from './0033_connection_project_key.js';
import { up as up0034 } from './0034_project_files.js';
import { up as up0035 } from './0035_option_lists.js';
import { up as up0036 } from './0036_assistant_sessions.js';
import { up as up0037 } from './0037_manifest_package_integrity.js';
import { up as up0038 } from './0038_public_endpoints.js';
import { up as up0039 } from './0039_app_install_records.js';
import { up as up0040 } from './0040_app_staff_grant.js';
import { up as up0041 } from './0041_session_persistent.js';
import { up as up0042 } from './0042_clinic_platform.js';
import { up as up0043 } from './0043_roles_namespace.js';
import { up as up0044 } from './0044_invoicing_platform.js';
import { up as up0045 } from './0045_app_table_shapes.js';
import { up as up0046 } from './0046_public_sessions_ended.js';
import { up as up0047 } from './0047_mysql_longtext.js';
import { up as up0048 } from './0048_public_key_peak.js';
import { up as up0049 } from './0049_project_apps.js';
import { up as up0050 } from './0050_catalog_default.js';
import { up as up0051 } from './0051_automation_ownership.js';
import { up as up0052 } from './0052_assistant_turn_page.js';
import { up as up0053 } from './0053_assistant_use.js';
import { up as up0054 } from './0054_assistant_abilities.js';
import { up as up0055 } from './0055_assistant_proposal_claim.js';
import { up as up0056 } from './0056_email_assistant_wrote.js';
import { up as up0057 } from './0057_teams.js';
import { up as up0058 } from './0058_app_modules.js';
import { up as up0059 } from './0059_spells_and_quiet_hours.js';
import { up as up0060 } from './0060_notification_switches.js';
import { up as up0061 } from './0061_user_figma_token.js';
import { up as up0062 } from './0062_payments.js';
import { up as up0063 } from './0063_payment_dispute_outcome.js';
import { up as up0064 } from './0064_removed_rows.js';
import { up as up0065 } from './0065_consent_log.js';
import { up as up0066 } from './0066_stop_list.js';
import { up as up0067 } from './0067_email_send_ledger.js';
import { up as up0068 } from './0068_mail_relay_secrets.js';
import { up as up0069 } from './0069_email_run_track_clicks.js';
import { up as up0070 } from './0070_privacy_exports.js';
import { up as up0071 } from './0071_pictures_made.js';
import { up as up0072 } from './0072_desktop_setup_words.js';
import { up as up0073 } from './0073_form_marks.js';
import { up as up0074 } from './0074_public_uploads.js';
import { up as up0075 } from './0075_own_apps_and_workspaces.js';
import { up as up0076 } from './0076_installs_per_database.js';
import { up as up0077 } from './0077_app_parts.js';
import { up as up0078 } from './0078_app_updates.js';
import { up as up0079 } from './0079_app_instance_undo.js';
import { up as up0080 } from './0080_template_send_as.js';
import { up as up0082 } from './0082_workspace_install_document.js';
import { up as up0083 } from './0083_app_after_install_hidden.js';
import { up as up0086 } from './0086_app_save_names.js';
import { up as up0087 } from './0087_app_save_carried.js';
import { up as up0088 } from './0088_operator_holds.js';
import { up as up0089 } from './0089_operator_tallies.js';
import { up as up0090 } from './0090_payment_public_starts.js';
import { up as up0091 } from './0091_app_refund_rows.js';
import { up as up0092 } from './0092_card_readers.js';
import { up as up0094 } from './0094_chat_ai_tally.js';
import { up as up0095 } from './0095_chat_ai_addresses.js';
import { up as up0096 } from './0096_view_days.js';
import { up as up0097 } from './0097_visitors.js';
import { up as up0099 } from './0099_source_days.js';
import { up as up0100 } from './0100_connected_accounts.js';
import { up as up0101 } from './0101_calendar_feeds.js';
import { up as up0102 } from './0102_calendar_sync.js';
import { up as up0103 } from './0103_email_changes.js';
import { up as up0104 } from './0104_connect_link_address.js';
import { up as up0105 } from './0105_revoke_stopped_keys.js';
import { up as up0106 } from './0106_owner_row_limits_pending.js';
import { up as up0107 } from './0107_shipping.js';
import { up as up0108 } from './0108_shipping_keys.js';
import { up as up0109 } from './0109_shipping_bookings.js';
import { up as up0110 } from './0110_shipping_labels.js';
import { up as up0111 } from './0111_shipping_tracking.js';
import { up as up0112 } from './0112_shipping_refunds.js';
import { up as up0113 } from './0113_shipping_customs.js';
import { up as up0120 } from './0120_text_templates.js';
import { up as up0125 } from './0125_sms_accounts.js';
import { up as up0126 } from './0126_text_consent.js';
import { up as up0127 } from './0127_inbound_events.js';
import { up as up0128 } from './0128_text_deliveries.js';
import { up as up0129 } from './0129_inbound_lost_claims.js';
import { up as up0130 } from './0130_text_runs.js';
import { up as up0131 } from './0131_text_run_recipients.js';
import { up as up0132 } from './0132_text_confirmations.js';
import { up as up0134 } from './0134_text_threads.js';
import { up as up0135 } from './0135_text_reply_switches.js';
import { up as up0136 } from './0136_text_delivery_about.js';
import { up as up0140 } from './0140_person_links.js';
import { up as up0141 } from './0141_user_access_end.js';
import { up as up0142 } from './0142_user_credential.js';
import { up as up0143 } from './0143_session_idle.js';
import { up as up0144 } from './0144_notification_actor.js';
import { up as up0150 } from './0150_read_log.js';
import { up as up0151 } from './0151_holds.js';
import { up as up0152 } from './0152_sweep_runs.js';
import { up as up0153 } from './0153_record_periods.js';
import { up as up0154 } from './0154_audit_short_keep.js';
import { up as up0155 } from './0155_consent_confirmations.js';
import { up as up0156 } from './0156_package_reviews.js';
import { up as up0157 } from './0157_customer_surfaces.js';
import { up as up0158 } from './0158_row_surfaces.js';
import { up as up0159 } from './0159_app_forks.js';
import { up as up0160 } from './0160_texts_per_install.js';
import { up as up0161 } from './0161_legal_texts.js';
import { up as up0162 } from './0162_landing_v1.js';
import { up as up0163 } from './0163_figure_alerts.js';
import { up as up0164 } from './0164_insights.js';
import { up as up0165 } from './0165_view_facets.js';
import { up as up0166 } from './0166_board_email.js';
import { up as up0167 } from './0167_board_changes.js';
import { up as up0168 } from './0168_view_ledger.js';
import { up as up0169 } from './0169_view_visitors.js';
import { up as up0170 } from './0170_view_months.js';
import { up as up0171 } from './0171_customer_activity.js';
import { up as up0172 } from './0172_page_place.js';
import { up as up0173 } from './0173_translation_packages.js';
import { up as up0174 } from './0174_translations_grant_carry.js';
import { up as up0175 } from './0175_translation_fill.js';
import { up as up0176 } from './0176_inbound_bodies.js';
import { up as up0177 } from './0177_mailboxes.js';
import { up as up0178 } from './0178_mailbox_sign_in.js';
import { up as up0179 } from './0179_mail_files.js';
import { up as up0180 } from './0180_mailbox_sender_checks.js';
import { up as up0181 } from './0181_resend_receiving.js';
import { up as up0182 } from './0182_file_scan.js';
import { up as up0183 } from './0183_file_scan_index.js';
import { up as up0184 } from './0184_legal_text_language.js';
import { up as up0185 } from './0185_review_moderation.js';
import { up as up0186 } from './0186_memberships.js';
import { up as up0187 } from './0187_membership_period_notes.js';
import { up as up0200 } from './0200_quiz_store.js';
import { up as up0215 } from './0215_media_file_kinds.js';
import { up as up0216 } from './0216_public_key_classrooms.js';
import { up as up0217 } from './0217_media_positions.js';
import { up as up0225 } from './0225_public_devices.js';
import { up as up0226 } from './0226_refund_occurred.js';
import { up as up0227 } from './0227_payment_fee.js';
import { up as up0230 } from './0230_role_second_factor.js';
import { up as up0231 } from './0231_membership_first_access.js';
import { up as up0232 } from './0232_membership_law_notices.js';
import { up as up0235 } from './0235_membership_requests.js';
import { up as up0236 } from './0236_chat_available.js';
import { up as up0237 } from './0237_file_made.js';
import { up as up0238 } from './0238_studio_runs.js';
import { up as up0239 } from './0239_video_assets.js';
import { up as up0240 } from './0240_timetable_runs.js';
import { up as up0241 } from './0241_membership_start.js';
import { up as up0242 } from './0242_membership_pauses.js';
import { up as up0243 } from './0243_membership_request_rows.js';
import { up as up0244 } from './0244_membership_withdrawal.js';
import { up as up0245 } from './0245_point_marks.js';
import { up as up0260 } from './0260_status_links.js';
import { up as up0270 } from './0270_membership_notice.js';
import { up as up0271 } from './0271_refund_waits.js';
import { up as up0272 } from './0272_membership_withdrawn_at.js';
import { up as up0273 } from './0273_owed_given.js';
import { up as up0274 } from './0274_end_refund_at.js';
import { up as up0280 } from './0280_outside_sends.js';
import { up as up0281 } from './0281_books.js';
import { up as up0282 } from './0282_nightly_deletion.js';
import { up as up0283 } from './0283_receipts_looked_at.js';
import { up as up0284 } from './0284_forget_asked.js';
import { up as up0285 } from './0285_left_files.js';
import { up as up0286 } from './0286_pin_doors.js';
import { up as up0288 } from './0288_shared_rows.js';
import { up as up0289 } from './0289_refund_notes.js';
import { up as up0291 } from './0291_books_days.js';
import { up as up0293 } from './0293_document_originals.js';
import { up as up0294 } from './0294_original_dues.js';
import { up as up0295 } from './0295_refund_sent.js';
import { up as up0296 } from './0296_document_xml.js';
import { up as up0297 } from './0297_original_numbers.js';
import { up as up0030 } from './0030_report_documents.js';

export interface MetaMigration {
  /** Basename, e.g. `0001_core_auth` — the ledger PK. */
  readonly name: string;
  readonly up: (db: Kysely<unknown>, c: ColumnHelpers) => Promise<void>;
}

export const ALL_MIGRATIONS: readonly MetaMigration[] = [
  { name: '0001_core_auth', up: up0001 },
  { name: '0002_rbac', up: up0002 },
  { name: '0003_connections_schema', up: up0003 },
  { name: '0004_pages_views', up: up0004 },
  { name: '0005_ops', up: up0005 },
  { name: '0006_platform', up: up0006 },
  { name: '0007_llm_runs', up: up0007 },
  { name: '0008_llm_overrides', up: up0008 },
  { name: '0009_views_kind', up: up0009 },
  { name: '0010_llm_prompt_version_width', up: up0010 },
  { name: '0011_i18n_runtime', up: up0011 },
  { name: '0012_locale_width', up: up0012 },
  { name: '0013_connection_last_error_hint', up: up0013 },
  { name: '0014_public_surface', up: up0014 },
  { name: '0015_connection_tenant_config', up: up0015 },
  { name: '0016_audit_entity', up: up0016 },
  { name: '0017_surface_binding', up: up0017 },
  { name: '0018_connection_timezone_source', up: up0018 },
  { name: '0019_connection_disabled', up: up0019 },
  { name: '0020_manifests_add_on', up: up0020 },
  { name: '0021_add_on_credentials', up: up0021 },
  { name: '0022_studio_namespace', up: up0022 },
  { name: '0023_schema_authoring', up: up0023 },
  { name: '0024_file_destinations', up: up0024 },
  { name: '0025_schema_change_acknowledged_rows', up: up0025 },
  { name: '0026_email_documents', up: up0026 },
  { name: '0027_invoice_documents', up: up0027 },
  { name: '0028_automations_runtime', up: up0028 },
  { name: '0029_dataio_files_email_namespace', up: up0029 },
  { name: '0030_report_documents', up: up0030 },
  { name: '0031_documents', up: up0031 },
  { name: '0032_nav_group_width', up: up0032 },
  { name: '0033_connection_project_key', up: up0033 },
  { name: '0034_project_files', up: up0034 },
  { name: '0035_option_lists', up: up0035 },
  { name: '0036_assistant_sessions', up: up0036 },
  { name: '0037_manifest_package_integrity', up: up0037 },
  { name: '0038_public_endpoints', up: up0038 },
  { name: '0039_app_install_records', up: up0039 },
  { name: '0040_app_staff_grant', up: up0040 },
  { name: '0041_session_persistent', up: up0041 },
  { name: '0042_clinic_platform', up: up0042 },
  { name: '0043_roles_namespace', up: up0043 },
  { name: '0044_invoicing_platform', up: up0044 },
  { name: '0045_app_table_shapes', up: up0045 },
  { name: '0046_public_sessions_ended', up: up0046 },
  { name: '0047_mysql_longtext', up: up0047 },
  { name: '0048_public_key_peak', up: up0048 },
  { name: '0049_project_apps', up: up0049 },
  { name: '0050_catalog_default', up: up0050 },
  { name: '0051_automation_ownership', up: up0051 },
  { name: '0052_assistant_turn_page', up: up0052 },
  { name: '0053_assistant_use', up: up0053 },
  { name: '0054_assistant_abilities', up: up0054 },
  { name: '0055_assistant_proposal_claim', up: up0055 },
  { name: '0056_email_assistant_wrote', up: up0056 },
  { name: '0057_teams', up: up0057 },
  { name: '0058_app_modules', up: up0058 },
  { name: '0059_spells_and_quiet_hours', up: up0059 },
  { name: '0060_notification_switches', up: up0060 },
  { name: '0061_user_figma_token', up: up0061 },
  { name: '0062_payments', up: up0062 },
  { name: '0063_payment_dispute_outcome', up: up0063 },
  { name: '0064_removed_rows', up: up0064 },
  { name: '0065_consent_log', up: up0065 },
  { name: '0066_stop_list', up: up0066 },
  { name: '0067_email_send_ledger', up: up0067 },
  { name: '0068_mail_relay_secrets', up: up0068 },
  { name: '0069_email_run_track_clicks', up: up0069 },
  { name: '0070_privacy_exports', up: up0070 },
  { name: '0071_pictures_made', up: up0071 },
  { name: '0072_desktop_setup_words', up: up0072 },
  { name: '0073_form_marks', up: up0073 },
  { name: '0074_public_uploads', up: up0074 },
  { name: '0075_own_apps_and_workspaces', up: up0075 },
  { name: '0076_installs_per_database', up: up0076 },
  { name: '0077_app_parts', up: up0077 },
  { name: '0078_app_updates', up: up0078 },
  { name: '0079_app_instance_undo', up: up0079 },
  { name: '0080_template_send_as', up: up0080 },
  { name: '0082_workspace_install_document', up: up0082 },
  { name: '0083_app_after_install_hidden', up: up0083 },
  { name: '0086_app_save_names', up: up0086 },
  { name: '0087_app_save_carried', up: up0087 },
  { name: '0088_operator_holds', up: up0088 },
  { name: '0089_operator_tallies', up: up0089 },
  { name: '0090_payment_public_starts', up: up0090 },
  { name: '0091_app_refund_rows', up: up0091 },
  { name: '0092_card_readers', up: up0092 },
  { name: '0094_chat_ai_tally', up: up0094 },
  { name: '0095_chat_ai_addresses', up: up0095 },
  { name: '0096_view_days', up: up0096 },
  { name: '0097_visitors', up: up0097 },
  { name: '0099_source_days', up: up0099 },
  { name: '0100_connected_accounts', up: up0100 },
  { name: '0101_calendar_feeds', up: up0101 },
  { name: '0102_calendar_sync', up: up0102 },
  { name: '0103_email_changes', up: up0103 },
  { name: '0104_connect_link_address', up: up0104 },
  { name: '0105_revoke_stopped_keys', up: up0105 },
  { name: '0106_owner_row_limits_pending', up: up0106 },
  { name: '0107_shipping', up: up0107 },
  { name: '0108_shipping_keys', up: up0108 },
  { name: '0109_shipping_bookings', up: up0109 },
  { name: '0110_shipping_labels', up: up0110 },
  { name: '0111_shipping_tracking', up: up0111 },
  { name: '0112_shipping_refunds', up: up0112 },
  { name: '0113_shipping_customs', up: up0113 },
  { name: '0120_text_templates', up: up0120 },
  { name: '0125_sms_accounts', up: up0125 },
  { name: '0126_text_consent', up: up0126 },
  { name: '0127_inbound_events', up: up0127 },
  { name: '0128_text_deliveries', up: up0128 },
  { name: '0129_inbound_lost_claims', up: up0129 },
  { name: '0130_text_runs', up: up0130 },
  { name: '0131_text_run_recipients', up: up0131 },
  { name: '0132_text_confirmations', up: up0132 },
  { name: '0134_text_threads', up: up0134 },
  { name: '0135_text_reply_switches', up: up0135 },
  { name: '0136_text_delivery_about', up: up0136 },
  { name: '0140_person_links', up: up0140 },
  { name: '0141_user_access_end', up: up0141 },
  { name: '0142_user_credential', up: up0142 },
  { name: '0143_session_idle', up: up0143 },
  { name: '0144_notification_actor', up: up0144 },
  { name: '0150_read_log', up: up0150 },
  { name: '0151_holds', up: up0151 },
  { name: '0152_sweep_runs', up: up0152 },
  { name: '0153_record_periods', up: up0153 },
  { name: '0154_audit_short_keep', up: up0154 },
  { name: '0155_consent_confirmations', up: up0155 },
  { name: '0156_package_reviews', up: up0156 },
  { name: '0157_customer_surfaces', up: up0157 },
  { name: '0158_row_surfaces', up: up0158 },
  { name: '0159_app_forks', up: up0159 },
  { name: '0160_texts_per_install', up: up0160 },
  { name: '0161_legal_texts', up: up0161 },
  { name: '0162_landing_v1', up: up0162 },
  { name: '0163_figure_alerts', up: up0163 },
  { name: '0164_insights', up: up0164 },
  { name: '0165_view_facets', up: up0165 },
  { name: '0166_board_email', up: up0166 },
  { name: '0167_board_changes', up: up0167 },
  { name: '0168_view_ledger', up: up0168 },
  { name: '0169_view_visitors', up: up0169 },
  { name: '0170_view_months', up: up0170 },
  { name: '0171_customer_activity', up: up0171 },
  { name: '0172_page_place', up: up0172 },
  { name: '0173_translation_packages', up: up0173 },
  { name: '0174_translations_grant_carry', up: up0174 },
  { name: '0175_translation_fill', up: up0175 },
  { name: '0176_inbound_bodies', up: up0176 },
  { name: '0177_mailboxes', up: up0177 },
  { name: '0178_mailbox_sign_in', up: up0178 },
  { name: '0179_mail_files', up: up0179 },
  { name: '0180_mailbox_sender_checks', up: up0180 },
  { name: '0181_resend_receiving', up: up0181 },
  { name: '0182_file_scan', up: up0182 },
  { name: '0183_file_scan_index', up: up0183 },
  { name: '0184_legal_text_language', up: up0184 },
  { name: '0185_review_moderation', up: up0185 },
  { name: '0186_memberships', up: up0186 },
  { name: '0187_membership_period_notes', up: up0187 },
  { name: '0200_quiz_store', up: up0200 },
  { name: '0215_media_file_kinds', up: up0215 },
  { name: '0216_public_key_classrooms', up: up0216 },
  { name: '0217_media_positions', up: up0217 },
  { name: '0225_public_devices', up: up0225 },
  { name: '0226_refund_occurred', up: up0226 },
  { name: '0227_payment_fee', up: up0227 },
  { name: '0230_role_second_factor', up: up0230 },
  { name: '0231_membership_first_access', up: up0231 },
  { name: '0232_membership_law_notices', up: up0232 },
  { name: '0235_membership_requests', up: up0235 },
  { name: '0236_chat_available', up: up0236 },
  { name: '0237_file_made', up: up0237 },
  { name: '0238_studio_runs', up: up0238 },
  { name: '0239_video_assets', up: up0239 },
  { name: '0240_timetable_runs', up: up0240 },
  { name: '0241_membership_start', up: up0241 },
  { name: '0242_membership_pauses', up: up0242 },
  { name: '0243_membership_request_rows', up: up0243 },
  { name: '0244_membership_withdrawal', up: up0244 },
  { name: '0245_point_marks', up: up0245 },
  { name: '0260_status_links', up: up0260 },
  { name: '0270_membership_notice', up: up0270 },
  { name: '0271_refund_waits', up: up0271 },
  { name: '0272_membership_withdrawn_at', up: up0272 },
  { name: '0273_owed_given', up: up0273 },
  { name: '0274_end_refund_at', up: up0274 },
  { name: '0280_outside_sends', up: up0280 },
  { name: '0281_books', up: up0281 },
  { name: '0282_nightly_deletion', up: up0282 },
  { name: '0283_receipts_looked_at', up: up0283 },
  { name: '0284_forget_asked', up: up0284 },
  { name: '0285_left_files', up: up0285 },
  { name: '0286_pin_doors', up: up0286 },
  { name: '0288_shared_rows', up: up0288 },
  { name: '0289_refund_notes', up: up0289 },
  { name: '0291_books_days', up: up0291 },
  { name: '0293_document_originals', up: up0293 },
  { name: '0294_original_dues', up: up0294 },
  { name: '0295_refund_sent', up: up0295 },
  { name: '0296_document_xml', up: up0296 },
  { name: '0297_original_numbers', up: up0297 },
];

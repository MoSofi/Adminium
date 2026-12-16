// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0186 — memberships: a plan an app sells, paid every period until it ends.
 *
 * The app keeps a mirror of each membership in its own tables, for its screens
 * and emails; these tables are the truth the engine moves and the gate reads.
 *
 * ─── `memberships` ────────────────────────────────────────────────────────
 * One membership of one customer, in one app's member table. Never deleted:
 * it ends (`ended_at`), and its provider refs are kept until the sweep empties
 * them after it ended. Every move is a compare-and-set on `version`.
 * - The way it is paid (`provider`, `link`, `trial`), and with which payment
 *   service and mode.
 * - The sign-up ref and when it expires: a subscription is bound to its
 *   membership by the sign-up alone. The subscription ref is unique per
 *   service and mode.
 * - The price it keeps (ref and amount), its quantity, its status, the day it
 *   is paid through and the next renewal; a cancel at the period's end and the
 *   plan that waits for the renewal.
 * - The failed-renewal rule in force, stored when it turns past due, and the
 *   end of its grace: a later change of the rule applies to the next failure.
 * - The legal version accepted and when, and whether the member asked to start
 *   before the withdrawal period ends.
 * - `live_slot`: one live membership per customer of a member table (per plan
 *   where two may be held). A unique key taken before any call to the service,
 *   cleared when the membership ends — MySQL has no partial index.
 * - `needs_look`: something a person must look at (a subscription that does not
 *   match its sign-up, a second one that appeared).
 *
 * ─── `membership_periods` ─────────────────────────────────────────────────
 * One period of a membership, paid or owed: a whole period, the difference of
 * an at-once change, or a joining fee. A period charged by the service is a
 * payment attempt; one paid by link is the app's period row.
 *
 * ─── `membership_prices` ──────────────────────────────────────────────────
 * The service's price for one set of terms (plan, amount, currency, period,
 * count, cycles), made once: the same terms give the same price.
 *
 * ─── `membership_events` ──────────────────────────────────────────────────
 * Every event a service sent about a membership, once per service and mode
 * (an event id is unique across a service's two halves), with its own redrive.
 *
 * ─── `membership_settings` ────────────────────────────────────────────────
 * One row per app and member table: the switch (off until a person who
 * manages payments turns it on), the failed-renewal rule (empty until chosen:
 * no default, and nothing an app ships may fill it), trials, upgrades and the
 * ways offered. In meta, because who may change them is a payments decision.
 *
 * ─── `trial_history` ──────────────────────────────────────────────────────
 * Who had a trial of an app: a keyed hash of the normalised proved address,
 * never the address. It outlives erase, so an erase does not give a new trial.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

/** The widths of what names a membership's tables and rows: as the payables' own. */
export const MEMBERSHIP_APP_WIDTH = 64;
export const MEMBERSHIP_TABLE_WIDTH = 128;
export const MEMBERSHIP_KEY_WIDTH = 200;
/** A service's ref: an id it made (`sub_…`, `I-…`). */
export const MEMBERSHIP_REF_WIDTH = 255;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const memberships = metaTable('memberships');
  await db.schema
    .createTable(memberships)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('connection_id', c.id, (col) => col.notNull())
    .addColumn('app_key', c.str(MEMBERSHIP_APP_WIDTH), (col) => col.notNull())
    .addColumn('members_table', c.str(MEMBERSHIP_TABLE_WIDTH), (col) => col.notNull())
    // The app's member row; null until it is made.
    .addColumn('member_key', c.str(MEMBERSHIP_KEY_WIDTH))
    .addColumn('customer_key', c.str(MEMBERSHIP_KEY_WIDTH), (col) => col.notNull())
    // `provider`, `link` or `trial`.
    .addColumn('way', c.str(8), (col) => col.notNull())
    .addColumn('provider', c.str(80))
    .addColumn('mode', c.str(8), (col) => col.notNull())
    .addColumn('signup_ref', c.str(MEMBERSHIP_REF_WIDTH))
    .addColumn('signup_expires_at', c.ts)
    .addColumn('subscription_ref', c.str(MEMBERSHIP_REF_WIDTH))
    .addColumn('customer_ref', c.str(MEMBERSHIP_REF_WIDTH))
    .addColumn('plan_key', c.str(MEMBERSHIP_KEY_WIDTH), (col) => col.notNull())
    .addColumn('price_id', c.id)
    .addColumn('price_ref', c.str(MEMBERSHIP_REF_WIDTH))
    // Decimal text, never a number.
    .addColumn('price_amount', c.str(40), (col) => col.notNull())
    .addColumn('currency', c.str(3), (col) => col.notNull())
    .addColumn('quantity', c.int, (col) => col.notNull())
    .addColumn('status', c.str(16), (col) => col.notNull())
    .addColumn('paid_through', c.ts)
    .addColumn('renews_on', c.ts)
    .addColumn('cancel_at_period_end', c.bool, (col) => col.notNull())
    .addColumn('next_plan_key', c.str(MEMBERSHIP_KEY_WIDTH))
    .addColumn('trial_ends_at', c.ts)
    .addColumn('trial_with_card', c.bool, (col) => col.notNull())
    // `lock`, `grace` or `provider`; null until it first turns past due.
    .addColumn('rule', c.str(16))
    .addColumn('grace_ends_at', c.ts)
    // A pause booked from paid-through, or when it began.
    .addColumn('pause_from', c.ts)
    // The first renewal at the plan's new price.
    .addColumn('price_move_from', c.ts)
    // When the person asked to be forgotten: emptied once it ends.
    .addColumn('forgotten_at', c.ts)
    .addColumn('legal_version', c.str(64))
    .addColumn('legal_accepted_at', c.ts)
    .addColumn('early_start', c.bool, (col) => col.notNull())
    .addColumn('needs_look', c.bool, (col) => col.notNull())
    .addColumn('needs_look_reason', c.str(64))
    // A keyed hash of the address a live sign-up started from, while the card-testing window runs; then null.
    .addColumn('start_address', c.str(64))
    // Cards declined on its sign-up: a sign-up that declined too often is ended.
    .addColumn('declines', c.int, (col) => col.notNull().defaultTo(0))
    // A hash of (connection, app, table, customer[, plan]) while live; null once ended.
    .addColumn('live_slot', c.str(64))
    .addColumn('version', c.int, (col) => col.notNull())
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addColumn('updated_at', c.ts, (col) => col.notNull())
    .addColumn('ended_at', c.ts)
    .addForeignKeyConstraint('fk_adminium_memberships_connection', ['connection_id'], metaTable('connections'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_memberships_live_slot', memberships, ['live_slot'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_memberships_subscription', memberships, ['provider', 'mode', 'subscription_ref'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_memberships_signup', memberships, ['provider', 'mode', 'signup_ref'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_memberships_member', memberships, ['connection_id', 'app_key', 'members_table', 'member_key']);
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_memberships_customer', memberships, ['connection_id', 'app_key', 'members_table', 'customer_key']);

  const prices = metaTable('membership_prices');
  await db.schema
    .createTable(prices)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('connection_id', c.id, (col) => col.notNull())
    .addColumn('app_key', c.str(MEMBERSHIP_APP_WIDTH), (col) => col.notNull())
    .addColumn('provider', c.str(80), (col) => col.notNull())
    .addColumn('mode', c.str(8), (col) => col.notNull())
    .addColumn('product_key', c.str(MEMBERSHIP_KEY_WIDTH), (col) => col.notNull())
    .addColumn('plan_key', c.str(MEMBERSHIP_KEY_WIDTH), (col) => col.notNull())
    .addColumn('amount', c.str(40), (col) => col.notNull())
    .addColumn('currency', c.str(3), (col) => col.notNull())
    // `day`, `week`, `month` or `year`, and how many make one period.
    .addColumn('period', c.str(8), (col) => col.notNull())
    .addColumn('period_count', c.int, (col) => col.notNull())
    .addColumn('max_cycles', c.int)
    // A hash of every term above: the same terms are the same price.
    .addColumn('terms_hash', c.str(64), (col) => col.notNull())
    .addColumn('product_ref', c.str(MEMBERSHIP_REF_WIDTH), (col) => col.notNull())
    .addColumn('price_ref', c.str(MEMBERSHIP_REF_WIDTH), (col) => col.notNull())
    // Whether the service ends it after `max_cycles` itself; otherwise the engine sets an end date.
    .addColumn('cycles_enforced', c.bool, (col) => col.notNull())
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_membership_prices_connection', ['connection_id'], metaTable('connections'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_membership_prices_terms', prices, ['provider', 'mode', 'terms_hash'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_membership_prices_ref', prices, ['provider', 'mode', 'price_ref'], { unique: true });

  const periods = metaTable('membership_periods');
  await db.schema
    .createTable(periods)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('membership_id', c.id, (col) => col.notNull())
    // `period`, `difference` or `fee`.
    .addColumn('kind', c.str(16), (col) => col.notNull())
    // The payment attempt a service's charge is; null for a period paid by link.
    .addColumn('attempt_id', c.id)
    // The service's invoice or sale.
    .addColumn('provider_ref', c.str(MEMBERSHIP_REF_WIDTH))
    // The app's period row.
    .addColumn('period_key', c.str(MEMBERSHIP_KEY_WIDTH))
    .addColumn('amount', c.str(40), (col) => col.notNull())
    .addColumn('currency', c.str(3), (col) => col.notNull())
    .addColumn('starts_at', c.ts, (col) => col.notNull())
    .addColumn('ends_at', c.ts, (col) => col.notNull())
    // `open`, `due`, `paid`, `failed`, `refunded`, `disputed` or `void`.
    .addColumn('state', c.str(16), (col) => col.notNull())
    // The key the app's payment row was recorded under: recorded once.
    .addColumn('recorded_key', c.str(MEMBERSHIP_KEY_WIDTH))
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addColumn('updated_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_membership_periods_membership', ['membership_id'], memberships, ['id'], (cb) => cb.onDelete('cascade'))
    .addForeignKeyConstraint('fk_adminium_membership_periods_attempt', ['attempt_id'], metaTable('payment_attempts'), ['id'], (cb) => cb.onDelete('set null'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_membership_periods_ref', periods, ['membership_id', 'provider_ref'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_membership_periods_membership', periods, ['membership_id', 'starts_at']);
  // A refund or a dispute names the attempt: its period is found by it.
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_membership_periods_attempt', periods, ['attempt_id']);
  // A pay-link payment finds its period by the app row it paid.
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_membership_periods_key', periods, ['period_key']);

  const events = metaTable('membership_events');
  await db.schema
    .createTable(events)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('provider', c.str(80), (col) => col.notNull())
    .addColumn('mode', c.str(8), (col) => col.notNull())
    .addColumn('event_id', c.str(MEMBERSHIP_REF_WIDTH), (col) => col.notNull())
    .addColumn('type', c.str(120), (col) => col.notNull())
    .addColumn('membership_id', c.id)
    // The event as the contract read it, kept for its redrive.
    .addColumn('body', c.json, (col) => col.notNull())
    .addColumn('received_at', c.ts, (col) => col.notNull())
    .addColumn('processed_at', c.ts)
    .addColumn('tries', c.int, (col) => col.notNull())
    .addColumn('next_try_at', c.ts)
    .addColumn('last_error', c.str(500))
    .addForeignKeyConstraint('fk_adminium_membership_events_membership', ['membership_id'], memberships, ['id'], (cb) => cb.onDelete('set null'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_membership_events_event', events, ['provider', 'mode', 'event_id'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_membership_events_redrive', events, ['processed_at', 'next_try_at']);

  const settings = metaTable('membership_settings');
  await db.schema
    .createTable(settings)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('connection_id', c.id, (col) => col.notNull())
    .addColumn('app_key', c.str(MEMBERSHIP_APP_WIDTH), (col) => col.notNull())
    .addColumn('members_table', c.str(MEMBERSHIP_TABLE_WIDTH), (col) => col.notNull())
    // The word as the app maps it, with its tables made real.
    .addColumn('mapping', c.json, (col) => col.notNull())
    .addColumn('enabled', c.bool, (col) => col.notNull())
    .addColumn('upgrades_at_once', c.bool, (col) => col.notNull())
    .addColumn('trials_on', c.bool, (col) => col.notNull())
    .addColumn('trials_need_card', c.bool, (col) => col.notNull())
    // Credits during a trial with no card: off until set.
    .addColumn('trial_credits', c.bool, (col) => col.notNull())
    // `lock`, `grace` or `provider`: null until a person chooses; never filled by an app.
    .addColumn('failed_rule', c.str(16))
    .addColumn('grace_days', c.int)
    // The grace a pay-link member gets while the rule is "until the service gives up".
    .addColumn('link_grace_days', c.int)
    .addColumn('renew_days_before', c.int)
    // A comma list of the ways offered: `provider`, `link`, `trial`.
    .addColumn('ways', c.str(64), (col) => col.notNull())
    .addColumn('version', c.int, (col) => col.notNull())
    .addColumn('updated_by', c.id)
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addColumn('updated_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_membership_settings_connection', ['connection_id'], metaTable('connections'), ['id'], (cb) => cb.onDelete('cascade'))
    .addForeignKeyConstraint('fk_adminium_membership_settings_user', ['updated_by'], metaTable('users'), ['id'], (cb) => cb.onDelete('set null'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_membership_settings_table', settings, ['connection_id', 'app_key', 'members_table'], { unique: true });

  const trials = metaTable('trial_history');
  await db.schema
    .createTable(trials)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('connection_id', c.id, (col) => col.notNull())
    .addColumn('app_key', c.str(MEMBERSHIP_APP_WIDTH), (col) => col.notNull())
    // A keyed hash of the normalised address: never the address.
    .addColumn('address_hash', c.str(64), (col) => col.notNull())
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_trial_history_connection', ['connection_id'], metaTable('connections'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_trial_history_address', trials, ['connection_id', 'app_key', 'address_hash'], { unique: true });
}

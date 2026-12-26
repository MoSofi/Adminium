// SPDX-License-Identifier: MIT
/**
 * RULES THAT COULD NEVER START, HELD BACK ONCE.
 *
 * Up to 0.4.16 a text with `_`, `%` or a backslash in it was found by nothing
 * in a SQLite database when a schedule asked: "status is awaiting_transfer"
 * matched no row. From 0.4.17 it matches, so a rule somebody wrote long ago
 * and never saw work would start for every old record at its next tick, and
 * mail or cancel for all of them at once.
 *
 * So, ONCE for each SQLite database, before its schedules are next looked at,
 * a rule is switched off when both hold:
 *  - it could not start: one of its conditions compares such a text, and read
 *    as before they match no row (conditions are joined by "and", so one that
 *    matches nothing is enough; a row the old reading does find leaves the
 *    rule on), and it has started for nothing since it was last changed;
 *  - it matches at least one row now.
 * Only a rule somebody made here: one an app or an add-on brought stays on.
 *
 * A COUNT of related records with such a condition was always 0. A rule that
 * asks one stays on, as it has been working all along; it is only named.
 *
 * Everybody who may manage automations gets one notice that names both, and
 * the rule's own page says it until the rule is switched on or changed
 * ({@link heldBackOf}).
 *
 * ─── Once, and by one server ──────────────────────────────────────────────
 *
 * `automations.firstStarts` keeps the databases looked through and what was
 * switched off. One server takes the work by moving the row on from the
 * moment it read it; another finds it taken, and meanwhile neither starts a
 * rule that waits for the answer ({@link FirstStarts.waits}). A server that
 * stops half-way leaves its claim, taken over after {@link CLAIM_MS}. A
 * database that cannot be read is looked through when it can be.
 *
 * Only rules last changed before this began are looked at: on a new
 * installation there are none, and a rule written from then on was seen to
 * work or not by whoever wrote it.
 */
import { randomUUID } from 'node:crypto';

import { SETTINGS_REGISTRY, auditRepo, automationRunsRepo, automationsRepo, readJsonFrom, type Automation, type AutomationCondition, type MetaDb, type SettingValue } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import { compileFilter } from '../crud/filters.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import type { EmailLogger } from '../email/send.js';
import { holdersOf } from '../forms/mail.js';
import { recipientLocale, translatorFor } from '../i18n/server-i18n.js';
import { notify, type NotificationPublisher } from '../notifications/notify.js';
import { toRecordFilter, toRecordFilterAll } from './relative-time.js';
import { readsSettings, ruleSettingReader, withSettingAmounts } from './setting-operands.js';

const SETTING = 'automations.firstStarts';
type State = NonNullable<SettingValue<typeof SETTING>>;

/** The notice's kind: the one a paused figure rule has. */
export const HELD_BACK_NOTICE = 'automation.paused';
/** A claim older than this is a server's that stopped. */
export const CLAIM_MS = 5 * 60_000;
/** Rules named in the notice; the rest are counted. */
const NAMED = 10;

type Db = Kysely<SourceDatabase>;

export interface FirstStartsDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  /** `PERMISSIONS.automationsManage`: who is told. */
  manageGrant: string;
  hub?: NotificationPublisher | undefined;
  logger?: (EmailLogger & { info?: ((data: unknown, message: string) => void) | undefined }) | undefined;
  now?: (() => number) | undefined;
}

export interface FirstStarts {
  /** Looks through what is left to look through. Never throws. */
  settle(): Promise<void>;
  /** Whether a due rule is not started this minute: its database is not looked through yet, and it may be one to hold back. */
  waits(rule: Automation): Promise<boolean>;
}

const isUnsaid = (text: unknown): boolean => typeof text === 'string' && /[\\%_]/.test(text);
/** Whether a condition may compare a text the old reading could not find. */
const mayBeUnread = (condition: AutomationCondition): boolean => (condition.op === 'is' || condition.op === 'contains') && isUnsaid(condition.right);

/** The conditions a schedule asks the database, or none. */
const scanned = (rule: Automation): readonly AutomationCondition[] => (rule.trigger.kind === 'schedule' ? (rule.trigger.forEach?.where ?? []) : []);

interface Counted {
  table: string;
  where: AutomationCondition;
}

/** Every count of related records a rule asks, with a condition that may have read as nothing: its trigger's and its steps'. */
function countsOf(rule: Automation): Counted[] {
  const out: Counted[] = [];
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (typeof value === 'object' && value !== null) {
      const { count } = value as { count?: { table?: unknown; matchColumn?: unknown; where?: AutomationCondition } | undefined };
      if (typeof count === 'object' && count !== null && typeof count.table === 'string' && typeof count.matchColumn === 'string' && count.where !== undefined && mayBeUnread(count.where)) out.push({ table: count.table, where: count.where });
      Object.values(value).forEach(walk);
    }
  };
  walk(rule.trigger);
  walk(rule.graph);
  return out;
}

const connectionOf = (rule: Automation): string | null => rule.trigger.connectionId ?? rule.connectionId;

/** How many rows match, read as now, or as a SQLite database read it before 0.4.17. */
async function matching(db: Db, view: SnapshotView, table: ResolvedTable, conditions: readonly AutomationCondition[], now: number, reading: 'now' | 'before'): Promise<number> {
  const ctx = { table, dialect: 'sqlite' as const, now };
  const filter = { view, table, canReadPii: true, dynamic: db.dynamic, dialect: 'sqlite' as const };
  const row = await db
    .selectFrom(table.id)
    .select(({ fn }) => fn.countAll<number>().as('n'))
    .where((eb) => {
      if (reading === 'now') return compileFilter(eb as never, filter, toRecordFilterAll(conditions, ctx)!);
      return eb.and(
        conditions.map((condition) => {
          const node = toRecordFilter(condition, ctx);
          // The backslash a text is escaped with was a character of the text like any other.
          if ('op' in node && node.op === 'ilike') return sql<boolean>`lower(${db.dynamic.ref(node.column)}) like lower(${node.value})`;
          return compileFilter(eb as never, filter, node);
        }) as never,
      );
    })
    .executeTakeFirst();
  return Number(row?.n ?? 0);
}

/** What the rule's page says of a rule held back: until it is switched on or changed. */
export function heldBackOf(state: SettingValue<typeof SETTING>, rule: Pick<Automation, 'id' | 'enabled' | 'updatedAt'>): { matches: number; at: number } | null {
  const held = state?.rules[rule.id];
  return held === undefined || rule.enabled || held.updatedAt !== rule.updatedAt ? null : { matches: held.matches, at: held.at };
}

export function createFirstStarts(deps: FirstStartsDeps): FirstStarts {
  const { meta } = deps;
  const now = deps.now ?? Date.now;
  /** Rules changed from here on are none of this one's. */
  const startedAt = now();
  const rules = automationsRepo(meta);
  const toldAway = new Set<string>();

  async function read(): Promise<{ state: State | null; stamp: number }> {
    const row = await meta.db.selectFrom('adminium_settings').select(['value', 'updatedAt']).where('key', '=', SETTING).executeTakeFirst();
    return row === undefined ? { state: null, stamp: 0 } : { state: SETTINGS_REGISTRY[SETTING].schema.parse(readJsonFrom(meta, row.value)), stamp: Number(row.updatedAt) };
  }

  /** Writes the state only if the row is still the one read at `stamp`; its new stamp, or null when another server was first. */
  async function write(state: State, stamp: number): Promise<number | null> {
    const next = Math.max(now(), stamp + 1);
    const value = JSON.stringify(state);
    if (stamp > 0) {
      const moved = await meta.db.updateTable('adminium_settings').set({ value, updatedAt: next }).where('key', '=', SETTING).where('updatedAt', '=', stamp).executeTakeFirst();
      return Number(moved.numUpdatedRows) === 1 ? next : null;
    }
    try {
      await meta.db.insertInto('adminium_settings').values({ key: SETTING, value, updatedAt: next, updatedBy: null }).execute();
      return next;
    } catch (error) {
      if ((await read()).state === null) throw error;
      return null;
    }
  }

  const sqliteConnections = async (): Promise<Set<string>> =>
    new Set((await meta.db.selectFrom('adminium_connections').select('id').where('engine', '=', 'sqlite').execute()).map((row) => row.id));

  /** The rules still to look at, by database. */
  async function left(state: State): Promise<Map<string, Automation[]>> {
    const out = new Map<string, Automation[]>();
    const mine = (await rules.list()).filter((rule) => rule.managedBy === null && rule.updatedAt < state.since && (rule.enabled || state.rules[rule.id]?.updatedAt === rule.updatedAt) && (scanned(rule).some(mayBeUnread) || countsOf(rule).length > 0));
    if (mine.length === 0) return out;
    const sqlite = await sqliteConnections();
    for (const rule of mine) {
      const connectionId = connectionOf(rule);
      if (connectionId === null || !sqlite.has(connectionId) || state.connections.includes(connectionId)) continue;
      out.set(connectionId, [...(out.get(connectionId) ?? []), rule]);
    }
    return out;
  }

  interface Found {
    off: { rule: Automation; matches: number }[];
    counted: Automation[];
  }

  /** What one database's rules come to; null when it cannot be read now. */
  async function lookThrough(connectionId: string, list: readonly Automation[], state: State): Promise<Found | null> {
    let db: Db;
    let view: SnapshotView;
    try {
      ({ db } = await deps.manager.data(connectionId));
      await sql`select 1`.execute(db);
      // As a schedule reads: a private table is not in it.
      view = await loadSnapshotView(meta, connectionId, { forOthers: true });
    } catch (error) {
      if (!toldAway.has(connectionId)) deps.logger?.warn({ err: error, connectionId }, 'automations: a database cannot be read yet, so its rules that never started are looked at later');
      toldAway.add(connectionId);
      return null;
    }
    const found: Found = { off: [], counted: [] };
    for (const rule of list) {
      try {
        // Switched off by a server that stopped before it told anybody.
        const before = state.rules[rule.id];
        if (!rule.enabled && before !== undefined) {
          found.off.push({ rule, matches: before.matches });
          continue;
        }
        const matches = await wakes(db, view, rule);
        if (matches > 0) {
          found.off.push({ rule, matches });
          continue;
        }
        for (const count of countsOf(rule)) {
          const table = view.table(count.table);
          if ((await matching(db, view, table, [count.where], now(), 'now')) <= (await matching(db, view, table, [count.where], now(), 'before'))) continue;
          found.counted.push(rule);
          break;
        }
      } catch (error) {
        // Somebody else is writing to it: the whole database is looked through later.
        if (/busy|locked/i.test(`${(error as { code?: unknown }).code ?? ''} ${error instanceof Error ? error.message : ''}`)) return null;
        // A rule that names a table or a column that is gone fails at its own tick, as it always has.
        deps.logger?.warn({ err: error, ruleId: rule.id }, 'automations: a rule could not be looked at');
      }
      // SQLite answers without a pause: the server's other work gets its turn.
      await new Promise((turn) => setImmediate(turn));
    }
    return found;
  }

  /** How many rows a rule that could never start would start for; 0 for one to leave as it is. */
  async function wakes(db: Db, view: SnapshotView, rule: Automation): Promise<number> {
    const asked = scanned(rule);
    if (rule.trigger.kind !== 'schedule' || rule.trigger.forEach === undefined || !asked.some(mayBeUnread)) return 0;
    const table = view.table(rule.trigger.forEach.table);
    const at = now();
    // A number, a yes/no or a date is compared as itself, whatever is typed.
    const unread = asked.some((condition) => {
      if (!mayBeUnread(condition)) return false;
      const node = toRecordFilter(condition, { table, dialect: 'sqlite', now: at });
      return 'op' in node && node.op === 'ilike';
    });
    if (!unread) return 0;
    const where = readsSettings(asked) ? await withSettingAmounts(asked, ruleSettingReader(meta, db as never, view)) : asked;
    const matches = await matching(db, view, table, where, at, 'now');
    if (matches === 0 || (await matching(db, view, table, where, at, 'before')) > 0) return 0;
    if ((await automationRunsRepo(meta).list({ since: rule.updatedAt, automationId: rule.id, limit: 1 })).length > 0) return 0;
    return matches;
  }

  async function tell(off: readonly { rule: Automation; matches: number }[], counted: readonly Automation[]): Promise<void> {
    for (const userId of await holdersOf(meta, deps.manageGrant)) {
      try {
        const i18n = await translatorFor(meta, userId);
        const list = new Intl.ListFormat((await recipientLocale(meta, userId)).replaceAll('_', '-'), { type: 'unit', style: 'long' });
        const named = <T>(all: readonly T[], say: (one: T) => string): string => {
          const names = all.slice(0, NAMED).map(say);
          return list.format(all.length <= NAMED ? names : [...names, i18n.t('email:firstStarts.more', { count: all.length - NAMED, defaultValue: '{count, plural, one {# more} other {# more}}' })]);
        };
        const title =
          off.length > 0
            ? i18n.t('email:firstStarts.offTitle', { count: off.length, defaultValue: '{count, plural, one {An automation that never worked was switched off} other {# automations that never worked were switched off}}' })
            : i18n.t('email:firstStarts.countedTitle', { count: counted.length, defaultValue: '{count, plural, one {An automation counted wrongly until now} other {# automations counted wrongly until now}}' });
        const offNames = named(off, ({ rule, matches }) => i18n.t('email:firstStarts.rule', { name: rule.name, count: matches, defaultValue: '“{name}” ({count, plural, one {# record matches} other {# records match}})' }));
        const countedNames = named(counted, (rule) => i18n.t('email:firstStarts.name', { name: rule.name, defaultValue: '“{name}”' }));
        const body = [
          ...(off.length === 0
            ? []
            : [
                i18n.t('email:firstStarts.offBody', {
                  rules: offNames,
                  defaultValue:
                    'An automation that looks for a text with an underscore, a percent sign or a backslash never started on a SQLite database. That is mended now. These would start for every matching record at once, so they were switched off: {rules}. Under Automations you can switch on the ones you still want.',
                }),
              ]),
          ...(counted.length === 0
            ? []
            : [
                i18n.t('email:firstStarts.countedBody', {
                  rules: countedNames,
                  defaultValue: 'These stay on, but counted wrongly until now, because their count of related records was always 0: {rules}. Look at what they did.',
                }),
              ]),
        ].join('\n\n');
        const only = off.length + counted.length === 1 ? (off[0]?.rule ?? counted[0]) : undefined;
        await notify(
          meta,
          { userId, kind: HELD_BACK_NOTICE, title, body, actionUrl: only === undefined ? '/automations' : `/automations?rule=${encodeURIComponent(only.id)}` },
          { at: now(), respectPrefs: false, ...(deps.hub === undefined ? {} : { hub: deps.hub }), ...(deps.logger === undefined ? {} : { logger: deps.logger }) },
        );
      } catch (error) {
        deps.logger?.warn({ err: error, userId }, 'automations: a notice of rules switched off could not be written');
      }
    }
  }

  async function run(): Promise<void> {
    const seen = await read();
    let state: State = seen.state ?? { since: startedAt, connections: [], rules: {}, by: null };
    const waiting = await left(state);
    if (waiting.size === 0) {
      // Said once also where there is nothing to do: a rule made from now on is never looked at.
      if (seen.state === null) await write(state, 0);
      return;
    }
    if (state.by !== null && now() - state.by.at < CLAIM_MS) return;
    state = { ...state, by: { id: randomUUID(), at: now() } };
    let stamp = await write(state, seen.stamp);
    if (stamp === null) return;

    const off: Found['off'] = [];
    const counted: Automation[] = [];
    const done: string[] = [];
    for (const [connectionId, list] of waiting) {
      const found = await lookThrough(connectionId, list, state);
      if (found === null) continue;
      done.push(connectionId);
      off.push(...found.off);
      counted.push(...found.counted);
    }
    // Written down before anything is switched off: a server that stops in between leaves word of what it did.
    state = { ...state, rules: { ...state.rules, ...Object.fromEntries(off.map(({ rule, matches }) => [rule.id, { matches, at: now(), updatedAt: rule.updatedAt }])) } };
    stamp = await write(state, stamp);
    if (stamp === null) return;
    const switched: Found['off'] = [];
    for (const one of off) {
      if (one.rule.enabled && !(await rules.holdBack(one.rule.id, one.rule.updatedAt))) continue; // Changed a moment ago: its author's now.
      switched.push(one);
      await auditRepo(meta).append({
        actorKind: 'system',
        actorId: null,
        actorLabel: 'Adminium',
        category: 'automation',
        action: 'automation.held-back',
        connectionId: connectionOf(one.rule),
        changes: { before: { enabled: true }, after: { id: one.rule.id, name: one.rule.name, enabled: false, matches: one.matches } },
      });
    }
    if (switched.length + counted.length > 0) await tell(switched, counted);
    await write({ ...state, connections: [...state.connections, ...done], by: null }, stamp);
    if (switched.length + counted.length > 0) deps.logger?.info?.({ switchedOff: switched.map(({ rule }) => rule.id), countedWrongly: counted.map((rule) => rule.id) }, 'automations: rules that never started were held back');
  }

  let running: Promise<void> | null = null;
  const settle = (): Promise<void> =>
    (running ??= run()
      .catch((error: unknown) => {
        deps.logger?.warn({ err: error }, 'automations: the rules that never started could not be looked at');
      })
      .finally(() => {
        running = null;
      }));

  return {
    settle,
    async waits(rule) {
      const connectionId = connectionOf(rule);
      if (rule.managedBy !== null || connectionId === null || !scanned(rule).some(mayBeUnread)) return false;
      // Whatever goes wrong here goes wrong for the minute's other rules too, and is said there.
      const { state } = await read();
      // Switched off since the minute's list was read (for another rule of it, or by another server).
      if (state?.rules[rule.id]?.updatedAt === rule.updatedAt) return true;
      if (rule.updatedAt >= (state?.since ?? startedAt) || state?.connections.includes(connectionId) === true) return false;
      if (!(await sqliteConnections()).has(connectionId)) return false;
      await settle();
      // Looked through just now or by somebody else meanwhile: the next minute's list says whether the rule is still on.
      return true;
    },
  };
}

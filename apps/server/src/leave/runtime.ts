// SPDX-License-Identifier: MIT
/** The leave rules, joined to what they read from the meta store. Built once, by `compose.ts`. */
import { createServerI18n } from '@adminium/i18n/server';
import { appTablesRepo, manifestsRepo, overridesRepo, permissionsRepo, rolesRepo, usersRepo, type AppTableRecord, type MetaDb } from '@adminium/meta';

import { roleSlugFor } from '../apps/manifest-roles.js';
import type { WriteTarget } from '../crud/write-context.js';
import type { MailProofDeps } from '../email/mail-proof.js';
import { recipientLocale } from '../i18n/server-i18n.js';
import { installSlugOn, staffBase } from '../public-api/guest-base.js';
import { expiryWordsFor, type ExpiryWords } from './expiry-words.js';
import { limitWordsCache } from './limit-words.js';
import { weeklyWordsFor, type WeeklyWords } from './weekly-words.js';
import { createLeaveDoor } from './door.js';
import { absenceByTeamOn, createLeaveFigures } from './figures.js';
import { LEAVE_RUN_KINDS } from './periods/kinds.js';
import { createPeriods } from './periods/run.js';
import { noticeProver } from './periods/proof.js';
import type { PeriodDeps } from './periods/types.js';
import { createLeaveSave } from './save.js';
import type { LeaveAccounts, LeaveDeps, LeaveFiguresRuntime, LeaveRuntime } from './types.js';
import type { TableLeaveRule } from '../connections/effective-schema.js';

/** The app's own record of this table, while it is the app's. */
async function recordOfTable(meta: MetaDb, connectionId: string, tableId: string): Promise<AppTableRecord | null> {
  const name = tableId.slice(tableId.lastIndexOf('.') + 1);
  const records = await appTablesRepo(meta).forConnection(connectionId);
  return records.find((record) => record.role === 'app' && record.state !== 'dropped' && record.tableName === name) ?? null;
}

/** The app whose table this is: its role keys and its outbox are its own. */
export async function appKeyOfTable(meta: MetaDb, connectionId: string, tableId: string): Promise<string | null> {
  return (await recordOfTable(meta, connectionId, tableId))?.appKey ?? null;
}

/** The table the leave word keeps its period runs in (`tables.runs`), read from the request table's own leave rule. */
async function runsTableOf(meta: MetaDb, record: AppTableRecord, tableId: string): Promise<string | null> {
  const id = record.rules.find((rule) => rule.op === 'table.leave')?.overrideId;
  const rule = id === undefined ? null : await overridesRepo(meta).findById(id);
  if (rule === null || rule.op !== 'table.leave' || rule.status !== 'active' || rule.tableName !== tableId) return null;
  const runs = (rule.value['tables'] as Record<string, unknown> | undefined)?.['runs'];
  return typeof runs === 'string' && runs !== '' ? runs : null;
}

/**
 * Who can sign in now, and who is HR: whoever holds the install's `hr`
 * role, only while that role holds a named grant to read the leave word's
 * period runs (the app gives `table:@period_runs:read`). A role edited down
 * makes nobody HR, and a wildcard grant never counts, so holding every table
 * is not being HR: the one definition the door, the card, the verbs and the
 * runs all read. Anything that cannot be read makes nobody HR.
 */
export async function leaveAccounts(meta: MetaDb, connectionId: string, tableId: string): Promise<LeaveAccounts> {
  const active = new Set((await usersRepo(meta).list({ status: 'active' })).map((user) => user.id));
  const record = await recordOfTable(meta, connectionId, tableId);
  const role = record === null ? null : await rolesRepo(meta).findBySlug(roleSlugFor(record.appKey, 'hr'));
  const runs = role === null ? null : await runsTableOf(meta, record!, tableId);
  // The grant on that one table, by its own name: a wildcard is a row of its own (`<connection>/*`), never this one.
  const named = runs !== null && (await permissionsRepo(meta).isAllowed(role!.id, 'table', `${connectionId}/${runs}`, 'read'));
  const hr = new Set(named ? await rolesRepo(meta).usersInRole(role!.id) : []);
  return { active, hr };
}

/**
 * The column of the people table an invitation goes to, as the app's people
 * door declares it (`staffAccounts.address`); null when the app keeps none on
 * this table, and then only a linked account counts as a way to sign in.
 */
export async function inviteAddressOf(meta: MetaDb, target: Pick<WriteTarget, 'connectionId' | 'view'>, rule: TableLeaveRule): Promise<string | null> {
  const people = target.view.table(rule.tables.people);
  const installs = await manifestsRepo(meta, { encrypt: (value) => value, decrypt: (value) => value }).list('app');
  for (const install of installs) {
    if (install.row.connectionId !== target.connectionId) continue;
    const block = (install.document as { staffAccounts?: { table?: unknown; address?: unknown } } | null)?.staffAccounts;
    if (typeof block?.table !== 'string' || typeof block.address !== 'string') continue;
    const real = (await appTablesRepo(meta).realNames(target.connectionId, install.row.manifestKey))[block.table];
    if (real === undefined) continue;
    let id: string;
    try {
      id = target.view.table(real).id;
    } catch {
      continue;
    }
    if (id === people.id) return people.columns.has(block.address) ? block.address : null;
  }
  return null;
}

/**
 * `proof` is what the gate asks whether a notice reached its person. Left out,
 * only their having seen it proves it.
 */
/** Where the desk keeps what waits for a decider: the weekly note's "Open the queue". */
export const LEAVE_QUEUE_PATH = 'approvals';

export function createLeaveRuntime(input: { meta: MetaDb; proof?: Omit<MailProofDeps, 'meta'> | undefined; staffHostFor?: ((appKey: string) => Promise<string | undefined>) | undefined } & Pick<LeaveDeps, 'isSamplePerson' | 'samplePeople' | 'queueIn' | 'now' | 'invalidate'> & Pick<PeriodDeps, 'settleOn' | 'leaverAccess' | 'handOver'>): LeaveRuntime {
  const { meta, settleOn, leaverAccess, handOver, proof, staffHostFor, ...rest } = input;
  const appKeyOf = (connectionId: string, tableId: string): Promise<string | null> => appKeyOfTable(meta, connectionId, tableId);
  // The weekly note's words are the compiled catalogue's too, each language made once.
  const weekly = new Map<string, Promise<WeeklyWords>>();
  const weeklyIn = (locale: string): Promise<WeeklyWords> => {
    let made = weekly.get(locale);
    if (made === undefined) {
      made = weeklyWordsFor(locale);
      weekly.set(locale, made);
      made.catch(() => weekly.delete(locale));
    }
    return made;
  };
  // The queue on the desk of the install that holds the table: its own staff host, else the public address, else none.
  const queueAddressOf = async (connectionId: string, tableId: string): Promise<string | null> => {
    const appKey = await appKeyOf(connectionId, tableId);
    const slug = appKey === null ? null : await installSlugOn(meta, appKey, connectionId);
    const base = appKey === null || slug === null ? null : await staffBase({ meta, staffHostFor }, appKey, slug);
    return base === null ? null : `${base}${LEAVE_QUEUE_PATH}`;
  };
  const deps: LeaveDeps = { ...rest, accounts: (connectionId, tableId) => leaveAccounts(meta, connectionId, tableId), appKeyOf, queueAddressOf, weeklyWordsFor: async (userId) => weeklyIn(await recipientLocale(meta, userId)) };
  const proveNotice = proof === undefined ? undefined : noticeProver({ meta, ...proof, appKeyOf });
  // A notice's words are the compiled catalogue's, so each language is made once.
  const words = new Map<string, Promise<ExpiryWords>>();
  const wordsIn = (locale: string): Promise<ExpiryWords> => {
    let made = words.get(locale);
    if (made === undefined) {
      made = expiryWordsFor(locale);
      words.set(locale, made);
      made.catch(() => words.delete(locale));
    }
    return made;
  };
  const periods = createPeriods({ ...deps, settleOn, leaverAccess, handOver, proveNotice, wordsFor: async (userId) => wordsIn(await recipientLocale(meta, userId)) }, LEAVE_RUN_KINDS);
  const made = createLeaveFigures(deps, () => periods);
  const limitsIn = limitWordsCache();
  const figures: LeaveFiguresRuntime = {
    figureSet: made.figureSet,
    setup: async (target, rule, input) => {
      const words = await limitsIn(input.reader === undefined || input.reader === null ? 'en_US' : await recipientLocale(meta, input.reader));
      return made.setup(target, rule, { today: input.today, address: await inviteAddressOf(meta, target, rule), limitsOf: (preset) => words.limitsOf(preset) });
    },
    isHr: async (target, userId) => (await deps.accounts(target.connectionId, target.table.id)).hr.has(userId),
    absenceByTeamOn: (target, rule) => absenceByTeamOn(target, rule),
    absenceByTeam: async (target, rule, input) => {
      const report = await made.absenceByTeam(target, rule, input);
      const none = (await createServerI18n({ locale: await recipientLocale(meta, input.reader) })).t('email:leaveFigures.teams.none', { defaultValue: 'No team' });
      const named = <T extends { key: string; label: string }>(team: T): T => (team.key === '' ? { ...team, label: none } : team);
      return { ...report, teams: report.teams.map(named), withheld: report.withheld.map(named) };
    },
  };
  return { ...createLeaveSave(deps), door: createLeaveDoor(deps), periods, figures };
}

// SPDX-License-Identifier: MIT
/**
 * IS THIS RULE COMPLETE, AND DOES IT NAME THINGS THAT EXIST?
 *
 * Two different questions, deliberately separated:
 *
 *  - RESOLUTION — does the table exist, does the column exist, is the
 *    relative operator on a date column, is the webhook URL one we may dial?
 *    These are refusals: a rule that names a column the table does not have
 *    is a 422 at save time, because storing it would produce a run that fails
 *    for a reason nobody can see from the flow.
 *
 *  - COMPLETENESS — has the person finished filling this step in? That is NOT
 *    a refusal (D11: a half-built flow must survive a save); it is what
 *    decides whether the rule may be switched ON. `POST` with
 *    `enabled: true` stores it paused instead; `PATCH { enabled: true }` is a
 *    422 naming the first unfinished step, which is what the card's toggle
 *    snapping back and the toast are built on.
 *
 * The dashboard re-implements COMPLETENESS in `model/validate.ts` so the UI
 * can explain before it asks. This is the authority; that is the courtesy.
 */

import { stepRowProblems } from './step-rows.js';
import { formulaColumns, placeholderNames, placeholdersIn } from '@adminium/manifest';
import type {
  AutomationAction,
  AutomationCondition,
  AutomationGraph,
  AutomationNode,
  AutomationTrigger,
} from '@adminium/meta';
import { yesNo } from './yes-no.js';
import { isRelativeAutomationOp } from '@adminium/meta';

import { ValidationFailedError } from '../errors.js';
import { assertNotPrivate } from '../crud/row-limit.js';
import type { ResolvedColumn, ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { guardOutboundUrl } from '../connections/dsn.js';
import type { TrialPolicy } from '../trial/policy.js';
import { refuseUnlessAllowed } from '../trial/refuse.js';
import { isConditionComplete } from './conditions.js';
import { isDateColumn } from './relative-time.js';
import { isSlackWebhookUrl, WEBHOOKS_OFF } from './actions/webhook.js';
import { linkTargetOf, personSource, personalInputs, type StepAnswer } from './add-on-steps.js';
import { isAddressColumn, parseRelated, relatedTarget, relatedUses, type RelatedRef } from './related.js';
import { figureDescriptorOf, figureSourceName, triggerTableOf } from './trigger-table.js';

/** Every node, branch children included, in walk order. */
export function flattenNodes(graph: AutomationGraph): AutomationNode[] {
  const out: AutomationNode[] = [];
  for (const node of graph.nodes) {
    out.push(node);
    if (node.kind === 'branch') {
      for (const branch of node.branches) out.push(...(branch.nodes as AutomationNode[]));
    }
  }
  return out;
}

/** One step of an installed add-on, asked of the rule's own database (`add-on-steps.ts`). */
export type RuleSteps = (addOn: string, step: string) => StepAnswer;

/**
 * Whether a step an add-on gives can run as it is set: its add-on is
 * installed and on, it still gives the step, and every input the step needs
 * is filled. With no way to ask (`steps` absent) only the two keys are judged.
 */
export function isAddOnStepReady(action: Extract<AutomationAction, { kind: 'add-on.step' }>, steps?: RuleSteps): boolean {
  if (action.addOn === '' || action.step === '') return false;
  if (steps === undefined) return true;
  const answer = steps(action.addOn, action.step);
  if (answer.state !== 'ok' || answer.step.table === null) return false;
  return answer.step.step.inputs.every((input) => input.required !== true || (action.inputs[input.key] ?? '').trim() !== '');
}

/** Whether any step of a rule is one an add-on gives. */
export function holdsAddOnStep(graph: AutomationGraph): boolean {
  return flattenNodes(graph).some((node) => node.kind === 'action' && node.action.kind === 'add-on.step');
}

/**
 * The first step that is not finished, or null when the rule may run.
 * With `steps`, a step whose add-on is gone or off counts as unfinished: the
 * rule keeps it and its settings, and cannot be switched on until the add-on
 * is back or the step is taken out.
 */
export function firstIncompleteNode(graph: AutomationGraph, steps?: RuleSteps): AutomationNode | null {
  for (const node of flattenNodes(graph)) {
    switch (node.kind) {
      case 'trigger':
      case 'stop':
      case 'wait':
        break;
      case 'condition':
      case 'branch':
        if (!isConditionComplete(node.condition)) return node;
        break;
      case 'action':
        if (!isActionComplete(node.action)) return node;
        if (node.action.kind === 'add-on.step' && !isAddOnStepReady(node.action, steps)) return node;
        break;
    }
  }
  return null;
}

export function isActionComplete(action: AutomationAction): boolean {
  switch (action.kind) {
    case 'email':
      if (action.templateKey === null || action.templateKey === '') return false;
      if (action.to === null) return false;
      return action.to.kind === 'fixed' ? action.to.addresses.length > 0 : action.to.kind === 'listed' ? action.to.table !== '' : action.to.column !== '';
    case 'notification':
      if (action.to === null || action.title.trim() === '') return false;
      return 'users' in action.to ? action.to.users.length > 0 : 'column' in action.to ? action.to.column !== '' : 'listed' in action.to ? action.to.listed !== '' : action.to.roles.length > 0;
    case 'digest':
      if (action.templateKey === null || action.templateKey === '' || action.to === null || action.to.roles.length === 0 || action.sections.length === 0) return false;
      // A section of every row its reader reaches names no owner; any other names one.
      return action.sections.every((section) => section.table !== '' && (section.reach === 'readable' || (section.owner ?? '') !== '') && section.where.every(isConditionComplete));
    case 'record.create':
      return action.table !== null && action.table !== '' && Object.keys(action.values).length > 0;
    case 'record.update':
      return Object.keys(action.values).length > 0;
    case 'webhook':
      return action.url !== null && action.url.trim() !== '';
    case 'add-on.step':
      // Which inputs it needs is the add-on's to say: see `isAddOnStepReady`, which can ask.
      return action.addOn !== '' && action.step !== '';
    case 'company.fill':
      // An add-on and at least one register; whether each is still a free register is judged when the step runs.
      return action.addOn !== '' && action.sources.length > 0;
    case 'text':
      return action.templateKey !== null && action.templateKey !== '' && action.to !== null && action.to.column !== '';
    case 'document.render':
      /*
       * The ONE field. Everything else about the document — the mapping, the
       * paper, the formats, the prefix, the provider — is the profile's, so
       * "is this step finished" is exactly "has a mapping been chosen".
       *
       * That the mapping still EXISTS and is enabled is deliberately not
       * checked here: this function decides whether a rule can be saved, and
       * a profile deleted after the rule was written must not make the rule
       * unsavable. The run turns a missing mapping into a skip with a reason,
       * and the dry run says so before anybody waits for a trigger.
       */
      return action.profileId !== null && action.profileId !== '';
  }
}

// --- resolution -------------------------------------------------------------

export interface ResolveContext {
  view: SnapshotView | null;
  /** Live template keys — an archived one is not offerable. */
  templateKeys: ReadonlySet<string>;
  /** Text templates with a language switched on. Absent: a text step's template is judged when it runs. */
  textTemplateKeys?: ReadonlySet<string> | undefined;
  blockLoopback: boolean;
  /** `ADMINIUM_NETWORK_POLICY=strict`: a webhook written to an address on the server's own network is refused at the save too. */
  blockPrivate?: boolean | undefined;
  /** The steps installed add-ons give on the rule's database. Absent: a step of an add-on is judged by its keys alone. */
  steps?: RuleSteps | undefined;
  /** The tables of the rule's database an app declares as people (ids). Absent: a step's person is judged by its spelling alone. */
  peopleTables?: ReadonlySet<string> | undefined;
  /** Trial mode switches the webhook step off (`trial/policy.ts`): a rule holding one is refused at the save. Absent: allowed. */
  policy?: Pick<TrialPolicy, 'allows'> | undefined;
}

/**
 * What to do about it, for the three steps that need the RUN'S record and a
 * bare schedule tick has none. `table` is null here exactly when the trigger
 * is a schedule with no for-each scan — a record trigger always resolves one,
 * and a scan resolves the table it scans.
 */
const NO_RECORD_REMEDY = 'Give the schedule a table, or trigger the rule on a record.';

/** What a summary's section may add up. */
const SUMMED_TYPES: ReadonlySet<string> = new Set(['integer', 'bigint', 'decimal', 'float']);

function tableOrThrow(ctx: ResolveContext, id: string, where: string): ResolvedTable {
  if (ctx.view === null) {
    throw new ValidationFailedError(`${where} names a table but the rule has no connection.`, {
      table: id,
    });
  }
  try {
    return ctx.view.table(id);
  } catch {
    throw new ValidationFailedError(`${where} names a table that does not exist: ${id}.`, {
      table: id,
    });
  }
}

/**
 * A column a rule READS (a condition, the column it watches, an address), as
 * the view it is checked in knows it. In a person's own view (`readAs`) a
 * column their role is not shown is refused by name and nothing of it is
 * told; in the whole view no column is unreadable and this is a plain lookup.
 * `undefined` means the table has no such column.
 */
function readColumn(table: ResolvedTable, name: string, where: string): ResolvedColumn | undefined {
  const column = table.columns.get(name);
  if (column?.unreadable === true) {
    throw new ValidationFailedError(`${where}: ${name} is not a column your role is shown, so a rule of yours cannot read it.`, { column: name, reason: 'read-limit' });
  }
  return column;
}

/**
 * A column of a related row (`customer_id.email`), checked as the AUTHOR reads
 * the schema: the link is one the snapshot holds from the rule's table, the
 * far table is theirs to see, the far column is there and shown to them.
 * Answers the far column; throws the refusal that says which half is wrong.
 */
function relatedColumn(table: ResolvedTable, ref: RelatedRef, ctx: ResolveContext, where: string): { target: ResolvedTable; column: ResolvedColumn } {
  if (readColumn(table, ref.link, where) === undefined) {
    throw new ValidationFailedError(`${where}: ${table.id} has no column ${ref.link}.`, { column: ref.link });
  }
  const target = ctx.view === null ? null : relatedTarget(ctx.view, table, ref.link);
  if (target === null) {
    throw new ValidationFailedError(`${where}: ${ref.link} is not a link to another table, so it has no ${ref.column}.`, { column: ref.link, reason: 'not-a-link' });
  }
  const column = readColumn(target.table, ref.column, where);
  if (column === undefined) {
    throw new ValidationFailedError(`${where}: ${target.table.id} has no column ${ref.column}.`, { column: `${ref.link}.${ref.column}` });
  }
  return { target: target.table, column };
}

/**
 * Whether a column moves only when a total settles after a save, and nothing
 * is told of that move: a rollup, the balance it keeps, or a formula over one
 * that is not announced (`column.announce`). The manifest's own check of the
 * same (`@adminium/manifest` `settledUntold`), on the columns as they stand here.
 */
function settledUntold(table: ResolvedTable, name: string, seen: ReadonlySet<string> = new Set()): boolean {
  if (seen.has(name)) return false;
  const columns = table.table.columns as readonly { name: string; rollup?: { balance?: { column: string } }; formula?: unknown; announce?: true }[];
  const column = columns.find((one) => one.name === name);
  if (column === undefined) return false;
  if (column.rollup !== undefined || columns.some((other) => other.rollup?.balance?.column === name)) return true;
  if (column.formula === undefined || column.announce === true) return false;
  return formulaColumns(column.formula as never).some((read) => settledUntold(table, read, new Set([...seen, name])));
}

/**
 * The staff column a step tells: the record's own (`owner_id`), or one of the
 * row a link of it names (`deal_id.owner_id`). Read as the author reads the
 * schema, and it must hold a staff member: any other column names nobody.
 */
function staffColumn(path: string, table: ResolvedTable | null, ctx: ResolveContext, where: string): void {
  if (table === null) throw new ValidationFailedError(`${where}: this rule has no record, so there is no person on it to tell. ${NO_RECORD_REMEDY}`, {});
  const related = parseRelated(path);
  const of = related === null ? table : relatedColumn(table, related, ctx, where).target;
  const name = related === null ? path : related.column;
  if (related === null && readColumn(table, path, where) === undefined) throw new ValidationFailedError(`${where}: ${table.id} has no column ${path}.`, { column: path });
  if (of.table.columns.find((column) => column.name === name)?.staff !== true) {
    throw new ValidationFailedError(`${where}: ${of.id}.${name} does not hold a staff member, so it names nobody to tell.`, { column: path, reason: 'not-staff' });
  }
}

/**
 * A table that lists people against the rule's record: one of the record's
 * table's `belongs` ways reads `through` it. Named by its id; an empty name is
 * a step not finished yet, as an empty column is.
 */
function listingTable(listed: string, table: ResolvedTable | null, where: string): void {
  if (listed === '') return;
  if (table === null) throw new ValidationFailedError(`${where}: this rule has no record, so nobody is listed on it to tell. ${NO_RECORD_REMEDY}`, {});
  // A listing that names the people of a row it links to holds nobody of its own to tell.
  if (!(table.table.belongs ?? []).some((way) => 'through' in way && way.through.table === listed && way.through.user !== undefined)) {
    throw new ValidationFailedError(`${where}: ${listed} lists nobody against ${table.id}, so it names nobody to tell.`, { table: listed, reason: 'not-a-listing' });
  }
}

/** A typed address, as a mail server would take it: one @, something on both sides, a dot after it, no spaces. */
const ADDRESS = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

function checkCondition(
  condition: AutomationCondition,
  table: ResolvedTable,
  ctx: ResolveContext,
  where: string,
  /** An amount may be read from a setting here: a schedule's scan, a condition step. */
  settingsOk = false,
  /** An add-on's words may be asked here: a condition or branch step, never a trigger's `when` or a scan. */
  wordsOk = false,
): void {
  const right = condition.right;
  if (typeof right === 'object' && right !== null && right.setting !== undefined) {
    if (!settingsOk || 'count' in condition.left) {
      throw new ValidationFailedError(`${where}: an amount read from a setting is read by a schedule's conditions and by a condition step, not here.`, { reason: 'setting-not-here' });
    }
    const held = tableOrThrow(ctx, right.setting.table, where);
    // Which rows a rule visits tells what the number is: a number nobody may read is no amount, the Super Admin's rules included.
    assertNotPrivate(held, 'no rule reads its numbers');
    const column = readColumn(held, right.setting.column, where);
    if (column === undefined) throw new ValidationFailedError(`${where}: ${held.id} has no column ${right.setting.column}.`, { column: right.setting.column });
    if (column.secret || column.masked) {
      throw new ValidationFailedError(`${where}: ${held.id}.${right.setting.column} is a protected column, so it holds no amount a rule may read.`, { column: right.setting.column, reason: 'setting-protected' });
    }
    if (column.logicalType !== 'integer' && column.logicalType !== 'bigint') {
      throw new ValidationFailedError(`${where}: ${held.id}.${right.setting.column} is not a whole-number column, so it holds no amount of time.`, { column: right.setting.column, reason: 'setting-not-a-number' });
    }
  }
  if ('words' in condition.left) {
    if (!wordsOk) {
      throw new ValidationFailedError(`${where}: an add-on's words are asked in a condition or branch step, never in a trigger or the rows a schedule visits.`, { reason: 'words-not-here' });
    }
    const of = condition.left.of;
    if (of === '') return; // unfinished, which a draft may be
    if (readColumn(table, of, where) === undefined) throw new ValidationFailedError(`${where}: ${table.id} has no column ${of}.`, { column: of });
    if (ctx.view === null || relatedTarget(ctx.view, table, of) === null) {
      throw new ValidationFailedError(`${where}: ${of} is not a link, so there is no row to ask an add-on about.`, { column: of, reason: 'words-not-a-link' });
    }
    return;
  }
  if ('count' in condition.left) {
    const counted = tableOrThrow(ctx, condition.left.count.table, where);
    assertNotPrivate(counted, 'no rule counts its rows');
    const match = readColumn(counted, condition.left.count.matchColumn, where);
    if (condition.left.count.matchColumn !== '' && match === undefined) {
      throw new ValidationFailedError(
        `${where}: ${counted.id} has no column ${condition.left.count.matchColumn}.`,
        {},
      );
    }
    const equals = readColumn(table, condition.left.count.equalsField, where);
    if (condition.left.count.equalsField !== '' && equals === undefined) {
      throw new ValidationFailedError(
        `${where}: ${table.id} has no column ${condition.left.count.equalsField}.`,
        {},
      );
    }
    if (condition.left.count.where) checkCondition(condition.left.count.where, counted, ctx, where);
    return;
  }
  const name = condition.left.field;
  if (name === '') return; // unfinished, which a draft may be
  const column = readColumn(table, name, where);
  if (column === undefined) {
    throw new ValidationFailedError(`${where}: ${table.id} has no column ${name}.`, { column: name });
  }
  if (isRelativeAutomationOp(condition.op) && !isDateColumn(column)) {
    throw new ValidationFailedError(
      `${where}: ${name} is not a date column, so it has no relative time.`,
      { column: name },
    );
  }
  // A yes/no is asked whether it is yes or no, and nothing else: "greater than" or "contains" would hold on no engine.
  if (column.logicalType === 'boolean' && condition.op !== 'is_empty' && condition.op !== 'not_empty') {
    if (condition.op !== 'is' && condition.op !== 'is_not') {
      throw new ValidationFailedError(`${where}: ${name} is a yes/no, so a rule asks whether it is or is not.`, { column: name });
    }
    if (condition.right !== undefined && yesNo(condition.right) === null) {
      throw new ValidationFailedError(`${where}: ${name} is a yes/no: compare it with yes or no.`, { column: name });
    }
  }
}

function checkAction(
  action: AutomationAction,
  table: ResolvedTable | null,
  ctx: ResolveContext,
  where: string,
): void {
  switch (action.kind) {
    case 'email': {
      if (action.templateKey !== null && action.templateKey !== '' && !ctx.templateKeys.has(action.templateKey)) {
        throw new ValidationFailedError(
          `${where}: there is no live email template with the key ${action.templateKey}.`,
          { templateKey: action.templateKey },
        );
      }
      if (action.to?.kind === 'staff' && action.to.column !== '') staffColumn(action.to.column, table, ctx, where);
      if (action.to?.kind === 'listed') listingTable(action.to.table, table, where);
      // A reply goes to a person a staff column names, and to nobody an address column or a typed text could name.
      if (action.replyTo !== undefined) staffColumn(action.replyTo.staff, table, ctx, where);
      if (action.to?.kind === 'field' && action.to.column !== '') {
        if (table === null) {
          throw new ValidationFailedError(
            `${where}: this rule has no record to read an address from. ${NO_RECORD_REMEDY}`,
            {},
          );
        }
        const related = parseRelated(action.to.column);
        if (related !== null) relatedColumn(table, related, ctx, where);
        else if (readColumn(table, action.to.column, where) === undefined) {
          throw new ValidationFailedError(`${where}: ${table.id} has no column ${action.to.column}.`, {});
        }
      }
      // A typed address is one nobody can check later: a mistake in it is said now.
      if (action.to?.kind === 'fixed') {
        const wrong = action.to.addresses.map((address) => address.trim()).find((address) => address !== '' && !ADDRESS.test(address));
        if (wrong !== undefined) {
          throw new ValidationFailedError(`${where}: “${wrong}” is not an email address.`, { address: wrong, reason: 'not-an-address' });
        }
      }
      return;
    }
    case 'text': {
      if (action.templateKey !== null && action.templateKey !== '' && ctx.textTemplateKeys !== undefined && !ctx.textTemplateKeys.has(action.templateKey)) {
        throw new ValidationFailedError(`${where}: there is no live text template with the key ${action.templateKey}.`, { templateKey: action.templateKey });
      }
      if (action.to !== null && action.to.column !== '') {
        if (table === null) throw new ValidationFailedError(`${where}: this rule has no record to read a number from. ${NO_RECORD_REMEDY}`, {});
        const related = parseRelated(action.to.column);
        if (related !== null) relatedColumn(table, related, ctx, where);
        else if (readColumn(table, action.to.column, where) === undefined) throw new ValidationFailedError(`${where}: ${table.id} has no column ${action.to.column}.`, { column: action.to.column });
      }
      if (action.notAfter !== undefined) {
        if (table === null) throw new ValidationFailedError(`${where}: this rule has no record, so it has no moment to hold a text to. ${NO_RECORD_REMEDY}`, {});
        const moment = readColumn(table, action.notAfter, where);
        if (moment === undefined) throw new ValidationFailedError(`${where}: ${table.id} has no column ${action.notAfter}.`, { column: action.notAfter });
        if (moment.logicalType !== 'timestamp' && moment.logicalType !== 'timestamptz') {
          throw new ValidationFailedError(`${where}: ${action.notAfter} holds no date and time, so a text cannot be held to it.`, { column: action.notAfter, reason: 'not-a-moment' });
        }
      }
      return;
    }
    case 'notification': {
      if (action.to !== null && 'column' in action.to && action.to.column !== '') staffColumn(action.to.column, table, ctx, where);
      if (action.to !== null && 'listed' in action.to) listingTable(action.to.listed, table, where);
      return;
    }
    case 'digest': {
      if (action.templateKey !== null && action.templateKey !== '' && !ctx.templateKeys.has(action.templateKey)) {
        throw new ValidationFailedError(`${where}: there is no live email template with the key ${action.templateKey}.`, { templateKey: action.templateKey });
      }
      const keys = new Set<string>();
      for (const section of action.sections) {
        if (keys.has(section.key)) throw new ValidationFailedError(`${where}: two sections are called "${section.key}".`, { section: section.key });
        keys.add(section.key);
        if (section.table === '') continue;
        // Read as the rule's author reads it: a table or a column they are not shown is not theirs to list for others.
        const of = tableOrThrow(ctx, section.table, `${where}, section "${section.key}"`);
        if (section.reach === 'readable' && ((section.owner ?? '') !== '' || section.by !== undefined || section.target !== undefined)) {
          throw new ValidationFailedError(`${where}: the section "${section.key}" lists every row its reader reaches, the rows of nobody in particular: it has no owner, no line a person and no target.`, { section: section.key });
        }
        if (section.owner !== undefined && section.owner !== '') {
          if (readColumn(of, section.owner, where) === undefined) throw new ValidationFailedError(`${where}: ${of.id} has no column ${section.owner}.`, { column: section.owner });
          if (of.table.columns.find((column) => column.name === section.owner)?.staff !== true) {
            throw new ValidationFailedError(`${where}: ${of.id}.${section.owner} does not hold a staff member, so a section cannot list "the rows that are this person's" by it.`, { column: section.owner, reason: 'not-staff' });
          }
        }
        for (const condition of section.where) {
          if ('count' in condition.left) throw new ValidationFailedError(`${where}: a section's conditions are read by the database, and cannot count other rows.`, { table: of.id });
          checkCondition(condition, of, ctx, `${where}, section "${section.key}"`);
        }
        if (section.orderBy !== null && readColumn(of, section.orderBy.column, where) === undefined) {
          throw new ValidationFailedError(`${where}: ${of.id} has no column ${section.orderBy.column}.`, { column: section.orderBy.column });
        }
        // This year, or the last days: by a column that keeps a day or a moment.
        if (section.within !== undefined) {
          const dated = readColumn(of, section.within.column, where);
          if (dated === undefined) throw new ValidationFailedError(`${where}: ${of.id} has no column ${section.within.column}.`, { column: section.within.column });
          if (!['date', 'timestamp', 'timestamptz'].includes(dated.logicalType)) {
            throw new ValidationFailedError(`${where}: ${of.id}.${section.within.column} keeps no date, so the section "${section.key}" cannot be held to a year or to days by it.`, { column: section.within.column, reason: 'not-a-date' });
          }
        }
        // A figure is the author's to ask for only over what the author reads; each reader is then judged again, as themselves.
        const number = (table: ResolvedTable, name: string): void => {
          const column = readColumn(table, name, where);
          if (column === undefined) throw new ValidationFailedError(`${where}: ${table.id} has no column ${name}.`, { column: name });
          if (!SUMMED_TYPES.has(column.logicalType)) throw new ValidationFailedError(`${where}: ${table.id}.${name} is not a number, so it cannot be added up.`, { column: name, reason: 'not-a-number' });
        };
        for (const name of section.sum ?? []) number(of, name);
        if (section.by !== undefined && section.orderBy !== null) {
          throw new ValidationFailedError(`${where}: the section "${section.key}" lists one line a person, by name: it has no order of its own.`, { section: section.key });
        }
        if (section.target !== undefined) {
          const target = section.target;
          if (!(section.sum ?? []).includes(target.of)) throw new ValidationFailedError(`${where}: the section "${section.key}" measures ${target.of} against a target, and does not add ${target.of} up.`, { column: target.of });
          const goals = tableOrThrow(ctx, target.table, `${where}, section "${section.key}"`);
          if (readColumn(goals, target.owner, where) === undefined || goals.table.columns.find((column) => column.name === target.owner)?.staff !== true) {
            throw new ValidationFailedError(`${where}: ${goals.id}.${target.owner} does not hold a staff member, so a target cannot be somebody's by it.`, { column: target.owner, reason: 'not-staff' });
          }
          number(goals, target.column);
          if (target.year !== undefined) {
            const year = readColumn(goals, target.year, where);
            if (year === undefined || (year.logicalType !== 'integer' && year.logicalType !== 'bigint')) throw new ValidationFailedError(`${where}: ${goals.id}.${target.year} is not a whole number, so it cannot hold a year.`, { column: target.year });
          }
        }
      }
      return;
    }
    case 'record.create': {
      // Unfinished is allowed to be saved, and the New-rule modal makes
      // exactly this shape, so judge nothing until a target is named.
      if (action.table === null || action.table === '') return;
      /*
       * A create writes through the RUN'S OWN connection handle, and a run
       * only has one when it is about a record (`runner.ts` `openSource`
       * returns null without one, and `record-write.ts` `sourceOf` throws).
       * A bare schedule tick therefore fails this step every single time —
       * silently, until somebody reads the run log. Refused here for the same
       * reason an update with no record is, three lines down.
       */
      if (table === null) {
        throw new ValidationFailedError(
          `${where}: a schedule with no table to scan has no connection to write through. ${NO_RECORD_REMEDY}`,
          {},
        );
      }
      const target = tableOrThrow(ctx, action.table, where);
      assertNotSystem(target, where);
      checkValues(action.values, target, where, ctx, table);
      return;
    }
    case 'record.update': {
      /*
       * Unfinished first, exactly as `record.create` above — and this order is
       * the whole point of the case. Without it the New-rule modal's own
       * "On a schedule" + "Update field" pair, which is `values: {}`, was a
       * 422 on a brand-new rule; D12 says it saves PAUSED and says which step
       * is unfinished. A CONFIGURED update under a bare schedule is still a
       * refusal: `record-write.ts` re-reads the run's record by pk, and there
       * is none.
       */
      if (Object.keys(action.values).length === 0) return;
      if (table === null) {
        throw new ValidationFailedError(
          `${where}: a schedule with no table to scan has no record to update. ${NO_RECORD_REMEDY}`,
          {},
        );
      }
      assertNotSystem(table, where);
      checkValues(action.values, table, where, ctx, table);
      return;
    }
    case 'webhook': {
      // Before anything else, an unfinished step too: it could only ever be finished into a call this server does not make.
      if (ctx.policy !== undefined) refuseUnlessAllowed(ctx.policy, 'webhooks', WEBHOOKS_OFF);
      if (action.url === null || action.url.trim() === '') return;
      const url = action.url.trim();
      // A URL carrying a token cannot be resolved until the run; the send-time
      // guard is the one that matters for those.
      if (!url.includes('{{')) {
        guardOutboundUrl(url, { blockLoopback: ctx.blockLoopback, blockPrivate: ctx.blockPrivate });
        if (action.bodyKind === 'slack' && !isSlackWebhookUrl(url)) {
          throw new ValidationFailedError(
            `${where}: a Slack message needs a hooks.slack.com webhook URL.`,
            { url },
          );
        }
      }
      return;
    }
    case 'add-on.step': {
      // Unfinished is allowed to be saved, and so is a step whose add-on is gone or off: the
      // step keeps its settings, the rule cannot be switched on (`firstIncompleteNode`), and
      // a run fails by name. What IS judged is a step that is there: what the rule gives it.
      if (action.addOn === '' || action.step === '' || ctx.steps === undefined) return;
      const answer = ctx.steps(action.addOn, action.step);
      if (answer.state !== 'ok') return;
      const { step, addOnName } = answer.step;
      const name = step.name['en-US'];
      if (table === null) {
        throw new ValidationFailedError(`${where}: a schedule with no table to scan has no connection to write through. ${NO_RECORD_REMEDY}`, {});
      }
      for (const key of Object.keys(action.inputs)) {
        if (!step.inputs.some((input) => input.key === key)) {
          throw new ValidationFailedError(`${where}: “${name}” (${addOnName}) has no input ${key}. Its inputs are: ${step.inputs.map((input) => input.key).join(', ') || 'none'}.`, { addOn: action.addOn, step: action.step, input: key });
        }
      }
      for (const input of step.inputs) {
        const given = (action.inputs[input.key] ?? '').trim();
        if (input.kind === 'person') {
          if (given !== '') personInput(given, input.label['en-US'], table, ctx, where);
          continue;
        }
        // With a placeholder in it, the value is this record's: the run judges it.
        if (given === '' || placeholdersIn(given).length > 0) continue;
        const label = input.label['en-US'];
        if (input.kind === 'email' && !ADDRESS.test(given)) {
          throw new ValidationFailedError(`${where}: “${given}” is not an email address (${label}).`, { input: input.key, reason: 'not-an-address' });
        }
        if (input.kind === 'number' && !Number.isFinite(Number(given))) {
          throw new ValidationFailedError(`${where}: ${label} takes a number, and “${given}” is not one.`, { input: input.key });
        }
        if (input.kind === 'choice' && !(input.options ?? []).some((option) => option.value === given)) {
          throw new ValidationFailedError(`${where}: ${label} is one of ${(input.options ?? []).map((option) => option.value).join(', ')}, and “${given}” is none of them.`, { input: input.key });
        }
      }
      return;
    }
  }
}

/**
 * A step's person, as a rule keeps it: the record itself, whose table an app
 * declares as people, or one link column of the record (or a column that
 * copies one) that leads to such a table — one hop, never two. A link the snapshot does not hold, or a table
 * nobody declares as people, is refused by name.
 */
function personInput(given: string, label: string, table: ResolvedTable, ctx: ResolveContext, where: string): void {
  const how = personSource(given);
  if (how === null) throw new ValidationFailedError(`${where}: ${label} is the record itself (@record) or one link of it (@link:<column>), and “${given.slice(0, 60)}” is neither.`, { reason: 'person' });
  let reached = table.id;
  if ('link' in how) {
    readColumn(table, how.link, where);
    const target = ctx.view === null ? null : linkTargetOf(ctx.view, table, how.link);
    if (target === null) throw new ValidationFailedError(`${where}: ${label} reads ${how.link}, which links ${table.name} to no other table.`, { column: how.link, reason: 'person' });
    reached = target.tableId;
  }
  if (ctx.peopleTables !== undefined && !ctx.peopleTables.has(reached)) {
    throw new ValidationFailedError(`${where}: ${label} reads ${reached}, which no app declares as a table of people.`, { table: reached, reason: 'person' });
  }
}

/**
 * Whether a table is one of Adminium's own, which no rule reads or writes.
 * Told by the table's own name: a database or a schema may be called anything
 * (a MySQL database named `adminium_shop` holds ordinary tables).
 */
export function isOwnTable(table: Pick<ResolvedTable, 'name'>): boolean {
  return table.name.startsWith('adminium_');
}

function assertNotSystem(table: ResolvedTable, where: string): void {
  if (isOwnTable(table)) {
    throw new ValidationFailedError(`${where}: ${table.id} is one of Adminium's own tables.`, {
      table: table.id,
    });
  }
  if (table.readOnly) {
    throw new ValidationFailedError(`${where}: ${table.id} is read-only.`, { table: table.id });
  }
}

/**
 * A column of the app's settings row a value reads: a table the author reads
 * (`requiredGrants` asks it), not private, and a column shown to them that is
 * neither secret nor personal. A value written into another row is a way to
 * read it, the Super Admin's rules included.
 */
function settingColumn(setting: { table: string; column: string }, ctx: ResolveContext, where: string): ResolvedColumn & { staff: boolean } {
  const held = tableOrThrow(ctx, setting.table, where);
  assertNotPrivate(held, 'no rule reads its values');
  const column = readColumn(held, setting.column, where);
  if (column === undefined) throw new ValidationFailedError(`${where}: ${held.id} has no column ${setting.column}.`, { column: setting.column });
  if (column.secret || column.masked) {
    throw new ValidationFailedError(`${where}: ${held.id}.${setting.column} is a protected column, so no rule writes it into another row.`, { column: setting.column, reason: 'setting-protected' });
  }
  return { ...column, staff: held.table.columns.find((candidate) => candidate.name === setting.column)?.staff === true };
}

function checkValues(
  values: Record<string, unknown>,
  table: ResolvedTable,
  where: string,
  ctx?: ResolveContext,
  /** The run's record: what a day so many days on counts from. */
  record: ResolvedTable | null = null,
): void {
  for (const [column, value] of Object.entries(values)) {
    const resolved = table.columns.get(column);
    if (resolved === undefined) {
      throw new ValidationFailedError(`${where}: ${table.id} has no column ${column}.`, { column });
    }
    if (resolved.secret || resolved.masked) {
      throw new ValidationFailedError(
        `${where}: ${column} is a protected column and cannot be written by a rule.`,
        { column },
      );
    }
    if (typeof value !== 'object' || value === null || ctx === undefined) continue;
    if ('setting' in value) {
      const setting = (value as { setting: { table: string; column: string } }).setting;
      const held = settingColumn(setting, ctx, where);
      // A person is filled from a column that holds one.
      if (table.table.columns.find((candidate) => candidate.name === column)?.staff === true && !held.staff) {
        throw new ValidationFailedError(`${where}: ${table.id}.${column} holds a staff member, and ${setting.table}.${setting.column} does not.`, { column, reason: 'not-staff' });
      }
      const fallback = (value as { else?: { staff: string } }).else;
      if (fallback !== undefined) {
        if (table.table.columns.find((candidate) => candidate.name === column)?.staff !== true) {
          throw new ValidationFailedError(`${where}: ${table.id}.${column} holds no staff member, so "else" names nobody it could be.`, { column, reason: 'not-staff' });
        }
        staffColumn(fallback.staff, record, ctx, where);
      }
    }
    if ('daysAfter' in value) {
      const after = (value as { daysAfter: { column?: string; setting?: { table: string; column: string } } }).daysAfter;
      if (!isDateColumn(resolved)) throw new ValidationFailedError(`${where}: ${column} is not a date column, so it takes no day.`, { column });
      if (after.column !== undefined) {
        if (record === null) throw new ValidationFailedError(`${where}: this rule has no record, so there is no date of it to count from. ${NO_RECORD_REMEDY}`, {});
        const from = readColumn(record, after.column, where);
        if (from === undefined) throw new ValidationFailedError(`${where}: ${record.id} has no column ${after.column}.`, { column: after.column });
        if (!isDateColumn(from)) throw new ValidationFailedError(`${where}: ${after.column} is not a date column, so no days are counted from it.`, { column: after.column });
        if (from.secret || from.masked) throw new ValidationFailedError(`${where}: ${after.column} is a protected column, so no rule counts days from it.`, { column: after.column, reason: 'protected' });
      }
      if (after.setting !== undefined) {
        const held = settingColumn(after.setting, ctx, where);
        if (held.logicalType !== 'integer' && held.logicalType !== 'bigint') {
          throw new ValidationFailedError(`${where}: ${after.setting.table}.${after.setting.column} is not a whole-number column, so it holds no number of days.`, { column: after.setting.column, reason: 'setting-not-a-number' });
        }
      }
    }
  }
  // A state reached only by a move marked undo is a person's to make, naming the state they saw: a rule never can.
  const states = table.table.states;
  const value = states === undefined ? undefined : values[states.column];
  if (states !== undefined && typeof value === 'string') {
    const moves = Object.values(states.moves).flatMap((list) => list.filter((move) => (typeof move === 'string' ? move : move.to) === value));
    if (moves.length > 0 && moves.every((move) => typeof move === 'object' && move.undo === true)) {
      throw new ValidationFailedError(`${where}: every move to "${value}" is an undo, which only a person makes.`, { column: states.column });
    }
  }
}

/** Every refusal that needs a schema. Throws 422; returns the trigger table. */
export function resolveRule(
  trigger: AutomationTrigger,
  graph: AutomationGraph,
  ctx: ResolveContext,
): ResolvedTable | null {
  let table: ResolvedTable | null = null;

  if (trigger.kind === 'record') {
    table = tableOrThrow(ctx, trigger.table, 'The trigger');
    if (trigger.changedColumn != null && trigger.changedColumn !== '') {
      if (readColumn(table, trigger.changedColumn, 'The trigger') === undefined) {
        throw new ValidationFailedError(
          `The trigger: ${table.id} has no column ${trigger.changedColumn}.`,
          { column: trigger.changedColumn },
        );
      }
      // A total settled after a save is told only of a formula over it that is announced: such a rule would never run.
      if (settledUntold(table, trigger.changedColumn)) {
        throw new ValidationFailedError(
          `The trigger: ${table.id}.${trigger.changedColumn} moves when a total Adminium settles after a save, and a rule is not told of that move. Choose a formula column over the total that is announced.`,
          { column: trigger.changedColumn, reason: 'settled' },
        );
      }
    }
    for (const condition of trigger.when ?? []) checkCondition(condition, table, ctx, 'The trigger');
  } else if (trigger.kind === 'figure') {
    // A figure is a number, not a record: its table is read for the number only, and a step has no record to act on.
    figureDescriptorOf(trigger);
    const source = figureSourceName(trigger);
    if (source === null) throw new ValidationFailedError('The figure names no table.', { descriptor: trigger.descriptor });
    tableOrThrow(ctx, source, 'The figure');
  } else if (trigger.forEach !== undefined) {
    table = tableOrThrow(ctx, trigger.forEach.table, 'The schedule');
    if (trigger.forEach.once !== false && trigger.forEach.where.length === 0) {
      // "Once per record" over an unfiltered table fires for every row of the
      // table on the first tick and never again — never what anybody means.
      throw new ValidationFailedError(
        'A once-per-record scan needs at least one condition.',
        { table: table.id },
      );
    }
    for (const condition of trigger.forEach.where) {
      // The scan is one query: a count of related rows is a second one, and would throw at every tick with nobody told.
      if ('count' in condition.left) {
        throw new ValidationFailedError("A schedule's conditions are read by the database. Count related rows in a step after it.", { table: table.id });
      }
      checkCondition(condition, table, ctx, 'The schedule', true);
    }
  }
  // The record as it was (`{{was.<column>}}`): there is one only for a change, and only of the record's own columns.
  for (const node of flattenNodes(graph)) {
    if (node.kind !== 'action') continue;
    for (const name of placeholderNames(node.action)) {
      if (!name.startsWith('was.')) continue;
      const where = `Step “${node.title}”`;
      if (trigger.kind !== 'record' || trigger.event !== 'updated' || table === null) {
        throw new ValidationFailedError(`${where}: {{${name}}} is the record as it was before a change, and only a rule run when its record is updated has one.`, { placeholder: name, reason: 'was-without-change' });
      }
      const column = name.slice('was.'.length);
      if (readColumn(table, column, where) === undefined) throw new ValidationFailedError(`${where}: ${table.id} has no column ${column}.`, { column });
    }
  }

  // A code no staff member reads (`code.hiddenFromStaff`, an order's own link) is no placeholder of a rule: what a rule
  // writes reaches whoever its author says, and a run leaves it as written. Refused at the save, the column named:
  // the record's (`{{record.x}}`, `{{x}}`, `{{was.x}}`) or a linked row's (`{{link.x}}`, `{{record.link.x}}`).
  if (table !== null) {
    for (const node of flattenNodes(graph)) {
      if (node.kind !== 'action') continue;
      for (const name of placeholderNames(node.action)) {
        const hidden = hiddenCodeNamed(name, table, ctx.view);
        if (hidden !== null) {
          throw new ValidationFailedError(`Step “${node.title}”: {{${name}}} reads ${hidden}, a code staff never see, and a rule never carries it.`, { placeholder: name, column: hidden, reason: 'hidden-code' });
        }
      }
    }
  }

  for (const node of flattenNodes(graph)) {
    const where = `Step “${node.title}”`;
    if (node.kind === 'action') checkAction(node.action, table, ctx, where);
    else if ((node.kind === 'condition' || node.kind === 'branch') && table !== null) {
      checkCondition(node.condition, table, ctx, where, true, true);
    }
  }
  // A row a step makes, read by a later one (`{{steps.deal.id}}`): made before it is read, and only what its author is shown.
  const problem = stepRowProblems(graph, (name) => {
    let made: ResolvedTable;
    try {
      made = tableOrThrow(ctx, name, '');
    } catch {
      return null;
    }
    return {
      id: made.id,
      readable: (column) => (!made.columns.has(column) ? 'none' : made.columns.get(column)!.unreadable === true || made.columns.get(column)!.secret || made.columns.get(column)!.masked || codeKeptFromStaff(made, column) ? 'hidden' : 'ok'),
    };
  })[0];
  if (problem !== undefined) throw new ValidationFailedError(`Step “${problem.title}”: ${problem.message}`, { nodeId: problem.nodeId, reason: 'step-row' });
  // A placeholder that reaches through a link (`{{customer_id.name}}`): the link and the far
  // column must be there, and a protected column is no placeholder there either. A name whose
  // first half is no link is left alone: an unknown placeholder stays as written, as ever.
  if (table !== null && ctx.view !== null) {
    for (const use of relatedUses(graph)) {
      if (use.as !== 'token' || relatedTarget(ctx.view, table, use.link) === null) continue;
      const where = `Step “${use.title}”`;
      const { column } = relatedColumn(table, use, ctx, where);
      // As for the record's own columns: a mail's values may carry a personal column (the mail
      // goes to that person), no other step may, and a secret is carried by nothing.
      if (column.secret || (column.masked && use.step !== 'email' && use.step !== 'text' && !mayReadPersonal(graph, use, ctx))) {
        throw new ValidationFailedError(`${where}: ${use.link}.${use.column} is a protected column and cannot be a placeholder.`, { column: `${use.link}.${use.column}` });
      }
    }
  }
  return table;
}

/** A code no staff member reads (`code.hiddenFromStaff`). */
function codeKeptFromStaff(table: ResolvedTable, name: string): boolean {
  return (table.table as ResolvedTable['table'] | undefined)?.columns?.find((candidate) => candidate.name === name)?.code?.hiddenFromStaff === true;
}

/**
 * The code no staff member reads that a placeholder names, as `table.column`, or null: a column of the record
 * (`record.x`, `x`, `was.x`, or a form of one such as `x.name`), or of the row one of its links names (`link.x`,
 * `record.link.x`).
 */
function hiddenCodeNamed(name: string, table: ResolvedTable, view: SnapshotView | null): string | null {
  const parts = name.split('.');
  const rest = parts[0] === 'record' || parts[0] === 'was' ? parts.slice(1) : parts;
  const own = rest[0];
  if (own === undefined) return null;
  if (codeKeptFromStaff(table, own)) return `${table.name}.${own}`;
  const far = rest[1];
  if (far === undefined || view === null || !table.columns.has(own)) return null;
  const target = relatedTarget(view, table, own);
  return target !== null && codeKeptFromStaff(target.table, far) ? `${target.table.name}.${far}` : null;
}

/**
 * Whether a placeholder in a step an add-on gives may read a personal column:
 * it sits in an input whose value goes only into columns the add-on itself
 * keeps personal (`personalInputs`). A step that cannot be found is not judged
 * here at all: it keeps its settings, cannot be switched on, and cannot run.
 */
function mayReadPersonal(graph: AutomationGraph, use: { nodeId: string; step: string; input?: string | undefined }, ctx: ResolveContext): boolean {
  if (use.step !== 'add-on.step' || use.input === undefined) return false;
  const node = flattenNodes(graph).find((candidate) => candidate.id === use.nodeId);
  if (node?.kind !== 'action' || node.action.kind !== 'add-on.step') return false;
  if (ctx.steps === undefined) return false;
  const answer = ctx.steps(node.action.addOn, node.action.step);
  if (answer.state !== 'ok' || answer.step.table === null) return true;
  let table: ResolvedTable;
  try {
    table = tableOrThrow(ctx, answer.step.table, '');
  } catch {
    return true;
  }
  return personalInputs(answer.step.step, (column) => table.columns.get(column)?.masked === true).has(use.input);
}

/** Something a person should look at that does not stop the rule: drawn on the step, said at the save. */
export interface RuleWarning {
  nodeId: string;
  code: 'recipient-not-address';
  column: string;
}

/**
 * What a saved rule is warned of. Today one thing: an email step addressed to
 * a column that does not hold addresses. A rule made by hand may do it (the
 * schema's reading of a column can be wrong, and old rules must go on
 * running); a person is told, on the step.
 */
export function ruleWarnings(trigger: AutomationTrigger, graph: AutomationGraph, view: SnapshotView | null): RuleWarning[] {
  if (view === null) return [];
  const subject = triggerTableOf(trigger);
  if (subject === null) return [];
  let table: ResolvedTable;
  try {
    table = view.table(subject);
  } catch {
    return [];
  }
  const out: RuleWarning[] = [];
  for (const node of flattenNodes(graph)) {
    if (node.kind !== 'action' || node.action.kind !== 'email' || node.action.to?.kind !== 'field' || node.action.to.column === '') continue;
    const name = node.action.to.column;
    const related = parseRelated(name);
    const far = related === null ? null : relatedTarget(view, table, related.link);
    const holds = related === null ? isAddressColumn(table, name) : far !== null && isAddressColumn(far.table, related.column);
    if (!holds) out.push({ nodeId: node.id, code: 'recipient-not-address', column: name });
  }
  return out;
}

/** A table's id as the view resolves its name; the name itself where the view does not know it (the save refuses that elsewhere). */
function tableIdOr(view: SnapshotView, name: string): string {
  try {
    return view.table(name).id;
  } catch {
    return name;
  }
}

/** Whether a table tells its history only to who names it. */
function keepsHistory(view: SnapshotView, name: string): boolean {
  try {
    return view.table(name).table.history === 'named';
  } catch {
    return false;
  }
}

/** The tables a rule reads: the row that sets it off, and each it reads beside it. */
export function tablesReadBy(rule: { trigger: AutomationTrigger; graph: AutomationGraph }, connectionId: string | null, view: SnapshotView | null): string[] {
  return requiredGrants(rule.trigger, rule.graph, connectionId, view).flatMap(({ permission, table }) => (permission.endsWith(':read') ? [table] : []));
}

/** The tables a save must prove the AUTHOR can reach, and with which verb. */
export function requiredGrants(
  trigger: AutomationTrigger,
  graph: AutomationGraph,
  connectionId: string | null,
  /** The schema, to know which table a link leads to: reading a related row is reading its table. */
  view: SnapshotView | null = null,
  /** The steps installed add-ons give: a step writes a row of its add-on's table, which its author must be allowed to. */
  steps?: RuleSteps,
): { permission: string; table: string }[] {
  if (connectionId === null) return [];
  const wanted: { permission: string; table: string }[] = [];
  const add = (table: string, action: string): void => {
    if (table === '') return;
    const permission = `table:${connectionId}:${table}:${action}`;
    if (!wanted.some((row) => row.permission === permission)) wanted.push({ permission, table });
  };

  let subject: string | null = null;
  if (trigger.kind === 'record') {
    subject = trigger.table;
    add(trigger.table, 'read');
    // It tells of a change: of a table that keeps its history to who names it, to somebody who reads that (`told-changes.ts`).
    if (view !== null && keepsHistory(view, trigger.table)) add(tableIdOr(view, trigger.table), 'history');
  } else if (trigger.kind === 'figure') {
    // The figure's table is read as the person who saves the rule reads it, at every check too.
    const source = figureSourceName(trigger);
    if (source !== null) add(view === null ? source : tableIdOr(view, source), 'read');
  } else if (trigger.forEach !== undefined) {
    subject = trigger.forEach.table;
    add(trigger.forEach.table, 'read');
  }

  // A table a condition reads beside the record: one whose rows it counts, one a setting's amount is kept in. Which
  // way a condition goes tells what that table holds, so its author must read it as surely as one a step reads.
  const besides = (condition: AutomationCondition): void => {
    if ('count' in condition.left) add(condition.left.count.table, 'read');
    const right = condition.right;
    if (typeof right === 'object' && right !== null && right.setting !== undefined) add(right.setting.table, 'read');
  };
  if (trigger.kind === 'record') for (const condition of trigger.when ?? []) besides(condition);
  else if (trigger.kind === 'schedule' && trigger.forEach !== undefined) for (const condition of trigger.forEach.where) besides(condition);

  for (const node of flattenNodes(graph)) {
    if (node.kind === 'condition' || node.kind === 'branch') besides(node.condition);
    if (node.kind !== 'action') continue;
    if (node.action.kind === 'record.create' && node.action.table !== null) {
      add(node.action.table, 'create');
    }
    // A value read from the settings row, or a number of days kept there: its author must read that table.
    if (node.action.kind === 'record.create' || node.action.kind === 'record.update') {
      for (const value of Object.values(node.action.values)) {
        if (typeof value !== 'object') continue;
        if ('setting' in value) add(value.setting.table, 'read');
        if ('daysAfter' in value && value.daysAfter.setting !== undefined) add(value.daysAfter.setting.table, 'read');
      }
    }
    if (node.action.kind === 'record.update' && subject !== null) add(subject, 'update');
    // Telling the people a listing names reads that listing's rows.
    if (node.action.kind === 'notification' && node.action.to !== null && 'listed' in node.action.to) add(node.action.to.listed, 'read');
    if (node.action.kind === 'email' && node.action.to?.kind === 'listed') add(node.action.to.table, 'read');
    if (node.action.kind === 'add-on.step' && steps !== undefined && node.action.addOn !== '' && node.action.step !== '') {
      const answer = steps(node.action.addOn, node.action.step);
      if (answer.state === 'ok' && answer.step.table !== null) add(answer.step.table, 'create');
    }
  }
  if (view !== null && subject !== null) {
    let table: ResolvedTable | null = null;
    try {
      table = view.table(subject);
    } catch {
      table = null;
    }
    if (table !== null) {
      for (const use of relatedUses(graph)) {
        const target = relatedTarget(view, table, use.link);
        if (target !== null) add(target.table.id, 'read');
      }
    }
  }
  return wanted;
}

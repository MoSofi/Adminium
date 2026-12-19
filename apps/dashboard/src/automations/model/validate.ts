// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Is this rule complete enough to switch on?" — the CLIENT's
 * copy.
 *
 * The server is the authority (`automations/validate.ts` there); this is the
 * courtesy. Without it the card's toggle would fire a PATCH, get a 422, and
 * snap back — which works, but tells the person nothing until after they have
 * clicked. With it the toggle knows, the flow header can say so, and the
 * incomplete node can be lit before anybody asks.
 *
 * The two implementations are deliberately IDENTICAL in rule and different in
 * consequence: this one decides what the UI offers, that one decides what the
 * store accepts. A drift shows up as a toggle that looks enabled and 422s,
 * which `automations-routes.test.ts` pins from the other side.
 */

import type { SourceStep } from '../api.js';
import { isStepReady } from './addOnSteps.js';
import { flatten, type Action, type Condition, type FlowNode, type Graph } from './graph.js';

export function isConditionComplete(condition: Condition): boolean {
  const needsOperand = condition.op !== 'is_empty' && condition.op !== 'not_empty';
  if (needsOperand && (condition.right === undefined || condition.right === '')) return false;
  if ('count' in condition.left) {
    const { table, matchColumn, equalsField } = condition.left.count;
    return table !== '' && matchColumn !== '' && equalsField !== '';
  }
  if ('words' in condition.left) return condition.left.of !== '';
  return condition.left.field !== '';
}

export function isActionComplete(action: Action): boolean {
  switch (action.kind) {
    case 'email':
      if (action.templateKey === null || action.templateKey === '') return false;
      if (action.to === null) return false;
      return action.to.kind === 'fixed' ? action.to.addresses.length > 0 : action.to.kind === 'listed' ? action.to.table !== '' : action.to.column !== '';
    case 'text':
      return action.templateKey !== null && action.templateKey !== '' && action.to !== null && action.to.column !== '';
    case 'notification':
      if (action.to === null || action.title.trim() === '') return false;
      return 'users' in action.to ? action.to.users.length > 0 : 'column' in action.to ? action.to.column !== '' : 'listed' in action.to ? action.to.listed !== '' : action.to.roles.length > 0;
    case 'digest':
      if (action.templateKey === null || action.templateKey === '' || action.to === null || action.to.roles.length === 0 || action.sections.length === 0) return false;
      return action.sections.every((section) => section.key !== '' && section.table !== '' && (section.reach === 'readable' || (section.owner ?? '') !== '') && section.where.every(isConditionComplete));
    case 'record.create':
      return action.table !== null && action.table !== '' && Object.keys(action.values).length > 0;
    case 'record.update':
      return Object.keys(action.values).length > 0;
    case 'webhook':
      return action.url !== null && action.url.trim() !== '';
    case 'document.render':
      return action.profileId !== '';
    case 'add-on.step':
      // Which inputs it needs is the add-on's to say: `isNodeComplete` asks when it can.
      return action.addOn !== '' && action.step !== '';
    case 'company.fill':
      return action.addOn !== '' && action.sources.length > 0;
    default:
      // A step this build does not know is the server's to judge.
      return true;
  }
}

/** One step of an installed add-on, or null when it is not there: what `stepOf` answers. */
export type StepFinder = (action: Extract<Action, { kind: 'add-on.step' }>) => SourceStep | null;

export function isNodeComplete(node: FlowNode, findStep?: StepFinder): boolean {
  switch (node.kind) {
    case 'trigger':
    case 'stop':
    case 'wait':
      return true;
    case 'condition':
    case 'branch':
      return isConditionComplete(node.condition);
    case 'action':
      if (node.action.kind === 'add-on.step' && findStep !== undefined) return isActionComplete(node.action) && isStepReady(node.action, findStep(node.action));
      return isActionComplete(node.action);
  }
}

/** The first step that is not finished, or null when the rule may run. */
export function firstIncompleteNode(graph: Graph, findStep?: StepFinder): FlowNode | null {
  return flatten(graph).find((node) => !isNodeComplete(node, findStep)) ?? null;
}

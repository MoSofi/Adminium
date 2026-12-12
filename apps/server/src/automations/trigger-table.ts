// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The table a rule's trigger runs its steps on: a record rule's table, a
 * schedule's `forEach` table, and none for a bare tick or a figure crossing
 * its line (a figure is a number, not a record — its own table is
 * read for the number only, `figureSourceName`).
 */
import { queryDescriptorSchema, type QueryDescriptor } from '@adminium/engine/config';
import type { AutomationFigureTrigger, AutomationTrigger } from '@adminium/meta';

import { ValidationFailedError } from '../errors.js';

export function triggerTableOf(trigger: AutomationTrigger): string | null {
  if (trigger.kind === 'record') return trigger.table;
  if (trigger.kind === 'schedule') return trigger.forEach?.table ?? null;
  return null;
}

/** The table a figure rule's figure is read from, as the descriptor names it (`schema.name` or `name`); null when it names none. */
export function figureSourceName(trigger: AutomationTrigger): string | null {
  if (trigger.kind !== 'figure') return null;
  const source = trigger.descriptor['source'] as { schema?: unknown; name?: unknown } | undefined;
  if (typeof source?.name !== 'string' || source.name === '') return null;
  return typeof source.schema === 'string' && source.schema !== '' ? `${source.schema}.${source.name}` : source.name;
}

/** A figure rule's descriptor, checked: a `table-query` of one number, on the rule's database. */
export function figureDescriptorOf(trigger: AutomationFigureTrigger): QueryDescriptor {
  const parsed = queryDescriptorSchema.safeParse({ ...trigger.descriptor, connectionId: trigger.connectionId });
  if (!parsed.success) {
    throw new ValidationFailedError(`The figure is not readable: ${parsed.error.issues.slice(0, 4).map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`).join('; ')}`, { descriptor: trigger.descriptor });
  }
  const descriptor = parsed.data;
  if (descriptor.kind !== 'table-query') throw new ValidationFailedError('A figure that crosses a line is one of a table’s own figures.', { kind: descriptor.kind });
  if (descriptor.shape !== 'single-metric' && descriptor.shape !== 'metric+delta') {
    throw new ValidationFailedError('A figure that crosses a line is one number: a "single-metric" (or the number of a "metric+delta").', { shape: descriptor.shape });
  }
  if (trigger.crosses === 'change') {
    if (descriptor.shape !== 'metric+delta') throw new ValidationFailedError('A figure that "changes by" a share is held against the period before: a "metric+delta".', { shape: descriptor.shape });
    if (!(trigger.line > 0)) throw new ValidationFailedError('A change is a share above 0 %.', { line: trigger.line });
  }
  return descriptor;
}

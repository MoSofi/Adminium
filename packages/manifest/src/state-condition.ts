// SPDX-License-Identifier: MIT
/**
 * The small parts the rules of `table.states` are built from: a state's name,
 * a condition on a row, and what an effect sets on the row it moves. A module
 * of its own so `states.ts` and what is split out of it (`state-exchange.ts`)
 * import one definition without importing each other.
 */
import { z } from 'zod';

import { refSchema, scalarSchema } from './refs.js';

export const stateName = z.string().min(1).max(64);

/** A condition on the row itself, checked in the same statement that changes it. */
export const stateConditionSchema = z
  .object({
    column: refSchema,
    eq: scalarSchema.optional(),
    in: z.array(scalarSchema).min(1).max(32).optional(),
    isNull: z.boolean().optional(),
    gt: z.number().finite().optional(),
    gte: z.number().finite().optional(),
    lt: z.number().finite().optional(),
    lte: z.number().finite().optional(),
  })
  .strict()
  .refine((c) => [c.eq, c.in, c.isNull, c.gt, c.gte, c.lt, c.lte].filter((part) => part !== undefined).length === 1, {
    message: 'a condition says one of eq, in, isNull, gt, gte, lt or lte',
  });
export type StateCondition = z.infer<typeof stateConditionSchema>;

/** The one column an effect sets on the linked row (that table's state), and the state it moves to. */
export const effectSetSchema = z
  .record(refSchema, stateName)
  .refine((set) => Object.keys(set).length === 1, { message: 'an effect sets one column: the linked table\'s state' });

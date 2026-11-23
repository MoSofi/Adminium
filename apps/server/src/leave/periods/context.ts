// SPDX-License-Identifier: AGPL-3.0-only
/** A run's person, as the code that posts lots and replays reads them. */
import type { ApplyContext } from '../apply.js';
import { policyOn } from '../facts.js';
import type { RunPerson } from './types.js';

export function applyContextOf(ctx: RunPerson, typeId: string): ApplyContext {
  const type = ctx.setup.types.get(typeId);
  if (type === undefined) throw new Error(`No leave type ${typeId}.`);
  return { target: ctx.target, rule: ctx.rule, kept: ctx.kept, setup: ctx.setup, personId: ctx.person.id, userId: ctx.person.userId, type, policy: policyOn(ctx.setup, ctx.person.id, ctx.today), today: ctx.today, at: ctx.at, settle: ctx.deps.settleOn(ctx.db, ctx.target.dialect) };
}

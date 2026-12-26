// SPDX-License-Identifier: MIT
/**
 * Bodies and replies of the ledger-rule routes: an owner's posting on one of
 * their tables as it is stored, what a rule's page lists, and what the two
 * runs answer.
 */
import { storedPosting } from '@adminium/meta';
import { z } from 'zod';

const key = z.string().regex(/^[a-z][a-z0-9-]{0,79}$/, 'an add-on or ledger id');
const name = z.string().min(1).max(200);

export const ledgerParams = z.object({ addOn: key, ledger: key });
export const ledgerQuery = z.object({ connectionId: z.string().min(1).max(64) });
export const postingParams = z.object({ id: z.string().min(1).max(64), table: name, posting: key });

/** An owner's posting: the stored rule without its id (the address names it), a feature (an app's word) or `via` (an owner's sheet draws none). */
export const postingBody = storedPosting.omit({ id: true, needs: true, via: true }).strict();
export type PostingBody = z.infer<typeof postingBody>;

/** A stored posting as a rule's page reads one. */
const postingShape = storedPosting.omit({ into: true }).extend({ action: z.string() });

export const postingsReply = z.object({
  postings: z.array(
    postingShape.extend({
      table: z.string(),
      tableLabel: z.string(),
      /** The app whose rule it is; null for one the owner drew. */
      owner: z.string().nullable(),
      enabled: z.boolean(),
      state: z.enum(['live', 'off', 'idle', 'unavailable']),
      /** Rows that hold something under the rule now; null for somebody held to some of the table's rows. */
      holding: z.number().int().nullable(),
      /** Saves let through while the add-on could not be asked; null as `holding` is. */
      unplanned: z.number().int().nullable(),
    }),
  ),
  canChange: z.boolean(),
});

export const sourcesReply = z.object({
  tables: z.array(
    z.object({
      table: z.string(),
      label: z.string(),
      states: z.array(z.string()).optional(),
      columns: z.array(z.object({ name: z.string(), label: z.string(), type: z.string(), enum: z.array(z.string()).optional(), decided: z.boolean() })),
      lineOf: z.array(z.object({ table: z.string(), via: z.string() })).optional(),
    }),
  ),
  actions: z.record(z.string(), z.object({ inputs: z.record(z.string(), z.string()) })),
  settings: z.array(z.string()),
});

export const storedReply = storedPosting;
export const switchBody = z.object({ enabled: z.boolean() }).strict();
export const switchReply = z.object({ enabled: z.boolean() });

export const makeItemsBody = z
  .object({
    connectionId: z.string().min(1).max(64),
    table: name,
    /** The column that names each row. */
    label: name,
    limit: z.number().int().min(1).max(500).optional(),
    /** The key the last call stopped at: the next one starts after it. */
    after: z.string().max(400).optional(),
  })
  .strict();
export const makeItemsReply = z.object({
  made: z.number().int(),
  /** Rows the ledger had already. */
  skipped: z.number().int(),
  /** Rows that could not be taken, each with its reason (the first twenty: then the call answers). */
  refused: z.array(z.object({ row: z.string(), reason: z.string() })),
  more: z.boolean(),
  /** Where the next call starts (`after`), while there is more. */
  next: z.string().optional(),
});

/** One row whose posting produced nothing, asked for again. `table`: as the receipts name it (`app:table`, or the add-on's own `add-on:table`). */
export const againBody = z.object({ connectionId: z.string().min(1).max(64), table: name, row: z.string().min(1).max(200), posting: key }).strict();
/**
 * `made`: it wrote rows now. `nothing`: it was worked out again and still
 * wrote none. `not-due`: there is nothing to work out (it wrote its rows
 * before, was given back, or never stood where its rule takes).
 * `refused`: the add-on said no, or cannot be asked now.
 */
export const againReply = z.object({ state: z.enum(['made', 'nothing', 'not-due', 'refused']), rows: z.number().int(), reason: z.string().optional() });
/** Whose count of wrong proofs is lifted: the action that asks, and the inputs that say who (as its `proof.of` names them). */
export const liftProofsBody = z
  .object({
    connectionId: z.string().min(1).max(64),
    action: key,
    person: z.record(name, z.union([z.string().max(400), z.number()])).refine((person) => Object.keys(person).length >= 1 && Object.keys(person).length <= 3, { message: 'name one person by 1 to 3 of the inputs' }),
  })
  .strict();
export const liftProofsReply = z.object({ /** Whether anything was counted for them. */ lifted: z.boolean() });

export const catchUpBody = z
  .object({
    connectionId: z.string().min(1).max(64),
    limit: z.number().int().min(1).max(200).optional(),
    /** The receipt the last call stopped at: the next one starts after it, past whatever could not be worked out. */
    after: z.string().max(64).optional(),
    /** Only these: asked for by name, also one that a count since may have in it. */
    receipts: z.array(z.string().min(1).max(64)).min(1).max(200).optional(),
  })
  .strict();
/** Receipts nobody is to work out any more: nothing is written for their rows. */
export const closeBody = z.object({ connectionId: z.string().min(1).max(64), receipts: z.array(z.string().min(1).max(64)).min(1).max(200) }).strict();
export const closeReply = z.object({ closed: z.number().int(), left: z.number().int() });
export const catchUpReply = z.object({ planned: z.number().int(), refused: z.array(z.object({ receipt: z.string(), reason: z.string() })), left: z.number().int(), next: z.string().optional() });

/** What was kept without the add-on's answer and waits for it still, by ledger (`ledgers/catch-up.ts`). */
export const waitingReply = z.object({
  ledgers: z.array(
    z.object({
      addOn: z.string(),
      ledger: z.string(),
      waiting: z.number().int(),
      /** The oldest first, fifty at most. */
      rows: z.array(
        z.object({
          /** What it is asked for, or closed, by. */
          receipt: z.string(),
          table: z.string(),
          /** Its key: only for somebody who reads every row of the table. */
          row: z.string().optional(),
          phase: z.string(),
          since: z.string().nullable(),
          tries: z.number().int(),
          /** When Adminium asks again by itself; null while it has not asked yet, and for one left to an operator. */
          next: z.string().nullable(),
          /** Adminium does not ask again by itself: somebody has to. */
          left: z.boolean(),
          /** It may be closed as it is: Adminium does not ask for it now. */
          closes: z.boolean(),
          reason: z.string().nullable(),
        }),
      ),
    }),
  ),
});

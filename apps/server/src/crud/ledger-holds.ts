// SPDX-License-Identifier: MIT
/**
 * WHAT AN ADD-ON THAT CANNOT BE ASKED HAS ON A ROW — pure.
 *
 * An add-on may be switched off for the app, half way through an update, or
 * without its files. Until it answers again a change to a row is refused for
 * its sake only where it has something of its own on that very row: the stop
 * a parcel was given, the place a member has in a group. Such a thing follows
 * the row (`onChange: 'repost'`), and nobody but the add-on can move it. A
 * row it never touched is saved as if the add-on were not there.
 *
 * Judged on the receipts, read under the row's own lock: a row that is handed
 * over by another save at the same moment is seen by whichever comes second.
 */
import type { LedgerAction } from '@adminium/manifest';

import type { Receipt } from './ledger-receipts.js';
import { roundOf } from './ledger-receipts.js';

/**
 * What a change of such a row does:
 *
 *  - `holds`: the add-on has something on the row, and this would leave it
 *    behind. Refused, by name and with what to do;
 *  - `leave`: nothing is given back and nothing is posted. The add-on has
 *    nothing here — or only a receipt that waits for its answer, which is
 *    worked out later on the row as it is then, this change included;
 *  - `go`: what happens is what always happens at this point: a receipt that
 *    waits is closed when the row leaves its rule, and a row that comes under
 *    its rule by this change is something new.
 */
export type HeldBack = 'holds' | 'leave' | 'go';

export interface HeldBackInput {
  posting: string;
  repost: 'back' | 'again';
  /** The row goes on standing where its rule posts. */
  goesOn: boolean;
  /** It stood there before the change too, and its rule took it. */
  stood: boolean;
  /** The row's own line in the receipts, `''` for a row that is its own source; null when the rule leaves the row out. */
  line: { key: string; ref: string } | null;
  /** Every receipt the add-on's ledger has of this row, whichever rule wrote it. */
  receipts: readonly Receipt[];
}

/** A receipt behind which the add-on wrote rows of its own. */
const wrote = (receipt: Receipt | null): boolean => receipt !== null && receipt.state === 'planned' && receipt.rows > 0;

/** Whether one rule's rounds for one line leave something of the add-on's standing: open, or given back and not yet worked out. */
function standsBy(receipts: readonly Receipt[], posting: string, line: string, lineTable: string): boolean {
  const round = roundOf(receipts, posting, line, lineTable);
  if (wrote(round.reserved) || wrote(round.posted)) return true;
  const mine = receipts.filter((receipt) => receipt.posting === posting && receipt.sourceLine === line && receipt.lineTable === lineTable);
  // Given back while nobody could be asked: what the add-on wrote stands until that is worked out.
  return mine.some((back) => back.phase === 'reverse' && back.state === 'unplanned' && mine.some((given) => given.round === back.round && given.phase !== 'reverse' && wrote(given)));
}

export function heldBack(input: HeldBackInput): HeldBack {
  const { posting, receipts, line } = input;
  if (line === null) return 'leave';
  if (standsBy(receipts, posting, line.key, line.ref)) return 'holds';
  if (!input.goesOn) return 'go';
  const round = roundOf(receipts, posting, line.key, line.ref);
  // Handed over, and still waiting for an answer: worked out on the row as it will be then.
  if (round.reserved?.state === 'unplanned' || round.posted?.state === 'unplanned') return 'leave';
  // Nothing by this rule, and something by another of the same add-on's (a stop the order has): this change is meant for it.
  if (receipts.some((other) => standsBy(receipts, other.posting, other.sourceLine, other.lineTable))) return 'holds';
  if (round.reserved !== null || round.posted !== null || input.stood) return 'leave';
  return 'go';
}

/**
 * The reads that find what an action takes from, back to the ones that start
 * at the row handed over (`input.what`, a `rowRef`): the add-on's own list of
 * which rows it keeps something for. Null when what is taken from is found
 * any other way, and nothing can be said without the add-on. A row that need
 * not be handed over (`rowRef?`) says nothing: without it something may be
 * taken all the same.
 */
export function listedBy(action: Pick<LedgerAction, 'inputs' | 'reads' | 'unavailable'>): string[] | null {
  const allow = action.unavailable?.allow;
  if (allow === undefined) return null;
  const reads = new Map(action.reads.map((read) => [read.as, read]));
  const starts = new Set<string>();
  const seen = new Set<string>();
  const walk = (as: string): boolean => {
    if (seen.has(as)) return true;
    seen.add(as);
    const read = reads.get(as);
    if (read === undefined || read.by.length === 0) return false;
    for (const by of read.by) {
      for (const from of typeof by.from === 'string' ? [by.from] : by.from) {
        const [head = '', name = ''] = from.split('.');
        if (head === 'input') {
          if (action.inputs[name] !== 'rowRef') return false;
          starts.add(as);
        } else if (!walk(head)) return false;
      }
    }
    return true;
  };
  return walk(allow.read) && starts.size > 0 ? [...starts] : null;
}

/** Whether the add-on keeps nothing for what a row hands over, by its own list: it would take nothing, asked or not. */
export function keepsNothingFor(action: Pick<LedgerAction, 'inputs' | 'reads' | 'unavailable'>, reads: Readonly<Record<string, readonly unknown[]>>): boolean {
  const lists = listedBy(action);
  return lists !== null && lists.every((as) => (reads[as] ?? []).length === 0);
}

/** Why a row is not saved for the sake of an add-on that cannot be asked, and what to do about it. */
export type HoldsCause = 'off' | 'away' | 'unread';

/** In plain words, by the add-on's name. The dashboard says it in the reader's own language, from the same details. */
export function holdsWords(name: string, cause: HoldsCause): string {
  const has = `The add-on “${name}” has something of its own on this row`;
  if (cause === 'off') return `${has} and is switched off here. Switch it on first, then save this again.`;
  const then = 'Studio → Add-ons says what it needs. Save this again after that.';
  if (cause === 'away') return `${has} and cannot be asked right now. ${then}`;
  return `Nobody can tell right now whether the add-on “${name}” has something of its own on this row, so this was not saved. ${then}`;
}

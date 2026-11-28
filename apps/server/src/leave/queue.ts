// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT WAITS FOR ME. There is no second copy of who decides: an over-wide page
 * of open requests, then `decidersOf` on each, until the page is full or 1,000
 * rows were looked at. The first page also counts for the badge.
 *
 * A sample person's request is never in it, for anyone: nothing can be decided
 * on the sample, so it would wait for ever.
 */
import { leaveCore as core } from '@adminium/manifest';
import { z } from 'zod';

import type { Row } from '../crud/mask.js';
import { dayOf, instantOf } from '../crud/states.js';
import { ValidationFailedError } from '../errors.js';
import { askedAtOf, mayOf, proposalAsked, proposalFor, readsAway, secondStepOf, showsType, whyOf } from './card.js';
import { deciderRequestOf, roleOf, type DoorFacts } from './door-facts.js';
import type { LeaveQueue, LeaveQueueLine } from './door-types.js';
import type { DeciderMarks, QueuePlace } from './rows.js';

/** How many rows one call looks at, whoever is asking. */
export const QUEUE_SCAN = 1000;
/** The badge stops counting here and reads "99+". */
export const QUEUE_BADGE_CAP = 100;
const SCAN_PAGE = 200;

const cursorShape = z.object({ at: z.string().max(64).nullable(), id: z.string().min(1).max(64) }).strict();

const writeCursor = (place: QueuePlace): string => Buffer.from(JSON.stringify(place)).toString('base64url');

function readCursor(cursor: string | undefined): QueuePlace {
  if (cursor === undefined) return { at: null, id: null };
  try {
    const place = cursorShape.parse(JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')));
    if (place.at !== null && Number.isNaN(Date.parse(place.at))) throw new Error('not a time');
    return place;
  } catch {
    throw new ValidationFailedError('That is not a place in this list.', { fields: { cursor: { code: 'invalid' } } });
  }
}

const placeOf = (row: Row): QueuePlace => {
  const at = instantOf(row['asked_at']);
  return { at: at === null ? null : new Date(at).toISOString(), id: String(row['id']) };
};

/** One request as a line, in the card's rules for who reads a type. Null: it is not this person's to decide now. */
function lineOf(door: DoorFacts, row: Row, signers: DeciderMarks, isSample: (employeeId: string) => boolean): Omit<LeaveQueueLine, 'proposal'> | null {
  if (door.me === null) return null;
  const held = deciderRequestOf(door, row, signers);
  if (held === null || isSample(held.person.id)) return null;
  const answer = core.decidersOf(held.request, held.facts);
  const why = whyOf(door, held.person, answer);
  if (why === null) return null;
  const as = roleOf(door, held.person, answer);
  if (as === null || as === 'person') return null;
  const at = instantOf(row['updated_at']);
  const shown = showsType(as, held.type, held.person, row);
  return {
    id: String(row['id']),
    as,
    status: readsAway(shown, held.type, String(row['status'])) ? 'away' : String(row['status']),
    step: row['step'] === null || row['step'] === undefined ? null : Number(row['step']),
    name: held.person.name,
    first_day: dayOf(row['first_day']),
    last_day: dayOf(row['last_day']),
    first_part: row['first_part'] === null || row['first_part'] === undefined ? null : String(row['first_part']),
    last_part: row['last_part'] === null || row['last_part'] === undefined ? null : String(row['last_part']),
    units: Number(row['units'] ?? 0),
    updated_at: at === null ? null : new Date(at).toISOString(),
    may: mayOf(door, as, row, answer, signers.get(String(row['id']))).may,
    askedAt: askedAtOf(row),
    why,
    ...(secondStepOf(door, row, held, why) ? { secondStep: true as const } : {}),
    ...(shown ? { type: { id: held.type.id, code: held.type.code } } : { label: 'Time off' as const }),
  };
}

export async function queueFor(door: DoorFacts, page: { cursor?: string | undefined; limit: number }): Promise<LeaveQueue> {
  const counting = page.cursor === undefined;
  let after = readCursor(page.cursor);
  const isSample = await door.samples();
  const data: { line: Omit<LeaveQueueLine, 'proposal'>; row: Row }[] = [];
  let lastShown: QueuePlace | null = null;
  let more = false;
  let matched = 0;
  let scanned = 0;
  let ended = false;
  const enough = (): boolean => more && (!counting || matched >= QUEUE_BADGE_CAP);
  while (scanned < QUEUE_SCAN && !enough()) {
    const rows = await door.kept.openRequests(door.target.table, after, Math.min(SCAN_PAGE, QUEUE_SCAN - scanned));
    if (rows.length === 0) {
      ended = true;
      break;
    }
    const signers = await door.kept.deciderMarks(rows.map((row) => String(row['id'])));
    for (const row of rows) {
      scanned += 1;
      after = placeOf(row);
      const line = lineOf(door, row, signers, isSample);
      if (line !== null) {
        matched += 1;
        if (data.length < page.limit) {
          data.push({ line, row });
          lastShown = after;
        } else {
          more = true;
        }
      }
      if (enough()) break;
    }
  }
  // Stopped by the scan with the page not full: the next call goes on from the last row looked at.
  const resume = more ? lastShown : !ended && scanned >= QUEUE_SCAN ? after : null;
  // A change waiting is said with its reason, read for the lines shown alone, to whoever may see the type.
  const shown: LeaveQueueLine[] = [];
  for (const { line, row } of data) {
    const proposal = proposalFor(await proposalAsked(door, row), line.type !== undefined);
    shown.push({ ...line, ...(proposal === undefined ? {} : { proposal }) });
  }
  return { data: shown, nextCursor: resume === null ? null : writeCursor(resume), ...(counting ? { badge: matched >= QUEUE_BADGE_CAP ? '99+' : String(matched) } : {}) };
}

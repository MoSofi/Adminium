// SPDX-License-Identifier: MIT
/**
 * SO MANY AN HOUR, SO MANY A DAY, FOR ONE SIGNED-IN PERSON (`perPerson`): the
 * posts, comments or reports a member makes through a sign-in. `anonymous`
 * counts strangers only, and `maxOpen` counts rows that are open now, so
 * neither stops one member filling a page.
 *
 *  - The person is their row in the app, never their session, device or
 *    address: a second sign-in shares the count.
 *  - Counted per table, so two entries that make the same rows share it, each
 *    holding its own number against it.
 *  - Charged first and counted with the charge, so requests sent together
 *    cannot pass between a count and a write; handed back when nothing was
 *    made. An hour and a day are the last 60 minutes and the last 24 hours.
 */
import { createHmac } from 'node:crypto';

import type { PublicChallengesRepo } from '@adminium/meta';

import { HOUR_MS } from './anonymous-caps.js';
import { DAY_MS } from './claim-code.js';
import type { PublicSessionContext } from './claim.js';

/** The markers' purpose: creates counted per signed-in person. */
export const PERSON_PURPOSE = 'person-create';

export interface PersonCaps {
  hour?: number | undefined;
  day?: number | undefined;
}

/** Where one person's creates of one table are counted: a keyed hash, never who they are. */
export function personSubject(key: Buffer, connectionId: string, table: string, person: { table: string; column: string; value: unknown }): string {
  return `person:${createHmac('sha256', key).update(JSON.stringify([connectionId, table, person.table, person.column, String(person.value)])).digest('hex')}`;
}

export interface PersonCharge {
  caps: PersonCaps;
  key: Buffer;
  keyId: string;
  connectionId: string;
  /** The table the row is made in. */
  table: string;
  ref: string;
  session: PublicSessionContext;
  /** The table the session's person is a row of. */
  people: string;
}

export type PersonCharged = { ok: true; release: () => Promise<void> } | { ok: false; per: 'hour' | 'day' };

/** Charge one create to the person who makes it; refused (and taken back) when their hour or day is full. */
export async function chargePerson(repo: Pick<PublicChallengesRepo, 'mark' | 'sentSince' | 'unmark'>, input: PersonCharge, now: number): Promise<PersonCharged> {
  const { caps, session } = input;
  const subject = personSubject(input.key, input.connectionId, input.table, { table: input.people, column: session.grant.column, value: session.grant.value });
  const id = await repo.mark({ keyId: input.keyId, ref: input.ref, sessionId: null, subject, purpose: PERSON_PURPOSE }, now);
  const release = async () => {
    await repo.unmark([id]);
  };
  // The day first: a person told to wait an hour is not then told to wait a day.
  for (const [per, limit, since] of [['day', caps.day, now - DAY_MS], ['hour', caps.hour, now - HOUR_MS]] as const) {
    if (limit !== undefined && (await repo.sentSince(subject, since, PERSON_PURPOSE)) > limit) {
      await release();
      return { ok: false, per };
    }
  }
  return { ok: true, release };
}

/** Whether a save loosens the limit: dropped or raised. */
export function personLoosened(before: PersonCaps | undefined, after: PersonCaps | undefined): boolean {
  return (['hour', 'day'] as const).some((per) => before?.[per] !== undefined && (after?.[per] === undefined || after[per]! > before[per]!));
}

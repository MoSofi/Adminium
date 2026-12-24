// SPDX-License-Identifier: MIT
/**
 * A WRITE OF AN ERASURE THAT LOST A RACE IS SENT AGAIN.
 *
 * An erasure writes to many rows other people are saving at that moment, and
 * a database may give one of two such writers up. It undoes that statement,
 * or the whole transaction it was in, so the same one sent again does what the
 * first would have: nothing is deleted or counted twice. Three more tries,
 * each after a little longer; then the refusal goes on (409, "try again").
 * After a wait for somebody's lock that ran out there is one more try only:
 * each may wait as long again, and a person is waiting for the answer.
 *
 * What is sent again is one statement on its own, one transaction whole, or a
 * step of the erasure that finds what its first try did and does the rest (a
 * membership's cancel, the texts, received mail, visits); such a step may
 * count less than was done, never more. Never the erasure from its start: it finds the person's rows
 * once, before it stops their memberships, so that the mail about the end of
 * a membership still goes out. A second search would find that mail and stop
 * it. A statement inside a transaction is never sent again by itself.
 */
import { retryLockRace } from '../crud/db-errors.js';

/** What was tried often enough already: a step that holds such tries of its own is not run again for it. */
const givenUp = new WeakSet<object>();

/**
 * Runs one statement, or one whole transaction, and again when the database
 * gave it up in a race. `db` is what a statement is sent on, where the caller
 * may hand in a transaction of its own: there it is sent once.
 */
export const again = async <T>(run: () => Promise<T>, db?: { isTransaction: boolean }): Promise<T> => {
  if (db?.isTransaction === true) return run();
  try {
    return await retryLockRace(run, { tries: 4, waits: 2, pauseMs: 150, stop: (error) => givenUp.has(error as object) });
  } catch (error) {
    if (typeof error === 'object' && error !== null) givenUp.add(error);
    throw error;
  }
};

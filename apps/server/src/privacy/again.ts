// SPDX-License-Identifier: MIT
/**
 * A WRITE OF AN ERASURE THAT LOST A RACE IS SENT AGAIN.
 *
 * An erasure writes to many rows other people are saving at that moment, and
 * a database may give one of two such writers up. It undoes that statement,
 * or the whole transaction it was in, so the same one sent again does what the
 * first would have: nothing is deleted or counted twice. Three more tries,
 * each after a little longer; then the refusal goes on (409, "try again").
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

/**
 * Runs one statement, or one whole transaction, and again when the database
 * gave it up in a race. `db` is what a statement is sent on, where the caller
 * may hand in a transaction of its own: there it is sent once.
 */
export const again = <T>(run: () => Promise<T>, db?: { isTransaction: boolean }): Promise<T> =>
  db?.isTransaction === true ? run() : retryLockRace(run, { tries: 4, pauseMs: 150 });

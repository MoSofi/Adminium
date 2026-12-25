// SPDX-License-Identifier: MIT
/**
 * WRONG PROOFS, COUNTED: an add-on's action may ask who a person is by
 * something typed (their address, the last digits of their mobile) and refuse
 * a save that gets it wrong. Such a refusal writes nothing, so nothing stood
 * in the way of trying the next value. The action says so with `proof`, and
 * each value tried is counted here:
 *
 *  - for each PERSON asked about, whoever asks: {@link PROOF_TRIES}.person in
 *    a day;
 *  - for each USER, whoever they ask about: {@link PROOF_TRIES}.user in an
 *    hour. A visitor counts by their address on the network.
 *
 * A value is counted BEFORE anything of the person is read, and taken off
 * again only when the add-on's answer says of it that it was RIGHT
 * (`proofs`), whether or not the save is then refused for something else. An
 * answer that says nothing of it (the call asked for no proof) leaves it
 * counted. So saves that arrive together are held to the count as surely as
 * one after another, and once it is spent the right value is refused like any
 * other: nothing is learnt from it. A value tried again counts once, for it tells nobody anything new; that
 * is also why a save that looks twice (before its locks and under them, or
 * started again) counts as one.
 *
 * Customers and staff are counted apart, so nobody outside can use up the
 * tries staff have for a person. Staff who read the person's details anyway
 * are asked for no proof and counted for none (`proof-people.ts`), and lift
 * the count for their colleagues ({@link ProofTries.lift}). Kept in this process's memory, as the public
 * API's counts of codes are: values as keyed hashes, gone with the process.
 */
import { createHmac, randomBytes } from 'node:crypto';

import { linkInputTable, type LedgerAction } from '@adminium/manifest';

const HOUR = 3_600_000;

/** How many wrong proofs are taken: for one person, and from one user. */
export const PROOF_TRIES = { person: { max: 10, windowMs: 24 * HOUR }, user: { max: 20, windowMs: HOUR } } as const;
/** The most people and users held at once; the one least lately tried is let go first. */
const COUNTERS_MAX = 20_000;

/** One line's try: who is asked about (each way they are named), who asks, and what was typed. */
export interface ProofTry {
  people: readonly string[];
  user: string | null;
  proof: string;
  /** The line it was typed on, which the add-on's answer names. */
  line?: string | undefined;
}

export interface ProofTries {
  /** Counts these tries, all or none: null once they are, or the seconds until the next one is taken. */
  take(tries: readonly ProofTry[]): number | null;
  /** The add-on said that these were right: they were no tries. */
  giveBack(tries: readonly ProofTry[]): void;
  /** Forgets what was tried on these people. True when something was counted. */
  lift(people: readonly string[]): boolean;
}

/** The same name for the same person, however it is typed: a database compares some letters as one. */
const personName = (value: string): string => value.normalize('NFKD').replace(/\p{M}/gu, '').trim().toLowerCase();
const typed = (value: unknown): string => (value === null || value === undefined || typeof value === 'object' ? '' : String(value).trim());

/** The names a line's person is counted under: one for each input that says who they are. */
export function proofPeopleOf(action: Pick<LedgerAction, 'inputs' | 'reads' | 'proof'>, inputs: Readonly<Record<string, unknown>>, about: { scope: readonly string[]; keyOf: (table: string) => string | undefined }): string[] {
  return (action.proof?.of ?? []).flatMap((input) => {
    const who = typed(inputs[input]);
    if (who === '') return [];
    const linked = action.inputs[input]?.startsWith('link') === true;
    const named = linked ? (linkInputTable(action, input, about.keyOf) ?? input) : input;
    return [[...about.scope, named, linked ? who.replace(/^0+(?=\d)/, '') : personName(who)].join('\u0001')];
  });
}

/**
 * What the lines of a call try: one for each line with something typed as its
 * proof. A person named by a link is the row of the table the link leads to,
 * so two actions that ask about the same row share its count.
 */
export function proofTriesOf(
  action: Pick<LedgerAction, 'inputs' | 'reads' | 'proof'>,
  lines: readonly Readonly<Record<string, unknown>>[],
  about: { scope: readonly string[]; keyOf: (table: string) => string | undefined; user: string | null },
): ProofTry[] {
  const { proof } = action;
  if (proof === undefined) return [];
  return lines.flatMap((inputs) => {
    const value = typed(inputs[proof.input]);
    if (value === '') return [];
    const people = proofPeopleOf(action, inputs, about);
    return [{ people, user: about.user === null ? null : [...about.scope, about.user].join('\u0001'), proof: value }];
  });
}

export function createProofTries(now: () => number = Date.now): ProofTries {
  const secret = randomBytes(32);
  /** Per counter, the values tried and when. */
  const counters = new Map<string, Map<string, number>>();
  const hashed = (text: string): string => createHmac('sha256', secret).update(text).digest('base64url');

  type Entry = { counter: string; value: string; max: number; windowMs: number };
  const entriesOf = (tries: readonly ProofTry[]): Entry[] =>
    tries.flatMap((one) => [
      ...one.people.map((person) => ({ counter: hashed(`person\u0000${person}`), value: hashed(`value\u0000${one.proof}`), ...PROOF_TRIES.person })),
      // Whom it was tried on is part of a user's try: the same digits on two people are two.
      ...(one.user === null ? [] : [{ counter: hashed(`user\u0000${one.user}`), value: hashed(`value\u0000${one.people.join('\u0001')}\u0000${one.proof}`), ...PROOF_TRIES.user }]),
    ]);

  /** A counter's values still inside its window. */
  const live = (entry: Entry): Map<string, number> => {
    const held = counters.get(entry.counter);
    if (held === undefined) return new Map();
    const from = now() - entry.windowMs;
    for (const [value, at] of held) if (at <= from) held.delete(value);
    return held;
  };

  return {
    lift: (people) => people.map((person) => counters.delete(hashed(`person\u0000${person}`))).some(Boolean),
    take(tries) {
      const entries = entriesOf(tries);
      const added = new Map<string, Set<string>>();
      let wait = 0;
      for (const entry of entries) {
        const held = live(entry);
        const more = added.get(entry.counter) ?? new Set<string>();
        if (!held.has(entry.value)) more.add(entry.value);
        added.set(entry.counter, more);
        // (A value counted already goes on: this same save looking again, or one known to be wrong.)
        if (more.size > 0 && held.size + more.size > entry.max) wait = Math.max(wait, held.size === 0 ? entry.windowMs : Math.min(...held.values()) + entry.windowMs - now());
      }
      if (wait > 0) return Math.max(1, Math.ceil(wait / 1000));
      for (const entry of entries) {
        const held = counters.get(entry.counter) ?? new Map<string, number>();
        if (!held.has(entry.value)) held.set(entry.value, now());
        // Last in the order: what has not been tried for longest goes first.
        counters.delete(entry.counter);
        counters.set(entry.counter, held);
      }
      while (counters.size > COUNTERS_MAX) counters.delete(counters.keys().next().value!);
      return null;
    },
    giveBack(tries) {
      for (const entry of entriesOf(tries)) {
        const held = counters.get(entry.counter);
        held?.delete(entry.value);
        if (held?.size === 0) counters.delete(entry.counter);
      }
    },
  };
}

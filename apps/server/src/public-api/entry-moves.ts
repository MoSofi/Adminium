// SPDX-License-Identifier: MIT
/**
 * THE ENTRIES OF A NEW VERSION, MATCHED WITH THE ONES THAT ARE HERE by what
 * they say.
 *
 * An endpoint is named after its table, how it is reached and, for a second
 * of the same, its place among them (`publicEntryRefs`). So one entry put in
 * front of two others gives both another name, and a list that now asks for a
 * stronger sign-in has another name too. Compared by name, each would be held
 * against its neighbour: the owner is asked about what did not change, and on
 * a server the entry that did not change waits for a yes.
 *
 * Here each entry of the new version finds the one it was: the same words
 * under any name first; then the one over the same rows; then one that shows
 * and takes at least as much, so that nothing new is opened. By its number
 * alone only where one is left on each side and their rows do not tell them
 * apart. Each time only where exactly one fits: in doubt none does, the new
 * entry asks like any new one, and the old one leaves its name to it. One
 * that waits already, beside the old one, never takes its place later.
 *
 * What the found one was called is then changed to the new name
 * (`moveEndpoints`), and nothing else: the keys keep exactly what they had.
 */
import { createHash } from 'node:crypto';

import { parseDefinition, printDefinition, type PublicEndpointDefinition } from './endpoint.js';

export interface StoredEntry {
  ref: string;
  owner: string;
  definition: PublicEndpointDefinition;
  /** The keys of its app that hold it, by purpose. */
  purposes: ReadonlySet<string>;
}
export interface WantedEntry {
  ref: string;
  owner: string;
  key: string;
  definition: PublicEndpointDefinition;
}
/**
 * What an endpoint is called now → what it is called next. `again` works them
 * out anew from what is stored by then: another server that starts with the
 * same version may have changed the names in between.
 */
export type EntryMoves = ReadonlyMap<string, string> & { readonly again?: () => Promise<ReadonlyMap<string, string>> };

/** Under these words, in a definition and in a key's document, stands the name of an endpoint. */
const NAMES_ONE: ReadonlySet<string> = new Set(['ref', 'identity_ref', 'identityRef']);

function renamed<T>(value: T, to: (ref: string) => string): T {
  if (Array.isArray(value)) return value.map((one) => renamed(one as unknown, to)) as T;
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(Object.entries(value).map(([word, one]) => [word, NAMES_ONE.has(word) && typeof one === 'string' ? to(one) : renamed(one as unknown, to)])) as T;
}

/** A definition with every endpoint it names, itself too, called as `moves` says. */
export function movedDefinition(definition: PublicEndpointDefinition, moves: EntryMoves): PublicEndpointDefinition {
  const own = definition.path.slice(1);
  return { ...renamed(definition, (ref) => moves.get(ref) ?? ref), path: `/${moves.get(own) ?? own}` };
}

/** The document a key serves, with the names changed the same way, in the order a document lists its entries. */
export function movedDocument(document: unknown, moves: EntryMoves): unknown {
  const next = renamed(document, (ref) => moves.get(ref) ?? ref) as { resources?: { ref: string }[] } | null;
  if (typeof next !== 'object' || next === null || !Array.isArray(next.resources)) return next;
  return { ...next, resources: [...next.resources].sort((a, b) => (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0)) };
}

/** The endpoints a definition is read or signed in through, by name. */
export function leansOn(definition: PublicEndpointDefinition): string[] {
  const out = new Set<string>();
  renamed(definition, (ref) => {
    out.add(ref);
    return ref;
  });
  return [...out];
}

/** Stored rows as they stand after the moves. */
export function movedRows<Row extends { ref: string; definition: string }>(rows: readonly Row[], moves: EntryMoves): Row[] {
  if (moves.size === 0) return [...rows];
  return rows.map((row) => {
    const parsed = parseDefinition(row.definition);
    if (!parsed.ok || ![row.ref, ...leansOn(parsed.definition)].some((ref) => moves.has(ref))) return row;
    return { ...row, ref: moves.get(row.ref) ?? row.ref, definition: printDefinition(movedDefinition(parsed.definition, moves)) };
  });
}

/** What an entry says, whatever its number and its neighbours' are. */
const plain = (definition: PublicEndpointDefinition): string => {
  const bare = (ref: string) => ref.replace(/_\d+$/, '');
  return printDefinition({ ...renamed(definition, bare), path: '/entry' });
};

/** Stands for what an entry says, short enough to be written beside another (`entry-marks.ts`). */
export const wordsOf = (one: { owner: string; key: string; definition: PublicEndpointDefinition }): string => shortHash([one.owner, one.key, plain(one.definition)]);
export const shortHash = (value: unknown): string => createHash('sha256').update(JSON.stringify(value)).digest('base64url').slice(0, 14);

/* What two entries are told apart by. */

type Says = PublicEndpointDefinition;
const bared = (value: unknown): string => JSON.stringify(renamed(value ?? null, (ref) => ref.replace(/_\d+$/, '')));
/** Whose rows: everybody's, or by which link. */
const sameWhose = (a: Says, b: Says) => bared([a.kind, a.claim?.ref, a.claim?.column, a.visible_with]) === bared([b.kind, b.claim?.ref, b.claim?.column, b.visible_with]);
const conditions = (one: Says) => one.filters.map((filter) => JSON.stringify(filter)).sort();
/** The same rows: the same people's, under the same conditions. */
const sameRows = (a: Says, b: Says) => sameWhose(a, b) && conditions(a).join() === conditions(b).join();
/** One condition lets through all that another does. */
const lets = (wide: Says['filters'][number], tight: Says['filters'][number]): boolean => {
  if (JSON.stringify(wide) === JSON.stringify(tight)) return true;
  const values = (one: Says['filters'][number]): unknown[] | null => ('value' in one && one.op === 'eq' ? [one.value] : 'value' in one && one.op === 'in' && Array.isArray(one.value) ? one.value : null);
  const [all, some] = [values(wide), values(tight)];
  return wide.column === tight.column && all !== null && some !== null && some.every((value) => all.includes(value));
};
const reaches = (wide: Says, tight: Says): boolean => wide.filters.every((filter) => tight.filters.some((other) => lets(filter, other)));
/** Neither has rows the other rules out: one list, held to more or to less. `done` and `new` are two. */
export const rowsAgree = (a: Says, b: Says): boolean => reaches(a, b) || reaches(b, a);
const within = (a: readonly string[], b: readonly string[]) => a.every((one) => b.includes(one));
const grown = (a: readonly string[], b: readonly string[]) => within(a, b) || within(b, a);
/** One shows and takes what the other does, and more or not. */
const sameColumns = (a: Says, b: Says) => grown(a.select, b.select) && grown(a.writable ?? [], b.writable ?? []);
const sameMethods = (a: Says, b: Says) => [...a.methods].sort().join() === [...b.methods].sort().join();

/** Those of two lists that fit each other and nobody else. */
export function onlyPairs<A, B>(ones: Iterable<A>, others: Iterable<B>, fits: (one: A, other: B) => boolean): [A, B][] {
  const [left, right] = [[...ones], [...others]];
  return left.flatMap((one): [A, B][] => {
    const found = right.filter((other) => fits(one, other));
    return found.length === 1 && left.filter((rival) => fits(rival, found[0]!)).length === 1 ? [[one, found[0]!]] : [];
  });
}

/**
 * Of entries a version has no more and entries it adds under other names,
 * which new one takes the place of which old one: over the same rows, or the
 * only one on each side. `beside` says which may be compared at all.
 */
export function takesPlaceOf<A extends { definition: Says }, B extends { definition: Says }>(gone: readonly A[], added: readonly B[], beside: (one: A, other: B) => boolean): Map<A, B> {
  const out = new Map<A, B>();
  const under = (one: A, other: B) => conditions(one.definition).join() === conditions(other.definition).join();
  const passes: ((one: A, other: B) => boolean)[] = [(one, other) => under(one, other) && sameColumns(one.definition, other.definition), under, () => true];
  const [left, open] = [new Set(gone), new Set(added)];
  for (const [i, test] of passes.entries()) {
    for (const [one, other] of onlyPairs(left, open, (a, b) => beside(a, b) && test(a, b))) {
      // Told apart by their rows: another list, whatever is left.
      if (i === passes.length - 1 && !rowsAgree(one.definition, other.definition)) continue;
      left.delete(one);
      open.delete(other);
      out.set(one, other);
    }
  }
  return out;
}

/**
 * The names to change, so that each wanted entry stands under its own.
 * `narrower` answers whether an entry, compared with the one it would take
 * the place of, lets nobody see or do more. `reserved`: names somebody else
 * has here, which are never taken.
 */
export async function entryMoves(input: {
  stored: readonly StoredEntry[];
  wanted: readonly WantedEntry[];
  reserved: ReadonlySet<string>;
  /** Of the same owner, held by nobody's key: made way for, never matched. */
  idle: ReadonlySet<string>;
  /** What the idle ones say: a wanted entry that says the same waits already. */
  waiting?: readonly { owner: string; definition: PublicEndpointDefinition }[] | undefined;
  narrower: (one: WantedEntry, moves: EntryMoves) => Promise<boolean>;
}): Promise<Map<string, string>> {
  const left = new Set(input.stored);
  const open = new Set(input.wanted);
  const moves = new Map<string, string>();
  const fits = (one: WantedEntry, was: StoredEntry) => was.owner === one.owner && was.definition.source === one.definition.source && was.purposes.has(one.key);
  const pair = (one: WantedEntry, was: StoredEntry) => {
    open.delete(one);
    left.delete(was);
    if (was.ref !== one.ref) moves.set(was.ref, one.ref);
  };
  const words = new Map([...input.stored, ...input.wanted].map((one) => [one, plain(one.definition)]));
  for (const sameName of [true, false]) {
    for (const one of [...open]) {
      const was = [...left].find((other) => fits(one, other) && words.get(one) === words.get(other) && (!sameName || one.ref === other.ref));
      if (was !== undefined) pair(one, was);
    }
  }
  const waits = new Set((input.waiting ?? []).map((one) => `${one.owner} ${plain(one.definition)}`));
  const fresh = () => [...open].filter((one) => !waits.has(`${one.owner} ${words.get(one)!}`));
  const says: ((one: Says, was: Says) => boolean)[] = [
    (one, was) => sameRows(one, was) && sameMethods(one, was) && sameColumns(one, was),
    (one, was) => sameRows(one, was) && sameMethods(one, was),
    (one, was) => sameRows(one, was) && sameColumns(one, was),
    sameRows,
  ];
  const sameKind = (one: WantedEntry, was: StoredEntry) => fits(one, was) && one.ref.replace(/_\d+$/, '') === was.ref.replace(/_\d+$/, '');
  for (const test of says) for (const [one, was] of onlyPairs(fresh(), left, (a, b) => sameKind(a, b) && test(a.definition, b.definition))) pair(one, was);
  // One that showed and took at least as much: the same list, with a stronger sign-in say.
  const opensNothing = new Set<string>();
  for (const one of fresh()) {
    for (const was of [...left].filter((other) => fits(one, other))) {
      const then = one.ref === was.ref ? withRoom(new Map(moves), input) : withRoom(new Map([...moves, [was.ref, one.ref]]), input);
      if (one.ref !== was.ref && then.get(was.ref) !== one.ref) continue;
      if (await input.narrower(one, then)) opensNothing.add(`${one.ref} ${was.ref}`);
    }
  }
  for (const [one, was] of onlyPairs(fresh(), left, (a, b) => fits(a, b) && opensNothing.has(`${a.ref} ${b.ref}`))) pair(one, was);
  // By its number, where nothing else is left that it could be.
  for (const [one, was] of onlyPairs(fresh(), left, sameKind)) if (one.ref === was.ref && sameWhose(one.definition, was.definition) && rowsAgree(one.definition, was.definition)) pair(one, was);
  // Nobody's: it leaves its name to the new entry that has it, and is not taken for it.
  const own = new Set([...input.stored.map((one) => one.ref), ...input.idle]);
  const wanted = new Set(input.wanted.map((one) => one.ref));
  for (const was of left) {
    if (!wanted.has(was.ref) || moves.has(was.ref)) continue;
    const free = freeName(was.ref, new Set([...own, ...input.reserved, ...wanted, ...moves.values()]));
    if (free === undefined) return new Map();
    moves.set(was.ref, free);
  }
  return withRoom(moves, input);
}

/** Two endpoints never have one name: whoever stands where one goes makes way; somebody else's does not, and then every name stays. */
function withRoom(moves: Map<string, string>, { stored, wanted, reserved, idle }: Pick<Parameters<typeof entryMoves>[0], 'stored' | 'wanted' | 'reserved' | 'idle'>): Map<string, string> {
  const own = new Set([...stored.map((one) => one.ref), ...idle]);
  for (let again = true; again; ) {
    again = false;
    for (const [from, to] of [...moves]) {
      if (reserved.has(to.toLowerCase())) return new Map();
      if (from === to || !own.has(to) || moves.has(to)) continue;
      const free = freeName(to, new Set([...own, ...reserved, ...wanted.map((one) => one.ref), ...moves.values()]));
      if (free === undefined) return new Map();
      moves.set(to, free);
      again = true;
    }
  }
  return moves;
}

/** A name of the same kind that nobody has. */
export function freeName(ref: string, taken: ReadonlySet<string>): string | undefined {
  const base = ref.replace(/_\d+$/, '');
  for (let n = 2; n < 200; n += 1) {
    const name = `${base}_${String(n)}`;
    if (name.length > 64) return undefined;
    if (!taken.has(name) && !taken.has(name.toLowerCase())) return name;
  }
  return undefined;
}

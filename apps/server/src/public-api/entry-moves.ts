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
 * under any name first, then the one of its own name, then one that is there
 * no more and shows and takes at least as much. What that one was called is
 * then changed to the new name (`moveEndpoints`), and nothing else: the keys
 * keep exactly what they had.
 */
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
/** What an endpoint is called now → what it is called next. */
export type EntryMoves = ReadonlyMap<string, string>;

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
  narrower: (one: WantedEntry, moves: EntryMoves) => Promise<boolean>;
}): Promise<Map<string, string>> {
  const left = new Set(input.stored);
  const open = new Set(input.wanted);
  const moves = new Map<string, string>();
  const fits = (one: WantedEntry, was: StoredEntry) => was.owner === one.owner && was.definition.source === one.definition.source && was.purposes.has(one.key);
  const pair = (test: (one: WantedEntry, was: StoredEntry) => boolean) => {
    for (const one of [...open]) {
      const was = [...left].find((other) => fits(one, other) && test(one, other));
      if (was === undefined) continue;
      open.delete(one);
      left.delete(was);
      if (was.ref !== one.ref) moves.set(was.ref, one.ref);
    }
  };
  const words = new Map([...input.stored, ...input.wanted].map((one) => [one, plain(one.definition)]));
  const alike = (one: WantedEntry, was: StoredEntry) => words.get(one) === words.get(was);
  pair((one, was) => one.ref === was.ref && alike(one, was));
  pair(alike);
  pair((one, was) => one.ref === was.ref);
  // One of another name that is in the new version no more, and showed and took at least as much: the same list, with a stronger sign-in say.
  const wanted = new Set(input.wanted.map((one) => one.ref));
  for (const one of [...open]) {
    for (const was of [...left].filter((other) => fits(one, other) && !wanted.has(other.ref))) {
      const then = withRoom(new Map([...moves, [was.ref, one.ref]]), input);
      if (then.get(was.ref) !== one.ref || !(await input.narrower(one, then))) continue;
      open.delete(one);
      left.delete(was);
      moves.set(was.ref, one.ref);
      break;
    }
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

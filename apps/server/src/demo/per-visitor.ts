// SPDX-License-Identifier: MIT
/**
 * What the server remembers between requests, kept apart for each visitor of a
 * public demo.
 *
 * Every visitor's database is a copy of one template, so the same row, app,
 * connection and account have the SAME ids in all of them: a plain `Map` by
 * any of these would answer one visitor with another's data.
 *
 * WHICH ONE TO USE, for anything that outlives a request:
 *
 *  - It holds, or is worked out from, rows, settings, sessions, counts or
 *    messages: {@link VisitorMap}, {@link VisitorWeakMap} or
 *    {@link visitorCell}; {@link visitorOwn} for a part that remembers inside
 *    itself. When in doubt, too: that only costs a second read.
 *  - It holds setup alone (the schema, manifests, pages, roles), files of the
 *    package, or its key is random (a token): a plain `Map`. Setup is locked
 *    in a demo and the same in every copy.
 *
 * On any other server, and for work no visitor asked for, there is one store,
 * and these are a `Map`, a `WeakMap` and a variable. A visitor's go when their
 * copy does: the stores hang on the visitor, and nothing else holds them.
 */
import { currentVisitor, type Visitor } from './context.js';

/** One `T` for each visitor, made when it is first asked for, and one for everybody else. */
function perVisitor<T extends object>(make: () => T): () => T {
  const shared = make();
  const own = new WeakMap<Visitor, T>();
  return () => {
    const who = currentVisitor();
    if (who === undefined || who === null) return shared;
    let mine = own.get(who);
    if (mine === undefined) own.set(who, (mine = make()));
    return mine;
  };
}

/** A `Map` whose entries are the current visitor's. */
export class VisitorMap<K, V> implements Map<K, V> {
  readonly #of = perVisitor(() => new Map<K, V>());
  get size(): number {
    return this.#of().size;
  }
  get(key: K): V | undefined {
    return this.#of().get(key);
  }
  has(key: K): boolean {
    return this.#of().has(key);
  }
  set(key: K, value: V): this {
    this.#of().set(key, value);
    return this;
  }
  delete(key: K): boolean {
    return this.#of().delete(key);
  }
  clear(): void {
    this.#of().clear();
  }
  forEach(each: (value: V, key: K, map: Map<K, V>) => void, self?: unknown): void {
    this.#of().forEach((value, key) => each.call(self, value, key, this));
  }
  keys(): MapIterator<K> {
    return this.#of().keys();
  }
  values(): MapIterator<V> {
    return this.#of().values();
  }
  entries(): MapIterator<[K, V]> {
    return this.#of().entries();
  }
  [Symbol.iterator](): MapIterator<[K, V]> {
    return this.#of()[Symbol.iterator]();
  }
  get [Symbol.toStringTag](): string {
    return 'VisitorMap';
  }
}

/** A `WeakMap` whose entries are the current visitor's: every visitor shares one store handle, so a memo by it needs this. */
export class VisitorWeakMap<K extends WeakKey, V> {
  readonly #of = perVisitor(() => new WeakMap<K, V>());
  get(key: K): V | undefined {
    return this.#of().get(key);
  }
  has(key: K): boolean {
    return this.#of().has(key);
  }
  set(key: K, value: V): this {
    this.#of().set(key, value);
    return this;
  }
  delete(key: K): boolean {
    return this.#of().delete(key);
  }
}

/** A variable with a value for each visitor. */
export function visitorCell<T>(initial: () => T): { value: T } {
  const of = perVisitor(() => ({ value: initial() }));
  return {
    get value() {
      return of().value;
    },
    set value(next: T) {
      of().value = next;
    },
  };
}

/** A part that remembers what it did inside itself, one for each visitor: `make`'s, asked for through one object. */
export function visitorOwn<T extends object>(make: () => T): T {
  const of = perVisitor(make);
  return new Proxy({} as T, {
    get: (_none, name) => {
      const own = of();
      const part: unknown = Reflect.get(own, name);
      return typeof part === 'function' ? part.bind(own) : part;
    },
  });
}

// SPDX-License-Identifier: MIT
/**
 * Where a box that takes mentions asks who may be named. The host gives it
 * once (the dashboard: the people who sign in here, found by name); with
 * none, such a box is a plain text box.
 */
import { createContext, useContext, useEffect, useSyncExternalStore } from 'react';

import type { MentionPerson } from './mentions.js';

export type PeopleSource = (query: string) => Promise<readonly MentionPerson[]>;

const PeopleSourceContext = createContext<PeopleSource | null>(null);

export const PeopleSourceProvider = PeopleSourceContext.Provider;

export function usePeopleSource(): PeopleSource | null {
  return useContext(PeopleSourceContext);
}

/** The names behind ids a page holds, asked for together and kept: a list of fifty rows costs one question. */
export interface PersonNames {
  /** The name: undefined until it is known, null when nobody has this id. */
  get(id: string): string | null | undefined;
  /** Ask for a name not known yet. */
  want(id: string): void;
  subscribe(listener: () => void): () => void;
}

/** The most ids one question names. */
const NAMES_AT_ONCE = 100;

export function createPersonNames(load: (ids: string[]) => Promise<readonly { id: string; name: string }[]>): PersonNames {
  const names = new Map<string, string | null>();
  const asked = new Set<string>();
  const listeners = new Set<() => void>();
  let waiting: string[] = [];
  const ask = (ids: string[]): void => {
    void load(ids).then(
      (found) => {
        for (const id of ids) names.set(id, null);
        for (const person of found) names.set(person.id, person.name);
        for (const listener of listeners) listener();
      },
      // Not answered: the id stays on screen, and the next list that shows it asks again.
      () => ids.forEach((id) => asked.delete(id)),
    );
  };
  return {
    get: (id) => names.get(id),
    want: (id) => {
      if (id === '' || asked.has(id)) return;
      asked.add(id);
      waiting.push(id);
      if (waiting.length > 1) return;
      queueMicrotask(() => {
        const ids = waiting;
        waiting = [];
        for (let at = 0; at < ids.length; at += NAMES_AT_ONCE) ask(ids.slice(at, at + NAMES_AT_ONCE));
      });
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

const PersonNamesContext = createContext<PersonNames | null>(null);

export const PersonNamesProvider = PersonNamesContext.Provider;

/** The host's names, or null where it names nobody. */
export function usePersonNames(): PersonNames | null {
  return useContext(PersonNamesContext);
}

const NEVER = () => () => undefined;

/** The name of the person with this id; undefined while it is not known (or the host names nobody), null when nobody has it. */
export function usePersonName(id: string): string | null | undefined {
  const names = useContext(PersonNamesContext);
  const name = useSyncExternalStore(names?.subscribe ?? NEVER, () => names?.get(id));
  useEffect(() => {
    if (name === undefined) names?.want(id);
  }, [names, id, name]);
  return name;
}

// SPDX-License-Identifier: MIT
/**
 * WHOSE PAGE THIS IS. The host sets the add-on's key around a page of its
 * code (and around a slot fill of an add-on built on the data kit); the
 * kit's hooks read it to know whose tables a short name means. A module of
 * its own, so the host imports it without the kit.
 */
import type { OfflinePage } from '@adminium/app-kit/offline';
import { createContext, useContext } from 'react';

export const AddOnKeyContext = createContext<string | null>(null);

/** The add-on whose page is being drawn; a hook called anywhere else has no tables to name. */
export function useAddOnKey(): string {
  const key = useContext(AddOnKeyContext);
  if (key === null) throw new Error('The data kit\'s hooks are for an add-on\'s own page: this is not one.');
  return key;
}

/**
 * WHICH COPY. The same add-on may be installed once per database; the host
 * sets the install whose page this is (null: the key's only install). The
 * kit's reads are keyed by it, so one copy's tables are never shown for the
 * other's while the cache still holds them.
 */
export const AddOnInstallContext = createContext<string | null>(null);

export function useAddOnInstall(): string | null {
  return useContext(AddOnInstallContext);
}

/** An add-on's page kept on this phone while it is open (`offline/page.ts`). */
export interface AddOnPageKept {
  readonly offline: OfflinePage;
  /** The tables whose rows may be kept, by the add-on's own names. */
  readonly reads: readonly string[];
  readonly rows: number;
  /** Whose rows they are. */
  readonly person: string;
  /** Asks the worker now: the last save has gone, or the page was just opened. */
  look(): Promise<void>;
  /** Hears the signal and the clock until the answer is called. `told` hears, once, how many saves no page can send any more. */
  watch(told?: (saves: number) => void): () => void;
}

/** What keeps the page on this phone; null for a page that does not say `offline`, and where nothing may be kept. */
export const AddOnKeptContext = createContext<AddOnPageKept | null>(null);

export function useAddOnKept(): AddOnPageKept | null {
  return useContext(AddOnKeptContext);
}

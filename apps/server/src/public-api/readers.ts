// SPDX-License-Identifier: MIT
/**
 * WHICH ENTRIES READ A TABLE FOR WHOEVER ASKS.
 *
 * Several doors ask "may this person see that row" without reading it: the
 * class a sign-up names, the places left in it, the row a document prints.
 * Each looks for an entry of the key that reads the table, and an entry with
 * a condition of its own must be left out where the condition does not hold,
 * or the entry opens at those doors what it keeps at its own.
 *
 *  - rows for families (`family`): only for somebody a link that reaches joins
 *    to a guardian or a child now, in a session that proved its mailbox;
 *  - a screen's rows (`ofStaff`): never. They are the rows of whoever signed
 *    the screen in, and only the list and the one row hold them to it.
 *
 * One helper, so that a word added to an entry later has one place to be asked
 * in. What else a reader asks (a claim, a parent, a code) stays its door's.
 */
import type { PublicSessionContext } from './claim.js';
import { inAFamily, type LinkStore } from './guardians.js';
import type { CompiledResource, CompiledScope } from './scope.js';

/** Whether whoever asks belongs to a family now; asked once, however many entries want to know. */
export type FamilyAsk = () => Promise<boolean>;

/** The question for one session. A guardian acting for a child was found to follow them already. */
export function familyAsk(store: LinkStore, scope: Pick<CompiledScope, 'byRef'>, session: PublicSessionContext | null): FamilyAsk {
  let known: Promise<boolean> | null = null;
  const ask = async (): Promise<boolean> => {
    if (session === null || session.kind === 'token' || session.level !== 'verified') return false;
    if (session.guardian !== undefined) return true;
    const guardians = scope.byRef.get(session.grant.ref)?.guardians;
    return guardians !== undefined && (await inAFamily(store, guardians, session.grant.value));
  };
  return () => (known ??= ask());
}

/** The entries of `readers` that read for whoever asks. With no way to ask, nobody is a family. */
export async function readersFor<R extends Pick<CompiledResource, 'family' | 'ofStaff'>>(readers: readonly R[], family: FamilyAsk | undefined): Promise<R[]> {
  const open = readers.filter((reader) => reader.ofStaff !== true);
  if (!open.some((reader) => reader.family === true)) return open;
  return family !== undefined && (await family()) ? open : open.filter((reader) => reader.family !== true);
}

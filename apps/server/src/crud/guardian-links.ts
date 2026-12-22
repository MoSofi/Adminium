// SPDX-License-Identifier: MIT
/**
 * THE GUARDIAN LINKS' GUARD. A guardian link reaches a student only with
 * two proofs (`public-api/guardians.ts`), so every writer but the one that may
 * is kept from making them up:
 *
 *   - the guardian's proof (their mailbox) and the student's (their accept)
 *     are written only by Adminium's guardian doors. Emptying one is allowed
 *     to anyone who may change the row: it only takes reach away. So is the
 *     proof that a guardian added the child themself (`made`);
 *   - the office's proof (a check made outside the app) is a person's act on
 *     the staff side: the dashboard, a bulk edit, an undo or a state action.
 *     Never a person's file, an automation, a hook or the public door;
 *   - a link is put in its active state only with both proofs there and no
 *     end: by any writer, Adminium's doors included;
 *   - the guardian and the student a link joins are who its proofs were made
 *     for: once a link carries a proof or is active, no writer moves either
 *     side to another person. A move that also empties every proof and leaves
 *     the active state is a new invite, and may go through.
 *
 * An app's own sample and seed rows carry history and are the app's: not asked.
 * A removal is not asked: it only takes reach away.
 */
import { guardianLinkTables, type Guardians } from '@adminium/manifest';
import { appTablesRepo, type ManifestsRepo, type MetaDb } from '@adminium/meta';

import { ForbiddenError } from '../errors.js';
import { agreedBy } from '../public-api/guardians.js';
import type { HoldsSourceDoor, SourceDoorWrite } from './holds-source-door.js';
import type { Row } from './mask.js';
import { readInstant } from './moments.js';
import type { WriteContext } from './write-context.js';

const filled = (value: unknown): boolean => value !== null && value !== undefined && !(typeof value === 'string' && value.trim() === '');

/** An app's sample or seed rows: history the app brings, not a person's act. */
const history = (context: WriteContext): boolean => context.origin === 'import' && context.stamps !== 'left-out';

/** Who may write the office's proof: a person on the staff side, by hand. */
const OFFICE_WRITERS = new Set(['dashboard', 'bulk', 'undo', 'action']);

function refuse(message: string, table: string, column: string): never {
  throw new ForbiddenError(message, 'FORBIDDEN', { reason: 'GUARDIAN_LINK_PROOF', table, columns: [column] });
}

/**
 * Whether a link is an invitation that has run out (`guardians.expires`): not active, and its end has passed. Proved,
 * accepted or confirmed by nobody then; a link already active keeps reaching.
 */
export function invitationExpired(spec: { state: { column: string; active: string }; expires?: string | undefined }, row: Row, now: number): boolean {
  if (spec.expires === undefined || row[spec.state.column] === spec.state.active) return false;
  // Read as the engine reads every stored moment: a zone-less one on the server's own clock.
  const at = readInstant(row[spec.expires]);
  return at !== null && at.getTime() <= now;
}

/** Everything wrong with one row of a write to a link table. */
export function checkGuardianLink(spec: Guardians, table: string, context: WriteContext, values: Row, stored: Row | null | undefined): void {
  if (history(context)) return;
  const changes = (column: string) => Object.prototype.hasOwnProperty.call(values, column) && filled(values[column]) && String(values[column]) !== String(stored?.[column] ?? '');
  for (const column of [spec.proofs.guardian, spec.proofs.student, ...(spec.proofs.made === undefined ? [] : [spec.proofs.made])]) {
    if (changes(column) && context.guardianDoor !== true) refuse('A guardian link is proved by the guardian and the student themselves: nobody writes their proof for them.', table, column);
  }
  if (changes(spec.proofs.office) && !OFFICE_WRITERS.has(context.origin)) refuse('The office confirms a guardian link by hand, after its own check.', table, spec.proofs.office);
  // The row as it will be: what is written over what is stored.
  const after: Row = { ...(stored ?? {}), ...values };
  // An invitation that ran out is proved by nobody: the office invites again (a new end, or a new link).
  const proofs = Object.values(spec.proofs).filter((column) => column !== undefined);
  const proving = proofs.find((column) => changes(column));
  if (proving !== undefined && invitationExpired(spec, after, Date.now())) {
    throw new ForbiddenError('This invitation has ended: the school sends a new one.', 'FORBIDDEN', { reason: 'GUARDIAN_INVITATION_ENDED', table, columns: [proving] });
  }
  if (stored !== null && stored !== undefined) {
    // A proof belongs to the pair it was made for: kept on another pair, it would hand a student to a guardian nobody proved.
    const carriesProof = proofs.some((column) => filled(after[column])) || after[spec.state.column] === spec.state.active;
    for (const column of [spec.guardian, spec.student]) {
      if (changes(column) && carriesProof) refuse('A proved guardian link joins the guardian and the student who proved it: end it and invite the new pair instead.', table, column);
    }
  }
  const activating = Object.prototype.hasOwnProperty.call(values, spec.state.column) && after[spec.state.column] === spec.state.active && stored?.[spec.state.column] !== spec.state.active;
  const creatingActive = (stored === null || stored === undefined) && after[spec.state.column] === spec.state.active;
  if (activating || creatingActive) {
    const proved = filled(after[spec.proofs.guardian]) && agreedBy(spec).some((column) => filled(after[column]));
    const ended = spec.ended !== undefined && filled(after[spec.ended]);
    if (!proved || ended) refuse('A guardian link is active only once the guardian proved their mailbox and the student accepted, or the office checked.', table, spec.state.column);
  }
}

/** The guard as a door the write service asks beside the holds source door. */
export function createGuardianLinkGuard(deps: { meta: MetaDb; manifests: Pick<ManifestsRepo, 'findById'> }): HoldsSourceDoor {
  // A stored manifest never changes under its id: its link tables are worked out once.
  const linksOf = new Map<string, Promise<Map<string, { identity: string; guardians: Guardians }>>>();
  const links = (manifestId: string) => {
    let found = linksOf.get(manifestId);
    if (found === undefined) {
      found = deps.manifests.findById(manifestId).then((installed) => guardianLinkTables(((installed?.document as { publicAccess?: unknown[] } | undefined)?.publicAccess ?? []) as Parameters<typeof guardianLinkTables>[0]));
      found.catch(() => linksOf.delete(manifestId));
      linksOf.set(manifestId, found);
    }
    return found;
  };
  return async (target, context, write: SourceDoorWrite) => {
    if (write.action === 'delete' || history(context)) return;
    const name = target.table.id.slice(target.table.id.lastIndexOf('.') + 1);
    const record = (await appTablesRepo(deps.meta).forConnection(target.connectionId)).find((one) => one.role === 'app' && one.state !== 'dropped' && one.tableName === name);
    if (record === undefined || record.manifestId === null) return;
    const spec = (await links(record.manifestId)).get(record.ref)?.guardians;
    if (spec === undefined) return;
    const rows = write.values ?? [];
    for (const [index, values] of rows.entries()) {
      // A change judged against the row as stored: the caller's, or read now for a single change that had none to hand.
      const stored = write.action === 'update' ? (write.stored?.[index] ?? (rows.length === 1 ? await write.load?.() : undefined)) : null;
      checkGuardianLink(spec, target.table.id, context, values, stored);
    }
  };
}

/** Both doors, one after the other: the write service asks one. */
export function bothDoors(first: HoldsSourceDoor, second: HoldsSourceDoor): HoldsSourceDoor {
  return async (target, context, write) => {
    await first(target, context, write);
    await second(target, context, write);
  };
}

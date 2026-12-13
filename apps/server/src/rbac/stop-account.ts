// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE ONE WAY AN ACCOUNT IS STOPPED.
 *
 * Suspending or removing somebody takes their API keys in one transaction with
 * the stop (`account-keys.ts`): no moment where the person is stopped and a key
 * of theirs still works, and no key revoked for a stop that did not happen.
 * Then what is open closes.
 *
 * It lives here, not on the users routes, because a route is not the only
 * thing that stops a person. A job has no request, so whoever calls says how
 * the audit entries are written.
 */
import { passwordResetsRepo, sessionsRepo, usersRepo, type AuditEntryInput, type MetaDb, type User } from '@adminium/meta';

import { accountKeyAuditEntries, revokeAccountKeys } from './account-keys.js';

/** An audit entry without its actor: the caller knows who is stopping this person. */
export type StopAuditEntry = Omit<AuditEntryInput, 'actorKind' | 'actorId' | 'actorLabel' | 'ip' | 'userAgent' | 'requestId'>;

export interface StopAccountDeps {
  meta: MetaDb;
  /** Ends the person's open sockets and streams; a server with no realtime has none. */
  closeConnections(userId: string): void;
  /** Writes one entry inside the transaction it is given. */
  audit(entry: StopAuditEntry, on: MetaDb): Promise<void>;
  /**
   * What is handed back once they are stopped: the desk tickets they were
   * working go back to their team. Never what fails the stop; it is done.
   */
  afterStop?: ((userId: string, at: number) => Promise<void>) | undefined;
}

export async function stopAccount(deps: StopAccountDeps, user: User, how: 'suspend' | 'delete', at: number): Promise<void> {
  const { meta } = deps;
  await meta.db.transaction().execute(async (trx) => {
    const inTransaction = { ...meta, db: trx };
    // First: a key being made for this person waits for the stop, and then sees it (`POST /api-keys`). SQLite has one writer.
    const held = trx.selectFrom('adminium_users').select('id').where('id', '=', user.id);
    await (meta.dialect === 'sqlite' ? held : held.forUpdate()).execute();
    const keys = await revokeAccountKeys(inTransaction, user.id, at);
    // What they could still use or hand on: their own reset links, invitations they issued, and connect links they made.
    const resets = passwordResetsRepo(inTransaction);
    await resets.retireFor([user.id], at);
    const invited = await trx
      .selectFrom('adminium_user_roles as granted')
      .innerJoin('adminium_users as person', 'person.id', 'granted.userId')
      .select('person.id')
      .where('granted.grantedBy', '=', user.id)
      .where('person.status', '=', 'invited')
      .execute();
    await resets.retireFor([...new Set(invited.map((person) => person.id))], at, 'invite');
    // …and the sign-in links they were handed for people already active: those people's accounts are not theirs to keep a way into.
    const handed = await trx.selectFrom('adminium_users').select('id').where('credentialIssuedBy', '=', user.id).execute();
    await resets.retireFor(handed.map((person) => person.id), at, 'issued');
    const links = await trx.selectFrom('adminium_connect_links').select('id').where('createdBy', '=', user.id).execute();
    if (links.length > 0) {
      const ids = links.map((link) => link.id);
      await trx.deleteFrom('adminium_oauth_flows').where('linkId', 'in', ids).execute();
      await trx.deleteFrom('adminium_connect_links').where('id', 'in', ids).execute();
    }
    if (how === 'delete') await trx.deleteFrom('adminium_users').where('id', '=', user.id).execute();
    else {
      await usersRepo(inTransaction).updateStatus(user.id, 'suspended', at);
      await sessionsRepo(inTransaction).revokeAllForUser(user.id, at);
    }
    // In the transaction: after a removal for good, this is all that says whose a key was.
    for (const entry of accountKeyAuditEntries(user, keys)) await deps.audit(entry, inTransaction);
  });
  deps.closeConnections(user.id);
  await deps.afterStop?.(user.id, at).catch(() => undefined);
}

/** The server's hand-back of a stopped person's work (`deskHandBack`), when it has one. */
export function handBackOf(app: object): StopAccountDeps['afterStop'] {
  const decorated = app as { deskHandBack?: (userId: string, at: number) => Promise<void> };
  return decorated.deskHandBack === undefined ? undefined : (userId, at) => decorated.deskHandBack!(userId, at);
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHO THE PEOPLE DOOR MAY TOUCH, AND WHAT IT MAY GIVE.
 *
 * HR invites and stops the app's ordinary staff through this door. It holds
 * `people:<grantKey>:manage`, and nothing on `/users` or `/roles`, so it does
 * not reuse their guards: those ask whether the caller's own grants cover the
 * target's, which is false for an HR person looking at an employee whose rows
 * are their own. The rule here is about the TARGET's roles instead:
 *
 *   - to issue a link, every role they hold is one the door itself gives;
 *   - to suspend, every role is one the door gives or one that follows the data.
 *
 * So HR cannot stop or become another HR person, a confidential holder, a
 * console account, or an employee of another install. An account holding no
 * role at all is refused too: it is a console account nobody has placed yet,
 * and a link to it would be waiting when somebody does.
 */
import { manifestsRepo, permissionsRepo, type InstalledManifest, type MetaDb, type Role, type User } from '@adminium/meta';
import type { FollowsFrom, InvitedByApp, StaffAccounts } from '@adminium/manifest';

import { ConflictError, ForbiddenError } from '../errors.js';
import { grantKeyOf, installRoleSlug } from '../installs/resolve.js';

export const ASK_ROLES_MANAGER = 'PEOPLE_ASK_ROLES_MANAGER';
export const ROLE_NOT_INVITABLE = 'ROLE_NOT_INVITABLE';

/** What one install's manifest says about its people, with its roles as this install named them. */
export interface PeopleDoor {
  install: InstalledManifest;
  grantKey: string;
  block: StaffAccounts;
  /** The slug of the role the door gives before a person's first day; null when the app has none. */
  beforeStart: string | null;
  /** The slug of the role the door gives from it. */
  fromStart: string;
  /** Slugs of the roles that follow the data. */
  follows: ReadonlySet<string>;
  /** Those roles, with the column each follows. */
  followRules: readonly { slug: string; rule: FollowsFrom }[];
}

interface DoorDocument {
  staffAccounts?: StaffAccounts;
  roles?: readonly { key: string; invitedByApp?: InvitedByApp; followsFrom?: FollowsFrom }[];
}

/** The door of this install, or null when the app declares no staff accounts. */
export function peopleDoorOf(install: InstalledManifest): PeopleDoor | null {
  const document = install.document as DoorDocument | null;
  const block = document?.staffAccounts;
  if (block === undefined) return null;
  const slug = (key: string): string => installRoleSlug(install.row.manifestKey, key, install.row.instanceSlug);
  const roles = document?.roles ?? [];
  const given = (when: InvitedByApp): string | null => {
    const role = roles.find((one) => one.invitedByApp === when);
    return role === undefined ? null : slug(role.key);
  };
  const fromStart = given('from-start');
  if (fromStart === null) return null;
  const followRules = roles.flatMap((role) => (role.followsFrom === undefined ? [] : [{ slug: slug(role.key), rule: role.followsFrom }]));
  return {
    install,
    grantKey: grantKeyOf(install.row),
    block,
    beforeStart: given('before-start'),
    fromStart,
    follows: new Set(followRules.map((one) => one.slug)),
    followRules,
  };
}

const refused = (): ForbiddenError => new ForbiddenError('Ask whoever manages roles here.', 'FORBIDDEN', { reason: ASK_ROLES_MANAGER });

/**
 * Run after the row was found within the caller's read reach, so a person they
 * cannot see is a 404 before anything here can say otherwise.
 */
/** A console role (Super Admin's among them) or a role another install gave: an account the door never reaches. */
export function holdsOtherRoles(held: readonly Role[], door: PeopleDoor): boolean {
  return held.some((role) => role.manifestId !== door.install.row.id);
}

export function assertDoorTarget(actorId: string | null, target: User, held: readonly Role[], door: PeopleDoor, mode: 'link' | 'suspend'): void {
  if (actorId === null || target.id === actorId) throw refused();
  if (target.status === 'sample') throw refused();
  if (held.length === 0) throw refused();
  const gives = new Set([door.fromStart, ...(door.beforeStart === null ? [] : [door.beforeStart])]);
  for (const role of held) {
    if (role.manifestId !== door.install.row.id) throw refused();
    if (gives.has(role.slug)) continue;
    if (mode === 'suspend' && door.follows.has(role.slug)) continue;
    throw refused();
  }
}

/**
 * The role as it is STORED, since the owner can edit the matrix after install:
 * a console grant added to Employee must not become something HR hands out.
 * Only this app's tables, pages and staff screens; no wildcard.
 */
export async function assertInvitable(meta: MetaDb, role: Role, door: PeopleDoor): Promise<void> {
  const notInvitable = (): ConflictError =>
    new ConflictError('This role holds more than the app\'s own screens, so it cannot be given here. Ask whoever manages roles.', 'CONFLICT', { reason: ROLE_NOT_INVITABLE, roleId: role.id });
  if (role.manifestId !== door.install.row.id || !role.screensOnly) throw notInvitable();
  for (const row of await permissionsRepo(meta).listForRole(role.id)) {
    if (row.resourceRef.includes('*')) throw notInvitable();
    if (row.resourceKind === 'table' || row.resourceKind === 'page') continue;
    if (row.resourceKind === 'app' && row.resourceRef === door.grantKey) continue;
    throw notInvitable();
  }
}

/**
 * A role that follows the data is never moved by hand: whoever a column names
 * holds it, and nobody else. Refused for a giving and for a taking away alike.
 */
export async function assertNotFollowing(meta: MetaDb, moved: readonly Role[]): Promise<void> {
  const manifests = manifestsRepo(meta, { encrypt: (value) => value, decrypt: (value) => value });
  for (const role of moved) {
    if (role.manifestId === null) continue;
    const install = await manifests.findById(role.manifestId);
    if (install === null) continue;
    const key = (install.document as DoorDocument | null)?.roles?.find((one) => one.followsFrom !== undefined && installRoleSlug(install.row.manifestKey, one.key, install.row.instanceSlug) === role.slug);
    if (key !== undefined) throw new ConflictError('This role follows the app\'s data, so it is not given or taken away by hand.', 'CONFLICT', { reason: 'ROLE_FOLLOWS_DATA', roleId: role.id });
  }
}

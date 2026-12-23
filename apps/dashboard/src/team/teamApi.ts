// SPDX-License-Identifier: MIT
/**
 * Team directory data layer over the `/api/v1/users` routes — the client half
 * of the v1 user-management blocker (a self-hosted Adminium could create
 * exactly one account and had no surface to create a second).
 *
 * THE INVITE LINK IS A ONE-TIME SECRET, structurally identical to the
 * plaintext key in `api-keys/apiKeysApi.ts`: `POST /users` mints an activation
 * token, returns it exactly once, and stores only its hash — nothing can
 * retrieve it again. So, exactly as there, it is deliberately NOT written into
 * the react-query cache: a cached secret is a secret that outlives its one
 * render and rides along with every devtools dump.
 *
 * THE SECOND CHANNEL IS OPTIONAL, NOT ABSENT. Mail delivery now exists
 * (`apps/server/src/email/`, configured through `PUT /settings/email`), so
 * `emailSent` is a real flag rather than a literal `false`: true when the
 * invite was queued for delivery, false when this install has no SMTP
 * configured. The link is returned EITHER WAY on purpose — an admin whose
 * relay silently drops the message still needs the fallback, and a link that
 * appears only when mail fails is one nobody can find in a hurry. If it is
 * lost the invite has to be deleted and re-issued. `TeamPage` renders it in a
 * copy banner for that reason, and gates the "email it" affordance behind
 * `emailSendGate` so an unconfigured install explains itself rather than
 * miming a send.
 *
 * SYNC NOTE: `UserDto` mirrors the Zod reply in
 * `apps/server/src/routes/users/schema.ts` (the copied-mirror convention from
 * `app/bootstrap.ts` — the dashboard does not import server types). Change
 * both together. `authUserView` in `routes/auth/schema.ts` is the same safe
 * projection plus `roleIds`; neither ever carries `passwordHash`,
 * `totpSecretEncrypted` or `recoveryCodes`.
 */
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import type { Tone } from '@adminium/ui';

import { api } from '../app/api.js';

/** `sample`: a person an app's sample data made. Listed and marked; never signs in, never edited by hand. */
export type UserStatus = 'active' | 'invited' | 'suspended' | 'sample';

/**
 * `invited` is NOT settable through PATCH — it is the invite route's outcome,
 * and only activation leaves it (mirrors `userPatchBody`).
 */
export type UserStatusPatch = 'active' | 'suspended';

/** Enough of a role to render a chip without holding `system:roles:manage`. */
export interface UserRoleRef {
  id: string;
  slug: string;
  name: string;
}

/** Public projection of `adminium_users` — never hashes or secrets. */
export interface UserDto {
  id: string;
  email: string;
  name: string;
  status: UserStatus;
  totpEnabled: boolean;
  lastLoginAt: number | null;
  createdAt: number;
  updatedAt: number;
  /**
   * Embedded, not ids: the list route joins them so the directory can render
   * role chips for a `system:users:manage` admin who cannot read `GET /roles`
   * at all. The role list is still fetched, but only for the pickers.
   */
  roles: UserRoleRef[];
  /** On a directory row: this person holds permissions the viewer does not, so their sign-in details are not the viewer's to change. */
  signInLocked?: boolean;
}

export interface UsersListReply {
  users: UserDto[];
  /** Pass back as `cursor` for the next page; `null` on the last page. */
  nextCursor: string | null;
  /** Whole-directory tallies — NOT page-scoped, so they survive paging. */
  counts: { active: number; invited: number; suspended: number; sample?: number };
}

/**
 * The activation half of a create/resend reply.
 *
 * `activationPath` is a PATH, not a URL: the server cannot know the origin a
 * self-host is reached on (reverse proxy, LAN address, tunnel), so it declines
 * to guess and the client joins it to the origin the admin is actually looking
 * at — which is by construction one that works. See {@link activationLink}.
 */
export interface UserInvite {
  token: string;
  /** Epoch ms, like every other instant in the API. */
  expiresAt: number;
  /** `/reset/<token>` — the dashboard path that consumes it. */
  activationPath: string;
}

export interface UserCreateBody {
  email: string;
  name: string;
  /**
   * OMITTED, not `[]`, when nothing is picked: sending any role additionally
   * requires `system:roles:manage`, and an admin who holds only
   * `system:users:manage` must still be able to invite someone.
   */
  roleIds?: string[];
}

/**
 * Both `POST /users` and `POST /users/:id/invite/resend` answer with this —
 * the resend mints a FRESH token rather than re-reading the old one, because
 * only its hash was ever stored.
 */
export interface UserInviteReply {
  user: UserDto;
  invite: UserInvite;
  /**
   * True when the invite was queued for delivery. False on an install with no
   * SMTP configured — `invite` is still populated in both cases.
   */
  emailSent: boolean;
}

export interface UserPatch {
  name?: string;
  email?: string;
  status?: UserStatusPatch;
}

export interface UserDeleteReply {
  ok: true;
  permanent: boolean;
  /** The suspended row; `null` when the row was hard-deleted. */
  user: UserDto | null;
}

/** The directory's filter bar, as one value so it can key the query. */
export interface UserFilters {
  q: string;
  /** `''` = any status. */
  status: UserStatus | '';
  /** `''` = any role. */
  roleId: string;
}

export const EMPTY_USER_FILTERS: UserFilters = { q: '', status: '', roleId: '' };

export const TEAM_USERS_KEY = ['team', 'users'] as const;

// --- request building (pure — unit-tested without a DOM) ---------------------

/**
 * `/api/v1/users?…` for one page of the directory.
 *
 * Empty filters are OMITTED rather than sent blank: `?q=` is a filter for the
 * empty string as far as a route schema is concerned, and the difference
 * between "no filter" and "filter that matches nothing" is the difference
 * between a full directory and an empty one.
 */
export function buildUsersPath(filters: UserFilters, cursor: string | null): string {
  const params = new URLSearchParams();
  const q = filters.q.trim();
  if (q !== '') params.set('q', q);
  if (filters.status !== '') params.set('status', filters.status);
  if (filters.roleId !== '') params.set('roleId', filters.roleId);
  if (cursor !== null && cursor !== '') params.set('cursor', cursor);
  const query = params.toString();
  return query === '' ? '/api/v1/users' : `/api/v1/users?${query}`;
}

/**
 * Origin + `activationPath` → the link the admin copies.
 *
 * Tolerant of both a leading slash and its absence, and of a trailing slash on
 * the origin, because a link that is silently wrong here is a teammate who
 * cannot sign in and an admin with no way to tell why.
 */
export function activationLink(origin: string, activationPath: string): string {
  const base = origin.replace(/\/+$/, '');
  const path = activationPath.startsWith('/') ? activationPath : `/${activationPath}`;
  return `${base}${path}`;
}

/** Status → pill tone. `invited` is not in the UI registry; the other two are. */
export function userStatusTone(status: UserStatus): Tone {
  switch (status) {
    case 'active':
      return 'pos';
    case 'invited':
      return 'warn';
    case 'suspended':
      return 'danger';
    case 'sample':
      return 'neutral';
  }
}

/**
 * `DELETE /users/:id`, and the flag that decides which act it is.
 *
 * Without `permanent`, the route SUSPENDS: the user's prefs, sessions and
 * reset tokens all CASCADE from `adminium_users` and `adminium_settings.
 * updated_by` goes NULL, so a row delete quietly erases history the audit log
 * then cannot explain. The screen therefore spends the flag deliberately — see
 * the note on `TeamPage`'s remove flow.
 */
export function userDeletePath(id: string, permanent: boolean, handTo?: string, endLinks = false): string {
  const query = [...(permanent ? ['permanent=true'] : []), ...(handTo === undefined || handTo === '' ? [] : [`handTo=${encodeURIComponent(handTo)}`]), ...(endLinks ? ['endLinks=true'] : [])];
  return query.length === 0 ? `/api/v1/users/${id}` : `/api/v1/users/${id}?${query.join('&')}`;
}

// --- instant formatting ------------------------------------------------------

/**
 * Intl formatters, memoized per BCP-47 tag.
 *
 * These live here because the dashboard has no shared date module and
 * `@adminium/widgets` does not re-export its own `formatStamp`/`formatSince`
 * from the package root (only the widget views are public). `audit/` and
 * `account/` import these rather than growing a third and fourth copy.
 */
const formatterCache = new Map<
  string,
  { dateTime: Intl.DateTimeFormat; relative: Intl.RelativeTimeFormat }
>();

function formatters(localeTag: string) {
  let cached = formatterCache.get(localeTag);
  if (cached === undefined) {
    cached = {
      dateTime: new Intl.DateTimeFormat(localeTag, { dateStyle: 'medium', timeStyle: 'short' }),
      relative: new Intl.RelativeTimeFormat(localeTag, { numeric: 'auto' }),
    };
    formatterCache.set(localeTag, cached);
  }
  return cached;
}

/** Absolute date + time. `null` in, `null` out — the caller renders the dash. */
export function formatStamp(epochMs: number | null, localeTag: string): string | null {
  if (epochMs === null || !Number.isFinite(epochMs)) return null;
  return formatters(localeTag).dateTime.format(new Date(epochMs));
}

const RELATIVE_UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600_000],
  ['month', 30 * 24 * 3600_000],
  ['day', 24 * 3600_000],
  ['hour', 3600_000],
  ['minute', 60_000],
];

/**
 * "3 hours ago" / "in 2 days" for last-seen and expiry stamps.
 *
 * Signed on purpose: an invite expiry is in the FUTURE and an invite that has
 * already lapsed is in the past, and the same readout has to tell those apart.
 * Anything under a minute falls through to `second`, which reads "now".
 */
export function formatSince(epochMs: number | null, localeTag: string, now: number): string | null {
  if (epochMs === null || !Number.isFinite(epochMs)) return null;
  const delta = epochMs - now;
  const { relative } = formatters(localeTag);
  for (const [unit, ms] of RELATIVE_UNITS) {
    if (Math.abs(delta) >= ms) return relative.format(Math.round(delta / ms), unit);
  }
  return relative.format(Math.round(delta / 1000), 'second');
}

// --- queries + mutations -----------------------------------------------------

/**
 * One keyset-paginated directory, filters included in the key so a filter
 * change is a new list rather than an append onto the old one.
 */
export function usersQuery(filters: UserFilters) {
  return infiniteQueryOptions({
    queryKey: [...TEAM_USERS_KEY, filters] as const,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => api.get<UsersListReply>(buildUsersPath(filters, pageParam)),
    getNextPageParam: (last: UsersListReply) => last.nextCursor,
  });
}

export function createUser(body: UserCreateBody): Promise<UserInviteReply> {
  return api.post<UserInviteReply>('/api/v1/users', body);
}

export function resendInvite(id: string): Promise<UserInviteReply> {
  return api.post<UserInviteReply>(`/api/v1/users/${id}/invite/resend`);
}

/**
 * The rest of the write half. These DO return the updated `UserDto`, but the
 * callers ignore it and invalidate {@link TEAM_USERS_KEY} instead: a page of a
 * keyset list cannot be patched in place correctly (a status change can move a
 * row out of the current filter), and a half-applied optimistic edit on a
 * permissions screen is exactly the wrong thing to show.
 */
export function patchUser(id: string, patch: UserPatch): Promise<UserDto> {
  return api.patch<UserDto>(`/api/v1/users/${id}`, patch);
}

/**
 * `handTo`: whom the rows that are this person's go to. The server hands them over itself, once every guard on the
 * account has passed and before the account changes: a hand-over made first, by a call of its own, could not be
 * taken back when the removal was then refused.
 * `endLinks`: the status page links they were handed end too, by the same call, once the account is closed.
 */
export function deleteUser(id: string, permanent: boolean, handTo?: string, endLinks = false): Promise<UserDeleteReply> {
  return api.delete<UserDeleteReply>(userDeletePath(id, permanent, handTo, endLinks));
}

export function setUserRoles(id: string, roleIds: readonly string[]): Promise<UserDto> {
  return api.put<UserDto>(`/api/v1/users/${id}/roles`, { roleIds: [...roleIds] });
}

// --- teams ---------------------------------------------------------------------

export interface TeamMemberDto {
  userId: string;
  name: string;
  email: string;
  status: UserStatus;
  /** A lead reaches the rows of everyone in the team, where a role is held to "their team's rows". */
  lead: boolean;
}

export interface TeamDto {
  id: string;
  name: string;
  members: TeamMemberDto[];
  createdAt: number;
  updatedAt: number;
}

export interface TeamsReply {
  teams: TeamDto[];
  /** The most people one person's reach holds; `over` names who leads more than that. */
  reachMax: number;
  over: { userId: string; name: string }[];
}

export const TEAMS_KEY = ['teams'] as const;

export function teamsQuery() {
  return queryOptions({ queryKey: TEAMS_KEY, queryFn: () => api.get<TeamsReply>('/api/v1/teams') });
}

export function createTeam(name: string): Promise<TeamDto> {
  return api.post<TeamDto>('/api/v1/teams', { name });
}

export function renameTeam(id: string, name: string): Promise<TeamDto> {
  return api.patch<TeamDto>(`/api/v1/teams/${id}`, { name });
}

export function deleteTeam(id: string): Promise<unknown> {
  return api.delete<unknown>(`/api/v1/teams/${id}`);
}

export function setTeamMember(teamId: string, userId: string, lead: boolean): Promise<TeamDto> {
  return api.put<TeamDto>(`/api/v1/teams/${teamId}/members/${userId}`, { lead });
}

export function removeTeamMember(teamId: string, userId: string): Promise<TeamDto> {
  return api.delete<TeamDto>(`/api/v1/teams/${teamId}/members/${userId}`);
}

// --- the rows that name a person -------------------------------------------------

export interface NamedRows {
  /** The rows that are the person's, by table and column: never a private table's. */
  named: { connectionId: string; connectionName: string; tableId: string; tableLabel: string; column: string; rows: number }[];
  /** Whether rows of a private table name the person: said, never counted. */
  private: boolean;
  /** Connections that could not be read: nothing is known of their rows. */
  unreadable: { connectionId: string; connectionName: string }[];
  /** Rows a hand-over would move. */
  total: number;
}

export function userRowsQuery(userId: string) {
  return queryOptions({
    queryKey: ['users', 'rows', userId] as const,
    // Asked afresh each time the dialog opens: a count from an hour ago is not what is about to be orphaned.
    staleTime: 0,
    gcTime: 0,
    queryFn: async (): Promise<NamedRows> => {
      // Read field by field: an answer that is not this route's (an older server) is "nothing known", never a crash.
      const reply = await api.get<Partial<NamedRows>>(`/api/v1/users/${userId}/rows`);
      return { named: reply.named ?? [], private: reply.private === true, unreadable: reply.unreadable ?? [], total: reply.total ?? 0 };
    },
  });
}

/**
 * A suspended person's rows, handed on afterwards (`POST /users/:id/rows/hand-over`). The server refuses it while the
 * person is still active: an active colleague's rows are theirs.
 */
export function handOverRows(userId: string, to: string): Promise<unknown> {
  return api.post<unknown>(`/api/v1/users/${userId}/rows/hand-over`, { to });
}

/** The named rows as a hand-over dialog lists them: one line per table, and whether a private table's rows stay behind. */
export function namedRowsByTable(rows: NamedRows): { moved: { label: string; rows: number }[]; kept: boolean } {
  const moved = new Map<string, { label: string; rows: number }>();
  for (const one of rows.named) {
    const key = `${one.connectionId}/${one.tableId}`;
    const held = moved.get(key) ?? { label: one.tableLabel, rows: 0 };
    held.rows += one.rows;
    moved.set(key, held);
  }
  return { moved: [...moved.values()].sort((a, b) => b.rows - a.rows || a.label.localeCompare(b.label)), kept: rows.private };
}


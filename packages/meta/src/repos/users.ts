// SPDX-License-Identifier: MIT
/**
 * usersRepo — adminium_users. Thin data access only:
 * password hashing happens in the server.
 */

import { sql, type ExpressionBuilder, type Selectable } from 'kysely';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import { NO_MAILBOX_DOMAIN } from '../sign-in-key.js';
import { recoveryCodesSchema, userStatusSchema, type UserStatus } from '../schema/json-payloads.js';
import type { AdminiumUsersTable, MetaDB } from '../schema/tables.js';
import { MetaValidationError, packJson, readBool, readJsonOrNull, writeBool } from './util.js';

export interface User {
  id: string;
  email: string;
  name: string;
  passwordHash: string | null;
  status: UserStatus;
  totpSecretEncrypted: string | null;
  totpEnabled: boolean;
  recoveryCodes: string[] | null;
  avatarFileId: string | null;
  lastLoginAt: number | null;
  /** The moment access ends by itself; from then on `status` reads `suspended`, whatever the row says. */
  accessEndsAt: number | null;
  /** Who last held a working sign-in link for this account, and when. */
  credentialIssuedBy: string | null;
  credentialIssuedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface CreateUserInput {
  email: string;
  name: string;
  passwordHash?: string | null;
  status?: UserStatus;
}

/** Profile columns an administrator may rewrite (`me` owns the self-serve path). */
export interface UpdateUserProfileInput {
  name?: string | undefined;
  email?: string | undefined;
}

/** Keyset anchor: the page returns rows strictly older than this pair. */
export interface UserListCursor {
  createdAt: number;
  id: string;
}

export interface ListUsersFilter {
  /** Case-insensitive substring over name + email. */
  q?: string | undefined;
  status?: UserStatus | undefined;
  /** Only users holding this role (`adminium_user_roles`). */
  roleId?: string | undefined;
  cursor?: UserListCursor | undefined;
  /** Page size; callers ask for one extra row to detect a next page. */
  limit?: number | undefined;
}

/** Lowercase + shape check — the same rule `create` has always applied. */
function normalizeEmail(input: string): string {
  const email = input.trim().toLowerCase();
  if (email.length === 0 || email.length > 320 || !email.includes('@')) {
    throw new MetaValidationError(`invalid email: ${JSON.stringify(input)}`);
  }
  return email;
}

/** Escape LIKE wildcards in the user-supplied search term. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * THE ONE END-OF-ACCESS RULE. An active account whose date has passed reads as
 * suspended, to everything that loads it, from that moment: no job has to run
 * first. Read through `Date` each time, so a test that walks the clock walks this.
 */
function effectiveStatus(row: Selectable<AdminiumUsersTable>): UserStatus {
  const stored = userStatusSchema.parse(row.status);
  return stored === 'active' && row.accessEndsAt != null && row.accessEndsAt <= Date.now() ? 'suspended' : stored;
}

/** The same rule for a query that filters by status, so a list agrees with the row it returns. */
function statusIn(eb: ExpressionBuilder<MetaDB, 'adminium_users'>, statuses: readonly UserStatus[], at: number) {
  const active = userStatusSchema.parse('active');
  const either = statuses.filter((status) => status !== 'active' && status !== 'suspended').map((status) => eb('status', '=', status));
  if (statuses.includes('active')) either.push(eb.and([eb('status', '=', active), eb.or([eb('accessEndsAt', 'is', null), eb('accessEndsAt', '>', at)])]));
  if (statuses.includes('suspended')) either.push(eb('status', '=', 'suspended'), eb.and([eb('status', '=', active), eb('accessEndsAt', '<=', at)]));
  return eb.or(either);
}

function mapUser(row: Selectable<AdminiumUsersTable>): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    passwordHash: row.passwordHash,
    status: effectiveStatus(row),
    totpSecretEncrypted: row.totpSecretEncrypted,
    totpEnabled: readBool(row.totpEnabled),
    recoveryCodes: readJsonOrNull<string[]>(row.recoveryCodes),
    avatarFileId: row.avatarFileId,
    lastLoginAt: row.lastLoginAt,
    // `?? null`: a store on an older wave (a migration's own test) has no such columns.
    accessEndsAt: row.accessEndsAt ?? null,
    credentialIssuedBy: row.credentialIssuedBy ?? null,
    credentialIssuedAt: row.credentialIssuedAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function usersRepo(meta: MetaDb) {
  const { db } = meta;
  return {
    async create(input: CreateUserInput, at: number = Date.now()): Promise<User> {
      const status = userStatusSchema.parse(input.status ?? 'active');
      const email = normalizeEmail(input.email);
      const row = {
        id: newId('usr'),
        email,
        name: input.name,
        passwordHash: input.passwordHash ?? null,
        status,
        totpSecretEncrypted: null,
        totpEnabled: writeBool(meta, false),
        recoveryCodes: null,
        avatarFileId: null,
        lastLoginAt: null,
        createdAt: at,
        updatedAt: at,
      };
      await db.insertInto('adminium_users').values(row).execute();
      return mapUser(row as Selectable<AdminiumUsersTable>);
    },

    async findByEmail(email: string): Promise<User | null> {
      const row = await db
        .selectFrom('adminium_users')
        .selectAll()
        .where('email', '=', email.trim().toLowerCase())
        .executeTakeFirst();
      return row ? mapUser(row) : null;
    },

    async findById(id: string): Promise<User | null> {
      const row = await db.selectFrom('adminium_users').selectAll().where('id', '=', id).executeTakeFirst();
      return row ? mapUser(row) : null;
    },

    /** The people with these ids, whatever their status, in no order; an id nobody has is left out. */
    async byIds(ids: readonly string[]): Promise<User[]> {
      if (ids.length === 0) return [];
      return (await db.selectFrom('adminium_users').selectAll().where('id', 'in', ids).execute()).map(mapUser);
    },

    /**
     * Directory page, newest first, keyset-paginated on `(createdAt, id)` —
     * the same anchor the audit list uses (ids are time-ordered ULIDs, so the
     * pair is a total order). `q` matches name or email; `email` is stored
     * lowercased, so only `name` needs the portable `lower()` wrapper.
     */
    /**
     * People by name, for a picker: those of the given statuses whose NAME
     * holds the text (never their address: a picker open to everybody does
     * not confirm one), first by name. The cut to `limit` is made by the
     * query, after the filter and in this order — a list cut first and
     * filtered afterwards loses the matches it did not happen to fetch.
     */
    async named(filter: { statuses: readonly User['status'][]; q?: string | undefined; limit: number }): Promise<User[]> {
      if (filter.statuses.length === 0) return [];
      const statuses = filter.statuses.map((status) => userStatusSchema.parse(status));
      const at = Date.now();
      let q = db.selectFrom('adminium_users').selectAll().where((eb) => statusIn(eb, statuses, at));
      const term = filter.q?.trim() ?? '';
      if (term.length > 0) q = q.where((eb) => eb(eb.fn<string>('lower', ['name']), 'like', `%${escapeLike(term.toLowerCase())}%`));
      const rows = await q.orderBy(sql`lower(name)`, 'asc').orderBy('id', 'asc').limit(Math.max(1, Math.min(filter.limit, 500))).execute();
      return rows.map(mapUser);
    },
    async list(filter: ListUsersFilter = {}): Promise<User[]> {
      let q = db.selectFrom('adminium_users').selectAll();
      if (filter.status !== undefined) {
        const status = userStatusSchema.parse(filter.status);
        const at = Date.now();
        q = q.where((eb) => statusIn(eb, [status], at));
      }
      const roleId = filter.roleId;
      if (roleId !== undefined) {
        q = q.where('id', 'in', (eb) =>
          eb.selectFrom('adminium_user_roles').select('userId').where('roleId', '=', roleId),
        );
      }
      const term = filter.q?.trim() ?? '';
      if (term.length > 0) {
        const needle = `%${escapeLike(term.toLowerCase())}%`;
        q = q.where((eb) =>
          eb.or([
            eb(eb.fn<string>('lower', ['name']), 'like', needle),
            eb('email', 'like', needle),
          ]),
        );
      }
      const cursor = filter.cursor;
      if (cursor !== undefined) {
        q = q.where((eb) =>
          eb.or([
            eb('createdAt', '<', cursor.createdAt),
            eb.and([eb('createdAt', '=', cursor.createdAt), eb('id', '<', cursor.id)]),
          ]),
        );
      }
      const rows = await q
        .orderBy('createdAt', 'desc')
        .orderBy('id', 'desc')
        .limit(filter.limit ?? 50)
        .execute();
      return rows.map(mapUser);
    },

    /** Name/email rewrite; uniqueness is the caller's check (409 vs 500). */
    async updateProfile(
      userId: string,
      patch: UpdateUserProfileInput,
      at: number = Date.now(),
    ): Promise<boolean> {
      const set: { name?: string; email?: string; updatedAt: number } = { updatedAt: at };
      if (patch.name !== undefined) set.name = patch.name;
      if (patch.email !== undefined) set.email = normalizeEmail(patch.email);
      const res = await db
        .updateTable('adminium_users')
        .set(set)
        .where('id', '=', userId)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    async updatePassword(userId: string, passwordHash: string, at: number = Date.now()): Promise<boolean> {
      const res = await db
        .updateTable('adminium_users')
        .set({ passwordHash, updatedAt: at })
        .where('id', '=', userId)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /**
     * An invitation taken up: the first password and `active` in one write, only
     * while the person is still invited, so it cannot undo a suspension that
     * landed while the password was being hashed.
     */
    async activateInvited(userId: string, passwordHash: string, at: number = Date.now()): Promise<boolean> {
      const res = await db
        .updateTable('adminium_users')
        .set({ passwordHash, status: userStatusSchema.parse('active'), updatedAt: at })
        .where('id', '=', userId)
        .where('status', '=', userStatusSchema.parse('invited'))
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /**
     * Setting `active` also empties the end date. On an account the date ended,
     * the row already says `active`, so without this nothing would change and
     * the person would stay locked out while the screen said reinstated.
     */
    async updateStatus(userId: string, status: UserStatus, at: number = Date.now()): Promise<boolean> {
      const next = userStatusSchema.parse(status);
      const res = await db
        .updateTable('adminium_users')
        .set({ status: next, updatedAt: at, ...(next === 'active' ? { accessEndsAt: null } : {}) })
        .where('id', '=', userId)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /** When this account's access ends by itself; `null` takes the date away. */
    async setAccessEnd(userId: string, endsAt: number | null, at: number = Date.now()): Promise<boolean> {
      const res = await db
        .updateTable('adminium_users')
        .set({ accessEndsAt: endsAt, updatedAt: at })
        .where('id', '=', userId)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /**
     * A stopped account taken up again by a rehire: back to `invited`, with
     * nothing of the person it was left to sign in with. Only while it is
     * stopped, by status or by its date, so it cannot wipe somebody active.
     */
    async resetForRehire(userId: string, at: number = Date.now()): Promise<boolean> {
      const active = userStatusSchema.parse('active');
      const res = await db
        .updateTable('adminium_users')
        .set({
          status: userStatusSchema.parse('invited'),
          passwordHash: null,
          totpSecretEncrypted: null,
          totpEnabled: writeBool(meta, false),
          recoveryCodes: null,
          accessEndsAt: null,
          credentialIssuedBy: null,
          credentialIssuedAt: null,
          updatedAt: at,
        })
        .where('id', '=', userId)
        .where((eb) => eb.or([eb('status', '=', userStatusSchema.parse('suspended')), eb.and([eb('status', '=', active), eb('accessEndsAt', '<=', at)])]))
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /** Somebody other than this account's holder was handed a working sign-in link for it. */
    async stampCredentialIssued(userId: string, by: string, at: number = Date.now()): Promise<boolean> {
      const res = await db
        .updateTable('adminium_users')
        .set({ credentialIssuedBy: by, credentialIssuedAt: at, updatedAt: at })
        .where('id', '=', userId)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    /**
     * Accounts whose date has passed and whose leaving is not finished, in id
     * order from after `afterId`. The date stays on the row until the leaving
     * run has done all of it, so a run that failed part way is picked up again.
     */
    async endedAccounts(at: number, limit: number, afterId?: string): Promise<User[]> {
      let q = db
        .selectFrom('adminium_users')
        .selectAll()
        .where('accessEndsAt', '<=', at)
        .where('status', '!=', userStatusSchema.parse('sample'));
      if (afterId !== undefined) q = q.where('id', '>', afterId);
      const rows = await q.orderBy('id', 'asc').limit(Math.max(1, limit)).execute();
      return rows.map(mapUser);
    },

    async setRecoveryCodes(userId: string, codes: string[] | null, at: number = Date.now()): Promise<boolean> {
      const value = codes === null ? null : packJson(recoveryCodesSchema.parse(codes));
      const res = await db
        .updateTable('adminium_users')
        .set({ recoveryCodes: value, updatedAt: at })
        .where('id', '=', userId)
        .executeTakeFirst();
      return Number(res.numUpdatedRows) === 1;
    },

    async recordLogin(userId: string, at: number = Date.now()): Promise<void> {
      await db
        .updateTable('adminium_users')
        .set({ lastLoginAt: at, updatedAt: at })
        .where('id', '=', userId)
        .execute();
    },

    /** Whether anybody here signs in with a name: the sign-in form then takes one. */
    async hasSignInNames(): Promise<boolean> {
      const row = await db.selectFrom('adminium_users').select('id').where('email', 'like', `%@${NO_MAILBOX_DOMAIN}`).limit(1).executeTakeFirst();
      return row !== undefined;
    },

    async count(): Promise<number> {
      const row = await db
        .selectFrom('adminium_users')
        .select(({ fn }) => fn.countAll<number>().as('n'))
        .executeTakeFirst();
      return Number(row?.n ?? 0);
    },

    /** Directory tab counts; every status key is present, zero-filled. */
    async countByStatus(): Promise<Record<UserStatus, number>> {
      const rows = await db
        .selectFrom('adminium_users')
        .select(['status', ({ fn }) => fn.countAll<number>().as('n')])
        .groupBy('status')
        .execute();
      const counts: Record<UserStatus, number> = { active: 0, invited: 0, suspended: 0, sample: 0 };
      for (const row of rows) {
        const parsed = userStatusSchema.safeParse(row.status);
        if (parsed.success) counts[parsed.data] = Number(row.n);
      }
      return counts;
    },
  };
}

export type UsersRepo = ReturnType<typeof usersRepo>;

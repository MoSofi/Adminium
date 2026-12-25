// SPDX-License-Identifier: MIT
/**
 * surfaceMembersRepo — adminium_surface_members (0157): the addresses invited
 * to a customer surface's group, per install. `isMember` is on the public
 * API's path (one read of the unique index per request of a group's surface).
 */
import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import { isDuplicateKeyError } from './util.js';

export interface SurfaceMember {
  id: string;
  installId: string;
  surface: string;
  addressHash: string;
  email: string;
  invitedBy: string | null;
  invitedAt: number;
}

export function surfaceMembersRepo(meta: MetaDb) {
  const { db } = meta;
  const mapped = (row: SurfaceMember): SurfaceMember => ({ ...row, invitedAt: Number(row.invitedAt) });
  return {
    /** A surface's members, newest first. */
    async list(installId: string, surface: string): Promise<SurfaceMember[]> {
      const rows = await db
        .selectFrom('adminium_surface_members')
        .selectAll()
        .where('installId', '=', installId)
        .where('surface', '=', surface)
        .orderBy('invitedAt', 'desc')
        .orderBy('id', 'desc')
        .execute();
      return rows.map((row) => mapped(row as SurfaceMember));
    },

    /** How many members each surface of an install has. */
    async counts(installId: string): Promise<Record<string, number>> {
      const rows = await db
        .selectFrom('adminium_surface_members')
        .select(['surface', (eb) => eb.fn.countAll<number | string>().as('n')])
        .where('installId', '=', installId)
        .groupBy('surface')
        .execute();
      return Object.fromEntries(rows.map((row) => [row.surface, Number(row.n)]));
    },

    async isMember(installId: string, surface: string, addressHash: string): Promise<boolean> {
      const row = await db
        .selectFrom('adminium_surface_members')
        .select('id')
        .where('installId', '=', installId)
        .where('surface', '=', surface)
        .where('addressHash', '=', addressHash)
        .executeTakeFirst();
      return row !== undefined;
    },

    /** Invite an address. Already invited: the row there is answered, unchanged. */
    async add(input: Omit<SurfaceMember, 'id' | 'invitedAt'>, at: number = Date.now()): Promise<{ member: SurfaceMember; created: boolean }> {
      const find = () =>
        db
          .selectFrom('adminium_surface_members')
          .selectAll()
          .where('installId', '=', input.installId)
          .where('surface', '=', input.surface)
          .where('addressHash', '=', input.addressHash)
          .executeTakeFirst();
      const there = await find();
      if (there !== undefined) return { member: mapped(there as SurfaceMember), created: false };
      const row: SurfaceMember = { id: newId('smb'), ...input, invitedAt: at };
      try {
        await db.insertInto('adminium_surface_members').values(row).execute();
      } catch (error) {
        // The same address invited twice at once: the first one stands.
        if (!isDuplicateKeyError(error)) throw error;
        const won = await find();
        if (won === undefined) throw error;
        return { member: mapped(won as SurfaceMember), created: false };
      }
      return { member: row, created: true };
    },

    /** Take one member off a surface's list. Whether it was there. */
    async remove(installId: string, surface: string, id: string): Promise<SurfaceMember | null> {
      const row = await db
        .selectFrom('adminium_surface_members')
        .selectAll()
        .where('id', '=', id)
        .where('installId', '=', installId)
        .where('surface', '=', surface)
        .executeTakeFirst();
      if (row === undefined) return null;
      await db.deleteFrom('adminium_surface_members').where('id', '=', id).execute();
      return mapped(row as SurfaceMember);
    },

    /** Every member of one surface, when the surface itself goes. */
    async removeSurface(installId: string, surface: string): Promise<number> {
      const res = await db.deleteFrom('adminium_surface_members').where('installId', '=', installId).where('surface', '=', surface).executeTakeFirst();
      return Number(res.numDeletedRows);
    },

    /** A privacy erase of an address: off every surface of every install (`until`: but for an invitation made after it). */
    async eraseAddress(addressHash: string, until?: number): Promise<number> {
      let gone = db.deleteFrom('adminium_surface_members').where('addressHash', '=', addressHash);
      if (until !== undefined) gone = gone.where('invitedAt', '<=', until);
      const res = await gone.executeTakeFirst();
      return Number(res.numDeletedRows);
    },

    /** Every invitation of one address (a privacy export). */
    async findByAddress(addressHash: string): Promise<SurfaceMember[]> {
      const rows = await db.selectFrom('adminium_surface_members').selectAll().where('addressHash', '=', addressHash).execute();
      return rows.map((row) => mapped(row as SurfaceMember));
    },
  };
}

export type SurfaceMembersRepo = ReturnType<typeof surfaceMembersRepo>;

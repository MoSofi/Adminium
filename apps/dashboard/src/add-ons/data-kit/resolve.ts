// SPDX-License-Identifier: MIT
/**
 * FROM A SHORT NAME TO A TABLE. A page names its add-on's tables as its
 * manifest does (`items`, `count_lines`) and the tables that hand it rows by
 * the name another manifest would use (`ordering:orders`). One read —
 * `GET /add-ons/:key/kit` — says where each is and what the signed-in reader
 * may do there; no hook takes a real table name or a connection.
 */
import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { api, installOptions } from '../../app/api.js';
import { useAddOnInstall, useAddOnKey } from './context.js';

export interface KitTable {
  id: string;
  can: { read: boolean; create: boolean; update: boolean; delete: boolean };
  unreadable: string[];
  states?: { column: string; moves: Record<string, string[]>; actions?: { id: string; kind: 'move' | 'set' | 'link' | 'child'; from: string[]; notBy?: string[]; by?: string }[] };
}

export interface KitReply {
  connectionId: string;
  tables: Record<string, KitTable>;
  /**
   * The tables of the owner's database that hand rows to the add-on (an
   * app's table whose rows link to the add-on's own is `via: 'link'`), and
   * (for a forms add-on, `via: 'forms'`) the tables its forms may become a row
   * of, which a page lists and never reads; and (for a lead source add-on,
   * `via: 'companies'`) the tables that hold companies.
   */
  hosts: {
    tableRef: string;
    id: string;
    label: string;
    via: 'posting' | 'adjust' | 'link' | 'forms' | 'companies';
    app?: string;
    columns?: { name: string; label: string; kind: string; required: boolean; link: boolean; values?: string[]; maxLength?: number }[];
    page?: string;
    sourceColumn?: string;
    /** A table opened to forms: the app's boxes for texts (from 0.3.76). */
    textBoxes?: { class: 'service' | 'marketing'; phone: string; column: string }[];
    /** A companies table (`via: 'companies'`, for a lead source add-on): the column each of a company's details goes in. */
    lead?: {
      number?: string;
      website?: string;
      phone?: string;
      address?: { lines?: string; town?: string; region?: string; postalCode?: string; country?: string };
      activity?: string;
      about?: string;
      owner?: string;
    };
  }[];
  has: Record<string, boolean>;
  /** Absent from a server older than this dashboard. */
  currency?: string | null;
  /** Absent from a server older than this dashboard, as the next one is. */
  timeZone?: string | null;
  /** Sent while the zone is only the server's own. */
  timeZoneGuessed?: boolean;
}

export const addOnKitQuery = (addOnKey: string, install: string | null = null) =>
  queryOptions({
    // The key's only install keeps the plain key; a copy adds its install, so two copies never share a read.
    queryKey: (install === null ? ['add-on-kit', addOnKey] : ['add-on-kit', addOnKey, install]) as readonly string[],
    // The copy named on the request itself: another copy's page drawn beside this one never stands in for it.
    queryFn: () => api.get<KitReply>(`/api/v1/add-ons/${encodeURIComponent(addOnKey)}/kit`, installOptions(install)),
    // A grant changed by an owner is felt within a minute, and at once after any refusal (the hooks refetch on a 403).
    staleTime: 60_000,
  });

export interface Kit {
  addOnKey: string;
  /** The copy whose page this is; null for the key's only install. */
  install: string | null;
  reply: KitReply;
}

/** The kit's one read for the add-on whose page this is. Suspends until it is in. */
export function useKit(): Kit {
  const addOnKey = useAddOnKey();
  const install = useAddOnInstall();
  const { data } = useSuspenseQuery(addOnKitQuery(addOnKey, install));
  // The same object while the read is the same: a hook that keys on it (`useRead`, `useAccess`) hands a page the
  // same value on every draw, so a page's effect keyed on that value runs once and not for ever.
  return useMemo(() => ({ addOnKey, install, reply: data }), [addOnKey, install, data]);
}

export interface ResolvedKitTable {
  connectionId: string;
  /** The table's id, as the data routes take it. */
  id: string;
  /** One of the add-on's own tables; absent for a table that hands it rows. */
  own: KitTable | null;
}

/** The table a page means; a name that is neither the add-on's nor one of its hosts is refused by name. */
export function resolveTable(kit: Kit, table: string): ResolvedKitTable {
  const own = Object.prototype.hasOwnProperty.call(kit.reply.tables, table) ? kit.reply.tables[table] : undefined;
  if (own !== undefined) return { connectionId: kit.reply.connectionId, id: own.id, own };
  // A table a form may become a row of is listed for the builder, never read from the add-on's page.
  const host = kit.reply.hosts.find((candidate) => candidate.tableRef === table && candidate.via !== 'forms');
  if (host !== undefined) return { connectionId: kit.reply.connectionId, id: host.id, own: null };
  throw new Error(`"${table}" is not a table of ${kit.addOnKey}: name one of its own (${Object.keys(kit.reply.tables).join(', ') || 'none here yet'}).`);
}

/** As {@link resolveTable}, for a write: a table that hands the add-on rows is read, never written from its page. */
export function resolveOwnTable(kit: Kit, table: string): ResolvedKitTable & { own: KitTable } {
  const resolved = resolveTable(kit, table);
  if (resolved.own === null) throw new Error(`"${table}" is not ${kit.addOnKey}'s own table: its page reads it and writes nothing there.`);
  return resolved as ResolvedKitTable & { own: KitTable };
}

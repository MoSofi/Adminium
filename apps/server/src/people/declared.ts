// SPDX-License-Identifier: MIT
/**
 * THE PEOPLE TABLES OF AN INSTALL, AS ITS OWNER LEFT THEM.
 *
 * An app declares which of its tables hold people (or companies) in its
 * manifest's `people` list: the address, the name, the consent column, the
 * copies of a person on other tables (see `@adminium/manifest` `people.ts`).
 * E-mail to contacts reads it for an audience, a person's data (find, export,
 * erase) for where a person is, the consent log for the column it mirrors.
 * This is the one place that turns those declarations into real tables:
 *
 *  - each installed app's entries, read from the manifest it stored, on the
 *    database it was installed on;
 *  - each table by its id in that database's snapshot (`public.crm_contacts`),
 *    through the app's own record of the table: a table the app no longer
 *    holds (uninstalled, dropped, left out with a part of the app) is not
 *    declared, and neither is a copy kept on one;
 *  - a column the database no longer has reads as none;
 *  - the owner's word last: a `table.people` override (the table's e-mail
 *    sheet) switches campaigns off for the table, or names another column
 *    for the address or the name. An override that names a column the table
 *    does not have, or one that holds no text, is not taken;
 *  - a companies table's `lead` word (the columns a company's number,
 *    website, phone, address, activity, about and owner go in), with the
 *    owner's word on it the same way: a text field taken only on a text
 *    column, the country only on a column exactly two wide, the owner only on
 *    a column the app declares as a staff member's.
 *
 * A pure read: nothing is written, nothing is served. The loader reads the
 * meta store once; `resolveDeclaredPeople` does the rest and is what the
 * tests drive.
 */
import { FIRST_WORD_OF_NAME, LINK_PATH, columnCopies, copyChain, isAddOnCopy, optOutMarkColumn, peopleSchema, type PeopleCopy, type PeopleEntry, type PeopleLead } from '@adminium/manifest';
import { appTablesRepo, manifestsRepo, overridesRepo, realTableOf, type AppTableRecord, type MetaDb, type SchemaOverride } from '@adminium/meta';

import { storedTableRef, type TableRefIndex } from '../apps/table-ref.js';
import { tableIdModelOf, tableIdOrNull } from '../installs/table-id.js';
import { resolvePosted, type PostedPeople, type PostedResolve } from '../ledgers/copies-by-receipt.js';

/** A column on another table that holds a copy of the person's address or name. */
export interface DeclaredCopy {
  /** The table's id in the snapshot. */
  table: string;
  /** The app's short name for it (an add-on's table: `<add-on>-<its short name>`, safe in a file name). */
  ref: string;
  column: string;
  holds: PeopleCopy['holds'];
  /** The copy table's link back to the person, when there is one. Null for a copy reached through its parents (`path`). */
  via: string | null;
  /**
   * A copy reached through its row's parents (`via: ["order_id",
   * "customer_id"]`): each link, with the table (by its id) it is a column
   * of, the copy's table first; the last link points at the person's table.
   * Its rows are theirs when the chain leads to one of their rows, and only
   * the chained copies of such a row are theirs.
   */
  path?: { table: string; column: string }[];
  /** Erased with the person even on a table the law keeps. */
  evenIfKept?: true;
  /**
   * The column keeps JSON (a design's words), as its manifest declares it or
   * the database says: blanked to an empty value of its own, and downloaded
   * as the value it holds, on every engine (SQLite keeps it as text).
   */
  json?: true;
  /**
   * A copy on a table of an add-on the app requires: the app's own table
   * whose link names the add-on's rows (`line`, its column `link`), and how
   * that table reaches the person — it is their table or one of their copy
   * tables (`up` null), or links to one (`up`: its column and the table it
   * points at). The add-on's rows its rows name are the person's.
   */
  through?: {
    line: string;
    link: string;
    up: { column: string; to: string } | null;
    /**
     * The add-on's table the app's link names, as the app's manifest declares
     * it (`rules.addOnLink` on the line's column). Such a link has no foreign
     * key behind it, so this is how the rows it names are found when the
     * database says nothing (a SQLite source, or one whose snapshot holds no
     * guess at the link).
     */
    names?: string;
    /**
     * The copy table's own links, followed back to the add-on's table the
     * app's link names (`["version_id", "design_id"]`): its rows are theirs
     * because the rows those links lead to are. Absent, the link names the
     * copy table itself.
     */
    from?: string[];
  };
}

/** One people (or companies) table, resolved. Every table is a snapshot id, every column a real column of it. */
export interface DeclaredPeopleTable {
  connectionId: string;
  /** The app that declares it, and that app's status (`installed`, `disabled`, …). */
  appKey: string;
  appStatus: string;
  /** The app's short name for the table, and its id in the snapshot. */
  ref: string;
  table: string;
  kind: 'people' | 'companies';
  email: string | null;
  /** The column holding the address they sign in with (`people.signIn`), when the app keeps it apart from the one their letters go to: such a table's `email` may be shared by several people. */
  signIn?: string;
  /** The column holding the person's mobile (`people.phone`), when the app names one the table still has. */
  phone?: string;
  name: string | null;
  firstName: { column: string } | typeof FIRST_WORD_OF_NAME | null;
  language: string | null;
  /** The link to the company the person works for. */
  company: string | null;
  consent: { column: string; purpose: NonNullable<PeopleEntry['consent']>['purpose'] } | null;
  copies: DeclaredCopy[];
  /** The postings that hand the person to an add-on, whose rows then hold them (`ledgers/copies-by-receipt.ts`). Absent when none does. */
  posted?: PostedPeople[];
  /** A yes/no or number column that says the person is a customer. */
  customer: string | null;
  /** The strict stamp the app's screens set where they show the opt-out line. */
  optOutMark: string | null;
  /** The mark of the row a person is made from (a claimed enquiry's), which the save that makes them copies. */
  optOutMarkFrom: { table: string; ref: string; column: string } | null;
  /** Whether campaigns may mail the table: it has an address, and the owner has not switched it off. */
  canEmail: boolean;
  /** A companies table: the columns a company's details go in, each a real column of it. Absent when it names none. */
  lead?: DeclaredLead;
}

/** The columns of a people table that hold an address of the person: where their letters go, and what they sign in with. */
export const addressColumnsOf = (entry: Pick<DeclaredPeopleTable, 'email' | 'signIn'>): string[] => [...new Set([entry.email, entry.signIn ?? null])].filter((column): column is string => column !== null);

/** The column a person of this table is known by: the address they sign in with where the app keeps one, else the only one there is. Never an address for letters beside it. */
export const keyColumnOf = (entry: Pick<DeclaredPeopleTable, 'email' | 'signIn'>): string | null => entry.signIn ?? entry.email;

/** A companies table's `lead` word, resolved: only the keys whose column the table has. */
export type DeclaredLead = PeopleLead;

/** The text fields of a `lead` word (everything but the address and the owner). */
const LEAD_TEXT = ['number', 'website', 'phone', 'activity', 'about'] as const;
/** The address fields of a `lead` word. */
const LEAD_ADDRESS = ['lines', 'town', 'region', 'postalCode', 'country'] as const;
/** The only width a country column may have: ISO 3166-1 alpha-2. */
const COUNTRY_WIDTH = 2;

/** What the resolver reads of a database's snapshot. */
export interface PeopleModel {
  tables: readonly { id: string; name: string; schema?: string | undefined; columns: readonly { name: string; logicalType?: string | undefined; maxLength?: number | null | undefined }[] }[];
  /** The schema a table recorded with none is in (`public` when not said). */
  defaultSchema?: string | undefined;
}

/** Everything the resolver reads, already loaded. */
export interface PeopleSource {
  /** Installed apps: their key, the database they were installed on, their status and the manifest they stored. */
  apps: readonly { appKey: string; connectionId: string | null; status: string; document: unknown }[];
  /** Installed add-ons and the manifests they stored: what their tables' columns are, for the copies kept on them. */
  addOns?: readonly { key: string; document: unknown; connectionId?: string | null }[];
  /** The apps' records of their tables, on every database. */
  records: readonly Pick<AppTableRecord, 'appKey' | 'connectionId' | 'ref' | 'tableName' | 'schemaName' | 'owned' | 'state'>[];
  /** Each database's snapshot, by connection id. */
  models: ReadonlyMap<string, PeopleModel>;
  /** The owner's overrides, of every database (only active `table.people` rows are read). */
  overrides: readonly Pick<SchemaOverride, 'connectionId' | 'op' | 'tableName' | 'value' | 'status'>[];
}

/** The states in which an app still holds a table. */
const HELD = new Set(['created', 'adopted', 'shared']);
/** What an address or a name may be held in. */
const TEXT_TYPES = new Set(['text', 'varchar']);
/** The statuses whose apps' people are still there: one being installed is not yet, a broken row is not read. */
const PRESENT = new Set(['installed', 'disabled']);

/** The `json` columns of each table a stored manifest declares, by its short names. */
function jsonColumnsOf(document: unknown): Map<string, Set<string>> {
  const tables = (document as { requiredSchema?: { tables?: unknown } } | null)?.requiredSchema?.tables;
  const out = new Map<string, Set<string>>();
  for (const table of Array.isArray(tables) ? (tables as { ref?: unknown; columns?: unknown }[]) : []) {
    if (typeof table?.ref !== 'string' || !Array.isArray(table.columns)) continue;
    const json = (table.columns as { ref?: unknown; type?: unknown }[]).flatMap((column) => (column.type === 'json' && typeof column.ref === 'string' ? [column.ref] : []));
    if (json.length > 0) out.set(table.ref, new Set(json));
  }
  return out;
}

/** An app's `people`, read from the manifest it stored; a list that does not read is none. */
function peopleOf(document: unknown): {
  entries: PeopleEntry[];
  keyFields: Map<string, string>;
  links: Map<string, { column: string; to: string }[]>;
  addOnLinks: Map<string, Map<string, { addOn: string; table: string }>>;
  requires: Set<string>;
  declaredColumns: Map<string, Map<string, { staff: boolean; maxLength: number | null }>>;
  tables: PostedResolve['tables'];
} {
  const doc = typeof document === 'object' && document !== null ? (document as { people?: unknown; requiredSchema?: { tables?: unknown }; addOns?: { requires?: unknown } }) : {};
  const parsed = peopleSchema.safeParse(doc.people);
  const tables = Array.isArray(doc.requiredSchema?.tables) ? (doc.requiredSchema.tables as unknown[]) : [];
  const keyFields = new Map(
    tables.flatMap((table) => {
      const one = table as { ref?: unknown; keyField?: unknown } | null;
      return typeof one?.ref === 'string' && typeof one.keyField === 'string' ? [[one.ref, one.keyField] as const] : [];
    }),
  );
  // Each table's foreign keys, by the app's short names: how a line reaches the person.
  const links = new Map(
    tables.flatMap((table) => {
      const one = table as { ref?: unknown; columns?: unknown } | null;
      if (typeof one?.ref !== 'string' || !Array.isArray(one.columns)) return [];
      const fks = (one.columns as { ref?: unknown; type?: unknown; references?: unknown }[]).flatMap((column) => (column.type === 'fk' && typeof column.ref === 'string' && typeof column.references === 'string' ? [{ column: column.ref, to: column.references }] : []));
      return [[one.ref, fks] as const];
    }),
  );
  // Each table's links into an add-on's tables (`rules.addOnLink`), by the app's short names: which add-on table a line names.
  const addOnLinks = new Map<string, Map<string, { addOn: string; table: string }>>();
  for (const table of tables) {
    const one = table as { ref?: unknown; columns?: unknown } | null;
    if (typeof one?.ref !== 'string' || !Array.isArray(one.columns)) continue;
    for (const column of one.columns as { ref?: unknown; rules?: { addOnLink?: { addOn?: unknown; table?: unknown } } }[]) {
      const link = column?.rules?.addOnLink;
      if (typeof column?.ref !== 'string' || typeof link?.addOn !== 'string' || typeof link.table !== 'string') continue;
      const byColumn = addOnLinks.get(one.ref) ?? new Map<string, { addOn: string; table: string }>();
      byColumn.set(column.ref, { addOn: link.addOn, table: link.table });
      addOnLinks.set(one.ref, byColumn);
    }
  }
  const requires = new Set(Array.isArray(doc.addOns?.requires) ? (doc.addOns.requires as { key?: unknown }[]).flatMap((one) => (typeof one.key === 'string' ? [one.key] : [])) : []);
  // Each table's columns as the app declares them: which hold a staff member, and each text's width.
  const declaredColumns = new Map<string, Map<string, { staff: boolean; maxLength: number | null }>>();
  for (const table of tables) {
    const one = table as { ref?: unknown; columns?: unknown } | null;
    if (typeof one?.ref !== 'string' || !Array.isArray(one.columns)) continue;
    const byColumn = new Map<string, { staff: boolean; maxLength: number | null }>();
    for (const column of one.columns as { ref?: unknown; maxLength?: unknown; rules?: { staff?: unknown } }[]) {
      if (typeof column?.ref !== 'string') continue;
      byColumn.set(column.ref, { staff: column.rules?.staff === true, maxLength: typeof column.maxLength === 'number' ? column.maxLength : null });
    }
    declaredColumns.set(one.ref, byColumn);
  }
  return { entries: parsed.success ? parsed.data : [], keyFields, links, addOnLinks, requires, declaredColumns, tables: tables.filter((table) => typeof (table as { ref?: unknown } | null)?.ref === 'string') as PostedResolve['tables'] };
}

/** Every people table of the install, resolved against its database and the owner's word. */
export function resolveDeclaredPeople(source: PeopleSource): DeclaredPeopleTable[] {
  const out: DeclaredPeopleTable[] = [];
  /** Which declaration of a real table stands: the one of the app that made it, else the first by app key. */
  const owner = new Map<string, { index: number; owned: boolean }>();
  const apps = [...source.apps].filter((app) => app.connectionId !== null && PRESENT.has(app.status)).sort((a, b) => a.appKey.localeCompare(b.appKey));
  // Each add-on's JSON columns, from the first manifest it stored (its tables' shape is its own, whichever app it is for).
  const addOnJson = new Map<string, Map<string, Set<string>>>();
  for (const addOn of source.addOns ?? []) if (!addOnJson.has(addOn.key)) addOnJson.set(addOn.key, jsonColumnsOf(addOn.document));

  for (const app of apps) {
    const connectionId = app.connectionId as string;
    const model = source.models.get(connectionId);
    if (model === undefined) continue;
    const named = tableIdModelOf(model);
    const { entries, keyFields, links, addOnLinks, requires, declaredColumns, tables: declaredTables } = peopleOf(app.document);
    const appJson = jsonColumnsOf(app.document);
    /** Whether a copy's column keeps JSON: its manifest says so, or the database does. */
    const keepsJson = (declared: Map<string, Set<string>> | undefined, ref: string, column: string, real: PeopleModel['tables'][number]): boolean =>
      declared?.get(ref)?.has(column) === true || real.columns.find((candidate) => candidate.name === column)?.logicalType === 'json';
    /** The real table an app's (or an add-on's) short name stands for here, while it still holds it. */
    const tableOf = (ref: string, owner: string = app.appKey) => {
      const record = source.records.find((candidate) => candidate.connectionId === connectionId && candidate.appKey === owner && candidate.ref === ref && HELD.has(candidate.state));
      if (record === undefined) return undefined;
      // A record with no schema is the default schema's table: never a same-named one elsewhere.
      const id = tableIdOrNull(named, realTableOf(record));
      const table = id === null ? undefined : model.tables.find((candidate) => candidate.id === id);
      return table === undefined ? undefined : { table, owned: record.owned };
    };

    for (const entry of entries) {
      const found = tableOf(entry.table);
      if (found === undefined) continue;
      const { table } = found;
      const column = (name: string | undefined): string | null => (name !== undefined && table.columns.some((candidate) => candidate.name === name) ? name : null);
      const textColumn = (name: unknown): string | null => {
        if (typeof name !== 'string') return null;
        const held = table.columns.find((candidate) => candidate.name === name);
        return held !== undefined && (held.logicalType === undefined || TEXT_TYPES.has(held.logicalType)) ? name : null;
      };

      /** A column the app declares as holding a staff member. */
      const staffColumn = (name: unknown): string | null => (typeof name === 'string' && declaredColumns.get(entry.table)?.get(name)?.staff === true ? column(name) : null);
      /** A text column exactly two wide, as the database says or (where it keeps no width) as the app declares it. */
      const countryColumn = (name: unknown): string | null => {
        const held = textColumn(name);
        if (held === null) return null;
        const width = table.columns.find((candidate) => candidate.name === held)?.maxLength ?? declaredColumns.get(entry.table)?.get(held)?.maxLength ?? null;
        return width === COUNTRY_WIDTH ? held : null;
      };
      /** A `lead` word's columns, each taken only where it fits (see the header). */
      const leadColumns = (given: unknown, current: DeclaredLead, check: boolean): DeclaredLead => {
        if (typeof given !== 'object' || given === null) return current;
        const word = given as Record<string, unknown> & { address?: unknown };
        const next: DeclaredLead = { ...current, ...(current.address === undefined ? {} : { address: { ...current.address } }) };
        for (const field of LEAD_TEXT) {
          const held = check ? textColumn(word[field]) : typeof word[field] === 'string' ? column(word[field]) : null;
          if (held !== null) next[field] = held;
        }
        const owner = check ? staffColumn(word['owner']) : typeof word['owner'] === 'string' ? column(word['owner']) : null;
        if (owner !== null) next.owner = owner;
        if (typeof word.address === 'object' && word.address !== null) {
          const address = word.address as Record<string, unknown>;
          for (const field of LEAD_ADDRESS) {
            const value = address[field];
            const held = check ? (field === 'country' ? countryColumn(value) : textColumn(value)) : typeof value === 'string' ? column(value) : null;
            if (held !== null) next.address = { ...(next.address ?? {}), [field]: held };
          }
        }
        return next;
      };

      let email = column(entry.email);
      let name = column(entry.name ?? keyFields.get(entry.table));
      let switchedOff = false;
      // The app's word, checked against its own manifest when it was installed: a column the database no longer has reads as none.
      let lead: DeclaredLead = entry.kind === 'companies' ? leadColumns(entry.lead, {}, false) : {};
      // The owner's word, in the order it was written: a later row wins.
      for (const row of source.overrides) {
        if (row.status !== 'active' || row.op !== 'table.people' || row.connectionId !== connectionId || row.tableName !== table.id) continue;
        const value = row.value as { canEmail?: unknown; email?: unknown; name?: unknown; lead?: unknown };
        if (typeof value.canEmail === 'boolean') switchedOff = !value.canEmail;
        email = textColumn(value.email) ?? email;
        name = textColumn(value.name) ?? name;
        if (entry.kind === 'companies') lead = leadColumns(value.lead, lead, true);
      }

      /** The app's tables that reach the person: their own, and each copy table of the app's own. */
      const reaching = new Set([entry.table, ...columnCopies(entry).filter((copy) => !isAddOnCopy(copy)).map((copy) => copy.table)]);
      const copies: DeclaredCopy[] = columnCopies(entry).flatMap((copy) => {
        if (isAddOnCopy(copy)) {
          // On an add-on's table, through the app's link into it: only an add-on the app requires, while both hold their tables here.
          const path = LINK_PATH.exec(copy.via);
          if (path === null || !requires.has(copy.addOn)) return [];
          const [, lineRef, link] = path as unknown as [string, string, string];
          const held = tableOf(copy.table, copy.addOn);
          const line = tableOf(lineRef);
          if (held === undefined || line === undefined || !held.table.columns.some((candidate) => candidate.name === copy.column) || !line.table.columns.some((candidate) => candidate.name === link)) return [];
          // The first of the add-on's own links is the copy table's; the rest are found where the rows are read.
          if (copy.from !== undefined && !held.table.columns.some((candidate) => candidate.name === copy.from![0])) return [];
          let up: { column: string; to: string } | null = null;
          if (!reaching.has(lineRef)) {
            const fk = (links.get(lineRef) ?? []).find((candidate) => reaching.has(candidate.to) && line.table.columns.some((column) => column.name === candidate.column));
            const to = fk === undefined ? undefined : tableOf(fk.to);
            if (fk === undefined || to === undefined) return [];
            up = { column: fk.column, to: to.table.id };
          }
          const json = keepsJson(addOnJson.get(copy.addOn), copy.table, copy.column, held.table);
          // The add-on table the line's column links to, as the app declares it: only a table of this copy's add-on, held here.
          const declaredLink = addOnLinks.get(lineRef)?.get(link);
          const named = declaredLink === undefined || declaredLink.addOn !== copy.addOn ? undefined : tableOf(declaredLink.table, copy.addOn);
          const through = { line: line.table.id, link, up, ...(named === undefined ? {} : { names: named.table.id }), ...(copy.from === undefined ? {} : { from: [...copy.from] }) };
          return [{ table: held.table.id, ref: `${copy.addOn}-${copy.table}`, column: copy.column, holds: copy.holds, via: null, ...(json ? { json: true as const } : {}), through }];
        }
        const held = tableOf(copy.table);
        if (held === undefined || !held.table.columns.some((candidate) => candidate.name === copy.column)) return [];
        const json = keepsJson(appJson, copy.table, copy.column, held.table);
        const flags = { ...(copy.evenIfKept === true ? { evenIfKept: true as const } : {}), ...(json ? { json: true as const } : {}) };
        const chain = copyChain(copy);
        if (chain !== null) {
          // Parent by parent, through the app's own links as it declared them, while it holds each table here and each still has its link.
          const path: { table: string; column: string }[] = [];
          let at: { ref: string; table: PeopleModel['tables'][number] } = { ref: copy.table, table: held.table };
          for (const [k, column] of chain.entries()) {
            const fk = (links.get(at.ref) ?? []).find((candidate) => candidate.column === column);
            if (fk === undefined || !at.table.columns.some((candidate) => candidate.name === column)) return [];
            path.push({ table: at.table.id, column });
            if (k === chain.length - 1) {
              if (fk.to !== entry.table) return [];
              break;
            }
            const next = tableOf(fk.to);
            if (next === undefined) return [];
            at = { ref: fk.to, table: next.table };
          }
          return [{ table: held.table.id, ref: copy.table, column: copy.column, holds: copy.holds, via: null, path, ...flags }];
        }
        const via = typeof copy.via === 'string' && held.table.columns.some((candidate) => candidate.name === copy.via) ? copy.via : null;
        const own: DeclaredCopy = { table: held.table.id, ref: copy.table, column: copy.column, holds: copy.holds, via, ...flags };
        return [own];
      });
      const posted = resolvePosted({
        entry,
        tables: declaredTables,
        reaching,
        // Of the add-on installed on this database; one kept for the whole server names none.
        addOn: (key) => {
          const all = (source.addOns ?? []).filter((one) => one.key === key);
          return (all.find((one) => one.connectionId === connectionId) ?? all.find((one) => (one.connectionId ?? null) === null))?.document ?? null;
        },
        tableOf: (ref, of) => {
          const held = tableOf(ref, of);
          return held === undefined ? null : { id: held.table.id, columns: held.table.columns };
        },
        storedRef: (tableId) => storedTableRef({ records: source.records.filter((record) => record.connectionId === connectionId), ...named } as unknown as TableRefIndex, tableId),
      });
      const firstName = entry.firstName === undefined ? null : typeof entry.firstName === 'object' ? (column(entry.firstName.column) === null ? null : { column: entry.firstName.column }) : FIRST_WORD_OF_NAME;
      const consentColumn = entry.consent === undefined ? null : column(entry.consent.column);
      const carried = typeof entry.optOutMark === 'object' ? entry.optOutMark.carryFrom : undefined;
      const carriedFrom = carried === undefined ? undefined : tableOf(carried.table);
      const markFrom = carried !== undefined && carriedFrom !== undefined && carriedFrom.table.columns.some((candidate) => candidate.name === carried.column) ? { table: carriedFrom.table.id, ref: carried.table, column: carried.column } : null;

      const declared: DeclaredPeopleTable = {
        connectionId,
        appKey: app.appKey,
        appStatus: app.status,
        ref: entry.table,
        table: table.id,
        kind: entry.kind,
        email,
        name,
        firstName,
        language: column(entry.language),
        company: column(entry.company),
        consent: entry.consent === undefined || consentColumn === null ? null : { column: consentColumn, purpose: entry.consent.purpose },
        copies,
        ...(posted.length === 0 ? {} : { posted }),
        customer: column(entry.customer),
        optOutMark: column(optOutMarkColumn(entry)),
        optOutMarkFrom: markFrom,
        canEmail: email !== null && !switchedOff,
        ...(Object.keys(lead).length === 0 ? {} : { lead }),
        ...(column(entry.phone) === null ? {} : { phone: column(entry.phone)! }),
        ...(column(entry.signIn) === null ? {} : { signIn: column(entry.signIn)! }),
      };

      // One declaration a real table: the app that made it says it, else the first app by key.
      const key = `${connectionId}\u0000${table.id}`;
      const standing = owner.get(key);
      if (standing === undefined) {
        owner.set(key, { index: out.length, owned: found.owned });
        out.push(declared);
      } else if (found.owned && !standing.owned) {
        out[standing.index] = declared;
        owner.set(key, { index: standing.index, owned: true });
      }
    }
  }
  return out;
}

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('reading the people tables never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('reading the people tables never reads a credential');
  },
};

/**
 * Every people table of the install: the apps, their records and the
 * owner's overrides read from the meta store, each database's snapshot
 * through `models` (a database with none declares nothing).
 */
export async function declaredPeople(meta: MetaDb, models: (connectionId: string) => Promise<PeopleModel | null>): Promise<DeclaredPeopleTable[]> {
  const installed = await manifestsRepo(meta, NO_SECRETS).list('app');
  const apps = installed.map((entry) => ({ appKey: entry.row.manifestKey, connectionId: entry.row.connectionId, status: entry.row.status, document: entry.document }));
  const addOns = (await manifestsRepo(meta, NO_SECRETS).list('add-on')).map((entry) => ({ key: entry.row.manifestKey, document: entry.document, connectionId: entry.row.connectionId }));
  const connectionIds = [...new Set(apps.flatMap((app) => (app.connectionId === null ? [] : [app.connectionId])))];
  const records: AppTableRecord[] = [];
  const overrides: SchemaOverride[] = [];
  const loaded = new Map<string, PeopleModel>();
  for (const connectionId of connectionIds) {
    const model = await models(connectionId);
    if (model === null) continue;
    loaded.set(connectionId, model);
    records.push(...(await appTablesRepo(meta).forConnection(connectionId)));
    overrides.push(...(await overridesRepo(meta).listForConnection(connectionId, { status: 'active' })));
  }
  return resolveDeclaredPeople({ apps, addOns, records, models: loaded, overrides });
}

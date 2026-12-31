// SPDX-License-Identifier: MIT
/**
 * The document profiles an app's install makes, and its uninstall takes back.
 *
 * An app whose invoices are built on an add-on's shape (`builtOn:
 * "invoices/invoice@1"`, `part: "document"`) gets the shape's own document
 * profiles — an invoice, a receipt, a statement — made for ITS tables with
 * its real names, so nobody maps twenty columns to twenty slots by hand in
 * Studio. An app may also list documents of its own (`documents`).
 *
 * ─── WHO OWNS WHAT ─────────────────────────────────────────────────────────
 *
 * Every profile made here carries `owner_app`: the app's key. The install
 * makes them; an update changes them IN PLACE, so the documents already
 * issued keep pointing at their profile; what the new version no longer asks
 * for is removed; the uninstall removes the app's profiles and nothing else.
 * An operator's own profile (no owner) is never changed or removed here, even
 * one on the app's own tables with the same name — that one is skipped with
 * a reason instead.
 *
 * ─── AN APP'S ENTRY EXTENDS ITS SHAPE'S PROFILE ────────────────────────────
 *
 * A shape can only name its own parts' columns, but a printed invoice also
 * needs the client's company and address — the app's own columns
 * (`invoices.client_id` → `clients`). So an app `documents` entry on a table
 * built on a shape, of a kind that shape already makes for it, does not make
 * a second profile: its slots are ADDED to the shape's mapping (the app's
 * slot wins on the same id) and its name replaces the shape's. Any other
 * entry makes a profile of its own.
 *
 * ─── NEVER HALF A PROFILE ──────────────────────────────────────────────────
 *
 * A profile whose add-on is not installed (or does not define the shape the
 * table is built on) is skipped, with a reason the install reply can show.
 * So is one whose mapping names a table the install did not make. A profile
 * is either made whole or not at all.
 *
 * ─── NOTHING IS REMOVED ON A GUESS ─────────────────────────────────────────
 *
 * An update removes what the new version no longer asks for — but only when
 * every one of the app's tables could be found. A table that cannot be
 * resolved (the schema could not be read just then) makes every profile look
 * unasked for, and removing them would take the operator's options and
 * trigger rules with them for a condition that passes. Connecting an add-on
 * never removes or changes anything at all: it only makes what is missing
 * (`only`).
 */
import { installOnConnection, installsOf } from '../installs/resolve.js';
import { isDeepStrictEqual } from 'node:util';

import type { AppDocument, AppManifest, ColumnRules, Manifest, ShapeDefinition, SlotMapping as ManifestSlotMapping } from '@adminium/manifest';
import { shapeDefinitionSchema, shapeKey } from '@adminium/manifest';
import { documentProfilesRepo, manifestsRepo, type DocumentProfile, type MetaDb } from '@adminium/meta';

import type { BalanceAfter, StatementSource, StatementSources } from './statement.js';
import type { CollectionSource, NightlySource, ProfileMapping, SubjectSlot } from './subject.js';
import { pictureMappingIssueOf } from './picture.js';
import { syncProfileTrigger } from './trigger-sync.js';

/** The shapes the installed add-ons define, by `<addOn>/<name>@<version>`. */
export interface InstalledShapes {
  byKey: ReadonlyMap<string, ShapeDefinition>;
  /** Every add-on installed on this server (on or off), by key. */
  addOns: ReadonlySet<string>;
}

/** The manifest store's rows need no secrets here: nothing below reads a credential. */
const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('app profiles never store a credential');
  },
  decrypt: (): string => {
    throw new Error('app profiles never read a credential');
  },
};

/**
 * Every shape the installed add-ons define. A shape that does not parse is
 * left out (the add-on's own install refused it; here it is simply absent),
 * so a table built on it is skipped with "not a shape the add-on defines".
 */
export async function installedShapes(meta: MetaDb): Promise<InstalledShapes> {
  const byKey = new Map<string, ShapeDefinition>();
  const addOns = new Set<string>();
  for (const installed of await manifestsRepo(meta, NO_SECRETS).list('add-on')) {
    if (installed.row.status !== 'installed' && installed.row.status !== 'disabled') continue;
    addOns.add(installed.row.manifestKey);
    const shapes = (installed.document as { addOn?: { shapes?: unknown[] } } | null)?.addOn?.shapes ?? [];
    for (const candidate of shapes) {
      const parsed = shapeDefinitionSchema.safeParse(candidate);
      if (parsed.success) byKey.set(shapeKey(installed.row.manifestKey, parsed.data), parsed.data);
    }
  }
  return { byKey, addOns };
}

type AppTable = AppManifest['requiredSchema']['tables'][number];
type StatementBlock = NonNullable<AppDocument['statement']>;
type RollupRule = NonNullable<ColumnRules['rollup']>;

/** A profile the manifest asks for, in the app's own table and column names. */
export interface PlannedProfile {
  addOn: string;
  kind: string;
  /** The app's table ref (`invoices`). */
  table: string;
  name: string;
  mapping: Record<string, ManifestSlotMapping>;
  statement?: StatementBlock | undefined;
  /** The app's feature this document belongs to (`addOns.features`), when its entry names one. */
  feature?: string | undefined;
  /** The slots the app's own screen may fill when it asks for the document (`requestValues`). */
  requestValues?: string[] | undefined;
  /** Only rows whose column holds one of the values have this document. */
  where?: { column: string; in: (string | number | boolean)[] } | undefined;
  /** Where it came from: the shape the table is built on, the app's own entry, or both. */
  from: 'shape' | 'app' | 'shape+app';
  /** What the app's entry gives the profile when it is first made: its options, the change that draws it, where it goes. */
  seed?: Pick<AppDocument, 'options' | 'trigger' | 'deliver'> | undefined;
}

/** What an entry gives a profile when it is first made, when it gives any. */
function seedOf(entry: AppDocument): PlannedProfile['seed'] {
  if (entry.options === undefined && entry.trigger === undefined && entry.deliver === undefined) return undefined;
  return {
    ...(entry.options === undefined ? {} : { options: structuredClone(entry.options) }),
    ...(entry.trigger === undefined ? {} : { trigger: structuredClone(entry.trigger) }),
    ...(entry.deliver === undefined ? {} : { deliver: structuredClone(entry.deliver) }),
  };
}

export interface SkippedProfile {
  kind: string | null;
  table: string;
  reason: string;
}

/** A label or a text as one name: US English, else the first language given. */
function nameOf(text: AppDocument['name']): string {
  const name = typeof text === 'string' ? text : (text['en-US'] ?? Object.values(text)[0] ?? '');
  return name.slice(0, 120);
}

/**
 * The profiles the manifest asks for, against the installed shapes — pure,
 * so the install's check step can show them before anything is written.
 */
export function planAppProfiles(manifest: AppManifest, shapes: InstalledShapes): { planned: PlannedProfile[]; skipped: SkippedProfile[] } {
  const tables = manifest.requiredSchema?.tables ?? [];
  const planned: PlannedProfile[] = [];
  const skipped: SkippedProfile[] = [];

  for (const table of tables) {
    if (table.builtOn === undefined || table.part === undefined) continue;
    const addOn = table.builtOn.split('/')[0]!;
    if (!shapes.addOns.has(addOn)) {
      skipped.push({ kind: null, table: table.ref, reason: `the "${addOn}" add-on is not installed, so the documents of "${table.builtOn}" are not made` });
      continue;
    }
    const shape = shapes.byKey.get(table.builtOn);
    if (shape === undefined) {
      skipped.push({ kind: null, table: table.ref, reason: `"${table.builtOn}" is not a shape the installed "${addOn}" add-on defines` });
      continue;
    }
    /** The app's table built on a part: `lines` in this shape, or `quote@1/document` in another of the add-on's. */
    const tableFor = (part: string): string | undefined => {
      const [key, name] = part.includes('/') ? [`${addOn}/${part.split('/')[0]!}`, part.split('/')[1]!] : [table.builtOn!, part];
      return tables.find((t) => t.builtOn === key && t.part === name)?.ref;
    };
    for (const profile of shape.documentProfiles ?? []) {
      if (profile.part !== table.part) continue;
      const mapping: Record<string, ManifestSlotMapping> = {};
      let missing: string | null = null;
      for (const [slot, source] of Object.entries(profile.mapping)) {
        if ('collection' in source && 'table' in source.collection) {
          const child = tableFor(source.collection.table);
          if (child === undefined) {
            missing = source.collection.table;
            break;
          }
          mapping[slot] = { collection: { ...source.collection, table: child } };
        } else if ('collections' in source) {
          // Each child-row source names a part; a shape has no nightly source (its check refuses one).
          const parts = source.collections.map((one) => ('table' in one ? tableFor(one.table) : undefined));
          const gone = source.collections.findIndex((one, k) => 'table' in one && parts[k] === undefined);
          if (gone !== -1) {
            missing = (source.collections[gone] as { table: string }).table;
            break;
          }
          mapping[slot] = { collections: source.collections.map((one, k) => ('table' in one ? { ...one, table: parts[k]! } : { ...one })) };
        } else {
          mapping[slot] = { ...source };
        }
      }
      let statement: StatementBlock | undefined;
      if (missing === null && profile.statement !== undefined) {
        const documents = tableFor(profile.statement.documents.table);
        const payments = tableFor(profile.statement.payments.table);
        if (documents === undefined || payments === undefined) missing = documents === undefined ? profile.statement.documents.table : profile.statement.payments.table;
        else statement = { documents: { ...profile.statement.documents, table: documents }, payments: { ...profile.statement.payments, table: payments } };
      }
      if (missing !== null) {
        skipped.push({ kind: profile.kind, table: table.ref, reason: `no table of the app is built on "${missing}" of "${table.builtOn}"` });
        continue;
      }
      planned.push({ addOn, kind: profile.kind, table: table.ref, name: nameOf(profile.name), mapping, ...(statement === undefined ? {} : { statement }), from: 'shape' });
    }
  }

  for (const entry of manifest.documents ?? []) {
    const extended = planned.find((p) => p.table === entry.table && p.kind === entry.kind && p.addOn === entry.addOn && p.from === 'shape');
    if (extended !== undefined) {
      extended.mapping = { ...extended.mapping, ...entry.mapping };
      extended.name = nameOf(entry.name);
      if (entry.statement !== undefined) extended.statement = entry.statement;
      if (entry.feature !== undefined) extended.feature = entry.feature;
      if (entry.requestValues !== undefined) extended.requestValues = [...entry.requestValues];
      if (entry.where !== undefined) extended.where = { column: entry.where.column, in: [...entry.where.in] };
      const seed = seedOf(entry);
      if (seed !== undefined) extended.seed = seed;
      extended.from = 'shape+app';
      continue;
    }
    if (!shapes.addOns.has(entry.addOn)) {
      skipped.push({ kind: entry.kind, table: entry.table, reason: `the "${entry.addOn}" add-on is not installed, so this document is not made` });
      continue;
    }
    planned.push({
      addOn: entry.addOn,
      kind: entry.kind,
      table: entry.table,
      name: nameOf(entry.name),
      mapping: { ...entry.mapping },
      ...(entry.statement === undefined ? {} : { statement: entry.statement }),
      ...(entry.feature === undefined ? {} : { feature: entry.feature }),
      ...(entry.requestValues === undefined ? {} : { requestValues: [...entry.requestValues] }),
      ...(entry.where === undefined ? {} : { where: { column: entry.where.column, in: [...entry.where.in] } }),
      ...(seedOf(entry) === undefined ? {} : { seed: seedOf(entry) }),
      from: 'app',
    });
  }
  return { planned, skipped };
}

type ManifestTableSource = Extract<Extract<ManifestSlotMapping, { collection: unknown }>['collection'], { via: string }>;

/** A child-row source in the store's words: its real table, its link, its columns, and the names it lists one level down. */
function storedCollection(source: ManifestTableSource, realId: (ref: string) => string | null): CollectionSource | { reason: string } {
  const child = realId(source.table);
  if (child === null) return { reason: `"${source.table}" is not a table the install made` };
  const columns: Record<string, string> = {};
  const lists: NonNullable<CollectionSource['lists']> = {};
  for (const [slotColumn, column] of Object.entries(source.columns)) {
    if (typeof column === 'string') {
      columns[slotColumn] = column;
      continue;
    }
    const table = realId(column.list.table);
    if (table === null) return { reason: `"${column.list.table}" is not a table the install made` };
    lists[slotColumn] = { table, fkColumn: column.list.via, column: column.list.column, ...(column.list.orderBy === undefined ? {} : { orderBy: column.list.orderBy }) };
  }
  return {
    table: child,
    fkColumn: source.via,
    ...(source.of === undefined ? {} : { of: source.of }),
    columns,
    ...(source.orderBy === undefined ? {} : { orderBy: source.orderBy }),
    ...(source.where === undefined ? {} : { where: { column: source.where.column, in: [...source.where.in] } }),
    ...(source.unless === undefined ? {} : { unless: source.unless }),
    ...(Object.keys(lists).length === 0 ? {} : { lists }),
  };
}

/** A planned profile in the store's words: real table ids, the pipeline's slot mapping. */
export interface StoredProfile {
  addOnKey: string;
  kind: string;
  name: string;
  table: string;
  mapping: ProfileMapping;
  options: { numberColumn?: string; statement?: StatementSources; balanceAfter?: BalanceAfter; requestValues?: string[]; where?: { column: string; in: (string | number | boolean)[] } };
  orderBy: string | null;
}

/**
 * Translate a planned profile to real names, or say why it cannot be.
 *
 * `realId` maps the app's table ref to the snapshot id of the table the
 * install made (`invoices` → `public.studio_invoices`), or null when there is
 * none. Columns keep their names: prefixing renames tables, never columns.
 */
export function storedProfile(
  plan: PlannedProfile,
  manifest: AppManifest,
  realId: (ref: string) => string | null,
): StoredProfile | { reason: string } {
  const tableOf = (ref: string): AppTable | undefined => (manifest.requiredSchema?.tables ?? []).find((t) => t.ref === ref);
  const own = tableOf(plan.table);
  const table = realId(plan.table);
  if (own === undefined || table === null) return { reason: `"${plan.table}" is not a table the install made` };

  const mapping: ProfileMapping = {};
  let balanceAfter: BalanceAfter | undefined;
  let orderBy: string | null = null;
  for (const [slot, source] of Object.entries(plan.mapping)) {
    if ('collection' in source || 'collections' in source) {
      // One source, or several read one after another: child rows by real table, or a price's nights.
      const list = 'collections' in source ? source.collections : [source.collection];
      const sources: ({ collection: CollectionSource } | { nightly: NightlySource })[] = [];
      for (const one of list) {
        if ('nightly' in one) {
          sources.push({ nightly: { column: one.nightly, columns: { ...one.columns } } });
          continue;
        }
        // Rows of an add-on's table, found by a table and a row: kept by the add-on's own names, and looked up each time the document is drawn.
        if ('addOn' in one) {
          const columns: Record<string, string> = {};
          for (const [slotColumn, column] of Object.entries(one.columns)) {
            if (typeof column !== 'string') return { reason: `"${one.table}" of "${one.addOn}" lists a name one level down, which rows found by a table and a row cannot` };
            columns[slotColumn] = column;
          }
          sources.push({
            collection: {
              table: '',
              fkColumn: '',
              columns,
              ...(one.orderBy === undefined ? {} : { orderBy: one.orderBy }),
              ...(one.where === undefined ? {} : { where: { column: one.where.column, in: [...one.where.in] } }),
              ...(one.unless === undefined ? {} : { unless: one.unless }),
              pair: { addOn: one.addOn, table: one.table, matchTable: one.match.table, matchRow: one.match.row },
              ...(one.takenOff === undefined ? {} : { takenOff: one.takenOff.flatMap((slotColumn) => (columns[slotColumn] === undefined ? [] : [columns[slotColumn]])) }),
            },
          });
          orderBy ??= one.orderBy ?? null;
          continue;
        }
        const stored = storedCollection(one, realId);
        if ('reason' in stored) return stored;
        sources.push({ collection: stored });
        orderBy ??= one.orderBy ?? null;
      }
      // Today's single list keeps today's stored spelling.
      mapping[slot] = 'collection' in source && sources.length === 1 && 'collection' in sources[0]! ? sources[0] : { sources };
    } else if ('via' in source) {
      const references = own.columns.find((column) => column.ref === source.via)?.references;
      const linked = references === undefined ? null : realId(references);
      if (linked === null) return { reason: `"${plan.table}.${source.via}" does not point at a table the install made` };
      mapping[slot] = { ref: source.via, column: source.column, table: linked, ...(source.form === undefined ? {} : { form: source.form }) };
      /*
       * A slot reading the linked row's BALANCE, where that balance is kept by
       * a rollup over this very table (a receipt reading its invoice's
       * balance): the document prints the balance as it stood right after
       * this row, not as it stands when drawn — so a receipt printed again
       * after a later payment still says what was left at this one. Ordered
       * by this table's day (a payment's `paid_on`), then its key.
       */
      const rollup = tableOf(references!)
        ?.columns.map((column) => (column.rules as { rollup?: RollupRule } | undefined)?.rollup)
        .find((r) => r !== undefined && r.from === plan.table && r.via === source.via && r.balance?.column === source.column);
      // A count keeps no balance: only a total that adds a column up does.
      if (rollup?.balance !== undefined && rollup.sum !== undefined) {
        const day = own.columns.find((column) => column.type === 'date')?.ref;
        balanceAfter = {
          via: source.via,
          column: source.column,
          of: rollup.balance.of,
          ...(rollup.balance.minus === undefined ? {} : { minus: [...rollup.balance.minus] }),
          sum: rollup.sum,
          ...(rollup.times === undefined ? {} : { times: rollup.times }),
          ...(rollup.where === undefined ? {} : { where: { ...rollup.where } }),
          ...(rollup.unlessSet === undefined ? {} : { unlessSet: rollup.unlessSet }),
          ...(day === undefined ? {} : { date: day }),
        };
      }
    } else {
      mapping[slot] = { column: source.column, ...(source.form === undefined ? {} : { form: source.form }) };
    }
  }

  const options: StoredProfile['options'] = {};
  if (balanceAfter !== undefined) options.balanceAfter = balanceAfter;
  // The only slots a request for this document may fill; the draw refuses any other.
  if (plan.requestValues !== undefined) options.requestValues = [...plan.requestValues];
  // The rows this document is for; any other is drawn none (`documents/render.ts`).
  if (plan.where !== undefined) options.where = { column: plan.where.column, in: [...plan.where.in] };
  // A row numbered when it was made (a formatted number) carries the document's number.
  const numbered = own.columns.find((column) => (column.rules as { format?: unknown } | undefined)?.format !== undefined);
  if (numbered !== undefined) options.numberColumn = numbered.ref;
  if (plan.statement !== undefined) {
    const sourceOf = (s: StatementBlock['documents']): StatementSource | null => {
      const real = realId(s.table);
      if (real === null) return null;
      return {
        table: real,
        via: s.via,
        date: s.date,
        amount: s.amount,
        ...(s.number === undefined ? {} : { number: s.number }),
        ...(s.where === undefined ? {} : { where: { column: s.where.column, in: [...s.where.in] } }),
        ...(s.unless === undefined ? {} : { unless: s.unless }),
      };
    };
    const documents = sourceOf(plan.statement.documents);
    const payments = sourceOf(plan.statement.payments);
    if (documents === null || payments === null) return { reason: 'the statement names a table the install did not make' };
    options.statement = { documents, payments };
  }
  return { addOnKey: plan.addOn, kind: plan.kind, name: plan.name, table, mapping, options, orderBy };
}

/** An app's document whose attached add-on does not draw its kind (yet): left off until the add-on is updated. */
export interface WaitingProfile extends SkippedProfile {
  kind: string;
  /** The add-on that is to draw it. */
  addOn: string;
  /** The document's name, as the app gives it. */
  name: string;
  /** The add-on's own name, where the install could read it (`installAppDocuments`). */
  addOnName?: string | undefined;
}

export interface AppProfilesResult {
  made: { id: string; kind: string; table: string }[];
  updated: { id: string; kind: string; table: string }[];
  removed: string[];
  skipped: SkippedProfile[];
  /**
   * An APP's documents whose add-on is attached and switched on, and does not
   * draw their kind — a version of it that does has not been installed yet.
   * Left off, with their attachments (a message that may go without the
   * document goes without it), and never a refusal of the install or the
   * update: the document is made when that add-on is updated to a version
   * that draws it (`attachAppDocuments`). The install's reply says so. A
   * profile made earlier for it is kept.
   */
  waiting: WaitingProfile[];
  /**
   * Documents the app maps in a way the add-on's outline refuses: a request
   * value for a slot no request may fill, a QR code or a picture mapped to a
   * column that holds none. When any is here NOTHING was written: the caller
   * refuses the install (`installAppDocuments` does).
   */
  refused: SkippedProfile[];
}

/**
 * Which add-ons the app can use right now, and what they draw.
 *
 * `attached`: the add-ons attached to the app and switched on — a document
 * whose add-on (or whose feature's add-ons) is not among them is the feature
 * being off, and is skipped, never refused. `kindsOf`: the kinds an add-on's
 * loaded provider draws, or null when none is loaded (skipped the same way:
 * nothing can be checked, and nothing could be drawn).
 */
export interface AddOnAvailability {
  attached: ReadonlySet<string>;
  kindsOf: (addOnKey: string) => ReadonlySet<string> | null;
  /** The slots a kind's outline has, when the add-on's provider is loaded; else null. */
  slotsOf?: ((addOnKey: string, kind: string) => readonly SubjectSlot[] | null) | undefined;
}

/**
 * Why a request may not fill one of the slots an app lists in
 * `requestValues`, or null when it may: the slot is on the outline, nothing
 * maps it, the add-on fills it with nothing of its own (no `default` — the
 * day, the number, the currency), and it holds a number or a text. Not money
 * or a percent (the add-on prints a figure it works out), not an address
 * (the document could be sent to it), not a date, not a list.
 */
export function requestValueIssue(
  slot: string,
  plan: { addOn: string; kind: string; mapping: Readonly<Record<string, unknown>> },
  slots: readonly SubjectSlot[] | null,
): string | null {
  if (plan.mapping[slot] !== undefined) return `"${slot}" is mapped, so a request may not fill it`;
  if (slots === null) return null;
  const outline = slots.find((candidate) => candidate.id === slot);
  if (outline === undefined) return `the "${plan.addOn}" add-on's ${plan.kind} has no slot "${slot}"`;
  if (outline.default !== undefined) return `"${slot}" is filled by the add-on itself (${outline.default}), so a request may not fill it`;
  if (outline.type !== 'number' && outline.type !== 'text') return `"${slot}" holds ${outline.type}, and a request may fill only a number or a text`;
  return null;
}

/**
 * Why a slot the add-on's outline draws as a QR code is mapped to something
 * that has none, or null: a QR code prints a code — a text column with a
 * `code` rule, of the document's row or a row it points at, or of a list's
 * rows — and nothing else (not a name, not a number, not a list).
 */
export function qrMappingIssue(plan: Pick<PlannedProfile, 'addOn' | 'kind' | 'table' | 'mapping'>, slots: readonly SubjectSlot[] | null, manifest: AppManifest): string | null {
  if (slots === null) return null;
  const table = (ref: string | undefined) => (ref === undefined ? undefined : (manifest.requiredSchema?.tables ?? []).find((t) => t.ref === ref));
  const isCode = (ref: string | undefined, column: string) => {
    const found = table(ref)?.columns.find((c) => c.ref === column) as { type?: string; rules?: { code?: unknown } } | undefined;
    return found?.type === 'text' && found.rules?.code !== undefined;
  };
  const own = table(plan.table);
  for (const slot of slots) {
    const mapped = plan.mapping[slot.id] as Record<string, unknown> | undefined;
    if (mapped === undefined) continue;
    if (slot.type === 'qr') {
      const column = typeof mapped['column'] === 'string' ? mapped['column'] : undefined;
      const via = typeof mapped['via'] === 'string' ? mapped['via'] : undefined;
      const from = via === undefined ? plan.table : own?.columns.find((c) => c.ref === via)?.references;
      if (column === undefined || !isCode(from, column)) return `"${slot.id}" of the "${plan.addOn}" add-on's ${plan.kind} is a QR code, and prints a code column only`;
      continue;
    }
    // A list's own QR codes: each maps a code column of the list's rows.
    const qrColumns = (slot.columns ?? []).filter((column) => column.type === 'qr');
    if (qrColumns.length === 0) continue;
    const sources = 'collection' in mapped ? [mapped['collection']] : 'collections' in mapped ? (mapped['collections'] as unknown[]) : [];
    for (const source of sources as { table?: string; nightly?: string; columns?: Record<string, unknown> }[]) {
      for (const column of qrColumns) {
        const read = source.columns?.[column.id];
        if (read === undefined) continue;
        if (source.nightly !== undefined || typeof read !== 'string' || !isCode(source.table, read)) {
          return `"${slot.id}.${column.id}" of the "${plan.addOn}" add-on's ${plan.kind} is a QR code, and prints a code column only`;
        }
      }
    }
  }
  return null;
}

/**
 * Why a slot the add-on's outline draws as a picture is mapped to something
 * that holds none, or null: a picture is read from one file a column of the
 * document's own row holds (`rules.file`, no `maxCount`), of a kind that may
 * be a PNG or a JPEG (`documents/picture.ts`).
 */
export function pictureMappingIssue(plan: Pick<PlannedProfile, 'addOn' | 'kind' | 'table' | 'mapping'>, slots: readonly SubjectSlot[] | null, manifest: AppManifest): string | null {
  if (slots === null) return null;
  const own = (manifest.requiredSchema?.tables ?? []).find((t) => t.ref === plan.table);
  for (const slot of slots) {
    if (slot.type !== 'picture') continue;
    const mapped = plan.mapping[slot.id] as Record<string, unknown> | undefined;
    if (mapped === undefined) continue;
    const column = typeof mapped['column'] === 'string' ? own?.columns.find((c) => c.ref === mapped['column']) : undefined;
    const issue = pictureMappingIssueOf(slot, mapped, column as Parameters<typeof pictureMappingIssueOf>[2], `the "${plan.addOn}" add-on's ${plan.kind}`);
    if (issue !== null) return issue;
  }
  return null;
}

/**
 * Whether a planned document can be drawn for the app now: every add-on it
 * needs is attached — its own, and those of the feature it belongs to — and
 * the add-on draws its kind. `off` is the feature being off; `unknown` is the
 * app asking for a kind the attached add-on does not draw (yet: the document
 * waits for the add-on's update).
 */
export function availabilityOf(
  plan: { addOn: string; kind: string; feature?: string | undefined },
  manifest: AppManifest,
  availability: AddOnAvailability,
): { state: 'on' } | { state: 'off' | 'unknown'; reason: string } {
  const feature = plan.feature === undefined ? undefined : manifest.addOns?.features?.find((f) => f.id === plan.feature);
  const needed = [plan.addOn, ...(feature?.requires ?? [])];
  const missing = needed.find((key) => !availability.attached.has(key));
  if (missing !== undefined) {
    return {
      state: 'off',
      reason:
        plan.feature === undefined
          ? `the "${missing}" add-on is not attached to the app, so this document is off`
          : `the "${missing}" add-on is not attached to the app, so its feature "${plan.feature}" is off`,
    };
  }
  const kinds = availability.kindsOf(plan.addOn);
  if (kinds === null) return { state: 'off', reason: `the "${plan.addOn}" add-on draws no documents right now` };
  if (!kinds.has(plan.kind)) return { state: 'unknown', reason: `the "${plan.addOn}" add-on does not draw a "${plan.kind}" document` };
  return { state: 'on' };
}

/** Options the app decides; an operator's own (locale, paper, formats…) are kept across an update. */
const APP_OPTIONS = ['numberColumn', 'statement', 'balanceAfter', 'requestValues', 'where'] as const;

/**
 * Make (install) or bring up to date (update) an app's document profiles on
 * one connection. Idempotent: running it twice with the same manifest changes
 * nothing the second time.
 */
export async function makeAppProfiles(input: {
  meta: MetaDb;
  manifest: AppManifest;
  connectionId: string;
  realId: (ref: string) => string | null;
  shapes: InstalledShapes;
  /**
   * What the app's add-ons can draw. Absent: every planned profile is made
   * (an installed add-on is enough), as before attachments were checked.
   */
  availability?: AddOnAvailability | undefined;
  /**
   * An add-on just connected to the app: only the documents that need it (its
   * own, and those of a feature that requires it), and only the ones missing.
   * Nothing is changed and nothing removed — a profile the operator renamed,
   * remapped or deleted is theirs. Absent: the install's and the update's
   * whole sync.
   */
  only?: { addOn: string } | undefined;
  createdBy?: string | null | undefined;
  at?: number | undefined;
}): Promise<AppProfilesResult> {
  const at = input.at ?? Date.now();
  const repo = documentProfilesRepo(input.meta);
  const appKey = input.manifest.key;
  const plan = planAppProfiles(input.manifest, input.shapes);
  const only = input.only;
  const needs = (candidate: PlannedProfile): boolean => {
    if (only === undefined || candidate.addOn === only.addOn) return true;
    const feature = candidate.feature === undefined ? undefined : input.manifest.addOns?.features?.find((f) => f.id === candidate.feature);
    return feature?.requires.includes(only.addOn) === true;
  };
  const result: AppProfilesResult = { made: [], updated: [], removed: [], skipped: only === undefined ? [...plan.skipped] : [], waiting: [], refused: [] };

  /*
   * Checked for EVERY profile before anything is written: a slot the app lets
   * a request fill that the add-on's outline says no request may, or a QR code
   * or a picture mapped to a column that holds none, refuses the whole set, so
   * an install never ends with half its documents made. A feature that is off
   * is only a skip; a kind the attached add-on does not draw yet waits.
   */
  const planned: PlannedProfile[] = [];
  for (const candidate of plan.planned.filter(needs)) {
    const verdict = input.availability === undefined ? ({ state: 'on' } as const) : availabilityOf(candidate, input.manifest, input.availability);
    if (verdict.state !== 'on') {
      // An add-on only SUGGESTS the add-ons that draw for it: one that is here and does not draw the kind
      // leaves that one document off, and never holds back the documents the owner draws itself.
      if (verdict.state === 'off' || (input.manifest as Manifest).kind === 'add-on') {
        result.skipped.push({ kind: candidate.kind, table: candidate.table, reason: verdict.reason });
        continue;
      }
      // An app's add-on that does not draw the kind yet: the document waits for the version that does.
      result.waiting.push({
        kind: candidate.kind,
        table: candidate.table,
        addOn: candidate.addOn,
        name: candidate.name,
        reason: `${verdict.reason} yet, so it is left off until the add-on is updated to a version that draws it`,
      });
      continue;
    }
    const slots = input.availability?.slotsOf?.(candidate.addOn, candidate.kind) ?? null;
    const issue = [
      ...(candidate.requestValues ?? []).map((slot) => requestValueIssue(slot, candidate, slots)),
      qrMappingIssue(candidate, slots, input.manifest),
      pictureMappingIssue(candidate, slots, input.manifest),
    ].find(
      (found) => found !== null && found !== undefined,
    );
    if (issue !== undefined) {
      result.refused.push({ kind: candidate.kind, table: candidate.table, reason: issue });
      continue;
    }
    planned.push(candidate);
  }
  if (result.refused.length > 0) return result;

  const owned = await repo.listOwnedBy(input.connectionId, appKey);
  const everyone = await repo.list({ connectionId: input.connectionId });
  const kept = new Set<string>();

  for (const plan of planned) {
    const stored = storedProfile(plan, input.manifest, input.realId);
    if ('reason' in stored) {
      result.skipped.push({ kind: plan.kind, table: plan.table, reason: stored.reason });
      continue;
    }
    const mine = owned.find((p) => p.table === stored.table && p.kind === stored.kind && p.addOnKey === stored.addOnKey);
    const clash = everyone.find(
      (p) => p.ownerApp !== appKey && p.addOnKey === stored.addOnKey && p.kind === stored.kind && p.table === stored.table && p.name === stored.name,
    );
    if (clash !== undefined) {
      result.skipped.push({ kind: plan.kind, table: plan.table, reason: `a profile named "${stored.name}" that is not the app's already draws this document` });
      if (mine !== undefined) kept.add(mine.id);
      continue;
    }
    if (mine !== undefined) {
      kept.add(mine.id);
      // Connected, not updated: the profile there is the operator's as it stands.
      if (only !== undefined) continue;
      const options: Record<string, unknown> = { ...mine.options };
      for (const key of APP_OPTIONS) delete options[key];
      Object.assign(options, stored.options);
      const next = { name: stored.name, mapping: stored.mapping as Record<string, unknown>, options, orderBy: stored.orderBy };
      /*
       * Written only when it differs. The profile's edit time is part of every
       * document's reuse key, so a write that changed nothing would make the
       * next draw of an unchanged row a NEW document, under a new number — on
       * every update, and every time an add-on is connected to the app.
       */
      if (!sameAsStored(mine, next)) await repo.patch(mine.id, next, at);
      result.updated.push({ id: mine.id, kind: stored.kind, table: stored.table });
      continue;
    }
    /*
     * What the entry gives a new profile: its options under the app's own,
     * the change that draws it, and whether it is kept. Where it is mailed
     * is the owner's to choose after the install: a slot always arrives
     * empty. All three are the operator's once the profile is made.
     */
    const seed = plan.seed;
    const trigger = seed?.trigger === undefined ? null : { event: seed.trigger.event, ...(seed.trigger.when === undefined ? {} : { when: { column: seed.trigger.when.column, op: 'is', ...(seed.trigger.when.value === undefined ? {} : { value: seed.trigger.when.value }) } }) };
    const made = await repo.create(
      {
        addOnKey: stored.addOnKey,
        kind: stored.kind,
        name: stored.name,
        connectionId: input.connectionId,
        table: stored.table,
        mapping: stored.mapping as Record<string, unknown>,
        options: { ...(seed?.options ?? {}), ...(stored.options as Record<string, unknown>) },
        ...(trigger === null ? {} : { trigger }),
        ...(seed?.deliver === undefined ? {} : { deliver: { store: seed.deliver.store ?? true, emailSlot: null } }),
        createdBy: input.createdBy ?? null,
        // The install of the add-on that renders it, on this database.
        installId: (await installOnConnection(installsOf(input.meta), stored.addOnKey, input.connectionId))?.row.id ?? null,
        ownerApp: appKey,
        orderBy: stored.orderBy,
      },
      at,
    );
    // The rule that draws it on the change, written the way the documents screen writes it.
    if (made.trigger !== null) {
      const synced = await syncProfileTrigger(input.meta, made, { userId: input.createdBy ?? null });
      if (synced.automationId !== null) await repo.patch(made.id, { trigger: { ...made.trigger, automationId: synced.automationId } }, at);
    }
    kept.add(made.id);
    result.made.push({ id: made.id, kind: stored.kind, table: stored.table });
  }

  /*
   * What the new version no longer asks for goes — but not one skipped for
   * an add-on or shape that is missing right now: that profile is still
   * asked for, and taking it away would lose the operator's own options on
   * it for a condition that may pass (the add-on is reinstalled).
   */
  const stillAsked = (profile: DocumentProfile): boolean =>
    [...result.skipped, ...result.waiting].some((skip) => {
      const real = input.realId(skip.table);
      return real === profile.table && (skip.kind === null || skip.kind === profile.kind);
    });
  if (only !== undefined) return result;
  const unresolved = (input.manifest.requiredSchema?.tables ?? []).find((table) => input.realId(table.ref) === null);
  if (unresolved !== undefined) {
    result.skipped.push({ kind: null, table: unresolved.ref, reason: `"${unresolved.ref}" could not be found on the connection, so no document of the app was removed` });
    return result;
  }
  for (const profile of owned) {
    if (kept.has(profile.id) || stillAsked(profile)) continue;
    await removeProfile(input.meta, profile);
    result.removed.push(profile.id);
  }
  return result;
}

/** Whether a profile already holds these values, compared as they are stored (JSON). */
function sameAsStored(
  profile: DocumentProfile,
  next: { name: string; mapping: Record<string, unknown>; options: Record<string, unknown>; orderBy: string | null },
): boolean {
  const asStored = (value: unknown): unknown => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
  return (
    profile.name === next.name &&
    (profile.orderBy ?? null) === next.orderBy &&
    isDeepStrictEqual(asStored(profile.mapping), asStored(next.mapping)) &&
    isDeepStrictEqual(asStored(profile.options), asStored(next.options))
  );
}

/** One profile, and the rule of any trigger an operator gave it. */
async function removeProfile(meta: MetaDb, profile: DocumentProfile): Promise<void> {
  if (profile.trigger !== null) await syncProfileTrigger(meta, null, { previous: profile });
  await documentProfilesRepo(meta).remove(profile.id);
}

/**
 * The uninstall's half: every profile the app made on this connection, and
 * nothing else. The documents already issued stay in the register (their
 * profile reference empties); an operator's profiles are untouched.
 */
export async function removeAppProfiles(meta: MetaDb, connectionId: string, appKey: string): Promise<number> {
  const owned = await documentProfilesRepo(meta).listOwnedBy(connectionId, appKey);
  for (const profile of owned) {
    if (profile.trigger !== null) await syncProfileTrigger(meta, null, { previous: profile });
  }
  return await documentProfilesRepo(meta).removeOwnedBy(connectionId, appKey);
}

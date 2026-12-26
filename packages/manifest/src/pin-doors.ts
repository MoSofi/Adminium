// SPDX-License-Identifier: MIT
/**
 * A PIN DOOR: a shared tablet people use with four digits, signed in to
 * nothing.
 *
 * "Who are you?", "your PIN", "In". An add-on names who may stand there, at
 * which place, and the few rows a press makes; Adminium serves the page
 * (`/x/pin`), keeps the tablets and the PINs in its own database, and writes
 * the row. The add-on ships no screen for it and never sees a PIN.
 *
 * The tablet hangs on a wall, so it is a stranger's device:
 *  - it lists short names and nothing else before a PIN was right;
 *  - an act makes one row, of one table, and changes and removes none;
 *  - who it is, when, and on which tablet are filled in by Adminium
 *    (`writes`), and an act's own `set` may not name those columns;
 *  - what is shown after the PIN is listed (`shows`), and is never a secret, a
 *    code, somebody's address or any other personal data;
 *  - a press sent twice makes one row, so the table keeps the press's own key
 *    in a column that is unique.
 *
 * `first` sorts the buttons and never hides one: without a signal the tablet
 * knows nothing, and somebody who forgot to clock out yesterday still has to
 * clock in. Pure.
 */
import { z } from 'zod';

import { neverOnStatusPage } from './status-pages.js';
import { personalColumn } from './public-access.js';
import { labelsSchema, refSchema, scalarSchema, type ColumnShape, type ReferenceIssue, type TableIndex } from './refs.js';

/** The most PIN doors one add-on declares. */
export const PIN_DOORS_MAX = 2;
/** The most acts one door has. */
export const PIN_ACTS_MAX = 6;
/** The most columns a door shows somebody of their own row. */
export const PIN_SHOWS_MAX = 4;
/** The reasons a press's own time may be doubted, as `writes.doubt` keeps them. */
export const PIN_DOUBTS = ['before-seen', 'ahead', 'clock'] as const;
export type PinDoubt = (typeof PIN_DOUBTS)[number];
/** The pictures a button may have. */
export const PIN_ICONS = ['in', 'break', 'back', 'out'] as const;
/** What a press's key needs of the column that keeps it. */
export const PIN_KEY_WIDTH = 64;
/** What a tablet's name needs of the column that keeps it. */
export const PIN_DEVICE_WIDTH = 64;

const doorId = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/, 'an id is kebab-case');
const inValues = z.object({ column: refSchema, in: z.array(z.string().min(1).max(64)).min(1).max(16) }).strict();

const shownShape = {
  column: refSchema,
  label: labelsSchema,
  /** A number of minutes, said as hours and minutes. */
  as: z.literal('minutes').optional(),
};

const peopleSchema = z
  .object({
    /** One row for each person and place: somebody who works at two places stands on both lists. */
    table: refSchema,
    /** Whose PIN it is. The same value in two rows is one person with one PIN. */
    who: refSchema,
    /** The short name everybody at the counter may read ("Mia K."). */
    name: refSchema,
    place: refSchema,
    /** Which rows stand on the list: all of these hold. */
    where: z.array(z.object({ column: refSchema, eq: scalarSchema }).strict()).min(1).max(4).optional(),
    /** What a person types where the list of names is switched off (`settings.names`). */
    number: refSchema.optional(),
    /** Who is there now: the green point beside a name. */
    here: inValues.optional(),
    /** Their account here, where they have one: they may set their own PIN, and hear of a new start code. */
    user: refSchema.optional(),
    /** Their address, where they have no account: a new start code is told to it. */
    email: refSchema.optional(),
  })
  .strict();

const actSchema = z
  .object({
    id: doorId,
    label: labelsSchema,
    /** A second, smaller line of the button, for two that make nearly the same: "I had my 30 minutes". */
    hint: labelsSchema.optional(),
    /** The picture on its button. */
    icon: z.enum(PIN_ICONS).optional(),
    /** What is said once it is written: "In at {time}." Without it, its label and the time. */
    done: labelsSchema.optional(),
    /** When this act is the likely one: it stands large. It is offered at any time. */
    first: inValues.optional(),
    /** Offered only once this moment of the person's row has passed: for an act beside the others, never for one somebody must always reach. */
    only: z.object({ column: refSchema, past: z.literal(true) }).strict().optional(),
    /** The row it makes. */
    create: z.object({ table: refSchema, set: z.record(refSchema, scalarSchema) }).strict(),
  })
  .strict();
export type PinAct = z.infer<typeof actSchema>;

const writesSchema = z
  .object({
    /** The link to the person's row in `people`. */
    row: refSchema,
    /** When the press was made. */
    saidAt: refSchema,
    /** Its day at the place, and the day before it. */
    saidOn: refSchema.optional(),
    dayBefore: refSchema.optional(),
    /** The tablet's name. */
    device: refSchema,
    /** Which of the person's start codes the PIN goes back to: 1 for the first. */
    codeRound: refSchema.optional(),
    /** Why the time may not be true ({@link PIN_DOUBTS}); empty when nothing speaks against it. */
    doubt: refSchema,
    /** Whether the tablet had no signal and sent it later. */
    late: refSchema.optional(),
    /** How the row came. */
    channel: z.object({ column: refSchema, is: z.string().min(1).max(64) }).strict().optional(),
    /** The press's own key: sent twice, it makes one row. */
    key: refSchema,
  })
  .strict();

export const pinDoorSchema = z
  .object({
    id: doorId,
    title: labelsSchema,
    people: peopleSchema,
    places: z.object({ table: refSchema, name: refSchema, timeZone: refSchema }).strict(),
    /** Who looks after the tablets and start codes of a place, beside whoever may change `places`. */
    keepers: z.object({ table: refSchema, place: refSchema, user: refSchema, while: refSchema.optional() }).strict(),
    acts: z.array(actSchema).min(1).max(PIN_ACTS_MAX),
    /** After this moment of the person's row no act is likelier than another. */
    sortedUntil: refSchema.optional(),
    writes: writesSchema,
    /** What is planned for a person: the names shown "around now", and the next one after the PIN. */
    next: z
      .object({
        table: refSchema,
        row: refSchema,
        starts: refSchema,
        ends: refSchema,
        while: inValues.optional(),
        /** What it is, in a word: the job. */
        says: refSchema.optional(),
        /** How it is said: "Your shift {value}". */
        label: labelsSchema.optional(),
        /** What is said where nothing is planned. */
        none: labelsSchema.optional(),
      })
      .strict()
      .optional(),
    /** What a person reads of their own row once the PIN was right; "{value}" in a label is where the value goes. */
    shows: z
      .array(z.object({ ...shownShape, /** What opens under it by a touch: what a lead changed, and why. */ more: z.array(z.object(shownShape).strict()).min(1).max(PIN_SHOWS_MAX).optional() }).strict())
      .min(1)
      .max(PIN_SHOWS_MAX)
      .optional(),
    /** The columns of the add-on's settings table the owner turns the door with. */
    settings: z
      .object({
        /** Whether there is a tablet at all. */
        on: refSchema.optional(),
        /** How many digits a PIN has: 4, or 6. */
        digits: refSchema.optional(),
        /** Whether the names are listed; without, everybody types their number. */
        names: refSchema.optional(),
        /** Whether the list says who is there. */
        here: refSchema.optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type PinDoor = z.infer<typeof pinDoorSchema>;

export const pinDoorsSchema = z.array(pinDoorSchema).min(1).max(PIN_DOORS_MAX);

type Column = ColumnShape & { default?: unknown; unique?: boolean | undefined; rules?: Record<string, unknown> | undefined };

interface PinTable {
  ref: string;
  columns: readonly Column[];
  private?: unknown;
  access?: unknown;
  readLog?: unknown;
  special?: unknown;
}

interface PinManifest {
  pinDoors?: readonly PinDoor[] | undefined;
  addOn?: { settingsTable?: string | undefined } | undefined;
  requiredSchema?: { tables: readonly PinTable[] } | undefined;
}

/** The columns `writes` fills, by what each is for. */
export function pinWritten(door: Pick<PinDoor, 'writes'>): { as: string; column: string }[] {
  const { channel, ...rest } = door.writes;
  return [...Object.entries(rest).flatMap(([as, column]) => (column === undefined ? [] : [{ as, column }])), ...(channel === undefined ? [] : [{ as: 'channel', column: channel.column }])];
}

/** Every table a door reads or writes. */
export function pinDoorTables(door: PinDoor): string[] {
  return [...new Set([door.people.table, door.places.table, door.keepers.table, ...door.acts.map((act) => act.create.table), ...(door.next === undefined ? [] : [door.next.table])])];
}

/** The tables a door only makes rows of: nothing of them is shown, so they may be read by a role that names them alone (`access`). */
export function pinTablesOnlyWritten(door: PinDoor): Set<string> {
  const read = [door.people.table, door.places.table, door.keepers.table, ...(door.next === undefined ? [] : [door.next.table])];
  return new Set(door.acts.map((act) => act.create.table).filter((ref) => !read.includes(ref)));
}

/** Everything wrong with the PIN doors of an add-on. `decided`: whether a rule of its own fills a column. */
export function pinDoorIssues(m: PinManifest, index: TableIndex, decided: (table: string, column: string) => boolean): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const tables = new Map((m.requiredSchema?.tables ?? []).map((table) => [table.ref, table]));
  const seen = new Set<string>();
  (m.pinDoors ?? []).forEach((door, d) => {
    const issue = (path: (string | number)[], message: string) => void out.push({ path: ['pinDoors', d, ...path], message });
    if (seen.has(door.id)) issue(['id'], `"${door.id}" is declared twice`);
    seen.add(door.id);

    const onlyWritten = pinTablesOnlyWritten(door);
    const known = (ref: string, path: (string | number)[]): boolean => {
      const table = tables.get(ref);
      const named = table?.access !== undefined && !onlyWritten.has(ref);
      if (table === undefined) issue(path, `"${ref}" is not one of this add-on's tables`);
      else if (table.private === true || named || table.readLog !== undefined || table.special !== undefined) {
        issue(path, `"${ref}" is ${table.private === true ? 'private' : named ? 'read only by a role that names it' : table.readLog !== undefined ? 'read-logged' : 'special'}: a shared tablet never reaches it`);
        return false;
      }
      return table !== undefined;
    };
    const column = (table: string, ref: string, path: (string | number)[], ok: (c: Column) => boolean, what: string): Column | undefined => {
      const found = index.column(table, ref) as Column | undefined;
      if (found === undefined) issue(path, `"${table}.${ref}" is not a column`);
      else if (!ok(found)) issue(path, `"${table}.${ref}" is not ${what}`);
      return found !== undefined && ok(found) ? found : undefined;
    };
    const text = (c: Column) => c.type === 'text' && neverOnStatusPage(c) === null;
    const moment = (c: Column) => c.type === 'timestamptz';
    const flag = (c: Column) => c.type === 'bool';
    const linkTo = (table: string) => (c: Column) => c.type === 'fk' && c.references === table;
    const choice = (table: string, one: { column: string; in: readonly string[] }, path: (string | number)[]) => {
      const found = column(table, one.column, [...path, 'column'], (c) => c.type === 'enum', 'a choice');
      for (const value of one.in) if (found !== undefined && !(found.enum ?? []).includes(value)) issue([...path, 'in'], `"${value}" is not one of "${table}.${one.column}"'s values`);
    };

    const { people, places, keepers, writes, next, settings } = door;
    const placesThere = known(places.table, ['places', 'table']);
    if (placesThere) {
      column(places.table, places.name, ['places', 'name'], text, 'a text a tablet may show');
      column(places.table, places.timeZone, ['places', 'timeZone'], (c) => c.type === 'text', 'a text');
    }

    const peopleThere = known(people.table, ['people', 'table']);
    if (peopleThere) {
      column(people.table, people.who, ['people', 'who'], (c) => ['fk', 'int', 'bigint', 'text'].includes(c.type), 'a link, a number or a text that says who');
      const name = column(people.table, people.name, ['people', 'name'], text, 'a text a tablet may show');
      if (name !== undefined && personalColumn({ ref: people.table, columns: tables.get(people.table)!.columns } as never, name.ref) !== null && name.rules?.['personal'] !== true) issue(['people', 'name'], `"${people.table}.${name.ref}" reads as an address or a number of somebody: everybody at the counter reads this name`);
      column(people.table, people.place, ['people', 'place'], linkTo(places.table), `a link to "${places.table}"`);
      (people.where ?? []).forEach((one, i) => {
        const found = column(people.table, one.column, ['people', 'where', i, 'column'], (c) => ['bool', 'enum', 'text', 'int'].includes(c.type), 'a yes or no, a choice, a text or a number');
        if (found !== undefined && !fits(found, one.eq)) issue(['people', 'where', i, 'eq'], `${JSON.stringify(one.eq)} is no value of "${people.table}.${one.column}"`);
      });
      if (people.number !== undefined) column(people.table, people.number, ['people', 'number'], (c) => c.type === 'int' || c.type === 'text', 'a number or a text');
      if (people.here !== undefined) choice(people.table, people.here, ['people', 'here']);
      if (people.user !== undefined) column(people.table, people.user, ['people', 'user'], (c) => c.rules?.['staff'] === true, 'a staff column');
      if (people.email !== undefined) column(people.table, people.email, ['people', 'email'], (c) => c.type === 'text', 'a text');
      if (door.sortedUntil !== undefined) column(people.table, door.sortedUntil, ['sortedUntil'], moment, 'a moment');
      const shown = (one: { column: string; as?: 'minutes' | undefined }, path: (string | number)[]): void => {
        const found = index.column(people.table, one.column) as Column | undefined;
        if (found === undefined) return issue([...path, 'column'], `"${people.table}.${one.column}" is not a column`);
        const never = neverOnStatusPage(found) ?? (personalColumn({ ref: people.table, columns: tables.get(people.table)!.columns } as never, one.column) === null ? null : 'personal data');
        if (never !== null) issue([...path, 'column'], `"${people.table}.${one.column}" is ${never}, and a shared tablet never shows one`);
        else if (one.as === 'minutes' && found.type !== 'int') issue([...path, 'as'], `"${people.table}.${one.column}" is not a whole number of minutes`);
      };
      (door.shows ?? []).forEach((one, s) => {
        shown(one, ['shows', s]);
        (one.more ?? []).forEach((under, u) => shown(under, ['shows', s, 'more', u]));
      });
    }

    if (known(keepers.table, ['keepers', 'table'])) {
      column(keepers.table, keepers.place, ['keepers', 'place'], linkTo(places.table), `a link to "${places.table}"`);
      column(keepers.table, keepers.user, ['keepers', 'user'], (c) => c.rules?.['staff'] === true, 'a staff column: a keeper is somebody signed in');
      if (keepers.while !== undefined) column(keepers.table, keepers.while, ['keepers', 'while'], flag, 'a yes or no');
    }

    const actIds = new Set<string>();
    const written = pinWritten(door);
    if (new Set(written.map((one) => one.column)).size < written.length) issue(['writes'], 'each column of "writes" is one of its own');
    if (door.acts.every((act) => act.only !== undefined)) issue(['acts'], 'at least one act is offered at any time: only acts beside others say "only"');
    door.acts.forEach((act, a) => {
      const at = (...rest: (string | number)[]) => ['acts', a, ...rest];
      if (actIds.has(act.id)) issue(at('id'), `"${act.id}" is declared twice`);
      actIds.add(act.id);
      if (peopleThere && act.first !== undefined) choice(people.table, act.first, at('first'));
      if (peopleThere && act.only !== undefined) column(people.table, act.only.column, at('only', 'column'), (c) => moment(c) && c.nullable === true, 'a moment that may be empty');
      const ref = act.create.table;
      if (!known(ref, at('create', 'table'))) return;
      if ([people.table, places.table, keepers.table].includes(ref)) return issue(at('create', 'table'), `"${ref}" says who may stand at the tablet: a press never makes a row of it`);
      for (const [name, value] of Object.entries(act.create.set)) {
        const found = column(ref, name, at('create', 'set', name), (c) => ['bool', 'enum', 'text', 'int'].includes(c.type) && c.role !== 'pk', 'a yes or no, a choice, a text or a number');
        if (found !== undefined && !fits(found, value)) issue(at('create', 'set', name), `${JSON.stringify(value)} is no value of "${ref}.${name}"`);
        if (decided(ref, name)) issue(at('create', 'set', name), `"${ref}.${name}" is decided by a rule of its own`);
        if (written.some((one) => one.column === name)) issue(at('create', 'set', name), `"${ref}.${name}" is filled by "writes", and an act cannot say otherwise`);
      }
      const there = tables.get(ref)!;
      const filled = new Set([...Object.keys(act.create.set), ...written.map((one) => one.column)]);
      for (const one of there.columns) {
        const itself = one.role === 'pk' || one.nullable === true || one.default !== undefined || decided(ref, one.ref) || ((one.role === 'created_at' || one.role === 'updated_at') && (one.type === 'timestamptz' || one.type === 'date'));
        if (!itself && !filled.has(one.ref)) issue(at('create', 'set'), `nothing fills "${ref}.${one.ref}": name it in "set", make it nullable or give it a default`);
      }
    });

    // The columns a press is written into: of each table an act makes a row of.
    for (const ref of new Set(door.acts.map((act) => act.create.table))) {
      if (!tables.has(ref)) continue;
      const into = (name: string, as: string, ok: (c: Column) => boolean, what: string) => {
        const found = column(ref, name, ['writes', as], ok, what);
        if (found !== undefined && decided(ref, name)) issue(['writes', as], `"${ref}.${name}" is decided by a rule of its own`);
        return found;
      };
      const wide = (c: Column, width: number) => c.type === 'text' && (c.maxLength === undefined || c.maxLength >= width);
      into(writes.row, 'row', linkTo(people.table), `a link to "${people.table}"`);
      into(writes.saidAt, 'saidAt', moment, 'a moment');
      if (writes.saidOn !== undefined) into(writes.saidOn, 'saidOn', (c) => c.type === 'date', 'a day');
      if (writes.dayBefore !== undefined) into(writes.dayBefore, 'dayBefore', (c) => c.type === 'date', 'a day');
      into(writes.device, 'device', (c) => wide(c, PIN_DEVICE_WIDTH), `a text of ${String(PIN_DEVICE_WIDTH)} characters`);
      if (writes.codeRound !== undefined) into(writes.codeRound, 'codeRound', (c) => c.type === 'int', 'a whole number');
      if (writes.late !== undefined) into(writes.late, 'late', flag, 'a yes or no');
      const doubt = into(writes.doubt, 'doubt', (c) => c.nullable === true && (c.type === 'enum' || wide(c, 16)), 'a choice or a text that may be empty');
      if (doubt?.type === 'enum') for (const why of PIN_DOUBTS) if (!(doubt.enum ?? []).includes(why)) issue(['writes', 'doubt'], `"${ref}.${writes.doubt}" has no value "${why}": it keeps ${PIN_DOUBTS.map((one) => `"${one}"`).join(', ')}`);
      if (writes.channel !== undefined) {
        const { is } = writes.channel;
        const channel = into(writes.channel.column, 'channel', (c) => c.type === 'enum' || wide(c, is.length), 'a choice or a text');
        if (channel !== undefined && !fits(channel, is)) issue(['writes', 'channel', 'is'], `"${is}" is not one of "${ref}.${writes.channel.column}"'s values`);
      }
      const key = into(writes.key, 'key', (c) => wide(c, PIN_KEY_WIDTH), `a text of ${String(PIN_KEY_WIDTH)} characters`);
      if (key !== undefined && key.unique !== true) issue(['writes', 'key'], `"${ref}.${writes.key}" is not unique: a press sent twice would be written twice. Say "unique": true on the column`);
    }

    if (next !== undefined && known(next.table, ['next', 'table'])) {
      column(next.table, next.row, ['next', 'row'], linkTo(people.table), `a link to "${people.table}"`);
      column(next.table, next.starts, ['next', 'starts'], moment, 'a moment');
      column(next.table, next.ends, ['next', 'ends'], moment, 'a moment');
      if (next.while !== undefined) choice(next.table, next.while, ['next', 'while']);
      if (next.says !== undefined) {
        const says = column(next.table, next.says, ['next', 'says'], text, 'a text a tablet may show');
        if (says !== undefined && personalColumn({ ref: next.table, columns: tables.get(next.table)!.columns } as never, says.ref) !== null) issue(['next', 'says'], `"${next.table}.${says.ref}" is personal data, and a shared tablet never shows one`);
      }
    }

    if (settings !== undefined) {
      const table = m.addOn?.settingsTable;
      if (table === undefined) return issue(['settings'], 'the add-on has no settings table ("addOn.settingsTable")');
      for (const as of ['on', 'names', 'here'] as const) if (settings[as] !== undefined) column(table, settings[as], ['settings', as], flag, 'a yes or no');
      if (settings.digits !== undefined) column(table, settings.digits, ['settings', 'digits'], (c) => c.type === 'int' || c.type === 'enum', 'a number or a choice');
      if (settings.names !== undefined && people.number === undefined) issue(['settings', 'names'], 'without names everybody types their number: name its column in "people.number"');
      if (settings.here !== undefined && people.here === undefined) issue(['settings', 'here'], 'say when somebody is there in "people.here"');
    }
  });
  return out;
}

/** Whether a value written in a manifest is one a column takes. */
function fits(column: Column, value: string | number | boolean): boolean {
  if (column.type === 'bool') return typeof value === 'boolean';
  if (column.type === 'enum') return typeof value === 'string' && (column.enum ?? []).includes(value);
  if (column.type === 'int') return typeof value === 'number' && Number.isInteger(value);
  return column.type === 'text' && typeof value === 'string' && value.length <= (column.maxLength ?? value.length);
}

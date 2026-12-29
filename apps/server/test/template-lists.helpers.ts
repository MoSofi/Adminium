// SPDX-License-Identifier: MIT
/**
 * A travel company whose trips are made from plans, for the tests of
 * `fromTemplate` with several lists: a plan has days, parts and rooms, and a
 * trip made from it gets its own of each. The columns copied are of every
 * kind a column may be: a text in several languages (json), yes and no,
 * money, a number with decimals, a day, a time, a moment, a word from a
 * closed list, a link to another table, and all of them left empty.
 */
import { TEMPLATE_LISTS_FLOOR } from '@adminium/manifest';

import { wholeServer, type Dialect, type WholeServer } from './whole-server.helpers.js';

type Doc = Record<string, unknown>;

const id = { ref: 'id', type: 'int', role: 'pk' };
const en = (text: string) => ({ 'en-US': text });
const fk = (ref: string, references: string, more: Doc = {}) => ({ ref, type: 'fk', references, ...more });

export const LISTS = [
  { column: 'plan_id', tasks: 'plan_days', children: 'trip_days', copy: ['day', 'title', 'free'] },
  { column: 'plan_id', tasks: 'plan_parts', children: 'trip_parts', copy: ['day', 'position', 'kind', 'title', 'cost', 'hours', 'on_day', 'starts', 'checked_at', 'guide_id'] },
  { column: 'rooms_plan_id', tasks: 'plan_rooms', children: 'trip_rooms', copy: ['title', 'price', 'units'] },
];

const DAY = [{ ref: 'day', type: 'int', default: 1 }, { ref: 'title', type: 'json', nullable: true }, { ref: 'free', type: 'bool', nullable: true }];
const PART = [
  { ref: 'day', type: 'int', default: 1 },
  { ref: 'position', type: 'int', default: 0 },
  { ref: 'kind', type: 'text', maxLength: 20, nullable: true },
  { ref: 'title', type: 'text', maxLength: 80 },
  { ref: 'cost', type: 'money', nullable: true },
  { ref: 'hours', type: 'decimal', scale: 2, nullable: true },
  { ref: 'on_day', type: 'date', nullable: true },
  { ref: 'starts', type: 'time', nullable: true },
  { ref: 'checked_at', type: 'timestamptz', nullable: true },
  fk('guide_id', 'guides', { nullable: true }),
];
const ROOM = [{ ref: 'title', type: 'text', maxLength: 80 }, { ref: 'price', type: 'money', nullable: true }, { ref: 'units', type: 'int', default: 1 }];
/** A trip takes fifty rooms of a kind at most; a plan may say more, and no trip is made from it. */
const UNITS = { ref: 'units', type: 'int', default: 1, rules: { validation: { max: 50 } } };
const KIND = { ref: 'kind', type: 'enum', enum: ['walk', 'meal', 'night'], nullable: true };

/** The app. `lists: 'none'` leaves the word out; `hung` hangs totals, a formula, a copy and a rule on the copied rows. */
export function tripsApp(options: { lists?: 'all' | 'none' | 'first'; hung?: boolean; over?: Doc } = {}): Doc {
  const hung = options.hung === true;
  const total = (ref: string, from: string, sum: string) => ({ ref, type: 'money', nullable: true, rules: { rollup: { from, via: 'trip_id', sum } } });
  const lists = options.lists ?? 'all';
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'travel',
    name: 'Travel',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'Trips.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: TEMPLATE_LISTS_FLOOR },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'guides', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }] },
        { ref: 'plans', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }] },
        { ref: 'plan_days', columns: [id, fk('plan_id', 'plans'), ...DAY] },
        { ref: 'plan_parts', columns: [id, fk('plan_id', 'plans'), ...PART] },
        { ref: 'plan_rooms', columns: [id, fk('plan_id', 'plans'), ...ROOM] },
        { ref: 'orders', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'plan', type: 'int', default: 1 }] },
        {
          ref: 'trips',
          columns: [
            id,
            { ref: 'name', type: 'text', maxLength: 80 },
            fk('plan_id', 'plans', { nullable: true }),
            fk('rooms_plan_id', 'plans', { nullable: true }),
            { ref: 'starts_on', type: 'date', nullable: true },
            ...(hung ? [total('parts_total', 'trip_parts', 'cost'), total('rooms_total', 'trip_rooms', 'amount')] : []),
          ],
          ...(lists === 'none' ? {} : { fromTemplate: lists === 'all' ? LISTS : LISTS[0] }),
        },
        { ref: 'trip_days', columns: [id, fk('trip_id', 'trips'), ...DAY, ...(hung ? [{ ref: 'starts_on', type: 'date', nullable: true, rules: { copy: { via: 'trip_id', from: 'starts_on', mode: 'always' } } }] : [])] },
        { ref: 'trip_parts', columns: [id, fk('trip_id', 'trips'), ...PART.filter((column) => column.ref !== 'kind'), KIND] },
        { ref: 'trip_rooms', columns: [id, fk('trip_id', 'trips'), ...ROOM.filter((column) => column.ref !== 'units'), UNITS, ...(hung ? [{ ref: 'amount', type: 'money', nullable: true, rules: { formula: { mul: ['price', 'units'] } } }] : [])] },
        { ref: 'notes', columns: [id, { ref: 'text', type: 'text', maxLength: 80 }] },
      ],
    },
    automations: [
      {
        key: 'order-trip',
        name: en('An order gets its trip'),
        enabled: true,
        trigger: { kind: 'record', event: 'created', table: 'orders' },
        graph: { version: 1, nodes: [{ id: 't', kind: 'trigger', title: 'An order' }, { id: 'a', kind: 'action', title: 'Its trip', action: { kind: 'record.create', table: 'trips', values: { name: '{{record.name}}', plan_id: '{{record.plan}}' } } }] },
      },
      ...(hung
        ? [
            {
              key: 'meal-note',
              name: en('A meal is noted'),
              enabled: true,
              trigger: { kind: 'record', event: 'created', table: 'trip_parts' },
              graph: { version: 1, nodes: [{ id: 't', kind: 'trigger', title: 'A part' }, { id: 'a', kind: 'action', title: 'Note it', action: { kind: 'record.create', table: 'notes', values: { text: '{{record.title}}' } } }] },
            },
          ]
        : []),
    ],
    pages: [{ ref: 'travel-trips', template: 'page-crud', title: { key: 'p', fallback: 'Trips' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'trips' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
    ...options.over,
  };
}

/** Eight languages of one title, with what each engine's JSON could trip over. */
export const TITLE = {
  'en-US': 'Day one: "the old town"',
  'de-DE': 'Erster Tag: Straße & Brücke',
  'fr-FR': 'Premier jour : l’arrivée',
  'cs-CZ': 'První den: příjezd',
  'da-DK': 'Første dag: ankomst',
  'ar-EG': 'اليوم الأول: الوصول',
  'zh-CN': '第一天：抵达',
  'zh-TW': '第一天：抵達',
};

export interface Travel extends WholeServer {
  real: (ref: string) => string;
  count: (ref: string) => Promise<number>;
  /** Rows of a plan, written straight into the database. */
  put: (ref: string, rows: Doc[]) => Promise<void>;
}

export async function travel(dialect: Dialect, manifest: Doc, options: Parameters<typeof wholeServer>[2] = {}): Promise<Travel> {
  const s = await wholeServer(dialect, manifest, options);
  const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
  const literal = (value: unknown): string => {
    if (value === null || value === undefined) return 'NULL';
    if (typeof value === 'number') return String(value);
    if (typeof value === 'boolean') return dialect === 'postgres' ? String(value) : value ? '1' : '0';
    const plain = typeof value === 'string' ? value : JSON.stringify(value);
    // A moment as MySQL's `datetime` takes it: the same clock, without the zone's letter.
    const text = (dialect === 'mysql' && /^\d{4}-\d\d-\d\dT[\d:]+Z$/.test(plain) ? plain.replace('T', ' ').replace('Z', '') : plain).replaceAll("'", "''");
    // MySQL reads a backslash in a literal as an escape of its own.
    return `'${dialect === 'mysql' ? text.replaceAll('\\', '\\\\') : text}'`;
  };
  return {
    ...s,
    real,
    count: async (ref) => Number((await s.rows(`SELECT COUNT(*) AS n FROM ${real(ref)}`))[0]!['n']),
    put: async (ref, rows) => {
      const columns = Object.keys(rows[0]!);
      const name = (column: string) => (dialect === 'mysql' ? `\`${column}\`` : `"${column}"`);
      await s.rows(`INSERT INTO ${real(ref)} (${columns.map(name).join(', ')}) VALUES ${rows.map((row) => `(${columns.map((column) => literal(row[column])).join(', ')})`).join(', ')}`);
    },
  };
}

/** `n` days, parts or rooms of a plan, plain ones. */
export const plainDays = (plan: number, n: number) => Array.from({ length: n }, (_, at) => ({ plan_id: plan, day: at + 1, title: { 'en-US': `Day ${String(at + 1)}` }, free: at % 7 === 0 }));
export const plainParts = (plan: number, n: number) => Array.from({ length: n }, (_, at) => ({ plan_id: plan, day: Math.floor(at / 2) + 1, position: at % 2, kind: 'meal', title: `Part ${String(at + 1)}`, cost: 12.5 }));
export const plainRooms = (plan: number, n: number) => Array.from({ length: n }, (_, at) => ({ plan_id: plan, title: `Room ${String(at + 1)}`, price: 80, units: 2 }));

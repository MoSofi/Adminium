// SPDX-License-Identifier: MIT
/**
 * A class studio with two places, as a small app: weekly slots, the classes
 * made from them, closures, refusals, bookings with places, a studio's, a
 * place's and a kind of class's own booking rules, and teachers paid by a
 * rule. What the timetable tests run on, on every engine.
 */
import { wholeServer, type Dialect, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const fk = (ref: string, references: string, more: Record<string, unknown> = {}) => ({ ref, type: 'fk', references, ...more });
const text = (ref: string, maxLength = 80, more: Record<string, unknown> = {}) => ({ ref, type: 'text', maxLength, ...more });
const int = (ref: string, more: Record<string, unknown> = {}) => ({ ref, type: 'int', ...more });
const bool = (ref: string, value = false) => ({ ref, type: 'bool', default: value });
const at = (ref: string, more: Record<string, unknown> = {}) => ({ ref, type: 'timestamptz', ...more });
const date = (ref: string, more: Record<string, unknown> = {}) => ({ ref, type: 'date', ...more });
const opt = { nullable: true };
const always = (via: string, from: string, more: Record<string, unknown> = {}) => ({ rules: { copy: { via, from, mode: 'always', ...more } } });
const setting = (column: string) => ({ table: 'settings', column });
const ownRules = [int('cancel_hours', opt), int('list_hours', opt), int('open_days', opt)];
const byPlace = [{ through: { table: 'place_staff', link: 'place_id', on: 'place_id', user: 'user_id' } }];

/** The word, as a class studio says it. */
export const TIMETABLE = {
  slots: { table: 'slots', link: 'slot_id', day: 'slot_on', weekday: 'weekday', starts: 'starts', minutes: 'minutes', from: 'from_on', until: 'until_on', active: 'active', since: 'changes_from', place: 'place_id' },
  time: { start: 'starts_at', end: 'ends_at', byHand: 'time_by_hand' },
  carries: [
    { byHand: 'room_by_hand', columns: [{ column: 'room_id', from: 'room_id' }] },
    { byHand: 'places_by_hand', columns: [{ column: 'places', from: 'places' }, { column: 'online_places', from: 'online_places' }] },
    { byHand: 'kind_by_hand', columns: [{ column: 'kind_id', from: 'kind_id' }], kept: true },
  ],
  person: { column: 'teacher_id', from: 'teacher_id', usual: 'usual_teacher_id' },
  ahead: setting('weeks_ahead'),
  state: { column: 'state', open: 'planned', cancelled: 'cancelled' },
  held: ['booked', 'waiting'],
  place: 'place_id',
  closures: { table: 'closures', from: 'from_on', to: 'to_on', active: 'active', place: 'place_id' },
  refusals: { table: 'not_made', link: 'slot_id', day: 'slot_on', reason: 'reason', reasons: [{ resource: 'teacher_id', value: 'teacher' }, { resource: 'room_id', value: 'room' }], other: 'other', detail: 'detail', seen: 'seen' },
  refresh: ['teacher_id'],
  rules: [
    { column: 'opens_at', opens: { days: [{ via: 'kind_id', column: 'open_days' }, { via: 'place_id', column: 'open_days' }, setting('open_days')], weekly: { when: setting('opening'), is: 'weekly', weekday: setting('release_day'), time: setting('release_time') } } },
    { column: 'members_open_at', of: 'opens_at', hoursBefore: [setting('members_earlier')] },
    { column: 'cancel_until', hoursBefore: [{ via: 'kind_id', column: 'cancel_hours' }, { via: 'place_id', column: 'cancel_hours' }, setting('cancel_hours')], neverEarlier: true },
    { column: 'list_until', hoursBefore: [{ via: 'kind_id', column: 'list_hours' }, { via: 'place_id', column: 'list_hours' }, setting('list_hours')] },
    { column: 'list_on', takes: [{ via: 'kind_id', column: 'list_on' }] },
    { column: 'fee', takes: [setting('fee')] },
    { column: 'online_places', of: 'places', less: [{ via: 'kind_id', column: 'kept_back' }] },
  ],
};

export function studioManifest(change: (tables: Record<string, Record<string, unknown>>, add: (table: Record<string, unknown>) => void) => void = () => undefined): Record<string, unknown> {
  const tables: Record<string, unknown>[] = [
    {
      ref: 'settings',
      columns: [
        id, text('name', 80, opt), { ref: 'opening', type: 'enum', enum: ['rolling', 'weekly'], default: 'rolling' }, int('open_days', { default: 14 }),
        { ref: 'release_day', type: 'enum', enum: WEEK, default: 'sun' }, text('release_time', 5, opt), int('members_earlier', { default: 24 }), int('weeks_ahead', { default: 3 }),
        int('cancel_hours', { default: 12 }), int('list_hours', { default: 2 }), { ref: 'fee', type: 'money', default: 0 },
      ],
    },
    { ref: 'places', keyField: 'name', belongs: [{ through: { table: 'place_staff', link: 'place_id', user: 'user_id' } }], columns: [id, text('name'), ...ownRules] },
    { ref: 'place_staff', columns: [id, fk('place_id', 'places'), text('user_id', 64, { rules: { staff: true } })] },
    { ref: 'rooms', keyField: 'name', belongs: byPlace, columns: [id, fk('place_id', 'places'), text('name')] },
    { ref: 'kinds', keyField: 'name', columns: [id, text('name'), int('kept_back', { default: 0 }), bool('list_on', true), ...ownRules] },
    { ref: 'pay_rules', keyField: 'name', columns: [id, text('name'), { ref: 'base', type: 'money', default: 0 }] },
    { ref: 'teachers', keyField: 'name', columns: [id, text('name'), text('user_id', 64, { ...opt, rules: { staff: true } }), fk('pay_rule_id', 'pay_rules', opt)] },
    { ref: 'teacher_places', columns: [id, fk('teacher_id', 'teachers'), fk('place_id', 'places')] },
    {
      ref: 'slots',
      belongs: byPlace,
      columns: [
        id, fk('kind_id', 'kinds'), fk('room_id', 'rooms'), fk('place_id', 'places', { ...opt, ...always('room_id', 'place_id') }), fk('teacher_id', 'teachers', opt), { ref: 'weekday', type: 'enum', enum: WEEK },
        text('starts', 5), int('minutes', { default: 50 }), int('places', { default: 10 }), int('online_places', opt), date('from_on', opt), date('until_on', opt), date('changes_from', opt), bool('active', true),
      ],
    },
    { ref: 'closures', belongs: byPlace, columns: [id, fk('place_id', 'places', opt), date('from_on'), date('to_on'), text('reason'), bool('active', true)] },
    {
      ref: 'classes',
      keyField: 'title',
      // Its place's staff, and its teacher; the front desk and the manager of the place may put another teacher of the place on it.
      belongs: [...byPlace, { column: 'teacher_id', person: 'user_id', standIn: { roles: ['manager', 'desk'], place: 'place_id', among: { table: 'teacher_places', link: 'teacher_id', place: 'place_id' } } }],
      unique: [['slot_id', 'slot_on']],
      occupies: { resource: ['teacher_id', 'room_id'], start: 'starts_at', end: 'ends_at', countWhere: { column: 'state', values: ['planned', 'taught'] } },
      timetable: TIMETABLE,
      states: { column: 'state', initial: 'planned', moves: { planned: ['taught', 'cancelled'], taught: [], cancelled: [] }, lock: { when: ['cancelled'], except: ['note'] }, noDelete: { when: ['taught', 'cancelled'] } },
      columns: [
        id, fk('slot_id', 'slots', opt), date('slot_on', opt), fk('kind_id', 'kinds'), text('title', 80, { ...opt, rules: { copy: { via: 'kind_id', from: 'name' } } }), fk('room_id', 'rooms'), fk('place_id', 'places', { ...opt, ...always('room_id', 'place_id') }),
        fk('teacher_id', 'teachers', opt), fk('usual_teacher_id', 'teachers', opt), at('starts_at'), at('ends_at'), int('places'), int('online_places', opt),
        at('opens_at', opt), at('members_open_at', opt), at('cancel_until', opt), at('list_until', opt), bool('list_on', true), { ref: 'fee', type: 'money', default: 0 },
        bool('time_by_hand'), bool('room_by_hand'), bool('places_by_hand'), bool('kind_by_hand'), text('note', 80, opt),
        { ref: 'state', type: 'enum', enum: ['planned', 'taught', 'cancelled'], default: 'planned' },
        int('booked', { default: 0, rules: { rollup: { from: 'bookings', via: 'class_id', sum: 'takes' } } }),
        int('waiting', { default: 0 }),
        fk('pay_rule_id', 'pay_rules', { ...opt, ...always('teacher_id', 'pay_rule_id') }),
        { ref: 'pay_base', type: 'money', ...opt, ...always('pay_rule_id', 'base') },
      ],
    },
    { ref: 'not_made', belongs: byPlace, unique: [['slot_id', 'slot_on']], columns: [id, fk('slot_id', 'slots'), fk('place_id', 'places', { ...opt, ...always('slot_id', 'place_id') }), date('slot_on'), { ref: 'reason', type: 'enum', enum: ['teacher', 'room', 'other'] }, text('detail', 200, opt), bool('seen')] },
    {
      ref: 'bookings',
      belongs: [...byPlace, { via: 'class_id' }],
      capacity: { kind: 'parent', via: 'class_id', size: { column: 'places' }, countWhere: { column: 'state', values: ['booked'] }, lockBy: 'class_id' },
      columns: [
        id, fk('class_id', 'classes'), text('who'), { ref: 'state', type: 'enum', enum: ['booked', 'cancelled'], default: 'booked' }, int('takes', { default: 0, rules: { formula: { if: [{ eq: ['state', 'booked'] }, 1, 0] } } }),
        fk('place_id', 'places', { ...opt, ...always('class_id', 'place_id', { follow: true }) }), at('starts_at', { ...opt, ...always('class_id', 'starts_at', { follow: true }) }), at('cancel_until', { ...opt, ...always('class_id', 'cancel_until', { follow: true }) }),
      ],
    },
  ];
  change(Object.fromEntries(tables.map((table) => [table['ref'] as string, table])), (table) => void tables.push(table));
  const grants = (table: string, ...actions: string[]) => actions.map((action) => `table:@${table}:${action}`);
  const own = { reach: 'own' };
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'studio',
    name: 'Studio',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'Classes.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.4.9' },
    requiredSchema: { prefixed: true, tables },
    roles: [
      { key: 'desk', name: 'Front desk', permissions: ['app:@:staff', ...['places', 'rooms', 'kinds', 'teachers', 'classes'].flatMap((table) => grants(table, 'read')), ...grants('classes', 'create', 'update')], limits: { classes: { rows: { read: own, update: own } } } },
      { key: 'teacher', name: 'Teacher', permissions: ['app:@:staff', ...['teachers', 'classes'].flatMap((table) => grants(table, 'read')), ...grants('classes', 'update')], limits: { classes: { rows: { read: own, update: own } } } },
      {
        key: 'manager',
        name: 'Manager',
        permissions: ['app:@:staff', ...['settings', 'places', 'rooms', 'kinds', 'teachers', 'slots', 'classes', 'closures', 'not_made', 'bookings'].flatMap((table) => grants(table, 'read')), ...['slots', 'classes', 'closures', 'bookings'].flatMap((table) => grants(table, 'create', 'update', 'delete'))],
        limits: { ...Object.fromEntries(['slots', 'classes', 'closures', 'bookings'].map((table) => [table, { rows: { read: own, update: own, delete: own } }])), ...Object.fromEntries(['not_made', 'rooms', 'places'].map((table) => [table, { rows: { read: own } }])) },
      },
    ],
    pages: [{ ref: 'studio-classes', template: 'page-crud', title: { key: 'p', fallback: 'Classes' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'classes' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  };
}

export interface Studio extends WholeServer {
  real: (ref: string) => string;
  /** A row made through the data route by the owner (or `who`), whole. */
  add: (ref: string, values: Record<string, unknown>, who?: string) => Promise<Record<string, unknown>>;
  /** A slot's classes by the day each stands for, in the app's own words. */
  classes: (slot: unknown) => Promise<StudioClass[]>;
  refusals: (slot: unknown) => Promise<{ day: string; reason: string; detail: string | null; seen: boolean }[]>;
}

export interface StudioClass {
  id: number;
  day: string | null;
  start: string;
  end: string;
  state: string;
  room: number;
  teacher: number | null;
  usual: number | null;
  places: number;
  online: number | null;
  kind: number;
  title: string;
  opens: string | null;
  members: string | null;
  cancel: string | null;
  list: string | null;
  listOn: boolean;
  fee: number;
  pay: number | null;
  booked: number;
}

const iso = (value: unknown): string | null => (value === null || value === undefined ? null : new Date(value as string).toISOString());
const dayOf = (value: unknown): string | null => (value === null || value === undefined ? null : value instanceof Date ? `${String(value.getFullYear())}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}` : String(value).slice(0, 10));
const num = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));
const yes = (value: unknown): boolean => value === true || value === 1 || value === '1';

/** The studio, open for business in Berlin: two places, a room or two each, three teachers, two kinds of class. */
export async function studio(dialect: Dialect, change?: Parameters<typeof studioManifest>[0], people: Record<string, readonly string[]> = {}): Promise<Studio> {
  const s = await wholeServer(dialect, studioManifest(change), { people: { mia: ['manager'], ...people } });
  await s.meta.db.updateTable('adminium_connections').set({ timezone: 'Europe/Berlin' }).where('id', '=', s.connectionId).execute();
  const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
  const add: Studio['add'] = async (ref, values, who = 'owner') => {
    const reply = await s.make(who, ref, values);
    if (reply.statusCode !== 201) throw new Error(`${ref}: ${reply.body}`);
    return (JSON.parse(reply.body) as { data: Record<string, unknown> }).data;
  };
  await add('settings', { name: 'Hafen' });
  for (const name of ['North', 'South']) await add('places', { name });
  await add('place_staff', { place_id: 1, user_id: s.ids['mia'] });
  for (const [place_id, name] of [[1, 'Blue'], [1, 'Red'], [2, 'Green']] as const) await add('rooms', { place_id, name });
  for (const name of ['Anna', 'Ole', 'Tim']) await add('teachers', { name });
  await add('kinds', { name: 'Reformer' });
  await add('kinds', { name: 'Barre', kept_back: 2 });
  const classes: Studio['classes'] = async (slot) => {
    const rows = await s.rows(`SELECT * FROM ${real('classes')} WHERE ${slot === null ? 'slot_id IS NULL' : `slot_id = ${String(slot)}`} ORDER BY slot_on, id`);
    return rows.map((row) => ({
      id: Number(row['id']), day: dayOf(row['slot_on']), start: iso(row['starts_at'])!, end: iso(row['ends_at'])!, state: String(row['state']), room: Number(row['room_id']), teacher: num(row['teacher_id']), usual: num(row['usual_teacher_id']),
      places: Number(row['places']), online: num(row['online_places']), kind: Number(row['kind_id']), title: String(row['title']), opens: iso(row['opens_at']), members: iso(row['members_open_at']), cancel: iso(row['cancel_until']), list: iso(row['list_until']),
      listOn: yes(row['list_on']), fee: Number(row['fee']), pay: num(row['pay_base']), booked: Number(row['booked']),
    }));
  };
  const refusals: Studio['refusals'] = async (slot) =>
    (await s.rows(`SELECT * FROM ${real('not_made')} WHERE slot_id = ${String(slot)} ORDER BY slot_on`)).map((row) => ({ day: dayOf(row['slot_on'])!, reason: String(row['reason']), detail: (row['detail'] as string | null) ?? null, seen: yes(row['seen']) }));
  return { ...s, real, add, classes, refusals };
}

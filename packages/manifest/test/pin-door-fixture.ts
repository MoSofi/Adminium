// SPDX-License-Identifier: MIT
/** A small rota add-on with a tablet at the door: two places, people who may work at both, their taps, and what is planned. */
import { PIN_DOORS_FLOOR } from '../src/index.js';
import { KIT } from './add-on-kit-fixture.js';

export type Doc = Record<string, any>;

const id = { ref: 'id', type: 'int', role: 'pk' };
const staff = (ref: string) => ({ ref, type: 'text', maxLength: 36, nullable: true, rules: { staff: true } });
const fk = (ref: string, references: string) => ({ ref, type: 'fk', references });
const said = (en: string, de: string) => ({ 'en-US': en, 'de-DE': de });

export const ROTA_TABLES: readonly Doc[] = [
  { ref: 'places', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'time_zone', type: 'text', maxLength: 64, default: 'Europe/Berlin' }] },
  { ref: 'persons', columns: [id, { ref: 'full_name', type: 'text', maxLength: 120 }] },
  {
    ref: 'members',
    columns: [
      id,
      fk('person_id', 'persons'),
      fk('place_id', 'places'),
      { ref: 'short_name', type: 'text', maxLength: 60 },
      { ref: 'staff_no', type: 'int', nullable: true },
      { ref: 'active', type: 'bool', default: true },
      { ref: 'lead', type: 'bool', default: false },
      staff('user_id'),
      { ref: 'mail', type: 'text', maxLength: 200, nullable: true, rules: { personal: true } },
      { ref: 'clock_state', type: 'enum', enum: ['out', 'in', 'break'], default: 'out' },
      { ref: 'since', type: 'timestamptz', nullable: true },
      { ref: 'ask_at', type: 'timestamptz', nullable: true },
      { ref: 'break_due_at', type: 'timestamptz', nullable: true },
      { ref: 'week_minutes', type: 'int', nullable: true },
      { ref: 'changed_day', type: 'date', nullable: true },
      { ref: 'changed_minutes', type: 'int', nullable: true },
      { ref: 'changed_why', type: 'text', maxLength: 200, nullable: true },
    ],
  },
  {
    ref: 'taps',
    columns: [
      id,
      fk('member_id', 'members'),
      { ref: 'kind', type: 'enum', enum: ['in', 'break', 'back', 'out'] },
      { ref: 'break_said', type: 'bool', default: false },
      { ref: 'said_at', type: 'timestamptz' },
      { ref: 'said_on', type: 'date', nullable: true },
      { ref: 'said_prev', type: 'date', nullable: true },
      { ref: 'device', type: 'text', maxLength: 80, nullable: true },
      { ref: 'code_round', type: 'int', nullable: true },
      { ref: 'doubt', type: 'enum', enum: ['before-seen', 'ahead', 'clock'], nullable: true },
      { ref: 'late', type: 'bool', default: false },
      { ref: 'via', type: 'enum', enum: ['tablet', 'phone', 'lead'], default: 'lead' },
      { ref: 'client_key', type: 'text', maxLength: 64, nullable: true, unique: true },
    ],
  },
  {
    ref: 'shifts',
    columns: [id, fk('member_id', 'members'), { ref: 'starts_at', type: 'timestamptz' }, { ref: 'ends_at', type: 'timestamptz' }, { ref: 'week_state', type: 'enum', enum: ['draft', 'published'], default: 'draft' }, { ref: 'job', type: 'text', maxLength: 60, nullable: true }],
  },
  {
    ref: 'settings',
    columns: [id, { ref: 'tablet', type: 'bool', default: true }, { ref: 'digits', type: 'int', default: 4 }, { ref: 'names', type: 'bool', default: true }, { ref: 'who_is_in', type: 'bool', default: true }],
  },
];

export const CLOCK_DOOR: Doc = {
  id: 'clock',
  title: said('Clock in and out', 'Kommen und Gehen'),
  people: { table: 'members', who: 'person_id', name: 'short_name', place: 'place_id', where: [{ column: 'active', eq: true }], number: 'staff_no', here: { column: 'clock_state', in: ['in', 'break'] }, user: 'user_id', email: 'mail' },
  places: { table: 'places', name: 'name', timeZone: 'time_zone' },
  keepers: { table: 'members', place: 'place_id', user: 'user_id', while: 'lead' },
  acts: [
    { id: 'in', icon: 'in', done: said('In at {time}.', 'Gekommen um {time}.'), label: said('In', 'Kommen'), first: { column: 'clock_state', in: ['out'] }, create: { table: 'taps', set: { kind: 'in' } } },
    { id: 'break', icon: 'break', done: said('Break since {time}.', 'Pause seit {time}.'), label: said('Break', 'Pause'), first: { column: 'clock_state', in: ['in'] }, create: { table: 'taps', set: { kind: 'break' } } },
    { id: 'back', icon: 'back', done: said('Back at {time}.', 'Zurück um {time}.'), label: said('Back', 'Zurück'), first: { column: 'clock_state', in: ['break'] }, create: { table: 'taps', set: { kind: 'back' } } },
    { id: 'out', icon: 'out', done: said('Out at {time}.', 'Gegangen um {time}.'), label: said('Out', 'Gehen'), first: { column: 'clock_state', in: ['in', 'break'] }, create: { table: 'taps', set: { kind: 'out' } } },
    { id: 'out-rested', icon: 'out', done: said('Out at {time}.', 'Gegangen um {time}.'), label: said('Out', 'Gehen'), hint: said('I had my 30 minutes', 'Ich hatte meine 30 Minuten'), only: { column: 'break_due_at', past: true }, create: { table: 'taps', set: { kind: 'out', break_said: true } } },
  ],
  sortedUntil: 'ask_at',
  writes: { row: 'member_id', saidAt: 'said_at', saidOn: 'said_on', dayBefore: 'said_prev', device: 'device', codeRound: 'code_round', doubt: 'doubt', late: 'late', channel: { column: 'via', is: 'tablet' }, key: 'client_key' },
  next: { table: 'shifts', row: 'member_id', starts: 'starts_at', ends: 'ends_at', while: { column: 'week_state', in: ['published'] }, says: 'job', label: said('Your shift {value}', 'Ihre Schicht {value}'), none: said('No shift planned', 'Keine Schicht geplant') },
  shows: [
    { column: 'since', label: said('In since {value}', 'Da seit {value}') },
    { column: 'week_minutes', label: said('This week {value}', 'Diese Woche {value}'), as: 'minutes' },
    { column: 'changed_day', label: said('Your lead changed {value}', 'Ihre Leitung hat {value} geändert'), more: [
      { column: 'changed_minutes', label: said('That day {value}', 'An dem Tag {value}'), as: 'minutes' },
      { column: 'changed_why', label: said('“{value}”', '„{value}“') },
    ] },
  ],
  settings: { on: 'tablet', digits: 'digits', names: 'names', here: 'who_is_in' },
};

/** The add-on, changed by `change`. */
export function rota(change: (doc: Doc) => void = () => undefined): Doc {
  const doc: Doc = {
    ...(structuredClone(KIT) as unknown as Doc),
    key: 'rota',
    name: 'Rota',
    compatibility: { minAdminiumVersion: PIN_DOORS_FLOOR },
    addOn: { attaches: [{ app: '*', range: '*' }], connect: { kind: 'none' }, hostApi: 1, settingsTable: 'settings' },
    requiredSchema: { prefixed: true, tables: structuredClone(ROTA_TABLES) },
    pages: [{ ref: 'rota-taps', template: 'page-crud', title: { key: 'rota.taps', fallback: 'Taps' }, nav: { group: 'manage', icon: 'box', order: 1 }, bindings: { main: 'taps' } }],
    roles: [
      { key: 'planner', name: 'Planner', permissions: ['table:@places:read', 'table:@places:update', 'table:@members:read', 'table:@members:update', 'table:@taps:read'] },
      { key: 'worker', name: 'Worker', permissions: ['table:@members:read'] },
    ],
    pinDoors: [structuredClone(CLOCK_DOOR)],
  };
  change(doc);
  return doc;
}

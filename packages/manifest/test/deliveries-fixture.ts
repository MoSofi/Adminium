// SPDX-License-Identifier: MIT
/** An add-on whose rows are people's: runs a driver drives, their stops, the proof of each, and shifts of a rota. */
import { ADD_ON_ROWS_FLOOR } from '../src/index.js';
import { KIT } from './add-on-kit-fixture.js';

type Doc = Record<string, unknown>;

const id = { ref: 'id', type: 'int', role: 'pk' };
const staff = (ref: string) => ({ ref, type: 'text', maxLength: 36, nullable: true, rules: { staff: true } });
const fk = (ref: string, references: string) => ({ ref, type: 'fk', references });

export const DELIVERY_TABLES: readonly Doc[] = [
  { ref: 'runs', columns: [id, { ref: 'day', type: 'date' }, staff('driver_id'), staff('planned_by')], belongs: [{ column: 'driver_id' }] },
  {
    ref: 'stops',
    columns: [id, fk('run_id', 'runs'), { ref: 'state', type: 'enum', enum: ['planned', 'out', 'done'] }, { ref: 'label', type: 'text', maxLength: 120 }, { ref: 'margin', type: 'int', nullable: true }],
    belongs: [{ via: 'run_id' }],
  },
  { ref: 'proofs', columns: [id, fk('stop_id', 'stops'), { ref: 'note', type: 'text', maxLength: 80 }], belongs: [{ via: 'stop_id' }] },
  { ref: 'people', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }, staff('user_id')] },
  { ref: 'shifts', columns: [id, { ...fk('person_id', 'people'), nullable: true }, { ref: 'day', type: 'date' }, { ref: 'state', type: 'enum', enum: ['open', 'planned'], default: 'open' }], belongs: [{ column: 'person_id', person: 'user_id' }] },
  { ref: 'zones', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }] },
];

const own = { reach: 'own' };

/** The add-on, with some of its tables changed. */
export function deliveries(over: Record<string, Doc> = {}, more: Doc = {}): Doc {
  return {
    ...(structuredClone(KIT) as unknown as Doc),
    key: 'deliveries',
    name: 'Deliveries',
    compatibility: { minAdminiumVersion: ADD_ON_ROWS_FLOOR },
    addOn: { attaches: [{ app: '*', range: '*' }], connect: { kind: 'none' }, hostApi: 1 },
    requiredSchema: { prefixed: true, tables: structuredClone(DELIVERY_TABLES).map((table) => ({ ...table, ...(over[String(table['ref'])] ?? {}) })) },
    pages: [{ ref: 'deliveries-stops', template: 'page-crud', title: { key: 'deliveries.stops', fallback: 'Stops' }, nav: { group: 'manage', icon: 'box', order: 1 }, bindings: { main: 'stops' } }],
    roles: [
      {
        key: 'driver',
        name: 'Driver',
        permissions: ['table:@runs:read', 'table:@stops:read', 'table:@stops:update', 'table:@proofs:read', 'table:@proofs:create', 'table:@shifts:read'],
        limits: { runs: { rows: { read: own } }, stops: { rows: { read: own, update: own } }, proofs: { rows: { read: own } }, shifts: { rows: { read: { reach: 'own', unowned: true } } } },
      },
    ],
    ...more,
  };
}

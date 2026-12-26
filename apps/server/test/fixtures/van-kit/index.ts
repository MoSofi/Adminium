// SPDX-License-Identifier: MIT
/**
 * An add-on that is handed PEOPLE, as a package: a shop's orders become the
 * stops of its van, a business's leave becomes days off on its plan. Its rows
 * then hold a name, an address and a photo of the door, so its actions say
 * which (`holdsPeople`).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { POSTING_PEOPLE_FLOOR } from '@adminium/manifest';

import { RECEIPTS } from '../../../../../packages/manifest/test/ledger-kit-fixture.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a manifest is changed loosely in tests
type Doc = Record<string, any>;
const pk = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength: number, extra: Doc = {}) => ({ ref, type: 'text', maxLength, nullable: true, ...extra });
const source = [text('source_table', 128, { rules: { tableRef: true } }), text('source_row', 64)];
const receipt = { ref: 'receipt_id', type: 'fk', references: 'postings', nullable: true };
const STOP = ['name', 'email', 'phone', 'line1', 'town', 'note', 'window_from'];
const DAYS = ['person_table', 'person_row', 'first_day', 'last_day', 'state'];

export const HOLDS_PEOPLE = {
  stops: ['name', 'email', 'phone', 'line1', 'town', 'note'],
  handovers: ['to_name', 'left_where'],
  messages: ['to_email'],
  tries: [],
  proofs: 'delete',
};

const bySource = (as: string, table: string) => ({ as, table, by: [{ column: 'source_table', from: 'source.table' }, { column: 'source_row', from: 'source.row' }] });
const lock = { reads: [{ as: 'set', table: 'settings', by: [{ column: 'id', from: 'setting.id' }] }], locks: [{ read: 'set', column: 'id', table: 'settings' }] };

/** The manifest; `holds: null` leaves out what its rows hold of people. `days`: what the days off hold of them. */
export function vanKit(holds: Doc | null = HOLDS_PEOPLE, version = '1.0.0', days: Doc | null = null): Doc {
  return {
    kind: 'add-on',
    manifestVersion: 1,
    key: 'van-kit',
    name: 'Van kit',
    version,
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'van.description', fallback: 'Plans a van.' },
    categories: ['data'],
    compatibility: { minAdminiumVersion: POSTING_PEOPLE_FLOOR },
    addOn: {
      attaches: [{ app: '*', range: '*' }],
      connect: { kind: 'none' },
      provides: [{ contract: 'posting-rows', version: 1, server: 'dist/server.js' }],
      settingsTable: 'settings',
      ledgers: [
        {
          id: 'stops',
          receipts: 'postings',
          refusal: 'stock',
          writes: { stops: { insert: ['source_table', 'source_row', 'state', ...STOP], update: { by: ['id'], set: ['state', 'was_state', ...STOP] } } },
          actions: {
            stop: {
              inputs: { name: 'text', email: 'text?', phone: 'text?', line1: 'text?', town: 'text?', note: 'text?', window_from: 'timestamp?' },
              phases: ['post', 'reverse'],
              reads: [...lock.reads, bySource('stop', 'stops')],
              locks: lock.locks,
              ...(holds === null ? {} : { holdsPeople: holds }),
            },
          },
        },
        {
          id: 'days',
          receipts: 'postings',
          refusal: 'stock',
          writes: { days_off: { insert: ['source_table', 'source_row', ...DAYS], update: { by: ['id'], set: DAYS } } },
          actions: {
            away: { inputs: { person: 'rowRef', first_day: 'date?', last_day: 'date?' }, phases: ['post', 'reverse'], reads: [...lock.reads, bySource('days', 'days_off')], locks: lock.locks, ...(days === null ? {} : { holdsPeople: days }) },
          },
        },
      ],
    },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'settings', columns: [pk, text('misbehave', 40)] },
        RECEIPTS,
        {
          ref: 'stops',
          columns: [
            pk,
            ...source,
            text('name', 80, { nullable: false, rules: { personal: true } }),
            text('email', 200, { rules: { personal: true } }),
            text('phone', 40, { rules: { personal: true } }),
            text('line1', 200),
            text('town', 80),
            text('note', 200),
            { ref: 'window_from', type: 'timestamptz', nullable: true },
            { ref: 'state', type: 'enum', enum: ['waiting', 'on_way', 'delivered', 'cancelled'], default: 'waiting' },
            text('was_state', 20),
            receipt,
          ],
        },
        { ref: 'handovers', removal: { history: true }, columns: [pk, { ref: 'stop_id', type: 'fk', references: 'stops' }, text('to_name', 80), text('left_where', 80), text('kind', 20)] },
        { ref: 'messages', columns: [pk, { ref: 'stop_id', type: 'fk', references: 'stops' }, text('to_email', 200), text('kind', 20)] },
        { ref: 'tries', columns: [pk, { ref: 'stop_id', type: 'fk', references: 'stops' }, text('why', 40)] },
        {
          ref: 'proofs',
          columns: [pk, { ref: 'handover_id', type: 'fk', references: 'handovers', nullable: true }, { ref: 'try_id', type: 'fk', references: 'tries', nullable: true }, text('file', 64, { rules: { file: { accept: ['jpeg', 'png'], maxBytes: 1_000_000 } } }), text('kind', 20)],
        },
        { ref: 'days_off', columns: [pk, ...source, text('person_table', 128, { rules: { tableRef: true } }), text('person_row', 64), { ref: 'first_day', type: 'date', nullable: true }, { ref: 'last_day', type: 'date', nullable: true }, { ref: 'state', type: 'enum', enum: ['on', 'off'], default: 'on' }, receipt] },
      ],
    },
  };
}

export const vanKitFiles = (manifest: Doc = vanKit()): Record<string, string> => ({ 'manifest.json': JSON.stringify(manifest), 'dist/server.js': readFileSync(join(import.meta.dirname, 'dist', 'server.js'), 'utf8') });

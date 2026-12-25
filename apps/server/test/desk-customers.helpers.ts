// SPDX-License-Identifier: MIT
/** The desk's tables and people as an app with customers declares them, for the customer and privacy tests. */
import { deskTables } from '../../../packages/manifest/test/ticket-desk-fixture.js';

/** The desk's tables, its customers keeping a phone and the moment they were erased, a ticket linked to its customer, a rating's comment. */
export const customersWithPhone = () =>
  deskTables().map((table) => {
    if (table['ref'] === 'customers') return { ...table, columns: [...(table['columns'] as unknown[]), { ref: 'phone', type: 'text', maxLength: 40, nullable: true }, { ref: 'erased_at', type: 'timestamptz', nullable: true }] };
    // A ticket links to its customer, as the app's does: the customer's copies are kept through it. Whether its address is proved is a choice that is never empty.
    if (table['ref'] === 'tickets') return { ...table, columns: (table['columns'] as { ref: string }[]).map((column) => (column.ref === 'customer_id' ? { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true } : column.ref === 'address_state' ? { ref: 'address_state', type: 'enum', enum: ['unverified', 'pending', 'confirmed'], default: 'unverified' } : column)) };
    // A rating's comment, as the app keeps one.
    if (table['ref'] === 'ticket_ratings') return { ...table, columns: [...(table['columns'] as unknown[]), { ref: 'comment', type: 'text', nullable: true }] };
    return table;
  });

/** The desk's customers are its people: their tickets keep a copy of their name and address. */
export const DESK_PEOPLE = [
  {
    table: 'customers',
    kind: 'people',
    email: 'email',
    name: 'name',
    copies: [
      { table: 'tickets', column: 'name', holds: 'name', via: 'customer_id' },
      { table: 'tickets', column: 'email', holds: 'email', via: 'customer_id' },
    ],
  },
];

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What a writer saw, and what its copies read, against what the before hooks
 * do with the values — on every engine:
 *
 *  - an outbox row's hook judges a change on the status the row holds now;
 *    a writer who saw another status is still refused (`ROW_CHANGED`): its
 *    own value is what the UPDATE is judged by, never the hook's;
 *  - a hook that hands back values carrying markers of its own does not
 *    replace the writer's: a stale writer is refused all the same;
 *  - a project hook that points a link at another row leaves no copy read
 *    from the row it named before, so the write is made, not refused as a
 *    change someone else made (`WRITE_CONFLICT`) every time.
 */
import { afterEach, describe, expect, it } from 'vitest';

import type { Row } from '../src/crud/mask.js';
import { attachExpect, attachSeen } from '../src/crud/states.js';
import { NO_RECORD_HOOKS, type BeforeWriteEvent, type RecordHooks } from '../src/crud/write-service.js';
import { withOutboxMoves } from '../src/outbox/moves.js';
import type { LiveOutbox } from '../src/outbox/producers.js';
import { LEGS, installInvoicing, invoicingManifest, type InvoicingHarness } from './invoicing-install.helpers.js';
import { statesTables } from './invoicing-states.helpers.js';
import { seedSettings, setConnectionCurrency, settledWriter } from './invoicing-writes.helpers.js';

type Table = { ref: string; columns: Record<string, unknown>[] } & Record<string, unknown>;

/** The states app, with time a line bills (its hours kept while billed), and an outbox-shaped log of messages. */
function manifest(): Record<string, unknown> {
  const tables = (statesTables() as Table[]).map((table): Table => {
    if (table.ref === 'invoices') {
      const states = table['states'] as Record<string, unknown>;
      return {
        ...table,
        states: {
          ...states,
          children: {
            ...(states['children'] as Record<string, unknown>),
            invoice_lines: { via: 'invoice_id', lock: true, release: { when: ['void'], columns: ['time_entry_id'] }, lockLinked: { time_entry_id: ['hours'] } },
          },
        },
      };
    }
    if (table.ref === 'invoice_lines') {
      return {
        ...table,
        columns: [
          ...table.columns,
          { ref: 'time_entry_id', type: 'fk', references: 'time_entries', nullable: true, unique: true },
          { ref: 'billed_hours', type: 'decimal', scale: 2, nullable: true, rules: { copy: { via: 'time_entry_id', from: 'hours', mode: 'always' } } },
        ],
      };
    }
    return table;
  });
  const time: Table = {
    ref: 'time_entries',
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'hours', type: 'decimal', scale: 2 },
      { ref: 'note', type: 'text', maxLength: 200, nullable: true },
    ],
  };
  const messages: Table = {
    ref: 'messages',
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'kind', type: 'text', maxLength: 40, nullable: true },
      { ref: 'status', type: 'enum', enum: ['held', 'queued', 'sent', 'failed', 'skipped'], default: 'queued' },
      { ref: 'to_address', type: 'text', maxLength: 254, nullable: true },
      { ref: 'note', type: 'text', maxLength: 200, nullable: true },
    ],
  };
  tables.splice(
    tables.findIndex((table) => table.ref === 'invoices'),
    0,
    time,
  );
  tables.push(messages);
  return { ...invoicingManifest(tables), roles: [{ key: 'manager', name: 'Studio manager' }] };
}

let open: InvoicingHarness | null = null;
afterEach(async () => {
  await open?.close();
  open = null;
});

/** An update with what the writer saw attached, as a screen sends it (the helper's own `update` copies the values plainly, without it). */
const seenUpdate = (w: Awaited<ReturnType<typeof settledWriter>>, ref: string, id: unknown, values: Row) =>
  w.writes.update({ target: w.targetOf(ref), pk: { id }, values, context: w.desk, announce: async () => {} });

const codeOf = (run: Promise<unknown>) =>
  run.then(
    () => 'made',
    (error: { code?: string }) => error.code ?? String(error),
  );

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`before hooks and what the writer saw, on ${dialect}`, () => {
    it("judges an outbox row's change on the status the writer saw, not the one its hook read", async () => {
      const h = await installInvoicing(dialect, manifest());
      open = h;
      const plain = await settledWriter(h);
      const table = plain.targetOf('messages').table;
      // An outbox over the table, as an installed app's: its judge reads the row's status now and names it in the UPDATE.
      const box = {
        appKey: 'studio',
        connectionId: h.connectionId,
        row: {} as never,
        definition: { table: table.id, columns: { kind: 'kind', status: 'status', to: 'to_address' }, recipient: { via: 'client_id', table: 'clients', email: 'email' }, kinds: {}, producers: [] },
      } as unknown as LiveOutbox;
      const w = await settledWriter(h, { hooks: withOutboxMoves(NO_RECORD_HOOKS, { meta: h.meta, outboxes: async () => [box] }) });
      const message = await plain.create('messages', { kind: 'note', status: 'held', to_address: 'ann@example.test' });
      const row = async () => (await h.rows(`select * from ${h.real('messages')} where id = ${String(message['id'])}`))[0]!;
      // Approved meanwhile: the row is queued now.
      await h.rows(`update ${h.real('messages')} set status = 'queued' where id = ${String(message['id'])}`);

      // A desk that still saw it held: its skip, and its edit, are refused; nothing is written.
      expect(await codeOf(seenUpdate(w, 'messages', message['id'], attachSeen({ status: 'skipped' }, { status: 'held' })))).toBe('ROW_CHANGED');
      expect(await codeOf(seenUpdate(w, 'messages', message['id'], attachSeen({ note: 'call first' }, { status: 'held' })))).toBe('ROW_CHANGED');
      expect(await row()).toMatchObject({ status: 'queued', note: null });
      // One that saw it queued: made.
      expect(await codeOf(seenUpdate(w, 'messages', message['id'], attachSeen({ note: 'call first' }, { status: 'queued' })))).toBe('made');
      expect(await row()).toMatchObject({ status: 'queued', note: 'call first' });
    }, 180_000);

    it("keeps the writer's markers when a hook hands back values carrying its own", async () => {
      const h = await installInvoicing(dialect, manifest());
      open = h;
      const plain = await settledWriter(h);
      const messagesId = plain.targetOf('messages').table.id;
      // A hook that judges on the row as it is now, and says so on the values it hands back.
      const hooks: RecordHooks = {
        wants: async (timing, _action, target) => timing === 'before' && target.table.id === messagesId,
        before: async (event: BeforeWriteEvent) => {
          if (event.record !== null) event.values = attachExpect({ ...event.values }, { status: event.record['status'] ?? null });
        },
        after: async () => {},
      };
      const w = await settledWriter(h, { hooks });
      const message = await plain.create('messages', { kind: 'note', status: 'held' });
      await h.rows(`update ${h.real('messages')} set status = 'queued' where id = ${String(message['id'])}`);
      expect(await codeOf(seenUpdate(w, 'messages', message['id'], attachSeen({ note: 'stale' }, { status: 'held' })))).toBe('ROW_CHANGED');
      expect((await h.rows(`select note from ${h.real('messages')} where id = ${String(message['id'])}`))[0]!['note']).toBeNull();
    }, 180_000);

    it('makes a line whose link a project hook points at another row', async () => {
      const h = await installInvoicing(dialect, manifest());
      open = h;
      await seedSettings(h);
      await setConnectionCurrency(h, 'EUR');
      const plain = await settledWriter(h);
      const client = await plain.create('clients', { email: 'ann@example.test', name: 'Ann' });
      const first = await plain.create('time_entries', { hours: '3', note: 'design' });
      const second = await plain.create('time_entries', { hours: '5', note: 'build' });
      const third = await plain.create('time_entries', { hours: '2', note: 'review' });
      const fourth = await plain.create('time_entries', { hours: '4', note: 'ship' });
      const linesId = plain.targetOf('invoice_lines').table.id;
      const same = (a: unknown, b: unknown) => String(a) === String(b);
      // The project's hook: time from the first entry is billed on the second, the third's on the fourth.
      const hooks: RecordHooks = {
        wants: async (timing, _action, target) => timing === 'before' && target.table.id === linesId,
        before: async (event: BeforeWriteEvent) => {
          const values = event.values as Row;
          if (same(values['time_entry_id'], first['id'])) values['time_entry_id'] = second['id'];
          if (same(values['time_entry_id'], third['id'])) values['time_entry_id'] = fourth['id'];
        },
        after: async () => {},
      };
      const w = await settledWriter(h, { hooks });
      const invoice = await plain.create('invoices', { client_id: client['id'] });
      const line = await w.create('invoice_lines', { invoice_id: invoice['id'], qty: '1', rate: '100', time_entry_id: first['id'] });
      expect(String(line['time_entry_id'])).toBe(String(second['id']));
      // …and an edit that links the third, re-pointed the same way.
      const other = await plain.create('invoice_lines', { invoice_id: invoice['id'], qty: '1', rate: '50' });
      expect(await codeOf(w.update('invoice_lines', other['id'], { time_entry_id: third['id'] }))).toBe('made');
      expect(String((await h.rows(`select time_entry_id from ${h.real('invoice_lines')} where id = ${String(other['id'])}`))[0]!['time_entry_id'])).toBe(String(fourth['id']));
    }, 180_000);
  });
}

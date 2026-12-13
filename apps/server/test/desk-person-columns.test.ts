// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DESK'S PERSON COLUMNS STAY OUT OF GENERIC FIGURES, on SQLite, Postgres
 * and MySQL: a card, a team's figures, a board's mail, a figure alert and
 * Milo each refuse a figure that groups, filters or counts by who works a
 * ticket or wrote a reply, naming the switch, while the desk keeps its
 * figures to teams. The switch on, each reads it. A list of rows is no
 * figure, and a figure by anything else reads as ever.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deskManifest, deskTables, type Doc } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import { personColumns } from '../src/desk/workload.js';
import { readDescriptorAs } from '../src/widget-data/read-as.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

/** The app names one more person column of its own: who owns a saved reply. */
const tables = (): Doc[] =>
  deskTables().map((table) => {
    if (table['ref'] === 'macros') return { ...table, columns: [...(table['columns'] as Doc[]), { ref: 'owner_user_id', type: 'text', maxLength: 36, nullable: true, rules: { staff: true } }] };
    // A reply's ticket is a real link, so a figure can reach through it.
    if (table['ref'] === 'ticket_messages') return { ...table, columns: (table['columns'] as Doc[]).map((column) => (column['ref'] === 'ticket_id' ? { ref: 'ticket_id', type: 'fk', references: 'tickets', nullable: true } : column)) };
    if (table['ref'] === 'tickets') return { ...table, desk: { ...(table['desk'] as Doc), workload: [{ table: 'macros', column: 'owner_user_id' }] } };
    return table;
  });
const LEAD = { key: 'lead', name: 'Lead', permissions: ['table:@tickets:read', 'table:@ticket_messages:read', 'table:@macros:read', 'table:@desk_settings:read', 'page:@desk-tickets:view'] };

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a desk's person columns [${dialect}]`, () => {
    let s: WholeServer;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const source = (ref: string) => ({ schema: s.t(ref).slice(0, s.t(ref).lastIndexOf('.')), name: real(ref) });
    const figure = (who: string, descriptor: Doc) => s.send(who, 'POST', '/api/v1/widget-data/query', { descriptor: { connectionId: s.connectionId, ...descriptor } });
    const code = (reply: { body: string }): string | undefined => (JSON.parse(reply.body) as { error?: { code?: string } }).error?.code;
    const byAssignee: Doc = { source: undefined, shape: 'categorical', aggregations: [{ fn: 'count', alias: 'n' }], groupBy: ['assignee_id'] };
    const tickets = (over: Doc): Doc => ({ ...byAssignee, source: source('tickets'), ...over });
    const switchTo = async (on: boolean) => {
      await s.rows(`UPDATE ${real('desk_settings')} SET per_person = ${on ? 1 : 0}`);
    };

    beforeAll(async () => {
      const manifest = deskManifest({ tables: tables(), roles: [LEAD] });
      s = await wholeServer(dialect, manifest, { people: { lena: ['lead'] } });
      await s.rows(`INSERT INTO ${real('desk_settings')} (id, per_person) VALUES (1, 0)`);
      await s.rows(`INSERT INTO ${real('agents')} (id, user_id, name, active) VALUES (1, '${s.ids['lena']!}', 'Lena', 1)`);
      for (const [id, state, assignee] of [
        [1, 'open', '1'],
        [2, 'open', null],
        [3, 'waiting', '1'],
      ] as const) {
        await s.rows(`INSERT INTO ${real('tickets')} (id, code, subject, state, assignee_id) VALUES (${id}, 'T-${id}', 'Ticket ${id}', '${state}', ${assignee === null ? 'NULL' : `'${assignee}'`})`);
      }
      await s.rows(`INSERT INTO ${real('ticket_messages')} (id, ticket_id, side, author_id, body) VALUES (1, 1, 'agent', '1', 'Hello')`);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it("knows the desk's own person columns and the app's", async () => {
      const view = await loadSnapshotView(s.meta, s.connectionId);
      const named = personColumns(view.model).map((one) => `${one.table.slice(one.table.indexOf('.') + 1).replace(/^helpdesk_/, '')}.${one.column}`);
      expect(named.sort()).toEqual(['held_mail.decided_by', 'macros.owner_user_id', 'ticket_events.by_user_id', 'ticket_messages.author_id', 'ticket_notes.author_id', 'tickets.assignee_id'].sort());
    });

    it('refuses a card that groups, filters, orders or counts by a person, naming the switch, the Super Admin too', async () => {
      for (const who of ['owner', 'lena']) {
        for (const descriptor of [
          tickets({}),
          tickets({ groupBy: ['state'], filters: [{ column: 'assignee_id', op: 'eq', value: '1' }] }),
          tickets({ shape: 'single-metric', groupBy: undefined, aggregations: [{ fn: 'count_distinct', column: 'assignee_id', alias: 'people' }] }),
          tickets({ groupBy: ['state'], orderBy: [{ column: 'assignee_id', dir: 'asc' }] }),
          // One link away: messages grouped by who works their ticket.
          { ...byAssignee, source: source('ticket_messages'), groupBy: ['ticket_id.assignee_id'] },
          { ...byAssignee, source: source('ticket_messages'), groupBy: ['author_id'] },
          { ...byAssignee, source: source('macros'), groupBy: ['owner_user_id'] },
        ]) {
          const reply = await figure(who, descriptor);
          expect(reply.statusCode, `${who} ${JSON.stringify(descriptor)} ${reply.body}`).toBe(403);
          expect(code(reply), reply.body).toBe('DESK_PER_PERSON_OFF');
          // The fixture's switch has no label of its own: the refusal names it by what it does.
          expect((JSON.parse(reply.body) as { error: { details: { switch: string } } }).error.details.switch).toBe('per-person workload');
        }
      }
    });

    it('reads a figure by anything else, and a list that shows who works each row', async () => {
      const byState = await figure('lena', tickets({ groupBy: ['state'] }));
      expect(byState.statusCode, byState.body).toBe(200);
      const list = await figure('lena', { source: source('tickets'), shape: 'record-list', select: ['id', 'code', 'assignee_id'], limit: 10 });
      expect(list.statusCode, list.body).toBe(200);
      expect(list.body).toContain('T-3');
    });

    it("refuses a team's figures owned by a person column", async () => {
      const reply = await figure('owner', { kind: 'team-figures', source: source('tickets'), shape: 'categorical', team: { owner: 'assignee_id', figures: [{ key: 'open', fn: 'count' }] } });
      expect(reply.statusCode, reply.body).toBe(403);
      expect(code(reply), reply.body).toBe('DESK_PER_PERSON_OFF');
    });

    it("refuses it read as a person by a job: a board's mail, Insights, Milo's boards", async () => {
      const descriptor = { connectionId: s.connectionId, ...tickets({}) } as never;
      await expect(readDescriptorAs(s.meta, s.manager, { userId: s.ids['lena']!, connectionId: s.connectionId, descriptor, at: new Date() })).rejects.toMatchObject({ code: 'DESK_PER_PERSON_OFF' });
      await expect(readDescriptorAs(s.meta, s.manager, { userId: null, connectionId: s.connectionId, descriptor, at: new Date() })).rejects.toMatchObject({ code: 'DESK_PER_PERSON_OFF' });
    });

    it('refuses an alert on such a figure, in its own words', async () => {
      const reply = await s.send('owner', 'POST', '/api/v1/analytics/alerts', {
        title: 'Open by person',
        connectionId: s.connectionId,
        descriptor: { connectionId: s.connectionId, source: source('tickets'), shape: 'single-metric', aggregations: [{ fn: 'count', alias: 'n' }], filters: [{ column: 'assignee_id', op: 'eq', value: '1' }] },
        crosses: 'above',
        line: 5,
        everyMinutes: 60,
        by: { notice: true, email: false },
      });
      expect(reply.statusCode, reply.body).toBe(403);
      expect(code(reply), reply.body).toBe('DESK_PER_PERSON_OFF');
    });

    it('refuses Milo such a total', async () => {
      const { aggregateTool } = await import('../src/assistant/tools/aggregate.js');
      const { resolvePermissionSet, permissionSetAllows } = await import('../src/rbac/resolver.js');
      const set = await resolvePermissionSet(s.meta, { kind: 'user', id: s.ids['lena']!, label: 'lena' });
      const deps = {
        meta: s.meta,
        manager: s.manager,
        userId: s.ids['lena']!,
        rowData: true,
        locale: 'en_US',
        t: (key: string) => key,
        context: 'general',
        host: 'dashboard',
        can: async (permission: string) => permissionSetAllows(set, permission),
        canReadTable: async (connectionId: string) => async (tableId: string) => permissionSetAllows(set, `table:${connectionId}:${tableId}:read`),
      };
      const answered = await aggregateTool.run({ connectionId: s.connectionId, descriptor: tickets({}) }, deps as never);
      expect((answered as { error?: { code?: string } }).error?.code, JSON.stringify(answered)).toBe('DESK_PER_PERSON_OFF');
      const byState = await aggregateTool.run({ connectionId: s.connectionId, descriptor: tickets({ groupBy: ['state'] }) }, deps as never);
      expect((byState as { error?: unknown }).error, JSON.stringify(byState)).toBeUndefined();
    });

    it("reads each of them while the desk's switch is on", async () => {
      await switchTo(true);
      try {
        const reply = await figure('lena', tickets({}));
        expect(reply.statusCode, reply.body).toBe(200);
        expect(JSON.stringify(reply.json())).toMatch(/"1"|:1\b/);
        const descriptor = { connectionId: s.connectionId, ...tickets({}) } as never;
        await expect(readDescriptorAs(s.meta, s.manager, { userId: s.ids['lena']!, connectionId: s.connectionId, descriptor, at: new Date() })).resolves.toBeDefined();
      } finally {
        await switchTo(false);
      }
      expect((await figure('lena', tickets({}))).statusCode).toBe(403);
    });
  });
}

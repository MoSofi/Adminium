// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Did we help?" through the public gate, on SQLite, Postgres and MySQL: a
 * customer rates their own request once it is solved or closed, never while
 * it is still being worked, and once only. Each refusal names its reason.
 */
import { publicEndpointsRepo, publicKeysRepo, publicScopesRepo, publicSessionsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deskManifest, helpDeskTables, type Doc } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import { generatePublicSessionToken } from '../src/public-api/keys.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

/** The desk, its customers' own requests, and their answer to "Did we help?", one a request. */
function ratingsManifest(): Doc {
  const tables = helpDeskTables().map((table): Doc => {
    const columns = (table['columns'] as Doc[]).map((column) => {
      if (table['ref'] === 'tickets' && column['ref'] === 'customer_id') return { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true };
      if (table['ref'] === 'ticket_ratings' && column['ref'] === 'ticket_id') return { ref: 'ticket_id', type: 'fk', references: 'tickets', unique: true };
      return column;
    });
    return { ...table, columns };
  });
  return deskManifest({
    tables,
    extra: {
      publicAccess: [
        { table: 'customers', methods: ['GET'], select: ['name'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
        { table: 'tickets', methods: ['GET'], select: ['id', 'code', 'subject'], claimedBy: { table: 'customers', column: 'customer_id' }, level: 'verified' },
        {
          table: 'ticket_ratings',
          methods: ['GET', 'POST'],
          select: ['id', 'ticket_id', 'score'],
          writable: ['ticket_id', 'score'],
          requires: ['ticket_id', 'score'],
          visibleWith: { table: 'tickets', via: 'ticket_id' },
          level: 'verified',
        },
      ],
    },
  });
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a desk's ratings through the public gate [${dialect}]`, () => {
    let h: InvoicingHarness & { reply: Record<string, unknown> };
    let portal: Served;
    let ratings = '';
    let session = '';
    let marta = 0;
    const insert = async (ref: string, values: Record<string, unknown>): Promise<number> => {
      const columns = Object.keys(values);
      const list = columns.map((column) => {
        const value = values[column];
        return value === null ? 'null' : typeof value === 'number' ? String(value) : `'${String(value).replace(/'/g, "''")}'`;
      });
      await h.rows(`insert into ${h.real(ref)} (${columns.join(', ')}) values (${list.join(', ')})`);
      return Number((await h.rows(`select max(id) as id from ${h.real(ref)}`))[0]!['id']);
    };
    const ticket = (state: string) => insert('tickets', { subject: `A ${state} request`, state, customer_id: marta });
    const rate = (ticketId: number, score: string) => portal.post(`/records/${ratings}`, { values: { ticket_id: String(ticketId), score } }, session);
    const answers = async (ticketId: number) => (await h.rows(`select score from ${h.real('ticket_ratings')} where ticket_id = ${String(ticketId)}`)).map((row) => row['score']);

    beforeAll(async () => {
      h = await installInvoicing(dialect, ratingsManifest());
      const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
      portal = await servePublic(h, keys['customer']!);
      ratings = (await publicEndpointsRepo(h.meta).listByConnection(h.connectionId)).find((endpoint) => endpoint.ref.includes('ticket_ratings'))!.ref;
      marta = await insert('customers', { name: 'Marta Kovac', email: 'marta.kovac@lumen.example' });
      const scope = JSON.parse((await publicScopesRepo(h.meta).findById((await publicKeysRepo(h.meta).findById(keys['customer']!))!.scopeId!))!.document) as { claim: { ref: string } };
      const minted = generatePublicSessionToken();
      await publicSessionsRepo(h.meta).create({ keyId: keys['customer']!, tokenHash: minted.tokenHash, grants: JSON.stringify({ ref: scope.claim.ref, column: 'id', value: marta }), expiresAt: Date.now() + 30 * 60_000, level: 'verified', kind: 'link' });
      session = minted.token;
    }, 180_000);
    afterAll(async () => {
      await portal?.close();
      await h?.close();
    });

    it('a request still being worked is not rated', async () => {
      for (const state of ['new', 'open', 'waiting', 'on_hold']) {
        const id = await ticket(state);
        const refused = await rate(id, 'good');
        expect(refused.statusCode, refused.body).toBe(400);
        expect(refused.json()).toMatchObject({ error: { code: 'PUBLIC_WRITE_REFUSED', params: { reason: 'DESK_RATING_NOT_SOLVED' } } });
        expect(await answers(id)).toEqual([]);
      }
    });

    it('a solved or closed request is rated once, and a second answer is refused by name', async () => {
      for (const state of ['solved', 'closed']) {
        const id = await ticket(state);
        const rated = await rate(id, 'good');
        expect(rated.statusCode, rated.body).toBe(201);
        const again = await rate(id, 'bad');
        expect(again.statusCode, again.body).toBe(400);
        expect(again.json()).toMatchObject({ error: { code: 'PUBLIC_WRITE_REFUSED', params: { reason: 'DESK_RATING_ANSWERED' } } });
        expect(await answers(id)).toEqual(['good']);
      }
    });
  });
}

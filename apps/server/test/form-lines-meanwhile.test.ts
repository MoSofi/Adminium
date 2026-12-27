// SPDX-License-Identifier: MIT
/** A line moved, removed, added or changed by somebody else at each moment of a form's save, of its Undo, and of a save with a link field. */
import { parseDatabaseModel } from '@adminium/engine';
import { snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { runIntrospection } from '../src/connections/introspect.js';
import { gigs } from './gigs.helpers.js';
import { standingInTheWay } from './lock-waits.helpers.js';
import { LEGS, said, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.10' }));
const between = vi.hoisted(() => ({ run: null as (() => Promise<unknown>) | null }));
vi.mock('../src/crud/write-service.js', async (original) => {
  const real = await original<typeof import('../src/crud/write-service.js')>();
  const now = async (): Promise<void> => { const { run } = between; between.run = null; await run?.(); };
  return { ...real, createWriteService: (...args: Parameters<typeof real.createWriteService>) => {
    const service = real.createWriteService(...args);
    const { transaction, update } = service;
    service.transaction = (async (...input: Parameters<typeof transaction>) => { await now(); return transaction.apply(service, input); }) as typeof transaction;
    service.update = async (input) => { await now(); return update.call(service, input); };
    return service;
  } };
});
type Row = Record<string, unknown>;
const pk = { ref: 'id', type: 'int', role: 'pk' };
const sum = (from: string, via: string, of: string) => ({ rules: { rollup: { from, via, sum: of } } });
/** Regions, clients, orders, lines: three totals above a line. */
function levels(): Row {
  const out = gigs();
  (out['requiredSchema'] as { tables: Row[] }).tables = [
    { ref: 'regions', columns: [pk, { ref: 'spent', type: 'decimal', nullable: true, ...sum('clients', 'region_id', 'spent') }] },
    { ref: 'clients', columns: [pk, { ref: 'region_id', type: 'fk', references: 'regions', nullable: true }, { ref: 'spent', type: 'decimal', nullable: true, ...sum('shows', 'client_id', 'owed') }] },
    { ref: 'shows', columns: [pk, { ref: 'client_id', type: 'fk', references: 'clients', nullable: true }, { ref: 'name', type: 'text', maxLength: 80, nullable: true }, { ref: 'price', type: 'decimal', nullable: true }, { ref: 'owed', type: 'decimal', nullable: true, ...sum('tickets', 'show_id', 'due') }] },
    { ref: 'tickets', columns: [pk, { ref: 'show_id', type: 'fk', references: 'shows', nullable: true }, { ref: 'places', type: 'int', default: 1 }, { ref: 'due', type: 'decimal', nullable: true, rules: { formula: { mul: ['places', 10] } } }] },
  ];
  return out;
}
const OTHERS: Record<string, string[]> = {
  moved: ['UPDATE gig_tickets SET show_id = 902 WHERE id = 911'],
  removed: ['DELETE FROM gig_tickets WHERE id = 911'],
  added: ['INSERT INTO gig_tickets (id, show_id, places, due) VALUES (990, 901, 5, 50)'],
  changed: ['UPDATE gig_tickets SET places = 9, due = 90 WHERE id = 911'],
};

for (const [dialect, reachable] of LEGS) for (const kind of ['plain', 'priced'] as const) {
  // `priced`: the change of the record goes to its lines, so the save settles in the write service's own way.
  describe.skipIf(!reachable)(`somebody else changes a form's lines meanwhile, on ${dialect}, ${kind === 'priced' ? 'a change that goes on to the lines' : 'three levels of totals'}`, () => {
    let s: WholeServer;
    let relation = '';
    let chips = '';
    beforeAll(async () => {
      s = await wholeServer(dialect, kind === 'plain' ? levels() : gigs(), { env: { ADMINIUM_RATE_LIMIT_SCALE: '1000' } });
      const type = dialect === 'sqlite' ? 'integer' : String((await s.rows(dialect === 'mysql' ? `SELECT COLUMN_TYPE AS t FROM information_schema.columns WHERE table_schema = database() AND table_name = 'gig_shows' AND column_name = 'id'` : `SELECT data_type AS t FROM information_schema.columns WHERE table_name = 'gig_shows' AND column_name = 'id'`))[0]!['t']);
      await s.rows('CREATE TABLE tag (id int NOT NULL PRIMARY KEY, name varchar(20))');
      await s.rows(`CREATE TABLE show_tag (show_id ${type} NOT NULL, tag_id int NOT NULL, PRIMARY KEY (show_id, tag_id), FOREIGN KEY (show_id) REFERENCES gig_shows (id) ON DELETE CASCADE, FOREIGN KEY (tag_id) REFERENCES tag (id))`);
      await s.rows(`INSERT INTO tag (id, name) VALUES (1, 'a'), (2, 'b'), (3, 'c')`);
      await runIntrospection({ manager: s.manager, meta: s.meta, connectionId: s.connectionId });
      const { relations } = parseDatabaseModel((await snapshotsRepo(s.meta).latest(s.connectionId))!.schema);
      relation = relations.find((one) => one.from.tableId === s.t('tickets') && one.to.tableId === s.t('shows'))!.id;
      chips = relations.find((one) => one.cardinality === 'many-to-many')!.id;
    }, 180_000);
    afterAll(async () => s?.close());
    beforeEach(async () => {
      between.run = null;
      for (const table of ['show_tag', 'gig_tickets', 'gig_shows', ...(kind === 'plain' ? ['gig_clients', 'gig_regions'] : [])]) await s.rows(`DELETE FROM ${table}`);
      if (kind === 'plain') {
        await s.rows('INSERT INTO gig_regions (id, spent) VALUES (1, 40), (2, 0)');
        await s.rows('INSERT INTO gig_clients (id, region_id, spent) VALUES (1, 1, 40)');
        await s.rows(`INSERT INTO gig_shows (id, client_id, price, owed) VALUES (901, 1, 10, 30), (902, 1, 10, 10)`);
        await s.rows('INSERT INTO gig_tickets (id, show_id, places, due) VALUES (911, 901, 1, 10), (912, 901, 2, 20), (921, 902, 1, 10)');
      } else {
        await s.rows(`INSERT INTO gig_shows (id, name, price, owed) VALUES (901, 'A', 10, 30), (902, 'B', 10, 10)`);
        await s.rows('INSERT INTO gig_tickets (id, show_id, places, price, due) VALUES (911, 901, 1, 10, 10), (912, 901, 2, 10, 20), (921, 902, 1, 10, 10)');
      }
      await s.rows('INSERT INTO show_tag (show_id, tag_id) VALUES (901, 1)');
    });
    const url = () => `/api/v1/data/${s.connectionId}/${s.t('shows')}/901`;
    let price = 10;
    /** The form of record 901: 911 with 3 places (or left out: taken away), 912 as it is. */
    const form = (what: 'keep' | 'drop', withChips = false) => {
      price = 11;
      return s.send('owner', 'PATCH', url(), {
        values: kind === 'priced' ? { price: 11 } : { name: 'form' },
        children: { [relation]: [...(what === 'keep' ? [{ key: { id: 911 }, values: { places: 3 } }] : []), { key: { id: 912 }, values: { places: 2 } }] },
        ...(withChips ? { links: { [chips]: [2, 3] } } : {}),
      });
    };
    const beside = async (hold: string[], then: string[], run: () => Promise<Reply>): Promise<Reply> =>
      standingInTheWay({ db: (await s.manager.data(s.connectionId)).db, dialect: dialect as 'postgres' | 'mysql', rows: s.rows }, hold, then, run);
    const MOMENTS: Record<string, string[] | null> = dialect === 'sqlite' ? { 'before it begins': null } : {
      'before it begins': null,
      'while it waits for the record': ['SELECT * FROM gig_shows WHERE id = 901 FOR UPDATE'],
      'while it waits for the line': ['SELECT * FROM gig_tickets WHERE id = 911 FOR UPDATE'],
      ...(kind === 'plain' ? { 'while it waits for a record above': ['SELECT * FROM gig_clients WHERE id = 1 FOR UPDATE'], 'while what is above moves': ['UPDATE gig_clients SET region_id = 2 WHERE id = 1'] } : {}),
    };
    const lines = async () => (await s.rows('SELECT id, show_id, places FROM gig_tickets ORDER BY id')).map((row) => `${String(row['id'])}@${String(row['show_id'])}x${String(row['places'])}`).join(' ');
    const owed = async () => {
      const [row] = await s.rows('SELECT s.owed, (SELECT COALESCE(SUM(t.due), 0) FROM gig_tickets t WHERE t.show_id = 901) AS adds FROM gig_shows s WHERE s.id = 901');
      return [Number(row!['owed'] ?? 0), Number(row!['adds'])];
    };
    const at = async (moment: string, other: string, run: () => Promise<Reply>): Promise<Reply> => {
      const hold = MOMENTS[moment];
      if (hold !== null && hold !== undefined) return beside(hold, OTHERS[other]!, run);
      between.run = async () => { for (const one of OTHERS[other]!) await s.rows(one); };
      return run();
    };
    for (const moment of Object.keys(MOMENTS)) for (const other of Object.keys(OTHERS)) for (const what of ['keep', 'drop'] as const) for (const withChips of [false, true]) {
      // MySQL may then refuse the other person's statement (a deadlock) in place of the form: nothing to see of the form.
      if (dialect === 'mysql' && moment === 'while it waits for the line' && other !== 'changed') continue;
      it(`a form that would ${what} the line, ${withChips ? 'with chips, ' : ''}the line ${other} ${moment}`, async () => {
        const res = await at(moment, other, () => form(what, withChips));
        const after = await lines();
        const saved = said(res) === 'ok';
        const [had, adds] = await owed();
        expect(said(res)).toMatch(/^(ok|409 ROW_CHANGED|409 WRITE_CONFLICT)$/);
        if (other === 'moved') expect(after).toContain('911@902x1');
        if (other === 'removed') expect(after).not.toContain('911@');
        if (other === 'added' && moment !== 'before it begins') expect(after).toContain('990@901');
        if (other === 'moved' || other === 'removed') { if (what === 'keep') expect(said(res)).toBe('409 ROW_CHANGED'); }
        else expect(said(res)).toBe('ok');
        if (saved) expect([had, after.includes('911@901x3')]).toEqual([adds, what === 'keep']);
        expect(price).toBe(11);
      });
    }
    it.skipIf(dialect === 'sqlite').each(['moved', 'removed', 'added', 'changed'])('Undo of a form, the line %s while it waits for the record', async (other) => {
      const done = await form('keep', true);
      expect(said(done)).toBe('ok');
      const { undoToken } = done.json() as { undoToken: string };
      const res = await beside(MOMENTS['while it waits for the record']!, OTHERS[other]!, () => s.send('owner', 'POST', `/api/v1/data/undo/${undoToken}`, {}));
      const [had, adds] = await owed();
      const tags = (await s.rows('SELECT tag_id FROM show_tag ORDER BY tag_id')).map((row) => Number(row['tag_id']));
      // (Where the change went on to the lines, a line added since is one Undo does not know: it refuses.)
      if (other === 'added' && kind === 'plain') expect([said(res), had, tags]).toEqual(['ok', adds, [1]]);
      else expect([said(res).slice(0, 3), tags]).toEqual(['409', [2, 3]]);
    });
    it.skipIf(dialect === 'sqlite').each([['added', 'INSERT INTO show_tag (show_id, tag_id) VALUES (901, 2)'], ['taken away', 'DELETE FROM show_tag WHERE show_id = 901']])('a link %s by somebody else while the form waits: the links are those the form asked for', async (_name, statement) => {
      const res = await beside(['SELECT * FROM gig_shows WHERE id = 901 FOR UPDATE'], [statement], () => form('keep', true));
      expect([said(res), (await s.rows('SELECT tag_id FROM show_tag ORDER BY tag_id')).map((row) => Number(row['tag_id']))], res.body.slice(0, 300)).toEqual(['ok', [2, 3]]);
    });
  });
}

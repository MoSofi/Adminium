// SPDX-License-Identifier: MIT
/**
 * PEOPLE REMOVED BEFORE 0.4.20, on SQLite, Postgres and MySQL: their rows as
 * 0.4.19 left them, blank but for what Adminium had worked out from them.
 *
 *  - Once after the first start each such column is worked out again where a
 *    removal left a sure sign: the words it writes, the app's stamp; on the
 *    copies linked to such a row, and on a copy with no link; more people
 *    than one portion holds, too.
 *  - NOBODY ELSE'S ROW MOVES. A blank row whose text says more is no proof: a
 *    row another program wrote keeps its name, on the row, in the log and in
 *    the removed rows. It is listed by its key, and a person decides.
 *  - The audit log and the removed rows lose the old text; one entry says how
 *    many, never what. A row the database refuses keeps both, holds nobody
 *    else up, and is tried a few times only.
 *  - A row on hold is done by itself once its hold has ended, and nothing is
 *    said again until then.
 *  - It is done once, by one server. A database that is away, read-only or
 *    paused, or whose app is not there whole, waits.
 */
import { auditRepo, holdsRepo, settingsRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { CLAIM_MS } from '../src/meta/once-state.js';
import { createMaybeRemoved } from '../src/privacy/maybe-removed.js';
import { createWorkedOutAgain, LISTED, PORTION, TRIES, WORKED_OUT_AGAIN } from '../src/privacy/worked-out-again.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const SETTING = 'privacy.workedOutAgain';
const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, more: Record<string, unknown> = {}) => ({ ref, type: 'text', maxLength: 120, nullable: true, ...more });
const made = (ref: string, formula: unknown, more: Record<string, unknown> = {}) => text(ref, { rules: { formula, ...more } });
const fk = (ref: string, references: string) => ({ ref, type: 'fk', references, nullable: true });
const en = (value: string) => ({ 'en-US': value });

const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'gym',
  name: 'Gym',
  version: '0.1.0',
  publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
  license: 'MIT',
  description: { key: 'mft.gym.desc', fallback: 'A gym.' },
  categories: ['crm'],
  compatibility: { minAdminiumVersion: '0.4.0', engines: ['postgres', 'mysql', 'sqlite'] },
  navGroups: [{ key: 'gym', label: en('Gym'), order: 1 }],
  requiredSchema: {
    prefixed: true,
    tables: [
      // A name that may not be empty: a removal writes "Erased person". Each links to a club: a removed row is read through one.
      { ref: 'clubs', columns: [id, text('name')] },
      { ref: 'contacts', removal: { history: true }, keyField: 'name', columns: [id, fk('club_id', 'clubs'), { ref: 'name', type: 'text', maxLength: 80 }, text('email', { unique: true }), text('branch'), made('short_name', { shortName: 'name' }), made('sign', { join: ['branch', ' ', 'name'] })] },
      // Every field may be empty: nothing on the row says "removed" but what is missing.
      { ref: 'people', removal: { history: true }, keyField: 'name', columns: [id, fk('club_id', 'clubs'), text('name'), text('email', { unique: true }), text('phone'), made('short_name', { shortName: 'name' })] },
      // The name itself is worked out, and the app says when somebody deleted their details.
      { ref: 'guests', keyField: 'full_name', columns: [id, text('first_name'), text('last_name'), text('email', { unique: true, semantic: 'email' }), { ref: 'full_name', type: 'text', maxLength: 120, nullable: true, semantic: 'name', rules: { personal: true, formula: { join: ['first_name', ' ', 'last_name'] } } }, { ref: 'forgotten_at', type: 'timestamptz', nullable: true }] },
      { ref: 'visits', removal: { history: true }, columns: [id, fk('contact_id', 'contacts'), fk('person_id', 'people'), text('visitor'), text('spot'), text('floor'), text('day'), made('line', { join: ['day', ' ', 'visitor'] }), made('label', { join: ['line', '!'] }), made('place', { join: ['spot', ', ', 'floor'] })] },
      { ref: 'samples', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'email', type: 'text', maxLength: 254 }, { ref: 'spot', type: 'text', maxLength: 80 }, { ref: 'postcode', type: 'text', maxLength: 16 }, made('address_key', { join: ['postcode', 'spot'] }, { normalize: 'code' })].map((column) => (column.ref === 'address_key' ? { ...column, unique: true } : column)) },
      { ref: 'invoices', keep: { law: 'tax' }, columns: [id, fk('contact_id', 'contacts'), text('bill_to'), made('head', { join: ['Invoice ', 'bill_to'] })] },
    ],
  },
  people: [
    {
      table: 'contacts',
      kind: 'people',
      email: 'email',
      name: 'name',
      copies: [
        { table: 'visits', column: 'visitor', holds: 'name', via: 'contact_id' },
        { table: 'visits', column: 'spot', holds: 'details', via: 'contact_id' },
        { table: 'visits', column: 'floor', holds: 'details', via: 'contact_id' },
        { table: 'invoices', column: 'bill_to', holds: 'name', via: 'contact_id' },
        { table: 'samples', column: 'name', holds: 'name' },
        { table: 'samples', column: 'email', holds: 'email' },
        { table: 'samples', column: 'spot', holds: 'details' },
        { table: 'samples', column: 'postcode', holds: 'details' },
      ],
    },
    { table: 'guests', kind: 'people', email: 'email', name: 'full_name', firstName: { column: 'first_name' } },
    { table: 'people', kind: 'people', email: 'email', name: 'name', phone: 'phone', copies: [{ table: 'visits', column: 'visitor', holds: 'name', via: 'person_id' }] },
  ],
  publicAccess: [{ table: 'guests', methods: ['GET'], select: ['first_name', 'last_name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true, forget: { columns: ['email', 'first_name', 'last_name'], stamp: 'forgotten_at' } }],
  roles: [{ key: 'desk', name: 'Desk', permissions: ['table:@people:read', 'page:@gym-people:view'] }, { key: 'owner', name: 'Owner', permissions: ['table:@people:read', 'page:@gym-people:view', 'privacy:@:people'] }],
  pages: [{ ref: 'gym-people', template: 'page-crud', title: { key: 't.people', fallback: 'People' }, nav: { group: 'gym', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`what was worked out from people removed before, on ${dialect}`, () => {
    let s: WholeServer;
    const MANY = PORTION * 2 + 7;
    const row = async (ref: string, key: number) => (await s.rows(`SELECT * FROM gym_${ref} WHERE id = ${String(key)}`))[0]!;
    const all = async () => JSON.stringify(await Promise.all(['contacts', 'people', 'guests', 'visits', 'samples', 'invoices'].map((ref) => s.rows(`SELECT * FROM gym_${ref} ORDER BY id`))));
    const again = (more: { now?: () => number; manager?: WholeServer['manager'] } = {}) => createWorkedOutAgain({ meta: s.meta, manager: more.manager ?? s.manager, ...(more.now === undefined ? {} : { now: more.now }) }).settle();
    const state = () => settingsRepo(s.meta).get(SETTING);
    const entries = () => auditRepo(s.meta).list({ action: WORKED_OUT_AGAIN });
    const logged = async () => JSON.stringify([await s.meta.db.selectFrom('adminium_audit_log').select(['entity', 'changes']).execute(), await s.meta.db.selectFrom('adminium_removed_rows').select('image').execute()]);
    const about = (ref: string, key: number, before: Record<string, unknown>) =>
      auditRepo(s.meta).append({ actorKind: 'user', actorId: s.ids['owner']!, actorLabel: 'Owner', category: 'data', action: 'record.update', connectionId: s.connectionId, entity: { connectionId: s.connectionId, table: s.t(ref), pk: { id: key }, label: String(key) }, changes: { before } });
    /** The database refuses every change of one contact, or no more. */
    const refuse = async (key: number, on: boolean): Promise<void> => {
      if (!on) return void (await s.rows(dialect === 'postgres' ? 'DROP TRIGGER stop_it ON gym_contacts' : 'DROP TRIGGER stop_it'));
      if (dialect === 'sqlite') await s.rows(`CREATE TRIGGER stop_it BEFORE UPDATE ON gym_contacts WHEN NEW.id = ${String(key)} BEGIN SELECT RAISE(ABORT, 'stopped'); END`);
      else if (dialect === 'mysql') await s.rows(`CREATE TRIGGER stop_it BEFORE UPDATE ON gym_contacts FOR EACH ROW IF NEW.id = ${String(key)} THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'stopped'; END IF`);
      else {
        await s.rows(`CREATE OR REPLACE FUNCTION stop_it() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id = ${String(key)} THEN RAISE EXCEPTION 'stopped'; END IF; RETURN NEW; END $$`);
        await s.rows('CREATE TRIGGER stop_it BEFORE UPDATE ON gym_contacts FOR EACH ROW EXECUTE FUNCTION stop_it()');
      }
    };
    const status = (to: string) => s.meta.db.updateTable('adminium_manifests').set({ status: to } as never).where('manifestKey', '=', 'gym').execute();
    const readOnly = (on: boolean) => s.manager.connections.update(s.connectionId, { readOnly: on });
    const forget = async () => {
      await s.meta.db.deleteFrom('adminium_settings').where('key', '=', SETTING).execute();
      await s.meta.db.deleteFrom('adminium_audit_log').where('action', 'in', [WORKED_OUT_AGAIN, 'privacy.texts-left.empty', 'privacy.texts-left.keep']).execute();
      await s.meta.db.deleteFrom('adminium_holds' as never).execute();
    };

    const pick = (ref: string, key: string) => ({ connectionId: s.connectionId, table: s.t(ref), key });
    const texts = (manager?: WholeServer['manager']) => createMaybeRemoved({ meta: s.meta, manager: manager ?? s.manager, letGo: {}, enqueue: () => Promise.resolve() });
    const place = (personKey: string) => holdsRepo(s.meta).place({ connectionId: s.connectionId, personTable: s.t('contacts'), personKey, appKey: 'gym', reason: 'A dispute', placedBy: s.ids['owner']! });
    /** The manager, with something done first at the n-th transaction, or before the database is handed over. */
    const meddled = (on: { data?: () => Promise<void>; write?: (n: number) => Promise<void> }) => {
      let writes = 0;
      return {
        data: async (connectionId: string) => {
          await on.data?.();
          const real = await s.manager.data(connectionId);
          const db = new Proxy(real.db, { get: (target, name) => {
            if (name !== 'transaction' || on.write === undefined) { const value = Reflect.get(target, name) as unknown; return typeof value === 'function' ? (value.bind(target) as unknown) : value; }
            return () => ({ execute: async (run: never) => { writes += 1; await on.write!(writes); return target.transaction().execute(run); } });
          } });
          return { ...real, db };
        },
      } as unknown as WholeServer['manager'];
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), { people: { mia: ['desk'], olga: ['owner'] } });
      await s.rows(`INSERT INTO gym_clubs (id, name) VALUES (1, 'North')`);
    }, 240_000);
    afterAll(async () => s?.close());

    beforeEach(async () => {
      await forget();
      await s.meta.db.deleteFrom('adminium_audit_log').where('entityTable', 'like', '%gym_%').execute();
      await s.meta.db.deleteFrom('adminium_removed_rows').execute();
      for (const ref of ['visits', 'samples', 'invoices', 'contacts', 'people', 'guests']) await s.rows(`DELETE FROM gym_${ref}`);
      await s.rows(`INSERT INTO gym_contacts (id, name, email, branch, short_name, sign) VALUES (1, 'Erased person', NULL, 'Oslo', 'Marta K.', 'Oslo Marta Kovac'), (2, 'Ben Other', 'ben@other.example', 'Rome', 'Ben O.', 'Rome Ben Other'), (3, 'Gelöschte Person', NULL, 'Bonn', 'Uwe H.', 'Bonn Uwe Horn')`);
      await s.rows(`INSERT INTO gym_guests (id, first_name, last_name, email, full_name, forgotten_at) VALUES (1, NULL, NULL, NULL, 'Iris Lund', '2026-10-01 10:00:00'), (2, NULL, NULL, NULL, 'Jon Falk', NULL), (3, 'Kai', 'Moe', 'kai@near.example', 'Kai Moe', NULL)`);
      await s.rows(
        `INSERT INTO gym_people (id, name, email, phone, short_name) VALUES (1, NULL, NULL, NULL, 'Nina B.'), (2, 'Ola Near', 'ola@near.example', NULL, 'Ola N.'), (3, NULL, NULL, NULL, NULL), ` +
          // No name yet, but an address: nobody was removed. And a text that lags behind its name.
          `(4, NULL, 'new@near.example', NULL, 'Old T.'), (5, 'Pia Ruiz', 'pia@near.example', NULL, 'P. Ruiz')`,
      );
      await s.rows(
        `INSERT INTO gym_visits (id, contact_id, person_id, visitor, spot, floor, day, line, label, place) VALUES ` +
          `(1, 1, NULL, NULL, NULL, NULL, 'Mon', 'Mon Marta Kovac', 'Mon Marta Kovac!', '1 High St, 2'), ` +
          `(2, 2, NULL, 'Ben Other', '3 Low St', NULL, 'Tue', 'Tue Ben Other', 'Tue Ben Other!', '3 Low St, '), ` +
          `(3, NULL, 1, NULL, '4 Mid St', NULL, 'Wed', 'Wed Nina Berg', 'Wed Nina Berg!', '4 Mid St'), ` +
          // Of somebody who never gave a name.
          `(4, NULL, 3, NULL, '5 Up St', NULL, 'Thu', 'Thu', 'Thu!', '5 Up St')`,
      );
      await s.rows(`INSERT INTO gym_samples (id, name, email, spot, postcode, address_key) VALUES (1, 'Erased person', '', '', '', 'N11AA1HIGHST'), (2, 'Ben Other', 'ben@other.example', '3 Low St', 'E1 1AA', 'E11AA3LOWST'), (3, 'Erased person', '', '', '', 'W11AA9ENDST')`);
      await s.rows(`INSERT INTO gym_invoices (id, contact_id, bill_to, head) VALUES (1, 1, 'Marta Kovac', 'Invoice Marta Kovac'), (2, 1, NULL, 'Invoice as it was sent')`);
    });

    it('works them out again, once, and leaves everybody else as they are', async () => {
      const others = { ben: await row('contacts', 2), ola: await row('people', 2), none: await row('people', 3), fresh: await row('people', 4), lags: await row('people', 5), his: await row('visits', 2), nameless: await row('visits', 4), sample: await row('samples', 2), kept: await row('invoices', 1), sent: await row('invoices', 2) };
      await again();
      expect(await row('contacts', 1)).toMatchObject({ name: 'Erased person', branch: 'Oslo', short_name: 'Erased P.', sign: 'Oslo Erased person' });
      // Removed while the workspace spoke German.
      expect((await row('contacts', 3))['sign']).toBe('Bonn Gelöschte Person');
      // Blank, and no sign of a removal: another program may have written the names.
      expect((await row('people', 1))['short_name']).toBe('Nina B.');
      expect((await s.rows('SELECT full_name FROM gym_guests ORDER BY id')).map((one) => one['full_name'])).toEqual([null, 'Jon Falk', 'Kai Moe']);
      const hers = await row('visits', 1);
      expect(hers).toMatchObject({ day: 'Mon', line: 'Mon', label: 'Mon!' });
      expect(String(hers['place'] ?? '')).not.toContain('High');
      expect(await row('visits', 3)).toMatchObject({ line: 'Wed Nina Berg', label: 'Wed Nina Berg!', place: '4 Mid St' });
      expect([(await row('samples', 1))['address_key'], (await row('samples', 3))['address_key']]).toEqual([null, null]);
      expect({ ben: await row('contacts', 2), ola: await row('people', 2), none: await row('people', 3), fresh: await row('people', 4), lags: await row('people', 5), his: await row('visits', 2), nameless: await row('visits', 4), sample: await row('samples', 2), kept: await row('invoices', 1), sent: await row('invoices', 2) }).toEqual(others);

      const [entry, ...more] = await entries();
      expect(more).toEqual([]);
      expect(entry).toMatchObject({ actorKind: 'system', connectionId: s.connectionId, changes: { after: { rows: 6, unsure: 3 } } });
      expect(JSON.stringify(entry)).not.toMatch(/Nina|Jon|Marta/);
      // For a person to look at: by their keys, never what they say.
      const listed = { left: [], by: null, maybe: expect.arrayContaining([
        { connection: s.connectionId, table: s.t('people'), key: '1', columns: ['short_name'] },
        { connection: s.connectionId, table: s.t('visits'), key: '3', columns: expect.arrayContaining(['line', 'label']) },
        { connection: s.connectionId, table: s.t('guests'), key: '2', columns: ['full_name'] },
      ]) };
      expect(await state()).toEqual(listed);
      expect((await state())!.maybe).toHaveLength(3);

      // Done: a text left behind from now on is nobody's work here.
      await s.rows(`UPDATE gym_contacts SET short_name = 'Marta K.' WHERE id = 1`);
      await again();
      expect((await row('contacts', 1))['short_name']).toBe('Marta K.');
      expect(await entries()).toHaveLength(1);
    });

    it('finds more people than one portion holds', async () => {
      const values = Array.from({ length: MANY }, (_, at) => `(${String(at + 100)}, 'Erased person', NULL, 'Oslo', 'Gone ${String(at)}.')`);
      await s.rows(`INSERT INTO gym_contacts (id, name, email, branch, short_name) VALUES ${values.join(', ')}`);
      await again();
      expect(await s.rows(`SELECT id FROM gym_contacts WHERE id >= 100 AND short_name <> 'Erased P.'`)).toEqual([]);
    });

    it('lists no more rows than the list has room for, and counts the rest', async () => {
      const values = Array.from({ length: LISTED + 3 }, (_, at) => `(${String(at + 100)}, NULL, NULL, NULL, 'Walk-in ${String(at)}')`);
      await s.rows(`INSERT INTO gym_people (id, name, email, phone, short_name) VALUES ${values.join(', ')}`);
      const before = await s.rows('SELECT id, short_name FROM gym_people ORDER BY id');
      await again();
      expect(await s.rows('SELECT id, short_name FROM gym_people ORDER BY id')).toEqual(before);
      const kept = (await state())!;
      expect(kept.maybe).toHaveLength(LISTED);
      expect(kept.more).toEqual([{ connection: s.connectionId, count: 6 }]);
      expect((await entries())[0]).toMatchObject({ changes: { after: { unsure: LISTED + 6 } } });
    });

    it('keeps the names another program wrote, wherever they stand', async () => {
      await s.rows(`INSERT INTO gym_guests (id, full_name) VALUES (9, 'Acme Ltd')`);
      await s.rows(`INSERT INTO gym_people (id, club_id, short_name) VALUES (9, NULL, 'Walk-in'), (10, 1, 'Old Smithy')`);
      await s.rows(`INSERT INTO gym_visits (id, person_id, day, line, label) VALUES (9, 9, 'Fri', 'Fri group of 12', 'x')`);
      expect(said(await s.send('owner', 'DELETE', `/api/v1/data/${s.connectionId}/${s.t('people')}/10`))).toBe('ok');
      await about('guests', 9, { full_name: 'Acme Ltd' });
      await again();
      expect([(await row('guests', 9))['full_name'], (await row('people', 9))['short_name'], (await row('visits', 9))['line']]).toEqual(['Acme Ltd', 'Walk-in', 'Fri group of 12']);
      const log = await logged();
      for (const stays of ['Acme Ltd', 'Old Smithy']) expect(log).toContain(stays);
      expect(JSON.stringify(await s.meta.db.selectFrom('adminium_removed_rows').select('image').execute())).toContain('Old Smithy');
    });

    it('takes the old text out of the log and the removed rows', async () => {
      expect(said(await s.send('owner', 'DELETE', `/api/v1/data/${s.connectionId}/${s.t('visits')}/1`))).toBe('ok');
      expect(said(await s.send('owner', 'DELETE', `/api/v1/data/${s.connectionId}/${s.t('visits')}/2`))).toBe('ok');
      // Its own words say that it was a removed person's. A row that is linked to one is kept when it is removed.
      await s.rows('UPDATE gym_contacts SET club_id = 1 WHERE id = 3');
      expect(said(await s.send('owner', 'DELETE', `/api/v1/data/${s.connectionId}/${s.t('contacts')}/3`))).toBe('ok');
      await about('contacts', 1, { name: null, short_name: 'Marta K.', sign: 'Oslo Marta Kovac', branch: 'Oslo' });
      await about('contacts', 2, { name: 'Ben Other', short_name: 'Ben O.' });
      await about('people', 1, { name: null, short_name: 'Nina B.' });
      await again();
      const log = await logged();
      for (const gone of ['Marta', 'Uwe', 'High St']) expect(log).not.toContain(gone);
      for (const stays of ['Ben O.', 'Tue Ben Other', 'Oslo', '3 Low St', 'Nina B.']) expect(log).toContain(stays);
      expect((await entries())[0]).toMatchObject({ changes: { after: { removedRows: 2 } } });
      expect(await s.meta.db.selectFrom('adminium_removed_rows').select('id').execute()).toHaveLength(3);
    });

    it('leaves a row on hold, says how many, and does it once the hold has ended', async () => {
      const holds = holdsRepo(s.meta);
      const hers = await place('1');
      const another = await place('2');
      await again();
      expect((await row('contacts', 1))['short_name']).toBe('Marta K.');
      expect((await entries())[0]).toMatchObject({ changes: { after: { held: 1 } } });
      expect(await state()).toMatchObject({ left: [], by: null, held: [{ connection: s.connectionId }] });

      // Nothing ended: nothing is looked through, and nothing is said again.
      await again();
      expect(await entries()).toHaveLength(1);

      // Somebody else's hold ended: looked through, hers still stands.
      await holds.lift(another.id, s.ids['owner']!);
      await again();
      expect((await row('contacts', 1))['short_name']).toBe('Marta K.');

      await holds.lift(hers.id, s.ids['owner']!);
      // Away at that moment: it stays to be done.
      await again({ manager: { data: async () => Promise.reject(new Error('away')) } as unknown as WholeServer['manager'] });
      expect(await state()).toMatchObject({ left: [s.connectionId], by: null });
      await again();
      expect((await row('contacts', 1))['short_name']).toBe('Erased P.');
      expect(await state()).toMatchObject({ left: [], by: null });
      expect((await state())!.held).toBeUndefined();
    });

    it('keeps to a hold placed while the database is looked through, and does the row once it has ended', async () => {
      const placed: string[] = [];
      await about('contacts', 1, { short_name: 'Marta K.' });
      await again({ manager: meddled({ write: async (n) => { if (n === 1) for (const key of ['1', '3']) placed.push((await place(key)).id); } }) });
      expect([(await row('contacts', 1))['short_name'], (await row('contacts', 3))['short_name']]).toEqual(['Marta K.', 'Uwe H.']);
      expect(await logged()).toContain('Marta K.');
      expect((await state())!.held).toEqual([{ connection: s.connectionId, holds: expect.arrayContaining(placed) }]);
      for (const one of placed) await holdsRepo(s.meta).lift(one, s.ids['owner']!);
      await again();
      expect([(await row('contacts', 1))['short_name'], (await row('contacts', 3))['short_name']]).toEqual(['Erased P.', 'Gelöschte P.']);
    });

    it('passes over a row the database refuses, says so once, and gives up after a few tries', async () => {
      await s.rows(`INSERT INTO gym_contacts (id, name, branch, short_name) VALUES (20, 'Erased person', 'Oslo', 'Rosa X.'), (21, 'Erased person', 'Oslo', 'Stuck Y.'), (22, 'Erased person', 'Oslo', 'Tove Z.')`);
      for (const [key, name] of [[1, 'Marta K.'], [20, 'Rosa X.'], [21, 'Stuck Y.'], [22, 'Tove Z.']] as const) await about('contacts', key, { short_name: name });
      const left = async () => { const log = await logged(); return ['Marta K.', 'Rosa X.', 'Stuck Y.', 'Tove Z.'].filter((one) => log.includes(one)); };
      const names = async () => (await s.rows('SELECT short_name FROM gym_contacts WHERE id >= 20 ORDER BY id')).map((one) => one['short_name']);
      await refuse(21, true);
      try {
        await again();
        // Row and log together, or neither.
        expect([await names(), await left()]).toEqual([['Erased P.', 'Stuck Y.', 'Erased P.'], ['Stuck Y.']]);
        expect(await state()).toMatchObject({ left: [s.connectionId], by: null, tries: [{ connection: s.connectionId, times: 1, rows: 8 }] });
        expect(await entries()).toEqual([]);
        for (let tries = 1; tries < TRIES; tries += 1) await again();
        const [entry, ...more] = await entries();
        expect([more, entry!.changes]).toEqual([[], { after: { rows: 8, audit: 3, refused: 1, unsure: 3 } }]);
        // Given up: on the list, and the database is not read again.
        const done = (await state())!;
        expect(done).toMatchObject({ left: [], by: null, maybe: expect.arrayContaining([expect.objectContaining({ table: s.t('contacts'), key: '21' })]) });
        await again({ manager: { data: async () => { throw new Error('read again'); } } as unknown as WholeServer['manager'] });
        expect(await state()).toEqual(done);
      } finally {
        await refuse(21, false);
      }
    });

    it('does a refused row at the next try once the database takes it, and counts all in one entry', async () => {
      await about('contacts', 1, { short_name: 'Marta K.' });
      await refuse(1, true);
      try {
        await again();
      } finally {
        await refuse(1, false);
      }
      expect((await row('contacts', 1))['short_name']).toBe('Marta K.');
      await again();
      expect((await row('contacts', 1))['short_name']).toBe('Erased P.');
      expect(await logged()).not.toContain('Marta K.');
      expect((await entries()).map((one) => one.changes)).toEqual([{ after: { rows: 6, audit: 1, unsure: 3 } }]);
      expect((await state())!.tries).toBeUndefined();
    });

    it('never touches a database Adminium does not write to, nor a paused one, until that has changed', async () => {
      const before = await all();
      for (const change of [readOnly, (on: boolean) => s.manager.connections.setDisabled(s.connectionId, on)]) {
        await forget();
        await change(true);
        try {
          await again();
          await again();
          expect(await state()).toEqual({ left: [s.connectionId], by: null });
          expect(await entries()).toEqual([]);
        } finally {
          await change(false);
        }
        expect(await all()).toBe(before);
      }
      await again();
      expect((await row('contacts', 1))['short_name']).toBe('Erased P.');
    });

    it('waits for an app that is not there whole', async () => {
      const before = await all();
      try {
        for (const one of ['installing', 'updating', 'error']) {
          await status(one);
          await again();
          expect(await all()).toBe(before);
          expect(await state()).toEqual({ left: [s.connectionId], by: null });
        }
      } finally {
        await status('installed');
      }
      // Switched off is whole.
      await status('disabled');
      try {
        await again();
      } finally {
        await status('installed');
      }
      expect((await row('contacts', 1))['short_name']).toBe('Erased P.');
      expect((await state())!.left).toEqual([]);
    });

    it('stopped in the middle, the next run finishes the rows and the log', async () => {
      await about('contacts', 1, { short_name: 'Marta K.' });
      await about('contacts', 3, { short_name: 'Uwe H.' });
      let writes = 0;
      const dying = {
        data: async (connectionId: string) => {
          if (writes > 1) throw new Error('killed');
          const real = await s.manager.data(connectionId);
          const db = new Proxy(real.db, {
            get: (target, name) => {
              if (name !== 'transaction') {
                const value = Reflect.get(target, name) as unknown;
                return typeof value === 'function' ? (value.bind(target) as unknown) : value;
              }
              return () => ({
                execute: async (run: never) => {
                  writes += 1;
                  if (writes > 1) throw new Error('killed');
                  return target.transaction().execute(run);
                },
              });
            },
          });
          return { ...real, db };
        },
      } as unknown as WholeServer['manager'];
      await again({ manager: dying });
      expect((await state())!.left).toEqual([s.connectionId]);
      await again();
      const log = await logged();
      expect(['Marta K.', 'Uwe H.'].filter((one) => log.includes(one))).toEqual([]);
      expect((await entries()).map((one) => one.changes)).toEqual([{ after: { rows: 6, audit: 2, unsure: 3 } }]);
    });

    it('two servers at once: one entry, each row counted once', async () => {
      await Promise.all([again(), again(), again()]);
      expect((await entries()).map((one) => one.changes)).toEqual([{ after: { rows: 6, unsure: 3 } }]);
    });

    it('is one server\'s work, and waits for a database that cannot be read', async () => {
      const before = await all();
      const away = { data: async () => Promise.reject(new Error('away')) } as unknown as WholeServer['manager'];
      await again({ manager: away });
      expect(await state()).toEqual({ left: [s.connectionId], by: null });

      const at = Date.now();
      await settingsRepo(s.meta).set(SETTING, { left: [s.connectionId], by: { id: 'another', at } });
      await again({ now: () => at + 1000 });
      expect(await all()).toBe(before);
      // It stopped half-way.
      await again({ now: () => at + CLAIM_MS + 1 });
      expect(await state()).toMatchObject({ left: [], by: null });
      expect((await row('contacts', 1))['short_name']).toBe('Erased P.');
    });

    describe('the list for a person', () => {
      const URL = '/api/v1/privacy/texts-left';
      interface Shown { table: string; key: string; texts: { column: string; text: string; after: string | null }[] }
      const look = async (who = 'owner') => ((await s.send(who, 'GET', URL)).json() as { data: { looking: boolean; total: number; more: number; rows: Shown[] } }).data;
      const decide = (action: 'empty' | 'keep', rows: unknown[], who = 'owner') => s.send(who, 'POST', URL, { action, rows });

      it('shows each text as it stands and as it would be, and to nobody who may not erase people', async () => {
        expect((await look()).rows).toEqual([]);
        await again();
        const { rows, ...rest } = await look();
        expect(rest).toEqual({ looking: false, total: 3, more: 0 });
        expect(rows.find((one) => one.key === '3')!.texts).toEqual(expect.arrayContaining([expect.objectContaining({ column: 'line', text: 'Wed Nina Berg', after: 'Wed' })]));
        expect(rows.find((one) => one.table === s.t('people'))!.texts).toEqual([expect.objectContaining({ column: 'short_name', text: 'Nina B.', after: null })]);
        expect([(await s.send('mia', 'GET', URL)).statusCode, (await decide('empty', [pick('people', '1')], 'mia')).statusCode]).toEqual([403, 403]);
        // An app's owner who may erase its people decides on them as well.
        expect((await look('olga')).total).toBe(3);
      });

      it('empties the chosen rows and their log, keeps the others, and says how many', async () => {
        await about('people', 1, { short_name: 'Nina B.' });
        await about('guests', 2, { full_name: 'Jon Falk' });
        await again();
        // One that is not on the list is nobody's to empty here.
        const done = await decide('empty', [pick('people', '1'), pick('visits', '3'), pick('people', '4'), pick('contacts', '2')]);
        expect(done.json()).toEqual({ data: { rows: 2, kept: 0 } });
        expect([(await row('people', 1))['short_name'], (await row('visits', 3))['line'], (await row('visits', 3))['place'], (await row('people', 4))['short_name'], (await row('contacts', 2))['short_name'], (await row('guests', 2))['full_name']]).toEqual([null, 'Wed', '4 Mid St', 'Old T.', 'Ben O.', 'Jon Falk']);
        const log = await logged();
        expect([log.includes('Nina B.'), log.includes('Jon Falk')]).toEqual([false, true]);
        const [entry] = await auditRepo(s.meta).list({ action: 'privacy.texts-left.empty' });
        expect(entry).toMatchObject({ actorKind: 'user', changes: { after: { rows: 2, audit: 1 } } });
        expect((await look()).rows.map((one) => one.table)).toEqual([s.t('guests')]);

        // Right as it is: off the list, and the name stays.
        expect((await decide('keep', [pick('guests', '2')])).json()).toEqual({ data: { rows: 1, kept: 0 } });
        expect((await row('guests', 2))['full_name']).toBe('Jon Falk');
        expect(await state()).toEqual({ left: [], by: null });
      });

      it('goes on after the list was full: once those on it are decided the next are looked for, until none is left', async () => {
        const values = Array.from({ length: LISTED + 60 }, (_, at) => `(${String(at + 100)}, NULL, NULL, NULL, 'Walk-in ${String(at)}')`);
        await s.rows(`INSERT INTO gym_people (id, name, email, phone, short_name) VALUES ${values.join(', ')}`);
        await again();
        const first = await look();
        expect([first.total, first.more]).toEqual([LISTED, 63]);
        // Nothing is looked through again while there is something to decide.
        await again();
        expect((await entries()).length).toBe(1);
        /** What a person does: all of those shown, until nothing is there any more. `keep`: the first page is right as it is. */
        const kept = first.rows.map((one) => one.key);
        const lists = createMaybeRemoved({ meta: s.meta, manager: s.manager, letGo: {}, enqueue: () => Promise.resolve(), lookOn: () => void again() });
        let decided = 0;
        for (let round = 0; round < 60; round += 1) {
          const { rows, total, more, looking } = await lists.list(null);
          if (looking || (rows.length === 0 && more > 0)) {
            await new Promise((next) => setTimeout(next, 50));
            continue;
          }
          if (rows.length === 0) break;
          expect(rows.length).toBe(Math.min(total, 50));
          decided += (await lists.decide(null, round === 0 ? 'keep' : 'empty', rows)).rows;
        }
        expect(decided).toBe(LISTED + 63);
        expect(await lists.list(null)).toMatchObject({ rows: [], total: 0, more: 0 });
        // Those that are right were not asked again, and still say what they said.
        const left = (await s.rows(`SELECT id FROM gym_people WHERE id >= 100 AND short_name IS NOT NULL`)).map((one) => String(one['id']));
        expect(left.sort()).toEqual(kept.filter((key) => Number(key) >= 100).sort());
      }, 120_000);

      it('leaves a row whose person has a name again, one on hold, and one the database refuses', async () => {
        await s.rows(`INSERT INTO gym_people (id, short_name) VALUES (30, 'Now named'), (31, 'On hold')`);
        await again();
        await s.rows(`UPDATE gym_people SET name = 'Nadia Named' WHERE id = 30`);
        const hold = await holdsRepo(s.meta).place({ connectionId: s.connectionId, personTable: s.t('people'), personKey: '31', appKey: 'gym', reason: 'A dispute', placedBy: s.ids['owner']! });
        expect((await look()).rows.map((one) => one.key).sort()).toEqual(['1', '2', '3']);
        expect((await decide('empty', [pick('people', '30'), pick('people', '31')])).json()).toEqual({ data: { rows: 0, kept: 2 } });
        expect([(await row('people', 30))['short_name'], (await row('people', 31))['short_name']]).toEqual(['Now named', 'On hold']);
        await holdsRepo(s.meta).lift(hold.id, s.ids['owner']!);
        await readOnly(true);
        try {
          expect((await look()).rows).toEqual([]);
          expect((await decide('empty', [pick('people', '1')])).json()).toEqual({ data: { rows: 0, kept: 0 } });
        } finally {
          await readOnly(false);
        }
        expect((await row('people', 1))['short_name']).toBe('Nina B.');
      });

      it('never lists a row again that somebody said is right, and looks at it no more once a hold has ended', async () => {
        const hold = await place('1');
        await again();
        expect((await decide('keep', [pick('people', '1')])).json()).toEqual({ data: { rows: 1, kept: 0 } });
        const listed = async () => (await state())!.maybe!.map((one) => `${one.table} ${one.key}`).sort();
        const before = await listed();
        expect((await state())!.right).toEqual([{ connection: s.connectionId, table: s.t('people'), key: '1' }]);
        await holdsRepo(s.meta).lift(hold.id, s.ids['owner']!);
        await again();
        expect(await listed()).toEqual(before);
        expect((await row('contacts', 1))['short_name']).toBe('Erased P.');
        expect((await row('people', 1))['short_name']).toBe('Nina B.');
        // Nothing of it is looked through again: there is nothing more to remember.
        expect((await state())!.right).toBeUndefined();
      });

      it('two people decide on the same rows at once: each row once', async () => {
        await about('people', 1, { short_name: 'Nina B.' });
        await again();
        const rows = [pick('people', '1'), pick('visits', '3'), pick('guests', '2')];
        const both = await Promise.all([texts().decide(null, 'empty', rows), texts().decide(null, 'empty', rows)]);
        expect(both[0]!.rows + both[1]!.rows).toBe(3);
        expect(await state()).toEqual({ left: [], by: null });
        expect(await logged()).not.toContain('Nina B.');
      });

      it('reaches only the rows of the apps a person has the people of', async () => {
        await again();
        const before = JSON.stringify([await all(), await state()]);
        for (const scope of [new Set<string>(), new Set(['another'])]) {
          expect(await texts().list(scope)).toMatchObject({ rows: [], total: 0, more: 0 });
          for (const action of ['empty', 'keep'] as const) expect(await texts().decide(scope, action, [pick('people', '1'), pick('guests', '2')])).toEqual({ rows: 0, audit: 0, kept: 0 });
        }
        expect(JSON.stringify([await all(), await state()])).toBe(before);
      });

      it('lets go of a row whose person has an address again, and of the copies that link to them', async () => {
        await again();
        await s.rows(`UPDATE gym_people SET email = 'nina@here.example' WHERE id = 1`);
        expect((await look()).rows.map((one) => one.table)).toEqual([s.t('guests')]);
        expect((await decide('empty', [pick('people', '1'), pick('visits', '3')])).json()).toEqual({ data: { rows: 0, kept: 2 } });
        expect([(await row('people', 1))['short_name'], (await row('visits', 3))['line']]).toEqual(['Nina B.', 'Wed Nina Berg']);
      });

      it('a hold placed as a chosen row is written is kept to', async () => {
        await again();
        const hold = () => holdsRepo(s.meta).place({ connectionId: s.connectionId, personTable: s.t('people'), personKey: '1', appKey: 'gym', reason: 'A dispute', placedBy: s.ids['owner']! });
        expect(await texts(meddled({ write: async () => void (await hold()) })).decide(null, 'empty', [pick('people', '1')])).toEqual({ rows: 0, audit: 0, kept: 1 });
        expect((await row('people', 1))['short_name']).toBe('Nina B.');
      });

      it('decides nothing while a database is being looked through', async () => {
        await again();
        const kept = (await state())!;
        await settingsRepo(s.meta).set(SETTING, { ...kept, by: { id: 'another', at: Date.now() } });
        expect((await look()).looking).toBe(true);
        expect((await decide('empty', [pick('people', '1')])).statusCode).toBe(409);
        expect((await row('people', 1))['short_name']).toBe('Nina B.');
      });
    });
  });
}

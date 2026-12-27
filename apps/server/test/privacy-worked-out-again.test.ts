// SPDX-License-Identifier: MIT
/**
 * PEOPLE REMOVED BEFORE 0.4.20, on SQLite, Postgres and MySQL: their rows as
 * 0.4.19 left them, blank but for what Adminium had worked out from them.
 *
 *  - Once after the first start each such column is worked out again: on
 *    their own row (by the words a removal writes, by the app's stamp, or by
 *    the text left over alone), on the copies linked to it, and on a copy
 *    with no link; more people than one portion holds, too.
 *  - Nobody else's row moves: one never removed, one that never had a name,
 *    one whose text was not brought up to date, a table the law keeps, a row
 *    on hold.
 *  - The audit log and the removed rows lose the old text; one entry says how
 *    many, never what.
 *  - It is done once, by one server; a database that cannot be read waits.
 */
import { auditRepo, holdsRepo, settingsRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { CLAIM_MS } from '../src/meta/once-state.js';
import { createWorkedOutAgain, PORTION, WORKED_OUT_AGAIN } from '../src/privacy/worked-out-again.js';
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
      // A name that may not be empty: a removal writes "Erased person".
      { ref: 'contacts', keyField: 'name', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }, text('email', { unique: true }), text('branch'), made('short_name', { shortName: 'name' }), made('sign', { join: ['branch', ' ', 'name'] })] },
      // Every field may be empty: nothing on the row says "removed" but what is missing.
      { ref: 'people', keyField: 'name', columns: [id, text('name'), text('email', { unique: true }), text('phone'), made('short_name', { shortName: 'name' })] },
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
  roles: [{ key: 'desk', name: 'Desk', permissions: ['table:@people:read', 'page:@gym-people:view'] }],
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
    const forget = async () => {
      await s.meta.db.deleteFrom('adminium_settings').where('key', '=', SETTING).execute();
      await s.meta.db.deleteFrom('adminium_audit_log').where('action', '=', WORKED_OUT_AGAIN).execute();
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), { people: { mia: ['desk'] } });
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
      expect((await row('people', 1))['short_name']).toBeNull();
      expect((await s.rows('SELECT full_name FROM gym_guests ORDER BY id')).map((one) => one['full_name'])).toEqual([null, null, 'Kai Moe']);
      const [hers, ninas] = [await row('visits', 1), await row('visits', 3)];
      expect(hers).toMatchObject({ day: 'Mon', line: 'Mon', label: 'Mon!' });
      expect(String(hers['place'] ?? '')).not.toContain('High');
      // Her spot was not hers to give on that visit's entry: it stays, and so does what is worked out from it.
      expect(ninas).toMatchObject({ line: 'Wed', label: 'Wed!', spot: '4 Mid St', place: '4 Mid St' });
      expect([(await row('samples', 1))['address_key'], (await row('samples', 3))['address_key']]).toEqual([null, null]);
      expect({ ben: await row('contacts', 2), ola: await row('people', 2), none: await row('people', 3), fresh: await row('people', 4), lags: await row('people', 5), his: await row('visits', 2), nameless: await row('visits', 4), sample: await row('samples', 2), kept: await row('invoices', 1), sent: await row('invoices', 2) }).toEqual(others);

      const [entry, ...more] = await entries();
      expect(more).toEqual([]);
      expect(entry).toMatchObject({ actorKind: 'system', connectionId: s.connectionId, changes: { after: { rows: 9 } } });
      expect(await state()).toEqual({ left: [], by: null });

      // Done: a text left behind from now on is nobody's work here.
      await s.rows(`UPDATE gym_people SET short_name = 'Nina B.' WHERE id = 1`);
      await again();
      expect((await row('people', 1))['short_name']).toBe('Nina B.');
      expect(await entries()).toHaveLength(1);
    });

    it('finds more people than one portion holds', async () => {
      const values = Array.from({ length: MANY }, (_, at) => `(${String(at + 100)}, NULL, NULL, NULL, 'Gone ${String(at)}.')`);
      await s.rows(`INSERT INTO gym_people (id, name, email, phone, short_name) VALUES ${values.join(', ')}`);
      await again();
      expect(await s.rows(`SELECT id FROM gym_people WHERE id >= 100 AND short_name IS NOT NULL`)).toEqual([]);
    });

    it('takes the old text out of the log and the removed rows', async () => {
      expect(said(await s.send('owner', 'DELETE', `/api/v1/data/${s.connectionId}/${s.t('visits')}/1`))).toBe('ok');
      expect(said(await s.send('owner', 'DELETE', `/api/v1/data/${s.connectionId}/${s.t('visits')}/2`))).toBe('ok');
      const audit = auditRepo(s.meta);
      const about = (ref: string, key: number, before: Record<string, unknown>) =>
        audit.append({ actorKind: 'user', actorId: s.ids['owner']!, actorLabel: 'Owner', category: 'data', action: 'record.update', connectionId: s.connectionId, entity: { connectionId: s.connectionId, table: s.t(ref), pk: { id: key }, label: String(key) }, changes: { before } });
      await about('contacts', 1, { name: null, short_name: 'Marta K.', sign: 'Oslo Marta Kovac', branch: 'Oslo' });
      await about('contacts', 2, { name: 'Ben Other', short_name: 'Ben O.' });
      await about('people', 1, { name: null, short_name: 'Nina B.' });
      await again();
      const log = await logged();
      for (const gone of ['Marta', 'Nina B.', 'High St']) expect(log).not.toContain(gone);
      for (const stays of ['Ben O.', 'Tue Ben Other', 'Oslo', '3 Low St']) expect(log).toContain(stays);
      expect((await entries())[0]).toMatchObject({ changes: { after: { removedRows: 1 } } });
      expect(await s.meta.db.selectFrom('adminium_removed_rows').select('id').execute()).toHaveLength(2);
    });

    it('leaves a row on hold, and says how many', async () => {
      await holdsRepo(s.meta).place({ connectionId: s.connectionId, personTable: s.t('people'), personKey: '1', appKey: 'gym', reason: 'A dispute', placedBy: s.ids['owner']! });
      await again();
      expect((await row('people', 1))['short_name']).toBe('Nina B.');
      expect((await entries())[0]).toMatchObject({ changes: { after: { held: 1 } } });
      await s.meta.db.deleteFrom('adminium_holds').execute();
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
      expect(await state()).toEqual({ left: [], by: null });
      expect((await row('people', 1))['short_name']).toBeNull();
    });
  });
}

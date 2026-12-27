// SPDX-License-Identifier: MIT
/**
 * A MEMBER ERASED IS A MEMBER STILL.
 *
 * An erasure empties what is known of a person and ends nothing, so the
 * preview says what of theirs still runs: a membership with no last day, or
 * one still to come; a pack up to its last day, which a class names as what
 * holds a person. One that is over is not named, whatever it has no day for,
 * and nothing of anybody else's is.
 */
import { permissionsRepo, rolesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const en = (value: string) => ({ 'en-US': value });
const day = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

const club = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'club',
  name: 'Club',
  version: '0.1.0',
  publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
  license: 'MIT',
  description: { key: 'mft.club.desc', fallback: 'A club.' },
  categories: ['hospitality'],
  compatibility: { minAdminiumVersion: '0.4.12', engines: ['postgres', 'mysql', 'sqlite'] },
  navGroups: [{ key: 'desk', label: en('Desk'), order: 1 }],
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'persons', keyField: 'name', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'email', type: 'text', maxLength: 254, nullable: true, rules: { personal: true } }] },
      {
        ref: 'members',
        columns: [id, { ref: 'person_id', type: 'fk', references: 'persons', nullable: true }, { ref: 'state', type: 'enum', enum: ['active', 'leaving', 'left', 'died'], default: 'active' }, { ref: 'leaves_on', type: 'date', nullable: true }],
        states: { column: 'state', initial: 'active', moves: { active: ['leaving', 'died'], leaving: ['left'], left: [], died: [] } },
      },
      { ref: 'packs', columns: [id, { ref: 'person_id', type: 'fk', references: 'persons', nullable: true }, { ref: 'last_day', type: 'date', nullable: true }] },
      { ref: 'notes', columns: [id, { ref: 'person_id', type: 'fk', references: 'persons', nullable: true }, { ref: 'made_on', type: 'date', nullable: true }] },
    ],
  },
  recordClasses: [
    { key: 'members', label: en('Members'), tables: ['members'], person: { members: 'person_id' }, keep: { n: 3, unit: 'years', from: ['leaves_on'] }, then: 'delete' },
    { key: 'notes', label: en('Notes'), tables: ['notes'], person: { notes: 'person_id' }, keep: { n: 1, unit: 'years', from: ['made_on'], while: [{ table: 'packs', person: 'person_id', until: 'last_day' }] }, then: 'delete' },
  ],
  people: [{ table: 'persons', kind: 'people', email: 'email', name: 'name' }],
  pages: [{ ref: 'club-persons', template: 'page-crud', title: { key: 't.persons', fallback: 'People' }, nav: { group: 'desk', icon: 'list', order: 1 }, bindings: { rows: 'persons' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`what still runs of a person about to be erased, on ${dialect}`, () => {
    let s: WholeServer;
    const at = (name: string) => `${name}@club.example`;
    beforeAll(async () => {
      s = await wholeServer(dialect, club(), { people: { pia: [] } });
      const officer = await rolesRepo(s.meta).create({ slug: 'privacy-officer', name: 'Privacy officer' });
      await permissionsRepo(s.meta).grant(officer.id, 'system', 'privacy.manage', { allowed: true });
      await rolesRepo(s.meta).assignToUser(s.ids['pia']!, officer.id);
      await s.rows(`INSERT INTO club_persons (id, name, email) VALUES (1, 'Wang', '${at('wang')}'), (2, 'Lena', '${at('lena')}'), (3, 'Otto', '${at('otto')}'), (4, 'Kurt', '${at('kurt')}')`);
      // Wang is a member; Lena leaves next month; Otto died, and no day was written; Kurt left long ago.
      await s.rows(`INSERT INTO club_members (id, person_id, state, leaves_on) VALUES (1, 1, 'active', NULL), (2, 2, 'leaving', '${day(30)}'), (3, 3, 'died', NULL), (4, 4, 'left', '2020-01-31')`);
      await s.rows(`INSERT INTO club_packs (id, person_id, last_day) VALUES (1, 1, '${day(5)}'), (2, 1, '2021-05-01'), (3, 4, '2021-05-01')`);
      await s.rows(`INSERT INTO club_notes (id, person_id, made_on) VALUES (1, 1, NULL)`);
    }, 240_000);
    afterAll(async () => {
      await s?.close();
    });

    const running = async (name: string) => {
      const res = await s.send('pia', 'POST', '/api/v1/privacy/erase/preview', { address: at(name) });
      expect(res.statusCode, res.body).toBe(200);
      return (res.json() as { data: { running: { table: string; app: string; count: number }[] } }).data.running.map((one) => [one.table, one.app, one.count]).sort();
    };

    it('names a membership that has no end yet, one whose last day is to come, and a pack still good', async () => {
      expect(await running('wang')).toEqual([
        [s.t('members'), 'club', 1],
        [s.t('packs'), 'club', 1],
      ]);
      expect(await running('lena')).toEqual([[s.t('members'), 'club', 1]]);
    });

    it('says what the apps it names by key are called', async () => {
      const res = await s.get('pia', '/api/v1/privacy/app-names');
      expect(res.statusCode, res.body).toBe(200);
      expect((res.json() as { data: { names: Record<string, string> } }).data.names).toMatchObject({ club: 'Club' });
    });

    it('names nothing that is over', async () => {
      expect(await running('otto')).toEqual([]);
      expect(await running('kurt')).toEqual([]);
    });
  });
}

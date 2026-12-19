// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A ROW THAT IS WHOEVER'S A LISTING'S OWN LINK IS, installed on every engine:
 * a person is a teacher's while they hold a place in a class of the
 * teacher's (and have not left it), or an active enrolment on a course of
 * theirs — `belongs: [{ through: { table, link, via, while } }]`. The rows
 * that hang off a person (an absence note) follow. A teacher reads their own
 * students and nobody else in the school; another teacher the other way round.
 */
import { parseDatabaseModel } from '@adminium/engine';
import { overridesRepo, rolesRepo, snapshotsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { applyOverrides } from '../src/connections/effective-schema.js';
import { rowLimitFor } from '../src/crud/row-limit.js';
import { resolvePermissionSet } from '../src/rbac/resolver.js';
import { ENGINES, installHarness, type Harness } from './app-install-harness.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const name = { ref: 'name', type: 'text', maxLength: 80 };
const fk = (ref: string, references: string) => ({ ref, type: 'fk', references });

function manifest(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'sch',
    name: 'School',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'AGPL-3.0-only',
    description: { key: 'd', fallback: 'School.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.4.0-rc.19' },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'staff', columns: [id, name, { ref: 'user_id', type: 'text', maxLength: 36, rules: { staff: true } }] },
        { ref: 'courses', columns: [id, name], belongs: [{ through: { table: 'course_staff', link: 'course_id', user: 'staff_id', person: 'user_id' } }] },
        { ref: 'course_staff', columns: [id, fk('course_id', 'courses'), fk('staff_id', 'staff')] },
        { ref: 'classes', columns: [id, name, fk('course_id', 'courses')], belongs: [{ through: { table: 'class_staff', link: 'class_id', user: 'staff_id', person: 'user_id' } }, { via: 'course_id' }] },
        { ref: 'class_staff', columns: [id, fk('class_id', 'classes'), fk('staff_id', 'staff')] },
        {
          ref: 'people',
          columns: [id, name, { ref: 'note', type: 'text', maxLength: 200, nullable: true }],
          belongs: [
            { through: { table: 'class_members', link: 'person_id', via: 'class_id', while: { column: 'left_on', isNull: true } } },
            { through: { table: 'enrolments', link: 'person_id', via: 'course_id', while: { column: 'state', in: ['active'] } } },
          ],
        },
        { ref: 'class_members', columns: [id, fk('class_id', 'classes'), fk('person_id', 'people'), { ref: 'left_on', type: 'date', nullable: true }], belongs: [{ via: 'class_id' }] },
        { ref: 'enrolments', columns: [id, fk('course_id', 'courses'), fk('person_id', 'people'), { ref: 'state', type: 'enum', enum: ['active', 'ended'], default: 'active' }], belongs: [{ via: 'course_id' }] },
        { ref: 'absence_notes', columns: [id, fk('person_id', 'people'), { ref: 'reason', type: 'text', maxLength: 200 }], belongs: [{ via: 'person_id' }] },
      ],
    },
    pages: [{ ref: 'sch-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
    roles: [
      {
        key: 'teacher',
        name: 'Teacher',
        permissions: ['table:@people:read', 'table:@people:update', 'table:@absence_notes:read', 'page:@sch-people:view'],
        limits: { people: { rows: { read: { reach: 'own' }, update: { reach: 'own' } } }, absence_notes: { rows: { read: { reach: 'own' } } } },
      },
    ],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  };
}

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`a person is a teacher's through a class place or an enrolment [${dialect}]`, () => {
    let h: Harness;
    const users: Record<'daniel' | 'tomas' | 'olga', string> = {} as never;
    const model = async () => applyOverrides(parseDatabaseModel((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema), await overridesRepo(h.meta).listForConnection(h.connectionId, { status: 'active' }));
    const tableId = async (table: string) => (await model()).tables.find((one) => one.name === table)!.id;
    /** The names `who` reaches in `table` by `action`, as their role's row test reads them on this engine. */
    const reached = async (who: keyof typeof users, table: string, action: 'read' | 'update', column = 'name'): Promise<string[]> => {
      const set = await resolvePermissionSet(h.meta, { kind: 'user', id: users[who], label: who });
      const test = rowLimitFor({ set, connectionId: h.connectionId, model: await model(), today: '2026-12-18' }, await tableId(table), action);
      expect(test).not.toBeNull();
      const { db } = await h.manager.data(h.connectionId);
      const rows = await db.selectFrom(await tableId(table)).select(column as never).where(test!(db, table)).execute();
      return rows.map((row) => String((row as Record<string, unknown>)[column])).sort();
    };

    beforeAll(async () => {
      h = await installHarness(dialect);
      const installed = await h.install(manifest());
      expect(installed.statusCode, installed.body).toBe(200);
      const teacher = (await rolesRepo(h.meta).findBySlug('sch-teacher'))!;
      for (const who of ['daniel', 'tomas', 'olga'] as const) {
        users[who] = (await usersRepo(h.meta).create({ email: `${who}@school.test`, name: who })).id;
        await rolesRepo(h.meta).assignToUser(users[who], teacher.id);
      }
      await h.run(`INSERT INTO sch_staff (id, name, user_id) VALUES (1, 'Daniel', '${users.daniel}'), (2, 'Tomás', '${users.tomas}'), (3, 'Olga', '${users.olga}')`);
      // Daniel teaches the Evenings course and its B1 class; Tomás the Teens course's B2, and a class B3 of Daniel's course.
      await h.run(`INSERT INTO sch_courses (id, name) VALUES (1, 'Evenings'), (2, 'Teens')`);
      await h.run(`INSERT INTO sch_course_staff (id, course_id, staff_id) VALUES (1, 1, 1), (2, 2, 2)`);
      await h.run(`INSERT INTO sch_classes (id, name, course_id) VALUES (1, 'B1', 1), (2, 'B2', 2), (3, 'B3', 1)`);
      await h.run(`INSERT INTO sch_class_staff (id, class_id, staff_id) VALUES (1, 1, 1), (2, 2, 2), (3, 3, 2)`);
      await h.run(
        `INSERT INTO sch_people (id, name, note) VALUES (1, 'Leo', 'B1'), (2, 'Ana', 'enrolled'), (3, 'Mia', 'custody order'), (4, 'Old', 'left B1'), (5, 'Ned', 'enrolment ended'), (6, 'Zed', 'nobody'), (7, 'Pia', 'B3')`,
      );
      await h.run(`INSERT INTO sch_class_members (id, class_id, person_id, left_on) VALUES (1, 1, 1, NULL), (2, 2, 3, NULL), (3, 1, 4, '2026-09-01'), (4, 3, 7, NULL)`);
      await h.run(`INSERT INTO sch_enrolments (id, course_id, person_id, state) VALUES (1, 1, 2, 'active'), (2, 1, 5, 'ended')`);
      await h.run(`INSERT INTO sch_absence_notes (id, person_id, reason) VALUES (1, 1, 'Leo: dentist'), (2, 3, 'Mia: clinic'), (3, 2, 'Ana: travel'), (4, 7, 'Pia: ill')`);
    }, 180_000);
    afterAll(async () => {
      await h?.close();
    });

    it('installs the way, the listing’s link named', async () => {
      const people = (await model()).tables.find((table) => table.name === 'sch_people')!;
      expect(people.belongs).toEqual([
        { through: { table: await tableId('sch_class_members'), link: 'person_id', via: 'class_id', while: { column: 'left_on', isNull: true } } },
        { through: { table: await tableId('sch_enrolments'), link: 'person_id', via: 'course_id', while: { column: 'state', in: ['active'] } } },
      ]);
    });

    it('a teacher reads the people in their classes and on their courses, and nobody else', async () => {
      // Leo by his B1 place, Ana by her enrolment, Pia by her place in a class of Daniel's course.
      expect(await reached('daniel', 'sch_people', 'read')).toEqual(['Ana', 'Leo', 'Pia']);
      expect(await reached('daniel', 'sch_people', 'update')).toEqual(['Ana', 'Leo', 'Pia']);
      // Tomás the other way round: Mia of his B2, Pia of his B3; nobody of Daniel's.
      expect(await reached('tomas', 'sch_people', 'read')).toEqual(['Mia', 'Pia']);
      // A teacher with no class and no course reads nobody.
      expect(await reached('olga', 'sch_people', 'read')).toEqual([]);
    });

    it('a place given up, or an enrolment ended, makes the person nobody’s by it', async () => {
      const everyone = [...(await reached('daniel', 'sch_people', 'read')), ...(await reached('tomas', 'sch_people', 'read'))];
      for (const gone of ['Old', 'Ned', 'Zed']) expect(everyone).not.toContain(gone);
      await h.run(`UPDATE sch_class_members SET left_on = '2026-12-01' WHERE id = 1`);
      expect(await reached('daniel', 'sch_people', 'read')).toEqual(['Ana', 'Pia']);
      await h.run(`UPDATE sch_class_members SET left_on = NULL WHERE id = 1`);
    });

    it('a row that hangs off a person is whoever’s the person is', async () => {
      // A listing's link is a hop of its own: Pia's note reaches her class's course, and so its teacher.
      expect(await reached('daniel', 'sch_absence_notes', 'read', 'reason')).toEqual(['Ana: travel', 'Leo: dentist', 'Pia: ill']);
      expect(await reached('tomas', 'sch_absence_notes', 'read', 'reason')).toEqual(['Mia: clinic', 'Pia: ill']);
      expect(await reached('olga', 'sch_absence_notes', 'read', 'reason')).toEqual([]);
    });
  });
}

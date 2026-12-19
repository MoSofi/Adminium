// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A STORED COUNT OVER ROWS REACHED THROUGH THEIR PARENT, installed on every
 * engine. An enrolment keeps how many of its lessons are done (a rollup of
 * progress by `enrolment_id`), and a teacher reads only their own courses'
 * progress. Refused while progress is reached by its course alone: nothing
 * then says the teacher reaches every row an enrolment counts. Installed once
 * progress is also reached through the enrolment it is counted on, and then
 * the figure a teacher reads is the rows they could list, on every enrolment
 * they read; another course's teacher reads neither.
 */
import { parseDatabaseModel } from '@adminium/engine';
import { validateManifest } from '@adminium/manifest';
import { overridesRepo, rolesRepo, snapshotsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { applyOverrides } from '../src/connections/effective-schema.js';
import { rowLimitFor } from '../src/crud/row-limit.js';
import { resolvePermissionSet } from '../src/rbac/resolver.js';
import { ENGINES, installHarness, type Harness } from './app-install-harness.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const name = { ref: 'name', type: 'text', maxLength: 80 };
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, ...(nullable ? { nullable: true } : {}) });

function manifest(throughEnrolment: boolean): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'lrn',
    name: 'Learning',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'AGPL-3.0-only',
    description: { key: 'd', fallback: 'Learning.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.4.0-rc.19' },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'staff', columns: [id, name, { ref: 'user_id', type: 'text', maxLength: 36, rules: { staff: true } }] },
        { ref: 'people', columns: [id, name] },
        { ref: 'courses', columns: [id, name], belongs: [{ through: { table: 'course_staff', link: 'course_id', user: 'staff_id', person: 'user_id' } }] },
        { ref: 'course_staff', columns: [id, fk('course_id', 'courses'), fk('staff_id', 'staff')] },
        {
          ref: 'enrolments',
          columns: [id, fk('course_id', 'courses'), fk('person_id', 'people'), { ref: 'lessons_done', type: 'int', nullable: true, rules: { rollup: { from: 'progress', via: 'enrolment_id', count: true } } }],
          unique: [['person_id', 'course_id']],
          belongs: [{ via: 'course_id' }],
        },
        {
          ref: 'progress',
          columns: [
            id,
            fk('course_id', 'courses'),
            fk('person_id', 'people'),
            { ...fk('enrolment_id', 'enrolments', true), rules: { linkBy: { table: 'enrolments', on: [{ column: 'person_id', equals: 'person_id' }, { column: 'course_id', equals: 'course_id' }] } } },
            { ref: 'lesson', type: 'text', maxLength: 40 },
          ],
          // A row the link leaves empty (no enrolment yet) is still its course's.
          belongs: throughEnrolment ? [{ via: 'course_id' }, { via: 'enrolment_id' }] : [{ via: 'course_id' }],
        },
      ],
    },
    pages: [{ ref: 'lrn-enrolments', template: 'page-crud', title: { key: 't', fallback: 'Enrolments' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'enrolments' } }],
    roles: [
      {
        key: 'teacher',
        name: 'Teacher',
        permissions: ['table:@enrolments:read', 'table:@progress:read', 'page:@lrn-enrolments:view'],
        limits: { enrolments: { rows: { read: { reach: 'own' } } }, progress: { rows: { read: { reach: 'own' } } } },
      },
    ],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  };
}

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`a stored count over rows reached through their parent [${dialect}]`, () => {
    let h: Harness;
    const users: Record<'daniel' | 'tomas', string> = {} as never;
    const model = async () => applyOverrides(parseDatabaseModel((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema), await overridesRepo(h.meta).listForConnection(h.connectionId, { status: 'active' }));
    const tableId = async (table: string) => (await model()).tables.find((one) => one.name === table)!.id;
    /** The rows `who` reads of `table`, as their role's row test reads them on this engine. */
    const reached = async (who: keyof typeof users, table: string): Promise<Record<string, unknown>[]> => {
      const set = await resolvePermissionSet(h.meta, { kind: 'user', id: users[who], label: who });
      const test = rowLimitFor({ set, connectionId: h.connectionId, model: await model(), today: '2026-12-19' }, await tableId(table), 'read');
      expect(test).not.toBeNull();
      const { db } = await h.manager.data(h.connectionId);
      return (await db.selectFrom(await tableId(table)).selectAll().where(test!(db, table)).execute()) as Record<string, unknown>[];
    };

    beforeAll(async () => {
      h = await installHarness(dialect);
    }, 180_000);
    afterAll(async () => {
      await h?.close();
    });

    it('is refused while the counted rows are reached by their course alone, and says how they are reached through the enrolment', async () => {
      // The install reads the manifest with the same check, and refuses it whole.
      const refused = validateManifest(manifest(false));
      const said = refused.ok ? [] : refused.issues.map((issue) => issue.message);
      expect(said).toEqual([
        '"enrolments.lessons_done" is a stored total of "progress", of which "teacher" reaches only some rows: a stored total is every row\'s. Reach those rows through the row they are counted on (a way { "via": "enrolment_id" } in "progress".belongs), work it out when it is read (a measure), or keep the column from that role (limits.enrolments.readable)',
      ]);
    });

    it('installs once progress is reached through the enrolment it is counted on', async () => {
      const installed = await h.install(manifest(true));
      expect(installed.statusCode, installed.body).toBe(200);
      const teacher = (await rolesRepo(h.meta).findBySlug('lrn-teacher'))!;
      for (const who of ['daniel', 'tomas'] as const) {
        users[who] = (await usersRepo(h.meta).create({ email: `${who}@school.test`, name: who })).id;
        await rolesRepo(h.meta).assignToUser(users[who], teacher.id);
      }
      await h.run(`INSERT INTO lrn_staff (id, name, user_id) VALUES (1, 'Daniel', '${users.daniel}'), (2, 'Tomás', '${users.tomas}')`);
      await h.run(`INSERT INTO lrn_people (id, name) VALUES (1, 'Ana'), (2, 'Leo')`);
      await h.run(`INSERT INTO lrn_courses (id, name) VALUES (1, 'Evenings'), (2, 'Teens')`);
      await h.run(`INSERT INTO lrn_course_staff (id, course_id, staff_id) VALUES (1, 1, 1), (2, 2, 2)`);
      await h.run(`INSERT INTO lrn_enrolments (id, course_id, person_id, lessons_done) VALUES (1, 1, 1, 2), (2, 2, 1, 1), (3, 2, 2, 0)`);
      // Ana's two lessons on Evenings and one on Teens; Leo's lesson on Evenings before any enrolment of his there.
      await h.run(
        `INSERT INTO lrn_progress (id, course_id, person_id, enrolment_id, lesson) VALUES (1, 1, 1, 1, 'E1'), (2, 1, 1, 1, 'E2'), (3, 2, 1, 2, 'T1'), (4, 1, 2, NULL, 'E1')`,
      );
    });

    it('a teacher reads, on every enrolment they read, a count of exactly the rows they list', async () => {
      for (const who of ['daniel', 'tomas'] as const) {
        const progress = await reached(who, 'lrn_progress');
        const everyRow = await h.rows('SELECT enrolment_id FROM lrn_progress');
        for (const enrolment of await reached(who, 'lrn_enrolments')) {
          const counted = everyRow.filter((row) => Number(row['enrolment_id']) === Number(enrolment['id'])).length;
          const listed = progress.filter((row) => Number(row['enrolment_id']) === Number(enrolment['id'])).length;
          expect({ who, enrolment: enrolment['id'], listed }).toEqual({ who, enrolment: enrolment['id'], listed: counted });
        }
      }
      // Daniel reads Ana's Evenings enrolment and its two lessons, and Leo's lesson there with no enrolment yet.
      expect((await reached('daniel', 'lrn_enrolments')).map((row) => Number(row['id']))).toEqual([1]);
      expect((await reached('daniel', 'lrn_progress')).map((row) => String(row['lesson'])).sort()).toEqual(['E1', 'E1', 'E2']);
      // Tomás reads Teens only: nothing of Evenings, its count included.
      expect((await reached('tomas', 'lrn_enrolments')).map((row) => Number(row['id'])).sort()).toEqual([2, 3]);
      expect((await reached('tomas', 'lrn_progress')).map((row) => String(row['lesson']))).toEqual(['T1']);
    });
  });
}

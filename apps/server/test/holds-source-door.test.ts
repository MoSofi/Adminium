// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE SOURCE DOOR, on SQLite, Postgres and MySQL.
 * A course's gate is held by rows — an enrolment, a credit, an accepted
 * application, a class place. The install check keeps browsers from writing
 * them; this door keeps the writers a person drives. Making such a row, or
 * moving a column a source reads, from the dashboard, an undo or a person's
 * file is for a holder of the app's enrol right (`holds:@:enrol`). The
 * payments engine, the app's own rules and its sample rows are not asked;
 * nor is a removal, which opens nothing.
 */
import type { Manifest } from '@adminium/manifest';
import { manifestsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { lessonsHolds, school } from '../../../packages/manifest/test/courses-fixture.js';
import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { roleIssues, roleSlugFor } from '../src/apps/manifest-roles.js';
import { createHoldsSourceDoor } from '../src/crud/holds-source-door.js';
import type { WriteContext } from '../src/crud/write-service.js';
import { TEST_SECRET } from './helpers.js';
import { installInvoicing, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.16' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

type Doc = Record<string, unknown>;
const START = '2026-12-01T09:00:00Z';
const ENROLMENTS = ['table:@enrolments:read', 'table:@enrolments:create', 'table:@enrolments:update', 'table:@enrolments:delete', 'table:@lessons:create'];

function manifest(): Doc {
  const doc = school();
  doc['compatibility'] = { minAdminiumVersion: '0.4.0-rc.16' };
  doc['roles'] = [
    { key: 'registrar', name: 'Registrar', permissions: ['holds:@:enrol', ...ENROLMENTS] },
    { key: 'teacher', name: 'Teacher', permissions: ENROLMENTS },
  ];
  return doc;
}

describe('the enrol right, as an app gives it', () => {
  it('is an app’s, and only where a gate is held by rows', () => {
    expect(roleIssues(manifest() as unknown as Manifest)).toEqual([]);
    const { rows: _rows, ...membershipOnly } = lessonsHolds();
    const doc = manifest();
    (doc['publicAccess'] as Doc[])[1]!['holds'] = membershipOnly;
    (doc['publicAccess'] as Doc[]).splice(2, 1);
    expect(roleIssues(doc as unknown as Manifest).map((issue) => issue.message)).toEqual(['The role "registrar": "holds:@:enrol" makes the rows a public entry\'s holds reads, and no entry of this app holds by rows.']);
    expect(roleIssues({ ...manifest(), kind: 'add-on', addOn: {} } as unknown as Manifest).map((issue) => issue.message)).toContain('The role "registrar": "holds:@:enrol" is given by an app\'s role, never an add-on\'s.');
  });
});

describe.each(LEGS)('the source door — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  const as: Record<'registrar' | 'teacher' | 'owner', WriteContext> = {} as never;
  const by = (who: WriteContext, over: Partial<WriteContext> = {}): WriteContext => ({ ...who, ...over });
  const refused = (made: Promise<unknown>) => expect(made).rejects.toMatchObject({ statusCode: 403, details: { reason: 'NO_HOLDS_ENROL_ACCESS' } });

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, manifest());
    w = await writerFor(h, 'Europe/London', { holdsSourceDoor: createHoldsSourceDoor({ meta: h.meta, manifests: manifestsRepo(h.meta, addOnCredentialCryptoFromSecret(TEST_SECRET)) }) });
    const roles = rolesRepo(h.meta);
    const users = usersRepo(h.meta);
    const person = async (email: string, slug: string) => {
      const user = await users.create({ email, name: email.split('@')[0]!, status: 'active' });
      await roles.assignToUser(user.id, (await roles.findBySlug(slug))!.id);
      return { origin: 'dashboard', hops: 0, actor: { kind: 'user', id: user.id, label: user.name }, request: null } satisfies WriteContext;
    };
    as.registrar = await person('rae@school.test', roleSlugFor('studio', 'registrar'));
    as.teacher = await person('tom@school.test', roleSlugFor('studio', 'teacher'));
    as.owner = await person('olu@school.test', 'super-admin');
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (2, 'Noor', 'noor@example.com')`);
    await h.rows(`insert into courses (id, title) values (1, 'Spanish'), (2, 'French')`);
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await h.close();
  });

  it.skipIf(!available)('enrols only by a person with the right, or the Super Admin', async () => {
    const enrolment = { person_id: 1, course_id: 1, state: 'active', starts_at: START };
    await refused(w.create('enrolments', enrolment, as.teacher));
    const made = await w.create('enrolments', enrolment, as.registrar);
    expect(Number(made['course_id'])).toBe(1);
    await w.create('enrolments', { ...enrolment, person_id: 2 }, as.owner);
    // A table no gate is held by is a teacher's as their grants say.
    await w.create('lessons', { course_id: 1, title: 'Hola' }, as.teacher);
  });

  it.skipIf(!available)('moves what a source reads only with the right; the same value again is no move', async () => {
    const id = Number((await w.create('enrolments', { person_id: 1, course_id: 2, state: 'active', starts_at: START }, as.registrar))['id']);
    const stored = (await h.rows(`select * from enrolments where id = ${String(id)}`))[0]!;
    for (const change of [{ state: 'ended' }, { course_id: 1 }, { person_id: 2 }, { ends_at: '2030-01-01T00:00:00Z' }]) {
      await refused(w.writes.update({ target: w.targetOf('enrolments'), pk: { id }, values: change, before: stored, context: as.teacher, announce: async () => {} }));
    }
    await w.writes.update({ target: w.targetOf('enrolments'), pk: { id }, values: { state: 'active', starts_at: START }, before: stored, context: as.teacher, announce: async () => {} });
    await w.update('enrolments', id, { state: 'ended' }, as.registrar);
    // An undo and a person's own file are a person's too.
    await refused(w.update('enrolments', id, { state: 'active', starts_at: START }, by(as.teacher, { origin: 'undo' })));
    await refused(w.create('enrolments', { person_id: 2, course_id: 2, state: 'active', starts_at: START }, by(as.teacher, { origin: 'import', stamps: 'left-out' })));
    // A removal opens nothing: the teacher's delete grant is enough.
    expect(await w.writes.delete({ target: w.targetOf('enrolments'), pk: { id }, context: as.teacher, announce: async () => {} })).toBe(1);
  });

  it.skipIf(!available)('asks nobody of the app’s own rules, the payments engine or its sample rows', async () => {
    const rule: WriteContext = { origin: 'automation', hops: 1, actor: { kind: 'automation', id: 'rule_1', label: 'Paid → enrol' }, request: null };
    await w.create('enrolments', { person_id: 1, course_id: 1, state: 'active', starts_at: START }, rule);
    await w.create('enrolments', { person_id: 2, course_id: 1, state: 'active', starts_at: START }, { origin: 'payment', hops: 0, actor: { kind: 'system', id: null, label: 'Payments' }, request: null });
    await w.create('enrolments', { person_id: 2, course_id: 2, state: 'active', starts_at: START }, by(as.teacher, { origin: 'import' }));
  });
});

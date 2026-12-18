// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): an import's "link by
 * another column" ignores the importer's read rights. `assertImportReadable`
 * checks the target table and the mapped column, never the `by` column's
 * table; `linkLines` (`data-io/import-judge.ts`) then reads that table as
 * Adminium. A staff role that may bring rows into `enrolments` but reads no
 * `customers` previews a file naming students by e-mail and learns, a line at
 * a time, whether each address is a customer. Fails today; passes once fixed.
 *
 * The preview route (`GET /imports/:id/preview`) is a thin shell over the
 * judge: this drives the same calls it makes (`openImportJudge` as the
 * requester, `judge.mapping`, `judge.parse`, `linkLines`, `judge.lines`).
 */
import { filesRepo, importsRepo, permissionsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { schoolPeople, withClassMail } from '../../../packages/manifest/test/school-people-fixture.js';
import { linkLines, openImportJudge, type ImportLine, type LineVerdict } from '../src/data-io/import-judge.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.17' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

const ACTIONS = { read: false, create: false, update: false, delete: false, export: false, import: false };
const HEADER = ['student', 'course', 'state', 'starts'];
/** Line 1 names a customer; line 2 an address that is nobody's. */
const DATA = [
  ['mia@example.com', '1', 'active', '2026-09-01 08:00:00'],
  ['eve@example.com', '1', 'active', '2026-09-01 08:00:00'],
];
const COLUMNS = [
  { from: 'student', to: 'person_id', by: 'email' },
  { from: 'course', to: 'course_id' },
  { from: 'state', to: 'state' },
  { from: 'starts', to: 'starts_at' },
];

describe.each(LEGS)('t19a import link-by oracle — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let views: ReturnType<typeof createPublicViews>;
  const tableOf = async (ref: string) => {
    const view = (await views.viewFor(h.connectionId))!;
    const real = h.real(ref);
    return view.table((view.model.tables.find((table) => table.name === real) ?? view.model.tables.find((table) => table.name === ref)!).id);
  };

  /** A person with these grants on the app's tables, by their manifest names; or a super admin. */
  const person = async (name: string, grants: Record<string, Partial<typeof ACTIONS>> | 'super-admin') => {
    const user = await usersRepo(h.meta).create({ email: `${name}${String(Date.now())}@school.test`, name, status: 'active' });
    if (grants === 'super-admin') {
      await rolesRepo(h.meta).assignToUser(user.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
      return user.id;
    }
    const role = await rolesRepo(h.meta).create({ slug: `${name}-${String(Date.now())}`, name } as never);
    for (const [ref, actions] of Object.entries(grants)) {
      await permissionsRepo(h.meta).grant(role.id, 'table', `${h.connectionId}/${(await tableOf(ref)).id}`, { ...ACTIONS, ...actions } as never);
    }
    await rolesRepo(h.meta).assignToUser(user.id, role.id);
    return user.id;
  };

  /** What the preview would tell its requester of each line, as `status code`; or that it refused the whole import. */
  const preview = async (userId: string): Promise<string[] | 'refused whole'> => {
    const file = await filesRepo(h.meta).create({ filename: 'owns.csv', mime: 'text/csv', sizeBytes: 1, sha256: 'x', kind: 'upload' });
    const job = await importsRepo(h.meta).create({
      connectionId: h.connectionId,
      tableName: (await tableOf('enrolments')).id,
      requestedBy: userId,
      fileId: file.id,
      mapping: { columns: COLUMNS },
      options: { mode: 'insert' },
    } as never);
    let judge: Awaited<ReturnType<typeof openImportJudge>>;
    try {
      judge = await openImportJudge({ meta: h.meta, manager: h.manager }, job, userId);
    } catch {
      return 'refused whole';
    }
    const mapped = judge.mapping(HEADER);
    const batch: ImportLine[] = [];
    for (const [index, record] of DATA.entries()) {
      const parsed = judge.parse(mapped, record, index + 1);
      expect(parsed.issues, JSON.stringify(parsed.issues)).toBeNull();
      batch.push(parsed.line!);
    }
    const unnamed = await linkLines(judge.db, judge.dialect, batch);
    const named = batch.filter((line) => !unnamed.has(line));
    const verdicts = await judge.lines(named, { hooks: false, earlier: new Map(), earlierKeys: new Map() } as never);
    const byRow = new Map<number, LineVerdict>([...named.map((line, index) => [line.rowNumber, verdicts[index]!] as const), ...[...unnamed].map(([line, verdict]) => [line.rowNumber, verdict] as const)]);
    return batch.map((line) => {
      const verdict = byRow.get(line.rowNumber)!;
      return verdict.status === 'refused' ? `refused ${verdict.code}` : verdict.status;
    });
  };

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, withClassMail(schoolPeople()));
    views = createPublicViews(h.meta);
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (2, 'Noor', 'noor@example.com')`);
    await h.rows(`insert into courses (id, title, code) values (1, 'Spanish', 'ES-B1')`);
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await h.close();
  });

  it.skipIf(!available)('tells an office that reads the customers which address is nobody’s (control)', async () => {
    const office = await person('office', 'super-admin');
    expect(await preview(office)).toEqual(['new', 'refused NOT_FOUND']);
  });

  it.skipIf(!available)('never tells an importer who reads no customers whether an address is a customer', async () => {
    const clerk = await person('clerk', { enrolments: { read: true, create: true, import: true }, courses: { read: true } });
    const told = await preview(clerk);
    // Refused whole, or both lines told alike: either way, nothing of who is a customer.
    if (told !== 'refused whole') expect(told[0]).toBe(told[1]);
  });
});

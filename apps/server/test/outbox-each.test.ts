// SPDX-License-Identifier: AGPL-3.0-only
/**
 * ONE MESSAGE TO EACH OF MANY, on SQLite, Postgres and MySQL. A change
 * to a class's timetable queues one message for each member still in the
 * class, and one for each of their guardians whose link is active — nobody
 * who left, no invited or ended guardian, nobody twice — each person their
 * own message, written once however often the producer hears the row.
 */
import { documentSequencesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { schoolPeople, withClassMail } from '../../../packages/manifest/test/school-people-fixture.js';
import { createWriteService } from '../src/crud/write-service.js';
import { createOutboxProducers } from '../src/outbox/producers.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.17' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

describe.each(LEGS)('one message to each of many — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let producers: ReturnType<typeof createOutboxProducers>;
  let views: ReturnType<typeof createPublicViews>;
  /** A table of the app's, by its manifest name, as the snapshot holds it. */
  const tableOf = async (ref: string) => {
    const view = (await views.viewFor(h.connectionId))!;
    const real = h.real(ref);
    return view.table((view.model.tables.find((table) => table.name === real) ?? view.model.tables.find((table) => table.name === ref)!).id);
  };

  const changed = async (id: number) => {
    const table = (await tableOf('timetable_changes'));
    const after = (await h.rows(`select * from timetable_changes where id = ${String(id)}`))[0]!;
    await producers.onRecordEvent({ connectionId: h.connectionId, table, action: 'create', entity: { connectionId: h.connectionId, table: table.id, pk: { id }, label: '' }, before: null, after } as never);
  };
  const told = async (change: number) =>
    (await h.rows(`select kind, customer_id, to_address from messages where change_id = ${String(change)} order by kind, customer_id`)).map((row) => `${String(row['kind'])} ${String(row['customer_id'])} ${String(row['to_address'])}`);

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, withClassMail(schoolPeople()));
    views = createPublicViews(h.meta);
    producers = createOutboxProducers({ meta: h.meta, manager: h.manager, viewFor: views.viewFor, writes: createWriteService({ sequences: documentSequencesRepo(h.meta) }) });
    await h.rows(
      `insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (2, 'Noor', 'noor@example.com'), (3, 'Leo', 'leo@example.com'), (4, 'Gus', 'gus@example.com'), (5, 'Ida', 'ida@example.com'), (6, 'Tom', 'tom@example.com')`,
    );
    await h.rows(`insert into courses (id, title) values (1, 'Spanish')`);
    await h.rows(`insert into classes (id, course_id, name) values (1, 1, 'Tuesday'), (2, 1, 'Thursday')`);
    // Mia and Noor are in Tuesday's class; Leo left it; Noor is in Thursday's too.
    await h.rows(`insert into class_members (id, class_id, person_id, left_on) values (1, 1, 1, null), (2, 1, 2, null), (3, 1, 3, '2026-11-01'), (4, 2, 2, null)`);
    // Gus follows Mia and Noor (active), Ida's link to Mia is only invited, Tom's to Noor ended, and Leo's guardian Gus no longer reaches a left member.
    await h.rows(
      `insert into guardian_links (id, guardian_id, student_id, state, guardian_proved_at, student_accepted_at, ended_at) values
        (1, 4, 1, 'active', '2026-12-01 10:00:00', '2026-12-01 10:00:00', null),
        (2, 4, 2, 'active', '2026-12-01 10:00:00', '2026-12-01 10:00:00', null),
        (3, 5, 1, 'invited', null, null, null),
        (4, 6, 2, 'ended', '2026-12-01 10:00:00', '2026-12-01 10:00:00', '2026-12-02 10:00:00'),
        (5, 4, 3, 'active', '2026-12-01 10:00:00', '2026-12-01 10:00:00', null)`,
    );
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await h.close();
  });

  it.skipIf(!available)('tells each member still in the class, and each active guardian once', async () => {
    await h.rows(`insert into timetable_changes (id, class_id, note) values (1, 1, 'Room 4 on Tuesday')`);
    await changed(1);
    expect(await told(1)).toEqual([
      'class-change 1 mia@example.com',
      'class-change 2 noor@example.com',
      // Gus follows two members of the class: one message, not two.
      'class-change-guardian 4 gus@example.com',
    ]);
    // Heard again (a retried event): nobody is told twice.
    await changed(1);
    expect(await told(1)).toHaveLength(3);
  });

  it.skipIf(!available)('tells nobody of a class with nobody in it, and only that class’s people', async () => {
    await h.rows(`insert into classes (id, course_id, name) values (3, 1, 'Empty')`);
    await h.rows(`insert into timetable_changes (id, class_id, note) values (2, 3, 'Cancelled'), (3, 2, 'Moved to Friday')`);
    await changed(2);
    await changed(3);
    expect(await told(2)).toEqual([]);
    expect(await told(3)).toEqual(['class-change 2 noor@example.com', 'class-change-guardian 4 gus@example.com']);
  });
});

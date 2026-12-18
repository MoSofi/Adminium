// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): the enrol door ignores
 * its entry's `requireSetting`. It resolves the enrolments entry as a read,
 * and the switch is checked only on a write, so a school that switched
 * enrolling online off (a false bool in its settings row) still has a
 * learner enrol herself on a free course. Fails today; passes once fixed.
 *
 * The manifest is `learning-next.test.ts`'s (LA36), with a settings row and
 * `requireSetting` on the enrolments entry.
 */
import { validateManifest } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { school } from '../../../packages/manifest/test/courses-fixture.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.19' }));
// The memberships word installs here as it will once the release runs it.
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

type Doc = Record<string, unknown>;

/** `learning-next.test.ts`'s school's enrol door, free way only, behind a settings switch. */
function manifest(): Doc {
  const doc = school();
  doc['compatibility'] = { minAdminiumVersion: '0.4.0-rc.19' };
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  const table = (ref: string) => tables.find((one) => one['ref'] === ref)!;
  const columns = (ref: string) => table(ref)['columns'] as Doc[];
  columns('courses').push({ ref: 'state', type: 'enum', enum: ['draft', 'published'], default: 'published' }, { ref: 'free_signup', type: 'bool', default: false });
  columns('enrolments').push({ ref: 'way', type: 'enum', enum: ['paid', 'free', 'credit'], default: 'paid' });
  table('enrolments')['unique'] = [['person_id', 'course_id']];
  tables.push({ ref: 'school_settings', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'enrol_online', type: 'bool', default: true }] });
  (doc['publicAccess'] as Doc[]).push({
    table: 'enrolments',
    methods: ['GET'],
    select: ['id', 'course_id', 'state', 'way'],
    claimedBy: { table: 'customers', column: 'person_id' },
    level: 'verified',
    requireSetting: [{ table: 'school_settings', column: 'enrol_online' }],
    enrol: {
      target: { column: 'course_id', where: [{ column: 'state', in: ['published'] }] },
      values: { state: 'active' },
      at: 'starts_at',
      free: { where: [{ column: 'free_signup', in: [true] }], values: { way: 'free' } },
    },
  });
  return doc;
}

describe.each(LEGS)('the enrol door keeps to its entry\'s switch — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  let noor: string;

  beforeAll(async () => {
    if (!available) return;
    const parsed = validateManifest(manifest());
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    h = await installInvoicing(dialect, manifest());
    await mailReady(h.meta);
    const yes = dialect === 'postgres' ? 'true' : '1';
    const no = dialect === 'postgres' ? 'false' : '0';
    await h.rows(`insert into customers (id, name, email) values (2, 'Noor', 'noor@example.com')`);
    await h.rows(`insert into courses (id, title, state, free_signup) values (3, 'Taster', 'published', ${yes})`);
    await h.rows(`insert into lessons (id, course_id, title) values (3, 3, 'Taste')`);
    // The school switched enrolling online off.
    await h.rows(`insert into school_settings (id, enrol_online) values (1, ${no})`);
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    g = guest(shop, h);
    noor = await g.signIn('noor@example.com');
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop?.close();
    await h?.close();
  });

  it.skipIf(!available)('refuses an enrolment while the school has enrolling online switched off, and writes none', async () => {
    const asked = await g.request('POST', '/enrol/enrolments_verified/3', { payload: { way: 'free' }, session: noor });
    const made = await h.rows(`select id from enrolments where person_id = 2 and course_id = 3`);
    const said = `reply ${String(asked.statusCode)} ${asked.body}; enrolments written ${String(made.length)}`;
    expect(asked.statusCode, said).toBe(403);
    expect((asked.json() as { error?: { code: string } }).error?.code, said).toBe('PUBLIC_SWITCHED_OFF');
    expect(made, said).toHaveLength(0);
  });
});

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): a proved, active guardian
 * link can be re-pointed at another guardian or another student. The guard
 * (`crud/guardian-links.ts`) watches the three proof columns and the move to
 * active, never the two person columns, and `public-api/guardians.ts` trusts
 * whatever pair the row holds now. Fails today; passes once fixed.
 */
import { manifestsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { schoolPeople } from '../../../packages/manifest/test/school-people-fixture.js';
import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { bothDoors, createGuardianLinkGuard } from '../src/crud/guardian-links.js';
import { createHoldsSourceDoor } from '../src/crud/holds-source-door.js';
import type { WriteContext } from '../src/crud/write-service.js';
import { TEST_SECRET } from './helpers.js';
import { installInvoicing, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.17' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

type Doc = Record<string, unknown>;
const STAFF: WriteContext = { origin: 'dashboard', hops: 0, actor: { kind: 'system', id: null, label: 'Office' }, request: null };

describe.each(LEGS)('t19a guardian link re-point — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  let w: Awaited<ReturnType<typeof writerFor>>;
  const s: Record<'mia' | 'gus' | 'lea' | 'sam' | 'eve' | 'kim', string> = {} as never;

  const as = (session: string, method: 'GET' | 'POST', url: string, student: string | null, payload?: Doc) =>
    shop.composed.app.inject({
      method,
      url: `/api/v1/public${url}`,
      remoteAddress: g.from(),
      headers: { ...shop.headers(session), ...(student === null ? {} : { 'x-adminium-public-for': student }) },
      ...(payload === undefined ? {} : { payload }),
    });
  const marks = async (session: string, student: string | null): Promise<string[] | string> => {
    const res = await as(session, 'GET', '/records/grades_verified', student);
    if (res.statusCode !== 200) return `${String(res.statusCode)} ${(res.json() as { error: { code: string } }).error.code}`;
    return (res.json() as { data: { subject: string }[] }).data.map((row) => row.subject).sort();
  };
  const move = (session: string, id: number, verb: 'prove' | 'accept') => as(session, 'POST', `/guardians/${String(id)}/${verb}`, null, {});
  const linkRow = async (id: number) => (await h.rows(`select * from guardian_links where id = ${String(id)}`))[0]!;
  /** What a re-point did: refused, or let through with the proofs it carried, or with them cleared. */
  const repoint = async (made: Promise<unknown>, id: number): Promise<string> => {
    try {
      await made;
    } catch {
      return 'refused';
    }
    const row = await linkRow(id);
    const proved = row['guardian_proved_at'] !== null || row['student_accepted_at'] !== null || row['office_confirmed_at'] !== null;
    return row['state'] === 'active' && proved ? 'kept active with the old proofs' : 'proofs cleared';
  };

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, schoolPeople());
    const manifests = manifestsRepo(h.meta, addOnCredentialCryptoFromSecret(TEST_SECRET));
    w = await writerFor(h, 'Europe/London', { holdsSourceDoor: bothDoors(createHoldsSourceDoor({ meta: h.meta, manifests }), createGuardianLinkGuard({ meta: h.meta, manifests })) });
    await mailReady(h.meta);
    const no = dialect === 'postgres' ? 'false' : '0';
    await h.rows(
      `insert into customers (id, name, email, minor) values (1, 'Mia', 'mia@example.com', ${no}), (2, 'Gus', 'gus@example.com', ${no}), (3, 'Lea', 'lea@example.com', ${no}), (4, 'Sam', 'sam@example.com', ${no}), (5, 'Eve', 'eve@example.com', ${no}), (6, 'Kim', 'kim@example.com', ${no})`,
    );
    await h.rows(`insert into grades (id, person_id, subject, mark) values (1, 1, 'Maths', 'A'), (2, 1, 'Art', 'B'), (3, 3, 'Music', 'A'), (4, 4, 'Chemistry', 'C')`);
    // Three links, each to be proved by both sides through Adminium's own doors: Gus→Mia, Gus→Lea, Kim→Sam.
    await h.rows(`insert into guardian_links (id, guardian_id, student_id, state) values (1, 2, 1, 'invited'), (2, 2, 3, 'invited'), (3, 6, 4, 'invited')`);
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    g = guest(shop, h);
    for (const name of ['mia', 'gus', 'lea', 'sam', 'eve', 'kim'] as const) s[name] = await g.signIn(`${name}@example.com`);
    for (const [id, guardian, student] of [
      [1, s.gus, s.mia],
      [2, s.gus, s.lea],
      [3, s.kim, s.sam],
    ] as const) {
      const proved = await move(guardian, id, 'prove');
      expect(proved.statusCode, proved.body).toBe(200);
      const accepted = await move(student, id, 'accept');
      expect(accepted.statusCode, accepted.body).toBe(200);
      expect(accepted.json()).toMatchObject({ data: { state: 'active', reaches: true } });
    }
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await h.close();
  });

  it.skipIf(!available)('reaches a student through a link both sides proved (control)', async () => {
    expect(await marks(s.gus, '1')).toEqual(['Art', 'Maths']);
    expect(await marks(s.gus, '3')).toEqual(['Music']);
    expect(await marks(s.kim, '4')).toEqual(['Chemistry']);
    // Nobody else reaches them.
    expect(await marks(s.sam, '1')).toBe('403 PUBLIC_NOT_GUARDIAN');
    expect(await marks(s.eve, '3')).toBe('403 PUBLIC_NOT_GUARDIAN');
    expect(await marks(s.kim, '1')).toBe('403 PUBLIC_NOT_GUARDIAN');
  });

  it.skipIf(!available)('refuses a person’s file that re-points a proved link at another guardian, who reaches nothing of the student', async () => {
    const outcome = await repoint(w.update('guardian_links', 1, { guardian_id: 4 }, { ...STAFF, origin: 'import', stamps: 'left-out' }), 1);
    expect(await marks(s.sam, '1')).toBe('403 PUBLIC_NOT_GUARDIAN');
    expect(outcome).not.toBe('kept active with the old proofs');
  });

  it.skipIf(!available)('refuses a staff edit that re-points a proved link at another guardian, who reaches nothing of the student', async () => {
    const outcome = await repoint(w.update('guardian_links', 2, { guardian_id: 5 }, STAFF), 2);
    expect(await marks(s.eve, '3')).toBe('403 PUBLIC_NOT_GUARDIAN');
    expect(outcome).not.toBe('kept active with the old proofs');
  });

  it.skipIf(!available)('refuses an automation that re-points a proved link at another student, whom the guardian then does not reach', async () => {
    const outcome = await repoint(w.update('guardian_links', 3, { student_id: 1 }, { ...STAFF, origin: 'automation', hops: 1 }), 3);
    expect(await marks(s.kim, '1')).toBe('403 PUBLIC_NOT_GUARDIAN');
    expect(outcome).not.toBe('kept active with the old proofs');
  });
});

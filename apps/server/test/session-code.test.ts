// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SESSION CODE, through the public door, on SQLite, Postgres and
 * MySQL. A student marks themself present only with the code of the session
 * the mark names, while the teacher has it open: a code of another session,
 * one renewed since, one not opened yet or past its minutes, is refused; a
 * mark is made once; and wrong codes are guesses, held to the visitor's limit.
 */
import { manifestsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { schoolPeople } from '../../../packages/manifest/test/school-people-fixture.js';
import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { createHoldsSourceDoor } from '../src/crud/holds-source-door.js';
import type { WriteContext } from '../src/crud/write-service.js';
import { TEST_SECRET } from './helpers.js';
import { installInvoicing, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.16' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

const MINUTE = 60_000;
const when = (offset: number): string => new Date(Date.now() + offset).toISOString().slice(0, 19).replace('T', ' ');
const TEACHER: WriteContext = { origin: 'dashboard', hops: 0, actor: { kind: 'system', id: null, label: 'Teacher' }, request: null };

describe.each(LEGS)('a session code — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  let w: Awaited<ReturnType<typeof writerFor>>;
  const s: Record<'mia' | 'noor', string> = {} as never;
  let two = '';

  const mark = (session: number, code: string | null, who = s.mia, address?: string) =>
    shop.composed.app.inject({
      method: 'POST',
      url: '/api/v1/public/records/attendance_verified',
      remoteAddress: address ?? g.from(),
      headers: { ...shop.headers(who), ...(code === null ? {} : { 'x-adminium-code': code }) },
      payload: { values: { session_id: session } },
    });
  const said = (res: { statusCode: number; json: () => unknown }) => (res.statusCode === 201 ? 'made' : `${String(res.statusCode)} ${(res.json() as { error: { code: string } }).error.code}`);
  const codeOf = async (id: number) => String((await h.rows(`select code from sessions where id = ${String(id)}`))[0]!['code']);

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, schoolPeople());
    w = await writerFor(h, 'Europe/London', { holdsSourceDoor: createHoldsSourceDoor({ meta: h.meta, manifests: manifestsRepo(h.meta, addOnCredentialCryptoFromSecret(TEST_SECRET)) }) });
    await mailReady(h.meta);
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (2, 'Noor', 'noor@example.com')`);
    await h.rows(`insert into courses (id, title) values (1, 'Spanish')`);
    await h.rows(`insert into classes (id, course_id, name) values (1, 1, 'Tuesday')`);
    await h.rows(
      `insert into sessions (id, class_id, title, starts_at, ends_at, code, code_opened_at) values
        (1, 1, 'Week 1', '${when(0)}', '${when(60 * MINUTE)}', 'K7M2QX', null),
        (2, 1, 'Week 2', '${when(0)}', '${when(60 * MINUTE)}', 'P3R8TV', '${when(-MINUTE)}')`,
    );
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    g = guest(shop, h);
    s.mia = await g.signIn('mia@example.com');
    s.noor = await g.signIn('noor@example.com');
    // Session 2's code opened a minute ago, as the teacher's button writes it (a new code in the same write).
    await w.update('sessions', 2, { code_opened_at: new Date(Date.now() - MINUTE).toISOString() }, TEACHER);
    two = await codeOf(2);
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await h.close();
  });

  it.skipIf(!available)('takes a mark only with the open code of the session it names', async () => {
    expect(said(await mark(1, null))).toBe('403 PUBLIC_CODE_WRONG');
    // Session 1's code, not opened yet.
    expect(said(await mark(1, 'K7M2QX'))).toBe('410 PUBLIC_CODE_EXPIRED');
    // Session 2's open code, for session 1: another session's code is no code here.
    expect(said(await mark(1, two))).toBe('403 PUBLIC_CODE_WRONG');
    expect(said(await mark(2, 'ZZZZZZ'))).toBe('403 PUBLIC_CODE_WRONG');
    expect(said(await mark(2, `${two.slice(0, 3).toLowerCase()}-${two.slice(3).toLowerCase()}`))).toBe('made');
    const rows = await h.rows(`select person_id, session_id, ${dialect === 'mysql' ? '`by`' : '"by"'} as way from attendance`);
    expect(rows.map((row) => [Number(row['person_id']), Number(row['session_id']), row['way']])).toEqual([[1, 2, 'code']]);
    // Once: the same mark again makes nothing more.
    expect((await mark(2, two)).statusCode).not.toBe(201);
    expect(await h.rows(`select id from attendance`)).toHaveLength(1);
  });

  it.skipIf(!available)('stops a code when its minutes are up, and one the teacher renewed', async () => {
    await h.rows(`update sessions set code_opened_at = '${when(-90 * MINUTE)}' where id = 2`);
    expect(said(await mark(2, two, s.noor))).toBe('410 PUBLIC_CODE_EXPIRED');
    // Opening the code again makes a new one in the same write: the old one is no code.
    await w.update('sessions', 1, { code_opened_at: new Date().toISOString() }, TEACHER);
    const fresh = await codeOf(1);
    expect(fresh).not.toBe('K7M2QX');
    expect(said(await mark(1, 'K7M2QX', s.noor))).toBe('403 PUBLIC_CODE_WRONG');
    expect(said(await mark(1, fresh, s.noor))).toBe('made');
  });

  it.skipIf(!available)('holds wrong codes to the visitor’s guesses', async () => {
    const address = '10.250.250.250';
    const answers: string[] = [];
    for (let i = 0; i < 60; i += 1) {
      const said1 = said(await mark(2, `W${String(100000 + i).slice(1)}`, s.noor, address));
      answers.push(said1);
      if (said1.startsWith('429')) break;
    }
    expect(answers.at(-1)).toMatch(/^429 /);
    // Spent: even the right code waits.
    expect((await mark(1, await codeOf(1), s.noor, address)).statusCode).toBe(429);
  });
});

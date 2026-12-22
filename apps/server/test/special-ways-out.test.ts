// SPDX-License-Identifier: MIT
/**
 * EVERY WAY OUT OF A SPECIAL TABLE, on the whole server and each engine. What
 * somebody said of their health, and a proof they handed in, hold a phrase
 * that is nowhere else; each reader is asked as the role itself, by every
 * road there is, and the phrase is then looked for in all the server keeps
 * and in all it logged.
 */
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { apiKeysRepo, auditRepo, filesRepo, readLogRepo, rolesRepo, type StoredFile } from '@adminium/meta';
import { unzipSync } from 'fflate';
import { sql } from 'kysely';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createArchive } from '../src/archive/create.js';
import { archiveSigningKey } from '../src/archive/mac.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { withoutPrivateTables } from '../src/connections/effective-schema.js';
import { INSIDE_HEADER } from '../src/special/wall.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { rowLimitContextForUser, rowLimitContextOf } from '../src/crud/row-limit-context.js';
import { rowLimitFor } from '../src/crud/row-limit.js';
import { refuseToSendOut, staysHere } from '../src/special/outside.js';
import { createWriteService } from '../src/crud/write-service.js';
import { writeStores } from '../src/crud/write-stores.js';
import { generateApiKey } from '../src/rbac/api-keys.js';
import { resolvePermissionSet } from '../src/rbac/resolver.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { ANSWERS, DAY, MARKER, onDay, studioWorld, type Doc, type StudioWorld } from './special-world.helpers.js';

// The release that reads these words, whatever this checkout's own number still says.
vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: '0.4.9' }));

const SPECIAL = ['health_consents', 'health_answers', 'proof_files'] as const;
/** A small PDF with the phrase in it: what a person hands in. */
const PDF = Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n% ${MARKER}\ntrailer<</Root 1 0 R>>\n%%EOF\n`);

/** The rows a card was given, wherever its reply keeps them. */
function cardRows(reply: { body: string }): Doc[] {
  const found: Doc[] = [];
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (typeof value === 'object' && value !== null) {
      if ('id' in value) found.push(value as Doc);
      Object.values(value).forEach(walk);
    }
  };
  walk(JSON.parse(reply.body));
  return found;
}

describe.each(LEGS)('the ways out of a special table — %s', (dialect, available) => {
  let w: StudioWorld;
  let answerId = '';
  let fileId = '';
  const logged: string[] = [];
  const upload = (who: string | null, request: number | string, bytes: Buffer = PDF, name = 'x') =>
    w.served.composed.app.inject({
      method: 'POST',
      url: `/api/v1/public/proofs/requests/${String(request)}`,
      remoteAddress: `10.77.${String(Math.floor(Math.random() * 200))}.${String(Math.floor(Math.random() * 200))}`,
      headers: { ...(who === null ? w.served.headers() : w.sessionHeaders(who)), 'content-type': 'application/pdf', 'x-file-name': name },
      payload: bytes,
    });
  const storedFile = async (): Promise<StoredFile | null> => filesRepo(w.h.meta).findById(fileId);

  beforeAll(async () => {
    if (!available) return;
    w = await studioWorld(dialect, { logger: pino({ level: 'trace' }, { write: (line: string) => void logged.push(line) }) });
    expect((await w.me('PUT', '/health', 'lena', ANSWERS)).statusCode).toBe(200);
    answerId = String((await w.rows('health_answers'))[0]!['id']);
    // Lena is in Anna's class tomorrow.
    await w.put('sessions', [{ id: 1, title: 'Reformer', location: 'Ottensen', instructor_id: 1, starts_at: w.stamp(onDay(1, 600)) }]);
    await w.put('bookings', [{ id: 1, session_id: 1, person_id: 1, state: 'booked', instructor_id: 1, starts_at: w.stamp(onDay(1, 600)) }]);
    // Paul asked to leave for a serious reason; Jana did for her child Kim.
    await w.put('requests', [
      { id: 1, ref: 'req-1', person_id: 6, state: 'open', created_at: w.stamp(Date.now() - DAY) },
      { id: 2, ref: 'req-2', payer_id: 2, person_id: 3, state: 'open', created_at: w.stamp(Date.now() - DAY) },
      { id: 3, ref: 'req-3', person_id: 6, state: 'open', created_at: w.stamp(Date.now() - 31 * DAY) },
    ]);
  }, 300_000);
  afterAll(async () => {
    await w?.close();
  });

  describe.skipIf(!available)('a proof', () => {
    it('is taken from the person the row names, signed in, while it is open and in its days', async () => {
      expect((await upload(null, 1)).statusCode).toBe(404);
      expect((await upload('lena', 1)).statusCode).toBe(404);
      expect((await upload('paul', 99)).statusCode).toBe(404);
      const late = await upload('paul', 3);
      expect([late.statusCode, (late.json() as Doc)['error'].params.reason]).toEqual([409, 'closed']);
      // Another kind of file than the app takes.
      expect((await upload('paul', 1, Buffer.from('just words'))).statusCode).toBe(415);
      const taken = await upload('paul', 1);
      expect(taken.statusCode, taken.body).toBe(200);
      expect((taken.json() as Doc)['data']).toMatchObject({ open: true, given: true });
      const [row] = await w.rows('proof_files');
      expect(Number(row!['person_id'])).toBe(6);
      fileId = String(row!['file']);
      // Never the name it had: that alone may say what is wrong with somebody.
      expect((await storedFile())!.filename).toBe('proof');
      // A child's is given by who pays for them, and by nobody else.
      expect((await upload('paul', 2)).statusCode).toBe(404);
      expect((await upload('jana', 2)).statusCode).toBe(200);
    });

    it('takes the place of the earlier one, whose bytes are gone', async () => {
      const before = (await storedFile())!;
      expect((await upload('paul', 1)).statusCode).toBe(200);
      expect(await filesRepo(w.h.meta).findById(before.id)).toBeNull();
      const rows = (await w.rows('proof_files')).filter((row) => Number(row['request_id']) === 1);
      expect(rows).toHaveLength(1);
      fileId = String(rows[0]!['file']);
      expect(fileId).not.toBe(before.id);
    });

    it('sent several times at once is kept once: no other copy is left, attached or waiting', async () => {
      const every = async () => (await w.h.meta.db.selectFrom('adminium_files').select(['id', 'filename', 'deletedAt']).where('filename', '=', 'proof').execute()).map((file) => file.id).sort();
      const ofJana = String((await w.rows('proof_files')).find((row) => Number(row['request_id']) === 2)!['file']);
      for (let round = 0; round < 2; round += 1) {
        const replies = await Promise.all([1, 2, 3, 4].map(() => upload('paul', 1)));
        for (const reply of replies) expect([200, 409], reply.body).toContain(reply.statusCode);
        const rows = (await w.rows('proof_files')).filter((row) => Number(row['request_id']) === 1);
        expect(rows.length).toBeLessThanOrEqual(1);
        expect(await every()).toEqual([ofJana, ...rows.map((row) => String(row['file']))].sort());
        // Whoever was told that theirs was taken: there is one.
        if (replies.some((reply) => reply.statusCode === 200)) expect(rows).toHaveLength(1);
      }
      if (dialect === 'sqlite') {
        // Put in its place between the row and the file: the one that lost is told so, and not left waiting for a row.
        const { db } = await w.h.manager.data(w.h.connectionId);
        const table = w.id['proof_files']!.split('.').pop()!;
        await sql.raw(`CREATE TRIGGER other_file AFTER INSERT ON "${table}" BEGIN UPDATE "${table}" SET file = 'file_other' WHERE id = NEW.id; END`).execute(db);
        const lost = await upload('paul', 1);
        await sql.raw('DROP TRIGGER other_file').execute(db);
        expect([lost.statusCode, (lost.json() as Doc)['error'].params.reason]).toEqual([409, 'changed']);
        expect(await every()).toEqual([ofJana]);
      }
      const last = await upload('paul', 1);
      expect(last.statusCode, last.body).toBe(200);
      fileId = String((await w.rows('proof_files')).find((row) => Number(row['request_id']) === 1)!['file']);
    });

    it('opens for the owner alone, each time written down, and is kept by no browser', async () => {
      const opened = await w.as('olga', 'GET', `/api/v1/files/${fileId}/content`);
      expect(opened.statusCode, opened.body).toBe(200);
      expect(opened.body).toContain(MARKER);
      expect((opened as unknown as { headers: Doc }).headers['cache-control']).toBe('no-store');
      expect((opened as unknown as { headers: Doc }).headers['etag']).toBeUndefined();
      const [line] = await readLogRepo(w.h.meta).list({ limit: 1 });
      expect(line).toMatchObject({ actorId: w.staff['olga']!.id, door: 'file', subjectKey: '6' });
      for (const who of ['mia', 'dora', 'anna', 'max', 'fred', 'hand']) {
        expect((await w.as(who, 'GET', `/api/v1/files/${fileId}/content`)).statusCode, who).toBe(404);
        expect((await w.as(who, 'GET', `/api/v1/files/${fileId}`)).statusCode, who).not.toBe(200);
      }
      // Not in the library's list, nor by its record, not even for the owner: the row is where it is found.
      for (const url of ['/api/v1/files?limit=100', `/api/v1/files?connectionId=${w.h.connectionId}&table=${encodeURIComponent(w.id['proof_files']!)}`]) {
        for (const who of ['olga', 'hand']) expect((await w.as(who, 'GET', url)).body, `${who} ${url}`).not.toContain(fileId);
      }
      for (const [method, rest] of [['POST', '/copy'], ['POST', '/restore'], ['POST', '/detach'], ['DELETE', ''], ['PATCH', '']] as const) {
        expect((await w.as('hand', method, `/api/v1/files/${fileId}${rest}`, method === 'DELETE' ? undefined : { filename: 'mine.pdf', connectionId: w.h.connectionId, table: 'people', recordId: '1' })).statusCode, rest).not.toBe(200);
      }
      expect(await storedFile()).not.toBeNull();
    });
  });

  it.skipIf(!available)('no data route but the three opens one, for the owner either', async () => {
    const paths = (JSON.parse(await readFile(new URL('../openapi.json', import.meta.url), 'utf8')) as { paths: Record<string, Record<string, unknown>> }).paths;
    const routes = Object.entries(paths).flatMap(([path, methods]) => (path.includes('/data/{connectionId}/{table}') ? Object.keys(methods).map((method) => [method.toUpperCase(), path] as const) : []));
    expect(routes.length).toBeGreaterThan(20);
    const bodies: Doc = { values: { consent_version: 9 }, action: 'delete', ids: [1], rows: [{ values: { consent_version: 9 } }], records: [{ values: { consent_version: 9 } }] };
    for (const ref of SPECIAL) {
      const key = ref === 'health_answers' ? answerId : '1';
      for (const [method, path] of routes) {
        const rest = path.slice(path.indexOf('/data/'));
        if (['GET /data/{connectionId}/{table}', 'GET /data/{connectionId}/{table}/{recordId}', 'DELETE /data/{connectionId}/{table}/{recordId}'].includes(`${method} ${rest}`)) continue;
        const url = `/api/v1${rest.replace('{connectionId}', w.h.connectionId).replace('{table}', encodeURIComponent(w.id[ref]!)).replace('{recordId}', key).replaceAll(/\{\w+\}/g, 'x')}`;
        const reply = await w.as('olga', method as 'GET', url, method === 'GET' ? undefined : bodies);
        expect(reply.statusCode, `${method} ${url} ${reply.body}`).toBeGreaterThanOrEqual(400);
        expect(reply.body, `${method} ${url}`).not.toContain(MARKER);
      }
      for (const [method, rest, payload] of [
        ['POST', '', { values: { consent_version: 9 } }],
        ['PATCH', `/${key}`, { values: { consent_version: 9 } }],
        ['POST', '/bulk', { action: 'delete', ids: [key] }],
        ['GET', `/${key}/history`, undefined],
        ['GET', `/${key}/references`, undefined],
      ] as const) {
        const reply = await w.as('olga', method, w.data(ref, rest), payload);
        expect([reply.statusCode, reply.json()['error']?.details?.reason], `${method} ${ref}${rest} ${reply.body}`).toEqual([403, 'special']);
      }
    }
    expect(await w.rows('health_answers')).toHaveLength(1);
    expect(Number((await w.rows('health_consents'))[0]!['consent_version'])).toBe(2);
  });

  it.skipIf(!available)('no other member of staff reads a row, by its key or in a list, whatever their role was given', async () => {
    for (const who of ['mia', 'dora', 'ivo', 'max', 'fred', 'hand']) {
      for (const ref of SPECIAL) {
        const row = await w.as(who, 'GET', w.data(ref, `/${ref === 'health_answers' ? answerId : '1'}`));
        expect([403, 404], `${who} ${ref} ${row.body}`).toContain(row.statusCode);
        const list = await w.as(who, 'GET', w.data(ref));
        if (list.statusCode === 200) expect(list.json()['data'], `${who} ${ref}`).toEqual([]);
        else expect(list.statusCode).toBe(403);
        const gone = await w.as(who, 'DELETE', w.data(ref, `/${ref === 'health_answers' ? answerId : '1'}`));
        expect([403, 404], `${who} deletes ${ref}`).toContain(gone.statusCode);
      }
    }
    // The class's own instructor: the answers, and no proof.
    expect((await w.as('anna', 'GET', w.data('health_answers', `/${answerId}`))).statusCode).toBe(200);
    expect((await w.as('anna', 'GET', w.data('proof_files'))).statusCode).toBe(403);
    expect((await w.as('anna', 'DELETE', w.data('health_consents', '/1'))).statusCode).toBe(403);
  });

  it.skipIf(!available)('nothing that writes for somebody writes one: a rule, a file brought in, a step, a sample, an undo', async () => {
    const writes = createWriteService(writeStores(w.h.meta));
    const view = await loadSnapshotView(w.h.meta, w.h.connectionId);
    const { db } = await w.h.manager.data(w.h.connectionId);
    for (const ref of SPECIAL) {
      const target = { connectionId: w.h.connectionId, view, table: view.table(w.id[ref]!), db, dialect };
      for (const origin of ['automation', 'import', 'undo', 'public', 'system', 'dashboard'] as const) {
        const context = { origin, hops: 0, actor: null, request: null } as never;
        const values = { consent_version: 9 };
        await expect(writes.check('create', target, context, [values]), `${origin} makes ${ref}`).rejects.toMatchObject({ details: { reason: 'special' } });
        await expect(writes.create({ target, values, context } as never), `${origin} makes ${ref}`).rejects.toMatchObject({ details: { reason: 'special' } });
        await expect(writes.update({ target, pk: { id: 1 }, values, before: { id: 1 }, context } as never), `${origin} changes ${ref}`).rejects.toMatchObject({ details: { reason: 'special' } });
        await expect(writes.delete({ target, pk: { id: 1 }, before: { id: 1 }, context } as never), `${origin} removes ${ref}`).rejects.toMatchObject({ details: { reason: 'special' } });
      }
    }
  });

  it.skipIf(!available)('nothing of one goes to another service: neither for its row, nor as a file beside somebody else’s', async () => {
    const at = (ref: string) => ({ connectionId: w.h.connectionId, table: w.id[ref]! });
    for (const ref of SPECIAL) {
      expect(await staysHere(w.h.meta, [at(ref)]), ref).toBe(true);
      // The row is an ordinary one, and the file hangs on a special one.
      expect(await staysHere(w.h.meta, [at('people'), at(ref)]), ref).toBe(true);
      await expect(refuseToSendOut(w.h.meta, [at('people'), at(ref)]), ref).rejects.toMatchObject({ code: 'TABLE_FORBIDDEN', details: { reason: 'special' } });
    }
    await expect(refuseToSendOut(w.h.meta, [at('people'), { connectionId: null, table: null }])).resolves.toBeUndefined();
    expect(await staysHere(w.h.meta, [{ connectionId: 'another', table: w.id[SPECIAL[0]!]! }])).toBe(false);
  });

  it.skipIf(!available)('an API key opens none, the owner’s own included', async () => {
    const roles = rolesRepo(w.h.meta);
    for (const slug of ['super-admin', 'made-hand', (await roles.list()).find((role) => role.slug.endsWith('instructor'))!.slug]) {
      const generated = generateApiKey();
      await apiKeysRepo(w.h.meta).create({ name: slug, prefix: generated.prefix, tokenHash: generated.tokenHash, roleId: (await roles.findBySlug(slug))!.id, createdBy: null });
      const headers = { authorization: `Bearer ${generated.key}` };
      const ask = (url: string) => w.served.composed.app.inject({ method: 'GET', url, headers, remoteAddress: '10.66.0.1' });
      const people = await ask(w.data('people'));
      if (slug === 'super-admin') expect(people.statusCode, people.body).toBe(200);
      for (const ref of SPECIAL) {
        const row = await ask(w.data(ref, `/${ref === 'health_answers' ? answerId : '1'}`));
        expect([403, 404], `${slug} ${ref} ${row.body}`).toContain(row.statusCode);
        const list = await ask(w.data(ref));
        if (list.statusCode === 200) expect((list.json() as Doc)['data']).toEqual([]);
      }
      expect((await ask(`/api/v1/files/${fileId}/content`)).statusCode).toBe(404);
    }
  });

  it.skipIf(!available)('a list is asked for by whose it is, never by what it says', async () => {
    const ask = (query: Record<string, string>) => w.as('olga', 'GET', w.data('health_consents', `?${new URLSearchParams(query).toString()}`));
    expect((await ask({ where: JSON.stringify({ column: 'person_id', op: 'eq', value: 1 }) })).json()['data']).toHaveLength(1);
    for (const query of [
      { where: JSON.stringify({ column: 'consent_version', op: 'eq', value: 2 }) },
      { where: JSON.stringify({ or: [{ column: 'person_id', op: 'eq', value: 1 }, { column: 'given_by_id', op: 'is_null' }] }) },
      { q: 'slipped' },
      { order: 'confirmed_at.desc' },
      { lookup: 'who:person_id.name' },
      { agg: 'n:count' },
      { presentOnly: 'given_by_id' },
    ] as Record<string, string>[]) {
      const reply = await ask(query);
      expect(reply.statusCode, `${JSON.stringify(query)} ${reply.body}`).toBeGreaterThanOrEqual(400);
    }
  });

  it.skipIf(!available)('a call this server makes of itself, as a person who may, is told nothing', async () => {
    for (const ref of SPECIAL) {
      const key = ref === 'health_answers' ? answerId : '1';
      // What Studio's presets and the lead notes send (`crud/as-person.ts`), and what the assistant's door does.
      expect((await w.as('olga', 'GET', w.data(ref, `/${key}`), undefined, { [INSIDE_HEADER]: '1' })).statusCode).toBe(404);
      expect((await w.as('olga', 'GET', w.data(ref), undefined, { [INSIDE_HEADER]: '1' })).statusCode).toBe(404);
      expect((await w.as('olga', 'GET', w.data(ref, `/${key}`), undefined, { 'x-adminium-via': 'x' })).statusCode).toBeGreaterThanOrEqual(400);
    }
    expect((await w.as('olga', 'GET', w.data('people', '/1'), undefined, { [INSIDE_HEADER]: '1' })).statusCode).toBe(200);
  });

  it.skipIf(!available)('search, cards, counts beside a person, exports and reports hold none', async () => {
    const found = await w.as('olga', 'GET', `/api/v1/search?q=${encodeURIComponent('slipped')}`);
    expect(found.statusCode, found.body).toBe(200);
    expect(found.body).not.toContain(MARKER);
    for (const who of ['olga', 'hand', 'anna']) {
      for (const ref of SPECIAL) {
        const [schema, name] = w.id[ref]!.includes('.') ? w.id[ref]!.split('.') : [undefined, w.id[ref]!];
        const source = { name, ...(schema === undefined ? {} : { schema }) };
        const card = await w.as(who, 'POST', '/api/v1/widget-data/query', { descriptor: { connectionId: w.h.connectionId, source, shape: 'record-list', select: ['id'] } });
        if (card.statusCode === 200) expect(cardRows(card), `${who} ${ref}`).toEqual([]);
        else expect(card.statusCode, `${who} ${ref}`).toBe(403);
        const file = await w.as(who, 'POST', '/api/v1/exports', { connectionId: w.h.connectionId, source: { kind: 'table', table: w.id[ref]! }, format: 'csv' });
        expect(file.statusCode, `${who} ${ref} ${file.body}`).toBe(403);
        if (who === 'olga') expect(file.json()['error'].details.reason).toBe('special');
      }
    }
    // The same card over the people shows them: the empty ones above are the wall's.
    const people = w.id['people']!.split('.');
    const card = await w.as('olga', 'POST', '/api/v1/widget-data/query', { descriptor: { connectionId: w.h.connectionId, source: people.length === 2 ? { schema: people[0], name: people[1] } : { name: people[0] }, shape: 'record-list', select: ['id'] } });
    expect(card.statusCode, card.body).toBe(200);
    expect(cardRows(card).length).toBeGreaterThan(0);
    const beside = await w.as('olga', 'GET', w.data('people', '/1/references'));
    expect(beside.statusCode, beside.body).toBe(200);
    for (const one of (beside.json()['references'] ?? beside.json()['data'] ?? []) as Doc[]) if (one['table'] === w.id['health_consents']) expect(Number(one['count'])).toBe(0);
    const sources = await w.as('olga', 'GET', `/api/v1/exports/sources?connectionId=${w.h.connectionId}`);
    for (const ref of SPECIAL) expect(sources.body).not.toContain(w.id[ref]!);
  });

  it.skipIf(!available)('a job that was set up before, a rule, a public entry and an owner’s code read no row of one', async () => {
    const model = (await loadSnapshotView(w.h.meta, w.h.connectionId)).model;
    const { db } = await w.h.manager.data(w.h.connectionId);
    const context = [
      await rowLimitContextForUser(w.h.meta, w.staff['olga']!.id, w.h.connectionId, model),
      await rowLimitContextForUser(w.h.meta, w.staff['hand']!.id, w.h.connectionId, model),
      await rowLimitContextForUser(w.h.meta, null, w.h.connectionId, model),
      await rowLimitContextOf(w.h.meta, { ...(await resolvePermissionSet(w.h.meta, { kind: 'user', id: w.staff['olga']!.id, label: '' })) }, w.h.connectionId, model),
    ];
    for (const ref of SPECIAL) {
      for (const one of context) {
        for (const action of ['read', 'update'] as const) {
          const test = rowLimitFor(one!, w.id[ref]!, action)!;
          expect(await db.selectFrom(w.id[ref]! as never).selectAll().where(test(db as never, w.id[ref]!.split('.').pop()!)).execute()).toEqual([]);
        }
      }
      for (const opts of [{}, { keepLogged: true }]) expect(withoutPrivateTables(model, opts).tables.map((table) => table.id)).not.toContain(w.id[ref]);
    }
    // A file asked for while the table was an ordinary one, and made once it is not: it is not made.
    const marks = w.h.meta.db.updateTable('adminium_schema_overrides').where('connectionId', '=', w.h.connectionId).where('tableName', '=', w.id['health_consents']!).where('op', 'in', ['table.special', 'table.readLog', 'table.access'] as never);
    await marks.set({ status: 'proposed' } as never).execute();
    const asked = await w.as('olga', 'POST', '/api/v1/exports', { connectionId: w.h.connectionId, source: { kind: 'table', table: w.id['health_consents']! }, format: 'csv' });
    await marks.set({ status: 'active' } as never).execute();
    expect(asked.statusCode, asked.body).toBe(202);
    while ((await w.served.composed.jobs.worker.runOnce()) > 0);
    const listed = (await w.as('olga', 'GET', '/api/v1/exports')).body;
    expect(listed).toContain('failed');
    expect(listed).not.toContain('"ready"');
  });

  it.skipIf(!available)('the owner’s download of somebody says that there is some, and holds none', async () => {
    const asked = await w.as('olga', 'POST', '/api/v1/privacy/exports', { address: 'lena@mail.example' });
    expect(asked.statusCode, asked.body).toBe(202);
    while ((await w.served.composed.jobs.worker.runOnce()) > 0);
    const list = (await w.as('olga', 'GET', '/api/v1/privacy/exports')).json()['data'] as Doc[];
    expect(list[0]).toMatchObject({ status: 'ready' });
    const file = await w.served.composed.app.inject({ method: 'GET', url: `/api/v1/privacy/exports/${String(list[0]!['id'])}/download`, headers: { cookie: w.staff['olga']!.cookie } });
    expect(file.statusCode).toBe(200);
    const text = Object.values(unzipSync(new Uint8Array(file.rawPayload))).map((bytes) => Buffer.from(bytes).toString('utf8')).join('\n');
    expect(text).toContain('lena@mail.example');
    expect(text).toContain('in their own account');
    expect(text).not.toContain(MARKER);
    const search = await w.as('olga', 'POST', '/api/v1/privacy/find', { address: 'lena@mail.example' });
    expect(search.body).not.toContain(w.id['health_consents']!);
  });

  it.skipIf(!available || dialect !== 'sqlite')('“export everything” leaves the rows and their files out, and a backup does not', async () => {
    const out = await mkdtemp(join(tmpdir(), 'special-zip-'));
    try {
      const make = async (kind: 'export' | 'full') => {
        const outPath = join(out, `${kind}.zip`);
        const made = await createArchive({ meta: w.h.meta, outPath, dataDir: w.h.dataDir, projectRoot: null, kind, secret: TEST_SECRET, dsnCrypto: dsnCryptoFromSecret(TEST_SECRET), signing: archiveSigningKey({ ADMINIUM_SECRET: TEST_SECRET } as never), scratchRoot: out } as never);
        const members = unzipSync(new Uint8Array(await readFile(outPath)));
        return { warnings: made.warnings, names: Object.keys(members), bytes: Buffer.concat(Object.values(members).map((bytes) => Buffer.from(bytes))) };
      };
      const exported = await make('export');
      expect(exported.names.some((name) => name.endsWith('.sqlite'))).toBe(true);
      expect(exported.bytes.includes('lena@mail.example')).toBe(true);
      expect(exported.bytes.includes(MARKER)).toBe(false);
      expect(exported.names.some((name) => name.includes(fileId))).toBe(false);
      expect(exported.warnings.join('\n')).toContain('special data');
      // Said plainly in the docs: a backup puts the same server back, and holds what it held.
      expect((await make('full')).bytes.includes(MARKER)).toBe(true);
    } finally {
      await rm(out, { recursive: true, force: true });
    }
  });

  it.skipIf(!available)('the schema page takes no mark off', async () => {
    const list = await w.h.meta.db.selectFrom('adminium_schema_overrides').selectAll().where('connectionId', '=', w.h.connectionId).where('status', '=', 'active').execute();
    const items = (without: string) => list.filter((row) => !(row.op === without && row.tableName === w.id['health_consents'])).map((row) => ({ op: row.op, tableName: row.tableName, columnName: row.columnName ?? undefined, value: typeof row.value === 'string' ? (JSON.parse(row.value) as unknown) : row.value }));
    for (const op of ['table.special', 'table.readLog', 'table.access', 'table.belongs']) {
      const reply = await w.as('olga', 'PUT', `/api/v1/connections/${w.h.connectionId}/overrides`, { overrides: items(op) });
      expect([reply.statusCode, reply.json()['error']?.details?.reason], `${op} ${reply.body}`).toEqual([403, 'special']);
    }
    // The same save with every mark on it is taken: what was refused is the mark's going.
    const whole = await w.as('olga', 'PUT', `/api/v1/connections/${w.h.connectionId}/overrides`, { overrides: items('nothing') });
    expect(whole.statusCode, whole.body).toBe(200);
    expect((await loadSnapshotView(w.h.meta, w.h.connectionId)).table(w.id['health_consents']!).table.special).toEqual({ subject: 'person_id' });
  });

  it.skipIf(!available)('a decision takes the proof with it, file first, and leaves nothing in the bin', async () => {
    const file = (await storedFile())!;
    const decided = await w.as('olga', 'PATCH', w.data('requests', '/1'), { values: { state: 'decided' } });
    expect(decided.statusCode, decided.body).toBe(200);
    expect((await w.rows('proof_files')).filter((row) => Number(row['request_id']) === 1)).toEqual([]);
    expect(await filesRepo(w.h.meta).findById(file.id)).toBeNull();
    expect((await w.as('olga', 'GET', `/api/v1/files/${file.id}/content`)).statusCode).toBe(404);
    const after = await upload('paul', 1);
    expect([after.statusCode, (after.json() as Doc)['error'].params.reason]).toEqual([409, 'closed']);
    // One decided while the server was away: the pass at start finds it.
    await w.set('requests', 2, { state: 'decided' });
    const { createProofRows } = await import('../src/special/proofs.js');
    const removed: string[] = [];
    expect(await createProofRows({ meta: w.h.meta, manager: w.h.manager, storage: { remove: async (one) => void removed.push(one.storageKey) } }).sweep()).toBe(1);
    expect(removed).toHaveLength(1);
    expect(await w.rows('proof_files')).toEqual([]);
  });

  it.skipIf(!available)('the owner may remove somebody’s answers: both rows go, with one line and no undo', async () => {
    const reply = await w.as('olga', 'DELETE', w.data('health_consents', `/${String((await w.rows('health_consents'))[0]!['id'])}`));
    expect(reply.statusCode, reply.body).toBe(200);
    expect(reply.json()['undoToken']).toBeNull();
    expect(await w.rows('health_consents')).toEqual([]);
    expect(await w.rows('health_answers')).toEqual([]);
    const [line] = await auditRepo(w.h.meta).list({ action: 'record.delete', limit: 1 });
    expect(line!.changes).toBeNull();
    expect(line!.actorId).toBe(w.staff['olga']!.id);
  });

  it.skipIf(!available)('an add-on taken off leaves no answers behind, though its tables stay', async () => {
    expect((await w.me('PUT', '/health', 'lena', ANSWERS)).statusCode).toBe(200);
    const { emptyAbandoned } = await import('../src/special/older.js');
    const deps = { meta: w.h.meta, manager: w.h.manager, storage: { remove: async () => undefined } };
    expect(await emptyAbandoned(deps)).toBe(0);
    const records = w.h.meta.db.updateTable('adminium_app_tables').where('appKey', '=', 'forms').where('ref', '=', 'health_answers');
    await records.set({ state: 'released' } as never).execute();
    expect(await emptyAbandoned(deps)).toBe(1);
    expect(await w.rows('health_answers')).toEqual([]);
    await records.set({ state: 'created' } as never).execute();
    // The consent that is left points at nothing, and says that somebody gave some: the pass takes it too.
    await w.sweep();
    expect(await w.rows('health_consents')).toEqual([]);
  });

  it.skipIf(!available)('what was kept of a table before its mark goes from the log and the removed rows', async () => {
    const { forgetOlderCopies } = await import('../src/special/older.js');
    const entity = { connectionId: w.h.connectionId, table: w.id['health_consents']!, pk: { id: 9 }, label: '9' };
    await auditRepo(w.h.meta).append({ actorKind: 'user', actorId: w.staff['mia']!.id, actorLabel: 'mia', category: 'data', action: 'record.update', connectionId: w.h.connectionId, entity, changes: { before: { note: MARKER }, after: {} } });
    expect(await w.metaText()).toContain(MARKER);
    expect(await forgetOlderCopies({ meta: w.h.meta, storage: { remove: async () => undefined } })).toBe(1);
    const [line] = await auditRepo(w.h.meta).list({ action: 'record.update', limit: 1 });
    expect(line).toMatchObject({ actorLabel: 'mia', changes: null });
  });

  it.skipIf(!available)('and nothing the server keeps of itself, or logged, ever held what was said', async () => {
    // Before they went, everything above ran: the audit log, the jobs, the notices, the undo store, the log lines.
    const kept = await w.metaText();
    expect(kept).toContain('health.given');
    expect(kept).not.toContain(MARKER);
    expect(kept).not.toContain('slipped disc');
    expect(logged.length).toBeGreaterThan(0);
    expect(logged.join('\n')).not.toContain('slipped disc');
    const given = await auditRepo(w.h.meta).list({ action: 'health.given', limit: 1 });
    expect(given[0]!.changes).toEqual({ after: { app: 'studio', by: 'self', version: 2, state: 'kept', claimed: true } });
  });
});

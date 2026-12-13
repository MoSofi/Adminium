// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A row shared by link — a studio's handover page — over the wire, through
 * an app installed by the real installer, on every engine this run can reach.
 *
 * The link's code opens that one row and what its key declares with it, read
 * only; stopping it, its expiry or a new code closes every session at once;
 * an unknown code is the one 404, and guessing is held to a few a minute.
 * Personal data on the rows shown with it is shown only while the code is a
 * long one, as on the row itself.
 */
import { overridesRepo, publicKeysRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createPublicViews } from '../src/public-api/runtime.js';
import { compileScope, ScopeCompileError, type PublicScopeDocument } from '../src/public-api/scope.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { installInvoicing, invoicingManifest, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

const TOKEN = 'ABCDEFGHJKMNPQRS';

/**
 * The venue's clock, pinned: 20:11 on the 27th in Los Angeles is already the
 * 28th in UTC. A link runs through its last day on the venue's calendar, so
 * the day the server's clock or UTC names would close it a day early here.
 */
const VENUE = 'America/Los_Angeles';
const AT = '2026-09-28T03:11:00.000Z';
const OTHER = 'ZZZZ1111ZZZZ1111';

function manifest(): Record<string, unknown> {
  return {
    ...invoicingManifest([
      {
        ref: 'projects',
        columns: [
          { ref: 'id', type: 'int', role: 'pk' },
          { ref: 'name', type: 'text', maxLength: 120 },
          { ref: 'share_token', type: 'text', maxLength: 16, nullable: true, rules: { code: { length: 16 } } },
          { ref: 'share_expires_on', type: 'date', nullable: true },
          { ref: 'share_stopped', type: 'bool', default: false },
          // A code shown on screen: the desk sees it, and still never picks it.
          { ref: 'ref_code', type: 'text', maxLength: 8, nullable: true, rules: { code: { length: 6 } } },
        ],
      },
      {
        ref: 'deliverables',
        columns: [
          { ref: 'id', type: 'int', role: 'pk' },
          { ref: 'project_id', type: 'fk', references: 'projects' },
          { ref: 'title', type: 'text', maxLength: 120 },
          { ref: 'status', type: 'enum', enum: ['draft', 'approved'], default: 'draft' },
        ],
      },
      {
        ref: 'notes',
        columns: [
          { ref: 'id', type: 'int', role: 'pk' },
          { ref: 'project_id', type: 'fk', references: 'projects' },
          { ref: 'body', type: 'text', maxLength: 200 },
        ],
      },
    ]),
    publicKeys: { handover: {} },
    publicAccess: [
      { table: 'projects', methods: ['GET'], select: ['name'], claim: { by: 'token', column: 'share_token', expires: 'share_expires_on', stopped: 'share_stopped' }, key: 'handover' },
      {
        table: 'deliverables',
        methods: ['GET'],
        select: ['id', 'title'],
        claimedBy: { table: 'projects', column: 'project_id' },
        filters: [{ column: 'status', op: 'eq', value: 'approved' }],
        key: 'handover',
      },
      // The studio's notes on the job, shown with the row the link opens.
      { table: 'notes', methods: ['GET'], select: ['id', 'body'], visibleWith: { table: 'projects', via: 'project_id' }, key: 'handover' },
    ],
  };
}

describe.each(LEGS)('a row shared by link — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let served: Served;
  let ip = 0;
  const from = () => {
    ip += 1;
    return `10.7.${String((ip >> 8) & 255)}.${String(ip & 255)}`;
  };
  const open = (token: string, remoteAddress = from()) =>
    served.composed.app.inject({ method: 'POST', url: '/api/v1/public/claim/token', remoteAddress, headers: served.headers(), payload: { token } });
  const sessionOf = async (token: string) => {
    const res = await open(token);
    expect(res.statusCode, res.body).toBe(200);
    return (res.json() as { data: { session: string } }).data.session;
  };
  const titles = async (session?: string) => {
    const res = await served.get(`/records/${h.real('deliverables')}_claimed`, session);
    return res.statusCode === 200 ? (res.json() as { data: { title: string }[] }).data.map((d) => d.title) : res.statusCode;
  };

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, manifest());
    await h.meta.db.updateTable('adminium_connections').set({ timezone: VENUE }).where('id', '=', h.connectionId).execute();
    const t = (short: string) => h.real(short);
    await h.rows(`insert into ${t('projects')} (name, share_token, ref_code, share_stopped) values ('Harbour rebrand', '${TOKEN}', 'ABC123', ${dialect === 'postgres' ? 'false' : '0'})`);
    await h.rows(`insert into ${t('projects')} (name, share_token, share_stopped) values ('Other studio job', '${OTHER}', ${dialect === 'postgres' ? 'false' : '0'})`);
    await h.rows(`insert into ${t('deliverables')} (project_id, title, status) values (1, 'Logo files', 'approved')`);
    await h.rows(`insert into ${t('deliverables')} (project_id, title, status) values (1, 'Draft poster', 'draft')`);
    await h.rows(`insert into ${t('deliverables')} (project_id, title, status) values (2, 'Not theirs', 'approved')`);
    await h.rows(`insert into ${t('notes')} (project_id, body) values (1, 'Call Ines before printing')`);
    const keys = await publicKeysRepo(h.meta).listManagedBy('studio');
    const handover = keys.find((key) => key.purpose === 'handover')!;
    expect(handover.requiresStaff).toBeNull();
    served = await servePublic(h, handover.id);
  }, 120_000);

  afterAll(async () => {
    if (!available) return;
    await served.close();
    await h.close();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.skipIf(!available)('opens that one row and what its key declares with it, as the code is typed or pasted', async () => {
    const session = await sessionOf(TOKEN);
    expect(await titles(session)).toEqual(['Logo files']);
    expect((await served.get(`/records/${h.real('projects')}_claimed`, session)).json()).toMatchObject({ data: [{ name: 'Harbour rebrand' }] });
    // Lower case, spaced, the look-alike letters: the same code.
    expect(await titles(await sessionOf('abcd efgh jkmn pqrs'))).toEqual(['Logo files']);
    // Without a session, nothing.
    expect(await titles()).toBe(404);
  });

  it.skipIf(!available)('answers one 404 for a code that opens nothing, and no lookup claim at all', async () => {
    const res = await open('QQQQQQQQQQQQQQQQ');
    expect(res.statusCode).toBe(404);
    expect(served.codeOf(res)).toBe('PUBLIC_REF_NOT_FOUND');
    const lookup = await served.composed.app.inject({ method: 'POST', url: '/api/v1/public/claim', remoteAddress: from(), headers: served.headers(), payload: { match: { share_token: TOKEN } } });
    expect(served.codeOf(lookup)).toBe('PUBLIC_CLAIM_UNAVAILABLE');
  });

  it.skipIf(!available)('holds a guesser to ten tries a minute', async () => {
    const address = '10.99.0.1';
    for (let i = 0; i < 10; i += 1) expect((await open(`GUESS${String(i).padStart(11, '0')}`, address)).statusCode).toBe(404);
    expect((await open(TOKEN, address)).statusCode).toBe(429);
  });

  it.skipIf(!available)('closes at once when stopped, and opens no new session while it is', async () => {
    const session = await sessionOf(TOKEN);
    expect(await titles(session)).toEqual(['Logo files']);
    await h.rows(`update ${h.real('projects')} set share_stopped = ${dialect === 'postgres' ? 'true' : '1'} where id = 1`);
    expect(await titles(session)).toBe(404);
    const refused = await open(TOKEN);
    expect(refused.statusCode).toBe(410);
    expect(served.codeOf(refused)).toBe('LINK_EXPIRED');
    await h.rows(`update ${h.real('projects')} set share_stopped = ${dialect === 'postgres' ? 'false' : '0'} where id = 1`);
    // The stopped session stays ended; a fresh one opens again.
    expect(await titles(session)).toBe(404);
    expect(await titles(await sessionOf(TOKEN))).toEqual(['Logo files']);
  });

  it.skipIf(!available)('works through its last day, and not the day after', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(AT) });
    const expires = (day: string) => h.rows(`update ${h.real('projects')} set share_expires_on = '${day}' where id = 1`);
    // Its last day is the venue's today (UTC's yesterday): it opens, and reads.
    await expires('2026-09-27');
    const session = await sessionOf(TOKEN);
    expect(await titles(session)).toEqual(['Logo files']);
    // The day after its last: the session closes at once, and no new one opens.
    await expires('2026-09-26');
    expect(await titles(session)).toBe(404);
    expect((await open(TOKEN)).statusCode).toBe(410);
    await h.rows(`update ${h.real('projects')} set share_expires_on = null where id = 1`);
  });

  it.skipIf(!available)('takes a new code only from the server’s “make a new link”, and never a code the desk types', async () => {
    const desk = await usersRepo(h.meta).create({ email: 'desk@studio.dev', name: 'Desk', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(desk.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'desk@studio.dev', password: ADMIN_PASSWORD } });
    const cookie = sessionCookie(login.headers['set-cookie']);
    const projects = (await createPublicViews(h.meta).viewFor(h.connectionId))!.table(h.real('projects')).id;
    const url = (rest: string) => `/api/v1/data/${h.connectionId}/${encodeURIComponent(projects)}${rest}`;
    const codeOf = async () => String((await h.rows(`select share_token from ${h.real('projects')} where id = 1`))[0]!['share_token']);
    const before = await codeOf();
    const session = await sessionOf(before);
    // The link's code, typed by the desk: the desk sees it, and still never picks it.
    const typed = await served.composed.app.inject({ method: 'PATCH', url: url('/1'), headers: { cookie }, payload: { values: { share_token: 'CHOSENBYDESK0000', name: 'Harbour rebrand' } } });
    expect(typed.statusCode, typed.body).toBe(200);
    expect(await codeOf()).toBe(before);
    // A code shown on screen: a whole-record form sending it back still saves, and the value is not taken.
    const shown = String((await h.rows(`select ref_code from ${h.real('projects')} where id = 1`))[0]!['ref_code']);
    const patched = await served.composed.app.inject({ method: 'PATCH', url: url('/1'), headers: { cookie }, payload: { values: { ref_code: 'MINE01', name: 'Harbour rebrand' } } });
    expect(patched.statusCode, patched.body).toBe(200);
    expect(String((await h.rows(`select ref_code from ${h.real('projects')} where id = 1`))[0]!['ref_code'])).toBe(shown);
    const created = await served.composed.app.inject({ method: 'POST', url: url(''), headers: { cookie }, payload: { values: { name: 'New job', ref_code: 'MINE02' } } });
    expect(created.statusCode, created.body).toBe(201);
    expect((created.json() as { data: { ref_code: string } }).data.ref_code).toMatch(/^[0-9A-Z]{6}$/);
    expect((created.json() as { data: { ref_code: string } }).data.ref_code).not.toBe('MINE02');
    // Made again by the server: the old link and its session close at once.
    const made = await served.composed.app.inject({ method: 'POST', url: url('/1/regenerate-code'), headers: { cookie }, payload: { column: 'share_token' } });
    expect(made.statusCode, made.body).toBe(200);
    const after = await codeOf();
    expect(after).not.toBe(before);
    expect(after).toMatch(/^[0-9A-Z]{16}$/);
    expect(await titles(session)).toBe(404);
    expect((await open(before)).statusCode).toBe(404);
    expect(await titles(await sessionOf(after))).toEqual(['Logo files']);
    // A column Adminium makes no code for.
    expect((await served.composed.app.inject({ method: 'POST', url: url('/1/regenerate-code'), headers: { cookie }, payload: { column: 'name' } })).statusCode).toBe(422);
  });

  it.skipIf(!available)('shows the personal data of the rows shown with it only while its code is a long one, as the row’s own', async () => {
    await h.rows(`update ${h.real('projects')} set share_token = '${TOKEN}' where id = 1`);
    const view = (await createPublicViews(h.meta).viewFor(h.connectionId))!;
    const made: string[] = [];
    const override = async (op: string, table: string, column: string, value: Record<string, unknown>) =>
      made.push((await overridesRepo(h.meta).create({ connectionId: h.connectionId, op, tableName: view.table(h.real(table)).id, columnName: column, value, origin: 'user' } as never)).id);
    const read = async (session: string) => {
      const res = await served.get(`/records/${h.real('notes')}_claimed`, session);
      return res.statusCode === 200 ? (res.json() as { data: { body: string | null }[] }).data.map((one) => one.body) : res.statusCode;
    };
    try {
      // A note's words are personal here: the link's holder reads them through a code of 16.
      await override('column.pii', 'notes', 'body', { masked: true });
      expect(await read(await sessionOf(TOKEN))).toEqual(['Call Ines before printing']);
      // Its code said to be shorter: no longer the link's secret, so the rows shown with it keep the mask too,
      // and a read that names the personal column is refused whole, as for any reader who may not see it.
      await override('column.code', 'projects', 'share_token', { length: 12 });
      expect(await read(await sessionOf(TOKEN))).toBe(503);
    } finally {
      for (const id of made) await overridesRepo(h.meta).delete(id);
    }
  });

  it.skipIf(!available)('closes every session when the row takes a new code', async () => {
    await h.rows(`update ${h.real('projects')} set share_token = '${TOKEN}' where id = 1`);
    const session = await sessionOf(TOKEN);
    await h.rows(`update ${h.real('projects')} set share_token = 'NEWC0DE000000000' where id = 1`);
    expect(await titles(session)).toBe(404);
    expect((await open(TOKEN)).statusCode).toBe(404);
    expect(await titles(await sessionOf('NEWC0DE000000000'))).toEqual(['Logo files']);
  });
});

describe('the scope of a shared link', () => {
  it('only reads', () => {
    const document = {
      version: 1,
      side: 'customer',
      timezone: 'UTC',
      claim: { strategy: 'token', ref: 'projects', match: ['share_token'], stopped: 'share_stopped' },
      resources: [
        { ref: 'projects', table: 'public.projects', actions: ['read'], expose: ['name'], claim: { column: 'id' } },
        { ref: 'notes', table: 'public.notes', actions: ['read', 'create'], expose: ['id'], writable: ['body'], claim: { column: 'project_id', ref: 'projects' } },
      ],
    } as PublicScopeDocument;
    const codes = () => {
      try {
        compileScope(document);
        return [];
      } catch (error) {
        if (!(error instanceof ScopeCompileError)) throw error;
        return error.issues.map((issue) => issue.code);
      }
    };
    expect(codes()).toContain('SCOPE_CLAIM_TOKEN_READ_ONLY');
    document.resources[1]!.actions = ['read'];
    document.resources[1]!.writable = [];
    expect(codes()).toEqual([]);
  });
});

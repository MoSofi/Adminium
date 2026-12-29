// SPDX-License-Identifier: MIT
/**
 * A LIMITED COLUMN THAT IS LEFT OUT, judged as if its default had been sent,
 * on SQLite, Postgres and MySQL.
 *
 * A role's `creatableValues` and a public entry's `writableValues` say what a
 * new row may be given in a column. Left out, the column takes its default:
 * one that is not among the values is refused, naming the column, at every
 * door that makes a row. No default, the first state, and a default among the
 * values pass as they always did.
 *
 * The first half holds released apps' own columns and limits
 * (`fixtures/limits-left-out.json`, cut from the manifests at their tags): the
 * cases where leaving the column out chose what the role may not choose.
 */
import { readFileSync } from 'node:fs';

import { pagesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { solveProof } from '../src/public-api/proof.js';
import { installInvoicing, LEGS as INSTALL_LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';
import { LEGS, said, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

type Doc = Record<string, unknown>;
interface Column extends Doc {
  ref: string;
  type: string;
  role?: string;
  enum?: string[];
  default?: unknown;
  nullable?: boolean;
  references?: string;
}
interface Cut {
  repository: string;
  tag: string;
  table: string;
  column: string;
  columns: Column[];
}
interface RoleCase extends Cut {
  role: string;
  limit: { creatable: string[]; creatableValues: Record<string, (string | number | boolean)[]> };
}
interface PublicCase extends Cut {
  entry: { writable: string[]; writableValues: Record<string, (string | number | boolean)[]>; requires?: string[] };
}
const RELEASED = JSON.parse(readFileSync(new URL('./fixtures/limits-left-out.json', import.meta.url), 'utf8')) as { roles: RoleCase[]; public: PublicCase[] };

const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength = 80, more: Doc = {}) => ({ ref, type: 'text', maxLength, ...more });

/** The tables of these cases as released, and a bare one for each other table they link to. */
function tablesOf(cases: readonly Cut[]): { ref: string; columns: Doc[] }[] {
  const out = new Map<string, Doc[]>();
  for (const one of cases) out.set(one.table, one.columns);
  for (const one of cases) for (const column of one.columns) if (column.references !== undefined && !out.has(column.references)) out.set(column.references, [id, text('name', 80, { nullable: true })]);
  return [...out].map(([ref, columns]) => ({ ref, columns }));
}

/** A new row with only what its columns need: every other column is left out. */
function needed(one: Cut, limited: Record<string, readonly (string | number | boolean)[]>): Doc {
  const out = Object.fromEntries(
    one.columns
      .filter((column) => column.role !== 'pk' && column.ref !== one.column && column.nullable !== true && column.default === undefined)
      .map((column) => [column.ref, limited[column.ref]?.[0] ?? (column.type === 'fk' ? 1 : column.type === 'timestamptz' ? '2031-03-04T10:00:00.000Z' : column.enum?.[0] ?? 'x')]),
  );
  // A save has to say something: a table whose every column may be left out gets one that is no part of the case.
  return Object.keys(out).length > 0 ? out : { amount: '5.00' };
}

const app = (key: string, tables: unknown[], more: Doc): Doc => ({
  kind: 'app',
  manifestVersion: 1,
  key,
  name: key,
  version: '0.1.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'd', fallback: 'Limits.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.3.35', engines: ['postgres', 'mysql', 'sqlite'] },
  requiredSchema: { prefixed: true, tables },
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  ...more,
});
const page = (ref: string, rows: string) => ({ ref, template: 'page-crud', title: { key: 't', fallback: 'Rows' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows } });

interface Refusal {
  code?: string;
  message?: string;
  details?: { column?: string; reason?: string; writableValues?: unknown; fields?: Record<string, { code: string }> };
  params?: { column?: string; reason?: string; path?: unknown };
}
const refusalOf = (res: Reply): Refusal => (res.json() as { error?: Refusal }).error ?? {};
const roleKey = (one: RoleCase) => `${one.repository}-${one.role}`;

/** Every released role limit, each app's roles by their own names. */
function released(): Doc {
  const roles = new Map<string, { key: string; name: string; permissions: string[]; limits: Doc }>();
  for (const one of RELEASED.roles) {
    const role = roles.get(roleKey(one)) ?? { key: roleKey(one), name: roleKey(one), permissions: [], limits: {} };
    role.permissions.push(`table:@${one.table}:read`, `table:@${one.table}:create`);
    role.limits[one.table] = one.limit;
    roles.set(role.key, role);
  }
  return app('cases', tablesOf(RELEASED.roles), { roles: [...roles.values()], pages: [page('cases-jobs', 'job_lines')] });
}

/** Orders, their notes and the notes' parts: what a default may be, and every way a row is made. */
function shapes(): Doc {
  const noted = { creatable: ['order_id', 'label', 'via', 'urgent', 'count', 'rate', 'mood', 'stage'] };
  const grants = ['table:@orders:read', 'table:@orders:create', 'table:@notes:read', 'table:@notes:create', 'table:@notes:import', 'table:@parts:read', 'table:@parts:create', 'page:@shapes-orders:view'];
  return app(
    'shapes',
    [
      {
        ref: 'orders',
        columns: [id, text('name'), { ref: 'status', type: 'enum', enum: ['open', 'shut'], default: 'open' }],
        states: {
          column: 'status',
          initial: 'open',
          moves: { open: ['shut'] },
          actions: [
            { id: 'plain', label: 'A note', child: { table: 'notes', via: 'order_id', form: ['label'] }, in: ['open'] },
            { id: 'asks', label: 'A note, asked how', child: { table: 'notes', via: 'order_id', form: ['label', 'via'] }, in: ['open'] },
            { id: 'fixed', label: 'A note by page', child: { table: 'notes', via: 'order_id', form: ['label'] }, set: { via: 'page' }, in: ['open'] },
          ],
        },
      },
      {
        ref: 'notes',
        columns: [
          id,
          { ref: 'order_id', type: 'fk', references: 'orders', nullable: true },
          text('label', 80, { nullable: true }),
          { ref: 'via', type: 'enum', enum: ['desk', 'page'], default: 'desk' },
          { ref: 'urgent', type: 'bool', default: false },
          { ref: 'count', type: 'int', default: 0 },
          { ref: 'rate', type: 'decimal', scale: 2, default: 1.5 },
          { ref: 'mood', type: 'enum', enum: ['good', 'bad'], nullable: true },
          { ref: 'stage', type: 'enum', enum: ['new', 'done'], default: 'new' },
        ],
        states: { column: 'stage', initial: 'new', moves: { new: ['done'] } },
      },
      { ref: 'parts', columns: [id, { ref: 'note_id', type: 'fk', references: 'notes' }, text('name'), { ref: 'side', type: 'enum', enum: ['left', 'right'], default: 'left' }] },
    ],
    {
      roles: [
        { key: 'held', name: 'Held', permissions: grants, limits: { notes: { ...noted, creatableValues: { via: ['page'] } }, parts: { creatable: ['name', 'side'], creatableValues: { side: ['right'] } } } },
        // Every default is among the values, empty, or the first state.
        { key: 'fits', name: 'Fits', permissions: grants, limits: { notes: { ...noted, creatableValues: { via: ['desk'], urgent: [false], count: [0], rate: [1.5], mood: ['good'], stage: ['done'] } } } },
        { key: 'ticks', name: 'Ticks', permissions: grants, limits: { notes: { ...noted, creatableValues: { urgent: [true] } } } },
        { key: 'counts', name: 'Counts', permissions: grants, limits: { notes: { ...noted, creatableValues: { count: [1, 2] } } } },
      ],
      pages: [page('shapes-orders', 'orders')],
    },
  );
}

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a role's limited column, left out — released apps [${dialect}]`, () => {
    let s: WholeServer;
    beforeAll(async () => {
      const manifest = released();
      const keys = (manifest['roles'] as { key: string }[]).map((role) => role.key);
      s = await wholeServer(dialect, manifest, { people: Object.fromEntries(keys.map((key) => [key, [key]])) });
      // One row of every table a case links to.
      const own = new Set(RELEASED.roles.map((one) => one.table));
      for (const table of (manifest['requiredSchema'] as { tables: { ref: string }[] }).tables) if (!own.has(table.ref)) await s.rows(`insert into cases_${table.ref} (name) values ('One')`);
      const made = await s.make('owner', 'posts', { space_id: 1 });
      expect(said(made), made.body).toBe('ok');
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it.each(RELEASED.roles.map((one) => [`${one.repository} ${one.tag}, ${one.role}: ${one.table}.${one.column}`, one] as const))('%s', async (_name, one) => {
      const who = roleKey(one);
      const count = async () => Number((await s.rows(`select count(*) as n from cases_${one.table}`))[0]!['n']);
      const values = needed(one, one.limit.creatableValues);
      const before = await count();
      const left = await s.make(who, one.table, values);
      expect(said(left), left.body).toBe('422 VALIDATION_FAILED');
      expect(refusalOf(left).details).toMatchObject({ column: one.column, reason: 'create-limit', writableValues: one.limit.creatableValues[one.column], fields: { [one.column]: { code: 'choice-needed' } } });
      expect(refusalOf(left).message).toContain(one.column);
      expect(await count()).toBe(before);
      // The default sent is refused as it always was, and each allowed value is taken.
      const fallback = one.columns.find((column) => column.ref === one.column)!.default;
      expect(said(await s.make(who, one.table, { ...values, [one.column]: fallback }))).toBe('403 COLUMN_FORBIDDEN');
      for (const allowed of one.limit.creatableValues[one.column]!) {
        const made = await s.make(who, one.table, { ...values, [one.column]: allowed });
        expect(said(made), made.body).toBe('ok');
      }
      expect(await count()).toBe(before + one.limit.creatableValues[one.column]!.length);
      // Somebody who is not limited leaves it out as before.
      expect(said(await s.make('owner', one.table, values))).toBe('ok');
    });
  });

  describe.skipIf(!reachable)(`a role's limited column, left out — every door [${dialect}]`, () => {
    let s: WholeServer;
    const url = (ref: string, more = '') => `/api/v1/data/${s.connectionId}/${s.t(ref)}${more}`;
    const count = async (ref: string) => Number((await s.rows(`select count(*) as n from shapes_${ref}`))[0]!['n']);
    const needs = (res: Reply, column: string) => {
      expect(said(res), res.body).toBe('422 VALIDATION_FAILED');
      expect(refusalOf(res).details?.fields).toEqual({ [column]: { code: 'choice-needed' } });
    };
    beforeAll(async () => {
      s = await wholeServer(dialect, shapes(), { people: { hana: ['held'], finn: ['fits'], tilda: ['ticks'], carl: ['counts'], both: ['held', 'fits'] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('a default among the values, no default, and the first state are no choice', async () => {
      const made = await s.make('finn', 'notes', { label: 'plain' });
      expect(said(made), made.body).toBe('ok');
      // Sent empty is the column's own rule, as before: the value is not a choice of theirs.
      expect(said(await s.make('finn', 'notes', { label: 'empty', mood: null }))).toBe('ok');
      expect(said(await s.make('finn', 'notes', { label: 'bad', mood: 'bad' }))).toBe('403 COLUMN_FORBIDDEN');
    });

    it('a tick box and a number are judged by value, however the database spells their default', async () => {
      needs(await s.make('tilda', 'notes', { label: 'no tick' }), 'urgent');
      expect(said(await s.make('tilda', 'notes', { label: 'ticked', urgent: true }))).toBe('ok');
      needs(await s.make('carl', 'notes', { label: 'no number' }), 'count');
      expect(said(await s.make('carl', 'notes', { label: 'numbered', count: 2 }))).toBe('ok');
    });

    it('two roles add up: the values either may give', async () => {
      const made = await s.make('both', 'notes', { label: 'either' });
      expect(said(made), made.body).toBe('ok');
    });

    it('repeated rows: the repeated column is given by each, any other is judged on the whole row', async () => {
      const before = await count('notes');
      const repeat = (column: string, values: string[], more: Doc = {}) => s.send('hana', 'POST', url('notes'), { values: { label: 'again', ...more }, repeat: { column, values } });
      needs(await repeat('label', ['a', 'b']), 'via');
      expect(await count('notes')).toBe(before);
      const made = await repeat('label', ['a', 'b'], { via: 'page' });
      expect(made.statusCode, made.body).toBeLessThan(300);
      expect(await count('notes')).toBe(before + 2);
      const each = await repeat('via', ['page']);
      expect(each.statusCode, each.body).toBeLessThan(300);
      expect(said(await repeat('via', ['page', 'desk']))).toBe('403 COLUMN_FORBIDDEN');
    });

    it('a row under a record, a row under that row, rows one by one and a dry run', async () => {
      const [orders, notes, parts] = [await count('orders'), await count('notes'), await count('parts')];
      const save = (children: Doc, at = '') => s.send('hana', 'POST', url('orders', at), { values: { name: 'Second' }, children });
      needs(await save({ notes: [{ values: { label: 'a', via: 'page' } }, { values: { label: 'b' } }] }), 'via');
      needs(await save({ notes: [{ values: { label: 'a', via: 'page' }, children: { parts: [{ values: { name: 'x' } }] } }] }), 'side');
      expect([await count('orders'), await count('notes'), await count('parts')]).toEqual([orders, notes, parts]);
      const made = await save({ notes: [{ values: { label: 'a', via: 'page' }, children: { parts: [{ values: { name: 'x', side: 'right' } }] } }] });
      expect(made.statusCode, made.body).toBe(201);

      // A quote is asked before every choice is made, at each level, and keeps nothing. A value that is SENT is judged as in a save.
      const tried = await s.send('hana', 'POST', url('notes', '/dry-run'), { values: { label: 'tried' } });
      expect(tried.statusCode, tried.body).toBe(200);
      const below = await save({ notes: [{ values: { label: 'a' }, children: { parts: [{ values: { name: 'x' } }] } }] }, '/dry-run');
      expect(below.statusCode, below.body).toBe(200);
      expect(said(await s.send('hana', 'POST', url('notes', '/dry-run'), { values: { label: 'tried', via: 'desk' } }))).toBe('403 COLUMN_FORBIDDEN');

      const each = await s.send('hana', 'POST', url('notes', '/one-by-one'), { creates: [{ label: 'one' }, { label: 'two', via: 'page' }] });
      expect(each.statusCode, each.body).toBe(200);
      expect(each.json()).toMatchObject({ results: [{ index: 0, ok: false, error: { code: 'VALIDATION_FAILED', reason: 'create-limit', details: { column: 'via' } } }, { index: 1, ok: true }] });
    });

    it('an import cannot make the choice, so it is refused before it starts', async () => {
      const start = async (who: string) => {
        const uploaded = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=notes.csv', headers: { cookie: s.cookie[who]!, 'content-type': 'text/csv' }, payload: 'label\nfrom a file\n' });
        expect(uploaded.statusCode, uploaded.body).toBe(201);
        return s.send(who, 'POST', '/api/v1/imports', { fileId: (uploaded.json() as { data: { fileId: string } }).data.fileId, connectionId: s.connectionId, table: s.t('notes'), mapping: { columns: [{ from: 'label', to: 'label' }] }, options: { mode: 'insert' } });
      };
      const refused = await start('hana');
      expect(said(refused), refused.body).toBe('403 COLUMN_FORBIDDEN');
      expect(refusalOf(refused)).toMatchObject({ details: { column: 'via', reason: 'create-limit' }, message: expect.stringContaining('A choice of via is needed') });
      const taken = await start('finn');
      expect(taken.statusCode, taken.body).toBe(201);
    });

    it('a button is offered only where its row says or asks for the column', async () => {
      const shown = (await pagesRepo(s.meta).findBySlug(s.connectionId, 'shapes-orders'))!;
      const offered = async (who: string) => ((await s.get(who, `/api/v1/pages/${shown.id}`)).json() as { stateActions?: { id: string }[] }).stateActions?.map((action) => action.id);
      expect(await offered('hana')).toEqual(['asks', 'fixed']);
      expect(await offered('finn')).toEqual(['plain', 'asks']);
      expect(await offered('owner')).toEqual(['plain', 'asks', 'fixed']);
    });
  });
}

/** The released entries that make a row, and a quote with its lines: one level down, priced and in batches. */
function door(): Doc {
  const reads = tablesOf(RELEASED.public).filter((table) => !RELEASED.public.some((one) => one.table === table.ref));
  return app(
    'door',
    [
      ...tablesOf(RELEASED.public),
      { ref: 'quotes', columns: [id, text('name'), { ref: 'via', type: 'enum', enum: ['desk', 'page'], default: 'desk' }, { ref: 'nights', type: 'int', default: 0, rules: { validation: { min: 0, max: 9 } } }, { ref: 'price', type: 'decimal', scale: 2, nullable: true, rules: { formula: { mul: ['nights', 100] } } }, { ref: 'lines', type: 'int', nullable: true, rules: { rollup: { from: 'quote_lines', via: 'quote_id', count: true } } }] },
      { ref: 'quote_lines', columns: [id, { ref: 'quote_id', type: 'fk', references: 'quotes' }, text('name'), { ref: 'kind', type: 'enum', enum: ['staff', 'own'], default: 'staff' }] },
      { ref: 'wishes', columns: [id, text('name'), { ref: 'via', type: 'enum', enum: ['desk', 'page'], default: 'desk' }, { ref: 'mood', type: 'enum', enum: ['good', 'bad'], default: 'good' }] },
    ],
    {
      pages: [page('door-quotes', 'quotes')],
      frontends: [
        { side: 'staff', kind: 'spa', entry: 'index.html' },
        { side: 'customer', kind: 'spa', entry: 'index.html' },
      ],
      publicAccess: [
        ...reads.map((table) => ({ table: table.ref, methods: ['GET'], select: ['id', 'name'] })),
        ...RELEASED.public.map((one) => ({ table: one.table, methods: ['POST'], humanCheck: true, select: ['id', one.column], ...one.entry })),
        {
          table: 'quotes',
          methods: ['POST'],
          humanCheck: true,
          select: ['id', 'via', 'price', 'lines'],
          writable: ['name', 'via', 'nights'],
          requires: ['name'],
          writableValues: { via: ['page'], nights: [1, 2] },
          children: { quote_lines: { via: 'quote_id', writable: ['name', 'kind'], writableValues: { kind: ['own'] }, select: ['id', 'kind'], max: 5 } },
          dryRun: true,
        },
        // The entry fills one column itself, and the other's default is among its values: neither is asked for.
        { table: 'wishes', methods: ['POST'], humanCheck: true, select: ['id', 'via'], writable: ['name', 'mood'], writableValues: { mood: ['good'] }, defaults: { via: 'page' } },
      ],
    },
  );
}

describe.each(INSTALL_LEGS)("a visitor's limited column, left out — %s", (dialect, available) => {
  let h: (InvoicingHarness & { reply: Record<string, unknown> }) | undefined;
  let served: Served;
  let ip = 0;
  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, door());
    const own = new Set(RELEASED.public.map((one) => one.table));
    for (const table of tablesOf(RELEASED.public)) if (!own.has(table.ref)) await h.rows(`insert into ${h.real(table.ref)} (name) values ('One')`);
    served = await servePublic(h, (h.reply['publicAccess'] as { keyId: string }).keyId);
  }, 180_000);
  afterAll(async () => {
    await served?.close();
    await h?.close();
  });
  const post = async (path: string, payload: Doc): Promise<Reply> => {
    ip += 1;
    const remoteAddress = `10.11.0.${String(ip)}`;
    const res = await served.composed.app.inject({ method: 'GET', url: '/api/v1/public/challenge?purpose=write', remoteAddress, headers: served.headers() });
    const c = (res.json() as { data: { id: string; salt: string; difficulty: number } }).data;
    return served.composed.app.inject({ method: 'POST', url: `/api/v1/public/records/door_${path}`, remoteAddress, headers: served.headers(undefined, { 'x-adminium-proof': `${c.id}.${solveProof(c.salt, c.difficulty)}` }), payload });
  };
  const count = async (ref: string) => Number((await h!.rows(`select count(*) as n from ${h!.real(ref)}`))[0]!['n']);
  const needs = (res: Reply, params: Doc) => {
    expect(res.statusCode, res.body).toBe(400);
    expect(refusalOf(res)).toMatchObject({ code: 'PUBLIC_WRITE_REFUSED', params: { ...params, reason: 'choice-needed' } });
  };

  it.runIf(available).each(RELEASED.public.map((one) => [`${one.repository} ${one.tag}: ${one.table}.${one.column}`, one] as const))('%s', async (_name, one) => {
    const values = { ...needed(one, one.entry.writableValues), ...Object.fromEntries((one.entry.requires ?? []).filter((column) => one.columns.find((c) => c.ref === column)!.type === 'text').map((column) => [column, column === 'email' ? 'ada@example.com' : 'Ada'])) };
    const before = await count(one.table);
    needs(await post(one.table, { values }), { column: one.column });
    expect(await count(one.table)).toBe(before);
    const made = await post(one.table, { values: { ...values, [one.column]: one.entry.writableValues[one.column]![0]! } });
    expect(made.statusCode, made.body).toBe(201);
    expect(await count(one.table)).toBe(before + 1);
  });

  it.runIf(available)('a row and the rows under it: the refusal names the row, and nothing is written', async () => {
    const before = [await count('quotes'), await count('quote_lines')];
    needs(await post('quotes', { values: { name: 'Ada' }, children: { quote_lines: [{ values: { name: 'a', kind: 'own' } }] } }), { column: 'via' });
    needs(await post('quotes', { values: { name: 'Ada', via: 'page', nights: 1 }, children: { quote_lines: [{ values: { name: 'a', kind: 'own' } }, { values: { name: 'b' } }] } }), { column: 'kind', child: 'quote_lines', index: 1, path: ['quote_lines', 1] });
    expect([await count('quotes'), await count('quote_lines')]).toEqual(before);
    const made = await post('quotes', { values: { name: 'Ada', via: 'page', nights: 1 }, children: { quote_lines: [{ values: { name: 'a', kind: 'own' } }] } });
    expect(made.statusCode, made.body).toBe(201);
  });

  it.runIf(available)('a price is asked for before every choice is made: a quote is answered, whatever is left out', async () => {
    ip += 1;
    const remoteAddress = `10.11.0.${String(ip)}`;
    const quote = (payload: Doc) => served.composed.app.inject({ method: 'POST', url: '/api/v1/public/records/door_quotes/dry-run', remoteAddress, headers: served.headers(), payload });
    const before = await count('quotes');
    const lines = { quote_lines: [{ values: { name: 'a' } }, { values: { name: 'b' } }] };
    for (const values of [{}, { name: 'Ada' }]) {
      const open = await quote({ values, children: lines });
      expect(open.statusCode, open.body).toBe(200);
      expect(Number((open.json() as { data: Doc }).data['lines'])).toBe(2);
    }
    // One of them feeds the price: nothing is priced yet, and then it is.
    expect(Number(((await quote({ values: {} })).json() as { data: Doc }).data['price'])).toBe(0);
    expect(Number(((await quote({ values: { nights: 2 } })).json() as { data: Doc }).data['price'])).toBe(200);
    // A value that is sent is judged as in a save.
    expect((await quote({ values: { via: 'desk' } })).statusCode).toBe(400);
    expect((await quote({ values: { nights: 9 } })).statusCode).toBe(400);
    expect((await quote({ values: {}, children: { quote_lines: [{ values: { name: 'a', kind: 'staff' } }] } })).statusCode).toBe(400);
    expect(await count('quotes')).toBe(before);
    // The save asks for each of them.
    needs(await post('quotes', { values: { name: 'Ada', via: 'page' } }), { column: 'nights' });
  });

  it.runIf(available)('what the entry fills itself, and a default among its values, are not asked for', async () => {
    const made = await post('wishes', { values: { name: 'Ada' } });
    expect(made.statusCode, made.body).toBe(201);
    expect((made.json() as { data: Doc }).data['via']).toBe('page');
  });
});

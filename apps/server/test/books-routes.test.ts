// SPDX-License-Identifier: MIT
/**
 * The books' desk through the whole server, as the people it is about: a
 * bookkeeper who holds that role and nothing else, someone who may only look,
 * and someone who may not know there are any. The meta store is on each engine.
 */
import { randomBytes } from 'node:crypto';

import { auditRepo, notificationPrefsRepo, notificationsRepo, outsideSendsRepo, permissionsRepo, rolesRepo } from '@adminium/meta';
import { DEMO_ACCOUNTING_SUBJECT_PREFIX } from '@adminium/add-on-contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { AppDocument, BooksSources } from '../src/books/sources.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { said, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

const manifest = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'till',
  name: 'Till',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'MIT',
  description: { key: 'd', fallback: 'A till.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.4.0' },
  requiredSchema: { prefixed: true, tables: [{ ref: 'tickets', keyField: 'name', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text', maxLength: 80, nullable: true }] }] },
  sampleData: { file: 'seeds/till.sample.json' },
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@tickets:read', 'page:@staff-tickets:view'] }],
  pages: [{ ref: 'staff-tickets', template: 'page-crud', title: { key: 't', fallback: 'Tickets' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'tickets' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

const SAMPLE = { format: 'adminium.sample/1', app: 'till', tables: [{ ref: 'tickets', rows: [{ '@label': 'try', name: 'Tried out' }] }] };

const RATE = { question: 'one-rate:till', about: 'rates:2000' };

/** A till's days, each ticket one line; a ticket another entry holds is not in its day any more. */
function till() {
  const days = new Map<string, Record<string, number>>();
  const state = { about: RATE.about, booked: null as ReturnType<typeof outsideSendsRepo> | null, stored: null as { connectionId: string; tableName: string } | null };
  const documentOf = (number: string, day: string, tickets: Record<string, number>): AppDocument => {
    const all = Object.entries(tickets);
    const net = all.reduce((sum, [, one]) => sum + one, 0);
    return {
      number,
      day,
      due: null,
      currency: 'GBP',
      decimals: 2,
      party: null,
      lines: all.map(([ticket, one]) => ({ line: 'sales.2000', text: ticket, net: one, tax: one / 5 })),
      money: [{ line: 'cash', amount: net * 1.2 }],
      net,
      tax: net / 5,
      total: net * 1.2,
      // `#4` is a ticket the app's own table holds.
      parts: all.map(([ticket, one]) => ({ ...(ticket.startsWith('#') ? { ...state.stored!, rowKey: ticket.slice(1) } : { connectionId: 'con_1', tableName: 'tickets', rowKey: ticket }), aspect: 'sale', figures: { sales: [one, one / 5] } })),
    };
  };
  const sources: BooksSources = {
    rules: async () => [{ rule: 'days', words: { key: 'days', app: 'Till' } }],
    questions: async () => [{ question: RATE.question, options: ['yes', 'no'], about: state.about, start: null, needed: { answer: 'yes', rules: ['days'] }, words: { key: 'oneRate', app: 'Till' } }],
    lines: async () => [
      { line: 'sales.2000', group: 'sales', taxed: true, rateBp: 2000, words: { key: 'sales', app: 'Till' } },
      { line: 'cash', group: 'money', taxed: false, rateBp: null, words: { key: 'cash', app: null } },
    ],
    ruleOf: () => 'days',
    async *collect(_channel, _rules, fresh) {
      for (const source of await fresh('takings', [...days.keys()])) yield { kind: 'takings', source };
    },
    async document(channel, what) {
      const [day, alone] = what.source.split('~') as [string, string | undefined];
      const tickets = { ...days.get(day) };
      if (Object.keys(tickets).length === 0) return { ok: false, why: 'gone' };
      if (alone !== undefined) return { ok: true, document: documentOf(`T-${day}-${alone}`, what.asDay ?? day, { [alone]: tickets[alone]! }) };
      for (const part of await state.booked!.booked(channel.id, 'con_1', 'tickets', Object.keys(tickets))) if (part.sendId !== what.id) delete tickets[part.rowKey];
      return { ok: true, document: documentOf(`T-${day}`, what.asDay ?? day, tickets) };
    },
    apart: async (_channel, send, row) => ({ kind: 'takings', source: `${send.source}~${row.rowKey}` }),
  };
  return { days, state, sources };
}

const reasonOf = (res: Reply): unknown => (res.json() as { error?: { details?: { reason?: string } } }).error?.details?.reason;

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the books' desk, meta store on ${engine.name}`, () => {
    const app = till();
    let handle: MetaHandle;
    let s: WholeServer;
    let install: string;
    let accountId: string;
    let id: string;
    const replies: string[] = [];
    const call = async (who: string, method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown): Promise<Reply> => {
      const res = await s.send(who, method, `/api/v1${path}`, body);
      replies.push(res.body);
      return res;
    };
    const done = async (who: string, method: 'POST' | 'PUT', path: string, body?: unknown): Promise<void> => {
      const res = await call(who, method, path, body);
      expect(said(res), res.body).toBe('ok');
    };
    const refused = async (who: string, method: 'GET' | 'POST' | 'PUT', path: string, body: unknown, status: number, reason?: string): Promise<void> => {
      const res = await call(who, method, path, body);
      expect(res.statusCode, res.body).toBe(status);
      if (reason !== undefined) expect(reasonOf(res), res.body).toBe(reason);
    };
    type State = { server: { address: string | null; name: string }; accounts: unknown[]; company: { hold: string | null; holdAbout: string | null; holdWaits: boolean; open: boolean; startDay: string; last: { number: string } | null; counts: Record<string, number>; rules: { gear: string; waits: string[] }[]; questions: { answer: string | null; saidBy: string | null }[] } | null };
    const state = async (who = 'ben'): Promise<State> => (await call(who, 'GET', '/books')).json() as State;
    const entries = async (list: string): Promise<{ id: string; number: string; code: string | null; state: string; total: number }[]> => ((await call('ben', 'GET', `/books/company/${id}/entries?list=${list}`)).json() as { entries: never[] }).entries;
    const entry = async (one: string, query = '') => (await call('ben', 'GET', `/books/entries/${one}${query}`)).json() as { entry: { state: string; code: string | null }; now: { ok: boolean; seen: string; about: { day: string } } | null; rows: { rowKey: string }[] };
    const work = async (): Promise<void> => {
      await s.books.sends.tick();
      await s.jobs();
    };
    const books = () => s.books.demo!.documents('acme');
    const told = async (who: string): Promise<string[]> => (await notificationsRepo(s.meta).listForUser(s.ids[who]!)).map((one: { kind: string }) => one.kind);

    beforeAll(async () => {
      handle = await engine.make();
      s = await wholeServer('sqlite', manifest(), { meta: handle.meta, people: { ben: [], rita: ['clerk'], nora: ['clerk'] }, files: { 'seeds/till.sample.json': JSON.stringify(SAMPLE) }, compose: { booksSources: app.sources } });
      app.state.booked = outsideSendsRepo(s.meta);
      const roles = rolesRepo(s.meta);
      await roles.assignToUser(s.ids['ben']!, (await roles.findBySlug('books-desk'))!.id);
      const looker = await roles.create({ slug: `looker-${randomBytes(3).toString('hex')}`, name: 'Looker' } as never);
      const granted = await s.send('owner', 'PUT', `/api/v1/roles/${looker.id}/permissions`, { grants: ['system:books:read'] });
      expect(granted.statusCode, granted.body).toBeLessThan(300);
      await roles.assignToUser(s.ids['rita']!, looker.id);
      install = (await s.meta.db.selectFrom('adminium_manifests').select('id').where('manifestKey', '=', 'till').executeTakeFirstOrThrow()).id;
    }, 180_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
    });

    it('seeds a bookkeeper who reads no table and changes no setting', async () => {
      const role = (await rolesRepo(s.meta).findBySlug('books-desk'))!;
      const held = await permissionsRepo(s.meta).listForRole(role.id);
      expect(held.map((one) => `${one.resourceKind}:${one.resourceRef}`).sort()).toEqual(['system:books.manage', 'system:books.read']);
      await refused('ben', 'GET', `/data/${s.connectionId}/${s.t('tickets')}`, undefined, 403);
    });

    it('is not given to a role that never reaches the console', async () => {
      const screens = await rolesRepo(s.meta).create({ slug: 'till-front', name: 'Front', appKey: 'till', screensOnly: true } as never);
      const res = await s.send('owner', 'PUT', `/api/v1/roles/${screens.id}/permissions`, { grants: ['system:books:manage'] });
      expect(res.statusCode, res.body).toBe(422);
      expect(res.body).toContain('Bookkeeper');
    });

    it('is not there for anyone else, and only to be looked at for one who may only look', async () => {
      await refused('nora', 'GET', '/books', undefined, 404);
      await refused('nora', 'POST', '/books/company', { accountId: 'x', company: 'acme', name: 'Acme', startDay: '2026-01-01' }, 404);
      await refused('rita', 'POST', '/books/company', { accountId: 'x', company: 'acme', name: 'Acme', startDay: '2026-01-01' }, 403);
      expect(await state('rita')).toMatchObject({ company: null, accounts: [] });
      expect((await s.app.inject({ method: 'GET', url: '/api/v1/books' })).statusCode).toBe(401);
    });

    it('opens one company, by the name a person typed, and no second one', async () => {
      await refused('ben', 'POST', '/books/demo', { install, company: 'acme', name: 'Acme Ltd' }, 403);
      const made = await call('owner', 'POST', '/books/demo', { install, company: 'acme', name: 'Acme Ltd' });
      expect(said(made), made.body).toBe('ok');
      accountId = (made.json() as { accountId: string }).accountId;
      const listed = (await call('ben', 'GET', `/books/accounts/${accountId}/companies`)).json() as { companies: { id: string }[] };
      expect(listed.companies.map((one) => one.id).sort()).toEqual(['acme', 'demo-company']);
      const wish = { accountId, company: 'acme', name: 'Acme Ltd', startDay: '2026-03-01' };
      await refused('ben', 'POST', '/books/company', { ...wish, name: 'Acme' }, 422, 'name-differs');
      await refused('ben', 'POST', '/books/company', { ...wish, company: 'nobody' }, 404, 'no-company');
      await refused('ben', 'POST', '/books/company', { ...wish, startDay: '2026-02-30' }, 422, 'bad-day');
      const opened = await call('ben', 'POST', '/books/company', wish);
      expect(said(opened), opened.body).toBe('ok');
      id = (opened.json() as { id: string }).id;
      await refused('ben', 'POST', '/books/company', { ...wish, company: 'demo-company', name: 'Demo company' }, 409, 'other-company-open');
    });

    it('sends nothing while no switch is on', async () => {
      app.days.set('2026-03-02', { a: 1_000, b: 2_000 });
      await work();
      expect(await entries('waiting')).toEqual([]);
      expect(books()).toEqual([]);
    });

    it('takes a match only to what the company has, and a tax code only of the same rate', async () => {
      const lists = (await call('ben', 'GET', `/books/company/${id}/lists`)).json() as { taxCodes: { id: string; rateBp: number | null }[] };
      const other = lists.taxCodes.find((one) => one.rateBp !== null && one.rateBp !== 2000)!;
      const match = (lines: unknown) => ['ben', 'PUT', `/books/company/${id}/lines`, { lines }] as const;
      await refused(...match([{ line: 'sales.2000', account: 'acc-sales', taxCode: other.id }]), 422, 'other-rate');
      await refused(...match([{ line: 'sales.2000', account: 'acc-sales', taxCode: null }]), 422, 'no-such-tax-code');
      await refused(...match([{ line: 'cash', account: 'nowhere', taxCode: null }]), 422, 'no-such-account');
      await refused(...match([{ line: 'other', account: 'acc-cash', taxCode: null }]), 422, 'no-line');
      await done(...match([{ line: 'sales.2000', account: 'acc-sales', taxCode: 'tax-20' }, { line: 'cash', account: 'acc-cash', taxCode: null }]));
      const lines = (await call('rita', 'GET', `/books/company/${id}/lines`)).json() as { lines: { line: string; account: string | null }[] };
      expect(lines.lines.map((one) => [one.line, one.account])).toEqual([['sales.2000', 'acc-sales'], ['cash', 'acc-cash']]);
    });

    it('turns a switch on only once the owner has said what it needs to know', async () => {
      const path = `/books/company/${id}/switches/days`;
      await refused('ben', 'PUT', path, { gear: 'self' }, 409, 'needs-answer');
      await refused('ben', 'PUT', `/books/company/${id}/switches/other`, { gear: 'self' }, 404, 'no-rule');
      const answer = `/books/company/${id}/answers/${RATE.question}`;
      await refused('ben', 'PUT', answer, { answer: 'yes', about: 'rates:700,1900' }, 409, 'changed');
      await refused('ben', 'PUT', answer, { answer: 'maybe', about: RATE.about }, 422, 'no-such-answer');
      await done('ben', 'PUT', answer, { answer: 'no', about: RATE.about });
      await refused('ben', 'PUT', path, { gear: 'self' }, 409, 'needs-answer');
      await done('ben', 'PUT', answer, { answer: 'yes', about: RATE.about });
      await refused('ben', 'PUT', path, { gear: 'first', sinceDay: '2026-02-01' }, 422, 'before-start');
      await done('ben', 'PUT', path, { gear: 'first' });
      expect((await state()).company).toMatchObject({ rules: [{ gear: 'first', waits: [] }], questions: [{ answer: 'yes', saidBy: 'Ben' }] });
    });

    it('sends what a person saw, and nothing that changed since', async () => {
      await work();
      const [waiting] = await entries('waiting');
      expect(waiting).toMatchObject({ number: 'T-2026-03-02', total: 3_600 });
      const first = await entry(waiting!.id);
      expect(first.now).toMatchObject({ ok: true, about: { day: '2026-03-02' } });
      app.days.set('2026-03-02', { a: 1_000, b: 2_000, c: 500 });
      await refused('ben', 'POST', `/books/entries/${waiting!.id}/send`, { seen: first.now!.seen }, 409, 'changed');
      await refused('rita', 'POST', `/books/entries/${waiting!.id}/send`, { seen: first.now!.seen }, 403);
      // On another day only where its month is closed.
      await refused('ben', 'POST', `/books/entries/${waiting!.id}/send`, { seen: first.now!.seen, asDay: '2026-03-05' }, 409, 'not-closed');
      expect(books()).toEqual([]);
      await done('ben', 'POST', `/books/entries/${waiting!.id}/send`, { seen: (await entry(waiting!.id)).now!.seen });
      await work();
      expect(books()).toMatchObject([{ number: 'T-2026-03-02', total: 4_200 }]);
      expect(await state()).toMatchObject({ company: { last: { number: 'T-2026-03-02' }, counts: { sent: 1, waiting: 0 } } });
      expect((await state()).server.name).not.toBe('');
      await refused('ben', 'POST', `/books/entries/${waiting!.id}/leave-out`, { reason: 'no' }, 409, 'moved-on');
    });

    it('lets a day go without a row, which can be brought back and sent alone', async () => {
      app.days.set('2026-03-03', { d: 1_000, e: 3_000 });
      await work();
      const [day] = await entries('waiting');
      await refused('ben', 'POST', `/books/entries/${day!.id}/without`, { rows: [{ connectionId: 'con_1', tableName: 'tickets', rowKey: 'z' }], reason: 'wrong' }, 409, 'cannot');
      await done('ben', 'POST', `/books/entries/${day!.id}/without`, { rows: [{ connectionId: 'con_1', tableName: 'tickets', rowKey: 'e' }], reason: 'Typed twice' });
      const now = await entry(day!.id);
      expect(now.rows.map((one) => one.rowKey)).toEqual(['d']);
      await done('ben', 'POST', `/books/entries/${day!.id}/send`, { seen: now.now!.seen });
      const [apart] = await entries('left-out');
      expect(apart).toMatchObject({ number: 'T-2026-03-03-e', total: 3_600 });
      await done('ben', 'POST', `/books/entries/${apart!.id}/put-back`);
      await done('ben', 'POST', `/books/entries/${apart!.id}/send`, { seen: (await entry(apart!.id)).now!.seen });
      await work();
      expect(books().map((one) => [one.number, one.total]).sort()).toEqual([['T-2026-03-02', 4_200], ['T-2026-03-03', 1_200], ['T-2026-03-03-e', 3_600]]);
    });

    it('tells the bookkeeper what is stuck, and not one who only looks', async () => {
      await done('ben', 'PUT', `/books/company/${id}/lines`, { lines: [{ line: 'cash', account: null, taxCode: null }] });
      app.days.set('2026-03-04', { f: 1_000 });
      await work();
      const [stuck] = await entries('needs-you');
      expect(stuck).toMatchObject({ number: 'T-2026-03-04', code: 'no-match' });
      expect(await told('ben')).toContain('books.needs-you');
      expect(await told('owner')).toContain('books.needs-you');
      expect(await told('rita')).toEqual([]);
      await refused('ben', 'POST', `/books/entries/${stuck!.id}/leave-out`, { reason: '  ' }, 422);
      await done('ben', 'POST', `/books/entries/${stuck!.id}/leave-out`, { reason: 'Booked by hand' });
      await done('ben', 'PUT', `/books/company/${id}/lines`, { lines: [{ line: 'cash', account: 'acc-cash', taxCode: null }] });
    });

    it('stops a switch whose question is another one now, and says so once', async () => {
      await done('ben', 'PUT', `/books/company/${id}/switches/days`, { gear: 'self' });
      app.state.about = 'rates:700,2000';
      app.days.set('2026-03-05', { g: 1_000 });
      await work();
      await work();
      expect(books()).toHaveLength(3);
      expect((await state()).company).toMatchObject({ rules: [{ gear: 'self', waits: [RATE.question] }], questions: [{ answer: null, saidBy: null }] });
      expect((await told('ben')).filter((kind) => kind === 'books.asks')).toHaveLength(1);
      await done('ben', 'PUT', `/books/company/${id}/answers/${RATE.question}`, { answer: 'yes', about: app.state.about });
      await work();
      expect(books()).toHaveLength(4);
    });

    it('pauses, goes on by the name of the hold, and keeps its first day once something went', async () => {
      await done('ben', 'POST', `/books/company/${id}/pause`);
      app.days.set('2026-03-06', { h: 1_000 });
      await work();
      expect(books()).toHaveLength(4);
      await refused('ben', 'POST', `/books/company/${id}/go-on`, { hold: 'copied' }, 409, 'changed');
      await done('ben', 'POST', `/books/company/${id}/go-on`, { hold: 'paused' });
      await work();
      expect(books()).toHaveLength(5);
      await refused('ben', 'PUT', `/books/company/${id}/start-day`, { startDay: '2026-04-01' }, 409, 'too-late');
    });

    it('goes on with another sign-in to the same company, and says who signs in now', async () => {
      const account = (await s.books.sends.repo.channel(id))!.accountId!;
      const held = await s.meta.db.selectFrom('adminium_connected_accounts').select(['id', 'manifestId', 'subject', 'address']).where('id', '=', account).executeTakeFirstOrThrow();
      await s.books.onConnected(held as never);
      expect(await told('ben')).not.toContain('books.person');
      // Somebody else, and nobody wants to hear of it: it is in their lists all the same.
      const other = `${DEMO_ACCOUNTING_SUBJECT_PREFIX}somebody-else`;
      s.books.demo!.addCompany(other, { id: 'acme', name: 'Acme Ltd', country: null, currency: null });
      await s.meta.db.updateTable('adminium_connected_accounts').set({ subject: other, address: 'new@books.example' }).where('id', '=', account).execute();
      for (const who of ['ben', 'owner']) await notificationPrefsRepo(s.meta).upsert(s.ids[who]!, 'books.person', { inApp: false, email: false, push: false });
      await s.books.onConnected({ ...held, subject: other } as never);
      await s.books.onConnected({ ...held, subject: other } as never);
      for (const who of ['ben', 'owner']) expect((await told(who)).filter((kind) => kind === 'books.person')).toHaveLength(1);
      expect((await s.books.sends.repo.channel(id))!).toMatchObject({ remoteKey: 'demo:acme', state: 'open', startDay: '2026-03-01' });
    });

    it('closes the line, and one opened again waits for a word', async () => {
      // One create nobody answered: a closed line would never look for it.
      const [sent] = await s.meta.db.selectFrom('adminium_outside_sends').select(['id', 'remoteId']).where('state', '=', 'sent').limit(1).execute();
      const set = (change: object) => s.meta.db.updateTable('adminium_outside_sends').set(change).where('id', '=', sent!.id).execute();
      await set({ state: 'unsure', remoteId: null, putAt: 1 });
      await refused('ben', 'POST', `/books/company/${id}/close`, undefined, 409, 'no-answer-yet');
      await done('ben', 'POST', `/books/company/${id}/close`, { anyway: true });
      await set({ state: 'sent', remoteId: sent!.remoteId, putAt: null });
      await refused('ben', 'POST', `/books/company/${id}/pause`, undefined, 409, 'closed');
      app.days.set('2026-03-07', { i: 1_000 });
      await work();
      const again = await call('ben', 'POST', '/books/company', { accountId, company: 'acme', name: 'Acme Ltd', startDay: '2026-06-01' });
      // The same line as before: nothing sent before it is forgotten, and its first day stands.
      expect(again.json()).toEqual({ id, startDay: '2026-03-01' });
      await work();
      expect(books()).toHaveLength(5);
      expect((await state()).company).toMatchObject({ open: true, hold: 'paused', holdWaits: true });
      await done('ben', 'POST', `/books/company/${id}/go-on`, { hold: 'paused' });
      await work();
      expect(books()).toHaveLength(6);
    });

    it('after two days off it looks in the books first, says so in Activity, and names what somebody else sent', async () => {
      const off = () => s.meta.db.updateTable('adminium_outside_channels').set({ tickedAt: Date.now() - 48 * 3_600_000 }).where('id', '=', id).execute();
      const looks = async () => {
        const log = await auditRepo(s.meta).list({ category: 'add-on', limit: 200 } as never);
        return ((Array.isArray(log) ? log : (log as { rows: unknown[] }).rows) as { action: string; actorKind: string; changes: { after: object } }[]).filter((row) => row.action === 'books.looked-back' || row.action === 'books.others-found');
      };
      await off();
      app.days.set('2026-03-08', { j: 1_000 });
      await work();
      expect(books()).toHaveLength(7);
      expect((await state()).company).toMatchObject({ hold: null, holdAbout: null });
      expect(await looks()).toMatchObject([{ action: 'books.looked-back', actorKind: 'system', changes: { after: { company: 'Acme Ltd' } } }]);
      // Another copy of this server sent one meanwhile.
      const { mark } = (await s.books.sends.repo.channel(id))!;
      const put = await s.books.demo!.providerFor(`${DEMO_ACCOUNTING_SUBJECT_PREFIX}somebody-else`).put({
        company: 'acme',
        mark: `${mark}${'0A'.repeat(10)}`,
        repeatKey: 'theirs',
        document: { kind: 'takings', number: 'T-2026-03-09', day: '2026-03-09', due: null, currency: 'GBP', decimals: 2, party: null, on: null, lines: [{ text: 'x', account: 'acc-sales', taxCode: null, net: 100, tax: 0 }], money: [{ account: 'acc-cash', amount: 100 }], net: 100, tax: 0, total: 100 },
      } as never);
      expect(put).toHaveProperty('saved');
      await off();
      app.days.set('2026-03-10', { k: 1_000 });
      await work();
      expect(books()).toHaveLength(8);
      expect((await state()).company).toMatchObject({ hold: 'away', holdAbout: 'T-2026-03-09', holdWaits: true });
      expect((await looks()).map((row) => row.action).sort()).toEqual(['books.looked-back', 'books.others-found']);
      const notice = (await notificationsRepo(s.meta).listForUser(s.ids['ben']!)).find((one: { kind: string }) => one.kind === 'books.hold');
      expect(JSON.stringify(notice)).toContain('T-2026-03-09');
      await done('ben', 'POST', `/books/company/${id}/go-on`, { hold: 'away' });
      await work();
      expect(books()).toHaveLength(9);
      expect((await state()).company).toMatchObject({ hold: null, holdAbout: null });
    });

    it('never sends a ticket that was only a try, and names it', async () => {
      const added = await s.send('owner', 'POST', '/api/v1/apps/till/sample-data', {});
      expect(said(added), added.body).toBe('ok');
      await s.jobs();
      const tickets = () => s.rows(`select id, name from ${s.t('tickets')} order by id`);
      const [tried] = await tickets();
      expect(tried).toMatchObject({ name: 'Tried out' });
      await s.rows(`insert into ${s.t('tickets')} (name) values ('Real')`);
      const real = (await tickets())[1]!;
      app.state.stored = { connectionId: s.connectionId, tableName: s.t('tickets') };
      const before = books().length;
      app.days.set('2026-03-11', { [`#${String(real['id'])}`]: 1_000, [`#${String(tried!['id'])}`]: 2_000 });
      await work();
      expect(books()).toHaveLength(before);
      const [stuck] = await entries('needs-you');
      expect(stuck).toMatchObject({ number: 'T-2026-03-11', code: 'does-not-add-up' });
      expect((await entry(stuck!.id)).entry).toMatchObject({ part: 'check', ref: 'sample' });
      // Without it, what is real goes.
      app.days.set('2026-03-11', { [`#${String(real['id'])}`]: 1_000 });
      await s.meta.db.updateTable('adminium_outside_sends').set({ updatedAt: 1, lookedAt: 1 }).where('id', '=', stuck!.id).execute();
      await work();
      expect(books().filter((one) => one.number === 'T-2026-03-11').map((one) => one.total)).toEqual([1_200]);
    });

    it('asks nothing of the service from a copy of the server', async () => {
      await s.meta.db.updateTable('adminium_outside_channels').set({ instanceId: 'another-server' }).where('id', '=', id).execute();
      const calls = s.books.demo!.callCount('companies') + s.books.demo!.callCount('accounts');
      await refused('ben', 'GET', `/books/company/${id}/lists`, undefined, 409, 'copied');
      await refused('ben', 'GET', `/books/accounts/${accountId}/companies`, undefined, 409, 'copied');
      expect(s.books.demo!.callCount('companies') + s.books.demo!.callCount('accounts')).toBe(calls);
    });

    it('wrote down who did what, and answered no mark and no sign-in', async () => {
      const log = await auditRepo(s.meta).list({ category: 'add-on', limit: 200 } as never);
      const rows = (Array.isArray(log) ? log : (log as { rows: unknown[] }).rows) as { action: string; actorId: string | null }[];
      const mine = rows.filter((row) => row.actorId === s.ids['ben']).map((row) => row.action);
      expect(mine).toEqual(expect.arrayContaining(['books.company-opened', 'books.matched', 'books.switched', 'books.answered', 'books.approved', 'books.left-out', 'books.rows-taken-out', 'books.put-back', 'books.paused', 'books.went-on', 'books.company-closed']));
      const marks = await s.meta.db.selectFrom('adminium_outside_sends').select('mark').execute();
      expect(marks.length).toBeGreaterThan(0);
      for (const { mark } of marks) for (const reply of replies) expect(reply).not.toContain(mark);
      for (const reply of replies) expect(reply).not.toMatch(/accessToken|refreshToken|demo-books:/);
    });
  });
}

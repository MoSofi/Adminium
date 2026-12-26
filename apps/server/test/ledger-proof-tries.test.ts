// SPDX-License-Identifier: MIT
/**
 * A WRONG PROOF COSTS A TRY (`ledgers/proof-tries.ts`): an action that asks
 * who somebody is by something typed names that input, and each value tried
 * is counted before the person's rows are read.
 *
 * A till of an app posts into the kit's `prove`, which takes the last three
 * letters of an account's name for a yes. After ten wrong ones for a person
 * nothing more is tried, the right one included; after twenty by one user,
 * for anybody. Another person and another user go on.
 *
 * Only the add-on's word that a proof was RIGHT takes a try off again: a call
 * that asks for no proof does not, and a right one refused for something else
 * does. Whoever reads the person's details is asked for none, and lets the
 * others try again. Reading them is reading the very column the proof is
 * compared with, on that very row: a role that sees a part of the table, or
 * some of its rows, knows no more than that.
 */
import { validateManifest } from '@adminium/manifest';
import { overridesRepo, permissionsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createProofTries, PROOF_TRIES, proofTriesOf, type ProofTry } from '../src/ledgers/proof-tries.js';
import { ledgerKitProofManifest } from './fixtures/ledger-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { ledgerApp, type LedgerApp, type Reply } from './ledger-app.helpers.js';

// The word installs here as it will once the release runs it.
vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

type Doc = Record<string, unknown>;
const HOUR = 3_600_000;

describe('the count', () => {
  const tried = (person: string, user: string | null, proof: string): ProofTry[] => [{ people: [person], user, proof }];

  it('takes ten different wrong values for a person in a day, and says how long to wait', () => {
    let now = 0;
    const tries = createProofTries(() => now);
    for (let i = 0; i < PROOF_TRIES.person.max; i += 1) {
      now += 60_000;
      expect(tries.take(tried('lea', `user-${String(i)}`, String(i)))).toBeNull();
    }
    expect(tries.take(tried('lea', 'another', 'right'))).toBe((24 * HOUR - 9 * 60_000) / 1000);
    // One tried before tells nothing new; somebody else is not held up.
    expect(tries.take(tried('lea', 'another', '3'))).toBeNull();
    expect(tries.take(tried('max', 'another', 'right'))).toBeNull();
    now = 24 * HOUR + 60_000;
    expect(tries.take(tried('lea', 'another', 'right'))).toBeNull();
  });

  it('takes twenty wrong values from a user in an hour, whoever they are tried on', () => {
    let now = 0;
    const tries = createProofTries(() => now);
    for (let i = 0; i < PROOF_TRIES.user.max; i += 1) expect(tries.take(tried(`person-${String(i)}`, 'till', '123'))).toBeNull();
    expect(tries.take(tried('person-x', 'till', '123'))).toBe(3600);
    expect(tries.take(tried('person-x', 'office', '123'))).toBeNull();
    now = HOUR;
    expect(tries.take(tried('person-x', 'till', '123'))).toBeNull();
  });

  it('takes nothing off for a right value, and none of a save that would go over', () => {
    const tries = createProofTries(() => 0);
    for (let i = 0; i < 50; i += 1) {
      const one = tried('lea', 'till', 'right');
      expect(tries.take(one)).toBeNull();
      tries.giveBack(one);
    }
    const all = Array.from({ length: 11 }, (_none, i) => tried('lea', null, String(i))[0]!);
    expect(tries.take(all)).not.toBeNull();
    expect(tries.take(all.slice(0, 10))).toBeNull();
  });

  it('forgets what was tried on a person when somebody lifts it, and no more', () => {
    const tries = createProofTries(() => 0);
    for (let i = 0; i < PROOF_TRIES.person.max; i += 1) for (const person of ['lea', 'max']) expect(tries.take(tried(person, null, String(i)))).toBeNull();
    expect(tries.take(tried('lea', null, 'right'))).not.toBeNull();
    expect(tries.lift(['lea'])).toBe(true);
    expect(tries.lift(['lea'])).toBe(false);
    expect(tries.take(tried('lea', null, 'right'))).toBeNull();
    expect(tries.take(tried('max', null, 'right'))).not.toBeNull();
  });

  it('reads one person however they are named: a link by its row, an address in any spelling', () => {
    const action = {
      inputs: { member: 'link?', email: 'text?', proof: 'text?' },
      reads: [{ as: 'member', table: 'members', by: [{ column: 'id', from: 'input.member' }] }],
      proof: { input: 'proof', of: ['member', 'email'] },
    } as never;
    const about = { scope: ['db'], keyOf: () => 'id', user: null };
    const people = (inputs: Doc) => proofTriesOf(action, [{ proof: '1', ...inputs }], about)[0]?.people;
    expect(people({ member: '007' })).toEqual(people({ member: 7 }));
    expect(people({ email: ' LEA@fieldmail.io ' })).toEqual(people({ email: 'léa@fieldmail.io' }));
    expect(people({ member: 7, email: 'lea@fieldmail.io' })).toHaveLength(2);
    expect(proofTriesOf(action, [{ member: 7, proof: ' ' }, { member: 7 }], about)).toEqual([]);
  });
});

describe('the word', () => {
  const kitWith = (proof: Doc, floor?: string) => {
    const kit = ledgerKitProofManifest() as Doc & { compatibility: Doc; addOn: { ledgers: [{ actions: Record<string, Doc> }] } };
    kit.addOn.ledgers[0].actions['prove']!['proof'] = proof;
    if (floor !== undefined) kit.compatibility['minAdminiumVersion'] = floor;
    return JSON.stringify(validateManifest(kit));
  };

  it('names a typed input, and who it is about', () => {
    expect(kitWith({ input: 'proof', of: ['account'] })).toMatch(/^{"ok":true/);
    expect(kitWith({ input: 'account', of: ['who'] })).toContain('a proof is typed, so it is a text');
    expect(kitWith({ input: 'digits', of: ['who'] })).toContain('takes no input \\"digits\\"');
    expect(kitWith({ input: 'proof', of: ['proof'] })).toContain('is the proof itself');
    expect(kitWith({ input: 'proof', of: ['account', 'nobody'] })).toContain('takes no input \\"nobody\\"');
  });

  it('needs the release that counts', () => {
    expect(kitWith({ input: 'proof', of: ['account'] }, '0.4.16')).toContain('ledger.proof');
  });
});

const app = (): Doc => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'tills',
  name: 'Tills',
  version: '1.0.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'd', fallback: 'A till.' },
  categories: ['commerce'],
  compatibility: { minAdminiumVersion: '0.3.71' },
  pages: [{ ref: 'asks', template: 'page-crud', title: { key: 't', fallback: 'Asks' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'asks' } }],
  frontends: [{ side: 'staff', kind: 'none' }],
  roles: [{ key: 'till', name: 'Till', permissions: ['table:@asks:read', 'table:@asks:create', 'table:@asks:update'] }],
  addOns: { requires: [{ key: 'ledger-kit', range: '>=1.0.0', reason: { 'en-US': 'It holds the units.' } }] },
  requiredSchema: {
    prefixed: true,
    tables: [
      {
        ref: 'asks',
        postings: [{ id: 'ask', into: { addOn: 'ledger-kit', ledger: 'units', action: 'prove' }, post: { on: { create: true } }, reverse: { on: { column: 'undone_at', set: true } }, map: { account: 'account_id', who: 'who', proof: 'proof', kind: 'kind' } }],
        columns: [
          { ref: 'id', type: 'int', role: 'pk' },
          { ref: 'account_id', type: 'int', nullable: true, rules: { addOnLink: { addOn: 'ledger-kit', table: 'accounts' } } },
          { ref: 'who', type: 'text', maxLength: 80, nullable: true },
          { ref: 'proof', type: 'text', maxLength: 80, nullable: true },
          { ref: 'kind', type: 'text', maxLength: 20, nullable: true },
          { ref: 'undone_at', type: 'timestamptz', nullable: true },
        ],
      },
    ],
  },
});

describe.each(LEGS)('a till that guesses — %s', (dialect, available) => {
  let w: LedgerApp;
  const ask = (who: string, account: number, proof: string, more: Doc = {}) => w.make(who, 'tills_asks', { account_id: account, proof, ...more });
  const quote = (who: string, account: number, proof: string, more: Doc = {}) => w.send(who, 'POST', `/api/v1/data/${w.h.connectionId}/${w.t('tills_asks')}/dry-run`, { values: { account_id: account, proof, ...more } });
  const lift = (who: string, person: Doc) => w.send(who, 'POST', '/api/v1/ledgers/ledger-kit/units/proofs/lift', { connectionId: w.h.connectionId, action: 'prove', person });
  const reason = (reply: Reply) => (reply.json() as { error?: { details?: { reason?: string; retryAfterSeconds?: number } } }).error?.details;
  const asked = async () => Number((await w.rows('select count(*) as n from {tills_asks}'))[0]!['n']);

  beforeAll(async () => {
    if (!available) return;
    w = await ledgerApp(dialect, app(), { kit: ledgerKitProofManifest(), people: { ina: ['tills-till'], ola: ['tills-till'], una: ['tills-till'], eli: ['tills-till'], lead: ['tills-till'], nia: ['tills-till'], cara: ['tills-till'], rob: ['tills-till'], eve: ['tills-till'], max: ['tills-till'] } });
    const roles = rolesRepo(w.h.meta);
    const leads = await roles.create({ slug: 'leads', name: 'Leads' });
    await permissionsRepo(w.h.meta).grant(leads.id, 'table', `${w.h.connectionId}/${w.t('ledger_kit_accounts')}`, { read: true, create: false, update: false, delete: false, export: false, import: false });
    await roles.assignToUser((await usersRepo(w.h.meta).findByEmail('lead@ledger-app.test'))!.id, leads.id);
    for (let i = 0; i < 24; i += 1) await w.rows(`insert into {ledger_kit_accounts} (id, name, opening, balance) values (${String(100 + i)}, 'guest ${String(i)} 555', 0, 0)`);
    await w.rows(`insert into {ledger_kit_accounts} (id, name, opening, balance) values (5, 'ida 640', 1000, 1000)`);
    for (const [id, name] of [[1, 'lea 471'], [2, 'max 902'], [3, 'eva 118'], [4, 'tom 555']] as const) await w.rows(`insert into {ledger_kit_accounts} (id, name, opening, balance) values (${String(id)}, '${name}', 1000, 1000)`);
  }, 300_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  it.skipIf(!available)('a right proof never costs anything, saved or asked first as a quote', async () => {
    for (let i = 0; i < 25; i += 1) expect((await ask('una', 2, '902')).statusCode).toBe(201);
    expect(await asked()).toBe(25);
  }, 60_000);

  it.skipIf(!available)('ten wrong ones for a person, and the right one is refused with them; nobody else is held up', async () => {
    // All at once: each is counted before anything is looked up.
    const replies = await Promise.all(Array.from({ length: 14 }, (_none, i) => ask(i % 2 === 0 ? 'ina' : 'ola', 1, String(100 + i))));
    const said = replies.map((reply) => [reply.statusCode, reason(reply)?.reason]);
    expect(said.filter(([, why]) => why === 'not-allowed')).toHaveLength(10);
    expect(said.filter(([code, why]) => code === 409 && why === 'too-many-tries')).toHaveLength(4);
    const right = await ask('una', 1, '471');
    expect(right.statusCode).toBe(409);
    expect(reason(right)?.reason).toBe('too-many-tries');
    expect(reason(right)!.retryAfterSeconds).toBeGreaterThan(23 * 3600);
    expect((await ask('una', 2, '902')).statusCode).toBe(201);
    expect(await asked()).toBe(26);
  }, 60_000);

  it.skipIf(!available)('a user is held to twenty, whoever they ask about; what was taken is still given back', async () => {
    const id = await w.made(ask('ina', 3, '118'));
    let taken = 0;
    for (let i = 0; i < 30; i += 1) {
      const why = reason(await ask('ina', i % 2 === 0 ? 3 : 4, `x${String(i)}`))?.reason;
      if (why === 'not-allowed') taken += 1;
      else expect(why).toBe('too-many-tries');
    }
    // Some of their twenty went on the first person already.
    expect(taken).toBeGreaterThan(9);
    expect(taken).toBeLessThan(18);
    expect(reason(await ask('ina', 2, '902'))?.reason).toBe('too-many-tries');
    expect((await ask('una', 2, '902')).statusCode).toBe(201);
    const undone = await w.change('ina', 'tills_asks', id, { undone_at: new Date().toISOString() });
    expect(undone.statusCode, undone.body).toBe(200);
  }, 60_000);

  it.skipIf(!available)('a call that asks for no proof takes no wrong one off, asked as a quote or saved', async () => {
    let wrong = 0;
    for (let i = 100; i < 120; i += 1) {
      if (reason(await ask('eli', 5, String(i)))?.reason === 'not-allowed') wrong += 1;
      const undo = await quote('eli', 5, String(i), { kind: 'undo' });
      expect(undo.statusCode, undo.body).toBe(200);
    }
    expect(wrong).toBe(10);
  }, 60_000);

  it.skipIf(!available)('a right proof costs nothing, whatever else is refused; a wrong one is told nothing of that', async () => {
    for (let i = 0; i < 24; i += 1) expect(reason(await ask('una', 100 + i, '555'))?.reason).toBe('out-of-stock');
    const wrong = await ask('una', 100, '554');
    expect(reason(wrong)).toMatchObject({ reason: 'not-allowed' });
    expect(reason(wrong)).not.toHaveProperty('left');
  }, 60_000);

  it.skipIf(!available)('whoever reads the person\'s details needs no proof, and lets the others try again', async () => {
    expect(reason(await ask('una', 5, '640'))?.reason).toBe('too-many-tries');
    // With none typed, and with a wrong one: nothing is asked of them, and nothing counted.
    expect((await w.make('lead', 'tills_asks', { account_id: 5 })).statusCode).toBe(201);
    for (let i = 0; i < 25; i += 1) expect((await ask('lead', 5, `no${String(i)}`)).statusCode).toBe(201);
    expect(reason(await ask('una', 5, '640'))?.reason).toBe('too-many-tries');
    expect((await lift('una', { account: 5 })).statusCode).toBe(403);
    expect((await lift('lead', { proof: '640' })).statusCode).toBe(422);
    const lifted = await lift('lead', { account: 5 });
    expect(lifted.statusCode, lifted.body).toBe(200);
    expect(lifted.json()).toEqual({ lifted: true });
    expect((await ask('una', 5, '640')).statusCode).toBe(201);
    const [entry] = (await w.h.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', '=', 'ledger.proofs-lifted').execute()) as unknown as Doc[];
    // Said that it was done and by whom, never for whom.
    expect(JSON.stringify(entry)).not.toContain('ida');
    expect(entry).toBeDefined();
  }, 60_000);

  it.skipIf(!available)('knows a person only by the very column the proof is compared with, on their very row', async () => {
    const accounts = w.t('ledger_kit_accounts');
    const overrides = overridesRepo(w.h.meta);
    // The name is what the proof is compared with, and personal; so is the shelf it stands on. Whose a row is: its `keeper`.
    for (const column of ['name', 'shelf']) await overrides.create({ connectionId: w.h.connectionId, op: 'column.pii', tableName: accounts, columnName: column, value: { masked: true }, origin: 'user' } as never);
    await overrides.create({ connectionId: w.h.connectionId, op: 'table.belongs', tableName: accounts, value: { ways: [{ column: 'keeper' }] }, origin: 'user' } as never);
    const users = usersRepo(w.h.meta);
    const rob = (await users.findByEmail('rob@ledger-app.test'))!.id;
    for (const [id, keeper] of [[201, null], [202, rob]] as const) await w.rows(`insert into {ledger_kit_accounts} (id, name, opening, balance, keeper) values (${String(id)}, 'pia ${String(id + 576)}', 1000, 1000, ${keeper === null ? 'null' : `'${keeper}'`})`);
    const roles = rolesRepo(w.h.meta);
    const grants: Record<string, Doc> = {
      // A part of the table, as a desk that serves by name has it.
      nia: { readLimit: { readable: ['id', 'shelf', 'balance'] } },
      cara: { readLimit: { readable: ['id', 'name', 'shelf'] } },
      rob: { rowLimit: { read: { reach: 'own' } } },
      eve: {},
      // Reads it all, its personal columns masked.
      max: {},
    };
    for (const [who, limit] of Object.entries(grants)) {
      const role = await roles.create({ slug: `knows-${who}`, name: who });
      await permissionsRepo(w.h.meta).grant(role.id, 'table', `${w.h.connectionId}/${accounts}`, { read: true, create: false, update: false, delete: false, export: false, import: false, ...(who === 'max' ? {} : { read_pii: true }), ...limit } as never);
      await roles.assignToUser((await users.findByEmail(`${who}@ledger-app.test`))!.id, role.id);
    }
    await w.restart();
    const knows = async (who: string, account: number): Promise<boolean> => {
      const wrong = await ask(who, account, 'no');
      const lifts = (await lift(who, { account })).statusCode;
      // Asked for no proof, and trusted to lift the count: both or neither.
      // (A row out of their reach they cannot even name: 422.)
      expect([wrong.statusCode, lifts], `${who} on ${String(account)}: ${wrong.body}`).toEqual(wrong.statusCode === 201 ? [201, 200] : [wrong.statusCode, 403]);
      return wrong.statusCode === 201;
    };
    expect(await knows('nia', 201)).toBe(false);
    expect(await knows('max', 201)).toBe(false);
    expect(await knows('cara', 201)).toBe(true);
    expect(await knows('eve', 201)).toBe(true);
    expect([await knows('rob', 201), await knows('rob', 202)]).toEqual([false, true]);
    // Named by what is typed too, in any spelling.
    expect([(await lift('rob', { who: 'pia 777' })).statusCode, (await lift('rob', { who: ' PIA 778' })).statusCode, (await lift('rob', { who: 'nobody 1' })).statusCode]).toEqual([403, 200, 403]);
    // Counted like anybody else's: ten for a person, and the right one with them.
    const last = (await Promise.all(Array.from({ length: 12 }, (_none, i) => ask('nia', 201, `n${String(i)}`)))).map((reply) => reason(reply)?.reason);
    expect(last.filter((why) => why === 'too-many-tries')).toHaveLength(2);
    const right = await ask('max', 201, '777');
    expect(reason(right)?.reason, right.body).toBe('too-many-tries');
    expect((await lift('eve', { account: 201 })).json()).toEqual({ lifted: true });
    expect((await ask('max', 201, '777')).statusCode).toBe(201);
    // Lifted by what is typed, it is lifted for whoever names them by their row too.
    await Promise.all(Array.from({ length: 12 }, (_none, i) => ask(i < 6 ? 'nia' : 'max', 201, `m${String(i)}`)));
    expect(reason(await ask('max', 201, '777'))?.reason).toBe('too-many-tries');
    expect((await lift('eve', { who: ' Pia 777' })).json()).toEqual({ lifted: true });
    expect((await ask('max', 201, '777')).statusCode).toBe(201);
  }, 120_000);

  it.skipIf(!available)('asks everybody once the column the proof is compared with is a secret: nobody ever sees it', async () => {
    const accounts = w.t('ledger_kit_accounts');
    expect((await ask('eve', 2, 'no')).statusCode).toBe(201);
    await overridesRepo(w.h.meta).create({ connectionId: w.h.connectionId, op: 'column.secret', tableName: accounts, columnName: 'name', value: { secret: true }, origin: 'user' } as never);
    await w.restart();
    expect((await w.send('eve', 'GET', `/api/v1/data/${w.h.connectionId}/${accounts}/2`)).body).not.toContain('902');
    expect((await ask('eve', 2, 'no')).statusCode).not.toBe(201);
    expect((await lift('eve', { account: 2 })).statusCode).toBe(403);
  }, 60_000);

  it.skipIf(!available)('the owner sees in Activity that somebody was stopped', async () => {
    const rows = await w.h.meta.db.selectFrom('adminium_audit_log').select(['action', 'changes']).execute();
    expect(rows.some((row) => JSON.stringify(row).includes('too-many-tries'))).toBe(true);
  });
});

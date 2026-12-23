// SPDX-License-Identifier: MIT
/**
 * AN ADD-ON ANSWERS BACK: what `tells` and `hears` may say, and what each
 * wrong one is told.
 */
import { describe, expect, it } from 'vitest';

import { ANSWERS_FLOOR, WORD_FLOORS, addOnManifestSchema, appManifestSchema, decidedColumnsOf, hearingIssues, installFloorWords, type Manifest } from '../src/index.js';
import { LEDGER_HOST, LEDGER_KIT } from './ledger-kit-fixture.js';

type Doc = Record<string, unknown>;
type Table = Doc & { ref: string; columns: Doc[]; postings?: Doc[] };
type Any = Doc & { addOn: { ledgers: { actions: Record<string, Doc>; writes: Doc }[] }; requiredSchema: { tables: Table[] } };

const at = (doc: Any, ref: string) => doc.requiredSchema.tables.find((table) => table.ref === ref)!;
const TELLS = { table: 'holds', columns: ['state', 'amount'] };

/** The kit, whose holds answer for a use. */
function kit(tells: unknown = TELLS, change?: (doc: Any) => void): Any {
  const doc = structuredClone(LEDGER_KIT) as unknown as Any;
  doc['compatibility'] = { minAdminiumVersion: ANSWERS_FLOOR };
  doc.addOn.ledgers[0]!.actions['use']!['tells'] = tells;
  change?.(doc);
  return doc;
}

const HEARS = { unit_state: 'state', unit_amount: 'amount' };
/** The app, whose order lines hear what became of their units. */
function host(hears: unknown = HEARS, change?: (doc: Any) => void): Any {
  const doc = structuredClone(LEDGER_HOST) as unknown as Any;
  doc['compatibility'] = { minAdminiumVersion: ANSWERS_FLOOR };
  const lines = at(doc, 'order_lines');
  lines.columns.push({ ref: 'unit_state', type: 'enum', enum: ['held', 'taken', 'released'], nullable: true }, { ref: 'unit_amount', type: 'decimal', scale: 3, nullable: true }, { ref: 'unit_receipt', type: 'int', nullable: true });
  Object.assign(lines.postings![0]!, { hears, receipt: 'unit_receipt' });
  change?.(doc);
  return doc;
}

const saidOf = (parsed: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }): string => (parsed.success ? 'ok' : parsed.error!.issues.map((issue) => `${issue.path.map(String).join('.')}: ${issue.message}`).join('\n'));
const kitSays = (doc: Any) => saidOf(addOnManifestSchema.safeParse(doc) as never);
const hostSays = (doc: Any) => saidOf(appManifestSchema.safeParse(doc) as never);

describe('what an action tells of its row', () => {
  it('reads, and asks for the release that runs it', () => {
    expect(kitSays(kit())).toBe('ok');
    expect(WORD_FLOORS['ledger.tells']).toBe(ANSWERS_FLOOR);
    expect(installFloorWords(kit()).map((word) => word.word)).toContain('ledger.tells');
    expect(kitSays(kit(TELLS, (doc) => (doc['compatibility'] = { minAdminiumVersion: '0.4.9' })))).toContain(`"ledger.tells" is read by Adminium ${ANSWERS_FLOOR}`);
  });

  it.each([
    ['a table that is not the add-on\'s', { table: 'parts', columns: ['state'] }, '"parts" is not one of this add-on\'s own tables'],
    ['a table the action adds no row to', { table: 'accounts', columns: ['name'] }, 'the action "use" adds no row to "accounts"'],
    ['a column that is not there', { table: 'holds', columns: ['colour'] }, '"holds" has no column "colour"'],
    ['the row\'s key', { table: 'holds', columns: ['id'] }, '"holds.id" is the row\'s key'],
    ['a link', { table: 'holds', columns: ['account_id'] }, '"holds.account_id" is a column of type fk'],
    ['a column twice', { table: 'holds', columns: ['state', 'state'] }, 'a column is told once'],
    ['rows picked by a column that is not there', { ...TELLS, only: { column: 'part_of', set: false } }, '"holds" has no column "part_of"'],
    ['rows picked by a column that is never empty', { ...TELLS, only: { column: 'amount', set: true } }, '"holds.amount" is never empty'],
  ])('refuses %s', (_what, tells, message) => {
    expect(kitSays(kit(tells))).toContain(message);
  });

  it('refuses a total that settles after a save, and takes a formula over it that is announced', () => {
    const totalled = (rules: Doc) =>
      kit({ table: 'holds', columns: ['parts'] }, (doc) => {
        at(doc, 'holds').columns.push({ ref: 'sum', type: 'int', default: 0, rules: { rollup: { from: 'pieces', via: 'hold_id', count: true } } }, { ref: 'parts', type: 'int', nullable: true, rules });
        doc.requiredSchema.tables.push({ ref: 'pieces', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'hold_id', type: 'fk', references: 'holds', index: true }] });
      });
    expect(kitSays(totalled({ formula: { add: ['sum', 0] } }))).toContain('"holds.parts" moves when a total Adminium settles after a save, and nothing is told of that move');
    expect(kitSays(totalled({ formula: { add: ['sum', 0] }, announce: true }))).toBe('ok');
  });

  it('refuses a secret and personal data, marked so or known by its name', () => {
    const with_ = (ref: string, rules?: Doc) => kitSays(kit({ table: 'holds', columns: [ref] }, (doc) => at(doc, 'holds').columns.push({ ref, type: 'text', maxLength: 60, nullable: true, ...(rules === undefined ? {} : { rules }) })));
    expect(with_('door_code', { secret: true })).toContain('"holds.door_code" is a secret, so it is told to nobody');
    expect(with_('taker', { personal: true })).toContain('"holds.taker" is personal data, so it stays on its own table');
    expect(with_('email')).toContain('"holds.email" is personal data');
    expect(with_('shelf')).toBe('ok');
  });

  it('refuses the code a shared link opens its row with', () => {
    const coded = kit({ table: 'holds', columns: ['code'] }, (doc) => at(doc, 'holds').columns.push({ ref: 'code', type: 'text', maxLength: 40, unique: true, nullable: true, rules: { code: { length: 26, hiddenFromStaff: true } } }));
    expect(kitSays(coded)).toContain('"holds.code" is the code a shared link opens its row with, so it is told to nobody');
  });
});

describe('what a posting hears', () => {
  it('reads, asks for the release that runs it, and makes its columns Adminium\'s', () => {
    expect(hostSays(host())).toBe('ok');
    expect(installFloorWords(host()).map((word) => word.word)).toContain('posting.hears');
    expect([...decidedColumnsOf(appManifestSchema.parse(host()) as unknown as Manifest).get('order_lines')!]).toEqual(expect.arrayContaining(['unit_state', 'unit_amount', 'unit_receipt']));
  });

  const column = (extra: Doc) => (doc: Any) => void at(doc, 'order_lines').columns.push({ ref: 'more', type: 'text', maxLength: 40, nullable: true, ...extra });
  it.each<[string, unknown, ((doc: Any) => void) | undefined, string]>([
    ['a column that is not there', { colour: 'state' }, undefined, '"order_lines" has no column "colour"'],
    ['the row\'s key', { id: 'state' }, undefined, '"order_lines.id" is the row\'s key'],
    ['a link', { account_id: 'state' }, undefined, '"order_lines.account_id" is read by the posting "line"'],
    ['a column that is never empty', { more: 'state' }, column({ nullable: false }), '"order_lines.more" is empty until the add-on answers: make it nullable'],
    ['a file or a list', { more: 'state' }, column({ type: 'json', maxLength: undefined }), 'a column of type json'],
    ['a column the posting reads', { voided_at: 'state' }, undefined, '"order_lines.voided_at" is read by the posting "line"'],
    ['a column another rule decides', { more: 'state' }, column({ rules: { stamp: { set: 'user-name', on: 'create' } } }), '"order_lines.more" is decided by another rule'],
    ['nine columns', Object.fromEntries('abcdefghi'.split('').map((name) => [name, 'state'])), undefined, 'a posting hears 1 to 8 columns'],
    ['none', {}, undefined, 'a posting hears 1 to 8 columns'],
  ])('refuses %s', (_what, hears, change, message) => {
    expect(hostSays(host(hears, change))).toContain(message);
  });

  it('refuses a column that starts with a value, and one a figure the posting hands over is worked out from', () => {
    expect(hostSays(host({ more: 'state' }, column({ default: 'none' })))).toContain('"order_lines.more" is empty until the add-on answers, so it has no default');
    const worked = host(HEARS, (doc) => {
      const lines = at(doc, 'order_lines');
      lines.columns.push({ ref: 'half', type: 'decimal', scale: 3, nullable: true, rules: { formula: { mul: ['unit_amount', 1] } } }, { ref: 'need', type: 'decimal', scale: 3, nullable: true, rules: { formula: { mul: ['half', 2] } } });
      const map = lines.postings![0]!['map'] as Doc;
      map[Object.keys(map).find((name) => name === 'quantity') ?? 'quantity'] = 'need';
    });
    expect(hostSays(worked)).toContain('"order_lines.unit_amount" is read by the posting "line"');
  });

  const receipt = (value: unknown, extra?: Doc) =>
    hostSays(
      host(HEARS, (doc) => {
        const lines = at(doc, 'order_lines');
        if (extra !== undefined) lines.columns.push({ ref: 'kept', type: 'int', nullable: true, ...extra });
        if (value === undefined) delete lines.postings![0]!['receipt'];
        else lines.postings![0]!['receipt'] = value;
      }),
    );
  it('asks for a column that keeps the receipt: one of its own, a whole number that may be empty', () => {
    expect(receipt(undefined)).toContain('names a column of its own for its receipt');
    expect(receipt('kept')).toContain('"order_lines" has no column "kept"');
    expect(receipt('kept', { type: 'text', maxLength: 20 })).toContain('"order_lines.kept" keeps the posting\'s receipt, a whole number, and is a column of type text');
    expect(receipt('kept', { nullable: false })).toContain('make it nullable');
    expect(receipt('kept', {})).toBe('ok');
    expect(receipt('unit_state')).not.toBe('ok');
    expect(hostSays(host(HEARS, (doc) => delete at(doc, 'order_lines').postings![0]!['hears']))).toContain('name what it hears');
  });

  it('refuses the column a row\'s state is kept in, and one two postings hear', () => {
    const visits = (doc: Any, hears: Doc) => {
      const table = at(doc, 'visits');
      table.columns.push({ ref: 'heard', type: 'text', maxLength: 20, nullable: true }, { ref: 'kept', type: 'int', nullable: true }, { ref: 'kept_again', type: 'int', nullable: true }, { ref: 'stage', type: 'enum', enum: ['new', 'old'], default: 'new' });
      table['states'] = { column: 'stage', initial: 'new', moves: { new: ['old'] } };
      Object.assign(table.postings![0]!, { hears, receipt: 'kept' });
      table.postings!.push({ ...table.postings![0]!, id: 'again', hears: { heard: 'state' }, receipt: 'kept_again' });
    };
    expect(hostSays(host(HEARS, (doc) => visits(doc, { stage: 'state' })))).toContain('"visits.stage" keeps the row\'s state');
    expect(hostSays(host(HEARS, (doc) => visits(doc, { heard: 'state' })))).toContain('"visits.heard" hears the posting "visit" already');
  });

  it('refuses every other writer of the column: a public entry, a rule, an issued row', () => {
    const writable = host(HEARS, (doc) => (doc['publicAccess'] = [{ table: 'order_lines', methods: ['POST'], readable: ['id'], writable: ['unit_state'] }]));
    expect(hostSays(writable)).toMatch(/unit_state/);
    const rule = host(HEARS, (doc) => {
      doc['automations'] = [
        {
          key: 'sets-it',
          name: { 'en-US': 'Sets it' },
          enabled: true,
          trigger: { kind: 'record', event: 'updated', table: 'order_lines', changedColumn: 'voided_at' },
          graph: { version: 1, nodes: [{ id: 'when', kind: 'trigger', title: 'x' }, { id: 'do', kind: 'action', title: 'x', action: { kind: 'record.update', target: { kind: 'trigger' }, values: { unit_state: 'held' } } }] },
        },
      ];
    });
    expect(hostSays(rule)).toContain('"order_lines.unit_state" is decided by Adminium');
    const issued = host(HEARS, (doc) => (doc['issues'] = [{ key: 'line', when: { table: 'orders', column: 'status', to: ['ready'] }, make: 'order_lines', link: 'order_id', values: { unit_state: { from: 'status' } } }]));
    expect(hostSays(issued)).toContain('"order_lines.unit_state" is written by Adminium from what an add-on answers');
  });
});

describe('whether the two fit', () => {
  const sides = (told: Record<string, Doc>, hearing: Record<string, Doc>) => ({ told: (name: string) => told[name] as never, hearing: (name: string) => hearing[name] as never });
  const enumOf = (...values: string[]) => ({ type: 'enum', values });
  const say = (told: Doc, hearing: Doc) => hearingIssues({ mine: 'theirs' }, { name: 'use', tells: { table: 'holds', columns: ['theirs'] } }, sides({ theirs: told }, { mine: hearing })).map((issue) => issue.message);

  it('an add-on that tells nothing yet, or not this column, is said by name', () => {
    expect(hearingIssues({ mine: 'state' }, { name: 'use' }, sides({}, {}))).toEqual([{ column: 'mine', message: 'the action "use" tells nothing of its rows, so "mine" stays empty: it needs a newer version of the add-on' }]);
    expect(hearingIssues({ mine: 'colour' }, { name: 'use', tells: { table: 'holds', columns: ['state', 'amount'] } }, sides({}, {}))[0]!.message).toBe('the action "use" does not tell "colour": it tells "state", "amount"');
  });

  it('the kinds are the same, and an option list takes every value it may be told', () => {
    expect(say({ type: 'text' }, { type: 'text' })).toEqual([]);
    expect(say(enumOf('a', 'b'), { type: 'text' })).toEqual([]);
    expect(say(enumOf('a', 'b'), enumOf('b', 'a', 'c'))).toEqual([]);
    expect(say({ type: 'int' }, { type: 'decimal' })).toEqual([]);
    expect(say({ type: 'decimal' }, { type: 'int' })).toEqual(['"theirs" is told as decimal, and "mine" holds int']);
    expect(say({ type: 'date' }, { type: 'timestamptz' })).toEqual(['"theirs" is told as date, and "mine" holds timestamptz']);
    expect(say(enumOf('a', 'b', 'c'), enumOf('b'))).toEqual(['"theirs" may be "a", "c", which "mine" does not take']);
    expect(say({ type: 'text' }, enumOf('b'))).toEqual(['"mine" takes only some values, and "theirs" may hold any text']);
  });

  it('a text that may be longer than the column that hears it is said', () => {
    expect(say({ type: 'text', maxLength: 60 }, { type: 'text', maxLength: 40 })).toEqual(['"theirs" may be 60 characters long, and "mine" holds 40']);
    expect(say({ type: 'text', maxLength: 40 }, { type: 'text', maxLength: 40 })).toEqual([]);
    expect(say(enumOf('a', 'longer'), { type: 'text', maxLength: 3 })).toEqual(['"theirs" may be 6 characters long, and "mine" holds 3']);
  });

  it('an add-on that posts into its own ledger is held to it in its own manifest', () => {
    const own = (hears: Doc, tells?: unknown) =>
      kitSays(
        kit(tells, (doc) => {
          if (tells === undefined) delete doc.addOn.ledgers[0]!.actions['use']!['tells'];
          const requests = at(doc, 'requests');
          requests.columns.push({ ref: 'heard', type: 'enum', enum: ['held', 'taken'], nullable: true }, { ref: 'kept', type: 'int', nullable: true });
          Object.assign(requests.postings![0]!, { hears, receipt: 'kept' });
        }),
      );
    expect(own({ heard: 'state' }, TELLS)).toContain('"state" may be "released", which "heard" does not take');
    expect(own({ heard: 'state' })).toContain('the action "use" tells nothing of its rows');
  });
});

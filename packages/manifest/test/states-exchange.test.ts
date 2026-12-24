// SPDX-License-Identifier: MIT
/**
 * A move that hands a value over (`states.effects`, `exchange` and `hand`), as
 * the manifest check reads it: two shifts change their people, a free one is
 * taken, one is let go. What each may name, what it is refused for, and the
 * release that runs it.
 */
import { describe, expect, it } from 'vitest';

import { EXCHANGE_FLOOR, givingOf, installFloorWords, isMoveEffect, statesSchema, validateManifest, WORD_FLOORS, type GiveEffect } from '../src/index.js';
import { deskManifest, deskTables } from './ticket-desk-fixture.js';

const en = (text: string) => ({ 'en-US': text });
const id = { ref: 'id', type: 'int', role: 'pk' };
const link = (ref: string, references: string, more: object = {}) => ({ ref, type: 'fk', references, nullable: true, ...more });

type Doc = Record<string, unknown>;

/** Shifts and what is asked about them: a swap, a free one taken, one let go. */
function rota(): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'rota',
    name: 'Rota',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.rota.desc', fallback: 'A rota.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: EXCHANGE_FLOOR, engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'work', label: en('Work'), order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'members', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }] },
        {
          ref: 'shifts',
          columns: [id, link('member_id', 'members'), { ref: 'note', type: 'text', maxLength: 80, nullable: true }, { ref: 'day', type: 'date' }, { ref: 'state', type: 'enum', enum: ['open', 'assigned', 'done'], default: 'open' }],
          states: { column: 'state', initial: 'open', moves: { open: ['assigned'], assigned: ['open', 'done'] } },
        },
        {
          ref: 'requests',
          columns: [
            id,
            { ref: 'kind', type: 'enum', enum: ['swap', 'take', 'drop'], default: 'swap' },
            link('shift_id', 'shifts'),
            link('other_shift_id', 'shifts'),
            link('from_member', 'members'),
            link('to_member', 'members'),
            { ref: 'state', type: 'enum', enum: ['asked', 'approved', 'refused'], default: 'asked' },
          ],
          states: {
            column: 'state',
            initial: 'asked',
            moves: { asked: ['approved', 'refused'] },
            effects: [
              { on: { to: 'approved' }, where: [{ column: 'kind', eq: 'swap' }], exchange: { column: 'member_id', between: [{ via: 'shift_id', holds: 'from_member' }, { via: 'other_shift_id', holds: 'to_member' }], while: ['assigned'] } },
              { on: { to: 'approved' }, where: [{ column: 'kind', eq: 'take' }], hand: { via: 'shift_id', column: 'member_id', holds: null, gives: 'from_member', while: ['open'], set: { state: 'assigned' } } },
              { on: { to: 'approved' }, where: [{ column: 'kind', eq: 'drop' }], hand: { via: 'shift_id', column: 'member_id', holds: 'from_member', gives: null, while: ['assigned'], set: { state: 'open' } } },
            ],
          },
        },
      ],
    },
    roles: [{ key: 'lead', name: 'Lead', permissions: ['table:@shifts:read', 'table:@shifts:update', 'table:@requests:read', 'page:@rota-shifts:view'] }],
    pages: [{ ref: 'rota-shifts', template: 'page-crud', title: { key: 't.p', fallback: 'Shifts' }, nav: { group: 'work', icon: 'list', order: 1 }, bindings: { rows: 'shifts' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

const table = (doc: Doc, ref: string) => (doc['requiredSchema'] as { tables: Doc[] }).tables.find((one) => one['ref'] === ref)!;
const column = (doc: Doc, of: string, ref: string) => (table(doc, of)['columns'] as Doc[]).find((one) => one['ref'] === ref)!;
const effects = (doc: Doc) => (table(doc, 'requests')['states'] as { effects: Doc[] }).effects;
const exchange = (doc: Doc) => effects(doc)[0]!['exchange'] as { column: string; between: { via: string; holds: string }[]; while?: string[] };
const take = (doc: Doc) => effects(doc)[1]!['hand'] as Doc;
const issuesOf = (doc: unknown): string[] => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${String(issue.path)}: ${issue.message}`);
};
const said = (edit: (doc: Doc) => void): string => {
  const doc = rota();
  edit(doc);
  return issuesOf(doc).join('\n');
};

describe('a move that hands a value over', () => {
  it('takes a swap, a shift taken and a shift let go', () => {
    expect(issuesOf(rota())).toEqual([]);
  });

  it('is read as one shape: the column, its rows, what each holds and gets', () => {
    const [swap, takes, drops] = effects(rota()) as unknown as GiveEffect[];
    expect(givingOf(swap!)).toEqual({ column: 'member_id', while: ['assigned'], rows: [{ via: 'shift_id', holds: 'from_member', gives: 'to_member' }, { via: 'other_shift_id', holds: 'to_member', gives: 'from_member' }] });
    expect(givingOf(takes!)).toMatchObject({ rows: [{ via: 'shift_id', holds: null, gives: 'from_member' }], set: { state: 'assigned' } });
    expect(givingOf(drops!)).toMatchObject({ rows: [{ via: 'shift_id', holds: 'from_member', gives: null }] });
    expect(isMoveEffect(swap!)).toBe(false);
    expect(isMoveEffect({ on: { to: 'x' }, via: 'a_id', set: { state: 'y' } })).toBe(true);
  });

  it('needs the release that runs it', () => {
    expect(installFloorWords(rota()).map((one) => [one.word, one.path])).toEqual(expect.arrayContaining([
      ['states.exchange', 'requiredSchema.tables.2.states.effects.0.exchange'],
      ['states.hand', 'requiredSchema.tables.2.states.effects.1.hand'],
    ]));
    expect(WORD_FLOORS['states.exchange']).toBe(EXCHANGE_FLOOR);
    expect(WORD_FLOORS['states.hand']).toBe(EXCHANGE_FLOOR);
    expect(said((doc) => void ((doc['compatibility'] as Doc)['minAdminiumVersion'] = '0.4.16'))).toContain(EXCHANGE_FLOOR);
  });

  it('names a mistake where it is', () => {
    const parsed = statesSchema.safeParse({ column: 'state', initial: 'asked', moves: {}, effects: [{ on: { to: 'approved' }, exchange: { column: 'member_id', between: [{ via: 'shift_id', holds: 'from_member' }] } }] });
    expect(parsed.success).toBe(false);
    expect(parsed.error!.issues[0]!.path.slice(0, 4)).toEqual(['effects', 0, 'exchange', 'between']);
    expect(said((doc) => void (take(doc)['gives'] = null))).toContain('nothing would change');
    expect(said((doc) => void (effects(doc)[1]!['via'] = 'shift_id'))).toContain('requiredSchema');
  });

  it('refuses links that are not two rows of one other table', () => {
    expect(said((doc) => void (exchange(doc).between[1]!.via = 'shift_id'))).toContain('it needs two links');
    expect(said((doc) => void (exchange(doc).between[1]!.via = 'to_member'))).toContain('between two rows of one table');
    expect(said((doc) => void (exchange(doc).between[1]!.via = 'kind'))).toContain('kind');
    expect(said((doc) => void (exchange(doc).between[1]!.holds = 'from_member'))).toContain('nothing would be exchanged');
    expect(said((doc) => {
      (table(doc, 'requests')['columns'] as Doc[]).push(link('earlier_id', 'requests'));
      take(doc)['via'] = 'earlier_id';
    })).toContain('the rows are of another table');
  });

  it('refuses a column that cannot be handed over', () => {
    expect(said((doc) => void (exchange(doc).column = 'nobody'))).toContain('"shifts" has no column "nobody"');
    expect(said((doc) => void (exchange(doc).column = 'id'))).toContain('is the key');
    expect(said((doc) => void (exchange(doc).column = 'state'))).toContain('a state is moved with "set"');
    expect(said((doc) => void (exchange(doc).column = 'note'))).toContain('does not hold what "shifts.note" holds');
    expect(said((doc) => void (take(doc)['gives'] = 'shift_id'))).toContain('does not hold what "shifts.member_id" holds');
    expect(said((doc) => void (take(doc)['gives'] = 'nobody'))).toContain('"requests" has no column "nobody"');
    expect(said((doc) => void delete column(doc, 'shifts', 'member_id')['nullable'])).toContain('is never empty');
    expect(said((doc) => void (table(doc, 'shifts')['unique'] = [['member_id', 'day']]))).toContain('part of a unique key');
    expect(said((doc) => {
      (table(doc, 'members')['columns'] as Doc[]).push(link('usual_id', 'members'));
      (table(doc, 'shifts')['columns'] as Doc[]).push(link('stand_in', 'members', { rules: { copy: { via: 'member_id', from: 'usual_id', mode: 'always' } } }));
      exchange(doc).column = 'stand_in';
    })).toContain('"shifts.stand_in" is written by another rule already');
  });

  it('refuses states and moves the rows do not have', () => {
    expect(said((doc) => void (exchange(doc).while = ['gone']))).toContain('"gone" is not a value of "shifts.state"');
    expect(said((doc) => void (take(doc)['set'] = { state: 'gone' }))).toContain('no move of "shifts" goes to "gone"');
    expect(said((doc) => void (take(doc)['set'] = { note: 'assigned' }))).toContain('"shifts" moves by "state"');
    expect(said((doc) => void delete table(doc, 'shifts')['states'])).toContain('"shifts" declares no states');
    expect(said((doc) => void ((effects(doc)[0]!['on'] as Doc)['to'] = 'asked'))).toContain('no listed move goes to "asked"');
    expect(said((doc) => void ((effects(doc)[0]!['where'] as Doc[])[0]!['eq'] = 'gift'))).toContain('"gift" is not a value');
  });

  it('refuses two effects over one row that do not say which they are for', () => {
    expect(said((doc) => void delete effects(doc)[1]!['where'])).toContain('another effect already changes a row this one changes');
    expect(said((doc) => void effects(doc).push({ on: { to: 'approved' }, via: 'shift_id', set: { state: 'done' } }))).toContain('another effect already changes a row this one changes');
  });

  it('refuses rows that cannot be changed inside another write', () => {
    // A chain: the shifts watch the very column that is handed over.
    expect(said((doc) => {
      (table(doc, 'members')['columns'] as Doc[]).push({ ref: 'state', type: 'enum', enum: ['free', 'busy'], default: 'free' });
      table(doc, 'members')['states'] = { column: 'state', initial: 'free', moves: { free: ['busy'], busy: ['free'] } };
      (table(doc, 'shifts')['states'] as Doc)['effects'] = [{ on: { change: 'member_id' }, new: { set: { state: 'busy' } } }];
    })).toContain('never a chain');
    expect(said((doc) => {
      table(doc, 'shifts')['private'] = true;
      (table(doc, 'shifts')['columns'] as Doc[]).push({ ref: 'who', type: 'text', maxLength: 64, nullable: true, format: 'user-id' });
      table(doc, 'shifts')['belongs'] = [{ column: 'who' }];
    })).toContain('hands nothing over to its rows');
  });

  it('refuses rows that are changed through their own page', () => {
    const doc = deskManifest({
      floor: EXCHANGE_FLOOR,
      tables: [
        ...deskTables(),
        {
          ref: 'turns',
          columns: [id, link('ticket_id', 'tickets'), { ref: 'title', type: 'text', maxLength: 80, nullable: true }, { ref: 'state', type: 'enum', enum: ['asked', 'approved'], default: 'asked' }],
          states: { column: 'state', initial: 'asked', moves: { asked: ['approved'] }, effects: [{ on: { to: 'approved' }, hand: { via: 'ticket_id', column: 'subject', holds: null, gives: 'title' } }] },
        },
      ],
    });
    expect(issuesOf(doc).join('\n')).toContain('are changed through their own page');
  });

  it('takes a table whose rows take somebody for a time, unlike an effect that only moves', () => {
    const edit = (doc: Doc) => {
      table(doc, 'shifts')['occupies'] = { resource: 'member_id', day: 'day' };
    };
    expect(said(edit)).toBe('');
    expect(said((doc) => {
      edit(doc);
      effects(doc).splice(0, 3, { on: { to: 'approved' }, via: 'shift_id', set: { state: 'done' } });
    })).toContain('its lock cannot be taken');
  });
});

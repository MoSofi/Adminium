// SPDX-License-Identifier: MIT
/** The words `special`, `health` and a listing's `near`: what they take, and everything of a manifest that would carry a special row out, refused where it is written. */
import { describe, expect, it } from 'vitest';

import { tableIndex } from '../src/refs.js';
import { installFloorWords, sampleBundleIssues, sampleSectionIssues, specialIssues, SPECIAL_FLOOR, validateManifest, WORD_FLOORS } from '../src/index.js';
import { healthFormsAddOn, studioManifest } from './health-fixture.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a manifest edited freely

const said = (doc: unknown): string[] => {
  const read = validateManifest(doc);
  return read.ok ? [] : read.issues.map((issue) => `${String(issue.path)}: ${issue.message}`);
};
const changed = (edit: (doc: Doc) => void, base: Doc = studioManifest() as Doc): string => {
  const doc = structuredClone(base);
  edit(doc);
  return said(doc).join('\n');
};
const tableOf = (doc: Doc, ref: string): Doc => doc['requiredSchema'].tables.find((table: Doc) => table['ref'] === ref);
const columnOf = (doc: Doc, table: string, ref: string): Doc => tableOf(doc, table)['columns'].find((column: Doc) => column['ref'] === ref);

describe('a special table', () => {
  it('is taken as a studio and a forms add-on write it', () => {
    expect(said(studioManifest())).toEqual([]);
    expect(said(healthFormsAddOn())).toEqual([]);
  });

  it('is read by nobody who may open it to themself', () => {
    const bookings = (limit: Doc | undefined, more: (doc: Doc) => void = () => undefined): string =>
      changed((doc) => {
        const role = doc['roles'].find((one: Doc) => one['key'] === 'instructor');
        if (limit === undefined) delete role.limits.bookings;
        else role.limits.bookings = { rows: { read: { reach: 'own' }, update: { reach: 'own' } }, ...limit };
        more(doc);
      });
    const opens = 'may itself set it to "booked" on a row that does not';
    expect(bookings({ writable: ['state'] })).toContain(opens);
    expect(bookings({ writable: ['state'], writableValues: { state: ['attended', 'booked'] } })).toContain(opens);
    expect(bookings(undefined)).toContain(opens);
    // By another role it is a copy of, too.
    expect(bookings({ writable: ['state'] }, (doc) => doc['roles'].push({ key: 'stand-in', name: 'Stand-in', cloneFrom: 'instructor' }))).toContain('"stand-in" reads "health_consents"');
    // Not the column, not that value, or only a row that counts already.
    expect(bookings({ writable: ['starts_at'] })).not.toContain(opens);
    expect(bookings({ writable: ['state'], writableValues: { state: ['attended', 'no_show'] } })).not.toContain(opens);
    expect(bookings({ writable: ['state'], writableFrom: { state: ['booked'] } })).not.toContain(opens);
    // The table's own states: no move back, or not for this role.
    const states = (back: unknown[]) => (doc: Doc) => (tableOf(doc, 'bookings')['states'] = { column: 'state', initial: 'booked', moves: { booked: ['attended', 'cancelled'], cancelled: back } });
    expect(bookings({ writable: ['state'] }, states([]))).not.toContain(opens);
    expect(bookings({ writable: ['state'] }, states([{ to: 'booked', roles: ['manager'] }]))).not.toContain(opens);
    expect(bookings({ writable: ['state'] }, states(['booked']))).toContain(opens);
    expect(bookings({ writable: ['state'] }, states([{ to: 'booked', roles: ['instructor'] }]))).toContain(opens);
    // Whoever does not read it writes what they like: the manager of this studio.
    expect(said(studioManifest())).toEqual([]);
  });

  it('needs the release that keeps one', () => {
    const words = installFloorWords(studioManifest()).map((one) => one.word);
    expect(words).toEqual(expect.arrayContaining(['table.special', 'health', 'belongs.near']));
    expect(installFloorWords(healthFormsAddOn()).map((one) => one.word)).toEqual(expect.arrayContaining(['table.special', 'addOn.forms.health']));
    for (const word of ['table.special', 'health', 'belongs.near', 'addOn.forms.health'] as const) expect(WORD_FLOORS[word]).toBe(SPECIAL_FLOOR);
    expect(changed((doc) => (doc['compatibility'].minAdminiumVersion = '0.4.4'))).toContain(SPECIAL_FLOOR);
  });

  it('brings its log and its named access: neither is written beside it', () => {
    for (const [key, value] of [['readLog', { subject: 'person_id' }], ['access', 'named'], ['private', true]] as const) {
      expect(changed((doc) => (tableOf(doc, 'health_consents')[key] = value)), key).toContain(`leave "${key}" out`);
    }
  });

  it('takes no word that would act on its rows, one it has never heard of included', () => {
    for (const [key, value] of [
      ['keyField', 'consent_version'],
      ['removal', { history: true }],
      ['expiryNotice', { column: 'confirmed_at', days: 3 }],
      ['states', { column: 'consent_version', initial: 'a', moves: { a: [] } }],
    ] as const) {
      expect(changed((doc) => (tableOf(doc, 'health_consents')[key] = value)), key).toContain(`it takes no "${key}"`);
    }
    expect(changed((doc) => (columnOf(doc, 'health_consents', 'consent_version')['rules'] = { formula: { add: [1, 1] } }))).toContain('takes no "formula"');
    expect(changed((doc) => (columnOf(doc, 'health_consents', 'confirmed_at')['rules'] = { stamp: { set: 'now', on: 'create' } }))).toContain('takes no "stamp"');
  });

  it('is linked to by no table, and no value of another table comes from it', () => {
    expect(changed((doc) => tableOf(doc, 'bookings')['columns'].push({ ref: 'consent_id', type: 'fk', references: 'health_consents', nullable: true }))).toContain('no other table links to it');
    expect(
      changed((doc) => tableOf(doc, 'people')['columns'].push({ ref: 'shares_health', type: 'int', default: 0, rules: { rollup: { from: 'health_consents', via: 'person_id', count: true } } })),
    ).toContain('no value of "people" is taken or counted from it');
    expect(changed((doc) => (tableOf(doc, 'people')['belongs'] = [{ through: { table: 'health_consents', link: 'person_id', user: 'given_by_id', person: 'name' } }]))).toContain('"belongs" of "people" does not name it');
  });

  it('is named by no other block of the manifest, whichever it is', () => {
    const blocks: Doc = {
      publicAccess: { table: 'health_consents', methods: ['GET'], level: 'verified', claimedBy: { table: 'people', column: 'person_id' }, select: ['id'] },
      automations: { key: 'told', trigger: { kind: 'record.created', table: 'health_consents' } },
      documents: { key: 'letter', table: 'health_consents' },
      pages: { ref: 'studio-consents', template: 'page-records', source: { table: '@health_consents' } },
      widgets: { key: 'count', table: 'health_consents' },
      outbox: { table: 'health_consents' },
      somethingNew: { of: ['health_consents'] },
    };
    // Judged on the document as it stands, a block of any shape: a word added to Adminium later is refused until somebody has thought about it.
    for (const [block, value] of Object.entries(blocks)) {
      const doc = studioManifest() as Doc;
      doc[block] = Array.isArray(doc[block]) ? [...doc[block], value] : [value];
      const tables = doc['requiredSchema'].tables;
      expect(specialIssues(doc, tables, doc['roles'], tableIndex(tables)).map((issue) => issue.message).join('\n'), block).toContain(`so no ${block} entry names it`);
    }
  });

  it('is read by a role as its own rows, deleted so, and nothing else', () => {
    const role = (doc: Doc) => doc['roles'][2] as Doc;
    for (const action of ['create', 'update', 'export', 'import', '*']) {
      expect(changed((doc) => role(doc)['permissions'].push(`table:@health_consents:${action}`)), action).toContain('a special table is read, and its rows deleted, and no more');
    }
    expect(changed((doc) => delete role(doc)['limits'].health_consents)).toContain('reaches rows of "health_consents" that are not its own');
    expect(changed((doc) => (role(doc)['limits'].health_consents = { rows: { read: { reach: 'team' } } }))).toContain('that are not its own');
    expect(changed((doc) => doc['roles'][0].permissions.push('table:@health_consents:read'))).toContain('"manager" reaches rows');
  });

  it("is reached by people named outright, never by everybody another table's row is ever given to", () => {
    expect(changed((doc) => (tableOf(doc, 'health_consents')['belongs'] = [{ through: { table: 'bookings', link: 'person_id', on: 'person_id', via: 'session_id' } }]))).toContain('whoever reads a special row is named outright');
    expect(changed((doc) => (tableOf(doc, 'health_consents')['belongs'] = [{ via: 'person_id' }]))).toContain('whoever reads a special row is named outright');
  });

  it('on an add-on, is given to an app to read and no more', () => {
    expect(changed((doc) => (tableOf(doc, 'health_answers')['appGrants'] = { actions: ['read', 'delete'] }), healthFormsAddOn() as Doc)).toContain("an app's role may only read it");
    expect(changed((doc) => doc['roles'][0].permissions.push('table:@health_answers:read'), healthFormsAddOn() as Doc)).toContain('"marketer" reaches rows');
    expect(changed((doc) => doc['roles'][0].permissions.push('table:@health_answers:export'), healthFormsAddOn() as Doc)).toContain('may not export');
  });
});

describe('a sample', () => {
  it('holds no row of a special table, the app’s own or the add-on’s', () => {
    const read = validateManifest(studioManifest());
    if (!read.ok || read.manifest.kind !== 'app') throw new Error('the studio is an app');
    const row = { '@label': 'c1', consent_version: 1 };
    expect(sampleBundleIssues({ app: 'studio', tables: [{ ref: 'health_consents', rows: [row] }] } as never, read.manifest).map((issue) => issue.message).join('\n')).toContain('a sample holds no row of it');
    const forms = validateManifest(healthFormsAddOn());
    if (!forms.ok || forms.manifest.kind !== 'add-on') throw new Error('forms is an add-on');
    expect(sampleSectionIssues({ app: 'studio', addOn: 'forms', tables: [{ ref: 'health_answers', rows: [{ language: 'en-US' }] }] } as never, read.manifest, forms.manifest).map((issue) => issue.message).join('\n')).toContain('a sample holds no row of it');
  });
});

describe('a proof', () => {
  const proof = (doc: Doc) => tableOf(doc, 'proof_files')['special'].proof as Doc;
  it('is one file for one row, by a person that row names, gone when it closes', () => {
    expect(changed((doc) => (proof(doc)['file'] = 'person_id'))).toContain('is no file column');
    expect(changed((doc) => delete columnOf(doc, 'proof_files', 'file')['rules'].file.upload)).toContain('takes no file from outside');
    expect(changed((doc) => delete columnOf(doc, 'proof_files', 'request_id')['unique'])).toContain('one file a row');
    expect(changed((doc) => (proof(doc)['person'] = ['ref']))).toContain('is not a link to a person');
    expect(changed((doc) => (proof(doc)['open'] = { column: 'state', in: ['open', 'decided'] }))).toContain('a file would never be deleted');
    expect(changed((doc) => (proof(doc)['open'] = { column: 'state', in: ['waiting'] }))).toContain('is not a value of');
    expect(changed((doc) => (proof(doc)['from'] = 'ref'))).toContain('a timestamptz column');
    expect(changed((doc) => tableOf(doc, 'proof_files')['columns'].push({ ref: 'note', type: 'text', maxLength: 20 }))).toContain('never fills "note"');
  });
});

describe('health', () => {
  it('names a special table of consents, one row a person, with what Adminium writes in it', () => {
    expect(changed((doc) => delete tableOf(doc, 'health_consents')['special'])).toContain('make it special');
    expect(changed((doc) => delete columnOf(doc, 'health_consents', 'person_id')['unique'])).toContain('one row a person');
    expect(changed((doc) => delete columnOf(doc, 'health_consents', 'answer_id')['rules'])).toContain('rules.addOnLink into "forms"');
    expect(changed((doc) => delete columnOf(doc, 'health_consents', 'given_by_id')['nullable'])).toContain('a nullable link to the same people');
    expect(changed((doc) => (doc['addOns'].suggests = []))).toContain('is not an add-on this manifest names');
  });

  it('says how old somebody is, and what holds their answers', () => {
    expect(changed((doc) => (doc['health'].age.born = 'name'))).toContain('is not a date column');
    expect(changed((doc) => (doc['health'].age.own = { table: 'settings', column: 'nothing' }))).toContain('is not a whole-number setting');
    expect(changed((doc) => (doc['health'].kept.by[0] = { table: 'memberships', person: 'person_id', open: { column: 'status', in: ['gone'] }, ended: 'ended_at' }))).toContain('"gone" is not a value');
    expect(changed((doc) => (doc['health'].kept.by[0] = { table: 'memberships', person: 'person_id' }))).not.toBe('');
    expect(changed((doc) => (doc['health'].page = '/me/health'))).toContain('does not say it is about health');
    expect(changed((doc) => (doc['health'].kept.by[2].until = 'person_id'))).toContain('a date or timestamptz column');
    expect(changed((doc) => (doc['health'].kept.by[1].until.via = 'valid_days'))).toContain('is not a link');
    expect(changed((doc) => (doc['health'].kept.by[1].until.from = 'id'))).toContain('is not a date or timestamptz column');
    expect(changed((doc) => (doc['health'].kept.by[1].until.days = 'person_id'))).toContain('is not a whole number of days');
    expect(changed((doc) => delete doc['health'].kept.by[0].open)).not.toBe('');
    expect(changed((doc) => (doc['health'].kept.months = 24))).not.toBe('');
  });

  it('is kept by a forms add-on in a special table of its own, one row a person and app', () => {
    const base = healthFormsAddOn() as Doc;
    expect(changed((doc) => delete tableOf(doc, 'health_answers')['special'], base)).toContain('make it special');
    expect(changed((doc) => delete tableOf(doc, 'health_answers')['unique'], base)).toContain('one row a person and app');
    expect(changed((doc) => (doc['addOn'].forms.health = 'answers'), base)).toContain('each part of forms is a table of its own');
    expect(changed((doc) => (tableOf(doc, 'answers')['special'] = { subject: 'form_id' }), base)).toContain('only the health answers are special');
  });
});

describe('a listing counted near a moment', () => {
  it('names a moment of the listing, a few days either side', () => {
    const near = (doc: Doc) => tableOf(doc, 'health_consents')['belongs'][0].through as Doc;
    expect(changed((doc) => (near(doc)['near'] = { column: 'state', daysBefore: 1, daysAfter: 0 }))).toContain('is not a moment');
    expect(changed((doc) => (near(doc)['near'] = { column: 'nothing', daysBefore: 1, daysAfter: 0 }))).toContain('has no column "nothing"');
    expect(changed((doc) => (near(doc)['near'] = { column: 'starts_at', daysBefore: -1, daysAfter: 0 }))).not.toBe('');
  });
});

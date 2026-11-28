// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT THIS APP RECORDS, through the whole server: who may read the statement
 * (the install's people, screens-only included, its record keeping and the top
 * administrator, nobody else), what it says (each class with the period in
 * force, each table with the roles that read it now, the server's own stores
 * as the sweep keeps them, the sentences that are always true), that a grant
 * or a period changed shows at the next read, that it carries no row of the
 * app and says nothing of a hold, and its words in each language. On every
 * source engine, and with the meta store on every meta engine.
 */
import { createServerI18n } from '@adminium/i18n/server';
import { LOCALES } from '@adminium/i18n';
import { WORD_FLOORS } from '@adminium/manifest';
import { overridesRepo, rolesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { allowedForScreensOnly } from '../src/apps/screens-only.js';
import { STATEMENT_WORDS } from '../src/privacy/records-statement.js';
import { ROW_COVERAGE } from '../src/rbac/row-coverage-table.js';
import { leaveAppManifest, leaveWorld, type LeaveWorld } from './leave-world.helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { LEGS, said, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const URL = '/api/v1/apps/staffapp/records-statement';
const SECRET_NAME = 'Zanzibar Quill';
const SECRET_TITLE = 'Diagnosis Ninety-Seven';
const SECRET_DAY = '2021-03-17';

const manifest = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'staffapp',
  name: 'Staff',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'Staff.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['app.recordClasses'] },
  requiredSchema: {
    prefixed: true,
    tables: [
      {
        ref: 'people',
        keyField: 'name',
        label: { 'en-US': 'Person' },
        labelPlural: { 'en-US': 'People', 'de-DE': 'Personen' },
        columns: [id, { ref: 'name', type: 'text', maxLength: 80, nullable: true }, { ref: 'left_on', type: 'date', nullable: true, label: { 'en-US': 'Leaving day', 'de-DE': 'Austrittstag', 'ar-EG': 'يوم المغادرة' } }],
      },
      {
        ref: 'letters',
        keyField: 'title',
        access: 'named',
        readLog: { subject: 'person_id' },
        label: { 'en-US': 'Letter' },
        labelPlural: { 'en-US': 'Letters', 'de-DE': 'Briefe' },
        columns: [
          id,
          { ref: 'person_id', type: 'fk', references: 'people', nullable: false },
          { ref: 'title', type: 'text', maxLength: 80, nullable: true },
          { ref: 'on_day', type: 'date', nullable: true, label: { 'en-US': 'the letter\'s date', 'de-DE': 'dem Briefdatum' } },
        ],
      },
      {
        // German and Arabic for one label and not the other, the plural in English only.
        ref: 'slips',
        label: { 'en-US': 'Slip', 'de-DE': 'Zettel', 'ar-EG': 'قسيمة' },
        labelPlural: { 'en-US': 'Slips' },
        columns: [
          id,
          { ref: 'person_id', type: 'fk', references: 'people', nullable: false },
          { ref: 'memo', type: 'text', maxLength: 80, nullable: true, label: { 'en-US': 'Memo' } },
          { ref: 'scribble', type: 'text', maxLength: 80, nullable: true, label: { 'en-US': 'Scribble', 'de-DE': 'Notiz', 'ar-EG': 'ملاحظة' } },
        ],
      },
    ],
  },
  recordClasses: [
    {
      key: 'letters',
      label: { 'en-US': 'Letters', 'de-DE': 'Briefe' },
      what: { 'en-US': 'Letters HR wrote to you' },
      tables: ['letters'],
      person: { letters: 'person_id' },
      keep: { n: 2, unit: 'years', from: ['on_day'] },
      then: 'delete',
      law: 'contract',
    },
    {
      key: 'slips',
      label: { 'en-US': 'Slips' },
      tables: ['slips'],
      person: { slips: 'person_id' },
      keep: { n: 1, unit: 'years', from: ['person_id', 'left_on'] },
      then: 'empty',
      empties: ['memo', 'scribble'],
    },
  ],
  roles: [
    { key: 'clerk', name: 'Clerk', screensOnly: true, permissions: ['table:@people:read', 'table:@letters:read', 'table:@letters:create', 'page:@staff-people:view'] },
    { key: 'other', name: 'Other', permissions: ['table:@people:read', 'page:@staff-people:view'] },
  ],
  pages: [{ ref: 'staff-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

interface Statement {
  app: string;
  name: string;
  locale: string;
  classes: { key: string; label: string; what: string | null; keep: { n: number; unit: string }; changed: boolean; then: string; law: string | null; words: { keep: string; then: string; law: string | null } }[];
  tables: { ref: string; label: string; class: string | null; named: boolean; logged: boolean; readers: { role: string; name: string; rows: string; columns: string }[]; words: { readers: string; keep: string; notes: string[] } }[];
  server: { key: string; keep: { n: number; unit: string }; untilRead: boolean; floor: boolean; readers: { role: string }[]; words: { what: string; keep: string; readers: string } }[];
  always: { key: string; text: string }[];
}
const dataOf = <T>(res: Reply): T => (res.json() as { data: T }).data;
const statementOf = (res: Reply): Statement => {
  expect(said(res), res.body).toBe('ok');
  return dataOf<Statement>(res);
};
/** The statement without the moment it was made: two reads of the same state are then the same. */
const withoutAt = (body: string): string => body.replace(/"at":\d+/, '"at":0');

describe('the statement route', () => {
  it('is open to a screens-only person of that app alone', () => {
    const route = '/api/v1/apps/:key/records-statement';
    expect(allowedForScreensOnly('GET', route, { key: 'staffapp' }, new Set(), ['staffapp'])).toBe(true);
    expect(allowedForScreensOnly('GET', route, { key: 'staffapp~kiln' }, new Set(), ['staffapp'])).toBe(true);
    expect(allowedForScreensOnly('GET', route, { key: 'shop' }, new Set(), ['staffapp'])).toBe(false);
    expect(allowedForScreensOnly('POST', route, { key: 'staffapp' }, new Set(), ['staffapp'])).toBe(false);
  });

  it('reads no row, by its own mark', () => {
    expect(ROW_COVERAGE['GET /api/v1/apps/:key/records-statement']?.kind).toBe('none');
  });

  it.each(LOCALES.map((one) => one.id))('has every word in %s', async (locale) => {
    const { t } = await createServerI18n({ locale });
    for (const key of STATEMENT_WORDS) {
      const text = t(`dataio:recordsStatement.${key}`, { count: 3, period: 'P', column: 'C', columns: 'C', role: 'R', limits: 'L' });
      expect(text, key).not.toContain('recordsStatement');
      expect(text.length, key).toBeGreaterThan(0);
    }
  });
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`What this app records [${dialect}]`, () => {
    let s: WholeServer;

    beforeAll(async () => {
      s = await wholeServer(dialect, manifest(), { people: { kim: [], rita: ['clerk'], olga: ['other'], zed: [] } });
      const keeper = await rolesRepo(s.meta).findBySlug('record-keeper');
      await rolesRepo(s.meta).assignToUser(s.ids['kim']!, keeper!.id);
      const person = await s.make('owner', 'people', { name: SECRET_NAME });
      expect(said(person), person.body).toBe('ok');
      const letter = await s.make('rita', 'letters', { person_id: Number(dataOf<{ id: unknown }>(person).id), title: SECRET_TITLE, on_day: SECRET_DAY });
      expect(said(letter), letter.body).toBe('ok');
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('answers a signed-out caller 401', async () => {
      expect((await s.app.inject({ method: 'GET', url: URL })).statusCode).toBe(401);
    });

    it('opens to the app\'s people, screens-only included, to record keeping and the owner, and to nobody else', async () => {
      for (const who of ['rita', 'olga', 'kim', 'owner']) expect(said(await s.get(who, URL)), who).toBe('ok');
      expect(said(await s.get('zed', URL))).toBe('403 FORBIDDEN');
      // An app that is not there tells a stranger nothing more than one that is.
      expect(said(await s.get('zed', '/api/v1/apps/nothere/records-statement'))).toBe('403 FORBIDDEN');
      // The clerk is screens-only: shut out of the dashboard, let in here.
      expect(said(await s.get('rita', '/api/v1/roles'))).toBe('403 APP_SCREENS_ONLY');
    });

    it('says each class with its period, what then, and the law', async () => {
      const data = statementOf(await s.get('rita', URL));
      expect(data).toMatchObject({ app: 'staffapp', name: 'Staff', locale: 'en-US' });
      expect(data.classes.map((one) => one.key)).toEqual(['letters', 'slips']);
      expect(data.classes[0]).toEqual(
        {
          key: 'letters',
          label: 'Letters',
          what: 'Letters HR wrote to you',
          tables: ['letters'],
          keep: { n: 2, unit: 'years' },
          changed: false,
          then: 'delete',
          law: 'contract',
          words: { keep: '2 years from the letter\'s date', then: 'Then deleted', law: 'Contract law keeps these: erasing someone leaves them until the period ends.' },
        },
      );
      expect(data.classes[1]!.words).toEqual({ keep: '1 year from Leaving day', then: 'Then Memo and Scribble are emptied, and the rest stays', law: null });
    });

    it('names who reads each table now: a named table only by the role naming it, and each open logged', async () => {
      const data = statementOf(await s.get('olga', URL));
      const letters = data.tables.find((one) => one.ref === 'letters')!;
      expect(letters).toMatchObject({ label: 'Letters', class: 'letters', named: true, logged: true });
      expect(letters.readers).toEqual([{ role: 'staffapp-clerk', name: 'Clerk', rows: 'all', columns: 'all' }]);
      expect(letters.words).toEqual({
        readers: 'Clerk',
        keep: '2 years from the letter\'s date',
        notes: ['Only a role that names this table can read it.', 'Every time someone opens one, it is written to the read log.'],
      });
      const people = data.tables.find((one) => one.ref === 'people')!;
      expect(people).toMatchObject({ label: 'People', class: null, named: false, logged: false, words: { keep: 'Until someone deletes it', notes: [] } });
      expect(people.readers.map((one) => one.role)).toEqual(expect.arrayContaining(['staffapp-clerk', 'staffapp-other']));
      // The top administrator is a sentence, never a reader.
      expect(data.tables.flatMap((one) => one.readers).some((one) => one.role === 'super-admin')).toBe(false);
    });

    it('says the server\'s own stores as the sweep keeps them, and the sentences that are always true', async () => {
      const data = statementOf(await s.get('rita', URL));
      const store = (key: string) => data.server.find((one) => one.key === key)!;
      expect(data.server.map((one) => one.key)).toEqual(['activity-log', 'read-log', 'sign-ins', 'notifications', 'sessions', 'exports']);
      // A read-logged table holds the activity log to a year, whatever its setting.
      expect(store('activity-log')).toMatchObject({ keep: { n: 365, unit: 'days' }, floor: true });
      expect(store('read-log')).toMatchObject({ keep: { n: 730, unit: 'days' }, floor: true });
      expect(store('read-log').readers.map((one) => one.role)).toContain('record-keeper');
      expect(store('sign-ins').keep).toEqual({ n: 30, unit: 'days' });
      expect(store('notifications')).toMatchObject({ untilRead: true, words: { keep: 'Kept until read, then for 90 days', readers: 'You' } });
      expect(store('sessions').keep.unit).toBe('hours');
      expect(data.always.map((one) => one.key)).toEqual(['top-administrator', 'outside-the-log', 'holds', 'exports-name-no-row']);
      expect(data.always[0]!.text).toContain('can technically open everything');
    });

    it('shows a grant and a period changed at the very next read', async () => {
      const other = (await rolesRepo(s.meta).findBySlug('staffapp-other'))!;
      const held = (await s.get('owner', `/api/v1/roles/${other.id}/permissions`)).json() as { grants: string[] };
      const grant = `table:${s.connectionId}:${s.t('letters')}:read`;
      const put = await s.send('owner', 'PUT', `/api/v1/roles/${other.id}/permissions`, { grants: [...held.grants, grant] });
      expect(said(put), put.body).toBe('ok');
      const period = await s.send('owner', 'PUT', '/api/v1/privacy/records/classes/staffapp/letters', { keep: { n: 6, unit: 'years' }, reason: 'A claim window' });
      expect(said(period), period.body).toBe('ok');
      try {
        const data = statementOf(await s.get('rita', URL));
        expect(data.tables.find((one) => one.ref === 'letters')!.readers.map((one) => one.role)).toEqual(['staffapp-clerk', 'staffapp-other']);
        expect(data.classes[0]).toMatchObject({ keep: { n: 6, unit: 'years' }, changed: true, words: { keep: '6 years from the letter\'s date' } });
      } finally {
        expect(said(await s.send('owner', 'PUT', `/api/v1/roles/${other.id}/permissions`, { grants: held.grants }))).toBe('ok');
        expect(said(await s.send('owner', 'PUT', '/api/v1/privacy/records/classes/staffapp/letters', { keep: null, reason: 'Back' }))).toBe('ok');
      }
      expect(statementOf(await s.get('rita', URL)).tables.find((one) => one.ref === 'letters')!.readers.map((one) => one.role)).toEqual(['staffapp-clerk']);
    });

    it('carries no row of the app, and says nothing of a hold', async () => {
      const before = await s.get('kim', URL);
      expect(said(before)).toBe('ok');
      for (const value of [SECRET_NAME, SECRET_TITLE, SECRET_DAY, 'Zanzibar', 'Ninety']) expect(before.body).not.toContain(value);
      const people = await s.rows(`SELECT id FROM ${s.t('people').split('.').pop()!}`);
      const hold = await s.send('kim', 'POST', '/api/v1/privacy/records/holds', { person: { connectionId: s.connectionId, table: s.t('people'), key: String(people[0]!['id']) }, reason: 'A claim' });
      expect(hold.statusCode, hold.body).toBe(201);
      try {
        const after = await s.get('kim', URL);
        expect(withoutAt(after.body)).toBe(withoutAt(before.body));
      } finally {
        await s.send('kim', 'POST', `/api/v1/privacy/records/holds/${(hold.json() as { data: { id: string } }).data.id}/lift`);
      }
    });

    it('speaks the language asked for, and the manifest\'s own words in it', async () => {
      const german = statementOf(await s.get('rita', `${URL}?locale=de-DE`));
      expect(german).toMatchObject({ locale: 'de-DE', name: 'Staff' });
      expect(german.classes[0]).toMatchObject({ label: 'Briefe', words: { keep: '2 Jahre ab dem Briefdatum', then: 'Danach gelöscht' } });
      expect(german.tables.find((one) => one.ref === 'people')!.label).toBe('Personen');
      // The engine's German says Sie, never du.
      expect(german.server.find((one) => one.key === 'notifications')!.words).toMatchObject({ what: 'Hinweise an Sie, und wann Sie sie gelesen haben', readers: 'Sie' });
      expect(german.server.find((one) => one.key === 'sessions')!.words).toMatchObject({ what: 'Ihre angemeldeten Sitzungen', keep: expect.stringMatching(/^Bis Sie sich abmelden, höchstens /) });
      const arabic = statementOf(await s.get('rita', `${URL}?locale=ar`));
      expect(arabic.locale).toBe('ar-EG');
      expect(arabic.classes[0]!.words.keep).toContain('سنتان');
      expect(arabic.server.find((one) => one.key === 'notifications')!.words.keep).toContain('٩٠ يومًا');
    });

    it('says each label in the language asked for wherever it has one, and in English only where it has none', async () => {
      const german = statementOf(await s.get('rita', `${URL}?locale=de-DE`));
      // Through a link to another table, and the columns it empties: the German where there is one, the English where not.
      expect(german.classes[1]!.words).toEqual({ keep: '1 Jahr ab Austrittstag', then: 'Danach werden Memo und Notiz geleert, der Rest bleibt', law: null });
      // A German label beats an English-only plural.
      expect(german.tables.find((one) => one.ref === 'slips')!.label).toBe('Zettel');
      // A label with no German says its English, and the grammar round it stays German.
      expect(german.tables.find((one) => one.ref === 'letters')!.label).toBe('Briefe');
      const arabic = statementOf(await s.get('rita', `${URL}?locale=ar-EG`));
      const { t } = await createServerI18n({ locale: 'ar_EG' });
      expect(arabic.classes[1]!.words.keep).toBe(`${t('dataio:recordsStatement.period.years', { count: 1 })} من يوم المغادرة`);
      expect(arabic.classes[1]!.words.then).toBe('ثم تُفرَّغ Memo وملاحظة ويبقى الباقي');
      expect(arabic.tables.find((one) => one.ref === 'slips')!.label).toBe('قسيمة');
      // Letters has no Arabic: its English plural, inside the Arabic sentence.
      expect(arabic.tables.find((one) => one.ref === 'letters')!.label).toBe('Letters');
      expect(arabic.classes[0]!.words.keep).toContain('the letter\'s date');
    });

    it('says the owner\'s rename in the reader\'s language, as every screen does, and the app\'s where the rename has none', async () => {
      const made = await overridesRepo(s.meta).create({ connectionId: s.connectionId, op: 'column.label', tableName: s.t('slips'), columnName: 'memo', value: { label: { en_US: 'Remark', de_DE: 'Bemerkung' } }, origin: 'user' });
      const plain = await overridesRepo(s.meta).create({ connectionId: s.connectionId, op: 'column.label', tableName: s.t('slips'), columnName: 'scribble', value: { label: 'Jotting' }, origin: 'user' });
      try {
        expect(statementOf(await s.get('rita', URL)).classes[1]!.words.then).toBe('Then Remark and Jotting are emptied, and the rest stays');
        // The owner's German rename; their one-language rename has no German, so the app's German stands.
        expect(statementOf(await s.get('rita', `${URL}?locale=de-DE`)).classes[1]!.words.then).toBe('Danach werden Bemerkung und Notiz geleert, der Rest bleibt');
        // No Arabic in the owner's rename either: its English, as the reader's screens show it.
        expect(statementOf(await s.get('rita', `${URL}?locale=ar-EG`)).classes[1]!.words.then).toBe('ثم تُفرَّغ Remark وملاحظة ويبقى الباقي');
      } finally {
        await overridesRepo(s.meta).delete(made.id);
        await overridesRepo(s.meta).delete(plain.id);
      }
    });

    it('lets Record keeping count rows in the reader\'s words, and count its log before the page it writes', async () => {
      const counted = async (): Promise<string | undefined> =>
        dataOf<{ apps: { classes: { counts: { ref: string; label: string }[] }[] }[] }>(await s.get('kim', '/api/v1/privacy/records/classes')).apps[0]!.classes[0]!.counts.find((one) => one.ref === 'letters')?.label;
      expect(await counted()).toBe('Letter');
      const person = (await s.rows(`SELECT id FROM ${s.t('people').split('.').pop()!}`))[0]!['id'];
      const second = await s.make('rita', 'letters', { person_id: Number(person), title: 'Another', on_day: '2026-02-02' });
      expect(said(second), second.body).toBe('ok');
      expect(await counted()).toBe('Letters');
      expect(said(await s.send('kim', 'PATCH', '/api/v1/me/prefs', { locale: 'de_DE' }))).toBe('ok');
      try {
        expect(await counted()).toBe('Briefe');
      } finally {
        await s.send('kim', 'PATCH', '/api/v1/me/prefs', { locale: 'en_US' });
      }
      await s.meta.db.deleteFrom('adminium_read_log').execute();
      await s.get('owner', `/api/v1/data/${s.connectionId}/${encodeURIComponent(s.t('letters'))}/${String(dataOf<{ id: unknown }>(second).id)}`);
      const log = (await s.get('kim', '/api/v1/privacy/records/log')).json() as { data: unknown[]; total: number; all: number };
      expect(log.data).toHaveLength(1);
      expect({ total: log.total, all: log.all }).toEqual({ total: 1, all: 1 });
    });
  });
}

/** The same app with every label in US English only. */
const englishOnly = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(englishOnly);
  if (value === null || typeof value !== 'object') return value;
  const doc = value as Record<string, unknown>;
  if (typeof doc['en-US'] === 'string') return { 'en-US': doc['en-US'] };
  return Object.fromEntries(Object.entries(doc).map(([key, inner]) => [key, englishOnly(inner)]));
};

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`What an app with English labels only records [${dialect}]`, () => {
    let s: WholeServer;
    beforeAll(async () => {
      s = await wholeServer(dialect, englishOnly(manifest()) as Record<string, unknown>, { people: { rita: ['clerk'] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('says the English labels inside the German and Arabic words', async () => {
      const german = statementOf(await s.get('rita', `${URL}?locale=de-DE`));
      expect(german.classes.map((one) => one.label)).toEqual(['Letters', 'Slips']);
      expect(german.classes.map((one) => one.words.keep)).toEqual(['2 Jahre ab the letter\'s date', '1 Jahr ab Leaving day']);
      expect(german.classes[1]!.words.then).toBe('Danach werden Memo und Scribble geleert, der Rest bleibt');
      expect(german.tables.map((one) => one.label)).toEqual(['People', 'Letters', 'Slips']);
      const arabic = statementOf(await s.get('rita', `${URL}?locale=ar`));
      const { t } = await createServerI18n({ locale: 'ar_EG' });
      expect(arabic.classes[1]!.words.keep).toBe(`${t('dataio:recordsStatement.period.years', { count: 1 })} من Leaving day`);
      expect(arabic.classes[1]!.words.then).toBe('ثم تُفرَّغ Memo وScribble ويبقى الباقي');
      expect(arabic.tables.map((one) => one.label)).toEqual(['People', 'Letters', 'Slips']);
    });
  });
}

describe('an app with leave and a role that follows the data', () => {
  let w: LeaveWorld;
  beforeAll(async () => {
    w = await leaveWorld('sqlite', leaveAppManifest());
  }, 180_000);
  afterAll(async () => {
    await w?.close();
  });

  it('says what colleagues still see of someone away', async () => {
    const data = statementOf(await w.get('ann', `/api/v1/apps/${String(leaveAppManifest()['key'])}/records-statement`));
    expect(data.always.map((one) => one.key)).toEqual(expect.arrayContaining(['away-colleagues', 'away-planned', 'away-managers']));
    expect(data.always.find((one) => one.key === 'away-colleagues')!.text).toContain('only up to today');
  });
});

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`What this app records, meta store on ${engine.name}`, () => {
    let handle: MetaHandle;
    let s: WholeServer;
    beforeAll(async () => {
      handle = await engine.make();
      s = await wholeServer('sqlite', manifest(), { meta: handle.meta, people: { rita: ['clerk'], olga: ['other'], zed: [] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
    });

    it('reads its grants and periods from the store, and shows a change at once', async () => {
      expect(said(await s.get('zed', URL))).toBe('403 FORBIDDEN');
      const first = statementOf(await s.get('olga', URL));
      expect(first.tables.find((one) => one.ref === 'letters')!.readers.map((one) => one.role)).toEqual(['staffapp-clerk']);
      expect(first.server.find((one) => one.key === 'activity-log')).toMatchObject({ keep: { n: 365 }, floor: true });
      const other = (await rolesRepo(s.meta).findBySlug('staffapp-other'))!;
      const held = (await s.get('owner', `/api/v1/roles/${other.id}/permissions`)).json() as { grants: string[] };
      expect(said(await s.send('owner', 'PUT', `/api/v1/roles/${other.id}/permissions`, { grants: [...held.grants, `table:${s.connectionId}:${s.t('letters')}:read`] }))).toBe('ok');
      expect(said(await s.send('owner', 'PUT', '/api/v1/privacy/records/classes/staffapp/letters', { keep: { n: 3, unit: 'years' }, reason: 'Adviser' }))).toBe('ok');
      const next = statementOf(await s.get('rita', URL));
      expect(next.tables.find((one) => one.ref === 'letters')!.readers.map((one) => one.role)).toEqual(['staffapp-clerk', 'staffapp-other']);
      expect(next.classes[0]).toMatchObject({ keep: { n: 3, unit: 'years' }, changed: true });
    });
  });
}

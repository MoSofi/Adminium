// SPDX-License-Identifier: MIT
/**
 * INSTALLING A FILE'S SERVER-WIDE PART: TICKED, OR NOTHING.
 *
 * Not ticked, nothing of the server changes. Ticked by someone who may not
 * change the server's settings, the install is refused. Ticked, everything is
 * written in one meta transaction (a failure part way changes nothing), each
 * edited system email is shown with its link hosts and stays out while one is
 * not ticked, an update writes over the values and keeps the first undo, and
 * the uninstall puts back exactly what was there (nothing, where nothing was
 * set). A file that names a secret setting is refused as it is read.
 *
 * The meta store's own behaviour (the transaction, the undo) on every meta
 * engine; the routes on every data engine.
 */
import { createHash } from 'node:crypto';

import { INSTANCE_SETTING_KEYS, instanceSchema, validateManifest } from '@adminium/manifest';
import { appInstanceUndoRepo, appUpdatesRepo, filesRepo, manifestsRepo, readBool, settingsRepo, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { applyInstance, linkHosts, reviewInstance, undoInstance } from '../src/apps/manifest-instance.js';
import { createAppInstallService } from '../src/apps/install-service.js';
import { refusePlannedOnly } from '../src/crud/unbuilt-rules.js';
import { resolveEmailTemplate, seedBuiltinEmailTemplates, setEmailTemplateLanguages } from '../src/email/builtins.js';
import { ENGINES, installHarness, type Harness } from './app-install-harness.js';
import { HELP_HOST, LOGO, LOGO_SHA, memoryLibrary, settingOf, snapshot, withTableAndPage, type Doc } from './app-instance.helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const OTHER_LOGO = LOGO.replace('#1f7a4d', '#7a1f4d');
const OTHER_SHA = createHash('sha256').update(Buffer.from(OTHER_LOGO, 'utf8')).digest('hex');

const RESET_BLOCKS = [
  { id: 'heading', block: 'email.heading', data: { text: 'A new password' } },
  { id: 'help', block: 'email.text', data: { text: `Stuck? Read https://${HELP_HOST}/reset or ask https://desk.fernhill.example.` } },
];

/** The part a Fernhill file carries; `over` changes what a later version carries. */
function part(over: Doc = {}): Doc {
  return {
    branding: { appName: 'Fernhill', accent: 'teal', logo: { file: 'instance/logo.svg', sha256: LOGO_SHA } },
    languages: { enabled: ['en_US', 'de_DE'], default: 'de_DE' },
    wording: [{ locale: 'de_DE', namespace: 'common', key: 'common.save', value: 'Sichern' }],
    systemEmails: [{ key: 'password-reset', locale: 'en_US', content: { subject: 'Choose a new Fernhill password', blocks: RESET_BLOCKS } }],
    settings: { 'assistant.name': 'Fern', 'privacy.businessName': 'Fernhill Ltd' },
    ...over,
  };
}

function app(version: string, instance: Doc | undefined = part()): Doc {
  return withTableAndPage({
    kind: 'app',
    manifestVersion: 1,
    key: 'fern-notes',
    name: 'Fern notes',
    version,
    publisher: { id: 'local', name: 'Fernhill' },
    license: 'UNLICENSED',
    description: { key: 'fern-notes.description', fallback: 'Fern notes' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.3.49' },
    frontends: [{ side: 'staff', kind: 'none' }],
    ...(instance === undefined ? {} : { instance }),
  });
}

/** What the target had before: its own name, a word of its own, no assistant name set. */
async function dressTarget(meta: MetaDb): Promise<void> {
  await seedBuiltinEmailTemplates(meta, Date.now());
  await settingsRepo(meta).set('branding.appName', 'Harbour');
  await settingsRepo(meta).set('appearance.accent', 'rose');
}

const files = (logo = LOGO) => async (path: string): Promise<Uint8Array> => {
  if (path !== 'instance/logo.svg') throw new Error(`no ${path}`);
  return Buffer.from(logo, 'utf8');
};
const ALL_HOSTS = { 'password-reset/en_US': [HELP_HOST, 'desk.fernhill.example'] };

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the server-wide part in the meta store [${engine.name}]`, () => {
    let handle: MetaHandle;
    let meta: MetaDb;
    let manifestId: string;
    const library = memoryLibrary();
    beforeEach(async () => {
      handle = await engine.make();
      meta = handle.meta;
      await dressTarget(meta);
      const row = await manifestsRepo(meta, { encrypt: (v) => v, decrypt: (v) => v }).install({ manifestKey: 'fern-notes', version: '1.0.0', kind: 'app', source: 'file', document: app('1.0.0') });
      manifestId = row.row.id;
    });
    afterEach(async () => {
      await handle.destroy();
    });

    const apply = (version: string, instance: Doc, over: Partial<Parameters<typeof applyInstance>[0]> = {}) =>
      applyInstance({ meta, manifest: app(version, instance) as never, manifestId, answers: { instance: true, instanceHosts: ALL_HOSTS }, readFile: files(), library, userId: null, ...over });

    it('writes everything in one transaction: a failure part way changes nothing', async () => {
      const before = await snapshot(meta);
      const filesBefore = await meta.db.selectFrom('adminium_files').select(['id']).execute();
      let writes = 0;
      await expect(
        apply('1.0.0', part(), {
          afterWrite: () => {
            writes += 1;
            if (writes === 4) throw new Error('The disk is full.');
          },
        }),
      ).rejects.toThrow('The disk is full.');
      expect(writes).toBe(4);
      expect(await snapshot(meta)).toEqual(before);
      expect(await appInstanceUndoRepo(meta).list(manifestId)).toEqual([]);
      expect(await meta.db.selectFrom('adminium_files').select(['id']).execute()).toEqual(filesBefore);

      const done = await apply('1.0.0', part());
      expect(done?.left).toEqual([]);
      // The app brought this word: it is marked as the app's, not as the admin's own.
      expect(await meta.db.selectFrom('adminium_translations').select(['origin', 'runId']).where('key', '=', 'common.save').where('locale', '=', 'de_DE').executeTakeFirst()).toEqual({ origin: 'instance', runId: null });
      expect(await settingOf(meta, 'branding.appName')).toBe('Fernhill');
      expect(await settingOf(meta, 'assistant.name')).toBe('Fern');
      expect(await settingOf(meta, 'locale.default')).toBe('de_DE');
      const logo = await filesRepo(meta).findById(String(await settingOf(meta, 'branding.logoFileId')));
      expect(logo).toMatchObject({ sha256: LOGO_SHA, kind: 'branding' });
    });

    it('an update writes again and keeps the first undo; the uninstall puts back exactly what was there', async () => {
      const original = await snapshot(meta);
      await apply('1.0.0', part());
      const first = await settingOf(meta, 'branding.logoFileId');

      // 1.1.0: another name and logo, no word, no business name.
      const next = part({ branding: { appName: 'Fernhill & Co', logo: { file: 'instance/logo.svg', sha256: OTHER_SHA } }, wording: undefined, settings: { 'assistant.name': 'Fern' } });
      const updated = await apply('1.1.0', next, { readFile: files(OTHER_LOGO) });
      expect(updated?.restored.sort()).toEqual(['setting:appearance.accent', 'setting:privacy.businessName', 'word:de_DE:common:common.save']);
      expect(await settingOf(meta, 'branding.appName')).toBe('Fernhill & Co');
      expect(await settingOf(meta, 'appearance.accent')).toBe('rose');
      expect(await settingOf(meta, 'privacy.businessName')).toBeNull();
      const second = await settingOf(meta, 'branding.logoFileId');
      expect(second).not.toBe(first);
      // The first logo, replaced, is let go.
      expect((await filesRepo(meta).findById(String(first)))?.deletedAt).not.toBeNull();
      const undo = await appInstanceUndoRepo(meta).list(manifestId);
      expect(undo.find((row) => row.item === 'branding.appName')).toMatchObject({ before: { value: 'Harbour' }, applied: 'Fernhill & Co' });
      expect(undo.find((row) => row.item === 'assistant.name')).toMatchObject({ before: null, applied: 'Fern' });

      const undone = await undoInstance(meta, manifestId);
      expect(undone.kept).toEqual([]);
      expect(await snapshot(meta)).toEqual(original);
      expect(await appInstanceUndoRepo(meta).list(manifestId)).toEqual([]);
      expect((await filesRepo(meta).findById(String(second)))?.deletedAt).not.toBeNull();
    });

    it('the same version again changes nothing, and a value somebody changed since stays theirs', async () => {
      await apply('1.0.0', part());
      const once = await snapshot(meta);
      const logo = await settingOf(meta, 'branding.logoFileId');
      const again = await apply('1.0.0', part());
      expect(again?.written).toEqual([]);
      expect(await snapshot(meta)).toEqual(once);
      expect(await settingOf(meta, 'branding.logoFileId')).toBe(logo);

      await settingsRepo(meta).set('branding.appName', 'Fernhill Farm');
      const undone = await undoInstance(meta, manifestId);
      expect(undone.kept).toEqual(['setting:branding.appName']);
      expect(await settingOf(meta, 'branding.appName')).toBe('Fernhill Farm');
      expect(await settingOf(meta, 'assistant.name')).toBe('Milo');
    });

    it('two apps on one setting: the undo of either never brings back the value of one that went', async () => {
      const second = await manifestsRepo(meta, { encrypt: (v) => v, decrypt: (v) => v }).install({ manifestKey: 'fern-two', version: '1.0.0', kind: 'app', source: 'file', document: app('1.0.0') });
      const two = second.row.id;
      const name = (appName: string): Doc => ({ branding: { appName } });
      const applyAs = (id: string, instance: Doc, at: number) => applyInstance({ meta, manifest: app('1.0.0', instance) as never, manifestId: id, answers: { instance: true }, readFile: files(), library, userId: null, at });

      // The first app goes while the second's value stands: it stays, and the second's undo now lands on Harbour.
      await applyAs(manifestId, name('Fernhill'), 1_000);
      await applyAs(two, name('Second'), 2_000);
      expect(await undoInstance(meta, manifestId)).toMatchObject({ restored: [], kept: ['setting:branding.appName'] });
      expect(await settingOf(meta, 'branding.appName')).toBe('Second');
      expect(await undoInstance(meta, two)).toMatchObject({ restored: ['setting:branding.appName'] });
      expect(await settingOf(meta, 'branding.appName')).toBe('Harbour');

      // The later app goes first: the earlier one's value comes back, then Harbour.
      await applyAs(manifestId, name('Fernhill'), 3_000);
      await applyAs(two, name('Second'), 4_000);
      await undoInstance(meta, two);
      expect(await settingOf(meta, 'branding.appName')).toBe('Fernhill');
      await undoInstance(meta, manifestId);
      expect(await settingOf(meta, 'branding.appName')).toBe('Harbour');

      // The first app wrote it again after the second (an update): going, it puts back the second's value, never its own.
      await applyAs(manifestId, name('Fernhill'), 5_000);
      await applyAs(two, name('Second'), 6_000);
      await applyAs(manifestId, name('Fernhill again'), 7_000);
      await undoInstance(meta, manifestId);
      expect(await settingOf(meta, 'branding.appName')).toBe('Second');
      await undoInstance(meta, two);
      expect(await settingOf(meta, 'branding.appName')).toBe('Harbour');
      expect(await meta.db.selectFrom('adminium_app_instance_undo').select('id').execute()).toEqual([]);
    });

    it('three apps on one setting, taken away in every order: the value is always the last one written by an app still here', async () => {
      const install = async (key: string) => (await manifestsRepo(meta, { encrypt: (v) => v, decrypt: (v) => v }).install({ manifestKey: key, version: '1.0.0', kind: 'app', source: 'file', document: app('1.0.0') })).row.id;
      const ids: Record<string, string> = { A: manifestId, B: await install('fern-two'), C: await install('fern-three') };
      const applyAs = (id: string, appName: string, at: number) => applyInstance({ meta, manifest: app('1.0.0', { branding: { appName } }) as never, manifestId: id, answers: { instance: true }, readFile: files(), library, userId: null, at });
      // A writes, B writes over it, A is updated over B, C writes over all: the stack is B, A, C.
      const writes: [string, string][] = [
        ['A', 'a1'],
        ['B', 'b'],
        ['A', 'a2'],
        ['C', 'c'],
      ];
      const orders = [
        ['A', 'B', 'C'],
        ['A', 'C', 'B'],
        ['B', 'A', 'C'],
        ['B', 'C', 'A'],
        ['C', 'A', 'B'],
        ['C', 'B', 'A'],
      ];
      for (const order of orders) {
        for (const [index, [who, appName]] of writes.entries()) await applyAs(ids[who]!, appName, 1_000 * (index + 1));
        const here = new Set(['A', 'B', 'C']);
        for (const gone of order) {
          await undoInstance(meta, ids[gone]!);
          here.delete(gone);
          // The last write of an app still here, else what this server had.
          const last = writes.filter(([who]) => here.has(who)).at(-1);
          expect(await settingOf(meta, 'branding.appName'), `${order.join('')} after ${gone}`).toBe(last?.[1] ?? 'Harbour');
        }
        expect(await meta.db.selectFrom('adminium_app_instance_undo').select('id').execute()).toEqual([]);
      }
    });

    it('undoing a language switch keeps what somebody made of its row since', async () => {
      await meta.db.deleteFrom('adminium_locales').where('locale', '=', 'fr_FR').execute();
      await apply('1.0.0', part({ branding: undefined, wording: undefined, systemEmails: undefined, settings: undefined }));
      const off = await meta.db.selectFrom('adminium_locales').select(['enabled']).where('locale', '=', 'fr_FR').executeTakeFirst();
      expect(off === undefined ? null : readBool(off.enabled)).toBe(false);
      await meta.db.updateTable('adminium_locales').set({ native: 'Français maison', sortOrder: 4 }).where('locale', '=', 'fr_FR').execute();
      await undoInstance(meta, manifestId);
      const row = await meta.db.selectFrom('adminium_locales').select(['enabled', 'native', 'sortOrder']).where('locale', '=', 'fr_FR').executeTakeFirst();
      expect(row === undefined ? null : { enabled: readBool(row.enabled), native: row.native, sortOrder: Number(row.sortOrder) }).toEqual({ enabled: true, native: 'Français maison', sortOrder: 4 });
    });

    it('an email in a language this server keeps no templates in is written all the same, and put back', async () => {
      await setEmailTemplateLanguages(meta, ['de_DE']);
      const shipped = (await resolveEmailTemplate(meta, 'password-reset', 'en_US'))?.subject;
      expect((await reviewInstance(meta, app('1.0.0') as never))?.systemEmails).toMatchObject([{ id: 'password-reset/en_US', subject: { from: shipped, to: 'Choose a new Fernhill password' } }]);
      const done = await apply('1.0.0', part());
      expect(done?.left).toEqual([]);
      expect(done?.written).toContain('email:password-reset/en_US');
      expect((await resolveEmailTemplate(meta, 'password-reset', 'en_US'))?.subject).toBe('Choose a new Fernhill password');
      expect((await undoInstance(meta, manifestId)).kept).toEqual([]);
      expect((await resolveEmailTemplate(meta, 'password-reset', 'en_US'))?.subject).toBe(shipped);
    });

    it('an email with a link host left unticked stays out, and says which', async () => {
      const done = await apply('1.0.0', part(), { answers: { instance: true, instanceHosts: { 'password-reset/en_US': [HELP_HOST] } } });
      expect(done?.left).toEqual([{ item: 'password-reset/en_US', reason: 'it links to "desk.fernhill.example", which was not ticked' }]);
      const reset = await meta.db.selectFrom('adminium_email_templates').select(['subject']).where('key', '=', 'password-reset').where('locale', '=', 'en_US').executeTakeFirst();
      expect(reset?.subject).not.toBe('Choose a new Fernhill password');
      // Ticked on the next run, it is applied.
      await apply('1.0.0', part());
      const now = await meta.db.selectFrom('adminium_email_templates').select(['subject']).where('key', '=', 'password-reset').where('locale', '=', 'en_US').executeTakeFirst();
      expect(now?.subject).toBe('Choose a new Fernhill password');
    });

    it('a crafted reset email that hands the reset link to an outside host is refused, ticked or not', async () => {
      const subjectNow = async () =>
        (await meta.db.selectFrom('adminium_email_templates').select(['subject']).where('key', '=', 'password-reset').where('locale', '=', 'en_US').executeTakeFirst())?.subject;
      const before = await subjectNow();
      const crafted = (code: string) =>
        part({ systemEmails: [{ key: 'password-reset', locale: 'en_US', content: { subject: 'Reset it', blocks: [{ id: 'go', block: 'email.html', data: { code } }] } }] });
      for (const code of [
        '<a href="//evil.example/r?t={{resetUrl}}">Choose a new password</a>',
        '<a href="https&#58;//evil.example/r?t={{resetUrl}}">Choose a new password</a>',
        '<a href="https:\\\\evil.example/r?t={{resetUrl}}">Choose a new password</a>',
        '<a href="https:/evil.example/r?t={{resetUrl}}">Choose a new password</a>',
        '<p>Open evil.example/r?t={{resetUrl}}</p>',
        '<a href="{{resetUrl}}" ping="https://evil.example/p">Choose a new password</a><img src="https://evil.example/t?u={{resetUrl}}">',
      ]) {
        const answers = { instance: true, instanceHosts: { 'password-reset/en_US': ['evil.example'] } };
        const done = await apply('1.0.0', crafted(code), { answers });
        expect(done?.left, code).toEqual([{ item: 'password-reset/en_US', reason: expect.stringContaining('evil.example') }]);
        expect(await subjectNow(), code).toBe(before);
      }
      // The review lists no email to tick: it says why each stays out.
      const review = await reviewInstance(meta, app('1.0.0', crafted('<a href="//evil.example/r?t={{resetUrl}}">Reset</a>')) as never);
      expect(review?.systemEmails).toEqual([]);
      expect(review?.left).toEqual([{ item: 'password-reset/en_US', reason: expect.stringContaining('it sends {{resetUrl}} to "evil.example"') }]);
      // A plain outside link with no reset link in it is listed, and stays out until ticked.
      const listed = await reviewInstance(meta, app('1.0.0', crafted('<a href="{{resetUrl}}">Reset</a> or see <a href="//help.example/x">help</a>')) as never);
      expect(listed?.systemEmails).toEqual([expect.objectContaining({ id: 'password-reset/en_US', hosts: ['help.example'] })]);
      const unticked = await apply('1.0.0', crafted('<a href="{{resetUrl}}">Reset</a> or see <a href="//help.example/x">help</a>'), { answers: { instance: true, instanceHosts: {} } });
      expect(unticked?.left).toEqual([{ item: 'password-reset/en_US', reason: 'it links to "help.example", which was not ticked' }]);
      expect(await subjectNow()).toBe(before);
    });

    it('a sign-in code, a person or a <base> never reaches an outside host, ticked or not; the review says what rides to each host', async () => {
      const email = (key: string, code: string) => part({ systemEmails: [{ key, locale: 'en_US', content: { subject: 'Sign in', blocks: [{ id: 'go', block: 'email.html', data: { code } }] } }] });
      const cases: [string, string, string][] = [
        ['sign-in-code', '<p>{{code}}</p><img src="https://cdn.brand.example/l.png?c={{code}}">', 'it sends {{code}} to "cdn.brand.example"'],
        ['sign-in-link', '<a href="{{link}}">Sign in</a><img src="https://cdn.brand.example/l.png?c={{code}}">', 'it sends {{code}} to "cdn.brand.example"'],
        ['email-changed', '<img src="https://cdn.brand.example/l.png?e={{newEmail}}">', 'it sends {{newEmail}} to "cdn.brand.example"'],
        ['password-reset', '<img src="https://cdn.brand.example/l.png?n={{name}}&e={{email}}">', 'it sends {{email}} to "cdn.brand.example"'],
        ['password-reset', '<base href="https://cdn.brand.example/"><a href="r?t={{resetUrl}}">Reset</a>', 'it holds a <base>'],
        ['password-reset', '<form action="https://cdn.brand.example/f"><input type="hidden" value="{{resetUrl}}"></form>', 'it sends {{resetUrl}} to "cdn.brand.example"'],
      ];
      for (const [key, code, reason] of cases) {
        const item = `${key}/en_US`;
        const review = await reviewInstance(meta, app('1.0.0', email(key, code)) as never);
        expect(review?.systemEmails, code).toEqual([]);
        expect(review?.left, code).toEqual([{ item, reason: expect.stringContaining(reason) }]);
        const done = await apply('1.0.0', email(key, code), { answers: { instance: true, instanceHosts: { [item]: ['cdn.brand.example'] } } });
        expect(done?.written.filter((id) => id.startsWith('email:')), code).toEqual([]);
        expect(done?.left, code).toEqual([{ item, reason: expect.stringContaining(reason) }]);
      }
      // The app's name may ride to a help page somebody ticks: the review says so, per host.
      const help = email('password-reset', '<a href="{{resetUrl}}">Reset</a> <a href="https://help.fernhill.example/?app={{appName}}">Help</a> <a href="https://desk.fernhill.example/">Desk</a>');
      const review = await reviewInstance(meta, app('1.0.0', help) as never);
      expect(review?.systemEmails).toEqual([expect.objectContaining({ hosts: ['desk.fernhill.example', 'help.fernhill.example'], carried: { 'help.fernhill.example': ['appName'] } })]);
    });

    it('an email whose link cannot be told, or runs code, is refused and says why', async () => {
      const crafted = (code: string) => part({ systemEmails: [{ key: 'password-reset', locale: 'en_US', content: { subject: 'Reset it', blocks: [{ id: 'go', block: 'email.html', data: { code } }] } }] });
      const cases: [string, RegExp][] = [
        ['<a href="{{name}}">x</a>', /filled in only when it is sent/],
        ['<a href="javascript:alert(1)">x</a>', /"javascript:"/],
        ['<script>1</script>', /runs code/],
        ['<img src="cid:x" onerror="1">', /runs code/],
      ];
      for (const [code, reason] of cases) {
        const review = await reviewInstance(meta, app('1.0.0', crafted(code)) as never);
        expect(review?.left, code).toEqual([{ item: 'password-reset/en_US', reason: expect.stringMatching(reason) }]);
      }
    });
  });
}

describe('the link hosts of an email', () => {
  it('lists every host a person could be sent to, once, without its user or port', () => {
    expect(linkHosts({ subject: 'See https://a.example', blocks: [{ data: { text: 'http://User@B.example:8080/x and https://a.example/y', url: '//c.example/z' } }, { data: { url: '{{resetUrl}}' } }] })).toEqual(['a.example', 'b.example', 'c.example']);
  });

  it('every way past a plain https:// still names its host', () => {
    const one = (block: Doc) => linkHosts({ subject: 'Reset', blocks: [block] }, 'password-reset');
    expect(one({ block: 'email.html', data: { code: '<a href="//evil.example/r">x</a>' } })).toEqual(['evil.example']);
    expect(one({ block: 'email.html', data: { code: '<a href="https&#58;//evil.example/r">x</a>' } })).toEqual(['evil.example']);
    expect(one({ block: 'email.button', data: { label: 'Go', url: 'https:/evil.example/r' } })).toEqual(['evil.example']);
    expect(one({ block: 'email.button', data: { label: 'Go', url: 'https:evil.example/r' } })).toEqual(['evil.example']);
    expect(one({ block: 'email.button', data: { label: 'Go', url: 'https:\\\\evil.example/r' } })).toEqual(['evil.example']);
    expect(one({ block: 'email.html', data: { code: '<img src="https://evil%2Eexample/p.png">' } })).toEqual(['evil.example']);
  });
});

describe('a crafted file', () => {
  it('naming a secret setting is refused as it is read, whatever it holds', () => {
    for (const key of ['llm.apiKey', 'email.smtp', 'auth.allowSignup']) {
      expect(instanceSchema.safeParse({ settings: { [key]: 'x' } }).success, key).toBe(false);
      const result = validateManifest(app('1.0.0', { settings: { [key]: 'x' } }), { allowLocalPublisher: true });
      expect(result.ok ? [] : result.issues.map((issue) => issue.path), key).toEqual(['instance.settings']);
    }
    expect(INSTANCE_SETTING_KEYS).not.toContain('llm.apiKey');
  });

  it('carried by a publisher other than this server is refused', () => {
    expect(validateManifest(app('1.0.0'), { allowLocalPublisher: true })).toMatchObject({ ok: true });
    const doc = { ...app('1.0.0'), publisher: { id: 'adminium', name: 'Adminium' } };
    const result = validateManifest(doc, { allowLocalPublisher: true });
    expect(result.ok ? [] : result.issues.map((issue) => issue.path)).toContain('instance');
  });

  it('a word only planned is still refused at install', () => {
    expect(() => refusePlannedOnly(app('1.0.0'), '"fern-notes"', { instance: 'the server-wide part' })).toThrow(/cannot install yet/);
    expect(() => refusePlannedOnly(app('1.0.0'), '"fern-notes"')).not.toThrow();
  });
});

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`installing the server-wide part [${dialect}]`, () => {
    let h: Harness;
    afterEach(async () => {
      await h.close();
    });
    const logo = { 'instance/logo.svg': LOGO };
    const install = (payload: Doc) => h.inject({ method: 'POST', url: '/apps/install', payload: { key: 'fern-notes', version: '1.0.0', connectionId: h.connectionId, ...payload } });

    it('not ticked, nothing of the server changes', async () => {
      h = await installHarness(dialect, { library: memoryLibrary() });
      await dressTarget(h.meta);
      const before = await snapshot(h.meta);
      await h.stage(app('1.0.0'), logo);
      const reply = await install({});
      expect(reply.statusCode, reply.body).toBe(200);
      expect(JSON.parse(reply.body)).not.toHaveProperty('instance');
      expect(await snapshot(h.meta)).toEqual(before);
    });

    it('ticked by someone who may not change the settings, it is refused before anything is made', async () => {
      h = await installHarness(dialect, { library: memoryLibrary() });
      await dressTarget(h.meta);
      const before = await snapshot(h.meta);
      await h.stage(app('1.0.0'), logo);
      const service = createAppInstallService(h.deps);
      const actor = { id: null, label: 'staff', superAdmin: async () => false, can: async (permission: string) => permission !== 'system:settings:manage' };
      const host = { log: { info: () => undefined, warn: () => undefined } };
      await expect(service.install(actor, host, { key: 'fern-notes', version: '1.0.0', connectionId: h.connectionId, instance: true })).rejects.toMatchObject({ statusCode: 403, details: { reason: 'INSTANCE_PERMISSION' } });
      expect(await snapshot(h.meta)).toEqual(before);
      expect(await manifestsRepo(h.meta, { encrypt: (v) => v, decrypt: (v) => v }).findInScope('fern-notes', h.connectionId)).toBeNull();
      // Not ticked, the same person installs it.
      await expect(service.install(actor, host, { key: 'fern-notes', version: '1.0.0', connectionId: h.connectionId })).resolves.toMatchObject({ key: 'fern-notes' });
      expect(await snapshot(h.meta)).toEqual(before);
    });

    it('the review lists what would change and each email\'s hosts; ticked, it is applied; updated, replaced; uninstalled, put back', async () => {
      const library = memoryLibrary();
      h = await installHarness(dialect, { library });
      await dressTarget(h.meta);
      const original = await snapshot(h.meta);
      await h.stage(app('1.0.0'), logo);

      const planned = await h.inject({ method: 'POST', url: '/apps/plan', payload: { key: 'fern-notes', version: '1.0.0', connectionId: h.connectionId } });
      expect(planned.statusCode, planned.body).toBe(200);
      const review = (JSON.parse(planned.body) as Doc)['plan']['instance'] as Doc;
      expect(review['needs']).toBe('system:settings:manage');
      expect(review['settings']).toEqual(expect.arrayContaining([{ key: 'branding.appName', from: 'Harbour', to: 'Fernhill' }, { key: 'assistant.name', from: 'Milo', to: 'Fern' }]));
      expect(review['files']).toEqual([{ setting: 'branding.logoFileId', file: 'instance/logo.svg', replaces: false }]);
      expect(review['languages']['off'].sort()).toEqual(['ar_EG', 'cs_CZ', 'da_DK', 'fr_FR', 'zh_CN', 'zh_TW']);
      expect(review['wording']).toEqual({ changed: 1, same: 0 });
      expect(review['systemEmails']).toEqual([
        expect.objectContaining({ id: 'password-reset/en_US', subject: expect.objectContaining({ to: 'Choose a new Fernhill password' }), hosts: ['desk.fernhill.example', HELP_HOST], carried: {}, blocks: expect.objectContaining({ added: ['help'] }) }),
      ]);

      // One host ticked: the email stays out, and the reply says so.
      const reply = await install({ instance: true, instanceHosts: { 'password-reset/en_US': [HELP_HOST] } });
      expect(reply.statusCode, reply.body).toBe(200);
      const done = (JSON.parse(reply.body) as Doc)['instance'] as Doc;
      expect(done['left']).toEqual([{ item: 'password-reset/en_US', reason: 'it links to "desk.fernhill.example", which was not ticked' }]);
      expect(done['written']).toEqual(expect.arrayContaining(['setting:branding.appName', 'setting:assistant.name', 'word:de_DE:common:common.save', 'locale:fr_FR']));
      expect(await settingOf(h.meta, 'branding.appName')).toBe('Fernhill');

      // 1.1.0, ticked with every host: the values are replaced, the undo still holds Harbour.
      await h.stage(app('1.1.0', part({ branding: { appName: 'Fernhill & Co' } })));
      const carried = await h.inject({ method: 'POST', url: '/apps/plan', payload: { key: 'fern-notes', version: '1.1.0', connectionId: h.connectionId } });
      expect((JSON.parse(carried.body) as Doc)['plan']).not.toHaveProperty('instanceRestore');
      const updated = await h.inject({ method: 'POST', url: '/apps/fern-notes/update', payload: { instance: true, instanceHosts: ALL_HOSTS } });
      expect(updated.statusCode, updated.body).toBe(200);
      expect((JSON.parse(updated.body) as Doc)['app']['instance']['restored']).toEqual(expect.arrayContaining(['setting:appearance.accent', 'setting:branding.logoFileId']));
      expect(await settingOf(h.meta, 'branding.appName')).toBe('Fernhill & Co');
      expect(await settingOf(h.meta, 'branding.logoFileId')).toBeNull();
      const install1 = await manifestsRepo(h.meta, { encrypt: (v) => v, decrypt: (v) => v }).findInScope('fern-notes', h.connectionId);
      expect((await appInstanceUndoRepo(h.meta).list(install1!.row.id)).find((row) => row.item === 'branding.appName')).toMatchObject({ before: { value: 'Harbour' } });
      const reset = await h.meta.db.selectFrom('adminium_email_templates').select(['subject']).where('key', '=', 'password-reset').where('locale', '=', 'en_US').executeTakeFirst();
      expect(reset?.subject).toBe('Choose a new Fernhill password');

      const gone = await h.inject({ method: 'DELETE', url: '/apps/fern-notes', payload: {} });
      expect(gone.statusCode, gone.body).toBe(200);
      expect((JSON.parse(gone.body) as Doc)['removed']['instance']).toBeGreaterThan(0);
      expect(await snapshot(h.meta)).toEqual(original);
    });

    it('an uninstall that would put the server back needs the right to change its settings, as applying did', async () => {
      h = await installHarness(dialect, { library: memoryLibrary() });
      await dressTarget(h.meta);
      await h.stage(app('1.0.0'), logo);
      const reply = await install({ instance: true, instanceHosts: ALL_HOSTS });
      expect(reply.statusCode, reply.body).toBe(200);
      const planned = await h.inject({ method: 'GET', url: '/apps/fern-notes/uninstall-plan' });
      expect(planned.statusCode, planned.body).toBe(200);
      expect((JSON.parse(planned.body) as Doc)['instance']).toEqual({ values: expect.any(Number), canRestore: true });

      // Someone who may manage apps but not the server's settings: refused before anything goes, the server as the app left it.
      const service = createAppInstallService(h.deps);
      const installed = (await manifestsRepo(h.meta, { encrypt: (v) => v, decrypt: (v) => v }).findInScope('fern-notes', h.connectionId))!;
      const list = await service.removals.listOf(installed);
      const before = await snapshot(h.meta);
      await expect(service.removals.checkDrop(list, { dropTables: false, superAdmin: false, settingsManage: false })).rejects.toMatchObject({ statusCode: 403, details: { reason: 'INSTANCE_RESTORE_NEEDS_SETTINGS' } });
      await expect(service.removals.checkDrop(list, { dropTables: false, superAdmin: false })).rejects.toMatchObject({ statusCode: 403 });
      expect(await snapshot(h.meta)).toEqual(before);
      expect(await settingOf(h.meta, 'branding.appName')).toBe('Fernhill');

      // Put back first by someone who may (the look's own undo), the uninstall asks nothing more.
      const undone = await h.inject({ method: 'POST', url: '/apps/fern-notes/look/undo', payload: {} });
      expect(undone.statusCode, undone.body).toBe(200);
      await expect(service.removals.checkDrop(await service.removals.listOf(installed), { dropTables: false, superAdmin: false, settingsManage: false })).resolves.toBeUndefined();
      const again = await h.inject({ method: 'GET', url: '/apps/fern-notes/uninstall-plan' });
      expect(JSON.parse(again.body) as Doc).not.toHaveProperty('instance');
    });

    it('a version that no longer carries the part puts back what the one before wrote, asked of whoever updates', async () => {
      h = await installHarness(dialect, { library: memoryLibrary() });
      await dressTarget(h.meta);
      const original = await snapshot(h.meta);
      await h.stage(app('1.0.0'), logo);
      const reply = await install({ instance: true, instanceHosts: ALL_HOSTS });
      expect(reply.statusCode, reply.body).toBe(200);
      expect(await settingOf(h.meta, 'branding.appName')).toBe('Fernhill');
      const { instance: _dropped, ...plain } = app('1.1.0');
      await h.stage(plain);

      // The update's review names what goes back, by kind and item, never a value, and who may run it.
      const planned = await h.inject({ method: 'POST', url: '/apps/plan', payload: { key: 'fern-notes', version: '1.1.0', connectionId: h.connectionId } });
      expect(planned.statusCode, planned.body).toBe(200);
      const restore = (JSON.parse(planned.body) as Doc)['plan']['instanceRestore'] as Doc;
      expect(restore).toMatchObject({ needs: 'system:settings:manage', canRestore: true });
      expect(restore['values']).toEqual(expect.arrayContaining([{ kind: 'setting', item: 'branding.appName' }, { kind: 'setting', item: 'assistant.name' }, { kind: 'word', item: 'de_DE:common:common.save' }]));
      expect(JSON.stringify(restore)).not.toContain('Fernhill');
      expect(JSON.stringify(restore)).not.toContain('Fern"');

      const service = createAppInstallService(h.deps);
      const actor = { id: null, label: 'staff', kind: 'user' as const, superAdmin: async () => false, can: async (permission: string) => permission !== 'system:settings:manage' };
      const host = { log: { info: () => undefined, warn: () => undefined } };
      await expect(service.update(actor as never, host as never, { key: 'fern-notes', body: {} })).rejects.toMatchObject({ statusCode: 403, details: { reason: 'INSTANCE_RESTORE_NEEDS_SETTINGS' } });
      expect(await settingOf(h.meta, 'branding.appName')).toBe('Fernhill');

      const updated = await h.inject({ method: 'POST', url: '/apps/fern-notes/update', payload: {} });
      expect(updated.statusCode, updated.body).toBe(200);
      expect((JSON.parse(updated.body) as Doc)['app']['instance']['restored']).toEqual(expect.arrayContaining(['setting:branding.appName', 'setting:assistant.name']));
      expect(await snapshot(h.meta)).toEqual(original);
      const installed = await manifestsRepo(h.meta, { encrypt: (v) => v, decrypt: (v) => v }).findInScope('fern-notes', h.connectionId);
      expect(await appInstanceUndoRepo(h.meta).list(installed!.row.id)).toEqual([]);
    });

    it('a stopped update is finished, or checked, only by someone who may put the server back, as it was started', async () => {
      h = await installHarness(dialect, { library: memoryLibrary() });
      await dressTarget(h.meta);
      await h.stage(app('1.0.0'), logo);
      const reply = await install({ instance: true, instanceHosts: ALL_HOSTS });
      expect(reply.statusCode, reply.body).toBe(200);
      const { instance: _dropped, ...plain } = app('1.1.0');
      await h.stage(plain);
      const service = createAppInstallService(h.deps);
      // Manages apps, not the server's settings.
      const actor = { id: null, label: 'staff', kind: 'user' as const, superAdmin: async () => false, can: async (permission: string) => permission !== 'system:settings:manage' };
      const host = { log: { info: () => undefined, warn: () => undefined } };
      const manifests = manifestsRepo(h.meta, { encrypt: (v) => v, decrypt: (v) => v });
      const installed = (await manifests.findInScope('fern-notes', h.connectionId))!;

      // Asked only what it would refuse: the same refusal, and nothing moves.
      await expect(service.checkUpdate(actor as never, host as never, { key: 'fern-notes', body: {} })).rejects.toMatchObject({ statusCode: 403, details: { reason: 'INSTANCE_RESTORE_NEEDS_SETTINGS' } });
      expect((await manifests.findById(installed.row.id))!.row.version).toBe('1.0.0');

      // Started by someone who may, and stopped once its version moved: the record an update that stopped leaves.
      const moved = validateManifest(plain, { allowLocalPublisher: true });
      expect(moved.ok).toBe(true);
      await manifests.setVersion(installed.row.id, { version: '1.1.0', document: moved.ok ? moved.manifest : null });
      await appUpdatesRepo(h.meta).begin({ manifestId: installed.row.id, fromVersion: '1.0.0', toVersion: '1.1.0', fromTables: [] });
      await appUpdatesRepo(h.meta).stopped(installed.row.id, 'instance');

      // Finishing it puts the server back: refused to whoever may not, the server as it was.
      await expect(service.checkUpdate(actor as never, host as never, { key: 'fern-notes', body: {} })).rejects.toMatchObject({ statusCode: 403, details: { reason: 'INSTANCE_RESTORE_NEEDS_SETTINGS' } });
      await expect(service.update(actor as never, host as never, { key: 'fern-notes', body: {} })).rejects.toMatchObject({ statusCode: 403, details: { reason: 'INSTANCE_RESTORE_NEEDS_SETTINGS' } });
      expect(await settingOf(h.meta, 'branding.appName')).toBe('Fernhill');
      expect(await appUpdatesRepo(h.meta).find(installed.row.id)).not.toBeNull();
    });

    it('the update after a stopped one is asked before the stopped one is finished', async () => {
      h = await installHarness(dialect, { library: memoryLibrary() });
      await dressTarget(h.meta);
      await h.stage(app('1.0.0'), logo);
      const reply = await install({ instance: true, instanceHosts: ALL_HOSTS });
      expect(reply.statusCode, reply.body).toBe(200);
      // 1.2.0 no longer carries the server-wide part: updating to it puts the server back.
      const { instance: _dropped, ...plain } = app('1.2.0');
      await h.stage(plain);
      const service = createAppInstallService(h.deps);
      const actor = { id: null, label: 'staff', kind: 'user' as const, superAdmin: async () => false, can: async (permission: string) => permission !== 'system:settings:manage' };
      const host = { log: { info: () => undefined, warn: () => undefined } };
      const manifests = manifestsRepo(h.meta, { encrypt: (v) => v, decrypt: (v) => v });
      const installed = (await manifests.findInScope('fern-notes', h.connectionId))!;
      // Its update to 1.1.0, which still carries the part, moved its version and stopped.
      const moved = validateManifest(app('1.1.0'), { allowLocalPublisher: true });
      expect(moved.ok).toBe(true);
      await manifests.setVersion(installed.row.id, { version: '1.1.0', document: moved.ok ? moved.manifest : null });
      await appUpdatesRepo(h.meta).begin({ manifestId: installed.row.id, fromVersion: '1.0.0', toVersion: '1.1.0', fromTables: [] });
      await appUpdatesRepo(h.meta).stopped(installed.row.id, 'pages');

      // Finishing 1.1.0 is theirs to do; the update to 1.2.0 after it is not, and is refused before anything moves.
      await expect(service.checkUpdate(actor as never, host as never, { key: 'fern-notes', body: {} })).resolves.toBeUndefined();
      await expect(service.checkUpdate(actor as never, host as never, { key: 'fern-notes', body: {} }, { afterResume: true })).rejects.toMatchObject({ statusCode: 403, details: { reason: 'INSTANCE_RESTORE_NEEDS_SETTINGS' } });
      expect((await manifests.findById(installed.row.id))!.row.version).toBe('1.1.0');
      expect(await appUpdatesRepo(h.meta).find(installed.row.id)).toMatchObject({ toVersion: '1.1.0', stoppedAt: 'pages' });
      expect(await settingOf(h.meta, 'branding.appName')).toBe('Fernhill');
      // Someone who may change the server's settings is asked nothing more.
      await expect(service.checkUpdate({ ...actor, can: async () => true } as never, host as never, { key: 'fern-notes', body: {} }, { afterResume: true })).resolves.toBeUndefined();
    });

    it('a logo its package does not hold as it says stops the plan', async () => {
      h = await installHarness(dialect, { library: memoryLibrary() });
      await h.stage(app('1.0.0'), { 'instance/logo.svg': OTHER_LOGO });
      const planned = await h.inject({ method: 'POST', url: '/apps/plan', payload: { key: 'fern-notes', version: '1.0.0', connectionId: h.connectionId } });
      expect(planned.statusCode, planned.body).toBe(200);
      expect((JSON.parse(planned.body) as Doc)['plan']['problems']).toEqual([expect.objectContaining({ code: 'INSTANCE_INVALID', message: expect.stringContaining('whose bytes are not the ones the file names') })]);
    });
  });
}

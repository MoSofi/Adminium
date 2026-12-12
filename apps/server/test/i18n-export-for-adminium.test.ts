// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Export for Adminium: the words of one package in one language that differ
 * from what it ships, each with its tick and its flags, and the file of the
 * ticked ones. On each database engine: what is offered and what never is
 * are queries over the words, the installs and the overrides.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { connectionsRepo, legalTextsRepo, LEGAL_SERVER_SCOPE, localesRepo, manifestsRepo, overridesRepo, rolesRepo, translationsRepo, usersRepo, type MetaDb, type Role, type User } from '@adminium/meta';
import { resetRuntimeLocales } from '@adminium/i18n';
import { sourceIndex } from '@adminium/i18n/editing';
import { KIT_ENGLISH, KIT_LEGAL_SCOPE } from '@adminium/legal-kit';

import { buildServer, type AdminiumServer } from '../src/app.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { rbacPlugin } from '../src/plugins/rbac.js';
import { RealtimeHub } from '../src/realtime/hub.js';
import { i18nRoutes } from '../src/routes/i18n/index.js';
import { adminiumWordsFile } from '../src/translations/adminium-words.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { makeEnv, TEST_SECRET, type InjectPayload } from './helpers.js';

const json = (value: unknown): Buffer => Buffer.from(JSON.stringify(value), 'utf8');

const ENGLISH: Record<string, string> = {
  'cart.title': 'Your basket',
  'cart.items': '{count} item|{count} items',
  'nav.open': 'Open menu',
  'pickup.note': 'Collect your basket from 7 am',
  'help.contact': 'Questions? Write to us',
  'help.phone': 'Call us',
  'promo.delivery': 'Free delivery on big orders',
  'help.faq': 'Read our answers',
  'help.docs': 'Read docs.example.com',
  'orders.ask': 'Ask a colleague',
  'footer.hours': 'Opening hours',
  'owner.note': 'Run by the owner',
  'legal.notice': 'Order with obligation to pay',
  'same.word': 'Hello',
};

/** Online Shop's files: English and German; one locked word. */
const SHOP_FILES: Record<string, Buffer> = {
  'translations/index.json': json({ format: 'adminium-translations/1', english: 'en-US', languages: ['en-US', 'de-DE'], partial: ['de-DE'], parts: ['customer', 'manifest'], plural: 'pipe', locked: ['legal.notice'], sensitive: [], accessibleNames: [] }),
  'translations/customer/en-US.json': json(ENGLISH),
  'translations/customer/de-DE.json': json({ 'cart.title': 'Ihr Warenkorb', 'same.word': 'Hallo', 'legal.notice': 'Zahlungspflichtig bestellen' }),
  'translations/manifest/en-US.json': json({ Orders: 'Orders' }),
  'translations/manifest/de-DE.json': json({ Orders: 'Bestellungen' }),
};

const reader =
  (files: Record<string, Record<string, Buffer>>) =>
  async (key: string, _version: string, path: string): Promise<Buffer> => {
    const found = files[key]?.[path];
    if (found === undefined) throw Object.assign(new Error(`no ${path}`), { code: 'ENOENT' });
    return found;
  };

interface Harness {
  app: AdminiumServer;
  meta: MetaDb;
  admin: User;
  viewer: User;
  bakery: string;
}

const asUser = (user: User): Record<string, string> => ({ 'x-test-user-id': user.id });

async function buildHarness(meta: MetaDb): Promise<Harness> {
  const roles = rolesRepo(meta);
  const users = usersRepo(meta);
  async function makeUser(name: string, roleSlug: string): Promise<User> {
    const role: Role | null = await roles.findBySlug(roleSlug);
    if (role === null) throw new Error(`missing built-in role ${roleSlug}`);
    const user = await users.create({ email: `${name.split(' ')[0]!.toLowerCase()}@adminium.test`, name, passwordHash: 'test-hash', status: 'active' });
    await roles.assignToUser(user.id, role.id);
    return user;
  }
  const admin = await makeUser('Sam Okafor', 'super-admin');
  const viewer = await makeUser('Noor', 'viewer');

  const connections = connectionsRepo(meta, dsnCryptoFromSecret(TEST_SECRET));
  const bakery = await connections.create({ name: 'Marrow Lane Bakery', engine: 'sqlite', introspectDsn: 'sqlite::memory:' });
  const coffee = await connections.create({ name: 'Quayside Coffee', engine: 'sqlite', introspectDsn: 'sqlite::memory:' });
  const manifests = manifestsRepo(meta, { encrypt: (v: string) => v, decrypt: (v: string) => v });
  const shop = { manifestKey: 'shop', version: '1.4.2', kind: 'app' as const, source: 'file', document: { name: 'Online Shop' } };
  const first = await manifests.install({ ...shop, connectionId: bakery.id });
  await manifests.install({ ...shop, connectionId: coffee.id, instanceSlug: 'quay' });
  await manifests.install({ manifestKey: 'birch', version: '1.2.0', kind: 'add-on', source: 'file', document: { name: 'Birch Row', addOn: { skin: { of: { app: 'shop', contract: '1.0' }, data: 'skin.json' } } }, attachTo: ['shop'] });
  await localesRepo(meta).upsertCustom('pl_PL', { english: 'Polish', native: 'Polski', dir: 'ltr', fontHint: 'latin', intlTag: 'pl', pluralCategories: ['one', 'few', 'many', 'other'], sortOrder: 1 });

  // The bakery's business identity, written in Studio; the server's own legal identity.
  const legal = legalTextsRepo(meta);
  await legal.ensureInstall({ installId: first.row.id, appKey: 'shop', address: 'shop', connectionId: bakery.id });
  await legal.setIdentity(first.row.id, { name: 'Marrow Lane', email: 'hello@marrowlane.example' }, null);
  await legal.ensureServer();
  await legal.setIdentity(LEGAL_SERVER_SCOPE, { name: 'Quayside Holdings' }, null);
  // A person's own name for a table on the bakery's connection.
  await overridesRepo(meta).create({ connectionId: bakery.id, op: 'table.label', tableName: 'main.products', value: { label: 'Bakes' }, origin: 'user' });

  const app = await buildServer({ env: makeEnv(), logger: false });
  app.addHook('onRequest', async (request) => {
    const id = request.headers['x-test-user-id'];
    if (typeof id !== 'string') return;
    const user = await users.findById(id);
    if (user !== null) (request as unknown as { user: { id: string; name: string; email: string } }).user = { id: user.id, name: user.name, email: user.email };
  });
  await app.register(rbacPlugin, { meta });
  app.decorate('realtime', new RealtimeHub());
  const files = { shop: SHOP_FILES, birch: { 'skin.json': json({ defaultLanguage: 'en', words: { en: { hello: 'Hello' } } }) } };
  await app.register(
    async (api) => {
      await api.register(i18nRoutes({ meta, version: '0.3.99', packageFiles: { app: reader(files), addOn: reader(files) } }));
    },
    { prefix: '/api/v1' },
  );
  await app.ready();
  return { app, meta, admin, viewer, bakery: bakery.id };
}

interface Flag {
  kind: string;
  start: number;
  end: number;
  text: string;
  source: string | null;
}
interface Item {
  part: string;
  key: string;
  english: string;
  text: string;
  origin: string;
  approved: boolean;
  by: { name: string | null } | null;
  flags: Flag[];
  ticked: boolean;
  why: string | null;
}
interface Preview {
  preview: true;
  package: { kind: string; key: string; name: string; version: string };
  language: { tag: string; locale: string; name: string };
  fileName: string;
  counts: { differ: number; ticked: number; flagged: number; imported: number; aiDrafts: number };
  items: Item[];
  never: { locked: number; renames: number; templates: number; ownInstall: { words: number; installs: { install: string; name: string | null; words: number }[] }; instance: number; sites: number };
}

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`Export for Adminium [${engine.name}]`, () => {
    let handle: MetaHandle | null = null;
    let t: Harness;

    beforeEach(async () => {
      handle = await engine.make();
      t = await buildHarness(handle.meta);
    });
    afterEach(async () => {
      await t.app.close();
      await handle?.destroy();
      handle = null;
      resetRuntimeLocales();
    });

    const post = (payload: Record<string, unknown>, preview: boolean, user: User = t.admin) =>
      t.app.inject({ method: 'POST', url: `/api/v1/i18n/export-for-adminium${preview ? '?preview=1' : ''}`, headers: asUser(user), payload: payload as InjectPayload });
    const preview = async (scope: string, locale: string): Promise<Preview> => {
      const res = await post({ scope, locale }, true);
      expect(res.statusCode, res.body).toBe(200);
      return res.json() as Preview;
    };

    /** Polish words for every install, and some kept elsewhere. */
    async function writePolish(): Promise<void> {
      const repo = translationsRepo(t.meta);
      const word = (key: string, value: string, extra: Record<string, unknown> = {}) => ({ scope: 'app:shop', locale: 'pl_PL', namespace: 'customer', key, value, sourceText: ENGLISH[key] ?? null, ...extra });
      await repo.upsertMany(
        [
          word('cart.title', 'Twój koszyk'),
          word('pickup.note', 'Odbiór koszyka w Marrow Lane od 7:00'),
          word('help.contact', 'Pytania? Napisz na hello@marrowlane.example'),
          word('help.phone', 'Zadzwoń: 01 555 0142'),
          word('promo.delivery', 'Darmowa dostawa od 150 zł'),
          word('help.faq', 'Odpowiedzi: marrowlane.example/faq'),
          word('help.docs', 'Przeczytaj docs.example.com'),
          word('orders.ask', 'Zapytaj Sama'),
          word('owner.note', 'Prowadzi Quayside Holdings'),
          word('footer.hours', 'Godziny otwarcia', { origin: 'import' }),
          word('cart.items', '{count} produkt|{count} produkty|{count} produktów|{count} produktu', { origin: 'ai', runId: 'trr_1' }),
          word('nav.open', 'Otwórz menu', { origin: 'ai', runId: 'trr_1' }),
          // Never offered: a locked word, one install's own word, a word the app wrote for the server.
          word('legal.notice', 'Zamówienie z obowiązkiem zapłaty'),
          word('same.word', 'Cześć', { install: 'shop~quay' }),
          word('same.word', 'Witaj', { origin: 'instance' }),
        ],
        { updatedBy: t.admin.id },
      );
      await repo.approveDrafts({ scope: 'app:shop', install: '', locale: 'pl_PL', keys: [{ namespace: 'customer', key: 'nav.open' }] }, { approvedBy: t.admin.id });
    }

    it('offers only the words that differ from what ships, with each excluded kind counted', async () => {
      await writePolish();
      expect((await post({ scope: 'app:shop', locale: 'pl-PL' }, true, t.viewer)).statusCode).toBe(403);

      const body = await preview('app:shop', 'pl-PL');
      expect(body.package).toEqual({ kind: 'app', key: 'shop', name: 'Online Shop', version: '1.4.2' });
      expect(body.language).toMatchObject({ tag: 'pl-PL', locale: 'pl_PL', name: 'Polski' });
      expect(body.fileName).toBe('shop-1.4.2.pl-PL.adminium-words.json');
      expect(body.items.map((one) => one.key).sort()).toEqual(
        ['cart.items', 'cart.title', 'footer.hours', 'help.contact', 'help.docs', 'help.faq', 'help.phone', 'nav.open', 'orders.ask', 'owner.note', 'pickup.note', 'promo.delivery'].sort(),
      );
      expect(body.never).toEqual({ locked: 1, renames: 1, templates: 0, ownInstall: { words: 1, installs: [{ install: 'shop~quay', name: 'Quayside Coffee', words: 1 }] }, instance: 1, sites: 0 });
      expect(body.counts).toEqual({ differ: 12, ticked: 3, flagged: 7, imported: 1, aiDrafts: 1 });

      // A word the same as what ships is not offered; one that differs is.
      await translationsRepo(t.meta).upsertMany([
        { scope: 'app:shop', locale: 'de_DE', namespace: 'customer', key: 'same.word', value: 'Hallo' },
        { scope: 'app:shop', locale: 'de_DE', namespace: 'customer', key: 'cart.title', value: 'Dein Warenkorb' },
      ]);
      expect((await preview('app:shop', 'de-DE')).items.map((one) => one.key)).toEqual(['cart.title']);
    });

    it('flags each fragment a business or a person put in a word, and marks where it is', async () => {
      await writePolish();
      const body = await preview('app:shop', 'pl-PL');
      const flagOf = (key: string) => {
        const item = body.items.find((one) => one.key === key)!;
        expect(item.flags).toHaveLength(1);
        const flag = item.flags[0]!;
        expect(item.text.slice(flag.start, flag.end)).toBe(flag.text);
        return flag;
      };
      expect(flagOf('pickup.note')).toMatchObject({ kind: 'business', text: 'Marrow Lane', source: 'Marrow Lane' });
      expect(flagOf('owner.note')).toMatchObject({ kind: 'legal', text: 'Quayside Holdings' });
      // The identity's e-mail address is the business's: named by the first kind that matches it.
      expect(flagOf('help.contact')).toMatchObject({ kind: 'business', text: 'hello@marrowlane.example' });
      expect(flagOf('help.phone')).toMatchObject({ kind: 'phone', text: '01 555 0142' });
      expect(flagOf('promo.delivery')).toMatchObject({ kind: 'price', text: '150 zł' });
      expect(flagOf('help.faq')).toMatchObject({ kind: 'url', text: 'marrowlane.example/faq' });
      expect(flagOf('orders.ask')).toMatchObject({ kind: 'person', text: 'Sama', source: 'Sam' });
      expect(flagOf('pickup.note').start).toBe('Odbiór koszyka w '.length);
      // A web address the English has too is the package's own.
      expect(body.items.find((one) => one.key === 'help.docs')).toMatchObject({ flags: [], ticked: true, why: null });
    });

    it('unticks flagged, imported and unapproved AI words at first, and ticks a person\'s and approved AI words', async () => {
      await writePolish();
      const body = await preview('app:shop', 'pl-PL');
      const tick = (key: string) => body.items.find((one) => one.key === key)!;
      expect(tick('cart.title')).toMatchObject({ origin: 'person', ticked: true, why: null, by: { name: 'Sam Okafor' } });
      expect(tick('nav.open')).toMatchObject({ origin: 'ai', approved: true, ticked: true, why: null });
      expect(tick('cart.items')).toMatchObject({ origin: 'ai', approved: false, ticked: false, why: 'ai-draft' });
      expect(tick('footer.hours')).toMatchObject({ origin: 'import', ticked: false, why: 'imported' });
      expect(tick('help.phone')).toMatchObject({ ticked: false, why: 'flagged' });
    });

    it('writes the ticked words into a file that names nobody, a ticked AI draft marked ai', async () => {
      await writePolish();
      const before = await preview('app:shop', 'pl-PL');
      expect((await post({ scope: 'app:shop', locale: 'pl-PL', fluent: true }, false)).statusCode).toBe(422);
      expect((await post({ scope: 'app:shop', locale: 'pl-PL', keys: [{ part: 'customer', key: 'legal.notice' }] }, false)).json()).toMatchObject({ error: { code: 'ERR_I18N_NOT_OFFERED' } });

      const res = await post({ scope: 'app:shop', locale: 'pl_PL', fluent: true, keys: [{ part: 'customer', key: 'cart.title' }, { part: 'customer', key: 'cart.items' }, { part: 'customer', key: 'cart.title' }] }, false);
      expect(res.statusCode, res.body).toBe(200);
      const reply = res.json() as { preview: false; fileName: string; words: number; file: unknown };
      expect(reply).toMatchObject({ preview: false, fileName: before.fileName, words: 2 });
      const file = adminiumWordsFile.parse(reply.file);
      expect(file).toEqual({
        format: 'adminium-words/1',
        package: { kind: 'app', key: 'shop', version: '1.4.2' },
        language: 'pl-PL',
        fluent: true,
        entries: [
          { part: 'customer', key: 'cart.title', text: 'Twój koszyk', origin: 'person', english: 'Your basket' },
          { part: 'customer', key: 'cart.items', text: '{count} produkt|{count} produkty|{count} produktów|{count} produktu', origin: 'ai', english: '{count} item|{count} items' },
        ],
      });
      // No server, install, business or person.
      const text = JSON.stringify(reply.file);
      for (const never of ['shop~quay', 'Marrow Lane', 'Quayside', 'Sam', t.admin.id, t.bakery, 'localhost', 'install', 'instance', 'host', 'user']) expect(text).not.toContain(never);

      const audit = await t.meta.db.selectFrom('adminium_audit_log').select(['action']).where('action', '=', 'i18n.export-for-adminium').execute();
      expect(audit).toHaveLength(1);
    });

    it('exports the core as the engine, counts its e-mail, fixed and legal words, and refuses a skin', async () => {
      const common = [...sourceIndex().get('common')!.entries()][0]!;
      const email = [...sourceIndex().get('email')!.entries()].find(([key]) => !key.startsWith('texts.') && !key.startsWith('leaveExpiry.'))!;
      const fixed = [...sourceIndex().get('email')!.entries()].find(([key]) => key.startsWith('texts.'))!;
      const repo = translationsRepo(t.meta);
      await repo.upsertMany([
        { scope: 'workspace', locale: 'pl_PL', namespace: 'common', key: common[0], value: 'Słowo' },
        { scope: 'workspace', locale: 'pl_PL', namespace: 'email', key: email[0], value: 'Poczta' },
        { scope: 'workspace', locale: 'pl_PL', namespace: 'email', key: fixed[0], value: 'Stała' },
        { scope: KIT_LEGAL_SCOPE, locale: 'pl_PL', namespace: 'shared', key: Object.keys(KIT_ENGLISH)[0]!, value: 'Prawne' },
      ]);
      const body = await preview('workspace', 'pl-PL');
      expect(body.package).toMatchObject({ kind: 'core', key: 'adminium', version: '0.3.99' });
      expect(body.fileName).toBe('adminium-0.3.99.pl-PL.adminium-words.json');
      expect(body.items.map((one) => `${one.part}:${one.key}`)).toEqual([`common:${common[0]}`]);
      expect(body.never).toMatchObject({ locked: 2, templates: 1, renames: 1 });

      const skin = await post({ scope: 'skin:birch', locale: 'pl-PL' }, true);
      expect(skin.statusCode).toBe(422);
      expect((await post({ scope: 'kit:legal', locale: 'pl-PL' }, true)).statusCode).toBe(422);
      expect((await post({ scope: 'app:shop', locale: 'en-US' }, true)).statusCode).toBe(422);
    });
  });
}

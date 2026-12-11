// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What is counted, read and changed, and what a visitor said (`/x/choice`), on the whole server over each
 * meta engine:
 *
 * - `GET /api/v1/analytics/tracking` answers the privacy grant's holder as editable and a holder of the analytics
 *   grant alone read-only; nobody else.
 * - `PUT` refuses a measure beyond plain views while the privacy notice is not set; refuses a new lowering
 *   without its typed sentence, naming each sentence it needs; takes it with the sentence, and does not ask again
 *   for a lowering already held; never lowers a signed-in customer's activity; refuses a version it does not write;
 *   writes one audit row with the lowerings before and after, the sentences typed and whether the business is
 *   established in the strict regions; and puts the groups' words in the ledger (a version changed closes the old
 *   one). A sentence names a site by its app's own name, in the admin's language, and is taken only in the language
 *   it was sent in (the audit row says which); a business in the EU gets the warning the screen shows, in the
 *   language asked; a person-level measure is kept at most 13 months.
 * - `GET /x/choice` tells a page what its visitor is asked at a place, decided for them, and never an id; `POST
 *   /x/choice` from the page's own origin keeps the answers in the signed cookie and counts each in the ledger by its
 *   words' version, once per change of mind; another origin is refused; "Don't measure my visits" stops every measure
 *   but plain views; the setting is never portable, so an import cannot lower anything.
 */
import { KIT_LEGAL_SCOPE, VISIT_WORDING_AWAITS_LEGAL_READ, visitBannerWords, visitLoweringWarning } from '@adminium/legal-kit';
import { SETTINGS_REGISTRY, paymentSettingsRepo, rolesRepo, settingsRepo, viewLedgerRepo, type AnalyticsTracking } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PAY_PAGE_DOC, payPageSchema } from '../src/routes/payments/ways.js';
import { CHOICE_COOKIE_PLAIN } from '../src/views/choice.js';
import { EVERY_INSTALL, translationsRepo } from '@adminium/meta';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'uuid', role: 'pk' };
const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'counted',
  name: 'Counted',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'Counted.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.3.0' },
  requiredSchema: { prefixed: true, tables: [{ ref: 'notes', keyField: 'title', columns: [id, { ref: 'title', type: 'text', maxLength: 80, nullable: true }] }] },
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@notes:read', 'page:@notes:view'] }],
  pages: [{ ref: 'notes', template: 'page-crud', title: { key: 't', fallback: 'Notes' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'notes' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

const HOST = 'shop.meridian.example';
type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`what is counted, and what a visitor said [meta ${engine.name}]`, () => {
    let handle: MetaHandle;
    let s: WholeServer;
    const tracking = async (): Promise<AnalyticsTracking> => settingsRepo(s.meta).get('analytics.tracking');
    const put = (body: unknown) => s.send('owner', 'PUT', '/api/v1/analytics/tracking', body);
    const withOn = (base: AnalyticsTracking, ids: readonly string[]): AnalyticsTracking => {
      const next = structuredClone(base);
      for (const one of ids) next.signals[one as keyof AnalyticsTracking['signals']].on = true;
      return next;
    };

    beforeAll(async () => {
      handle = await engine.make();
      s = await wholeServer('sqlite', app(), { meta: handle.meta, people: { ana: [], clerk: ['clerk'] } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
    });

    it('is read by the privacy grant as editable, by the analytics grant alone read-only, and by nobody else', async () => {
      const owner = await s.get('owner', '/api/v1/analytics/tracking');
      expect(said(owner), owner.body).toBe('ok');
      expect((owner.json() as Doc).data).toMatchObject({ editable: true, lowerings: [], noticeReady: false });
      // The country table ships in the repo, so whether it is loaded depends on the host, not this test.
      const table = ((owner.json() as Doc).data as { countryTable: { state: string; month: string | null } }).countryTable;
      expect(table.month).toEqual(table.state === 'ready' ? expect.stringMatching(/^\d{4}-\d{2}$/) : null);
      expect(said(await s.get('ana', '/api/v1/analytics/tracking'))).toBe('403 FORBIDDEN');
      const marketer = await rolesRepo(s.meta).create({ slug: 'marketer', name: 'Marketer' });
      expect(said(await s.send('owner', 'PUT', `/api/v1/roles/${marketer.id}/permissions`, { grants: ['system:analytics:view'] }))).toBe('ok');
      await rolesRepo(s.meta).assignToUser(s.ids['ana']!, marketer.id);
      const ana = await s.get('ana', '/api/v1/analytics/tracking');
      expect(said(ana), ana.body).toBe('ok');
      expect((ana.json() as Doc).data.editable).toBe(false);
      expect(said(await s.send('ana', 'PUT', '/api/v1/analytics/tracking', { tracking: await tracking() }))).toMatch(/^403/);
      expect(said(await s.get('clerk', '/api/v1/analytics/tracking'))).toBe('403 FORBIDDEN');
    });

    it('refuses a measure beyond plain views while the privacy notice is not set', async () => {
      // A fresh install starts on the full Counts: back to plain views (turning off needs no notice).
      const plain = structuredClone(await tracking());
      for (const one of Object.values(plain.signals)) one.on = false;
      plain.signals.views.on = true;
      expect(said(await put({ tracking: plain }))).toBe('ok');
      const res = await put({ tracking: withOn(await tracking(), ['views', 'visitors']) });
      expect(said(res)).toBe('409 TRACKING_NEEDS_NOTICE');
      expect((res.json() as Doc).error.details.measures).toEqual(['visitors']);
      await settingsRepo(s.meta).set('privacy.businessName', 'Meridian Workplace Ltd');
      await settingsRepo(s.meta).set('privacy.noticeUrl', 'https://www.meridian.example/privacy');
      expect(said(await put({ tracking: withOn(await tracking(), ['views', 'visitors']) }))).toBe('ok');
      expect((await tracking()).signals.visitors.on).toBe(true);
    });

    it('asks a typed sentence for each new lowering, checked here, once', async () => {
      const ledgerBefore = await viewLedgerRepo(s.meta).versions();
      const next = withOn(await tracking(), ['measure', 'referrer']);
      next.signals.measure.consent = 'none';
      next.regions = [{ name: 'Americas', countries: ['US', 'CA'], consent: { referrer: 'none' } }];
      const refused = await put({ tracking: next });
      expect(said(refused)).toBe('422 TRACKING_SENTENCE_NEEDED');
      const needed = (refused.json() as Doc).error.details.needed as { key: string; sentence: string }[];
      expect(needed.map((one) => one.key)).toEqual(['measure|server|none', 'referrer|region:Americas|none']);
      expect(needed.map((one) => one.sentence)).toEqual([
        'Outside the EU, the EEA, the UK and Switzerland, count screen size, time on page and scrolling without asking first. I am the controller and this is my decision.',
        'Outside the EU, the EEA, the UK and Switzerland, count the full referring address in the region "Americas" without asking first. I am the controller and this is my decision.',
      ]);
      // No business country: no warning.
      expect((refused.json() as Doc).error.details.warning).toBeNull();
      // One right and one wrong is still a refusal: the whole change waits.
      const half = await put({ tracking: next, sentences: { [needed[0]!.key]: needed[0]!.sentence, [needed[1]!.key]: 'I accept.' } });
      expect((half.json() as Doc).error.details.needed.map((one: Doc) => one.key)).toEqual([needed[1]!.key]);
      // Typed with other spaces and case, without the last full stop: taken.
      const sentences = Object.fromEntries(needed.map((one) => [one.key, `  ${one.sentence.toUpperCase().replace(/\.$/, '')}  `]));
      const taken = await put({ tracking: next, sentences });
      expect(said(taken), taken.body).toBe('ok');
      expect((taken.json() as Doc).data.lowerings.map((one: Doc) => one.key)).toEqual(['measure|server|none', 'referrer|region:Americas|none']);
      // Held already: saving it again asks nothing.
      expect(said(await put({ tracking: await tracking() }))).toBe('ok');
      // Who lowered each and when, from the audit log: the change that brought it, not a later save.
      const read = (await s.get('owner', '/api/v1/analytics/tracking')).json() as Doc;
      const by = (read.data.lowerings as Doc[]).map((one) => one.changed);
      expect(by.every((one) => one !== null && typeof one.by === 'string' && one.by !== '' && typeof one.at === 'number')).toBe(true);
      expect(read.data.changed.at).toBeGreaterThanOrEqual(by[0].at);
      // The places: landing pages and forms always, then each place the setting names.
      expect((read.data.places as Doc[]).slice(0, 2)).toEqual([
        { door: 'pages', kind: 'pages', name: '' },
        { door: 'forms', kind: 'forms', name: '' },
      ]);
      // The audit row: before, after, the sentences typed.
      const rows = await s.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', '=', 'analytics.tracking.update').execute();
      const last = rows.map((row) => (typeof row.changes === 'string' ? JSON.parse(row.changes) : row.changes) as Doc).find((one) => (one.after.sentences as unknown[]).length > 0)!;
      expect(last.before.lowerings).toEqual([]);
      expect(last.after.lowerings).toEqual(['measure|server|none', 'referrer|region:Americas|none']);
      expect(last.after.sentences.map((one: Doc) => one.key)).toEqual(['measure|server|none', 'referrer|region:Americas|none']);
      expect(last.after).toMatchObject({ businessCountry: null, businessInStrictRegion: false });
      // The measure group asks for more now: its old words closed, the new ones open.
      const ledger = await viewLedgerRepo(s.meta).versions();
      const measure = ledger.filter((one) => one.group === 'measure');
      expect(measure.filter((one) => one.toAt === null)).toHaveLength(1);
      expect(measure.length).toBeGreaterThan(ledgerBefore.filter((one) => one.group === 'measure').length);
      expect(ledger.filter((one) => one.group === 'remember' && one.toAt === null)).toHaveLength(1);
    });

    it('names a site by its app\'s own name, in the admin\'s language, and warns a business established where the GDPR follows it', async () => {
      const next = structuredClone(await tracking());
      next.doors = { ...next.doors, 'site:counted': { clicks: { consent: 'none' } } };
      const english = await put({ tracking: next });
      expect(((english.json() as Doc).error.details.needed as { sentence: string }[])[0]!.sentence).toBe(
        'Outside the EU, the EEA, the UK and Switzerland, count clicks on your site Counted without asking first. I am the controller and this is my decision.',
      );
      const refused = await put({ tracking: next, locale: 'de-DE' });
      expect(said(refused)).toBe('422 TRACKING_SENTENCE_NEEDED');
      expect((refused.json() as Doc).error.details.locale).toBe('de-DE');
      const [needed] = (refused.json() as Doc).error.details.needed as { key: string; sentence: string }[];
      expect(needed).toMatchObject({ key: 'clicks|door:site:counted|none' });
      expect(needed!.sentence).toBe(
        'Außerhalb der EU, des EWR, des Vereinigten Königreichs und der Schweiz Klicks auf Ihrer Website Counted ohne vorher zu fragen zählen. Ich bin der Verantwortliche und dies ist meine Entscheidung.',
      );
      // Read in a language, the lowerings held are said in it too.
      const french = (await s.get('owner', '/api/v1/analytics/tracking?locale=fr-FR')).json() as Doc;
      for (const held of french.data.lowerings as { sentence: string }[]) expect(held.sentence).toMatch(/^Hors de l’UE/);
      // A business in Ireland: the warning comes with every read, in the language asked, and with the audit row.
      await paymentSettingsRepo(s.meta).set(PAY_PAGE_DOC, payPageSchema, { shopName: 'Meridian', logoFileId: null, contactEmail: null, contactPhone: null, shopCountry: 'IE', showLines: true });
      const read = (await s.get('owner', '/api/v1/analytics/tracking?locale=de-DE')).json() as Doc;
      expect(read.data).toMatchObject({ locale: 'de-DE', business: { country: 'IE', inStrictRegion: true, warning: visitLoweringWarning('de-DE') } });
      expect(((await put({ tracking: next, locale: 'fr-FR' })).json() as Doc).error.details.warning).toBe(visitLoweringWarning('fr-FR'));
      // The German sentence is taken in the language it was sent in, not in another.
      expect(said(await put({ tracking: next, sentences: { [needed!.key]: needed!.sentence } }))).toBe('422 TRACKING_SENTENCE_NEEDED');
      const taken = await put({ tracking: next, sentences: { [needed!.key]: needed!.sentence.toLowerCase() }, locale: 'de-DE' });
      expect(said(taken), taken.body).toBe('ok');
      expect((taken.json() as Doc).data).toMatchObject({ locale: 'de-DE', business: { warning: visitLoweringWarning('de-DE') } });
      const rows = await s.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', '=', 'analytics.tracking.update').execute();
      const changes = rows.map((row) => (typeof row.changes === 'string' ? JSON.parse(row.changes) : row.changes) as Doc);
      const row = changes.find((one) => (one.after.sentences as Doc[]).some((typed) => typed.key === needed!.key))!;
      expect(row.after).toMatchObject({ businessCountry: 'IE', businessInStrictRegion: true });
      // The audit row keeps the sentence as typed and the language it was typed in.
      expect((row.after.sentences as Doc[]).find((typed) => typed.key === needed!.key)).toEqual({ key: needed!.key, sentence: needed!.sentence.toLowerCase(), locale: 'de-DE' });
      // A business in the United States: no warning.
      await paymentSettingsRepo(s.meta).set(PAY_PAGE_DOC, payPageSchema, { shopName: 'Meridian', logoFileId: null, contactEmail: null, contactPhone: null, shopCountry: 'US', showLines: true });
      expect(((await s.get('owner', '/api/v1/analytics/tracking')).json() as Doc).data.business).toEqual({ country: 'US', inStrictRegion: false, warning: null });
    });

    it('keeps a person-level measure at most 13 months, whatever is sent', async () => {
      const next = structuredClone(await tracking());
      next.signals.perVisitor.months = 36;
      next.signals.customer.months = 24;
      expect(said(await put({ tracking: next }))).toBe('ok');
      const kept = await tracking();
      expect([kept.signals.perVisitor.months, kept.signals.customer.months]).toEqual([13, 13]);
      expect(await settingsRepo(s.meta).get('privacy.visitsMonths')).toBe(13);
    });

    it('names a place the setting holds by its app\'s name', async () => {
      const next = structuredClone(await tracking());
      next.doors = { ...next.doors, 'app:counted': { device: { on: true } } };
      expect(said(await put({ tracking: next }))).toBe('ok');
      const read = (await s.get('owner', '/api/v1/analytics/tracking')).json() as Doc;
      expect(read.data.places).toContainEqual({ door: 'app:counted', kind: 'app', name: 'Counted' });
      next.doors = {};
      expect(said(await put({ tracking: next }))).toBe('ok');
    });

    it('never lowers a signed-in customer\'s activity, and takes only its own version', async () => {
      const next = structuredClone(await tracking());
      next.signals.customer.consent = 'notice';
      const res = await put({ tracking: next, sentences: {} });
      expect(said(res)).toBe('422 VALIDATION_FAILED');
      expect(said(await put({ tracking: { ...(await tracking()), v: 2 } }))).toBe('422 VALIDATION_FAILED');
      expect(said(await put({ tracking: { v: 1, preset: 'off' } }))).toBe('422 VALIDATION_FAILED');
    });

    it('is never carried by an export or an import', () => {
      expect(SETTINGS_REGISTRY['analytics.tracking'].portable).not.toBe(true);
    });

    it('tells a page what its visitor is asked, and keeps their answers in the signed cookie and the ledger', async () => {
      const ask = (cookie?: string) => s.app.inject({ method: 'GET', url: '/x/choice?door=pages', remoteAddress: '203.0.113.7', headers: { host: HOST, ...(cookie === undefined ? {} : { cookie }) } });
      const first = (await ask()).json() as Doc;
      expect(first).toMatchObject({ state: 'ok', ask: ['measure'], footer: true, optOut: false, said: {}, held: false, since: {}, awaitingLegalRead: VISIT_WORDING_AWAITS_LEGAL_READ });
      // The banner's words come only when asked for in a language, and never while they wait for a legal read.
      expect(first.words).toBeUndefined();
      const worded = (await s.app.inject({ method: 'GET', url: '/x/choice?door=pages&language=de-DE', remoteAddress: '203.0.113.7', headers: { host: HOST } })).json() as Doc;
      if (VISIT_WORDING_AWAITS_LEGAL_READ) expect(worded.words).toBeUndefined();
      // With them, the privacy notice's address the measures above were allowed by, for the banner's link.
      else expect(worded).toMatchObject({ words: visitBannerWords('de-DE'), privacyNotice: 'https://www.meridian.example/privacy' });
      // In a language the kit does not ship, the banner reads what a person wrote there, the English where nobody did.
      await translationsRepo(s.meta).upsert({ scope: KIT_LEGAL_SCOPE, install: EVERY_INSTALL, locale: 'pl_PL', namespace: 'shared', key: 'visitBanner.acceptAll', value: 'Akceptuj wszystkie' });
      const polish = (await s.app.inject({ method: 'GET', url: '/x/choice?door=pages&language=pl-PL', remoteAddress: '203.0.113.7', headers: { host: HOST } })).json() as Doc;
      if (!VISIT_WORDING_AWAITS_LEGAL_READ) expect(polish.words).toEqual(visitBannerWords('pl-PL', { 'visitBanner.acceptAll': 'Akceptuj wszystkie' }));
      if (!VISIT_WORDING_AWAITS_LEGAL_READ) expect(polish.words.rejectAll).toBe(visitBannerWords('en-US').rejectAll);
      expect(first.decisions).toMatchObject({ views: 'count', visitors: 'count', measure: 'ask', referrer: 'ask' });
      expect(JSON.stringify(first)).not.toMatch(/"id"/);
      const answer = (payload: Record<string, unknown>, headers: Record<string, string> = { origin: `http://${HOST}` }, cookie?: string) =>
        s.app.inject({ method: 'POST', url: '/x/choice', remoteAddress: '203.0.113.7', headers: { host: HOST, ...headers, ...(cookie === undefined ? {} : { cookie }) }, payload });
      expect((await answer({ door: 'pages', groups: { measure: 'yes' } }, {})).statusCode).toBe(403);
      expect((await answer({ door: 'pages', groups: { measure: 'yes' } }, { origin: 'https://elsewhere.example' })).statusCode).toBe(403);
      const yes = await answer({ door: 'pages', groups: { measure: 'yes' } });
      expect(yes.statusCode, yes.body).toBe(200);
      expect((yes.json() as Doc).decisions.measure).toBe('count');
      const set = ([] as string[]).concat(yes.headers['set-cookie'] as string | string[]).find((one) => one.startsWith(`${CHOICE_COOKIE_PLAIN}=`))!;
      expect(set).toMatch(/HttpOnly; SameSite=Lax/);
      const cookie = set.split(';')[0]!;
      const held = (await ask(cookie)).json() as Doc;
      expect(held).toMatchObject({ ask: [], said: { measure: 'yes' }, decisions: { measure: 'count' }, held: true });
      expect(Math.abs(Date.now() - held.since.measure)).toBeLessThan(60_000);
      // The same answer again counts nothing more; a change of mind counts once.
      await answer({ door: 'pages', groups: { measure: 'yes' } }, undefined, cookie);
      const no = await answer({ door: 'pages', groups: { measure: 'no' }, optOut: true }, undefined, cookie);
      const after = ([] as string[]).concat(no.headers['set-cookie'] as string | string[]).find((one) => one.startsWith(`${CHOICE_COOKIE_PLAIN}=`))!.split(';')[0]!;
      expect((await ask(after)).json()).toMatchObject({ optOut: true, said: { measure: 'no' }, decisions: { views: 'count', visitors: 'skip', measure: 'skip' } });
      const today = new Date().toISOString().slice(0, 10);
      const days = await viewLedgerRepo(s.meta).days({ from: today, to: today });
      expect(days.filter((one) => one.group === 'measure').reduce((sum, one) => ({ yes: sum.yes + one.yes, no: sum.no + one.no }), { yes: 0, no: 0 })).toEqual({ yes: 1, no: 1 });
      // A cookie this server did not sign says nothing.
      // (The first character of its MAC changed: a base64 text's last character may carry bits no decoder reads.)
      const forged = cookie.split('=')[1]!.replace(/\.(.)/, (_, first: string) => `.${first === 'A' ? 'B' : 'A'}`);
      expect((await ask(`${CHOICE_COOKIE_PLAIN}=${forged}`)).json()).toMatchObject({ said: {}, ask: ['measure'] });
      expect((await s.app.inject({ method: 'GET', url: '/x/choice?door=nowhere', headers: { host: HOST } })).statusCode).toBe(422);
    });

    it('deletes a door\'s history under the privacy grant alone, with an audit row', async () => {
      await s.meta.db
        .insertInto('adminium_view_months')
        .values([
          { installId: 'mf_x', kind: 'site-page', thing: 'p1', place: '', door: 'site:bakery', month: '2025-01', dim: '', value: '', views: 9, visitorDays: 0 },
          { installId: 'mf_x', kind: 'page', thing: 'home', place: '', door: 'pages', month: '2025-01', dim: '', value: '', views: 4, visitorDays: 0 },
        ])
        .execute();
      expect(said(await s.send('ana', 'DELETE', '/api/v1/analytics/history?door=site:bakery', undefined))).toMatch(/^403/);
      expect(said(await s.send('owner', 'DELETE', '/api/v1/analytics/history?door=nowhere', undefined))).toMatch(/^422/);
      const res = await s.send('owner', 'DELETE', '/api/v1/analytics/history?door=site:bakery', undefined);
      expect(said(res), res.body).toBe('ok');
      expect((res.json() as Doc).data).toEqual({ door: 'site:bakery', deleted: { months: 1, days: 0, breakdowns: 0, visitors: 0 } });
      expect((await s.meta.db.selectFrom('adminium_view_months').select('door').execute()).map((row) => row.door)).toEqual(['pages']);
      const audit = await s.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', '=', 'analytics.history.delete').execute();
      expect(audit).toHaveLength(1);
    });
  });
}

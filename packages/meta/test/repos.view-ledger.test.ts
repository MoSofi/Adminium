// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The wording ledger (wave 0168) on every available dialect: showing a group's words opens a version once
 * and closes the group's other open one; showing an older version again opens it again; an answer adds to its
 * version's day, from many callers at once; the widths are held. And, with no store, a setting's lowerings: the server's, each place's and each region's asking below its class, and GPC no longer honoured, each with
 * its own key and sentence, matched whatever the case and spaces.
 */
import { describe, expect, it } from 'vitest';

import {
  LEDGER_GROUP_WIDTH,
  LEDGER_VERSION_WIDTH,
  SENTENCE_LOCALES,
  SIGNAL_IDS,
  loweringKey,
  loweringSentence,
  loweringsOf,
  placeWords,
  sentenceLocaleOf,
  sentenceMatches,
  trackingWith,
  viewLedgerRepo,
} from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const V1 = `g-${'1'.repeat(24)}`;
const V2 = `g-${'2'.repeat(24)}`;

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`the wording ledger [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);

    it('opens a version once, closes the group\'s other one, and opens an older one again', async () => {
      const ledger = viewLedgerRepo(meta());
      expect(await ledger.show('measure', V1, { signals: { measure: { on: true } } }, 1_000)).toBe(true);
      expect(await ledger.show('measure', V1, {}, 2_000)).toBe(false);
      expect(await ledger.show('remember', V1, {}, 2_000)).toBe(true);
      expect(await ledger.show('measure', V2, {}, 3_000)).toBe(true);
      expect(await ledger.versions()).toEqual([
        { group: 'measure', version: V1, fromAt: 1_000, toAt: 3_000, snapshot: { signals: { measure: { on: true } } } },
        { group: 'measure', version: V2, fromAt: 3_000, toAt: null, snapshot: {} },
        { group: 'remember', version: V1, fromAt: 2_000, toAt: null, snapshot: {} },
      ]);
      await ledger.show('measure', V1, {}, 4_000);
      const measure = (await ledger.versions()).filter((one) => one.group === 'measure');
      expect(measure.map((one) => [one.version, one.toAt])).toEqual([
        [V1, null],
        [V2, 4_000],
      ]);
    });

    it('adds answers to a version\'s day, from many callers at once', async () => {
      const ledger = viewLedgerRepo(meta());
      await Promise.all(Array.from({ length: 8 }, (_, i) => ledger.answer('measure', V1, '2026-12-10', i % 4 === 0 ? 'no' : 'yes')));
      await ledger.answer('measure', V2, '2026-12-10', 'yes');
      await ledger.answer('measure', V1, '2026-12-11', 'no');
      expect(await ledger.days({ from: '2026-12-10', to: '2026-12-10' })).toEqual([
        { group: 'measure', version: V1, day: '2026-12-10', yes: 6, no: 2 },
        { group: 'measure', version: V2, day: '2026-12-10', yes: 1, no: 0 },
      ]);
      await expect(ledger.answer('measure', V1, '10.12.2026', 'yes')).rejects.toThrow(/YYYY-MM-DD/);
    });

    it('holds its widths and refuses one more', async () => {
      const ledger = viewLedgerRepo(meta());
      const group = 'g'.repeat(LEDGER_GROUP_WIDTH);
      const version = 'v'.repeat(LEDGER_VERSION_WIDTH);
      await ledger.show(group, version, {}, 1);
      await ledger.answer(group, version, '2026-12-10', 'yes');
      expect((await ledger.versions()).map((one) => [one.group, one.version])).toEqual([[group, version]]);
      await expect(ledger.show(`${group}x`, version, {}, 1)).rejects.toThrow(/group/);
      await expect(ledger.answer(group, `${version}x`, '2026-12-10', 'yes')).rejects.toThrow(/version/);
    });
  });
}

describe('a setting\'s lowerings', () => {
  it('lists the server\'s, each place\'s and each region\'s asking below its class, and GPC no longer honoured', () => {
    const tracking = trackingWith(['views', 'measure', 'referrer', 'perVisitor'], 1);
    expect(loweringsOf(tracking)).toEqual([]);
    tracking.signals.measure.consent = 'notice';
    // Stricter than its class is no lowering.
    tracking.signals.visitors.consent = 'yes';
    tracking.doors['site:bakery'] = { perVisitor: { consent: 'none' }, referrer: { consent: 'yes' } };
    tracking.regions = [{ name: 'Americas', countries: ['US'], consent: { referrer: 'none', measure: 'yes' } }];
    tracking.leaveOut.honourGpc = false;
    const keys = loweringsOf(tracking).map(loweringKey);
    expect(keys).toEqual(['measure|server|notice', 'perVisitor|door:site:bakery|none', 'referrer|region:Americas|none', 'gpc']);
  });

  it('words each one as the admin types it, matched whatever the case and spaces', () => {
    const one = { kind: 'consent' as const, signal: 'measure' as const, door: null, region: 'Americas', to: 'none' as const };
    const sentence = loweringSentence(one);
    expect(sentence).toBe('Outside the EU, the EEA, the UK and Switzerland, count screen size, time on page and scrolling in the region "Americas" without asking first. I am the controller and this is my decision.');
    expect(sentence).not.toMatch(/liab/i);
    expect(sentenceMatches(`  ${sentence.toUpperCase().replace(/\s/g, '  ')}`, one)).toBe(true);
    expect(sentenceMatches(sentence.replace(/\.$/, ''), one)).toBe(true);
    expect(sentenceMatches(sentence.replace(/"Americas"/, '“Americas”'), one)).toBe(true);
    expect(sentenceMatches('I accept.', one)).toBe(false);
    expect(loweringSentence({ kind: 'gpc' })).toBe('Outside the EU, the EEA, the UK and Switzerland, stop reading Global Privacy Control and Do Not Track as a no. I am the controller and this is my decision.');
  });

  it('names a place in plain words, by its app\'s own name, never by its key', () => {
    const at = (door: 'pages' | 'forms' | `site:${string}` | `app:${string}`, to: 'none' | 'notice' = 'notice') => ({ kind: 'consent' as const, signal: 'referrer' as const, door, region: null, to });
    const names = (door: string): string | null => (door === 'site:marrow-lane' ? 'Marrow  Lane' : door === 'app:shop' ? 'Shop' : null);
    expect(loweringSentence(at('site:marrow-lane'), names)).toBe(
      'Outside the EU, the EEA, the UK and Switzerland, count the full referring address on your site Marrow Lane after telling visitors, who can say no. I am the controller and this is my decision.',
    );
    expect(loweringSentence(at('app:shop', 'none'), names)).toContain('count the full referring address on the customer side of Shop without asking first.');
    expect(loweringSentence(at('pages'), names)).toContain(' on landing pages ');
    expect(loweringSentence(at('forms'))).toContain(' on forms ');
    expect(loweringSentence(at('site:bakery'))).toContain(' on your site bakery ');
    expect(loweringSentence(at('site:bakery'))).not.toContain('site:');
    expect(loweringSentence({ ...at('pages'), door: null })).toContain('count the full referring address after telling visitors');
    expect(placeWords('app:shop', '  ')).toBe('the customer side of shop');
    expect(sentenceMatches(loweringSentence(at('site:marrow-lane'), names), at('site:marrow-lane'), names)).toBe(true);
    expect(sentenceMatches(loweringSentence(at('site:marrow-lane')), at('site:marrow-lane'), names)).toBe(false);
  });

  it('writes each sentence in the admin\'s language, and takes it only in the language it was sent in', () => {
    const names = (door: string): string | null => (door === 'site:marrow-lane' ? 'Marrow Lane' : null);
    const site = { kind: 'consent' as const, signal: 'referrer' as const, door: 'site:marrow-lane' as const, region: null, to: 'none' as const };
    const region = { kind: 'consent' as const, signal: 'measure' as const, door: null, region: 'Americas', to: 'notice' as const };
    expect(loweringSentence(site, names, 'de-DE')).toBe(
      'Außerhalb der EU, des EWR, des Vereinigten Königreichs und der Schweiz die vollständige verweisende Adresse auf Ihrer Website Marrow Lane ohne vorher zu fragen zählen. Ich bin der Verantwortliche und dies ist meine Entscheidung.',
    );
    expect(loweringSentence(region, names, 'fr-FR')).toBe(
      'Hors de l’UE, de l’EEE, du Royaume-Uni et de la Suisse, compter la taille d’écran, le temps passé sur la page et le défilement dans la région « Americas » après avoir informé les visiteurs, qui peuvent refuser. Je suis le responsable du traitement et c’est ma décision.',
    );
    expect(loweringSentence({ kind: 'gpc' }, undefined, 'ar-EG')).toBe(
      'خارج الاتحاد الأوروبي والمنطقة الاقتصادية الأوروبية والمملكة المتحدة وسويسرا، توقف عن قراءة Global Privacy Control وDo Not Track على أنها رفض. أنا المتحكم في البيانات وهذا قراري.',
    );
    // Chinese puts the place before what is counted, with a space beside a Latin name.
    expect(loweringSentence(site, names, 'zh-CN')).toBe('在欧盟、欧洲经济区、英国和瑞士以外，不先征求同意就统计你的网站 Marrow Lane 上的完整来源地址。我是数据控制者，这是我的决定。');
    expect(loweringSentence(region, names, 'zh-TW')).toBe('在歐盟、歐洲經濟區、英國和瑞士以外，在告知訪客（可拒絕）後統計區域「Americas」中的螢幕尺寸、頁面停留時長和捲動。我是資料控制者，這是我的決定。');
    // Every language says who decides, names the place, and never a liability; each has words for every measure.
    for (const locale of SENTENCE_LOCALES) {
      const sentence = loweringSentence(site, names, locale);
      expect(sentence).toContain('Marrow Lane');
      expect(sentence).not.toContain('site:');
      expect(sentence).not.toMatch(/liab|haft|responsabilit/i);
      expect(sentenceMatches(sentence, site, names, locale)).toBe(true);
      for (const signal of SIGNAL_IDS) expect(loweringSentence({ ...site, signal }, names, locale)).not.toContain('undefined');
      // Taken only in its own language.
      if (locale !== 'en-US') expect(sentenceMatches(sentence, site, names, 'en-US')).toBe(false);
    }
    // Typed as people type: other quotes, the comma and full stop of the keyboard, no space beside Chinese.
    expect(sentenceMatches(loweringSentence(region, names, 'fr-FR').replace('« Americas »', '"Americas"'), region, names, 'fr-FR')).toBe(true);
    expect(sentenceMatches(loweringSentence(region, names, 'cs-CZ').replace('„Americas“', '"Americas"'), region, names, 'cs-CZ')).toBe(true);
    expect(sentenceMatches(loweringSentence({ kind: 'gpc' }, undefined, 'ar-EG').replace('،', ','), { kind: 'gpc' }, undefined, 'ar-EG')).toBe(true);
    expect(sentenceMatches('在欧盟、欧洲经济区、英国和瑞士以外,不先征求同意就统计你的网站Marrow Lane上的完整来源地址.我是数据控制者,这是我的决定', site, names, 'zh-CN')).toBe(true);
    // A tag of a language, or of none of the eight.
    expect(sentenceLocaleOf('de_AT')).toBe('de-DE');
    expect(sentenceLocaleOf('zh-Hant')).toBe('zh-TW');
    expect(sentenceLocaleOf('pt-BR')).toBe('en-US');
    expect(sentenceLocaleOf(undefined)).toBe('en-US');
    expect(placeWords('forms', null, 'cs-CZ')).toBe('formulářích');
  });
});

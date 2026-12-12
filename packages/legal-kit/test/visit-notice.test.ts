// SPDX-License-Identifier: MIT
/**
 * The paragraph from the switches and the banner's words per group: every language whole, what the paragraph says for what is on, the
 * legal basis by the asking, and the versions: per group, and the
 * paragraph's own. The words follow the reviewed wording, no longer awaiting a read.
 */
import { describe, expect, it } from 'vitest';

import {
  LOCALES,
  parse,
  VISIT_BANNER_WORDS,
  VISIT_GROUPS,
  VISIT_LOWERING_WARNING,
  VISIT_MEASURE_GROUP,
  VISIT_MEASURES,
  VISIT_MONTH_FEW,
  VISIT_NOTICE_WORDS,
  VISIT_WORDING_AWAITS_LEGAL_READ,
  visitBannerWords,
  visitGroupWords,
  visitLoweringWarning,
  visitNotice,
  visitNoticeVersion,
  visitWordingDigest,
  type VisitNoticeFacts,
} from '../src/index.js';

const FACTS: VisitNoticeFacts = {
  controller: { name: 'Marrow Lane Bakery', address: '4 Marrow Lane,\nDublin', contact: 'hello@marrow.example', dpo: 'dpo@marrow.example' },
  measures: [
    { id: 'country', asking: 'none', months: 13 },
    { id: 'views', asking: 'none', months: 13 },
    { id: 'referrer', asking: 'notice', months: 6, lowered: true },
    { id: 'perVisitor', asking: 'yes', months: 6 },
    { id: 'customer', asking: 'yes', months: 6 },
  ],
  honoursGpc: true,
  cookies: { choice: '__Host-adm_choice', visitor: '__Host-adm_v', days: 180 },
};

const PLAIN: VisitNoticeFacts = { controller: { name: 'Shop' }, measures: [{ id: 'visitors', asking: 'none', months: 13, lowered: true }], honoursGpc: false, cookies: FACTS.cookies };

/** Every string of a record, deep. */
const strings = (value: unknown): string[] => (typeof value === 'string' ? [value] : value !== null && typeof value === 'object' ? Object.values(value).flatMap(strings) : []);

describe('the words', () => {
  it('are whole in every language, each measure and group named', () => {
    for (const record of [VISIT_NOTICE_WORDS, VISIT_BANNER_WORDS]) {
      expect(Object.keys(record).sort()).toEqual([...LOCALES].sort());
      for (const locale of LOCALES) for (const word of strings(record[locale])) expect(word.trim(), locale).not.toBe('');
    }
    for (const locale of LOCALES) {
      expect(Object.keys(VISIT_NOTICE_WORDS[locale].measures)).toEqual([...VISIT_MEASURES]);
      expect(Object.keys(VISIT_BANNER_WORDS[locale].groups)).toEqual([...VISIT_GROUPS]);
    }
    expect(Object.keys(VISIT_MEASURE_GROUP)).toEqual([...VISIT_MEASURES]);
    expect(visitBannerWords('de-DE').acceptAll).toBe('Alle annehmen');
    expect(visitBannerWords('xx').acceptAll).toBe('Accept all');
    // In a language the kit does not ship, what a person wrote there, by id; in one it ships, its own words only.
    expect(visitBannerWords('pl-PL', { 'visitBanner.acceptAll': 'Akceptuj wszystkie' }).acceptAll).toBe('Akceptuj wszystkie');
    expect(visitBannerWords('pl-PL', { 'visitBanner.acceptAll': 'Akceptuj wszystkie' }).rejectAll).toBe(VISIT_BANNER_WORDS['en-US'].rejectAll);
    expect(visitBannerWords('de-DE', { 'visitBanner.acceptAll': 'Changed' }).acceptAll).toBe('Alle annehmen');
    expect(VISIT_WORDING_AWAITS_LEGAL_READ).toBe(false);
    expect(Object.keys(VISIT_LOWERING_WARNING).sort()).toEqual([...LOCALES].sort());
    expect(visitLoweringWarning('de-DE')).toContain('DSGVO');
    expect(visitLoweringWarning('xx')).toBe('Your business is in the EU, the EEA, the UK or Switzerland. The GDPR, and possibly your own country\'s cookie rules, still apply to visitors elsewhere. Lowering this is your decision as the controller.');
  });

  it('give the banner its placeholders in every language: the list of what a yes allows, the day of a yes', () => {
    for (const locale of LOCALES) {
      const words = VISIT_BANNER_WORDS[locale];
      expect(words.withYes.match(/\{[a-z]+\}/g), locale).toEqual(['{list}']);
      expect(words.yesSince.match(/\{[a-z]+\}/g), locale).toEqual(['{date}']);
      for (const [key, word] of Object.entries(words)) if (key !== 'withYes' && key !== 'yesSince' && typeof word === 'string') expect(word, `${locale} ${key}`).not.toMatch(/\{[a-z]+\}/);
    }
  });
});

describe('the paragraph', () => {
  it('names the controller, each measure on with its basis and keeping, the moment the address is used, the cookies and the rights', () => {
    expect(visitNotice(FACTS, 'pl-PL', { 'visitNotice.heading': 'Liczenie odwiedzin' })).toContain('Liczenie odwiedzin');
    expect(visitNotice(FACTS, 'pl-PL')).toBe(visitNotice(FACTS, 'en-US'));
    const text = visitNotice(FACTS, 'en-US');
    expect(text).toContain('Marrow Lane Bakery is responsible for counting visits to this site (the controller). Address: 4 Marrow Lane, Dublin. Contact: hello@marrow.example. Data protection officer: dpo@marrow.example.');
    expect(text).toContain('runs on a server we control. What it counts is not sent to any other company; if a hosting company runs that server for us, it acts only on our instructions. We do not sell or share what we count');
    // In the setting's order, whatever order the facts came in.
    const items = text.split('\n').filter((line) => line.startsWith('- '));
    expect(items.map((line) => line.slice(2, line.indexOf(':')))).toEqual(['Page views', 'Countries', 'Referring pages', 'Remembering your visits', 'What you looked at, signed in', '__Host-adm_choice', '__Host-adm_v']);
    expect(items[0]).toContain('Art. 6(1)(f) GDPR); you may object. Kept for 13 months.');
    expect(items[2]).toContain('we tell you on the page, and you may say no. Kept for 6 months. Outside the EU');
    expect(items[3]).toContain('Legal basis: your consent (Art. 6(1)(a) GDPR');
    expect(items[5]).toBe('- __Host-adm_choice: remembers your answers about visit counting, set only when you answer; 180 days.');
    expect(text).toContain('Your network address is never stored.');
    expect(text).toContain('kept in memory for at most 30 minutes.');
    expect(text).toContain('Monthly totals are kept for good: views per page. They hold nothing about any visitor.');
    expect(text).toContain('we treat it as your objection, as if you had chosen "Don\'t measure my visits"');
    expect(text).toContain('beyond plain page views');
    expect(text).toContain('As a signed-in customer');
    expect(text).toContain('Delete my history');
    expect(text).toContain('Your other rights, such as access and erasure');
    expect(text).toContain('right to complain');
    // The legal texts' own Markdown reads it: a heading, then paragraphs and lists.
    expect(parse(text)[0]).toEqual({ kind: 'heading', level: 2, text: 'Counting visits' });
    expect(parse(text).filter((block) => block.kind === 'list')).toHaveLength(2);
  });

  it('leaves out what is off: no visitor cookie, no cookie-only line, no customer rights, no lowering line where nothing is asked', () => {
    const text = visitNotice(PLAIN, 'en-US');
    expect(text).toContain('Monthly totals are kept for good: the day\'s estimates of different visitors, added up per month.');
    expect(text).not.toContain('"other"');
    expect(text).not.toContain('adm_v');
    expect(text).not.toContain('Delete my history');
    expect(text).not.toContain('signed-in customer');
    expect(text).not.toContain(VISIT_NOTICE_WORDS['en-US'].lowered);
    expect(text).not.toContain('Address:');
    expect(text).toContain('Outside the EU, the EEA, the United Kingdom and Switzerland we do not read Global Privacy Control or Do Not Track; use "Visit counting" instead. Inside them we always treat it as your objection.');
    expect(text).toContain('We do not sell or share what we count');
    const none = visitNotice({ ...PLAIN, measures: [] }, 'en-US');
    expect(none).not.toContain('What we count');
    expect(none).not.toContain('Monthly totals');
  });

  it('names each part kept for good that is on, and the fold of a rare site or campaign only with them', () => {
    const facts: VisitNoticeFacts = { ...PLAIN, measures: (['campaign', 'views', 'source', 'visitors', 'country'] as const).map((id) => ({ id, asking: 'none', months: 13 })) };
    expect(visitNotice(facts, 'en-US')).toContain(
      `Monthly totals are kept for good: views per page, the day's estimates of different visitors, added up per month, the sites visits came from, and the campaigns named in their links. They hold nothing about any visitor. A site or campaign seen fewer than ${String(VISIT_MONTH_FEW)} times in a month is kept only as "other".`,
    );
    const de = visitNotice({ ...facts, measures: facts.measures.filter((one) => one.id === 'views' || one.id === 'source') }, 'de-DE');
    expect(de).toContain('Monatssummen werden dauerhaft aufbewahrt: Aufrufe pro Seite und die Websites, von denen Besuche kamen.');
    expect(de).toContain('seltener als 5-mal');
  });

  it('says "kept for" in the form each language takes for the number, and each cookie\'s own days', () => {
    const months = (n: number): VisitNoticeFacts => ({ ...PLAIN, measures: [{ id: 'views', asking: 'none', months: n }] });
    expect(visitNotice(months(3), 'ar-EG')).toContain('يُحفظ لمدة 3 أشهر.');
    expect(visitNotice(months(6), 'ar-EG')).toContain('يُحفظ لمدة 6 أشهر.');
    expect(visitNotice(months(13), 'ar-EG')).toContain('يُحفظ لمدة 13 شهرًا.');
    expect(visitNotice(months(3), 'cs-CZ')).toContain('Uchovává se 3 měsíce.');
    expect(visitNotice(months(6), 'cs-CZ')).toContain('Uchovává se 6 měsíců.');
    expect(visitNotice(months(6), 'de-DE')).toContain('Gespeichert für 6 Monate.');
    const apart = visitNotice({ ...FACTS, cookies: { ...FACTS.cookies, visitorDays: 90 } }, 'en-US');
    expect(apart).toContain('__Host-adm_choice: remembers your answers about visit counting, set only when you answer; 180 days.');
    expect(apart).toContain('__Host-adm_v: remembers your visits, only after you said yes; 90 days.');
  });

  it('names the footer link and "Don\'t measure my visits" as the banner says them, in every language', () => {
    for (const locale of LOCALES) {
      const notice = VISIT_NOTICE_WORDS[locale];
      const banner = VISIT_BANNER_WORDS[locale];
      for (const line of [notice.object, notice.gpcOff, notice.cookieOnly]) expect(line, locale).toContain(banner.footerLink);
      for (const line of [notice.object, notice.gpcOn]) expect(line, locale).toContain(banner.optOut);
      expect(notice.cookieOnly, locale).toContain(banner.deleteHistory);
      expect(notice.basisConsent, locale).toContain('PECR');
    }
  });

  it('is written in every language, and in English for one it does not know', () => {
    for (const locale of LOCALES) {
      const text = visitNotice(FACTS, locale);
      expect(text.startsWith(`## ${VISIT_NOTICE_WORDS[locale].heading}\n`), locale).toBe(true);
      expect(text, locale).toContain('Marrow Lane Bakery');
      expect(text, locale).not.toMatch(/\{[a-z]+\}/);
    }
    expect(visitNotice(FACTS, 'xx-YY')).toBe(visitNotice(FACTS, 'en-US'));
  });
});

describe('the versions', () => {
  it('one per group, apart and steady', () => {
    const versions = VISIT_GROUPS.map(visitWordingDigest);
    expect(new Set(versions).size).toBe(3);
    for (const one of versions) expect(one).toMatch(/^w1-[0-9a-f]{16}$/);
    expect(VISIT_GROUPS.map(visitWordingDigest)).toEqual(versions);
  });

  it('gives every word a group\'s version covers, in every language, for the ledger to keep', () => {
    const remember = visitGroupWords('remember');
    expect(Object.keys(remember)).toEqual([...LOCALES]);
    expect(remember['en-US'].group).toEqual(VISIT_BANNER_WORDS['en-US'].groups.remember);
    expect(Object.keys(remember['en-US'].measures)).toEqual(['perVisitor']);
    expect(Object.keys(visitGroupWords('measure')['fr-FR'].measures)).toEqual(['referrer', 'measure', 'clicks', 'appScreens']);
    expect(remember['ar-EG'].title).toBe('هل تسمح لنا بقياس زيارتك؟');
    expect(remember['de-DE'].shared.object).toBe(VISIT_NOTICE_WORDS['de-DE'].object);
    expect(remember['de-DE'].shared).not.toHaveProperty('measures');
  });

  it('moves the paragraph\'s with a switch, a keeping, the controller or GPC, never with the order or the language', () => {
    const base = visitNoticeVersion(FACTS);
    expect(base).toMatch(/^n-[0-9a-f]{16}$/);
    expect(visitNoticeVersion({ ...FACTS, measures: [...FACTS.measures].reverse() })).toBe(base);
    expect(visitNoticeVersion({ ...FACTS, controller: { ...FACTS.controller, address: '4  Marrow Lane, Dublin' } })).toBe(base);
    for (const other of [
      { ...FACTS, measures: FACTS.measures.slice(1) },
      { ...FACTS, measures: FACTS.measures.map((one) => (one.id === 'views' ? { ...one, months: 24 } : one)) },
      { ...FACTS, controller: { name: 'Another bakery' } },
      { ...FACTS, honoursGpc: false },
    ]) {
      expect(visitNoticeVersion(other)).not.toBe(base);
    }
  });
});

// SPDX-License-Identifier: MIT
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { EU_LANGUAGES, GUARANTEE_NOTICE, LOCALES, NOTICE_LANGUAGES, noticeLanguageOf, noticeLink } from '../src/index.js';

const FOLDER = new URL('../notice/', import.meta.url);
const file = (language: string): Buffer => readFileSync(new URL(`${language}.svg`, FOLDER));

/** The files as the Commission published them: a change of one byte is a change of a notice nobody may change. */
const PUBLISHED: Record<string, string> = {
  bg: '1b67aa1bb8772a2853933320d4619259b243edef4b341139008c77e313c4488b',
  cs: 'd75dea8d7714cd79674b8914b7faed461459d823adb9f66a0b98046755bd861e',
  da: '0aa1ac72eacfd370257e2c6665b4a3947f5769a4b134673ffc450e6d9e76b109',
  de: '2b9ed4bb7c0033a7377d0b8d4768eee8e051a360cff3ff941ff40614cc7506cd',
  el: 'b18563c25be521aea5505c258fda0338981423e10b207b100fcfc6d134a7e99e',
  en: 'a74177b94db70118753b5a7dfcdbae41272d34a92c752845ef12f06b8bfca13b',
  es: '30043bd96bd07b75944dae8d45ebfa14486fc8f9f11058bf7c6edf42b8cda78f',
  et: '2675349d30f9767e51a8d65b59d313cd3ffb293ae8b7873c77fce766b1e93b7e',
  fi: '82faac3bc0cbd31eafc2ecb8ec64a401742c5cad58ccbc21b1f920bcff034f66',
  fr: '201ae78e8e13a61583fda49c62cb6a153eb21b05b162a23ea26764b4c7d807d2',
  ga: '3fca4c21cbf6fd4ba4cef122a80a410ababfb4618e2546187f27616544c86761',
  hr: 'a69065f54e2cb1d1890624747b76c85e9c265116e6730522d30105138180abc2',
  hu: 'e42db93cfab3cbb25b56bad9fe2a86b1286e7222dd2a8d2fc0c092a5f066a027',
  it: 'aa6f957145ec3ba348e4496248dfe144c061e817658d87944187075855e06862',
  lt: '30732ec9ae1a7b8467e26dcbf375a05124c2b2312d46da7444c6dca1807b28eb',
  lv: '94e4abc093fead7dc731ec3fbcbc58e8b35487f69ea8af57c4d3aa194fbf3052',
  mt: 'adcb951afc6f47d5545c6ca358a40032ebce44a427cb70b971bbff50046be5af',
  nl: 'ec399e404e7f7bdcbe39338e5fef2e0d8a2693b24f5e1aa08f1a22bbe7d31e63',
  pl: '9c9a39ec475148e2942abdecc49bd7978351b6e7cd1bc099971ed0e6f7337a12',
  pt: 'dd27ef0f6e585c2bde1fb3fd6f37bd95fb17460e061cbb53299331dd4262f8ab',
  ro: 'f5b15e528851045460ee52070ef7ca5a4139173237568fd64c6b4526cd81bb43',
  sk: '941749396c3f04a62b1af88180c7db6ac11611e0f23f2bba9f7511607f3baab3',
  sl: '313fc1208790415268da94e9fd9e851c4e3ca2c2e7b31f96a73938abff4256fc',
  sv: 'e96e35e44b879cd39b542d3137d63bf85e29f2157a90412f215d2da8cda34159',
};

describe("the EU's notice on the legal guarantee", () => {
  it('is there in every official EU language, unchanged', () => {
    expect(readdirSync(FOLDER).filter((name) => name.endsWith('.svg')).sort()).toEqual(NOTICE_LANGUAGES.map((one) => `${one}.svg`));
    for (const language of NOTICE_LANGUAGES) expect(createHash('sha256').update(file(language)).digest('hex'), language).toBe(PUBLISHED[language]);
  });

  it('is the colour version, and nothing in it runs or is fetched', () => {
    for (const language of NOTICE_LANGUAGES) {
      const svg = file(language).toString('utf8');
      expect(svg, language).toContain('#003399');
      expect(svg, language).not.toMatch(/<script|<foreignObject|\son[a-z]+\s*=|@import/i);
      for (const [, at] of svg.matchAll(/<(?:image|use)[^>]*?href="([^"]*)"/g)) expect(at, language).toMatch(/^(#|data:image\/)/);
    }
  });

  it('links where the notice itself leads', () => {
    for (const language of NOTICE_LANGUAGES) {
      const own = [...file(language).toString('utf8').matchAll(/<a href="([^"]+)"/g)].map((found) => found[1]);
      expect(own, language).toEqual([noticeLink(language)]);
    }
  });

  it('is given in the reader’s language, else in English, and says so', () => {
    expect(noticeLanguageOf('de-AT')).toBe('de');
    expect(noticeLanguageOf('PL')).toBe('pl');
    expect(noticeLanguageOf('ar-EG')).toBe('en');
    expect(noticeLanguageOf('')).toBe('en');
    for (const locale of LOCALES) expect(GUARANTEE_NOTICE[locale].translation === null, locale).toBe(EU_LANGUAGES.includes(locale));
  });
});

// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import { LEGAL_NEED_WORDS, legalNeedLines, LOCALES } from '../src/index.js';

describe('what an install still needs, in words', () => {
  it('has every word in every language, none empty', () => {
    expect(Object.keys(LEGAL_NEED_WORDS).sort()).toEqual([...LOCALES].sort());
    for (const locale of LOCALES) for (const [key, word] of Object.entries(LEGAL_NEED_WORDS[locale])) expect(word.trim(), `${locale} ${key}`).not.toBe('');
  });

  it('says a line per missing text, then the business, then the copy, and where to write them', () => {
    const lines = legalNeedLines({ missing: ['terms', 'privacy', 'terms'], identityMissing: true, importFailed: true }, 'en-US');
    expect(lines).toEqual({
      title: 'Legal texts this app still needs',
      lines: [
        { key: 'terms', text: 'no terms' },
        { key: 'privacy', text: 'no privacy notice' },
        { key: 'identity', text: 'no business identity' },
        { key: 'import', text: 'earlier texts not copied yet' },
      ],
      where: 'Write them in Adminium: Studio › Legal texts.',
    });
    expect(legalNeedLines({ missing: ['legal_notice'] }, 'de-DE')?.lines).toEqual([{ key: 'legal_notice', text: 'kein Impressum' }]);
  });

  it('says nothing when nothing is needed, passes over kinds it does not know, and falls back to English', () => {
    expect(legalNeedLines({ missing: [] }, 'en-US')).toBeNull();
    expect(legalNeedLines(null, 'en-US')).toBeNull();
    expect(legalNeedLines({ missing: ['cookies'], identityMissing: false }, 'en-US')).toBeNull();
    expect(legalNeedLines({ missing: ['withdrawal_info'] }, 'xx-YY')?.lines[0]?.text).toBe('no withdrawal information');
  });
});

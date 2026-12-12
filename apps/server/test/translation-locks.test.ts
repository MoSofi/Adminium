// SPDX-License-Identifier: AGPL-3.0-only
import { KIT_ENGLISH, KIT_LEGAL_SCOPE } from '@adminium/legal-kit';
import { describe, expect, it } from 'vitest';

import type { TranslationsFolder } from '../src/translations/folder.js';
import { lockedForMachines, lockedSentence, lockOf } from '../src/translations/locks.js';

const folder = (): TranslationsFolder => ({
  index: { format: 'adminium-translations/1', english: 'en-US', languages: ['en-US', 'de-DE'], partial: [], parts: ['customer'], plural: 'pipe', locked: ['legal.notice'], sensitive: [], accessibleNames: [] },
  words: new Map([['customer', new Map([['en-US', new Map([['legal.notice', 'Our notice'], ['hello', 'Hello']])], ['de-DE', new Map([['legal.notice', 'Unser Hinweis'], ['hello', 'Hallo']])]])]]),
}) as unknown as TranslationsFolder;

describe('locked words', () => {
  it("locks the legal kit's words in its languages, and lets a person write them in another", () => {
    const id = 'email.receipt.subject';
    expect(lockOf(KIT_LEGAL_SCOPE, '', id, 'de-DE', null)).toEqual({ kind: 'legal', shipped: true, english: KIT_ENGLISH[id], part: 'shared' });
    expect(lockOf(KIT_LEGAL_SCOPE, '', id, 'pl-PL', null)?.shipped).toBe(false);
    expect(lockOf(KIT_LEGAL_SCOPE, '', 'no.such.word', 'pl-PL', null)).toBeNull();
  });

  it("locks a package's locked keys where its own files have them, and nothing else of it", () => {
    expect(lockOf('app:shop', '', 'legal.notice', 'de-DE', folder())).toEqual({ kind: 'package', shipped: true, english: 'Our notice', part: 'customer' });
    expect(lockOf('app:shop', '', 'legal.notice', 'pl-PL', folder())?.shipped).toBe(false);
    expect(lockOf('app:shop', '', 'hello', 'de-DE', folder())).toBeNull();
    expect(lockOf('app:shop', '', 'legal.notice', 'de-DE', null)).toBeNull();
  });

  it("locks the core's fixed keys everywhere", () => {
    expect(lockOf('workspace', 'email', 'texts.stop', 'de-DE', null)).toEqual({ kind: 'fixed', shipped: true, english: '', part: 'email' });
    expect(lockOf('workspace', 'common', 'appName', 'de-DE', null)).toBeNull();
  });

  it('keeps every locked word from a model and from sending back', () => {
    expect(lockedForMachines(KIT_LEGAL_SCOPE, 'email.receipt.subject', null)).toBe(true);
    expect(lockedForMachines('app:shop', 'legal.notice', folder())).toBe(true);
    expect(lockedForMachines('app:shop', 'hello', folder())).toBe(false);
    expect(lockedSentence('legal', 'Polski')).toBe('I answer for this legal wording in Polski');
    expect(lockedSentence('package', 'Polski')).toBe('I answer for this locked wording in Polski');
  });
});

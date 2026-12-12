// SPDX-License-Identifier: AGPL-3.0-only
/**
 * An add-on's own catalogue, and the two properties that make it safe to hand
 * one to the host: the add-on's words are readable, and no add-on can read
 * another's.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const packageWords = { byScope: new Map<string, Record<string, string>>(), asked: [] as string[] };

import { installTestI18n } from '../i18n/testing.js';
import { addOnNamespaceFor, readEditsFrom, registerMessages } from './messages.js';

readEditsFrom(async (locale, scope) => {
  packageWords.asked.push(`${scope} ${locale}`);
  return packageWords.byScope.get(scope) ?? {};
});

const GERMAN = {
  'en-US': { 'manager.title': 'Invoices', 'editor.save': 'Save invoice' },
  'de-DE': { 'manager.title': 'Rechnungen', 'editor.save': 'Rechnung speichern' },
};

let restore: (() => void) | null = null;
afterEach(() => {
  restore?.();
  restore = null;
});

describe('an add-on catalogue', () => {
  it('reads its own words back, in the running language', () => {
    restore = installTestI18n();
    const t = registerMessages('invoices', GERMAN);
    expect(t('manager.title', 'fallback')).toBe('Invoices');
  });

  it('answers from the fallback when i18n never booted', () => {
    // A unit test harness has no instance. Raw keys on screen would be the
    // alternative, and they are worse than English.
    const t = registerMessages('invoices', GERMAN);
    expect(t('manager.title', 'Invoices')).toBe('Invoices');
  });

  it('cannot read another add-on’s words, even under the same key', () => {
    // The whole reason the caller never names the namespace.
    restore = installTestI18n();
    const invoices = registerMessages('invoices', {
      'en-US': { 'manager.title': 'Invoices' },
    });
    const documents = registerMessages('documents', {
      'en-US': { 'manager.title': 'Documents' },
    });
    expect(invoices('manager.title', 'x')).toBe('Invoices');
    expect(documents('manager.title', 'x')).toBe('Documents');
  });

  it('derives the namespace from the add-on key, never from the add-on', () => {
    expect(addOnNamespaceFor('invoices')).toBe('addon.invoices');
    expect(addOnNamespaceFor('documents')).not.toBe(addOnNamespaceFor('invoices'));
  });

  it('re-registering replaces a key rather than merging the old value back', () => {
    // `addResourceBundle` would keep the stale copy; an upgrade in another tab
    // is exactly when that would bite, and silently.
    restore = installTestI18n();
    registerMessages('invoices', { 'en-US': { 'manager.title': 'Old' } });
    const t = registerMessages('invoices', { 'en-US': { 'manager.title': 'New' } });
    expect(t('manager.title', 'x')).toBe('New');
  });

  it('keeps its words when the running instance is replaced', () => {
    // An override change, a reconnect or a late language switch builds a new
    // instance from the catalogue and the overrides; an add-on registers only
    // once, so its words have to be carried over to the new one.
    restore = installTestI18n();
    const t = registerMessages('keeper', { 'en-US': { 'manager.title': 'Kept' } });
    restore = installTestI18n();
    expect(t('manager.title', 'fallback')).toBe('Kept');
  });

  it('keeps every part of words handed over in parts', () => {
    restore = installTestI18n();
    const first = registerMessages('parts', { 'en-US': { 'list.title': 'Forms' } });
    registerMessages('parts', { 'en-US': { 'editor.title': 'Edit form' } });
    restore = installTestI18n();
    expect(first('list.title', 'x')).toBe('Forms');
    expect(first('editor.title', 'x')).toBe('Edit form');
  });

  it("lays the words people changed here over the add-on's own, and keeps them when the instance is replaced", async () => {
    packageWords.byScope.set('addon:edited', { 'manager.title': 'Our forms' });
    restore = installTestI18n();
    const t = registerMessages('edited', { 'en-US': { 'manager.title': 'Forms', 'list.empty': 'No forms yet' } });
    await vi.waitFor(() => expect(t('manager.title', 'x')).toBe('Our forms'));
    expect(t('list.empty', 'x')).toBe('No forms yet');
    expect(packageWords.asked).toContain('addon:edited en_US');
    // Handed over again (another screen of the add-on): the edit stays on top.
    registerMessages('edited', { 'en-US': { 'manager.title': 'Forms' } });
    expect(t('manager.title', 'x')).toBe('Our forms');
    // A new instance: the add-on's words, the edit over them, and a fresh read of the edits.
    packageWords.byScope.set('addon:edited', {});
    restore = installTestI18n();
    expect(t('manager.title', 'x')).toBe('Our forms');
    await vi.waitFor(() => expect(t('manager.title', 'x')).toBe('Forms'));
  });
});

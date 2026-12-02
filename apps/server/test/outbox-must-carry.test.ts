// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A mail's must-carry blocks (`emailTemplates[].mustCarry`): an operator's
 * edited copy that drops one, or keeps its id and stops reading what it
 * read, is sent with the app's own block added at the end, in the copy's
 * language; an untouched copy, and a template that names none, go as they are.
 */
import { describe, expect, it } from 'vitest';

import { shippedTemplateOf, withMustCarry } from '../src/outbox/must-carry.js';

const terms = { block: 'email.text', id: 'terms', data: { text: 'Terms: {{order.legal.terms}}' }, showWhen: { var: 'order.legal.terms' } };
const form = { block: 'email.text', id: 'form', data: { text: 'Model withdrawal form' } };
const shipped = {
  key: 'shop-received',
  name: 'Order received',
  mustCarry: ['terms', 'form'],
  locales: {
    'en-US': { subject: 'Thanks', blocks: [{ block: 'email.text', id: 'thanks', data: { text: 'Thanks' } }, terms, form] },
    'de-DE': { subject: 'Danke', blocks: [{ block: 'email.text', id: 'thanks', data: { text: 'Danke' } }, { ...terms, data: { text: 'AGB: {{order.legal.terms}}' } }, { ...form, data: { text: 'Muster-Widerrufsformular' } }] },
  },
};

describe("a mail's must-carry blocks", () => {
  it('leaves an untouched copy and a template that names none as they are', () => {
    const copy = { locale: 'en_US', blocks: shipped.locales['en-US'].blocks };
    expect(withMustCarry(copy, shipped as never, 'en_US')).toBe(copy);
    expect(withMustCarry({ locale: 'en_US', blocks: [] }, { ...shipped, mustCarry: undefined } as never, 'en_US').blocks).toEqual([]);
    expect(withMustCarry({ locale: 'en_US', blocks: [] }, null, 'en_US').blocks).toEqual([]);
  });

  it("adds what an edited copy dropped, in the copy's language, after the operator's own words", () => {
    const copy = { locale: 'de_DE', blocks: [{ block: 'email.text', id: 'thanks', data: { text: 'Vielen Dank!' } }] };
    const sent = withMustCarry(copy, shipped as never, 'en_US');
    expect(sent.blocks).toEqual([copy.blocks[0], shipped.locales['de-DE'].blocks[1], shipped.locales['de-DE'].blocks[2]]);
    // A language the app does not ship: US English.
    expect(withMustCarry({ locale: 'fr_FR', blocks: [] }, shipped as never, 'fr_FR').blocks).toEqual([terms, form]);
  });

  it('adds the block beside one that kept its id and stopped reading what it read', () => {
    const copy = { locale: 'en_US', blocks: [{ ...terms, data: { text: 'See our website for the terms.' } }, form] };
    const sent = withMustCarry(copy, shipped as never, 'en_US');
    expect(sent.blocks).toEqual([...copy.blocks, { ...terms, id: 'terms-carried' }]);
  });

  it("finds the app's template by its key, a later install's too", () => {
    const manifest = { emailTemplates: [shipped] };
    expect(shippedTemplateOf(manifest, 'shop-received', { key: 'shop', slug: '' })?.key).toBe('shop-received');
    expect(shippedTemplateOf(manifest, 'shop-b-received', { key: 'shop', slug: 'b' })?.key).toBe('shop-received');
    expect(shippedTemplateOf(manifest, 'shop-other', { key: 'shop', slug: '' })).toBeNull();
    expect(shippedTemplateOf(null, 'shop-received', { key: 'shop', slug: '' })).toBeNull();
  });
});

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A form field's help in each language, and a field shown only while another
 * holds a value: the tick "told about the review e-mail", with the line staff
 * read out, on an order made at the desk. Both are read from their own
 * release; a manifest that uses one says so in its floor.
 */
import { describe, expect, it } from 'vitest';

import { REVIEW_MODERATION_FLOOR, WORD_FLOORS, installFloorWords, validateManifest } from '../src/index.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

function manifest(floor: string, told: Record<string, unknown>) {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'AGPL-3.0-only',
    description: { key: 'd', fallback: 'A shop.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: floor },
    requiredSchema: {
      prefixed: true,
      tables: [{ ref: 'orders', columns: [id, { ref: 'channel', type: 'enum', enum: ['online', 'desk'], default: 'desk' }, { ref: 'told_reviews', type: 'bool', default: false }] }],
    },
    pages: [
      {
        ref: 'shop-orders',
        template: 'page-crud',
        title: { key: 'p', fallback: 'Orders' },
        nav: { group: 'records', icon: 'receipt', order: 1 },
        bindings: { rows: 'orders' },
        config: { form: { v: 2, sections: [{ id: 's1', fields: [{ column: 'channel', control: 'segmented' }, { column: 'told_reviews', control: 'toggle-row', ...told }] }] } },
      },
    ],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  };
}

const SAY = { 'en-US': 'Read out: we e-mail you once to ask for a review.', 'de-DE': 'Vorlesen: Wir bitten Sie einmal per E-Mail um eine Bewertung.' };
const DESK = { field: 'channel', in: ['desk'] };

describe("a form field's help in each language, and a field shown on a condition", () => {
  it('are words read from their release, named where the form writes them', () => {
    expect(WORD_FLOORS['form.helpByLocale']).toBe(REVIEW_MODERATION_FLOOR);
    expect(WORD_FLOORS['form.showWhen']).toBe(REVIEW_MODERATION_FLOOR);
    const words = installFloorWords(manifest(REVIEW_MODERATION_FLOOR, { help: SAY, showWhen: DESK }));
    expect(words).toContainEqual({ word: 'form.helpByLocale', path: 'pages.0.config.form.sections.0.fields.1.help' });
    expect(words).toContainEqual({ word: 'form.showWhen', path: 'pages.0.config.form.sections.0.fields.1.showWhen' });
    // One help text is no new word.
    expect(installFloorWords(manifest('0.3.99', { help: 'Read out' })).map((word) => word.word)).not.toContain('form.helpByLocale');
  });

  it('validate at that floor, and are refused below it with the release that reads them', () => {
    expect(validateManifest(manifest(REVIEW_MODERATION_FLOOR, { help: SAY, showWhen: DESK })).ok).toBe(true);
    for (const told of [{ help: SAY }, { showWhen: DESK }]) {
      const below = validateManifest(manifest('0.3.99', told));
      expect(below.ok).toBe(false);
      expect(below.ok ? '' : below.issues.map((issue) => issue.message).join('\n')).toContain(`read by Adminium ${REVIEW_MODERATION_FLOOR} and later`);
    }
    expect(validateManifest(manifest('0.3.99', { help: 'Read out' })).ok).toBe(true);
  });
});

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The review word's `publish`: how reviews go out and whether the site shows
 * them (two settings of the app), and a person's own yes and name choice
 * along the row's links — each rule broken once on a shop that validates.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, REVIEW_MODERATION_FLOOR, REVIEW_PUBLISH_MODES, validateManifest, WORD_FLOORS } from '../src/index.js';
import { reviewedShopManifest } from './reviews-fixture.js';

type Doc = Record<string, unknown>;
type Shop = Doc & { requiredSchema: { tables: Doc[] }; compatibility: Doc };
const text = (doc: Doc): string => {
  const result = validateManifest(doc);
  return result.ok ? '' : result.issues.map((issue) => `${String(issue.path)}: ${issue.message}`).join('\n');
};
const settings = { ref: 'settings', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'reviews_publish', type: 'enum', enum: ['check', 'hold', 'open'], default: 'hold' }, { ref: 'reviews_public', type: 'bool', default: true }] };
const shop = (edit: (publish: Doc, m: Shop) => void = () => {}): Doc => {
  const m = structuredClone(reviewedShopManifest('shop')) as Shop;
  m.compatibility['minAdminiumVersion'] = REVIEW_MODERATION_FLOOR;
  m.requiredSchema.tables.push(structuredClone(settings));
  const orders = m.requiredSchema.tables.find((table) => table['ref'] === 'orders')!;
  (orders['columns'] as Doc[]).push({ ref: 'may_show', type: 'bool', nullable: true }, { ref: 'show_as', type: 'enum', enum: ['name', 'anonymous'], default: 'anonymous' });
  const publish: Doc = { mode: { table: 'settings', column: 'reviews_publish' }, site: { table: 'settings', column: 'reviews_public' }, mayPublish: ['order_id', 'may_show'], showAs: { path: ['order_id', 'show_as'], name: ['name'] } };
  (m.requiredSchema.tables.find((table) => table['ref'] === 'order_lines')!['review'] as Doc)['publish'] = publish;
  edit(publish, m);
  return m;
};

describe("a review word's publish", () => {
  it('validates as a shop writes it, at its floor', () => {
    expect(REVIEW_PUBLISH_MODES).toEqual(['check', 'hold', 'open']);
    expect(text(shop())).toBe('');
    expect(installFloorWords(shop()).map((found) => found.word)).toContain('table.review.publish');
    expect(WORD_FLOORS['table.review.publish']).toBe(REVIEW_MODERATION_FLOOR);
    expect(text(shop((_, m) => (m.compatibility['minAdminiumVersion'] = '0.4.0-rc.3')))).toContain(REVIEW_MODERATION_FLOOR);
    // Only the two settings are needed.
    expect(
      text(
        shop((publish) => {
          delete publish['mayPublish'];
          delete publish['showAs'];
        }),
      ),
    ).toBe('');
  });

  it('reads how reviews go out from a choice of exactly the three modes', () => {
    expect(text(shop((_, m) => ((m.requiredSchema.tables.find((table) => table['ref'] === 'settings')!['columns'] as Doc[])[1]!['enum'] = ['check', 'open'])))).toContain('says how reviews go out: a choice of check, hold, open');
    expect(text(shop((publish) => (publish['mode'] = { table: 'settings', column: 'reviews_public' })))).toContain('says how reviews go out');
    expect(text(shop((publish) => (publish['mode'] = { table: 'nowhere', column: 'reviews_publish' })))).toContain('"nowhere" is not one of this app\'s tables');
  });

  it('reads whether the site shows reviews, and the person\'s own yes, from yes/no columns', () => {
    expect(text(shop((publish) => (publish['site'] = { table: 'settings', column: 'reviews_publish' })))).toContain('says whether the site shows reviews: a yes/no column');
    expect(text(shop((publish) => (publish['site'] = { table: 'settings', column: 'nothing' })))).toContain('"settings" has no column "nothing"');
    expect(text(shop((publish) => (publish['mayPublish'] = ['order_id', 'show_as'])))).toContain('said their review may be shown: a yes/no column');
  });

  it('names the name choice along links, with at least one value', () => {
    expect(text(shop((publish) => (publish['showAs'] = { path: ['order_id', 'nothing'], name: ['name'] })))).toContain('"orders" has no column "nothing"');
    expect(text(shop((publish) => (publish['showAs'] = { path: ['order_id', 'show_as'], name: [] })))).not.toBe('');
    expect(text(shop((publish) => (publish['extra'] = true)))).not.toBe('');
  });
});

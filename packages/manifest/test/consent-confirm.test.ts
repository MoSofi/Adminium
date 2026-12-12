// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A public tick that counts only once it is confirmed (`publicAccess[].consent.confirm`):
 * `true` or `"by-country"`, never on a box that says no, never for a person with no
 * address to mail, and read only from the release that holds the tick for its mail.
 */
import { describe, expect, it } from 'vitest';

import { publicConsentSchema } from '../src/people.js';
import { validateManifest } from '../src/validate.js';
import { CONSENT_CONFIRM_FLOOR, installFloorWords, INSTALL_FLOOR_WORD_NAMES, WORD_FLOORS } from '../src/words.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a loose fixture, changed by path in each case
type Doc = Record<string, any>;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const WORDING = { version: 1, text: { 'en-US': 'Send me news and offers.', 'de-DE': 'Schickt mir Neuigkeiten und Angebote.' } };

function app(): Doc {
  return {
    manifestVersion: 1,
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'd' },
    kind: 'app',
    key: 'shop',
    name: 'Shop',
    version: '1.0.0',
    categories: ['operations'],
    compatibility: { minAdminiumVersion: CONSENT_CONFIRM_FLOOR },
    pages: [{ ref: 'customers', template: 'page-crud', title: { key: 't', fallback: 'Customers' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'customers' } }],
    frontends: [{ side: 'staff', kind: 'none' }],
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'customers',
          keyField: 'name',
          columns: [
            { ref: 'id', type: 'int', role: 'pk' },
            { ref: 'name', type: 'text', maxLength: 80, nullable: true },
            { ref: 'email', type: 'text', maxLength: 200 },
            { ref: 'mobile', type: 'text', maxLength: 32, nullable: true },
            { ref: 'news', type: 'bool', default: false },
          ],
        },
      ],
    },
    people: [{ table: 'customers', kind: 'people', email: 'email', name: 'name', consent: { column: 'news', purpose: 'newsletter' } }],
    publicAccess: [
      {
        table: 'customers',
        methods: ['POST'],
        select: ['id'],
        writable: ['name', 'email', 'mobile', 'news'],
        consent: { column: 'news', purpose: 'newsletter', confirm: true, wording: WORDING },
      },
    ],
  };
}

const messages = (doc: Doc): string[] => {
  const result = validateManifest(doc, { allowLocalPublisher: true });
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};

describe('a consent tick confirmed by a click in a mail', () => {
  it('takes true and "by-country", and nothing else', () => {
    expect(messages(app())).toEqual([]);
    const byCountry = clone(app());
    byCountry['publicAccess'][0].consent.confirm = 'by-country';
    expect(messages(byCountry)).toEqual([]);
    for (const wrong of [false, 'always', 'DE', 1]) {
      expect(publicConsentSchema.safeParse({ column: 'news', purpose: 'newsletter', confirm: wrong, wording: WORDING }).success, String(wrong)).toBe(false);
    }
  });

  it('is never asked of a box that says no', () => {
    const doc = clone(app());
    doc['publicAccess'][0].consent.means = 'no';
    expect(messages(doc).join('\n')).toContain('a box that says no is never confirmed');
  });

  it('needs an address to mail on the person the tick is kept for', () => {
    const doc = clone(app());
    doc['people'][0] = { table: 'customers', kind: 'people', phone: 'mobile', name: 'name' };
    expect(messages(doc).join('\n')).toContain('the confirmation is mailed to the person: "customers" names no address');
    // The same entry without confirm is held to nothing new.
    delete doc['publicAccess'][0].consent.confirm;
    expect(messages(doc).join('\n')).not.toContain('the confirmation is mailed');
  });

  it('is a word of its own release, named where it is written', () => {
    expect(INSTALL_FLOOR_WORD_NAMES).toContain('publicAccess.consent.confirm');
    expect(WORD_FLOORS['publicAccess.consent.confirm']).toBe(CONSENT_CONFIRM_FLOOR);
    expect(installFloorWords(app()).filter((one) => one.word === 'publicAccess.consent.confirm').map((one) => one.path)).toEqual(['publicAccess.0.consent.confirm']);
    const older = clone(app());
    older['compatibility'].minAdminiumVersion = '0.3.82';
    expect(messages(older).join('\n')).toContain(`"publicAccess.consent.confirm" is read by Adminium ${CONSENT_CONFIRM_FLOOR}`);
    // A tick without it reads as it always did.
    const plain = clone(older);
    delete plain['publicAccess'][0].consent.confirm;
    expect(installFloorWords(plain).map((one) => one.word)).not.toContain('publicAccess.consent.confirm');
  });
});

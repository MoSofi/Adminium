// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What an app writes to keep an order's legal texts, cap a producer's mail
 * per day, and keep the legal lines in an edited mail: `rules.legalVersion`
 * on a column, `dailyCap` on a producer, `mustCarry` on a template. Each is
 * checked against the app's own tables and entries, and asks for the release
 * that reads it.
 */
import { describe, expect, it } from 'vitest';

import { LEGAL_FLOOR, LEGAL_VERSION_WRITTEN_ALONE, WORD_FLOORS, installFloorWords, legalVersionEntryIssues, validateManifest } from '../src/index.js';
import { LEDGER, LEDGER_KIT } from './ledger-kit-fixture.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a manifest bent per test

const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength = 120) => ({ ref, type: 'text', maxLength, nullable: true });

function shop(over: { version?: Doc; accepted?: Doc; assumed?: Doc; entry?: Doc | null; producer?: Doc; template?: Doc; floor?: string } = {}): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'AGPL-3.0-only',
    description: { key: 'd', fallback: 'A shop.' },
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: over.floor ?? LEGAL_FLOOR, engines: ['postgres', 'mysql', 'sqlite'] },
    requiredSchema: {
      tables: [
        { ref: 'settings', columns: [id, text('shop_name')] },
        {
          ref: 'orders',
          columns: [
            id,
            text('email', 254),
            { ref: 'legal_version', type: 'text', maxLength: 36, nullable: true, rules: { legalVersion: { acceptedAt: 'terms_accepted_at', assumed: 'legal_version_assumed' } }, ...over.version },
            { ref: 'terms_accepted_at', type: 'timestamptz', nullable: true, ...over.accepted },
            { ref: 'legal_version_assumed', type: 'bool', nullable: true, ...over.assumed },
          ],
        },
        {
          ref: 'mails',
          columns: [
            id,
            { ref: 'kind', type: 'enum', enum: ['received'] },
            { ref: 'status', type: 'enum', enum: ['queued', 'held', 'sent', 'failed', 'skipped'], default: 'queued' },
            text('to_address', 254),
            text('error', 200),
            { ref: 'order_id', type: 'fk', references: 'orders', nullable: true },
          ],
        },
      ],
    },
    pages: [{ ref: 'shop-orders', template: 'page-crud', title: { key: 't', fallback: 'Orders' }, nav: { group: 'shop', icon: 'list', order: 1 }, bindings: { main: 'orders' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
    publicAccess: over.entry === null ? [] : [{ table: 'orders', methods: ['POST'], select: ['id'], writable: ['email', 'legal_version'], ...over.entry }],
    outbox: {
      table: 'mails',
      columns: { kind: 'kind', status: 'status', to: 'to_address', error: 'error' },
      links: { order: 'order_id' },
      recipient: { via: 'order_id', table: 'orders', email: 'email' },
      producers: [{ kind: 'received', link: 'order_id', onCreate: { table: 'orders' }, dailyCap: 100, ...over.producer }],
      kinds: { received: 'shop-received' },
      classes: { received: 'service' },
    },
    emailTemplates: [
      {
        key: 'shop-received',
        name: 'Order received',
        mustCarry: ['terms'],
        locales: {
          'en-US': { subject: 'Thanks', blocks: [{ block: 'email.text', data: { text: 'Got it.' } }, { block: 'email.text', id: 'terms', data: { text: '{{order.legal.terms}}' }, showWhen: { var: 'order.legal.terms' } }] },
          'de-DE': { subject: 'Danke', blocks: [{ block: 'email.text', id: 'terms', data: { text: '{{order.legal.terms}}' } }] },
        },
        ...over.template,
      },
    ],
  };
}

const messages = (doc: Doc): string[] => {
  const read = validateManifest(doc);
  return read.ok ? [] : read.issues.map((issue) => `${issue.path}: ${issue.message}`);
};

describe("an order's legal texts version (rules.legalVersion)", () => {
  it('takes a nullable text column with its moment and mark, written by an entry that adds orders', () => {
    expect(messages(shop())).toEqual([]);
    expect(messages(shop({ version: { rules: { legalVersion: true } } }))).toEqual([]);
  });

  it('asks for the release that reads it', () => {
    expect(WORD_FLOORS['column.legalVersion']).toBe(LEGAL_FLOOR);
    expect(installFloorWords(shop())).toContainEqual({ word: 'column.legalVersion', path: 'requiredSchema.tables.1.columns.2.rules.legalVersion' });
    expect(messages(shop({ floor: '0.3.84' })).join()).toContain(`is read by Adminium ${LEGAL_FLOOR} and later`);
  });

  it.each([
    ['a number column', { version: { type: 'int', maxLength: undefined } }, 'kept as a version\'s id, in text'],
    ['a required column', { version: { nullable: false } }, 'so the column is nullable'],
    ['a column too narrow for an id', { version: { maxLength: 20 } }, 'maxLength is at least 30'],
    ['a column Adminium decides', { version: { rules: { legalVersion: true, code: { length: 8 } } } }, 'never code'],
    ['a moment that is not a moment', { accepted: { type: 'date' } }, 'a nullable timestamptz column'],
    ['a mark that is not a yes or no', { assumed: { type: 'int' } }, 'a nullable bool column'],
    ['a moment of its own rules', { accepted: { rules: { stamp: { set: 'now', on: 'create' } } } }, 'written by Adminium alone'],
    ['a moment it does not have', { version: { rules: { legalVersion: { acceptedAt: 'nope' } } } }, 'has no column "nope"'],
  ])('refuses %s', (_name, over, message) => {
    expect(messages(shop(over as never)).join('\n')).toContain(message);
  });

  it('is sent by every entry that adds the rows, and the moment and mark by none', () => {
    expect(messages(shop({ entry: { writable: ['email'] } })).join()).toContain('writes "legal_version", the legal texts its customer was shown');
    expect(messages(shop({ entry: { writable: undefined } })).join()).toContain('name what the entry writes');
    expect(messages(shop({ entry: { writable: ['email', 'legal_version', 'terms_accepted_at'] } })).join()).toContain('"terms_accepted_at" is decided by Adminium and cannot be written publicly');
    expect(messages(shop({ entry: { writable: ['email', 'legal_version', 'legal_version_assumed'] } })).join()).toContain('"legal_version_assumed" is decided by Adminium');
    // Said by the order-version check itself too, for any entry that writes rows (a PATCH as well).
    expect(legalVersionEntryIssues(shop({ entry: { writable: ['email', 'legal_version', 'terms_accepted_at', 'legal_version_assumed'] } }) as never)).toEqual([
      { path: ['publicAccess', 0, 'writable'], message: '"terms_accepted_at" is the moment the customer accepted the texts, which Adminium writes beside "legal_version": an entry never writes it' },
      { path: ['publicAccess', 0, 'writable'], message: '"legal_version_assumed" is the mark that the version was taken for the customer, which Adminium writes beside "legal_version": an entry never writes it' },
    ]);
    expect(legalVersionEntryIssues(shop({ entry: { methods: ['PATCH'], writable: ['email', 'terms_accepted_at'] } }) as never).map((issue) => issue.message).join()).toContain('"terms_accepted_at" is the moment');
    expect(legalVersionEntryIssues(shop() as never)).toEqual([]);
    // An entry that only reads them asks nothing.
    expect(messages(shop({ entry: { methods: ['GET'], writable: undefined, select: ['id'] } }))).toEqual([]);
  });
});

describe('an order-version table written inside another row\'s save', () => {
  it('is never a child row of a public create, at any level', () => {
    const baskets = shop();
    baskets['requiredSchema']['tables'].push({ ref: 'baskets', columns: [id, text('note')] }, { ref: 'basket_notes', columns: [id, { ref: 'basket_id', type: 'fk', references: 'baskets' }, text('note')] });
    baskets['requiredSchema']['tables'][1]['columns'].push({ ref: 'basket_id', type: 'fk', references: 'baskets', nullable: true });
    baskets['publicAccess'].push({
      table: 'baskets',
      methods: ['POST'],
      select: ['id'],
      writable: ['note'],
      children: { orders: { via: 'basket_id', writable: ['email', 'legal_version'], max: 3 } },
    });
    expect(messages(baskets).join('\n')).toContain(`publicAccess.1.children.orders: "orders" ${LEGAL_VERSION_WRITTEN_ALONE}: its rows cannot come below another row's create`);
    // Two levels down too; and a create of the table itself, with children of its own, is asked nothing.
    expect(
      legalVersionEntryIssues({
        requiredSchema: baskets['requiredSchema'],
        publicAccess: [
          { table: 'baskets', methods: ['POST'], writable: ['note'], children: { basket_notes: { via: 'basket_id', children: { orders: { via: 'basket_id' } } } } },
          { table: 'orders', methods: ['POST'], writable: ['email', 'legal_version'], children: { basket_notes: { via: 'basket_id' } } },
        ],
      }),
    ).toEqual([{ path: ['publicAccess', 0, 'children', 'basket_notes', 'children', 'orders'], message: `"orders" ${LEGAL_VERSION_WRITTEN_ALONE}: its rows cannot come below another row's create` }]);
  });

  it("is never a table a ledger's postings write", () => {
    const kit = structuredClone(LEDGER_KIT) as unknown as { requiredSchema: { tables: { ref: string; columns: Doc[] }[] }; addOn: Doc };
    kit.addOn = { ...kit.addOn, ledgers: [structuredClone(LEDGER)] };
    const ledgerIssues = (doc: unknown) => {
      const read = validateManifest(doc);
      return read.ok ? [] : read.issues.filter((issue) => issue.message.includes(LEGAL_VERSION_WRITTEN_ALONE)).map((issue) => `${issue.path}: ${issue.message}`);
    };
    expect(ledgerIssues(kit)).toEqual([]);
    kit.requiredSchema.tables
      .find((one) => one.ref === 'entries')!
      .columns.push({ ref: 'legal_version', type: 'text', maxLength: 36, nullable: true, rules: { legalVersion: true } });
    expect(ledgerIssues(kit)).toEqual([`addOn.ledgers.0.writes.entries: "entries" ${LEGAL_VERSION_WRITTEN_ALONE}: a ledger's postings cannot write it`]);
  });
});

describe("a producer's daily cap", () => {
  it('asks for the release that reads it, and a held status to wait in', () => {
    expect(WORD_FLOORS['outbox.dailyCap']).toBe(LEGAL_FLOOR);
    expect(installFloorWords(shop())).toContainEqual({ word: 'outbox.dailyCap', path: 'outbox.producers.0.dailyCap' });
    const noHeld = shop();
    noHeld['requiredSchema']['tables'][2]['columns'][2] = { ref: 'status', type: 'enum', enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' };
    expect(messages(noHeld).join()).toContain('wait to be released, so "mails.status" offers "held"');
    expect(messages(shop({ producer: { dailyCap: 0 } })).join()).toContain('dailyCap');
  });
});

describe("a mail's must-carry blocks", () => {
  it('names blocks of every language, once, and asks for the release that reads it', () => {
    expect(WORD_FLOORS['emailTemplates.mustCarry']).toBe(LEGAL_FLOOR);
    expect(installFloorWords(shop())).toContainEqual({ word: 'emailTemplates.mustCarry', path: 'emailTemplates.0.mustCarry' });
    expect(messages(shop({ template: { mustCarry: ['form'] } })).join()).toContain('the en-US mail has no block "form"');
    expect(messages(shop({ template: { mustCarry: ['terms', 'terms'] } })).join()).toContain('"terms" is named twice');
  });
});

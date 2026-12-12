// SPDX-License-Identifier: MIT
/**
 * THE MANIFEST BUILDERS, HELD TO THE ENGINE. A small shop's manifest made of
 * the builders (the `withdrawals` table, "Cancel a contract" as a public
 * entry, the receipt's producer and template, the declarations as a person's
 * copies, the EU settings and the legal parts of an order e-mail) passes the
 * engine's own manifest validator. Then each promise the builders make is
 * read off what they return: open on every surface, capped per address, per
 * visitor and per hour, digits capped at 8 and 6, kept for the contract, found
 * by a privacy request, and a receipt with no link in it.
 */
import { validateManifest } from '@adminium/manifest';
import { describe, expect, it } from 'vitest';

import { LOCALES } from '../src/index.js';
import {
  euSettingsColumns,
  legalEmailIntro,
  legalEmailParts,
  legalTextColumns,
  PRACTICE_IDENTITY,
  RECEIPT_CAP_FLOOR,
  RECEIPT_DAILY_CAP,
  RECEIPT_KIND,
  receiptLinkColumn,
  receiptProducer,
  receiptTemplate,
  SETTINGS_SOURCE,
  versionSource,
  WITHDRAW_CAPS,
  WITHDRAWAL_STAFF_WRITABLE,
  withdrawalPeopleCopies,
  withdrawalsTable,
  withdrawEntry,
  type EmailBlock,
} from '../src/manifest.js';

type Doc = Record<string, unknown>;

const id = { ref: 'id', type: 'int', role: 'pk' };

/** An order e-mail in one language: a heading, the order, and the legal parts the builders give. */
function orderMail(locale: (typeof LOCALES)[number]) {
  return {
    subject: 'Your order {{order.number}}',
    blocks: [
      { block: 'email.heading', id: 'heading', data: { text: 'Thank you' } },
      legalEmailIntro(SETTINGS_SOURCE, locale),
      { block: 'email.text', id: 'body', data: { paras: ['Order {{order.number}}'] } },
      ...legalEmailParts(SETTINGS_SOURCE, locale, { lines: ['madeToDesign'] }),
    ],
  };
}

/** A shop with one order table, its settings, and the withdrawal function built from the kit. */
function shop(): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'legalshop',
    name: 'Legal Shop',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'A shop' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: RECEIPT_CAP_FLOOR },
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'settings',
          columns: [
            id,
            { ref: 'shop_name', type: 'text', maxLength: 80, nullable: true },
            { ref: 'email', type: 'text', maxLength: 254, nullable: true },
            { ref: 'address', type: 'text', maxLength: 300, nullable: true },
            { ref: 'home_country', type: 'text', maxLength: 2, nullable: true },
            ...euSettingsColumns(),
            ...legalTextColumns(),
          ],
        },
        {
          ref: 'customers',
          columns: [
            id,
            { ref: 'name', type: 'text', maxLength: 80 },
            { ref: 'email', type: 'text', maxLength: 254, semantic: 'email' },
            { ref: 'language', type: 'text', maxLength: 16, nullable: true },
          ],
        },
        {
          ref: 'orders',
          keep: { law: 'tax' },
          columns: [
            id,
            { ref: 'number', type: 'text', maxLength: 16, nullable: true },
            { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true },
            { ref: 'name', type: 'text', maxLength: 80, nullable: true },
            { ref: 'email', type: 'text', maxLength: 254, nullable: true },
            { ref: 'language', type: 'text', maxLength: 16, nullable: true },
          ],
        },
        withdrawalsTable(),
        {
          ref: 'messages',
          columns: [
            id,
            { ref: 'kind', type: 'enum', enum: ['order-received', RECEIPT_KIND] },
            { ref: 'status', type: 'enum', enum: ['queued', 'held', 'sent', 'failed', 'skipped'], default: 'queued' },
            { ref: 'to_address', type: 'text', maxLength: 254, nullable: true },
            { ref: 'language', type: 'text', maxLength: 16, nullable: true },
            { ref: 'error', type: 'text', maxLength: 300, nullable: true },
            { ref: 'sent_at', type: 'timestamptz', nullable: true },
            { ref: 'order_id', type: 'fk', references: 'orders', nullable: true },
            receiptLinkColumn(),
          ],
        },
      ],
    },
    pages: [{ ref: 'orders', template: 'page-list', title: { key: 't', fallback: 'Orders' }, nav: { group: 'records', icon: 'list', order: 1 } }],
    frontends: [
      { side: 'staff', kind: 'spa', placement: 'internal' },
      { side: 'customer', kind: 'spa' },
    ],
    publicAccess: [withdrawEntry()],
    outbox: {
      table: 'messages',
      columns: { kind: 'kind', status: 'status', to: 'to_address', language: 'language', sentAt: 'sent_at', error: 'error' },
      links: { order: 'order_id', withdrawal: 'withdrawal_id' },
      recipient: { via: 'order_id', table: 'orders', email: 'email', name: 'name', language: 'language' },
      settings: { table: 'settings', name: 'shop_name', replyTo: 'email' },
      kinds: { 'order-received': 'legalshop-order-received', [RECEIPT_KIND]: 'legalshop-withdrawal-receipt' },
      classes: { 'order-received': 'service', [RECEIPT_KIND]: 'service' },
      producers: [{ kind: 'order-received', link: 'order_id', onCreate: { table: 'orders' } }, receiptProducer()],
    },
    emailTemplates: [
      {
        key: 'legalshop-order-received',
        name: 'Order received',
        locales: Object.fromEntries(LOCALES.map((locale) => [locale, orderMail(locale)])),
      },
      receiptTemplate({ key: 'legalshop-withdrawal-receipt' }),
    ],
    people: [
      {
        table: 'customers',
        kind: 'people',
        email: 'email',
        name: 'name',
        language: 'language',
        copies: [{ table: 'orders', column: 'email', holds: 'email', via: 'customer_id' }, ...withdrawalPeopleCopies()],
      },
    ],
  };
}

describe('a manifest built from the kit', () => {
  it('passes the engine’s own validator, warning only of the columns a declaration must fill', () => {
    const result = validateManifest(shop());
    expect(result.ok ? [] : result.issues).toEqual([]);
    const others = result.warnings.filter((w) => !w.message.includes('so it will be required at install'));
    expect(others).toEqual([]);
  });

  it('still passes with the app’s own words and no order link', () => {
    const doc = shop();
    const schema = doc['requiredSchema'] as { tables: Doc[] };
    const at = schema.tables.findIndex((table) => table['ref'] === 'withdrawals');
    schema.tables[at] = withdrawalsTable({ orders: null, labels: { orderRef: { 'en-US': 'Booking number, as typed' } } });
    const result = validateManifest(doc);
    expect(result.ok ? [] : result.issues).toEqual([]);
  });

  it('caps the receipts a day only for an engine that reads the cap; an older one leaves it out', () => {
    const issues = (doc: Doc) => {
      const result = validateManifest(doc);
      return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
    };
    // Below the cap's floor, the default is refused by name; `dailyCap: null` passes there.
    const older = shop();
    (older['compatibility'] as Doc)['minAdminiumVersion'] = '0.3.83';
    expect(issues(older).join('\n')).toContain('outbox.dailyCap');
    const producers = (older['outbox'] as Doc)['producers'] as Doc[];
    producers[1] = receiptProducer({ dailyCap: null });
    expect(issues(older)).toEqual([]);
    // A cap needs a status that offers `held`, where the receipts past it wait.
    const noHeld = shop();
    const messages = (noHeld['requiredSchema'] as { tables: Doc[] }).tables.find((table) => table['ref'] === 'messages')!;
    const status = (messages['columns'] as Doc[]).find((column) => column['ref'] === 'status')!;
    status['enum'] = ['queued', 'sent', 'failed', 'skipped'];
    expect(issues(noHeld).join('\n')).toContain('held');
    // The engine's own bound holds for the app's own number.
    const huge = shop();
    ((huge['outbox'] as Doc)['producers'] as Doc[])[1] = receiptProducer({ dailyCap: 10_001 });
    expect(validateManifest(huge).ok).toBe(false);
  });

  it('is refused by the engine when a cap goes past the engine’s own bound', () => {
    const doc = shop();
    const entry = (doc['publicAccess'] as Doc[])[0]!;
    entry['anonymous'] = { ...(entry['anonymous'] as Doc), perIpHour: 61 };
    expect(validateManifest(doc).ok).toBe(false);
  });

  it('is read in full: a builder pointing at something the app lacks is refused', () => {
    const noTable = shop();
    const schema = noTable['requiredSchema'] as { tables: Doc[] };
    schema.tables = schema.tables.filter((table) => table['ref'] !== 'withdrawals');
    (schema.tables.find((table) => table['ref'] === 'messages')!['columns'] as Doc[]).pop();
    (noTable['outbox'] as Doc)['links'] = { order: 'order_id' };
    const issues = (r: ReturnType<typeof validateManifest>) => (r.ok ? [] : r.issues.map((issue) => issue.path));
    const paths = issues(validateManifest(noTable));
    expect(paths.some((path) => path.startsWith('publicAccess.0'))).toBe(true);
    expect(paths.some((path) => path.startsWith('outbox.producers.1'))).toBe(true);
    expect(paths.some((path) => path.startsWith('people.0.copies'))).toBe(true);
  });
});

describe('"Cancel a contract"', () => {
  it('is open on every surface, to anyone, behind the human check, writing only what is typed', () => {
    const entry = withdrawEntry();
    expect(entry).toMatchObject({ table: 'withdrawals', methods: ['POST'], everySurface: true, humanCheck: true, clientKey: 'client_key' });
    expect(entry['writable']).not.toContain('order_id');
    expect(entry['writable']).not.toContain('checked');
    expect(entry['select']).toEqual(['id', 'number', 'scope', 'received_at']);
    expect(withdrawEntry({ perKeyHour: 10 })['everySurface']).toBe(true);
  });

  it('is capped per address a day, per visitor an hour and per install an hour', () => {
    expect(WITHDRAW_CAPS).toEqual({ perAddressDay: 2, perIpHour: 3, perKeyHour: 30 });
    expect(withdrawEntry()['anonymous']).toEqual({ perValue: { columns: ['email'], n: 2 }, perIpHour: 3, perKeyHour: 30, plainText: ['name'] });
    expect(withdrawEntry({ perKeyHour: 10 })['anonymous']).toMatchObject({ perKeyHour: 10, perIpHour: 3 });
  });

  it('keeps the declaration for the contract’s time, numbered, with digits capped at 8 and 6', () => {
    const table = withdrawalsTable();
    const column = (ref: string) => table.columns.find((c) => c.ref === ref)!;
    expect(table.keep).toEqual({ law: 'contract' });
    expect(column('order_ref').rules).toMatchObject({ plainText: { digits: 8, max: 40 } });
    expect(column('which').rules).toMatchObject({ plainText: { digits: 6, max: 200 } });
    expect(column('number').rules).toEqual({ format: { from: 'number_seq', prefix: 'WD-' } });
    expect(column('received_at').rules).toEqual({ stamp: { set: 'now', on: 'create' } });
    expect(column('order_id').references).toBe('orders');
    expect(withdrawalsTable({ orders: 'bookings' }).columns.find((c) => c.ref === 'order_id')?.references).toBe('bookings');
    expect(withdrawalsTable({ orders: null }).columns.some((c) => c.ref === 'order_id')).toBe(false);
    expect(WITHDRAWAL_STAFF_WRITABLE).toEqual(['order_id', 'checked', 'staff_note']);
    for (const c of table.columns.filter((c) => c.label !== undefined)) expect(Object.keys(c.label!)).toEqual([...LOCALES]);
  });

  it('is found by a privacy request through the name and address it holds', () => {
    expect(withdrawalPeopleCopies()).toEqual([
      { table: 'withdrawals', column: 'name', holds: 'name' },
      { table: 'withdrawals', column: 'email', holds: 'email' },
    ]);
  });
});

describe('the receipt', () => {
  const template = receiptTemplate({ key: 'shop-withdrawal-receipt', footer: { 'en-US': 'Birch Row' }, orderNumber: { 'en-US': 'Booking number' } });
  const locales = template['locales'] as Record<string, { blocks: EmailBlock[]; footer?: string }>;

  it('goes at once to the address typed, in the form’s language, at most 50 a day per install', () => {
    expect(RECEIPT_DAILY_CAP).toBe(50);
    expect(receiptProducer()).toEqual({
      kind: 'withdrawal-receipt',
      link: 'withdrawal_id',
      onCreate: { table: 'withdrawals' },
      recipient: { column: 'email', name: 'name', language: 'language' },
      dailyCap: 50,
    });
    expect(receiptProducer('booking-cancel-receipt')).toMatchObject({ kind: 'booking-cancel-receipt', dailyCap: 50 });
    expect(receiptProducer({ dailyCap: 200 })).toMatchObject({ kind: 'withdrawal-receipt', dailyCap: 200 });
    expect(receiptProducer({ kind: 'x', dailyCap: null })).not.toHaveProperty('dailyCap');
  });

  it('is written in every language and carries no link of any kind', () => {
    expect(Object.keys(locales)).toEqual([...LOCALES]);
    const all = JSON.stringify(template);
    expect(all).not.toMatch(/email\.button|url|_url|https?:|href|link_token/);
    for (const locale of LOCALES) expect(locales[locale]!.blocks.map((b) => b.id)).toEqual(['heading', 'body', 'declared', 'which', 'after', 'why']);
  });

  it('repeats what was typed and names the business', () => {
    expect(template['vars']).toEqual(['appName', 'recipient.name', 'withdrawal.number', 'withdrawal.order_ref', 'withdrawal.received_at', 'withdrawal.scope.label', 'withdrawal.which']);
    expect(JSON.stringify(locales['de-DE'])).toContain('{{appName}} prüft ihn');
    expect(JSON.stringify(locales['en-US'])).toContain('Booking number');
    expect(locales['en-US']!.footer).toBe('Birch Row');
    expect(locales['de-DE']!.footer).toBeUndefined();
    const own = receiptTemplate({ key: 'x-withdrawal-receipt', identity: { name: '{{business.name}}', address: '', email: '' } });
    expect(JSON.stringify(own)).toContain('{{business.name}} checks it');
  });
});

describe('the legal parts of an order e-mail', () => {
  const ids = (blocks: EmailBlock[]) => blocks.map((b) => [b.id, b.data['onlyWith']]);

  it('carry the terms while there are any, then the EU parts while they show', () => {
    expect(ids(legalEmailParts(SETTINGS_SOURCE, 'en-US'))).toEqual([
      ['terms-title', 'practice.terms'],
      ['terms', 'practice.terms'],
      ['withdraw-title', 'practice.eu_on'],
      ['withdraw', 'practice.eu_on'],
      ['form-title', 'practice.eu_on'],
      ['form', 'practice.eu_on'],
    ]);
  });

  it('read the version the order accepted, with a placeholder for an empty text', () => {
    const blocks = legalEmailParts(versionSource(), 'de-DE');
    expect(blocks.find((b) => b.id === 'terms')!.data['paras']).toEqual(['{{order.legal_version.terms}}']);
    expect(blocks.find((b) => b.id === 'withdraw')!.data['paras']).toEqual(['{{order.legal_version.withdrawal_info|Dieser Text wurde noch nicht geschrieben.}}']);
  });

  it('fill the model form’s first line with the business, and say a translation is one', () => {
    const form = (locale: (typeof LOCALES)[number]) => legalEmailParts(SETTINGS_SOURCE, locale).find((b) => b.id === 'form')!.data['paras'] as string[];
    expect(form('de-DE')[1]).toBe('An {{appName}}, {{practice.address|}}, {{practice.email|}}:');
    expect(form('ar-EG')[0]).toMatch(/^ترجمة لنموذج الاتحاد الأوروبي/);
    const own = legalEmailParts(SETTINGS_SOURCE, 'en-US', { identity: { ...PRACTICE_IDENTITY, address: '' } });
    expect((own.find((b) => b.id === 'form')!.data['paras'] as string[])[1]).toBe('To {{appName}}, {{practice.email|}}:');
  });

  it('say there is no right of withdrawal in place of the form where the contract carries none', () => {
    const blocks = legalEmailParts(SETTINGS_SOURCE, 'en-US', { noWithdrawal: 'lodgingSetDates' });
    expect(ids(blocks).map(([b]) => b)).toEqual(['terms-title', 'terms', 'no-withdrawal']);
    expect(blocks[2]!.data).toEqual({ paras: ['No right of withdrawal: a stay on set dates'], onlyWith: 'practice.eu_on' });
    expect(legalEmailIntro(SETTINGS_SOURCE, 'en-US', { noWithdrawal: 'lodgingSetDates' }).data['paras']).toEqual([
      'This e-mail confirms the contract. Keep it: it holds what was agreed and our terms.',
    ]);
  });

  it('carry no withdrawal parts at all for a contract the right does not cover (a treatment)', () => {
    const blocks = legalEmailParts(SETTINGS_SOURCE, 'de-DE', { withdrawal: 'none', noWithdrawal: 'lodgingSetDates' });
    expect(ids(blocks).map(([b]) => b)).toEqual(['terms-title', 'terms']);
    expect(legalEmailIntro(SETTINGS_SOURCE, 'en-US', { withdrawal: 'none' }).data['paras']).toEqual([
      'This e-mail confirms the contract. Keep it: it holds what was agreed and our terms.',
    ]);
    const versioned = legalEmailParts(versionSource('order.legal'), 'en-US', { withdrawal: 'none', onlyVersioned: true });
    expect(versioned.every((b) => b.showWhen?.var === 'order.legal.version')).toBe(true);
  });

  it('go only to an order placed under a version, when asked', () => {
    const source = versionSource('order.legal');
    expect(source.version).toBe('order.legal.version');
    const blocks = legalEmailParts(source, 'en-US', { onlyVersioned: true, lines: ['madeToDesign'] });
    expect(blocks.map((b) => [b.id, b.data['onlyWith'], b.showWhen])).toEqual([
      ['no-withdrawal-madeToDesign', 'practice.eu_on', { var: 'order.legal.version' }],
      ['terms-title', 'order.legal.terms', { var: 'order.legal.version' }],
      ['terms', 'order.legal.terms', { var: 'order.legal.version' }],
      ['withdraw-title', 'practice.eu_on', { var: 'order.legal.version' }],
      ['withdraw', 'practice.eu_on', { var: 'order.legal.version' }],
      ['form-title', 'practice.eu_on', { var: 'order.legal.version' }],
      ['form', 'practice.eu_on', { var: 'order.legal.version' }],
    ]);
    expect(legalEmailParts(source, 'de-DE', { onlyVersioned: true, noWithdrawal: 'lodgingSetDates' }).every((b) => b.showWhen?.var === 'order.legal.version')).toBe(true);
    expect(legalEmailIntro(source, 'en-US', { onlyVersioned: 'order.legal_version' }).showWhen).toEqual({ var: 'order.legal_version' });
    // Not asked: no condition beyond the ones the parts always carry.
    expect(legalEmailParts(source, 'en-US').some((b) => b.showWhen !== undefined)).toBe(false);
    expect(legalEmailIntro(source, 'en-US').showWhen).toBeUndefined();
  });

  it('refuse a versioned mode with nothing to tie the blocks to', () => {
    expect(() => legalEmailParts(SETTINGS_SOURCE, 'en-US', { onlyVersioned: true })).toThrow(/versionSource/);
    expect(() => legalEmailParts(SETTINGS_SOURCE, 'en-US', { onlyVersioned: '{{order.legal.version}}' })).toThrow(/no variable name/);
    expect(() => legalEmailIntro(SETTINGS_SOURCE, 'en-US', { onlyVersioned: '' })).toThrow(/no variable name/);
  });

  it('pass the engine’s validator, tied to a variable', () => {
    const doc = shop() as { emailTemplates: { locales: Record<string, { blocks: unknown[] }> }[] };
    for (const content of Object.values(doc.emailTemplates[0]!.locales)) {
      content.blocks = [...content.blocks.slice(0, 3), ...legalEmailParts(SETTINGS_SOURCE, 'en-US', { onlyVersioned: 'order.number', lines: ['madeToDesign'] })];
    }
    const result = validateManifest(doc);
    expect(result.ok ? [] : result.issues).toEqual([]);
  });

  it('put a made-to-design line first, only while the EU parts show', () => {
    const [first] = legalEmailParts(SETTINGS_SOURCE, 'de-DE', { lines: ['madeToDesign'] });
    expect(first).toEqual({
      block: 'email.text',
      id: 'no-withdrawal-madeToDesign',
      data: { paras: ['Nach Ihren Vorgaben gefertigt: Für diesen Artikel besteht kein Widerrufsrecht (§ 312g Abs. 2 Nr. 1 BGB)'], onlyWith: 'practice.eu_on' },
    });
  });
});

describe('the settings', () => {
  it('give the owner a yes or no and work out the EU parts from it', () => {
    const [switchColumn, euOn] = euSettingsColumns();
    expect(switchColumn).toMatchObject({ ref: 'sells_eu', type: 'bool', nullable: true });
    expect(euOn).toMatchObject({ ref: 'eu_on', type: 'int', nullable: true });
    expect(JSON.stringify(euOn!.rules)).toContain('home_country');
    expect(legalTextColumns().map((c) => c.ref)).toEqual(['legal_notice', 'terms', 'privacy', 'withdrawal_info']);
  });

  it('keep the EU parts off until the owner says yes, when asked', () => {
    const [switchColumn, euOn] = euSettingsColumns(undefined, { default: false });
    expect(switchColumn).toEqual({ ref: 'sells_eu', type: 'bool', default: false, label: euSettingsColumns()[0]!.label });
    expect(switchColumn).not.toHaveProperty('nullable');
    expect(euOn).toEqual(euSettingsColumns()[1]);
    const [own] = euSettingsColumns({ switch: 'eu_sales', country: null }, { default: false });
    expect(own).toMatchObject({ ref: 'eu_sales', default: false });
  });

  it('name the receipt link column in every language', () => {
    const column = receiptLinkColumn();
    expect(Object.keys(column.label ?? {}).sort()).toEqual([...LOCALES].sort());
    expect(column.label?.['de-DE']).toBe('Widerruf');
  });
});

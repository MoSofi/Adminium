// SPDX-License-Identifier: MIT
/**
 * The editor's reading of a placeholder. The first block is the SAME cases the
 * manifest package's `placeholders.test.ts` holds for the server's reading:
 * the two files are one grammar, and a change to one that is not made to the
 * other fails here or there.
 */
import { describe, expect, it } from 'vitest';

import { answeredNames, asMissing, blocksShownFor, fillPlaceholders, footWithoutGaps, placeholderNames, placeholdersIn, requiredPlaceholderNames, showWhenNames, showWhenOf, spokenName, withBackup, writePlaceholder } from './placeholders.js';

describe('a placeholder, and its backup (the cases the server holds too)', () => {
  it('reads the name, and the words after a bar', () => {
    expect(placeholdersIn('Thanks, {{first_name|there}}! {{ order.total }} {{ city | your town }} {{gone|}}')).toMatchObject([
      { name: 'first_name', backup: 'there', whole: '{{first_name|there}}' },
      { name: 'order.total', backup: undefined },
      { name: 'city', backup: 'your town' },
      { name: 'gone', backup: '' },
    ]);
  });

  it('writes the value; the backup when the value is not there or is empty', () => {
    const text = 'Thanks, {{first_name|there}}!';
    expect(fillPlaceholders(text, { first_name: 'Lena' })).toBe('Thanks, Lena!');
    expect(fillPlaceholders(text, { first_name: '' })).toBe('Thanks, there!');
    expect(fillPlaceholders(text, { first_name: '   ' })).toBe('Thanks, there!');
    expect(fillPlaceholders(text, {})).toBe('Thanks, there!');
    expect(fillPlaceholders('Hello{{title|}}.', {})).toBe('Hello.');
  });

  it('with no bar reads as it always did: an empty value writes nothing, an unknown name is left as written', () => {
    expect(fillPlaceholders('a {{x}} b {{y}} c', { x: '' })).toBe('a  b {{y}} c');
    expect(fillPlaceholders('{{ x }}', { x: '1' })).toBe('1');
  });

  it('is not a placeholder with braces in the backup, a bar in the name, or nothing named', () => {
    expect(placeholdersIn('{{a|{{b}}}} {{|x}} {{a b|c}}').map((one) => one.name)).toEqual(['b']);
    expect(fillPlaceholders('{{x|a|b}}', {})).toBe('a|b');
  });

  it('names every placeholder a value reads, and apart from them the ones that must be given', () => {
    const doc = { subject: 'For {{name|you}}', blocks: [{ data: { text: '{{name}} {{city|}}', rows: [{ a: '{{total}}' }] } }] };
    expect(placeholderNames(doc)).toEqual(['name', 'city', 'total']);
    expect(requiredPlaceholderNames(doc)).toEqual(['name', 'total']);
  });

  it('writes one back, and a backup loses the braces it cannot hold', () => {
    expect(writePlaceholder('first_name')).toBe('{{first_name}}');
    expect(writePlaceholder('first_name', ' there ')).toBe('{{first_name|there}}');
    expect(writePlaceholder('first_name', 'a}}b')).toBe('{{first_name|ab}}');
  });

  it('a block tied to a value is left out without it, or says its other words when it is a text', () => {
    const blocks = [
      { block: 'email.text', id: 'a', showWhen: { var: 'first_name' }, otherwise: 'Thanks for ordering!', data: { paras: ['Thanks, {{first_name}}!'] } },
      { block: 'email.button', id: 'b', showWhen: { var: 'track_url' }, otherwise: 'never shown', data: { label: 'Track' } },
      { block: 'email.text', id: 'c', data: { text: 'Always.' } },
    ];
    expect(blocksShownFor(blocks, { first_name: 'Lena', track_url: 'https://x.example' })).toEqual(blocks);
    const shown = blocksShownFor(blocks, { first_name: ' ' });
    expect(shown.map((block) => block.id)).toEqual(['a', 'c']);
    expect(shown[0]).toMatchObject({ data: { text: 'Thanks for ordering!' } });
    expect(showWhenOf({ showWhen: { var: 'a b' } })).toBeNull();
    expect(showWhenNames(blocks)).toEqual(['first_name', 'track_url']);
  });
});

describe('what only the editor needs', () => {
  it('sets, changes and takes away the backup of one placeholder of a text, by its place', () => {
    const text = 'Hi {{first_name}}, {{first_name}} of {{city|town}}';
    expect(withBackup(text, 1, 'there')).toBe('Hi {{first_name}}, {{first_name|there}} of {{city|town}}');
    expect(withBackup(text, 2, 'your city')).toBe('Hi {{first_name}}, {{first_name}} of {{city|your city}}');
    expect(withBackup(text, 2, '')).toBe('Hi {{first_name}}, {{first_name}} of {{city}}');
    expect(withBackup(text, 2, undefined)).toBe('Hi {{first_name}}, {{first_name}} of {{city}}');
    expect(withBackup(text, 9, 'x')).toBe(text);
  });

  it('draws a value as a reader with nothing filled meets it', () => {
    expect(asMissing({ text: 'Hi {{name|there}}', rows: ['{{a}}', { b: '{{c|}}!' }], n: 3 })).toEqual({ text: 'Hi there', rows: ['{{a}}', { b: '!' }], n: 3 });
  });

  it('says a name as a person does, and lists the names a document answers for itself', () => {
    expect(spokenName('first_name')).toBe('first name');
    expect(spokenName('customer_id.first-name')).toBe('first name');
    expect(answeredNames({ subject: '{{a|x}} {{b}}', preheader: '', footer: '{{f|}}', blocks: [{ showWhen: { var: 'c' }, data: { text: '{{d}} {{e|y}}' } }] })).toEqual(['a', 'e', 'f', 'c']);
  });
});

describe('the foot of an email, with a value that is not there (the cases the server holds too)', () => {
  const FOOT = '{{appName}} · {{street|}} · {{town|}} · {{phone|}}';
  const read = (text: string, vars: Record<string, string>) => fillPlaceholders(footWithoutGaps(text, vars), vars);

  it('leaves no dot behind, whichever part is missing', () => {
    const all = { appName: 'Bay Tours', street: 'Quay 4', town: 'Sitges', phone: '555 0100' };
    expect(read(FOOT, all)).toBe('Bay Tours · Quay 4 · Sitges · 555 0100');
    expect(read(FOOT, { ...all, street: '' })).toBe('Bay Tours · Sitges · 555 0100');
    expect(read(FOOT, { ...all, phone: ' ' })).toBe('Bay Tours · Quay 4 · Sitges');
    expect(read(FOOT, { appName: 'Bay Tours', town: 'Sitges' })).toBe('Bay Tours · Sitges');
    expect(read(FOOT, { appName: 'Bay Tours' })).toBe('Bay Tours');
    expect(read(FOOT, { ...all, appName: '' })).toBe('Quay 4 · Sitges · 555 0100');
  });

  it('nor a comma or a space of an address', () => {
    const foot = '{{appName}} · {{street}}, {{city}}, {{region}} {{zip}}';
    const all = { appName: 'Salon', street: '1 High St', city: 'Austin', region: 'TX', zip: '78701' };
    expect(read(foot, all)).toBe('Salon · 1 High St, Austin, TX 78701');
    expect(read(foot, { ...all, street: '' })).toBe('Salon · Austin, TX 78701');
    expect(read(foot, { ...all, city: '' })).toBe('Salon · 1 High St, TX 78701');
    expect(read(foot, { ...all, region: '' })).toBe('Salon · 1 High St, Austin, 78701');
    expect(read(foot, { ...all, zip: '' })).toBe('Salon · 1 High St, Austin, TX');
    expect(read(foot, { ...all, region: '', zip: '' })).toBe('Salon · 1 High St, Austin');
    expect(read(foot, { appName: 'Salon', street: '', city: '', region: '', zip: '' })).toBe('Salon');
  });

  it('keeps the sentence after it, in every language it is written in', () => {
    const none = { appName: 'Bistro' };
    for (const [end, said] of [
      ['. You ordered from us.', '. You ordered from us.'],
      ['. Du hast bei uns bestellt.', '. Du hast bei uns bestellt.'],
      ['. تصلك هذه الرسالة لأنك طلبت منا.', '. تصلك هذه الرسالة لأنك طلبت منا.'],
      ['。你在我们这里下了单。', '。你在我们这里下了单。'],
    ] as const) {
      expect(read(`{{appName}} · {{address|}} · {{phone|}}${end}`, none)).toBe(`Bistro${said}`);
      expect(read(`{{appName}} · {{address|}} · {{phone|}}${end}`, { ...none, phone: '555' })).toBe(`Bistro · 555${said}`);
    }
    // Parts kept in their own direction, and the commas of other scripts.
    expect(read('\u2068{{appName}}\u2069 · \u2068{{address|}}\u2069 · \u2068{{mail|}}\u2069', { ...none, mail: 'a@b.example' })).toBe('\u2068Bistro\u2069 · \u2068a@b.example\u2069');
    expect(read('{{appName}}، {{street|}}، {{town|}}', { ...none, town: 'القاهرة' })).toBe('Bistro، القاهرة');
    expect(read('{{appName}}，{{street|}}，{{town|}}', { ...none, town: '上海' })).toBe('Bistro，上海');
  });

  it('takes a line that held nothing else, and leaves every other text as it is written', () => {
    expect(read('{{appName}} · {{address|}}\n{{phone|}} · {{mail|}}\n{{hours|}}\nYou ordered.', { appName: 'Print' })).toBe('Print\nYou ordered.');
    expect(read('{{appName}} · {{address|}}\n{{phone|}} · {{mail|}}', { appName: 'Print', mail: 'a@b.example' })).toBe('Print\na@b.example');
    // A dot somebody wrote, an empty line, a name nobody knows.
    expect(footWithoutGaps('A ·  · B\n\n{{unknown}} · {{appName}}', { appName: 'x' })).toBe('A ·  · B\n\n{{unknown}} · {{appName}}');
    expect(read('Order {{number}} ({{city|}}) · {{appName}}', { number: '7', appName: 'Print' })).toBe('Order 7 · Print');
  });
});

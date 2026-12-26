// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import {
  blocksShownFor,
  fillPlaceholders,
  footWithoutGaps,
  placeholderNames,
  placeholdersIn,
  requiredNamesOfEmail,
  requiredPlaceholderNames,
  showWhenNames,
  showWhenOf,
  writePlaceholder,
} from '../src/placeholders.js';

describe('a placeholder, and its backup', () => {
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

  it('escapes each piece once: the text, the value and the backup', () => {
    const escape = (piece: string) => piece.replaceAll('<', '&lt;');
    expect(fillPlaceholders('<b>{{a|<i>}} {{b}}', { b: '<u>' }, escape)).toBe('&lt;b>&lt;i> &lt;u>');
  });

  it('is not a placeholder with braces in the backup, a bar in the name, or nothing named', () => {
    expect(placeholdersIn('{{a|{{b}}}} {{|x}} {{a b|c}}').map((one) => one.name)).toEqual(['b']);
    expect(fillPlaceholders('{{x|a|b}}', {})).toBe('a|b');
  });

  it('names every placeholder a value reads, and apart from them the ones that must be given', () => {
    const doc = { subject: 'For {{name|you}}', blocks: [{ data: { text: '{{name}} {{city|}}', rows: [{ a: '{{total}}' }] } }] };
    expect(placeholderNames(doc)).toEqual(['name', 'city', 'total']);
    expect(requiredPlaceholderNames(doc)).toEqual(['name', 'total']);
    expect(requiredPlaceholderNames('{{name|you}} {{city|}}')).toEqual([]);
  });

  it('writes one back, and a backup loses the braces it cannot hold', () => {
    expect(writePlaceholder('first_name')).toBe('{{first_name}}');
    expect(writePlaceholder('first_name', ' there ')).toBe('{{first_name|there}}');
    expect(writePlaceholder('first_name', 'a}}b')).toBe('{{first_name|ab}}');
    expect(placeholdersIn(writePlaceholder('n', ''))[0]).toMatchObject({ name: 'n', backup: '' });
  });
});

describe('a block tied to a value', () => {
  const blocks = [
    { block: 'email.text', id: 'a', showWhen: { var: 'first_name' }, otherwise: 'Thanks for ordering!', data: { paras: ['Thanks, {{first_name}}!'] } },
    { block: 'email.button', id: 'b', showWhen: { var: 'track_url' }, otherwise: 'never shown', data: { label: 'Track', url: '{{track_url}}' } },
    { block: 'email.text', id: 'c', data: { text: 'Always.' } },
    { block: 'email.heading', id: 'd', showWhen: { var: 'city' }, data: { text: 'In {{city}}' } },
  ];

  it('is shown as written when the value is there', () => {
    expect(blocksShownFor(blocks, { first_name: 'Lena', track_url: 'https://x.example', city: 'Kyiv' })).toEqual(blocks);
  });

  it('is left out when it is not, or says its other words in its own place when it is a text', () => {
    const shown = blocksShownFor(blocks, { first_name: ' ', city: '' });
    expect(shown.map((block) => block.id)).toEqual(['a', 'c']);
    expect(shown[0]).toMatchObject({ block: 'email.text', data: { text: 'Thanks for ordering!' } });
    expect((shown[0] as { data: Record<string, unknown> }).data['paras']).toBeUndefined();
  });

  it('an email must be given the names with no backup, but not one read only inside the block tied to it', () => {
    expect(requiredNamesOfEmail({ subject: 'For {{first_name|you}} {{order_no}}', blocks, footer: '{{shop}}' })).toEqual(['order_no', 'shop']);
    expect(requiredNamesOfEmail({ blocks: [{ block: 'email.text', showWhen: { var: 'a' }, data: { text: '{{a}} {{b}}' } }, { block: 'email.text', data: { text: '{{a|x}}' } }] })).toEqual(['b']);
    expect(requiredNamesOfEmail({ blocks: [{ block: 'email.text', showWhen: { var: 'a' }, data: { text: '{{a}}' } }, { block: 'email.text', data: { text: '{{a}}' } }] })).toEqual(['a']);
  });

  it('reads the condition only when it is one', () => {
    expect(showWhenOf({ showWhen: { var: 'a.b' } })).toEqual({ var: 'a.b' });
    expect(showWhenOf({ showWhen: { var: 'a b' } })).toBeNull();
    expect(showWhenOf({ showWhen: 'a' })).toBeNull();
    expect(showWhenOf(null)).toBeNull();
    expect(showWhenNames([...blocks, { showWhen: { var: 'city' } }])).toEqual(['first_name', 'track_url', 'city']);
  });
});

describe('the foot of an email, with a value that is not there', () => {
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

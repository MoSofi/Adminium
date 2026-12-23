// SPDX-License-Identifier: MIT
/**
 * Long and very large values, in every kind of column a guest may write: each
 * is answered as promptly as an ordinary one, whatever the answer. On SQLite,
 * Postgres and MySQL. And in a form's text question.
 */
import { checkAnswer, parseForm, type Form } from '@adminium/add-on-contracts/forms';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { solveProof } from '../src/public-api/proof.js';
import { installInvoicing, invoicingManifest, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

const LENGTH = 100_000;
/** Far more than an answer takes, on a busy machine too. */
const AT_ONCE_MS = 1_500;

const id = { ref: 'id', type: 'int', role: 'pk' };

function shop(): Record<string, unknown> {
  const manifest = invoicingManifest([
    { ref: 'packs', columns: [id, { ref: 'qty', type: 'decimal' }] },
    {
      ref: 'orders',
      columns: [
        id,
        { ref: 'email', type: 'text', maxLength: 254, nullable: true, rules: { normalize: 'email', validation: { format: 'email' } } },
        { ref: 'phone', type: 'text', maxLength: 40, nullable: true, rules: { validation: { format: 'phone' } } },
        { ref: 'site', type: 'text', maxLength: 200, nullable: true, rules: { validation: { format: 'url' } } },
        { ref: 'code', type: 'text', maxLength: 40, nullable: true, rules: { normalize: 'code' } },
        { ref: 'note', type: 'text', nullable: true },
        { ref: 'name', type: 'text', maxLength: 80, nullable: true },
        { ref: 'qty', type: 'decimal', default: 1, rules: { validation: { min: 0, max: 100000 } } },
        { ref: 'seats', type: 'int', nullable: true },
        { ref: 'price', type: 'money', default: 2 },
        { ref: 'amount', type: 'money', nullable: true, rules: { formula: { mul: ['qty', 'price'] } } },
        { ref: 'day', type: 'date', nullable: true },
        { ref: 'at', type: 'timestamptz', nullable: true },
        { ref: 'extra', type: 'json', nullable: true },
        { ref: 'agreed', type: 'bool', default: false },
        { ref: 'pack_id', type: 'fk', references: 'packs', nullable: true, rules: { linkable: { same: [{ column: 'qty', as: 'qty' }] } } },
      ],
    },
  ]);
  manifest['key'] = 'shop';
  manifest['compatibility'] = { minAdminiumVersion: '0.3.28' };
  (manifest['pages'] as { bindings: Record<string, string> }[])[0]!.bindings = { rows: 'orders' };
  manifest['frontends'] = [
    { side: 'staff', kind: 'spa', entry: 'index.html' },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ];
  manifest['publicAccess'] = [
    {
      table: 'orders',
      methods: ['POST'],
      humanCheck: true,
      writable: ['email', 'phone', 'site', 'code', 'note', 'name', 'qty', 'seats', 'day', 'at', 'extra', 'agreed', 'pack_id'],
      select: ['id', 'amount'],
      anonymous: { perValue: { columns: ['email', 'phone'], n: 20 }, plainText: ['name'] },
    },
  ];
  return manifest;
}

/** Letters of several scripts, put together from short pieces. */
const MARKED = `a${'\u0301\u0327'.repeat(LENGTH / 2)}`;
const HAN = Array.from({ length: LENGTH / 2 }, (_, i) => String.fromCodePoint(0x4e00 + ((i * 7919) % 20_000))).join('');

const LONG: [string, string][] = [
  ['digits and a letter', `${'1'.repeat(LENGTH)}x`],
  ['zeros after the point', `1.${'0'.repeat(LENGTH)}1`],
  ['digits after the point', `0.${'1234567890123'.repeat(LENGTH / 10)}`],
  ['a great exponent', '1e99999999'],
  ['a small exponent', '1e-99999999'],
  ['dots after an at', `a@${'.'.repeat(LENGTH)}@`],
  ['dots before the last letter', `a@b${'.'.repeat(LENGTH)}c d`],
  ['spaces', `a${' '.repeat(LENGTH)}a`],
  ['hyphens', `a${'-'.repeat(LENGTH)}a`],
  ['letters', 'a'.repeat(LENGTH)],
  ['colons', '1:'.repeat(LENGTH / 2)],
  ['a day and more', `2026-10-10${' '.repeat(LENGTH)}10:00`],
  ['brackets', '['.repeat(LENGTH)],
  ['marked letters', MARKED],
  ['an address of marked letters', `${MARKED}@b.example`],
  ['Chinese letters', HAN],
  ['an address of Chinese letters', `a@${HAN}.example`],
  ['a web address of Chinese letters', `https://${HAN}.example`],
];

describe('long values in a form', () => {
  const en = (text: string) => ({ 'en-US': text });
  const parsed = parseForm(
    {
      v: 1,
      kind: 'form',
      languages: ['en-US'],
      defaultLanguage: 'en-US',
      title: en('Ask us'),
      questions: [
        { id: 'qname', kind: 'short', label: en('Name') },
        { id: 'qmail', kind: 'short', label: en('E-mail'), check: 'email' },
        { id: 'qphone', kind: 'short', label: en('Phone'), check: 'phone' },
        { id: 'qnote', kind: 'long', label: en('Note'), maxLength: 5000 },
        { id: 'qsize', kind: 'number', label: en('Size') },
        { id: 'qday', kind: 'date', label: en('Day') },
      ],
      ending: { kind: 'words', words: en('Thank you.') },
    },
    {},
  );
  it.each(LONG)('%s, in every question', (_what, value) => {
    expect(parsed).toMatchObject({ ok: true });
    const { form } = parsed as { form: Form };
    for (const question of ['qname', 'qmail', 'qphone', 'qnote', 'qsize', 'qday']) {
      const from = performance.now();
      checkAnswer(form, { [question]: value }, { language: 'en-US', today: '2026-10-10' });
      expect(performance.now() - from, question).toBeLessThan(AT_ONCE_MS);
    }
  });
});

describe.each(LEGS)('long and very large values — %s', (dialect, available) => {
  let h: (InvoicingHarness & { reply: Record<string, unknown> }) | undefined;
  let served: Served;
  let ip = 0;
  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, shop());
    await h.rows(`insert into shop_packs (id, qty) values (1, 12)`);
    served = await servePublic(h, (h.reply['publicAccess'] as { keyId: string }).keyId);
  }, 180_000);
  afterAll(async () => {
    await served?.close();
    await h?.close();
  });
  const post = async (values: Record<string, unknown>) => {
    ip += 1;
    const remoteAddress = `10.9.${String(Math.floor(ip / 200))}.${String((ip % 200) + 1)}`;
    const res = await served.composed.app.inject({ method: 'GET', url: '/api/v1/public/challenge?purpose=write', remoteAddress, headers: served.headers() });
    const c = (res.json() as { data: { id: string; salt: string; difficulty: number } }).data;
    const headers = served.headers(undefined, { 'x-adminium-proof': `${c.id}.${solveProof(c.salt, c.difficulty)}` });
    const from = performance.now();
    const answer = await served.composed.app.inject({ method: 'POST', url: '/api/v1/public/records/shop_orders', remoteAddress, headers, payload: { values } });
    return { status: answer.statusCode, body: answer.body, took: performance.now() - from };
  };

  it.runIf(available)('takes an ordinary order, its amount worked out', async () => {
    const made = await post({ email: 'Ada@Example.test', phone: '+44 20 7946 0958', qty: '1.50', name: 'Ada' });
    expect(made.status, made.body).toBe(201);
    expect(Number((JSON.parse(made.body) as { data: { amount: unknown } }).data.amount)).toBe(3);
  });

  it.runIf(available)('holds a quantity to the pack it names', async () => {
    expect((await post({ qty: '12.0', pack_id: 1 })).status).toBe(201);
    expect((await post({ qty: '11', pack_id: 1 })).status).toBeGreaterThanOrEqual(400);
  });

  it.runIf(available).each(LONG)(
    '%s, in every column',
    async (_what, value) => {
      const late: string[] = [];
      for (const column of ['email', 'phone', 'site', 'code', 'note', 'name', 'qty', 'seats', 'day', 'at', 'extra', 'agreed']) {
        // A quantity is compared with the pack's too: the one check that reads a value next to another row's.
        const answer = await post(column === 'qty' ? { qty: value, pack_id: 1 } : { [column]: value });
        expect(answer.status, `${column}: ${answer.body}`).toBeLessThan(500);
        if (answer.took > AT_ONCE_MS) late.push(`${column}: ${answer.took.toFixed(0)} ms`);
      }
      expect(late).toEqual([]);
    },
    300_000,
  );
});

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The template plan as the server checks it: the person's answer against the card it is for, what the
 * approved plan lets strangers and roles do, the short section the prompt carries, and the check before
 * going live narrowed to what the plan did not approve.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { answerFor } from '../src/designer/cards.js';
import { outsideChanges, withApproved, type AppliedSnapshot } from '../src/designer/outside-check.js';
import { approvedOf, planBrief, planFor, planForSide, planProposalSchema, presetChoice, readHtmlPlan, writeHtmlPlan, type HtmlPlanFile, type HtmlPlanRequest } from '../src/designer/html-import/plan.js';
import { buildFromPlan } from '../src/designer/html-import/plan-step.js';
import { googleFonts } from '../src/designer/html-import/use-html-site.js';
import { createSessionStore, DESIGNER_DIR } from '../src/designer/session-store.js';

const CARD: HtmlPlanRequest & { id: string } = {
  id: 'c1',
  type: 'html-plan',
  site: { attachment: 'att_00000000000000000001', name: 'furni', pages: 9, files: 64 },
  tables: [
    { table: 'products', label: 'Products', columns: [{ column: 'name', label: 'name' }], shownOn: ['Home'], fromTemplate: 12, filler: 4, madeUp: 0, publicRead: ['id', 'name'] },
    { table: 'categories', label: 'Categories', columns: [{ column: 'name', label: 'name' }], shownOn: [], fromTemplate: 0, filler: 0, madeUp: 3, publicRead: ['name'] },
  ],
  forms: [
    { form: 'form-1', label: 'Contact', table: 'messages', tableLabel: 'Messages', writable: ['name', 'body'], linesWritable: [], perHour: 5 },
    { form: 'form-2', label: 'Checkout', table: 'orders', tableLabel: 'Orders', writable: ['email'], lines: 'order_lines', linesWritable: ['product', 'quantity'], perHour: null },
  ],
  report: [
    { id: 'nav', label: 'Navigation', where: 'On every page', status: 'works', buildServerCode: false },
    { id: 'payments', label: 'Card payments', where: 'On the Order page', status: 'not-available', build: 'a payment link', buildServerCode: true, replace: 'pay on delivery', leave: 'the form comes off' },
    { id: 'chat', label: 'Chat widget', where: 'On every page', status: 'not-available', build: 'a contact form', buildServerCode: false, leave: 'the bubble comes off' },
  ],
  links: [{ id: 'link-1', label: 'Instagram' }],
  roles: [{ role: 'staff', tables: ['products', 'messages', 'orders'] }],
  added: [{ id: 'package:react', kind: 'package', name: 'react', version: '19.2.0', role: 'screens' }],
};

describe('the person’s answer to the plan', () => {
  it('keeps only what the card offered, and starts each choice on Replace where there is one, else Leave out: never Build', () => {
    const answer = answerFor(CARD, { tables: ['products', 'payments', 'nope'], decisions: {}, links: {}, added: ['package:react', 'package:evil'] });
    expect(answer).toEqual({ type: 'html-plan', tables: ['products'], decisions: { payments: 'replace', chat: 'leave' }, links: { 'link-1': '' }, takeOutEmpty: true, added: ['package:react'] });
    expect(presetChoice({ replace: undefined })).toBe('leave');
  });

  it('takes Build when the person picked it, and never a Replace the card did not offer', () => {
    const answer = answerFor(CARD, { tables: [], decisions: { payments: 'build', chat: 'replace', nav: 'build' } });
    expect(answer).toMatchObject({ decisions: { payments: 'build', chat: 'leave' } });
    expect(Object.keys((answer as { decisions: object }).decisions)).toEqual(['payments', 'chat']);
  });

  it('refuses an address that is not https, mailto, tel or a path of the site', () => {
    for (const address of ['javascript:alert(1)', 'http://plain.example', 'https://a b', 'data:text/html,x', '//evil.example']) {
      expect(answerFor(CARD, { tables: [], links: { 'link-1': address } }), address).toBeNull();
    }
    for (const address of ['https://instagram.com/furni', 'mailto:hi@furni.example', 'tel:+45 12 34 56 78', '/shop']) {
      expect(answerFor(CARD, { tables: [], links: { 'link-1': address } }), address).toMatchObject({ links: { 'link-1': address } });
    }
  });

  it('carries the changes the person asked for, trimmed, and refuses a book', () => {
    expect(answerFor(CARD, { tables: [], changes: '  Keep Categories as text.  ' })).toMatchObject({ changes: 'Keep Categories as text.' });
    expect(answerFor(CARD, { tables: [], changes: 'x'.repeat(4001) })).toBeNull();
    expect(answerFor(CARD, { tables: [], changes: '   ' })).not.toHaveProperty('changes');
  });
});

describe('the model’s proposal', () => {
  it('is cleaned of what could hide or reorder text, and cut', () => {
    const parsed = planProposalSchema.parse({ tables: [{ table: 'products', label: `Pro\u202educts${'x'.repeat(100)}`, columns: [{ column: 'name', label: 'name\u0007' }] }] });
    expect(parsed.tables[0]?.label).not.toContain('\u202e');
    expect([...(parsed.tables[0]?.label ?? '')].length).toBeLessThanOrEqual(60);
    expect(parsed.tables[0]?.columns[0]?.label).toBe('name');
  });

  it('refuses a ref that is not one, and anything it does not know', () => {
    expect(planProposalSchema.safeParse({ tables: [{ table: 'Products', label: 'P', columns: [{ column: 'name', label: 'n' }] }] }).success).toBe(false);
    expect(planProposalSchema.safeParse({ tables: [], sneaky: true }).success).toBe(false);
    expect(planProposalSchema.safeParse({ report: [{ id: 'a', label: 'A', where: 'Here', seen: 'form-1', status: 'broken' }] }).success).toBe(false);
    // Every report row says where the template has it.
    expect(planProposalSchema.safeParse({ report: [{ id: 'a', label: 'A', where: 'Here', status: 'works' }] }).success).toBe(false);
    expect(planProposalSchema.safeParse({ report: [{ id: 'a', label: 'A', where: 'Here', seen: 'form-1', status: 'works' }] }).success).toBe(true);
  });
});

describe('what an approved plan allows', () => {
  it('is the ticked tables’ public reads and every form’s create, and the roles only on the plan’s tables', () => {
    const { type: _type, id: _id, ...plan } = CARD;
    expect(approvedOf(plan, { tables: ['products'] })).toEqual({
      access: [
        { table: 'products', methods: ['GET'], select: ['id', 'name'] },
        { table: 'messages', methods: ['POST'], writable: ['name', 'body'], humanCheck: true },
        { table: 'orders', methods: ['POST'], writable: ['email', 'order_lines.product', 'order_lines.quantity'], humanCheck: true },
        { table: 'order_lines', methods: ['POST'], writable: ['product', 'quantity'], humanCheck: true },
      ],
      roles: [{ role: 'staff', tables: ['products', 'messages', 'orders'] }],
    });
  });

  it('reads a row’s id with the columns the person approved: the sheet does not name it, and a page links to a row by it', () => {
    const { type: _type, id: _id, ...plan } = CARD;
    // "categories" approves `name` alone; the build's entry always selects the id too (seen 2026-11-26: "strangers could read id of products").
    expect(approvedOf(plan, { tables: ['categories'] }).access[0]).toEqual({ table: 'categories', methods: ['GET'], select: ['id', 'name'] });
    expect(buildFromPlan('shop', { ...FILE('a'.repeat(64)), answer: { ...FILE('a'.repeat(64)).answer, tables: ['categories'] } })).toContain('strangers read id, name;');
  });
});

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'adminium-html-plan-'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const FILE = (sha256: string): HtmlPlanFile => {
  const { type: _type, id: _id, ...plan } = CARD;
  const answer = { tables: ['products'], decisions: { payments: 'leave' as const, chat: 'leave' as const }, links: { 'link-1': 'https://instagram.com/furni' }, takeOutEmpty: true, added: [] };
  return { version: 1, site: { attachment: CARD.site.attachment, name: 'furni', sha256 }, at: '2026-10-20T00:00:00.000Z', plan, answer, approved: approvedOf(plan, answer) };
};

describe('the kept plan', () => {
  it('is read back as written, and only for the very template it was made for', () => {
    writeHtmlPlan(root, 'shop', FILE('a'.repeat(64)));
    expect(readHtmlPlan(root, 'shop')?.site.name).toBe('furni');
    expect(planFor(root, 'shop', 'a'.repeat(64))).not.toBeNull();
    expect(planFor(root, 'shop', 'b'.repeat(64))).toBeNull();
  });

  it('is found for a side also when a later plan, for the other side, is the one the app is built by', () => {
    const customer = FILE('a'.repeat(64));
    writeHtmlPlan(root, 'shop', { ...customer, side: 'staff', site: { ...customer.site, sha256: 'c'.repeat(64), name: 'desk' }, others: [{ ...customer, side: 'customer' }] });
    expect(planForSide(root, 'shop', 'staff')?.site.name).toBe('desk');
    expect(planForSide(root, 'shop', 'customer')?.site.name).toBe('furni');
    writeHtmlPlan(root, 'shop', customer);
    expect(planForSide(root, 'shop', 'staff')).toBeNull();
  });

  it('is said short in the prompt: what to build and what was decided, and where the whole plan is', () => {
    const brief = planBrief('shop', FILE('a'.repeat(64)));
    expect(brief).toContain('apps/shop/template-plan.json');
    expect(brief).toContain('products (12 sample rows from the template)');
    expect(brief).toContain('Kept as fixed text: categories');
    expect(brief).toContain('form-1 → messages');
    expect(brief).toContain('payments: leave');
    // The plan's own words are the model's, made from the template's: none of them rides in the prompt.
    for (const words of ['Contact', 'Card payments', 'Chat widget', 'Products', 'furni', 'Instagram']) expect(brief).not.toContain(words);
    expect(brief).toContain('never ask for it again');
    // A plan with a basket says what a total is, every turn: delivery inside "Total" with nothing said read as a wrong sum.
    expect(brief).toContain('A total on a page is what its lines add up to: delivery, tax or a discount is its own figure, named, and a total that takes one in says so.');
    const { forms: _forms, ...noBasket } = FILE('a'.repeat(64)).plan;
    expect(planBrief('shop', { ...FILE('a'.repeat(64)), plan: { ...noBasket, forms: [] } })).not.toContain('A total on a page');
    // The template's order on the page (seen 2026-11-26: a screen sorted the products newest first, the template's last one first).
    expect(buildFromPlan('shop', FILE('a'.repeat(64)))).toContain("fill it per row, in the template's order (by the rows' position where the table has one, else as the list comes, by key: never newest first)");
    // The plan's own names, letter for letter (seen 2026-11-27: "product_id" and "qty" for the plan's "product" and "quantity").
    expect(buildFromPlan('shop', FILE('a'.repeat(64)))).toContain('Name every table and column as the plan names it, letter for letter: another name, in access.json above all, is asked of the person as something that was not on the plan.');
    expect(buildFromPlan('shop', FILE('a'.repeat(64)))).toContain('Send it with client.createTree (the row and its order_lines in one write), never client.create. The total the page shows is what its lines add up to;');
    expect(brief.length).toBeLessThan(1200);
  });
});

describe('the check before going live, with an approved plan', () => {
  const snap = (access: AppliedSnapshot['access'], roles: AppliedSnapshot['roles'] = {}): AppliedSnapshot => ({ access, roles, calls: [] });
  const approved = FILE('a'.repeat(64)).approved;

  it('asks nothing for what the plan approved: its reads, its forms with their check, its role’s rights and pages', () => {
    const now = snap([{ table: 'products', methods: ['GET'], select: ['id', 'name'], writable: [] }, { table: 'messages', methods: ['POST'], select: [], writable: ['name', 'body'], humanCheck: true }], { staff: ['table:@products:read', 'table:@messages:read', 'page:@shop-products:view', 'limits:null'] });
    expect(outsideChanges(root, 'shop', withApproved(null, now, approved, new Map([['shop-products', 'products']])), now)).toEqual([]);
  });

  it('asks nothing for the id of a table whose columns the plan approved, in a plan kept before the id was written into it', () => {
    const kept = { access: [{ table: 'products', methods: ['GET'], select: ['name'] }], roles: [] };
    const now = snap([{ table: 'products', methods: ['GET'], select: ['id', 'name'], writable: [] }]);
    expect(outsideChanges(root, 'shop', withApproved(null, now, kept), now)).toEqual([]);
    // Any other column is still asked, and a create's reply is no read the plan approved.
    const more = snap([{ table: 'products', methods: ['GET'], select: ['id', 'name', 'cost'], writable: [] }]);
    expect(outsideChanges(root, 'shop', withApproved(null, more, kept), more).map((change) => change.line)).toEqual(['strangers could read cost of products']);
  });

  it('asks nothing for the order and its lines the plan approved, written as children', () => {
    const now = snap([{ table: 'orders', methods: ['POST'], select: [], writable: ['email', 'order_lines.product', 'order_lines.quantity'], humanCheck: true }]);
    expect(outsideChanges(root, 'shop', withApproved(null, now, approved), now)).toEqual([]);
  });

  it('asks when a role that was there before loosens its limits, plan or not; a role the plan makes comes with its own', () => {
    const before = snap([], { staff: ['limits:{"products":["price"]}', 'table:@products:read'] });
    const now = snap([], { staff: ['limits:null', 'table:@products:read'] });
    expect(outsideChanges(root, 'shop', withApproved(before, now, approved), now).map((change) => change.view)).toEqual([{ kind: 'role', role: 'staff', isNew: false, rights: { tables: [], pages: 0, limits: true, other: [], more: 0 } }]);
    const fresh = snap([], { staff: ['limits:null', 'table:@products:read'] });
    expect(outsideChanges(root, 'shop', withApproved(null, fresh, approved), fresh)).toEqual([]);
  });

  it('asks for a page of a table the plan did not name', () => {
    const now = snap([], { staff: ['page:@shop-secrets:view'] });
    expect(outsideChanges(root, 'shop', withApproved(null, now, approved, new Map([['shop-secrets', 'secrets']])), now).map((change) => change.view)).toEqual([{ kind: 'role', role: 'staff', isNew: false, rights: { tables: [], pages: 1, limits: false, other: [], more: 0 } }]);
  });

  it('asks for what goes beyond it: another method, another column, another table, a grant the plan did not name', () => {
    const now = snap([{ table: 'products', methods: ['GET', 'PATCH'], select: ['id', 'name', 'cost'], writable: [] }, { table: 'messages', methods: ['POST'], select: [], writable: ['name', 'body', 'phone'] }, { table: 'bookings', methods: ['POST'], select: [], writable: ['when'] }], { staff: ['table:@products:read', 'table:@secrets:read'] });
    const lines = outsideChanges(root, 'shop', withApproved(null, now, approved), now).map((change) => change.line);
    expect(lines).toEqual(['strangers could change rows of products', 'strangers could read cost of products', 'strangers could write phone of messages', 'strangers could add rows to bookings', 'the role "staff" could do more than before (1 new right: secrets: read)']);
  });

  it('asks when access widens without a new name: every column, the human check taken off, rows no longer kept back', () => {
    const before = snap([{ table: 'products', methods: ['GET'], select: ['name'], writable: [], rows: '{"filters":{"published":true}}' }, { table: 'messages', methods: ['POST'], select: [], writable: ['body'], humanCheck: true }]);
    const now = snap([{ table: 'products', methods: ['GET'], select: ['*'], writable: [], rows: '{}' }, { table: 'messages', methods: ['POST'], select: [], writable: ['body'], humanCheck: false }]);
    expect(outsideChanges(root, 'shop', before, now).map((change) => change.view.kind === 'access' && change.view.verb)).toEqual(['read-all', 'hidden-rows', 'no-check']);
  });

  it('names every column it opens, and every change past twelve', () => {
    const before = snap([{ table: 'products', methods: ['GET'], select: ['name'], writable: [] }]);
    const columns = Array.from({ length: 20 }, (_, n) => `c${String(n)}`);
    const now = snap([{ table: 'products', methods: ['GET'], select: ['name', ...columns], writable: [] }, ...Array.from({ length: 14 }, (_, n) => ({ table: `t${String(n)}`, methods: ['POST'], select: [], writable: ['a'] }))]);
    const changes = outsideChanges(root, 'shop', before, now);
    expect(changes).toHaveLength(15);
    expect(changes[0]?.view).toMatchObject({ verb: 'read-columns', columns });
    expect(changes[0]?.line).toContain('and 16 more');
  });

  it('without a plan, is what was applied', () => {
    const before = snap([]);
    expect(withApproved(before, before, undefined)).toBe(before);
  });
});

describe('a template’s Google fonts', () => {
  it('are read from both kinds of address, with the weights they name', () => {
    expect(
      googleFonts([
        '<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;700&amp;family=Playfair+Display:ital,wght@0,400;1,700&display=swap" rel="stylesheet">',
        "@import url('https://fonts.googleapis.com/css?family=Lora:400,700|Open+Sans');",
      ]),
    ).toEqual([
      { family: 'Inter', weights: [400, 700] },
      { family: 'Playfair Display', weights: [400, 700] },
      { family: 'Lora', weights: [400, 700] },
      { family: 'Open Sans', weights: [] },
    ]);
  });

  it('take nothing that is not a family’s name', () => {
    expect(googleFonts(['https://fonts.googleapis.com/css2?family=../../etc&family=%3Cscript%3E', 'https://fonts.example.com/css2?family=Inter'])).toEqual([]);
  });
});

describe('a session written before the HTML import was renamed', () => {
  const ID = 'ds_0000000000aaaaaaaaaaaaaa';
  const put = (file: string, lines: unknown[]): void => {
    const dir = join(root, DESIGNER_DIR, 'sessions', ID);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, file), lines.map((line) => `${JSON.stringify(line)}\n`).join(''));
  };

  it('reads its card, the answer and the step by the names of now, and leaves the files as they were', () => {
    put('events.jsonl', [
      { seq: 1, turn: 1, at: 1, kind: 'step', id: '1.1.u1', tool: 'use_site', label: 'x', state: 'done' },
      { seq: 2, turn: 1, at: 2, kind: 'card', card: { ...CARD, type: 'template-plan' } },
      { seq: 3, turn: 1, at: 3, kind: 'card-answered', id: 'c1', value: { type: 'template-plan', tables: ['products'] } },
      { seq: 4, turn: 1, at: 4, kind: 'step', id: '1.2.w1', tool: 'write_file', label: 'y', state: 'done' },
    ]);
    const { events } = createSessionStore(root).eventsSince(ID, 0, 10);
    expect(events.map((event) => (event.kind === 'step' ? event.tool : event.kind === 'card' ? event.card.type : event.kind === 'card-answered' ? (event.value as { type: string }).type : null))).toEqual([
      'use_html_site',
      'html-plan',
      'html-plan',
      'write_file',
    ]);
    const card = events[1];
    expect(card?.kind === 'card' && answerFor(card.card, { tables: ['products'] })).toMatchObject({ type: 'html-plan', tables: ['products'] });
  });

  it('reads a call of use_site in its transcript as one of use_html_site', () => {
    put('transcript.jsonl', [
      { turn: 1, message: { role: 'user', content: [{ type: 'text', text: 'Make an app from it.' }] } },
      { turn: 1, message: { role: 'assistant', content: [{ type: 'tool_call', id: 'u1', name: 'use_site', input: {} }, { type: 'tool_call', id: 'u2', name: 'add_side', input: {} }] } },
    ]);
    const messages = createSessionStore(root).messages(ID);
    expect(messages[1]?.message.content).toEqual([
      { type: 'tool_call', id: 'u1', name: 'use_html_site', input: {} },
      { type: 'tool_call', id: 'u2', name: 'add_side', input: {} },
    ]);
  });
});

// SPDX-License-Identifier: MIT
/**
 * What the Designer's model is told, and how a long session is made to fit.
 *
 * The smallest window the Designer builds with is an OpenAI-compatible
 * server's (24,000 tokens read). What the model must be told, with every
 * skill a request can pull in, has to leave room in it for the
 * conversation; and when the conversation grows, what is cut must never
 * leave a provider a transcript it refuses.
 */
import { withPictures } from '../src/designer/prompt.js';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { ASSISTANT_INPUT_TOKEN_LIMIT, estimateTokens, type RunMessage } from '@adminium/llm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createDesignerTools } from '../src/designer/tools.js';
import { APP_LINES_MAX, offerAppTool } from '../src/designer/offer-app.js';
import { TEMPLATE_LINES_MAX } from '../src/designer/site/prompt.js';
import { ADDRESSES, appNow, asksOnlyForPhoneApp, createPrompt, fitOffers, toolTokens, MENTIONS_ADD_ON, MENTIONS_OWN_ROW, MENTIONS_PAGE_FORMAT, MENTIONS_PHONE_APP, MENTIONS_SCREENS, OWN_ROW_GUIDE, PAGE_FORMAT_GUIDE, skillsFor, taskGuides, trimTranscript, WANTS_NO_SAMPLE_ROWS, WANTS_OWN_PICTURES } from '../src/designer/prompt.js';
import { scaffoldApp } from '../src/project/apps/scaffold-app.js';
import { emptyFirstPreview, placeholderScreens, unopenedTables, unreadPersonalColumns } from '../src/designer/service.js';
import type { DesignerSession } from '../src/designer/session-store.js';
import { createSkills } from '../src/designer/skills.js';
import { closeDangling } from '../src/designer/transcript.js';
import { runCli } from '../src/cli/run.js';
import { APP_VERSION } from '../src/version.js';
import { tempProject } from './app-project-helpers.js';
import { fakeDeps, fakeIo } from './cli-helpers.js';

let root: string;
beforeEach(async () => {
  root = tempProject('adminium-designer-prompt-');
  const io = fakeIo({ interactive: false });
  const deps = fakeDeps({ cwd: root, env: {} });
  deps.runProcess = () => ({ status: 0, stdout: '' });
  expect(await runCli(['app', 'new', 'repairs', '--staff', '--customer', '--no-install'], { io, deps }), io.stderr()).toBe(0);
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const session = (over: Partial<DesignerSession> = {}): DesignerSession =>
  ({ id: 'ds_000000000000000000000000', appKey: 'repairs', target: 'auto', connectionId: 'env:ollama', model: 'm', ...over }) as DesignerSession;
const say = (role: 'user' | 'assistant', text: string): RunMessage => ({ role, content: [{ type: 'text', text }] });
/** The least a request leaves for the conversation itself, on the smallest window. */
const CONVERSATION_FLOOR = 2000;

describe('what the Designer’s model is told', () => {
  it('carries the entry and app skills always, the screens skill for screens, the add-ons skill when one is named', () => {
    expect(skillsFor(session(), { hasSides: false, mentionsAddOn: false })).toEqual(['adminium/SKILL.md', 'adminium-app/SKILL.md', 'adminium-app/references/INDEX.md']);
    expect(skillsFor(session({ target: 'web' }), { hasSides: false, mentionsAddOn: false })).toContain('adminium-surface/SKILL.md');
    // Asked for in words, on Auto: the screens skill is carried from the first turn. Never for "dashboard only".
    expect(skillsFor(session(), { hasSides: false, mentionsAddOn: false, mentionsScreens: true })).toContain('adminium-surface/SKILL.md');
    expect(skillsFor(session({ target: 'dashboard' }), { hasSides: false, mentionsAddOn: false, mentionsScreens: true })).not.toContain('adminium-surface/SKILL.md');
    expect(MENTIONS_SCREENS.test('Customers need a public page where they can see our cake menu')).toBe(true);
    expect(MENTIONS_SCREENS.test('I track customers, their bikes and repair jobs')).toBe(false);
    expect(skillsFor(session(), { hasSides: true, mentionsAddOn: true })).toEqual(expect.arrayContaining(['adminium-surface/SKILL.md', 'adminium-add-ons/SKILL.md']));
  });

  it('puts the tested recipe in front of the model when the last request is about a person’s own row, and only then', async () => {
    for (const asked of [
      'Add a page where a customer can track their order: they enter the email they ordered with.',
      'Customers should be able to check the status of their booking.',
      'Let people look up their own ticket.',
      'an order tracking page',
    ]) {
      expect(MENTIONS_OWN_ROW.test(asked), asked).toBe(true);
    }
    for (const asked of ['A bakery takes cake orders. Staff need a screen to see the orders.', 'I track customers, their bikes and repair jobs', 'Make the page darker.']) {
      expect(MENTIONS_OWN_ROW.test(asked), asked).toBe(false);
    }
    const prompt = createPrompt({ root, version: APP_VERSION, skills: createSkills(), providerOf: async () => 'openai-compatible' });
    const about = await prompt(session({ target: 'web' }), [say('user', 'A bakery.'), say('assistant', 'Built.'), say('user', 'Add a page where a customer can track their order.')]);
    expect(about.system).toContain(`===== ${OWN_ROW_GUIDE} =====`);
    expect(about.system).toContain('"claim": { "match": ["code", "customer_email"] }');
    expect(about.system).toContain('`${orders}_claimed`');
    // The next turn is about something else: the page is not carried again.
    const after = await prompt(session({ target: 'web' }), [say('user', 'Add a page where a customer can track their order.'), say('assistant', 'Done.'), say('user', 'Make the buttons bigger.')]);
    expect(after.system).not.toContain(OWN_ROW_GUIDE.concat(' ====='));
    // Mid-turn, the server sends a line back ("Before you finish…"): the recipe stays, because the runner says what the person wrote.
    const nudged = [say('user', 'Add a page where a customer can track their order.'), say('assistant', ''), say('user', 'Before you finish:\n- The table "orders" has no dashboard page: nobody can open it.')];
    expect((await prompt(session({ target: 'web' }), nudged, { said: 'Add a page where a customer can track their order.' })).system).toContain(`===== ${OWN_ROW_GUIDE} =====`);
  });

  it('puts the recipe for moving a copy to the site page format in front of the model when asked, and only then', async () => {
    for (const asked of ['Move this copy to the new page format', 'move my copy please', 'Show my landing pages in the site format']) expect(MENTIONS_PAGE_FORMAT.test(asked), asked).toBe(true);
    for (const asked of ['Make the page darker.', 'Add a landing page about our open day', 'copy this button']) expect(MENTIONS_PAGE_FORMAT.test(asked), asked).toBe(false);
    const prompt = createPrompt({ root, version: APP_VERSION, skills: createSkills(), providerOf: async () => 'openai-compatible' });
    const about = await prompt(session({ target: 'web' }), [say('user', 'Move this copy to the new page format')]);
    expect(about.system).toContain(`===== ${PAGE_FORMAT_GUIDE} =====`);
    expect(about.system).toContain('readShopPage');
    expect((await prompt(session({ target: 'web' }), [say('user', 'Make the buttons bigger.')])).system).not.toContain(PAGE_FORMAT_GUIDE.concat(' ====='));
  });

  it('fits the smallest window with every skill a request can pull in, and leaves room to talk', async () => {
    const prompt = createPrompt({ root, version: APP_VERSION, skills: createSkills(), providerOf: async () => 'openai-compatible' });
    const { system, messages } = await prompt(session({ target: 'web' }), [say('user', 'Make a repair desk, and use the Invoices add-on.')]);
    expect(system).toContain('You are Adminium Designer');
    // How a side's pages get addresses is said exactly: the import by name, and what to write with it.
    expect(system).toContain("import { Link, usePath, pathParams, go } from '@adminiumjs/adminium/side'");
    expect(system).toContain('const path = usePath()');
    // Once: the surface skill says it, so the Designer's own sentence is left out of a turn that carries the skill.
    expect(system).not.toContain(ADDRESSES);
    const io = fakeIo({ interactive: false });
    expect(await runCli(['app', 'new', 'plain', '--no-install'], { io, deps: { ...fakeDeps({ cwd: root, env: {} }), runProcess: () => ({ status: 0, stdout: '' }) } }), io.stderr()).toBe(0);
    const bare = await prompt(session({ appKey: 'plain', target: 'dashboard' }), [say('user', 'Track repair jobs.')]);
    expect(bare.system).not.toContain('===== adminium-surface/SKILL.md =====');
    expect(bare.system).toContain(` ${ADDRESSES}\n`);
    expect(bare.system).not.toContain('{{addresses}}');
    expect(system).not.toContain('{{addresses}}');
    expect(system).toContain('===== adminium-app/SKILL.md =====');
    expect(system).toContain('===== adminium-surface/SKILL.md =====');
    expect(system).toContain('===== adminium-add-ons/SKILL.md =====');
    expect(system).toContain('Table items:');
    expect(system).toContain('apps/repairs/manifest/app.json');
    expect(system).not.toMatch(/^---\nname:/m);
    const used = estimateTokens(system);
    expect(used).toBeLessThan(ASSISTANT_INPUT_TOKEN_LIMIT['openai-compatible'] / 2);
    expect(messages).toHaveLength(1);
  });

  it('shows the published apps only while one can still be offered: a new app with no name, the offer among the turn’s tools, none made yet', async () => {
    const apps = [{ key: 'maker-shop', name: 'Maker Shop', version: '1.2.0', line: 'A made-to-order shop and its studio.', copyable: false }];
    const offer = { name: 'offer_app', description: 'Offer a published app.', inputSchema: { type: 'object' } };
    const first = [say('user', 'A shop for the things I make.')];
    const prompt = (unnamed: boolean) => createPrompt({ root, version: APP_VERSION, skills: createSkills(), providerOf: async () => 'openai-compatible', needsName: () => unnamed, listApps: async () => apps });
    const shown = (await prompt(true)(session(), first, { tools: [offer] })).system;
    expect(shown).toContain('===== Ready-made apps =====\n');
    expect(shown).toContain('maker-shop — Maker Shop: A made-to-order shop and its studio.');
    // Before the app as it is now, so the rule about the name reads after the list it is about.
    expect(shown.indexOf('===== Ready-made apps =====')).toBeLessThan(shown.indexOf('===== The app now ====='));
    // Named already; the tool not among this turn's; an offer already in the transcript: nothing of the list is sent.
    expect((await prompt(false)(session(), first, { tools: [offer] })).system).not.toContain('Ready-made apps');
    expect((await prompt(true)(session(), first, { tools: [] })).system).not.toContain('Ready-made apps');
    const offered: RunMessage[] = [...first, { role: 'assistant', content: [{ type: 'tool_call', id: 'c1', name: 'offer_app', input: { key: 'maker-shop' } }] }, { role: 'user', content: [{ type: 'tool_result', callId: 'c1', content: 'The person said no.' }] }];
    expect((await prompt(true)(session(), offered, { tools: [offer] })).system).not.toContain('Ready-made apps');
  });

  it('shows the site templates beside the published apps, both at their caps, and fits them into the room the smallest window leaves', async () => {
    // As long as the catalogue lets a line be (a name of 80, a line of 160), as many as are ever shown, and more.
    const words = (n: number, most: number): string => `${String(n)} ${'a shop that bakes bread and cakes for the street, '.repeat(6)}`.slice(0, most);
    const apps = Array.from({ length: APP_LINES_MAX + 5 }, (_, n) => ({ key: `ready-made-app-${String(n)}`, name: words(n, 80), version: '1.0.0', line: words(n, 160), copyable: true }));
    const templates = Array.from({ length: TEMPLATE_LINES_MAX + 5 }, (_, n) => ({ key: `template-bakery-${String(n)}`, name: words(n, 80), line: words(n, 160) }));
    const all = createDesignerTools({ root, version: APP_VERSION, designer: () => ({ store: { messages: () => [] } }) as never, skills: createSkills(), listAddOns: async () => [], mode: 'live' }, 'repairs');
    const offer = offerAppTool({ listApps: async () => apps, needsName: () => true, allowed: async () => true, offered: () => false });
    const tools = [...all, offer];
    const asked = [say('user', 'A website for my bakery, and a way to take cake orders.')];
    const prompt = (provider: 'ollama' | 'anthropic', unnamed = true) => createPrompt({ root, version: APP_VERSION, skills: createSkills(), providerOf: async () => provider, needsName: () => unnamed, listApps: async () => apps, listTemplates: async () => templates });

    // A large window: each list at its cap, every line whole; the rest are never sent.
    const large = (await prompt('anthropic')(session(), asked, { tools })).system;
    expect(large).toContain('===== Ready-made apps =====');
    expect(large).toContain('===== Site templates =====');
    expect(large.indexOf('===== Site templates =====')).toBeLessThan(large.indexOf('===== The app now ====='));
    expect(large).toContain(`ready-made-app-${String(APP_LINES_MAX - 1)} — ${words(APP_LINES_MAX - 1, 80)}: ${words(APP_LINES_MAX - 1, 160).trimEnd()}`);
    expect(large).not.toContain(`ready-made-app-${String(APP_LINES_MAX)} — `);
    expect(large).toContain(`template-bakery-${String(TEMPLATE_LINES_MAX - 1)} — `);
    expect(large).not.toContain(`template-bakery-${String(TEMPLATE_LINES_MAX)} — `);

    // Ollama's: both lists are said, in the room the rest leaves, and the request still leaves room to talk.
    const { system } = await prompt('ollama')(session(), asked, { tools });
    expect(system).toContain('===== Ready-made apps =====');
    expect(system).toContain('===== Site templates =====');
    expect(system).toContain('ready-made-app-0 — ');
    expect(system).toContain('template-bakery-0 — ');
    expect(estimateTokens(system) + toolTokens(tools)).toBeLessThanOrEqual(ASSISTANT_INPUT_TOKEN_LIMIT.ollama - 2000 - CONVERSATION_FLOOR);

    // Named already, or the offer not among the turn's tools: no list of templates either.
    expect((await prompt('ollama', false)(session(), asked, { tools })).system).not.toContain('Site templates');
    expect((await prompt('ollama')(session(), asked, { tools: all })).system).not.toContain('Site templates');
  });

  it('fits the offer lists: whole when there is room, then shorter words, then fewer lines, then none', () => {
    const apps = Array.from({ length: 50 }, (_, n) => ({ key: `app-${String(n)}`, name: 'N'.repeat(80), version: '1.0.0', line: 'L'.repeat(160), copyable: false }));
    const templates = Array.from({ length: 30 }, (_, n) => ({ key: `tpl-${String(n)}`, name: 'T'.repeat(80), line: 'W'.repeat(160) }));
    const count = (text: string, prefix: string): number => text.split('\n').filter((line) => line.startsWith(prefix)).length;
    const whole = fitOffers(apps, templates, 1_000_000);
    expect([count(whole.apps, 'app-'), count(whole.templates, 'tpl-')]).toEqual([APP_LINES_MAX, TEMPLATE_LINES_MAX]);
    expect(whole.apps).toContain(`app-0 — ${'N'.repeat(80)}: ${'L'.repeat(160)}`);
    const room = estimateTokens(`\n\n${whole.apps}\n\n${whole.templates}`);
    // A little less room: every line kept, its words shorter.
    const shorter = fitOffers(apps, templates, room - 500);
    expect([count(shorter.apps, 'app-'), count(shorter.templates, 'tpl-')]).toEqual([APP_LINES_MAX, TEMPLATE_LINES_MAX]);
    expect(shorter.apps).not.toContain('L'.repeat(160));
    expect(estimateTokens(`\n\n${shorter.apps}\n\n${shorter.templates}`)).toBeLessThanOrEqual(room - 500);
    // Much less: fewer lines, from both lists.
    const fewer = fitOffers(apps, templates, 1500);
    expect(count(fewer.apps, 'app-')).toBeLessThan(APP_LINES_MAX);
    expect(count(fewer.templates, 'tpl-')).toBeLessThan(TEMPLATE_LINES_MAX);
    expect(estimateTokens(`\n\n${fewer.apps}\n\n${fewer.templates}`)).toBeLessThanOrEqual(1500);
    expect(fitOffers(apps, templates, 10)).toEqual({ apps: '', templates: '' });
  });

  it('sends what comes next to the buttons, never to a list in words', async () => {
    const { system } = await createPrompt({ root, version: APP_VERSION, skills: createSkills(), providerOf: async () => 'openai-compatible' })(session(), [say('user', 'Track repair jobs.')]);
    expect(system).toContain('call suggest_next in the same reply as apply_app');
    expect(system).toContain('Never end a reply with a list of next steps');
  });

  it('fits Ollama’s window too, the smallest a local model reads', async () => {
    const prompt = createPrompt({ root, version: APP_VERSION, skills: createSkills(), providerOf: async () => 'ollama' });
    const { system } = await prompt(session(), [say('user', 'go')]);
    expect(estimateTokens(system)).toBeLessThan(ASSISTANT_INPUT_TOKEN_LIMIT.ollama - 6000);
  });
});

describe('an add-on that does the job', () => {
  it('the add-ons skill loads for stock, supplies, invoices, discounts and gift cards, and not for a booking page', () => {
    for (const asked of [
      'A small clinic app: patients, visits, and track the supplies each visit uses.',
      'Keep stock of what we sell.',
      'A kitchen app that knows the ingredients of each dish',
      'Tell me which batches are expiring',
      'We do a stocktake every month',
      'Reordering should be automatic',
      'Send an invoice when the job is done',
      'Is there an add-on for it?',
      'Sell gift cards at the till, and let people pay with one.',
      'A 10% discount for members',
      'We hand out coupons at the market',
      'Vouchers for a free coffee',
      'Customers keep store credit with us',
      'A loyalty scheme: the tenth wash is free',
      'Happy hour from five to seven',
      'They pay with a giftcard',
    ]) {
      expect(MENTIONS_ADD_ON.test(asked), asked).toBe(true);
    }
    for (const asked of ['A booking page for a hair salon', 'Our supplier list, with phone numbers', 'Track repair jobs and who is assigned', 'A stockbroker\'s client list', 'A list of discounted cash flows', 'Greeting cards for our gift shop']) {
      expect(MENTIONS_ADD_ON.test(asked), asked).toBe(false);
    }
  });

  const posts = () => {
    const dir = `${root}/apps/repairs/manifest`;
    const table = {
      ref: 'job_parts',
      columns: [
        { ref: 'id', type: 'id', role: 'pk' },
        { ref: 'item_id', type: 'int', nullable: true, rules: { addOnLink: { addOn: 'inventory', table: 'items' } } },
        { ref: 'qty', type: 'decimal', scale: 3 },
        { ref: 'done', type: 'bool' },
      ],
      postings: [{ id: 'stock', into: { addOn: 'inventory', ledger: 'stock', action: 'use-item' }, post: { on: { column: 'done', in: [true] } }, reverse: { on: { column: 'done', from: [true], in: [false] } }, map: { item: 'item_id', quantity: 'qty' } }],
    };
    writeFileSync(`${dir}/tables/job_parts.json`, JSON.stringify(table));
    writeFileSync(
      `${dir}/add-ons.json`,
      JSON.stringify({
        requires: [{ key: 'inventory', range: '>=1.0.8', reason: { 'en-US': 'Parts come out of stock.' } }],
        suggests: [{ key: 'invoices', range: '>=1.0.8', reason: { 'en-US': 'A job can be invoiced.' } }],
        features: [{ id: 'billing-papers', label: { 'en-US': 'Invoices for jobs' }, requires: ['invoices'] }],
      }),
    );
    const app = JSON.parse(readFileSync(`${dir}/app.json`, 'utf8')) as { compatibility: { minAdminiumVersion: string } };
    app.compatibility.minAdminiumVersion = '0.3.18';
    writeFileSync(`${dir}/app.json`, JSON.stringify(app));
    const roles = JSON.parse(readFileSync(`${dir}/roles.json`, 'utf8')) as { tables?: unknown }[];
    roles[0]!.tables = [{ addOn: 'inventory', table: 'items', actions: ['read'] }];
    writeFileSync(`${dir}/roles.json`, JSON.stringify(roles));
  };

  it('the app in short says what posts where, what it suggests and what a role reads of an add-on', () => {
    posts();
    const app = appNow(root, '0.3.18', 'repairs');
    expect(app.text).toContain('The last check: no errors.');
    expect(app.text).toContain('item_id int → inventory.items');
    expect(app.text).toContain('  posts to inventory/stock (use-item): post when done becomes true; reverse when done becomes false (from true); maps item←item_id, quantity←qty');
    expect(app.text).toContain('Requires the add-on inventory >=1.0.8');
    expect(app.text).toContain('Suggests the add-on invoices >=1.0.8');
    expect(app.text).toContain('Feature billing-papers: needs invoices');
    expect(app.text).toMatch(/^Role \S+ on inventory\.items: read$/m);
    expect(app.namesAddOn).toBe(true);
  });

  it('an app that already names an add-on carries the add-ons skill, whatever was said', async () => {
    expect(appNow(root, '0.3.18', 'repairs').namesAddOn).toBe(false);
    const prompt = createPrompt({ root, version: '0.3.18', skills: createSkills(), providerOf: async () => 'anthropic' });
    const marker = '===== adminium-add-ons/SKILL.md =====';
    expect((await prompt(session(), [say('user', 'Add a column for the colour.')])).system).not.toContain(marker);
    posts();
    expect((await prompt(session(), [say('user', 'Add a column for the colour.')])).system).toContain(marker);
    expect(skillsFor(session(), { hasSides: false, mentionsAddOn: false, namesAddOn: true })).toContain('adminium-add-ons/SKILL.md');
    // A manifest that does not pass the check still names its add-on: the skill is needed most then.
    writeFileSync(`${root}/apps/repairs/manifest/tables/job_parts.json`, '{ "ref": ');
    expect(appNow(root, '0.3.18', 'repairs').namesAddOn).toBe(true);
  });

  it('every prompt says how stock is built on, and names the tool', async () => {
    const prompt = createPrompt({ root, version: '0.3.18', skills: createSkills(), providerOf: async () => 'anthropic' });
    const { system } = await prompt(session(), [say('user', 'Add a column.')]);
    expect(system).toContain('then call post_to_ledger with that table');
    expect(system).toContain('Never build a stock table, a code table or a card table of the app\'s own.');
    expect(system).toContain('For a discount, a code or a gift card on an order, write the order\'s tables first, then call build_on_shape with the Offers shape and your tables');
  });
});

describe('an app that is new', () => {
  it('made on a release candidate, asks for that candidate, which an earlier one does not meet', () => {
    scaffoldApp({ root, key: 'early', name: 'Early', sides: [], version: '0.3.18-rc.0+build.4', bare: true });
    const app = JSON.parse(readFileSync(join(root, 'apps/early/manifest/app.json'), 'utf8')) as { compatibility: { minAdminiumVersion: string } };
    expect(app.compatibility.minAdminiumVersion).toBe('0.3.18-rc.0');
  });

  it('starts bare, and its model is shown what a table, a page and a role look like', async () => {
    scaffoldApp({ root, key: 'bikes', name: 'Bike shop', sides: [], version: APP_VERSION, bare: true });
    expect(existsSync(join(root, 'apps/bikes/manifest/app.json'))).toBe(true);
    expect(existsSync(join(root, 'apps/bikes/manifest/tables'))).toBe(false);
    expect(existsSync(join(root, 'apps/bikes/seeds'))).toBe(false);

    const prompt = createPrompt({ root, version: APP_VERSION, skills: createSkills(), providerOf: async () => 'ollama' });
    const { system } = await prompt(session({ appKey: 'bikes' }), [say('user', 'A bike shop.')]);
    expect(system).toContain('The app has no table and no page yet');
    expect(system).toContain('apps/bikes/manifest/tables/items.json\n{"ref":"items"');
    expect(system).toContain('apps/bikes/manifest/pages/bikes-items.json\n{"ref":"bikes-items","template":"page-crud"');
    expect(system).toContain('"page:@bikes-items:view"');
    // Only the one example table: nothing of the starter's second one.
    expect(system).not.toContain('table:@requests');
    expect(system).not.toContain('bikes-requests');
    expect(estimateTokens(system)).toBeLessThan(ASSISTANT_INPUT_TOKEN_LIMIT.ollama / 2);

    // An app with tables is not shown the example again.
    expect((await prompt(session(), [say('user', 'Add a column.')])).system).not.toContain('The app has no table and no page yet');
  });

  it('names the references a build opens most, as read_reference takes them', () => {
    const skills = createSkills();
    const guides = taskGuides(skills);
    const names = [...guides.matchAll(/^- (\S+?\.md)(?=: |$)/gm)].map((found) => found[1] as string);
    expect(names).toContain('adminium-app/references/guides/manifest-by-task--add-a-dashboard-page.md');
    // Stock is an add-on's job: the task is one line of every prompt, whatever words the person used.
    expect(guides).toContain('- adminium-app/references/guides/manifest-by-task--stock-from-the-inventory-add-on.md');
    expect(guides).toContain('- adminium-app/references/guides/manifest-by-task--discounts-codes-and-gift-cards-from-the-offers-add-on.md');
    expect(names.length).toBeGreaterThan(8);
    // A title is said only where the file's name does not say it already.
    expect(guides).toContain('--overview.md: A manifest, task by task');
    expect(guides).not.toContain('--link-two-tables.md:');
    for (const name of names) expect(skills.read(name), name).not.toBeNull();
  });
});

describe('an app copied from a published one', () => {
  it('is described as it is laid out, with its source by folder and not file by file', async () => {
    writeFileSync(`${root}/apps/repairs/build.json`, JSON.stringify({ install: 'npm ci --ignore-scripts', command: 'vite build', output: 'dist-surface/repairs' }));
    mkdirSync(`${root}/apps/repairs/src/screens`, { recursive: true });
    for (let n = 0; n < 40; n += 1) writeFileSync(`${root}/apps/repairs/src/screens/Screen${String(n)}.tsx`, 'export {};');
    writeFileSync(`${root}/apps/repairs/src/main.tsx`, 'export {};');
    const prompt = createPrompt({ root, version: APP_VERSION, skills: createSkills(), providerOf: async () => 'ollama' });
    const { system } = await prompt(session(), [say('user', 'Add a column.')]);
    expect(system).toContain('This app is a copy of a published app');
    expect(system).toContain('apps/repairs/src/screens/ (40 files)');
    expect(system).not.toContain('Screen7.tsx');
    expect(system).toContain('apps/repairs/manifest/tables/items.json');
    expect(estimateTokens(system)).toBeLessThan(ASSISTANT_INPUT_TOKEN_LIMIT.ollama / 2);

    // What goes with every request is the system prompt AND every tool's definition: on Ollama they leave room to talk.
    // (9,967 + 5,753 = 15,720 when this was measured, 2026-10-19.)
    const tools = createDesignerTools({ root, version: APP_VERSION, designer: () => ({ store: { messages: () => [] } }) as never, skills: createSkills(), listAddOns: async () => [], mode: 'live' }, 'repairs');
    const sent = estimateTokens(system) + toolTokens(tools);
    expect(sent).toBeLessThanOrEqual(ASSISTANT_INPUT_TOKEN_LIMIT.ollama - 2000 - CONVERSATION_FLOOR);
  });
});

describe('a picture of a part of a Figma frame', () => {
  it('is sent in the turn read_figma read it and the next, then becomes a line, as a picture of the page is', () => {
    const bytes = Buffer.from('png');
    const message: RunMessage = { role: 'user', content: [{ type: 'image', mediaType: 'image/png', data: '', ref: 'att_00000000000000000009', name: 'figma part 1:5.png' }] };
    const sent = (turn: number) => withPictures([message], { reads: true, bytesOf: () => bytes, turnOf: () => 3, turn });
    expect(sent(4)[0]?.content[0]).toMatchObject({ type: 'image', data: bytes.toString('base64') });
    expect(sent(5)[0]?.content[0]).toMatchObject({ type: 'text' });
  });
});

describe('the room a request has', () => {
  it('counts the tool definitions sent with it, so the conversation is trimmed to what is really left', async () => {
    const prompt = createPrompt({ root, version: APP_VERSION, skills: createSkills(), providerOf: async () => 'ollama' });
    const tools = createDesignerTools({ root, version: APP_VERSION, designer: () => ({ store: { messages: () => [] } }) as never, skills: createSkills(), listAddOns: async () => [], mode: 'live' }, 'repairs');
    expect(toolTokens(tools)).toBeGreaterThan(3000);
    // Four turns of long words: more than fits beside the system prompt and the tools, less than beside the system prompt alone.
    const long = (n: number): string => `Turn ${String(n)}: ${'the menu has a page for each dish with its price and a photo. '.repeat(45)}`;
    const messages: RunMessage[] = Array.from({ length: 4 }, (_, n) => [say('user', long(n)), say('assistant', long(n))]).flat();
    const { system, messages: fitted } = await prompt(session(), messages, { tools });
    const used = estimateTokens(system) + toolTokens(tools) + estimateTokens(JSON.stringify(fitted));
    expect(used).toBeLessThanOrEqual(ASSISTANT_INPUT_TOKEN_LIMIT.ollama - 2000);
    // Without the tools it would have kept more: the trim is the tools' doing.
    const { messages: roomier } = await prompt(session(), messages);
    expect(JSON.stringify(roomier).length).toBeGreaterThan(JSON.stringify(fitted).length);
  });

  it('leaves room to talk on Ollama for a request that asks for screens and names an add-on, with every tool', async () => {
    const prompt = createPrompt({ root, version: APP_VERSION, skills: createSkills(), providerOf: async () => 'ollama' });
    const tools = createDesignerTools({ root, version: APP_VERSION, designer: () => ({ store: { messages: () => [] } }) as never, skills: createSkills(), listAddOns: async () => [], mode: 'live' }, 'repairs');
    const asked = 'A shop with stock and invoices, and a customer page with the menu.';
    const { system } = await prompt(session({ target: 'web' }), [say('user', asked)], { tools });
    expect(system).toContain('===== adminium-add-ons/SKILL.md =====');
    expect(system).toContain('===== adminium-surface/SKILL.md =====');
    expect(ASSISTANT_INPUT_TOKEN_LIMIT.ollama - 2000 - estimateTokens(system) - toolTokens(tools)).toBeGreaterThanOrEqual(CONVERSATION_FLOOR);
  });

  it('counts a tool as a provider wraps it', () => {
    const tool = { name: 'read_figma', description: 'Read one part of the frame.', inputSchema: { type: 'object', properties: {} } };
    expect(toolTokens([])).toBe(0);
    expect(toolTokens([tool])).toBe(estimateTokens(JSON.stringify([{ type: 'function', function: { name: tool.name, description: tool.description, parameters: tool.inputSchema } }])));
  });
});

describe('tables nobody can open', () => {
  const column = (ref: string, references?: string) => ({ ref, type: references === undefined ? 'text' : 'fk', ...(references === undefined ? {} : { references }) });
  it('are named: no page, or no grant; a child of a shown table and the outbox are not', () => {
    const manifest = {
      requiredSchema: {
        tables: [
          { ref: 'customers', columns: [column('name')] },
          { ref: 'bikes', columns: [column('customer_id', 'customers')] },
          { ref: 'invoices', part: 'document', columns: [column('number')] },
          { ref: 'invoice_lines', part: 'lines', columns: [column('document_id', 'invoices')] },
          { ref: 'messages', columns: [column('kind')] },
        ],
      },
      pages: [{ bindings: { rows: 'customers' } }, { bindings: { rows: 'invoices' } }],
      roles: [{ permissions: ['table:@customers:read', 'table:@invoices:read', 'table:@invoice_lines:read', 'page:@x:view'] }],
      outbox: { table: 'messages' },
    };
    // `bikes` hangs off `customers`, which has a page: it is reached from there, and still has no grant.
    expect(unopenedTables(manifest)).toEqual(['- No role is granted the table "bikes": staff cannot read it.']);
    // Nothing leads to `parts`.
    const alone = { ...manifest, requiredSchema: { tables: [...manifest.requiredSchema.tables, { ref: 'parts', columns: [column('name')] }] } };
    expect(unopenedTables(alone)).toContain('- The table "parts" has no dashboard page: nobody can open it.');
    expect(unopenedTables(null)).toEqual([]);
    // A way in for customers, and no screen to come in by.
    const open = { requiredSchema: { tables: [{ ref: 'cakes', columns: [column('name')] }] }, pages: [{ bindings: { rows: 'cakes' } }], roles: [{ permissions: ['table:@cakes:read'] }], publicAccess: [{ table: 'cakes' }] };
    expect(unopenedTables({ ...open, frontends: [{ side: 'staff', kind: 'none' }] })).toEqual([expect.stringContaining('no customer screen')]);
    expect(unopenedTables({ ...open, frontends: [{ side: 'customer', kind: 'spa' }] })).toEqual([]);
  });

  it('says when a role reads a table and not its personal columns', () => {
    const app = (permissions: string[]) => ({
      requiredSchema: { tables: [{ ref: 'orders', columns: [{ ref: 'id' }, { ref: 'customer' }, { ref: 'email' }, { ref: 'contact_phone' }, { ref: 'emailed_at_count' }] }, { ref: 'cakes', columns: [{ ref: 'id' }, { ref: 'name' }] }] },
      roles: [{ key: 'staff', permissions }],
    });
    const lines = unreadPersonalColumns(app(['table:@orders:read', 'table:@cakes:read']));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('The role "staff" reads the table "orders" and not its personal columns (email, contact_phone)');
    expect(lines[0]).toContain('"table:@orders:read_pii"');
    // Granted, or a role that does not read the table at all: nothing to say.
    expect(unreadPersonalColumns(app(['table:@orders:read', 'table:@orders:read_pii']))).toEqual([]);
    expect(unreadPersonalColumns(app(['table:@cakes:read']))).toEqual([]);
    expect(unreadPersonalColumns(null)).toEqual([]);
  });
});

describe('a screen that shows nothing', () => {
  it('is named: the starter’s screen over tables the app lacks, or a few empty lines', () => {
    // The fixture app is the starter with both sides and its own `items`: nothing to say.
    expect(placeholderScreens(root, 'repairs', ['items', 'requests'])).toEqual([]);
    // The same screen in an app with no `items` is the starter's, left as it came.
    expect(placeholderScreens(root, 'repairs', ['cakes'])).toEqual([expect.stringContaining('staff/src/App.tsx is still the starter'), expect.stringContaining('customer/src/App.tsx is still the starter')]);
    writeFileSync(`${root}/apps/repairs/customer/src/App.tsx`, 'export function App() { return <div>Bakery</div>; }');
    expect(placeholderScreens(root, 'repairs', ['items', 'requests'])).toEqual([expect.stringContaining('customer/src/ shows nothing real yet')]);
    // Its calls may live beside App.tsx.
    writeFileSync(`${root}/apps/repairs/customer/src/menu.ts`, 'export const load = (client) => client.list("cakes");');
    // It reads a table now. Whether it is designed is the design check's to say, not this one's.
    expect(placeholderScreens(root, 'repairs', ['items', 'requests'])).toEqual([]);
    writeFileSync(`${root}/apps/repairs/customer/src/App.tsx`, `export function App() { return <div className="page"><label>{en('en-US: Email')}</label></div>; }`);
    expect(placeholderScreens(root, 'repairs', ['items', 'requests'])).toEqual([expect.stringContaining('en() takes the English text alone')]);
    writeFileSync(`${root}/apps/repairs/customer/src/App.tsx`, `export function App() { return <div className="page hero">{en('Email')}</div>; }`);
    expect(placeholderScreens(root, 'repairs', ['items', 'requests'])).toEqual([]);
  });

  it('names what customers read with no sample rows, before the app has a version', () => {
    const app = { kind: 'app', publicAccess: [{ table: 'cakes', methods: ['GET'] }, { table: 'orders', methods: ['POST'] }] };
    expect(emptyFirstPreview(app)).toEqual([expect.stringContaining('Customers read "cakes"')]);
    expect(emptyFirstPreview({ ...app, sampleData: { file: 'seeds/sample.json' } })).toEqual([]);
    // The person asked for none: the empty page is theirs, and the model is not sent back to fill it (seen 2026-11-27).
    expect(emptyFirstPreview(app, 'A cake shop. Add no sample rows yet: I will ask for them later.')).toEqual([]);
    expect(emptyFirstPreview(app, 'A cake shop with a menu.')).toHaveLength(1);
    // The words heard are English: in any other language the reminder itself leaves the choice to what the person asked.
    expect(emptyFirstPreview(app, 'Eine Konditorei. Bitte noch keine Beispieldaten.')[0]).toContain('If the person asked for no sample rows, in whatever words or language, write none and tell them the page is empty until they add rows.');
    expect(emptyFirstPreview({ kind: 'app', publicAccess: [{ table: 'orders', methods: ['POST'] }] })).toEqual([]);
    expect(emptyFirstPreview(null)).toEqual([]);
  });
});

describe('a long session, made to fit', () => {
  const turn = (n: number, resultSize: number): RunMessage[] => [
    say('user', `Request number ${String(n)}`),
    { role: 'assistant', content: [{ type: 'tool_call', id: `c${String(n)}`, name: 'read_file', input: { path: 'a.json' } }] },
    { role: 'user', content: [{ type: 'tool_result', callId: `c${String(n)}`, content: 'x'.repeat(resultSize) }] },
    say('assistant', `Done with number ${String(n)}.`),
  ];

  it('is left alone when it fits', () => {
    const messages = turn(1, 100);
    expect(trimTranscript(messages, 100_000)).toEqual(messages);
  });

  it('cuts old tool results first, keeping the last two turns whole', () => {
    const messages = [...turn(1, 20_000), ...turn(2, 20_000), ...turn(3, 20_000)];
    const trimmed = trimTranscript(messages, 13_000);
    const results = trimmed.flatMap((message) => message.content.flatMap((block) => (block.type === 'tool_result' ? [block.content.length] : [])));
    expect(results[0]).toBeLessThan(400);
    expect(results.slice(1)).toEqual([20_000, 20_000]);
  });

  it('folds whole old turns into a line each, keeps the first message, and never leaves a call without its answer', () => {
    const messages = Array.from({ length: 12 }, (_value, index) => turn(index + 1, 4000)).flat();
    const trimmed = trimTranscript(messages, 3000);
    expect(trimmed[0]).toEqual(say('user', 'Request number 1'));
    expect(JSON.stringify(trimmed)).toContain('Earlier: Request number 2 → Done with number 2.');
    // Every call still has its answer.
    expect(closeDangling(trimmed)).toEqual(trimmed);
    expect(estimateTokens(JSON.stringify(trimmed))).toBeLessThan(estimateTokens(JSON.stringify(messages)) / 4);
  });
});

describe('pictures, made ready to send', () => {
  const picture = (ref: string): RunMessage['content'][number] => ({ type: 'image', mediaType: 'image/png', data: '', ref, name: `${ref}.png` });
  const user = (text: string, ...refs: string[]): RunMessage => ({ role: 'user', content: [{ type: 'text', text }, ...refs.map(picture)] });
  const said = (text: string): RunMessage => ({ role: 'assistant', content: [{ type: 'text', text }] });
  const bytesOf = (size = 4) => (ref: string) => Buffer.alloc(size, ref.length);
  const sent = (messages: RunMessage[]): string[] => messages.flatMap((message) => message.content.flatMap((block) => (block.type === 'image' && block.data.length > 0 ? [block.ref ?? ''] : [])));
  const lines = (messages: RunMessage[]): string => messages.flatMap((message) => message.content.flatMap((block) => (block.type === 'text' ? [block.text] : []))).join(' ');

  it('goes by the turn a picture was attached in: a line the server sends back mid-turn is not a turn', () => {
    const turns = new Map([['a', 3]]);
    // Turn 3, with two "Before you finish" lines sent back by the server: the picture is still this turn's.
    const messages = [user('Make it look like this.', 'a'), said(''), user('Before you finish: one'), said(''), user('Before you finish: two')];
    expect(sent(withPictures(messages, { reads: true, bytesOf: bytesOf(), turnOf: (ref) => turns.get(ref), turn: 3 }))).toEqual(['a']);
    // A picture the person attached is the design the app is built from: it goes with every later turn of the session (owner ruling 2026-10-11).
    expect(sent(withPictures(messages, { reads: true, bytesOf: bytesOf(), turnOf: (ref) => turns.get(ref), turn: 4 }))).toEqual(['a']);
    expect(sent(withPictures(messages, { reads: true, bytesOf: bytesOf(), turnOf: (ref) => turns.get(ref), turn: 9 }))).toEqual(['a']);
  });

  it('sends a picture the server took of the page in its turn and the next, and no longer', () => {
    const page: RunMessage = { role: 'user', content: [{ type: 'text', text: 'This picture is the customer page as it shows now.' }, { type: 'image', mediaType: 'image/jpeg', data: '', ref: 'page', name: 'the customer page as it shows.jpg' }] };
    const messages = [user('Make it look like this.', 'a'), said(''), page];
    const turns = new Map([['a', 1], ['page', 1]]);
    expect(sent(withPictures(messages, { reads: true, bytesOf: bytesOf(), turnOf: (ref) => turns.get(ref), turn: 2 }))).toEqual(['a', 'page']);
    const later = withPictures(messages, { reads: true, bytesOf: bytesOf(), turnOf: (ref) => turns.get(ref), turn: 3 });
    expect(sent(later)).toEqual(['a']);
    expect(lines(later)).toContain('(A picture of the page as it showed then. It is not sent again.)');
  });

  it('says an older picture was there when a request cannot carry them all', () => {
    const five = 5 * 1024 * 1024;
    const turns = new Map([['old', 1], ['p1', 3], ['p2', 3]]);
    const out = withPictures([user('First.', 'old'), said('ok'), user('Now these.', 'p1', 'p2')], { reads: true, bytesOf: bytesOf(five), turnOf: (ref) => turns.get(ref), turn: 3 });
    expect(sent(out)).toEqual(['p1', 'p2']);
    expect(lines(out)).toContain('A picture the person attached earlier: "old.png"');
  });

  it('says a picture the server took of the page, since replaced, as that: nobody attached it, and the person is not asked to describe it', () => {
    const page: RunMessage = { role: 'user', content: [{ type: 'text', text: 'This picture is the customer page as it shows now.' }, { type: 'image', mediaType: 'image/jpeg', data: '', ref: 'gone', name: 'the customer page as it shows.jpg' }] };
    // Its file was taken out when a newer picture of the page came: there are no bytes for it.
    const told = withPictures([page], { reads: true, bytesOf: () => null, turnOf: () => 1, turn: 2 });
    expect(sent(told)).toEqual([]);
    expect(lines(told)).toContain('(A picture of the page as it showed then. It is not sent again.)');
    expect(lines(told)).not.toContain('attached');
    expect(lines(withPictures([page], { reads: false, bytesOf: () => null, turnOf: () => 1, turn: 2 }))).not.toContain('attached');
  });

  it('sends none to a model that reads none, or once a request with pictures was refused', () => {
    const blind = withPictures([user('Like this.', 'a')], { reads: false, bytesOf: bytesOf(), turnOf: () => 1, turn: 1 });
    expect(sent(blind)).toEqual([]);
    expect(lines(blind)).toContain('You cannot see it: this model does not read pictures.');
  });

  it('a picture attached again goes once, with the newest message that carries it', () => {
    // Turn 2 failed and was asked again as turn 3 with the same file.
    const messages = [user('Like this.', 'a'), user('Like this.', 'a')];
    const out = withPictures(messages, { reads: true, bytesOf: bytesOf(), turnOf: () => 3, turn: 3 });
    expect(out.map((message) => sent([message]))).toEqual([[], ['a']]);
    expect(lines([out[0] as RunMessage])).toContain('The picture "a.png" is with a later message.');
  });

  it('keeps one request under what a provider takes: the newest pictures first', () => {
    const five = 5 * 1024 * 1024;
    const messages = [user('One.', 'p1', 'p2'), said('ok'), user('Two.', 'p3', 'p4')];
    const out = withPictures(messages, { reads: true, bytesOf: bytesOf(five), turnOf: () => 2, turn: 2 });
    // Twelve megabytes: two of five fit, and they are the newest two.
    expect(sent(out)).toEqual(['p3', 'p4']);
    expect(lines(out)).toContain('"p1.png". You cannot see it: it could not be sent with this request');
  });
});

describe('a phone app', () => {
  const MOBILE = 'adminium-mobile/SKILL.md';
  const SURFACE = 'adminium-surface/SKILL.md';

  it('carries the phone skill with the Mobile target, for an app that has a phone side, and when the person asks for one', () => {
    expect(skillsFor(session({ target: 'mobile' as DesignerSession['target'] }), { hasSides: false, mentionsAddOn: false })).toEqual(['adminium/SKILL.md', 'adminium-app/SKILL.md', 'adminium-app/references/INDEX.md', MOBILE]);
    expect(skillsFor(session(), { hasSides: false, mentionsAddOn: false, hasPhone: true })).toContain(MOBILE);
    expect(skillsFor(session({ target: 'dashboard' }), { hasSides: false, mentionsAddOn: false, hasPhone: true })).toContain(MOBILE);
    expect(skillsFor(session(), { hasSides: false, mentionsAddOn: false, mentionsPhoneApp: true })).toContain(MOBILE);
    expect(skillsFor(session({ target: 'web' }), { hasSides: false, mentionsAddOn: false, mentionsPhoneApp: true })).toContain(MOBILE);
  });

  it('does not carry it for words about a phone app when the person asked for the dashboard alone, or with no word of one', () => {
    expect(skillsFor(session({ target: 'dashboard' }), { hasSides: false, mentionsAddOn: false, mentionsPhoneApp: true })).not.toContain(MOBILE);
    expect(skillsFor(session(), { hasSides: false, mentionsAddOn: false, mentionsScreens: true })).not.toContain(MOBILE);
    expect(skillsFor(session({ target: 'web' }), { hasSides: true, mentionsAddOn: false })).not.toContain(MOBILE);
  });

  it('with the Mobile target, words a website is asked for in are about the phone app: no surface skill unless the app has web sides', () => {
    const mobile = session({ target: 'mobile' as DesignerSession['target'] });
    expect(skillsFor(mobile, { hasSides: false, mentionsAddOn: false, mentionsScreens: true })).not.toContain(SURFACE);
    expect(skillsFor(mobile, { hasSides: false, mentionsAddOn: false, mentionsScreens: true })).toContain(MOBILE);
    expect(skillsFor(mobile, { hasSides: true, mentionsAddOn: false, mentionsScreens: true })).toEqual(expect.arrayContaining([SURFACE, MOBILE]));
    // The add-ons skill is its own question.
    expect(skillsFor(mobile, { hasSides: false, mentionsAddOn: true })).toEqual(expect.arrayContaining([MOBILE, 'adminium-add-ons/SKILL.md']));
  });

  it('knows a phone app when it is asked for, and not a phone that rings', () => {
    for (const asked of ['I want a phone app for my customers', 'Can you make an iOS app?', 'An iPhone app to order ahead', 'a mobile app for bookings', 'An Android app too', 'an app for their phones', 'Build it with Expo', 'a React Native app']) {
      expect(MENTIONS_PHONE_APP.test(asked), asked).toBe(true);
    }
    for (const asked of ['customers can phone us', 'Store each customer’s phone number', 'The site should work on mobile', 'A booking page for the salon']) {
      expect(MENTIONS_PHONE_APP.test(asked), asked).toBe(false);
    }
  });

  it('takes the words for a phone app alone only when no page in a browser is asked for with it', () => {
    for (const asked of ['A phone app where customers can order ahead', 'an iOS app for my staff to see bookings', 'Build it with Expo, customers can book']) {
      expect(asksOnlyForPhoneApp(asked), asked).toBe(true);
    }
    for (const asked of ['A booking website for customers, and a mobile app later', 'a phone app and a public page to register', 'an app for our trade expo, visitors register on a public page', 'customers can book on the website', 'A kiosk and an Android app']) {
      expect(asksOnlyForPhoneApp(asked), asked).toBe(false);
    }
    // With both asked for, the website keeps its skill, and the phone app has its own beside it.
    const auto = session({ target: 'auto' as DesignerSession['target'] });
    const both = 'A booking website for customers, and a mobile app later';
    const names = skillsFor(auto, { hasSides: false, mentionsAddOn: false, mentionsScreens: MENTIONS_SCREENS.test(both) && !asksOnlyForPhoneApp(both), mentionsPhoneApp: MENTIONS_PHONE_APP.test(both) });
    expect(names).toEqual(expect.arrayContaining(['adminium-surface/SKILL.md', MOBILE]));
  });

  it('the app as the model is told it says whether it has a phone side, and a turn on one reads the phone skill', async () => {
    expect(appNow(root, APP_VERSION, 'repairs').hasPhone).toBe(false);
    const io = fakeIo({ interactive: false });
    const deps = fakeDeps({ cwd: root, env: {} });
    deps.runProcess = () => ({ status: 0, stdout: '' });
    expect(await runCli(['app', 'new', 'cafe', '--mobile', '--no-install'], { io, deps }), io.stderr()).toBe(0);
    expect(appNow(root, APP_VERSION, 'cafe').hasPhone).toBe(true);
    const prompt = createPrompt({ root, version: APP_VERSION, skills: createSkills(), providerOf: async () => 'ollama' });
    expect((await prompt(session({ appKey: 'cafe' }), [say('user', 'Make the buttons bigger.')])).system).toContain(`===== ${MOBILE} =====`);
    expect((await prompt(session(), [say('user', 'Make the buttons bigger.')])).system).not.toContain(`===== ${MOBILE} =====`);
    expect((await prompt(session(), [say('user', 'I want a phone app for my customers.')])).system).toContain(`===== ${MOBILE} =====`);
  });
});

describe('a person who brings the pictures', () => {
  it('is heard in the words people use for it, and in no others', () => {
    for (const said of [
      'I will provide you with the properties images after you bootstrap the website. You can put an empty placeholder until I give you the images.',
      'Leave empty boxes where the photos go.',
      "We'll send the pictures next week.",
      'Use our own photos, I upload them later.',
      'No stock photos please.',
    ]) {
      expect(WANTS_OWN_PICTURES.test(said), said).toBe(true);
    }
    for (const said of ['A site for my bakery with nice pictures of the cakes.', 'Customers send a photo of the damage with the form.', 'I will give you the menu tomorrow.']) {
      expect(WANTS_OWN_PICTURES.test(said), said).toBe(false);
    }
  });

  it('hears a person who wants no sample rows, so the empty first page they asked for is not filled against their word', async () => {
    // Seen 2026-11-27: "Add no sample rows yet: I will ask for them in a later step." and six services were seeded all the same.
    for (const said of [
      'A bike repair shop. Add no sample rows yet: I will ask for them in a later step.',
      'Build it without any sample data, I import my own.',
      "Don't add example rows.",
      'Do not write demo content for now.',
      'Please skip the dummy data.',
      'Leave out the sample records.',
    ]) {
      expect(WANTS_NO_SAMPLE_ROWS.test(said), said).toBe(true);
    }
    for (const said of ['A bakery with a menu of cakes.', 'Add sample rows for the services.', 'No rows should be deleted when I import.', 'There is no data yet, so make some.', 'I have no sample data so make some up.', 'There is no demo content yet, please add some.', 'The shop has no test data, write a few rows.']) {
      expect(WANTS_NO_SAMPLE_ROWS.test(said), said).toBe(false);
    }
    // The rule the model is given says so too.
    const prompt = createPrompt({ root, version: APP_VERSION, skills: createSkills(), providerOf: async () => 'openai-compatible' });
    expect((await prompt(session({ target: 'web' }), [say('user', 'A bakery.')])).system).toContain('unless the person asks for no sample rows, write 4 to 8 believable ones for each table customers read');
  });
});

describe('an app made before picture spots', () => {
  it('is told how its pictures become spots, to do only when the person asks; an app with spots is told nothing of it', () => {
    expect(appNow(root, APP_VERSION, 'repairs').text).not.toContain('made before picture spots');
    mkdirSync(join(root, 'apps/repairs/assets/pictures'), { recursive: true });
    writeFileSync(join(root, 'apps/repairs/assets/pictures/hero-1.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0]));
    writeFileSync(join(root, 'apps/repairs/customer/src/Hero.tsx'), "import hero1 from '../../assets/pictures/hero-1.jpg';\nexport const Hero = () => <img src={hero1} alt='The shop' />;\n");
    const said = appNow(root, APP_VERSION, 'repairs').text;
    expect(said).toContain('Its screens import 1 picture(s) from assets/pictures/, made before picture spots: hero-1.jpg. Only when the person asks to make them swappable:');
  });
});

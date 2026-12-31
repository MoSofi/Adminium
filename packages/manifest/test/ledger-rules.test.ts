// SPDX-License-Identifier: MIT
/**
 * Ledgers and postings as one manifest can check them: the declaration, the
 * receipt table, a posting's points and mappings, the fit of a posting with
 * the action it names, and the column rules that came with them.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, LEDGER_COLUMNS_FLOOR, LEDGER_READS_FLOOR, ledgersOf, ledgersSchema, postingFitIssues, postingSchema, validateManifest, WORD_FLOORS, type Ledger, type Manifest, type Posting } from '../src/index.js';
import { LEDGER, LEDGER_HOST, LEDGER_KIT, RECEIPTS } from './ledger-kit-fixture.js';

type Doc = Record<string, unknown>;
interface TableDoc {
  ref: string;
  columns: Doc[];
  postings?: Doc[];
  states?: Doc;
}

const issuesOf = (doc: unknown): string[] => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};

/** The kit with one table changed, or the ledger, or anything at the top. */
function kit(over: { table?: [string, (table: TableDoc) => TableDoc]; ledger?: Doc; addOn?: Doc; top?: Doc } = {}): Doc {
  const doc = structuredClone(LEDGER_KIT) as unknown as { requiredSchema: { tables: TableDoc[] }; addOn: Doc };
  if (over.table !== undefined) {
    const [ref, change] = over.table;
    doc.requiredSchema.tables = doc.requiredSchema.tables.map((table) => (table.ref === ref ? change(table) : table));
  }
  if (over.ledger !== undefined) doc.addOn = { ...doc.addOn, ledgers: [{ ...structuredClone(LEDGER), ...over.ledger }] };
  if (over.addOn !== undefined) doc.addOn = { ...doc.addOn, ...over.addOn };
  return { ...(doc as unknown as Doc), ...(over.top ?? {}) };
}

function host(table: string, change: (table: TableDoc) => TableDoc, top: Doc = {}): Doc {
  const doc = structuredClone(LEDGER_HOST) as unknown as { requiredSchema: { tables: TableDoc[] } };
  doc.requiredSchema.tables = doc.requiredSchema.tables.map((candidate) => (candidate.ref === table ? change(candidate) : candidate));
  return { ...(doc as unknown as Doc), ...top };
}
const posting = (over: Doc) => (table: TableDoc): TableDoc => ({ ...table, postings: [{ ...(table.postings ?? [])[0], ...over }] });
const column = (ref: string, change: (column: Doc) => Doc) => (table: TableDoc): TableDoc => ({ ...table, columns: table.columns.map((c) => (c['ref'] === ref ? change(c) : c)) });

describe('the two fixtures', () => {
  it('validate, and the add-on\'s ledgers read back typed', () => {
    expect(issuesOf(LEDGER_KIT)).toEqual([]);
    expect(issuesOf(LEDGER_HOST)).toEqual([]);
    const result = validateManifest(LEDGER_KIT);
    expect(result.ok && ledgersOf(result.manifest as Manifest).map((ledger) => [ledger.id, Object.keys(ledger.actions)])).toEqual([['units', ['use', 'count']]]);
  });

  it('use words that need the install floor', () => {
    expect(new Set(installFloorWords(LEDGER_KIT).map((found) => found.word))).toEqual(
      new Set(['addOn.ledgers', 'requiredSchema.prefixed', 'table.postings', 'states.planned', 'column.tableRef', 'column.announce', 'rollup.capUnless']),
    );
    expect(new Set(installFloorWords(LEDGER_HOST).map((found) => found.word))).toEqual(new Set(['table.postings', 'column.addOnLink', 'column.plainText', 'column.customerKey']));
    expect(issuesOf({ ...LEDGER_HOST, compatibility: { minAdminiumVersion: '0.3.17' } }).join('\n')).toContain('"table.postings" is read by Adminium 0.3.18 and later');
  });
});

describe('a ledger declaration', () => {
  it('takes one to four ledgers with distinct ids, each with a receipt table, writes and actions', () => {
    expect(ledgersSchema.safeParse([LEDGER]).success).toBe(true);
    expect(ledgersSchema.safeParse([LEDGER, LEDGER]).success).toBe(false);
    expect(ledgersSchema.safeParse([{ ...LEDGER, actions: {} }]).success).toBe(false);
    expect(ledgersSchema.safeParse([{ ...LEDGER, writes: {} }]).success).toBe(false);
    expect(ledgersSchema.safeParse([{ ...LEDGER, refusal: 'money' }]).success).toBe(false);
  });

  it('takes up to 24 actions, and more than sixteen only from the release that reads them', () => {
    const many = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`act-${String(i + 1)}`, LEDGER.actions.use]));
    expect(ledgersSchema.safeParse([{ ...LEDGER, actions: many(24) }]).success).toBe(true);
    expect(ledgersSchema.safeParse([{ ...LEDGER, actions: many(25) }]).success).toBe(false);
    expect(installFloorWords(kit({ ledger: { actions: many(16) } })).map((one) => one.word)).not.toContain('ledger.manyActions');
    expect(installFloorWords(kit({ ledger: { actions: many(17) } })).find((one) => one.word === 'ledger.manyActions')).toEqual({ word: 'ledger.manyActions', path: 'addOn.ledgers.0.actions' });
  });

  it('more than six reads, and a chain of four, only from the release that runs them', () => {
    const read = (as: string, from: unknown) => ({ as, table: 'accounts', by: [{ column: 'id', from }] });
    const words = (reads: unknown[]) => installFloorWords(kit({ ledger: { actions: { use: { ...LEDGER.actions.use, reads } } } })).filter((one) => one.word.endsWith('Reads'));
    const chain = [read('a', 'input.account'), read('b', ['input.account', 'a.id']), read('c', 'b.id'), read('d', 'c.id')];
    const path = 'addOn.ledgers.0.actions.use.reads';
    expect(words(Array.from({ length: 6 }, (_, i) => read(`r${String(i)}`, 'input.account')))).toEqual([]);
    expect(words(Array.from({ length: 7 }, (_, i) => read(`r${String(i)}`, 'input.account')))).toEqual([{ word: 'ledger.manyReads', path }]);
    expect(words(chain.slice(0, 3))).toEqual([]);
    expect(words(chain)).toEqual([{ word: 'ledger.deepReads', path }]);
    expect([WORD_FLOORS['ledger.manyReads'], WORD_FLOORS['ledger.deepReads']]).toEqual([LEDGER_READS_FLOOR, LEDGER_READS_FLOOR]);
  });

  it('a read that asks for some columns, or for more than a thousand rows, only from the release that reads it so', () => {
    const doc = (more: Doc) => kit({ ledger: { actions: { use: LEDGER.actions.use, count: { ...LEDGER.actions.count, reads: [{ ...LEDGER.actions.count.reads[0], ...more }] } } } });
    const words = (more: Doc) => installFloorWords(doc(more)).filter((one) => one.word === 'ledger.readColumns' || one.word === 'ledger.largeReads');
    const path = 'addOn.ledgers.0.actions.count.reads.0';
    expect(words({ limit: 1000 })).toEqual([]);
    expect(words({ columns: ['name'], limit: 1001 })).toEqual([{ word: 'ledger.readColumns', path: `${path}.columns` }, { word: 'ledger.largeReads', path: `${path}.limit` }]);
    expect([WORD_FLOORS['ledger.readColumns'], WORD_FLOORS['ledger.largeReads'], WORD_FLOORS['column.ledgerOnly']]).toEqual([LEDGER_COLUMNS_FLOOR, LEDGER_COLUMNS_FLOOR, LEDGER_COLUMNS_FLOOR]);
    const now = (more: Doc) => issuesOf({ ...doc(more), compatibility: { minAdminiumVersion: LEDGER_COLUMNS_FLOOR } }).join('\n');
    expect(now({ columns: ['name'], limit: 3000 })).toBe('');
    expect(now({ limit: 3001 })).not.toBe('');
    expect(now({ columns: [] })).not.toBe('');
    expect(now({ columns: ['name', 'name'] })).toContain('a column is named once');
    expect(now({ columns: ['name', 'gone'] })).toContain('reads.0.columns.1: "accounts" has no column "gone"');
  });

  it('a row that may be left empty only from the release that hands it over, and a posting may leave it out', () => {
    const use = { ...LEDGER.actions.use, inputs: { ...LEDGER.actions.use.inputs, job: 'rowRef?' } };
    const asked = (inputs: unknown) => installFloorWords(kit({ ledger: { actions: { use: { ...LEDGER.actions.use, inputs } } } })).filter((one) => one.word === 'ledger.optionalRowInput');
    expect(asked(use.inputs)).toEqual([{ word: 'ledger.optionalRowInput', path: 'addOn.ledgers.0.actions.use.inputs' }]);
    expect(asked({ ...use.inputs, job: 'rowRef' })).toEqual([]);
    expect(WORD_FLOORS['ledger.optionalRowInput']).toBe(LEDGER_READS_FLOOR);
    const read = (from: string) => ledgersSchema.safeParse([{ ...LEDGER, actions: { use: { ...use, reads: [...LEDGER.actions.use.reads, { as: 'held', table: 'accounts', by: [{ column: 'id', from }] }] } } }]).success;
    expect(read('input.job.row')).toBe(true);
  });

  it('an action reads at most ten times, by known sources, and never deletes', () => {
    const action = LEDGER.actions.use;
    const withReads = (reads: unknown[]) => ledgersSchema.safeParse([{ ...LEDGER, actions: { use: { ...action, reads } } }]).success;
    const read = (as: string, from: unknown) => ({ as, table: 'accounts', by: [{ column: 'id', from }] });
    expect(withReads(Array.from({ length: 10 }, (_, i) => read(`r${String(i)}`, 'input.account')))).toBe(true);
    expect(withReads(Array.from({ length: 11 }, (_, i) => read(`r${String(i)}`, 'input.account')))).toBe(false);
    expect(withReads([read('a', ['input.account', 'accounts.id', 'source.row'])])).toBe(true);
    expect(withReads([read('a', 'input.what.table'), read('b', 'setting.low_below'), read('c', 'uses.voucher')])).toBe(true);
    expect(withReads([read('a', 'now')])).toBe(false);
    expect(withReads([read('a', 'input.account'), read('a', 'input.account')])).toBe(false);
    expect(ledgersSchema.safeParse([{ ...LEDGER, writes: { entries: { delete: true } } }]).success).toBe(false);
  });

  it('is refused in the manifest with the place it is written', () => {
    expect(issuesOf(kit({ ledger: { refusal: 'money' } })).join('\n')).toContain('addOn.ledgers.0.refusal');
  });

  it('needs the add-on to provide posting-rows exactly once', () => {
    expect(issuesOf(kit({ addOn: { provides: [] } })).join('\n')).toContain('an add-on with ledgers provides the contract "posting-rows" exactly once');
    const twice = [{ contract: 'posting-rows', version: 1, server: 'dist/a.js' }, { contract: 'posting-rows', version: 1, server: 'dist/b.js' }];
    expect(issuesOf(kit({ addOn: { provides: twice } })).join('\n')).toContain('exactly once');
  });
});

describe('the receipt table', () => {
  const receipts = (change: (table: TableDoc) => TableDoc) => issuesOf(kit({ table: ['postings', change] })).join('\n');

  it('is exactly what Adminium writes', () => {
    expect(RECEIPTS.columns).toHaveLength(17);
    expect(receipts((table) => ({ ...table, columns: table.columns.filter((c) => c['ref'] !== 'round') }))).toContain('a receipt table has a column "round" (int)');
    expect(receipts((table) => ({ ...table, columns: [...table.columns, { ref: 'memo', type: 'text', maxLength: 40, nullable: true }] }))).toContain('take out "memo"');
    expect(receipts(column('phase', (c) => ({ ...c, enum: ['reserve', 'post'] })))).toContain('"postings.phase" takes exactly "reserve", "post", "reverse"');
  });

  it('a receipt key column is never nullable, and held_until always is', () => {
    expect(receipts(column('source_line', (c) => ({ ...c, nullable: true })))).toContain('"postings.source_line" is part of every receipt: it is never nullable');
    expect(receipts(column('held_until', (c) => ({ ...c, nullable: false })))).toContain('"postings.held_until" is empty while nothing is held: make it nullable');
  });

  it('holds its table names as stored names, in bounded text', () => {
    expect(receipts(column('source_table', (c) => ({ ref: c['ref'], type: 'text', maxLength: 128 })))).toContain('"postings.source_table" holds a table\'s stored name: give it rules.tableRef');
    expect(receipts(column('source_row', (c) => ({ ref: c['ref'], type: 'text' })))).toContain('"postings.source_row" needs a maxLength');
  });

  it('is one of the add-on\'s own tables', () => {
    expect(issuesOf(kit({ ledger: { receipts: 'receipts' } })).join('\n')).toContain('addOn.ledgers.0.receipts: the receipt table "receipts" is not one of this add-on\'s own tables');
  });
});

describe('a posting', () => {
  it('two tables of lines under one parent do not share a rule\'s id: their receipts could not be told apart', () => {
    // A second table of lines under the same orders, with the first one's rules as they are — or under ids of its own.
    const twinned = (rename: (id: string) => string, parent = 'orders'): string => {
      const doc = structuredClone(LEDGER_HOST) as unknown as { requiredSchema: { tables: TableDoc[] } };
      const lines = doc.requiredSchema.tables.find((table) => table.ref === 'order_lines')!;
      const copy = structuredClone(lines);
      doc.requiredSchema.tables.push({ ...copy, ref: 'surcharges', columns: copy.columns.map((c) => (c['ref'] === 'order_id' ? { ...c, references: parent } : c)), postings: (lines.postings ?? []).map((rule) => ({ ...rule, id: rename(String((rule as Doc)['id'])) })) });
      return issuesOf(doc).join('\n');
    };
    const lineId = String(((LEDGER_HOST.requiredSchema.tables as unknown as TableDoc[]).find((table) => table.ref === 'order_lines')!.postings![0] as Doc)['id']);
    expect(twinned((id) => id)).toContain(`requiredSchema.tables.${String(LEDGER_HOST.requiredSchema.tables.length)}.postings.0.id: "order_lines" has a posting "${lineId}" for lines of "orders" too: give the two different ids`);
    expect(twinned((id) => `extra-${id}`)).not.toContain('give the two different ids');
    // Lines of another parent are no twins, whatever their rules are called.
    expect(twinned((id) => id, 'visits')).not.toContain('give the two different ids');
    // The same id on a table that is no line of that parent is nobody's twin.
    expect(issuesOf(host('visits', posting({ id: lineId }))).join('\n')).not.toContain('give the two different ids');
  });

  it('an amount Adminium decides is never written over the row\'s key or its state', () => {
    const deciding = (to: string) =>
      issuesOf(
        kit({
          table: ['requests', posting({ map: { account: 'account_id', quantity: to } })],
          ledger: { actions: { ...LEDGER.actions, use: { ...LEDGER.actions.use, decides: [{ input: 'quantity', min: '0', max: { read: 'accounts', column: 'balance' } }] } } },
        }),
      ).join('\n');
    expect(deciding('id')).toContain('"quantity" is decided by Adminium and written to "requests.id", which is the row\'s key');
    expect(deciding('status')).toContain('"quantity" is decided by Adminium and written to "requests.status", which keeps the row\'s state');
    expect(deciding('quantity')).not.toContain('is decided by Adminium and written to');
  });

  it('a hold lasts until a moment a row keeps: a column, or one of the parent\'s', () => {
    const until = (heldUntil: unknown) => issuesOf(host('order_lines', posting({ heldUntil }))).join('\n');
    expect(until({ parent: 'hold_until' })).toBe('');
    for (const other of [{ value: '2026-01-01' }, { row: true }, { setting: 'days' }]) expect(until(other), JSON.stringify(other)).toContain('how long a hold lasts is read from a column of the row');
  });

  it('declares when it reserves or posts, with at most six on a table and one id each', () => {
    expect(issuesOf(host('order_lines', posting({ reserve: undefined, post: undefined }))).join('\n')).toContain('a posting declares when it reserves, when it posts, or both');
    const six = (table: TableDoc): TableDoc => ({ ...table, postings: Array.from({ length: 7 }, (_, i) => ({ ...(table.postings ?? [])[0], id: `line-${String(i)}` })) });
    expect(issuesOf(host('order_lines', six))).not.toEqual([]);
    const twice = (table: TableDoc): TableDoc => ({ ...table, postings: [(table.postings ?? [])[0]!, (table.postings ?? [])[0]!] });
    expect(issuesOf(host('order_lines', twice)).join('\n')).toContain('two postings of the table share an id');
  });

  it('goes into an add-on the manifest names, switched by a feature that needs it', () => {
    expect(issuesOf(host('order_lines', posting({ into: { addOn: 'offers', ledger: 'value', action: 'spend' } }))).join('\n')).toContain('"offers" is not an add-on this manifest names');
    expect(issuesOf(host('order_lines', posting({ needs: 'printing' }))).join('\n')).toContain('"printing" is not one of the app\'s addOns.features');
    expect(issuesOf(host('order_lines', posting({ into: { addOn: 'ledger-host', ledger: 'units', action: 'use' } }))).join('\n')).toContain("a posting goes into an add-on's ledger, not into the app itself");
  });

  it('judges a state point on the row that has states: the via parent\'s', () => {
    expect(issuesOf(host('order_lines', posting({ post: { on: { to: ['shipped'] } } }))).join('\n')).toContain('"shipped" is not a state of "orders"');
    expect(issuesOf(host('order_lines', posting({ via: 'account_id' }))).join('\n')).toContain('"order_lines.account_id" is not a foreign key of the table');
    expect(issuesOf(host('visits', posting({ post: { on: { to: ['seen'] } } }))).join('\n')).toContain('"visits" declares no states to move between: name a column and its values instead');
  });

  it('a row\'s own posting with a post and a reverse may be posted again on a change; a line\'s, a hold\'s or one with no give-back may not', () => {
    const rc15 = { compatibility: { minAdminiumVersion: '0.4.0-rc.15' } };
    expect(issuesOf(host('visits', posting({ onChange: 'repost' }), rc15))).toEqual([]);
    expect(issuesOf(host('visits', posting({ onChange: 'again' }))).join('\n')).toContain('requiredSchema.tables.2.postings.0.onChange');
    expect(issuesOf(host('order_lines', posting({ onChange: 'repost' }))).join('\n')).toContain('a posting of lines ("via") is never posted again on a change');
    expect(issuesOf(host('order_lines', posting({ onChange: 'repost' }))).join('\n')).toContain('a posting that holds first ("reserve") is never posted again on a change');
    expect(issuesOf(host('visits', posting({ onChange: 'repost', reverse: undefined }))).join('\n')).toContain('says when it posts ("post") and when it is given back ("reverse")');
    // A word an older Adminium does not read: from the release that reads it.
    expect(installFloorWords(host('visits', posting({ onChange: 'repost' }))).find((one) => one.word === 'posting.onChange')).toEqual({ word: 'posting.onChange', path: 'requiredSchema.tables.2.postings.0.onChange' });
    expect(issuesOf(host('visits', posting({ onChange: 'repost' }), { compatibility: { minAdminiumVersion: '0.4.0-rc.14' } })).join('\n')).toContain('"posting.onChange" is read by Adminium 0.4.0-rc.15 and later');
  });

  it('a column point names a column of the judged row; "own" is said under via', () => {
    expect(issuesOf(host('visits', posting({ post: { on: { column: 'state', in: ['seen'] } } }))).join('\n')).toContain('"visits" has no column "state"');
    expect(issuesOf(host('visits', posting({ reverse: { on: { column: 'voided_at', set: true, own: true } } }))).join('\n')).toContain('"own" judges a point on the line itself: it is said under "via"');
    expect(issuesOf(host('order_lines', posting({ reverse: { on: { column: 'voided_at', set: true, own: true } } })))).toEqual([]);
    expect(issuesOf(host('visits', posting({ reverse: { on: { column: 'status', set: true } } }))).join('\n')).toContain('"visits.status" is never empty, so it is never "set"');
  });

  it('maps columns of the row, of the parent under via, a setting or a value', () => {
    expect(issuesOf(host('order_lines', posting({ map: { account: 'account', quantity: 'qty' } }))).join('\n')).toContain('"order_lines" has no column "account"');
    expect(issuesOf(host('order_lines', posting({ heldUntil: { parent: 'held' } }))).join('\n')).toContain('"orders" has no column "held"');
    expect(issuesOf(host('visits', posting({ map: { account: 'account_id', quantity: { parent: 'qty' } } }))).join('\n')).toContain('a column of the parent is read under "via"');
    expect(issuesOf(host('order_lines', posting({ unlessSet: 'removed_at' }))).join('\n')).toContain('"order_lines" has no column "removed_at"');
    expect(issuesOf(host('order_lines', posting({ only: { column: 'method', eq: 'card' } }))).join('\n')).toContain('"order_lines" has no column "method"');
  });

  it('never reads an input from a total or a balance settled in the same save', () => {
    const issues = issuesOf(kit({ table: ['requests', (table) => table] , top: {} }));
    expect(issues).toEqual([]);
    const fromTotal = kit({
      table: ['accounts', (table) => ({ ...table, postings: [{ id: 'self', into: { addOn: 'ledger-kit', ledger: 'units', action: 'count' }, post: { on: { create: true } }, map: { account: 'id', quantity: 'balance' } }] })],
    });
    expect(issuesOf(fromTotal).join('\n')).toContain('"accounts.balance" is a total Adminium settles in the same save, so the input "quantity" is not read from it');
  });

  it('makes how long a hold lasts Adminium\'s own: no public entry writes it, on the row or on the parent', () => {
    const entry = { table: 'orders', methods: ['POST'], select: ['status'], writable: ['hold_until'] };
    const doc = { ...(host('orders', (table) => table) as Doc), publicAccess: [entry] };
    expect(issuesOf(doc).join('\n')).toContain('"hold_until" is decided by Adminium and cannot be written publicly');
    expect(issuesOf({ ...doc, publicAccess: [{ ...entry, writable: ['buyer_email'] }] }).join('\n')).not.toContain('decided by Adminium');
  });

  it('names sibling lines of the same parent', () => {
    const refuses = (refusal: Doc) => issuesOf(host('order_lines', posting({ refuses: [refusal] }))).join('\n');
    expect(refuses({ column: 'voided_at', set: true })).toBe('');
    expect(refuses({ table: 'visits', column: 'voided_at', set: true })).toContain('"table" and "via" together');
    expect(refuses({ table: 'visits', via: 'account_id', column: 'voided_at', set: true })).toContain('"visits.account_id" is not a foreign key to the same parent');
  });
});

describe('a posting against the action it names', () => {
  const ledger = ledgersSchema.parse([LEDGER])[0] as Ledger;
  const base: Posting = postingSchema.parse({
    id: 'line',
    into: { addOn: 'ledger-kit', ledger: 'units', action: 'use' },
    reserve: { on: { create: true } },
    post: { on: { to: ['picked_up'] } },
    reverse: { on: { to: ['cancelled'] } },
    map: { account: 'account_id', quantity: 'qty' },
    heldUntil: 'hold_until',
  });
  const fit = (over: Partial<Posting>, timed = false) => postingFitIssues({ ...base, ...over }, ledger, { timed }).map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('\n');

  it('fits: every needed input mapped, an optional one left out', () => {
    expect(fit({})).toBe('');
  });

  it('names an action the ledger has, and its inputs', () => {
    expect(fit({ into: { addOn: 'ledger-kit', ledger: 'units', action: 'sell' } })).toContain('the ledger "units" has no action "sell": it has "use", "count"');
    expect(fit({ map: { account: 'account_id' } })).toContain('the action "use" needs "quantity" (decimal)');
    expect(fit({ map: { account: 'account_id', quantity: 'qty', colour: 'colour' } })).toContain('the action "use" takes no input "colour"');
  });

  it('declares only phases the action has', () => {
    expect(fit({ into: { addOn: 'ledger-kit', ledger: 'units', action: 'count' }, heldUntil: undefined })).toContain('the action "count" has no "reserve" phase');
  });

  it('a hold is given back, and lasts until a time', () => {
    expect(fit({ reverse: undefined })).toContain('the action "use" holds: say when the hold is given back ("reverse")');
    expect(fit({ heldUntil: undefined })).toContain('the action "use" holds: say until when ("heldUntil")');
  });

  it('an action that decides an amount is never posted again on a change', () => {
    const deciding = ledgersSchema.parse([
      { ...LEDGER, actions: { pay: { inputs: { account: 'link', due: 'decimal', amount: 'decimal' }, phases: ['post', 'reverse'], reads: LEDGER.actions.count.reads, locks: LEDGER.actions.count.locks, decides: [{ input: 'amount', min: '0', max: { input: 'due' } }] } } },
    ])[0] as Ledger;
    const pay: Posting = postingSchema.parse({ id: 'pay', into: { addOn: 'ledger-kit', ledger: 'units', action: 'pay' }, post: { on: { column: 'status', in: ['paid'] } }, reverse: { on: { column: 'status', in: ['void'] } }, map: { account: 'account_id', due: 'due' }, onChange: 'repost' });
    expect(postingFitIssues(pay, deciding, { timed: false }).map((issue) => issue.message)).toContain('the action "pay" decides an amount: it is never posted again on a change');
    expect(postingFitIssues({ ...pay, onChange: undefined }, deciding, { timed: false })).toEqual([]);
  });

  it('an amount decided at the create has an end', () => {
    const deciding = ledgersSchema.parse([
      { ...LEDGER, actions: { pay: { inputs: { account: 'link', due: 'decimal', amount: 'decimal' }, phases: ['post', 'reverse'], reads: LEDGER.actions.count.reads, locks: LEDGER.actions.count.locks, decides: [{ input: 'amount', min: '0', max: { input: 'due' } }] } } },
    ])[0] as Ledger;
    const pay: Posting = postingSchema.parse({ id: 'pay', into: { addOn: 'ledger-kit', ledger: 'units', action: 'pay' }, post: { on: { create: true } }, map: { account: 'account_id', due: { parent: 'balance_due' } } });
    const issues = (over: Partial<Posting>, timed = false) => postingFitIssues({ ...pay, ...over }, deciding, { timed }).map((issue) => issue.message).join('\n');
    // The decided input itself is Adminium's to fill: it need not be mapped.
    expect(issues({})).not.toContain('needs "amount"');
    expect(issues({})).toContain('an amount Adminium decides at the create is given back by something: declare "reverse"');
    expect(issues({ reverse: { on: { column: 'voided_at', set: true } } })).toContain('needs an end: a timed move');
    expect(issues({ reverse: { on: { column: 'voided_at', set: true } } }, true)).toBe('');
    expect(issues({ reverse: { on: { column: 'voided_at', set: true } }, heldUntil: 'held_until' })).toBe('');
    expect(issues({ reverse: { on: { column: 'voided_at', set: true } }, heldUntil: 'held_until', map: { account: 'account_id' } })).toContain('"amount" is decided up to "due": map "due" to what is still due');
  });

  it('an add-on\'s own posting is checked against its own ledger in the manifest', () => {
    const broken = kit({ table: ['requests', posting({ map: { account: 'account_id' } })] });
    expect(issuesOf(broken).join('\n')).toContain('requiredSchema.tables.4.postings.0.map: the action "use" needs "quantity" (decimal)');
    const noLedger = kit({ table: ['requests', posting({ into: { addOn: 'ledger-kit', ledger: 'money', action: 'use' } })] });
    expect(issuesOf(noLedger).join('\n')).toContain('this add-on declares no ledger "money"');
  });
});

describe('a planned move', () => {
  const states = (moves: Doc) => kit({ table: ['requests', (table) => ({ ...table, states: { ...table.states, moves } })] });

  it('is made by no role, is no undo, and is reached by no timed rule', () => {
    expect(issuesOf(states({ draft: ['sent', 'cancelled'], sent: ['done', 'cancelled'], done: [{ to: 'filed', planned: true, roles: ['manager'] }] })).join('\n')).toContain('a planned move is made by no role');
    expect(issuesOf(states({ draft: ['sent', 'cancelled'], sent: ['done', 'cancelled'], done: [{ to: 'filed', planned: true, undo: true }], filed: ['done'] })).join('\n')).toContain(
      'an undo is made by a person, a planned move by a ledger',
    );
    const timed = kit({
      table: ['requests', (table) => ({ ...table, states: { ...table.states, timed: [{ from: 'done', to: 'filed', at: { column: 'hold_until' } }] } })],
    });
    expect(issuesOf(timed).join('\n')).toContain('the move from "done" to "filed" is planned, which only a ledger\'s own update makes');
  });
});

describe('the column rules that came with ledgers', () => {
  const accounts = (ref: string, change: (column: Doc) => Doc) => issuesOf(kit({ table: ['accounts', column(ref, change)] })).join('\n');

  it('capUnless lifts a cap by a yes/no of the same row', () => {
    expect(accounts('taken', (c) => ({ ...c, rules: { rollup: { from: 'entries', via: 'account_id', sum: 'amount', capUnless: { column: 'allow_below' }, balance: { column: 'balance', of: 'opening' } } } }))).toContain('capUnless lifts a cap: say "cap": true beside it');
    expect(accounts('allow_below', (c) => ({ ...c, type: 'int' }))).toContain('"accounts.allow_below" says yes or no for every row: a bool that is not nullable');
  });

  it('a balance and its parts keep one scale', () => {
    expect(accounts('opening', (c) => ({ ...c, scale: 2 }))).toContain('a balance and its parts keep one scale: accounts.balance 3, accounts.opening 2, accounts.taken 3, entries.amount 3');
    const child = kit({ table: ['entries', column('amount', (c) => ({ ...c, scale: 2 }))] });
    expect(issuesOf(child).join('\n')).toContain('entries.amount 2');
  });

  it('a column only the ledger writes: one its "writes" lists, that nothing else fills and a row can do without', () => {
    const said = (table: string, ref: string, change: (column: Doc) => Doc) => issuesOf({ ...kit({ table: [table, column(ref, change)] }), compatibility: { minAdminiumVersion: LEDGER_COLUMNS_FLOOR } }).join('\n');
    const only = (more: Doc = {}) => (c: Doc) => ({ ...c, ...more, rules: { ledgerOnly: true, ...((more['rules'] as Doc | undefined) ?? {}) } });
    expect(said('entries', 'note', only())).toBe('');
    // Named by an update alone, and with a default behind it.
    expect(said('holds', 'state', only())).toBe('');
    expect(said('entries', 'amount', only())).toContain('a row somebody adds leaves "entries.amount" out');
    expect(said('accounts', 'name', only({ nullable: true }))).toContain('no ledger of this add-on writes "accounts.name"');
    expect(said('entries', 'note', only({ rules: { required: true, default: { from: 'connection.currency' } } }))).toContain('take out default, required');
    // An app keeps no ledger, so it has no such column.
    expect(issuesOf({ ...host('orders', (table) => ({ ...table, columns: [...table.columns, { ref: 'mark', type: 'text', maxLength: 20, nullable: true, rules: { ledgerOnly: true } }] })), compatibility: { minAdminiumVersion: LEDGER_COLUMNS_FLOOR } }).join('\n')).toContain('no ledger of this add-on writes "orders.mark"');
  });

  it('announce is said of a formula over a total of its own row, on up to four columns, never of money', () => {
    expect(accounts('low', (c) => ({ ...c, rules: { announce: true } }))).toContain('a change is announced of a formula column that reads a total of its own row');
    expect(accounts('low', (c) => ({ ...c, rules: { formula: { if: [{ lte: ['reorder_at', 1] }, 1, 0] }, announce: true } }))).toContain('a change is announced of a formula column');
    const five = kit({
      table: ['accounts', (table) => ({ ...table, columns: [...table.columns, ...['a', 'b', 'c', 'd'].map((ref) => ({ ref: `low_${ref}`, type: 'int', nullable: true, rules: { formula: { if: [{ lte: ['balance', 1] }, 1, 0] }, announce: true } }))] })],
    });
    expect(issuesOf(five).join('\n')).toContain('a table announces at most four columns');
  });

  it('a customer key is a 64-character text worked out from an address of its row', () => {
    const orders = (change: (column: Doc) => Doc) => issuesOf(host('orders', column('buyer_key', change))).join('\n');
    expect(orders((c) => ({ ...c, maxLength: 40 }))).toContain('a customer key is a nullable text column of 64 characters');
    expect(orders((c) => ({ ...c, rules: { customerKey: { of: 'email' } } }))).toContain('"orders" has no column "email"');
    expect(orders((c) => ({ ...c, rules: { customerKey: { of: 'status' } } }))).toContain('"orders.status" is not a text column holding an address');
    expect(orders((c) => ({ ...c, rules: { customerKey: { of: 'buyer_email' }, sequence: { start: 1 } } }))).toContain('not also decided by sequence');
  });

  it('plain text is a rule of a text column', () => {
    expect(issuesOf(host('order_lines', column('qty', (c) => ({ ...c, rules: { plainText: true } })))).join('\n')).toContain('plain text is a rule of a text column');
    expect(issuesOf(host('order_lines', column('buyer_note', (c) => ({ ...c, rules: { plainText: true } }))))).toEqual([]);
  });

  it('the last four of a code are copied from a code of the same row', () => {
    const cards = {
      ref: 'cards',
      columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'code', type: 'text', maxLength: 24, nullable: true, rules: { code: { prefix: 'GC-', length: 12 } } }, { ref: 'last4', type: 'text', maxLength: 4, nullable: true, rules: { codeLast4: { of: 'code' } } }],
    };
    const withCards = (table: Doc) => ({ ...(structuredClone(LEDGER_HOST) as unknown as Doc), requiredSchema: { prefixed: true, tables: [...LEDGER_HOST.requiredSchema.tables, table] } });
    expect(issuesOf(withCards(cards))).toEqual([]);
    expect(issuesOf(withCards({ ...cards, columns: [cards.columns[0], cards.columns[1], { ...cards.columns[2], rules: { codeLast4: { of: 'id' } } }] })).join('\n')).toContain('"cards.id" is neither a code Adminium makes');
    // A code a person types and a look-up of the same row reads: its last four are kept too (a gift card's, on the payment it made).
    const typed = {
      ref: 'card_payments',
      columns: [
        { ref: 'id', type: 'int', role: 'pk' },
        { ref: 'card_code', type: 'text', maxLength: 64, nullable: true },
        { ref: 'card_id', type: 'fk', references: 'cards', nullable: true, rules: { lookup: { from: 'card_code', table: 'cards', column: 'code' } } },
        { ref: 'card_last4', type: 'text', maxLength: 4, nullable: true, rules: { codeLast4: { of: 'card_code' } } },
        { ref: 'note', type: 'text', maxLength: 40, nullable: true },
      ],
    };
    const both = (payments: Doc) => ({ ...(structuredClone(LEDGER_HOST) as unknown as Doc), requiredSchema: { prefixed: true, tables: [...LEDGER_HOST.requiredSchema.tables, cards, payments] } });
    expect(issuesOf(both(typed))).toEqual([]);
    // …and of no other text: a note is no code.
    expect(issuesOf(both({ ...typed, columns: [...typed.columns.slice(0, 3), { ...typed.columns[3], rules: { codeLast4: { of: 'note' } } }, typed.columns[4]] })).join('\n')).toContain('"card_payments.note" is neither a code Adminium makes');
  });
});

describe("the give-back's own inputs", () => {
  const reverse = { on: { to: ['cancelled'], from: ['sent'] } };
  const mapped = (map: Doc) => ({ ...kit({ table: ['requests', posting({ reverse: { ...reverse, map } })] }), compatibility: { minAdminiumVersion: WORD_FLOORS['posting.reverse.map'] } });
  const withNote = (doc: Doc): Doc => {
    const tables = (doc['requiredSchema'] as { tables: TableDoc[] }).tables;
    tables.find((table) => table.ref === 'requests')!.columns.push({ ref: 'why', type: 'text', maxLength: 40, nullable: true });
    return doc;
  };

  it('are inputs of the action that the posting does not hand over already', () => {
    expect(issuesOf(withNote(mapped({ note: 'why' })))).toEqual([]);
    expect(issuesOf(withNote(mapped({ remark: 'why' }))).join('\n')).toContain('the action "use" takes no input "remark"');
    expect(issuesOf(withNote(mapped({ quantity: 'why' }))).join('\n')).toContain('"quantity" is handed over by the posting itself ("map")');
    expect(issuesOf(mapped({ note: 'why' })).join('\n')).toContain('"requests" has no column "why"');
    expect(issuesOf(withNote({ ...mapped({ note: 'why' }), compatibility: { minAdminiumVersion: '0.4.5' } })).join('\n')).toContain('"posting.reverse.map" is read by Adminium');
  });
});

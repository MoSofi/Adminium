// SPDX-License-Identifier: MIT
/**
 * The 0.4.1 words, as the manifest reads them, each written well and each
 * written wrongly: a row issued per distinct key and a month's first day
 * (`issues.per`, `issues.monthOf`), the `issues` checks they sit in, a total
 * between two of its row's dates (`rollup.within`), and an add-on's rows read
 * through a person's own app row (`publicReads`, `table.publicRead`).
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, issueIssues, issuePathColumn, publicReadParentIndex, validateManifest, WORD_FLOORS, type Issue } from '../src/index.js';
import { publicReadIssues, publicReadsIssues } from '../src/public-reads.js';

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };

const said = (doc: Doc): string[] => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};
const words = (doc: Doc) => installFloorWords(doc).map((found) => `${found.word} ${found.path}`);

// ── issues ──────────────────────────────────────────────────────────────────

/** A school's tables: completions of lessons, the courses they are of, and the monthly slices they make. */
const TABLES = [
  {
    ref: 'courses',
    columns: [id, { ref: 'title', type: 'text', maxLength: 80 }, { ref: 'months', type: 'int', nullable: true }, { ref: 'kind', type: 'text', maxLength: 20 }],
  },
  {
    ref: 'completions',
    columns: [
      id,
      { ref: 'member_id', type: 'int' },
      { ref: 'course_id', type: 'fk', references: 'courses' },
      { ref: 'done', type: 'int', default: 0 },
      { ref: 'done_at', type: 'timestamptz' },
      { ref: 'score', type: 'decimal', scale: 2, nullable: true },
      { ref: 'lessons', type: 'int', default: 0, rules: { rollup: { from: 'courses', via: 'id', count: true } } },
    ],
  },
  {
    ref: 'slices',
    unique: [['member_id', 'course_id', 'month']],
    columns: [
      id,
      { ref: 'member_id', type: 'int' },
      { ref: 'course_id', type: 'int' },
      { ref: 'month', type: 'date' },
      { ref: 'title', type: 'text', maxLength: 80, nullable: true },
      { ref: 'made_on', type: 'date', nullable: true },
      { ref: 'ends_on', type: 'date', nullable: true },
      { ref: 'ends_strict', type: 'date' },
      { ref: 'note', type: 'text', maxLength: 40, nullable: true },
      { ref: 'completion_id', type: 'fk', references: 'completions', nullable: true },
      { ref: 'course_link', type: 'fk', references: 'courses', nullable: true },
      { ref: 'code', type: 'text', maxLength: 20, unique: true, nullable: true },
    ],
  },
];

/** One slice per member, course and month, made by the first completion of the month. */
const slice = (over: Partial<Issue> = {}): Issue =>
  ({
    key: 'slice',
    when: { table: 'completions', column: 'done', to: [1] },
    make: 'slices',
    per: ['member_id', 'course_id', 'month'],
    values: { member_id: { from: 'member_id' }, course_id: { from: 'course_id' }, month: { monthOf: 'done_at' } },
    ...over,
  }) as Issue;

const flat = (issues: readonly Issue[], tables: readonly Doc[] = TABLES) => issueIssues(issues, tables as never).map((issue) => `${issue.path.join('.')}: ${issue.message}`);

describe('a row issued per distinct key, and a month’s first day', () => {
  it('takes a slice per member, course and month, kept unique, and a month of a moment', () => {
    expect(flat([slice()])).toEqual([]);
    // Found again by a single unique column too; with a link as well, naming the row that made it first.
    expect(flat([slice({ per: ['code'], values: { code: { from: 'course_id.title' } } })])).toEqual([]);
    expect(flat([slice({ link: 'completion_id' })])).toEqual([]);
    expect(issueIssues(undefined, TABLES as never)).toEqual([]);
  });

  it('is read by 0.4.1, each word where it is written', () => {
    expect(WORD_FLOORS['issues.per']).toBe('0.4.1');
    expect(WORD_FLOORS['issues.monthOf']).toBe('0.4.1');
    const doc = { kind: 'app', issues: [slice(), { ...slice(), per: undefined, link: 'completion_id', values: { title: { from: 'course_id.title' } } }, 'not an entry'], requiredSchema: { tables: [] } };
    expect(words(doc)).toEqual(expect.arrayContaining(['issues issues', 'issues.per issues.0.per', 'issues.monthOf issues.0.values']));
    expect(words(doc)).not.toContain('issues.per issues.1.per');
    expect(words(doc)).not.toContain('issues.monthOf issues.1.values');
  });

  it('refuses a key set given twice, a column not among the values, and a set the table does not keep unique', () => {
    expect(flat([slice({ per: ['member_id', 'member_id'] })])).toEqual([
      'issues.0.per: a column is named once',
      'issues.0.per: "slices" keeps no unique set of exactly "member_id", "member_id": add it (unique), so two rows made at once are one',
    ]);
    expect(flat([slice({ per: ['member_id', 'course_id', 'month'], values: { member_id: { from: 'member_id' }, month: { monthOf: 'done_at' } } })])).toEqual([
      'issues.0.per.1: "course_id" is not one of the values the row is given, so it could not be found again by it',
    ]);
    expect(flat([slice({ per: ['member_id', 'month'] })])).toEqual([
      'issues.0.per: "slices" keeps no unique set of exactly "member_id", "month": add it (unique), so two rows made at once are one',
    ]);
  });

  it('refuses a month of what is no date, a link that leads nowhere, and a month written into what is no date', () => {
    expect(flat([slice({ values: { member_id: { from: 'member_id' }, course_id: { from: 'course_id' }, month: { monthOf: 'score' } } })])).toEqual([
      'issues.0.values.month.monthOf: "score" is not a date or a moment, so it falls in no month',
    ]);
    expect(flat([slice({ values: { member_id: { from: 'member_id' }, course_id: { from: 'course_id' }, month: { monthOf: 'gone' } } })])).toEqual([
      'issues.0.values.month.monthOf: "completions" has no column "gone"',
    ]);
    expect(flat([slice({ per: ['code'], values: { code: { monthOf: 'done_at' } } })])).toEqual(['issues.0.values.code: "slices.code" is not a date: "monthOf" writes the month\'s first day']);
  });

  it('asks a row made once per watched row to name it, or to say which columns make it its own', () => {
    expect(flat([slice({ per: undefined })])).toEqual([
      'issues.0.link: a row issued once per watched row names it (link); or say which columns make it one of its own (per)',
    ]);
  });
});

describe('the issues around them', () => {
  const once = (over: Partial<Issue>): Issue => slice({ per: undefined, link: 'completion_id', values: { title: { from: 'course_id.title' } }, ...over });

  it('refuses a key twice, a watched table or column that is not there, and a total nothing is told of', () => {
    expect(flat([once({}), once({})])).toEqual(['issues.1.key: "slice" is declared twice']);
    expect(flat([once({ when: { table: 'gone', column: 'done', to: [1] } })])).toEqual(['issues.0.when.table: "gone" is not a table of this app', 'issues.0.link: "slices.completion_id" must link to "gone": it names the row each one is issued for']);
    expect(flat([once({ when: { table: 'completions', column: 'gone', to: [1] } })])).toEqual(['issues.0.when.column: "completions" has no column "gone"']);
    expect(flat([once({ when: { table: 'completions', column: 'lessons', to: [1] } })])).toEqual([
      'issues.0.when.column: "completions.lessons" moves when a total Adminium settles after a save, and nothing is told of that move: watch a formula column over the total that carries "announce": true',
    ]);
  });

  it('refuses a made table that is not there, or is the watched one, and a link that does not name the watched row', () => {
    expect(flat([once({ make: 'gone' })])).toEqual(['issues.0.make: "gone" is not a table of this app']);
    expect(flat([once({ make: 'completions', link: 'course_id', values: {} })])).toEqual([
      'issues.0.make: a row is issued for a row of another table',
      'issues.0.link: "completions.course_id" must link to "completions": it names the row each one is issued for',
    ]);
    expect(flat([once({ link: 'gone' })])).toEqual(['issues.0.link: "slices" has no column "gone"']);
    expect(flat([once({ link: 'course_link' })])).toEqual(['issues.0.link: "slices.course_link" must link to "completions": it names the row each one is issued for']);
    expect(flat([once({ values: { completion_id: { from: 'id' } } })])).toEqual(['issues.0.values.completion_id: "completion_id" names the watched row, which Adminium writes']);
  });

  it('reads a condition of the watched row, or one link further, and says what it cannot find', () => {
    expect(flat([once({ where: [{ column: 'course_id.kind', in: ['live'] }, { column: 'done', in: [1] }] })])).toEqual([]);
    expect(flat([once({ where: [{ column: 'gone', in: [1] }, { column: 'done.kind', in: [1] }, { column: 'course_id.gone', in: [1] }] })])).toEqual([
      'issues.0.where.0.column: "completions" has no column "gone"',
      'issues.0.where.1.column: "completions.done" is not a link',
      'issues.0.where.2.column: "courses" has no column "gone"',
    ]);
    expect(issuePathColumn(new Map(), 'none', 'x')).toBe('"none" has no column "x"');
  });

  it('refuses a value for a column that is not there, the made row\'s key, and a path that leads nowhere', () => {
    expect(flat([once({ values: { gone: { from: 'id' }, id: { from: 'id' }, title: { from: 'course_id.gone' } } })])).toEqual([
      'issues.0.values.gone: "slices" has no column "gone"',
      'issues.0.values.id: "id" is the key of the row made, which its table decides',
      'issues.0.values.title.from: "courses" has no column "gone"',
    ]);
  });

  it('writes today into a date, so many months on from a whole number, into a column that may be empty', () => {
    expect(flat([once({ values: { made_on: { today: true }, ends_on: { today: true, months: 'course_id.months' } } })])).toEqual([]);
    expect(flat([once({ values: { title: { today: true }, ends_on: { today: true, months: 'gone' }, made_on: { today: true, months: 'score' }, ends_strict: { today: true, months: 'course_id.months' } } })])).toEqual([
      'issues.0.values.title: "slices.title" is not a date: "today" writes a day',
      'issues.0.values.ends_on.months: "completions" has no column "gone"',
      'issues.0.values.made_on.months: "score" is not a whole number of months',
      'issues.0.values.ends_strict: "slices.ends_strict" is empty when there are no months: it must allow no value',
    ]);
  });
});

// ── rollup.within ───────────────────────────────────────────────────────────

/** A statement's total of the lines between its two dates. */
function ledger(within: Doc, extra: Doc = {}, statement: Doc[] = []): Doc {
  const TABLE = 'statements';
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'books',
    name: 'Books',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'd' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.4.1' },
    pages: [{ ref: 'main', template: 'page-crud', title: { key: 't', fallback: 'Main' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: TABLE } }],
    frontends: [{ side: 'staff', kind: 'none' }],
    requiredSchema: {
      tables: [
        {
          ref: 'statements',
          columns: [
            id,
            { ref: 'starts_on', type: 'date' },
            { ref: 'ends_on', type: 'date' },
            { ref: 'starts_at', type: 'timestamptz' },
            { ref: 'total', type: 'decimal', scale: 2, default: 0, rules: { rollup: { from: 'lines', via: 'statement_id', sum: 'amount', within, ...extra } } },
            ...statement,
          ],
        },
        {
          ref: 'lines',
          columns: [id, { ref: 'statement_id', type: 'fk', references: 'statements' }, { ref: 'amount', type: 'decimal', scale: 2 }, { ref: 'on', type: 'date' }, { ref: 'note', type: 'text', maxLength: 40, nullable: true }],
        },
      ],
    },
  };
}
const rollupAt = 'requiredSchema.tables.0.columns.4.rules.rollup';

describe('a total between two of its row’s dates', () => {
  it('counts the lines whose day falls between the statement’s two days, from 0.4.1', () => {
    expect(said(ledger({ column: 'on', from: 'starts_on', to: 'ends_on' }))).toEqual([]);
    expect(words(ledger({ column: 'on', from: 'starts_on', to: 'ends_on' }))).toContain(`rollup.within ${rollupAt}.within`);
  });

  it('refuses a child column that is not there or no date, a bound that is not there or of another kind, one column twice, and a balance', () => {
    expect(said(ledger({ column: 'gone', from: 'starts_on', to: 'ends_on' }))).toContain(`${rollupAt}.within.column: "lines" has no column "gone"`);
    expect(said(ledger({ column: 'note', from: 'starts_on', to: 'ends_on' }))).toContain(`${rollupAt}.within.column: "lines.note" is not a date or a moment (date, timestamptz)`);
    expect(said(ledger({ column: 'on', from: 'gone', to: 'ends_on' }))).toContain(`${rollupAt}.within.from: "statements" has no column "gone"`);
    expect(said(ledger({ column: 'on', from: 'starts_at', to: 'ends_on' }))).toContain(`${rollupAt}.within.from: "statements.starts_at" is a timestamptz, and "lines.on" a date: a range compares one kind`);
    expect(said(ledger({ column: 'on', from: 'ends_on', to: 'ends_on' }))).toContain(`${rollupAt}.within.to: a range runs between two columns`);
    expect(said(ledger({ column: 'on', from: 'starts_on', to: 'ends_on' }, { balance: { column: 'left', of: 'opening' } }, [{ ref: 'left', type: 'decimal', scale: 2, default: 0 }, { ref: 'opening', type: 'decimal', scale: 2, default: 0 }]))).toContain(
      `${rollupAt}.within: a total between two dates keeps no balance and no cap: those are judged without the range`,
    );
  });
});

// ── publicReads / publicRead ────────────────────────────────────────────────

const AFFILIATES = {
  ref: 'affiliates',
  columns: [id, { ref: 'email', type: 'text', maxLength: 200 }, { ref: 'payee_id', type: 'int', nullable: true, rules: { addOnLink: { addOn: 'earnings', table: 'payees' } } }, { ref: 'plain_id', type: 'int', nullable: true }],
};
const own = { table: 'affiliates', methods: ['GET'], select: ['email'], claim: { match: ['email'] } };
const reading = { addOn: 'earnings', table: 'lines', select: ['label', 'amount'], through: { table: 'affiliates', link: 'payee_id', via: 'payee_id' } };
const ctx = (entries: Doc[] = [own], tables: Doc[] = [AFFILIATES]) => ({ tables: tables as never, entries: entries as never, addOns: new Set(['earnings']) });
const readsSaid = (reads: Doc[], context = ctx()) => publicReadsIssues(reads as never, context).map((issue) => `${issue.path.join('.')}: ${issue.message}`);

describe("an app's reads of an add-on's rows through a person's own row", () => {
  it('reads through the one entry that reads the person’s own row on the app’s key', () => {
    expect(readsSaid([reading])).toEqual([]);
    expect(publicReadsIssues(undefined, ctx())).toEqual([]);
    // Named, when more than one reads the table; an availability read and another key's are no such entry.
    const two = [own, { ...own, name: 'mine' }, { ...own, kind: 'availability' }, { ...own, key: 'other' }];
    expect(publicReadParentIndex(two as never, { ...reading.through, entry: 'mine' })).toBe(1);
    expect(publicReadParentIndex(two as never, reading.through)).toBe(-1);
    expect(readsSaid([{ ...reading, through: { ...reading.through, entry: 'mine' } }], ctx(two))).toEqual([]);
  });

  it('refuses an add-on the app does not name, a read twice, a column shown twice, and a table the app does not have', () => {
    expect(readsSaid([{ ...reading, addOn: 'stock' }, reading, { ...reading, select: ['label', 'label'] }])).toEqual([
      'publicReads.0.addOn: "stock" is not an add-on this app names: add it to addOns.requires or addOns.suggests',
      'publicReads.0.through.link: "affiliates.payee_id" is not a link to a table of "stock" (rules.addOnLink): a reader reaches the add-on\'s rows only by the app\'s own link into it',
      'publicReads.2.table: "lines" of "earnings" is read through "affiliates" twice',
      'publicReads.2.select: a column is shown once',
    ]);
    expect(readsSaid([{ ...reading, through: { ...reading.through, table: 'gone' } }])).toEqual(['publicReads.0.through.table: "gone" is not a table of this app']);
  });

  it('refuses a link that is not there or does not lead into the add-on', () => {
    expect(readsSaid([{ ...reading, through: { ...reading.through, link: 'gone' } }])).toEqual(['publicReads.0.through.link: "affiliates" has no column "gone"']);
    expect(readsSaid([{ ...reading, through: { ...reading.through, link: 'plain_id' } }])).toEqual([
      'publicReads.0.through.link: "affiliates.plain_id" is not a link to a table of "earnings" (rules.addOnLink): a reader reaches the add-on\'s rows only by the app\'s own link into it',
    ]);
  });

  it('refuses a read with no entry, or no entry of that name, and one through a row anyone reads', () => {
    expect(readsSaid([reading], ctx([]))).toEqual(['publicReads.0.through.table: no one entry reads "affiliates" on the app\'s key: name it (through.entry)']);
    expect(readsSaid([{ ...reading, through: { ...reading.through, entry: 'mine' } }])).toEqual(['publicReads.0.through.entry: no entry named "mine" reads "affiliates" on the app\'s key']);
    expect(readsSaid([reading], ctx([{ table: 'affiliates', methods: ['GET'] }]))).toEqual([
      'publicReads.0.through.table: the entry that reads "affiliates" is open to anyone: an add-on\'s rows are read through a signed-in person\'s own row (claim, claimedBy or visibleWith)',
    ]);
  });

  it('refuses every entry that would let a browser write the link', () => {
    const writers = [own, { table: 'affiliates', methods: ['PATCH'], claim: { match: ['email'] }, writable: ['payee_id'] }, { table: 'affiliates', methods: ['POST'], writableValues: { payee_id: [1] } }, { table: 'affiliates', methods: ['POST'], defaults: { payee_id: 1 } }, { table: 'other', methods: ['POST'], writable: ['payee_id'] }];
    expect(readsSaid([reading], ctx(writers))).toEqual([1, 2, 3].map((j) => `publicAccess.${String(j)}.writable: "affiliates.payee_id" is the link an add-on's rows are read by (publicReads 0), so no browser writes it`));
  });

  it('says it on the whole manifest, where the add-on is not named', () => {
    const TABLE = 'affiliates';
    const app = {
      kind: 'app',
      manifestVersion: 1,
      key: 'affiliates-app',
      name: 'Affiliates',
      version: '0.1.0',
      publisher: { id: 'adminium', name: 'Adminium' },
      license: 'MIT',
      description: { key: 'd', fallback: 'd' },
      categories: ['operations'],
      compatibility: { minAdminiumVersion: '0.4.1' },
      pages: [{ ref: 'main', template: 'page-crud', title: { key: 't', fallback: 'Main' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: TABLE } }],
      frontends: [{ side: 'staff', kind: 'none' }],
      requiredSchema: { tables: [AFFILIATES] },
      publicAccess: [own],
      publicReads: [reading],
    };
    expect(said(app)).toContain('publicReads.0.addOn: "earnings" is not an add-on this app names: add it to addOns.requires or addOns.suggests');
  });
});

describe("an add-on's table a person's own row lets them read", () => {
  const payees = { ref: 'payees', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }] };
  const lines = (publicRead: Doc) => ({
    ref: 'lines',
    publicRead,
    columns: [id, { ref: 'payee_id', type: 'fk', references: 'payees' }, { ref: 'self_id', type: 'fk', references: 'lines', nullable: true }, { ref: 'plain', type: 'int' }, { ref: 'label', type: 'text', maxLength: 80 }, { ref: 'iban', type: 'text', maxLength: 40, secret: true }],
  });
  const readSaid = (publicRead: Doc) => publicReadIssues([payees, lines(publicRead)] as never).map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  const at = 'requiredSchema.tables.1.publicRead';

  it('lets a line be read by its payee, of the columns it names', () => {
    expect(readSaid({ via: 'payee_id', columns: ['id', 'label'] })).toEqual([]);
  });

  it('refuses a link that is not there, not a link, to itself, or to no table of the add-on', () => {
    expect(readSaid({ via: 'gone', columns: ['label'] })).toEqual([`${at}.via: "lines" has no column "gone"`]);
    const not = (via: string) => `${at}.via: "lines.${via}" is not a link to another of this add-on's tables: a reader reaches a row only by the row it names (a line's payee)`;
    expect(readSaid({ via: 'plain', columns: ['label'] })).toEqual([not('plain')]);
    expect(readSaid({ via: 'self_id', columns: ['label'] })).toEqual([not('self_id')]);
    expect(publicReadIssues([lines({ via: 'payee_id', columns: ['label'] })] as never).map((issue) => issue.message)).toEqual([not('payee_id').slice(`${at}.via: `.length)]);
  });

  it('refuses a column twice, one that is not there, and a secret', () => {
    expect(readSaid({ via: 'payee_id', columns: ['label', 'label', 'gone', 'iban'] })).toEqual([
      `${at}.columns: a column is listed once`,
      `${at}.columns.2: "lines" has no column "gone"`,
      `${at}.columns.3: "lines.iban" is a secret: no response carries it`,
    ]);
  });
});

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `expiryNotice`: a read-logged table's holders are told each morning how many
 * of its rows run out soon, and the first date. One valid manifest, then each
 * test takes away one thing the notice needs and reads the sentence naming it.
 */
import { describe, expect, it } from 'vitest';

import { EXPIRY_NOTICE_DAYS_MAX, LEAVE_MIN, RECORDS_EXPIRING_KIND, WORD_FLOORS, expiryNoticeIssues, installFloorWords, validateManifest } from '../src/index.js';

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };
const RULE = { column: 'expires_on', days: 60 };

function tables(rule: Doc | null): Doc[] {
  return [
    {
      ref: 'employees',
      columns: [id, { ref: 'user_id', type: 'text', maxLength: 36, nullable: true, unique: true, rules: { staff: true } }, { ref: 'work_email', type: 'text', maxLength: 254, nullable: true }],
      belongs: [{ column: 'user_id', identity: true }],
    },
    {
      ref: 'documents',
      access: 'named',
      readLog: { subject: 'employee_id' },
      columns: [id, { ref: 'employee_id', type: 'fk', references: 'employees' }, { ref: 'title', type: 'text', maxLength: 200 }, { ref: 'added_on', type: 'date' }, { ref: 'expires_on', type: 'date', nullable: true }],
      ...(rule === null ? {} : { expiryNotice: rule }),
    },
    {
      ref: 'outbox',
      columns: [
        id,
        { ref: 'kind', type: 'enum', enum: [RECORDS_EXPIRING_KIND] },
        { ref: 'status', type: 'enum', enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' },
        { ref: 'to_address', type: 'text', maxLength: 254, nullable: true },
        { ref: 'employee_id', type: 'fk', references: 'employees', nullable: true },
        { ref: 'repeat_key', type: 'text', maxLength: 64, nullable: true },
        { ref: 'kept', type: 'text', maxLength: 1000, nullable: true },
        { ref: 'error', type: 'text', maxLength: 200, nullable: true },
        { ref: 'sent_at', type: 'timestamptz', nullable: true },
      ],
    },
  ];
}

function outbox(): Doc {
  return {
    table: 'outbox',
    columns: { kind: 'kind', status: 'status', to: 'to_address', error: 'error', sentAt: 'sent_at', repeatKey: 'repeat_key', was: 'kept' },
    recipient: { via: 'employee_id', table: 'employees', email: 'work_email' },
    kinds: { [RECORDS_EXPIRING_KIND]: 'hr-records-expiring' },
    classes: { [RECORDS_EXPIRING_KIND]: 'service' },
  };
}

function manifest(over: { rule?: Doc | null; floor?: string; outbox?: Doc | null; staffAccounts?: Doc | null; tables?: (tables: Doc[]) => Doc[] } = {}): Doc {
  const rule = over.rule === undefined ? RULE : over.rule;
  const box = over.outbox === undefined ? outbox() : over.outbox;
  const staffAccounts = over.staffAccounts === undefined ? { table: 'employees', identity: 'user_id', address: 'work_email' } : over.staffAccounts;
  const made = tables(rule);
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'hr',
    name: 'People',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'AGPL-3.0-only',
    description: { key: 'd', fallback: 'People.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: over.floor ?? LEAVE_MIN },
    pages: [{ ref: 'hr-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'employees' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
    requiredSchema: { tables: over.tables?.(made) ?? made },
    roles: [
      { key: 'keeper', name: 'Keeper', permissions: ['table:@employees:read', 'table:@documents:read'] },
      { key: 'employee', name: 'Employee', screensOnly: true, invitedByApp: 'from-start', permissions: ['table:@employees:read'] },
    ],
    ...(staffAccounts === null ? {} : { staffAccounts }),
    ...(box === null ? {} : { outbox: box }),
    emailTemplates: [{ key: 'hr-records-expiring', name: 'Expiring', locales: { 'en-US': { subject: 'Expiring', blocks: [{ block: 'email.text', data: { text: '{{expiring.count}} expire, the first on {{expiring.first}}.' } }] } } }],
  };
}

function refusal(doc: Doc): string {
  const result = validateManifest(doc);
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
}

const at = 'requiredSchema.tables.1.expiryNotice';

describe('an expiry notice', () => {
  it('is a word of the leave word\'s floor, named where the table says it', () => {
    expect(WORD_FLOORS['table.expiryNotice']).toBe(LEAVE_MIN);
    expect(installFloorWords(manifest())).toContainEqual({ word: 'table.expiryNotice', path: 'requiredSchema.tables.1.expiryNotice' });
    expect(installFloorWords(manifest({ rule: null })).map((one) => one.word)).not.toContain('table.expiryNotice');
    expect(RECORDS_EXPIRING_KIND).toBe('records-expiring');
  });

  it('takes a date column of a read-logged table and how many days ahead it looks', () => {
    expect(refusal(manifest())).toBe('');
    expect(refusal(manifest({ rule: { column: 'expires_on', days: EXPIRY_NOTICE_DAYS_MAX } }))).toBe('');
  });

  it('is refused under that floor', () => {
    expect(refusal(manifest({ floor: '0.3.70' }))).toContain('table.expiryNotice');
  });

  it('is refused on a table whose opens are not logged', () => {
    const unlogged = (made: Doc[]) => made.map((table) => (table['ref'] === 'documents' ? { ...table, readLog: undefined } : table));
    expect(refusal(manifest({ tables: unlogged }))).toContain(`${at}: an expiry notice is a count of a read-logged table`);
  });

  it('refuses a column that is not there, or not a date', () => {
    expect(refusal(manifest({ rule: { column: 'renews_on', days: 60 } }))).toContain(`${at}.column: "renews_on" is not a column of "documents"`);
    expect(refusal(manifest({ rule: { column: 'title', days: 60 } }))).toContain(`${at}.column: "documents.title" is not a date`);
  });

  it('refuses no days, a fraction, or more than a year and a day, and a word it does not know', () => {
    for (const days of [0, 1.5, EXPIRY_NOTICE_DAYS_MAX + 1]) expect(refusal(manifest({ rule: { column: 'expires_on', days } }))).not.toBe('');
    expect(refusal(manifest({ rule: { ...RULE, name: 'title' } }))).not.toBe('');
  });

  it('needs the outbox to send it once, with its figures kept, to the holders\' own rows', () => {
    expect(refusal(manifest({ outbox: null }))).toContain(`${at}: an expiry notice is sent through the app's outbox, and the app has none`);
    const box = outbox();
    expect(refusal(manifest({ outbox: { ...box, kinds: { other: 'hr-records-expiring' }, classes: { other: 'service' } } }))).toContain(`the outbox has no "${RECORDS_EXPIRING_KIND}" kind`);
    expect(refusal(manifest({ outbox: { ...box, columns: { ...(box['columns'] as Doc), repeatKey: undefined } } }))).toContain('none is named');
    expect(refusal(manifest({ outbox: { ...box, columns: { ...(box['columns'] as Doc), was: undefined } } }))).toContain('keeps its count and first date in the outbox\'s was column');
    expect(refusal(manifest({ staffAccounts: null }))).toContain('goes to each holder\'s own row of staffAccounts');
  });

  it('is an app\'s word: refused on an add-on\'s table', () => {
    const doc = manifest();
    const issues = expiryNoticeIssues({ ...(doc as never), kind: 'add-on' });
    expect(issues).toEqual([{ path: ['requiredSchema', 'tables', 1, 'expiryNotice'], message: '"expiryNotice" is not read on an add-on\'s table' }]);
    expect(expiryNoticeIssues(doc as never)).toEqual([]);
  });
});

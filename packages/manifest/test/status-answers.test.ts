// SPDX-License-Identifier: MIT
/**
 * An answer given on a status page: what an app must say for one, and each
 * way it could let somebody answer something other than what they read, or
 * keep an answer nobody gave.
 */
import { describe, expect, it } from 'vitest';

import { answersPartOf, installFloorWords, STATUS_PAGES_FLOOR, statusPageColumns, validateManifest, withoutModules, WORD_FLOORS } from '../src/index.js';
import { workshopWithAnswers, type Doc } from './status-pages-fixture.js';

const said = (change?: (doc: Doc) => void): string => {
  const result = validateManifest(workshopWithAnswers(change));
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
};
const answers = (doc: Doc): Doc => doc['statusPages'][0].answers;
const table = (doc: Doc, ref: string): Doc => doc['requiredSchema'].tables.find((one: Doc) => one['ref'] === ref);
const column = (doc: Doc, of: string, ref: string): Doc => table(doc, of)['columns'].find((one: Doc) => one['ref'] === ref);

describe('an answer on a status page', () => {
  it('is a word of its own release, with the record it is kept in', () => {
    expect(said()).toBe('');
    expect(installFloorWords(workshopWithAnswers()).map((one) => one.word)).toEqual(expect.arrayContaining(['statusPages.answers', 'statusPages.pay', 'roles.answersNote']));
    expect(['statusPages.answers', 'statusPages.pay', 'roles.answersNote'].map((word) => WORD_FLOORS[word as never])).toEqual([STATUS_PAGES_FLOOR, STATUS_PAGES_FLOOR, STATUS_PAGES_FLOOR]);
    const doc = workshopWithAnswers() as never;
    expect([answersPartOf(doc, 'answers'), answersPartOf(doc, 'answer_lines')]).toEqual([{ part: 'record' }, { part: 'record' }]);
    expect(answersPartOf(doc, 'estimates')).toEqual({ part: 'asked', state: 'state', open: ['sent'], to: 'answered' });
    expect(answersPartOf(doc, 'jobs')).toBeNull();
    // Whoever hands out the link must be able to read all of it: the estimate and its lines are of the page.
    expect(statusPageColumns(workshopWithAnswers()['statusPages'][0]).filter((one) => one.table.startsWith('estimate')).map((one) => `${one.table}.${one.column}`)).toEqual(expect.arrayContaining(['estimates.version', 'estimate_lines.title', 'estimate_lines.gross', 'estimate_lines.reason']));
  });

  it('hangs from the page’s row or one of its lines', () => {
    expect(said((doc) => (answers(doc)['via'] = 'version'))).toContain('"estimates.version" is not a link to "jobs" or "parts"');
    expect(said((doc) => (column(doc, 'estimates', 'job_id')['nullable'] = true))).toContain('"estimates.job_id" may be empty');
  });

  it('is of something nobody changes once it is sent', () => {
    expect(said((doc) => (table(doc, 'estimates')['states'].lock.when = ['answered', 'replaced']))).toContain('can still be changed while it is "sent"');
    expect(said((doc) => (table(doc, 'estimates')['states'].children.estimate_lines = { via: 'estimate_id', parentIn: ['draft'] }))).toContain('"estimate_lines" is not locked with "estimates"');
    expect(said((doc) => (table(doc, 'estimates')['states'].moves.sent = ['draft']))).toContain('no move from "sent" to "answered"');
    expect(said((doc) => (answers(doc)['state'].to = 'sent'))).toContain('"sent" is one of the states it waits in');
  });

  it('is of a sealed version: the seal covers all the page shows of it and is made as it is sent', () => {
    expect(said((doc) => (answers(doc)['seal'] = 'version'))).toContain('is no');
    expect(said((doc) => column(doc, 'estimates', 'seal')['rules'].stamp.set.hashOf.children[0].columns.splice(3, 1))).toContain('"seal" does not cover "estimate_lines.reason"');
    expect(said((doc) => column(doc, 'estimates', 'seal')['rules'].stamp.set.hashOf.columns.splice(1, 1))).toContain('"seal" does not cover "valid_until"');
    expect(said((doc) => (column(doc, 'estimates', 'seal')['rules'].stamp.on = [{ column: 'state', values: ['sent'] }, 'create']))).toContain('at no other time');
    expect(said((doc) => column(doc, 'estimates', 'seal')['rules'].stamp.set.hashOf.columns.push('state'))).toContain('which the answer moves');
  });

  it('is the one way into the answered state', () => {
    const states = (doc: Doc) => table(doc, 'estimates')['states'];
    expect(said((doc) => (states(doc).starts = ['answered']))).toContain('a new "estimates" row may start in it');
    expect(said((doc) => (states(doc).supersedes.to = 'answered'))).toContain('a newer row moves the earlier ones to it');
    expect(said((doc) => (states(doc).children.estimate_lines.moveOnCreate = 'answered'))).toContain('a new "estimate_lines" row moves it there');
    expect(
      said((doc) => {
        column(doc, 'orders', 'title');
        table(doc, 'orders')['columns'].push({ ref: 'estimate_id', type: 'fk', references: 'estimates', nullable: true }, { ref: 'state', type: 'enum', enum: ['new', 'here'], default: 'new' });
        table(doc, 'orders')['states'] = { column: 'state', initial: 'new', moves: { new: ['here'] }, effects: [{ on: { to: 'here' }, via: 'estimate_id', set: { state: 'answered' } }] };
      }),
    ).toContain('a move of "orders" sets it (states.effects)');
  });

  it('keeps its record from everybody but Adminium, whole and with room for what it says', () => {
    expect(said((doc) => doc['roles'][0].permissions.push('table:@answers:create'))).toContain('the role "desk" may only read it, not create');
    expect(said((doc) => (doc['issues'][0].make = 'answer_lines'))).toContain('"issues" may not make its rows');
    expect(said((doc) => table(doc, 'answers')['columns'].splice(5, 1))).toContain('it has a column "said_at" (timestamptz)');
    expect(said((doc) => (column(doc, 'answers', 'once')['unique'] = undefined))).toContain('makes a press sent twice one answer');
    expect(said((doc) => column(doc, 'answers', 'kind')['enum'].push('maybe'))).toContain('takes exactly "answered", "call", "question"');
    expect(said((doc) => (column(doc, 'answers', 'question')['maxLength'] = 100))).toContain('takes up to 500 characters');
    expect(said((doc) => table(doc, 'answers')['columns'].push({ ref: 'mood', type: 'text', maxLength: 10 }))).toContain('never fills "mood"');
    expect(said((doc) => (answers(doc)['record'].lines.table = 'answers'))).toContain('are four tables');
  });

  it('shows only what a stranger may read, a picture column that holds only pictures, and pays only what the app is paid for', () => {
    expect(said((doc) => (column(doc, 'estimate_lines', 'pictures')['rules'].file.accept = ['png', 'pdf']))).toContain('may hold more than pictures');
    expect(said((doc) => delete answers(doc)['lines'].tax)).toContain('a line says its net amount and its tax, or neither');
    // What Adminium writes there stays as it was written, and is found when the person asks to be forgotten.
    const kept = (doc: Doc, ref: string) => doc['requiredSchema'].tables.find((table: Doc) => table['ref'] === 'answers').columns.find((column: Doc) => column['ref'] === ref);
    expect(said((doc) => (kept(doc, 'gross').rules = { formula: { mul: ['net', 2] } }))).toContain('"answers.gross" holds what Adminium writes, as it was given: take "formula" out of its rules');
    expect(said((doc) => delete kept(doc, 'question').rules)).toContain('"answers.question" says something of a person: mark it "personal": true');
    expect(said((doc) => doc['people'][0].copies.pop())).toContain('"answers.sent_to" would stay when the person is erased: name it in people.copies');
    expect(said((doc) => (answers(doc)['terms'] = { table: 'settings', column: 'online_limit' }))).toContain('"settings.online_limit" is not a text');
    expect(said((doc) => (doc['statusPages'][0].pay.table = 'parts'))).toContain('"parts" is not one of this app\'s payable tables');
    expect(said((doc) => (doc['statusPages'][0].pay.via = 'number'))).toContain('"invoices.number" is not a link to "jobs"');
  });

  it('may be answered on two pages, in one way', () => {
    const visit = (doc: Doc) => {
      doc['requiredSchema'].tables.push({ ref: 'visits', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'done_at', type: 'timestamptz', nullable: true }] });
      table(doc, 'jobs')['columns'].push({ ref: 'visit_id', type: 'fk', references: 'visits', nullable: true });
      doc['statusPages'].push({ id: 'visit', table: 'visits', title: { 'en-US': 'Your visit' }, lines: { table: 'jobs', via: 'visit_id', steps: { column: 'state', path: [{ in: ['ready'], label: { 'en-US': 'Ready' } }] }, show: [{ column: 'bike', label: { 'en-US': 'Bike' } }] }, until: { after: 'done_at' }, answers: structuredClone(answers(doc)) });
    };
    expect(said(visit)).toBe('');
    expect(said((doc) => (visit(doc), (doc['statusPages'][1].answers.lines.gross = 'net')))).toContain('is answered on another page too');
  });

  it('goes with the part its tables belong to', () => {
    const doc = workshopWithAnswers((one) => {
      one['modules'] = [{ id: 'estimating', label: { 'en-US': 'Estimates' }, default: 'on' }];
      for (const ref of ['estimates', 'estimate_lines', 'answers', 'answer_lines', 'orders']) table(one, ref)['module'] = 'estimating';
      const jobs = table(one, 'jobs');
      jobs['columns'] = jobs['columns'].filter((entry: Doc) => entry['ref'] !== 'agreed');
      delete answers(one)['before'];
    });
    const left = withoutModules(doc as never, ['estimating'] as never) as unknown as Doc;
    expect(left['statusPages'][0].answers).toBeUndefined();
    expect(left['statusPages'][0].pay).toEqual({ table: 'invoices', via: 'job_id' });
  });
});

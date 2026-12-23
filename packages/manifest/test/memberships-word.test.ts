// SPDX-License-Identifier: MIT
/**
 * The `memberships` word, on Bookings' own shapes: the mapping it will ship,
 * which validates whole, then each refusal one break at a time — tables and
 * columns of the wrong kind, status values the column does not hold, a status
 * the app's own states would move, a public entry that writes the engine's
 * columns, and a period payable missing or paying a period as the word does not.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, membershipEngineColumns, membershipEntrySchema, MEMBERSHIPS_MIN, MEMBERSHIP_PEOPLE_FLOOR, outboxProducerSchema, validateManifest, WORD_FLOORS } from '../src/index.js';
import { app, entry, withRenewalReminder, periodPayable, type Doc } from './memberships-fixture.js';

const issues = (doc: Doc): string[] => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};
const tables = (doc: Doc): Doc[] => (doc['requiredSchema'] as { tables: Doc[] }).tables;
const columnsOf = (doc: Doc, table: string): Doc[] => tables(doc).find((one) => one['ref'] === table)!['columns'] as Doc[];
const columnOf = (doc: Doc, table: string, ref: string): Doc => columnsOf(doc, table).find((one) => one['ref'] === ref)!;
const deep = <T>(value: T): T => structuredClone(value);
const found = (doc: Doc): string => issues(doc).join('\n');

describe('the memberships word', () => {
  it("validates Bookings' mapping whole, from the release that runs it", () => {
    expect(issues(app())).toEqual([]);
    expect(installFloorWords(app()).map((one) => one.word)).toContain('memberships');
    expect(WORD_FLOORS['memberships']).toBe(MEMBERSHIPS_MIN);
    expect(found({ ...app(), compatibility: { minAdminiumVersion: '0.4.0-rc.3' } })).toContain(`"memberships" is read by Adminium ${MEMBERSHIPS_MIN} and later`);
  });

  it('names every mapped column of a member and a period as the engine’s, and nothing else', () => {
    const engine = membershipEngineColumns(membershipEntrySchema.parse(entry()));
    expect(engine.members).toEqual(['customer_id', 'email', 'plan_id', 'next_plan_id', 'status', 'paid_through', 'renews_at', 'trial_ends_at', 'way', 'legal_version', 'terms_accepted_at', 'early_start']);
    expect(engine.periods).toEqual(['membership_id', 'kind', 'starts_on', 'ends_on', 'amount', 'due', 'state']);
    const bare = membershipEntrySchema.parse({ ...entry(), member: { ...(entry()['member'] as Doc), nextPlan: null, trialEndsAt: undefined, legal: undefined } });
    expect(membershipEngineColumns(bare).members).not.toContain('legal_version');
  });

  it('holds every status of a membership and every state of a period, each its own value', () => {
    const member = deep(entry()['member'] as Doc);
    delete (member['status'] as { values: Doc }).values['paused'];
    expect(found(app([entry({ member })]))).toContain('memberships.0.member.status.values');
    const twice = deep(entry()['member'] as Doc);
    (twice['status'] as { values: Doc }).values['lapsed'] = 'ended';
    expect(found(app([entry({ member: twice })]))).toContain('each status of a membership is a value of its own');
    const unheld = deep(entry()['member'] as Doc);
    (unheld['status'] as { values: Doc }).values['cancelling'] = 'cancelling';
    expect(found(app([entry({ member: unheld })]))).toContain('"cancelling" is not a value of "memberships.status"');
    const periods = deep(entry()['periods'] as Doc);
    (periods['state'] as Doc)['void'] = 'paid';
    expect(found(app([entry({ periods })]))).toContain('each state of a period is a value of its own');
  });

  it('refuses tables that are not the app’s, one used twice, and two roles in one table', () => {
    expect(found(app([entry({ members: 'members' })]))).toContain('"members" is not a table of this app');
    expect(found(app([entry(), entry()]))).toContain('"memberships" is a table of another membership already');
    const plans = { ...(entry()['plans'] as Doc), table: 'memberships' };
    expect(found(app([entry({ plans })]))).toContain('the plans, the members and the periods are three tables');
  });

  it('reads each column as the kind it keeps', () => {
    const doc = app();
    columnOf(doc, 'memberships', 'renews_at')['type'] = 'date';
    columnOf(doc, 'membership_plans', 'price')['type'] = 'int';
    columnOf(doc, 'membership_plans', 'active')['type'] = 'int';
    columnOf(doc, 'membership_periods', 'starts_on')['type'] = 'text';
    const said = found(doc);
    expect(said).toContain('"memberships.renews_at" must be a timestamptz column');
    expect(said).toContain('"membership_plans.price" must be a money or decimal column');
    expect(said).toContain('"membership_plans.active" must be a yes-or-no column');
    expect(said).toContain('"membership_periods.starts_on" must be a date or timestamptz column');
    const missing = app();
    columnsOf(missing, 'memberships').splice(columnsOf(missing, 'memberships').findIndex((one) => one['ref'] === 'way'), 1);
    expect(found(missing)).toContain('"memberships" has no column "way", which memberships read');
  });

  it('holds the links: the plan and the next plan to the plans, a period to its membership, the customer to a table', () => {
    const doc = app();
    columnOf(doc, 'memberships', 'plan_id')['references'] = 'customers';
    columnOf(doc, 'membership_periods', 'membership_id')['references'] = 'membership_plans';
    delete columnOf(doc, 'memberships', 'next_plan_id')['nullable'];
    const said = found(doc);
    expect(said).toContain('"memberships.plan_id" must link to "membership_plans"');
    expect(said).toContain('"membership_periods.membership_id" must link to "memberships"');
    expect(said).toContain('"memberships.next_plan_id" is empty while no change waits: it must be nullable');
    const text = app();
    columnOf(text, 'memberships', 'customer_id')['type'] = 'int';
    delete columnOf(text, 'memberships', 'customer_id')['references'];
    expect(found(text)).toContain('"memberships.customer_id" must be a link (fk)');
  });

  it('may keep the plan a period pays for, linked to the plans, from the release that writes it', () => {
    const withPlan = (references: string) => {
      const doc = app([entry({ periods: { ...(entry()['periods'] as Doc), plan: 'plan_id' } })], { compatibility: { minAdminiumVersion: '0.4.0-rc.14' } });
      columnsOf(doc, 'membership_periods').push({ ref: 'plan_id', type: 'fk', references, nullable: true });
      return doc;
    };
    expect(issues(withPlan('membership_plans'))).toEqual([]);
    expect(found(withPlan('customers'))).toContain('"membership_periods.plan_id" must link to "membership_plans"');
    expect(membershipEngineColumns(membershipEntrySchema.parse({ ...entry(), periods: { ...(entry()['periods'] as Doc), plan: 'plan_id' } })).periods).toContain('plan_id');
    const floor = installFloorWords(withPlan('membership_plans')).find((one) => one.word === 'memberships.periodPlan');
    expect(floor).toEqual({ word: 'memberships.periodPlan', path: 'memberships.0.periods.plan' });
    expect(WORD_FLOORS['memberships.periodPlan']).toBe('0.4.0-rc.14');
  });

  it('may say what a plan sells, a value the column holds, with the consent it reads (LA27)', () => {
    const selling = (recorded: string[], over: Doc = {}) => {
      const doc = app([entry({ plans: { ...(entry()['plans'] as Doc), content: { column: 'sells', recorded } }, ...over })], { compatibility: { minAdminiumVersion: WORD_FLOORS['memberships.content'] } });
      columnsOf(doc, 'membership_plans').push({ ref: 'sells', type: 'enum', enum: ['recorded', 'live', 'mixed'], default: 'recorded' });
      return doc;
    };
    expect(issues(selling(['recorded']))).toEqual([]);
    expect(found(selling(['taped']))).toContain('"taped" is not a value of "membership_plans.sells"');
    const noLegal = selling(['recorded'], { member: { ...(entry()['member'] as Doc), legal: undefined } });
    expect(found(noLegal)).toContain('map "member.legal"');
    expect(installFloorWords(selling(['recorded'])).find((one) => one.word === 'memberships.content')).toEqual({ word: 'memberships.content', path: 'memberships.0.plans.content' });
    const early = selling(['recorded']);
    (early['compatibility'] as Doc)['minAdminiumVersion'] = '0.4.0-rc.14';
    expect(found(early)).toContain('"memberships.content" is read by Adminium');
  });

  it('may ask that the app let a person in first: a row naming them as the member row does, written by no browser', () => {
    const asks: Doc = { table: 'admissions', by: 'person_id', where: [{ column: 'let_in_at', empty: false }, { column: 'state', in: ['active'] }] };
    const asking = (over: Doc = {}, entries: Doc[] = []) => {
      const doc = app([entry({ startRequires: { ...asks, ...over } })], { compatibility: { minAdminiumVersion: WORD_FLOORS['memberships.startRequires'] } });
      tables(doc).push({
        ref: 'admissions',
        columns: [
          { ref: 'id', type: 'int', role: 'pk' },
          { ref: 'person_id', type: 'fk', references: 'customers' },
          { ref: 'state', type: 'enum', enum: ['waiting', 'active', 'refused'], default: 'waiting' },
          { ref: 'answer', type: 'text', nullable: true },
          { ref: 'let_in_at', type: 'timestamptz', nullable: true },
        ],
      });
      doc['publicAccess'] = [...((doc['publicAccess'] as Doc[] | undefined) ?? []), ...entries];
      return doc;
    };
    expect(issues(asking())).toEqual([]);
    expect(installFloorWords(asking()).find((one) => one.word === 'memberships.startRequires')).toEqual({ word: 'memberships.startRequires', path: 'memberships.0.startRequires' });
    const early = asking();
    (early['compatibility'] as Doc)['minAdminiumVersion'] = '0.4.10';
    expect(found(early)).toContain('"memberships.startRequires" is read by Adminium');

    expect(found(asking({ table: 'nowhere' }))).toContain('"nowhere" is not a table of this app');
    expect(found(asking({ table: 'memberships', by: 'customer_id', where: [{ column: 'paid_through', empty: false }] }))).toContain('"memberships" is written by memberships');
    expect(found(asking({ by: 'state' }))).toContain('"admissions.state" must be a link (fk)');
    expect(found(asking({ where: [{ column: 'let_in', empty: false }] }))).toContain('"admissions" has no column "let_in"');
    expect(found(asking({ where: [{ column: 'state', in: ['approved'] }] }))).toContain('"approved" is not a value of "admissions.state"');
    expect(found(asking({ where: [{ column: 'state', empty: false }] }))).toContain('"admissions.state" is never empty, so this condition asks nothing');
    expect(found(asking({ where: [{ column: 'answer', notAfter: 'now' }] }))).toContain('"admissions.answer" is not a date or a time');
    // Not a membership: who has one would already have paid.
    expect(issues(asking({ where: [{ column: 'id', member: { table: 'memberships' } }] }))).not.toEqual([]);
    expect(issues(asking({ where: [] }))).not.toEqual([]);

    // An application is a browser's to send; what lets it in is not.
    const apply = (writable: string[], over: Doc = {}): Doc => ({ table: 'admissions', methods: ['POST'], select: ['id'], writable, ...over });
    const writes = 'is read by the startRequires of memberships 0, so no public entry writes it';
    expect(found(asking({}, [apply(['answer'])]))).not.toContain('startRequires');
    expect(found(asking({}, [apply(['answer', 'let_in_at'])]))).toContain(`"admissions.let_in_at" ${writes}`);
    expect(found(asking({}, [apply(['answer'], { defaults: { state: 'active', let_in_at: '2026-01-01T00:00:00Z' } })]))).toContain(`"admissions.let_in_at" ${writes}`);
    expect(found(asking({}, [apply(['state'], { methods: ['PATCH'] })]))).toContain(`"admissions.state" ${writes}`);
    expect(found(asking({ where: [{ column: 'state', in: ['active'] }] }, [apply(['answer', 'state'])]))).toContain(`"admissions.state" ${writes}`);
  });

  it('may start after the withdrawal period: a column of its own, a status of its own, and what the member asked', () => {
    const values = (entry()['member'] as { status: { values: Doc } }).status.values;
    const later = (member: Doc = {}, over: Doc = {}) => {
      const doc = app([entry({ member: { ...(entry()['member'] as Doc), startsAt: 'starts_at', status: { column: 'status', values: { ...values, scheduled: 'scheduled' } }, ...member }, ...over })], { compatibility: { minAdminiumVersion: MEMBERSHIP_PEOPLE_FLOOR } });
      columnsOf(doc, 'memberships').push({ ref: 'starts_at', type: 'timestamptz', nullable: true });
      (columnOf(doc, 'memberships', 'status')['enum'] as string[]).push('scheduled');
      return doc;
    };
    expect(issues(later())).toEqual([]);
    expect(membershipEngineColumns(membershipEntrySchema.parse((later()['memberships'] as Doc[])[0])).members).toContain('starts_at');
    expect(installFloorWords(later()).find((one) => one.word === 'memberships.startsAt')).toEqual({ word: 'memberships.startsAt', path: 'memberships.0.member.startsAt' });
    const early = later();
    (early['compatibility'] as Doc)['minAdminiumVersion'] = '0.4.5';
    expect(found(early)).toContain(`"memberships.startsAt" is read by Adminium ${MEMBERSHIP_PEOPLE_FLOOR} and later`);
    // Each half names the other.
    expect(found(later({ status: { column: 'status', values } }))).toContain('is "scheduled" until then: name its value');
    expect(found(later({ startsAt: undefined }))).toContain('name the column that holds it');
    expect(found(later({ legal: undefined }))).toContain('keep what they asked in "member.legal"');
    // Never the trial's own end, never a day, never a value another status has.
    expect(found(later({ startsAt: 'trial_ends_at' }))).toContain('are two columns');
    expect(found(later({ startsAt: 'paid_through' }))).toContain('"memberships.paid_through" must be a timestamptz column');
    expect(found(later({ status: { column: 'status', values: { ...values, scheduled: 'pending' } } }))).toContain('each status of a membership is a value of its own');
    const filled = later();
    delete columnOf(filled, 'memberships', 'starts_at')['nullable'];
    expect(found(filled)).toContain('it must be nullable');
  });

  it('may name who pays, a person as the member is, where people have guardians', () => {
    const identity: Doc = { table: 'customers', methods: ['GET'], select: ['name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true };
    const guardians = { table: 'guardian_links', guardian: 'guardian_id', student: 'child_id', state: { column: 'state', active: 'active', ended: 'ended' }, proofs: { guardian: 'guardian_proved_at', student: 'child_accepted_at', office: 'office_confirmed_at' } };
    const moment = (ref: string) => ({ ref, type: 'timestamptz', nullable: true });
    const paidFor = (member: Doc = {}, over: { guardians?: boolean; references?: string; nullable?: boolean } = {}) => {
      const doc = app([entry({ member: { ...(entry()['member'] as Doc), payer: 'payer_id', ...member } })], { compatibility: { minAdminiumVersion: MEMBERSHIP_PEOPLE_FLOOR } });
      columnsOf(doc, 'memberships').push({ ref: 'payer_id', type: 'fk', references: over.references ?? 'customers', ...(over.nullable === false ? {} : { nullable: true }) });
      tables(doc).push({ ref: 'guardian_links', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'guardian_id', type: 'fk', references: 'customers' }, { ref: 'child_id', type: 'fk', references: 'customers' }, { ref: 'state', type: 'enum', enum: ['active', 'ended'], default: 'ended' }, moment('guardian_proved_at'), moment('child_accepted_at'), moment('office_confirmed_at')] });
      doc['publicAccess'] = [{ ...identity, ...(over.guardians === false ? {} : { guardians }) }];
      doc['frontends'] = [{ side: 'staff', kind: 'spa', entry: 'index.html' }, { side: 'customer', kind: 'spa', entry: 'index.html' }];
      return doc;
    };
    expect(issues(paidFor())).toEqual([]);
    expect(membershipEngineColumns(membershipEntrySchema.parse((paidFor()['memberships'] as Doc[])[0])).members).toContain('payer_id');
    expect(installFloorWords(paidFor()).find((one) => one.word === 'memberships.payer')).toEqual({ word: 'memberships.payer', path: 'memberships.0.member.payer' });
    expect(found(paidFor({}, { guardians: false }))).toContain('name "guardians" on the entry "customers" sign in through');
    expect(found(paidFor({}, { references: 'membership_plans' }))).toContain('"memberships.payer_id" must link to "customers", as the member does');
    expect(found(paidFor({}, { nullable: false }))).toContain('it must be nullable');
    expect(found(paidFor({ payer: 'customer_id' }))).toContain('the member and who pays are two columns');
  });

  it('may let a member pause by the rules of their plan: the rules, the table and the fee’s payable, each needing the others', () => {
    const word = { allowed: 'pause_on', longest: 'pause_max', aYear: 'pauses_a_year', fee: 'pause_fee', movesTerm: 'pause_moves' };
    const kept = { table: 'pauses', membership: 'membership_id', from: 'from_on', until: 'until_on', fee: 'fee', state: { column: 'state', unpaid: 'unpaid', booked: 'booked', running: 'running', over: 'over', dropped: 'dropped' } };
    const paying = periodPayable({ table: 'pauses', amount: { column: 'fee' }, status: { column: 'state', paid: 'booked', from: ['unpaid'] }, payableWhen: [{ column: 'state', eq: 'unpaid' }] });
    const pausing = (over: { rules?: Doc | null; pauses?: Doc | null; plans?: Doc; payable?: Doc | null } = {}) => {
      const plans = { ...(entry()['plans'] as Doc), ...(over.rules === null ? {} : { memberPause: over.rules ?? word }), ...over.plans };
      const doc = app([entry({ plans, ...(over.pauses === null ? {} : { pauses: over.pauses ?? kept }) })], { compatibility: { minAdminiumVersion: MEMBERSHIP_PEOPLE_FLOOR } });
      columnsOf(doc, 'membership_plans').push({ ref: 'pause_on', type: 'bool', default: false }, { ref: 'pause_max', type: 'int', nullable: true }, { ref: 'pauses_a_year', type: 'int', nullable: true }, { ref: 'pause_fee', type: 'decimal', scale: 2, nullable: true }, { ref: 'pause_moves', type: 'bool', default: false });
      columnsOf(doc, 'payments').push({ ref: 'pause_id', type: 'fk', references: 'pauses', nullable: true });
      tables(doc).push({
        ref: 'pauses',
        columns: [
          { ref: 'id', type: 'int', role: 'pk' },
          { ref: 'membership_id', type: 'fk', references: 'memberships' },
          { ref: 'from_on', type: 'date' },
          { ref: 'until_on', type: 'date' },
          { ref: 'fee', type: 'decimal', scale: 2, default: 0 },
          { ref: 'paid', type: 'decimal', scale: 2, default: 0, rules: { rollup: { from: 'payments', via: 'pause_id', sum: 'amount' } } },
          { ref: 'due', type: 'decimal', scale: 2, default: 0, rules: { formula: { max: [0, { sub: ['fee', 'paid'] }] } } },
          { ref: 'state', type: 'enum', enum: ['unpaid', 'booked', 'running', 'over', 'dropped'], default: 'booked' },
        ],
      });
      if (over.payable !== null) (doc['payments'] as { payables: Doc[] }).payables.push({ ...(over.payable ?? paying), payments: { ...(paying['payments'] as Doc), link: 'pause_id' } });
      return doc;
    };
    expect(issues(pausing())).toEqual([]);
    expect(membershipEngineColumns(membershipEntrySchema.parse((pausing()['memberships'] as Doc[])[0])).pauses).toEqual(['membership_id', 'from_on', 'until_on', 'fee', 'state']);
    expect(installFloorWords(pausing()).find((one) => one.word === 'memberships.memberPause')).toEqual({ word: 'memberships.memberPause', path: 'memberships.0.plans.memberPause' });
    expect(found(pausing({ pauses: null }))).toContain('keeps each pause in a table of the app');
    expect(found(pausing({ rules: null }))).toContain('say by which columns of a plan they may');
    // The fee: the plan's, the pause's, the state it waits in and what it is paid through.
    const { fee: _fee, ...free } = word;
    expect(found(pausing({ rules: free }))).toContain('both or neither');
    const { unpaid: _unpaid, ...never } = kept.state;
    expect(found(pausing({ pauses: { ...kept, state: never } }))).toContain('waits for it in a state of its own');
    expect(found(pausing({ payable: null }))).toContain('a pause\'s fee is paid through it');
    expect(found(pausing({ payable: { ...paying, status: { column: 'state', paid: 'over', from: ['unpaid'] } } }))).toContain('moves "state" from "unpaid" to "booked"');
    expect(found(pausing({ payable: { ...paying, payableWhen: [{ column: 'state', eq: 'booked' }] } }))).toContain('may be paid only while "state" is "unpaid"');
    const flat = pausing();
    delete columnOf(flat, 'pauses', 'due')['rules'];
    expect(found(flat)).toContain('a formula of "fee" and its payments');
    // Without a fee none of it is asked.
    const { fee: _kept, ...plain } = kept;
    expect(issues(pausing({ rules: free, pauses: { ...plain, state: never }, payable: null }))).toEqual([]);
    expect(found(pausing({ plans: { minimumPeriods: null } }))).toContain('map "plans.minimumPeriods"');
    expect(found(pausing({ rules: { ...word, longest: 'pause_on' } }))).toContain('"membership_plans.pause_on" must be a whole-number column');
    expect(found(pausing({ pauses: { ...kept, table: 'membership_periods' } }))).toContain('is a table of another membership already');
  });

  it('may be told of a serious-reason cancel by its ref, in a table only the engine writes', () => {
    const told = { table: 'proofs', ref: 'ref', membership: 'membership_id', state: { column: 'state', open: 'open', decided: 'decided' } };
    const telling = (requests: Doc = told, ref: Doc = {}) => {
      const doc = app([entry({ requests })], { compatibility: { minAdminiumVersion: MEMBERSHIP_PEOPLE_FLOOR } });
      tables(doc).push({ ref: 'proofs', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'ref', type: 'text', maxLength: 64, unique: true, ...ref }, { ref: 'membership_id', type: 'fk', references: 'memberships' }, { ref: 'state', type: 'enum', enum: ['open', 'decided'], default: 'open' }, { ref: 'note', type: 'text', maxLength: 80, nullable: true }] });
      return doc;
    };
    expect(issues(telling())).toEqual([]);
    expect(membershipEngineColumns(membershipEntrySchema.parse((telling()['memberships'] as Doc[])[0])).requests).toEqual(['ref', 'membership_id', 'state']);
    expect(installFloorWords(telling()).find((one) => one.word === 'memberships.requests')).toEqual({ word: 'memberships.requests', path: 'memberships.0.requests' });
    expect(found(telling(told, { unique: undefined }))).toContain('it must be unique');
    expect(found(telling(told, { maxLength: 12 }))).toContain('must take 40 characters');
    expect(found(telling({ ...told, state: { column: 'state', open: 'open', decided: 'open' } }))).toContain('are two states');
    // There is no place in the word for a reason or a decision.
    expect(found(telling({ ...told, reason: 'note' }))).toContain('memberships.0.requests');
    expect(found(telling({ ...told, membership: 'id' }))).toContain('must be a link (fk)');
  });

  it("may take a no-card trial's credits as a trial period, whose kind the column must take", () => {
    const withTrials = (kinds: string[]) => {
      const doc = app([entry({ periods: { ...(entry()['periods'] as Doc), trials: true } })], { compatibility: { minAdminiumVersion: '0.4.0-rc.14' } });
      columnOf(doc, 'membership_periods', 'kind')['enum'] = kinds;
      return doc;
    };
    expect(issues(withTrials(['period', 'difference', 'fee', 'trial']))).toEqual([]);
    expect(found(withTrials(['period', 'difference', 'fee']))).toContain('"trial" is not a value of "membership_periods.kind"');
    expect(installFloorWords(withTrials(['period', 'difference', 'fee', 'trial'])).find((one) => one.word === 'memberships.trialPeriods')).toEqual({ word: 'memberships.trialPeriods', path: 'memberships.0.periods.trials' });
    expect(WORD_FLOORS['memberships.trialPeriods']).toBe('0.4.0-rc.14');
  });

  it('needs the values the engine writes: the plan periods, the ways, the period kinds', () => {
    const doc = app();
    columnOf(doc, 'membership_plans', 'period')['enum'] = ['month', 'year'];
    columnOf(doc, 'memberships', 'way')['enum'] = ['provider'];
    columnOf(doc, 'membership_periods', 'kind')['enum'] = ['period', 'difference'];
    const said = found(doc);
    expect(said).toContain('"week" is not a value of "membership_plans.period"');
    expect(said).toContain('"link" is not a value of "memberships.way"');
    expect(said).toContain('"fee" is not a value of "membership_periods.kind"');
    // Without a joining fee, no fee row is ever written.
    const plans = { ...(entry()['plans'] as Doc), joiningFee: null };
    const noFee = app([entry({ plans })]);
    columnOf(noFee, 'membership_periods', 'kind')['enum'] = ['period', 'difference'];
    expect(issues(noFee)).toEqual([]);
  });

  it('keeps the status and the state out of the app’s own states, and in an enum', () => {
    const doc = app();
    (tables(doc).find((one) => one['ref'] === 'memberships')!)['states'] = { column: 'status', initial: 'pending', moves: { pending: ['active'] } };
    expect(found(doc)).toContain('"memberships.status" is moved by the engine: the table\'s states may not hold it');
    const text = app();
    const state = columnOf(text, 'membership_periods', 'state');
    state['type'] = 'text';
    state['maxLength'] = 20;
    delete state['enum'];
    delete state['default'];
    expect(found(text)).toContain('"membership_periods.state" holds where a period stands: an enum column');
  });

  it('lets no public entry write what only the engine writes', () => {
    const doc = app([entry()], { publicAccess: [{ table: 'memberships', methods: ['POST'], writable: ['staff_note', 'status'], humanCheck: true }] });
    expect(found(doc)).toContain('"memberships.status" is written only by the engine, so no public entry may write it');
    expect(found(doc)).not.toContain('"memberships.staff_note"');
  });

  it('pays a period through the app’s own payable, mapped as the periods are', () => {
    expect(found(app([entry()], { payments: { payables: [] } }))).toContain('"membership_periods" is not one of this app\'s payable tables (payments.payables): a period is paid through it');
    const wrongly = found(
      app([entry()], {
        payments: {
          payables: [
            periodPayable({
              amount: { column: 'due' },
              due: { column: 'amount' },
              currency: { fixed: 'EUR' },
              status: { column: 'state', paid: 'paid', refunded: 'refunded', from: ['due', 'void'] },
              payableWhen: [{ column: 'state', in: ['due', 'void'] }],
            }),
          ],
        },
      }),
    );
    expect(wrongly).toContain('a period\'s amount is "amount", as memberships map it');
    expect(wrongly).toContain('a period\'s balance is "due", as memberships map it');
    expect(wrongly).toContain('a period is paid in its plan\'s currency, taken from the same place');
    expect(wrongly).toContain('a period is paid only from "due"');
    expect(wrongly).toContain('a period may be paid only while "state" is "due"');
    const moves = found(app([entry()], { payments: { payables: [periodPayable({ status: { column: 'state', paid: 'refunded', from: ['due'] } })] } }));
    expect(moves).toContain('a period\'s payment moves "state" to "paid" (and a refund to "refunded"), as memberships map it');
  });

  it('opens an entry only to holders: a member table of the memberships, and columns that are there', () => {
    const gated = (holds: Doc): Doc => app([entry()], { publicAccess: [{ table: 'membership_periods', methods: ['GET'], select: ['id', 'amount'], holds }] });
    const cover = { table: 'membership_plans', plan: 'id', column: 'name', row: 'kind' };
    expect(issues(gated({ membership: { table: 'memberships', plans: ['7'], cover } }))).toEqual([]);
    const source = { table: 'memberships', by: 'customer_id', where: [{ column: 'status', in: ['active'] }], match: { column: 'id', row: 'membership_id' } };
    expect(issues(gated({ rows: [source] }))).toEqual([]);
    // Several row sources on one entry, each an object of its own; a lone `row` is no longer the shape.
    expect(issues(gated({ membership: { table: 'memberships' }, rows: [source, { ...source, where: [{ column: 'status', in: ['paused'] }] }] }))).toEqual([]);
    expect(issues(gated({ row: source }))).not.toEqual([]);
    expect(issues(gated({ rows: [] }))).not.toEqual([]);
    expect(installFloorWords(gated({ membership: { table: 'memberships' } })).map((one) => one.word)).toContain('publicAccess.holds');
    expect(found(gated({ membership: { table: 'customers' } }))).toContain('"customers" is not a member table of the app\'s memberships');
    expect(found(gated({ membership: { table: 'memberships', cover: { ...cover, plan: 'nope' } } }))).toContain('"membership_plans" has no column "nope"');
    expect(found(gated({ rows: [source, { table: 'memberships', by: 'who', where: [{ column: 'status', in: ['active'] }] }] }))).toContain('"memberships" has no column "who"');
    expect(found(gated({}))).toContain('names a membership, rows, or a row it is held through');
  });

  it('leads a renewal reminder by the admin\'s days, up to 60 days ahead, and gives the front desk its right', () => {
    const lead = { memberships: 'renewal', max: 24 * 31, at: '09:00' };
    const producer = { kind: 'renewal', link: 'membership_id', before: { table: 'memberships', at: 'renews_at', lead } };
    expect(outboxProducerSchema.safeParse(producer).success).toBe(true);
    expect(outboxProducerSchema.safeParse({ ...producer, before: { ...producer.before, lead: { ...lead, max: 24 * 61 } } }).success).toBe(false);
    const words = installFloorWords({ outbox: { producers: [producer] } }).map((one) => one.word);
    expect(words).toEqual(expect.arrayContaining(['outbox.beforeMemberships', 'outbox.beforeLong']));
    expect(installFloorWords({ outbox: { producers: [{ ...producer, before: { ...producer.before, lead: { ...lead, max: 48 } } }] } }).map((one) => one.word)).not.toContain('outbox.beforeLong');
    expect(WORD_FLOORS['outbox.beforeMemberships']).toBe(MEMBERSHIPS_MIN);
    const desk = app([entry()], { roles: [{ key: 'desk', name: 'Front desk', permissions: ['memberships:@:manage'] }] });
    expect(installFloorWords(desk).map((one) => one.word)).toContain('roles.membershipsManage');
    expect(WORD_FLOORS['roles.membershipsManage']).toBe(MEMBERSHIPS_MIN);
  });

  it('lets a plan name its months of notice, and a member row the day it ends', () => {
    const plans = { ...(entry()['plans'] as Doc), minimumPeriods: 'minimum_periods', noticeMonths: 'notice_months' };
    const member = { ...(entry()['member'] as Doc), endsAt: 'ends_at' };
    const doc = (over: { plans?: Doc; member?: Doc } = {}): Doc => {
      const made = app([entry({ plans: { ...plans, ...over.plans }, member: { ...member, ...over.member } })], { compatibility: { minAdminiumVersion: WORD_FLOORS['memberships.noticeMonths'] } });
      columnsOf(made, 'membership_plans').push({ ref: 'notice_months', type: 'int', nullable: true });
      columnsOf(made, 'memberships').push({ ref: 'ends_at', type: 'timestamptz', nullable: true });
      return made;
    };
    expect(issues(doc())).toEqual([]);
    expect(installFloorWords(doc()).map((one) => one.word)).toEqual(expect.arrayContaining(['memberships.noticeMonths', 'memberships.endsAt']));
    expect(found({ ...doc(), compatibility: { minAdminiumVersion: '0.4.10' } })).toContain(`"memberships.noticeMonths" is read by Adminium ${WORD_FLOORS['memberships.noticeMonths']} and later`);
    // The day is written by the engine: no door of the app writes it.
    expect(membershipEngineColumns(membershipEntrySchema.parse((doc()['memberships'] as Doc[])[0])).members).toContain('ends_at');
    expect(found(doc({ plans: { noticeMonths: 'name' } }))).toContain('memberships.0.plans.noticeMonths');
    expect(found(doc({ plans: { noticeMonths: 'minimum_periods' } }))).toContain('the months of notice and the periods of the first term are two columns');
    expect(found(doc({ member: { endsAt: 'renews_at' } }))).toContain('the day a membership ends and "renewsAt" are two columns');
    const filled = doc();
    delete columnOf(filled, 'memberships', 'ends_at')['nullable'];
    expect(found(filled)).toContain('is empty for a membership that goes on: it must be nullable');
  });

  it('refuses a renewal reminder that cannot reach a yearly renewal 30 days ahead', () => {
    const withReminder = (max: number): Doc => withRenewalReminder(app(), max);
    expect(issues(withReminder(24 * 30))).toEqual([]);
    expect(found(withReminder(24 * 14))).toContain('a renewal reminder must reach 720 hours ahead');
  });
});

// SPDX-License-Identifier: MIT
/**
 * An add-on lets an app's sample rows post into one of its ledger's actions
 * (`sample`). Never one that decides what a card may pay, never one that
 * holds, and only an action with a `post` phase; the word asks for the
 * release that reads it. The add-on's own sample rules are not loosened by
 * it: an app's rows for the add-on still bring none of the ledger's history.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, sampleSectionIssues, validateManifest, WORD_FLOORS, type AddOnManifest, type AppManifest, type SampleBundle } from '../src/index.js';
import { LEDGER, LEDGER_HOST, LEDGER_KIT } from './ledger-kit-fixture.js';

type Doc = Record<string, unknown>;

const issuesOf = (doc: unknown) => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues;
};

/** The kit, with `sample` on the named actions and a pay action that decides an amount. */
function kit(sampled: readonly string[], min = '0.4.2'): Doc {
  const doc = structuredClone(LEDGER_KIT) as unknown as Doc & { addOn: Doc; compatibility: Doc };
  const actions: Record<string, Doc> = structuredClone(LEDGER.actions) as unknown as Record<string, Doc>;
  actions['pay'] = {
    inputs: { account: 'link', amount: 'decimal' },
    phases: ['post', 'reverse'],
    reads: [{ as: 'accounts', table: 'accounts', by: [{ column: 'id', from: 'input.account' }] }],
    locks: [{ read: 'accounts', column: 'id', table: 'accounts' }],
    decides: [{ input: 'amount', min: '0', max: { read: 'accounts', column: 'balance' } }],
    writes: ['entries'],
  };
  // Gives back only: nothing a sample's rows run.
  actions['giveback'] = { ...structuredClone(actions['count']!), phases: ['reverse'] };
  for (const name of sampled) actions[name] = { ...actions[name], sample: true };
  doc.addOn = { ...doc.addOn, ledgers: [{ ...structuredClone(LEDGER), actions }] };
  doc.compatibility = { minAdminiumVersion: min };
  return doc;
}

describe("an action an app's sample rows may post into", () => {
  it('is a plain action with a post phase: the kit lets its counts be posted by a sample', () => {
    expect(issuesOf(kit(['count']))).toEqual([]);
    expect(installFloorWords(kit(['count']) as never)).toContainEqual({ word: 'ledger.sample', path: 'addOn.ledgers.0.actions.count.sample' });
  });

  it('asks for the release that reads it', () => {
    const issues = issuesOf(kit(['count'], '0.4.1'));
    expect(issues.map((issue) => `${issue.path}: ${issue.message}`)).toContainEqual(expect.stringMatching(/^addOn\.ledgers\.0\.actions\.count\.sample: "ledger\.sample" is read by Adminium 0\.4\.2/));
  });

  it('is never one that holds until a time', () => {
    const issues = issuesOf(kit(['use'])).filter((issue) => issue.code === 'LEDGER_SAMPLE');
    expect(issues.map((issue) => issue.path)).toEqual(['addOn.ledgers.0.actions.use.sample']);
    expect(issues[0]!.message).toMatch(/holds until a time/);
  });

  it('is never one that decides what a card may pay', () => {
    const issues = issuesOf(kit(['pay'])).filter((issue) => issue.code === 'LEDGER_SAMPLE');
    expect(issues.map((issue) => issue.path)).toEqual(['addOn.ledgers.0.actions.pay.sample']);
    expect(issues[0]!.message).toMatch(/decides an amount a card may pay/);
  });

  it('is never one with no post phase, the only one a sample runs', () => {
    const issues = issuesOf(kit(['giveback'])).filter((issue) => issue.code === 'LEDGER_SAMPLE');
    expect(issues.map((issue) => issue.path)).toEqual(['addOn.ledgers.0.actions.giveback.sample']);
    expect(issues[0]!.message).toMatch(/has no "post" phase/);
  });

  it('is read by 0.4.2', () => {
    expect(WORD_FLOORS['ledger.sample']).toBe('0.4.2');
    expect(installFloorWords(kit([]) as never).some((found) => found.word === 'ledger.sample')).toBe(false);
  });

  it("does not let an app's rows for the add-on bring the ledger's history: its entries and receipts are still refused", () => {
    const addOn = kit(['count']) as unknown as AddOnManifest;
    const app = structuredClone(LEDGER_HOST) as unknown as AppManifest;
    const bundle = {
      format: 'adminium.sample/1',
      app: app.key,
      addOn: addOn.key,
      tables: [
        { ref: 'accounts', rows: [{ '@label': 'beans', name: 'Beans' }] },
        { ref: 'postings', rows: [{ '@label': 'r1' }] },
        { ref: 'entries', rows: [{ account_id: { '@ref': 'beans' }, amount: '3.000' }] },
      ],
    } as unknown as SampleBundle;
    const issues = sampleSectionIssues(bundle, app, addOn).map((issue) => `${issue.path}: ${issue.message}`);
    expect(issues).toContainEqual(expect.stringMatching(/^tables\.1\.ref: "postings" is the receipt table of "ledger-kit"'s ledger "units", which only postings write/));
    expect(issues).toContainEqual(expect.stringMatching(/^tables\.2\.ref: "entries" is a table of "ledger-kit"'s ledger "units", which only postings write/));
  });
});

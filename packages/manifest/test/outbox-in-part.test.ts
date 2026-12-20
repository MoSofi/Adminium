// SPDX-License-Identifier: MIT
/**
 * An outbox inside a part of the app that needs an add-on (0.4.3): a
 * producer of the part reads the add-on's settings (`outbox.settingInPart`),
 * and the part's mail carries the add-on's document through the outbox's
 * link to it (`emailTemplates.attachInPart`), while the app only suggests
 * the add-on. Outside such a part each is refused; with the part left out,
 * what it carried goes with it, unless a message outside the part would lose
 * the document it is for.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, validateManifest, withoutModules, WORD_FLOORS } from '../src/index.js';
import { featureNeedsAddOn } from '../src/modules.js';
import { valid, type Doc } from './invoicing-fixture.js';

const en = (text: string) => ({ 'en-US': text });

/** The studio fixture with its invoices a part (`fees`) that needs Invoices, which the app now only suggests. */
function inPart(change: (m: Doc) => void = () => undefined, floor = '0.4.3'): Doc {
  const m = valid();
  const addOns = m['addOns'] as Doc;
  addOns['suggests'] = [...(addOns['suggests'] as Doc[]), { ...(addOns['requires'] as Doc[])[0], checked: true }];
  delete addOns['requires'];
  addOns['features'] = [...(addOns['features'] as Doc[]), { id: 'fees', label: en('Fees'), requires: ['invoices'] }];
  m['modules'] = [
    { id: 'core', label: en('Core'), default: 'always' },
    { id: 'fees', label: en('Fees'), default: 'on', feature: 'fees' },
  ];
  for (const table of (m['requiredSchema'] as { tables: Doc[] }).tables) if (typeof table['builtOn'] === 'string' && table['builtOn'].startsWith('invoices/')) table['module'] = 'fees';
  for (const producer of producers(m)) producer['module'] = 'fees';
  (m['documents'] as Doc[])[0]!['module'] = 'fees';
  (m['outbox'] as Doc)['classes'] = { 'invoice-rung-1': 'service', 'invoice-sent': 'service' };
  m['compatibility'] = { minAdminiumVersion: floor };
  change(m);
  return m;
}
const producers = (m: Doc) => (m['outbox'] as Doc)['producers'] as Doc[];
const templates = (m: Doc) => m['emailTemplates'] as Doc[];
const said = (m: Doc): string[] => {
  const result = validateManifest(m);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};
/** A kind of the app's sent by hand (by nobody in the part): its template is still sent with the part left out. */
const sentByHand = (m: Doc): void => {
  const box = m['outbox'] as Doc;
  (box['kinds'] as Doc)['copy'] = 'studio-invoice-sent';
  (box['classes'] as Doc)['copy'] = 'service';
  const messages = (m['requiredSchema'] as { tables: Doc[] }).tables.find((table) => table['ref'] === box['table'])!;
  const kind = (messages['columns'] as Doc[]).find((column) => column['ref'] === 'kind')!;
  kind['enum'] = [...(kind['enum'] as string[]), 'copy'];
};
const NOT_THERE = 'is not required by the app (addOns.requires), nor needed by the producer\'s part (module), so its setting may not be there';
const LEFT_OUT = 'modules: installed without "invoices" (module "fees" left out): ';

describe("a part's outbox and the add-on the part needs", () => {
  it('reads the add-on\'s ladder and carries its invoice inside the part, from 0.4.3', () => {
    expect(said(inPart())).toEqual([]);
    expect(WORD_FLOORS['outbox.settingInPart']).toBe('0.4.3');
    expect(WORD_FLOORS['emailTemplates.attachInPart']).toBe('0.4.3');
    const words = installFloorWords(inPart() as never).map((found) => `${found.word} ${found.path}`);
    expect(words).toEqual(expect.arrayContaining(['outbox.settingInPart outbox.producers.0', 'emailTemplates.attachInPart emailTemplates.1.attach']));
    expect(words).not.toContain('outbox.settingInPart outbox.producers.1');
  });

  it('asks for the release that reads it', () => {
    const issues = said(inPart(undefined, '0.4.2'));
    expect(issues).toEqual(
      expect.arrayContaining([
        'outbox.producers.0: "outbox.settingInPart" is read by Adminium 0.4.3 and later, and compatibility.minAdminiumVersion is 0.4.2: set it to 0.4.3 or later',
        'emailTemplates.1.attach: "emailTemplates.attachInPart" is read by Adminium 0.4.3 and later, and compatibility.minAdminiumVersion is 0.4.2: set it to 0.4.3 or later',
      ]),
    );
  });

  it("refuses a producer outside the part reading the add-on's setting", () => {
    const outside = inPart((m) => delete producers(m)[0]!['module']);
    expect(said(outside)).toContainEqual(`outbox.producers.0.due.days.setting: "invoices" ${NOT_THERE}`);
    // A producer of another part, whose feature does not need it, is no better.
    const other = inPart((m) => (producers(m)[0]!['module'] = 'core'));
    expect(said(other)).toContainEqual(`outbox.producers.0.due.days.setting: "invoices" ${NOT_THERE}`);
  });

  it('lets a producer gated by a feature that needs the add-on read it, and a recipient read one', () => {
    const gated = inPart((m) => {
      delete producers(m)[0]!['module'];
      producers(m)[0]!['gate'] = { feature: 'fees' };
    });
    expect(said(gated).filter((line) => line.includes(NOT_THERE))).toEqual([]);
    const notNeeded = inPart((m) => {
      delete producers(m)[0]!['module'];
      producers(m)[0]!['gate'] = { feature: 'holidays' };
    });
    expect(said(notNeeded)).toContainEqual(`outbox.producers.0.due.days.setting: "invoices" ${NOT_THERE}`);
    const recipient = (module?: string) =>
      inPart((m) => {
        const producer = producers(m)[1]!;
        producer['recipient'] = { setting: { addOn: 'invoices', setting: 'reply_to' } };
        if (module === undefined) delete producer['module'];
        else producer['module'] = module;
      });
    expect(said(recipient('fees')).filter((line) => line.includes(NOT_THERE))).toEqual([]);
    expect(said(recipient())).toContainEqual(`outbox.producers.1.recipient.setting: "invoices" ${NOT_THERE}`);
  });

  it('refuses an install without the add-on where a message outside the part would lose its document', () => {
    const outside = inPart(sentByHand);
    expect(said(outside)).toContainEqual(`${LEFT_OUT}emailTemplates.1.attach.link: "invoice" is not one of the outbox's links`);
  });
});

describe('what a part left out takes from its mail', () => {
  it("takes the document a template no kind sends any more, and the lines said only beside it", () => {
    const m = inPart((one) => {
      const sent = templates(one)[1]!;
      sent['attach'] = { kind: 'invoice', link: 'invoice', optional: true };
      const blocks = ((sent['locales'] as Record<string, Doc>)['en-US']!['blocks'] as Doc[]);
      blocks.push({ block: 'email.text', data: { text: 'The invoice is attached.', withAttachment: true } });
      // A calendar entry through the same link goes too.
      templates(one)[0]!['calendar'] = { link: 'invoice' };
    });
    const left = withoutModules(m, ['fees']);
    const [rung, sent] = templates(left);
    expect(sent!['attach']).toBeUndefined();
    expect(((sent!['locales'] as Record<string, Doc>)['en-US']!['blocks'] as Doc[]).some((block) => (block['data'] as Doc | undefined)?.['withAttachment'] === true)).toBe(false);
    expect(rung!['calendar']).toBeUndefined();
    // The manifest as installed keeps them.
    expect(templates(m)[1]!['attach']).toEqual({ kind: 'invoice', link: 'invoice', optional: true });
  });

  it('keeps the document a message outside the part may go without, as it is told to', () => {
    const m = inPart((one) => {
      sentByHand(one);
      templates(one)[1]!['attach'] = { kind: 'invoice', link: 'invoice', optional: true };
      templates(one)[0]!['calendar'] = { link: 'invoice' };
    });
    const left = withoutModules(m, ['fees']);
    // May go without it: the document is dropped and the message still goes.
    expect(templates(left)[1]!['attach']).toBeUndefined();
    expect(said(m).filter((line) => line.startsWith(LEFT_OUT) && line.includes('attach'))).toEqual([]);
  });
});

describe('a feature that needs an add-on', () => {
  it('is read from the app\'s features, and from nothing that is not a manifest', () => {
    expect(featureNeedsAddOn(inPart(), 'fees', 'invoices')).toBe(true);
    expect(featureNeedsAddOn(inPart(), 'holidays', 'invoices')).toBe(false);
    expect(featureNeedsAddOn(null, 'fees', 'invoices')).toBe(false);
  });
});

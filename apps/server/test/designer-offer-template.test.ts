// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A site template offered before an app is built: the card's words are the
 * server's, a yes builds nothing, a session is offered one thing (an app or a
 * template), the model is told to offer only where the tool is on offer, and
 * nothing of it where the server has no sites.
 */
import { afterEach, describe, expect, it } from 'vitest';

import type { CardAnswer, CardRequest } from '../src/designer/cards.js';
import { createEventLog } from '../src/designer/events.js';
import { OFFER_APP } from '../src/designer/offer-app.js';
import { OFFER_TEMPLATE, OFFER_TEMPLATE_LINE, offerAnswered, offerTemplateTool, type OfferedTemplate } from '../src/designer/offer-template.js';
import { fitOffers } from '../src/designer/prompt.js';
import type { DesignerSession } from '../src/designer/session-store.js';
import { templatesSection } from '../src/designer/site/prompt.js';
import type { ToolContext } from '../src/designer/tool-types.js';
import { useSites } from '../src/sites/document.js';

const PIZZERIA: OfferedTemplate = { key: 'template-pizzeria', name: 'Pizzeria', version: '1.2.0', author: 'Halden Studio', line: 'A pizza place, with its menu and a contact form.' };
const session = { id: 'ds_000000000000000000000000', appKey: 'new-app' } as DesignerSession;

afterEach(() => {
  useSites(false);
});

function harness(opts: { answers?: CardAnswer[]; unnamed?: boolean; offered?: boolean; templates?: OfferedTemplate[] } = {}) {
  const asked: CardRequest[] = [];
  const answers = [...(opts.answers ?? [])];
  const ask = async (card: CardRequest): Promise<CardAnswer> => {
    asked.push(card);
    const answer = answers.shift();
    if (answer === undefined) throw new Error('nobody answered');
    return answer;
  };
  const signal = new AbortController().signal;
  const context: ToolContext = { session, turn: 1, signal, ask, handle: { turn: 1, by: { id: 'u1', label: 'owner@test' }, signal, ask, events: createEventLog({ lastSeq: 0, append: () => undefined, publish: () => undefined }) } };
  const tool = offerTemplateTool({ listTemplates: async () => opts.templates ?? [PIZZERIA], needsName: () => opts.unnamed !== false, offered: () => opts.offered === true });
  return { asked, run: (key: string) => tool.run({ key }, context) };
}

describe('offer_template', () => {
  it('asks on a card whose every word is the server’s, and a yes builds nothing', async () => {
    useSites(true);
    const { asked, run } = harness({ answers: [{ type: 'template', accept: true }] });
    const done = await run('template-pizzeria');
    expect(asked).toEqual([{ type: 'template', key: 'template-pizzeria', version: '1.2.0', name: 'Pizzeria', author: 'Halden Studio', line: 'A pizza place, with its menu and a contact form.' }]);
    expect(done).toMatchObject({ label: 'You chose Pizzeria', facts: { outcome: 'added' } });
    expect(done.isError).toBeUndefined();
    expect(done.content).toContain('Call no other tool');
  });

  it('a no sends the model on to build what was asked, and offers nothing again', async () => {
    useSites(true);
    const done = await harness({ answers: [{ type: 'template', accept: false }] }).run('template-pizzeria');
    expect(done).toMatchObject({ facts: { outcome: 'declined' } });
    expect(done.content).toContain('name_app');
  });

  it('offers nothing for a key the list does not hold, once the app is begun, once an offer was answered, or without sites', async () => {
    useSites(true);
    const unknown = harness();
    expect(await unknown.run('template-made-up')).toMatchObject({ isError: true, miss: true, label: 'No such template' });
    expect(await unknown.run('../etc')).toMatchObject({ isError: true, miss: true });
    expect(unknown.asked).toEqual([]);
    for (const opts of [{ unnamed: false }, { offered: true }]) {
      const { asked, run } = harness(opts);
      expect(await run('template-pizzeria'), JSON.stringify(opts)).toMatchObject({ isError: true });
      expect(asked).toEqual([]);
    }
    useSites(false);
    const off = harness();
    expect(await off.run('template-pizzeria')).toMatchObject({ isError: true, label: 'No template offered' });
    expect(off.asked).toEqual([]);
  });

  it('is one offer a session with offer_app: an answered offer of either kind ends both', () => {
    const answered = (name: string, isError?: boolean) => [
      { type: 'tool_call', id: 'c1', name },
      { type: 'tool_result', callId: 'c1', ...(isError === undefined ? {} : { isError }) },
    ];
    expect(offerAnswered(answered(OFFER_APP))).toBe(true);
    expect(offerAnswered(answered(OFFER_TEMPLATE))).toBe(true);
    // A refused offer (no such key) offered nothing.
    expect(offerAnswered(answered(OFFER_TEMPLATE, true))).toBe(false);
    expect(offerAnswered([{ type: 'tool_call', id: 'c1', name: 'name_app' }, { type: 'tool_result', callId: 'c1' }])).toBe(false);
  });

  it('tells the model to offer a template only where the tool is on offer, else only to name it', () => {
    expect(templatesSection([PIZZERIA], OFFER_TEMPLATE_LINE)).toContain('call offer_template with its key');
    expect(templatesSection([PIZZERIA])).not.toContain('offer_template');
    const fitted = fitOffers([], [PIZZERIA], 10_000, OFFER_TEMPLATE_LINE);
    expect(fitted.templates).toContain('template-pizzeria — Pizzeria');
    expect(fitted.templates).toContain('never both');
  });
});

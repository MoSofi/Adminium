// SPDX-License-Identifier: MIT
/** What a status page asks: no answer is chosen beforehand, the sums are exact, a send counts once, and every refusal is said. */
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@adminium/i18n/react';

import { initXWords } from '../words.js';
import type { CardLine, ClosedCard, OpenCard, StatusOpened } from './api.js';
import { addStatusWords, StatusApp } from './StatusApp.js';

const TOKEN = 'Ab_-'.repeat(8);
const text = (value: string) => ({ kind: 'text', value }) as const;
const money = (value: string) => ({ kind: 'money', value, currency: 'EUR' }) as const;
const line = (title: string, gross: string | null, tax = '0.00'): CardLine => ({ title: text(title), note: null, marks: [], pictures: [], net: null, tax: null, gross: gross === null ? null : money(gross), adds: gross === null ? null : { net: gross, tax, gross } });
const CARD: OpenCard = {
  state: 'open',
  proof: 'ref1.one',
  same: 's1',
  title: 'Please answer',
  about: null,
  version: text('2'),
  validUntil: { kind: 'day', value: '2026-12-31' },
  show: [],
  lines: [line('Front brake', '0.10', '0.01'), line('Chain', '0.20', '0.02'), line('We looked it over', null)],
  currency: 'EUR',
  taxed: true,
  before: null,
  upTo: null,
  terms: 'https://bikes.example/terms',
  button: { pay: 'Place the order: I agree to pay', free: 'Approve' },
};
const DONE: ClosedCard = {
  state: 'answered',
  title: 'Please answer',
  about: null,
  version: text('2'),
  said: { at: '2026-11-04T15:30:00.000Z', channel: 'link', gross: '0.10', tax: '0.01', currency: 'EUR', lines: [{ title: 'Front brake', chosen: true, gross: '0.10' }, { title: 'Chain', chosen: false, gross: '0.20' }] },
};
const page = (cards: (OpenCard | ClosedCard)[], more: object = {}): StatusOpened =>
  ({
    business: { name: 'Spoke & Wrench', legalName: null, email: null, privacyNotice: null, hasLogo: false },
    phone: '+49 30 123456',
    accent: 'teal',
    language: 'en-US',
    languages: ['en-US', 'de-DE'],
    zone: 'Europe/Berlin',
    status: { title: 'Your visit', steps: [], show: [], lines: null },
    asks: { cards, about: [{ ref: 'a1', label: text('Red one') }], say: ['call', 'question'] },
    ...more,
  }) as unknown as StatusOpened;

type Reply = { status: number; body?: unknown } | 'broken';
let replies: Record<string, Reply[]>;
let sent: { what: string; body: Record<string, unknown> }[];
const of = (what: string) => sent.filter((one) => one.what === what).map((one) => one.body);

async function draw(first: StatusOpened): Promise<ReturnType<typeof userEvent.setup>> {
  replies['open'] = [{ status: 200, body: first }];
  window.history.replaceState(null, '', `/x/status#${TOKEN}`);
  const i18n = await initXWords('en_US');
  await addStatusWords(i18n, 'en-US');
  render(
    <I18nProvider i18n={i18n}>
      <StatusApp lang={null} />
    </I18nProvider>,
  );
  await screen.findByRole('heading', { level: 1 });
  return userEvent.setup();
}
const pick = (user: ReturnType<typeof userEvent.setup>, name: string, answer: 'Yes' | 'No') => user.click(within(screen.getByRole('group', { name })).getByRole('radio', { name: answer }));

beforeEach(() => {
  replies = {};
  sent = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const what = url.split('/').at(-1)!;
      sent.push({ what, body: JSON.parse(String(init.body)) as Record<string, unknown> });
      const list = replies[what]!;
      const reply = list.length > 1 ? list.shift()! : list[0]!;
      if (reply === 'broken') throw new TypeError('no connection');
      return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status, headers: { 'content-type': 'application/json' } });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('answering', () => {
  it('says whose clock it is when the only time on the page is when it was answered', async () => {
    await draw(page([DONE], { zone: 'Asia/Tokyo' }));
    expect(document.body.textContent).toContain('Times are local to the business (Asia/Tokyo).');
  });

  it('chooses nothing beforehand, says what is open, adds up exactly, and sends what was read', async () => {
    const user = await draw(page([CARD]));
    expect(screen.getAllByRole('radio').every((one) => !(one as HTMLInputElement).checked)).toBe(true);
    // A line that only says something asks nothing.
    expect(within(screen.getByRole('group', { name: 'We looked it over' })).queryByRole('radio')).toBeNull();
    screen.getByText('Please say yes or no to every line.');
    screen.getByText('Valid until', { exact: false });
    expect(screen.getByRole('link', { name: 'Terms of the business' }).getAttribute('href')).toBe('https://bikes.example/terms');
    const button = screen.getByRole('button', { name: 'Place the order: I agree to pay' });
    expect(button.getAttribute('aria-disabled')).toBe('true');
    await user.click(button);
    expect(of('answer')).toEqual([]);
    expect(document.activeElement).toBe(screen.getAllByRole('radio')[0]);
    await pick(user, 'Front brake', 'Yes');
    screen.getByText('Still open: Chain');
    await pick(user, 'Chain', 'Yes');
    // 0.1 + 0.2, and not a millionth more.
    screen.getByText('€0.30');
    screen.getByText('includes €0.03 VAT');
    await pick(user, 'Chain', 'No');
    replies['answer'] = [{ status: 200, body: { ok: true, why: null, settled: true, page: page([DONE]) } }];
    await user.click(button);
    const thanks = await screen.findByRole('heading', { name: 'Thank you' });
    await waitFor(() => expect(document.activeElement).toBe(thanks));
    screen.getByText('You said yes to 1 of 2.');
    screen.getByText('You said no');
    expect(of('answer')).toEqual([{ token: TOKEN, language: 'en-US', proof: 'ref1.one', choices: [true, false], gross: '0.100000', key: expect.stringMatching(/^[\w-]{16,64}$/) }]);
  });

  it('declines everything in two presses, and calls an order that costs nothing by its free words', async () => {
    const user = await draw(page([{ ...CARD, lines: [line('Front brake', '0'), line('Chain', '5')] }]));
    await user.click(screen.getByRole('button', { name: 'Decline everything' }));
    expect(of('answer')).toEqual([]);
    screen.getByRole('button', { name: 'Decline' });
    await pick(user, 'Front brake', 'Yes');
    screen.getByRole('button', { name: 'Approve' });
    await pick(user, 'Chain', 'Yes');
    screen.getByRole('button', { name: 'Place the order: I agree to pay' });
  });

  it('sends the same press again after a broken connection, and a new one for other choices', async () => {
    const user = await draw(page([{ ...CARD, lines: [line('Front brake', '5')] }]));
    replies['answer'] = ['broken'];
    await pick(user, 'Front brake', 'Yes');
    const button = screen.getByRole('button', { name: 'Place the order: I agree to pay' });
    await user.click(button);
    await screen.findByRole('heading', { name: 'No connection' });
    await waitFor(() => expect(button.getAttribute('aria-disabled')).toBe('false'));
    expect(within(screen.getByRole('group', { name: 'Front brake' })).getByRole<HTMLInputElement>('radio', { name: 'Yes' }).checked).toBe(true);
    await user.click(button);
    await waitFor(() => expect(of('answer')).toHaveLength(2));
    await waitFor(() => expect(button.getAttribute('aria-disabled')).toBe('false'));
    await pick(user, 'Front brake', 'No');
    replies['answer'] = [{ status: 429 }];
    await user.click(screen.getByRole('button', { name: 'Decline' }));
    await screen.findByRole('heading', { name: 'Please wait a little' });
    const [one, two, three] = of('answer').map((body) => body['key']);
    expect(two).toBe(one);
    expect(three).not.toBe(one);
  });

  it('asks to call over the limit, and sends nothing', async () => {
    const user = await draw(page([{ ...CARD, upTo: '0.25' }]));
    await pick(user, 'Front brake', 'Yes');
    await pick(user, 'Chain', 'Yes');
    screen.getByText('The business asks you to call for an amount like this.');
    await user.click(screen.getByRole('button', { name: 'Place the order: I agree to pay' }));
    expect(of('answer')).toEqual([]);
    expect(screen.getAllByRole('link', { name: '+49 30 123456' })[0]!.getAttribute('href')).toBe('tel:+4930123456');
  });

  it('takes nothing off while a part of the rest is declined', async () => {
    const user = await draw(page([{ ...CARD, lines: [line('Frame', '100'), line('Both together', '-60')] }]));
    await pick(user, 'Frame', 'No');
    await pick(user, 'Both together', 'Yes');
    screen.getByText(/“Both together” is taken off only when/);
    await user.click(screen.getByRole('button', { name: 'Place the order: I agree to pay' }));
    expect(of('answer')).toEqual([]);
    await pick(user, 'Frame', 'Yes');
    screen.getByText('€40.00');
    expect(screen.getByRole('button', { name: 'Place the order: I agree to pay' }).getAttribute('aria-disabled')).toBe('false');
  });

  it.each([
    ['answered', 'This was already answered', [DONE]],
    ['expired', 'This is no longer valid', [{ ...DONE, state: 'expired', said: null }]],
    ['gone', 'There is nothing to answer any more', []],
  ] as const)('says that it is %s, and shows how it stands', async (why, title, cards) => {
    const user = await draw(page([CARD]));
    replies['answer'] = [{ status: 200, body: { ok: false, why, settled: true, page: page([...cards] as ClosedCard[]) } }];
    await user.click(screen.getByRole('button', { name: 'Decline everything' }));
    await user.click(screen.getByRole('button', { name: 'Decline' }));
    await screen.findByRole('heading', { name: title });
    expect(screen.queryAllByRole('radio')).toEqual([]);
  });

  it('says thank you together with the page as it stands after the answer', async () => {
    const step = (state: string) => ({ title: 'Your visit', steps: [{ label: state, state: 'now', at: null }], show: [], lines: null });
    const user = await draw(page([CARD], { status: step('Waiting for your answer') }));
    replies['answer'] = [{ status: 200, body: { ok: true, why: null, settled: true, page: page([DONE], { status: step('In work') }) } }];
    const torn: string[] = [];
    const watch = new MutationObserver(() => {
      if (screen.queryByRole('heading', { name: 'Thank you' }) !== null && screen.queryByText('Waiting for your answer') !== null) torn.push(document.body.textContent ?? '');
    });
    watch.observe(document.body, { subtree: true, childList: true, characterData: true });
    await user.click(screen.getByRole('button', { name: 'Decline everything' }));
    await user.click(screen.getByRole('button', { name: 'Decline' }));
    await screen.findByRole('heading', { name: 'Thank you' });
    watch.disconnect();
    screen.getByText('In work');
    expect(torn).toEqual([]);
    expect(of('open')).toHaveLength(1);
  });

  it('reads again by itself where the business is still at work on the answer, and keeps saying thank you', async () => {
    const step = (state: string) => ({ title: 'Your visit', steps: [{ label: state, state: 'now', at: null }], show: [], lines: null });
    const user = await draw(page([CARD], { status: step('Waiting for your answer') }));
    replies['answer'] = [{ status: 200, body: { ok: true, why: null, settled: false, page: page([DONE], { status: step('Waiting for your answer') }) } }];
    replies['open'] = [{ status: 200, body: page([DONE], { status: step('In work') }) }];
    await user.click(screen.getByRole('button', { name: 'Decline everything' }));
    await user.click(screen.getByRole('button', { name: 'Decline' }));
    await screen.findByRole('heading', { name: 'Thank you' });
    await screen.findByText('In work', {}, { timeout: 6_000 });
    screen.getByRole('heading', { name: 'Thank you' });
    expect(of('answer')).toHaveLength(1);
  }, 15_000);

  it('shows a newer one with what changed, and carries no choice over to it', async () => {
    const user = await draw(page([CARD]));
    const next = { ...CARD, proof: 'ref2.two', same: 's2', version: text('3'), lines: [line('Front brake', '0.15'), line('Lamp', '4')] };
    replies['answer'] = [{ status: 200, body: { ok: false, why: 'newer', settled: true, page: page([next]) } }];
    await user.click(screen.getByRole('button', { name: 'Decline everything' }));
    await user.click(screen.getByRole('button', { name: 'Decline' }));
    await screen.findByRole('heading', { name: 'There is a newer one' });
    const said = screen.getByRole('heading', { name: 'What changed' }).nextElementSibling!;
    expect([...said.children].map((one) => one.textContent)).toEqual(['Front brake: €0.15 instead of €0.10', 'New: Lamp', 'No longer on it: Chain', 'No longer on it: We looked it over']);
    expect(screen.getAllByRole<HTMLInputElement>('radio').some((one) => one.checked)).toBe(false);
  });

  it('keeps the choices in another language, and not when it changed meanwhile', async () => {
    const user = await draw(page([CARD]));
    await pick(user, 'Front brake', 'Yes');
    const inGerman = { ...CARD, proof: 'ref1.de', button: { pay: 'Auftrag zahlungspflichtig erteilen', free: 'Zustimmen' } };
    replies['open'] = [{ status: 200, body: page([inGerman], { language: 'de-DE' }) }];
    await user.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'de-DE');
    await screen.findByRole('button', { name: 'Auftrag zahlungspflichtig erteilen' });
    expect(within(screen.getByRole('group', { name: 'Front brake' })).getByRole<HTMLInputElement>('radio', { name: 'Ja' }).checked).toBe(true);
    replies['open'] = [{ status: 200, body: page([{ ...CARD, proof: 'ref1.x', same: 's9' }]) }];
    await user.selectOptions(screen.getByRole('combobox'), 'en-US');
    await screen.findByRole('heading', { name: 'Something has changed' });
    expect(screen.getAllByRole<HTMLInputElement>('radio').some((one) => one.checked)).toBe(false);
  });
});

describe('asking and paying', () => {
  it('asks for a call and sends a question without touching the choices', async () => {
    const user = await draw(page([CARD]));
    replies['say'] = [{ status: 200, body: { ok: true } }];
    await pick(user, 'Front brake', 'Yes');
    await user.click(screen.getByRole('button', { name: 'Please call me' }));
    await screen.findByText('The business knows that you want a call. You can still answer here.');
    await user.click(screen.getByRole('button', { name: 'Ask a question' }));
    screen.getByText(/This is not an answer\. Your choices are kept\./);
    await user.type(screen.getByRole('textbox', { name: 'Ask a question' }), ' How long? ');
    await user.click(screen.getByRole('button', { name: 'Send the question' }));
    await screen.findByText('Your question was sent.');
    expect(of('say')).toMatchObject([{ about: 'a1', kind: 'call' }, { about: 'a1', kind: 'question', text: 'How long?' }]);
    expect(of('say')[0]).not.toHaveProperty('text');
    expect(screen.getAllByRole<HTMLInputElement>('radio')[0]!.checked).toBe(true);
  });

  it('shows what is due, with a button only where it can be paid online, and says when it cannot', async () => {
    const user = await draw(page([], { pay: [{ ref: 'p1', label: 'R-1', due: '163', currency: 'EUR', online: true }, { ref: 'p2', label: 'R-2', due: '42', currency: 'EUR', online: false }] }));
    screen.getByText('€163.00');
    screen.getByText('€42.00');
    replies['pay'] = [{ status: 409, body: { error: 'unavailable' } }];
    await user.click(screen.getByRole('button', { name: 'Pay now' }));
    await screen.findByText(/cannot be paid online right now/);
    expect(of('pay')).toEqual([{ token: TOKEN, ref: 'p1' }]);
  });
});

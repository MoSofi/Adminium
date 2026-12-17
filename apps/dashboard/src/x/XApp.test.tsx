// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The page a stranger sees for a form or a survey, against a pretend server:
 * every question kind with its label wired, "show if" live, the summary and
 * focus after a Send, the endings, right to left, the language menu, and a
 * frame's height going only to the website the owner listed.
 */
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@adminium/i18n/react';
import { visitBannerWords } from '@adminium/legal-kit';
import type { FormDefinition } from '@adminium/add-on-contracts/forms';

import type { XPage } from './api.js';
import { HEIGHT, HELLO, READY } from './frame.js';
import { routeOf } from './route.js';
import { initXWords, languageOfTag } from './words.js';
import { applyDirection, monogram, XApp } from './XApp.js';

const BUSINESS = { name: 'Meridian', legalName: 'Meridian Workplace Ltd', email: 'hello@meridian.example', privacyNotice: 'https://www.meridian.example/privacy', hasLogo: false };

const SHOWROOM: FormDefinition = {
  v: 1,
  kind: 'form',
  languages: ['en-US'],
  defaultLanguage: 'en-US',
  title: { 'en-US': 'Book a showroom visit' },
  intro: { 'en-US': 'See the new booths.' },
  sections: [{ id: 'sfiles', title: { 'en-US': 'Your space' } }],
  questions: [
    { id: 'qname', kind: 'short', role: 'name', required: true, maxLength: 200, label: { 'en-US': 'Your name' } },
    { id: 'qemail', kind: 'short', check: 'email', role: 'email', required: true, maxLength: 200, label: { 'en-US': 'Work e-mail' } },
    { id: 'qday', kind: 'date', from: 'tomorrow', required: false, label: { 'en-US': 'Which day suits you?' } },
    { id: 'qcount', kind: 'number', min: 1, max: 20, whole: true, required: false, label: { 'en-US': 'How many of you?' } },
    {
      id: 'qsee',
      kind: 'several',
      required: false,
      label: { 'en-US': 'What would you like to see?' },
      choices: [
        { id: 'booths', label: { 'en-US': 'Acoustic booths' } },
        { id: 'seating', label: { 'en-US': 'Seating' } },
      ],
    },
    { id: 'qseats', kind: 'number', required: false, label: { 'en-US': 'Roughly how many seats?' }, showIf: { question: 'qsee', includes: 'seating' } },
    {
      id: 'qtopic',
      kind: 'one',
      required: false,
      label: { 'en-US': 'What is it for?' },
      choices: [
        { id: 'office', label: { 'en-US': 'An office' } },
        { id: 'home', label: { 'en-US': 'A home' } },
      ],
    },
    { id: 'qnote', kind: 'long', required: false, maxLength: 2000, label: { 'en-US': 'Anything else?' }, help: { 'en-US': 'A line or two is plenty.' } },
    { id: 'qfrom', kind: 'hidden', param: 'from', required: false, label: { 'en-US': 'Source' } },
    { id: 'qnews', kind: 'tick', purpose: 'newsletter', wordingVersion: 2, wordingChangedAt: '2026-10-01', confirm: true, required: false, label: { 'en-US': "Send me Meridian's newsletter." } },
    { id: 'qfiles', kind: 'file', section: 'sfiles', maxMb: 10, kinds: ['pdf', 'jpg', 'png'], many: true, required: false, label: { 'en-US': 'Drawings of your space' } },
  ],
  ending: { kind: 'words', words: { 'en-US': "We'll confirm your visit within one working day." } },
};

const SURVEY: FormDefinition = {
  v: 1,
  kind: 'survey',
  languages: ['en-US', 'ar-EG'],
  defaultLanguage: 'en-US',
  title: { 'en-US': 'How did your fit-out go?' },
  questions: [
    { id: 'qnps', kind: 'score', recommend: true, required: true, label: { 'en-US': 'How likely are you to recommend Meridian?' } },
    { id: 'qday', kind: 'stars', required: false, label: { 'en-US': 'How was the install day?' } },
    { id: 'qdiff', kind: 'long', required: false, maxLength: 2000, label: { 'en-US': 'Anything we should do differently?' } },
  ],
  ending: { kind: 'words', words: { 'en-US': 'We read every answer.' } },
};

function live(definition: FormDefinition, patch: Partial<Extract<XPage, { state: 'live' }>> = {}, anonymous = false): XPage {
  return {
    state: 'live',
    business: BUSINESS,
    accent: 'teal',
    today: '2026-11-01',
    // The forms door serves no quiz (D44): a page here is a form or a survey.
    form: { kind: definition.kind as 'form' | 'survey', language: definition.defaultLanguage, languages: definition.languages, definition, anonymous },
    ...patch,
  };
}

interface Call {
  url: string;
  method: string;
  body: unknown;
  headers: Record<string, string>;
}

let pages: Record<string, XPage | (() => XPage)>;
let answerReply: { status: number; body: unknown; headers?: Record<string, string> };
/** What the file door answers, by the file's name; a promise holds a reply back until the test lets it go. */
let fileReplies: Record<string, { status: number; body: unknown } | Promise<{ status: number; body: unknown }>>;
let calls: Call[];
/** What visit counting's answers get. */
let consentStatus = 200;
/** What `GET /x/choice` answers. */
let choiceRead: Record<string, unknown> | null = null;

function stubFetch(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init: RequestInit = {}) => {
      const url = String(input);
      const method = init.method ?? 'GET';
      calls.push({ url, method, body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined, headers: (init.headers ?? {}) as Record<string, string> });
      const path = url.split('?')[0]!;
      if (path === '/x/consent/visit') return new Response(JSON.stringify({ state: method === 'POST' ? 'yes' : 'withdrawn' }), { status: consentStatus });
      if (path === '/x/choice') {
        if (choiceRead === null) return new Response(JSON.stringify({ state: 'not-found' }), { status: 404 });
        if (method === 'GET') return new Response(JSON.stringify(choiceRead), { status: 200 });
        const body = JSON.parse(String(init.body)) as { groups?: Record<string, string>; optOut?: boolean };
        const block = Object.fromEntries(Object.entries(choiceRead).filter(([key]) => !['words', 'held', 'since', 'awaitingLegalRead', 'privacyNotice'].includes(key)));
        const said = { ...(choiceRead['said'] as Record<string, string>), ...(body.groups ?? {}) };
        return new Response(JSON.stringify({ state: 'ok', ...block, ask: [], said, optOut: body.optOut ?? choiceRead['optOut'] }), { status: consentStatus });
      }
      if (path.endsWith('/challenge')) return new Response(JSON.stringify({ id: 'eyJ2IjoxfQ~sig', salt: 'salt', difficulty: 1, expiresAt: Date.now() + 60_000 }), { status: 200 });
      if (path.endsWith('/answers') && method === 'POST') return new Response(JSON.stringify(answerReply.body), { status: answerReply.status, headers: answerReply.headers ?? {} });
      if (path.endsWith('/files') && method === 'POST') {
        const name = new URL(url, 'https://forms.example').searchParams.get('name') ?? '';
        const reply = await (fileReplies[name] ?? { status: 200, body: { id: `up-${name.replace(/\W/g, '')}-0000000000000000`, name, size: (init.body as Blob).size, kind: 'pdf' } });
        return new Response(JSON.stringify(reply.body), { status: reply.status });
      }
      const slug = path.split('/').pop()!;
      const found = pages[slug];
      const page = typeof found === 'function' ? found() : found;
      if (page === undefined) return new Response(JSON.stringify({ state: 'unavailable', business: BUSINESS, accent: 'teal' }), { status: 404 });
      return new Response(JSON.stringify(page), { status: page.state === 'unavailable' ? 404 : 200 });
    }),
  );
}

async function show(address: string, tag = 'en-US'): Promise<void> {
  const [path = '', search = ''] = address.split('?');
  const language = languageOfTag(tag);
  applyDirection(language);
  const i18n = await initXWords(language.id);
  await act(async () => {
    render(
      <I18nProvider i18n={i18n}>
        <XApp route={routeOf(path, search === '' ? '' : `?${search}`)} />
      </I18nProvider>,
    );
  });
}

beforeEach(() => {
  pages = {};
  calls = [];
  consentStatus = 200;
  choiceRead = null;
  window.localStorage.clear();
  answerReply = { status: 200, body: { state: 'sent' } };
  fileReplies = {};
  stubFetch();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute('dir');
  document.documentElement.removeAttribute('lang');
  delete document.documentElement.dataset['accent'];
});

const fileOf = (name: string, bytes: number, type = 'application/pdf') => new File([new Uint8Array(bytes)], name, { type });

describe('a file question', () => {
  async function ready() {
    pages['showroom-visit'] = live(SHOWROOM);
    const user = userEvent.setup({ applyAccept: false });
    await show('/x/forms/showroom-visit');
    await screen.findByRole('heading', { level: 1 });
    const choose = await screen.findByRole('button', { name: /Drawings of your space.*Choose files/ });
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    return { user, input, choose };
  }

  it('sends each file as it is picked, with a check of its own, and lists it with its size; refuses one too large before sending it', async () => {
    const { user, input } = await ready();
    expect(input.multiple).toBe(true);
    expect(input.accept).toBe('.pdf,application/pdf,.jpg,.jpeg,image/jpeg,.png,image/png');
    await user.upload(input, [fileOf('Records room layout.pdf', 2_200_000), fileOf('scan.pdf', 14 * 1024 * 1024 + 1)]);
    await screen.findByText('Records room layout.pdf');
    await waitFor(() => expect(screen.getByText('2.1 MB')).toBeTruthy());
    const posted = calls.filter((call) => call.url.includes('/files'));
    // Only the one that fits went to the door: as bytes, with its own check, naming its question and its name.
    expect(posted).toHaveLength(1);
    expect(posted[0]!.url).toBe('/x/forms/api/showroom-visit/files?q=qfiles&name=Records+room+layout.pdf');
    expect(posted[0]!.headers['content-type']).toBe('application/octet-stream');
    expect(posted[0]!.headers['x-adminium-proof']).toMatch(/^eyJ2IjoxfQ~sig\.[0-9a-z]+$/);
    // The one too large: a row marked, its reason under it, the remove button described by it.
    const remove = screen.getByRole('button', { name: 'Remove scan.pdf' });
    const why = document.getElementById(remove.getAttribute('aria-describedby')!)!;
    expect(why.textContent).toBe('This file is 14 MB. The limit is 10 MB.');
    expect(remove.closest('.x-file-row')!.hasAttribute('data-bad')).toBe(true);
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Records room layout.pdf added.'));
  });

  it('says why the door refused a file, and lets it be removed, focus back on the button', async () => {
    const { user, input, choose } = await ready();
    fileReplies['site.png'] = { status: 415, body: { code: 'kind' } };
    fileReplies['plan.pdf'] = { status: 429, body: { code: 'cap' } };
    await user.upload(input, [fileOf('site.png', 300, 'image/png'), fileOf('plan.pdf', 300)]);
    expect(await screen.findByText('This file type isn’t accepted. Use PDF, JPG, or PNG.')).toBeTruthy();
    expect(await screen.findByText('Too many files from here today. Try again tomorrow.')).toBeTruthy();
    // A name ending none of the kinds have: refused before it is sent.
    await user.upload(input, [fileOf('IMG_0001.heic', 300, 'image/heic')]);
    expect(screen.getAllByText('This file type isn’t accepted. Use PDF, JPG, or PNG.')).toHaveLength(2);
    expect(calls.filter((call) => call.url.includes('/files'))).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Remove site.png' }));
    expect(screen.queryByText('site.png')).toBeNull();
    expect(document.activeElement).toBe(choose);
    expect(screen.getByRole('status').textContent).toBe('site.png removed.');
  });

  it('says in words that a malware check flagged a file, and keeps it out of the answer', async () => {
    const { user, input } = await ready();
    fileReplies['invoice-scan.pdf'] = { status: 422, body: { code: 'found' } };
    await user.upload(input, [fileOf('invoice-scan.pdf', 2048)]);
    await screen.findByText('This file was not kept: a malware check flagged it. Send a different file.');
    expect(screen.queryByText('This file could not be sent. Try again.')).toBeNull();
  });

  it('sends the answer naming the files taken, after waiting for one still on its way', async () => {
    const { user, input } = await ready();
    let letGo!: (reply: { status: number; body: unknown }) => void;
    fileReplies['late.pdf'] = new Promise((resolve) => (letGo = resolve));
    fileReplies['refused.pdf'] = { status: 507, body: { code: 'quota' } };
    await user.upload(input, [fileOf('first.pdf', 100), fileOf('refused.pdf', 100), fileOf('late.pdf', 100)]);
    await screen.findByText('Files can’t be taken right now. Try again later.');
    await user.type(screen.getByLabelText(/Your name/), 'Marta Kovac');
    await user.type(screen.getByLabelText(/Work e-mail/), 'marta@cobaltlegal.example');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    // Nothing is sent while a file is on its way.
    expect(calls.some((call) => call.url.endsWith('/answers'))).toBe(false);
    letGo({ status: 200, body: { id: 'up-late-00000000000000000', name: 'late.pdf', size: 100, kind: 'pdf' } });
    const sent = await waitFor(() => {
      const found = calls.find((call) => call.url.endsWith('/answers'));
      if (found === undefined) throw new Error('not sent yet');
      return found;
    });
    expect((sent.body as { values: Record<string, unknown> }).values['qfiles']).toEqual(['up-firstpdf-0000000000000000', 'up-late-00000000000000000']);
    await screen.findByRole('heading', { level: 1, name: 'Thanks, Marta.' });
  });

  it('takes one file where the question takes one: a new pick takes the place of the old', async () => {
    const one: FormDefinition = { ...SHOWROOM, questions: SHOWROOM.questions.map((q) => (q.kind === 'file' ? { ...q, many: false, kinds: ['text'] } : q)) };
    pages['showroom-visit'] = live(one);
    const user = userEvent.setup({ applyAccept: false });
    await show('/x/forms/showroom-visit');
    await screen.findByRole('heading', { level: 1 });
    expect(await screen.findByRole('button', { name: /Drawings of your space.*Choose a file/ })).toBeTruthy();
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    expect(input.multiple).toBe(false);
    await user.upload(input, fileOf('a.txt', 10, 'text/plain'));
    await screen.findByText('a.txt');
    await user.upload(input, fileOf('b.txt', 10, 'text/plain'));
    await screen.findByText('b.txt');
    expect(screen.queryByText('a.txt')).toBeNull();
  });
});

describe('a form a stranger fills', () => {
  it('draws every kind of question with its label wired, and never a hidden field', async () => {
    pages['showroom-visit'] = live(SHOWROOM);
    await show('/x/forms/showroom-visit');
    expect(await screen.findByRole('heading', { level: 1, name: 'Book a showroom visit' })).toBeTruthy();
    expect(screen.getByLabelText(/Your name/)).toHaveProperty('type', 'text');
    expect(screen.getByLabelText(/Work e-mail/)).toHaveProperty('type', 'email');
    const day = screen.getByLabelText(/Which day suits you/) as HTMLInputElement;
    expect(day.type).toBe('date');
    // From tomorrow, counted in the business's days.
    expect(day.min).toBe('2026-11-02');
    expect(screen.getByLabelText(/How many of you/).getAttribute('dir')).toBe('ltr');
    const see = screen.getByRole('group', { name: /What would you like to see/ });
    expect(within(see).getAllByRole('checkbox')).toHaveLength(2);
    expect(within(screen.getByRole('group', { name: /What is it for/ })).getAllByRole('radio')).toHaveLength(2);
    const note = screen.getByLabelText(/Anything else/);
    expect(note.getAttribute('aria-describedby')).toBe(screen.getByText('A line or two is plenty.').id);
    expect(screen.getByRole('checkbox', { name: "Send me Meridian's newsletter." })).toHaveProperty('checked', false);
    // The file control is drawn, named with its question, and described by its hint.
    // Loaded when the form has a file question.
    const choose = await screen.findByRole('button', { name: /Drawings of your space.*Choose files/ });
    expect(choose).toHaveProperty('disabled', false);
    expect(screen.getByText('PDF, JPG, or PNG, up to 10 MB')).toBeTruthy();
    expect(document.getElementById(choose.getAttribute('aria-describedby')!.split(' ')[0]!)!.textContent).toBe('PDF, JPG, or PNG, up to 10 MB');
    expect(screen.getByRole('heading', { level: 2, name: 'Your space' })).toBeTruthy();
    expect(screen.queryByText('Source')).toBeNull();
    // Required and Optional beside each label; the tick has neither.
    expect(screen.getAllByText('Required')).toHaveLength(2);
    // The business, never the software.
    expect(document.body.textContent).not.toMatch(/adminium/i);
    expect(document.title).toBe('Meridian');
    expect(document.documentElement.dataset['accent']).toBe('teal');
    expect(screen.getByText('Meridian Workplace Ltd')).toBeTruthy();
  });

  it('shows a question when its "show if" holds, and sends nothing of one that is not shown', async () => {
    pages['showroom-visit'] = live(SHOWROOM);
    const user = userEvent.setup();
    await show('/x/forms/showroom-visit?from=flyer&utm=x');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByLabelText(/Roughly how many seats/)).toBeNull();
    await user.click(screen.getByRole('checkbox', { name: 'Seating' }));
    const seats = screen.getByLabelText(/Roughly how many seats/);
    await user.type(seats, '40');
    await user.click(screen.getByRole('checkbox', { name: 'Seating' }));
    expect(screen.queryByLabelText(/Roughly how many seats/)).toBeNull();
    await user.type(screen.getByLabelText(/Your name/), 'Marta Kovac');
    await user.type(screen.getByLabelText(/Work e-mail/), 'marta@cobaltlegal.example');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    const sent = await waitFor(() => calls.find((call) => call.method === 'POST')!);
    expect(sent.body).toEqual({ language: 'en-US', values: { qname: 'Marta Kovac', qemail: 'marta@cobaltlegal.example' }, query: { from: 'flyer' }, website: '' });
    expect(sent.headers['x-adminium-proof']).toMatch(/^eyJ2IjoxfQ~sig\.[0-9a-z]+$/);
  });

  it('marks what to fix after Send, says so over the button, and moves focus to the first one', async () => {
    pages['showroom-visit'] = live(SHOWROOM);
    const user = userEvent.setup();
    await show('/x/forms/showroom-visit');
    await screen.findByRole('heading', { level: 1 });
    await user.type(screen.getByLabelText(/Work e-mail/), 'not-an-address');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    const name = screen.getByLabelText(/Your name/);
    await waitFor(() => expect(document.activeElement).toBe(name));
    expect(screen.getAllByText('Check the answers marked below.').length).toBeGreaterThan(0);
    expect(name.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(name.getAttribute('aria-describedby')!)!.textContent).toBe('Enter your name');
    expect(screen.getByText('Enter an e-mail address like name@company.com')).toBeTruthy();
    // Nothing went to the server.
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
    // Fixed as it is typed.
    await user.type(name, 'Marta');
    expect(name.getAttribute('aria-invalid')).toBeNull();
  });

  it('sends, then says thanks by first name, the owner’s ending, and the e-mail step only when the tick was ticked', async () => {
    pages['showroom-visit'] = live(SHOWROOM);
    const user = userEvent.setup();
    await show('/x/forms/showroom-visit');
    await screen.findByRole('heading', { level: 1 });
    await user.type(screen.getByLabelText(/Your name/), 'Marta Kovac');
    await user.type(screen.getByLabelText(/Work e-mail/), 'marta@cobaltlegal.example');
    await user.click(screen.getByRole('checkbox', { name: "Send me Meridian's newsletter." }));
    await user.click(screen.getByRole('button', { name: 'Send' }));
    const heading = await screen.findByRole('heading', { level: 1, name: 'Thanks, Marta.' });
    await waitFor(() => expect(document.activeElement).toBe(heading));
    expect(screen.getByText("We'll confirm your visit within one working day.")).toBeTruthy();
    expect(screen.getByText('One more step for the newsletter: check your e-mail and press Confirm.')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Thanks, Marta.');
  });

  it('draws the app\'s boxes for texts unticked under the questions, sends the ones ticked, and nothing when none is', async () => {
    const boxed = live(SHOWROOM);
    if (boxed.state === 'live') {
      boxed.form.textBoxes = [
        { class: 'service', label: 'Text me about my visit.', version: 2 },
        { class: 'marketing', label: 'Text me offers now and then.', version: 1 },
      ];
    }
    pages['showroom-visit'] = boxed;
    const user = userEvent.setup();
    await show('/x/forms/showroom-visit');
    await screen.findByRole('heading', { level: 1 });
    const service = screen.getByRole('checkbox', { name: 'Text me about my visit.' }) as HTMLInputElement;
    const offers = screen.getByRole('checkbox', { name: 'Text me offers now and then.' }) as HTMLInputElement;
    expect([service.checked, offers.checked]).toEqual([false, false]);
    await user.type(screen.getByLabelText(/Your name/), 'Marta');
    await user.type(screen.getByLabelText(/Work e-mail/), 'marta@cobaltlegal.example');
    await user.click(service);
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByRole('heading', { level: 1, name: 'Thanks, Marta.' });
    expect((calls.find((call) => call.url.endsWith('/answers'))!.body as { texts?: string[] }).texts).toEqual(['service']);
  });

  it('never says the e-mail step when the box was left empty', async () => {
    pages['showroom-visit'] = live(SHOWROOM);
    const user = userEvent.setup();
    await show('/x/forms/showroom-visit');
    await screen.findByRole('heading', { level: 1 });
    await user.type(screen.getByLabelText(/Your name/), 'Marta');
    await user.type(screen.getByLabelText(/Work e-mail/), 'marta@cobaltlegal.example');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByRole('heading', { level: 1, name: 'Thanks, Marta.' });
    expect(screen.queryByText(/check your e-mail/)).toBeNull();
    // No box for texts drawn, none sent.
    expect((calls.find((call) => call.url.endsWith('/answers'))!.body as { texts?: string[] }).texts).toBeUndefined();
  });

  it('keeps the answers and says when to try again after too many sends', async () => {
    pages['showroom-visit'] = live(SHOWROOM);
    answerReply = { status: 429, body: { state: 'too-many', retryAfter: 600 } };
    const user = userEvent.setup();
    await show('/x/forms/showroom-visit');
    await screen.findByRole('heading', { level: 1 });
    await user.type(screen.getByLabelText(/Your name/), 'Marta');
    await user.type(screen.getByLabelText(/Work e-mail/), 'marta@cobaltlegal.example');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Too many sends from here. Please try again in 10 minutes, or write to hello@meridian.example.');
    expect(screen.getByLabelText(/Your name/)).toHaveProperty('value', 'Marta');
  });

  it('marks what the server refused, and moves focus there', async () => {
    pages['showroom-visit'] = live(SHOWROOM);
    answerReply = { status: 400, body: { state: 'refused', errors: { qemail: 'email' } } };
    const user = userEvent.setup();
    await show('/x/forms/showroom-visit');
    await screen.findByRole('heading', { level: 1 });
    await user.type(screen.getByLabelText(/Your name/), 'Marta');
    await user.type(screen.getByLabelText(/Work e-mail/), 'marta@cobaltlegal.example');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    const email = screen.getByLabelText(/Work e-mail/);
    await waitFor(() => expect(document.activeElement).toBe(email));
    expect(email.getAttribute('aria-invalid')).toBe('true');
  });

  it('a closed form says so with the business’s address; one that is not there says it is not available', async () => {
    pages['old-offer'] = { state: 'closed', business: BUSINESS, accent: 'teal' };
    await show('/x/forms/old-offer');
    expect(await screen.findByRole('heading', { level: 1, name: 'This form is closed.' })).toBeTruthy();
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'hello@meridian.example' })).toBeTruthy();
    cleanup();
    await show('/x/forms/no-such-form');
    expect(await screen.findByRole('heading', { level: 1, name: 'This page isn’t available.' })).toBeTruthy();
    // Focus is never moved on load.
    expect(document.activeElement).toBe(document.body);
  });

  it('a survey link answered already, or one that does not work, says so in a neutral card', async () => {
    pages['fit-out'] = { state: 'already', business: BUSINESS, accent: 'teal' };
    await show('/x/forms/fit-out?t=abcdef');
    expect(await screen.findByRole('heading', { level: 1, name: 'You’ve already answered this survey. Thank you.' })).toBeTruthy();
    cleanup();
    pages['fit-out'] = { state: 'dead', business: BUSINESS, accent: 'teal' };
    await show('/x/forms/fit-out?t=abcdef');
    expect(await screen.findByRole('heading', { level: 1, name: 'This link doesn’t work.' })).toBeTruthy();
    expect(screen.getByText('Write to hello@meridian.example.')).toBeTruthy();
    // Focus is never moved on load.
    expect(document.activeElement).toBe(document.body);
  });
});

describe('a named survey', () => {
  const TOKEN = 'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTT01';

  it('carries its link’s token on every call; says what it is about, and thanks the invitee by name', async () => {
    pages['fit-out'] = live(SURVEY, { invitation: { firstName: 'Marta', about: 'Records-room fit-out at Cobalt Legal' } });
    const user = userEvent.setup();
    await show(`/x/forms/fit-out?t=${TOKEN}`);
    expect(await screen.findByText('About Records-room fit-out at Cobalt Legal.')).toBeTruthy();
    expect(calls[0]!.url).toContain(`t=${TOKEN}`);
    await user.click(within(screen.getByRole('radiogroup', { name: /recommend/ })).getAllByRole('radio')[9]!);
    await user.click(screen.getByRole('button', { name: 'Send answers' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Thank you, Marta.' })).toBeTruthy();
    expect(calls.find((call) => call.url.includes('/challenge'))!.url).toBe(`/x/forms/api/fit-out/challenge?t=${TOKEN}`);
    expect((calls.find((call) => call.url.endsWith('/answers'))!.body as { t?: string }).t).toBe(TOKEN);
  });

  it('a file picked on it goes to the file door with the token, its check too', async () => {
    const withPhoto = { ...SURVEY, questions: [...SURVEY.questions, { id: 'qphoto', kind: 'file', maxMb: 5, kinds: ['png'], label: { 'en-US': 'A photo of the room' } }] } as FormDefinition;
    pages['fit-out'] = live(withPhoto, { invitation: { firstName: 'Marta', about: null } });
    const user = userEvent.setup({ applyAccept: false });
    await show(`/x/forms/fit-out?t=${TOKEN}`);
    await screen.findByRole('radiogroup', { name: /recommend/ });
    await user.upload(document.querySelector<HTMLInputElement>('input[type="file"]')!, [fileOf('room.png', 300, 'image/png')]);
    await waitFor(() => expect(calls.some((call) => call.url.includes('/files'))).toBe(true));
    const posted = calls.find((call) => call.url.includes('/files'))!;
    expect(new URL(posted.url, 'https://forms.example').searchParams.get('t')).toBe(TOKEN);
    expect(calls.filter((call) => call.url.includes('/challenge')).every((call) => call.url.endsWith(`?t=${TOKEN}`))).toBe(true);
  });

  it('a send the door says was answered already ends on that card', async () => {
    pages['fit-out'] = live(SURVEY, { invitation: { firstName: 'Marta', about: null } });
    answerReply = { status: 409, body: { state: 'already' } };
    const user = userEvent.setup();
    await show(`/x/forms/fit-out?t=${TOKEN}`);
    await user.click(within(await screen.findByRole('radiogroup', { name: /recommend/ })).getAllByRole('radio')[3]!);
    await user.click(screen.getByRole('button', { name: 'Send answers' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'You’ve already answered this survey. Thank you.' })).toBeTruthy();
  });
});

describe('a survey', () => {
  it('draws the score as a radio group with one tab stop, moved by the arrows, Home and End, and its ends in its description', async () => {
    pages['fit-out'] = live(SURVEY, {}, true);
    const user = userEvent.setup();
    await show('/x/forms/fit-out');
    const group = await screen.findByRole('radiogroup', { name: /How likely are you to recommend Meridian/ });
    const chips = within(group).getAllByRole('radio');
    expect(chips).toHaveLength(11);
    expect(chips.filter((chip) => chip.tabIndex === 0)).toHaveLength(1);
    expect(document.getElementById(group.getAttribute('aria-describedby')!.split(' ')[0]!)!.textContent).toBe('0 is not likely, 10 is very likely.');
    await user.click(chips[7]!);
    expect(chips[7]!.getAttribute('aria-checked')).toBe('true');
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(chips[8]);
    expect(chips[8]!.getAttribute('aria-checked')).toBe('true');
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(chips[10]);
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(chips[0]);
    expect(screen.getByText('Your answers are not linked to your name.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send answers' })).toBeTruthy();
  });

  it('draws five star buttons, 44 by 44, each named, with the pick said beside them', async () => {
    pages['fit-out'] = live(SURVEY);
    const user = userEvent.setup();
    await show('/x/forms/fit-out');
    const stars = within(await screen.findByRole('radiogroup', { name: /How was the install day/ })).getAllByRole('radio');
    expect(stars.map((star) => star.getAttribute('aria-label'))).toEqual(['1 star', '2 stars', '3 stars', '4 stars', '5 stars']);
    expect(stars.every((star) => star.classList.contains('x-star'))).toBe(true);
    await user.click(stars[2]!);
    expect(screen.getByText('3 of 5')).toBeTruthy();
  });

  it('thanks an anonymous survey by no name', async () => {
    pages['fit-out'] = live(SURVEY, {}, true);
    const user = userEvent.setup();
    await show('/x/forms/fit-out');
    await user.click(within(await screen.findByRole('radiogroup', { name: /recommend/ })).getAllByRole('radio')[9]!);
    await user.click(screen.getByRole('button', { name: 'Send answers' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Thank you.' })).toBeTruthy();
    expect(screen.getByText('Your answers help us.')).toBeTruthy();
    expect(screen.getByText('We read every answer.')).toBeTruthy();
  });

  it('right to left in Arabic: the page’s direction, its words, and the arrows flipped', async () => {
    pages['fit-out'] = live({ ...SURVEY, defaultLanguage: 'ar-EG', title: { 'ar-EG': 'كيف كان تجهيز مكتبك؟' }, questions: SURVEY.questions.map((q) => ({ ...q, label: { 'ar-EG': `${q.label['en-US']!} (AR)` } })) as FormDefinition['questions'], ending: { kind: 'words', words: { 'ar-EG': 'شكرًا' } } });
    const user = userEvent.setup();
    await show('/x/forms/fit-out', 'ar-EG');
    const group = await screen.findByRole('radiogroup', { name: /recommend/ });
    expect(document.documentElement.dir).toBe('rtl');
    expect(screen.getByRole('button', { name: 'إرسال الإجابات' })).toBeTruthy();
    const chips = within(group).getAllByRole('radio');
    await user.click(chips[5]!);
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(chips[6]);
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(chips[5]);
  });
});

describe('the language menu', () => {
  it('lists the form’s languages, each in itself, ticked, and moves by keys', async () => {
    pages['fit-out'] = () => live(SURVEY);
    const user = userEvent.setup();
    await show('/x/forms/fit-out');
    await screen.findByRole('radiogroup', { name: /recommend/ });
    const button = screen.getByRole('button', { name: 'Language: English' });
    expect(button.getAttribute('aria-haspopup')).toBe('menu');
    await user.click(button);
    const items = within(screen.getByRole('menu', { name: 'Language' })).getAllByRole('menuitemradio');
    expect(items.map((item) => [item.textContent, item.getAttribute('lang'), item.getAttribute('dir')])).toEqual([
      ['English', 'en-US', 'ltr'],
      ['العربية', 'ar-EG', 'rtl'],
    ]);
    expect(document.activeElement).toBe(items[0]);
    expect(items[0]!.getAttribute('aria-checked')).toBe('true');
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(items[1]);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('a form in one language has no menu', async () => {
    pages['showroom-visit'] = live(SHOWROOM);
    await show('/x/forms/showroom-visit');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: /Language/ })).toBeNull();
  });
});

describe('in a website’s frame', () => {
  it('draws no header, footer or menu, and sends its height only to the website that said hello from its parent', async () => {
    pages['showroom-visit'] = live(SHOWROOM, { frameOrigins: ['https://shop.example'] });
    const posted: { message: unknown; origin: string }[] = [];
    const parent = { postMessage: (message: unknown, origin: string) => posted.push({ message, origin }) };
    vi.spyOn(window, 'parent', 'get').mockReturnValue(parent as unknown as Window);
    // A page with a height from the start: nothing of it goes anywhere before a listed website says hello.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ height: 640 } as DOMRect);
    await show('/x/forms/showroom-visit?frame=1');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('banner')).toBeNull();
    expect(screen.queryByRole('contentinfo')).toBeNull();
    // Typed into before any hello: the page changes, and still nothing of it goes anywhere.
    await userEvent.setup().type(screen.getByLabelText(/Your name/), 'M');
    // Ready, with nothing in it, to any parent.
    expect(posted).toEqual([{ message: { type: READY }, origin: '*' }]);
    // A hello from another website, and one from another window, are not taken.
    await act(async () => {
      window.dispatchEvent(new MessageEvent('message', { data: { type: HELLO }, origin: 'https://evil.example', source: parent as unknown as Window }));
      window.dispatchEvent(new MessageEvent('message', { data: { type: HELLO }, origin: 'https://shop.example', source: window }));
    });
    expect(posted.filter((one) => (one.message as { type: string }).type === HEIGHT)).toEqual([]);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ height: 812 } as DOMRect);
    await act(async () => {
      window.dispatchEvent(new MessageEvent('message', { data: { type: HELLO }, origin: 'https://shop.example', source: parent as unknown as Window }));
    });
    expect(posted.at(-1)).toEqual({ message: { type: HEIGHT, h: 812 }, origin: 'https://shop.example' });
    // An error shown changes the height: sent again, to the same origin only.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ height: 900 } as DOMRect);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(posted.at(-1)).toEqual({ message: { type: HEIGHT, h: 900 }, origin: 'https://shop.example' }));
    expect(new Set(posted.filter((one) => (one.message as { type: string }).type === HEIGHT).map((one) => one.origin))).toEqual(new Set(['https://shop.example']));
  });
});

describe('the business’s initial', () => {
  it('is the first mark of its first two words', () => {
    expect(monogram('Meridian Workplace Ltd')).toBe('MW');
    expect(monogram('  ')).toBe('');
  });
});

describe('the preview of a draft', () => {
  it('reads its address: only `preview=1` is a preview', () => {
    expect(routeOf('/x/forms/spring-draft', '?preview=1')).toMatchObject({ kind: 'form', slug: 'spring-draft', preview: true });
    expect(routeOf('/x/forms/spring-draft', '?preview=yes')).not.toHaveProperty('preview');
    expect(routeOf('/x/forms/spring-draft', '')).not.toHaveProperty('preview');
    // A live chat's window: its add-on, in the website's frame or previewed; never its API.
    expect(routeOf('/x/chat/live-chat', '?frame=1&lang=de-DE')).toEqual({ kind: 'chat', addOn: 'live-chat', frame: true, lang: 'de-DE' });
    expect(routeOf('/x/chat/live-chat', '?preview=1')).toMatchObject({ kind: 'chat', addOn: 'live-chat', preview: true });
    expect(routeOf('/x/chat/api', '').kind).toBe('none');
    expect(routeOf('/x/chat/live-chat/more', '').kind).toBe('none');
  });

  it('asks for the draft with the staff member\'s own session, a stranger\'s own page with this host\'s cookies, and a frame with none', async () => {
    pages['spring-draft'] = live(SHOWROOM, { preview: true, skipped: [] } as never);
    await show('/x/forms/spring-draft?preview=1');
    await screen.findByRole('heading', { level: 1 });
    const fetched = vi.mocked(fetch).mock.calls;
    expect(String(fetched[0]![0])).toContain('/x/forms/api/spring-draft?');
    expect(new URL(String(fetched[0]![0]), 'https://forms.example').searchParams.get('preview')).toBe('1');
    expect(fetched[0]![1]?.credentials).toBe('same-origin');
    cleanup();
    calls = [];
    vi.mocked(fetch).mockClear();
    pages['showroom-visit'] = live(SHOWROOM);
    await show('/x/forms/showroom-visit');
    await screen.findByRole('heading', { level: 1 });
    // The install's own page: its cookies go (a visitor who said yes to "Per visitor" is seen by them).
    expect(vi.mocked(fetch).mock.calls[0]![1]?.credentials).toBe('same-origin');
    expect(new URL(String(vi.mocked(fetch).mock.calls[0]![0]), 'https://forms.example').searchParams.has('preview')).toBe(false);
    cleanup();
    calls = [];
    vi.mocked(fetch).mockClear();
    // In a website's frame: never a cookie.
    await show('/x/forms/showroom-visit?frame=1');
    await screen.findByRole('heading', { level: 1 });
    expect(vi.mocked(fetch).mock.calls[0]![1]?.credentials).toBe('omit');
  });

  it('draws the whole form with Send off and says nothing is sent; Send sends nothing, and a file is never uploaded', async () => {
    pages['spring-draft'] = live(SHOWROOM, { preview: true, skipped: [] } as never);
    const user = userEvent.setup({ applyAccept: false });
    await show('/x/forms/spring-draft?preview=1');
    await screen.findByRole('heading', { level: 1 });
    const send = screen.getByRole('button', { name: 'Send' });
    expect(send.getAttribute('aria-disabled')).toBe('true');
    const note = document.getElementById(send.getAttribute('aria-describedby')!)!;
    expect(note.textContent).toBe('Nothing is sent from here.');
    await user.type(screen.getByLabelText(/Your name/), 'Marta');
    await user.type(screen.getByLabelText(/Work e-mail/), 'marta@meridian.example');
    await user.click(send);
    await user.upload(document.querySelector<HTMLInputElement>('input[type="file"]')!, fileOf('plan.pdf', 2_000));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(calls.filter((call) => call.method === 'POST' || call.url.includes('/challenge'))).toEqual([]);
    expect(screen.queryByText('plan.pdf')).toBeNull();
  });

  it('is said in every language of the page', async () => {
    pages['spring-draft'] = live({ ...SURVEY, languages: ['ar-EG'], defaultLanguage: 'ar-EG', title: { 'ar-EG': 'كيف كان؟' }, questions: [{ ...SURVEY.questions[0]!, label: { 'ar-EG': 'قيّم' } }], ending: { kind: 'words', words: { 'ar-EG': 'شكرًا' } } } as FormDefinition, { preview: true, skipped: [] } as never);
    await show('/x/forms/spring-draft?preview=1', 'ar-EG');
    expect(await screen.findByText('لا يُرسَل أي شيء من هنا.')).toBeDefined();
  });
});

describe('visit counting', () => {
  const WORDS = visitBannerWords('en-US');
  const READ = { ask: ['measure', 'remember'], groups: ['measure', 'remember'], said: {}, optOut: false, gpc: false, footer: true, notice: false, decisions: { views: 'count', measure: 'ask' }, held: false, since: {}, awaitingLegalRead: false, words: WORDS, privacyNotice: 'https://www.meridian.example/privacy-notice' };
  const choiceCalls = () => calls.filter((call) => call.url.startsWith('/x/choice'));

  it('draws nothing where the read has nothing to draw, while its words wait for a legal read, in a frame, or in a preview', async () => {
    pages['showroom-visit'] = live(SHOWROOM);
    choiceRead = { ...READ, ask: [], groups: [], footer: false };
    await show('/x/forms/showroom-visit');
    await waitFor(() => expect(choiceCalls()).toHaveLength(1));
    expect(choiceCalls()[0]!.url).toBe('/x/choice?door=forms&language=en-US');
    expect(screen.queryByRole('region')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Visit counting' })).toBeNull();
    cleanup();
    calls = [];
    choiceRead = { ...READ, words: undefined, awaitingLegalRead: true };
    await show('/x/forms/showroom-visit');
    await waitFor(() => expect(choiceCalls()).toHaveLength(1));
    expect(screen.queryByRole('region')).toBeNull();
    cleanup();
    calls = [];
    choiceRead = READ;
    await show('/x/forms/showroom-visit?frame=1');
    await screen.findByRole('heading', { level: 1 });
    expect(choiceCalls()).toEqual([]);
  });

  it('asks with three buttons the same, names what a yes allows, links the notice, and stores nothing before an answer', async () => {
    pages['showroom-visit'] = live(SHOWROOM);
    choiceRead = READ;
    await show('/x/forms/showroom-visit');
    const region = await screen.findByRole('region', { name: WORDS.title });
    expect(region.textContent).toContain(`${WORDS.lead} With your yes, we also: measure the site with a small script and remember you between visits.`);
    const buttons = [WORDS.acceptAll, WORDS.rejectAll, WORDS.choose].map((name) => within(region).getByRole('button', { name }));
    expect(new Set(buttons.map((button) => button.className)).size).toBe(1);
    expect(within(region).getByRole('link', { name: 'Privacy notice' }).getAttribute('href')).toBe('https://www.meridian.example/privacy-notice');
    expect(document.activeElement).toBe(document.body);
    expect(window.localStorage.length).toBe(0);
    expect(choiceCalls().filter((call) => call.method === 'POST')).toEqual([]);
  });

  it('Reject all says no to every group asked about here, and says it was saved', async () => {
    pages['showroom-visit'] = live(SHOWROOM);
    choiceRead = READ;
    await show('/x/forms/showroom-visit');
    await userEvent.click(within(await screen.findByRole('region', { name: WORDS.title })).getByRole('button', { name: WORDS.rejectAll }));
    expect(await screen.findByText(WORDS.saved)).toBeDefined();
    const sent = choiceCalls().filter((call) => call.method === 'POST');
    expect(sent.map((call) => call.body)).toEqual([{ door: 'forms', groups: { measure: 'no', remember: 'no' }, language: 'en-US' }]);
    expect(screen.queryByRole('region', { name: WORDS.title })).toBeNull();
    // An answer is held now: Visit counting stays at the foot of the page.
    expect(screen.getByRole('button', { name: WORDS.footerLink })).toBeDefined();
  });

  it('Choose opens the sheet with nothing on; Save choices sends each group as set', async () => {
    pages['showroom-visit'] = live(SHOWROOM);
    choiceRead = READ;
    await show('/x/forms/showroom-visit');
    await userEvent.click(within(await screen.findByRole('region', { name: WORDS.title })).getByRole('button', { name: WORDS.choose }));
    const sheet = screen.getByRole('dialog', { name: WORDS.sheetTitle });
    await waitFor(() => expect(document.activeElement).toBe(within(sheet).getByRole('heading', { name: WORDS.sheetTitle })));
    const switches = within(sheet).getAllByRole('switch');
    expect(switches.map((one) => [one.getAttribute('aria-checked'), one.getAttribute('aria-labelledby') !== null])).toEqual([
      ['false', true],
      ['false', true],
    ]);
    await userEvent.click(within(sheet).getByRole('switch', { name: WORDS.groups.measure.name }));
    await userEvent.click(within(sheet).getByRole('button', { name: WORDS.save }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(choiceCalls().filter((call) => call.method === 'POST').map((call) => call.body)).toEqual([{ door: 'forms', groups: { measure: 'yes', remember: 'no' }, language: 'en-US' }]);
  });

  it('where an answer is held: Visit counting opens the panel, which stops measuring and deletes the history', async () => {
    pages['showroom-visit'] = live(SHOWROOM);
    const at = Date.UTC(2026, 11, 8, 12);
    choiceRead = { ...READ, ask: [], footer: false, held: true, said: { measure: 'yes', remember: 'no' }, since: { measure: at } };
    await show('/x/forms/showroom-visit');
    const link = await screen.findByRole('button', { name: WORDS.footerLink });
    await userEvent.click(link);
    const panel = screen.getByRole('dialog', { name: WORDS.footerLink });
    expect(within(panel).getByText('Yes, since Dec 8')).toBeDefined();
    expect(within(panel).getByText(WORDS.no)).toBeDefined();
    const optOut = within(panel).getByRole('button', { name: WORDS.optOut });
    expect(optOut.getAttribute('aria-pressed')).toBe('false');
    await userEvent.click(optOut);
    await waitFor(() => expect(optOut.getAttribute('aria-pressed')).toBe('true'));
    expect(await screen.findByText(WORDS.optedOut)).toBeDefined();
    expect(choiceCalls().filter((call) => call.method === 'POST').map((call) => call.body)).toEqual([{ door: 'forms', optOut: true, language: 'en-US' }]);
    await userEvent.click(within(panel).getByRole('button', { name: WORDS.deleteHistory }));
    expect(await screen.findByText(WORDS.deleted)).toBeDefined();
    expect(calls.filter((call) => call.url === '/x/consent/visit').map((call) => call.method)).toEqual(['DELETE']);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(link);
  });

  it('where a measure only tells: the line with How and Say no, which says no to it', async () => {
    pages['showroom-visit'] = live(SHOWROOM);
    choiceRead = { ...READ, ask: [], groups: ['measure'], notice: true };
    await show('/x/forms/showroom-visit');
    const line = await screen.findByText(WORDS.noticeLine, { exact: false });
    expect(within(line).getByRole('link', { name: WORDS.how }).getAttribute('href')).toBe('https://www.meridian.example/privacy-notice');
    await userEvent.click(within(line).getByRole('button', { name: WORDS.sayNo }));
    await waitFor(() => expect(choiceCalls().filter((call) => call.method === 'POST').map((call) => call.body)).toEqual([{ door: 'forms', groups: { measure: 'no' }, language: 'en-US' }]));
  });

  it('says so when an answer could not be saved, and keeps asking', async () => {
    pages['showroom-visit'] = live(SHOWROOM);
    choiceRead = READ;
    consentStatus = 500;
    await show('/x/forms/showroom-visit');
    await userEvent.click(within(await screen.findByRole('region', { name: WORDS.title })).getByRole('button', { name: WORDS.acceptAll }));
    expect((await screen.findByRole('alert')).textContent).toBe(WORDS.failed);
    expect(screen.getByRole('region', { name: WORDS.title })).toBeDefined();
  });

  it('asks in the page\'s language, right to left in Arabic', async () => {
    const arabic = visitBannerWords('ar-EG');
    pages['showroom-visit'] = live({ ...SURVEY, defaultLanguage: 'ar-EG', title: { 'ar-EG': 'كيف كان تجهيز مكتبك؟' }, questions: SURVEY.questions.map((q) => ({ ...q, label: { 'ar-EG': `${q.label['en-US']!} (AR)` } })) as FormDefinition['questions'], ending: { kind: 'words', words: { 'ar-EG': 'شكرًا' } } });
    choiceRead = { ...READ, words: arabic };
    await show('/x/forms/showroom-visit', 'ar-EG');
    const region = await screen.findByRole('region', { name: arabic.title });
    expect(choiceCalls()[0]!.url).toBe('/x/choice?door=forms&language=ar-EG');
    const band = region.closest('[lang]')!;
    expect([band.getAttribute('lang'), band.getAttribute('dir')]).toEqual(['ar-EG', 'rtl']);
    expect(within(region).getByRole('button', { name: arabic.rejectAll })).toBeDefined();
  });
});


describe('a form in a language this server added', () => {
  it("draws the form in it, with the words people changed, the rest in English, and the server's languages in the menu", async () => {
    const swahili = (en: string) => ({ 'en-US': en, 'sw-KE': `${en} (SW)` });
    const definition: FormDefinition = {
      v: 1,
      kind: 'form',
      languages: ['en-US', 'sw-KE'],
      defaultLanguage: 'en-US',
      title: swahili('Book a showroom visit'),
      questions: [{ id: 'qname', kind: 'short', role: 'name', required: true, maxLength: 200, label: swahili('Your name') }],
      ending: { kind: 'words', words: swahili('Thank you.') },
    };
    const inSwahili = { ...definition, title: { 'sw-KE': 'Book a showroom visit (SW)' }, questions: [{ ...definition.questions[0]!, label: { 'sw-KE': 'Your name (SW)' } }] } as FormDefinition;
    pages['wizyta'] = live(inSwahili, {
      form: { kind: 'form', language: 'sw-KE', languages: ['en-US', 'sw-KE'], definition: inSwahili, anonymous: false },
      i18n: {
        words: { x: { send: 'Tuma' } },
        languages: [
          { tag: 'en-US', name: 'English (United States)', dir: 'ltr' },
          { tag: 'sw-KE', name: 'Kiswahili', dir: 'ltr' },
        ],
      },
    });
    await show('/x/forms/wizyta');
    expect(await screen.findByRole('heading', { level: 1, name: 'Book a showroom visit (SW)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tuma' })).toBeTruthy();
    expect(document.documentElement.lang).toBe('sw-KE');
    // Named in itself, from the server's list.
    expect(screen.getByRole('button', { name: /Kiswahili/ })).toBeTruthy();
  });
});

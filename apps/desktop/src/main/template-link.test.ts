// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Open in Adminium Designer": the `adminium://` link a page chooses is read by
 * one strict parser, only after `--` on a command line, asked about one at a
 * time in the server's words, and made only on a yes.
 */
import { describe, expect, it } from 'vitest';

import { EN_US_MENU_LABELS, menuTranslator } from './menu.js';
import {
  createTemplateLinks,
  createTemplateLinkTransport,
  isAdminiumLinkArgument,
  parseTemplateLink,
  templateLinkFromArgv,
  type TemplateLink,
  type TemplateLinkPorts,
  type TemplateLinkTarget,
} from './template-link.js';

const LINK = 'adminium://template/template-pizza@1.0.0';
const PIZZA: TemplateLink = { key: 'template-pizza', version: '1.0.0' };
const TARGET: TemplateLinkTarget = { origin: 'http://127.0.0.1:4700', root: '/Users/ava/shop', port: 4700 };

describe('the link', () => {
  it('is a key and an exact version, read whole', () => {
    expect(parseTemplateLink(LINK)).toEqual(PIZZA);
    for (const bad of [
      'adminium://template/template-pizza@1.0.0/a.zip',
      'adminium://template/template-pizza@1.0.0 --gpu-launcher=calc',
      'adminium://template/template-pizza@1.0',
      'adminium://template/template-pizza@1.0.0-rc.1',
      'adminium://template/Template-Pizza@1.0.0',
      'adminium://template/../x@1.0.0',
      'ADMINIUM://template/template-pizza@1.0.0',
      'adminium://app/template-pizza@1.0.0',
      ` ${LINK}`,
      `${LINK}\n`,
      `adminium://template/${'a'.repeat(81)}@1.0.0`,
    ]) {
      expect(parseTemplateLink(bad), bad).toBeNull();
    }
    expect(isAdminiumLinkArgument('ADMINIUM:whatever.zip')).toBe(true);
    expect(isAdminiumLinkArgument('/Users/ava/adminium.zip')).toBe(false);
  });

  it('is read on a command line only as the one argument after --', () => {
    expect(templateLinkFromArgv(['C:\\Adminium\\Adminium.exe', '--', LINK])).toEqual(PIZZA);
    // Chromium puts the switches it adds before `--`.
    expect(templateLinkFromArgv(['C:\\Adminium\\Adminium.exe', '--allow-file-access-from-files', '--original-process-start-time=1', '--', LINK])).toEqual(PIZZA);
    // A link before `--`, a switch or anything else after it, a second `--`: refused whole.
    expect(templateLinkFromArgv(['Adminium.exe', LINK])).toBe('refused');
    expect(templateLinkFromArgv(['Adminium.exe', LINK, '--', LINK])).toBe('refused');
    expect(templateLinkFromArgv(['Adminium.exe', '--', LINK, '--gpu-launcher=calc'])).toBe('refused');
    expect(templateLinkFromArgv(['Adminium.exe', '--', LINK, '--', 'x'])).toBe('refused');
    expect(templateLinkFromArgv(['Adminium.exe', '--', `${LINK}/backup.zip`])).toBe('refused');
    // Nothing that names the scheme: no link at all (a plain launch, the Linux entry opened bare, a file).
    expect(templateLinkFromArgv(['/opt/Adminium/adminium'])).toBeNull();
    expect(templateLinkFromArgv(['/opt/Adminium/adminium', '--'])).toBeNull();
    expect(templateLinkFromArgv(['/opt/Adminium/adminium', '--', '/home/ava/backup.zip'])).toBeNull();
  });
});

interface Recorded {
  ports: TemplateLinkPorts;
  asked: { message: string; detail: string; buttons: readonly string[] }[];
  done: string[];
  log: string[];
  /** Answer the question that is open, and let the rest run. */
  answer(index: number): Promise<void>;
}

function record(over: Partial<TemplateLinkPorts> = {}): Recorded {
  const asked: Recorded['asked'] = [];
  const done: string[] = [];
  const log: string[] = [];
  let reply: ((index: number) => void) | null = null;
  let settled: Promise<void> = Promise.resolve();
  let settle: () => void = () => undefined;
  const ports: TemplateLinkPorts = {
    target: () => TARGET,
    lookup: async (_target, link) => {
      done.push(`lookup:${link.key}@${link.version}`);
      return { name: 'Pizza place', author: 'Mo Baker' };
    },
    remix: async (_target, link) => {
      done.push(`remix:${link.key}`);
      return { sessionId: 'ses_1', appKey: 'pizza-place' };
    },
    open: async (target, sessionId) => {
      done.push(`open:${target.port}:${sessionId}`);
      settle();
    },
    ask: (options) => {
      asked.push({ message: options.message, detail: options.detail, buttons: options.buttons });
      settled = new Promise((resolve) => {
        settle = resolve;
      });
      return new Promise((resolve) => {
        reply = resolve;
      });
    },
    words: () => menuTranslator(null),
    log: (line) => log.push(line),
    ...over,
  };
  return {
    ports,
    asked,
    done,
    log,
    answer: async (index) => {
      const open = reply;
      reply = null;
      open?.(index);
      // Let the remix and the open run.
      await Promise.race([settled, new Promise((resolve) => setTimeout(resolve, 20))]);
    },
  };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('the question', () => {
  it('asks in the live list\'s words, and makes the remix only on yes', async () => {
    const r = record();
    const links = createTemplateLinks(r.ports);
    links.ready();
    links.receive(PIZZA);
    await tick();
    expect(r.done).toEqual(['lookup:template-pizza@1.0.0']);
    expect(r.asked).toEqual([
      {
        message: 'Remix Pizza place by Mo Baker?',
        detail: 'Published by Mo Baker, reviewed and approved by Adminium. The remix is a copy of your own in this project.',
        buttons: ['Remix', 'Cancel'],
      },
    ]);
    expect(links.busy).toBe(true);
    await r.answer(0);
    expect(r.done).toEqual(['lookup:template-pizza@1.0.0', 'remix:template-pizza', 'open:4700:ses_1']);
    expect(links.busy).toBe(false);
  });

  it('makes nothing on no', async () => {
    const r = record();
    const links = createTemplateLinks(r.ports);
    links.ready();
    links.receive(PIZZA);
    await tick();
    await r.answer(1);
    expect(r.done).toEqual(['lookup:template-pizza@1.0.0']);
    expect(links.busy).toBe(false);
  });

  it('asks one at a time: a link while one is open is dropped', async () => {
    const r = record();
    const links = createTemplateLinks(r.ports);
    links.ready();
    links.receive(PIZZA);
    await tick();
    links.receive({ key: 'template-cafe', version: '2.0.0' });
    links.receive({ key: 'template-cafe', version: '2.0.1' });
    await tick();
    expect(r.asked).toHaveLength(1);
    expect(r.log.filter((line) => line.includes('dropped'))).toHaveLength(2);
    await r.answer(1);
    // Once it is answered, the next link is asked about.
    links.receive({ key: 'template-cafe', version: '2.0.0' });
    await tick();
    expect(r.asked).toHaveLength(2);
  });

  it('keeps the first link that comes before the app can ask, and only that one', async () => {
    const r = record();
    const links = createTemplateLinks(r.ports);
    links.receive(PIZZA);
    links.receive({ key: 'template-cafe', version: '2.0.0' });
    expect(links.busy).toBe(true);
    await tick();
    expect(r.asked).toEqual([]);
    links.ready();
    await tick();
    expect(r.done).toEqual(['lookup:template-pizza@1.0.0']);
    expect(r.asked).toHaveLength(1);
    links.ready();
    await tick();
    expect(r.asked).toHaveLength(1);
  });

  it('says how, when no project is open in the Designer', async () => {
    const r = record({ target: () => null });
    const links = createTemplateLinks(r.ports);
    links.ready();
    links.receive(PIZZA);
    await tick();
    expect(r.asked).toEqual([{ message: EN_US_MENU_LABELS['remix.failed'], detail: EN_US_MENU_LABELS['remix.openProject'], buttons: ['OK'] }]);
    await r.answer(0);
    expect(r.done).toEqual([]);
    expect(links.busy).toBe(false);
  });

  it('says the server\'s refusal, at the lookup and at the remix', async () => {
    const r = record({
      lookup: async () => {
        throw new Error('The templates list on adminium.dev does not offer template-pizza 1.0.0.');
      },
    });
    const links = createTemplateLinks(r.ports);
    links.ready();
    links.receive(PIZZA);
    await tick();
    expect(r.asked[0]).toMatchObject({ message: 'The template couldn’t be opened', detail: 'The templates list on adminium.dev does not offer template-pizza 1.0.0.' });
    await r.answer(0);
    expect(links.busy).toBe(false);

    const later = record({
      remix: async () => {
        throw new Error('');
      },
    });
    const again = createTemplateLinks(later.ports);
    again.ready();
    again.receive(PIZZA);
    await tick();
    await later.answer(0);
    await tick();
    expect(later.asked[1]).toMatchObject({ message: 'The template couldn’t be opened', detail: 'Error' });
    expect(later.log.some((line) => line.startsWith('[template-link] template-pizza@1.0.0'))).toBe(true);
  });

  it('speaks the words the page pushed', async () => {
    const r = record({ words: () => menuTranslator({ 'remix.title': '{template} von {author} remixen?', 'remix.yes': 'Remixen', 'remix.no': 'Abbrechen' }) });
    const links = createTemplateLinks(r.ports);
    links.ready();
    links.receive(PIZZA);
    await tick();
    expect(r.asked[0]).toMatchObject({ message: 'Pizza place von Mo Baker remixen?', buttons: ['Remixen', 'Abbrechen'] });
  });
});

/** A server on loopback, as a fetch: each answer by method and path, every request kept. */
function server(answers: Record<string, () => Response>) {
  const requests: { method: string; path: string; headers: Record<string, string>; body: string | null }[] = [];
  const fetch = (async (input: unknown, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    requests.push({ method, path: url.pathname, headers: { ...(init?.headers as Record<string, string>) }, body: typeof init?.body === 'string' ? init.body : null });
    const answer = answers[`${method} ${url.pathname}`];
    return answer === undefined ? new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: `Route ${method}:${url.pathname} not found.` } }), { status: 404 }) : answer();
  }) as typeof globalThis.fetch;
  return { requests, fetch };
}

const json = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('the transport', () => {
  const lookupPath = '/api/v1/templates/catalog/template-pizza/1.0.0';
  const offer = json({ data: { key: 'template-pizza', version: '1.0.0', name: { en: 'Pizza place', de: 'Pizzeria' }, tagline: {}, author: { name: 'Mo Baker' }, page: '' } });

  it('asks the lookup and makes the remix over the window\'s session, the write signed with its token', async () => {
    const s = server({
      [`GET ${lookupPath}`]: offer,
      'GET /api/v1/bootstrap': json({ data: { csrfToken: 'tok' } }),
      'POST /api/v1/designer/remix': json({ session: { id: 'ses_1' }, appKey: 'pizza-place' }),
    });
    const transport = createTemplateLinkTransport({ cookie: async () => 'adminium_session_4700=abc', fetch: s.fetch });
    expect(await transport.lookup(TARGET, PIZZA)).toEqual({ name: 'Pizza place', author: 'Mo Baker' });
    expect(await transport.remix(TARGET, PIZZA)).toEqual({ sessionId: 'ses_1', appKey: 'pizza-place' });
    expect(s.requests.map((r) => `${r.method} ${r.path}`)).toEqual([`GET ${lookupPath}`, 'GET /api/v1/bootstrap', 'POST /api/v1/designer/remix']);
    expect(s.requests[2]).toMatchObject({
      headers: { cookie: 'adminium_session_4700=abc', 'content-type': 'application/json', 'x-adminium-csrf': 'tok' },
      body: JSON.stringify({ template: { key: 'template-pizza', version: '1.0.0' } }),
    });
  });

  it('fails plainly: nobody signed in, a refusal, a project without remixes, an answer it does not read', async () => {
    const nobody = createTemplateLinkTransport({ cookie: async () => null, fetch: server({}).fetch });
    await expect(nobody.lookup(TARGET, PIZZA)).rejects.toThrow('Sign in to this project in Adminium Designer');

    const refusing = server({
      [`GET ${lookupPath}`]: json({ error: { code: 'NOT_FOUND', message: 'The templates list on adminium.dev does not offer template-pizza 1.0.0.' } }, 404),
      'GET /api/v1/bootstrap': json({ data: { csrfToken: 'tok' } }),
    });
    const t = createTemplateLinkTransport({ cookie: async () => 'c=1', fetch: refusing.fetch });
    await expect(t.lookup(TARGET, PIZZA)).rejects.toThrow('does not offer template-pizza 1.0.0');
    // No remix route on this project's server.
    await expect(t.remix(TARGET, PIZZA)).rejects.toThrow('cannot remix a template yet');

    const odd = server({
      [`GET ${lookupPath}`]: json({ data: { name: { de: 'Pizzeria' }, author: { name: 'Mo' } } }),
      'GET /api/v1/bootstrap': json({ data: {} }),
    });
    const o = createTemplateLinkTransport({ cookie: async () => 'c=1', fetch: odd.fetch });
    await expect(o.lookup(TARGET, PIZZA)).rejects.toThrow('does not read');
    await expect(o.remix(TARGET, PIZZA)).rejects.toThrow('did not say how to sign a change');

    const strange = server({
      'GET /api/v1/bootstrap': json({ data: { csrfToken: 'tok' } }),
      'POST /api/v1/designer/remix': json({ session: { id: '../../x' }, appKey: 'pizza' }),
    });
    await expect(createTemplateLinkTransport({ cookie: async () => 'c=1', fetch: strange.fetch }).remix(TARGET, PIZZA)).rejects.toThrow('does not read');

    const said = server({
      'GET /api/v1/bootstrap': json({ data: { csrfToken: 'tok' } }),
      'POST /api/v1/designer/remix': json({ error: { code: 'VALIDATION_FAILED', message: 'The key pizza-place is taken.' } }, 422),
    });
    await expect(createTemplateLinkTransport({ cookie: async () => 'c=1', fetch: said.fetch }).remix(TARGET, PIZZA)).rejects.toThrow('The key pizza-place is taken.');

    const bare = server({ 'GET /api/v1/bootstrap': () => new Response('down', { status: 503 }) });
    await expect(createTemplateLinkTransport({ cookie: async () => 'c=1', fetch: bare.fetch }).remix(TARGET, PIZZA)).rejects.toThrow('The project answered 503.');
  });
});

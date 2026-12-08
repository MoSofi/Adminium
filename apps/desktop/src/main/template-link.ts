// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Open in Adminium Designer": the `adminium://template/<key>@<version>` link
 * a template's page on adminium.dev opens.
 *
 * A web page chooses this link, so everything here treats it as a stranger's:
 *
 *  - ONE PARSER, RUN FIRST, ON THE WHOLE ARGUMENT
 *    ({@link TEMPLATE_LINK_PATTERN}). Anything else that names the scheme is
 *    dropped, and is never a file to open (`extractFileArgument` skips every
 *    argument that starts `adminium:`): a link ending `.zip` must not reach
 *    the restore flow.
 *  - ON WINDOWS AND LINUX the system starts the app with the link on its
 *    command line, which is also where a page would try to smuggle in a
 *    switch. The app is registered as `"adminium" -- "%1"`
 *    (`build/installer.nsh`, `linux.executableArgs`), Chromium reads no switch
 *    after `--`, and {@link templateLinkFromArgv} reads the link only there,
 *    only as the one argument after it: a link with anything after it is
 *    refused whole. On macOS it comes as an `open-url` event instead.
 *  - ONE QUESTION AT A TIME. A link that comes while one is being asked about
 *    (or before the app can ask) waits only if nothing else is waiting; every
 *    later one is dropped. A page cannot stack dialogs.
 *  - THE WORDS ARE THE SERVER'S AND THE LIVE LIST'S. The template's name and
 *    its author's verified account name come from the open project's server,
 *    which asks the live templates list (`GET /api/v1/templates/catalog/...`);
 *    the link itself names only a key and a version. A listing withdrawn a
 *    moment ago is not offered.
 *  - NOTHING IS MADE UNTIL THE PERSON SAYS YES, and then by the server
 *    (`POST /api/v1/designer/remix`), in the project open in the Designer.
 */
import type { MenuTranslate } from './menu.js';

/** The only link the app takes: a catalog template's key and its exact version. */
export const TEMPLATE_LINK_PATTERN = /^adminium:\/\/template\/([a-z][a-z0-9-]{1,79})@(\d+\.\d+\.\d+)$/;

export interface TemplateLink {
  readonly key: string;
  readonly version: string;
}

/** The link in one argument, read whole, or `null`. */
export function parseTemplateLink(argument: string): TemplateLink | null {
  const match = TEMPLATE_LINK_PATTERN.exec(argument);
  return match === null ? null : { key: match[1]!, version: match[2]! };
}

/** Any argument that names the app's scheme, in any case: never a file, never a switch. */
export function isAdminiumLinkArgument(argument: string): boolean {
  return /^adminium:/i.test(argument);
}

/**
 * The link a Windows or Linux launch carries, read only as the ONE argument
 * after the first `--`. `refused` when something names the scheme but is not
 * exactly that (a link before `--`, a second argument after it, a link the
 * parser does not take); `null` when nothing names it.
 */
export function templateLinkFromArgv(argv: readonly string[]): TemplateLink | 'refused' | null {
  const end = argv.indexOf('--');
  const after = end === -1 ? [] : argv.slice(end + 1);
  const link = after.length === 1 ? parseTemplateLink(after[0]!) : null;
  if (link !== null && !argv.slice(0, end).some(isAdminiumLinkArgument)) return link;
  return argv.some(isAdminiumLinkArgument) ? 'refused' : null;
}

/** The project being designed, with its server up: where a remix is made. */
export interface TemplateLinkTarget {
  /** `http://127.0.0.1:<port>`. */
  readonly origin: string;
  /** The project's folder: whose cookies the window holds. */
  readonly root: string;
  readonly port: number;
}

/** What the person is asked about, from the live list. */
export interface TemplateOffer {
  /** The template's name, in English (the list always carries it). */
  readonly name: string;
  /** The author's verified account name. */
  readonly author: string;
}

/** The server's two answers, over the window's session. Each throws an `Error` whose message is for a person. */
export interface TemplateLinkTransport {
  lookup(target: TemplateLinkTarget, link: TemplateLink): Promise<TemplateOffer>;
  remix(target: TemplateLinkTarget, link: TemplateLink): Promise<{ readonly sessionId: string; readonly appKey: string }>;
}

/** A native message box: the index of the button pressed. */
export type TemplateLinkAsk = (options: {
  readonly type: 'question' | 'warning';
  readonly message: string;
  readonly detail: string;
  readonly buttons: readonly string[];
  readonly defaultId: number;
  readonly cancelId: number;
}) => Promise<number>;

export interface TemplateLinkPorts extends TemplateLinkTransport {
  /** The project open in the Designer with its server ready, or `null`. */
  target(): TemplateLinkTarget | null;
  /** Show the Designer at the new session. */
  open(target: TemplateLinkTarget, sessionId: string): Promise<void>;
  ask: TemplateLinkAsk;
  /** The page's words, the last ones it pushed (en-US before any). */
  words(): MenuTranslate;
  log(line: string): void;
}

export interface TemplateLinks {
  /** A parsed link, from `open-url` or a launch's argv. */
  receive(link: TemplateLink): void;
  /** The app can ask now: a link that came before is taken. */
  ready(): void;
  /** Whether a link is being asked about or made. */
  readonly busy: boolean;
}

/** `{template}` and `{author}` filled in: what the list said, as text. */
function fill(text: string, offer: TemplateOffer): string {
  return text.replaceAll('{template}', offer.name).replaceAll('{author}', offer.author);
}

export function createTemplateLinks(ports: TemplateLinkPorts): TemplateLinks {
  let canAsk = false;
  let waiting: TemplateLink | null = null;
  let busy = false;

  const tell = async (detail: string): Promise<void> => {
    const t = ports.words();
    await ports.ask({ type: 'warning', message: t('remix.failed'), detail, buttons: [t('dialog.ok')], defaultId: 0, cancelId: 0 }).catch(() => 0);
  };

  const run = async (link: TemplateLink): Promise<void> => {
    busy = true;
    try {
      const target = ports.target();
      if (target === null) {
        await tell(ports.words()('remix.openProject'));
        return;
      }
      const offer = await ports.lookup(target, link);
      const t = ports.words();
      const answer = await ports.ask({
        type: 'question',
        message: fill(t('remix.title'), offer),
        detail: fill(t('remix.detail'), offer),
        buttons: [t('remix.yes'), t('remix.no')],
        defaultId: 0,
        cancelId: 1,
      });
      if (answer !== 0) return;
      const made = await ports.remix(target, link);
      ports.log(`[template-link] remixed ${link.key}@${link.version} into ${made.appKey}`);
      await ports.open(target, made.sessionId);
    } catch (error) {
      ports.log(`[template-link] ${link.key}@${link.version}: ${error instanceof Error ? error.message : String(error)}`);
      await tell(error instanceof Error && error.message !== '' ? error.message : String(error));
    } finally {
      busy = false;
    }
  };

  return {
    receive(link) {
      if (busy || waiting !== null) {
        ports.log(`[template-link] dropped ${link.key}@${link.version}: another link is open`);
        return;
      }
      if (!canAsk) {
        waiting = link;
        return;
      }
      void run(link);
    },
    ready() {
      canAsk = true;
      const link = waiting;
      waiting = null;
      if (link !== null) void run(link);
    },
    get busy() {
      return busy || waiting !== null;
    },
  };
}

/** A session id as a path segment: the server's own, checked before it becomes the window's address. */
const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
/** The header a cookie-signed write echoes the session's token in (the server’s `security/csrf.ts`). */
const CSRF_HEADER = 'x-adminium-csrf';

/** The words of a refusal the server wrote for a person, or `null`. */
async function messageOf(response: Response): Promise<string | null> {
  const body = await response.text().catch(() => '');
  try {
    const message = (JSON.parse(body) as { error?: { message?: unknown } }).error?.message;
    if (typeof message === 'string' && message !== '') return message;
  } catch {
    // Not the error envelope: said by status below.
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The two answers, over loopback with the window's session cookie.
 *
 * - The lookup is `GET /api/v1/templates/catalog/<key>/<version>`: the live
 *   list's `{data: {name, author: {name}}}`.
 * - The remix is `POST /api/v1/designer/remix {template: {key, version}}`
 *   answering `{session: {id}, appKey}`. A cookie-signed write carries the
 *   session's token, which the server hands out at `GET /api/v1/bootstrap`.
 *
 * Every failure is an `Error` a person can read: the server's own words where
 * it sent some, else what was asked and how it answered.
 */
export function createTemplateLinkTransport(deps: {
  /** `name=value` of the window's session for this project's server, or `null` when nobody is signed in. */
  cookie(target: TemplateLinkTarget): Promise<string | null>;
  fetch: typeof globalThis.fetch;
}): TemplateLinkTransport {
  const signedIn = async (target: TemplateLinkTarget): Promise<string> => {
    const cookie = await deps.cookie(target);
    if (cookie === null) throw new Error('Sign in to this project in Adminium Designer, then open the link again.');
    return cookie;
  };
  const refused = async (what: string, response: Response): Promise<Error> =>
    new Error((await messageOf(response)) ?? `${what} answered ${String(response.status)}.`);

  return {
    async lookup(target, link) {
      const cookie = await signedIn(target);
      const response = await deps.fetch(`${target.origin}/api/v1/templates/catalog/${encodeURIComponent(link.key)}/${encodeURIComponent(link.version)}`, {
        method: 'GET',
        headers: { cookie },
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw await refused('The templates list', response);
      const data = ((await response.json().catch(() => null)) as { data?: unknown } | null)?.data;
      const names = isRecord(data) && isRecord(data['name']) ? data['name'] : {};
      const name = names['en'];
      const author = isRecord(data) && isRecord(data['author']) ? data['author']['name'] : undefined;
      if (typeof name !== 'string' || name === '' || typeof author !== 'string' || author === '') {
        throw new Error('The templates list sent an answer this version of Adminium does not read.');
      }
      return { name, author };
    },

    async remix(target, link) {
      const cookie = await signedIn(target);
      const boot = await deps.fetch(`${target.origin}/api/v1/bootstrap`, { method: 'GET', headers: { cookie }, signal: AbortSignal.timeout(30_000) });
      if (!boot.ok) throw await refused('The project', boot);
      const token = ((await boot.json().catch(() => null)) as { data?: { csrfToken?: unknown } } | null)?.data?.csrfToken;
      if (typeof token !== 'string' || token === '') throw new Error('The project did not say how to sign a change.');
      const response = await deps.fetch(`${target.origin}/api/v1/designer/remix`, {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json', [CSRF_HEADER]: token },
        body: JSON.stringify({ template: { key: link.key, version: link.version } }),
        signal: AbortSignal.timeout(10 * 60_000),
      });
      // The route is not there (a project on an Adminium from before remixes): the server's "Route … not found" says nothing to a person.
      if (response.status === 404 && /^Route [A-Z]+:/.test((await messageOf(response.clone())) ?? 'Route POST:')) {
        throw new Error('This project’s Adminium cannot remix a template yet. Update the project’s Adminium, then open the link again.');
      }
      if (!response.ok) throw await refused('The remix', response);
      const reply = (await response.json().catch(() => null)) as { session?: { id?: unknown }; appKey?: unknown } | null;
      const sessionId = reply?.session?.id;
      const appKey = reply?.appKey;
      if (typeof sessionId !== 'string' || !SESSION_ID_PATTERN.test(sessionId) || typeof appKey !== 'string' || appKey === '') {
        throw new Error('The remix sent an answer this version of Adminium does not read.');
      }
      return { sessionId, appKey };
    },
  };
}

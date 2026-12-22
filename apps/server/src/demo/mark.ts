// SPDX-License-Identifier: MIT
/**
 * The mark on every page of a public demo: a small "Demo" tab at the edge of
 * the screen, where no app puts a button of its own. Pressed, it says that
 * nothing leaves the demo and leads to the Outbox; it tells of a message as it
 * arrives, so a sign-in code is found.
 *
 * One script, added to every HTML answer (`demo/pages.ts`). It draws in a
 * shadow root, from elements it makes itself: an app's styles and the strictest
 * page policy here (no inline style, no markup from script) leave it alone.
 */
import { createHash } from 'node:crypto';

import { escapeHtml } from '../surfaces/page-head.js';

export const DEMO_PREFIX = '/x/demo';
export const MARK_PATH = `${DEMO_PREFIX}/mark.js`;

let shown = false;
/** From `demo/pages.ts`: this server marks its pages. */
export const markPages = (on: boolean): void => {
  shown = on;
};
/** What a page with a policy of its own adds to its `script-src`: the mark's address in a demo, nothing elsewhere. */
export const markSource = (origin: string): string => (shown ? ` ${origin}${MARK_PATH}` : '');

export interface MarkWords {
  dir: 'ltr' | 'rtl';
  lang: string;
  demo: string;
  title: string;
  body: string;
  /** Empty where the app has no customer to sign in as. */
  customer: string;
  outbox: string;
  about: string;
  newEmail: string;
  newText: string;
  open: string;
  close: string;
}

const STYLE = `
:host{all:initial;position:fixed;inset-block-start:50%;inset-inline-end:0;z-index:2147483000;font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Noto Sans Arabic","PingFang SC","Microsoft YaHei",sans-serif;font-size:14px;line-height:1.45;color:#191920}
*{box-sizing:border-box}
[hidden]{display:none!important}
button,a{font:inherit;cursor:pointer}
button:focus-visible,a:focus-visible{outline:2px solid #5b5bd6;outline-offset:2px}
.tab{position:absolute;inset-block-start:0;inset-inline-end:0;transform:translateY(-50%);writing-mode:vertical-rl;border:1px solid #fff5;border-inline-end:0;border-radius:8px 0 0 8px;background:#191920;color:#fff;padding:12px 5px;font-size:12px;font-weight:700;white-space:nowrap}
:host([dir=rtl]) .tab{border-radius:0 8px 8px 0}
.card{position:absolute;inset-block-start:0;inset-inline-end:40px;transform:translateY(-50%);inline-size:min(300px,calc(100vw - 56px));background:#fff;border:1px solid #d9d9e0;border-radius:12px;box-shadow:0 8px 28px #0003;padding:16px;text-align:start}
.card b{display:block;font-size:15px;overflow-wrap:anywhere}
.card p{margin:6px 0 0;color:#4b4b57;overflow-wrap:anywhere}
.row{display:flex;flex-wrap:wrap;gap:8px;margin-block-start:12px}
.row a,.row button{display:inline-flex;align-items:center;min-block-size:40px;padding:0 14px;border-radius:8px;border:1px solid #c9c9d2;background:#fff;color:#191920;text-decoration:none;font-weight:600}
.row a:first-child{background:#191920;border-color:#191920;color:#fff}
@media print{:host{display:none}}
`;

/** Runs in the page. Self-contained: it is sent as its own source text. */
/* v8 ignore start -- a browser runs it: covered by the browser walk, not by this process. */
function mark(this: void): void {
  const script = document.currentScript as HTMLScriptElement | null;
  if (script === null || window.top !== window) return;
  const words = JSON.parse(script.dataset['words'] ?? '{}') as MarkWords & { css: string };
  const about = script.dataset['about'];
  const base = script.dataset['base'] ?? '';
  const host = document.createElement('div');
  host.lang = words.lang;
  host.dir = words.dir;
  const root = host.attachShadow({ mode: 'open' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(words.css);
  root.adoptedStyleSheets = [sheet];

  const make = (tag: string, text: string, className = ''): HTMLElement => {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className !== '') element.className = className;
    return element;
  };
  const link = (text: string, href: string): HTMLAnchorElement => {
    const element = make('a', text) as HTMLAnchorElement;
    element.href = href;
    element.target = '_blank';
    element.rel = 'noopener';
    return element;
  };
  const card = (title: HTMLElement, text: HTMLElement[], buttons: HTMLElement[]): HTMLElement => {
    const box = make('div', '', 'card');
    const row = make('div', '', 'row');
    row.append(...buttons);
    box.append(title, ...text, row);
    box.hidden = true;
    return box;
  };

  const tab = make('button', words.demo, 'tab') as HTMLButtonElement;
  tab.type = 'button';
  tab.setAttribute('aria-expanded', 'false');
  const outbox = link(words.outbox, `${base}/outbox`);
  const panel = card(make('b', words.title), [words.body, words.customer].filter((text) => text !== '').map((text) => make('p', text)), about === undefined ? [outbox] : [outbox, link(words.about, about)]);
  const heard = make('b', '');
  const subject = make('p', '');
  const read = link(words.open, `${base}/outbox`);
  const shut = make('button', words.close) as HTMLButtonElement;
  shut.type = 'button';
  const news = card(heard, [subject], [read, shut]);
  const status = make('div', '');
  status.setAttribute('role', 'status');
  status.append(news);

  const showPanel = (on: boolean): void => {
    panel.hidden = !on;
    tab.setAttribute('aria-expanded', String(on));
    if (on) news.hidden = true;
  };
  tab.addEventListener('click', () => showPanel(panel.hidden === true));
  shut.addEventListener('click', () => (news.hidden = true));
  read.addEventListener('click', () => (news.hidden = true));
  root.addEventListener('keydown', (event) => {
    if ((event as KeyboardEvent).key !== 'Escape') return;
    news.hidden = true;
    if (!panel.hidden) {
      showPanel(false);
      tab.focus();
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (!event.composedPath().includes(host)) showPanel(false);
  });
  root.append(tab, panel, status);
  document.body.append(host);

  // Only while somebody is at the page: a copy nobody uses goes.
  let active = Date.now();
  for (const kind of ['pointerdown', 'keydown', 'scroll']) window.addEventListener(kind, () => (active = Date.now()), { passive: true, capture: true });
  let newest: string | null | undefined;
  let leaving: ReturnType<typeof setTimeout> | undefined;
  const ask = async (): Promise<void> => {
    if (document.hidden || Date.now() - active > 180_000) return;
    const answer = await fetch(`${base}/latest${newest == null ? '' : `?after=${newest}`}`, { credentials: 'same-origin' });
    if (!answer.ok) return;
    const now = (await answer.json()) as { count: number; newest: string | null; message: { kind: string; subject: string } | null };
    outbox.textContent = now.count === 0 ? words.outbox : `${words.outbox} (${String(now.count)})`;
    if (newest !== undefined && now.newest !== null && now.newest !== newest && now.message !== null) {
      heard.textContent = now.message.kind === 'text' ? words.newText : words.newEmail;
      subject.textContent = now.message.subject;
      read.href = `${base}/outbox/${now.newest}`;
      showPanel(false);
      news.hidden = false;
      // It lies on the page: it goes by itself, unless somebody is at it. The tab still leads there.
      clearTimeout(leaving);
      const leave = (): void => {
        if (news.matches(':hover, :focus-within')) leaving = setTimeout(leave, 3000);
        else news.hidden = true;
      };
      leaving = setTimeout(leave, 20_000);
    }
    newest = now.newest;
  };
  const next = (): void => {
    void ask()
      .catch(() => undefined)
      .finally(() => setTimeout(next, 4000));
  };
  next();
}
/* v8 ignore stop */

export const MARK_SCRIPT = `(${mark.toString()})();\n`;
/** In its address, so a browser that kept an older one asks again. */
const MARK_VERSION = createHash('sha256').update(MARK_SCRIPT).digest('hex').slice(0, 8);

/** The script's tag, its words with it. */
export function markTag(words: MarkWords, about: string | null): string {
  return `<script src="${MARK_PATH}?v=${MARK_VERSION}" defer data-base="${DEMO_PREFIX}" data-words="${escapeHtml(JSON.stringify({ ...words, css: STYLE }))}"${about === null ? '' : ` data-about="${escapeHtml(about)}"`}></script>`;
}

/** `html` with the tag last in its body, or at its very end. */
export function withMark(html: string, tag: string): string {
  const at = html.toLowerCase().lastIndexOf('</body');
  return at === -1 ? `${html}${tag}` : `${html.slice(0, at)}${tag}${html.slice(at)}`;
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The page an app's address answers with while the app, or that side of it,
 * is switched off; and the one every public page answers with while the
 * server's operator has hidden them all ({@link renderHiddenPage}).
 *
 * ── NO SCRIPT, NO STORE, NO INDEX ──────────────────────────────────────────
 * Rendered here, in one pass, as a whole document: no script of any kind, no
 * external font or icon, `Cache-Control: no-store` (switching the app back on
 * must show at once) and `noindex` (a switched-off page is nothing a search
 * engine should keep). "Sign out" is a plain form post; the identity block is
 * read from the session on the server.
 *
 * ── NOTHING HERE NAMES THE PLATFORM ────────────────────────────────────────
 * This is the venue's address. The mark is the first letter of the venue's
 * name — the workspace's own name, or the app's while the workspace still
 * carries the default one — never a platform logo, plan or price.
 *
 * ── Departures from the comp ───────────────────────────────────────────────
 *  - The comp's guest page is written for one app (booking a table) and has a
 *    call card with a phone number and street address. Neither is stored
 *    anywhere yet, so the guest page says the app's own name and "try again
 *    later", and draws no call card.
 *  - The comp's staff wording names the till ("The till is switched off.").
 *    Any app can be switched off, so the side is named generically.
 *  - The identity block shows the name and email, as the comp's no-role card
 *    does; the role and venue line needs the app roles that come later.
 *  - System fonts: the product's own fonts are served from paths a customer
 *    domain does not answer.
 */
import type { SurfaceSide } from '../cli/surfaces-root.js';

export interface UnavailablePageInput {
  side: SurfaceSide;
  reason: 'app-disabled' | 'side-off' | 'no-access' | 'parts-off';
  /** The app's display name, in the page's language. */
  appName: string;
  /** The workspace's own name, or null while it still carries the default. */
  venueName: string | null;
  /** The signed-in person, on a staff page; null otherwise. */
  user: { name: string; email: string } | null;
  /** Where Sign out posts, and the session-bound token it carries. Staff only. */
  signOut: { action: string; field: string; token: string } | null;
  /** BCP-47 tag for `lang`; Arabic turns the page right to left. */
  lang: string;
  t: (key: string, fallback: string, args?: Record<string, unknown>) => string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** The first letter of a name, for the mark; a code point, not a UTF-16 half. */
function initialOf(name: string): string {
  const first = [...name.trim()][0];
  return first === undefined ? '·' : first.toLocaleUpperCase();
}

/** Up to two initials for the identity block. */
function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter((part) => part !== '');
  return parts
    .slice(0, 2)
    .map((part) => [...part][0]?.toLocaleUpperCase() ?? '')
    .join('');
}

const STYLE = `
:root{--bg:#f7f7f8;--surface:#fff;--surface-2:#fafafa;--surface-3:#f1f1f4;--border:#ececef;--border-strong:#e2e2e8;--fg:#191920;--muted:#6b6b76;--mark:#52525b;--warn:#8a4a07;--warn-soft:#fbf0e2}
@media (prefers-color-scheme:dark){:root{--bg:#0f0f13;--surface:#18181d;--surface-2:#1d1d23;--surface-3:#26262d;--border:#2a2a31;--border-strong:#34343c;--fg:#f4f4f6;--muted:#a1a1ab;--mark:#52525b;--warn:#f0b36a;--warn-soft:#2f2415}}
*{box-sizing:border-box}
body{margin:0;min-block-size:100vh;display:flex;align-items:center;justify-content:center;padding:24px 16px;background:var(--bg);color:var(--fg);font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Noto Sans Arabic","PingFang SC","Microsoft YaHei",sans-serif;line-height:1.5}
.guest{inline-size:100%;max-inline-size:520px;text-align:center;display:flex;flex-direction:column;align-items:center}
.mark{inline-size:64px;block-size:64px;border-radius:19px;background:var(--mark);color:#fff;display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:800}
.venue{font-size:15px;font-weight:700;letter-spacing:.02em;margin-block-start:14px;line-height:normal}
h1{margin:16px 0 0;font-size:28px;font-weight:800;letter-spacing:-.03em;line-height:1.25}
.lead{margin:12px 0 0;font-size:15px;color:var(--muted);line-height:1.6;max-inline-size:40ch}
.missing{text-align:center;max-inline-size:420px}
.code{font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;font-size:88px;font-weight:600;letter-spacing:-.04em;line-height:1;color:var(--surface-3)}
.code::before{content:"404"}
.missing h1{margin:14px 0 0;font-size:23px;font-weight:800;letter-spacing:-.025em;line-height:normal}
.missing p{margin:10px 0 0;font-size:14.5px;color:var(--muted);line-height:1.6;text-wrap:pretty}
.card{inline-size:100%;max-inline-size:460px;background:var(--surface);border:1px solid var(--border);border-radius:18px;padding:26px}
.power{inline-size:52px;block-size:52px;border-radius:15px;background:var(--surface-3);color:var(--muted);display:flex;align-items:center;justify-content:center;margin-block-end:18px}
.shield{background:var(--warn-soft);color:var(--warn)}
.title{margin:0;font-size:19px;font-weight:800;letter-spacing:-.025em;line-height:1.3}
.advice{font-size:14px;color:var(--muted);margin-block-start:8px;line-height:1.6}
.who{display:flex;align-items:center;gap:11px;margin-block-start:20px;padding:12px 14px;border-radius:13px;background:var(--surface-2);border:1px solid var(--border)}
.avatar{inline-size:36px;block-size:36px;border-radius:11px;background:var(--mark);color:#fff;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;flex-shrink:0}
.name{font-size:13.5px;font-weight:700;line-height:normal}
.email{font-size:12px;line-height:normal;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.who>div{min-inline-size:0}
form{margin:18px 0 0}
button{inline-size:100%;min-block-size:50px;padding:13px;border-radius:12px;border:1px solid var(--border-strong);background:var(--surface);color:var(--fg);font:inherit;font-size:14.5px;font-weight:700;cursor:pointer}
button:focus-visible{outline:2px solid var(--fg);outline-offset:2px}
.moves{list-style:none;margin:18px 0 0;padding:0;display:flex;flex-direction:column;gap:8px;inline-size:100%}
.moves a{display:flex;align-items:center;justify-content:center;min-block-size:50px;padding:13px;border-radius:12px;border:1px solid var(--border-strong);background:var(--surface);color:var(--fg);font-size:14.5px;font-weight:700;text-decoration:none}
.moves a:focus-visible{outline:2px solid var(--fg);outline-offset:2px}
`;

/** A shield glyph for "this account cannot open it". */
const SHIELD_ICON =
  '<svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>' +
  '<path d="M12 8v4"/><path d="M12 16h.01"/></svg>';

/** A power glyph drawn inline — no icon font, no request. */
const POWER_ICON =
  '<svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v10"/>' +
  '<path d="M18.4 6.6a9 9 0 1 1-12.77.04"/></svg>';

export function renderUnavailablePage(input: UnavailablePageInput): string {
  const { t } = input;
  const app = input.appName;
  const venue = input.venueName ?? app;
  const dir = input.lang.toLowerCase().startsWith('ar') ? 'rtl' : 'ltr';

  let title: string;
  let body: string;
  if (input.side === 'customer') {
    title = t('studio:surfacePages.guest.title', '{app} isn’t available right now.', { app });
    body = `<main class="guest">
<div class="mark" aria-hidden="true">${escapeHtml(initialOf(venue))}</div>
${input.venueName === null ? '' : `<div class="venue">${escapeHtml(input.venueName)}</div>`}
<h1>${escapeHtml(title)}</h1>
<p class="lead">${escapeHtml(t('studio:surfacePages.guest.body', 'Please try again later.'))}</p>
</main>`;
  } else {
    title =
      input.reason === 'app-disabled'
        ? t('studio:surfacePages.staff.appOff', '{app} is switched off for now.', { app })
        : input.reason === 'no-access'
          ? t('studio:surfacePages.staff.noAccess', 'This account can’t open {app}.', { app })
          : input.reason === 'parts-off'
            ? t('studio:surfacePages.staff.partsOff', 'Nothing in {app} is switched on for you.', { app })
            : t('studio:surfacePages.staff.sideOff', 'The staff screens of {app} are switched off.', { app });
    const advice =
      input.reason === 'no-access'
        ? t('studio:surfacePages.staff.noAccessAdvice', 'Ask your manager for a role that opens {app}.', { app })
        : input.reason === 'parts-off'
          ? t('studio:surfacePages.staff.partsOffAdvice', 'Every role you hold belongs to a part of {app} that is switched off. Ask your manager to switch it on, or for another role.', { app })
          : t('studio:surfacePages.staff.advice', 'Ask your manager to switch it on in {app} → Settings.', { app });
    const who =
      input.user === null
        ? ''
        : `<div class="who"><div class="avatar" aria-hidden="true">${escapeHtml(initialsOf(input.user.name))}</div>
<div><div class="name">${escapeHtml(input.user.name)}</div><div class="email">${escapeHtml(input.user.email)}</div></div></div>`;
    const signOut =
      input.signOut === null
        ? ''
        : `<form method="post" action="${escapeHtml(input.signOut.action)}" enctype="text/plain">
<input type="hidden" name="${escapeHtml(input.signOut.field)}" value="${escapeHtml(input.signOut.token)}">
<button type="submit">${escapeHtml(t('studio:surfacePages.staff.signOut', 'Sign out'))}</button>
</form>`;
    body = `<main class="card">
<div class="${input.reason === 'no-access' ? 'power shield' : 'power'}">${input.reason === 'no-access' ? SHIELD_ICON : POWER_ICON}</div>
<h1 class="title">${escapeHtml(title)}</h1>
<p class="advice">${escapeHtml(advice)}</p>
${who}
${signOut}
</main>`;
  }

  return `<!doctype html>
<html lang="${escapeHtml(input.lang)}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head>
<body>
${body}
</body>
</html>
`;
}

export interface HiddenPageInput {
  /** The workspace's own name, or null while it still carries the default. */
  venueName: string | null;
  /** The workspace's own logo as a `data:` address, or null without one. */
  logo: string | null;
  /** BCP-47 tag for `lang`; Arabic turns the page right to left. */
  lang: string;
  t: (key: string, fallback: string, args?: Record<string, unknown>) => string;
}

const HIDDEN_STYLE = `
*{box-sizing:border-box}
body{margin:0;min-block-size:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;padding:24px 16px;background:#fff;color:#191920;font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Noto Sans Arabic","PingFang SC","Microsoft YaHei",sans-serif;line-height:1.5;text-align:center}
.venue{display:flex;align-items:center;gap:10px;font-size:17px;font-weight:800;line-height:normal}
.mark{inline-size:40px;block-size:40px;border-radius:50%;background:#52525b;color:#fff;display:flex;align-items:center;justify-content:center;flex-shrink:0}
.logo{block-size:40px;inline-size:auto;max-inline-size:160px;object-fit:contain}
p{margin:0;font-size:20px;font-weight:600;color:#3a3a44}
`;

/**
 * What every public page answers while the server's operator has hidden them
 * (`trial/public-pages.ts`): one sentence, and the instance's logo and name
 * when it has its own. No reason (that is for the owner, in Studio), nothing
 * that names the platform, no script, `noindex`.
 */
export function renderHiddenPage(input: HiddenPageInput): string {
  const { t } = input;
  const dir = input.lang.toLowerCase().startsWith('ar') ? 'rtl' : 'ltr';
  const title = t('studio:surfacePages.hidden.title', 'This page is unavailable.');
  const mark =
    input.logo !== null
      ? `<img class="logo" src="${escapeHtml(input.logo)}" alt="">`
      : input.venueName === null
        ? ''
        : `<span class="mark" aria-hidden="true">${escapeHtml(initialOf(input.venueName))}</span>`;
  const venue = mark === '' ? '' : `<div class="venue">${mark}${input.venueName === null ? '' : `<span>${escapeHtml(input.venueName)}</span>`}</div>\n`;
  return `<!doctype html>
<html lang="${escapeHtml(input.lang)}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)}</title>
<style>${HIDDEN_STYLE}</style>
</head>
<body>
${venue}<p>${escapeHtml(title)}</p>
</body>
</html>
`;
}

export interface NotFoundPageInput {
  /** BCP-47 tag for `lang`; Arabic turns the page right to left. */
  lang: string;
  t: (key: string, fallback: string, args?: Record<string, unknown>) => string;
}

/**
 * "Address not found" — what a guest's browser gets for a path the app's
 * customer domain does not serve (App Address Pages, row 15, 271-277). As the
 * comp draws it: a large faint mono "404" (generated content, so it stays the
 * decoration it is — the comp's faint grey is no text contrast, and the heading
 * says the same thing in words), one heading and one line — no
 * search, no links back, no request id, and no venue mark (DP-AP11 suggested
 * one; the comp has none) — the venue's domain says nothing about what else
 * runs behind it. An API call to the same path still gets the
 * JSON envelope; only a page load gets this.
 */
export function renderNotFoundPage(input: NotFoundPageInput): string {
  const { t } = input;
  const dir = input.lang.toLowerCase().startsWith('ar') ? 'rtl' : 'ltr';
  const title = t('studio:surfacePages.notFound.title', 'Page not found');
  return `<!doctype html>
<html lang="${escapeHtml(input.lang)}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<main class="missing">
<div class="code" aria-hidden="true"></div>
<h1>${escapeHtml(title)}</h1>
<p>${escapeHtml(t('studio:surfacePages.notFound.body', 'There’s nothing at this address. Check the link and try again.'))}</p>
</main>
</body>
</html>
`;
}

/** An arrow glyph for "it is somewhere else now". */
const MOVED_ICON =
  '<svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>';

export interface MovedPageInput {
  side: SurfaceSide;
  /** The app's display name, in the page's language. */
  appName: string;
  /** The workspace's own name, or null while it still carries the default. */
  venueName: string | null;
  /**
   * The copies still installed that this reader reaches, each by its
   * database's name and its own address. Empty: none is named, and `hidden`
   * says why.
   */
  copies: readonly { database: string; url: string }[];
  /** With no copy named: `sign-in` for a reader not signed in (with where to sign in), `no-copy` for one who reaches none. */
  hidden?: { why: 'sign-in'; signInUrl: string } | { why: 'no-copy' } | undefined;
  lang: string;
  t: (key: string, fallback: string, args?: Record<string, unknown>) => string;
}

/**
 * An app's plain address once the copy that had it is gone: it opens no other copy by itself, it says where the app is now,
 * with a link to each copy.
 */
export function renderMovedPage(input: MovedPageInput): string {
  const { t } = input;
  const app = input.appName;
  const dir = input.lang.toLowerCase().startsWith('ar') ? 'rtl' : 'ltr';
  const only = input.copies.length === 1 ? input.copies[0]! : null;
  const hidden = input.copies.length === 0 ? (input.hidden ?? { why: 'no-copy' as const }) : null;
  const title =
    hidden !== null
      ? t('studio:surfacePages.moved.hidden', '{app} has moved.', { app })
      : only === null
        ? t('studio:surfacePages.moved.other', '{app} is installed on other databases.', { app })
        : t('studio:surfacePages.moved.one', '{app} is installed on {database}.', { app, database: only.database });
  /*
   * Where it went is told only to who may open it: never before sign-in, and
   * to someone signed in only the copies they reach. A guest of the customer
   * side has no account to sign in with, so is told only that it moved.
   */
  const links =
    hidden === null
      ? input.copies
          .map((copy) => `<li><a href="${escapeHtml(copy.url)}">${escapeHtml(t('studio:surfacePages.moved.open', 'Open {app} on {database}', { app, database: copy.database }))}</a></li>`)
          .join('\n')
      : hidden.why === 'sign-in' && input.side === 'staff'
        ? `<li><a href="${escapeHtml(hidden.signInUrl)}">${escapeHtml(t('studio:surfacePages.moved.signInLink', 'Sign in'))}</a></li>`
        : '';
  const lead = escapeHtml(
    hidden === null
      ? t('studio:surfacePages.moved.body', 'This address belonged to a copy that has been taken away.')
      : input.side === 'customer'
        ? t('studio:surfacePages.moved.guest', 'This address has moved.')
        : hidden.why === 'sign-in'
          ? t('studio:surfacePages.moved.signIn', 'This address moved; sign in to see where.')
          : t('studio:surfacePages.moved.noCopy', 'This address moved to a copy this account can’t open.'),
  );
  const body =
    input.side === 'customer'
      ? `<main class="guest">
<div class="mark" aria-hidden="true">${escapeHtml(initialOf(input.venueName ?? app))}</div>
${input.venueName === null ? '' : `<div class="venue">${escapeHtml(input.venueName)}</div>`}
<h1>${escapeHtml(title)}</h1>
<p class="lead">${lead}</p>
${links === '' ? '' : `<ul class="moves">${links}</ul>`}
</main>`
      : `<main class="card">
<div class="power">${MOVED_ICON}</div>
<h1 class="title">${escapeHtml(title)}</h1>
<p class="advice">${lead}</p>
${links === '' ? '' : `<ul class="moves">${links}</ul>`}
</main>`;
  return `<!doctype html>
<html lang="${escapeHtml(input.lang)}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head>
<body>
${body}
</body>
</html>
`;
}

/* ────────────────────────────────────────────────────── coming soon ── */

/** One link of the coming-soon page's foot: the legal notice or the privacy text, served by the engine. */
export interface ComingSoonLink {
  href: string;
  label: string;
}

export interface ComingSoonPageInput {
  /** The business's name (the legal identity, else the owner's name for the app); null draws none. */
  businessName: string | null;
  /** The workspace's own logo as a `data:` address, or null without one. */
  logo: string | null;
  /** The owner's short message, as typed (drawn as text). */
  message: string | null;
  /** The opening day, already written out in the page's language; null when none is set. */
  opensOn: string | null;
  /** The legal notice and privacy links, those that are published. */
  links: readonly ComingSoonLink[];
  /** BCP-47 tag for `lang`; Arabic turns the page right to left. */
  lang: string;
  t: (key: string, fallback: string, args?: Record<string, unknown>) => string;
}

const SOON_STYLE = `
:root{--bg:#fff;--fg:#191920;--muted:#5f5f6a;--line:#ececef;--mark:#52525b}
@media (prefers-color-scheme:dark){:root{--bg:#0f0f13;--fg:#f4f4f6;--muted:#a1a1ab;--line:#2a2a31;--mark:#52525b}}
*{box-sizing:border-box}
body{margin:0;min-block-size:100vh;display:flex;flex-direction:column;background:var(--bg);color:var(--fg);font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Noto Sans Arabic","PingFang SC","Microsoft YaHei",sans-serif;line-height:1.5}
main{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:48px 16px;text-align:center}
.venue{display:flex;align-items:center;gap:10px;font-size:17px;font-weight:800;line-height:normal}
.mark{inline-size:44px;block-size:44px;border-radius:50%;background:var(--mark);color:#fff;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:18px}
.logo{block-size:44px;inline-size:auto;max-inline-size:180px;object-fit:contain}
h1{margin:0;font-size:30px;font-weight:800;line-height:1.2;letter-spacing:-.01em}
.message{margin:0;max-inline-size:34em;font-size:17px;color:var(--fg);white-space:pre-line;overflow-wrap:anywhere}
.opens{margin:0;font-size:15px;font-weight:600;color:var(--muted)}
footer{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 22px;padding:18px 16px 26px;border-block-start:1px solid var(--line);font-size:14px}
footer a{color:var(--muted);text-decoration:underline;text-underline-offset:3px}
footer a:hover,footer a:focus-visible{color:var(--fg)}
main.doc{justify-content:flex-start;padding:0}
article{inline-size:100%;max-inline-size:44em;margin:0 auto;padding:40px 16px 56px;text-align:start;overflow-wrap:anywhere}
article h1{font-size:26px;margin-block-end:18px}
article h2{font-size:19px;margin:26px 0 8px}
article h3{font-size:16px;margin:20px 0 6px}
article p,article ul,article ol,article address{margin:0 0 12px;font-style:normal}
article a{color:inherit}
.back{display:inline-block;margin-block-end:22px;color:var(--muted)}
`;

function soonHead(lang: string, title: string): string {
  const dir = lang.toLowerCase().startsWith('ar') ? 'rtl' : 'ltr';
  return `<!doctype html>
<html lang="${escapeHtml(lang)}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)}</title>
<style>${SOON_STYLE}</style>
</head>
<body>
`;
}

function soonFoot(links: readonly ComingSoonLink[]): string {
  if (links.length === 0) return '';
  return `<footer>${links.map((link) => `<a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a>`).join('')}</footer>\n`;
}

/**
 * What every public door of a customer address answers while its owner has
 * it "coming soon" (`surfaces/coming-soon.ts`): the business's name and logo,
 * one heading, the owner's message, the opening day, and links to the legal
 * notice and the privacy text the engine serves from the legal-text store.
 * No script, nothing that names the platform, `noindex`.
 */
export function renderComingSoonPage(input: ComingSoonPageInput): string {
  const { t } = input;
  const heading = t('studio:surfacePages.comingSoon.title', 'Opening soon');
  const title = input.businessName === null ? heading : `${input.businessName} · ${heading}`;
  const mark =
    input.logo !== null
      ? `<img class="logo" src="${escapeHtml(input.logo)}" alt="">`
      : input.businessName === null
        ? ''
        : `<span class="mark" aria-hidden="true">${escapeHtml(initialOf(input.businessName))}</span>`;
  const venue = mark === '' && input.businessName === null ? '' : `<div class="venue">${mark}${input.businessName === null ? '' : `<span>${escapeHtml(input.businessName)}</span>`}</div>\n`;
  const message = input.message === null ? '' : `<p class="message">${escapeHtml(input.message)}</p>\n`;
  const opens = input.opensOn === null ? '' : `<p class="opens">${escapeHtml(t('studio:surfacePages.comingSoon.opens', 'Opens on {date}', { date: input.opensOn }))}</p>\n`;
  return `${soonHead(input.lang, title)}<main>
${venue}<h1>${escapeHtml(heading)}</h1>
${message}${opens}</main>
${soonFoot(input.links)}</body>
</html>
`;
}

/** A block of a legal text, as `@adminium/legal-kit`'s `parse()` reads it. */
export type LegalBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  | { kind: 'para'; text: readonly LegalInline[] }
  | { kind: 'list'; ordered: boolean; items: readonly (readonly LegalInline[])[] };
export type LegalInline = { kind: 'text'; text: string } | { kind: 'link'; text: string; href: string };

export interface ComingSoonLegalInput {
  /** The page's heading: "Legal notice" or "Privacy". */
  heading: string;
  /** The identity lines drawn above a legal notice's text, each already labelled; empty for none. */
  identity: readonly string[];
  blocks: readonly LegalBlock[];
  /** Where "Back" goes: the address's own coming-soon page. */
  back: string;
  links: readonly ComingSoonLink[];
  lang: string;
  t: (key: string, fallback: string, args?: Record<string, unknown>) => string;
}

function inlineHtml(parts: readonly LegalInline[]): string {
  // `parse()` hands out only web, e-mail and phone addresses as links; every word is text.
  return parts.map((part) => (part.kind === 'link' ? `<a href="${escapeHtml(part.href)}" rel="noopener noreferrer">${escapeHtml(part.text)}</a>` : escapeHtml(part.text))).join('');
}

/** A legal text of a coming-soon address, drawn by the engine: the app's own pages are not loaded until it opens. */
export function renderComingSoonLegal(input: ComingSoonLegalInput): string {
  const { t } = input;
  // The page's own heading is the h1: the text's headings sit one below it.
  const body = input.blocks
    .map((block) => {
      if (block.kind === 'heading') {
        const level = Math.min(3, block.level + 1);
        return `<h${String(level)}>${escapeHtml(block.text)}</h${String(level)}>`;
      }
      if (block.kind === 'para') return `<p>${inlineHtml(block.text)}</p>`;
      const tag = block.ordered ? 'ol' : 'ul';
      return `<${tag}>${block.items.map((item) => `<li>${inlineHtml(item)}</li>`).join('')}</${tag}>`;
    })
    .join('\n');
  const identity = input.identity.length === 0 ? '' : `<address>${input.identity.map((line) => escapeHtml(line)).join('<br>')}</address>\n`;
  return `${soonHead(input.lang, input.heading)}<main class="doc">
<article>
<a class="back" href="${escapeHtml(input.back)}">${escapeHtml(t('studio:surfacePages.comingSoon.back', 'Back'))}</a>
<h1>${escapeHtml(input.heading)}</h1>
${identity}${body}
</article>
</main>
${soonFoot(input.links)}</body>
</html>
`;
}

export interface PreviewBarInput {
  /** Where "End preview" goes. */
  end: string;
  t: (key: string, fallback: string, args?: Record<string, unknown>) => string;
}

/**
 * The bar drawn at the foot of every page a staff preview of a coming-soon
 * address opens: HTML and one style element, no script (the page's policy
 * allows inline style). Orders placed while previewing are real, and it says so.
 */
export function previewBarHtml(input: PreviewBarInput): string {
  const { t } = input;
  return `<div id="adminium-preview-bar" role="status" style="position:fixed;inset-inline:0;inset-block-end:0;z-index:2147483647;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 14px;padding:8px 14px;background:#191920;color:#fff;font:600 13px/1.4 system-ui,-apple-system,'Segoe UI',Roboto,'Noto Sans','Noto Sans Arabic',sans-serif;text-align:center"><span>${escapeHtml(t('studio:surfacePages.comingSoon.barTitle', 'Preview — not live yet.'))}</span><span style="font-weight:500;color:#f6c88f">${escapeHtml(t('studio:surfacePages.comingSoon.barOrders', 'Orders placed here are real.'))}</span><a href="${escapeHtml(input.end)}" style="color:#fff;text-decoration:underline">${escapeHtml(t('studio:surfacePages.comingSoon.barEnd', 'End preview'))}</a></div>`;
}

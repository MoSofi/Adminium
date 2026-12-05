// SPDX-License-Identifier: AGPL-3.0-only
/**
 * AN IN-SITE PAGE'S OWN HEAD (from Adminium 0.3.91).
 *
 * An app whose skin contract names `pages.prefix` (Maker Shop `/p/`) shows the
 * install's live Landing pages inside itself, at `<mount><prefix><address>`.
 * Its page is the app's one `index.html`, whose head names the site: a
 * crawler or a link preview that runs no script would read the site's title
 * on every page. So when the address names a live page of that install, on a
 * surface that shows its pages to anyone (`showsPagesToAnyone`), the page is
 * sent with that page's head:
 *
 *   <title>{page title} — {site name}</title>       (the page title alone with no site name)
 *   <meta name="description" content="{description}">
 *   <meta property="og:title" content="{page title}">
 *   <meta property="og:description" content="{description}">
 *   <link rel="canonical" href="{its /x/pages/<address> URL}">   and og:url, only while the
 *                                                                  pages door serves this very page
 *
 * The title is the skin kit's `pageHeadTitle` (`usePageHead`), so the head
 * the server sends and the one the script sets agree. The site name is the
 * operator's name for the app when set, else the `<title>` the build ships.
 * Every value is HTML-escaped; the tags the build had for the same things
 * are taken out so each is said once. A draft, an unknown page, a gated
 * surface or an app without `pages.prefix` gets the file as it is.
 */

/** What an in-site page's head says. */
export interface InSitePageHead {
  title: string;
  description: string;
  /** The page's address under the pages door, absolute; null when the door does not serve this page. */
  canonical: string | null;
}

const ESCAPES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Text as HTML text or a quoted attribute value. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c]!);
}

/** The few entities a build's `<title>` carries, as text. */
function unescapeHtml(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/** The tab's title for a page: the skin kit's `pageHeadTitle`, the same words. */
export function pageHeadTitle(title: string, siteName?: string | null): string {
  const site = typeof siteName === 'string' ? siteName.trim() : '';
  return site === '' || site === title ? title : `${title} — ${site}`;
}

const TITLE_RE = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i;
/** Tags this head says itself, taken out of the build's head first. */
const OWN_TAGS = [
  /<meta\b[^>]*\b(?:name|property)\s*=\s*["']?(?:description|og:title|og:description|og:url)(?=["'\s/>])[^>]*>[ \t]*\r?\n?/gi,
  /<link\b[^>]*\brel\s*=\s*["']?canonical(?=["'\s/>])[^>]*>[ \t]*\r?\n?/gi,
];

/**
 * The page with this head, or null when the file is not one it can be said
 * of (no `</head>`). `siteName` is the operator's name for the app; absent,
 * the build's own `<title>` names the site.
 */
export function withPageHead(html: string, head: InSitePageHead, siteName: string | null): string | null {
  const end = html.search(/<\/head\s*>/i);
  if (end === -1) return null;
  let top = html.slice(0, end);
  const built = TITLE_RE.exec(top);
  const site = siteName ?? (built === null ? null : unescapeHtml(built[1]!).trim());
  for (const tag of OWN_TAGS) top = top.replace(tag, '');
  const title = `<title>${escapeHtml(pageHeadTitle(head.title, site))}</title>`;
  const tags: string[] = [];
  if (head.description !== '') tags.push(`<meta name="description" content="${escapeHtml(head.description)}">`);
  tags.push(`<meta property="og:title" content="${escapeHtml(head.title)}">`);
  if (head.description !== '') tags.push(`<meta property="og:description" content="${escapeHtml(head.description)}">`);
  if (head.canonical !== null) {
    tags.push(`<link rel="canonical" href="${escapeHtml(head.canonical)}">`);
    tags.push(`<meta property="og:url" content="${escapeHtml(head.canonical)}">`);
  }
  if (TITLE_RE.test(top)) top = top.replace(TITLE_RE, () => title);
  else tags.unshift(title);
  return `${top}${tags.join('')}${html.slice(end)}`;
}

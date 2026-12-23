// SPDX-License-Identifier: MIT
/**
 * A FORM ON A SERVED PAGE, POSTED AS A BROWSER WOULD. A test that writes the
 * post's headers by hand says what it hopes a browser sends. What a browser
 * sends hangs on the page: its referrer policy decides whether a plain form's
 * `Origin` is the page's own or `null` (Fetch, "append a request `Origin`
 * header"), and a form carries no header a script could have set.
 */
export interface ServedPage {
  /** The whole address the page was opened at. */
  url: string;
  headers: Record<string, unknown>;
  body: string;
}

export interface BrowserPost {
  method: 'POST';
  /** The path to post to. */
  url: string;
  headers: Record<string, string>;
  payload: string;
}

const attribute = (tag: string, name: string): string | null =>
  new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1]?.replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&') ?? null;

/** The `Origin` a browser puts on a form's post from this page. */
export function originOfPost(page: ServedPage, to: URL): string {
  const from = new URL(page.url);
  switch (String(page.headers['referrer-policy'] ?? 'strict-origin-when-cross-origin')) {
    case 'no-referrer':
      return 'null';
    case 'same-origin':
      return from.origin === to.origin ? from.origin : 'null';
    case 'unsafe-url':
    case 'origin':
    case 'origin-when-cross-origin':
      return from.origin;
    default:
      return from.protocol === 'https:' && to.protocol !== 'https:' ? 'null' : from.origin;
  }
}

/** Pressing the button of the page's form that posts to an address ending in `ending`. */
export function pressForm(page: ServedPage, ending: string, cookie?: string): BrowserPost {
  const form = [...page.body.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)].map(([whole]) => whole).find((whole) => (attribute(whole, 'action') ?? '').endsWith(ending));
  if (form === undefined) throw new Error(`The page has no form that posts to …${ending}.`);
  const to = new URL(attribute(form, 'action')!, page.url);
  const fields = [...form.matchAll(/<input\b[^>]*>/g)].map(([input]) => [attribute(input, 'name'), attribute(input, 'value') ?? ''] as const).filter(([name]) => name !== null);
  const plain = attribute(form, 'enctype') === 'text/plain';
  return {
    method: 'POST',
    url: `${to.pathname}${to.search}`,
    headers: {
      host: to.host,
      origin: originOfPost(page, to),
      'sec-fetch-site': new URL(page.url).origin === to.origin ? 'same-origin' : 'cross-site',
      'sec-fetch-mode': 'navigate',
      'sec-fetch-dest': 'document',
      'content-type': plain ? 'text/plain' : 'application/x-www-form-urlencoded',
      ...(cookie === undefined ? {} : { cookie }),
    },
    payload: plain ? fields.map(([name, value]) => `${name!}=${value}\r\n`).join('') : new URLSearchParams(fields.map(([name, value]) => [name!, value])).toString(),
  };
}

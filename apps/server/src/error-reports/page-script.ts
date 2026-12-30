// SPDX-License-Identifier: MIT
/**
 * The script that gives a customer page's uncaught errors to this server.
 *
 * A page is sent with it only while the operator has switched error reports on
 * WITH visitors' browsers (`reports.ts`): the deployment's owner said yes, and
 * it is outside the countries where each visitor would have to be asked.
 * Otherwise the page leaves as it always did and the two addresses answer 404.
 *
 * It sets nothing, reads nothing of the page and stores nothing on the
 * device: it waits for an error, and sends its name, words and stack to the
 * address the page itself came from. The server keeps of it what `browser.ts`
 * says. Five a page at most.
 *
 * It lies under `/x/assets/` because that is the one place the strangers'
 * pages' policy allows a script from; an app's own page allows it as a file
 * of its own host.
 */
export const PAGE_ERRORS_SCRIPT = '/x/assets/errors.js';
export const PAGE_ERRORS_DOOR = '/x/errors';

export const PAGE_ERRORS_SOURCE = `(function () {
  var tag = document.currentScript, app = tag.getAttribute('data-app') || undefined, screen = tag.getAttribute('data-screen') || undefined, left = 5;
  function give(error) {
    if (left === 0 || !(error instanceof Error) || !error.stack) return;
    left -= 1;
    var body = JSON.stringify({ name: String(error.name).slice(0, 100), message: String(error.message).slice(0, 2000), stack: String(error.stack).slice(0, 16000), app: app, screen: screen });
    fetch('${PAGE_ERRORS_DOOR}', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'omit', keepalive: body.length < 50000, body: body }).catch(function () {});
  }
  addEventListener('error', function (event) { give(event.error); });
  addEventListener('unhandledrejection', function (event) { give(event.reason); });
})();
`;

/** The patterns of the strangers' pages this server has drawn with the script: the only ones their errors may name. */
const drawn = new Set<string>();
export const isDrawnPage = (pattern: string): boolean => drawn.has(pattern);

const attr = (value: string): string => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * The page with the script as the first thing in its head, so it is there
 * before the page's own code runs. As it was when the page has no head.
 */
export function withPageErrors(html: string, page: { app: string } | { screen: string | undefined }): string {
  const at = /<head(\s[^>]*)?>/i.exec(html);
  if (at === null) return html;
  let about = '';
  if ('app' in page) about = ` data-app="${attr(page.app)}"`;
  else if (page.screen !== undefined) {
    drawn.add(page.screen);
    about = ` data-screen="${attr(page.screen)}"`;
  }
  const end = at.index + at[0].length;
  return `${html.slice(0, end)}<script src="${PAGE_ERRORS_SCRIPT}"${about}></script>${html.slice(end)}`;
}

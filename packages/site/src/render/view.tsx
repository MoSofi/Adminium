// SPDX-License-Identifier: MIT
/**
 * A SITE PAGE, DRAWN: the one renderer the visitor's page, the canvas's
 * three frames and the static demo all use, so the canvas looks exactly like
 * what a visitor sees.
 *
 * - EAGER: every part is imported here; a host that wants lazy loading
 *   splits around `SiteView` itself (the `/x/` loader does). Static rendering
 *   (`react-dom/static`'s `prerender`) draws it whole, with no fallbacks.
 * - TEXT AS TEXT, links made by one function (`href.ts`), pictures only
 *   through the host's slot, no `dangerouslySetInnerHTML`, no inline script.
 * - THE LOOK is `site.css` on the theme's tokens, set on this root only
 *   (`.site-root`, never `:root`), which is also the container the frames'
 *   queries measure.
 * - The page drawn is the header (unless the page hides it), the page's
 *   sections in `<main>`, the footer, then the host's banner.
 */
import type { CSSProperties } from 'react';

import type { SiteDocument, SitePage } from '../document.js';
import { directionOf } from '../links.js';
import { themeVariables } from '../theme.js';
import { pageLanguage, wordText } from '../words.js';
import type { Ctx, SiteViewProps } from './context.js';
import { Section } from './elements.js';

/** The page a view draws: the one asked for, else the site's "not found" page, else none. */
export function pageToDraw(document: SiteDocument, page: string): SitePage | null {
  return document.pages.find((one) => one.id === page) ?? document.pages.find((one) => one.id === document.notFound) ?? null;
}

export function SiteView(props: SiteViewProps) {
  const { document, mode } = props;
  const page = pageToDraw(document, props.page);
  if (page === null) return null;
  const language = pageLanguage(page, props.language);
  const ctx: Ctx = {
    props,
    doc: document,
    language,
    canvas: mode === 'canvas',
    row: null,
    entry: null,
    text: (key) => wordText(document, key, language),
  };
  const scheme = props.scheme ?? 'light';
  const style = props.inlineTheme !== false && document.theme !== undefined ? (themeVariables(document.theme, scheme) as CSSProperties) : undefined;
  const sections = page.sections.map((section) => <Section key={section.id} section={section} ctx={ctx} />);
  const className = ['site-root', `site-mode-${mode}`, props.className].filter(Boolean).join(' ');
  return (
    <div className={className} lang={language} dir={props.dir ?? directionOf(language)} data-scheme={scheme} {...(style === undefined ? {} : { style })}>
      {document.header !== undefined && page.hideHeader !== true ? <Section section={document.header} ctx={ctx} as="header" /> : null}
      {props.landmark === false ? <div className="site-main">{sections}</div> : <main className="site-main">{sections}</main>}
      {document.footer !== undefined && page.hideFooter !== true ? <Section section={document.footer} ctx={ctx} as="footer" /> : null}
      {props.slots?.banner?.() ?? null}
    </div>
  );
}

/**
 * The theme as a stylesheet, for a build that can't set it through React
 * (a static page under `style-src 'self'`): both schemes, dark under
 * `[data-scheme="dark"]`. Only typed, built values reach it.
 */
export function themeCss(document: SiteDocument, selector = '.site-root'): string {
  if (document.theme === undefined) return '';
  const block = (vars: Record<string, string>) =>
    Object.entries(vars)
      .map(([name, value]) => `${name}:${value}`)
      .join(';');
  const light = `${selector}{${block(themeVariables(document.theme, 'light'))}}`;
  const dark = document.theme.colors.dark === undefined ? '' : `\n${selector}[data-scheme="dark"]{${block(themeVariables(document.theme, 'dark'))}}`;
  return light + dark;
}

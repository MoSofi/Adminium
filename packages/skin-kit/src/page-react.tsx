// SPDX-License-Identifier: MIT
/**
 * A PAGE, DRAWN (kit 1.3): a page in the shop as React elements, in the
 * app's tokens, for an app's customer side. One renderer for a Landing page
 * the owner made on the dashboard and for a skin's own page: the site
 * format's (`@adminiumjs/site/render`), the one the engine draws visitors'
 * pages with.
 *
 *  - Either format goes in as it is read: a site-format page, or a version 1
 *    page (converted here first, `site-page.ts`). One that can't be read
 *    draws the app's `fallback`, and so does a throw (the view's own
 *    boundary).
 *  - Every text is a text node. Nothing becomes markup, no `style` attribute
 *    is written, no handler attached.
 *  - Links go through the app's `renderLink` only: an `https:` address
 *    checked again with the URL parser (`external: true`), another page as the
 *    route id `page:<address>` (a link whose page isn't there is left out),
 *    and, on a skin's page, a route id the app's contract lists.
 *  - Pictures come only from `pictureUrl` (a served page's picture is its
 *    address already), and only as a path on this site (`/…`).
 *  - One `h1`: the page's main heading, else its title for screen readers.
 *  - The look is `page.css` (`@adminiumjs/skin-kit/page.css`): the site
 *    format's rules, on the app's shared tokens, so a skin's colours, radii,
 *    shadows and faces reach the page.
 */
import { Component, useEffect, type ReactNode } from 'react';
import { nodesOf, type SiteLink } from '@adminium/site';
import { SiteView, type SiteSlots } from '@adminium/site/render';

import { isPageHref, PAGE_ADDRESS_RE, PAGE_LANGUAGE_RE, SAME_SITE_PATH_RE } from './page.js';
import { readShopPage, shopPageHead } from './site-page.js';

/** What a link the skin or a page draws is given; the app draws it with its own router. */
export interface SkinLinkProps {
  /** A route id (`shop`, `page:<address>`), an app-checked target (`https:…`, `mailto:…`), or `#sk-<anchor>`. */
  to: string;
  external: boolean;
  className?: string;
  label?: string;
  children: ReactNode;
}

export interface PageViewProps {
  /** The page, as read (either format): checked here before anything is drawn. */
  page: unknown;
  /** A Landing page served to the shop, or a page of a skin package. */
  kind: 'served' | 'skin';
  /** The page's language and direction; by default its own language, and that language's direction. */
  language?: string;
  dir?: 'ltr' | 'rtl';
  /** A picture's address, by its file; null leaves the picture out. By default the file itself (a served page's). */
  pictureUrl?: (file: string) => string | null;
  /** Another page, by a link's key: `page:<address>` to draw it, null to leave the link out. By default `page:<key>`. */
  pageRoute?: (key: string) => string | null;
  /** A skin's page: the app's route ids a `route` link may name. */
  routes?: readonly string[];
  renderLink: (props: SkinLinkProps) => ReactNode;
  /** A feature's icon, by its name on the closed list; absent, no icon. */
  renderIcon?: (name: string, className: string | undefined) => ReactNode;
  /** What the app draws for a page that can't be drawn: its own "not available". */
  fallback: ReactNode;
}

/** The route id another page is drawn by. */
const PAGE_ROUTE_RE = /^page:([a-z0-9-]{1,80})$/;

class PageBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Where a link goes, as the app's link is given it; null when it goes nowhere it may. */
function linkOf(link: SiteLink, props: PageViewProps): { to: string; external: boolean } | null {
  if (link.kind === 'url') return isPageHref(link.href) ? { to: link.href, external: true } : null;
  if (link.kind === 'page') {
    const route = props.pageRoute === undefined ? `page:${link.page}` : props.pageRoute(link.page);
    const m = route === null ? null : PAGE_ROUTE_RE.exec(route);
    return m !== null && PAGE_ADDRESS_RE.test(m[1] ?? '') ? { to: route as string, external: false } : null;
  }
  if (link.kind === 'route' && props.kind === 'skin' && (props.routes ?? []).includes(link.route)) return { to: link.route, external: false };
  return null;
}

/** What the site renderer is handed: the app's pictures, links and icons. */
function slotsOf(props: PageViewProps): SiteSlots {
  return {
    picture: (picture, { alt }) => {
      const url = props.pictureUrl === undefined ? picture.src : props.pictureUrl(picture.src);
      return typeof url === 'string' && SAME_SITE_PATH_RE.test(url) ? <img className="kit-page-img" src={url} alt={alt} loading="lazy" decoding="async" /> : null;
    },
    link: (link, { className, children }) => {
      const target = linkOf(link, props);
      if (target === null) return null;
      const button = className?.split(' ').includes('site-button') === true;
      return <>{props.renderLink({ ...target, className: button ? `${className ?? ''} kit-page-button` : (className ?? 'kit-page-link'), children })}</>;
    },
    ...(props.renderIcon === undefined ? {} : { icon: (name: string) => props.renderIcon?.(name, 'kit-page-icon') }),
  };
}

function Page({ props }: { props: PageViewProps }): ReactNode {
  const read = readShopPage(props.page, { kind: props.kind, ...(props.language === undefined ? {} : { language: props.language }), ...(props.routes === undefined ? {} : { routes: props.routes }) });
  if (!read.ok) return props.fallback;
  const lang = PAGE_LANGUAGE_RE.test(read.language) ? { lang: read.language } : {};
  const dir = props.dir ?? read.dir;
  let main = false;
  for (const place of nodesOf(read.document)) if (place.node.kind === 'text' && place.node.as === 'heading' && place.node.level === 1) main = true;
  return (
    <article className="kit-page kit-page-site" data-kit-page={props.kind} data-format={read.format} dir={dir} {...lang}>
      {main ? null : <h1 className="kit-page-hidden">{read.title}</h1>}
      <SiteView document={read.document} page={read.page.id} language={read.language} dir={dir} mode="visitor" inlineTheme={false} landmark={false} className="kit-page-sheet" slots={slotsOf(props)} />
    </article>
  );
}

/** A page, drawn from its document; the app's `fallback` when it can't be. */
export function PageView(props: PageViewProps): ReactNode {
  return (
    <PageBoundary fallback={props.fallback}>
      <Page props={props} />
    </PageBoundary>
  );
}

/** The tab's title for a page: its title, then the site's name after a dash; the title alone with no name. */
export function pageHeadTitle(title: string, siteName?: string | null): string {
  const site = typeof siteName === 'string' ? siteName.trim() : '';
  return site === '' || site === title ? title : `${title} — ${site}`;
}

/**
 * Set the document's title and its `description` meta for a page while it is
 * drawn, and put back what was there when it goes (or another page takes its
 * place): `usePageHead(page, siteName)` beside `<PageView page={page} …>`.
 * A page that is null or undefined (still loading, or none) leaves the head
 * as it is. From kit 1.3 a site-format page goes in as it is read too: its
 * title and description in `language` (by default its own). Adminium serves a live page's head on its own address too
 * (0.3.91), so a crawler that runs no script reads the same. From 0.3.91.
 */
export function usePageHead(page: { title: string; description?: string | null | undefined } | { v: 2 } | null | undefined, siteName?: string | null, doc?: Document, language?: string): void {
  const head = page === null || page === undefined ? null : shopPageHead(page, language);
  const title = head === null ? null : head.title;
  const description = head === null ? null : head.description;
  useEffect(() => {
    if (title === null) return undefined;
    const d = doc ?? document;
    const beforeTitle = d.title;
    d.title = pageHeadTitle(title, siteName);
    let meta = d.head.querySelector<HTMLMetaElement>('meta[name="description"]');
    const made = meta === null && description !== '';
    const beforeDescription = meta?.content ?? null;
    if (meta === null && made) {
      meta = d.createElement('meta');
      meta.name = 'description';
      d.head.append(meta);
    }
    if (meta !== null && description !== null && description !== '') meta.content = description;
    const held = meta;
    return () => {
      d.title = beforeTitle;
      if (held === null) return;
      if (made) held.remove();
      else if (beforeDescription !== null) held.content = beforeDescription;
    };
  }, [title, description, siteName, doc]);
}

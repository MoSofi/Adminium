// SPDX-License-Identifier: MIT
/**
 * A PAGE, DRAWN (kit 1.1): a page document (`page.ts`) as React elements, in
 * the app's tokens, for an app's customer side. One renderer for a Landing
 * page the owner made on the dashboard and for a skin's own page.
 *
 *  - The document is checked again here, at render; one that fails draws the
 *    app's `fallback`, and so does a throw (the view's own boundary).
 *  - Every text is a text node; paragraphs split at a blank line. Nothing
 *    becomes markup, no `style` attribute is written, no handler attached.
 *  - Links go through the app's `renderLink` only: an `https:` address
 *    checked again with the URL parser (`external: true`), another page as the
 *    route id `page:<address>` (a button whose page isn't there is left out),
 *    and, on a skin's page, a route id the app's contract lists.
 *  - Pictures come only from `pictureUrl` (a served page's `file` is its
 *    address already), and only as a path on this site (`/…`); no address,
 *    no picture.
 *  - A served page from the app's `_pages/` folder goes in as it is read:
 *    `<PageView page={doc} kind="served" … />`; its language and direction
 *    come from its `language`.
 *  - One `h1`: the first Hero's heading, else the first Heading's, else the
 *    title for screen readers; every other heading is `h2`, an item under a
 *    titled block `h3`.
 *  - The look is `page.css` (`@adminiumjs/skin-kit/page.css`), on the shared
 *    tokens, logical properties only.
 */
import { Component, useEffect, type ReactNode } from 'react';
import { isPageHref, PAGE_ADDRESS_RE, PAGE_LANGUAGE_RE, pageDirection, pageMainHeading, pageParagraphs, SAME_SITE_PATH_RE, validatePage, type PageBlock, type PageBlockOf, type PageDocument, type PageLink, type PagePicture } from './page.js';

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
  /** The page document, as read: checked here before anything is drawn. */
  page: unknown;
  /** A Landing page served to the shop, or a page of a skin package. */
  kind: 'served' | 'skin';
  /** The page's language and direction; by default its own `language`, and that language's direction. */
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

interface Context {
  props: PageViewProps;
  main: string | null;
}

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
function linkOf(link: PageLink, ctx: Context): { to: string; external: boolean } | null {
  if (link.kind === 'url') return isPageHref(link.href) ? { to: link.href, external: true } : null;
  if (link.kind === 'page') {
    const route = ctx.props.pageRoute === undefined ? `page:${link.key}` : ctx.props.pageRoute(link.key);
    const m = route === null ? null : PAGE_ROUTE_RE.exec(route);
    return m !== null && PAGE_ADDRESS_RE.test(m[1] ?? '') ? { to: route as string, external: false } : null;
  }
  if (link.kind === 'route' && ctx.props.kind === 'skin' && (ctx.props.routes ?? []).includes(link.to)) return { to: link.to, external: false };
  return null;
}

function Button({ label, link, ctx }: { label: string; link: PageLink; ctx: Context }): ReactNode {
  const target = linkOf(link, ctx);
  if (target === null) return null;
  return <>{ctx.props.renderLink({ ...target, className: 'kit-page-button', children: label })}</>;
}

function Paragraphs({ text, className }: { text: string; className: string }): ReactNode {
  return (
    <>
      {pageParagraphs(text).map((part, i) => (
        <p key={i} className={className}>
          {part}
        </p>
      ))}
    </>
  );
}

/** A picture's address, when the app gives one that is a path on this site. */
function urlOf(picture: PagePicture, ctx: Context): string | null {
  const url = ctx.props.pictureUrl === undefined ? picture.file : ctx.props.pictureUrl(picture.file);
  return typeof url === 'string' && SAME_SITE_PATH_RE.test(url) ? url : null;
}

function Picture({ picture, className, ctx }: { picture: PagePicture; className: string; ctx: Context }): ReactNode {
  const url = urlOf(picture, ctx);
  if (url === null) return null;
  const alt = 'alt' in picture ? picture.alt : '';
  return <img className={className} src={url} alt={alt} loading="lazy" decoding="async" />;
}

function Hero({ block, ctx }: { block: PageBlockOf<'hero'>; ctx: Context }): ReactNode {
  const Heading = ctx.main === block.id ? 'h1' : 'h2';
  const pictured = block.picture !== undefined && urlOf(block.picture, ctx) !== null;
  return (
    <section className="kit-page-hero" {...(pictured ? { 'data-pictured': '' } : {})}>
      {pictured && block.picture !== undefined ? <Picture picture={block.picture} className="kit-page-hero-picture" ctx={ctx} /> : null}
      <div className="kit-page-hero-words">
        <Heading className="kit-page-display">{block.heading}</Heading>
        <Paragraphs text={block.text} className="kit-page-lead" />
        {block.button === undefined ? null : <Button label={block.button.label} link={block.button.link} ctx={ctx} />}
      </div>
    </section>
  );
}

function blockOf(block: PageBlock, ctx: Context): ReactNode {
  switch (block.kind) {
    case 'hero':
      return <Hero block={block} ctx={ctx} />;
    case 'heading': {
      const main = ctx.main === block.id;
      const Heading = main ? 'h1' : 'h2';
      return <Heading className={main ? 'kit-page-display' : 'kit-page-title'}>{block.text}</Heading>;
    }
    case 'text':
      return (
        <div className="kit-page-text">
          <Paragraphs text={block.text} className="kit-page-body" />
        </div>
      );
    case 'picture': {
      if (urlOf(block.picture, ctx) === null) return null;
      return (
        <figure className="kit-page-figure">
          <Picture picture={block.picture} className="kit-page-picture" ctx={ctx} />
        </figure>
      );
    }
    case 'button': {
      const drawn = <Button label={block.label} link={block.link} ctx={ctx} />;
      return linkOf(block.link, ctx) === null ? null : <div className="kit-page-actions">{drawn}</div>;
    }
    case 'columns':
      return (
        <div className="kit-page-columns" data-count={block.columns.length}>
          {block.columns.map((one, i) => (
            <div key={i} className="kit-page-column">
              {one.picture === undefined ? null : <Picture picture={one.picture} className="kit-page-column-picture" ctx={ctx} />}
              {one.heading === undefined ? null : <h2 className="kit-page-item-title">{one.heading}</h2>}
              <Paragraphs text={one.text} className="kit-page-item-text" />
            </div>
          ))}
        </div>
      );
    case 'features': {
      const Item = block.title === undefined ? 'h2' : 'h3';
      return (
        <section className="kit-page-features">
          {block.title === undefined ? null : <h2 className="kit-page-title">{block.title}</h2>}
          <ul className="kit-page-feature-list">
            {block.items.map((item, i) => (
              <li key={i} className="kit-page-feature">
                {item.icon === undefined || ctx.props.renderIcon === undefined ? null : (
                  <span className="kit-page-feature-icon" aria-hidden="true">
                    {ctx.props.renderIcon(item.icon, 'kit-page-icon')}
                  </span>
                )}
                <span className="kit-page-feature-words">
                  <Item className="kit-page-item-title">{item.heading}</Item>
                  <Paragraphs text={item.text} className="kit-page-item-text" />
                </span>
              </li>
            ))}
          </ul>
        </section>
      );
    }
    case 'quote':
      return (
        <figure className="kit-page-quote">
          <blockquote className="kit-page-quote-text">
            <Paragraphs text={block.text} className="kit-page-quote-line" />
          </blockquote>
          <figcaption className="kit-page-quote-who">{block.who}</figcaption>
        </figure>
      );
    case 'questions':
      return (
        <section className="kit-page-questions">
          <h2 className="kit-page-title">{block.title}</h2>
          <div className="kit-page-question-list">
            {block.items.map((item, i) => (
              <details key={i} className="kit-page-question">
                <summary className="kit-page-question-summary">{item.question}</summary>
                <Paragraphs text={item.answer} className="kit-page-answer" />
              </details>
            ))}
          </div>
        </section>
      );
    case 'spacer':
      return <div className="kit-page-spacer" data-size={block.size} aria-hidden="true" />;
  }
}

function Page({ props }: { props: PageViewProps }): ReactNode {
  const checked = validatePage(props.page, { kind: props.kind, ...(props.routes === undefined ? {} : { routes: props.routes }) });
  if (!checked.ok) return props.fallback;
  const page: PageDocument = checked.page;
  const ctx: Context = { props, main: pageMainHeading(page).block };
  const language = props.language ?? page.language;
  const lang = language !== undefined && PAGE_LANGUAGE_RE.test(language) ? { lang: language } : {};
  const dir = props.dir ?? pageDirection(language);
  return (
    <article className="kit-page" data-kit-page={props.kind} dir={dir === 'rtl' ? 'rtl' : 'ltr'} {...lang}>
      {ctx.main === null ? <h1 className="kit-page-hidden">{page.title}</h1> : null}
      {page.blocks.map((block) => {
        const drawn = blockOf(block, ctx);
        return drawn === null ? null : (
          <div key={block.id} className="kit-page-block" data-kind={block.kind}>
            {drawn}
          </div>
        );
      })}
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
 * as it is. Adminium serves a live page's head on its own address too
 * (0.3.91), so a crawler that runs no script reads the same. From 0.3.91.
 */
export function usePageHead(page: { title: string; description?: string | null | undefined } | null | undefined, siteName?: string | null, doc?: Document): void {
  const title = page === null || page === undefined ? null : page.title;
  const description = page === null || page === undefined ? null : (page.description ?? '');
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

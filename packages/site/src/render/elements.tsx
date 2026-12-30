// SPDX-License-Identifier: MIT
/**
 * THE ELEMENTS, DRAWN. Every text is a text node (a line break in a
 * paragraph a `<br>`, a rich word's runs `<strong>`, `<em>` and links); no
 * markup is made from a word, no `style` attribute is written, no handler is
 * attached. An element kind this version doesn't know is skipped for a
 * visitor and shown as a marked box on the canvas (the lenient read).
 *
 * On the canvas every node carries `data-node-id` (and `data-ai` while an
 * assistant's mark is on it); the canvas draws selection and chips around
 * them by itself.
 */
import { Fragment, type ReactNode } from 'react';

import { filmPerSheet, type FormElement, type SiteFilm, type SiteElement, type SiteElementOf, type SiteNode, type SitePicture, type SiteSection } from '../document.js';
import { isClickName } from '../links.js';
import { styleClasses } from '../resolve.js';
import { rowText } from '../words.js';
import { formAnchor, type Ctx, type SiteRow } from './context.js';
import { hostLink, hrefOf, isExternal } from './href.js';
import { Part } from './parts.js';
import { ByWord, figureClass, isFigure, Paragraphs, Words } from './text.js';

/** The attributes every drawn node carries: its classes, and on the canvas its id and marks. */
export function nodeProps(node: SiteNode, ctx: Ctx, base: string): { className: string; 'data-node-id'?: string; 'data-ai'?: string; 'data-template'?: string } {
  const className = [base, ...styleClasses(node)].join(' ');
  if (!ctx.canvas) return { className };
  return { className, 'data-node-id': node.id, ...(node.ai === true ? { 'data-ai': 'true' } : {}), ...(node.origin === 'template' ? { 'data-template': 'true' } : {}) };
}

/** A film's sheet, as classes: how many frames stand side by side, and how many lie on it. */
const filmClasses = (film: SiteFilm): string => ['site-film', `site-film-columns-${film.columns}`, `site-film-count-${filmPerSheet(film)}`, ...(film.sheets === undefined ? [] : ['site-film-long']), ...(film.spill === undefined ? [] : ['site-film-spill', `site-film-spill-${film.spill}`])].join(' ');

function Picture({ picture, film, ctx, attrs }: { picture: SitePicture; film?: SiteFilm | undefined; ctx: Ctx; attrs: ReturnType<typeof nodeProps> }) {
  const decorative = 'decorative' in picture;
  const alt = decorative ? '' : ctx.text(picture.alt);
  const drawn = ctx.props.slots?.picture?.(picture, { alt, decorative });
  // The host has no picture to show here: a visitor sees nothing, the canvas the description.
  if (drawn === null && !ctx.canvas) return null;
  return (
    <figure {...attrs} className={film === undefined ? attrs.className : `${attrs.className} ${filmClasses(film)}`}>
      <div className="site-picture-frame" {...(film === undefined ? {} : { 'data-film': `${film.count} ${film.columns} ${filmPerSheet(film)}${film.moves === undefined ? '' : ` ${film.moves.reach}`}` })}>
        {drawn ?? <span className="site-picture-empty">{alt}</span>}
        {(film?.sheets === undefined && film?.moves === undefined) || ctx.canvas ? null : (
          <span className="site-film-sheets" hidden>
            {[...(film.sheets ?? []), ...(film.moves?.pictures ?? [])].map((src) => (
              <Fragment key={src}>{ctx.props.slots?.picture?.({ src, decorative: true }, { alt: '', decorative: true })}</Fragment>
            ))}
          </span>
        )}
      </div>
      {picture.credit !== undefined ? (
        <figcaption className="site-credit">
          <Words id={picture.credit} ctx={ctx} />
        </figcaption>
      ) : null}
    </figure>
  );
}

/** A link's logo in the page's scheme; its words where the host has no picture to show. */
function Logo({ node, ctx }: { node: SiteElementOf<'link'>; ctx: Ctx }) {
  const src = (ctx.props.scheme === 'dark' ? node.logo?.dark : undefined) ?? node.logo?.src ?? '';
  const drawn = ctx.props.slots?.picture?.({ src, alt: node.label }, { alt: ctx.text(node.label), decorative: false });
  return drawn === undefined || drawn === null ? <Words id={node.label} ctx={ctx} /> : <span className="site-logo">{drawn}</span>;
}

function Children({ nodes, ctx }: { nodes: readonly SiteElement[]; ctx: Ctx }) {
  return (
    <>
      {nodes.map((node) => (
        <Element key={node.id} node={node} ctx={ctx} />
      ))}
    </>
  );
}

/** What runs past in one line: drawn twice, so the line has no end; the second is for the eye alone. */
function Ticker({ nodes, ctx }: { nodes: readonly SiteElement[]; ctx: Ctx }) {
  return (
    <>
      <div className="site-run">
        <Children nodes={nodes} ctx={ctx} />
      </div>
      {ctx.canvas ? null : (
        <div className="site-run" aria-hidden="true" inert>
          <Children nodes={nodes} ctx={ctx} />
        </div>
      )}
    </>
  );
}

/** A section: the page's own, or the site's header or footer. */
export function Section({ section, ctx, as = 'section' }: { section: SiteSection; ctx: Ctx; as?: 'section' | 'header' | 'footer' }) {
  const Tag = as;
  return (
    <Tag {...nodeProps(section, ctx, 'site-section')}>
      <div className="site-section-inner">
        <Children nodes={section.children} ctx={ctx} />
      </div>
    </Tag>
  );
}

/** A data element's items: each row drawn with the children as its item. */
function Items({ rows, element, ctx, className }: { rows: SiteRow[]; element: { entry: string; children: SiteElement[] }; ctx: Ctx; className: string }) {
  return (
    <ul className={className}>
      {rows.map((row) => (
        <li key={row.id} className="site-item">
          <Children nodes={element.children} ctx={{ ...ctx, row, entry: element.entry }} />
        </li>
      ))}
    </ul>
  );
}

/** Rows grouped by a column's value, in the order the rows come. */
function groupRows(rows: SiteRow[], by: string): { value: string; rows: SiteRow[] }[] {
  const groups: { value: string; rows: SiteRow[] }[] = [];
  for (const row of rows) {
    const raw = row.values[by];
    const value = raw === null || raw === undefined ? '' : String(raw);
    let group = groups.find((one) => one.value === value);
    if (group === undefined) {
      group = { value, rows: [] };
      groups.push(group);
    }
    group.rows.push(row);
  }
  return groups;
}

function DataElement({ node, ctx }: { node: SiteElementOf<'rows'> | SiteElementOf<'groups'> | SiteElementOf<'board'>; ctx: Ctx }) {
  const rows = ctx.props.slots?.rows?.(node) ?? null;
  const props = nodeProps(node, ctx, `site-${node.kind}`);
  if (rows === null) return ctx.canvas ? <div {...props} data-loading="true" /> : null;
  const shown = node.kind === 'rows' && node.limit !== undefined ? rows.slice(0, node.limit) : rows;
  if (shown.length === 0)
    return node.empty === undefined ? null : (
      <div {...props}>
        <p className="site-empty">
          <Words id={node.empty} ctx={ctx} />
        </p>
      </div>
    );
  if (node.kind === 'rows')
    return (
      <div {...props}>
        <Items rows={shown} element={node} ctx={ctx} className="site-items" />
      </div>
    );
  const groups = groupRows(shown, node.by);
  return (
    <div {...props}>
      {groups.map((group) => (
        <section key={group.value} className="site-group">
          <h3 className="site-group-title">{rowText(ctx.doc, group.value, ctx.language)}</h3>
          <Items rows={group.rows} element={node} ctx={ctx} className="site-items" />
        </section>
      ))}
    </div>
  );
}

function Field({ node, ctx }: { node: SiteElementOf<'field'>; ctx: Ctx }) {
  const props = nodeProps(node, ctx, 'site-field');
  if (ctx.row === null) return ctx.canvas ? <span {...props}>{node.column}</span> : null;
  const value = ctx.row.values[node.column];
  if (value === null || value === undefined || value === '') return null;
  const slots = ctx.props.slots ?? {};
  switch (node.as) {
    case 'picture':
      return ctx.entry === null ? null : <span {...props}>{slots.rowPicture?.(ctx.entry, ctx.row, node.column, '') ?? null}</span>;
    case 'money':
      return <span {...props} className={`${props.className} site-money`}>{slots.money?.(value, undefined) ?? String(value)}</span>;
    case 'date':
      return <span {...props}>{slots.date?.(value) ?? String(value)}</span>;
    default: {
      const text = typeof value === 'object' ? '' : rowText(ctx.doc, String(value), ctx.language);
      return (
        <span {...props} className={isFigure(text) ? `${props.className} site-figure` : props.className}>
          {text}
        </span>
      );
    }
  }
}

/** A form for a visitor through the host's slot; on the canvas without one, a stand-in of its fields. */
function Form({ node, ctx }: { node: FormElement; ctx: Ctx }) {
  const props = nodeProps(node, ctx, 'look' in node && node.look !== undefined ? `site-form site-form-${node.look}` : 'site-form');
  const drawn = ctx.props.slots?.form?.(node, (key) => ctx.text(key), (value) => rowText(ctx.doc, value, ctx.language));
  if (drawn !== undefined && drawn !== null)
    return (
      <div {...props} id={formAnchor(node.id, ctx.props.idPrefix)}>
        {drawn}
      </div>
    );
  if (!ctx.canvas || !('fields' in node)) return null;
  return (
    <div {...props} id={formAnchor(node.id, ctx.props.idPrefix)}>
      {node.fields.map((field) => (
        <div key={field.column} className="site-form-field">
          <span className="site-form-label">
            <Words id={field.label} ctx={ctx} />
          </span>
          <span className={`site-form-input site-form-input-${field.kind}`} />
        </div>
      ))}
      <span className="site-button site-button-primary">
        <Words id={node.submit} ctx={ctx} />
      </span>
    </div>
  );
}

function Nav({ node, ctx }: { node: SiteElementOf<'nav'>; ctx: Ctx }) {
  const ids = node.pages ?? ctx.doc.pages.filter((page) => page.id !== ctx.doc.notFound).map((page) => page.id);
  const items = ids
    .map((id) => ctx.doc.pages.find((page) => page.id === id))
    .filter((page) => page !== undefined)
    .map((page) => {
      const link = { kind: 'page' as const, page: page.id };
      const current = page.id === ctx.props.page;
      const title = ctx.text(page.title);
      const drawn = hostLink(link, ctx, undefined, title, current);
      if (drawn !== undefined) return { page, drawn };
      const href = hrefOf(link, ctx);
      return {
        page,
        drawn:
          href === undefined && !ctx.canvas ? null : (
            <a href={href} {...(current ? { 'aria-current': 'page' as const } : {})}>
              {title}
            </a>
          ),
      };
    })
    .filter((item) => item.drawn !== null);
  return (
    <nav {...nodeProps(node, ctx, node.look === undefined ? 'site-nav' : `site-nav site-nav-${node.look}`)} aria-label={ctx.text(ctx.doc.name) || undefined}>
      <ul>
        {items.map(({ page, drawn }) => (
          <li key={page.id}>{drawn}</li>
        ))}
      </ul>
    </nav>
  );
}

/** One element. */
export function Element({ node, ctx }: { node: SiteElement; ctx: Ctx }): ReactNode {
  switch (node.kind) {
    case 'stack':
      return (
        <div {...nodeProps(node, ctx, 'site-stack')}>
          {node.motion?.ticker === true ? <Ticker nodes={node.children} ctx={ctx} /> : <Children nodes={node.children} ctx={ctx} />}
        </div>
      );
    case 'grid':
      return (
        <div {...nodeProps(node, ctx, 'site-grid')}>
          <Children nodes={node.children} ctx={ctx} />
        </div>
      );
    case 'disclosure':
      return (
        <details {...nodeProps(node, ctx, 'site-disclosure')} {...(ctx.canvas ? { open: true } : {})}>
          <summary className="site-summary">
            <Words id={node.summary} ctx={ctx} />
          </summary>
          <div className="site-disclosure-body">
            <Children nodes={node.children} ctx={ctx} />
          </div>
        </details>
      );
    case 'text': {
      if (node.as === 'heading') {
        const Tag = `h${String(node.level)}` as 'h1';
        return (
          <Tag {...nodeProps(node, ctx, `site-heading site-h${String(node.level)}${figureClass(node.text, ctx)}`)}>
            {node.motion?.appear === 'words' ? <ByWord id={node.text} ctx={ctx} /> : <Words id={node.text} ctx={ctx} />}
          </Tag>
        );
      }
      if (node.as === 'paragraph') return <Paragraphs id={node.text} ctx={ctx} attrs={nodeProps(node, ctx, `site-paragraph${figureClass(node.text, ctx)}`)} />;
      const List = node.ordered === true ? 'ol' : 'ul';
      return (
        <List {...nodeProps(node, ctx, 'site-list')}>
          {node.items.map((item, i) => (
            <li key={i}>
              <Words id={item} ctx={ctx} />
            </li>
          ))}
        </List>
      );
    }
    case 'picture':
      return <Picture picture={node.picture} film={node.film} ctx={ctx} attrs={nodeProps(node, ctx, 'site-picture')} />;
    case 'button':
    case 'link': {
      const base = node.kind === 'button' ? `site-button site-button-${node.look ?? 'primary'}` : 'site-link';
      const attrs = nodeProps(node, ctx, base);
      const inner = (
        <>
          {node.kind === 'button' && node.icon !== undefined ? <span className="site-icon" aria-hidden="true">{ctx.props.slots?.icon?.(node.icon) ?? null}</span> : null}
          {node.kind === 'link' && node.logo !== undefined ? <Logo node={node} ctx={ctx} /> : <Words id={node.label} ctx={ctx} />}
        </>
      );
      const drawn = hostLink(node.link, ctx, attrs.className, inner);
      // A counted one drawn by the host's own link: its name on a box that draws nothing of its own.
      if (drawn !== undefined) return drawn !== null && !ctx.canvas && isClickName(node.measure) ? <span className="site-measure" data-measure={node.measure}>{drawn}</span> : drawn;
      const href = hrefOf(node.link, ctx);
      if (href === undefined && !ctx.canvas) return null;
      return (
        <a {...attrs} href={href} {...(isExternal(node.link) ? { rel: 'noopener noreferrer' } : {})} {...(!ctx.canvas && isClickName(node.measure) ? { 'data-measure': node.measure } : {})}>
          {inner}
        </a>
      );
    }
    case 'icon': {
      const label = node.label === undefined ? '' : ctx.text(node.label);
      return (
        <span {...nodeProps(node, ctx, 'site-icon')} {...(label === '' ? { 'aria-hidden': 'true' as const } : { role: 'img', 'aria-label': label })}>
          {ctx.props.slots?.icon?.(node.icon) ?? null}
        </span>
      );
    }
    case 'divider':
      return <hr {...nodeProps(node, ctx, 'site-divider')} />;
    case 'spacer':
      return <div {...nodeProps(node, ctx, `site-spacer site-spacer-${node.size}`)} aria-hidden="true" />;
    case 'quote':
      return (
        <figure {...nodeProps(node, ctx, 'site-quote')}>
          <blockquote>
            <p>
              <Words id={node.text} ctx={ctx} />
            </p>
          </blockquote>
          {node.who !== undefined ? (
            <figcaption>
              <Words id={node.who} ctx={ctx} />
            </figcaption>
          ) : null}
        </figure>
      );
    case 'nav':
      return <Nav node={node} ctx={ctx} />;
    case 'rows':
    case 'groups':
    case 'board':
      return <DataElement node={node} ctx={ctx} />;
    case 'row': {
      const row = ctx.props.slots?.row?.(node) ?? null;
      if (row === null) return ctx.canvas ? <div {...nodeProps(node, ctx, 'site-row')} data-loading="true" /> : null;
      return (
        <div {...nodeProps(node, ctx, 'site-row')}>
          <Children nodes={node.children} ctx={{ ...ctx, row, entry: node.entry }} />
        </div>
      );
    }
    case 'field':
      return <Field node={node} ctx={ctx} />;
    case 'form':
      return <Form node={node} ctx={ctx} />;
    case 'part':
      return <Part node={node} ctx={ctx} props={nodeProps(node, ctx, `site-part site-part-${String(node.part)}`)} />;
    default: {
      // An element kind a newer engine wrote: skipped for a visitor, marked on the canvas.
      const unknown = node as { id?: unknown; kind?: unknown };
      return ctx.canvas && typeof unknown.id === 'string' ? <div className="site-unknown" data-node-id={unknown.id} data-unknown={String(unknown.kind)} /> : null;
    }
  }
}

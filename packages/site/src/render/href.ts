// SPDX-License-Identifier: MIT
/**
 * EVERY ADDRESS A SITE DRAWS IS MADE HERE, and checked again as it is made,
 * whatever the parser said when the document was written: an `https:`
 * address with a host and no user or password; `mailto:` and `tel:` only
 * from a cleaned setting; a page, a row or a route only as a path on this
 * site the host built (never concatenated from the document); a form only as
 * an anchor on this page. On the canvas nothing has an address, so nothing
 * in the editor leaves it.
 *
 * Pure.
 */
import type { ReactNode } from 'react';

import type { SiteLink } from '../document.js';
import { NODE_ID_RE, SAME_SITE_PATH_RE, isMailAddress, isPhoneNumber, isSiteHref } from '../links.js';
import { formAnchor, type Ctx } from './context.js';

/** A path the host built, taken only when it stays on this site. */
function samePath(path: string | null | undefined): string | undefined {
  return typeof path === 'string' && SAME_SITE_PATH_RE.test(path) ? path : undefined;
}

/** Where a link goes, or undefined: then the element that carries it is left out (or drawn inert on the canvas). */
export function hrefOf(link: SiteLink, ctx: Ctx): string | undefined {
  if (ctx.canvas) return undefined;
  const slots = ctx.props.slots ?? {};
  switch (link.kind) {
    case 'url':
      return isSiteHref(link.href) ? link.href : undefined;
    case 'page':
      return samePath(slots.pageHref?.(link.page));
    case 'row':
      return ctx.row === null ? undefined : samePath(slots.rowHref?.(link.page, ctx.row));
    case 'route':
      return samePath(slots.routeHref?.(link.route));
    case 'form': {
      // No form slot, no form drawn: an anchor would go nowhere.
      if (slots.form === undefined) return undefined;
      const id = link.form ?? firstForm(ctx);
      return id !== null && NODE_ID_RE.test(id) ? `#${formAnchor(id, ctx.props.idPrefix)}` : undefined;
    }
    case 'mail': {
      const value = slots.setting?.(link.setting)?.trim();
      return isMailAddress(value) ? `mailto:${value}` : undefined;
    }
    case 'tel': {
      const value = slots.setting?.(link.setting)?.trim();
      return isPhoneNumber(value) ? `tel:${value.replace(/[^0-9+]/g, '')}` : undefined;
    }
    default:
      return undefined;
  }
}

/** The first form element of the page drawn, which a link to "the form" goes to. */
function firstForm(ctx: Ctx): string | null {
  const page = ctx.doc.pages.find((one) => one.id === ctx.props.page);
  if (page === undefined) return null;
  const walk = (nodes: readonly { id: string; kind: string; children?: unknown }[]): string | null => {
    for (const node of nodes) {
      if (node.kind === 'form') return node.id;
      if (Array.isArray(node.children)) {
        const found = walk(node.children as { id: string; kind: string }[]);
        if (found !== null) return found;
      }
    }
    return null;
  };
  return walk(page.sections);
}

/**
 * A link the host draws itself (its `link` slot), or undefined when it
 * doesn't: then the renderer draws its own `<a>` with `hrefOf`.
 */
export function hostLink(link: SiteLink, ctx: Ctx, className: string | undefined, children: ReactNode, current = false): ReactNode | null | undefined {
  if (ctx.canvas) return undefined;
  return ctx.props.slots?.link?.(link, { className, external: isExternal(link), children, ...(current ? { current } : {}) });
}

/** A link opens off the site when it goes to another host. */
export function isExternal(link: SiteLink): boolean {
  return link.kind === 'url';
}

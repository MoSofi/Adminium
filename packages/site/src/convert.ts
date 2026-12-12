// SPDX-License-Identifier: MIT
/**
 * A VERSION 1 PAGE, IN THE SITE FORMAT: the one way from the Landing pages'
 * block vocabulary (and the kit's served and skin pages written in it) to a
 * one-page site document. One way only: nothing writes version 1 back.
 *
 * Every block becomes a section of its own, with its id (so a reader's
 * selection and the assistant's mark keep their place):
 * - Hero → a heading, its text, its button; with a picture, a two-column
 *   grid (one on a phone) of the words and the picture.
 * - Heading → a heading; Text → a paragraph (its blank lines still part
 *   paragraphs); Picture, Button, Quote, Spacer → the same element.
 * - Columns → a grid of 2 or 3 stacks (one on a phone).
 * - Features → its title and a grid of stacks: icon, heading, text.
 * - Questions → its title and a disclosure a question.
 * - Form → a form of the forms add-on (`{ addOn, form }`), in the landing
 *   profile only.
 * Headings keep their levels as the version 1 renderer drew them: the page's
 * main heading (the first Hero's, else the first Heading's) is level 1, every
 * other block's heading level 2, an item under a titled block level 3. A
 * block the assistant drafted (`milo: true`) is a section with `ai: true`.
 *
 * Every text becomes a word of the page's one language, under a key made from
 * its block's id (`b.<block>.<field>`); a node made for a block's part gets an
 * id made from the block's, never one another block has.
 *
 * Total over every valid version 1 page: what the version 1 checks accept,
 * this converts, and the result reads in the profile asked for (held by the
 * tests). Pure; imports nothing but the format's own types.
 */
import type { SiteDocument, SiteElement, SiteLink, SitePage, SitePicture, SiteSection, Word } from './document.js';

// ── version 1, as its readers accept it ──────────────────────────────────────

/** A version 1 link: `route` only in a skin's page, `form` only on a Landing page. */
export type V1Link = { kind: 'url'; href: string } | { kind: 'page'; key: string } | { kind: 'form' } | { kind: 'route'; to: string };
export type V1Picture = { file: string; alt: string } | { file: string; decorative: true };
interface V1Base {
  id: string;
  milo?: true;
}
export type V1Block =
  | (V1Base & { kind: 'hero'; heading: string; text: string; button?: { label: string; link: V1Link }; picture?: V1Picture })
  | (V1Base & { kind: 'heading'; text: string })
  | (V1Base & { kind: 'text'; text: string })
  | (V1Base & { kind: 'picture'; picture: V1Picture })
  | (V1Base & { kind: 'button'; label: string; link: V1Link })
  | (V1Base & { kind: 'columns'; columns: { heading?: string; text: string; picture?: V1Picture }[] })
  | (V1Base & { kind: 'features'; title?: string; items: { icon?: string; heading: string; text: string }[] })
  | (V1Base & { kind: 'quote'; text: string; who: string })
  | (V1Base & { kind: 'questions'; title: string; items: { question: string; answer: string }[] })
  | (V1Base & { kind: 'spacer'; size: 's' | 'm' | 'l' })
  | (V1Base & { kind: 'form'; form: string; addOn: string });

/** A version 1 page: a Landing page's document, or the kit's (which may name its language). */
export interface V1Page {
  v: 1;
  title: string;
  description: string;
  language?: string;
  picture?: V1Picture;
  blocks: V1Block[];
}

export interface FromV1Options {
  /** `landing` (a Landing page's draft or copy), `served` (the kit's served page), `skin` (a skin's page). */
  profile: 'landing' | 'served' | 'skin';
  /** The page's language when the page doesn't name one (a Landing row's own). Default `en`. */
  language?: string;
  /** The page's id in the document. Default `page`. */
  pageId?: string;
  /** The page's address, when it has one to keep. */
  address?: string;
}

// ── the conversion ───────────────────────────────────────────────────────────

const ID_MAX = 40;

/** Converts a valid version 1 page into a one-page site document. */
export function siteFromV1(page: V1Page, options: FromV1Options): SiteDocument {
  const language = page.language ?? options.language ?? 'en';
  const words: Record<string, Word> = {};
  const taken = new Set(page.blocks.map((block) => block.id));
  const pageId = options.pageId ?? 'page';

  /** A fresh node id made from a block's: the block's own id first, then numbered. */
  const fresh = (base: string): string => {
    for (let n = 1; ; n += 1) {
      const suffix = `-${String(n)}`;
      const id = base.slice(0, ID_MAX - suffix.length) + suffix;
      if (!taken.has(id)) {
        taken.add(id);
        return id;
      }
    }
  };
  /** A word for a text, under a key made from where it sits. */
  const word = (key: string, text: string): string => {
    words[key] = text;
    return key;
  };
  const link = (value: V1Link): SiteLink => {
    switch (value.kind) {
      case 'url':
        return { kind: 'url', href: value.href };
      case 'page':
        return { kind: 'page', page: value.key };
      case 'form':
        return { kind: 'form' };
      case 'route':
        return { kind: 'route', route: value.to };
    }
  };
  const picture = (value: V1Picture, key: string): SitePicture =>
    'decorative' in value ? { src: value.file, decorative: true } : { src: value.file, alt: word(`${key}.alt`, value.alt) };

  // The page's one main heading, as version 1 chose it.
  const main = page.blocks.find((block) => block.kind === 'hero') ?? page.blocks.find((block) => block.kind === 'heading');
  const level = (block: V1Block): 1 | 2 => (block === main ? 1 : 2);

  const heading = (id: string, key: string, text: string, n: 1 | 2 | 3): SiteElement => ({ id, kind: 'text', as: 'heading', level: n, text: word(key, text) });
  const paragraph = (id: string, key: string, text: string): SiteElement => ({ id, kind: 'text', as: 'paragraph', text: word(key, text) });

  const sectionOf = (block: V1Block): SiteSection => {
    const k = `b.${block.id}`;
    const children: SiteElement[] = [];
    const section: SiteSection = { id: block.id, kind: 'section', children };
    if (block.milo === true) section.ai = true;
    switch (block.kind) {
      case 'hero': {
        const inner: SiteElement[] = [heading(fresh(block.id), `${k}.heading`, block.heading, level(block)), paragraph(fresh(block.id), `${k}.text`, block.text)];
        if (block.button !== undefined) inner.push({ id: fresh(block.id), kind: 'button', label: word(`${k}.button`, block.button.label), link: link(block.button.link) });
        if (block.picture === undefined) children.push(...inner);
        else
          children.push({
            id: fresh(block.id),
            kind: 'grid',
            style: { columns: 2, gap: 'l', align: 'center' },
            phone: { columns: 1 },
            children: [
              { id: fresh(block.id), kind: 'stack', style: { gap: 'm' }, children: inner },
              { id: fresh(block.id), kind: 'picture', picture: picture(block.picture, `${k}.picture`) },
            ],
          });
        section.style = { padding: 'xl' };
        break;
      }
      case 'heading':
        children.push(heading(fresh(block.id), `${k}.text`, block.text, level(block)));
        break;
      case 'text':
        children.push(paragraph(fresh(block.id), `${k}.text`, block.text));
        break;
      case 'picture':
        children.push({ id: fresh(block.id), kind: 'picture', picture: picture(block.picture, `${k}.picture`) });
        break;
      case 'button':
        children.push({ id: fresh(block.id), kind: 'button', label: word(`${k}.label`, block.label), link: link(block.link) });
        break;
      case 'columns':
        children.push({
          id: fresh(block.id),
          kind: 'grid',
          style: { columns: block.columns.length as 2 | 3, gap: 'l' },
          phone: { columns: 1 },
          children: block.columns.map((column, i): SiteElement => {
            const c = `${k}.columns.${String(i)}`;
            const parts: SiteElement[] = [];
            if (column.heading !== undefined) parts.push(heading(fresh(block.id), `${c}.heading`, column.heading, 2));
            parts.push(paragraph(fresh(block.id), `${c}.text`, column.text));
            if (column.picture !== undefined) parts.push({ id: fresh(block.id), kind: 'picture', picture: picture(column.picture, `${c}.picture`) });
            return { id: fresh(block.id), kind: 'stack', style: { gap: 's' }, children: parts };
          }),
        });
        break;
      case 'features': {
        if (block.title !== undefined) children.push(heading(fresh(block.id), `${k}.title`, block.title, 2));
        children.push({
          id: fresh(block.id),
          kind: 'grid',
          style: { columns: 3, gap: 'l' },
          tablet: { columns: 2 },
          phone: { columns: 1 },
          children: block.items.map((item, i): SiteElement => {
            const c = `${k}.items.${String(i)}`;
            const parts: SiteElement[] = [];
            if (item.icon !== undefined) parts.push({ id: fresh(block.id), kind: 'icon', icon: item.icon as never });
            parts.push(heading(fresh(block.id), `${c}.heading`, item.heading, block.title === undefined ? 2 : 3));
            parts.push(paragraph(fresh(block.id), `${c}.text`, item.text));
            return { id: fresh(block.id), kind: 'stack', style: { gap: 's' }, children: parts };
          }),
        });
        section.style = { background: 'surface' };
        break;
      }
      case 'quote':
        children.push({ id: fresh(block.id), kind: 'quote', text: word(`${k}.text`, block.text), who: word(`${k}.who`, block.who) });
        break;
      case 'questions':
        children.push(heading(fresh(block.id), `${k}.title`, block.title, 2));
        block.items.forEach((item, i) => {
          const c = `${k}.items.${String(i)}`;
          children.push({ id: fresh(block.id), kind: 'disclosure', summary: word(`${c}.question`, item.question), children: [paragraph(fresh(block.id), `${c}.answer`, item.answer)] });
        });
        break;
      case 'spacer':
        children.push({ id: fresh(block.id), kind: 'spacer', size: block.size });
        break;
      case 'form':
        children.push({ id: fresh(block.id), kind: 'form', addOn: block.addOn, form: block.form });
        break;
    }
    return section;
  };

  const sections = page.blocks.map(sectionOf);
  const sitePage: SitePage = {
    id: pageId,
    ...(options.address === undefined ? {} : { address: options.address }),
    title: word('page.title', page.title),
    description: word('page.description', page.description),
    sections,
  } as SitePage;
  if (page.picture !== undefined) sitePage.picture = picture(page.picture, 'page.picture');
  return { v: 2, rev: 0, defaultLanguage: language, languages: [language], pages: [sitePage], words: { [language]: words } };
}


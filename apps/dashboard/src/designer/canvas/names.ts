// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The canvas's names for what it draws: a frame's name, a node's kind and the
 * chip over a selected node. Their own module so the frames, the text editor
 * and the panels can all read them without importing one another.
 */
import type { SiteNode } from '@adminium/site';

import { t } from '../../i18n/t.js';
import type { SiteFrame } from './model.js';

export function frameName(frame: SiteFrame): string {
  switch (frame) {
    case 'desktop':
      return t('designer:canvas.desktop', 'Desktop');
    case 'tablet':
      return t('designer:canvas.tablet', 'Tablet');
    case 'phone':
      return t('designer:canvas.phone', 'Phone');
  }
}

/** The chip over a selected node: "Heading · H1", "Hero · Stack", "Button". */
export function nodeChip(node: SiteNode): string {
  if (node.kind === 'text' && node.as === 'heading') return `${t('designer:canvas.kind.heading', 'Heading')} · H${node.level}`;
  const kind = kindName(node);
  return node.name !== undefined && node.name !== '' && node.kind !== 'text' ? `${node.name} · ${kind}` : kind;
}

export function kindName(node: SiteNode): string {
  switch (node.kind) {
    case 'section':
      return t('designer:canvas.kind.section', 'Section');
    case 'stack':
      return t('designer:canvas.kind.stack', 'Stack');
    case 'grid':
      return t('designer:canvas.kind.grid', 'Grid');
    case 'text':
      return node.as === 'list' ? t('designer:canvas.kind.list', 'List') : t('designer:canvas.kind.text', 'Text');
    case 'picture':
      return t('designer:canvas.kind.picture', 'Picture');
    case 'button':
      return t('designer:canvas.kind.button', 'Button');
    case 'link':
      return t('designer:canvas.kind.link', 'Link');
    case 'form':
      return t('designer:canvas.kind.form', 'Form');
    case 'disclosure':
      return t('designer:canvas.kind.question', 'Question');
    case 'quote':
      return t('designer:canvas.kind.quote', 'Quote');
    case 'nav':
      return t('designer:canvas.kind.nav', 'Navigation');
    case 'part':
      return t('designer:canvas.kind.part', 'Part');
    case 'rows':
    case 'row':
    case 'groups':
    case 'board':
    case 'field':
      return t('designer:canvas.kind.data', 'Data');
    default:
      return t('designer:canvas.kind.element', 'Element');
  }
}

// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The preview beside the editor: the text as a customer's page draws it,
 * read by the same small Markdown reader the apps use (`@adminium/legal-kit`),
 * so what is previewed here is what the app shows. Every block is drawn as
 * text nodes, never as HTML: a `<` typed in a text is a `<` here.
 *
 * The page around the text (back link, heading, version chip, legal band) is
 * in the language picked above it: an English page, or an Arabic one that
 * runs right to left, inside which the owner's own text keeps its direction.
 */
import { parse, type Block, type Inline } from '@adminium/legal-kit';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';

import type { LegalKind } from './legalApi.js';
import { PREVIEW_WORDS, type PreviewLanguage } from './previewWords.js';

function Words({ parts }: { parts: readonly Inline[] }): ReactNode {
  return parts.map((part, index) =>
    part.kind === 'link' ? (
      <a key={index} href={part.href} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2">
        {part.text}
      </a>
    ) : (
      <span key={index}>{part.text}</span>
    ),
  );
}

export function BlockOf({ block }: { block: Block }): ReactNode {
  switch (block.kind) {
    case 'heading': {
      const Tag = block.level === 1 ? 'h4' : block.level === 2 ? 'h5' : 'h6';
      return <Tag className="mb-1 mt-3.5 text-[15px] font-extrabold tracking-[-0.01em] first:mt-0">{block.text}</Tag>;
    }
    case 'para':
      return (
        <p className="mb-2 whitespace-pre-line">
          <Words parts={block.text} />
        </p>
      );
    case 'list': {
      const List = block.ordered ? 'ol' : 'ul';
      return (
        <List className={`mb-2 ps-[22px] ${block.ordered ? 'list-decimal' : 'list-disc'}`}>
          {block.items.map((item, index) => (
            <li key={index}>
              <Words parts={item} />
            </li>
          ))}
        </List>
      );
    }
  }
}

export function LegalPreview({
  body,
  kind,
  language,
  siteName,
  version,
  draft,
  ariaLabel,
  textLanguage = null,
}: {
  body: string;
  kind: LegalKind;
  language: PreviewLanguage;
  siteName: string;
  /** The number the chip names, and whether it is a draft of it. */
  version: number | null;
  draft: boolean;
  ariaLabel: string;
  /** The language the text is written in: the text is marked up as it, whatever the page's language. */
  textLanguage?: string | null;
}): ReactNode {
  const words = PREVIEW_WORDS[language];
  const blocks = useMemo(() => parse(body), [body]);
  const Back = words.dir === 'rtl' ? ArrowRight : ArrowLeft;
  return (
    <div role="region" aria-label={ariaLabel} lang={language} dir={words.dir} className="overflow-hidden rounded-[12px] border border-border-strong bg-bg text-fg" data-testid="legal-preview">
      <div className="flex items-center gap-3.5 border-b border-border bg-surface px-4 py-3">
        <bdi className="text-[14px] font-extrabold tracking-[-0.02em]">{siteName}</bdi>
      </div>
      <div className="flex flex-col gap-3 px-[18px] pb-2 pt-[18px]">
        <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-accent">
          <Back aria-hidden className="size-3.5" />
          {words.back}
        </span>
        <div>
          <h3 className="text-[22px] font-extrabold tracking-[-0.02em]">{words.kinds[kind]}</h3>
          {version === null ? null : (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-bold text-accent">{draft ? words.draft(version) : words.version(version)}</span>
            </div>
          )}
        </div>
        <div dir="auto" {...(textLanguage === null ? {} : { lang: textLanguage })} className="rounded-[12px] border border-border bg-surface px-[18px] py-4 text-[13.5px] leading-[1.65]" data-testid="legal-preview-doc">
          {blocks.length === 0 ? <p className="text-fg-subtle">{words.empty}</p> : blocks.map((block, index) => <BlockOf key={index} block={block} />)}
        </div>
      </div>
      <div aria-label={words.band} role="group" className="flex flex-wrap gap-x-4 gap-y-1.5 px-[18px] pb-4 pt-3 text-[12px] font-bold text-fg-muted">
        {(['legal_notice', 'privacy', 'terms', 'withdrawal_info'] as const).map((one) => (
          <span key={one} className="underline underline-offset-2">
            {words.kinds[one]}
          </span>
        ))}
      </div>
    </div>
  );
}

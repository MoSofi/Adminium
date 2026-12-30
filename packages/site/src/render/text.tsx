// SPDX-License-Identifier: MIT
/**
 * A WORD, DRAWN as text nodes: a line break a `<br>`, a rich word's runs
 * `<strong>`, `<em>` and links made by `hrefOf`. No markup is made from a
 * word. On the canvas a word that fell back to another language is marked.
 */
import { Fragment, type ReactNode } from 'react';

import type { Run, Word } from '../document.js';
import { paragraphsOf, plainText, resolveWord } from '../words.js';
import type { Ctx } from './context.js';
import { hostLink, hrefOf, isExternal } from './href.js';

/** A word's runs, drawn. */
function Runs({ runs, ctx }: { runs: Run[]; ctx: Ctx }) {
  return (
    <>
      {runs.map((run, i) => {
        let out: ReactNode = <Lines text={run.text} />;
        if (run.em === true) out = <em>{out}</em>;
        if (run.strong === true) out = <strong>{out}</strong>;
        if (run.link !== undefined) {
          const drawn = hostLink(run.link, ctx, undefined, out);
          if (drawn !== undefined) return <Fragment key={i}>{drawn ?? out}</Fragment>;
          const href = hrefOf(run.link, ctx);
          if (href !== undefined || ctx.canvas) out = <a href={href} {...(isExternal(run.link) ? { rel: 'noopener noreferrer' } : {})}>{out}</a>;
        }
        return <Fragment key={i}>{out}</Fragment>;
      })}
    </>
  );
}

/** A text with its single line breaks as `<br>`. */
function Lines({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  return (
    <>
      {lines.map((line, i) => (
        <Fragment key={i}>
          {i > 0 ? <br /> : null}
          {line}
        </Fragment>
      ))}
    </>
  );
}

/** A text whose words come in one by one: each in a box of its own, the spaces between them left as text. */
export function ByWord({ id, ctx }: { id: string; ctx: Ctx }) {
  const found = resolveWord(ctx.doc, id, ctx.language);
  if (found === null || typeof found.word !== 'string' || ctx.canvas) return <Words id={id} ctx={ctx} />;
  return (
    <>
      {found.word.split(/(\s+)/).map((part, i) =>
        part === '' ? null : /^\s+$/.test(part) ? (
          <Fragment key={i}>{part.includes('\n') ? <br /> : ' '}</Fragment>
        ) : (
          <span key={i} className="site-word">
            {part}
          </span>
        ),
      )}
    </>
  );
}

/**
 * The class of a word that is one figure (a price, a time, a size): kept on
 * one line, as half a figure reads as another. A plain space parts words, so
 * a figure and its unit are held by the no-break space between them.
 */
export function figureClass(id: string, ctx: Ctx): string {
  const found = resolveWord(ctx.doc, id, ctx.language);
  return found !== null && isFigure(plainText(found.word)) ? ' site-figure' : '';
}

/** The scripts that part no words by a space: without one, a whole heading is no figure yet. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

/** Whether a text is one figure (see {@link figureClass}). */
export function isFigure(text: string): boolean {
  return /^(?=.*\d)[^ \n]{1,10}$/.test(text) && !UNSPACED.test(text);
}

/** A word, drawn in the tree's language (marked on the canvas when it fell back). */
export function Words({ id, ctx }: { id: string | undefined; ctx: Ctx }) {
  if (id === undefined) return null;
  const found = resolveWord(ctx.doc, id, ctx.language);
  return found === null ? null : <Body word={found.word} fellBack={found.language === ctx.language ? null : found.language} ctx={ctx} />;
}

function Body({ word, fellBack, ctx }: { word: Word; fellBack: string | null; ctx: Ctx }) {
  const body = typeof word === 'string' ? <Lines text={word} /> : <Runs runs={word} ctx={ctx} />;
  return ctx.canvas && fellBack !== null ? <span data-fallback={fellBack}>{body}</span> : body;
}

/**
 * A paragraph word, drawn: one `<p>`, or, when the word holds blank lines,
 * one `<p>` a paragraph inside a `<div>` that carries the element.
 */
export function Paragraphs({ id, ctx, attrs }: { id: string; ctx: Ctx; attrs: { className: string } }) {
  const found = resolveWord(ctx.doc, id, ctx.language);
  const parts = found === null ? [] : paragraphsOf(found.word);
  const fellBack = found === null || found.language === ctx.language ? null : found.language;
  if (parts.length <= 1)
    return <p {...attrs}>{parts.length === 1 ? <Body word={parts[0]!} fellBack={fellBack} ctx={ctx} /> : null}</p>;
  return (
    <div {...attrs} className={`${attrs.className} site-paragraphs`}>
      {parts.map((part, i) => (
        <p key={i} className="site-paragraph-part">
          <Body word={part} fellBack={fellBack} ctx={ctx} />
        </p>
      ))}
    </div>
  );
}
